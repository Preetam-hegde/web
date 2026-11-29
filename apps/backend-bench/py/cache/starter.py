# A cache with expiry and a size limit. clock() returns milliseconds.


class Cache:
    def __init__(self, capacity, ttl_ms, clock):
        self.capacity = capacity
        self.ttl_ms = ttl_ms
        self.clock = clock

    def get(self, key):
        # Steps 1 to 3.
        raise NotImplementedError("Step 1: write get")

    def set(self, key, value):
        # Steps 1 to 3.
        raise NotImplementedError("Step 1: write set")

    def delete(self, key):
        # Steps 1 and 6.
        raise NotImplementedError("Step 1: write delete")

    def keys(self):
        # Step 3. A list of cached keys, least recently used first.
        raise NotImplementedError("Step 3: write keys")

    async def get_or_load(self, key, loader):
        # Steps 4 to 6. Returns the value.
        raise NotImplementedError("Step 4: write get_or_load")


def create_cache(capacity, ttl_ms, clock):
    return Cache(capacity, ttl_ms, clock)
