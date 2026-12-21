# Codigo B API

See the [local setup](../README.md) and [engine notes](ENGINE.md) for dependencies and data.

Python 3.11+; runtime dependencies are listed in `requirements.txt`. The existing local environment is reused without installation. For a new environment, install those requirements separately; API transport tests additionally need `httpx`.

```powershell
# From the repository root
Set-Location codigo-b-web/backend
python -m unittest discover -s tests -v
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

`GET /health` checks process availability only. `POST /api/v1/search/els` validates/caches the exact canonical corpus. Example:

```json
{
  "pattern": "בראשית",
  "language": "hebrew",
  "minSkip": 1,
  "maxSkip": 1,
  "direction": "forward",
  "searchIn": "pentateuch",
  "maxResults": 50
}
```

Positions start at 1. Only the first matrix is embedded. The default maximum
skip and record limit are 10000. Inspect `meta.partial`, `truncated` and
`reason` before interpreting `returnedMatches`. A shortened client cap,
native cap, deadline or work limit can end the traversal early. The verified
physical source is reported in `meta.corpus.sourceFile`. The API returns 503
when no valid corpus is available, not data from the reader.

| POST endpoint | JSON request | Meaning |
|---|---|---|
| `/api/v1/search/matrix` | `{"position":1,"distance":1,"length":6}` | Raw cells for one canonical position, distance and length. Unsupported read windows are explicitly unavailable. |
| `/api/v1/search/secondary` | `{"window":{"position":1,"distance":1,"length":6},"pattern":"ברא","language":"hebrew"}` | Standard by default. Returns zero-based paths and intersections in that window only. Adjacent letters in eight directions; no edge crossing. |
| `/api/v1/search/associations` | `{"windows":[{"position":67608,"distance":8429,"length":7}],"pattern":"ARB","language":"latin"}` | 1–32 windows in order, duplicates retained. Each entry has zero or one variable-stride path, or is null for an unsupported window. |
| `/api/v1/search/verses` | `{"positions":[1,2,3]}` | For 1–25 positions, preserves order and duplicates. Returns exact local reader references or null. |

Book filters and inline `secondaryPattern` on the **primary** endpoint are
rejected with 422. No significance score or global verse alignment is inferred.
Two primary computations may run per process. A third receives 429. A
disconnected client requests cooperative cancellation; the worker releases
its slot when it actually finishes. The service does not signal or control
the original Windows application.

The web client batches associations over returned primary windows, not the
entire corpus. It retains original indices for navigation and distinguishes
unavailable matrices from misses. See [the observation and algorithm notes](../VERIFICATION.md).
