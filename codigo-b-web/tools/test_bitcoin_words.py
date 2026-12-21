import sys
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).parent))
from bitcoin_words import (  # noqa: E402
    BITCOIN_RECORDS,
    Occurrence,
    occurrence_row,
    render_html,
    association_paths,
    find_occurrences,
    parse_reader_lines,
    window_for_record,
)


class BitcoinWordsTests(unittest.TestCase):
    def test_window_uses_the_declared_centered_modulo_formula(self):
        window = window_for_record("0123456789", 1, 2, rows=3, columns=3)
        self.assertEqual(window[0][0], "6")
        self.assertEqual(window[1][1], "9")
        self.assertEqual(window[2][2], "2")

    def test_reader_bodies_are_reversed_and_final_forms_normalized(self):
        vocabulary = parse_reader_lines("genesis", ["01-ץלמ-תיב - 01"])
        entry = vocabulary["בית"]
        self.assertEqual(entry.display, "בית")
        self.assertEqual(entry.sources, (("genesis", 1, 1),))
        self.assertEqual(vocabulary["מלצ"].display, "מלץ")

    def test_adjacent_search_has_eight_directions_without_row_wrap(self):
        grid = ("אתתת", "תבתת", "תתגת", "תתתד")
        words = parse_reader_lines("genesis", ["01-דגבא - 01"])
        occurrences = find_occurrences(grid, words, minimum_length=3)
        east = next(item for item in occurrences if item.word == "אבגד")
        self.assertEqual((east.row, east.column, east.direction), (0, 0, "SE"))
        wrapped = find_occurrences(("אב", "גת"), parse_reader_lines("genesis", ["01-גבא - 01"]), minimum_length=3)
        self.assertFalse(wrapped)

    def test_crossings_are_marked_after_all_pages_are_scanned(self):
        grid = ("אבג", "דתת", "התת")
        words = parse_reader_lines("genesis", ["01-גבא - 01", "01-הדא - 02"])
        occurrences = find_occurrences(grid, words, minimum_length=3)
        self.assertTrue(any(item.crossings for item in occurrences))

    def test_records_are_one_based_and_complete(self):
        self.assertEqual(len(BITCOIN_RECORDS), 11)
        self.assertTrue(all(position > 0 and distance > 0 for position, distance in BITCOIN_RECORDS))

    def test_first_variable_stride_prefers_submitted_orientation_and_matches_final_forms(self):
        paths = association_paths(("ףסכה", "האבג", "אכדה", "אבסג", "אבגף"), {"הכספ", "גסכא", "אהאה"})
        self.assertEqual(paths["הכספ"], ((1, 0), (2, 1), (3, 2), (4, 3)))
        self.assertNotIn("אהאה", paths)
        self.assertEqual(association_paths(("ףסכה",), {"הכספ"})["הכספ"], ((0, 0), (0, 1), (0, 2), (0, 3)))

    def test_report_uses_normalized_glosses_and_csv_coordinates(self):
        item = Occurrence(2, 63353, 1357, 14, 8, "E", "הכספ", "הכסף", (), ((14, 8),))
        row = occurrence_row(item)
        self.assertIn("dinero", row["gloss"])
        page = render_html((("הכסף",),), [row], 1, 4)
        self.assertIn("o.row_base_0", page)
        self.assertIn("o.column_base_0", page)


if __name__ == "__main__":
    unittest.main()
