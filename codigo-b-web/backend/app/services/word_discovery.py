"""Discover dictionary forms on actual native matrix windows, without running ELS again."""

from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
import re

from .data_loader import BOOK_FILES, load_reader_book
from .discovery_lexicon import load_translations
from .discovery_glossary import EDITORIAL_GLOSSES
from .reader_glosses import fragments, supplements
from .study import DIRECTIONS, _passes_column_guard
from .transliteration import normalize_hebrew


@dataclass(frozen=True)
class Vocabulary:
    display: dict[str, str]
    translations: dict[str, str]
    spellings: set[str]
    prefixes: set[str]
    minimum: int


@lru_cache(maxsize=4)
def vocabulary(root: Path, minimum: int) -> Vocabulary:
    display = {}
    for book in BOOK_FILES:
        for verse in load_reader_book(root, book):
            for form in re.findall("[א-ת]+", verse["text"]):
                if len(form) >= minimum:
                    # Reader glyphs in medial positions may use final forms.
                    display.setdefault(normalize_hebrew(form), normalize_hebrew(form[:-1]) + form[-1])
    if not display:
        raise ValueError("Vocabulario no disponible")
    try:
        translations = load_translations(root)
    except (OSError, ValueError):
        translations = {**supplements(), **EDITORIAL_GLOSSES}
    return index_vocabulary(display, translations, minimum)


def index_vocabulary(display: dict[str, str], translations: dict[str, str], minimum: int) -> Vocabulary:
    spellings = set(display) | {word[::-1] for word in display}
    prefixes = {word[:n] for word in spellings for n in range(1, len(word) + 1)}
    return Vocabulary(display, translations, spellings, prefixes, minimum)


def _adjacent(text, width, vocab):
    height = len(text) // width
    for start in range(len(text)):
        row, column = divmod(start, width)
        for dr, dc in DIRECTIONS:
            r, c = row, column
            word = ""
            while 0 <= r < height and 0 <= c < width:
                word += text[r * width + c]
                if word not in vocab.prefixes:
                    break
                if word in vocab.display:
                    step = dr * width + dc
                    yield word, range(start, start + len(word) * step, step)
                r += dr
                c += dc


def _stride(text, width, vocab):
    # Extend only viable prefixes. Preserve the first-candidate-per-start rule
    # from first_association, including starts consumed by the column guard.
    accepted = {}
    span = vocab.minimum - 1
    for start in range(len(text) - span):
        seen = set()
        for step in range(1, (len(text) - 1 - start) // span + 1):
            end = start + span * step
            spelling = text[start:end + 1:step]
            while spelling in vocab.prefixes:
                if spelling in vocab.spellings and spelling not in seen and spelling not in accepted:
                    seen.add(spelling)
                    cells = list(range(start, end + 1, step))
                    if _passes_column_guard(cells, width):
                        accepted[spelling] = cells
                end += step
                if end >= len(text):
                    break
                spelling += text[end]
    for word in vocab.display:
        if word in accepted:
            yield word, accepted[word]
        elif word[::-1] in accepted:
            yield word, reversed(accepted[word[::-1]])


def _base_hint(word: str, vocab: Vocabulary) -> str | None:
    # A possible prefix is not proof of a morphological analysis.
    if word not in vocab.translations and word[0] in "ובכלמהש" and len(word) >= 4:
        base = word[1:]
        if base in vocab.translations:
            return f"{vocab.display.get(base, base)} · {vocab.translations[base]}"
    return None


def scan_paths(rows: list[str], highlights: list[str], mode: str, vocab: Vocabulary):
    text = normalize_hebrew("".join(rows))
    width = len(rows[0])
    primary = set(highlights)
    scan = _adjacent if mode == "adjacent" else _stride
    for word, offsets in scan(text, width, vocab):
        cells = [f"{at // width}:{at % width}" for at in offsets]
        yield word, cells, [cell for cell in cells if cell in primary]


def discover_words(root: Path, rows: list[str], highlights: list[str], mode: str, minimum: int) -> dict:
    vocab = vocabulary(root, minimum)
    incomplete = fragments(root)
    items = []
    for word, cells, crossings in scan_paths(rows, highlights, mode, vocab):
        items.append({
            "word": vocab.display[word],
            "gloss": vocab.translations.get(word),
            "baseHint": _base_hint(word, vocab),
            "fragment": incomplete.get(word),
            "cells": cells,
            "crossings": crossings,
        })
    items.sort(key=lambda item: (not item["crossings"], not item["gloss"], -len(item["word"]), item["word"]))
    return {"items": items, "vocabulary": len(vocab.display)}
