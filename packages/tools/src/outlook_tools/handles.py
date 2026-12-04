import hashlib
import sqlite3
from contextlib import closing
from pathlib import Path

from .errors import ToolError


class HandleStore:
    def __init__(self, state_dir: Path):
        state_dir.mkdir(parents=True, exist_ok=True)
        self.path = state_dir / "handles.db"
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("""CREATE TABLE IF NOT EXISTS handles (
                handle TEXT PRIMARY KEY, scope TEXT NOT NULL, kind TEXT NOT NULL,
                remote_id TEXT NOT NULL, revision TEXT
            )""")

    def put(self, scope: str, kind: str, remote_id: str, revision: str | None = None) -> str:
        digest = hashlib.blake2b(f"{scope}\0{kind}\0{remote_id}".encode(), digest_size=8).hexdigest()
        handle = f"{kind}_{digest}"
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute(
                """INSERT INTO handles VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(handle) DO UPDATE SET revision=COALESCE(excluded.revision, handles.revision)""",
                (handle, scope, kind, remote_id, revision),
            )
        return handle

    def get(self, scope: str, kind: str, handle: str) -> tuple[str, str | None]:
        with closing(sqlite3.connect(self.path)) as db:
            row = db.execute(
                "SELECT remote_id, revision FROM handles WHERE handle=? AND scope=? AND kind=?", (handle, scope, kind)
            ).fetchone()
        if row is None:
            raise ToolError("unknown_handle", "List or search again to obtain a current handle.")
        return row[0], row[1]
