from unittest import TestCase
from fastapi.testclient import TestClient

from app.main import app


class MatrixStudyTests(TestCase):
    def test_reference_batch_preserves_individual_results_and_bounds_work(self):
        window = {"position": 134885, "distance": 5058, "length": 7}
        terms = [{"pattern": word, "language": "latin"} for word in ("CRIMEN", "YUAN", "ESPAÑA")]
        terms.append({"pattern": "תשפ", "language": "hebrew"})
        url = "/api/v1/search/associations"
        expected = [self.client.post(url, json={**t, "windows": [window], "includeAdjacent": True}).json()[0]
                    for t in terms]
        batch = self.client.post(url + "/sheet", json={"window": window, "terms": terms})
        self.assertEqual(batch.status_code, 200)
        self.assertEqual(batch.json(), expected)
        self.assertEqual([len(hit["paths"]) for hit in batch.json()], [1, 2, 0, 1])
        for rejected in ([], terms[:1] * 26):
            response = self.client.post(url + "/sheet", json={"window": window, "terms": rejected})
            self.assertEqual(response.status_code, 422)

    def setUp(self):
        self.client = TestClient(app)
        self.window = {"position": 1, "distance": 1, "length": 6}

    def test_requested_words_keep_the_desktop_hit_and_add_other_adjacent_paths_once(self):
        window = {"position": 134885, "distance": 5058, "length": 7}
        url = "/api/v1/search/associations"
        query = {"pattern": "YUAN", "language": "latin", "windows": [window]}
        legacy = [["0:17", "3:22", "6:27", "9:32"]]
        self.assertEqual(self.client.post(url, json=query).json()[0]["paths"], legacy)
        query["includeAdjacent"] = True
        result = self.client.post(url, json=query).json()[0]
        self.assertEqual(result["paths"], legacy + [["25:34", "24:35", "23:36", "22:37"]])
        self.assertEqual(result["intersections"], [])
        query["pattern"] = "CRIMEN"
        self.assertEqual(self.client.post(url, json=query).json()[0]["paths"],
                         [[f"5:{column}" for column in range(11, 17)]])

    def test_associations_preserve_order_duplicates_missing_hits_and_crossings(self):
        url = "/api/v1/search/associations"
        payload = {"windows": [self.window, self.window], "pattern": "בראשית"}
        response = self.client.post(url, json=payload)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()), 2)
        self.assertEqual(response.json()[0], response.json()[1])
        self.assertEqual(response.json()[0]["intersections"], [f"15:{c}" for c in range(17, 23)])
        miss = self.client.post(url, json={**payload, "pattern": "ז" * 25})
        self.assertEqual(miss.json(), [{"pattern": "ז" * 25, "paths": [], "intersections": []}] * 2)
        for bad in [{"windows": []}, {"windows": [self.window] * 33}, {"pattern": "אב"}]:
            self.assertEqual(self.client.post(url, json={**payload, **bad}).status_code, 422)

    def test_secondary_only_within_selected_primary_and_no_row_wrap(self):
        from app.services.study import find_lines
        self.assertEqual(find_lines(["אבג", "דהו", "זחט"], "גדה"), [])
        self.assertEqual(find_lines(["אבג", "דהו", "זחט"], "אהט"), [["0:0", "1:1", "2:2"]])
        self.assertEqual(find_lines(["אבג", "דהו", "זחט"], "טוא"), [])
        self.assertEqual(find_lines(["אבג", "דהו", "זחט"], "חדא"), [])
        self.assertEqual(find_lines(["אבג", "דהו", "זחט"], "גבא"), [["0:2", "0:1", "0:0"]])
        self.assertEqual(find_lines(["אבך"], "אבכ"), [["0:0", "0:1", "0:2"]])

    def test_secondary_api_intersections_and_transcription(self):
        path = "/api/v1/search/secondary"
        for word, language in [("ברא", "hebrew"), ("ARB", "latin")]:
            response = self.client.post(path, json={"window": self.window, "pattern": word, "language": language})
            self.assertEqual(response.status_code, 200, response.text[:120])
            data = response.json()
            self.assertEqual(data["pattern"], "ברא")
            self.assertIn(["15:17", "15:18", "15:19"], data["paths"])
            self.assertIn("15:17", data["intersections"])
        for bad in [{"window": self.window, "pattern": "אב"}, {"window": {**self.window, "length": 26}, "pattern": "ברא"}]:
            self.assertEqual(self.client.post(path, json=bad).status_code, 422)

    def test_reader_verse_evidence_is_separate_and_bounded(self):
        url = "/api/v1/search/verses"
        data = self.client.post(url, json={"positions": [1, 28, 1]})
        self.assertEqual(data.status_code, 200)
        self.assertEqual(data.json(), [{"book": "genesis", "chapter": 1, "verse": 1, "start": 1, "end": 28}] * 3)
        for bad in [[], [0], [304859], [1] * 26]:
            self.assertEqual(self.client.post(url, json={"positions": bad}).status_code, 422)
