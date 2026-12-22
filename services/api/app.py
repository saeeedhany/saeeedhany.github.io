import base64
import functools
import hashlib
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
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

MAX_BODY = 4096
ADMIN_MAX_BODY = 32768
LIMIT_PER_HOUR = 3
DEFAULT_ORIGINS = "https://saeed.cool,https://blog.saeed.cool,https://books.saeed.cool"
DEFAULT_LIST = "https://saeed.cool/subdomains.json"
DEFAULT_POSTS = "https://blog.saeed.cool/posts.json"
SLUG = re.compile(r"^[a-z0-9][a-z0-9-]{0,79}$")
COMMENT_MIN = 3
COMMENT_MAX = 1000
QUOTE_MIN = 8
QUOTE_MAX = 600
COMMENTS_PER_HOUR = 3
LIKES_PER_HOUR = 30
NOW_MAX = 200
HERE_FOR = 75
HIJRI_SHIFTS = (-2, -1, 0, 1, 2)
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
CREATE TABLE IF NOT EXISTS likes (
  post TEXT NOT NULL,
  who TEXT NOT NULL,
  at TEXT NOT NULL,
  PRIMARY KEY (post, who)
);
CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY,
  post TEXT NOT NULL,
  body TEXT NOT NULL,
  name TEXT,
  at TEXT NOT NULL,
  reply TEXT,
  published INTEGER NOT NULL DEFAULT 0,
  who TEXT NOT NULL
);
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
    posts_list: str = ""
    posts_every: float = 600
    fonts_dir: str = "/fonts"
    inbox_url: str = ""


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
        posts_list=e.get("POSTS_LIST", DEFAULT_POSTS),
        posts_every=float(e.get("POSTS_EVERY", "600")),
        fonts_dir=e.get("FONTS_DIR", "/fonts"),
        inbox_url=e.get("INBOX_URL", ""),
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


class Posts:
    def __init__(self, source: str = "", timeout: float = 10):
        self.source = source
        self.timeout = timeout
        self.lock = threading.Lock()
        self.titles: dict[str, str] | None = None

    def loaded(self) -> bool:
        return self.titles is not None

    def refresh(self) -> None:
        if not self.source:
            return
        req = urllib.request.Request(self.source, headers={"User-Agent": "saeed.cool posts"})
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as r:
                data = json.loads(r.read(262144).decode())
        except Exception:
            return
        if not isinstance(data, list):
            return
        titles = {}
        for d in data:
            if isinstance(d, dict) and isinstance(d.get("slug"), str) and SLUG.match(d["slug"]):
                t = d.get("title")
                titles[d["slug"]] = t if isinstance(t, str) and t.strip() else d["slug"]
        if titles:
            with self.lock:
                self.titles = titles

    def known(self, slug) -> bool:
        if not isinstance(slug, str) or not SLUG.match(slug):
            return False
        with self.lock:
            return self.titles is None or slug in self.titles

    def title(self, slug: str) -> str:
        with self.lock:
            return (self.titles or {}).get(slug, slug)

    def forever(self, every: float) -> None:
        while True:
            self.refresh()
            time.sleep(every)


class Here:
    def __init__(self, ttl: float = HERE_FOR):
        self.ttl = ttl
        self.lock = threading.Lock()
        self.seen: dict[str, float] = {}

    def ping(self, who: str, now: float | None = None) -> int:
        now = time.monotonic() if now is None else now
        with self.lock:
            self.seen[who] = now
            self.seen = {k: t for k, t in self.seen.items() if now - t < self.ttl}
            return len(self.seen)


class Store:
    def __init__(self, path: str):
        self.path = path
        self.lock = threading.Lock()
        self.day_salt: str | None = None
        self.salt_day: str | None = None
        self.toggles: dict[str, list[float]] = {}
        with self.db() as c:
            c.executescript(SCHEMA)
            cols = {r[1] for r in c.execute("PRAGMA table_info(questions)")}
            for col in ("post", "quote"):
                if col not in cols:
                    c.execute(f"ALTER TABLE questions ADD COLUMN {col} TEXT")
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

    def hijri(self) -> int:
        v = self.get_meta("hijri")
        return int(v) if v and re.fullmatch(r"-?\d", v) and int(v) in HIJRI_SHIFTS else 0

    def who(self, ip: str) -> str:
        return hashlib.sha256((self.salt + ip).encode()).hexdigest()

    def recent(self, who: str) -> int:
        since = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat(timespec="seconds")
        with self.db() as c:
            return c.execute("SELECT COUNT(*) FROM questions WHERE who = ? AND asked > ?", (who, since)).fetchone()[0]

    def add(self, question: str, name: str | None, who: str, post: str | None = None, quote: str | None = None) -> int:
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with self.db() as c:
            return c.execute(
                "INSERT INTO questions (question, name, asked, who, post, quote) VALUES (?, ?, ?, ?, ?, ?)", (question, name, now, who, post, quote)
            ).lastrowid

    def add_limited(self, question: str, name: str | None, who: str, post: str | None = None, quote: str | None = None) -> int | None:
        with self.lock:
            if self.recent(who) >= LIMIT_PER_HOUR:
                return None
            return self.add(question, name, who, post, quote)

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
                "SELECT id, question, answer, name, answered FROM questions WHERE published = 1 AND post IS NULL ORDER BY answered DESC, id DESC"
            ).fetchall()
        return [dict(r) | {"answered": (r["answered"] or "")[:10]} for r in rows]

    def asked(self, post: str) -> list[dict]:
        with self.db() as c:
            rows = c.execute(
                "SELECT id, quote, question, name, answer FROM questions WHERE post = ? AND published = 1 ORDER BY asked, id", (post,)
            ).fetchall()
        return [dict(r) for r in rows]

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

    def summary(self, now: datetime | None = None, title=None) -> dict:
        now = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
        with self.db() as c:
            published = c.execute("SELECT COUNT(*) FROM questions WHERE published = 1").fetchone()[0]
            today, countries = c.execute(
                "SELECT COUNT(*), COUNT(DISTINCT country) FROM visits WHERE day = ?", (now.date().isoformat(),)
            ).fetchone()
            total = c.execute("SELECT v FROM meta WHERE k = 'total'").fetchone()
            likes_today = c.execute("SELECT COUNT(*) FROM likes WHERE at >= ?", (now.date().isoformat(),)).fetchone()[0]
            likes_total = c.execute("SELECT COUNT(*) FROM likes").fetchone()[0]
        return {
            "published": published,
            "visitors": {"today": today, "countries": countries, "total": int(total[0]) if total else 0},
            "now": self.get_meta("now") or "",
            "hijri": self.hijri(),
            "inbox": self.inbox_summary(now, title),
            "likes": {"today": likes_today, "total": likes_total},
        }

    def delete(self, qid: int) -> None:
        with self.db() as c:
            c.execute("DELETE FROM questions WHERE id = ?", (qid,))

    def likes(self, post: str, who: str) -> dict:
        with self.db() as c:
            count = c.execute("SELECT COUNT(*) FROM likes WHERE post = ?", (post,)).fetchone()[0]
            mine = c.execute("SELECT 1 FROM likes WHERE post = ? AND who = ?", (post, who)).fetchone()
        return {"count": count, "liked": bool(mine)}

    def stars(self) -> dict[str, int]:
        with self.db() as c:
            return {r[0]: r[1] for r in c.execute("SELECT post, COUNT(*) FROM likes GROUP BY post")}

    def like(self, post: str, who: str, on: bool) -> dict | None:
        now = time.time()
        with self.lock:
            recent = [t for t in self.toggles.get(who, []) if now - t < 3600]
            if len(recent) >= LIKES_PER_HOUR:
                self.toggles[who] = recent
                return None
            recent.append(now)
            self.toggles[who] = recent
            if len(self.toggles) > 10000:
                self.toggles = {k: v for k, v in self.toggles.items() if v and now - v[-1] < 3600}
            with self.db() as c:
                if on:
                    at = datetime.now(timezone.utc).isoformat(timespec="seconds")
                    c.execute("INSERT OR IGNORE INTO likes (post, who, at) VALUES (?, ?, ?)", (post, who, at))
                else:
                    c.execute("DELETE FROM likes WHERE post = ? AND who = ?", (post, who))
        return self.likes(post, who)

    def add_comment_limited(self, post: str, body: str, name: str | None, who: str) -> int | None:
        now = datetime.now(timezone.utc)
        since = (now - timedelta(hours=1)).isoformat(timespec="seconds")
        with self.lock, self.db() as c:
            if c.execute("SELECT COUNT(*) FROM comments WHERE who = ? AND at > ?", (who, since)).fetchone()[0] >= COMMENTS_PER_HOUR:
                return None
            return c.execute(
                "INSERT INTO comments (post, body, name, at, who) VALUES (?, ?, ?, ?, ?)",
                (post, body, name, now.isoformat(timespec="seconds"), who),
            ).lastrowid

    def comments(self, post: str) -> list[dict]:
        with self.db() as c:
            rows = c.execute(
                "SELECT id, name, body, at, reply FROM comments WHERE post = ? AND published = 1 ORDER BY at, id", (post,)
            ).fetchall()
        return [dict(r) | {"at": r["at"][:10]} for r in rows]

    def comment_action(self, cid: int, reply: str, action: str) -> None:
        reply = reply.strip() or None
        with self.db() as c:
            if action == "publish":
                c.execute("UPDATE comments SET reply = ?, published = 1 WHERE id = ?", (reply, cid))
            elif action == "unpublish":
                c.execute("UPDATE comments SET reply = ?, published = 0 WHERE id = ?", (reply, cid))
            else:
                c.execute("UPDATE comments SET reply = ? WHERE id = ?", (reply, cid))

    def delete_comment(self, cid: int) -> None:
        with self.db() as c:
            c.execute("DELETE FROM comments WHERE id = ?", (cid,))

    def _entry(self, kind: str, r: sqlite3.Row, now: datetime, title=None) -> dict:
        if kind == "ask":
            text, at, reply, post, quote = r["question"], r["asked"], r["answer"], r["post"], r["quote"]
        else:
            text, at, reply, post, quote = r["body"], r["at"], r["reply"], r["post"], None
        state = "published" if r["published"] else ("draft" if reply else "waiting")
        return {
            "key": ("q" if kind == "ask" else "c") + str(r["id"]),
            "kind": kind,
            "id": r["id"],
            "name": r["name"],
            "text": text,
            "dir": "rtl" if text_dir(text) else "ltr",
            "at": at,
            "ago": ago(at, now),
            "reply": reply,
            "state": state,
            "post": post,
            "title": (title(post) if title else post) if post else None,
            "quote": quote,
        }

    def inbox_summary(self, now: datetime | None = None, title=None) -> dict:
        box = self.inbox("waiting", now, title)
        items = box["items"]
        return {
            "waiting": box["counts"]["waiting"],
            "asks": sum(1 for i in items if i["kind"] == "ask"),
            "comments": sum(1 for i in items if i["kind"] == "comment"),
            "answered": box["counts"]["answered"],
            "newest": items[0] if items else None,
        }

    def inbox(self, tab: str, now: datetime | None = None, title=None) -> dict:
        now = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
        published = 1 if tab == "answered" else 0
        with self.db() as c:
            asks = c.execute("SELECT * FROM questions WHERE published = ?", (published,)).fetchall()
            remarks = c.execute("SELECT * FROM comments WHERE published = ?", (published,)).fetchall()
            waiting = c.execute("SELECT (SELECT COUNT(*) FROM questions WHERE published = 0) + (SELECT COUNT(*) FROM comments WHERE published = 0)").fetchone()[0]
            answered = c.execute("SELECT (SELECT COUNT(*) FROM questions WHERE published = 1) + (SELECT COUNT(*) FROM comments WHERE published = 1)").fetchone()[0]
        items = [self._entry("ask", r, now, title) for r in asks] + [self._entry("comment", r, now, title) for r in remarks]
        items.sort(key=lambda i: (i["at"] or "", i["kind"] == "comment", i["id"]), reverse=True)
        return {"items": items, "counts": {"waiting": waiting, "answered": answered}, "next": None}

    def item(self, key: str, title=None) -> dict | None:
        m = re.fullmatch(r"([qc])(\d+)", key or "")
        if not m:
            return None
        table, kind = ("questions", "ask") if m[1] == "q" else ("comments", "comment")
        with self.db() as c:
            r = c.execute(f"SELECT * FROM {table} WHERE id = ?", (int(m[2]),)).fetchone()
        return self._entry(kind, r, datetime.now(timezone.utc), title) if r else None

    def thread(self, key: str) -> list[dict]:
        m = re.fullmatch(r"c(\d+)", key)
        if not m:
            return []
        with self.db() as c:
            row = c.execute("SELECT id, post FROM comments WHERE id = ?", (int(m[1]),)).fetchone()
            if not row:
                return []
            rows = c.execute(
                "SELECT id, name, body, at, reply FROM comments WHERE post = ? AND published = 1 AND id <> ? ORDER BY at, id",
                (row["post"], row["id"]),
            ).fetchall()
        return [dict(r) | {"at": r["at"][:10]} for r in rows]


def header_text(text: str) -> str:
    if text.isascii():
        return text
    return "=?UTF-8?B?" + base64.b64encode(text.encode()).decode() + "?="


def notify(cfg: Config, question: str, name: str | None, title: str = "New question", key: str = "") -> None:
    if not cfg.ntfy_url:
        return
    body = question + (f"\n\nfrom {name}" if name else "")
    headers = {"Title": header_text(title)}
    if cfg.inbox_url and key:
        headers["Click"] = f"{cfg.inbox_url}#{key}"
    elif cfg.admin_url:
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


def validate_line(data) -> tuple[str | None, str | None, str | None]:
    if not isinstance(data, dict) or ("post" not in data and "quote" not in data):
        return None, None, None
    post = data.get("post")
    if not isinstance(post, str) or not SLUG.match(post):
        return None, None, "post"
    quote = data.get("quote")
    quote = " ".join(quote.split()) if isinstance(quote, str) else ""
    if not QUOTE_MIN <= len(quote) <= QUOTE_MAX:
        return None, None, "quote"
    return post, quote, None


def validate_comment(data) -> tuple[str | None, str | None, str | None, str | None]:
    if not isinstance(data, dict):
        return None, None, None, "short"
    post = data.get("post")
    if not isinstance(post, str) or not SLUG.match(post):
        return None, None, None, "post"
    b = data.get("body")
    b = b.strip() if isinstance(b, str) else ""
    if len(b) < COMMENT_MIN:
        return None, None, None, "short"
    if len(b) > COMMENT_MAX:
        return None, None, None, "long"
    n = data.get("name")
    n = n.strip() if isinstance(n, str) else ""
    if len(n) > 40:
        return None, None, None, "name"
    try:
        b.encode("utf-8")
        n.encode("utf-8")
    except UnicodeEncodeError:
        return None, None, None, "text"
    return post, b, n or None, None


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
    posts: Posts
    here: Here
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
            return self.send(200, {"now": self.store.get_meta("now") or "", "hijri": self.store.hijri()}, self.cors() | {"Cache-Control": "public, max-age=60"})
        if path == "/stars":
            body = {k: n for k, n in self.store.stars().items() if self.posts.known(k)}
            return self.send(200, body, self.cors() | {"Cache-Control": "public, max-age=60"})
        if path in ("/likes", "/comments", "/asked"):
            post = parse_qs(urlsplit(self.path).query).get("post", [""])[0]
            if not SLUG.match(post):
                return self.send(400, {"error": "post"}, self.cors())
            if not self.posts.known(post):
                return self.send(404, {"error": "post"}, self.cors())
            if path == "/likes":
                return self.send(200, self.store.likes(post, self.who()), self.cors() | {"Cache-Control": "no-store"})
            if path == "/asked":
                return self.send(200, self.store.asked(post), self.cors() | {"Cache-Control": "public, max-age=30"})
            return self.send(200, self.store.comments(post), self.cors() | {"Cache-Control": "public, max-age=30"})
        self.send(404, {"error": "not found"}, self.cors())

    def who(self) -> str:
        return self.store.who(visitor_key(self.ip()))

    def country(self) -> str | None:
        return country_code(self.headers.get("CF-IPCountry")) if self.cfg.trust_cf else None

    @guarded
    def do_POST(self):
        path = self.path.split("?", 1)[0]
        if path not in ("/ask", "/visit", "/like", "/comment", "/here"):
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
        if path == "/here":
            return self.send(200, {"here": self.here.ping(self.who())}, self.cors() | {"Cache-Control": "no-store"})
        try:
            data = json.loads(raw.decode() or "null")
        except (ValueError, UnicodeDecodeError):
            return self.send(400, {"error": "short"}, self.cors())
        if path == "/like":
            post = data.get("post") if isinstance(data, dict) else None
            if not isinstance(post, str) or not SLUG.match(post):
                return self.send(400, {"error": "post"}, self.cors())
            if not self.posts.known(post):
                return self.send(404, {"error": "post"}, self.cors())
            got = self.store.like(post, self.who(), data.get("on") is not False)
            if got is None:
                return self.send(429, {"error": "limit"}, self.cors())
            return self.send(200, got, self.cors() | {"Cache-Control": "no-store"})
        if isinstance(data, dict) and isinstance(data.get("website"), str) and data["website"].strip():
            return self.send(201, {"ok": True}, self.cors())
        if path == "/comment":
            post, body, name, err = validate_comment(data)
            if err:
                return self.send(400, {"error": err}, self.cors())
            if not self.posts.known(post):
                return self.send(404, {"error": "post"}, self.cors())
            cid = self.store.add_comment_limited(post, body, name, self.who())
            if cid is None:
                return self.send(429, {"error": "limit"}, self.cors())
            notify(self.cfg, body, name, f"New comment on {self.posts.title(post)}", f"c{cid}")
            return self.send(201, {"ok": True}, self.cors())
        q, name, err = validate(data)
        if err:
            return self.send(400, {"error": err}, self.cors())
        post, quote, err = validate_line(data)
        if err:
            return self.send(400, {"error": err}, self.cors())
        if post and not self.posts.known(post):
            return self.send(404, {"error": "post"}, self.cors())
        qid = self.store.add_limited(q, name, self.store.who(self.ip()), post, quote)
        if qid is None:
            return self.send(429, {"error": "limit"}, self.cors())
        notify(self.cfg, q, name, f"Question on {self.posts.title(post)}" if post else "New question", f"q{qid}")
        self.send(201, {"ok": True}, self.cors())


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


def text_dir(s: str | None) -> bool:
    for ch in s or "":
        if ch.isalpha():
            return "\u0600" <= ch <= "\u06ff" or "\u0750" <= ch <= "\u077f" or "\ufb50" <= ch <= "\ufeff"
    return False


INBOX_FILES = {
    "/": ("inbox.html", "text/html; charset=utf-8"),
    "/inbox.css": ("inbox.css", "text/css; charset=utf-8"),
    "/inbox.js": ("inbox.js", "text/javascript; charset=utf-8"),
}
FONTS = {
    "0xProtoNerdFont-Regular.ttf": "font/ttf",
    "0xProtoNerdFont-Bold.ttf": "font/ttf",
    "plex-arabic.woff2": "font/woff2",
}


@functools.cache
def inbox_file(name: str) -> bytes:
    return (Path(__file__).resolve().parent / name).read_bytes()


class Admin(Handler):
    max_body = ADMIN_MAX_BODY
    framed = False

    def ancestors(self) -> str:
        out = []
        for url in (u.strip() for u in self.cfg.dashboard_url.split(",")):
            d = urlsplit(url)
            if url and d.scheme in ("http", "https") and d.netloc:
                out.append(f"{d.scheme}://{d.netloc}")
        return " ".join(out)

    def end_headers(self):
        ancestors = self.ancestors() if self.framed else ""
        if ancestors:
            self.send_header("Content-Security-Policy", f"frame-ancestors {ancestors}")
        else:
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

    def inbox_write(self, path: str, raw: bytes) -> None:
        nostore = {"Cache-Control": "no-store"}
        if (self.headers.get("Content-Type") or "").split(";")[0].strip().lower() != "application/json":
            return self.send(415, {"error": "type"}, nostore)
        try:
            data = json.loads(raw.decode() or "null")
        except (ValueError, UnicodeDecodeError):
            return self.send(400, {"error": "bad"}, nostore)
        key = data.get("key") if isinstance(data, dict) else None
        if not isinstance(key, str) or not re.fullmatch(r"[qc]\d+", key):
            return self.send(400, {"error": "bad"}, nostore)
        if path == "/inbox/reply":
            reply, action = data.get("reply"), data.get("action")
            if not isinstance(reply, str) or action not in ("publish", "save", "unpublish"):
                return self.send(400, {"error": "bad"}, nostore)
        if not self.store.item(key):
            return self.send(404, {"error": "gone"}, nostore)
        n = int(key[1:])
        if path == "/inbox/delete":
            (self.store.delete if key[0] == "q" else self.store.delete_comment)(n)
            return self.send(200, {"ok": True}, nostore)
        if key[0] == "q":
            self.store.answer(n, reply, action)
        else:
            self.store.comment_action(n, reply, action)
        return self.send(200, self.store.item(key, self.posts.title), nostore)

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
        self.framed = path == "/"
        if path in INBOX_FILES:
            name, kind = INBOX_FILES[path]
            return self.send(200, inbox_file(name), {"Cache-Control": "no-cache"}, kind)
        if path.startswith("/fonts/") and path[7:] in FONTS:
            font = Path(self.cfg.fonts_dir) / path[7:]
            if font.is_file():
                return self.send(200, font.read_bytes(), {"Cache-Control": "max-age=604800"}, FONTS[path[7:]])
            return self.send(404, b"not found", content_type="text/plain")
        if path == "/dashboard.json":
            return self.send(200, self.store.summary(title=self.posts.title), {"Cache-Control": "no-store"})
        if path in ("/inbox.json", "/inbox/thread.json"):
            q = parse_qs(urlsplit(self.path).query)
            if path == "/inbox.json":
                tab = q.get("tab", [""])[0]
                if tab not in ("waiting", "answered"):
                    return self.send(400, {"error": "tab"}, {"Cache-Control": "no-store"})
                return self.send(200, self.store.inbox(tab, title=self.posts.title), {"Cache-Control": "no-store"})
            key = q.get("key", [""])[0]
            if not re.fullmatch(r"[qc]\d+", key):
                return self.send(400, {"error": "key"}, {"Cache-Control": "no-store"})
            if not self.store.item(key):
                return self.send(404, {"error": "gone"}, {"Cache-Control": "no-store"})
            return self.send(200, self.store.thread(key), {"Cache-Control": "no-store"})
        return self.send(404, b"not found", content_type="text/plain")

    @guarded
    def do_POST(self):
        path = self.path.split("?", 1)[0]
        self.framed = False
        if path not in ("/now", "/hijri", "/inbox/reply", "/inbox/delete"):
            return self.send(404, b"not found", content_type="text/plain")
        dashboard = self.from_dashboard()
        if not dashboard and not self.same_origin():
            return self.send(403, b"forbidden", content_type="text/plain")
        raw = self.body()
        if raw is None:
            return self.send(413, b"too big", content_type="text/plain")
        if path.startswith("/inbox/"):
            return self.inbox_write(path, raw)
        f = {k: v[0] for k, v in parse_qs(raw.decode("utf-8", "replace"), keep_blank_values=True).items()}
        if path == "/hijri":
            shift = f.get("shift", "").strip()
            if not re.fullmatch(r"[+-]?\d", shift) or int(shift) not in HIJRI_SHIFTS:
                return self.send(400, b"shift", content_type="text/plain")
            self.store.put_meta("hijri", str(int(shift)))
            return self.send(303, None, {"Location": dashboard or "/"})
        text = clean_now(f.get("now", ""))
        if text is None:
            return self.send(400, b"too long", content_type="text/plain")
        self.store.put_meta("now", text)
        self.send(303, None, {"Location": dashboard or "/"})


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128

    def handle_error(self, request, client_address):
        pass


def start(handler: type, host: str, port: int, cfg: Config, store: Store, watch: Watch | None = None, posts: Posts | None = None) -> ThreadingHTTPServer:
    h = type(handler.__name__, (handler,), {"cfg": cfg, "store": store, "watch": watch, "posts": posts or Posts(), "here": Here(), "timeout": cfg.timeout})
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
    posts = Posts(cfg.posts_list, cfg.timeout)
    if cfg.posts_list:
        threading.Thread(target=posts.forever, args=(cfg.posts_every,), daemon=True).start()
    return start(Public, cfg.public_host, cfg.public_port, cfg, store, watch, posts), start(Admin, cfg.admin_host, cfg.admin_port, cfg, store, None, posts)


def main() -> None:
    cfg = config_from_env()
    serve(cfg)
    print(f"listening: public {cfg.public_port}, admin {cfg.admin_port}", flush=True)
    threading.Event().wait()


if __name__ == "__main__":
    main()
