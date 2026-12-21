"""Lexical analysis over submitted native matrix windows only."""
from __future__ import annotations

from collections import defaultdict
from pathlib import Path
from typing import Annotated

from pydantic import BaseModel, Field, field_validator

from ..schemas import MatrixRequest
from .matrix_view import build_matrix_view
from .reader_glosses import fragments
from .study import first_association
from .transliteration import normalize_hebrew, prepare_primary_input
from .word_discovery import Vocabulary, scan_paths, vocabulary


MAX_FINDINGS_PER_GROUP = 512
CROSS_SHEET_DIRECTIONS = tuple(
    (sheet_step, row_step, column_step)
    for sheet_step in (-1, 1)
    for row_step in (-1, 0, 1)
    for column_step in (-1, 0, 1)
)


class StackRequest(BaseModel):
    windows: list[MatrixRequest] = Field(min_length=1, max_length=64)
    terms: list[Annotated[str, Field(min_length=1, max_length=100)]] = Field(default_factory=list, max_length=3)
    associationsOnly: bool = False
    alignPattern: str | None = Field(default=None, min_length=3, max_length=25)

    @field_validator("alignPattern")
    @classmethod
    def normalize_alignment_pattern(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = normalize_hebrew(value)
        if len(normalized) != len(value) or not 3 <= len(normalized) <= 25:
            raise ValueError("El patrón de alineación debe contener entre 3 y 25 letras hebreas.")
        return normalized


def analyze_stack(root: Path, raw_text: str, query: StackRequest) -> dict:
    """Analyze the exact submitted matrices without performing another search."""
    native_matrices = [
        build_matrix_view(raw_text, window.position, window.distance, window.length)
        for window in query.windows
    ]
    primary_word, primary_cells = _validated_primary(native_matrices)
    associations = _associations(native_matrices, query.terms)
    matrices, flipped, aligned = _align_matrices(native_matrices, query.alignPattern, primary_word)
    if query.associationsOnly:
        return {"associations": associations}

    # Reflecting a centered vertical path preserves its exact set of occupied cells.
    words = vocabulary(root, 4)
    incomplete = fragments(root)
    per_group_limit = 12_000 if query.alignPattern and len(matrices) <= 11 else MAX_FINDINGS_PER_GROUP
    collector = _FindingCollector(incomplete, len(matrices), per_group_limit)
    for sheet, matrix in enumerate(matrices):
        for word, cells, _ in scan_paths(matrix["rows"], [], "adjacent", words):
            coordinates = [[sheet, *_cell_coordinates(cell)] for cell in cells]
            if not _is_forced_primary(word, coordinates, primary_word, primary_cells):
                collector.add(word, coordinates, words, "within", primary_cells)
    for word, coordinates in _cross_sheet_paths(matrices, words):
        if not _is_forced_primary(word, coordinates, primary_word, primary_cells):
            collector.add(word, coordinates, words, "between", primary_cells)

    findings = collector.findings()
    return {
        "layers": [
            {
                "rows": matrix["rows"],
                "highlightPrimaryCells": matrix["highlightPrimaryCells"],
                "skip": matrix["skip"],
                "flipped": flipped[sheet],
                "within": collector.within[sheet],
                "withinCrossings": collector.within_crossings[sheet],
            }
            for sheet, matrix in enumerate(matrices)
        ],
        "associations": associations,
        "findings": findings,
        "counts": collector.counts,
        "aligned": aligned,
    }


def _validated_primary(matrices: list[dict]) -> tuple[str, set[tuple[int, int, int]]]:
    sequences = [_primary_sequence(matrix) for matrix in matrices]
    expected = sequences[0]
    if not expected or any(sequence not in (expected, expected[::-1]) for sequence in sequences[1:]):
        raise ValueError("Las matrices deben contener la misma palabra principal, en una orientación válida.")
    cells = {
        (sheet, *_cell_coordinates(cell))
        for sheet, matrix in enumerate(matrices)
        for cell in matrix["highlightPrimaryCells"]
    }
    return expected, cells


def _primary_sequence(matrix: dict) -> str:
    rows = matrix["rows"]
    return normalize_hebrew("".join(rows[row][column] for row, column in
                                   (_cell_coordinates(cell) for cell in matrix["highlightPrimaryCells"])))


def _align_matrices(matrices: list[dict], target: str | None, primary_word: str) -> tuple[list[dict], list[bool], bool]:
    if target is None:
        return matrices, [False] * len(matrices), False

    if target not in (primary_word, primary_word[::-1]):
        raise ValueError("El patrón de alineación no coincide con la palabra principal de las matrices.")

    if not all(_is_centered_vertical(matrix) for matrix in matrices):
        return matrices, [False] * len(matrices), False
    aligned = []
    flipped = []
    for matrix in matrices:
        sequence = _top_down_primary_sequence(matrix)
        if sequence == target:
            aligned.append(matrix)
            flipped.append(False)
        elif sequence == target[::-1]:
            aligned.append(_flip_rows(matrix))
            flipped.append(True)
        else:
            aligned.append(matrix)
            flipped.append(False)
    exact = all(matrix["highlightPrimaryCells"] == aligned[0]["highlightPrimaryCells"]
                and _primary_sequence(matrix) == target for matrix in aligned)
    return aligned, flipped, exact


def _top_down_primary_sequence(matrix: dict) -> str:
    rows = matrix["rows"]
    coordinates = sorted(_cell_coordinates(cell) for cell in matrix["highlightPrimaryCells"])
    return normalize_hebrew("".join(rows[row][column] for row, column in coordinates))


def _is_centered_vertical(matrix: dict) -> bool:
    rows = matrix["rows"]
    coordinates = [_cell_coordinates(cell) for cell in matrix["highlightPrimaryCells"]]
    height = len(rows)
    if not coordinates or len(coordinates) % 2 == 0 or not height % 2:
        return False
    columns = {column for _, column in coordinates}
    middle = height // 2
    radius = len(coordinates) // 2
    return (
        len(columns) == 1
        and sorted(row for row, _ in coordinates) == list(range(middle - radius, middle + radius + 1))
    )


def _flip_rows(matrix: dict) -> dict:
    height = len(matrix["rows"])
    flipped = {**matrix, "rows": list(reversed(matrix["rows"]))}
    for key in ("highlightPrimaryCells", "highlightSecondaryCells"):
        if key in matrix:
            flipped[key] = [
                f"{height - 1 - row}:{column}"
                for row, column in (_cell_coordinates(cell) for cell in matrix[key])
            ]
    # Keep the primary path in reading order as well as physically registered.
    flipped["highlightPrimaryCells"].reverse()
    return flipped


def _associations(matrices: list[dict], terms: list[str]) -> list[dict]:
    associations = []
    for term in terms:
        language = "hebrew" if any("א" <= char <= "ת" for char in term) else "latin"
        pattern = prepare_primary_input(term, language, "standard").search_pattern
        paths = [
            {"sheet": sheet, "cells": cells}
            for sheet, matrix in enumerate(matrices)
            if (cells := first_association(matrix["rows"], pattern))
        ]
        associations.append({"term": term, "pattern": pattern, "paths": paths})
    return associations


def _cross_sheet_paths(matrices: list[dict], words: Vocabulary):
    normalized = [[normalize_hebrew(row) for row in matrix["rows"]] for matrix in matrices]
    sheet_count = len(normalized)
    row_count = len(normalized[0])
    column_count = len(normalized[0][0])
    for sheet in range(sheet_count):
        for row in range(row_count):
            for column in range(column_count):
                for sheet_step, row_step, column_step in CROSS_SHEET_DIRECTIONS:
                    yield from _extend_cross_sheet_path(
                        normalized, words, sheet, row, column, sheet_step, row_step, column_step,
                    )


def _extend_cross_sheet_path(grid: list[list[str]], words: Vocabulary, sheet: int, row: int, column: int,
                             sheet_step: int, row_step: int, column_step: int):
    sheet_count, row_count, column_count = len(grid), len(grid[0]), len(grid[0][0])
    spelling = ""
    cells = []
    while 0 <= sheet < sheet_count and 0 <= row < row_count and 0 <= column < column_count:
        spelling += grid[sheet][row][column]
        if spelling not in words.prefixes:
            return
        cells.append([sheet, row, column])
        if spelling in words.display:
            yield spelling, cells.copy()
        sheet += sheet_step
        row += row_step
        column += column_step


def _is_forced_primary(word: str, cells: list[list[int]], primary_word: str,
                       primary_cells: set[tuple[int, int, int]]) -> bool:
    return (
        word in (primary_word, primary_word[::-1])
        and all(tuple(cell) in primary_cells for cell in cells)
        and len(cells) == len(word)
    )


def _cell_coordinates(cell: str) -> tuple[int, int]:
    row, column = cell.split(":", 1)
    return int(row), int(column)


class _FindingCollector:
    def __init__(self, incomplete: dict[str, str], layer_count: int, per_group_limit: int):
        self._incomplete = incomplete
        self._per_group_limit = per_group_limit
        self._groups: dict[tuple[str, bool], list[dict]] = defaultdict(list)
        self.counts = {"within": 0, "between": 0, "withinCrossings": 0, "betweenCrossings": 0}
        self.within = [0] * layer_count
        self.within_crossings = [0] * layer_count

    def add(self, word: str, cells: list[list[int]], words: Vocabulary, scope: str,
            primary: set[tuple[int, int, int]]) -> None:
        crossings = sum(tuple(cell) in primary for cell in cells)
        self.counts[scope] += 1
        if crossings:
            self.counts[f"{scope}Crossings"] += 1
        if scope == "within":
            sheet = cells[0][0]
            self.within[sheet] += 1
            if crossings:
                self.within_crossings[sheet] += 1
        item = {
            "word": words.display[word],
            "gloss": words.translations.get(word, ""),
            "fragment": word in self._incomplete,
            "cells": cells,
            "crossings": crossings,
        }
        group = self._groups[(scope, bool(crossings))]
        group.append(item)
        if len(group) > self._per_group_limit * 2:
            group.sort(key=_finding_rank)
            del group[self._per_group_limit:]

    def findings(self) -> list[dict]:
        items = []
        for group in self._groups.values():
            group.sort(key=_finding_rank)
            items.extend(group[:self._per_group_limit])
        return sorted(items, key=_finding_rank)


def _finding_rank(item: dict) -> tuple:
    return (
        -item["crossings"],
        item["fragment"],
        -len(item["word"]),
        item["word"],
        tuple(tuple(cell) for cell in item["cells"]),
    )
