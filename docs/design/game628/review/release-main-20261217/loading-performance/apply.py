"""Drop audit-confirmed, unreferenced art from the frozen 21665 startup preload."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import shutil
from tempfile import TemporaryDirectory

PARENT_ID = "G628-BAKERY-BREAKFAST-6d078c861e9a55b2"
PARENT_SHA = "6d078c861e9a55b2fc9e453d9877f9fe83c0b4d00b1775cd119a70e1cb12efd0"
RETIRED = (
    "home-window-reflection", "k-home-daisy-pot", "k-home-florist-workbench",
    "k-home-cream-wood-sofa", "k-home-low-wood-cabinet", "k-home-kitchen-sink",
    "k-home-kitchen-counter", "home-baked-floor", "baked-refined-k-home-cream-wood-sofa",
    "baked-refined-v5-soft-oak-workbench", "home-baked-left-wall", "home-v5-fit-daisy",
    "home-v5-fit-oak", "home-v5-focus-table", "home-v5-furniture-sofa-linen",
    "baked-bakery-warm-oak-work-counter", "home-v5-daylight-oak-day",
    "home-v5-daylight-linen-shade",
)
FILTER = 'Object.keys(P.assets).filter(F=>F.startsWith("resident-look-")||F.startsWith("home-")||F.startsWith("k-home-")||F.startsWith("baked-"))'


def digest(data):
    return sha256(data).hexdigest()


def inventory(root):
    return {path.relative_to(root).as_posix(): digest(path.read_bytes())
            for path in sorted(root.rglob("*")) if path.is_file() and path.name != "build-info.json"}


def fingerprint(files):
    return digest(json.dumps(files, sort_keys=True).encode())


def once(source, before, after):
    if source.count(before) != 1:
        raise ValueError(f"Expected one insertion point: {before}")
    return source.replace(before, after, 1)


def apply(parent, output):
    if output.exists() or output == parent or parent in output.parents:
        raise ValueError("Use a new output path outside the frozen build")
    meta = json.loads((parent / "build-info.json").read_bytes())
    files = inventory(parent)
    if (meta["buildId"], meta["fingerprint"], fingerprint(files)) != (PARENT_ID, PARENT_SHA, PARENT_SHA):
        raise ValueError("Frozen 21665 content does not match the audited baseline")

    html = (parent / "play.html").read_text()
    old_town, = re.findall(r'src="/assets/(town-[^"]+\.js)"', html)
    town = (parent / "assets" / old_town).read_text()
    old_physics, = set(re.findall(r'physics-[\w-]+\.js', town))
    index = json.loads((parent / "stream-index.json").read_bytes())
    chunk_models = {key for chunk in index["chunks"] for key in chunk["models"]}
    sources = [parent / "world.json", parent / "room-presentation.json",
               *sorted((parent / "blocks").glob("*.json")), *sorted((parent / "assets").glob("*.mjs"))]
    consumers = "\n".join([town, *(path.read_text() for path in sources)])
    removed = {}
    for key in RETIRED:
        entry = index["assets"][key]
        route = entry["src"].lstrip("/")
        if key in chunk_models or json.dumps(key) in consumers or json.dumps(entry["src"]) in consumers:
            raise ValueError(f"Startup optimization would skip a referenced resource: {key}")
        removed[key] = {"path": route, "bytes": (parent / route).stat().st_size, "sha256": files[route]}

    patched = once(town, FILTER, FILTER + ".filter(F=>!" + json.dumps(RETIRED, separators=(",", ":")) + ".includes(F))")
    tag = digest(patched.encode())[:12]
    new_town = f"town-startup-{tag}.js"
    new_physics = f"physics-startup-{tag}.js"
    changes = {
        "play.html": once(html, old_town, new_town).encode(),
        "assets/" + new_town: patched.replace(old_physics, new_physics).encode(),
        "assets/" + new_physics: once((parent / "assets" / old_physics).read_text(), old_town, new_town).encode(),
    }
    for path in changes:
        if path != "play.html" and path in files:
            raise ValueError(f"Output module already exists in the base: {path}")
    expected_delta = {path: digest(data) for path, data in changes.items()}
    sha = fingerprint({**files, **expected_delta})
    meta.update(buildId="G628-LOAD-PRUNE-" + sha[:16], fingerprint=sha, startupParent=PARENT_ID,
                startupParentFingerprint=PARENT_SHA, startupDelta=expected_delta,
                startupSkipped=removed)
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output.parent) as temporary:
        site = Path(temporary) / "site"
        shutil.copytree(parent, site)
        for path, data in changes.items():
            (site / path).write_bytes(data)
        if fingerprint(inventory(site)) != sha:
            raise ValueError("Written runtime differs from the expected patched tree")
        (site / "build-info.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
        site.rename(output)
    print(meta["buildId"], sha, sum(item["bytes"] for item in removed.values()))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("parent", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    apply(args.parent.resolve(), args.output.resolve())
