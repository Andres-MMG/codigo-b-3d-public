import asyncio
import json
import unittest

from fastapi import FastAPI

from app.traffic import TrafficGuard


class AsgiProbe:
    def __init__(self, status=200, wait_for=None):
        self.status = status
        self.wait_for = wait_for
        self.calls = 0
        self.bodies = []

    async def __call__(self, scope, receive, send):
        self.calls += 1
        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                break
            body.extend(message.get("body", b""))
            if not message.get("more_body", False):
                break
        self.bodies.append(bytes(body))
        if self.wait_for is not None:
            await self.wait_for.wait()
        await send({
            "type": "http.response.start",
            "status": self.status,
            "headers": [(b"content-type", b"application/json")],
        })
        await send({"type": "http.response.body", "body": b"{}"})


def request(path, ip="192.0.2.1", body=b"{}", headers=None, chunks=None, include_length=True):
    messages = []
    if chunks is None:
        chunks = [body]
    for index, chunk in enumerate(chunks):
        messages.append({"type": "http.request", "body": chunk, "more_body": index < len(chunks) - 1})
    headers = (([(b"content-length", str(len(body)).encode())] if include_length else [])
               + (headers or []))
    return {
        "type": "http",
        "method": "POST",
        "path": path,
        "headers": headers,
        "client": (ip, 50000),
        "server": ("testserver", 8000),
        "http_version": "1.1",
        "query_string": b"",
    }, messages


async def invoke(middleware, scope, messages):
    sent = []
    queue = iter(messages)

    async def receive():
        try:
            return next(queue)
        except StopIteration:
            return {"type": "http.disconnect"}

    async def send(message):
        sent.append(message)

    await middleware(scope, receive, send)
    start = next(message for message in sent if message["type"] == "http.response.start")
    return start, sent


class TrafficGuardTests(unittest.IsolatedAsyncioTestCase):
    async def test_aggregate_limit_bounds_distributed_requests_even_for_static_content(self):
        guard = TrafficGuard(AsgiProbe(), total_capacity=2, total_refill=0)
        for i, path in enumerate(("/", "/assets/app.css", "/api/v1/visits")):
            scope, messages = request(path, ip=f"192.0.2.{i+1}")
            status = (await invoke(guard, scope, messages))[0]["status"]
            self.assertEqual(status, 200 if i < 2 else 429)
        scope, messages = request("/health", ip="127.0.0.1")
        self.assertEqual((await invoke(guard, scope, messages))[0]["status"], 200)

    async def test_flood_of_assets_is_limited_per_client(self):
        guard = TrafficGuard(AsgiProbe(), asset_capacity=2, asset_refill=0)
        scope, messages = request("/api/v1/resources/font/wehad")
        for status in (200, 200, 429):
            self.assertEqual((await invoke(guard, scope, messages))[0]["status"], status)

    async def test_expensive_burst_has_retry_after_and_ips_are_independent(self):
        probe = AsgiProbe()
        guard = TrafficGuard(probe, expensive_capacity=2, expensive_refill=0)
        scope, messages = request("/api/v1/search/els")
        self.assertEqual((await invoke(guard, scope, messages))[0]["status"], 200)
        self.assertEqual((await invoke(guard, scope, messages))[0]["status"], 200)
        blocked, _ = await invoke(guard, scope, messages)
        self.assertEqual(blocked["status"], 429)
        self.assertIn((b"retry-after", b"60"), blocked["headers"])
        other, other_messages = request("/api/v1/search/els", ip="192.0.2.2")
        self.assertEqual((await invoke(guard, other, other_messages))[0]["status"], 200)

    async def test_forwarded_header_requires_trusted_proxy(self):
        probe = AsgiProbe()
        guard = TrafficGuard(probe, expensive_capacity=1, expensive_refill=0)
        first, messages = request("/api/v1/search/els", headers=[(b"x-forwarded-for", b"198.51.100.1")])
        second, second_messages = request("/api/v1/search/els", headers=[(b"x-forwarded-for", b"198.51.100.2")])
        self.assertEqual((await invoke(guard, first, messages))[0]["status"], 200)
        self.assertEqual((await invoke(guard, second, second_messages))[0]["status"], 429)

        trusted = TrafficGuard(probe, expensive_capacity=1, expensive_refill=0,
                               trusted_proxy_ips={"192.0.2.1"})
        rightmost, rightmost_messages = request(
            "/api/v1/search/els", headers=[(b"x-forwarded-for", b"198.51.100.1, 198.51.100.2")])
        self.assertEqual((await invoke(trusted, rightmost, rightmost_messages))[0]["status"], 200)
        self.assertEqual((await invoke(trusted, second, second_messages))[0]["status"], 429)
        malformed, malformed_messages = request(
            "/api/v1/search/els", headers=[(b"x-forwarded-for", b"not-an-ip")])
        self.assertEqual((await invoke(trusted, malformed, malformed_messages))[0]["status"], 200)
        self.assertEqual((await invoke(trusted, malformed, malformed_messages))[0]["status"], 429)

    async def test_browsing_has_light_budget_and_does_not_consume_expensive_budget(self):
        probe = AsgiProbe()
        guard = TrafficGuard(probe, expensive_capacity=1, expensive_refill=0, light_capacity=2, light_refill=0)
        for path in ("/api/v1/search/matrix", "/api/v1/search/matrix", "/api/v1/search/discover",
                     "/api/v1/search/readings"):
            scope, messages = request(path)
            self.assertEqual((await invoke(guard, scope, messages))[0]["status"], 200)
        expensive, expensive_messages = request("/api/v1/search/els")
        self.assertEqual((await invoke(guard, expensive, expensive_messages))[0]["status"], 200)
        light, light_messages = request("/api/v1/search/discover")
        self.assertEqual((await invoke(guard, light, light_messages))[0]["status"], 429)

    async def test_auth_and_shared_endpoints_have_separate_burst_budget(self):
        probe = AsgiProbe()
        guard = TrafficGuard(probe, auth_capacity=1, auth_refill=0, account_capacity=50,
                             account_refill=0, shared_capacity=1, shared_refill=0)
        for path in ("/api/v1/account/login", "/api/v1/shared/abc"):
            scope, messages = request(path)
            self.assertEqual((await invoke(guard, scope, messages))[0]["status"], 200)
            blocked, _ = await invoke(guard, scope, messages)
            self.assertEqual(blocked["status"], 429)
        for _ in range(50):
            scope, messages = request("/api/v1/account/me")
            self.assertEqual((await invoke(guard, scope, messages))[0]["status"], 200)

    async def test_global_inflight_limit_returns_retryable_overload(self):
        release = asyncio.Event()
        probe = AsgiProbe(wait_for=release)
        guard = TrafficGuard(probe, max_global_inflight=1, expensive_capacity=10)
        scope, messages = request("/api/v1/search/volume")
        running = asyncio.create_task(invoke(guard, scope, messages))
        await asyncio.sleep(0)
        blocked, _ = await invoke(guard, scope, messages)
        self.assertEqual(blocked["status"], 429)
        release.set()
        self.assertEqual((await running)[0]["status"], 200)

    async def test_chunked_body_is_rejected_before_downstream_and_large_association_batch_passes(self):
        probe = AsgiProbe()
        guard = TrafficGuard(probe, max_body_bytes=100)
        scope, messages = request("/api/v1/search/els", body=b"x" * 101,
                                 chunks=[b"x" * 50, b"x" * 51], include_length=False)
        rejected, _ = await invoke(guard, scope, messages)
        self.assertEqual(rejected["status"], 413)
        self.assertEqual(probe.bodies, [])

        batch = json.dumps({"windows": [{"position": 1, "distance": 1, "length": 3}] * 10000}).encode()
        batch_guard = TrafficGuard(probe, max_body_bytes=len(batch) + 1)
        batch_scope, batch_messages = request("/api/v1/search/associations", body=batch)
        self.assertEqual((await invoke(batch_guard, batch_scope, batch_messages))[0]["status"], 200)

    async def test_disconnect_reaches_downstream(self):
        seen = []

        async def app(scope, receive, send):
            seen.append((await receive())["type"])

        guard = TrafficGuard(app)
        scope, _ = request("/api/v1/search/els", body=b"")
        sent = []
        await guard(scope, lambda: asyncio.sleep(0, result={"type": "http.disconnect"}), sent.append)
        self.assertEqual(seen, ["http.disconnect"])

    async def test_fastapi_chunked_auth_overflow_is_413_before_validation(self):
        app = FastAPI()

        @app.post("/api/v1/account/login")
        async def login(data: dict):
            return {"ok": True}

        app.add_middleware(TrafficGuard, auth_body_bytes=4096)
        scope, messages = request("/api/v1/account/login", body=b"x" * 4097,
                                 chunks=[b"x" * 2048, b"x" * 2049], include_length=False)
        self.assertEqual((await invoke(app, scope, messages))[0]["status"], 413)

    async def test_matrix_navigation_has_its_own_bounded_budget(self):
        guard = TrafficGuard(AsgiProbe(), matrix_capacity=2, matrix_refill=0)
        scope, messages = request("/api/v1/search/matrix")
        for status in (200, 200, 429):
            self.assertEqual((await invoke(guard, scope, messages))[0]["status"], status)

    async def test_registration_has_a_process_budget_across_clients(self):
        guard = TrafficGuard(AsgiProbe(), registration_capacity=1, registration_refill=0)
        for ip, status in (("192.0.2.1", 200), ("192.0.2.2", 429)):
            scope, messages = request("/api/v1/account/register", ip=ip)
            self.assertEqual((await invoke(guard, scope, messages))[0]["status"], status)
        scope, messages = request("/api/v1/account/login")
        self.assertEqual((await invoke(guard, scope, messages))[0]["status"], 200)
