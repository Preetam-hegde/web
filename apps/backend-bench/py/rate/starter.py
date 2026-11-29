# A rate limiter: one token bucket per client.
# clock() returns the current time in milliseconds.


class Limiter:
    def __init__(self, capacity, per_second, clock):
        self.capacity = capacity
        self.per_second = per_second
        self.clock = clock

    def allow(self, key):
        # Steps 1 to 4. Returns {"ok", "remaining", "retry_after"}.
        raise NotImplementedError("Step 1: write allow")

    def sweep(self):
        # Step 6. Forget clients whose bucket is full again.
        raise NotImplementedError("Step 6: write sweep")

    def size(self):
        # Step 6. How many buckets are stored.
        raise NotImplementedError("Step 6: write size")


def create_limiter(capacity, per_second, clock):
    return Limiter(capacity, per_second, clock)


# Step 5. Returns {"status", "headers"} for one request from this client.
def respond(limiter, key):
    raise NotImplementedError("Step 5: write respond")
