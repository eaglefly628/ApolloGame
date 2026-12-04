"""Verify a Game 628 art USB archive and assemble the static Home preview."""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import shutil
from tempfile import TemporaryDirectory
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent


def sha(content):
    return hashlib.sha256(content).hexdigest()


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def asset_path(value):
    path = value.lstrip("/")
    if path != PurePosixPath(path).as_posix() or not re.fullmatch(r"[a-zA-Z0-9_.\-/]+", path):
        raise ValueError(f"Invalid archive path: {value}")
    if any(part in (".", "..") for part in PurePosixPath(path).parts):
        raise ValueError(f"Invalid archive path: {value}")
    return path


def compiled_tree(archive, target):
    manifest = read_json(ROOT / "usb-manifest.json")
    archive_data = archive.read_bytes()
    if len(archive_data) != manifest["bytes"] or sha(archive_data) != manifest["sha256"]:
        raise ValueError(f"Archive hash mismatch: {archive.name}")

    entries = {asset_path(record["path"]): record for record in manifest["entries"]}
    if len(entries) != len(manifest["entries"]):
        raise ValueError("Duplicate archive manifest entry")
    required = {"index.html"}
    for scene in sorted((ROOT / "scenes").glob("*.json")):
        data = read_json(scene)
        required.update(asset_path(asset["src"]) for asset in data["assets"])
        required.update(asset_path(value) for value in re.findall(r'"(/art/[^"]+)"', json.dumps(data["layout"])))
    if missing := required - entries.keys():
        raise ValueError(f"Missing files: {', '.join(sorted(missing))}")

    if target.exists():
        raise ValueError(f"Output already exists: {target}")
    with ZipFile(archive) as source, TemporaryDirectory(dir=target.parent) as temp:
        if sorted(source.namelist()) != sorted(entries):
            raise ValueError("Archive file list differs from manifest")
        stage = Path(temp) / "preview"
        for path, record in entries.items():
            content = source.read(path)
            if len(content) != record["bytes"] or sha(content) != record["sha256"]:
                raise ValueError(f"File hash mismatch: {path}")
            dest = stage / path
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(content)
        shutil.copytree(ROOT / "scenes", stage / "scenes")
        stage.rename(target)
    return len(entries)


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("archive", type=Path)
    args.add_argument("output", type=Path)
    options = args.parse_args()
    target = options.output.resolve()
    try:
        count = compiled_tree(options.archive, target)
    except (OSError, ValueError) as error:
        args.exit(1, f"{error}\n")
    print(f"Verified {count} files. Preview restored to {target}")


if __name__ == "__main__":
    main()
