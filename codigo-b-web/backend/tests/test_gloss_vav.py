from __future__ import annotations

from pathlib import Path
import unittest

from app.services.transliteration import normalize_hebrew


GLOSSARY_PATH = Path(__file__).resolve().parents[1] / "app" / "services" / "gloss_vav.tsv"


class VavGlossaryTests(unittest.TestCase):
    def test_entries_are_normalized_unique_and_substantive(self) -> None:
        lines = GLOSSARY_PATH.read_text(encoding="utf-8").splitlines()
        entries = [line for line in lines if line and not line.startswith("#")]
        parsed = [line.split("\t") for line in entries]

        self.assertEqual(1186, len(entries))
        self.assertTrue(all(len(parts) == 2 for parts in parsed))
        self.assertTrue(all(word == normalize_hebrew(word) for word, _ in parsed))
        self.assertEqual(len(entries), len({word for word, _ in parsed}))
        self.assertEqual([word for word, _ in parsed], sorted(word for word, _ in parsed))
        self.assertTrue(all(gloss.strip() and "placeholder" not in gloss.casefold()
                            for _, gloss in parsed))
        self.assertFalse(any("posible forma contextual" in gloss.casefold()
                             for _, gloss in parsed))

        glosses = dict(parsed)
        self.assertEqual("y mi padre", glosses["ואבי"])
        self.assertEqual("Jair", glosses["יאיר"])
        self.assertEqual("como los días de", glosses["כימי"])


if __name__ == "__main__":
    unittest.main()
