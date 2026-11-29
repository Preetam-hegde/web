import asyncio
import json
import random
import time
from urllib.parse import parse_qs, urlsplit


class Mailer:
    def __init__(self):
        self.seen = set()

    async def send(self, to, key=None):
        await asyncio.sleep(1.5)  # a slow mail server
        if random.random() < 0.3:
            raise ConnectionError("mail server said no")
        if key is not None and key in self.seen:
            print(f"  skipped a duplicate for {to}", flush=True)
            return
        if key is not None:
            self.seen.add(key)
        print(f"  email delivered to {to}", flush=True)


async def main():
    queue = create_queue(lambda: time.monotonic() * 1000)
    mailer = Mailer()

    async def client(reader, writer):
        try:
            head = await reader.readuntil(b"\r\n\r\n")
            method, target, _ = head.split(b"\r\n", 1)[0].decode().split(" ")
            url = urlsplit(target)
            if method != "POST" or url.path != "/signup":
                status, body = "404 Not Found", "Try POST /signup?user=ana\n"
            else:
                user = parse_qs(url.query).get("user", ["someone"])[0]
                started = time.monotonic()
                reply = signup(queue, user)
                status, body = f"{reply['status']} Accepted", json.dumps(reply) + "\n"
                took = (time.monotonic() - started) * 1000
                print(f"signup {user} answered in {took:.0f} ms", flush=True)
            writer.write(
                f"HTTP/1.1 {status}\r\nContent-Length: {len(body.encode())}\r\n"
                f"Connection: close\r\n\r\n{body}".encode()
            )
            await writer.drain()
        except (asyncio.IncompleteReadError, ValueError, OSError):
            pass  # a client that sent half a request or nonsense
        finally:
            writer.close()

    await asyncio.start_server(client, "127.0.0.1", 8081)
    print("POST http://localhost:8081/signup?user=ana", flush=True)

    reported = set()
    while True:
        result = await run_once(queue, mailer)
        if result != "idle":
            print(f"worker: {result}", flush=True)
        for job in queue.dead():
            if job["id"] not in reported:
                reported.add(job["id"])
                print(f"gave up on {job['data']['to']} after {job['attempts']} tries", flush=True)
        await asyncio.sleep(0.2 if result == "idle" else 0)


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\nstopped")
