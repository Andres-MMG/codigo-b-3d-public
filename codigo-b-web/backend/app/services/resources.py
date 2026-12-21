"""Pinned local-only resources; client identifiers never become filesystem paths."""

from functools import lru_cache
from hashlib import sha256
import json
from pathlib import Path

from .rtf_reader import MAX_SOURCE_BYTES, RtfParseError, parse_rtf

MANIFEST = json.loads(Path(__file__).with_name("resource_manifest.json").read_text(encoding="utf-8"))
RESOURCES = {item["id"]: item for item in MANIFEST}
FONT_SHA256 = "5a895a752182997e4b400f90769e7c5ee61d9245986855ba98edf8c4fc4689ba"
FONT_LENGTH = 40316


def get_catalog() -> dict:
    catalog = {"lexicon": [], "help": []}
    for item in MANIFEST:
        public_item = {key: value for key, value in item.items() if key != "relativePath"}
        catalog[item["kind"]].append(public_item)
    catalog["lexicon"].sort(key=lambda item: "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ".index(item["title"]))
    return catalog


def _read_verified(path: Path, expected_hash: str, expected_bytes: int, limit: int) -> bytes:
    with path.open("rb") as stream:
        raw = stream.read(limit + 1)
    if len(raw) > limit or len(raw) != expected_bytes or sha256(raw).hexdigest() != expected_hash:
        raise ValueError("El recurso original no coincide con su tamaño y SHA-256 verificados; lectura detenida.")
    return raw


@lru_cache(maxsize=33)
def load_document(root: Path, resource_id: str) -> dict:
    if resource_id not in RESOURCES:
        raise KeyError(resource_id)
    item = RESOURCES[resource_id]
    path = root / item["relativePath"]
    if not path.resolve().is_relative_to((root / "install/DATOS").resolve()):
        raise ValueError("El recurso debe permanecer dentro de su carpeta original.")
    raw = _read_verified(path, item["sha256"], item["bytes"], MAX_SOURCE_BYTES)
    parsed = parse_rtf(raw)
    if not any(run["text"].strip() for paragraph in parsed["paragraphs"] for run in paragraph["runs"]):
        raise RtfParseError("El recurso no contiene texto recuperable.")
    return {
        "status": "complete",
        "id": resource_id,
        "kind": item["kind"],
        "title": item["title"],
        "noEntries": item["noEntries"],
        "source": {"filename": item["filename"], "sha256": item["sha256"], "bytes": len(raw)},
        "extraction": {"format": "bounded-rtf-text-runs-v1", "codePage": 1252, "fontMode": "legacy-glyph-display-only"},
        "paragraphs": parsed["paragraphs"],
        "warnings": parsed["warnings"] + [
            "Tipografía hebrea original; solo visualización. Se conservan códigos CP1252 y orden de origen, sin transcripción Unicode ni copia a la búsqueda.",
            "Contenido local y privado. No se certifica paridad visual con el programa original ni autorización de redistribución.",
        ],
    }


@lru_cache(maxsize=1)
def load_original_font(root: Path) -> bytes:
    return _read_verified(root / "Instalación/Wehad.ttf", FONT_SHA256, FONT_LENGTH, FONT_LENGTH)
