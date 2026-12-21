from itertools import product
import unittest

from app.services.els import search_els

FOLD = str.maketrans("ךםןףץ", "כמנפצ")


def native_oracle(text, pattern, maximum, cap=10000, minimum=1, direction="both"):
    """Independent deliberately exhaustive p/q loops, with no optimized helper."""
    text, pattern = text.translate(FOLD), pattern.translate(FOLD)
    counts = {char: text.count(char) for char in set(pattern)}
    reverse = counts[pattern[-1]] * counts[pattern[-2]] < counts[pattern[0]] * counts[pattern[1]]
    chosen = pattern[::-1] if reverse else pattern
    expected = []
    for p in range(len(text)):
        if text[p] != chosen[0]:
            continue
        for q in range(len(text)):
            if text[q] != chosen[1]:
                continue
            d = q - p
            if d == 0 or not minimum <= abs(d) <= maximum:
                continue
            if d < 41 and d * (len(chosen) - 1) + 1 > 41:
                continue
            requested_forward = (d > 0) != reverse
            if direction != "both" and (direction == "forward") != requested_forward:
                continue
            positions = [p + index * d for index in range(len(chosen))]
            if all(0 <= at < len(text) for at in positions) and "".join(text[at] for at in positions) == chosen:
                expected.append((min(positions) + 1, abs(d), p + 1, q + 1, d))
                if len(expected) == cap:
                    return expected
    return expected


def records(outcome):
    return [(hit["start"] + 1, hit["skip"], hit.get("p"), hit.get("q"), hit.get("signed_step")) for hit in outcome.hits]


class NativeSearchTests(unittest.TestCase):
    def test_exhaustive_tiny_order_and_prefixes(self):
        for letters in product("אב", repeat=6):
            text = "".join(letters)
            for term in product("אב", repeat=3):
                pattern = "".join(term)
                for cap in (2, 10000):
                    expected = native_oracle(text, pattern, 3, cap)
                    actual = search_els(text, pattern, 1, 3, "both", max_results=cap)
                    self.assertEqual(records(actual), expected)
                    self.assertEqual(actual.partial, len(expected) == cap)

    def test_orientation_requested_direction_and_final_equivalence(self):
        for text, pattern in (("אאאאבגבא", "אבג"), ("גבאאבג", "אבג"), ("נאנןאנ", "ןאן")):
            for direction in ("both", "forward", "backward"):
                result = search_els(text, pattern, 1, 3, direction)
                self.assertEqual(records(result), native_oracle(text, pattern, 3, direction=direction))

    def test_asymmetric_guard_40_41_and_bounds(self):
        text = ("א" + "ג" * 39 + "ב" + "ג" * 39 + "א") * 3
        self.assertEqual(records(search_els(text, "אבא", 1, 41, "both")), native_oracle(text, "אבא", 41))

    def test_duplicate_records_are_not_deduplicated(self):
        result = search_els("אבא", "אבא", 1, 1, "both")
        self.assertEqual([(hit["start"], hit["skip"]) for hit in result.hits], [(0, 1), (0, 1)])

    def test_budget_deadline_and_empty_indexes(self):
        self.assertEqual(search_els("אבג", "דדה", 1, 3, "both").hits, [])
        limited = search_els("אב" * 30, "אבא", 1, 10, "both", work_limit=5)
        self.assertEqual(limited.reason, "work_limit")
        self.assertEqual(limited.work_units, 5)
        timed = search_els("אב" * 30, "אבא", 1, 10, "both", clock=lambda: 1.0, deadline_seconds=0)
        self.assertEqual(timed.reason, "time_limit")
        self.assertTrue(timed.partial)

    def test_native_cap_reason(self):
        result = search_els("א" * 1100, "אאא", 1, 100, "both")
        self.assertEqual(len(result.hits), 10000)
        self.assertEqual(result.reason, "native_cap")


if __name__ == "__main__":
    unittest.main()
