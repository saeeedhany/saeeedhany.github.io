import hashlib
import html
import ipaddress
import json
import os
import re
import secrets
import sqlite3
import threading
import time
import urllib.request
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

MAX_BODY = 4096
ADMIN_MAX_BODY = 32768
LIMIT_PER_HOUR = 3
DEFAULT_ORIGINS = "https://saeed.cool,https://blog.saeed.cool,https://books.saeed.cool"
DEFAULT_LIST = "https://saeed.cool/subdomains.json"
NOW_MAX = 200
NAME = re.compile(r"^[a-z0-9][a-z0-9-]{0,39}$")
DEFAULT_STATUS = ",".join(f"{n}=https://{n}.saeed.cool/" for n in ("mnemo", "pock", "dye", "ase", "dots", "seorg", "seopub"))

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
CREATE TABLE IF NOT EXISTS visits (
  day TEXT NOT NULL,
  who TEXT NOT NULL,
  number INTEGER NOT NULL,
  country TEXT,
  at TEXT NOT NULL,
  PRIMARY KEY (day, who)
);
"""

COUNTRY = re.compile(r"^[A-Z]{2}$")


def visitor_key(ip: str) -> str:
    try:
        a = ipaddress.ip_address(ip)
    except ValueError:
        return ip
    if a.version == 6:
        if a.ipv4_mapped:
            return str(a.ipv4_mapped)
        return str(ipaddress.ip_network(f"{a}/64", strict=False))
    return str(a)


def country_code(raw) -> str | None:
    c = (raw or "").strip().upper()
    return c if COUNTRY.match(c) and c != "XX" else None


@dataclass
class Config:
    db: str = "/data/ask.db"
    public_port: int = 8080
    admin_port: int = 8081
    ntfy_url: str | None = "http://ntfy:8080/ask"
    admin_url: str = ""
    origins: set[str] = field(default_factory=set)
    trust_cf: bool = False
    timeout: float = 10
    public_host: str = "0.0.0.0"
    admin_host: str = "127.0.0.1"
    dashboard_url: str = ""
    status_sites: list[tuple[str, str]] = field(default_factory=list)
    status_every: float = 300
    status_timeout: float = 15
    status_list: str = ""
    status_ntfy_url: str | None = None


def sites_from(raw: str) -> list[tuple[str, str]]:
    out = []
    for part in raw.split(","):
        name, _, url = part.strip().partition("=")
        if name and url.startswith(("http://", "https://")):
            out.append((name.strip(), url.strip()))
    return out


def sites_from_list(data) -> list[tuple[str, str]]:
    if not isinstance(data, list):
        return []
    out = []
    for d in data:
        if not isinstance(d, dict):
            return []
        name, href = d.get("name"), d.get("href")
        if not isinstance(name, str) or not NAME.match(name) or not isinstance(href, str) or not href.startswith(("http://", "https://")):
            return []
        out.append((name, href))
    return out


def config_from_env() -> Config:
    e = os.environ
    return Config(
        db=e.get("DB_PATH", "/data/ask.db"),
        public_port=int(e.get("PUBLIC_PORT", "8080")),
        admin_port=int(e.get("ADMIN_PORT", "8081")),
        ntfy_url=e.get("NTFY_URL", "http://ntfy:8080/ask") or None,
        admin_url=e.get("ADMIN_URL", ""),
        origins={o.strip() for o in e.get("ALLOW_ORIGINS", DEFAULT_ORIGINS).split(",") if o.strip()},
        trust_cf=e.get("TRUST_CF") == "1",
        public_host=e.get("PUBLIC_HOST", "0.0.0.0"),
        admin_host=e.get("ADMIN_HOST", "127.0.0.1"),
        dashboard_url=e.get("DASHBOARD_URL", ""),
        status_sites=sites_from(e.get("STATUS_SITES", DEFAULT_STATUS)),
        status_every=float(e.get("STATUS_EVERY", "300")),
        status_list=e.get("STATUS_LIST", DEFAULT_LIST),
        status_ntfy_url=e.get("STATUS_NTFY_URL") or None,
    )


class Watch:
    def __init__(self, sites: list[tuple[str, str]], timeout: float, store: "Store | None" = None, source: str = "", alert=None):
        self.sites = list(sites)
        self.timeout = timeout
        self.store = store
        self.source = source
        self.alert = alert
        self.lock = threading.Lock()
        self.state: dict[str, str] = {}
        self.since: dict[str, dict] = {}
        self.fails: dict[str, int] = {n: 0 for n, _ in sites}
        self.checked: str | None = None
        saved = json.loads(store.get_meta("status") or "{}") if store else {}
        for name, _ in sites:
            if isinstance(saved.get(name), dict) and saved[name].get("state") in ("up", "down"):
                self.state[name] = saved[name]["state"]
                self.since[name] = {"at": saved[name]["at"], "back": bool(saved[name].get("back"))}

    def probe(self, url: str) -> bool:
        req = urllib.request.Request(url, headers={"User-Agent": "saeed.cool status"})
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as r:
                return r.status < 400
        except Exception:
            return False

    def refresh(self) -> None:
        if not self.source:
            return
        req = urllib.request.Request(self.source, headers={"User-Agent": "saeed.cool status"})
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as r:
                sites = sites_from_list(json.loads(r.read(65536).decode()))
        except Exception:
            return
        if not sites:
            return
        names = {n for n, _ in sites}
        with self.lock:
            self.sites = sites
            for n in names:
                self.fails.setdefault(n, 0)
            for n in [n for n in self.state if n not in names]:
                self.state.pop(n, None)
                self.since.pop(n, None)
                self.fails.pop(n, None)

    def check(self) -> None:
        self.refresh()
        changed = False
        told = []
        for name, url in self.sites:
            ok = self.probe(url)
            with self.lock:
                if ok:
                    self.fails[name] = 0
                    new = "up"
                else:
                    self.fails[name] += 1
                    new = "down" if self.fails[name] >= 2 else self.state.get(name)
                old = self.state.get(name)
                if new and new != old:
                    self.state[name] = new
                    at = datetime.now(timezone.utc).isoformat(timespec="seconds")
                    self.since[name] = {"at": at, "back": old == "down"}
                    changed = True
                    if new == "down" or old == "down":
                        told.append((name, new, url))
        with self.lock:
            self.checked = datetime.now(timezone.utc).isoformat(timespec="seconds")
            keep = {n: {"state": self.state[n], **self.since[n]} for n in self.state}
        if changed and self.store:
            self.store.put_meta("status", json.dumps(keep))
        if self.alert:
            for t in told:
                try:
                    self.alert(*t)
                except Exception:
                    pass

    def snapshot(self) -> dict:
        with self.lock:
            return {"sites": dict(self.state), "since": {n: dict(v) for n, v in self.since.items()}, "checked": self.checked}

    def forever(self, every: float) -> None:
        while True:
            self.check()
            time.sleep(every)


class Store:
    def __init__(self, path: str):
        self.path = path
        self.lock = threading.Lock()
        self.day_salt: str | None = None
        self.salt_day: str | None = None
        with self.db() as c:
            c.executescript(SCHEMA)
            if not c.execute("SELECT v FROM meta WHERE k = 'salt'").fetchone():
                c.execute("INSERT INTO meta (k, v) VALUES ('salt', ?)", (secrets.token_hex(16),))
            self.salt = c.execute("SELECT v FROM meta WHERE k = 'salt'").fetchone()[0]

    def db(self) -> sqlite3.Connection:
        c = sqlite3.connect(self.path, timeout=10)
        c.row_factory = sqlite3.Row
        return c

    def get_meta(self, k: str) -> str | None:
        with self.db() as c:
            r = c.execute("SELECT v FROM meta WHERE k = ?", (k,)).fetchone()
            return r[0] if r else None

    def put_meta(self, k: str, v: str) -> None:
        with self.lock, self.db() as c:
            c.execute("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", (k, v))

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

    def add_limited(self, question: str, name: str | None, who: str) -> bool:
        with self.lock:
            if self.recent(who) >= LIMIT_PER_HOUR:
                return False
            self.add(question, name, who)
            return True

    def visit(self, ip: str, country: str | None, now: datetime | None = None) -> dict:
        now = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
        day = now.date().isoformat()
        at = now.isoformat(timespec="seconds")
        with self.lock, self.db() as c:
            if self.salt_day != day or not self.day_salt:
                self._sweep(c, day)
                self.day_salt, self.salt_day = secrets.token_hex(32), day
            meta = dict(c.execute("SELECT k, v FROM meta WHERE k IN ('total', 'last', 'before')").fetchall())
            last = json.loads(meta["last"]) if meta.get("last") else None
            before = json.loads(meta["before"]) if meta.get("before") else None
            me = hashlib.sha256((self.day_salt + visitor_key(ip)).encode()).hexdigest()
            row = c.execute("SELECT number FROM visits WHERE day = ? AND who = ?", (day, me)).fetchone()
            if row and last and last.get("who") == me:
                return self._visit_answer(c, day, row[0], before)
            if row:
                number = row[0]
            else:
                number = int(meta.get("total") or 0) + 1
                c.execute("INSERT OR REPLACE INTO meta (k, v) VALUES ('total', ?)", (str(number),))
                c.execute("INSERT INTO visits (day, who, number, country, at) VALUES (?, ?, ?, ?, ?)", (day, me, number, country, at))
            if last and last.get("who") == me:
                prev = before
            else:
                prev = last
                before = last
            last = {"who": me, "day": day, "country": country, "at": at}
            c.execute(
                "INSERT OR REPLACE INTO meta (k, v) VALUES ('last', ?), ('before', ?)",
                (json.dumps(last), json.dumps(before) if before else None),
            )
            return self._visit_answer(c, day, number, prev)

    def _visit_answer(self, c, day: str, number: int, prev: dict | None) -> dict:
        today, countries = c.execute(
            "SELECT COUNT(*), COUNT(DISTINCT country) FROM visits WHERE day = ?", (day,)
        ).fetchone()
        return {
            "number": number,
            "today": today,
            "countries": countries,
            "prev": {"country": prev["country"], "at": prev["at"]} if prev else None,
        }

    def _sweep(self, c, day: str) -> None:
        c.execute("DELETE FROM visits WHERE day <> ?", (day,))
        c.execute("DELETE FROM meta WHERE k IN ('day_salt', 'salt_day')")
        for k, v in c.execute("SELECT k, v FROM meta WHERE k IN ('last', 'before')").fetchall():
            entry = json.loads(v) if v else None
            if entry and entry.get("who") and entry.get("day") != day:
                entry["who"] = None
                c.execute("UPDATE meta SET v = ? WHERE k = ?", (json.dumps(entry), k))

    def sweep(self, now: datetime | None = None) -> None:
        day = (now or datetime.now(timezone.utc)).astimezone(timezone.utc).date().isoformat()
        with self.lock, self.db() as c:
            if self.salt_day != day:
                self.day_salt = self.salt_day = None
            self._sweep(c, day)

    def answers(self) -> list[dict]:
        with self.db() as c:
            rows = c.execute(
                "SELECT id, question, answer, name, answered FROM questions WHERE published = 1 ORDER BY answered DESC, id DESC"
            ).fetchall()
        return [dict(r) | {"answered": (r["answered"] or "")[:10]} for r in rows]

    def all(self) -> list[sqlite3.Row]:
        with self.db() as c:
            return c.execute("SELECT * FROM questions ORDER BY id DESC").fetchall()

    def answer(self, qid: int, text: str, action: str) -> None:
        text = text.strip()
        with self.db() as c:
            row = c.execute("SELECT answered, published FROM questions WHERE id = ?", (qid,)).fetchone()
            if not row:
                return
            published = row["published"]
            if action == "publish" and text:
                published = 1
            elif action == "unpublish" or not text:
                published = 0
            answered = row["answered"] or (date.today().isoformat() if text else None)
            c.execute(
                "UPDATE questions SET answer = ?, answered = ?, published = ? WHERE id = ?",
                (text or None, answered, published, qid),
            )

    def summary(self, now: datetime | None = None) -> dict:
        now = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
        with self.db() as c:
            rows = c.execute(
                "SELECT id, question, name, asked, answer FROM questions WHERE published = 0 ORDER BY id DESC"
            ).fetchall()
            published = c.execute("SELECT COUNT(*) FROM questions WHERE published = 1").fetchone()[0]
            today, countries = c.execute(
                "SELECT COUNT(*), COUNT(DISTINCT country) FROM visits WHERE day = ?", (now.date().isoformat(),)
            ).fetchone()
            total = c.execute("SELECT v FROM meta WHERE k = 'total'").fetchone()

        def card(r: sqlite3.Row) -> dict:
            return {
                "id": r["id"],
                "question": r["question"],
                "name": r["name"],
                "answer": r["answer"],
                "ago": ago(r["asked"], now),
                "dir": "rtl" if text_dir(r["answer"] or r["question"]) else "ltr",
            }

        return {
            "waiting": [card(r) for r in rows if not r["answer"]],
            "drafts": [card(r) for r in rows if r["answer"]],
            "published": published,
            "visitors": {"today": today, "countries": countries, "total": int(total[0]) if total else 0},
            "now": self.get_meta("now") or "",
        }

    def delete(self, qid: int) -> None:
        with self.db() as c:
            c.execute("DELETE FROM questions WHERE id = ?", (qid,))


def notify(cfg: Config, question: str, name: str | None) -> None:
    if not cfg.ntfy_url:
        return
    body = question + (f"\n\nfrom {name}" if name else "")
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


def status_alert(cfg: Config):
    if not cfg.status_ntfy_url:
        return None

    def alert(name: str, state: str, url: str) -> None:
        down = state == "down"
        title = f"{name} is down" if down else f"{name} is back"
        body = f"{url} is not answering." if down else f"{url} is answering again."
        headers = {"Title": title, "Tags": "warning" if down else "white_check_mark", "Click": url}
        if down:
            headers["Priority"] = "high"

        def send():
            try:
                req = urllib.request.Request(cfg.status_ntfy_url, data=body.encode(), method="POST", headers=headers)
                urllib.request.urlopen(req, timeout=5).read()
            except Exception:
                pass

        threading.Thread(target=send, daemon=True).start()

    return alert


def clean_now(raw: str) -> str | None:
    text = " ".join((raw or "").split()).rstrip(".").strip()
    return None if len(text) > NOW_MAX else text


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
    try:
        q.encode("utf-8")
        n.encode("utf-8")
    except UnicodeEncodeError:
        return None, None, "text"
    return q, n or None, None


def guarded(fn):
    def run(self):
        try:
            fn(self)
        except (TimeoutError, ConnectionError):
            self.close_connection = True
        except Exception:
            self.close_connection = True
            try:
                self.send(500, {"error": "server"})
            except Exception:
                pass

    return run


class Handler(BaseHTTPRequestHandler):
    cfg: Config
    store: Store
    watch: "Watch | None" = None
    server_version = "chips"
    max_body = MAX_BODY
    sys_version = ""

    def log_message(self, *a):
        pass

    def body(self) -> bytes | None:
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = self.max_body + 1
        if n > self.max_body:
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
        if self.cfg.trust_cf and self.headers.get("CF-Connecting-IP"):
            return self.headers["CF-Connecting-IP"]
        return self.client_address[0]

    @guarded
    def do_OPTIONS(self):
        h = self.cors()
        if "Access-Control-Allow-Origin" in h:
            h |= {"Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400"}
        self.send(204, None, h)

    @guarded
    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/health":
            return self.send(200, {"ok": True}, self.cors())
        if path == "/status":
            body = self.watch.snapshot() if self.watch else {"sites": {}, "since": {}, "checked": None}
            return self.send(200, body, self.cors() | {"Cache-Control": "public, max-age=60"})
        if path == "/answers":
            return self.send(200, self.store.answers(), self.cors() | {"Cache-Control": "public, max-age=30"})
        if path == "/now":
            return self.send(200, {"now": self.store.get_meta("now") or ""}, self.cors() | {"Cache-Control": "public, max-age=60"})
        self.send(404, {"error": "not found"}, self.cors())

    def country(self) -> str | None:
        return country_code(self.headers.get("CF-IPCountry")) if self.cfg.trust_cf else None

    @guarded
    def do_POST(self):
        path = self.path.split("?", 1)[0]
        if path not in ("/ask", "/visit"):
            return self.send(404, {"error": "not found"}, self.cors())
        origin = self.headers.get("Origin")
        if origin and origin not in self.cfg.origins:
            self.close_connection = True
            return self.send(403, {"error": "origin"})
        if (self.headers.get("Content-Type") or "").split(";")[0].strip().lower() != "application/json":
            self.close_connection = True
            return self.send(415, {"error": "type"}, self.cors())
        raw = self.body()
        if raw is None:
            return self.send(413, {"error": "big"}, self.cors())
        if path == "/visit":
            return self.send(200, self.store.visit(self.ip(), self.country()), self.cors() | {"Cache-Control": "no-store"})
        try:
            data = json.loads(raw.decode() or "null")
        except (ValueError, UnicodeDecodeError):
            return self.send(400, {"error": "short"}, self.cors())
        if isinstance(data, dict) and isinstance(data.get("website"), str) and data["website"].strip():
            return self.send(201, {"ok": True}, self.cors())
        q, name, err = validate(data)
        if err:
            return self.send(400, {"error": err}, self.cors())
        if not self.store.add_limited(q, name, self.store.who(self.ip())):
            return self.send(429, {"error": "limit"}, self.cors())
        notify(self.cfg, q, name)
        self.send(201, {"ok": True}, self.cors())


PAGE_CSS = """
:root { color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; background: #0a0a0b; color: #ecebe6; font: 15px/1.55 system-ui, sans-serif; }
main { max-width: 760px; margin: 0 auto; padding: 6vh 22px 12vh; }
h1 { font-weight: 300; font-size: 26px; margin: 0 0 4vh; }
h2 { font: 12px ui-monospace, monospace; color: #77756f; letter-spacing: .06em; margin: 5vh 0 12px; }
h2 i { font-style: normal; color: #3a3936; margin-left: 6px; }
.q { padding: 18px 0; border-top: 1px solid #1c1c1e; }
.q p { margin: 0; white-space: pre-line; }
.q [dir="rtl"] { text-align: right; }
.m { font: 11px ui-monospace, monospace; color: #77756f; margin: 6px 0 12px; }
textarea { width: 100%; min-height: 84px; background: #111113; color: #ecebe6; border: 1px solid #222225; border-radius: 6px; padding: 10px 12px; font: inherit; resize: vertical; }
textarea:focus { outline: none; border-color: #e8d9a8; }
.row { display: flex; gap: 8px; margin-top: 8px; align-items: center; }
button { background: #1b1b1d; color: #ecebe6; border: 1px solid #2a2a2d; border-radius: 99px; padding: 6px 14px; font: 12px ui-monospace, monospace; cursor: pointer; }
button:hover { border-color: #e8d9a8; }
button.go { background: #e8d9a8; color: #0a0a0b; border-color: #e8d9a8; }
.row form { margin-left: auto; }
button.del { background: none; color: #77756f; border-color: transparent; }
button.del:hover { color: #ee8f72; border-color: transparent; }
.none { color: #3a3936; font: 12px ui-monospace, monospace; }
"""


def ago(stamp: str | None, now: datetime) -> str:
    try:
        then = datetime.fromisoformat(stamp or "")
    except ValueError:
        return ""
    if then.tzinfo is None:
        then = then.replace(tzinfo=timezone.utc)
    s = max(0, int((now - then).total_seconds()))
    if s < 60:
        return "just now"
    if s < 3600:
        return f"{s // 60} min ago"
    if s < 86400:
        return f"{s // 3600} h ago"
    d = s // 86400
    return "yesterday" if d == 1 else f"{d} days ago"


def esc(s) -> str:
    return html.escape(s or "", quote=True)


def text_dir(s: str) -> str:
    for ch in s or "":
        if ch.isalpha():
            return ' dir="rtl"' if "\u0600" <= ch <= "\u06ff" or "\u0750" <= ch <= "\u077f" or "\ufb50" <= ch <= "\ufeff" else ""
    return ""


def item(r: sqlite3.Row) -> str:
    who = f"{esc(r['name'])} \u00b7 " if r["name"] else ""
    asked = esc((r["asked"] or "")[:10])
    done = f" \u00b7 answered {esc(r['answered'])}" if r["answered"] else ""
    publish = '<button class="go" name="action" value="unpublish">unpublish</button>' if r["published"] else '<button class="go" name="action" value="publish">publish</button>'
    return f"""<div class="q">
<p{text_dir(r['question'])}>{esc(r['question'])}</p>
<div class="m">{who}asked {asked}{done}</div>
<form method="post" action="/answer"><input type="hidden" name="id" value="{r['id']}">
<textarea name="answer" placeholder="your answer"{text_dir(r['answer'] or r['question'])}>{esc(r['answer'])}</textarea>
<div class="row"><button name="action" value="save">save</button>{publish}</div></form>
<div class="row"><form method="post" action="/delete" onsubmit="return confirm('Delete this question?')"><input type="hidden" name="id" value="{r['id']}"><button class="del">delete</button></form></div>
</div>"""


def page(rows: list[sqlite3.Row]) -> str:
    groups = {
        "new": [r for r in rows if not r["published"] and not r["answer"]],
        "drafts": [r for r in rows if not r["published"] and r["answer"]],
        "published": [r for r in rows if r["published"]],
    }
    parts = []
    for name, rs in groups.items():
        inner = "".join(item(r) for r in rs) or '<p class="none">nothing here</p>'
        parts.append(f'<section id="{name}"><h2>{name}<i>{len(rs):02d}</i></h2>{inner}</section>')
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>questions</title><style>{PAGE_CSS}</style></head>
<body><main><h1>questions</h1>{''.join(parts)}</main></body></html>"""


class Admin(Handler):
    max_body = ADMIN_MAX_BODY

    def end_headers(self):
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Security-Policy", "frame-ancestors 'none'")
        self.send_header("Referrer-Policy", "same-origin")
        super().end_headers()

    def from_dashboard(self) -> str | None:
        origin = self.headers.get("Origin")
        for url in (u.strip() for u in self.cfg.dashboard_url.split(",")):
            d = urlsplit(url)
            if url and origin == f"{d.scheme}://{d.netloc}":
                return url
        return None

    def same_origin(self) -> bool:
        site = self.headers.get("Sec-Fetch-Site")
        if site and site != "same-origin":
            return False
        origin = self.headers.get("Origin")
        if origin:
            hosts = {self.headers.get("Host"), self.headers.get("X-Forwarded-Host")}
            if urlsplit(origin).netloc not in hosts:
                return False
        return True

    @guarded
    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/dashboard.json":
            return self.send(200, self.store.summary(), {"Cache-Control": "no-store"})
        if path != "/":
            return self.send(404, b"not found", content_type="text/plain")
        self.send(200, page(self.store.all()).encode(), {"Cache-Control": "no-store"}, "text/html; charset=utf-8")

    @guarded
    def do_POST(self):
        path = self.path.split("?", 1)[0]
        if path not in ("/answer", "/delete", "/now"):
            return self.send(404, b"not found", content_type="text/plain")
        dashboard = self.from_dashboard()
        if not dashboard and not self.same_origin():
            return self.send(403, b"forbidden", content_type="text/plain")
        raw = self.body()
        if raw is None:
            return self.send(413, b"too big", content_type="text/plain")
        f = {k: v[0] for k, v in parse_qs(raw.decode("utf-8", "replace"), keep_blank_values=True).items()}
        if path == "/now":
            text = clean_now(f.get("now", ""))
            if text is None:
                return self.send(400, b"too long", content_type="text/plain")
            self.store.put_meta("now", text)
            return self.send(303, None, {"Location": dashboard or "/"})
        try:
            qid = int(f.get("id", ""))
        except ValueError:
            return self.send(400, b"bad id", content_type="text/plain")
        if path == "/delete":
            self.store.delete(qid)
        else:
            self.store.answer(qid, f.get("answer", ""), f.get("action", "save"))
        self.send(303, None, {"Location": dashboard or "/"})


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128

    def handle_error(self, request, client_address):
        pass


def start(handler: type, host: str, port: int, cfg: Config, store: Store, watch: Watch | None = None) -> ThreadingHTTPServer:
    h = type(handler.__name__, (handler,), {"cfg": cfg, "store": store, "watch": watch, "timeout": cfg.timeout})
    server = Server((host, port), h)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def sweeper(store: Store) -> None:
    while True:
        try:
            store.sweep()
        except sqlite3.Error:
            pass
        now = datetime.now(timezone.utc)
        midnight = datetime.combine(now.date() + timedelta(days=1), datetime.min.time(), timezone.utc)
        time.sleep(min(3600, (midnight - now).total_seconds() + 5))


def serve(cfg: Config) -> tuple[ThreadingHTTPServer, ThreadingHTTPServer]:
    store = Store(cfg.db)
    threading.Thread(target=sweeper, args=(store,), daemon=True).start()
    watch = Watch(cfg.status_sites, cfg.status_timeout, store, cfg.status_list, status_alert(cfg)) if cfg.status_sites or cfg.status_list else None
    if watch:
        threading.Thread(target=watch.forever, args=(cfg.status_every,), daemon=True).start()
    return start(Public, cfg.public_host, cfg.public_port, cfg, store, watch), start(Admin, cfg.admin_host, cfg.admin_port, cfg, store)


def main() -> None:
    cfg = config_from_env()
    serve(cfg)
    print(f"listening: public {cfg.public_port}, admin {cfg.admin_port}", flush=True)
    threading.Event().wait()


if __name__ == "__main__":
    main()
