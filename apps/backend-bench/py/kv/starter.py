# A key-value store that remembers. disk gives you:
#   disk.read()             the whole log, as one string
#   disk.append(text)       add text to the end of the log
#   disk.fsync()            force what was written onto the disk
#   disk.truncate_to(text)  cut the log back to this good beginning
#   disk.write_temp(text), disk.fsync_temp(), disk.rename_temp()   used for compaction


class Store:
    def __init__(self, disk):
        self.disk = disk
        # Step 1. Keep values in memory. A dict works well.

    def get(self, key):
        raise NotImplementedError("Step 1: write get")

    def set(self, key, value):
        raise NotImplementedError("Step 1: write set")

    def delete(self, key):
        raise NotImplementedError("Step 1: write delete")

    def compact(self):
        raise NotImplementedError("Step 6: write compact")


def create_store(disk):
    return Store(disk)
