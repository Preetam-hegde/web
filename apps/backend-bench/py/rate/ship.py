import socketserver
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

limiter = create_limiter(5, 1, lambda: time.monotonic() * 1000)
lock = threading.Lock()  # two threads must not spend the same token


class Server(ThreadingHTTPServer):
    def server_bind(self):
        # The standard server looks up this machine's host name here, which can
        # stall for many seconds. Bind the socket and skip the lookup.
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = "localhost", self.server_address[1]


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        # Behind a proxy this is the proxy's address: configure that first.
        client = self.client_address[0]
        with lock:
            reply = respond(limiter, client)
        body = b"ok\n" if reply["status"] == 200 else b"slow down\n"
        self.send_response(reply["status"])
        for name, value in reply["headers"].items():
            self.send_header(name, value)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
        print(f"{client}: {reply['status']}", flush=True)

    def log_message(self, *args):
        pass  # the line above is enough


def sweep_forever():
    while True:
        time.sleep(10)
        with lock:
            limiter.sweep()


if __name__ == "__main__":
    threading.Thread(target=sweep_forever, daemon=True).start()
    server = Server(("127.0.0.1", 8082), Handler)
    print("listening on http://localhost:8082", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nstopped")
