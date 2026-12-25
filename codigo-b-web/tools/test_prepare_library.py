"""Regression tests for the reproducible public-edition library builder."""

from __future__ import annotations

import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from prepare_library import (
    DEFAULT_OUTPUT_DIRECTORY,
    EDITIONS,
    extract_gutenberg_body,
    extract_gita_verse_body,
    extract_ketiv_hebrew,
    normalize_english,
    normalize_hebrew,
    verify_catalog,
    write_catalog,
)


PINNED_CATALOG = {
    "torah-wlc": (304850, "5c3ff3074d37ce011b412d5a499c08dab8f8eee4e3a85b985852c2733b47dcfd"),
    "isaiah": (66888, "b65bd6c2e803798de7f2bdd96564498b7749538b915389057c3d48827602187c"),
    "joshua": (39807, "adad158f6c8ad076fb42fd3e719a1b9a8140463ed7f00805ab59b8eef9fa3fca"),
    "judges": (38944, "e5d823bd43f9c6f1478acc0a15f6ffe2fc8950075b06a548e53c0e59b47ec2d9"),
    "psalms": (78833, "77b42956b1d6415e4b997168940219aac3f9a0174b08f2dddb7f6e0582aeb272"),
    "proverbs": (26507, "78963d49bc8d6633c2f88bcbd67b0beec83500d6886b3c87f78b4541315da362"),
    "gita": (83585, "39280b48f07d99cb855ab452399aa839f0ee8c3829828a63573feb82c9faf588"),
    "dhammapada": (48856, "b5fa3a2480192dd3c2d492069d44704ba9afc77a50d156d1fae3b514b249142c"),
    "moby-dick": (932729, "e3b9fc1883051110c0305d1379d3c8f8b07079045e25786e5ac9f4b42e540547"),
}


class NormalizationTests(unittest.TestCase):
    def test_hebrew_removes_marks_and_folds_final_letters(self) -> None:
        self.assertEqual(normalize_hebrew("בְּרֵאשִׁ֖ית׃ מֶלֶךְ"), "בראשיתמלכ")

    def test_english_uses_ascii_uppercase_and_folds_diacritics(self) -> None:
        self.assertEqual(normalize_english("Bhagavad-gītā: l'été!"), "BHAGAVADGITALETE")

    def test_ketiv_policy_excludes_qere_reading(self) -> None:
        xml = """<osis><verse><w>מֶלֶךְ</w><seg type=\"x-ketiv\"><w>הִוא</w></seg><seg type=\"x-qere\"><w>הִיא</w></seg></verse></osis>"""
        self.assertEqual(extract_ketiv_hebrew(xml), "מלכהוא")

    def test_ketiv_policy_keeps_text_in_word_child_elements_and_tails(self) -> None:
        xml = """<osis><verse><w>שְׁמַ<seg type=\"x-large\">ע</seg>ךְ</w><note><rdg type=\"x-qere\"><w>שמע</w></rdg></note></verse></osis>"""
        self.assertEqual(extract_ketiv_hebrew(xml), "שמעכ")

    def test_gutenberg_extraction_drops_boilerplate_and_notes(self) -> None:
        source = """preamble\n*** START OF THE PROJECT GUTENBERG EBOOK SAMPLE ***\nTITLE\nCHAPTER I.\nCall me Ishmael.\n[Footnote: ignore this.]\n*** END OF THE PROJECT GUTENBERG EBOOK SAMPLE ***\ntrailer"""
        self.assertEqual(extract_gutenberg_body(source, "CHAPTER I."), "Call me Ishmael.")

    def test_gutenberg_extraction_can_skip_a_table_of_contents_entry(self) -> None:
        source = "CHAPTER 1. Loomings.\ncontents\nCHAPTER 1. Loomings.\nCall me Ishmael.\n*** END OF THE PROJECT GUTENBERG EBOOK SAMPLE ***"
        self.assertEqual(
            extract_gutenberg_body(source, "CHAPTER 1. Loomings.", start_offset=1), "Call me Ishmael."
        )

    def test_gita_extraction_excludes_footnote_markers_and_colophons(self) -> None:
        source = """CHAPTER I
First[FN#1] verse.
HERE ENDETH THE FIRST CHAPTER
  Entitled "Editorial heading"
  Or "Another description."
CHAPTER II
Last spake.
  HERE ENDS, WITH CHAPTER II.,
  THE BHAGAVAD-GITA
[FN#1]  Editorial note.
*** END OF THE PROJECT GUTENBERG EBOOK SAMPLE ***"""
        self.assertEqual(extract_gita_verse_body(source), "FIRSTVERSELASTSPAKE")


class CatalogTests(unittest.TestCase):
    def test_committed_catalog_pins_public_edition_coverage_and_integrity(self) -> None:
        catalog = json.loads((DEFAULT_OUTPUT_DIRECTORY / "catalog.json").read_text(encoding="utf-8"))
        self.assertEqual([item["id"] for item in catalog], list(PINNED_CATALOG))
        self.assertEqual(
            {item["id"]: (item["length"], item["sha256"]) for item in catalog}, PINNED_CATALOG
        )
        self.assertEqual(catalog[-1]["role"], "control")
        gita = (DEFAULT_OUTPUT_DIRECTORY / "gita.txt").read_text(encoding="utf-8")
        self.assertTrue(gita.endswith("SPAKE"))
        self.assertNotIn("HEREENDS", gita)
        self.assertTrue((DEFAULT_OUTPUT_DIRECTORY / "moby-dick.txt").read_text(encoding="utf-8").startswith("CALLMEISHMAEL"))
        verify_catalog(DEFAULT_OUTPUT_DIRECTORY)

    def test_catalog_has_all_requested_ids_and_hashes(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            output_directory = Path(temporary_directory)
            for edition in EDITIONS:
                (output_directory / f"{edition.identifier}.txt").write_text(
                    "אבג" if edition.language == "he" else "EDITION",
                    encoding="utf-8",
                    newline="",
                )
            write_catalog(output_directory)
            catalog = json.loads((output_directory / "catalog.json").read_text(encoding="utf-8"))
            self.assertEqual([item["id"] for item in catalog], [edition.identifier for edition in EDITIONS])
            self.assertEqual(catalog[0]["sha256"], hashlib.sha256("אבג".encode("utf-8")).hexdigest())
            self.assertTrue(all(item["length"] > 0 for item in catalog))
            verify_catalog(output_directory)
