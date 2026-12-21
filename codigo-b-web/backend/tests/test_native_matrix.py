import unittest

from app.services import matrix_view


class NativeMatrixTests(unittest.TestCase):
    def test_shape_native_anchor_and_raw_final_glyphs(self):
        text = "אבךםןףץת" * 1000
        matrix = matrix_view.build_matrix_view(text, 3000, 97, 4)
        self.assertEqual(len(matrix["rows"]), 31)
        self.assertTrue(all(len(row) == 41 for row in matrix["rows"]))
        self.assertEqual(matrix["origin"], 1719)
        self.assertEqual(matrix["anchor"], 554)
        self.assertEqual(matrix["cellStep"], 41)
        for offset, key in enumerate(matrix["highlightPrimaryCells"]):
            row, column = map(int, key.split(":"))
            self.assertEqual(matrix["rows"][row][column], text[2999 + offset * 97])

    def test_40_41_branch_and_negative_centering_truncate_toward_zero(self):
        text = "אבגדהוזחטיכלמנסעפצקרשת" * 500
        for distance in (39, 40, 41):
            matrix = matrix_view.build_matrix_view(text, 3000, distance, 4)
            if distance < 41:
                u = int((41 - (distance * 3 + 1)) / 2)
                self.assertEqual(matrix["anchor"], 616 + u)
                self.assertEqual(matrix["cellStep"], distance)
                self.assertEqual(matrix["origin"], 3000 - u - 615)
            else:
                self.assertEqual(matrix["anchor"], 554)
                self.assertEqual(matrix["cellStep"], 41)

    def test_all_five_read_plans_and_no_invented_multiwrap(self):
        read = getattr(matrix_view, "read_native_row", None)
        self.assertTrue(callable(read), "Native row read plans are required")
        text = "".join(chr(1000 + at) for at in range(200))
        for start, expected in ((-40, text[159:200]), (-39, text[160:] + text[:1]),
                                (0, text[-1:] + text[:40]), (1, text[:41]),
                                (170, text[169:] + text[:10]), (201, text[:41])):
            self.assertEqual(read(text, start), expected)
        for start in (-201, 401):
            with self.assertRaises(ValueError):
                read(text, start)

    def test_corpus_end_windows_and_logical_highlights(self):
        text = "אבגדהוזחטיכלמנסעפצקרשת" * 500
        for position in (1, len(text) - 2):
            matrix = matrix_view.build_matrix_view(text, position, 1, 3)
            self.assertEqual(len(matrix["rows"]), 31)
            self.assertEqual(len(matrix["highlightPrimaryCells"]), 3)
        with self.assertRaises(ValueError):
            matrix_view.build_matrix_view(text, 0, 1, 3)


if __name__ == "__main__":
    unittest.main()
