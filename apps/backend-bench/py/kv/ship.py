import os


class Disk:
    def __init__(self, path):
        self.path = path
        self.temp = path + ".tmp"
        self.handle = self._open()

    def _open(self):
        return os.open(self.path, os.O_WRONLY | os.O_APPEND | os.O_CREAT, 0o644)

    def read(self):
        with open(self.path, "rb") as file:
            return file.read().decode("utf-8", "replace")

    def append(self, text):
        data = text.encode()
        while data:
            # os.write goes straight to the operating system, with no buffer in Python.
            data = data[os.write(self.handle, data):]

    def fsync(self):
        os.fsync(self.handle)

    def truncate_to(self, good_text):
        os.truncate(self.path, len(good_text.encode()))

    def write_temp(self, text):
        with open(self.temp, "wb") as file:
            file.write(text.encode())

    def fsync_temp(self):
        handle = os.open(self.temp, os.O_RDWR)
        os.fsync(handle)
        os.close(handle)

    def rename_temp(self):
        os.replace(self.temp, self.path)
        try:
            # Flush the directory too, so the rename itself survives.
            folder = os.open(os.path.dirname(os.path.abspath(self.path)), os.O_RDONLY)
            os.fsync(folder)
            os.close(folder)
        except OSError:
            pass  # Windows cannot flush a directory this way.
        os.close(self.handle)  # the old handle still points at the old file
        self.handle = self._open()


def main():
    store = create_store(Disk("data.log"))
    print(f"process {os.getpid()}. Commands: SET key value, GET key, DEL key, COMPACT")
    while True:
        try:
            words = input("> ").split()
        except (EOFError, KeyboardInterrupt):
            print()
            return
        if not words:
            continue
        command, *rest = words
        command = command.upper()
        if command == "SET" and len(rest) >= 2:
            store.set(rest[0], " ".join(rest[1:]))
            print("OK")
        elif command == "GET" and rest:
            value = store.get(rest[0])
            print("(nil)" if value is None else value)
        elif command == "DEL" and rest:
            store.delete(rest[0])
            print("OK")
        elif command == "COMPACT":
            store.compact()
            print("OK")
        else:
            print("Unknown command")


if __name__ == "__main__":
    main()
