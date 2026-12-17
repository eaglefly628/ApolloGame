"""Rebuild the first-week weather candidate on its frozen source baseline."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

here = Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("base", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
base = args.base.resolve()
output = args.output.resolve()
if output.exists() or base in output.parents or not output.parent.is_dir():
    parser.error("Output must be a new directory beside the baseline")

contract = json.loads((here / "intake.json").read_text(encoding="utf-8"))
for relative, expected in contract["baselineSources"].items():
    actual = hashlib.sha256((base / relative).read_bytes()).hexdigest()
    if actual != expected:
        parser.error(f"Frozen source mismatch: {relative}")

with tempfile.TemporaryDirectory(prefix="game628-weather-", dir=output.parent) as staging:
    target = Path(staging) / "source"
    shutil.copytree(base, target, ignore=shutil.ignore_patterns(
        ".git", "dist", "node_modules", ".local-engine-root", "__pycache__",
    ))
    patch = here / "host-weather.patch"
    subprocess.run(["git", "apply", "--check", str(patch)], cwd=target, check=True)
    subprocess.run(["git", "apply", str(patch)], cwd=target, check=True)
    for relative, expected in contract["weatherOverlay"].items():
        if relative.endswith(".patch"):
            continue
        result = target / relative
        if relative not in ("host.ts", "morning.ts"):
            result.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(here / relative, result)
        actual = hashlib.sha256(result.read_bytes()).hexdigest()
        if actual != expected:
            parser.error(f"Restored source mismatch: {relative}")
    for relative in ("verify-route.mjs", "verify-light.mjs", "fingerprint.py"):
        shutil.copyfile(here / relative, target / relative)
    if output.exists():
        parser.error(f"Output appeared during restore: {output}")
    target.rename(output)

print(output)
