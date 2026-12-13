import hashlib
import json
import os
import secrets
import sqlite3
import threading
import urllib.request
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MAX_BODY = 4096
LIMIT_PER_HOUR = 3
DEFAULT_ORIGINS = "https://saeed.cool,https://blog.saeed.cool,https://books.saeed.cool"

SCHEMA = """
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY,
  question TEXT NOT NULL,
  name TEXT,
  asked TEXT NOT NULL,
  answer TEXT,
  answered TEXT,
  published INTEGER NOT NULL DEFAULT 0,
  who TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
"""


@dataclass
class Config:
    db: str = "/data/ask.db"
    public_port: int = 8080
    admin_port: int = 8081
    ntfy_url: str | None = "http://ntfy:8080/ask"
    admin_url: str = ""
    origins: set[str] = field(default_factory=set)


def config_from_env() -> Config:
    e = os.environ
    return Config(
        db=e.get("DB_PATH", "/data/ask.db"),
        public_port=int(e.get("PUBLIC_PORT", "8080")),
        admin_port=int(e.get("ADMIN_PORT", "8081")),
        ntfy_url=e.get("NTFY_URL", "http://ntfy:8080/ask") or None,
        admin_url=e.get("ADMIN_URL", ""),
        origins={o.strip() for o in e.get("ALLOW_ORIGINS", DEFAULT_ORIGINS).split(",") if o.strip()},
    )


class Store:
    def __init__(self, path: str):
        self.path = path
        with self.db() as c:
            c.executescript(SCHEMA)
            if not c.execute("SELECT v FROM meta WHERE k = 'salt'").fetchone():
                c.execute("INSERT INTO meta (k, v) VALUES ('salt', ?)", (secrets.token_hex(16),))
            self.salt = c.execute("SELECT v FROM meta WHERE k = 'salt'").fetchone()[0]

    def db(self) -> sqlite3.Connection:
        c = sqlite3.connect(self.path, timeout=10)
        c.row_factory = sqlite3.Row
        return c

    def who(self, ip: str) -> str:
        return hashlib.sha256((self.salt + ip).encode()).hexdigest()

    def recent(self, who: str) -> int:
        since = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat(timespec="seconds")
        with self.db() as c:
            return c.execute("SELECT COUNT(*) FROM questions WHERE who = ? AND asked > ?", (who, since)).fetchone()[0]

    def add(self, question: str, name: str | None, who: str) -> int:
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with self.db() as c:
            return c.execute(
                "INSERT INTO questions (question, name, asked, who) VALUES (?, ?, ?, ?)", (question, name, now, who)
            ).lastrowid

    def answers(self) -> list[dict]:
        with self.db() as c:
            rows = c.execute(
                "SELECT id, question, answer, name, answered FROM questions WHERE published = 1 ORDER BY answered DESC, id DESC"
            ).fetchall()
        return [dict(r) | {"answered": (r["answered"] or "")[:10]} for r in rows]


def notify(cfg: Config, question: str, name: str | None) -> None:
    if not cfg.ntfy_url:
        return
    body = question + (f", from {name}" if name else "")
    headers = {"Title": "New question"}
    if cfg.admin_url:
        headers["Click"] = cfg.admin_url

    def send():
        try:
            req = urllib.request.Request(cfg.ntfy_url, data=body.encode(), method="POST", headers=headers)
            urllib.request.urlopen(req, timeout=5).read()
        except Exception:
            pass

    threading.Thread(target=send, daemon=True).start()


def validate(data) -> tuple[str | None, str | None, str | None]:
    if not isinstance(data, dict):
        return None, None, "short"
    q = data.get("question")
    q = q.strip() if isinstance(q, str) else ""
    if len(q) < 3:
        return None, None, "short"
    if len(q) > 600:
        return None, None, "long"
    n = data.get("name")
    n = n.strip() if isinstance(n, str) else ""
    if len(n) > 40:
        return None, None, "name"
    return q, n or None, None


class Handler(BaseHTTPRequestHandler):
    cfg: Config
    store: Store
    server_version = "chips"
    sys_version = ""

    def log_message(self, *a):
        pass

    def body(self) -> bytes | None:
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = MAX_BODY + 1
        if n > MAX_BODY:
            self.close_connection = True
            return None
        return self.rfile.read(n) if n > 0 else b""

    def send(self, status: int, payload=None, headers: dict | None = None, content_type="application/json; charset=utf-8"):
        data = b""
        if payload is not None:
            data = payload if isinstance(payload, bytes) else json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(status)
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        if payload is not None:
            self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        if self.close_connection:
            self.send_header("Connection", "close")
        self.end_headers()
        if data and self.command != "HEAD":
            self.wfile.write(data)


class Public(Handler):
    def cors(self) -> dict:
        o = self.headers.get("Origin")
        if o and o in self.cfg.origins:
            return {"Access-Control-Allow-Origin": o, "Vary": "Origin"}
        return {"Vary": "Origin"}

    def ip(self) -> str:
        return self.headers.get("CF-Connecting-IP") or self.client_address[0]

    def do_OPTIONS(self):
        h = self.cors()
        if "Access-Control-Allow-Origin" in h:
            h |= {"Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400"}
        self.send(204, None, h)

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/health":
            return self.send(200, {"ok": True}, self.cors())
        if path == "/answers":
            return self.send(200, self.store.answers(), self.cors() | {"Cache-Control": "public, max-age=30"})
        self.send(404, {"error": "not found"}, self.cors())

    def do_POST(self):
        if self.path.split("?", 1)[0] != "/ask":
            return self.send(404, {"error": "not found"}, self.cors())
        raw = self.body()
        if raw is None:
            return self.send(413, {"error": "big"}, self.cors())
        try:
            data = json.loads(raw.decode() or "null")
        except (ValueError, UnicodeDecodeError):
            return self.send(400, {"error": "short"}, self.cors())
        if isinstance(data, dict) and isinstance(data.get("website"), str) and data["website"].strip():
            return self.send(201, {"ok": True}, self.cors())
        q, name, err = validate(data)
        if err:
            return self.send(400, {"error": err}, self.cors())
        who = self.store.who(self.ip())
        if self.store.recent(who) >= LIMIT_PER_HOUR:
            return self.send(429, {"error": "limit"}, self.cors())
        self.store.add(q, name, who)
        notify(self.cfg, q, name)
        self.send(201, {"ok": True}, self.cors())


class Admin(Handler):
    def do_GET(self):
        self.send(404, {"error": "not found"})

    def do_POST(self):
        self.send(404, {"error": "not found"})


def start(handler: type, port: int, cfg: Config, store: Store) -> ThreadingHTTPServer:
    h = type(handler.__name__, (handler,), {"cfg": cfg, "store": store})
    server = ThreadingHTTPServer(("0.0.0.0", port), h)
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def serve(cfg: Config) -> tuple[ThreadingHTTPServer, ThreadingHTTPServer]:
    store = Store(cfg.db)
    return start(Public, cfg.public_port, cfg, store), start(Admin, cfg.admin_port, cfg, store)


def main() -> None:
    cfg = config_from_env()
    serve(cfg)
    print(f"listening: public {cfg.public_port}, admin {cfg.admin_port}", flush=True)
    threading.Event().wait()


if __name__ == "__main__":
    main()
