"""Locally authored senses; reader fragments are never evidence of a full word."""
from functools import lru_cache
from pathlib import Path
import re

from .data_loader import BOOK_FILES, load_reader_book
from .transliteration import normalize_hebrew

_FINAL = str.maketrans("כמנפצ", "ךםןףץ")


def display_form(word: str) -> str:
    return word[:-1] + word[-1:].translate(_FINAL)


@lru_cache(maxsize=1)
def supplements() -> dict[str, str]:
    result = {}
    for name in ("crossings", "aleph", "vav", "lamed"):
        source = Path(__file__).with_name(f"gloss_{name}.tsv")
        try:
            lines = source.read_text(encoding="utf-8").splitlines()
        except FileNotFoundError:
            # The public source edition only includes the built-in glossary.
            continue
        for line in lines:
            if not line or line.startswith("#"):
                continue
            word, label = line.split("\t")
            if not word or word != normalize_hebrew(word) or not label.strip() or word in result:
                raise ValueError(f"Invalid or repeated glossary entry: {source.name} / {word}")
            result[word] = label.strip()
    return result


@lru_cache(maxsize=4)
def fragments(root: Path) -> dict[str, str]:
    """Preserve the old tokenizer's paths but explain isolated parts of a token.

    The fifth visual reader uses a grave accent where the other readers use
    aleph. Do not classify a part as a fragment if it also occurs on its own.
    """
    independent = set()
    parts: dict[str, set[str]] = {}
    for book in BOOK_FILES:
        for verse in load_reader_book(root, book):
            for token in re.findall("[א-ת`]+", verse["text"]):
                if "`" not in token:
                    independent.add(normalize_hebrew(token))
                    continue
                whole = display_form(normalize_hebrew(token.replace("`", "א")))
                for piece in token.split("`"):
                    if len(piece) >= 3:
                        parts.setdefault(normalize_hebrew(piece), set()).add(whole)
    return {part: " / ".join(sorted(forms)) for part, forms in parts.items() if part not in independent}
