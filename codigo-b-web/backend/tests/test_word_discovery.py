import unittest
from fastapi.testclient import TestClient

from app.main import app


class DiscoveryTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def discover(self, position=63353, distance=1357, length=7, mode="adjacent", minimum=4):
        response = self.client.post("/api/v1/search/discover", json={
            "window": {"position": position, "distance": distance, "length": length},
            "mode": mode, "minimum": minimum,
        })
        self.assertEqual(response.status_code, 200, response.text[:100])
        return response.json()["items"]

    def test_matches_independent_page_two_inventory_and_spanish(self):
        words = self.discover()
        self.assertEqual((len(words), sum(bool(w["crossings"]) for w in words)), (904, 33))
        money = next(w for w in words if w["word"] == "הכסף")
        self.assertIn("dinero", money["gloss"])
        self.assertEqual(money["cells"], [f"14:{col}" for col in range(8, 12)])
        self.assertEqual(money["crossings"], [])
        self.assertEqual(next(w for w in words if w["word"] == "מרגלים")["crossings"], ["13:20"])
        self.assertTrue(all(w["gloss"] for w in words))
        self.assertEqual(next(w["gloss"] for w in words if w["word"] == "לפניו"), "delante de él")
        self.assertTrue(all(not w["baseHint"] for w in words))

    def test_variable_paths_and_reversed_term_use_actual_cells(self):
        words = self.discover(253915, 1798, mode="stride")
        self.assertTrue(any(not w["gloss"] and w["baseHint"] for w in words))
        self.assertEqual((len(words), sum(bool(w["crossings"]) for w in words)), (3319, 126))
        joseph = next(w for w in words if w["word"] == "יוסף")
        self.assertEqual(joseph["cells"], ["13:20", "9:15", "5:10", "1:5"])
        self.assertEqual(joseph["crossings"], ["13:20"])

    def test_short_skip_uses_native_row_and_anchor_and_three_letter_vocabulary(self):
        words = self.discover(1, 1, 3, minimum=3)
        start = next(w for w in words if w["word"] == "ברא" and w["cells"][0] == "15:19")
        self.assertEqual(start["crossings"], ["15:19", "15:20", "15:21"])
        self.assertEqual(start["crossings"], start["cells"])

    def test_rejects_invalid_window_or_scan_method(self):
        window = {"position": 1, "distance": 1, "length": 3}
        for params in ({"mode": "other"}, {"minimum": 1}, {"window": {**window, "distance": 0}}):
            response = self.client.post("/api/v1/search/discover", json={"window": window, **params})
            self.assertEqual(response.status_code, 422)
