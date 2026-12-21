import unittest
from pathlib import Path
from unittest.mock import patch

from app.services.word_discovery import Vocabulary


class SheetWordsTests(unittest.TestCase):
    def words(self, text, width, height, positions, display=None, translations=None):
        from app.services.volume_words import SheetRequest, sheet_words

        vocab = Vocabulary(
            display or {"אבגד": "אבגד", "בגד": "בגד"},
            translations or {"אבגד": "first"},
            set(),
            set(),
            4,
        )
        spellings = set(vocab.display) | {word[::-1] for word in vocab.display}
        vocab = Vocabulary(vocab.display, vocab.translations, spellings,
                           {word[:length] for word in spellings
                            for length in range(1, len(word) + 1)}, 4)
        with patch("app.services.volume_words.vocabulary", return_value=vocab), \
             patch("app.services.volume_words.fragments", return_value={"בגד": "fragment only"}):
            return sheet_words(Path("."), text, SheetRequest(
                width=width, height=height, positions=positions,
            ))

    def test_rejects_non_straight_or_non_canonical_primary_positions(self):
        from app.services.volume_words import SheetRequest, sheet_words

        with self.assertRaises(ValueError):
            SheetRequest(width=4, height=3, positions=[1, 2, 4])
        with self.assertRaises(ValueError):
            sheet_words(Path("."), "אב",
                        SheetRequest(width=4, height=3, positions=[1, 2, 3]))
        with self.assertRaises(ValueError):
            SheetRequest(width=True, height=3, positions=[1, 2, 3])

    def test_signed_primary_path_and_shared_positions_are_preserved(self):
        sheets = self.words("אבגד" + "הוזח" + "טיכל", 4, 3, [12, 8, 4],
                            display={"דגבא": "דגבא", "אבגד": "אבגד"})

        self.assertEqual([sheet["z"] for sheet in sheets], [0])
        match = next(item for item in sheets[0]["items"] if item["word"] == "אבגד")
        self.assertEqual(match["positions"], [1, 2, 3, 4])
        self.assertEqual(match["letters"], "אבגד")
        self.assertEqual(match["shared"], [4])

    def test_does_not_wrap_rows_or_pad_an_incomplete_last_sheet(self):
        sheets = self.words("אבגדהו", 4, 2, [1, 2, 3], display={"גדהו": "גדהו"})

        self.assertEqual(sheets[0]["count"], 0)
        self.assertEqual(sheets[0]["items"], [])

    def test_ranks_crossing_translation_length_and_proximity_deterministically(self):
        text = "אבגדאבגדהווזחט"
        sheets = self.words(text, 8, 2, [1, 2, 3],
                            display={"אבגד": "אבגד", "הווז": "הווז", "וזחט": "וזחט"},
                            translations={"הווז": "translated"})

        items = sheets[0]["items"]
        self.assertEqual(items[0]["word"], "אבגד")
        self.assertEqual(items[1]["word"], "הווז")
        self.assertEqual([item["word"] for item in items], [item["word"] for item in self.words(
            text, 8, 2, [1, 2, 3],
            display={"אבגד": "אבגד", "הווז": "הווז", "וזחט": "וזחט"},
            translations={"הווז": "translated"},
        )[0]["items"]])

    def test_caps_to_twelve_distinct_representative_spellings(self):
        display = {f"א{letter}בג": f"א{letter}בג" for letter in "בגדהוזחטיכלמנ"}
        text = "".join(display)
        sheets = self.words(text, len(text), 2, [1, 2, 3], display=display)

        self.assertGreaterEqual(sheets[0]["count"], len(display))
        self.assertEqual(len(sheets[0]["items"]), 12)
        self.assertEqual(len({item["word"] for item in sheets[0]["items"]}), 12)

    def test_actual_bitcoin_path_returns_only_its_real_sheets(self):
        from app.services.data_loader import load_canonical_corpus
        from app.services.volume_words import SheetRequest, sheet_words

        root = Path(__file__).resolve().parents[3]
        corpus = load_canonical_corpus(root).text
        positions = [71495, 70138, 68781, 67424, 66067, 64710, 63353]
        sheets = sheet_words(root, corpus, SheetRequest(width=59, height=23, positions=positions))

        self.assertEqual([sheet["z"] for sheet in sheets], [52, 51, 50, 49, 48, 47, 46])
        self.assertEqual([sheet["count"] for sheet in sheets], [981, 914, 989, 1034, 996, 1007, 941])
        self.assertTrue(all(sheet["count"] >= len(sheet["items"]) for sheet in sheets))
        self.assertTrue(all(len(sheet["items"]) <= 12 for sheet in sheets))

    def test_partial_sheet_counts_each_adjacent_reading_once(self):
        sheet, = self.words("אבגדהו", 4, 2, [1, 2, 3], display={"אבגד": "אבגד"})
        self.assertEqual(sheet["count"], 1)
        self.assertEqual(sheet["items"][0]["positions"], [1, 2, 3, 4])
