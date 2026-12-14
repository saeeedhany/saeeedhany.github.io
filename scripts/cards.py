#!/usr/bin/env python3
import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FONTS = (ROOT / "packages/ui/styles/fonts.css").as_uri()
CARD = re.compile(r'<meta name="x-card" content="([^"]*)"')
IMAGE = re.compile(r'<meta property="og:image" content="https?://[^/]+(/og/[^"]+\.png)"')

STYLE = """
* { margin: 0; box-sizing: border-box; }
html, body { width: 1200px; height: 630px; overflow: hidden; }
body { background: #0a0a0b; color: #ecebe6; font-family: "Geist", sans-serif; }
.c { position: absolute; inset: 0; padding: 70px 84px 66px; display: flex; flex-direction: column;
  background: radial-gradient(ellipse 900px 520px at 0% 0%, #19181599, transparent 70%); }
.k { font: 400 21px "Geist Mono", monospace; letter-spacing: .04em; color: #77756f; }
.body { flex: 1; display: flex; align-items: center; gap: 64px; }
.text { flex: 1; min-width: 0; }
h1 { font-weight: 300; letter-spacing: -.035em; line-height: 1.04; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; padding-bottom: .08em; }
.s { margin-top: 26px; font-size: 25px; line-height: 1.45; color: #9a978f; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
[lang="ar"] { font-family: "IBM Plex Sans Arabic", "Geist", sans-serif; letter-spacing: 0; }
h1[lang="ar"] { font-weight: 400; line-height: 1.3; }
.sig { font-weight: 500; font-size: 32px; letter-spacing: -.025em; display: flex; align-items: center; gap: 12px; }
.star { color: #e8d9a8; font-size: .66em; }
.cover { height: 400px; width: auto; border-radius: 3px; box-shadow: 0 30px 70px #000a; }
.home h1 { font-weight: 500; font-size: 150px; letter-spacing: -.04em; display: flex; align-items: center; gap: 34px; }
.home h1 .star { font-size: .5em; }
.home .s { font-size: 34px; margin-top: 30px; }
"""


def size(title: str) -> int:
    n = len(title)
    return 88 if n <= 22 else 74 if n <= 40 else 62 if n <= 70 else 52


def page(card: dict, cover: str | None) -> str:
    e = html.escape
    lang = card.get("lang") or "en"
    rtl = ' lang="ar" dir="rtl"' if lang == "ar" else ""
    sub = card.get("sub") or ""
    if card.get("home"):
        inner = f'<div class="body"><div class="text"><h1>{e(card["title"])}<span class="star">&#10032;</span></h1><p class="s">{e(sub)}</p></div></div>'
        return f'<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="{FONTS}"><style>{STYLE}</style></head><body><div class="c home"><div class="k">{e(card["kicker"])}</div>{inner}</div></body></html>'
    img = f'<img class="cover" src="{Path(cover).as_uri()}">' if cover else ""
    sub_rtl = rtl if lang == "ar" and not re.search(r"[A-Za-z]{3}", sub[:12]) else ""
    inner = (f'<div class="body"><div class="text"><h1{rtl} style="font-size:{size(card["title"])}px">{e(card["title"])}</h1>'
             f'<p class="s"{sub_rtl}>{e(sub)}</p></div>{img}</div>')
    sig = '<div class="sig">Saeed <span class="star">&#10032;</span></div>'
    return f'<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="{FONTS}"><style>{STYLE}</style></head><body><div class="c"><div class="k">{e(card["kicker"])}</div>{inner}{sig}</div></body></html>'


def chrome() -> str:
    for c in (os.environ.get("CHROME"), "google-chrome", "google-chrome-stable", "chromium", "chromium-browser"):
        if c and shutil.which(c):
            return shutil.which(c)
    sys.exit("cards: no Chrome or Chromium found")


def draw(dist: Path, browser: str, tmp: Path) -> int:
    done = 0
    for f in sorted(dist.rglob("*.html")):
        text = f.read_text(encoding="utf-8")
        m, i = CARD.search(text), IMAGE.search(text)
        if not m or not i:
            continue
        card = json.loads(html.unescape(m.group(1)))
        cover = None
        if card.get("cover"):
            p = dist / card["cover"].lstrip("/")
            cover = str(p) if p.exists() else None
        src = tmp / f"card{done}.html"
        src.write_text(page(card, cover), encoding="utf-8")
        out = dist / i.group(1).lstrip("/")
        out.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run([browser, "--headless=new", "--no-sandbox", "--hide-scrollbars", "--allow-file-access-from-files",
                        "--force-device-scale-factor=1", "--window-size=1200,630", "--virtual-time-budget=4000",
                        f"--screenshot={out}", src.as_uri()], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if not out.exists() or out.stat().st_size == 0:
            sys.exit(f"cards: {out} was not drawn")
        done += 1
    return done


def main() -> None:
    browser = chrome()
    with tempfile.TemporaryDirectory() as t:
        for d in sys.argv[1:]:
            print(f"cards: {draw(Path(d).resolve(), browser, Path(t))} drawn in {d}")


if __name__ == "__main__":
    main()
