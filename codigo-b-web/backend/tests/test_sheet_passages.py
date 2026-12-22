from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app

from app.services.sheet_passages import sheet_passages


ROOT = Path(__file__).resolve().parents[3]


def verse(position: int):
    return {
        "book": "genesis", "chapter": 1, "verse": 1,
        "start": 1, "end": 2500,
    } if position <= 2500 else None


def full_verse():
    return {"book": "genesis", "chapter": 1, "verse": 1, "start": 1, "end": 5000}


class SheetPassagesTests(unittest.TestCase):
    def payload(self, position: int, distance: int, length: int = 3):
        return SimpleNamespace(position=position, distance=distance, length=length)

    @patch("app.services.sheet_passages.lookup_verses", side_effect=lambda root, positions: [verse(position) for position in positions])
    def test_small_distance_returns_native_row_major_cells_and_unverified_count(self, lookup):
        result = sheet_passages(ROOT, "אבגדהוזחטי" * 500, self.payload(1000, 5))

        self.assertEqual(result["unverified"], 0)
        self.assertEqual(result["verses"], [{
            "book": "genesis", "chapter": 1, "verse": 1, "start": 1, "end": 2500,
            "cells": list(range(1271)),
        }])
        positions = lookup.call_args.args[1]
        self.assertEqual(positions[:42], list(range(370, 412)))
        self.assertEqual(positions[-1], 1640)

    @patch("app.services.sheet_passages.lookup_verses", side_effect=lambda root, positions: [full_verse() for _ in positions])
    def test_large_distance_orders_cells_by_canonical_position_per_verse(self, lookup):
        result = sheet_passages(ROOT, "אבגדהוזחטי" * 500, self.payload(1000, 97))

        self.assertEqual(result["unverified"], 0)
        cells = result["verses"][0]["cells"]
        self.assertEqual(cells, sorted(cells, key=lambda cell: lookup.call_args.args[1][cell]))
        self.assertEqual(cells[:3], [164, 165, 166])

    @patch("app.services.sheet_passages.lookup_verses", side_effect=lambda root, positions: [verse(position) for position in positions])
    def test_native_wrap_keeps_positions_and_cells_in_native_row_major_indexes(self, lookup):
        text = "אבגדהוזחטי" * 500
        result = sheet_passages(ROOT, text, self.payload(1, 1))

        positions = lookup.call_args.args[1]
        self.assertEqual(positions[0], len(text) - 633)
        self.assertEqual(positions[634], 1)
        self.assertEqual(result["unverified"], 634)
        self.assertEqual(result["verses"][0]["cells"], list(range(634, 1271)))

    @patch("app.main.sheet_passages", return_value={"verses": [], "unverified": 1271})
    @patch("app.main.verified_corpus")
    def test_sheet_endpoint_uses_matrix_request_and_returns_only_reference_payload(self, corpus, passages):
        response = TestClient(app).post("/api/v1/search/verses/sheet", json={
            "position": 1000, "distance": 5, "length": 3,
        })

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"verses": [], "unverified": 1271})
        passages.assert_called_once()

    @patch("app.main.verified_corpus", return_value=SimpleNamespace(raw_text="אבגדהוזחטי" * 500))
    def test_invalid_window_is_a_validation_error(self, corpus):
        response = TestClient(app, raise_server_exceptions=False).post("/api/v1/search/verses/sheet", json={
            "position": 5001, "distance": 5, "length": 3,
        })
        self.assertEqual(response.status_code, 422)

    @patch("app.services.sheet_passages.lookup_verses", return_value=[None] * 1271)
    def test_missing_crosswalk_entries_are_counted_without_verse_claims(self, lookup):
        result = sheet_passages(ROOT, "אבגדהוזחטי" * 500, self.payload(1000, 5))

        self.assertEqual(result, {"verses": [], "unverified": 1271})
        self.assertEqual(len(lookup.call_args.args[1]), 1271)
        lookup.assert_called_once()


if __name__ == "__main__":
    unittest.main()
