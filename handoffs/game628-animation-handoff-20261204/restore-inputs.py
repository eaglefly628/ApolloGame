"""Verify project-relative assets from a release-approved transfer folder."""
import argparse
import hashlib
import json
import shutil
from pathlib import Path, PurePosixPath

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent


def asset_path(root, value):
    relative = PurePosixPath(value)
    if relative.is_absolute() or ".." in relative.parts:
        raise ValueError(f"Invalid manifest path: {value}")
    path = root.joinpath(*relative.parts)
    if not path.resolve().is_relative_to(root):
        raise ValueError(f"Asset path escapes the root: {value}")
    return path


def matches(path, entry):
    if not path.is_file() or path.stat().st_size != entry["bytes"]:
        return False
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest() == entry["sha256"]


def main():
    manifest = json.loads((HERE / "usb-inputs.json").read_text(encoding="utf-8"))
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument(
        "--group", action="append",
        choices=sorted({group for entry in manifest["files"] for group in entry["groups"]}),
    )
    parser.add_argument("--copy", action="store_true", help="Copy only missing files after verification")
    args = parser.parse_args()
    source = args.source.resolve()
    entries = [entry for entry in manifest["files"]
               if not args.group or set(args.group).intersection(entry["groups"])]
    errors = []
    copies = []
    for entry in entries:
        relative = entry["path"]
        original = asset_path(source, relative)
        destination = asset_path(REPO, relative)
        if not matches(original, entry):
            errors.append(f"Source missing or differs: {relative}")
        if args.copy:
            if destination.exists() or destination.is_symlink():
                if not matches(destination, entry):
                    errors.append(f"Destination already exists and differs: {relative}")
            else:
                copies.append((original, destination))
    if errors:
        parser.exit(1, "\n".join(errors) + "\n")
    for original, destination in copies:
        destination.parent.mkdir(parents=True, exist_ok=True)
        with original.open("rb") as input_file, destination.open("xb") as output_file:
            shutil.copyfileobj(input_file, output_file)
    print(f"Verified {len(entries)} files, copied {len(copies)}.")


if __name__ == "__main__":
    main()
