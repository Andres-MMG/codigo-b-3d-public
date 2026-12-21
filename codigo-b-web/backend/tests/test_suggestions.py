from pathlib import Path
import unittest

from fastapi.testclient import TestClient
from app.main import app


class SuggestionTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.window = {"position": 67608, "distance": 8429, "length": 7}

    def test_automatic_spanish_english_and_initials_use_the_manual_transcription(self):
        for mode, source in [("adjacent", self.window),
                             ("stride", {"position": 63353, "distance": 1357, "length": 7})]:
            result = self.client.post("/api/v1/search/suggestions", json={"window": source, "mode": mode})
            self.assertEqual(result.status_code, 200)
            data = result.json()
            hits = data["suggestions"]
            self.assertGreater(data["terms"], 300)
            examples = [("EEUU", "sigla"), ("HOME", "en")] if mode == "adjacent" else [("CASA", "es")]
            for label, language in examples:
                item = next(i for i in hits if i["label"] == label and i["language"] == language)
                payload = {"pattern": label, "language": "latin"}
                if mode == "adjacent":
                    manual = self.client.post("/api/v1/search/secondary", json={**payload, "window": source}).json()
                else:
                    manual = self.client.post("/api/v1/search/associations", json={**payload, "windows": [source]}).json()[0]
                self.assertEqual(item["word"], manual["pattern"])
                self.assertIn(item["cells"], manual["paths"])
            if mode == "adjacent":
                self.assertNotIn("CASA", [i["label"] for i in hits])

    def test_catalog_returns_only_editorial_labels_and_preserves_archive_keys(self):
        result = self.client.get("/api/v1/search/readings")
        self.assertEqual(result.status_code, 200)
        data = result.json()
        self.assertIn("sus padres", data["glosses"]["אבתמ"])
        self.assertEqual(data["fragments"]["להיכ"], "אלהיך")
        self.assertIn("Salmos", data["books"])

    def test_other_book_vocabulary_does_not_replace_the_primary_matrix(self):
        from app.services.suggestions import candidates, scan_terms
        root = Path(__file__).resolve().parents[3]
        before = self.client.post("/api/v1/search/matrix", json=self.window).json()
        items = scan_terms(["ירביצני"], ["0:3"], "adjacent", candidates(root, 4))
        found = next(item for item in items if item["language"] == "book" and "Salmos" in item["label"])
        self.assertEqual(found["cells"], [f"0:{i}" for i in range(7)])
        self.assertEqual(found["crossings"], ["0:3"])
        self.assertEqual(before, self.client.post("/api/v1/search/matrix", json=self.window).json())
