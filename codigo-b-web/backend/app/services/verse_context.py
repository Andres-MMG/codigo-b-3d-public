"""Evidence-based reader-verse context for canonical letter positions."""

from bisect import bisect_right
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Iterable

from .data_loader import BOOK_FILES, load_canonical_corpus, load_reader_book
from .transliteration import normalize_hebrew

MIN_VERSE_LETTERS = 3
_BOOK_ORDER = {book: index for index, book in enumerate(BOOK_FILES)}


@dataclass(frozen=True)
class VerseSpan:
    book: str
    chapter: int
    verse: int
    start: int
    end: int


def lookup_verses(root: Path, positions: list[int]) -> list[dict | None]:
    """Return independently verified reader labels for one-based positions.

    A label is present only when its complete normalized reader verse occurs at
    exactly one canonical coordinate and passes the crosswalk safety checks.
    """
    try:
        spans = _load_verified_crosswalk(root.resolve())
    except (OSError, UnicodeError, ValueError):
        return [None] * len(positions)
    return _lookup_positions(spans, positions)


def _lookup_positions(spans: tuple[VerseSpan, ...], positions: list[int]) -> list[dict | None]:
    starts = tuple(span.start for span in spans)
    result = []
    for position in positions:
        if isinstance(position, bool) or not isinstance(position, int) or position < 1:
            result.append(None)
            continue
        index = bisect_right(starts, position) - 1
        if index < 0 or position > spans[index].end:
            result.append(None)
            continue
        span = spans[index]
        result.append({
            "book": span.book,
            "chapter": span.chapter,
            "verse": span.verse,
            "start": span.start,
            "end": span.end,
        })
    return result


@lru_cache(maxsize=2)
def _load_verified_crosswalk(root: Path) -> tuple[VerseSpan, ...]:
    canonical = load_canonical_corpus(root).text
    reader_verses = [
        verse
        for book in BOOK_FILES
        for verse in load_reader_book(root, book)
    ]
    return _build_verified_crosswalk(canonical, reader_verses)


def _build_verified_crosswalk(canonical: str, reader_verses: Iterable[dict]) -> tuple[VerseSpan, ...]:
    """Build labels only from unique, complete, ordered, non-overlapping matches."""
    source_verses = tuple(reader_verses)
    if not canonical or not _has_strict_reader_order(source_verses):
        return ()

    candidates = [_unique_complete_span(canonical, verse) for verse in source_verses]
    conflicting = _conflicting_candidates(candidates)
    spans = tuple(
        candidate for index, candidate in enumerate(candidates)
        if candidate is not None and index not in conflicting
    )
    if not _has_strict_canonical_order(spans):
        return ()
    return spans


def _has_strict_reader_order(verses: tuple[dict, ...]) -> bool:
    previous = None
    for verse in verses:
        try:
            key = (_BOOK_ORDER[verse["book"]], int(verse["chapter"]), int(verse["verse"]))
        except (KeyError, TypeError, ValueError):
            return False
        if key[1] < 1 or key[2] < 1 or (previous is not None and key <= previous):
            return False
        previous = key
    return True


def _unique_complete_span(canonical: str, verse: dict) -> VerseSpan | None:
    text = verse.get("text") if isinstance(verse, dict) else None
    normalized = normalize_hebrew(text) if isinstance(text, str) else ""
    if len(normalized) < MIN_VERSE_LETTERS:
        return None
    start = canonical.find(normalized)
    if start < 0 or canonical.find(normalized, start + 1) >= 0:
        return None
    return VerseSpan(
        book=verse["book"],
        chapter=int(verse["chapter"]),
        verse=int(verse["verse"]),
        start=start + 1,
        end=start + len(normalized),
    )


def _conflicting_candidates(candidates: list[VerseSpan | None]) -> set[int]:
    conflicts = set()
    # A long span can enclose multiple shorter verses. Compare each candidate
    # against the whole preceding/following range, not only its neighbour.
    highest_end = 0
    for index, candidate in enumerate(candidates):
        if candidate is None:
            continue
        if candidate.start <= highest_end:
            conflicts.add(index)
        highest_end = max(highest_end, candidate.end)
    lowest_start = float("inf")
    for index in reversed(range(len(candidates))):
        candidate = candidates[index]
        if candidate is None:
            continue
        if candidate.end >= lowest_start:
            conflicts.add(index)
        lowest_start = min(lowest_start, candidate.start)
    return conflicts


def _has_strict_canonical_order(spans: tuple[VerseSpan, ...]) -> bool:
    return all(current.start > previous.end for previous, current in zip(spans, spans[1:]))
