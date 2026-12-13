#!/usr/bin/env python3
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parent / "saeeed" / "public" / "images" / "desk"
OUT = ROOT / "apps" / "blog" / "public" / "photos"
SIZES = ROOT / "apps" / "blog" / "src" / "data" / "photos.json"
NAMES = ["Old", "laptop", "old-but-new", "New"]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    SIZES.parent.mkdir(parents=True, exist_ok=True)
    sizes = {}
    for name in NAMES:
        dest = OUT / f"{name}.jpg"
        subprocess.run(["magick", str(SRC / f"{name}.jpg"), "-auto-orient", "-resize", "1600x1600>",
                        "-strip", "-quality", "82", str(dest)], check=True)
        w, h = subprocess.run(["magick", "identify", "-format", "%w %h", str(dest)],
                              check=True, capture_output=True, text=True).stdout.split()
        sizes[f"/photos/{name}.jpg"] = {"w": int(w), "h": int(h)}
    SIZES.write_text(json.dumps(sizes, indent=2) + "\n")
    print(json.dumps(sizes))


if __name__ == "__main__":
    main()
