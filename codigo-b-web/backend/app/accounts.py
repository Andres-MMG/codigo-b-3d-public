"""Same-origin, opt-in search library. Only explicit queries leave the browser journal."""
from contextlib import closing, contextmanager
from hashlib import scrypt, sha256
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
from threading import BoundedSemaphore, Lock
from time import time
from typing import Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute
from pydantic import BaseModel, ConfigDict, Field, SecretStr

from .schemas import SearchRequest
from .country import country_for
from .owner import OWNER_SCHEMA, activate, is_owner
from .visits import VisitStore
from .services.transliteration import prepare_primary_input
from .community import COMMUNITY_SCHEMA, attach_community

TTL = 7 * 86400
HASH_SLOTS = BoundedSemaphore(2)
MAX_SAVED = 50
MAX_SHARED = 10
DEV_ORIGIN = "http://127.0.0.1:5173"
SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT, alias TEXT NOT NULL UNIQUE, salt BLOB NOT NULL,
    verifier BLOB NOT NULL, terms_version TEXT NOT NULL, accepted_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
    token BLOB PRIMARY KEY, owner INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
    expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS by_expiry ON sessions(expires);
CREATE INDEX IF NOT EXISTS by_owner ON sessions(owner,expires);
CREATE TABLE IF NOT EXISTS saved (
    id TEXT PRIMARY KEY, owner INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
    query TEXT NOT NULL, created INTEGER NOT NULL, share TEXT UNIQUE
);
CREATE INDEX IF NOT EXISTS by_library ON saved(owner,created);
""" + COMMUNITY_SCHEMA + """
"""


class Password(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    password: SecretStr = Field(min_length=15, max_length=128)


class Credentials(Password):
    alias: str = Field(pattern=r"^[a-zA-Z][a-zA-Z0-9_-]{2,29}$")


class Registration(Credentials):
    termsVersion: Literal["2"]


class Enrollment(BaseModel):
    code: SecretStr = Field(min_length=43, max_length=43)


class Visit(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    consent: Literal["2"]
    source: Literal["direct", "youtube", "google", "other"]


class SavedQuery(SearchRequest):
    model_config = ConfigDict(extra="forbid", strict=True)
    searchIn: Literal["pentateuch"] = "pentateuch"
    secondaryPattern: None = None


class Publication(BaseModel):
    confirm: Literal[True]


def _derive(password: SecretStr, salt: bytes) -> bytes:
    if not HASH_SLOTS.acquire(False):
        raise HTTPException(429, "Servicio ocupado. Inténtalo de nuevo.", headers={"Retry-After":"3"})
    try:
        return scrypt(password.get_secret_value().encode(), salt=salt, n=32768, r=8, p=3,
                      maxmem=64 * 1024 * 1024, dklen=32)
    finally:
        HASH_SLOTS.release()


def _verify(row, password: SecretStr):
    actual = _derive(password, row["salt"] if row else bytes(16))
    if not row or not secrets.compare_digest(row["verifier"], actual):
        raise HTTPException(401, "Usuario o contraseña incorrectos.")


def _item(row) -> dict:
    return {"id": row["id"], "query": json.loads(row["query"]), "created": row["created"], "share": row["share"]}


def _missing():
    return HTTPException(404, "Búsqueda no disponible.")


def account_router(path: Path | None, origin: str) -> APIRouter:
    """No DB or HTTPS origin configured in a public image: disable accounts, not search."""
    secure = origin.startswith("https://")
    cookie = "__Host-cb-session" if secure else "cb-local-session"
    ready = False
    initialize = Lock()
    visits = VisitStore(path.with_name("visits.sqlite3")) if path else None

    class PrivateRoute(APIRoute):
        def get_route_handler(self):
            handler = super().get_route_handler()

            async def handle(request: Request):
                try:
                    if request.method != "GET":
                        if request.headers.get("origin") != origin or request.headers.get("x-codigo-b") != "1":
                            raise HTTPException(403, "Solicitud fuera del sitio.")
                        if request.headers.get("content-type","").split(";")[0].strip() != "application/json":
                            raise HTTPException(415, "Se requiere JSON.")
                    if not path and request.url.path not in {"/api/v1/account/session", "/api/v1/privacy"}:
                        raise HTTPException(503, "Las cuentas no están habilitadas en este servidor.")
                    response = await handler(request)
                    response.headers["Cache-Control"] = "private, no-store"
                    response.headers["X-Robots-Tag"] = "noindex, nofollow"
                    return response
                except RequestValidationError:
                    # Never echo invalid credentials in FastAPI's standard 422 response.
                    raise HTTPException(422, "Comprueba los datos y las condiciones de uso.") from None
                except sqlite3.Error:
                    raise HTTPException(503, "Biblioteca no disponible. Inténtalo más tarde.") from None
            return handle

    router = APIRouter(prefix="/api/v1", route_class=PrivateRoute)

    @contextmanager
    def database(write=False):
        nonlocal ready
        if path is None:
            raise HTTPException(503, "Las cuentas no están habilitadas.")
        with closing(sqlite3.connect(path, timeout=2)) as db:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA foreign_keys=ON")
            with initialize:
                if not ready:
                    db.execute("PRAGMA journal_mode=WAL")
                    db.executescript(SCHEMA + OWNER_SCHEMA)
                    ready = True
            with db:
                db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
                yield db

    def digest(request):
        return sha256(request.cookies.get(cookie, "").encode()).digest()

    def current(db, request, optional=False):
        row = db.execute("""SELECT u.* FROM sessions s JOIN users u ON u.id=s.owner
                            WHERE s.token=? AND s.expires>?""", (digest(request), int(time()))).fetchone()
        # A tab may still show account A after another tab logged in as B.
        if not optional and (not row or request.headers.get("x-codigo-b-account") != row["alias"]):
            raise HTTPException(401, "Inicia sesión de nuevo.")
        return row

    def start(db, user, request, response):
        now = int(time())
        token = secrets.token_urlsafe(32)
        db.execute("DELETE FROM sessions WHERE token=?", (digest(request),))
        db.execute("DELETE FROM sessions WHERE expires<=?", (now,))
        db.execute("""DELETE FROM sessions WHERE rowid IN (SELECT rowid FROM sessions
                      WHERE owner=? ORDER BY expires DESC,rowid DESC LIMIT -1 OFFSET 4)""", (user["id"],))
        db.execute("INSERT INTO sessions VALUES (?,?,?)", (sha256(token.encode()).digest(), user["id"], now + TTL))
        response.set_cookie(cookie, token, max_age=TTL, httponly=True, secure=secure, samesite="lax", path="/")
        return {"alias": user["alias"], "owner": is_owner(db, user["id"])}

    @router.get("/privacy")
    def privacy():
        return {"operator": os.getenv("CODIGO_B_OPERATOR", "").strip(),
                "contact": os.getenv("CODIGO_B_CONTACT", "").strip(), "enabled": bool(path)}

    @router.post("/visits", status_code=204)
    def page_view(data: Visit, request: Request):
        address = getattr(request.state, "client_address", "unknown")
        visits.record(address=address, country=country_for(address), source=data.source,
                      user_agent=request.headers.get("user-agent", "")[:512])
        return Response(status_code=204)

    @router.post("/account/activate")
    def claim(data: Enrollment, request: Request):
        with database(True) as db:
            user = current(db, request)
            if not activate(db, user["id"], data.code.get_secret_value()):
                raise HTTPException(403, "El código no es válido o ya venció.")
            return {"alias": user["alias"], "owner": True}

    @router.get("/account/statistics")
    def statistics(request: Request):
        with database() as db:
            if not is_owner(db, current(db, request)["id"]):
                raise HTTPException(403, "Acceso reservado al propietario.")
        return visits.report()

    @router.get("/account/session")
    def session(request: Request):
        if not path or not request.cookies.get(cookie):
            return {"alias": None, "enabled": bool(path)}
        with database() as db:
            user = current(db, request, optional=True)
            return {"alias": user["alias"] if user else None, "enabled": True,
                    "owner": bool(user and is_owner(db, user["id"]))}

    @router.post("/account/register", status_code=201)
    def register(data: Registration, request: Request, response: Response):
        alias = data.alias.lower()
        salt = secrets.token_bytes(16)
        verifier = _derive(data.password, salt)
        with database(True) as db:
            try:
                db.execute("INSERT INTO users(alias,salt,verifier,terms_version,accepted_at) VALUES(?,?,?,?,?)",
                           (alias, salt, verifier, data.termsVersion, int(time())))
            except sqlite3.IntegrityError:
                raise HTTPException(409, "Este alias no está disponible.") from None
            return start(db, db.execute("SELECT * FROM users WHERE alias=?", (alias,)).fetchone(), request, response)

    @router.post("/account/login")
    def login(data: Credentials, request: Request, response: Response):
        with database() as db:
            user = db.execute("SELECT * FROM users WHERE alias=?", (data.alias.lower(),)).fetchone()
        _verify(user, data.password)
        with database(True) as db:
            if not db.execute("SELECT 1 FROM users WHERE id=?", (user["id"],)).fetchone():
                raise HTTPException(401, "Inicia sesión de nuevo.")
            return start(db, user, request, response)

    @router.post("/account/logout")
    def logout(request: Request, response: Response):
        with database(True) as db:
            current(db, request)
            db.execute("DELETE FROM sessions WHERE token=?", (digest(request),))
        response.delete_cookie(cookie, path="/", secure=secure, httponly=True)
        return {"alias": None}

    @router.post("/account/delete")
    def delete_account(data: Password, request: Request, response: Response):
        with database() as db:
            user = current(db, request)
        _verify(user, data.password)
        with database(True) as db:
            if current(db, request)["id"] != user["id"]:
                raise HTTPException(401, "Inicia sesión de nuevo.")
            db.execute("DELETE FROM users WHERE id=?", (user["id"],))
        response.delete_cookie(cookie, path="/", secure=secure, httponly=True)
        return {"alias": None}

    @router.get("/account/searches")
    def library(request: Request):
        with database() as db:
            return [_item(row) for row in db.execute(
                "SELECT * FROM saved WHERE owner=? ORDER BY created DESC,rowid DESC", (current(db, request)["id"],))]

    @router.post("/account/searches", status_code=201)
    def save(data: SavedQuery, request: Request):
        try:
            prepare_primary_input(data.pattern, data.language, data.patternMode)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None
        if data.minSkip > data.maxSkip:
            raise HTTPException(422, "Revisa los saltos.")
        with database(True) as db:
            owner = current(db, request)["id"]
            query = data.model_dump_json(exclude={"secondaryPattern"})
            previous = db.execute("SELECT * FROM saved WHERE owner=? AND query=?", (owner, query)).fetchone()
            if previous:
                return _item(previous)
            if db.execute("SELECT count(*) FROM saved WHERE owner=?", (owner,)).fetchone()[0] >= MAX_SAVED:
                raise HTTPException(409, "Límite de 50 búsquedas. Elimina una antes de guardar otra.")
            key = secrets.token_urlsafe(18)
            db.execute("INSERT INTO saved VALUES(?,?,?,?,NULL)", (key, owner, query, int(time())))
            return _item(db.execute("SELECT * FROM saved WHERE id=?", (key,)).fetchone())

    @router.post("/account/searches/{key}/publish")
    def publish(key: str, data: Publication, request: Request):
        with database(True) as db:
            owner = current(db, request)["id"]
            row = db.execute("SELECT share FROM saved WHERE id=? AND owner=?", (key, owner)).fetchone()
            if not row:
                raise _missing()
            if row["share"]:
                return {"share": row["share"]}
            if db.execute("SELECT count(share) FROM saved WHERE owner=?", (owner,)).fetchone()[0] >= MAX_SHARED:
                raise HTTPException(409, "Límite de 10 enlaces. Retira uno antes de publicar otro.")
            link = secrets.token_urlsafe(24)
            db.execute("UPDATE saved SET share=? WHERE id=? AND owner=?", (link, key, owner))
            return {"share": link}

    @router.post("/account/searches/{key}/withdraw")
    def withdraw(key: str, request: Request):
        with database(True) as db:
            owner = current(db, request)["id"]
            if not db.execute("UPDATE saved SET share=NULL WHERE owner=? AND id=?", (owner, key)).rowcount:
                raise _missing()
        return {"share": None}

    @router.post("/account/searches/{key}/delete")
    def remove(key: str, request: Request):
        with database(True) as db:
            owner = current(db, request)["id"]
            if not db.execute("DELETE FROM saved WHERE owner=? AND id=?", (owner, key)).rowcount:
                raise _missing()
        return {"deleted": True}

    @router.get("/shared/{link}")
    def shared(link: str):
        if not re.fullmatch(r"[a-zA-Z0-9_-]{32}", link):
            raise _missing()
        with database() as db:
            row = db.execute("SELECT query FROM saved WHERE share=?", (link,)).fetchone()
            if not row:
                raise _missing()
            return {"query": json.loads(row["query"])}

    attach_community(router, database, current, is_owner, SavedQuery, prepare_primary_input,
                     "__Host-cb-community-guest" if secure else "cb-local-community-guest", secure)
    return router


def configured_accounts():
    origin = os.getenv("CODIGO_B_ORIGIN", "").rstrip("/")
    directory = os.getenv("CODIGO_B_ACCOUNT_DIR")
    if os.getenv("CODIGO_B_RESOURCE_MODE") == "web":
        parsed = urlsplit(origin)
        if (not os.getenv("CODIGO_B_OPERATOR", "").strip() or not os.getenv("CODIGO_B_CONTACT", "").strip() or
                not directory or not Path(directory).is_absolute() or not parsed.hostname or
                parsed.scheme != "https" or parsed.path or parsed.query or parsed.fragment or parsed.username or
                Path(directory).resolve().is_relative_to(Path(__file__).resolve().parents[2] / "frontend")):
            return account_router(None, "")
    else:
        origin = origin or DEV_ORIGIN
        if not directory:
            directory = Path(__file__).resolve().parents[2] / ".dev" / "accounts"
            directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    return account_router(Path(directory) / "accounts.sqlite3", origin)
