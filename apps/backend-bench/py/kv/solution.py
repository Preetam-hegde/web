import json


class Store:
    def __init__(self, disk):
        self.disk = disk
        self.memory = {}
        self._recover()

    def _recover(self):
        log = self.disk.read()
        good = ""
        # The piece after the last newline is either empty or a half-written line.
        for line in log.split("\n")[:-1]:
            try:
                record = json.loads(line)
            except json.JSONDecodeError:
                break  # everything after a broken line is suspect
            self._apply(record)
            good += line + "\n"
        # Cut off the broken tail, or the next write would be glued onto it.
        if good != log:
            self.disk.truncate_to(good)
            self.disk.fsync()

    def _apply(self, record):
        if record["op"] == "set":
            self.memory[record["key"]] = record["value"]
        elif record["op"] == "del":
            self.memory.pop(record["key"], None)

    def _write(self, record):
        self.disk.append(json.dumps(record) + "\n")  # 1. log it
        self.disk.fsync()  # 2. make it durable
        self._apply(record)  # 3. only now change memory

    def get(self, key):
        return self.memory.get(key)

    def set(self, key, value):
        self._write({"op": "set", "key": key, "value": value})

    def delete(self, key):
        self._write({"op": "del", "key": key})

    def compact(self):
        text = "".join(
            json.dumps({"op": "set", "key": key, "value": value}) + "\n"
            for key, value in self.memory.items()
        )
        self.disk.write_temp(text)
        self.disk.fsync_temp()  # the new file must be on disk before it replaces the old one
        self.disk.rename_temp()


def create_store(disk):
    return Store(disk)
