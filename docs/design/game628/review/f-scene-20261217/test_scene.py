"""Run with: python3 -B test_scene.py /path/to/pinned-f-home"""
import json
from pathlib import Path
import sys
import tempfile
import unittest

from build import generate
from camera import transform
from props import bell, crown, loaf, pantry
from surfaces import glb_read

HERE = Path(__file__).resolve().parent


class SceneRecipe(unittest.TestCase):
    def test_original_models_are_valid(self):
        for factory in (bell, crown, loaf, pantry):
            with self.subTest(factory=factory.__name__):
                document, binary = glb_read(factory().glb())
                self.assertEqual(len(binary), document['buffers'][0]['byteLength'])
                for mesh in document['meshes']:
                    for primitive in mesh['primitives']:
                        indices = document['accessors'][primitive['indices']]
                        self.assertGreater(indices['count'], 0)
                        self.assertEqual(indices['count'] % 3, 0)

    def test_camera_patch_is_scoped_and_single_use(self):
        source = ('const an=new B3(te,dt,P),next=1;'
                  'an.update(Qe,Ge,ae,dn==null?void 0:dn.x);'
                  'if(inside)foo();else ne.room?Object.assign(oe,rx):Object.assign(oe,{mode:"orbit",fov:40, yaw:0});'
                  'frameStreetTravel(oe,!xt&&!ne.room&&!Et&&oe.mode==="orbit",state);')
        camera = json.loads((HERE / 'camera.json').read_bytes())
        patched = transform(source, camera)
        self.assertIn('"fov":16.6', patched)
        self.assertIn('hiddenByBakery.delete(id)', patched)
        self.assertIn('frameStreetTravel(oe,!xt&&!ne.room&&!Et&&oe.mode==="orbit",state)', patched)
        self.assertNotIn('waxDraw', patched)
        with self.assertRaisesRegex(ValueError, 'camera ownership'):
            transform(patched, camera)

    def test_exact_scene_outputs(self):
        with tempfile.TemporaryDirectory() as temporary:
            output = Path(temporary) / 'overlay'
            generate(PARENT, output, False, None)
            lock = json.loads((HERE / 'scene-lock.json').read_bytes())
            receipt = json.loads((output / 'scene-receipt.json').read_bytes())
            self.assertEqual({key: record['after'] for key, record in receipt['files'].items()},
                             lock['sceneOutputs'])
            self.assertEqual(len(receipt['manualPlacements']), 14)


if __name__ == '__main__':
    PARENT = Path(sys.argv.pop(1)).resolve()
    unittest.main()
