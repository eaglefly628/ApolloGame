"""Verify and restore only the authorized Game628 runtime-input manifest."""
import argparse
from hashlib import file_digest
import json
from pathlib import Path
import shutil

ENTRY = Path("handoffs/game628-unified-appearance-20261126")


def matches(path, item):
    if not path.is_file() or path.stat().st_size != item["bytes"]:
        return False
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest() == item["sha256"]


def check_inputs(repo, source=None):
    manifest = json.loads((repo / ENTRY / "runtime-inputs.json").read_bytes())
    pending = []
    missing = []
    for item in manifest["files"]:
        rel = Path(item["path"])
        if rel.is_absolute() or ".." in rel.parts:
            raise ValueError(f"Invalid manifest path: {rel}")
        target = repo / rel
        if matches(target, item):
            continue
        if source is None:
            missing.append(str(rel))
            continue
        if target.exists():
            missing.append(f"{rel} (destination files differ)")
            continue
        incoming = source / rel
        if not matches(incoming, item):
            missing.append(str(rel))
            continue
        pending.append((incoming, target, item))
    if missing:
        raise SystemExit("Missing or mismatched runtime inputs:\n" + "\n".join(missing))
    for incoming, target, item in pending:
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("xb") as destination, incoming.open("rb") as stream:
            shutil.copyfileobj(stream, destination)
        if not matches(target, item):
            raise SystemExit(f"Runtime input changed while restoring: {target}")
    print(f"Verified {len(manifest['files'])} files. Restored {len(pending)}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo", type=Path, help="Clean Game628 checkout")
    parser.add_argument("--source", type=Path, help="Internal input directory with repository-relative paths")
    args = parser.parse_args()
    check_inputs(args.repo.resolve(), args.source.resolve() if args.source else None)
