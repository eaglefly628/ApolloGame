"""Compose two bakery fixture lights and one scoped contact-shadow graphic."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import struct
import shutil

HERE = Path(__file__).resolve().parent
RECIPE = json.loads((HERE / "recipe.json").read_text())

def digest(data):
    return sha256(data).hexdigest()

def encode(data):
    return (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode()

def read(root, path):
    return json.loads((root / path).read_text())

def shade_contact(source, exact):
    spec = RECIPE["contact"]
    if exact:
        assert digest(source) == spec["frozenAssetSHA256"], "bakery shell preimage"
    magic, version, total = struct.unpack_from("<4sII", source)
    assert (magic, version, total) == (b"glTF", 2, len(source))
    length, tag = struct.unpack_from("<I4s", source, 12)
    assert tag == b"JSON"
    doc = json.loads(source[20:20+length])
    rest = source[20+length:]
    changes = {}
    for name, config in spec["materials"].items():
        slots = [i for i, material in enumerate(doc["materials"]) if material["name"] == name]
        assert len(slots) == 1, name
        slot = slots[0]
        nodes = [node["name"] for node in doc["nodes"] if "mesh" in node and
            any(prim.get("material") == slot for prim in doc["meshes"][node["mesh"]]["primitives"])]
        assert nodes == [config["selector"]], (name, nodes)
        pbr = doc["materials"][slot]["pbrMetallicRoughness"]
        before = pbr.get("baseColorFactor", [1, 1, 1, 1])
        assert before == config["before"], ("contact material preimage", name)
        after = [value * config["multiplier"] for value in before[:3]] + before[3:]
        pbr["baseColorFactor"] = after
        changes[name] = {"before": before, "after": after, "node": nodes[0]}
    replacement = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode()
    replacement += b" " * (-len(replacement) % 4)
    return struct.pack("<4sII", magic, version, 20 + len(replacement) + len(rest)) + (
        struct.pack("<I4s", len(replacement), b"JSON") + replacement + rest), changes

def compose(parent, expect_parent):
    frozen = RECIPE["parent"]
    meta = read(parent, "build-info.json")
    assert meta["fingerprint"] == (expect_parent or frozen["fingerprint"]), "parent fingerprint"
    if expect_parent is None:
        assert meta["buildId"] == frozen["id"], "frozen parent build"
        for path, expected in frozen["files"].items():
            assert digest((parent / path).read_bytes()) == expected, path
    spec = RECIPE["contact"]
    fixtures = RECIPE["fixtures"]
    assert digest((parent / fixtures["asset"]).read_bytes()) == fixtures["sha256"], "physical fixtures preimage"
    block_path = RECIPE["block"]
    block = read(parent, block_path)
    index = read(parent, "stream-index.json")
    entities = block["entities"]
    assert entities[fixtures["key"]]["Transform3D"] == fixtures["mount"]
    assert entities[spec["shellKey"]]["Transform3D"] == spec["origin"]
    assert entities[spec["shellKey"]]["Model3D"]["modelKey"] == spec["shellModelKey"]
    actual = {}
    for key, lamp in RECIPE["lights"].items():
        entity = entities[key]
        assert entity["Transform3D"] == lamp["before"], key
        original = {**RECIPE["lightPreimage"], "dirX": lamp["oldX"]}
        assert entity["Light3D"] == original, key
        entity["Transform3D"].update(zip(("x", "y", "z"), lamp["position"]))
        direction = [round(target - position, 6) for position, target in zip(lamp["position"], lamp["target"])]
        entity["Light3D"].update(color=int(lamp["srgb"][1:], 16), intensity=lamp["intensity"],
            range=lamp["range"], angle=lamp["angle"], penumbra=lamp["penumbra"],
            **dict(zip(("dirX", "dirY", "dirZ"), direction)))
        actual[key] = entity
    key = spec["shellModelKey"]
    entry = index["assets"][key]
    path = entry["src"].lstrip("/")
    source = (parent / path).read_bytes()
    assert entry["bytes"] == len(source)
    asset, materials = shade_contact(source, expect_parent is None)
    entry["bytes"] = len(asset)
    delta = {block_path: encode(block), "stream-index.json": encode(index), path: asset}
    files = {name: {"before": digest((parent / name).read_bytes()) if (parent / name).is_file() else None,
                    "after": digest(data), "bytes": len(data)} for name, data in delta.items()}
    fingerprint = digest(encode({"parent": meta["fingerprint"], "files": files}))
    build_id = "G628-EAVE-WINDOW-" + fingerprint[:16]
    receipt = {"parent": {"id": meta["buildId"], "fingerprint": meta["fingerprint"]},
        "candidate": {"id": build_id, "fingerprint": fingerprint}, "files": files,
        "ownedKeys": {"lights": list(actual), "asset": key, "materials": list(materials)}, "lights": actual, "materials": materials}
    delta["build-info.json"] = encode({**meta, "buildId": build_id, "fingerprint": fingerprint, "eaveWindowTA": receipt})
    return delta, receipt

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("parent", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--expect-parent", help="Exact fingerprint of an explicitly approved serial parent")
    parser.add_argument("--receipt", type=Path)
    options = parser.parse_args()
    parent, output = options.parent.resolve(), options.output.resolve()
    if output.exists() or output.is_relative_to(parent):
        parser.error("output must be a new directory outside the parent")
    delta, receipt = compose(parent, options.expect_parent)
    shutil.copytree(parent, output)
    for name, data in delta.items():
        path = output / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    if options.receipt:
        options.receipt.write_bytes(encode(receipt))
    print(receipt["candidate"]["id"], receipt["candidate"]["fingerprint"])

if __name__ == "__main__":
    main()
