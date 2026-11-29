"""Runs the learner's Python for the checks and simulators, which are written in JavaScript.

asyncio normally waits on a real event loop. This very small one runs every ready
task at once, so a check behaves the same way on every run.
"""

import asyncio
import collections
import inspect
import json  # noqa: F401  (imported early so the first check is not slowed down)
import math  # noqa: F401
import re  # noqa: F401

import js
from pyodide.ffi import create_once_callable

FILE = "your_code.py"


class Loop(asyncio.AbstractEventLoop):
    def __init__(self):
        self.ready = collections.deque()
        self.draining = False

    def get_debug(self):
        return False

    def is_running(self):
        return True

    def is_closed(self):
        return False

    def time(self):
        return js.performance.now() / 1000

    def create_future(self):
        return asyncio.Future(loop=self)

    def create_task(self, coro, **options):
        return asyncio.Task(coro, loop=self, **options)

    def call_soon(self, callback, *args, context=None):
        handle = asyncio.Handle(callback, args, self, context)
        self.ready.append(handle)
        return handle

    def call_at(self, when, callback, *args, context=None):
        timer = asyncio.TimerHandle(when, callback, args, self, context)

        def fire():
            self.ready.append(timer)
            entered(lambda: None)

        delay = max(0, (when - self.time()) * 1000)
        js.setTimeout(create_once_callable(fire), delay)
        return timer

    def call_later(self, delay, callback, *args, context=None):
        return self.call_at(self.time() + delay, callback, *args, context=context)

    def _timer_handle_cancelled(self, handle):
        pass

    def call_exception_handler(self, context):
        pass

    def drain(self):
        if self.draining:
            return
        self.draining = True
        try:
            for _ in range(100_000):
                if not self.ready:
                    return
                handle = self.ready.popleft()
                if not handle.cancelled():
                    handle._run()
            self.ready.clear()
            raise RuntimeError("Your tasks keep scheduling each other and never finish.")
        finally:
            self.draining = False


LOOP = Loop()


def entered(work):
    """Runs work with our loop as the running one, then lets ready tasks move."""
    previous = asyncio._get_running_loop()
    asyncio._set_running_loop(LOOP)
    try:
        result = work()
        LOOP.drain()
        return result
    finally:
        asyncio._set_running_loop(previous)


def explain(error):
    """The message for an error, and the line of the learner's file it came from."""
    name = type(error).__name__
    if isinstance(error, SyntaxError) and error.filename == FILE:
        return f"{name}: {error.msg}", error.lineno
    line = None
    trace = error.__traceback__
    while trace:
        if trace.tb_frame.f_code.co_filename == FILE:
            line = trace.tb_lineno
        trace = trace.tb_next
    return f"{name}: {error}", line


def load_code(code, names):
    space = {"__name__": "learner"}
    exec(compile(code, FILE, "exec"), space)
    return [space.get(name) if callable(space.get(name)) else None for name in names]


# The arguments come one by one. A list from JavaScript would be walked with an
# iterator, and Pyodide destroys the Python proxies it meets that way.
def invoke(function, *args):
    try:
        return [True, entered(lambda: function(*args)), None]
    except BaseException as error:
        return [False, *explain(error)]


def start(function, resolve, reject, *args):
    """Calls a function that may be async, and reports how it ended."""

    def finished(task):
        if task.cancelled():
            reject("The task was cancelled.", None)
        elif task.exception() is not None:
            reject(*explain(task.exception()))
        else:
            resolve(task.result())

    def begin():
        result = function(*args)
        if inspect.isawaitable(result):
            asyncio.ensure_future(result).add_done_callback(finished)
        else:
            resolve(result)

    try:
        entered(begin)
    except BaseException as error:
        reject(*explain(error))


def settle(future, value):
    entered(lambda: None if future.done() else future.set_result(value))


def fail_future(future, message):
    error = ConnectionError(message)
    entered(lambda: None if future.done() else future.set_exception(error))


def later(begin):
    """A function Python can await, answered by JavaScript calling back.

    The future is made here: one handed over from JavaScript would be taken for
    a JavaScript promise and never wake our loop.
    """

    def call(*args):
        future = LOOP.create_future()
        begin(
            lambda value: settle(future, value),
            lambda message: fail_future(future, message),
            *args,
        )
        return future

    return call


class Mailer:
    def __init__(self, begin):
        self._send = later(begin)

    def send(self, to, key=None):
        if isinstance(key, dict):
            key = key.get("key")
        return self._send(to, key)


def member_of(owner, name):
    if isinstance(owner, dict):
        return None
    found = getattr(owner, name, None)
    return found if callable(found) else None


def to_bytes(view):
    return view.to_bytes()
