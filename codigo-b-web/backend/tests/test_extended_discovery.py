"""Real matrix regression: never collapse distinct paths into unique words."""
import unittest

from fastapi.testclient import TestClient

from app.main import app
from app.services.transliteration import normalize_hebrew


class ExtendedDiscoveryTests(unittest.TestCase):
    def test_all_adjacent_crossings_have_a_reading_and_keep_their_geometry(self):
        client = TestClient(app)
        results = client.post("/api/v1/search/els", json={
            "pattern": "BITCOIN", "language": "latin", "minSkip": 1, "maxSkip": 10000,
        }).json()["results"]
        self.assertEqual(len(results), 11)
        paths = []
        for row in results:
            response = client.post("/api/v1/search/discover", json={
                "window": {"position": row["startPosition"], "distance": row["skip"], "length": 7},
                "mode": "adjacent", "minimum": 4,
            })
            self.assertEqual(response.status_code, 200)
            paths.extend(response.json()["items"])
        crossed = [p for p in paths if p["crossings"]]
        self.assertEqual((len(paths), len(crossed)), (9973, 273))
        self.assertEqual(len({normalize_hebrew(p["word"]) for p in crossed}), 252)
        self.assertEqual(sum(bool(p["gloss"]) for p in crossed), 273)
        self.assertEqual(sum(bool(p.get("fragment")) for p in crossed), 10)
        self.assertEqual(len({normalize_hebrew(p["word"]) for p in paths}), 3903)
        self.assertEqual(sum(bool(p.get("fragment")) for p in paths), 259)
        self.assertEqual(sum(bool(p["gloss"]) for p in paths), 9973)
        self.assertEqual(next(p["fragment"] for p in crossed if normalize_hebrew(p["word"]) == "להיכ"), "אלהיך")
        self.assertTrue(any(p["gloss"] == "espías" and "13:20" in p["crossings"] for p in crossed))
