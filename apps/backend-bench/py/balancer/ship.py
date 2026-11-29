import asyncio
from http import HTTPStatus

PORTS = {"api-1": 9001, "api-2": 9002, "api-3": 9003}


async def read_request(reader):
    head = (await reader.readuntil(b"\r\n\r\n")).decode()
    first, *lines = head.split("\r\n")
    method, url, _ = first.split(" ")
    length = 0
    for line in lines:
        name, _, value = line.partition(":")
        if name.lower() == "content-length":
            length = int(value)
    body = (await reader.readexactly(length)).decode("utf-8", "replace")
    return {"method": method, "url": url, "body": body}


async def answer(writer, status, body):
    payload = body.encode()
    writer.write(
        f"HTTP/1.1 {status} {HTTPStatus(status).phrase}\r\n"
        f"Content-Length: {len(payload)}\r\nConnection: close\r\n\r\n".encode() + payload
    )
    await writer.drain()


def backend(name):
    down = False

    async def serve(reader, writer):
        nonlocal down
        try:
            request = await read_request(reader)
            if request["method"] == "POST" and request["url"] == "/toggle":
                down = not down
                await answer(writer, 200, f"{name} is now {'down' if down else 'up'}\n")
            elif not down:
                await answer(writer, 200, f"hello from {name}\n")
            # A server that is down hangs up without answering.
        except (asyncio.IncompleteReadError, ValueError, OSError):
            pass
        finally:
            writer.close()

    return serve


async def fetch(port, request):
    reader, writer = await asyncio.open_connection("127.0.0.1", port)
    try:
        payload = request.get("body", "").encode()
        writer.write(
            f"{request['method']} {request['url']} HTTP/1.1\r\nHost: localhost\r\n"
            f"Content-Length: {len(payload)}\r\nConnection: close\r\n\r\n".encode() + payload
        )
        await writer.drain()
        raw = await reader.read()  # the backend closes when it has finished
    finally:
        writer.close()
    if not raw:
        raise ConnectionError("empty reply")
    head, _, body = raw.partition(b"\r\n\r\n")
    return {"status": int(head.split()[1]), "body": body.decode("utf-8", "replace")}


async def send(name, request):
    return await asyncio.wait_for(fetch(PORTS[name], request), 1)


async def main():
    for name, port in PORTS.items():
        await asyncio.start_server(backend(name), "127.0.0.1", port)

    balancer = create_balancer(list(PORTS))

    async def front(reader, writer):
        try:
            request = await read_request(reader)
            reply = await forward(balancer, request, send)
            await answer(writer, reply["status"], reply.get("body") or f"{reply['status']}\n")
        except (asyncio.IncompleteReadError, ValueError, OSError):
            pass
        finally:
            writer.close()

    await asyncio.start_server(front, "127.0.0.1", 8083)
    print("balancer on http://localhost:8083, backends on 9001 to 9003", flush=True)

    async def check(name):
        before = name in balancer.healthy()
        try:
            await send(name, {"method": "GET", "url": "/health"})
            ok = True
        except Exception:
            ok = False
        balancer.report(name, ok)
        after = name in balancer.healthy()
        if before != after:
            print(f"{name} {'is back' if after else 'taken out'}", flush=True)

    while True:
        await asyncio.sleep(1)
        await asyncio.gather(*(check(name) for name in PORTS))


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\nstopped")
