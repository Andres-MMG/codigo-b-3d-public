from pathlib import Path
import unittest

from app.services.verse_context import (
    _build_verified_crosswalk,
    _lookup_positions,
    lookup_verses,
)

ROOT = Path(__file__).resolve().parents[3]


def reader_verse(chapter: int, verse: int, text: str) -> dict:
    return {"book": "genesis", "chapter": chapter, "verse": verse, "text": text}


class VerseContextTests(unittest.TestCase):
    def test_exact_unique_complete_verses_map_positions_inclusively(self):
        crosswalk = _build_verified_crosswalk(
            "אבגדהוזחטיכלמ",
            [reader_verse(1, 1, "אבגדה"), reader_verse(1, 2, "וזחטי")],
        )

        self.assertEqual(
            _lookup_positions(crosswalk, [1, 5, 6, 10, 11]),
            [
                {"book": "genesis", "chapter": 1, "verse": 1, "start": 1, "end": 5},
                {"book": "genesis", "chapter": 1, "verse": 1, "start": 1, "end": 5},
                {"book": "genesis", "chapter": 1, "verse": 2, "start": 6, "end": 10},
                {"book": "genesis", "chapter": 1, "verse": 2, "start": 6, "end": 10},
                None,
            ],
        )
        self.assertEqual(
            _lookup_positions(crosswalk, [10, 1]),
            [
                {"book": "genesis", "chapter": 1, "verse": 2, "start": 6, "end": 10},
                {"book": "genesis", "chapter": 1, "verse": 1, "start": 1, "end": 5},
            ],
        )

    def test_ambiguous_short_overlapping_and_out_of_order_reader_verses_are_rejected(self):
        self.assertEqual(
            _build_verified_crosswalk("אבגדהאבג", [reader_verse(1, 1, "אבג")]),
            (),
        )
        self.assertEqual(
            _build_verified_crosswalk("אבגד", [reader_verse(1, 1, "אב")]),
            (),
        )
        self.assertEqual(
            _build_verified_crosswalk("אבגד", [reader_verse(1, 1, "טיכ")]),
            (),
        )
        self.assertEqual(
            _build_verified_crosswalk(
                "אבגדהוז",
                [reader_verse(1, 1, "אבגדה"), reader_verse(1, 2, "גדהוז")],
            ),
            (),
        )
        self.assertEqual(
            _build_verified_crosswalk(
                "אבגדהוז",
                [reader_verse(1, 1, "הוז"), reader_verse(1, 2, "אבג")],
            ),
            (),
        )

    def test_malformed_or_missing_data_fails_closed(self):
        self.assertEqual(
            _build_verified_crosswalk("אבגדה", [{"book": "genesis", "chapter": 1, "verse": 1}]),
            (),
        )
        self.assertEqual(lookup_verses(Path(self.id()), [1, 0, -1]), [None, None, None])

    def test_real_verified_sources_provide_typical_genesis_context(self):
        result = lookup_verses(ROOT, [1, 28, 81, 103, 104])

        self.assertEqual(result[:2], [
            {"book": "genesis", "chapter": 1, "verse": 1, "start": 1, "end": 28},
            {"book": "genesis", "chapter": 1, "verse": 1, "start": 1, "end": 28},
        ])
        self.assertEqual(result[2:4], [
            {"book": "genesis", "chapter": 1, "verse": 3, "start": 81, "end": 103},
            {"book": "genesis", "chapter": 1, "verse": 3, "start": 81, "end": 103},
        ])
        self.assertIsNotNone(result[4])

    def test_nested_overlaps_do_not_leave_an_unverified_suffix_label(self):
        verses = [reader_verse(1, 1, "אבגדהוזחטי"), reader_verse(1, 2, "בגד"), reader_verse(1, 3, "וזח")]
        self.assertEqual(_build_verified_crosswalk("אבגדהוזחטי", verses), ())


if __name__ == "__main__":
    unittest.main()
