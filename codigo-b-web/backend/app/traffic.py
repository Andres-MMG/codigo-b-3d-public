"""Small, dependency-free ASGI admission guard for public HTTP traffic."""

from collections import OrderedDict
from dataclasses import dataclass
import ipaddress
from math import ceil
import threading
import time
from typing import Iterable

from starlette.exceptions import HTTPException


_EXPENSIVE_PATHS = frozenset({
    "/api/v1/search/els",
    "/api/v1/search/stack",
    "/api/v1/search/volume",
    "/api/v1/search/volume/words",
})
_LIGHT_PREFIXES = (
    "/api/v1/search/volume/layers",
    "/api/v1/search/associations",
    "/api/v1/search/secondary",
    "/api/v1/search/discover",
    "/api/v1/search/readings",
    "/api/v1/search/suggestions",
    "/api/v1/search/verses",
)
_MATRIX_PREFIXES = ("/api/v1/search/matrix",)


@dataclass
class _Bucket:
    tokens: float
    updated: float


class _BodyTooLarge(HTTPException):
    # FastAPI converts non-HTTP exceptions during JSON decoding into generic 400s.
    def __init__(self):
        super().__init__(413, "El cuerpo de la solicitud supera el límite permitido.")


class TrafficGuard:
    """Apply bounded admission before an ASGI application reads a request."""

    def __init__(
        self,
        app,
        *,
        expensive_capacity: float = 8,
        expensive_refill: float = 0.2,
        auth_capacity: float = 8,
        auth_refill: float = 0.1,
        account_capacity: float = 50,
        account_refill: float = 1,
        shared_capacity: float = 20,
        shared_refill: float = 0.2,
        light_capacity: float = 60,
        light_refill: float = 1,
        matrix_capacity: float = 120,
        matrix_refill: float = 3,
        registration_capacity: float = 30,
        registration_refill: float = 1,
        asset_capacity: float = 60,
        asset_refill: float = 3,
        total_capacity: float = 300,
        total_refill: float = 100,
        max_global_inflight: int = 8,
        max_body_bytes: int = 2_000_000,
        auth_body_bytes: int = 4_096,
        max_buckets: int = 4096,
        bucket_ttl: float = 900,
        trusted_proxy_ips: Iterable[str] = (),
        clock=time.monotonic,
    ):
        if (max_global_inflight < 1 or max_body_bytes < 1 or auth_body_bytes < 1
                or max_buckets < 1 or bucket_ttl <= 0):
            raise ValueError("Traffic limits must be positive")
        for capacity, refill in ((expensive_capacity, expensive_refill),
                                 (auth_capacity, auth_refill), (account_capacity, account_refill),
                                 (shared_capacity, shared_refill), (light_capacity, light_refill),
                                 (matrix_capacity, matrix_refill), (registration_capacity, registration_refill),
                                 (asset_capacity, asset_refill), (total_capacity, total_refill)):
            if capacity < 1 or refill < 0:
                raise ValueError("Traffic bucket limits are invalid")
        self.app = app
        self.expensive = (float(expensive_capacity), float(expensive_refill))
        self.auth = (float(auth_capacity), float(auth_refill))
        self.account = (float(account_capacity), float(account_refill))
        self.shared = (float(shared_capacity), float(shared_refill))
        self.light = (float(light_capacity), float(light_refill))
        self.matrix = (float(matrix_capacity), float(matrix_refill))
        self.registration = (float(registration_capacity), float(registration_refill))
        self.asset = (float(asset_capacity), float(asset_refill))
        self.total = (float(total_capacity), float(total_refill))
        self.max_global_inflight = max_global_inflight
        self.max_body_bytes = max_body_bytes
        self.auth_body_bytes = auth_body_bytes
        self.max_buckets = max_buckets
        self.bucket_ttl = bucket_ttl
        self.trusted_proxy_ips = frozenset(self._parse_ip(value, strict=True) for value in trusted_proxy_ips)
        self.clock = clock
        self._buckets: OrderedDict[tuple[str, str], _Bucket] = OrderedDict()
        self._shared: dict[tuple[str, str], _Bucket] = {}
        self._global_inflight = 0
        self._lock = threading.Lock()

    async def __call__(self, scope, receive, send):
        if scope.get("type") != "http":
            await self.app(scope, receive, send)
            return

        client_ip = self._client_ip(scope)
        scope.setdefault("state", {})["client_address"] = client_ip
        path = scope.get("path", "")
        category = self._category(path)
        local_check = (scope.get("client") or ("",))[0] in {"127.0.0.1", "::1"} and path in {
            "/health", "/api/v1/search/matrix"
        }
        retry_after = None if local_check else self._admit("total", "*")
        if retry_after is None and not local_check:
            retry_after = self._admit(category, client_ip)
        if retry_after is None and path == "/api/v1/account/register":
            retry_after = self._admit("registration", "*")
        if retry_after is not None:
            await self._respond(send, 429, "Demasiadas solicitudes. Inténtelo de nuevo más tarde.", retry_after)
            return
        content_length = self._header(scope.get("headers", ()), b"content-length")
        body_limit = self.auth_body_bytes if category in {"auth", "account", "shared", "matrix"} else self.max_body_bytes
        if content_length is not None:
            try:
                declared_length = int(content_length)
            except ValueError:
                await self._respond(send, 400, "Longitud de solicitud inválida.")
                return
            if declared_length < 0 or declared_length > body_limit:
                await self._respond(send, 413, "El cuerpo de la solicitud supera el límite permitido.")
                return

        received = 0
        response_started = False

        async def guarded_receive():
            nonlocal received
            message = await receive()
            if message.get("type") != "http.request":
                return message
            received += len(message.get("body", b""))
            if received > body_limit:
                raise _BodyTooLarge
            return message

        async def guarded_send(message):
            nonlocal response_started
            if message.get("type") == "http.response.start":
                response_started = True
                headers = list(message.get("headers", ()))
                if message["status"] == 429 and not self._header(headers, b"retry-after"):
                    headers.append((b"retry-after", b"3"))
                if category in {"account", "auth", "shared"}:
                    if not self._header(headers, b"cache-control"):
                        headers.append((b"cache-control", b"private, no-store"))
                message = {**message, "headers": headers}
            await send(message)

        admitted = category == "expensive"
        if admitted:
            with self._lock:
                overloaded = self._global_inflight >= self.max_global_inflight
                if not overloaded:
                    self._global_inflight += 1
            if overloaded:
                await self._respond(send, 429, "El servicio está ocupado. Inténtelo de nuevo más tarde.", 1)
                return
        try:
            await self.app(scope, guarded_receive, guarded_send)
        except _BodyTooLarge:
            if not response_started:
                await self._respond(send, 413, "El cuerpo de la solicitud supera el límite permitido.")
        finally:
            if admitted:
                with self._lock:
                    self._global_inflight -= 1

    def _admit(self, category: str | None, client_ip: str) -> int | None:
        if category is None:
            return None
        now = self.clock()
        capacity, refill = getattr(self, category)
        key = (category, client_ip)
        with self._lock:
            # Shared quotas cannot be evicted by churn in visitor addresses.
            buckets = self._shared if client_ip == "*" else self._buckets
            bucket = buckets.get(key)
            if bucket is None:
                bucket = _Bucket(capacity - 1, now)
                buckets[key] = bucket
            else:
                elapsed = max(0.0, now - bucket.updated)
                bucket.tokens = min(capacity, bucket.tokens + elapsed * refill)
                bucket.updated = now
                if bucket.tokens < 1:
                    return max(1, ceil((1 - bucket.tokens) / refill)) if refill else 60
                bucket.tokens -= 1
                if buckets is self._buckets:
                    self._buckets.move_to_end(key)
            self._prune(now)
        return None

    def _prune(self, now: float) -> None:
        cutoff = now - self.bucket_ttl
        while self._buckets and (len(self._buckets) > self.max_buckets or next(iter(self._buckets.values())).updated < cutoff):
            self._buckets.popitem(last=False)

    def _category(self, path: str) -> str | None:
        if path in {"/api/v1/account/register", "/api/v1/account/login", "/api/v1/account/delete", "/api/v1/account/activate"}:
            return "auth"
        if path == "/api/v1/visits":
            return "shared"
        if path == "/api/v1/privacy":
            return "account"
        if path.startswith("/api/v1/account/"):
            return "account"
        if path.startswith("/api/v1/shared/"):
            return "shared"
        if path.startswith(_MATRIX_PREFIXES):
            return "matrix"
        if path.startswith(_LIGHT_PREFIXES):
            return "light"
        if path in _EXPENSIVE_PATHS:
            return "expensive"
        return "asset"

    def _client_ip(self, scope) -> str:
        peer = scope.get("client")
        address = self._parse_ip(peer[0]) if peer else None
        address = address or "unknown"
        if address not in self.trusted_proxy_ips:
            return address
        values = [v for k, v in scope.get("headers", ()) if k.lower() == b"x-forwarded-for"]
        if len(values) != 1 or not values[0]:
            return address
        forwarded = values[0]
        try:
            chain = [self._parse_ip(part.strip().decode("ascii")) for part in forwarded.split(b",")]
        except UnicodeDecodeError:
            return address
        if not chain or any(candidate is None for candidate in chain):
            return address
        for candidate in reversed([*chain, address]):
            if candidate not in self.trusted_proxy_ips:
                return candidate
        return address

    @staticmethod
    def _parse_ip(value: str, strict: bool = False) -> str | None:
        try:
            return ipaddress.ip_address(value).compressed
        except ValueError:
            if strict:
                raise ValueError("Trusted proxy addresses must be valid IPs")
            return None

    @staticmethod
    def _header(headers, name: bytes) -> bytes | None:
        for key, value in headers:
            if key.lower() == name:
                return value
        return None

    @staticmethod
    async def _respond(send, status: int, message: str, retry_after: int | None = None):
        body = ("{\"detail\":\"" + message + "\"}").encode("utf-8")
        headers = [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())]
        if retry_after is not None:
            headers.append((b"retry-after", str(retry_after).encode()))
        await send({"type": "http.response.start", "status": status, "headers": headers})
        await send({"type": "http.response.body", "body": body})
