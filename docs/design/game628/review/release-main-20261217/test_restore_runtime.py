"""Exercise authorized path fallback and source/destination containment."""
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import runpy
import unittest

tool = runpy.run_path(str(Path(__file__).with_name("restore-runtime.py")))
check_inputs = tool["check_inputs"]


class RestoreTests(unittest.TestCase):
    def setUp(self):
        workspace = TemporaryDirectory()
        self.addCleanup(workspace.cleanup)
        self.root = Path(workspace.name).resolve()
        self.repo = self.root / "repo"
        self.source = self.root / "source"
        manifest_dir = self.repo / tool["ENTRY"]
        manifest_dir.mkdir(parents=True)
        self.source.mkdir()
        self.manifest = manifest_dir / "runtime-inputs.json"
        self.content = b"contact cup"
        self.entry = {"path": "cup.bin", "sourcePath": "preview/cup.bin",
                      "bytes": len(self.content), "sha256": sha256(self.content).hexdigest()}

    def restore(self):
        self.manifest.write_text(json.dumps({"files": [self.entry]}))
        check_inputs(self.repo, self.source)

    def put_fallback(self, content):
        (self.source / "preview").mkdir()
        (self.source / "preview/cup.bin").write_bytes(content)

    def test_falls_back_if_primary_has_different_bytes(self):
        (self.source / "cup.bin").write_bytes(b"wrong")
        self.put_fallback(self.content)
        self.restore()
        self.assertEqual((self.repo / "cup.bin").read_bytes(), self.content)

    def test_valid_primary_takes_precedence(self):
        (self.source / "cup.bin").write_bytes(self.content)
        self.entry["sourcePath"] = "../unused"
        self.restore()

    def test_wrong_fallback_does_not_write(self):
        self.put_fallback(b"wrong bytes")
        with self.assertRaises(SystemExit):
            self.restore()
        self.assertFalse((self.repo / "cup.bin").exists())

    def test_existing_destination_is_preserved(self):
        self.put_fallback(self.content)
        target = self.repo / "cup.bin"
        target.write_bytes(b"local edits")
        with self.assertRaises(SystemExit):
            self.restore()
        self.assertEqual(target.read_bytes(), b"local edits")

    def test_outside_source_is_rejected(self):
        self.entry["sourcePath"] = "../cup.bin"
        (self.root / "cup.bin").write_bytes(self.content)
        with self.assertRaises(ValueError):
            self.restore()

    def test_destination_symlink_outside_repo_is_rejected(self):
        self.put_fallback(self.content)
        outside = self.root / "outside"
        outside.mkdir()
        self.entry["path"] = "link/cup.bin"
        (self.repo / "link").symlink_to(outside, target_is_directory=True)
        with self.assertRaises(ValueError):
            self.restore()
        self.assertFalse((outside / "cup.bin").exists())
