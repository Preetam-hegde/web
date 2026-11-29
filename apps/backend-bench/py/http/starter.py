# An HTTP server, one function at a time.
# text.encode() gives bytes, data.decode() gives text.

REASONS = {200: "OK", 400: "Bad Request", 404: "Not Found", 405: "Method Not Allowed"}


# Step 1. "GET / HTTP/1.1" gives {"method", "path", "version"}. A wrong line gives None.
def parse_request_line(line):
    raise NotImplementedError("Step 1: write parse_request_line")


# Step 2. ["Host: localhost:8080"] gives {"host": "localhost:8080"}. A wrong line gives None.
def parse_headers(lines):
    raise NotImplementedError("Step 2: write parse_headers")


# Step 3. All bytes received so far give None (keep waiting), {"error": 400},
# or {"method", "path", "version", "headers", "body", "length"}.
def read_request(buffer):
    raise NotImplementedError("Step 3: write read_request")


# Step 4. Returns the bytes to write back to the socket.
def write_response(status, headers, body):
    raise NotImplementedError("Step 4: write write_response")


# Step 5. A request gives {"status", "headers", "body"}.
def handle(request):
    raise NotImplementedError("Step 5: write handle")
