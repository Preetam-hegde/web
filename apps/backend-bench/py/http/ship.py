import socket
import threading
import traceback

MAX_REQUEST = 64 * 1024


def serve(connection):
    buffer = b""
    with connection:
        try:
            while True:
                chunk = connection.recv(4096)
                if not chunk:
                    return  # the client hung up
                print(f"received {len(chunk)} bytes", flush=True)
                buffer += chunk
                while True:
                    request = read_request(buffer)
                    if not request:
                        break  # wait for more bytes
                    response = handle(request)
                    connection.sendall(
                        write_response(response["status"], response["headers"], response["body"])
                    )
                    if "error" in request:
                        print(f"bad request: {response['status']}", flush=True)
                    else:
                        print(f"{request['method']} {request['path']}: {response['status']}", flush=True)
                    closing = any(
                        name.lower() == "connection" and value == "close"
                        for name, value in response["headers"].items()
                    )
                    if "error" in request or closing or not request.get("length"):
                        return
                    buffer = buffer[request["length"]:]
                if len(buffer) > MAX_REQUEST:
                    return
        except OSError as error:
            print(f"socket error: {error}", flush=True)
        except Exception:
            traceback.print_exc()


def main():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as server:
        server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        server.bind(("127.0.0.1", 8080))
        server.listen()
        print("listening on http://localhost:8080", flush=True)
        while True:
            connection, _ = server.accept()
            threading.Thread(target=serve, args=(connection,), daemon=True).start()


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nstopped")
