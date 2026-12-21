"""Local-only smoke probe. Requires the separately installed corpus, not a network."""
import asyncio
from collections import Counter
import os
from time import perf_counter

import httpx

os.environ["CODIGO_B_RESOURCE_MODE"] = "web"
os.environ.pop("CODIGO_B_ACCOUNT_DIR", None)
os.environ.pop("CODIGO_B_TRUSTED_PROXIES", None)

from app.main import app


async def run():
    url = "/api/v1/search/els"
    payload = {"pattern": "COVID19", "language": "latin"}

    async def client(ip, count):
        transport = httpx.ASGITransport(app=app, client=(ip, 50000))
        async with httpx.AsyncClient(transport=transport, base_url="http://local.test", trust_env=False) as session:
            return await asyncio.gather(*(session.post(url, json=payload) for _ in range(count)))

    warm, = await client("192.0.2.1", 1)
    warm.raise_for_status()
    expected = warm.json()["results"]
    if len(expected) != 2:
        raise RuntimeError("Unexpected reference result; check local corpus.")
    for clients, requests in [(1, 24), (24, 1)]:
        start = perf_counter()
        batches = await asyncio.gather(*(client(f"198.51.{clients}.{i+1}", requests) for i in range(clients)))
        replies = [reply for batch in batches for reply in batch]
        counts = Counter(reply.status_code for reply in replies)
        print(clients, "client IPs,", dict(counts), "elapsed ms", round(1000 * (perf_counter() - start)))
        for reply in replies:
            if reply.status_code == 429:
                if int(reply.headers["Retry-After"]) < 1:
                    raise RuntimeError("Missing backoff")
            elif reply.status_code != 200 or reply.json()["results"] != expected:
                raise RuntimeError("Unexpected response")
        if not counts[200] or (clients == 1 and not counts[429]) or (clients > 1 and counts[429]):
            raise RuntimeError("Unexpected quota isolation")


if __name__ == "__main__":
    asyncio.run(run())
