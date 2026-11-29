import asyncio
from collections import OrderedDict


class Cache:
    def __init__(self, capacity, ttl_ms, clock):
        self.capacity = capacity
        self.ttl_ms = ttl_ms
        self.clock = clock
        self.entries = OrderedDict()  # oldest use first
        self.loading = {}  # key -> the task everyone is waiting on

    def get(self, key):
        entry = self.entries.get(key)
        if entry is None:
            return None
        if self.clock() >= entry["expires"]:
            del self.entries[key]
            return None
        self.entries.move_to_end(key)  # used just now: move to the back
        return entry["value"]

    def _store(self, key, value):
        self.entries[key] = {"value": value, "expires": self.clock() + self.ttl_ms}
        self.entries.move_to_end(key)
        if len(self.entries) > self.capacity:
            self.entries.popitem(last=False)

    def set(self, key, value):
        self.delete(key)  # a load already running is now out of date
        self._store(key, value)

    def delete(self, key):
        self.loading.pop(key, None)
        self.entries.pop(key, None)

    def keys(self):
        return list(self.entries)

    async def get_or_load(self, key, loader):
        cached = self.get(key)
        if cached is not None:
            return cached
        if key not in self.loading:
            self.loading[key] = asyncio.create_task(self._load(key, loader))
        return await self.loading[key]

    async def _load(self, key, loader):
        me = asyncio.current_task()
        try:
            value = await loader(key)
        except Exception:
            if self.loading.get(key) is me:
                del self.loading[key]
            raise  # never cache a failure
        # Keep it only if nobody changed the key while we were loading.
        if self.loading.get(key) is me:
            del self.loading[key]
            self._store(key, value)
        return value


def create_cache(capacity, ttl_ms, clock):
    return Cache(capacity, ttl_ms, clock)
