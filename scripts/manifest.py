import hashlib
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

SKIP = {"CNAME", ".nojekyll", "build.json"}


def manifest(dist: Path, commit: str) -> dict:
    files = {}
    for p in sorted(dist.rglob("*")):
        rel = p.relative_to(dist).as_posix()
        if not p.is_file() or rel in SKIP:
            continue
        data = p.read_bytes()
        files[rel] = [len(data), hashlib.sha256(data).hexdigest()[:16]]
    return {"commit": commit, "built": datetime.now(timezone.utc).isoformat(timespec="seconds"), "files": files}


def main() -> None:
    commit = os.environ.get("GITHUB_SHA", "local")
    for d in sys.argv[1:]:
        dist = Path(d)
        m = manifest(dist, commit)
        (dist / "build.json").write_text(json.dumps(m, separators=(",", ":")))
        print(f"manifest: {len(m['files'])} files in {d}")


if __name__ == "__main__":
    main()
