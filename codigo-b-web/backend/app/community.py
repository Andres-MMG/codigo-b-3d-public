"""Opt-in, pseudonymous community search ideas."""
from hashlib import sha256
import json
import re
import secrets
from time import time

from fastapi import HTTPException, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field, ValidationError


GUEST_TTL = 90 * 86400
PAGE_SIZE = 12
MAX_GUEST_ITEMS = 20
MAX_GUEST_ITEMS_PER_HOUR = 5
ITEM_ID = re.compile(r"[A-Za-z0-9_-]{16,64}")
COMMUNITY_SCHEMA = """
CREATE TABLE IF NOT EXISTS community_guests (
    digest BLOB PRIMARY KEY, created INTEGER NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS by_community_guest_expiry ON community_guests(expires);
CREATE TABLE IF NOT EXISTS community_items (
    id TEXT PRIMARY KEY, query TEXT NOT NULL, term TEXT NOT NULL, parent_id TEXT
        REFERENCES community_items(id) ON DELETE SET NULL,
    author_user INTEGER REFERENCES users(id) ON DELETE CASCADE,
    author_guest BLOB REFERENCES community_guests(digest) ON DELETE CASCADE,
    created INTEGER NOT NULL, pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0,1)),
    CHECK((author_user IS NULL) != (author_guest IS NULL))
);
CREATE INDEX IF NOT EXISTS by_community_feed ON community_items(pinned DESC,created DESC,id DESC);
CREATE INDEX IF NOT EXISTS by_community_user ON community_items(author_user,created);
CREATE INDEX IF NOT EXISTS by_community_guest ON community_items(author_guest,created);
CREATE TABLE IF NOT EXISTS community_likes (
    item_id TEXT NOT NULL REFERENCES community_items(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    guest_digest BLOB REFERENCES community_guests(digest) ON DELETE CASCADE,
    created INTEGER NOT NULL,
    CHECK((user_id IS NULL) != (guest_digest IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS unique_community_user_like
    ON community_likes(item_id,user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS unique_community_guest_like
    ON community_likes(item_id,guest_digest) WHERE guest_digest IS NOT NULL;
CREATE INDEX IF NOT EXISTS by_community_like_item ON community_likes(item_id);
"""


class CommunityContribution(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    query: dict
    term: str = Field(max_length=100)
    parentId: str | None = Field(default=None, max_length=64)
    confirm: bool


def attach_community(router, database, current, is_owner, saved_query_type, prepare_primary_input,
                     guest_cookie: str, secure: bool):
    """Attach the community API to the account router's transactional store."""

    def checked_term(value: str) -> str:
        term = value.strip()
        if term:
            language = "hebrew" if any("א" <= ch <= "ת" for ch in term) else "latin"
            try:
                prepare_primary_input(term, language, "standard")
            except ValueError as exc:
                raise HTTPException(422, str(exc)) from None
        return term

    def valid_query(raw: dict) -> str:
        try:
            query = saved_query_type.model_validate(raw)
            prepare_primary_input(query.pattern, query.language, query.patternMode)
        except (ValidationError, ValueError) as exc:
            raise HTTPException(422, str(exc)) from None
        if query.minSkip > query.maxSkip:
            raise HTTPException(422, "Revisa los saltos.")
        return query.model_dump_json(exclude={"secondaryPattern"})

    def purge_guests(db, now: int):
        db.execute("DELETE FROM community_guests WHERE expires<=?", (now,))

    def guest(db, request: Request, response: Response | None, issue: bool):
        now = int(time())
        token = request.cookies.get(guest_cookie, "")
        digest = sha256(token.encode()).digest() if token else None
        if digest and db.execute("SELECT 1 FROM community_guests WHERE digest=? AND expires>?", (digest, now)).fetchone():
            return digest
        if not issue:
            return None
        token = secrets.token_urlsafe(32)
        digest = sha256(token.encode()).digest()
        db.execute("INSERT INTO community_guests(digest,created,expires) VALUES(?,?,?)", (digest, now, now + GUEST_TTL))
        response.set_cookie(guest_cookie, token, max_age=GUEST_TTL, httponly=True, secure=secure,
                            samesite="lax", path="/")
        return digest

    def viewer(db, request: Request, response: Response | None = None, write: bool = False):
        user = current(db, request, optional=True)
        header = request.headers.get("x-codigo-b-account")
        # Writes cannot silently switch an authenticated tab into a guest identity.
        if write and (user or header):
            user = current(db, request)
        if user:
            return ("user", user["id"], user)
        key = guest(db, request, response, write and response is not None)
        if write and key is None:
            raise HTTPException(403, "No puedes modificar este aporte.")
        return ("guest", key, None)

    def viewer_clause(identity, prefix: str):
        kind, key, _ = identity
        return (f"{prefix}.user_id=?" if kind == "user" else f"{prefix}.guest_digest=?"), key

    def present(row, identity):
        kind, key, _ = identity
        mine = key is not None and (row["author_user"] == key if kind == "user" else row["author_guest"] == key)
        return {"id": row["id"], "query": json.loads(row["query"]), "term": row["term"],
                "parentId": row["parent_id"], "pinned": bool(row["pinned"]), "likes": row["likes"],
                "liked": bool(row["liked"]), "mine": mine, "created": row["created"]}

    @router.get("/account/community")
    def list_community(request: Request, offset: int = Query(default=0, ge=0, le=100000)):
        with database() as db:
            identity = viewer(db, request)
            clause, key = viewer_clause(identity, "l")
            now = int(time())
            rows = db.execute(f"""SELECT i.*, (SELECT count(*) FROM community_likes c
                    LEFT JOIN community_guests voter ON voter.digest=c.guest_digest
                    WHERE c.item_id=i.id AND (c.user_id IS NOT NULL OR voter.expires>?)) likes,
                EXISTS(SELECT 1 FROM community_likes l WHERE l.item_id=i.id AND {clause}) liked
                FROM community_items i LEFT JOIN community_guests g ON g.digest=i.author_guest
                WHERE i.author_user IS NOT NULL OR g.expires>?
                ORDER BY i.pinned DESC, likes DESC, i.created DESC, i.id DESC LIMIT ? OFFSET ?""",
                              (now, key, now, PAGE_SIZE + 1, offset)).fetchall()
            _, _, user = identity
            return {"alias": user["alias"] if user else None, "owner": bool(user and is_owner(db, user["id"])),
                    "items": [present(row, identity) for row in rows[:PAGE_SIZE]], "more": len(rows) > PAGE_SIZE}

    @router.post("/account/community")
    def contribute(data: CommunityContribution, request: Request, response: Response):
        if data.confirm is not True:
            raise HTTPException(422, "Confirma antes de compartir la búsqueda.")
        query = valid_query(data.query)
        term = checked_term(data.term)
        if data.parentId is not None and not ITEM_ID.fullmatch(data.parentId):
            raise HTTPException(404, "Aporte no disponible.")
        with database(True) as db:
            now = int(time())
            purge_guests(db, now)
            identity = viewer(db, request, response, write=True)
            kind, author, _ = identity
            if kind == "guest":
                if db.execute("SELECT count(*) FROM community_items WHERE author_guest=?", (author,)).fetchone()[0] >= MAX_GUEST_ITEMS:
                    raise HTTPException(429, "Límite de aportes anónimos alcanzado.")
                if db.execute("SELECT count(*) FROM community_items WHERE author_guest=? AND created>?", (author, now - 3600)).fetchone()[0] >= MAX_GUEST_ITEMS_PER_HOUR:
                    raise HTTPException(429, "Espera antes de aportar otra búsqueda.")
            if data.parentId and not db.execute("SELECT 1 FROM community_items WHERE id=?", (data.parentId,)).fetchone():
                raise HTTPException(404, "Aporte no disponible.")
            item_id = secrets.token_urlsafe(18)
            db.execute("""INSERT INTO community_items(id,query,term,parent_id,author_user,author_guest,created)
                          VALUES(?,?,?,?,?,?,?)""", (item_id, query, term, data.parentId,
                                                        author if kind == "user" else None,
                                                        author if kind == "guest" else None, now))
            return {"id": item_id}

    def item_id_or_missing(item_id: str):
        if not ITEM_ID.fullmatch(item_id):
            raise HTTPException(404, "Aporte no disponible.")

    @router.post("/account/community/{item_id}/like")
    def like(item_id: str, active: dict, request: Request, response: Response):
        item_id_or_missing(item_id)
        enabled = active.get("active") if set(active) == {"active"} and type(active.get("active")) is bool else None
        if enabled is None:
            raise HTTPException(422, "Comprueba los datos.")
        with database(True) as db:
            now = int(time())
            purge_guests(db, now)
            if not db.execute("SELECT 1 FROM community_items WHERE id=?", (item_id,)).fetchone():
                raise HTTPException(404, "Aporte no disponible.")
            kind, actor, _ = viewer(db, request, response, write=True)
            column = "user_id" if kind == "user" else "guest_digest"
            if enabled:
                db.execute(f"INSERT OR IGNORE INTO community_likes(item_id,{column},created) VALUES(?,?,?)", (item_id, actor, now))
            else:
                db.execute(f"DELETE FROM community_likes WHERE item_id=? AND {column}=?", (item_id, actor))
        return {"ok": True}

    @router.post("/account/community/{item_id}/pin")
    def pin(item_id: str, active: dict, request: Request):
        item_id_or_missing(item_id)
        enabled = active.get("active") if set(active) == {"active"} and type(active.get("active")) is bool else None
        if enabled is None:
            raise HTTPException(422, "Comprueba los datos.")
        with database(True) as db:
            purge_guests(db, int(time()))
            identity = viewer(db, request, write=True)
            user = identity[2]
            if not user or not is_owner(db, user["id"]):
                raise HTTPException(403, "Acceso reservado al propietario.")
            if not db.execute("UPDATE community_items SET pinned=? WHERE id=?", (int(enabled), item_id)).rowcount:
                raise HTTPException(404, "Aporte no disponible.")
        return {"ok": True}

    @router.post("/account/community/{item_id}/remove")
    def remove(item_id: str, body: dict, request: Request):
        item_id_or_missing(item_id)
        if body:
            raise HTTPException(422, "Comprueba los datos.")
        with database(True) as db:
            purge_guests(db, int(time()))
            identity = viewer(db, request, write=True)
            kind, actor, user = identity
            row = db.execute("SELECT author_user,author_guest FROM community_items WHERE id=?", (item_id,)).fetchone()
            if not row:
                raise HTTPException(404, "Aporte no disponible.")
            mine = row["author_user"] == actor if kind == "user" else row["author_guest"] == actor
            if not mine and not (user and is_owner(db, user["id"])):
                raise HTTPException(403, "No puedes retirar este aporte.")
            db.execute("DELETE FROM community_items WHERE id=?", (item_id,))
        return {"ok": True}
