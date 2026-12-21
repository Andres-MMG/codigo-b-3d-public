from pathlib import Path
from unittest import TestCase
from unittest.mock import patch


class ResultStackTests(TestCase):
    def test_rejects_windows_with_different_primary_words(self):
        from app.schemas import MatrixRequest
        from app.services.result_stack import StackRequest, analyze_stack

        query = StackRequest(windows=[
            MatrixRequest(position=1, distance=1, length=3),
            MatrixRequest(position=2, distance=1, length=3),
        ])
        matrices = [
            {"rows": ["אבג"], "highlightPrimaryCells": ["0:0", "0:1", "0:2"], "skip": 1},
            {"rows": ["אדג"], "highlightPrimaryCells": ["0:0", "0:1", "0:2"], "skip": 1},
        ]
        with patch("app.services.result_stack.build_matrix_view", side_effect=matrices):
            with self.assertRaises(ValueError):
                analyze_stack(Path("."), "ABC", query)

    def test_returns_original_layers_and_association_cells(self):
        from app.schemas import MatrixRequest
        from app.services.result_stack import StackRequest, analyze_stack

        query = StackRequest(
            windows=[MatrixRequest(position=1, distance=1, length=3)],
            terms=["ABG"],
            associationsOnly=True,
        )
        matrix = {"rows": ["אבג"], "highlightPrimaryCells": ["0:0", "0:1", "0:2"], "skip": 1}
        with patch("app.services.result_stack.build_matrix_view", return_value=matrix), \
             patch("app.services.result_stack.first_association", return_value=["0:0", "0:1", "0:2"]):
            self.assertEqual(analyze_stack(Path("."), "ABC", query), {
                "associations": [{"term": "ABG", "pattern": "גבא", "paths": [
                    {"sheet": 0, "cells": ["0:0", "0:1", "0:2"]},
                ]}],
            })

    def test_discovers_cross_sheet_words_without_forced_primary_path(self):
        from app.schemas import MatrixRequest
        from app.services.result_stack import StackRequest, analyze_stack
        from app.services.word_discovery import index_vocabulary

        query = StackRequest(windows=[
            MatrixRequest(position=index, distance=1, length=3)
            for index in range(1, 5)
        ])
        matrices = [
            {"rows": ["אבגד"], "highlightPrimaryCells": ["0:0", "0:1", "0:2"], "skip": 1}
            for _ in range(4)
        ]
        vocab = index_vocabulary({"אבגד": "אבגד"}, {}, 4)
        with patch("app.services.result_stack.build_matrix_view", side_effect=matrices), \
             patch("app.services.result_stack.vocabulary", return_value=vocab), \
             patch("app.services.result_stack.fragments", return_value={}):
            result = analyze_stack(Path("."), "ABC", query)

        self.assertTrue(any(item["word"] == "אבגד" and item["cells"] == [[0, 0, 0], [1, 0, 1], [2, 0, 2], [3, 0, 3]]
                            for item in result["findings"]))
        self.assertGreaterEqual(result["counts"]["between"], 1)

    def test_omits_a_cross_sheet_path_made_only_of_repeated_primary_cells(self):
        from app.schemas import MatrixRequest
        from app.services.result_stack import StackRequest, analyze_stack
        from app.services.word_discovery import index_vocabulary

        query = StackRequest(windows=[
            MatrixRequest(position=index, distance=1, length=4)
            for index in range(1, 5)
        ])
        matrices = [
            {"rows": ["אבגד"], "highlightPrimaryCells": ["0:0", "0:1", "0:2", "0:3"], "skip": 1}
            for _ in range(4)
        ]
        vocab = index_vocabulary({"אבגד": "אבגד"}, {}, 4)
        with patch("app.services.result_stack.build_matrix_view", side_effect=matrices), \
             patch("app.services.result_stack.vocabulary", return_value=vocab), \
             patch("app.services.result_stack.fragments", return_value={}):
            result = analyze_stack(Path("."), "ABC", query)

        self.assertEqual(result["findings"], [])
        self.assertEqual(result["counts"], {
            "within": 0, "between": 0, "withinCrossings": 0, "betweenCrossings": 0,
        })

    def test_aligns_reversed_centered_vertical_layer_without_moving_associations(self):
        from app.schemas import MatrixRequest
        from app.services.result_stack import StackRequest, analyze_stack
        from app.services.word_discovery import index_vocabulary

        query = StackRequest(
            windows=[
                MatrixRequest(position=1, distance=1, length=3),
                MatrixRequest(position=2, distance=1, length=3),
            ],
            terms=["ABG"],
            alignPattern="אבג",
        )
        matrices = [
            {"rows": ["XאX", "XבX", "XגX"], "highlightPrimaryCells": ["0:1", "1:1", "2:1"], "skip": 1},
            {"rows": ["XגX", "XבX", "XאX"], "highlightPrimaryCells": ["0:1", "1:1", "2:1"], "skip": 1},
        ]
        with patch("app.services.result_stack.build_matrix_view", side_effect=matrices), \
             patch("app.services.result_stack.first_association", return_value=["0:1"]), \
             patch("app.services.result_stack.vocabulary", return_value=index_vocabulary({}, {}, 4)), \
             patch("app.services.result_stack.fragments", return_value={}):
            result = analyze_stack(Path("."), "ABC", query)

        self.assertTrue(result["aligned"])
        self.assertEqual([layer["flipped"] for layer in result["layers"]], [False, True])
        self.assertEqual(result["layers"][1]["rows"], ["XאX", "XבX", "XגX"])
        self.assertEqual(result["layers"][1]["highlightPrimaryCells"], ["0:1", "1:1", "2:1"])
        self.assertEqual(result["layers"][1]["within"], 0)
        self.assertEqual(result["associations"][0]["paths"], [
            {"sheet": 0, "cells": ["0:1"]}, {"sheet": 1, "cells": ["0:1"]},
        ])
