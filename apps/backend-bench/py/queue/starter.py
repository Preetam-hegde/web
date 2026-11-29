# A job queue. clock() returns the current time in milliseconds.


class Queue:
    def __init__(self, clock):
        self.clock = clock
        # Give your lists other names: waiting and dead are methods.

    def enqueue(self, kind, data):
        # Step 1. Add a job {"id", "type", "data", "attempts": 0} and return its id.
        raise NotImplementedError("Step 1: write enqueue")

    def take(self):
        # Step 2. Hand out the oldest ready job, or None.
        raise NotImplementedError("Step 2: write take")

    def ack(self, job_id):
        # Step 3. The job is done.
        raise NotImplementedError("Step 3: write ack")

    def fail(self, job_id):
        # Step 3. Try it again later.
        raise NotImplementedError("Step 3: write fail")

    def waiting(self):
        # Step 1. The jobs still waiting, oldest first.
        raise NotImplementedError("Step 1: write waiting")

    def dead(self):
        # Step 4. Jobs that ran out of tries.
        raise NotImplementedError("Step 4: write dead")


def create_queue(clock):
    return Queue(clock)


# Step 1. The handler for POST /signup. Returns {"status", "job_id"}.
def signup(queue, user):
    raise NotImplementedError("Step 1: write signup")


# Step 3. Takes one job and sends it. Returns "sent", "failed" or "idle".
async def run_once(queue, mailer):
    raise NotImplementedError("Step 3: write run_once")
