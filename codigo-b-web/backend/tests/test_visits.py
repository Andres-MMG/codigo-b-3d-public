import tempfile
import sqlite3
from contextlib import closing
import threading
import unittest
from datetime import datetime, timezone
from pathlib import Path

from app.visits import VisitStore


class VisitStoreTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.store = VisitStore(Path(self.directory.name) / "visits.sqlite3")
        self.now = int(datetime(2026, 1, 15, 12, tzinfo=timezone.utc).timestamp())

    def tearDown(self):
        self.directory.cleanup()

    def test_masks_networks_and_reports_bounded_dimensions(self):
        self.store.record(address="8.8.8.4", country="us", source="youtube",
                          user_agent="Mozilla/5.0 Chrome/120 Windows", now=self.now)
        self.store.record(address="8.8.8.9", country="US", source="google",
                          user_agent="Mozilla/5.0 iPhone Safari/17", now=self.now)

        report = self.store.report(now=self.now)

        self.assertEqual(set(report), {
            "today", "week", "month", "active", "daily", "countries", "sources",
            "devices", "browsers", "recent",
        })
        self.assertEqual(report["today"], 2)
        self.assertEqual(report["week"], 2)
        self.assertEqual(report["month"], 2)
        self.assertEqual(len(report["daily"]), 30)
        self.assertEqual(report["countries"], [{"label": "US", "count": 2}])
        self.assertEqual({item["label"] for item in report["sources"]}, {"youtube", "google"})
        self.assertEqual({item["label"] for item in report["devices"]}, {"desktop", "mobile"})
        self.assertEqual(report["recent"][0]["network"], "8.8.8.*")
        self.assertNotIn("Chrome/120", report["recent"][0].values())

    def test_normalizes_unknown_values_and_ipv6_networks(self):
        self.store.record(address="192.168.1.4", country="USA", source="newsletter",
                          user_agent="Unknown", now=self.now)
        self.store.record(address="::ffff:8.8.8.10", country="", source="direct",
                          user_agent="Mozilla/5.0 Edg/120 Windows", now=self.now)
        self.store.record(address="2001:db8:1234:5678::5", country="ca", source="other",
                          user_agent="Mozilla/5.0 iPad Safari/17", now=self.now)

        recent = self.store.report(now=self.now)["recent"]

        self.assertEqual(recent[2]["network"], "unknown")
        self.assertEqual(self.store.report(self.now)["active"], 2)
        self.assertEqual(recent[2]["country"], "ZZ")
        self.assertEqual(recent[2]["source"], "other")
        self.assertEqual(recent[1]["network"], "8.8.8.*")
        self.assertEqual(recent[0]["network"], "2001:db8:1234::/48")
        self.assertEqual(recent[0]["device"], "tablet")

    def test_record_caps_detail_rows_before_report(self):
        self.store.report(self.now)
        with closing(sqlite3.connect(self.store.path)) as db, db:
            db.executemany("INSERT INTO visit_details VALUES(NULL, ?, 'unknown','ZZ','direct','Other','desktop')",
                           [(self.now,)] * 10000)
        self.store.record(address='invalid', country='ZZ', source='direct', user_agent='', now=self.now)
        with closing(sqlite3.connect(self.store.path)) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM visit_details").fetchone()[0], 10000)

    def test_keeps_aggregates_after_detail_retention_cleanup(self):
        old = self.now - 8 * 86400
        self.store.record(address="8.8.4.4", country="US", source="direct",
                          user_agent="Chrome Windows", now=old)
        self.store.record(address="1.1.1.1", country="AU", source="direct",
                          user_agent="Firefox Linux", now=self.now)

        report = self.store.report(now=self.now)

        self.assertEqual(report["month"], 2)
        self.assertEqual(len(report["recent"]), 1)
        self.assertEqual(report["countries"], [{"label": "AU", "count": 1}, {"label": "US", "count": 1}])

    def test_concurrent_records_are_safe_and_active_is_distinct(self):
        def record_batch(offset):
            for index in range(10):
                self.store.record(address=f"8.8.{offset}.{index}", country="US", source="direct",
                                  user_agent="Chrome Windows", now=self.now)

        workers = [threading.Thread(target=record_batch, args=(index,)) for index in range(8)]
        for worker in workers:
            worker.start()
        for worker in workers:
            worker.join()

        report = self.store.report(now=self.now)

        self.assertEqual(report["today"], 80)
        self.assertEqual(report["active"], 8)
        self.assertLessEqual(len(report["recent"]), 50)


if __name__ == "__main__":
    unittest.main()
