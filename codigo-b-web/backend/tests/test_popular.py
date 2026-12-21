"""Only complete, canonical, public example inputs may be reused."""
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import main
from app.services.data_loader import CanonicalCorpus


class PopularTests(TestCase):
    def setUp(self):
        self.payload = {"pattern": "COVID19", "language": "latin"}
        self.outcome = SimpleNamespace(hits=[], partial=False, reason=None, work_units=1, orientation_reversed=False)
        api = FastAPI()
        api.post("/els")(main.search_endpoint)
        self.client = TestClient(api)
        patches = [
            patch.object(main, "POPULAR_RESULTS", {}, create=True),
            patch.object(main, "verified_corpus", return_value=CanonicalCorpus("אבג" * 50, "synthetic")),
            patch.object(main, "search_els", return_value=self.outcome),
        ]
        for mock in patches:
            self.search = mock.start()
            self.addCleanup(mock.stop)

    def post(self, changes=None):
        response = self.client.post("/els", json=self.payload | (changes or {}))
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def test_only_the_exact_public_example_is_reused(self):
        original = self.post()
        repeated = self.post()
        self.assertEqual(original["results"], repeated["results"])
        self.assertEqual(self.search.call_count, 1)
        for change in ({"pattern":"PERSONAL"}, {"maxSkip":9999}, {"direction":"backward"}):
            self.post(change)
            self.post(change)
        self.assertEqual(self.search.call_count, 7)
        self.assertEqual(len(main.POPULAR_RESULTS), 1)

    def test_partial_results_are_never_reused(self):
        self.outcome.partial = True
        self.assertTrue(self.post()["meta"]["partial"])
        self.outcome.partial = False
        self.assertFalse(self.post()["meta"]["partial"])
        self.assertEqual(self.search.call_count, 2)
