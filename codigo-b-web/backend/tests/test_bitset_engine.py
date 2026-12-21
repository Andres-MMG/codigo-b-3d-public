from pathlib import Path
import unittest

from app.services.data_loader import load_canonical_corpus
from app.services.els import search_els
from test_native_search import native_oracle, records


class BitsetSearchTests(unittest.TestCase):
    def test_former_budget_gap_is_exhausted_in_requested_order(self):
        corpus = load_canonical_corpus(Path(__file__).resolve().parents[3])
        outcome = search_els(corpus.text, "יהוההוא", 1, 10000, "both")
        self.assertFalse(outcome.partial)
        self.assertEqual(len(outcome.hits), 405)
        self.assertEqual(outcome.work_units, 53_407_942)
        self.assertEqual(records(outcome)[389], (267319, 2803, 284137, 281334, -2803))
        self.assertEqual(records(outcome)[-1], (296101, 1172, 303133, 301961, -1172))
        for hit in outcome.hits:
            self.assertEqual("".join(corpus.text[i] for i in hit["positions"]), "יהוההוא")

    def test_both_signed_streams_keep_native_order_even_at_a_small_cap(self):
        text = "אגבאאאגב" * 31
        for pattern in ("אגב", "אגבא", "אאגב", "אבא"):
            for direction in ("both", "forward", "backward"):
                expected = native_oracle(text, pattern, 74, direction=direction)
                for cap in (1, 7, 10000):
                    result = search_els(text, pattern, 1, 74, direction, max_results=cap)
                    self.assertEqual(records(result), expected[:cap])

    def test_cooperative_cancel_discards_unordered_hits(self):
        from app.services.els import SearchCancelled
        with self.assertRaises(SearchCancelled):
            search_els("אב" * 5000, "אבב", 1, 1000, "both", cancelled=lambda: True)

    def test_partial_pair_budget_preserves_the_last_allowed_witness(self):
        text = "אבא" * 70
        for limit in (1, 12, 101, 3500):
            pairs = [(p, q) for p, a in enumerate(text) if a == "א"
                     for q, b in enumerate(text) if b == "ב" and abs(q - p) <= 41]
            allowed = set(pairs[:limit])
            expected = [r for r in native_oracle(text, "אבא", 41) if (r[2]-1, r[3]-1) in allowed]
            result = search_els(text, "אבא", 1, 41, "both", work_limit=limit)
            self.assertEqual(records(result), expected)
            self.assertEqual(result.work_units, limit)
            self.assertEqual(result.reason, "work_limit")
