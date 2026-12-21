import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app, SEARCH_GATE


class VolumeSheetTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.payload = {"width": 59, "height": 23,
                        "positions": [71495, 70138, 68781, 67424, 66067, 64710, 63353]}

    def post(self, **changes):
        return self.client.post("/api/v1/search/volume/words", json={**self.payload, **changes})

    def test_ranked_sheets_for_each_contributing_letter(self):
        response = self.post()
        self.assertEqual(response.status_code, 200)
        sheets = response.json()
        self.assertEqual([s["z"] for s in sheets], list(range(52, 45, -1)))
        for sheet in sheets:
            self.assertLessEqual(len(sheet["items"]), 12)
            self.assertGreaterEqual(sheet["count"], len(sheet["items"]))
            for item in sheet["items"]:
                self.assertTrue(all((p-1)//1357 == sheet["z"] for p in item["positions"]))
                self.assertEqual(set(item["shared"]), set(item["positions"]) & set(self.payload["positions"]))
        self.assertTrue(any(item["shared"] for s in sheets for item in s["items"]))

    def test_limits_and_unavailable_dictionary_do_not_break_the_main_view(self):
        self.assertEqual(self.post(positions=[1, 2, 4]).status_code, 422)
        with SEARCH_GATE, SEARCH_GATE:
            self.assertEqual(self.post().status_code, 429)
        with patch("app.main.sheet_words", side_effect=OSError("private path")):
            failure = self.post()
            self.assertEqual(failure.status_code, 503)
            self.assertNotIn("private path", failure.text)
        self.assertEqual(self.client.get("/health").status_code, 200)
