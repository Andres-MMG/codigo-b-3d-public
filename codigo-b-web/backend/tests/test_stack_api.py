import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app, SEARCH_GATE


class ResultStackApi(unittest.TestCase):
    client = TestClient(app)
    endpoint = "/api/v1/search/stack"
    windows = [{"position": p, "distance": d, "length": 7}
               for p, d in [(67608, 8429), (106105, 4717), (111152, 4878)]]

    def post(self, **params):
        return self.client.post(self.endpoint, json={"windows": self.windows, **params})

    def test_all_eleven_bitcoin_sheets_in_primary_order(self):
        primary = self.client.post("/api/v1/search/els", json={
            "pattern": "BITCOIN", "language": "latin", "maxSkip": 10000, "maxResults": 10000,
        }).json()["results"]
        windows = [dict(position=r["startPosition"], distance=r["skip"], length=len(r["letterPositions"]))
                   for r in primary]
        result = self.post(windows=windows, terms=["EEUU", "COIN", "MARKET"]).json()
        self.assertEqual([layer["skip"] for layer in result["layers"]],
                         [8429, 1357, 4717, 4878, 7353, 134, 8570, 4666, 2562, 1798, 2648])
        for layer in result["layers"]:
            self.assertEqual(layer["highlightPrimaryCells"], [f"{y}:20" for y in range(12, 19)])
            self.assertEqual(len(layer["rows"]), 31)
            self.assertTrue(all(len(row) == 41 for row in layer["rows"]))
        self.assertEqual([len(term["paths"]) for term in result["associations"]], [11, 11, 1])
        self.assertEqual(result["counts"]["withinCrossings"], 273)
        self.assertEqual(result["counts"]["betweenCrossings"], 191)
        for item in result["findings"]:
            self.assertTrue(all(0 <= z < 11 and 0 <= y < 31 and 0 <= x < 41 for z, y, x in item["cells"]))
            self.assertEqual(item["crossings"], sum(x == 20 and 12 <= y <= 18 for _, y, x in item["cells"]))

    def test_only_original_windows_and_associations(self):
        with patch("app.main.search_els", side_effect=AssertionError("unexpected search")):
            result = self.post()
            self.assertEqual(result.status_code, 200)
            layers = result.json()["layers"]
            for layer, window in zip(layers, self.windows, strict=True):
                matrix = self.client.post("/api/v1/search/matrix", json=window).json()["matrix"]
                for key in ("rows", "highlightPrimaryCells", "skip"):
                    self.assertEqual(layer[key], matrix[key])
            extra = self.post(terms=["EEUU", "COIN", "MARKET"], associationsOnly=True).json()
            self.assertEqual(set(extra), {"associations"})
            first, second, third = extra["associations"]
            self.assertEqual(first["paths"][0]["cells"], ["5:25", "6:29", "7:33", "8:37"])
            self.assertEqual(second["paths"][0]["cells"], ["6:15", "8:19", "10:23", "12:27"])
            self.assertEqual(third["paths"], [{"sheet": 0, "cells": ["0:13", "1:14", "2:15", "3:16", "4:17", "5:18"]}])

    def test_registered_bitcoin_finds_only_real_words_in_the_eleven_ordered_matrices(self):
        from app.services.transliteration import normalize_hebrew

        primary = self.client.post("/api/v1/search/els", json={
            "pattern": "BITCOIN", "language": "latin", "maxSkip": 10000, "maxResults": 10000,
        }).json()
        windows = [dict(position=hit["startPosition"], distance=hit["skip"], length=len(hit["letterPositions"]))
                   for hit in primary["results"]]
        target = normalize_hebrew(primary["meta"]["input"]["logicalDisplay"])
        with patch("app.main.search_els", side_effect=AssertionError("unexpected search")):
            response = self.post(windows=windows, alignPattern=target, terms=["EEUU", "COIN", "MARKET"])
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertTrue(data["aligned"])
        layers = data["layers"]
        self.assertEqual([i + 1 for i, layer in enumerate(layers) if layer["flipped"]], [1, 5, 7, 8])
        self.assertEqual([layer["within"] for layer in layers], [933, 904, 889, 837, 913, 850, 924, 937, 943, 954, 889])
        self.assertEqual([layer["withinCrossings"] for layer in layers], [18, 33, 27, 23, 24, 17, 31, 23, 24, 29, 24])
        native = [self.client.post("/api/v1/search/matrix", json=w).json()["matrix"] for w in windows]
        for i, (matrix, layer) in enumerate(zip(native, layers, strict=True), 1):
            rows = matrix["rows"][::-1] if i in (1, 5, 7, 8) else matrix["rows"]
            self.assertEqual(layer["rows"], rows)
            self.assertEqual(normalize_hebrew("".join(row[20] for row in rows[12:19])), target)
            self.assertEqual(layer["highlightPrimaryCells"], [f"{y}:20" for y in range(12, 19)])
        self.assertEqual(data["counts"], {
            "within": 9973, "between": 9522, "withinCrossings": 273, "betweenCrossings": 198,
        })
        self.assertEqual(data["associations"][0]["paths"][0]["cells"], ["5:25", "6:29", "7:33", "8:37"])
        self.assertEqual(len(data["findings"]), 9973 + 9522)
        for item in data["findings"]:
            route = item["cells"]
            self.assertTrue(all(0 <= z < 11 and 0 <= y < 31 and 0 <= x < 41 for z, y, x in route))
            letters = "".join(native[z]["rows"][30-y if z in (0, 4, 6, 7) else y][x] for z, y, x in route)
            self.assertEqual(normalize_hebrew(letters), normalize_hebrew(item["word"]))
            self.assertEqual(item["crossings"], sum(x == 20 and 12 <= y <= 18 for _, y, x in route))
            steps = {tuple(b - a for a, b in zip(p, q)) for p, q in zip(route, route[1:])}
            self.assertEqual(len(steps), 1)
            self.assertEqual(max(map(abs, steps.pop())), 1)

    def test_reject_invalid_or_busy_requests_without_substitution(self):
        self.assertEqual(self.post(windows=[]).status_code, 422)
        self.assertEqual(self.post(terms=["COIN"] * 4).status_code, 422)
        self.assertEqual(self.post(terms=[" " * 100 + "COIN"], associationsOnly=True).status_code, 422)
        with SEARCH_GATE, SEARCH_GATE:
            self.assertEqual(self.post().status_code, 429)
        with patch("app.main.analyze_stack", side_effect=OSError("private path")):
            failure = self.post()
            self.assertEqual(failure.status_code, 503)
            self.assertNotIn("private path", failure.text)
        self.assertEqual(self.post(associationsOnly=True).status_code, 200)
