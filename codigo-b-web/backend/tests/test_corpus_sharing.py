import unittest
from hashlib import sha256
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app
from app.services import data_loader as loader

ROOT = Path(__file__).resolve().parents[3]
PACKED = ROOT / "Instalación/Penta._"


def sharing_error():
    error = PermissionError("sharing violation")
    error.winerror = 32
    return error


class CorpusSharingTests(unittest.TestCase):
    def setUp(self):
        loader.load_canonical_corpus.cache_clear()
        self.addCleanup(loader.load_canonical_corpus.cache_clear)

    def test_locked_original_uses_verified_installation_in_memory(self):
        before = sha256(PACKED.read_bytes()).hexdigest()
        with patch.object(loader, "_read_installed", side_effect=sharing_error()):
            response = TestClient(app).post("/api/v1/search/els", json={"pattern": "בראשית", "maxSkip": 1})
        self.assertEqual(response.status_code, 200, response.text[:100])
        data = response.json()
        self.assertEqual(data["meta"]["corpus"]["sourceFile"], "Instalación/Penta._")
        self.assertEqual(data["meta"]["corpus"]["sha256"], loader.PENTA_SHA256)
        self.assertEqual(data["results"][0]["letterPositions"], [1, 2, 3, 4, 5, 6])
        self.assertEqual(sha256(PACKED.read_bytes()).hexdigest(), before)

    def test_permission_denial_missing_and_wrong_hash_do_not_trigger_fallback(self):
        for exc in (FileNotFoundError(), PermissionError("access denied")):
            with patch.object(loader, "_read_installed", side_effect=exc):
                with self.assertRaises(type(exc)):
                    loader.load_canonical_corpus(ROOT)
        with patch.object(loader, "_read_installed", return_value=b"invalid"):
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                loader.load_canonical_corpus(ROOT)

    def test_bad_or_missing_packed_copy_fails_without_publishing_paths(self):
        for error in (FileNotFoundError("private-path"), ValueError("invalid")):
            with patch.object(loader, "_read_installed", side_effect=sharing_error()), \
                 patch.object(loader, "read_packed_corpus", side_effect=error):
                response = TestClient(app).post("/api/v1/search/els", json={"pattern": "בראשית", "maxSkip": 1})
            self.assertEqual(response.status_code, 503)
            self.assertNotIn("private-path", response.text)
            self.assertIn("PENTA.H", response.json()["detail"])
        with patch.object(loader, "_read_installed", side_effect=sharing_error()), \
             patch.object(loader, "read_packed_corpus", return_value=b"?" * loader.PENTA_LENGTH):
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                loader.load_canonical_corpus(ROOT)

    def test_installed_bytes_remain_preferred(self):
        raw = loader.read_packed_corpus(PACKED)
        with patch.object(loader, "_read_installed", return_value=raw), \
             patch.object(loader, "read_packed_corpus", side_effect=AssertionError):
            corpus = loader.load_canonical_corpus(ROOT)
        self.assertEqual(corpus.source_file, loader.PENTA_RELATIVE_PATH)
        self.assertEqual(corpus.raw_text.encode("cp1255"), raw)
