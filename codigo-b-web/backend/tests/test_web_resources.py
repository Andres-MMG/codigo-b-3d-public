"""Checks for the public image; these tests need no original installation."""
from hashlib import sha256
import os
from unittest import TestCase
from unittest.mock import patch

from fastapi import HTTPException

from app import resource_routes as routes
from app.services.reader_glosses import supplements


class WebResourcesTests(TestCase):
    def test_public_edition_works_without_editorial_supplements(self):
        supplements.cache_clear()
        self.addCleanup(supplements.cache_clear)
        with patch("app.services.reader_glosses.Path.read_text", side_effect=FileNotFoundError):
            self.assertEqual(supplements(), {})

    def test_available_supplements_are_still_loaded(self):
        supplements.cache_clear()
        self.addCleanup(supplements.cache_clear)
        with patch("app.services.reader_glosses.Path.read_text",
                   side_effect=["בית\tcasa\n", FileNotFoundError, "", ""]):
            self.assertEqual(supplements(), {"בית": "casa"})

    def setUp(self):
        mode = patch.dict(os.environ, {"CODIGO_B_RESOURCE_MODE": "web"})
        mode.start()
        self.addCleanup(mode.stop)

    def test_web_font_serves_the_bundled_typeface_not_wehad(self):
        with patch.object(routes, "load_original_font", side_effect=FileNotFoundError), \
                patch.object(routes, "WEB_FONT", create=True) as font:
            font.read_bytes.return_value = b"\x00\x01\x00\x00web-font"
            response = routes.font_endpoint()
        self.assertEqual(response.media_type, "font/ttf")
        self.assertEqual(response.body, font.read_bytes.return_value)
        self.assertEqual(response.headers["etag"], '"' + sha256(response.body).hexdigest() + '"')

    def test_all_web_topics_and_initials_work_without_rtf(self):
        with patch.object(routes, "load_document", side_effect=FileNotFoundError):
            catalog = routes.catalog_endpoint()
            self.assertEqual(catalog["edition"], "web")
            self.assertEqual(len(catalog["help"]), 6)
            self.assertEqual(len(catalog["lexicon"]), 27)
            for item in catalog["help"] + catalog["lexicon"]:
                with self.subTest(resource=item["id"]):
                    doc = routes.document_endpoint(item["id"])
                    self.assertEqual(doc["source"]["sha256"], item["sha256"])
                    self.assertEqual(doc["noEntries"], item["noEntries"])
                    self.assertTrue(doc["paragraphs"])
                    self.assertEqual(doc["extraction"]["fontMode"], "unicode")
                    for paragraph in doc["paragraphs"]:
                        self.assertTrue(all(run["kind"] == "plain" for run in paragraph["runs"]))
            self.assertIn("Ver fechas", str(routes.document_endpoint("help-03")["paragraphs"]))
            self.assertIn("Explorar", str(routes.document_endpoint("help-00")["paragraphs"]))
            self.assertTrue(routes.document_endpoint("lexicon-enye")["noEntries"])
            rows = routes.document_endpoint("lexicon-a")["paragraphs"]
            self.assertGreaterEqual(len(rows), 14)
            self.assertTrue(any(row["runs"][0]["text"] == "a la tierra"
                                and row["runs"][-1]["text"] == "לארץ" for row in rows))
            self.assertTrue(all(row["runs"][-1]["lang"] == "he" for row in rows))

    def test_unknown_documents_stay_not_found(self):
        for key in ("../Wehad.ttf", "help-99", "lexicon-bogus"):
            with self.assertRaises(HTTPException) as caught:
                routes.document_endpoint(key)
            self.assertEqual(caught.exception.status_code, 404)

    def test_private_mode_does_not_substitute_corrupt_files(self):
        with patch.dict(os.environ, {"CODIGO_B_RESOURCE_MODE": "local"}), \
                patch.object(routes, "load_document", side_effect=ValueError), \
                patch.object(routes, "load_original_font", side_effect=ValueError):
            for action in (routes.font_endpoint, lambda: routes.document_endpoint("help-00")):
                with self.assertRaises(HTTPException) as caught:
                    action()
                self.assertEqual(caught.exception.status_code, 503)
