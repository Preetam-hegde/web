# Doing these twice has the same effect as doing them once.
SAFE_TO_REPEAT = {"GET", "HEAD", "PUT", "DELETE"}


class Balancer:
    def __init__(self, names):
        self.backends = [
            {"name": name, "up": True, "fails": 0, "passes": 0, "active": 0} for name in names
        ]
        self.cursor = 0

    def _find(self, name):
        return next(backend for backend in self.backends if backend["name"] == name)

    def pick(self, skip=()):
        best = None
        best_at = 0
        # Start where we left off, so equal backends take turns.
        for step in range(len(self.backends)):
            at = (self.cursor + step) % len(self.backends)
            backend = self.backends[at]
            if not backend["up"] or backend["name"] in skip:
                continue
            if best is None or backend["active"] < best["active"]:
                best, best_at = backend, at
        if best is None:
            return None
        self.cursor = best_at + 1
        return best["name"]

    def set_health(self, name, up):
        self._find(name).update(up=up, fails=0, passes=0)

    def report(self, name, ok):
        backend = self._find(name)
        if ok:
            backend["passes"] += 1
            backend["fails"] = 0
            if backend["passes"] >= 2:
                backend["up"] = True
        else:
            backend["fails"] += 1
            backend["passes"] = 0
            if backend["fails"] >= 3:
                backend["up"] = False

    def healthy(self):
        return [backend["name"] for backend in self.backends if backend["up"]]

    def start(self, name):
        self._find(name)["active"] += 1

    def done(self, name):
        self._find(name)["active"] -= 1

    def active(self, name):
        return self._find(name)["active"]


def create_balancer(names):
    return Balancer(names)


async def forward(balancer, request, send):
    tried = []
    while True:
        name = balancer.pick(tried)
        if name is None:
            return {"status": 502 if tried else 503}
        tried.append(name)
        balancer.start(name)
        try:
            response = await send(name, request)
            balancer.report(name, True)
            return response
        except Exception:
            balancer.report(name, False)  # real traffic is a health check too
            if request["method"] not in SAFE_TO_REPEAT:
                return {"status": 502}
        finally:
            balancer.done(name)
