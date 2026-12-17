"""Build an audio-only first-week service-room validation candidate."""
import argparse
import hashlib
import importlib.util
import json
import subprocess
from pathlib import Path
import shutil
import sys

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location(
    'unified_prepare', HERE.parent / 'game628-unified-audio-playtest-20261201' / 'prepare.py'
)
unified = importlib.util.module_from_spec(spec)
spec.loader.exec_module(unified)
edit = unified.edit


def street(folder):
    for name in ('service-cues.json','service-audio.ts'):
        shutil.copyfile(HERE/name,folder/name)
    edit(folder,'scene-music.ts',[
        ("  private talk = false;", "  private talk = false;\n  private service = '';"),
        ("  setTalk(talk:boolean)", "  setService(place:string) { this.service=place; this.apply(); }\n\n  setTalk(talk:boolean)"),
        ("    if (activity) this.choose(activity.state,activity.reason);",
         "    if (this.service) this.choose('silent',this.service);\n"
         "    else if (activity) this.choose(activity.state,activity.reason);"),
    ])
    edit(folder,'candidate-audio.ts',[
        ("import {SceneMusic} from './scene-music.js';",
         "import {SceneMusic} from './scene-music.js';\n"
         "import {ServiceAudio,scoreForService,serviceMix,serviceTracks} from './service-audio.js';"),
        ("  private readonly music = new WebAudioPort({", "  private readonly music = new WebAudioPort({\n    ...serviceTracks,"),
        ("  private settings = false;", """  readonly serviceAudio = new ServiceAudio(effect=>{
    const visit = this.serviceAudio.current;
    this.sceneMusic.setService(visit?.place ?? '');
    this.syncBackground();
    this.mix();
    if (effect) this.play(effect,.68);
    this.report('service',visit?.place ?? 'outside',{dialogue:visit?.dialogue ?? false});
  });
  private sceneBackground = {score:'',bed:''};
  private settings = false;"""),
        ("      this.mix();\n      } catch", "      this.mix();\n      this.syncBackground();\n      } catch"),
        ("    const reduction = this.settings || this.receipt || this.speech ? .43 : 1;",
         "    const visit=this.serviceAudio.current;\n"
         "    const reduction = this.settings || this.receipt || this.speech || visit?.dialogue ? serviceMix.dialogue : 1;"),
        ("(this.score === 'milk-tea' ? .50 : .34)", "(visit || this.score === 'milk-tea' ? serviceMix.interior : .34)"),
        ("  background(score = '', bed = '') {\n    if (!this.context) return;", """  background(score = '', bed = '') {
    this.sceneBackground = {score,bed};
    this.syncBackground();
  }

  private syncBackground() {
    if (!this.context) return;
    const visit=this.serviceAudio.current;
    const score=visit ? scoreForService(visit.place) : this.sceneBackground.score;
    const bed=visit ? '' : this.sceneBackground.bed;"""),
    ])
    edit(folder,'main.ts',[
        ("const audio = new CandidateAudio();", """const audio = new CandidateAudio();
if (params.get('service-audio-probe')==='1' && params.has('audio-probe')) {
  Object.assign(window,{game628ServiceAudioProbe:(action:Parameters<typeof audio.serviceAudio.dispatch>[0])=>
    view.screen==='street' && audio.serviceAudio.dispatch(action)});
}"""),
        ("{audio.sceneMusic.leave();audio.background();}",
         "{audio.background();audio.serviceAudio.reset();audio.sceneMusic.leave();}"),
    ])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('built_adaptive_candidate', type=Path)
    parser.add_argument('street_engine_checkout', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    source = args.built_adaptive_candidate.expanduser().resolve()
    engine = args.street_engine_checkout.expanduser().resolve()
    output = args.output.expanduser().resolve()
    previous = json.loads((source/'build.json').read_text())
    if previous['buildId'] != 'G628-unified-audio-223e4edfd6dbb3':
        raise ValueError('Expected the validated adaptive candidate')
    head = subprocess.check_output(['git','rev-parse','HEAD'],cwd=engine,text=True).strip()
    if head != '9c504fb48c6dd5dd3103c589e66214a596398883':
        raise ValueError('Expected the pinned shop-floor engine checkout')

    output.mkdir(parents=True)
    for kind, location in previous['roots'].items():
        folder = output/location
        if kind != 'street':
            shutil.copytree(source/location/'dist',folder/'dist')
            continue
        shutil.copytree(source/location,folder,symlinks=True,
                        ignore=shutil.ignore_patterns('web','block-web','evidence','__pycache__'))
        root = folder.parents[1]
        for directory in ('src','scripts'):
            shutil.copytree(engine/directory,root/directory)
        for manifest in ('package.json','tsconfig.json'):
            shutil.copyfile(engine/manifest,root/manifest)
        (root/'node_modules').symlink_to(unified.audio_prepare.PROJECT/'node_modules')
        appearance = 'game628-unified-appearance-20261126'
        shutil.copytree(engine/'handoffs'/appearance,root/'handoffs'/appearance)
        street(folder)
        unified.build('street',folder,None)

    digest = hashlib.sha256(previous['buildId'].encode())
    street_root = output/previous['roots']['street']
    for block in ('web','block-web'):
        for file in sorted((street_root/block).rglob('*')):
            if file.is_file():
                digest.update(file.relative_to(street_root).as_posix().encode())
                digest.update(hashlib.sha256(file.read_bytes()).digest())
    index = {**previous,'buildId':'G628-service-audio-'+digest.hexdigest()[:14],
             'baseline':previous['buildId']}
    (output/'build.json').write_text(json.dumps(index,indent=2)+'\n')
    print(index['buildId'],flush=True)


if __name__=='__main__':
    main()
