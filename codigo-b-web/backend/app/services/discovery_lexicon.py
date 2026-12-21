"""Local Hebrew-to-Spanish discovery translations from verified legacy resources."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
import re

from .discovery_glossary import EDITORIAL_GLOSSES
from .reader_glosses import supplements
from .resources import get_catalog, load_document
from .transliteration import normalize_hebrew

_WHITESPACE = re.compile(r"\s+")


@lru_cache(maxsize=4)
def load_translations(root: Path) -> dict[str, str]:
    """Return normalized Hebrew keys with Spanish source or reviewed glossary glosses.

    The original lexicon remains read-only: entries are decoded only in memory via
    the verified resource loader and are never copied into the repository.
    """
    normalized_root = Path(root)
    source_glosses: dict[str, set[str]] = {}
    for item in get_catalog()["lexicon"]:
        document = load_document(normalized_root, item["id"])
        for paragraph in document["paragraphs"]:
            spanish = _spanish_label(paragraph["runs"])
            if not spanish:
                continue
            for carrier in _legacy_carriers(paragraph["runs"]):
                word = _decode_legacy_carrier(carrier)
                if word:
                    source_glosses.setdefault(word, set()).add(spanish)

    translations = {
        word: " / ".join(sorted(glosses, key=str.casefold))
        for word, glosses in source_glosses.items()
    }
    for word, gloss in EDITORIAL_GLOSSES.items():
        translations.setdefault(word, gloss)
    return {**supplements(), **translations}


def _spanish_label(runs: list[dict[str, str]]) -> str:
    text = " ".join(run["text"].strip() for run in runs if run["kind"] == "plain")
    return _WHITESPACE.sub(" ", text).strip().casefold()


def _legacy_carriers(runs: list[dict[str, str]]) -> tuple[str, ...]:
    return tuple(run["text"].strip() for run in runs if run["kind"] == "legacy-font")


def _decode_legacy_carrier(carrier: str) -> str:
    """Decode CP1252-preserved glyph bytes from the right-to-left Wehad font."""
    try:
        visual_order = carrier.encode("cp1252").decode("cp1255")
    except UnicodeError:
        return ""
    return normalize_hebrew(visual_order[::-1])
