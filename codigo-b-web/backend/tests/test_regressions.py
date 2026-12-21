import unittest
from pathlib import Path

from app.services.data_loader import load_hebrew_torah
from app.services.transliteration import (
    get_base_patterns,
    normalize_hebrew,
    transcribe_latin,
)


ROOT = Path(__file__).resolve().parents[3]


class RegressionTests(unittest.TestCase):
    def test_canonical_search_never_uses_reader_offsets(self):
        text, index_map, _ = load_hebrew_torah(ROOT, "pentateuch")
        self.assertEqual(len(text), 304858)
        self.assertEqual(len(index_map), 0, "Reader offsets are not PENTA.H verse offsets")

    def test_normalization_keeps_consonants_not_hebrew_punctuation(self):
        self.assertEqual(normalize_hebrew("שָׁלוֹם־ךםןףץ׃"), "שלומכמנפצ")

    def test_latin_transliteration_has_no_word_specific_override(self):
        self.assertEqual(
            get_base_patterns("JESUS", "latin"),
            [transcribe_latin("JESUS")],
        )


if __name__ == "__main__":
    unittest.main()
