MAX_ATTEMPTS = 3
LEASE_MS = 30_000


class Queue:
    def __init__(self, clock):
        self.clock = clock
        self.next_id = 1
        self.line = []  # waiting jobs, oldest first
        self.in_flight = {}  # id -> job a worker is holding
        self.buried = []  # dead letters

    def enqueue(self, kind, data):
        job = {
            "id": f"job-{self.next_id}",
            "type": kind,
            "data": data,
            "attempts": 0,
            "run_at": self.clock(),
        }
        self.next_id += 1
        self.line.append(job)
        return job["id"]

    def _reclaim(self):
        # Jobs whose worker went quiet come back, or die if they have had enough tries.
        for job_id, job in list(self.in_flight.items()):
            if job["lease_until"] > self.clock():
                continue
            del self.in_flight[job_id]
            (self.buried if job["attempts"] >= MAX_ATTEMPTS else self.line).append(job)

    def take(self):
        self._reclaim()
        for index, job in enumerate(self.line):
            if job["run_at"] <= self.clock():
                del self.line[index]
                job["attempts"] += 1  # counted at hand-out, so a crash still counts
                job["lease_until"] = self.clock() + LEASE_MS
                self.in_flight[job["id"]] = job
                return job
        return None

    def ack(self, job_id):
        self.in_flight.pop(job_id, None)

    def fail(self, job_id):
        job = self.in_flight.pop(job_id, None)
        if job is None:
            return
        if job["attempts"] >= MAX_ATTEMPTS:
            self.buried.append(job)
            return
        job["run_at"] = self.clock() + 1000 * 2 ** (job["attempts"] - 1)  # 1 s, 2 s, 4 s
        self.line.append(job)

    def waiting(self):
        return list(self.line)

    def dead(self):
        return list(self.buried)


def create_queue(clock):
    return Queue(clock)


def signup(queue, user):
    job_id = queue.enqueue("send_email", {"to": user})
    return {"status": 202, "job_id": job_id}


async def run_once(queue, mailer):
    job = queue.take()
    if job is None:
        return "idle"
    try:
        await mailer.send(job["data"]["to"], key=job["id"])  # same job, same key
    except Exception:
        queue.fail(job["id"])
        return "failed"
    queue.ack(job["id"])
    return "sent"
