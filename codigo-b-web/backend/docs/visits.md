# Private visit store

`app.visits.VisitStore` is a standalone SQLite store for owner-only, opt-in
traffic reporting. It is intentionally independent from the account database;
the caller is responsible for operator authorization, consent, IP resolution,
and deciding when a page view is eligible to record.

```python
store = VisitStore(Path("/var/lib/codigo-b/visits.sqlite3"))
store.record(
    address=verified_address,
    country=country_code,
    source="youtube",
    user_agent=request.headers.get("user-agent", ""),
)
report = store.report()
```

The store never persists a full address or user-agent string. IPv4 addresses
are reduced to `/24` (`203.0.113.*`); IPv6 addresses are reduced to `/48`, and
IPv4-mapped IPv6 addresses use the IPv4 rule. Invalid and local addresses are
stored as `unknown`. Country codes are two-letter uppercase values or `ZZ`.
Traffic sources are the fixed enum `youtube`, `google`, `direct`, or `other`.
Browser and device values are short allowlisted categories.

Daily dimension aggregates are retained for the current 30 UTC calendar days.
Masked detail rows are removed after seven days and capped at 10,000 rows.
Reports clean both tables before calculating today, seven-day, and 30-day
totals, a 30-bucket daily series, dimensions, five-minute distinct masked
networks, and at most the 50 newest detail rows. The active count represents
recent masked networks, not unique people.

Each operation uses SQLite WAL mode, a busy timeout, bounded lock retries, and
short transactions. A storage error is intentionally raised to the caller so
the account service can handle analytics failure without failing a request.
