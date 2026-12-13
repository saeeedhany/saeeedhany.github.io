#!/usr/bin/env python3
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

DASHES = re.compile("[–—]")
SKIP = {"script", "style", "code", "pre"}
ATTRS = {"alt", "title", "placeholder", "aria-label", "content"}


class Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.depth = 0
        self.hits = []

    def handle_starttag(self, tag, attrs):
        if tag in SKIP:
            self.depth += 1
        for name, value in attrs:
            if value and (name in ATTRS or name.startswith("data-")) and DASHES.search(value):
                self.hits.append((self.getpos()[0], f"{name}={value.strip()}"))

    def handle_endtag(self, tag):
        if tag in SKIP and self.depth:
            self.depth -= 1

    def handle_data(self, data):
        if not self.depth and DASHES.search(data):
            self.hits.append((self.getpos()[0], data.strip()))


def main(root):
    bad = []
    for f in sorted(Path(root).rglob("*.html")):
        p = Text()
        p.feed(f.read_text(encoding="utf-8"))
        bad += [(f, line, text) for line, text in p.hits]
    for f in sorted(Path(root).rglob("*.md")):
        for n, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
            if DASHES.search(line):
                bad.append((f, n, line.strip()))
    for f, n, text in bad:
        print(f"{f}:{n}: {text[:120]}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "."))
