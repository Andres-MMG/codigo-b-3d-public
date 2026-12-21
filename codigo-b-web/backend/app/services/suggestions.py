"""Independent candidate labels matched against the same geometry as discovery."""
from collections import defaultdict
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
import re

from .candidate_terms import INITIALS, OTHER_BOOKS, PAIRS
from .transliteration import normalize_hebrew, prepare_primary_input
from .word_discovery import Vocabulary, index_vocabulary, scan_paths, vocabulary


@dataclass(frozen=True)
class Candidates:
    index: Vocabulary
    labels: dict[str, list[tuple[str, str]]]
    terms: int


@lru_cache(maxsize=4)
def candidates(root: Path, minimum: int) -> Candidates:
    labels = defaultdict(list)
    pool = {("sigla", term) for term in INITIALS.split()}
    for line in PAIRS.strip().splitlines():
        spanish, english = line.split()
        pool.update([("es", spanish.upper()), ("en", english.upper())])
    # Only individual Spanish words, never whole definitions or arbitrary stems.
    for gloss in vocabulary(root, minimum).translations.values():
        for term in gloss.split(" / "):
            if re.fullmatch("[a-záéíóúüñ]{3,25}", term):
                pool.add(("es", term.upper()))
    for language, label in sorted(pool):
        try:
            pattern = prepare_primary_input(label, "latin", "standard").search_pattern
        except ValueError:
            continue
        if len(pattern) >= minimum:
            labels[pattern].append((language, label))
    for source, readings in OTHER_BOOKS.items():
        for form, gloss in readings.items():
            word = normalize_hebrew(form)
            if len(word) >= minimum:
                labels[word].append(("book", f"{source} · {gloss}"))
    index = index_vocabulary({word: word for word in labels}, {}, minimum)
    return Candidates(index, dict(labels), sum(map(len, labels.values())))


def scan_terms(rows: list[str], highlights: list[str], mode: str, catalog: Candidates) -> list[dict]:
    items = []
    for word, cells, crossings in scan_paths(rows, highlights, mode, catalog.index):
        # Manual associations return increasing native offsets even on a reverse hit.
        if mode == "stride":
            cells = sorted(cells, key=lambda cell: tuple(map(int, cell.split(":"))))
            crossings = [cell for cell in highlights if cell in cells]
        for language, label in catalog.labels[word]:
            items.append({"word": word, "cells": cells, "crossings": crossings, "label": label, "language": language})
    items.sort(key=lambda item: (not item["crossings"], -len(item["word"]), item["label"]))
    return items
