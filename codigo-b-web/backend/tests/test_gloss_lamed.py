from pathlib import Path
import unittest

from app.services.transliteration import normalize_hebrew


class LamedGlossTest(unittest.TestCase):
    def setUp(self) -> None:
        self.path = Path(__file__).parents[1] / "app" / "services" / "gloss_lamed.tsv"

    def test_editorial_tsv_is_normalized_distinct_and_substantive(self) -> None:
        lines = self.path.read_text(encoding="utf-8").splitlines()
        entries = [line for line in lines if line and not line.startswith("#")]
        self.assertEqual(len(entries), 1_135)

        keys: list[str] = []
        glosses: dict[str, str] = {}
        for line in entries:
            key, gloss = line.split("\t")
            self.assertIn(key[0], "למנסעפצקרשת")
            self.assertEqual(key, normalize_hebrew(key))
            self.assertTrue(gloss.strip())
            self.assertNotIn("\t", gloss)
            self.assertNotIn("fragmento de forma hebrea", gloss)
            self.assertNotIn("forma de", gloss)
            self.assertNotIn("plural de", gloss)
            keys.append(key)
            glosses[key] = gloss

        self.assertEqual(keys, sorted(keys))
        self.assertEqual(len(keys), len(set(keys)))
        self.assertIn("posible", " ".join(glosses.values()).casefold())
        self.assertEqual(glosses["לאבתמ"], "a sus padres")
        self.assertEqual(glosses["להגיד"], "anunciar")
        self.assertEqual(glosses["למבול"], "para el diluvio")
        self.assertEqual(glosses["לקחה"], "ella tomó")
        self.assertEqual(glosses["תרתמ"], "explorasteis")
        self.assertTrue(any("Amalec" in gloss for gloss in glosses.values()))
        self.assertTrue(any("ley" in gloss.casefold() for gloss in glosses.values()))
        self.assertTrue(any("sacrificio" in gloss.casefold() for gloss in glosses.values()))


if __name__ == "__main__":
    unittest.main()
