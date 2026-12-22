"""Verified verse references for cells visible in a native matrix sheet."""

from collections import defaultdict
from pathlib import Path

from .matrix_view import build_matrix_view, native_row_spans
from .verse_context import lookup_verses


MATRIX_CELL_COUNT = 31 * 41


def _matrix_positions(raw_text: str, row_starts: list[int]) -> list[int]:
    positions = [position for start in row_starts
                 for span in native_row_spans(len(raw_text), start) for position in span]
    if len(positions) != MATRIX_CELL_COUNT:
        raise ValueError("La matriz nativa no tiene 1271 celdas.")
    return positions


def sheet_passages(root: Path, raw_text: str, payload) -> dict:
    """List verified verse spans touching a native matrix sheet without exposing letters."""
    matrix = build_matrix_view(raw_text, payload.position, payload.distance, payload.length)
    positions = _matrix_positions(raw_text, matrix["rowStarts"])
    labels = lookup_verses(root, positions)
    grouped: dict[tuple[str, int, int, int, int], list[tuple[int, int]]] = defaultdict(list)
    unverified = 0

    for cell, (position, label) in enumerate(zip(positions, labels)):
        if label is None:
            unverified += 1
            continue
        key = (label["book"], label["chapter"], label["verse"], label["start"], label["end"])
        grouped[key].append((position, cell))

    verses = []
    for key, mapped_cells in sorted(grouped.items(), key=lambda item: min(position for position, _ in item[1])):
        book, chapter, verse, start, end = key
        mapped_cells.sort()
        verses.append({
            "book": book,
            "chapter": chapter,
            "verse": verse,
            "start": start,
            "end": end,
            "cells": [cell for _, cell in mapped_cells],
        })
    return {"verses": verses, "unverified": unverified}
