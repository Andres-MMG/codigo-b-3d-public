from pathlib import Path
import unittest

from app.services.discovery_lexicon import load_translations
from app.services.transliteration import normalize_hebrew

ROOT = Path(__file__).resolve().parents[3]


class DiscoveryLexiconTests(unittest.TestCase):
    def setUp(self):
        load_translations.cache_clear()
        self.translations = load_translations(ROOT)

    def test_verified_legacy_carriers_become_normalized_hebrew(self):
        self.assertIn("casa", self.translations[normalize_hebrew("בית")].casefold())
        self.assertTrue(
            {"dinero", "plata"} & set(self.translations[normalize_hebrew("כסף")].casefold().split())
        )
        self.assertIn("paz", self.translations[normalize_hebrew("שלום")].casefold())

    def test_editorial_glossary_covers_reader_forms_without_storing_source_text(self):
        reader_forms = _reader_forms()
        covered = reader_forms & self.translations.keys()
        self.assertGreaterEqual(len(covered), 4)
        self.assertGreaterEqual(len(reader_forms), 11236)

    def test_loader_is_cached_and_normalizes_final_forms(self):
        self.assertIs(self.translations, load_translations(ROOT))
        self.assertEqual(self.translations["כספ"], self.translations[normalize_hebrew("כסף")])


def _reader_forms() -> set[str]:
    import sys

    tools = ROOT / "codigo-b-web" / "tools"
    sys.path.insert(0, str(tools))
    try:
        from bitcoin_words import load_reader_vocabulary
        return set(load_reader_vocabulary(ROOT))
    finally:
        sys.path.remove(str(tools))


if __name__ == "__main__":
    unittest.main()
