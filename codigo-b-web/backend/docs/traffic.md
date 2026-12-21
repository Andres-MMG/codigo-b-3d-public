# TrafficGuard

`app.traffic.TrafficGuard` is an ASGI admission layer registered in `app.main`. The existing `SEARCH_GATE` remains the authoritative two-worker limit. All budgets are per process and reset on restart.

## Limits

- Before per-IP admission a fixed process-wide bucket limits bursts to 300 requests, refilling at 100/s. Loopback health and matrix probes use the actual socket peer, never a forwarded address, for exemption. Assets and otherwise unclassified paths have a separate 60/3 per-address budget. These are initial application limits, not measured DDoS capacity or upstream packet filtering.
- Owner enrollment uses the authentication bucket. Page-load events use the shared-link budget. Proxy and account headers never supply a country: that lookup happens against an offline file.

- Expensive search routes (`els`, `stack`, `volume` and volume words) share an anonymous per-IP token bucket: 8 requests initially in the public web image (`CODIGO_B_RESOURCE_MODE=web`), refilling at 0.2 requests/second. The local desktop workbench permits batches of 100 from its own address. Never expose the development server.
- Login, registration and exact account deletion have a strict per-IP bucket (8/0.1). Other account reads or mutations have a separate generous bucket (50/1).
- Associations, secondary analysis, volume layers, discovery, suggestions, verses and readings use a separate browsing bucket (60/1). Shared-link routes have their own bucket (20/0.2).
- Expensive requests share an eight-request process-wide in-flight ceiling and return `429` with `Retry-After` when full.
- Registration also has a shared budget of 30 attempts plus one per second. Matrix navigation has its own budget (120/3) separate from expensive queries.
- Request bodies are capped at 2,000,000 bytes, including chunked requests; accounts, shared links and matrix bodies are capped at 4,096 bytes. Oversize bodies return `413` before route validation. This leaves room for association batches; endpoint schemas still own semantic limits.
- Bucket state is bounded to 4,096 keys and expires after 15 minutes. No query, body, cookie, or IP is logged.

Readings, discovery, suggestions and verse lookups do not consume expensive-search tokens.

## Proxy deployment

Use `--no-proxy-headers` with Uvicorn and configure `CODIGO_B_TRUSTED_PROXIES` as an explicit comma-separated list of individual IPs. The reverse proxy must overwrite untrusted forwarding headers. Leaving this blank behind a proxy makes all visitors share its quota.

The guard uses the normalized ASGI `client` address by default. It does **not** trust `X-Forwarded-For`. When an operator has a fixed, authenticated reverse proxy, pass only its peer addresses to `trusted_proxy_ips`; the chain is validated and walked from the right to select the last non-trusted address. Malformed forwarding data falls back to the proxy peer. Do not configure arbitrary user-controlled addresses as trusted proxies.

`http.disconnect` messages are forwarded unchanged, so long-running ELS cancellation continues to work. The guard is intentionally an application-level abuse control, not DDoS protection; put a managed edge/rate limiter in front of the service for volumetric attacks.
