from dataclasses import dataclass
from functools import lru_cache
from hashlib import sha256
from pathlib import Path
import os
import re

from .packed_corpus import read_packed_corpus
from .transliteration import normalize_hebrew

PENTA_SHA256 = "5841a81f12f5ec17bcd84a3d1858241cd298ddc78a2ac2386bdcb58e2e5da0ae"
PENTA_LENGTH = 304858
PENTA_ENCODING = "cp1255"
PENTA_RELATIVE_PATH = "install/DATOS/BIBLIA/PENTA.H"
PACKED_RELATIVE_PATH = "Instalación/Penta._"
BOOK_FILES = {
    "genesis": "L1H.TXT",
    "exodus": "L2H.TXT",
    "leviticus": "L3H.TXT",
    "numbers": "L4H.TXT",
    "deuteronomy": "L5H.TXT",
}
VERSE_RE = re.compile(r"^(\d{2})-(.+?)\s*-\s*(\d{2})$")


@dataclass(frozen=True)
class CanonicalCorpus:
    text: str
    sha256: str
    raw_text: str = ""
    source_file: str = PENTA_RELATIVE_PATH
    encoding: str = PENTA_ENCODING
    normalization: str = "Hebrew consonants; final forms mapped to base letters; positions preserved"


def _read_installed(path: Path) -> bytes:
    try:
        with path.open("rb") as stream:
            return stream.read(PENTA_LENGTH + 1)
    except PermissionError:
        if os.name != "nt":
            raise
        # Windows CRT collapses access denied and sharing violations to
        # EACCES. Repeat a read-only open to retain the OS error code.
        import _winapi
        handle = _winapi.CreateFile(str(path), _winapi.GENERIC_READ, 7, 0,
                                    _winapi.OPEN_EXISTING, 0x80, 0)
        _winapi.CloseHandle(handle)
        # The original may have released the file during the probe.
        with path.open("rb") as stream:
            return stream.read(PENTA_LENGTH + 1)


@lru_cache(maxsize=2)
def load_canonical_corpus(root: Path) -> CanonicalCorpus:
    source = PENTA_RELATIVE_PATH
    try:
        raw = _read_installed(root / source)
    except OSError as error:
        if getattr(error, "winerror", None) != 32:
            raise
        source = PACKED_RELATIVE_PATH
        try:
            raw = read_packed_corpus(root / source)
        except (OSError, ValueError) as backup_error:
            raise ValueError(
                "PENTA.H está en uso y no hay una copia de instalación verificada. "
                "Cierre el programa original y repita la consulta."
            ) from backup_error
    actual_hash = sha256(raw).hexdigest()
    if actual_hash != PENTA_SHA256 or len(raw) != PENTA_LENGTH:
        raise ValueError(
            f"Corpus PENTA.H no verificado: SHA-256 {actual_hash}, {len(raw)} bytes. "
            f"Se esperaba {PENTA_SHA256}, {PENTA_LENGTH} bytes. "
            "Restaure la copia original; no se modificó el archivo."
        )
    decoded = raw.decode(PENTA_ENCODING, errors="strict")
    text = normalize_hebrew(decoded)
    if len(text) != PENTA_LENGTH:
        raise ValueError("La normalización cambió la longitud de PENTA.H; búsqueda detenida.")
    return CanonicalCorpus(text=text, sha256=actual_hash, raw_text=decoded, source_file=source)


def load_hebrew_torah(root: Path, search_in: str) -> tuple[str, list[dict], str]:
    if search_in != "pentateuch":
        raise ValueError("La búsqueda por libro requiere una alineación verificada con PENTA.H.")
    corpus = load_canonical_corpus(root)
    # Reader offsets are deliberately never used as canonical search references.
    return corpus.text, [], "PENTA.H original verificado (Windows-1255)"


def parse_verse_line(line: str) -> tuple[int, int, str] | None:
    match = VERSE_RE.match(line.strip())
    if not match:
        return None
    chapter, text, verse = match.groups()
    return int(chapter), int(verse), text.strip()


def load_reader_book(root: Path, book: str) -> list[dict]:
    """Read the independent Hebrew display text, without canonical offsets."""
    path = root / "install" / "DATOS" / "INFO" / BOOK_FILES[book]
    verses = []
    for line in path.read_text(encoding=PENTA_ENCODING, errors="strict").splitlines():
        parsed = parse_verse_line(line)
        if parsed:
            chapter, verse, visual_text = parsed
            verses.append({"book": book, "chapter": chapter, "verse": verse, "text": visual_text[::-1]})
    return verses
