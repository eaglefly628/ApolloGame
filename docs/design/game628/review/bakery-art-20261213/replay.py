"""Restore the exact 21657 runtime from frozen 21618 and the offline art directory."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent


def digest(data):
    return sha256(data).hexdigest()


def tree_fingerprint(root):
    files = {
        path.relative_to(root).as_posix(): digest(path.read_bytes())
        for path in sorted(root.rglob("*"))
        if path.is_file() and path.name != "build-info.json"
    }
    return digest(json.dumps(files, sort_keys=True).encode())


def checked_bytes(root, path, expected):
    data = (root / path).read_bytes()
    if digest(data) != expected:
        raise ValueError(f"SHA-256 mismatch: {root / path}")
    return data


def replace_once(data, before, after):
    if data.count(before) != 1:
        raise ValueError(f"Expected one module anchor: {before!r}")
    return data.replace(before, after, 1)


def replay(parent, art, output):
    manifest = json.loads((HERE / "manifest.json").read_bytes())
    if output.exists() or output == parent or parent in output.parents:
        raise ValueError("Use a new output directory outside the frozen parent")
    base = json.loads((parent / "build-info.json").read_bytes())
    if (base["buildId"], base["fingerprint"]) != (manifest["baseline"], manifest["baselineFingerprint"]):
        raise ValueError("Wrong frozen parent build")
    if tree_fingerprint(parent) != manifest["baselineFingerprint"]:
        raise ValueError("Frozen parent tree does not match its fingerprint")

    assets = {
        path: checked_bytes(art, path, item["sha256"])
        for path, item in manifest["assets"].items()
    }
    for path, item in manifest["assets"].items():
        if len(assets[path]) != item["bytes"]:
            raise ValueError(f"Unexpected byte count: {path}")
    files = {
        path: checked_bytes(HERE / "overlay", path, expected)
        for path, expected in manifest["text"].items()
    }
    modules = manifest["modules"]
    anchor = modules["anchor"].encode()
    hook = (HERE / "shadow-hook.js.txt").read_bytes()
    town = replace_once((parent / modules["oldTown"]).read_bytes(), anchor, anchor + hook)
    old_physics = Path(modules["oldPhysics"]).name.encode()
    new_physics = Path(modules["newPhysics"]).name.encode()
    if old_physics not in town:
        raise ValueError("Town module is missing the frozen physics reference")
    town = town.replace(old_physics, new_physics)
    physics = replace_once(
        (parent / modules["oldPhysics"]).read_bytes(),
        Path(modules["oldTown"]).name.encode(), Path(modules["newTown"]).name.encode(),
    )
    for path, payload in ((modules["newTown"], town), (modules["newPhysics"], physics)):
        if digest(payload) != modules["expected"][path]:
            raise ValueError(f"Rebuilt module differs: {path}")
        files[path] = payload
    files["build-info.json"] = checked_bytes(HERE / "overlay", "build-info.json", manifest["buildInfoSha256"])
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output.parent) as temp:
        staging = Path(temp) / "site"
        shutil.copytree(parent, staging)
        for path, payload in {**files, **assets}.items():
            target = staging / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(payload)
        if tree_fingerprint(staging) != manifest["fingerprint"]:
            raise ValueError("Rebuilt tree differs from the audited candidate")
        staging.rename(output)
    return manifest["candidate"]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("parent", type=Path)
    parser.add_argument("art", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    print(replay(args.parent.resolve(), args.art.resolve(), args.output.resolve()))
