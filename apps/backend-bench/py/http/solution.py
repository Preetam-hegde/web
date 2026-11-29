import re

REASONS = {200: "OK", 400: "Bad Request", 404: "Not Found", 405: "Method Not Allowed"}


def parse_request_line(line):
    parts = line.split(" ")
    if len(parts) != 3:
        return None
    method, path, version = parts
    if not method or not path or not version.startswith("HTTP/"):
        return None
    return {"method": method, "path": path, "version": version}


def parse_headers(lines):
    headers = {}
    for line in lines:
        name, colon, value = line.partition(":")
        if not colon or not name:
            return None
        if any(character.isspace() for character in name):
            return None  # "Host : x" is a known smuggling trick
        key = name.lower()
        value = value.strip()
        # A repeated header keeps every value, so two lengths cannot hide each other.
        headers[key] = headers[key] + ", " + value if key in headers else value
    return headers


def read_request(buffer):
    end = buffer.find(b"\r\n\r\n")
    if end == -1:
        return None

    first, *rest = buffer[:end].decode("utf-8", "replace").split("\r\n")
    request_line = parse_request_line(first)
    headers = parse_headers(rest)
    if request_line is None or headers is None:
        return {"error": 400}

    # We do not read chunked bodies, and two ways to measure a body is an attack.
    if "transfer-encoding" in headers:
        return {"error": 400}

    declared = headers.get("content-length", "0")
    if not re.fullmatch(r"[0-9]+", declared):
        return {"error": 400}

    start = end + 4
    length = start + int(declared)
    if len(buffer) < length:
        return None

    body = buffer[start:length].decode("utf-8", "replace")
    return {**request_line, "headers": headers, "body": body, "length": length}


def write_response(status, headers, body):
    payload = body.encode()
    head = f"HTTP/1.1 {status} {REASONS.get(status, 'Unknown')}\r\n"
    for name, value in headers.items():
        head += f"{name}: {value}\r\n"
    head += f"Content-Length: {len(payload)}\r\n\r\n"
    return head.encode() + payload


def handle(request):
    def reply(status, body, extra=None):
        headers = {"Content-Type": "text/plain; charset=utf-8", **(extra or {})}
        return {"status": status, "headers": headers, "body": body}

    if "error" in request:
        return reply(request["error"], "Bad request\n", {"Connection": "close"})

    wants_close = request["headers"].get("connection", "").lower() == "close"
    extra = {"Connection": "close"} if wants_close else {}

    path = request["path"]
    greeting = path.startswith("/hello/")
    if path != "/" and not greeting:
        return reply(404, "Not found\n", extra)
    if request["method"] != "GET":
        return reply(405, "Only GET works here\n", {**extra, "Allow": "GET"})
    if greeting:
        return reply(200, f"Hello, {path[7:]}\n", extra)
    return reply(200, "Hello from a raw socket\n", extra)
