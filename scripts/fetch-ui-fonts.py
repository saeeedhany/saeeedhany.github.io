#!/usr/bin/env python3
import re
import pathlib
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
FONTDIR = ROOT / "packages" / "ui" / "fonts"
OUT = ROOT / "packages" / "ui" / "styles" / "fonts.css"
UA = ("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
KEEP = {"latin", "latin-ext", "arabic"}
FAMILIES = [
    ("Geist", "wght@300..600", KEEP),
    ("Geist+Mono", "wght@400;500", KEEP),
    ("IBM+Plex+Sans+Arabic", "wght@300;400;500", KEEP),
    ("Aref+Ruqaa", "wght@400", {"arabic"}),
]


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    return urllib.request.urlopen(req, timeout=60).read()


def main():
    FONTDIR.mkdir(parents=True, exist_ok=True)
    blocks = []
    for fam, axis, keep in FAMILIES:
        css = get(f"https://fonts.googleapis.com/css2?family={fam}:{axis}&display=swap").decode()
        for label, body in re.findall(r"/\*\s*([\w-]+)\s*\*/\s*(@font-face\s*\{[^}]*\})", css):
            if label not in keep:
                continue
            url = re.search(r"url\((https://[^)]+\.woff2)\)", body).group(1)
            parts = url.rstrip("/").split("/")
            name = f"{parts[-3]}-{parts[-2]}-{parts[-1]}"
            dest = FONTDIR / name
            if not dest.exists():
                dest.write_bytes(get(url))
            blocks.append(body.replace(url, f"../fonts/{name}"))
    OUT.write_text("\n".join(blocks) + "\n")
    files = list(FONTDIR.glob("*.woff2"))
    print(f"{len(blocks)} faces, {len(files)} files, {sum(f.stat().st_size for f in files) / 1024:.0f} KB")


if __name__ == "__main__":
    main()
