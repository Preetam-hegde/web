# A load balancer. names is a list of backends, such as ["a", "b", "c"].


class Balancer:
    def __init__(self, names):
        self.names = names

    def pick(self, skip=()):
        # Steps 1, 4 and 5. The next backend name, or None.
        raise NotImplementedError("Step 1: write pick")

    def set_health(self, name, up):
        # Step 2.
        raise NotImplementedError("Step 2: write set_health")

    def report(self, name, ok):
        # Step 3. The result of one health check.
        raise NotImplementedError("Step 3: write report")

    def healthy(self):
        # Step 3. A list of the names that are up.
        raise NotImplementedError("Step 3: write healthy")

    def start(self, name):
        # Step 4. A request was sent to this backend.
        raise NotImplementedError("Step 4: write start")

    def done(self, name):
        # Step 4. That request finished.
        raise NotImplementedError("Step 4: write done")

    def active(self, name):
        # Step 4. Requests in progress on this backend.
        raise NotImplementedError("Step 4: write active")


def create_balancer(names):
    return Balancer(names)


# Steps 5 and 6. await send(name, request) gives a response or raises.
async def forward(balancer, request, send):
    raise NotImplementedError("Step 5: write forward")
