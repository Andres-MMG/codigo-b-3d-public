"""Build normalized public-domain comparison editions with Python's standard library."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import tempfile
import unicodedata
import urllib.request
import xml.etree.ElementTree as element_tree
from dataclasses import dataclass
from pathlib import Path
from typing import Callable


PROJECT_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUTPUT_DIRECTORY = PROJECT_ROOT / "frontend" / "public" / "library"
DEFAULT_SOURCE_DIRECTORY = Path(tempfile.gettempdir()) / "codigo-b-public-library-sources"
OSHB_BASE_URL = "https://raw.githubusercontent.com/openscriptures/morphhb/master/wlc"
GUTENBERG_BASE_URL = "https://www.gutenberg.org/cache/epub"


@dataclass(frozen=True)
class Edition:
    identifier: str
    title: str
    language: str
    role: str
    edition: str
    source: str
    source_files: tuple[str, ...]
    extract: Callable[[Path], str]


HEBREW_FINALS = str.maketrans({"ך": "כ", "ם": "מ", "ן": "נ", "ף": "פ", "ץ": "צ"})
HEBREW_BASES = frozenset(chr(codepoint) for codepoint in range(0x05D0, 0x05EB))


def normalize_hebrew(text: str) -> str:
    """Keep Hebrew letters only and fold final forms to their base letters."""
    return "".join(character.translate(HEBREW_FINALS) for character in text if character in HEBREW_BASES)


def normalize_english(text: str) -> str:
    """Convert Unicode Latin prose to ASCII A-Z for alphabet-compatible searches."""
    decomposed = unicodedata.normalize("NFKD", text)
    return "".join(character for character in decomposed.upper() if "A" <= character <= "Z")


def _collect_ketiv_words(element: element_tree.Element) -> list[str]:
    element_type = element.get("type", "")
    if element.tag.rsplit("}", 1)[-1] == "note" or "qere" in element_type:
        return []
    if element.tag.rsplit("}", 1)[-1] == "w":
        return [_collect_written_text(element)]
    words: list[str] = []
    for child in element:
        words.extend(_collect_ketiv_words(child))
    return words


def _collect_written_text(element: element_tree.Element) -> str:
    element_type = element.get("type", "")
    if element.tag.rsplit("}", 1)[-1] == "note" or "qere" in element_type:
        return ""
    parts = [element.text or ""]
    for child in element:
        parts.append(_collect_written_text(child))
        parts.append(child.tail or "")
    return "".join(parts)


def extract_ketiv_hebrew(xml_text: str) -> str:
    """Extract verse words, retaining ketiv and excluding qere notes/readings."""
    root = element_tree.fromstring(xml_text)
    words: list[str] = []
    for verse in root.iter():
        if verse.tag.rsplit("}", 1)[-1] == "verse":
            words.extend(_collect_ketiv_words(verse))
    return normalize_hebrew("".join(words))


def extract_gutenberg_body(
    source_text: str, start_marker: str, end_marker: str | None = None, start_offset: int = 0
) -> str:
    """Return content bounded by a body marker and the Gutenberg trailer."""
    start = source_text.index(start_marker, start_offset) + len(start_marker)
    end = source_text.find("*** END OF THE PROJECT GUTENBERG EBOOK", start)
    if end == -1:
        raise ValueError("Project Gutenberg end marker was not found")
    if end_marker:
        marker_index = source_text.find(end_marker, start, end)
        if marker_index == -1:
            raise ValueError(f"End marker was not found: {end_marker}")
        end = marker_index
    body = source_text[start:end]
    return re.sub(r"\[Footnote:.*?\]", "", body, flags=re.IGNORECASE | re.DOTALL).strip()


def _without_headings(body: str, heading_pattern: str) -> str:
    return "\n".join(
        line for line in body.splitlines() if not re.fullmatch(heading_pattern, line.strip(), re.IGNORECASE)
    )


def extract_gita_verse_body(source_text: str) -> str:
    """Retain Gita verse prose while excluding editorial markers and footnotes."""
    body = extract_gutenberg_body(source_text, "CHAPTER I")
    footnotes = re.search(r"(?m)^\[FN#1\]\s{2,}", body)
    if footnotes:
        body = body[: footnotes.start()]
    body = re.sub(r"\[FN#\d+\]", "", body)
    # Arnold's chapter colophons span several lines, including the final title.
    chapters = re.split(r"(?m)^[ \t]*CHAPTER [IVXLCDM]+[ \t]*$", body)
    verses = [re.split(r"(?m)^[ \t]*HERE END(?:ETH|S)\b", part, maxsplit=1)[0] for part in chapters]
    return normalize_english("".join(verses))


def _extract_gita(source_directory: Path) -> str:
    return extract_gita_verse_body((source_directory / "gita.txt").read_text(encoding="utf-8"))


def _extract_dhammapada(source_directory: Path) -> str:
    body = extract_gutenberg_body(
        (source_directory / "dhammapada.txt").read_text(encoding="utf-8"), "Chapter I. The Twin-Verses"
    )
    return normalize_english(_without_headings(body, r"Chapter\s+[IVXLCDM]+\..*"))


def _extract_moby_dick(source_directory: Path) -> str:
    source = (source_directory / "moby.txt").read_text(encoding="utf-8")
    first_contents_entry = source.index("CHAPTER 1. Loomings.")
    body = extract_gutenberg_body(
        source,
        "CHAPTER 1. Loomings.",
        start_offset=first_contents_entry + 1,
    )
    return normalize_english(_without_headings(body, r"(?:CHAPTER\s+\d+\..*|EPILOGUE)"))


def _extract_hebrew_book(source_directory: Path, source_files: tuple[str, ...]) -> str:
    return "".join(extract_ketiv_hebrew((source_directory / file_name).read_text(encoding="utf-8")) for file_name in source_files)


def _hebrew_extractor(*source_files: str) -> Callable[[Path], str]:
    return lambda source_directory: _extract_hebrew_book(source_directory, source_files)


EDITIONS = (
    Edition("torah-wlc", "Torah (WLC)", "he", "study", "Westminster Leningrad Codex via OSHB (ketiv)", "https://github.com/openscriptures/morphhb/tree/master/wlc", ("Gen.xml", "Exod.xml", "Lev.xml", "Num.xml", "Deut.xml"), _hebrew_extractor("Gen.xml", "Exod.xml", "Lev.xml", "Num.xml", "Deut.xml")),
    Edition("isaiah", "Isaiah", "he", "study", "Westminster Leningrad Codex via OSHB (ketiv)", "https://raw.githubusercontent.com/openscriptures/morphhb/master/wlc/Isa.xml", ("Isa.xml",), _hebrew_extractor("Isa.xml")),
    Edition("joshua", "Joshua", "he", "study", "Westminster Leningrad Codex via OSHB (ketiv)", "https://raw.githubusercontent.com/openscriptures/morphhb/master/wlc/Josh.xml", ("Josh.xml",), _hebrew_extractor("Josh.xml")),
    Edition("judges", "Judges", "he", "study", "Westminster Leningrad Codex via OSHB (ketiv)", "https://raw.githubusercontent.com/openscriptures/morphhb/master/wlc/Judg.xml", ("Judg.xml",), _hebrew_extractor("Judg.xml")),
    Edition("psalms", "Psalms", "he", "study", "Westminster Leningrad Codex via OSHB (ketiv)", "https://raw.githubusercontent.com/openscriptures/morphhb/master/wlc/Ps.xml", ("Ps.xml",), _hebrew_extractor("Ps.xml")),
    Edition("proverbs", "Proverbs", "he", "study", "Westminster Leningrad Codex via OSHB (ketiv)", "https://raw.githubusercontent.com/openscriptures/morphhb/master/wlc/Prov.xml", ("Prov.xml",), _hebrew_extractor("Prov.xml")),
    Edition("gita", "The Bhagavad-Gita", "en", "study", "The Song Celestial, Edwin Arnold translation", "https://www.gutenberg.org/ebooks/2388", ("gita.txt",), _extract_gita),
    Edition("dhammapada", "Dhammapada", "en", "study", "Dhammapada, F. Max Mueller translation", "https://www.gutenberg.org/ebooks/2017", ("dhammapada.txt",), _extract_dhammapada),
    Edition("moby-dick", "Moby-Dick", "en", "control", "Moby Dick; Or, The Whale, Herman Melville", "https://www.gutenberg.org/ebooks/2701", ("moby.txt",), _extract_moby_dick),
)


def download_sources(source_directory: Path) -> None:
    """Download only the pinned public text inputs, anonymously over HTTPS."""
    source_directory.mkdir(parents=True, exist_ok=True)
    source_urls = {
        **{file_name: f"{OSHB_BASE_URL}/{file_name}" for edition in EDITIONS[:6] for file_name in edition.source_files},
        "gita.txt": f"{GUTENBERG_BASE_URL}/2388/pg2388.txt",
        "dhammapada.txt": f"{GUTENBERG_BASE_URL}/2017/pg2017.txt",
        "moby.txt": f"{GUTENBERG_BASE_URL}/2701/pg2701.txt",
    }
    for file_name, url in source_urls.items():
        with urllib.request.urlopen(url, timeout=60) as response:
            (source_directory / file_name).write_bytes(response.read())


def catalog_item(output_directory: Path, edition: Edition) -> dict[str, object]:
    text = (output_directory / f"{edition.identifier}.txt").read_bytes()
    if b"\n" in text or b"\r" in text or text.startswith(b"\xef\xbb\xbf"):
        raise ValueError(f"{edition.identifier}.txt must not include line endings or a BOM")
    decoded = text.decode("utf-8")
    normalizer = normalize_hebrew if edition.language == "he" else normalize_english
    if decoded != normalizer(decoded):
        raise ValueError(f"{edition.identifier}.txt is not normalized")
    return {"id": edition.identifier, "title": edition.title, "lang": edition.language, "role": edition.role, "edition": edition.edition, "source": edition.source, "sha256": hashlib.sha256(text).hexdigest(), "length": len(decoded)}


def write_catalog(output_directory: Path) -> None:
    catalog = [catalog_item(output_directory, edition) for edition in EDITIONS]
    (output_directory / "catalog.json").write_text(json.dumps(catalog, ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="")


def verify_catalog(output_directory: Path) -> None:
    catalog = json.loads((output_directory / "catalog.json").read_text(encoding="utf-8"))
    expected_ids = [edition.identifier for edition in EDITIONS]
    if [item["id"] for item in catalog] != expected_ids:
        raise ValueError("catalog IDs do not match the requested editions")
    for edition, item in zip(EDITIONS, catalog, strict=True):
        expected = catalog_item(output_directory, edition)
        if item != expected:
            raise ValueError(f"catalog integrity mismatch: {edition.identifier}")


def build_library(source_directory: Path, output_directory: Path) -> None:
    output_directory.mkdir(parents=True, exist_ok=True)
    for edition in EDITIONS:
        content = edition.extract(source_directory)
        if not content:
            raise ValueError(f"empty extraction: {edition.identifier}")
        (output_directory / f"{edition.identifier}.txt").write_bytes(content.encode("utf-8"))
    write_catalog(output_directory)
    verify_catalog(output_directory)


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-directory", type=Path, default=DEFAULT_SOURCE_DIRECTORY)
    parser.add_argument("--output-directory", type=Path, default=DEFAULT_OUTPUT_DIRECTORY)
    parser.add_argument("--download", action="store_true", help="download the explicitly listed anonymous public inputs")
    return parser.parse_args()


def main() -> None:
    arguments = parse_arguments()
    if arguments.download:
        download_sources(arguments.source_directory)
    build_library(arguments.source_directory, arguments.output_directory)
    print(f"built {len(EDITIONS)} editions in {arguments.output_directory}")


if __name__ == "__main__":
    main()
