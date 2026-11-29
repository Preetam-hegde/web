import asyncio
import time


async def main():
    cache = create_cache(100, 1000, lambda: time.monotonic() * 1000)
    queries = 0

    async def database(key):
        nonlocal queries
        queries += 1
        await asyncio.sleep(0.2)  # a slow query
        return f"profile of {key}"

    async def timed(label, reads):
        started = time.monotonic()
        await asyncio.gather(*(cache.get_or_load("ana", database) for _ in range(reads)))
        took = (time.monotonic() - started) * 1000
        print(f"{label}: {took:.0f} ms. Database queries so far: {queries}")

    await timed("20 reads at once, cold cache", 20)
    await timed("one more read", 1)
    await asyncio.sleep(1.1)
    await timed("20 reads after expiry", 20)


if __name__ == "__main__":
    asyncio.run(main())
