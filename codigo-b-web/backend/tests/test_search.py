from itertools import product
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from app.services.data_loader import (
    PENTA_LENGTH,
    PENTA_SHA256,
    load_canonical_corpus,
    load_reader_book,
)
from app.services.els import MAX_RESULTS, MAX_WORK_UNITS, search_els
from app.services.matrix_view import build_matrix_view
from app.services.pattern_modes import transform_pattern
from app.services.transliteration import normalize_hebrew, normalize_latin
from test_native_search import native_oracle, records

ROOT = Path(__file__).resolve().parents[3]


class ElsTests(unittest.TestCase):
    def test_forward_includes_first_and_last_possible_window(self):
        outcome = search_els("אבגדהאבג", "אבג", 1, 1, "forward")
        self.assertEqual([hit["positions"] for hit in outcome.hits], [[0, 1, 2], [5, 6, 7]])
        self.assertFalse(outcome.partial)

    def test_backward_has_descending_positions(self):
        outcome = search_els("גבא", "אבג", 1, 1, "backward")
        self.assertEqual(outcome.hits[0]["positions"], [2, 1, 0])
        self.assertEqual(outcome.hits[0]["sequence"], "אבג")

    def test_both_directions(self):
        outcome = search_els("אבגגבא", "אבג", 1, 1, "both")
        self.assertEqual([(hit["start"], hit["direction"]) for hit in outcome.hits], [(0, "forward"), (3, "backward")])

    def test_skip_two_and_exact_final_boundary(self):
        outcome = search_els("אדבדג", "אבג", 2, 2, "forward")
        self.assertEqual(outcome.hits[0]["positions"], [0, 2, 4])

    def test_no_wrap_or_negative_index_matches(self):
        for direction in ("forward", "backward", "both"):
            self.assertEqual(search_els("אבג", "גאב", 1, 3, direction).hits, [])

    def test_pattern_larger_than_text_and_impossible_skip(self):
        self.assertEqual(search_els("אב", "אבג", 1, 3, "both").hits, [])
        self.assertEqual(search_els("אבג", "אבג", 2, 10000, "both").hits, [])

    def test_matches_independent_exhaustive_tiny_oracle(self):
        for letters in product("אב", repeat=5):
            text = "".join(letters)
            for pattern_letters in product("אב", repeat=3):
                pattern = "".join(pattern_letters)
                for direction in ("forward", "backward", "both"):
                    expected = native_oracle(text, pattern, 3, direction=direction)
                    outcome = search_els(text, pattern, 1, 3, direction)
                    self.assertEqual(records(outcome), expected)
                    self.assertFalse(outcome.partial)

    def test_result_cap_returns_deterministic_prefix_not_total(self):
        full = search_els("א" * 10, "אאא", 1, 3, "both")
        limited = search_els("א" * 10, "אאא", 1, 3, "both", max_results=2)
        self.assertEqual(limited.hits, full.hits[:2])
        self.assertTrue(limited.partial)
        self.assertEqual(limited.reason, "result_limit")

    def test_work_budget_bounds_even_misses(self):
        first = search_els("אב" * 10, "אבא", 1, 10, "both", work_limit=5)
        second = search_els("אב" * 10, "אבא", 1, 10, "both", work_limit=5)
        self.assertEqual(first, second)
        self.assertTrue(first.partial)
        self.assertEqual(first.reason, "work_limit")
        self.assertEqual(first.work_units, 5)

    def test_cannot_bypass_hard_limits(self):
        for kwargs in ({"work_limit": MAX_WORK_UNITS + 1}, {"max_results": MAX_RESULTS + 1}, {"max_results": 0}):
            with self.assertRaises(ValueError):
                search_els("אבג", "אבג", 1, 1, "forward", **kwargs)

    def test_native_matrix_is_fixed_size_even_for_large_skip(self):
        matrix = build_matrix_view("א" * 304858, 101, 10000, 3)
        self.assertEqual(len(matrix["rows"]), 31)
        self.assertTrue(all(len(row) == 41 for row in matrix["rows"]))
        self.assertEqual(len(matrix["highlightPrimaryCells"]), 3)

    def test_matrix_highlights_preserve_letters_and_logical_columns(self):
        text = "אבגדהוזחטיכלמנסעפצקרשת" * 500
        for position, skip in ((1, 1), (5, 27), (125, 100)):
            with self.subTest(position=position):
                matrix = build_matrix_view(text, position, skip, 3)
                for offset, key in enumerate(matrix["highlightPrimaryCells"]):
                    row, column = map(int, key.split(":"))
                    absolute = position - 1 + offset * skip
                    self.assertEqual(matrix["rows"][row][column], text[absolute])
                self.assertEqual(matrix["highlightSecondaryCells"], [])


class CorpusAndTransformTests(unittest.TestCase):
    def test_exact_real_corpus_hash_length_and_skip_one_fixture(self):
        corpus = load_canonical_corpus(ROOT)
        self.assertEqual(corpus.sha256, PENTA_SHA256)
        self.assertEqual(len(corpus.text), PENTA_LENGTH)
        self.assertEqual(corpus.encoding, "cp1255")
        self.assertEqual(corpus.text[:6], "בראשית")
        self.assertEqual(len(corpus.raw_text), PENTA_LENGTH)
        self.assertEqual(normalize_hebrew(corpus.raw_text), corpus.text)
        self.assertNotEqual(corpus.raw_text, corpus.text)
        outcome = search_els(corpus.text, "בראשית", 1, 1, "forward")
        self.assertEqual(outcome.hits[0]["positions"], list(range(6)))

    def test_invalid_corpus_fails_helpfully_without_mutation(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            path = root / "install/DATOS/BIBLIA/PENTA.H"
            path.parent.mkdir(parents=True)
            original = "אבג".encode("cp1255")
            path.write_bytes(original)
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                load_canonical_corpus(root)
            self.assertEqual(path.read_bytes(), original)

    def test_reader_stays_separate_with_no_canonical_offsets(self):
        verses = load_reader_book(ROOT, "genesis")
        self.assertEqual((verses[0]["chapter"], verses[0]["verse"]), (1, 1))
        self.assertTrue(verses[0]["text"].startswith("בראשית"))
        self.assertNotIn("absolute", verses[0])

    def test_final_forms_and_marks(self):
        self.assertEqual(normalize_hebrew("ךםןףץ"), "כמנפצ")
        self.assertEqual(normalize_latin("Árbol 123!"), "ARBOL123")

    def test_hebrew_transform_fixtures(self):
        self.assertEqual(transform_pattern("אבג", "atbash"), "תשר")
        self.assertEqual(transform_pattern("תאב", "next"), "אבג")
        self.assertEqual(transform_pattern("אבת", "previous"), "תאש")
        self.assertEqual(transform_pattern("ךםןףץ", "standard"), "כמנפצ")


if __name__ == "__main__":
    unittest.main()
