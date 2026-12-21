"""Format and editorial smoke checks for the early-Hebrew glossary supplement."""

from __future__ import annotations

from pathlib import Path
import unittest

from app.services.transliteration import normalize_hebrew


GLOSSARY_PATH = Path(__file__).parents[1] / "app" / "services" / "gloss_aleph.tsv"


class GlossAlephTest(unittest.TestCase):
    def test_entries_are_normalized_sorted_and_substantive(self) -> None:
        entries: dict[str, str] = {}
        for raw_line in GLOSSARY_PATH.read_text(encoding="utf-8").splitlines():
            if not raw_line or raw_line.startswith("#"):
                continue
            self.assertEqual(raw_line.count("\t"), 1)
            word, gloss = raw_line.split("\t", maxsplit=1)
            self.assertEqual(word, normalize_hebrew(word))
            self.assertIn(word[0], "אבגדהזחט")
            self.assertTrue(gloss.strip())
            self.assertNotIn(word, entries)
            entries[word] = gloss

        self.assertEqual(list(entries), sorted(entries))
        self.assertEqual(len(entries), 1006)
        self.assertEqual(entries["אבות"], "padres / antepasados")
        self.assertEqual(entries["באור"], "en la luz / en el fuego")
        self.assertEqual(entries["גוימ"], "naciones")
        self.assertEqual(entries["חטאו"], "pecaron")
        self.assertEqual(entries["טהרתו"], "su purificación")
        self.assertEqual(entries["איביו"], "sus enemigos")
        self.assertEqual(entries["בגדו"], "su vestido / traicionaron")
        self.assertEqual(entries["בעתמ"], "a su tiempo")
        self.assertEqual(entries["האלת"], "estas / las maldiciones")
        self.assertEqual(entries["הכות"], "golpear")
        self.assertEqual(entries["חכמי"], "sabios de")
        self.assertEqual(entries["הנביא"], "el profeta")

        prohibited_prefixes = ("el/la ", "forma de ", "plural de ", "en / con / por ")
        self.assertFalse(
            [gloss for gloss in entries.values() if gloss.startswith(prohibited_prefixes)]
        )
