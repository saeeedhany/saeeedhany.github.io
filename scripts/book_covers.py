#!/usr/bin/env python3
import json
import re
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NOTES = ROOT / "apps" / "books" / "src" / "content" / "books"
COVERS = ROOT / "apps" / "books" / "public" / "covers"
UA = {"User-Agent": "saeed.cool cover script"}


def pick_cover(search_json):
    for doc in search_json.get("docs", []):
        if doc.get("cover_i"):
            return doc["cover_i"]
    return None


def field(text, name):
    m = re.search(rf'^{name}:\s*"?(.*?)"?\s*$', text, flags=re.M)
    return m.group(1) if m else None


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30).read()


def fetch(note):
    text = note.read_text(encoding="utf-8")
    url = field(text, "cover")
    if not url:
        title, author = field(text, "title"), (field(text, "author") or "").split(",")[0]
        q = urllib.parse.urlencode({"title": title, "author": author, "limit": 1})
        cid = pick_cover(json.loads(get(f"https://openlibrary.org/search.json?{q}")))
        if not cid:
            return False
        url = f"https://covers.openlibrary.org/b/id/{cid}-L.jpg"
    with tempfile.NamedTemporaryFile(suffix=".jpg") as tmp:
        tmp.write(get(url))
        tmp.flush()
        subprocess.run(["magick", tmp.name, "-resize", "600x900>", "-quality", "82", str(COVERS / f"{note.stem}.jpg")], check=True)
    return True


def main():
    COVERS.mkdir(parents=True, exist_ok=True)
    for note in sorted(NOTES.rglob("*.md")):
        if (COVERS / f"{note.stem}.jpg").exists():
            print(f"{note.stem}: have")
            continue
        try:
            print(f"{note.stem}: {'fetched' if fetch(note) else 'none found'}")
        except Exception:
            print(f"{note.stem}: none found")
    return 0


if __name__ == "__main__":
    sys.exit(main())
