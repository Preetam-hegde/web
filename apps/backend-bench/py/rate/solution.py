import math


class Limiter:
    def __init__(self, capacity, per_second, clock):
        self.capacity = capacity
        self.per_second = per_second
        self.clock = clock
        self.buckets = {}

    # No timers: top the bucket up for the time that has passed, when asked.
    def _refill(self, bucket):
        now = self.clock()
        earned = (now - bucket["seen"]) / 1000 * self.per_second
        bucket["tokens"] = min(self.capacity, bucket["tokens"] + earned)
        bucket["seen"] = now
        return bucket

    def allow(self, key):
        if key not in self.buckets:
            self.buckets[key] = {"tokens": self.capacity, "seen": self.clock()}
        bucket = self._refill(self.buckets[key])
        if bucket["tokens"] >= 1:
            bucket["tokens"] -= 1
            return {"ok": True, "remaining": int(bucket["tokens"]), "retry_after": 0}
        wait = math.ceil((1 - bucket["tokens"]) / self.per_second)
        return {"ok": False, "remaining": 0, "retry_after": wait}

    def sweep(self):
        # A full bucket behaves exactly like no bucket, so it is safe to drop.
        for key, bucket in list(self.buckets.items()):
            if self._refill(bucket)["tokens"] >= self.capacity:
                del self.buckets[key]

    def size(self):
        return len(self.buckets)


def create_limiter(capacity, per_second, clock):
    return Limiter(capacity, per_second, clock)


def respond(limiter, key):
    result = limiter.allow(key)
    if result["ok"]:
        return {"status": 200, "headers": {"X-RateLimit-Remaining": str(result["remaining"])}}
    return {"status": 429, "headers": {"Retry-After": str(result["retry_after"])}}
