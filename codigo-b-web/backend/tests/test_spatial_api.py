import unittest
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier, Event
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app, SEARCH_GATE


class SpatialApiTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.query = {"terms": ["BITCOIN", "מרגלים", "אברהם"], "width": 59, "height": 23,
                      "minimum": 1, "maximum": 9000}

    def post(self, **changes):
        return self.client.post("/api/v1/search/volume", json={**self.query, **changes})

    def test_full_torah_crossings_and_signed_reading(self):
        response = self.post()
        self.assertEqual(response.status_code, 200, response.text[:120])
        data = response.json()
        self.assertEqual((data["length"], data["layers"], data["empty"]), (304858, 225, 467))
        self.assertEqual(data["patterns"], ["ניוצתיב", "מרגלימ", "אברהמ"])
        self.assertTrue({63353, 64710}.issubset(data["shared"]))
        path = next(p for p in data["paths"] if p["term"] == 0 and p["step"] == -1357)
        self.assertEqual(path["positions"], list(range(71495, 63352, -1357)))
        self.assertEqual(path["vector"], [0, 0, -1])
        self.assertNotIn("text", data)
        self.assertIsNone(data["control"])

    def test_exact_vector_dates_and_rejected_aliases(self):
        result = self.post(terms=["2026-12-18"], vector=[1, 0, 0]).json()
        self.assertEqual(result["patterns"], ["גאגזבגבט"])
        for invalid in ({"terms": ["מרגלימ", "מרגלים"]}, {"terms": ["2026-02-30"]},
                        {"terms": ["0ABC"]}, {"width": 0}, {"vector": [0, 0, 0]},
                        {"minimum": 70, "maximum": 60}):
            self.assertEqual(self.post(**invalid).status_code, 422, invalid)

    def test_crop_uses_original_glyphs_and_blanks_without_wrap(self):
        params = {"width": 59, "height": 23, "layers": [{"x": 55, "y": 14, "z": 224}]}
        url = "/api/v1/search/volume/layers"
        result = self.client.post(url, json=params)
        self.assertEqual(result.status_code, 200)
        rows = result.json()[0]["rows"]
        self.assertEqual(len(rows), 13)
        self.assertTrue(rows[0][:4].strip())
        self.assertEqual(rows[0][4:], " " * 9)
        self.assertEqual(rows[1:], [" " * 13] * 12)
        params["layers"][0]["z"] = 225
        self.assertEqual(self.client.post(url, json=params).status_code, 422)

    def test_shuffle_repeats_identical_experiment_and_is_reproducible(self):
        sample = "אבגד"*50
        with patch("app.main.verified_corpus", return_value=SimpleNamespace(text=sample)):
            query = dict(terms=["אבג", "בגד"], width=10, height=5, maximum=3, trials=3)
            first = self.post(**query).json()
            self.assertEqual(first, self.post(**query).json())
            control = first["control"]
            self.assertEqual(len(control["crossings"]), 3)
            self.assertEqual(control["seed"], 1729)
            self.assertGreater(first["crossings"], max(control["crossings"]))
            self.assertEqual(control["tail"], 0.25)

    def test_gate_and_experiment_limits(self):
        running = Barrier(3, timeout=5)
        finish = Event()

        def pause(*args):
            running.wait()
            finish.wait(timeout=5)
            return {}

        with patch("app.main.experiment", side_effect=pause), ThreadPoolExecutor(2) as pool:
            tasks = [pool.submit(self.post) for _ in range(2)]
            try:
                running.wait()
                self.assertEqual(self.post().status_code, 429)
            finally:
                finish.set()
            self.assertEqual([task.result().status_code for task in tasks], [200, 200])
        self.assertTrue(SEARCH_GATE.acquire(blocking=False))
        try:
            self.assertTrue(SEARCH_GATE.acquire(blocking=False))
            SEARCH_GATE.release()
        finally:
            SEARCH_GATE.release()
        self.assertEqual(self.post(trials=100).status_code, 422)
