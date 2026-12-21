import unittest
from itertools import product


class VolumeScanTests(unittest.TestCase):
    def scan(self, text, patterns, width, height, minimum=1, maximum=1, vector=None):
        from app.services.volume import scan_volume

        return scan_volume(text, patterns, width, height, minimum, maximum, vector)

    def test_finds_both_reading_senses_without_axis_wrap(self):
        result = self.scan("אבגגבא", ["אבג"], 3, 2)

        self.assertEqual(result["counts"], [2])
        self.assertEqual(
            {(tuple(path["positions"]), path["step"], tuple(path["vector"])) for path in result["paths"]},
            {((1, 2, 3), 1, (1, 0, 0)), ((6, 5, 4), -1, (-1, 0, 0))},
        )
        self.assertEqual(self.scan("דאבגדהוז", ["אבג"], 3, 3)["counts"], [0])

    def test_short_linear_skip_is_allowed_without_legacy_exception(self):
        result = self.scan("א" * 49, ["א" * 25], 49, 2, 2, 2)

        self.assertGreater(result["counts"][0], 0)
        self.assertIn([1, 3, 5], [path["positions"][:3] for path in result["paths"]])

    def test_coordinate_oracle_includes_all_senses_and_an_incomplete_plane(self):
        text = "אבג" * 19
        grid = {(i % 5, i // 5 % 3, i // 15): i for i in range(len(text))}
        for vector in [None, (1, 0, 0), (-2, 0, 0), (1, 0, 1), (-1, 1, -1)]:
            directions = [vector] if vector else list(product(range(-2, 3), range(-1, 2), range(-1, 2)))
            expected = set()
            for start in grid:
                for delta in directions:
                    points = [tuple(s + j * d for s, d in zip(start, delta)) for j in range(3)]
                    if all(p in grid for p in points) and "".join(text[grid[p]] for p in points) == "אבג":
                        expected.add(tuple(grid[p] + 1 for p in points))
            actual = self.scan(text, ["אבג"], 5, 3, 1, 30, vector)
            self.assertEqual({tuple(path["positions"]) for path in actual["paths"]}, expected, vector)
            self.assertEqual(actual["counts"], [len(expected)])

    def test_reports_shared_positions_before_ui_truncation(self):
        result = self.scan("אבגדהו", ["אבג", "גדה"], 6, 2)

        self.assertEqual(result["counts"], [1, 1])
        self.assertEqual(result["crossings"], 1)
        self.assertEqual(result["shared"], [3])

    def test_explicit_vector_ignores_linear_range_and_preserves_offsets(self):
        letters = ["ד"] * 36
        for index, letter in ((0, "א"), (17, "ב"), (34, "ג")):
            letters[index] = letter

        result = self.scan("".join(letters), ["אבג"], 4, 3, 1, 2, (1, 1, 1))

        self.assertEqual(result["counts"], [1])
        self.assertEqual(result["paths"][0], {
            "term": 0, "positions": [1, 18, 35], "step": 17, "vector": [1, 1, 1],
        })

    def test_caps_dense_paths_and_rejects_invalid_parameters(self):
        result = self.scan("א" * 1_000, ["אאא"], 10, 10)

        self.assertEqual(result["counts"], [1500])
        self.assertTrue(result["partial"])
        self.assertTrue(result["limited"])
        self.assertLessEqual(len(result["paths"]), 120)
        with self.assertRaises(ValueError):
            self.scan("אבג", ["אבג", "אבג"], 2, 2)
        with self.assertRaises(ValueError):
            self.scan("אבג", ["אבג"], 1, 2)
        with self.assertRaises(ValueError):
            self.scan("אבג", ["אבג"], 2, 2, 3, 2)
        with self.assertRaises(ValueError):
            self.scan("אבג", ["אבג"], 2, 2, vector=(0, 0, 0))
        oversized = self.scan("אבג", ["אבג"], 2, 2, vector=(0, 0, -10**15))
        self.assertEqual(oversized["paths"], [])
