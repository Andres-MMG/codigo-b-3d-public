import json
from pathlib import Path
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app
from app.services.data_loader import PENTA_LENGTH, PENTA_SHA256


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def search(self, **changes):
        payload = {"pattern": "בראשית", "language": "hebrew", "maxSkip": 1}
        payload.update(changes)
        return self.client.post("/api/v1/search/els", json=payload)

    def test_health(self):
        self.assertEqual(self.client.get("/health").json(), {"status": "ok"})

    def test_complete_bitcoin_api_all_records_and_lazy_payload(self):
        response = self.search(pattern="BITCOIN", language="latin", maxSkip=10000)
        self.assertEqual(response.status_code, 200)
        body = response.json()
        reference = json.loads((Path(__file__).resolve().parents[3] / "analysis/legacy/native/model-06/results.json").read_text(encoding="utf-8"))["cases"][0]
        self.assertEqual([(hit["startPosition"], hit["skip"]) for hit in body["results"]],
                         [(hit["position"], hit["distance"]) for hit in reference["records"]])
        self.assertFalse(body["meta"]["partial"])
        self.assertEqual(body["meta"]["returnedMatches"], 11)
        self.assertEqual(body["meta"]["input"]["displayUnits"], [239, 233, 229, 246, 250, 233, 225])
        self.assertEqual(body["meta"]["input"]["logicalDisplay"], "ביתצוין")
        self.assertLessEqual(sum(hit.get("matrix") is not None for hit in body["results"]), 1)
        self.assertLess(len(response.content), 40000)
        for hit, witness in zip(body["results"], reference["witnesses"]):
            self.assertEqual(hit["witness"], {"p": witness["p"], "q": witness["q"], "signedStep": witness["signed_step"]})

    def test_canonical_metadata_raw_matrix_and_no_fake_context(self):
        body = self.search().json()
        result, meta = body["results"][0], body["meta"]
        self.assertEqual(result["startPosition"], 1)
        self.assertEqual(result["letterPositions"], [1, 2, 3, 4, 5, 6])
        self.assertEqual(meta["corpus"]["sha256"], PENTA_SHA256)
        self.assertEqual(meta["corpus"]["length"], PENTA_LENGTH)
        self.assertFalse(meta["corpus"]["verseMappingVerified"])
        self.assertNotIn("totalMatches", meta)
        self.assertNotIn("context", result)
        self.assertNotIn("statistics", result)
        self.assertEqual(len(result["matrix"]["rows"]), 31)
        self.assertTrue(all(len(row) == 41 for row in result["matrix"]["rows"]))
        self.assertFalse(meta["partial"])

    def test_native_cap_duplicates_and_selected_matrix_endpoint(self):
        body = self.search(pattern="אבא", maxSkip=100).json()
        self.assertEqual(len(body["results"]), 10000)
        self.assertEqual(body["meta"]["reason"], "native_cap")
        self.assertTrue(body["meta"]["partial"])
        self.assertEqual(len({hit["id"] for hit in body["results"]}), 10000)
        hit = body["results"][-1]
        matrix = self.client.post("/api/v1/search/matrix", json={"position": hit["startPosition"], "distance": hit["skip"], "length": 3})
        self.assertEqual(matrix.status_code, 200)
        self.assertEqual(len(matrix.json()["matrix"]["rows"]), 31)
        self.assertEqual(matrix.json()["status"], "available")

    def test_limits_are_honest_and_lower_client_cap_is_extension(self):
        body = self.search(pattern="אבא", maxSkip=100, maxResults=2).json()
        self.assertEqual(body["meta"]["reason"], "result_limit")
        self.assertEqual(len(body["results"]), 2)
        with patch("app.main.SEARCH_GATE") as gate:
            gate.acquire.return_value = False
            self.assertEqual(self.search().status_code, 429)

    def test_modes_length_domains_and_invalid_requests(self):
        self.assertEqual(self.search(pattern="נןא", patternMode="next").json()["meta"]["input"]["searchPattern"], "ןןב")
        for pattern, language in (("אב", "hebrew"), ("א" * 26, "hebrew"), ("X" * 13, "latin"), ("A\tBC", "latin")):
            self.assertEqual(self.search(pattern=pattern, language=language).status_code, 422)
        for fields in ({"secondaryPattern": "משה"}, {"searchIn": "genesis"}, {"minSkip": 2}, {"minSkip": 0}, {"maxSkip": 10001}, {"maxResults": 10001}, {"maxResults": 0}):
            self.assertEqual(self.search(**fields).status_code, 422)
        for fields in ({"position": 0, "distance": 1, "length": 3}, {"position": 1, "distance": 10001, "length": 3}):
            self.assertEqual(self.client.post("/api/v1/search/matrix", json=fields).status_code, 422)

    def test_corpus_failure_is_503_not_reader_fallback(self):
        with patch("app.main.load_canonical_corpus", side_effect=ValueError("Corpus PENTA.H no verificado")):
            self.assertEqual(self.search().status_code, 503)


if __name__ == "__main__":
    unittest.main()
