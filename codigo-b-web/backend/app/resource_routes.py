from functools import lru_cache
from hashlib import sha256
import os
from pathlib import Path

from fastapi import APIRouter, HTTPException, Response

from .services.resources import FONT_SHA256, get_catalog, load_document, load_original_font
from .services.web_resources import web_resources

router = APIRouter(prefix="/api/v1/resources")
ROOT = Path(__file__).resolve().parents[3]
WEB_FONT = Path(__file__).with_name("DejaVuSans.ttf")


def _web_mode() -> bool:
    return os.environ.get("CODIGO_B_RESOURCE_MODE") == "web"


@lru_cache(maxsize=1)
def _web_font(path: Path) -> tuple[bytes, str]:
    raw = path.read_bytes()
    if not raw.startswith(b"\x00\x01\x00\x00"):
        raise ValueError("Invalid TTF")
    return raw, sha256(raw).hexdigest()


@router.get("")
def catalog_endpoint() -> dict:
    return web_resources()[0] if _web_mode() else get_catalog()


@router.get("/font/wehad")
def font_endpoint() -> Response:
    try:
        raw, digest = _web_font(WEB_FONT) if _web_mode() else (load_original_font(ROOT), FONT_SHA256)
    except (OSError, ValueError) as error:
        raise HTTPException(status_code=503, detail="No se pudo verificar la tipografía.") from error
    return Response(content=raw, media_type="font/ttf", headers={
        "Cache-Control": "private, max-age=86400",
        "ETag": f'"{digest}"',
        "X-Content-Type-Options": "nosniff",
    })


@router.get("/{resource_id}")
def document_endpoint(resource_id: str) -> dict:
    try:
        if _web_mode():
            return web_resources()[1][resource_id]
        return load_document(ROOT, resource_id)
    except KeyError as error:
        raise HTTPException(status_code=404, detail="Identificador de recurso no autorizado.") from error
    except (OSError, ValueError) as error:
        raise HTTPException(status_code=503, detail="Recurso no disponible.") from error
