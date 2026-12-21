"""Bind one existing account with proof issued only from the private container console."""
from contextlib import closing
from hashlib import sha256
import os
from pathlib import Path
import secrets
import sqlite3
from time import time

OWNER_SCHEMA = """
CREATE TABLE IF NOT EXISTS report_owner (
    singleton INTEGER PRIMARY KEY CHECK (singleton=1),
    user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    digest BLOB, expires INTEGER
);
"""


def is_owner(db, user_id: int) -> bool:
    return bool(db.execute("SELECT 1 FROM report_owner WHERE user_id=?", (user_id,)).fetchone())


def issue_enrollment(path: Path) -> str:
    if not path.is_file():
        raise ValueError("Crea primero tu cuenta en Código B.")
    code = secrets.token_urlsafe(32)
    with closing(sqlite3.connect(path, timeout=2)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        if db.execute("SELECT 1 FROM report_owner WHERE user_id IS NOT NULL").fetchone():
            raise ValueError("Ya hay un propietario. No se ha cambiado el acceso.")
        db.execute("""INSERT OR REPLACE INTO report_owner(singleton,digest,expires)
                      VALUES(1,?,?)""", (sha256(code.encode()).digest(), int(time()) + 600))
    return code


def activate(db, user_id: int, code: str) -> bool:
    # Called inside the same immediate transaction as current-session validation.
    result = db.execute("""UPDATE report_owner SET user_id=?, digest=NULL, expires=NULL
                           WHERE singleton=1 AND user_id IS NULL AND digest=? AND expires>?""",
                        (user_id, sha256(code.encode()).digest(), int(time())))
    return result.rowcount == 1


if __name__ == "__main__":
    try:
        print(issue_enrollment(Path(os.environ["CODIGO_B_ACCOUNT_DIR"]) / "accounts.sqlite3"))
    except (KeyError, ValueError, sqlite3.Error) as exc:
        raise SystemExit(str(exc)) from None
