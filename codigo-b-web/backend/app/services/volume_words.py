"""Bounded dictionary discoveries on the real planes touched by a 3-D path."""
from __future__ import annotations

from collections.abc import Iterable
from pathlib import Path
from typing import Annotated

from pydantic import BaseModel, Field, model_validator

from .reader_glosses import fragments
from .study import DIRECTIONS
from .transliteration import HEBREW_FINAL_MAP, normalize_hebrew
from .word_discovery import Vocabulary, scan_paths, vocabulary


Dimension = Annotated[int, Field(strict=True, ge=2, le=160)]
CanonicalPosition = Annotated[int, Field(strict=True, ge=1)]
MAX_ITEMS_PER_SHEET = 12
MAX_DISCOVERIES_PER_SHEET = 4_000


class SheetRequest(BaseModel):
    """A primary path expressed in one-based canonical corpus positions."""

    width: Dimension
    height: Dimension
    positions: list[CanonicalPosition] = Field(min_length=3, max_length=25)

    @model_validator(mode="after")
    def require_straight_path(self) -> "SheetRequest":
        coordinates = [_coordinates(position, self.width, self.height) for position in self.positions]
        vector = tuple(second - first for first, second in zip(coordinates[0], coordinates[1]))
        if vector == (0, 0, 0) or any(
            tuple(second - first for first, second in zip(previous, current)) != vector
            for previous, current in zip(coordinates, coordinates[1:])
        ):
            raise ValueError("Las posiciones deben formar un único camino XYZ recto y firmado.")
        return self


def sheet_words(root: Path, text: str, query: SheetRequest) -> list[dict]:
    """Return concise ranked discoveries for every actual primary plane.

    The caller owns the corpus selection. This function neither loads a corpus nor
    leaks its vocabulary; it only returns representative words on planes that the
    submitted primary path actually enters.
    """
    if not isinstance(text, str) or not text:
        raise ValueError("Se requiere un corpus no vacío.")
    if any(position > len(text) for position in query.positions):
        raise ValueError("Las posiciones solicitadas están fuera del corpus.")

    area = query.width * query.height
    primary_positions = tuple(query.positions)
    primary_set = set(primary_positions)
    primary_paths = {primary_positions, tuple(reversed(primary_positions))}
    words = vocabulary(Path(root), 4)
    incomplete = fragments(Path(root))
    sheets = []
    seen_planes = set()
    for position in primary_positions:
        z = (position - 1) // area
        if z in seen_planes:
            continue
        seen_planes.add(z)
        start = z * area
        plane = text[start:start + area]
        candidates = _discover_plane(plane, start, query.width, words, incomplete, primary_set, primary_paths)
        sheets.append({"z": z, "count": len(candidates), "limited": len(candidates) == MAX_DISCOVERIES_PER_SHEET,
                       "items": _representatives(candidates, primary_positions)})
    return sheets


def _coordinates(position: int, width: int, height: int) -> tuple[int, int, int]:
    index = position - 1
    z, plane_offset = divmod(index, width * height)
    y, x = divmod(plane_offset, width)
    return x, y, z


def _discover_plane(plane: str, plane_start: int, width: int, words: Vocabulary,
                    incomplete: dict[str, str], primary: set[int], primary_paths: set[tuple[int, ...]]) -> list[dict]:
    """Scan only real cells, including a short final row without padding it."""
    if len(plane) % width == 0:
        return _discover_complete_rows(plane, plane_start, width, words, incomplete, primary, primary_paths)
    normalized = plane.translate(HEBREW_FINAL_MAP)
    candidates = []
    for start in range(len(normalized)):
        row, column = divmod(start, width)
        for row_step, column_step in DIRECTIONS:
            current_row, current_column = row, column
            offsets = []
            spelling = ""
            while 0 <= current_column < width:
                offset = current_row * width + current_column
                if offset < 0 or offset >= len(normalized):
                    break
                spelling += normalized[offset]
                if spelling not in words.prefixes:
                    break
                offsets.append(offset)
                if spelling in words.display:
                    candidate = _candidate_for_word(spelling, offsets, plane_start, words, incomplete, primary)
                    if tuple(candidate["positions"]) not in primary_paths:
                        candidates.append(candidate)
                        if len(candidates) == MAX_DISCOVERIES_PER_SHEET:
                            return candidates
                current_row += row_step
                current_column += column_step
    return candidates


def _discover_complete_rows(plane: str, plane_start: int, width: int, words: Vocabulary,
                            incomplete: dict[str, str], primary: set[int],
                            primary_paths: set[tuple[int, ...]]) -> list[dict]:
    rows = [plane[offset:offset + width] for offset in range(0, len(plane), width)]
    candidates = []
    for word, cells, _ in scan_paths(rows, [], "adjacent", words):
        offsets = [int(row) * width + int(column) for row, column in (cell.split(":") for cell in cells)]
        candidate = _candidate_for_word(normalize_hebrew(word), offsets, plane_start, words, incomplete, primary)
        if tuple(candidate["positions"]) not in primary_paths:
            candidates.append(candidate)
            if len(candidates) == MAX_DISCOVERIES_PER_SHEET:
                break
    return candidates


def _candidate_for_word(normalized_word: str, offsets: list[int], plane_start: int, words: Vocabulary,
                        incomplete: dict[str, str], primary: set[int]) -> dict:
    positions = [plane_start + offset + 1 for offset in offsets]
    return {
        "word": words.display[normalized_word],
        "gloss": words.translations.get(normalized_word),
        "fragment": incomplete.get(normalized_word),
        "letters": normalized_word,
        "positions": positions,
        "shared": [position for position in positions if position in primary],
    }


def _representatives(candidates: Iterable[dict], primary: tuple[int, ...]) -> list[dict]:
    """Keep a deterministic best path for each spelling, then a compact view."""
    representatives: dict[str, dict] = {}
    for candidate in candidates:
        existing = representatives.get(candidate["word"])
        if existing is None or _rank(candidate, primary) < _rank(existing, primary):
            representatives[candidate["word"]] = candidate
    return sorted(representatives.values(), key=lambda candidate: _rank(candidate, primary))[:MAX_ITEMS_PER_SHEET]


def _rank(candidate: dict, primary: tuple[int, ...]) -> tuple:
    proximity = min(abs(position - anchor) for position in candidate["positions"] for anchor in primary)
    return (
        not bool(candidate["shared"]),
        not bool(candidate["gloss"]),
        -len(candidate["letters"]),
        proximity,
        candidate["word"],
        tuple(candidate["positions"]),
    )
