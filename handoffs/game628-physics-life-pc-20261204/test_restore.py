import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import json
import zipfile

spec = importlib.util.spec_from_file_location('restore', Path(__file__).with_name('restore-assets.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class RestoreSafety(unittest.TestCase):
    def test_rejects_a_conflict_created_after_preflight_without_overwriting_it(self):
        with tempfile.TemporaryDirectory() as temp:
            fixture = Path(temp)
            target = fixture / 'checkout' / 'assets' / 'runtime.bin'
            payload = b'verified runtime'
            manifest = {'files': [{'path': 'assets/runtime.bin', 'bytes': len(payload),
                                   'sha256': module.digest(payload), 'object': 'objects/runtime'}]}
            bundle = fixture / 'runtime.zip'
            with zipfile.ZipFile(bundle, 'w') as archive:
                archive.writestr('runtime-assets.json', json.dumps(manifest))
                archive.writestr('objects/runtime', payload)
            (fixture / 'runtime-assets.json').write_text(json.dumps(manifest))
            (fixture / 'BUNDLE.json').write_text(json.dumps({'bytes': bundle.stat().st_size,
                                                            'sha256': module.digest(bundle.read_bytes())}))
            original_zip = zipfile.ZipFile

            class ConcurrentWriter(original_zip):
                def __exit__(self, *args):
                    result = super().__exit__(*args)
                    target.parent.mkdir(parents=True)
                    target.write_bytes(b'another editor changed this')
                    return result

            with patch.object(module, 'HERE', fixture), patch.object(module.zipfile, 'ZipFile', ConcurrentWriter):
                with self.assertRaisesRegex(ValueError, 'changed during restore'):
                    module.restore(bundle, fixture / 'checkout')
            self.assertEqual(target.read_bytes(), b'another editor changed this')

    def test_rejects_traversal_absolute_and_windows_paths(self):
        with tempfile.TemporaryDirectory() as temp:
            for bad in ['../elsewhere', '/absolute', 'C:/absolute/path', 'a\\b', 'a/../../outside']:
                with self.subTest(path=bad), self.assertRaises(ValueError):
                    module.safe_target(Path(temp), bad)

    def test_rejects_symlink_escape(self):
        with tempfile.TemporaryDirectory() as temp, tempfile.TemporaryDirectory() as outside:
            root = Path(temp)
            try:
                (root / 'escape').symlink_to(outside, target_is_directory=True)
            except OSError:
                self.skipTest('OS does not permit directory symlinks')
            with self.assertRaises(ValueError):
                module.safe_target(root, 'escape/asset.glb')


if __name__ == '__main__':
    unittest.main()
