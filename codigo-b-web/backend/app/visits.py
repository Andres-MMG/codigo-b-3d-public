"""Private, opt-in visit aggregates with short-lived masked details."""

from __future__ import annotations

import ipaddress
import sqlite3
from threading import Lock
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from time import sleep
from typing import Callable, TypeVar


_T = TypeVar("_T")
_SOURCES = frozenset({"youtube", "google", "direct", "other"})
_DOCUMENTATION_NETWORKS = (
    ipaddress.ip_network("192.0.2.0/24"),
    ipaddress.ip_network("198.51.100.0/24"),
    ipaddress.ip_network("203.0.113.0/24"),
    ipaddress.ip_network("2001:db8::/32"),
)


def _utc_date(timestamp: int) -> str:
    return datetime.fromtimestamp(timestamp, timezone.utc).date().isoformat()


def _normalize_country(country: str) -> str:
    value = country.strip().upper() if isinstance(country, str) else ""
    return value if len(value) == 2 and value.isascii() and value.isalpha() else "ZZ"


def _normalize_source(source: str) -> str:
    value = source.strip().lower() if isinstance(source, str) else ""
    return value if value in _SOURCES else "other"


def _is_documentation_address(address: ipaddress._BaseAddress) -> bool:
    return any(address in network for network in _DOCUMENTATION_NETWORKS)


def _mask_address(address: str) -> str:
    try:
        parsed = ipaddress.ip_address(address.strip())
    except (AttributeError, ValueError):
        return "unknown"
    if isinstance(parsed, ipaddress.IPv6Address) and parsed.ipv4_mapped:
        parsed = parsed.ipv4_mapped
    if not _is_documentation_address(parsed) and (
        parsed.is_private or parsed.is_reserved or parsed.is_loopback
        or parsed.is_link_local or parsed.is_unspecified or parsed.is_multicast
    ):
        return "unknown"
    if isinstance(parsed, ipaddress.IPv4Address):
        network = ipaddress.ip_network(f"{parsed}/24", strict=False)
        return ".".join(str(network.network_address).split(".")[:3]) + ".*"
    network = ipaddress.ip_network(f"{parsed}/48", strict=False)
    return f"{network.network_address}/48"


def _browser_and_device(user_agent: str) -> tuple[str, str]:
    value = user_agent.lower() if isinstance(user_agent, str) else ""
    if "ipad" in value or "tablet" in value or ("android" in value and "mobile" not in value):
        device = "tablet"
    elif any(token in value for token in ("iphone", "android", "mobile")):
        device = "mobile"
    else:
        device = "desktop"
    if "samsungbrowser" in value:
        browser = "Samsung Internet"
    elif "edg/" in value or "edge/" in value:
        browser = "Edge"
    elif "opr/" in value or "opera" in value:
        browser = "Opera"
    elif "firefox/" in value:
        browser = "Firefox"
    elif "chrome/" in value or "chromium/" in value:
        browser = "Chrome"
    elif "safari/" in value:
        browser = "Safari"
    else:
        browser = "Other"
    return browser, device


def _sorted_counts(rows: list[tuple[str, int]]) -> list[dict[str, str | int]]:
    return [{"label": label, "count": count} for label, count in sorted(rows, key=lambda item: (-item[1], item[0]))]


class VisitStore:
    """SQLite-backed owner analytics store independent from the account database."""

    def __init__(self, path: Path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._configuration_lock = Lock()
        self._configured = False

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.path, timeout=0.2)
        try:
            connection.row_factory = sqlite3.Row
            connection.execute("PRAGMA synchronous=NORMAL")
            if not self._configured:
                with self._configuration_lock:
                    if not self._configured:
                        connection.execute("PRAGMA journal_mode=WAL")
                        self._configured = True
            return connection
        except BaseException:
            connection.close()
            raise

    @staticmethod
    def _ensure_schema(connection: sqlite3.Connection) -> None:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS visit_details (
                id INTEGER PRIMARY KEY,
                at INTEGER NOT NULL,
                network TEXT NOT NULL,
                country TEXT NOT NULL,
                source TEXT NOT NULL,
                browser TEXT NOT NULL,
                device TEXT NOT NULL
            );
        """)
        connection.execute("CREATE INDEX IF NOT EXISTS visit_details_at ON visit_details(at)")
        connection.execute("""
            CREATE TABLE IF NOT EXISTS visit_daily (
                day TEXT NOT NULL,
                country TEXT NOT NULL,
                source TEXT NOT NULL,
                browser TEXT NOT NULL,
                device TEXT NOT NULL,
                count INTEGER NOT NULL,
                PRIMARY KEY(day, country, source, browser, device)
            );
        """)

    def _transaction(self, action: Callable[[sqlite3.Connection], _T]) -> _T:
        last_error: sqlite3.OperationalError | None = None
        for attempt in range(4):
            connection: sqlite3.Connection | None = None
            try:
                connection = self._connect()
                connection.execute("BEGIN IMMEDIATE")
                self._ensure_schema(connection)
                result = action(connection)
                connection.commit()
                return result
            except sqlite3.OperationalError as error:
                if connection is not None:
                    connection.rollback()
                last_error = error
                if "locked" not in str(error).lower() or attempt == 3:
                    raise
                sleep(0.05 * (attempt + 1))
            finally:
                if connection is not None:
                    connection.close()
        raise last_error or sqlite3.OperationalError("SQLite transaction failed")

    @staticmethod
    def _cleanup(connection: sqlite3.Connection, now: int) -> None:
        connection.execute("DELETE FROM visit_details WHERE at < ?", (now - 7 * 86400,))
        oldest_day = _utc_date(now - 29 * 86400)
        connection.execute("DELETE FROM visit_daily WHERE day < ?", (oldest_day,))
        connection.execute("""
            DELETE FROM visit_details
            WHERE id < (SELECT id FROM visit_details ORDER BY id DESC LIMIT 1 OFFSET 9999)
        """)

    def record(self, *, address: str, country: str, source: str, user_agent: str,
               now: int | None = None) -> None:
        timestamp = int(time.time()) if now is None else int(now)
        network = _mask_address(address)
        country_code = _normalize_country(country)
        traffic_source = _normalize_source(source)
        browser, device = _browser_and_device(user_agent)
        day = _utc_date(timestamp)

        def write(connection: sqlite3.Connection) -> None:
            connection.execute(
                "INSERT INTO visit_details(at, network, country, source, browser, device) VALUES (?, ?, ?, ?, ?, ?)",
                (timestamp, network, country_code, traffic_source, browser, device),
            )
            self._cleanup(connection, timestamp)
            connection.execute("""
                INSERT INTO visit_daily(day, country, source, browser, device, count)
                VALUES (?, ?, ?, ?, ?, 1)
                ON CONFLICT(day, country, source, browser, device)
                DO UPDATE SET count = count + 1
            """, (day, country_code, traffic_source, browser, device))

        self._transaction(write)

    def report(self, now: int | None = None) -> dict:
        timestamp = int(time.time()) if now is None else int(now)

        def read(connection: sqlite3.Connection) -> dict:
            self._cleanup(connection, timestamp)
            current = datetime.fromtimestamp(timestamp, timezone.utc).date()
            month_start = (current - timedelta(days=29)).isoformat()
            week_start = (current - timedelta(days=6)).isoformat()
            rows = connection.execute(
                "SELECT day, SUM(count) AS count FROM visit_daily WHERE day BETWEEN ? AND ? GROUP BY day",
                (month_start, current.isoformat()),
            ).fetchall()
            by_day = {row["day"]: row["count"] for row in rows}
            daily = [{"date": (current - timedelta(days=offset)).isoformat(),
                      "count": by_day.get((current - timedelta(days=offset)).isoformat(), 0)}
                     for offset in range(29, -1, -1)]
            counts = connection.execute("""
                SELECT COALESCE(SUM(CASE WHEN day = ? THEN count ELSE 0 END), 0) AS today,
                       COALESCE(SUM(CASE WHEN day >= ? THEN count ELSE 0 END), 0) AS week,
                       COALESCE(SUM(count), 0) AS month
                FROM visit_daily WHERE day BETWEEN ? AND ?
            """, (current.isoformat(), week_start, month_start, current.isoformat())).fetchone()

            def dimension(column: str) -> list[dict[str, str | int]]:
                values = connection.execute(
                    f"SELECT {column} AS label, SUM(count) AS count FROM visit_daily "
                    "WHERE day BETWEEN ? AND ? GROUP BY label", (month_start, current.isoformat()),
                ).fetchall()
                return _sorted_counts([(row["label"], row["count"]) for row in values])

            active = connection.execute(
                "SELECT COUNT(DISTINCT network) FROM visit_details WHERE network != 'unknown' AND at BETWEEN ? AND ?",
                (timestamp - 300, timestamp),
            ).fetchone()[0]
            recent_rows = connection.execute("""
                SELECT at, network, country, source, browser, device
                FROM visit_details WHERE at <= ? ORDER BY at DESC, id DESC LIMIT 50
            """, (timestamp,)).fetchall()
            return {
                "today": counts["today"], "week": counts["week"], "month": counts["month"],
                "active": active, "daily": daily,
                "countries": dimension("country"), "sources": dimension("source"),
                "devices": dimension("device"), "browsers": dimension("browser"),
                "recent": [dict(row) for row in recent_rows],
            }

        return self._transaction(read)
