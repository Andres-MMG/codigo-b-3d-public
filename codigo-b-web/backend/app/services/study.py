"""Ordinary desktop association and the separate adjacent-line web rule."""
from .transliteration import HEBREW_FINAL_MAP

DIRECTIONS = tuple((dr, dc) for dr in (-1, 0, 1) for dc in (-1, 0, 1) if dr or dc)


def _passes_column_guard(cells: list[int], width: int) -> bool:
    if cells[0] // width == cells[-1] // width:
        return True
    columns = [cell % width for cell in cells]
    # The legacy direction comparison uses one-based remainders, while
    # the monotonic scan itself uses zero-based columns.
    a, b = (columns[1] + 1) % width, (columns[2] + 1) % width
    if a == b:
        return True
    if a < b:
        return all(x <= y for x, y in zip(columns, columns[1:]))
    return all(x >= y for x, y in zip(columns, columns[1:]))


def first_association(rows: list[str], pattern: str) -> list[str]:
    """Prefer the submitted orientation, then retry in reverse on a miss."""
    text = "".join(rows).translate(HEBREW_FINAL_MAP)
    term = pattern.translate(HEBREW_FINAL_MAP)
    width = len(rows[0])
    path = _first_forward_path(text, term, width)
    if path or term == term[::-1]:
        return path
    return _first_forward_path(text, term[::-1], width)


def _first_forward_path(text: str, term: str, width: int) -> list[str]:
    start = text.find(term[0])
    while start >= 0:
        last_second = start + (len(text) - 1 - start) // (len(term) - 1)
        second = text.find(term[1], start + 1, last_second + 1)
        while second >= 0:
            stride = second - start
            if text[start:start + stride * len(term):stride] == term:
                cells = [start + k * stride for k in range(len(term))]
                if _passes_column_guard(cells, width):
                    return [f"{cell // width}:{cell % width}" for cell in cells]
                # A rejected first textual candidate consumes this start.
                break
            second = text.find(term[1], second + 1, last_second + 1)
        start = text.find(term[0], start + 1)
    return []


def find_lines(rows: list[str], pattern: str) -> list[list[str]]:
    grid = [row.translate(HEBREW_FINAL_MAP) for row in rows]
    term = pattern.translate(HEBREW_FINAL_MAP)
    paths = []
    for r, row in enumerate(grid):
        for c, char in enumerate(row):
            if char != term[0]:
                continue
            for dr, dc in DIRECTIONS:
                last = len(term) - 1
                if not (0 <= r + dr * last < len(grid) and 0 <= c + dc * last < len(row)):
                    continue
                if all(grid[r + dr*i][c + dc*i] == letter for i, letter in enumerate(term)):
                    paths.append([f"{r + dr*i}:{c + dc*i}" for i in range(len(term))])
    return paths
