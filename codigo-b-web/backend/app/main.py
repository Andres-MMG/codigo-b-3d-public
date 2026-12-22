import asyncio
import os
from pathlib import Path
from threading import BoundedSemaphore, Event
from time import perf_counter

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .schemas import CorpusMeta, MatrixRequest, MatrixResponse, SearchMeta, SearchRequest, SearchResponse, SearchResult
from .resource_routes import router as resource_router
from .traffic import TrafficGuard
from .accounts import configured_accounts
from .volume_api import LayerRequest, VolumeRequest, experiment, layer_windows
from .services.volume_words import SheetRequest, sheet_words
from .services.result_stack import StackRequest, analyze_stack
from .schemas import AssociationRequest, MatrixView, SecondaryRequest, SheetReferences, StudyTerm, VerseRequest
from .services.study import find_lines, first_association
from .schemas import DiscoveryRequest
from .services.word_discovery import discover_words
from .services.candidate_terms import OTHER_BOOKS
from .services.reader_glosses import fragments, supplements
from .services.discovery_glossary import EDITORIAL_GLOSSES
from .services.suggestions import candidates, scan_terms
from .services.verse_context import lookup_verses
from .services.data_loader import load_canonical_corpus
from .services.els import MAX_SECONDS, MAX_WORK_UNITS, SearchCancelled, search_els
from .services.matrix_view import build_matrix_view
from .services.sheet_passages import sheet_passages
from .services.transliteration import prepare_primary_input, latin_fragments, ACCENTS, PreparedInput

ROOT = Path(__file__).resolve().parents[3]
SEARCH_GATE = BoundedSemaphore(2)
# Only built-in examples can be shared across visitors. Keys include every
# validated search field. The mounted, verified corpus is fixed per process.
POPULAR_QUERIES = frozenset(
    [SearchRequest(pattern=name, language="latin").model_dump_json() for name in ("BITCOIN", "COVID19")]
    + [SearchRequest(pattern=name, minSkip=skip, maxSkip=skip).model_dump_json() for name, skip in (
        ("יצחקרבין", 4772), ("הנשיאקנדי", 3824), ("פרלהרבור", 6158), ("היטלר", 3), ("לינקולן", 131),
    )]
)
POPULAR_RESULTS: dict[str, SearchResponse] = {}
app = FastAPI(title="Codigo B API", version="0.3.0")
app.add_middleware(
    CORSMiddleware, allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"],
    allow_credentials=False, allow_methods=["GET", "POST"], allow_headers=["Content-Type"],
)
app.add_middleware(
    TrafficGuard,
    # The desktop workbench sends rapid batches from a single local address.
    # Keep the public image strict; neither setting changes the worker ceiling.
    expensive_capacity=8 if os.getenv("CODIGO_B_RESOURCE_MODE") == "web" else 100,
    trusted_proxy_ips=tuple(
        value.strip() for value in os.getenv("CODIGO_B_TRUSTED_PROXIES", "").split(",") if value.strip()
    ),
)
app.include_router(resource_router)
app.include_router(configured_accounts())


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


def verified_corpus():
    try:
        return load_canonical_corpus(ROOT)
    except OSError as error:
        raise HTTPException(status_code=503, detail="PENTA.H no está disponible. Revise la instalación local.") from error
    except ValueError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error


@app.post("/api/v1/search/stack")
def result_stack(payload: StackRequest) -> dict:
    if not SEARCH_GATE.acquire(blocking=False):
        raise HTTPException(status_code=429, detail="Hay dos búsquedas en curso. Inténtelo de nuevo en unos segundos.")
    try:
        return analyze_stack(ROOT, verified_corpus().raw_text, payload)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except OSError as error:
        raise HTTPException(status_code=503, detail="No se pudo consultar el diccionario local.") from error
    finally:
        SEARCH_GATE.release()


@app.post("/api/v1/search/volume")
def volume_endpoint(payload: VolumeRequest) -> dict:
    if not SEARCH_GATE.acquire(blocking=False):
        raise HTTPException(status_code=429, detail="Hay dos búsquedas en curso. Inténtelo de nuevo en unos segundos.")
    try:
        return experiment(payload, verified_corpus().text)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    finally:
        SEARCH_GATE.release()


@app.post("/api/v1/search/volume/words")
def volume_words(payload: SheetRequest) -> list[dict]:
    if not SEARCH_GATE.acquire(blocking=False):
        raise HTTPException(status_code=429, detail="Hay dos búsquedas en curso. Inténtelo de nuevo en unos segundos.")
    try:
        return sheet_words(ROOT, verified_corpus().text, payload)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except OSError as error:
        raise HTTPException(status_code=503, detail="No se pudo consultar el diccionario local.") from error
    finally:
        SEARCH_GATE.release()


@app.post("/api/v1/search/volume/layers")
def volume_layers(payload: LayerRequest) -> list[dict]:
    try:
        return layer_windows(payload, verified_corpus().raw_text)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@app.post("/api/v1/search/matrix", response_model=MatrixResponse)
def matrix_endpoint(payload: MatrixRequest) -> MatrixResponse:
    corpus = verified_corpus()
    try:
        matrix = build_matrix_view(corpus.raw_text, payload.position, payload.distance, payload.length)
        return MatrixResponse(status="available", matrix=matrix)
    except ValueError as error:
        return MatrixResponse(status="unavailable", reason=str(error))


@app.post("/api/v1/search/verses/sheet")
def sheet_verse_endpoint(payload: MatrixRequest) -> dict:
    corpus = verified_corpus()
    try:
        return sheet_passages(ROOT, corpus.raw_text, payload)
    except ValueError as error:
        raise HTTPException(status_code=422, detail="Ventana de lectura no disponible.") from error


@app.post("/api/v1/search/discover")
def discovery_endpoint(payload: DiscoveryRequest) -> dict:
    matrix = matrix_endpoint(payload.window)
    if matrix.matrix is None:
        raise HTTPException(status_code=422, detail=matrix.reason)
    try:
        return discover_words(ROOT, matrix.matrix.rows, matrix.matrix.highlightPrimaryCells,
                              payload.mode, payload.minimum)
    except (OSError, ValueError) as error:
        raise HTTPException(status_code=503, detail="No se pudo leer el vocabulario local.") from error


@app.get("/api/v1/search/readings")
def readings_endpoint() -> dict:
    # Do not send the original installation's private dictionary to the client.
    try:
        return {"glosses": {**supplements(), **EDITORIAL_GLOSSES}, "fragments": fragments(ROOT),
                "books": [title.split()[0] for title in OTHER_BOOKS]}
    except (OSError, ValueError) as error:
        raise HTTPException(status_code=503, detail="No se pudieron actualizar las lecturas.") from error


@app.post("/api/v1/search/suggestions")
def suggestions_endpoint(payload: DiscoveryRequest) -> dict:
    matrix = matrix_endpoint(payload.window)
    if matrix.matrix is None:
        raise HTTPException(status_code=422, detail=matrix.reason)
    try:
        catalog = candidates(ROOT, payload.minimum)
        return {"terms": catalog.terms,
                "suggestions": scan_terms(matrix.matrix.rows, matrix.matrix.highlightPrimaryCells, payload.mode, catalog)}
    except (OSError, ValueError) as error:
        raise HTTPException(status_code=503, detail="No se pudieron consultar los términos adicionales.") from error


@app.post("/api/v1/search/verses")
def verse_endpoint(payload: VerseRequest) -> list[dict | None]:
    if any(not 1 <= position <= 304858 for position in payload.positions):
        raise HTTPException(status_code=422, detail="Posición fuera del corpus.")
    verified_corpus()
    return lookup_verses(ROOT, payload.positions)


def study_pattern(payload: StudyTerm) -> str:
    try:
        return prepare_primary_input(payload.pattern, payload.language, payload.patternMode).search_pattern
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


def study_result(pattern: str, paths: list[list[str]], primary: list[str]) -> dict:
    cells = {cell for path in paths for cell in path}
    return {"pattern": pattern, "paths": paths,
            "intersections": [cell for cell in primary if cell in cells]}


def match_association(matrix: MatrixView | None, pattern: str, adjacent: bool) -> dict | None:
    if matrix is None:
        return None
    path = first_association(matrix.rows, pattern)
    paths = [path] if path else []
    if adjacent:
        # Localizar can read the same cells in reverse. Keep desktop order.
        seen = {frozenset(path)}
        for line in find_lines(matrix.rows, pattern):
            key = frozenset(line)
            if key not in seen:
                paths.append(line)
                seen.add(key)
    return study_result(pattern, paths, matrix.highlightPrimaryCells)


@app.post("/api/v1/search/associations")
def association_endpoint(payload: AssociationRequest) -> list[dict | None]:
    pattern = study_pattern(payload)
    return [match_association(matrix_endpoint(window).matrix, pattern, payload.includeAdjacent)
            for window in payload.windows]


@app.post("/api/v1/search/associations/sheet")
def sheet_references(payload: SheetReferences) -> list[dict | None]:
    patterns = [study_pattern(term) for term in payload.terms]
    matrix = matrix_endpoint(payload.window).matrix
    return [match_association(matrix, pattern, True) for pattern in patterns]


@app.post("/api/v1/search/secondary")
def secondary_endpoint(payload: SecondaryRequest) -> dict:
    pattern = study_pattern(payload)
    window = matrix_endpoint(payload.window)
    if window.matrix is None:
        raise HTTPException(status_code=422, detail=window.reason)
    return study_result(pattern, find_lines(window.matrix.rows, pattern), window.matrix.highlightPrimaryCells)


@app.post("/api/v1/search/els", response_model=SearchResponse)
async def search_endpoint(payload: SearchRequest, request: Request) -> SearchResponse:
    if payload.maxSkip < payload.minSkip:
        raise HTTPException(status_code=422, detail="El salto máximo debe ser mayor o igual al mínimo.")
    if payload.searchIn != "pentateuch":
        raise HTTPException(status_code=422, detail="La búsqueda por libro no está disponible: falta una alineación verificada con PENTA.H.")
    if payload.secondaryPattern and payload.secondaryPattern.strip():
        raise HTTPException(status_code=422, detail="Seleccione primero una matriz y use /api/v1/search/secondary.")
    try:
        prepared = prepare_primary_input(payload.pattern, payload.language, payload.patternMode)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    key = payload.model_dump_json()
    cached = POPULAR_RESULTS.get(key)
    if cached is not None:
        result = cached.model_copy(deep=True)
        result.meta.notices.append("Ejemplo reutilizado. El tiempo indicado corresponde al cálculo original.")
        return result
    if not SEARCH_GATE.acquire(blocking=False):
        raise HTTPException(status_code=429, detail="Hay dos búsquedas en curso. Espere a que termine una e inténtelo de nuevo.")
    cancelled = Event()
    try:
        worker = asyncio.get_running_loop().run_in_executor(None, run_search, payload, prepared, cancelled)
    except BaseException:
        SEARCH_GATE.release()
        raise
    try:
        while not worker.done():
            await asyncio.wait({worker}, timeout=0.05)
            if not worker.done() and await request.is_disconnected():
                cancelled.set()
        result = worker.result()
        if cancelled.is_set():
            raise SearchCancelled
        if key in POPULAR_QUERIES and not result.meta.partial and not result.meta.truncated and len(result.results) <= 64:
            # The event loop owns this bounded map; workers never touch it.
            POPULAR_RESULTS[key] = result.model_copy(deep=True)
        return result
    except SearchCancelled:
        raise HTTPException(status_code=499, detail="Búsqueda cancelada.") from None
    finally:
        cancelled.set()
        if not worker.done():
            # A cancelled request may leave a worker winding down. Consume its
            # eventual error; the worker releases its slot, not the caller.
            worker.add_done_callback(lambda task: None if task.cancelled() else task.exception())


def run_search(payload: SearchRequest, prepared: PreparedInput, cancelled: Event) -> SearchResponse:
    # The real worker owns its slot even if the ASGI request disappears.
    started = perf_counter()
    try:
        corpus = verified_corpus()
        outcome = search_els(corpus.text, prepared.search_pattern, payload.minSkip, payload.maxSkip,
                             payload.direction, max_results=payload.maxResults, cancelled=cancelled.is_set)
        results = [SearchResult(
            id=f"{ordinal + 1}-{hit['start'] + 1}-{hit['skip']}", pattern=payload.pattern,
            transformedPattern=prepared.search_pattern, matchedSequence=hit["sequence"],
            letterPositions=[at + 1 for at in hit["positions"]], startPosition=hit["start"] + 1,
            skip=hit["skip"], direction=hit["direction"],
            witness={"p": hit["p"], "q": hit["q"], "signedStep": hit["signed_step"]},
        ) for ordinal, hit in enumerate(outcome.hits)]
        if results:
            first = results[0]
            first.matrix = matrix_endpoint(MatrixRequest(position=first.startPosition, distance=first.skip,
                                                         length=len(prepared.search_pattern))).matrix
        fragments = (latin_fragments(payload.pattern.strip(" ").upper().translate(ACCENTS))
                     if payload.language == "latin" else [])
        return SearchResponse(results=results, meta=SearchMeta(
            durationMs=round((perf_counter() - started) * 1000, 2), returnedMatches=len(results),
            source=f"Corpus verificado · {corpus.source_file} (Windows-1255)", partial=outcome.partial,
            truncated=outcome.partial, reason=outcome.reason, workUnits=outcome.work_units,
            workLimit=MAX_WORK_UNITS, maxResults=payload.maxResults, timeLimitSeconds=MAX_SECONDS,
            orientationReversed=outcome.orientation_reversed,
            input={"displayPattern": prepared.display_pattern, "logicalDisplay": prepared.logical_display,
                   "transformedPattern": prepared.transformed_pattern, "searchPattern": prepared.search_pattern,
                   "displayUnits": list(prepared.display_pattern.encode("cp1255")), "fragments": fragments,
                   "language": payload.language},
            corpus=CorpusMeta(sourceFile=corpus.source_file, sha256=corpus.sha256, length=len(corpus.text),
                              encoding=corpus.encoding, normalization=corpus.normalization),
            notices=[
                "Orden de registros y matriz lógica reconstruidos de evidencia estática; no se afirma paridad visual o de ejecución completa.",
                "Posiciones desde 1. Solo se muestran referencias del lector con coincidencia íntegra y única. No se estima significación estadística.",
                "El salto mínimo, la dirección restringida y un límite menor de resultados son extensiones web; no reordenan los registros.",
                "Si el servidor detecta una desconexión, interrumpe el cálculo en el siguiente punto de control.",
            ],
        ))
    finally:
        SEARCH_GATE.release()


# Registered last so API/resource routes retain priority. No asset redistribution.
FRONTEND_DIST = ROOT / "codigo-b-web/frontend/dist"
if FRONTEND_DIST.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")
