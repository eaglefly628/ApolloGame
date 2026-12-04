"""Attach the beat-aligned mix to real state in a fresh isolated candidate."""
import importlib.util
from pathlib import Path
import shutil
import sys

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location(
    'variant_prepare', HERE.parent / 'game628-adaptive-music-20261201' / 'prepare-variants.py'
)
variant = importlib.util.module_from_spec(spec)
spec.loader.exec_module(variant)
unified = variant.unified
edit = unified.edit


def street(folder):
    variant.street_with_variants(folder)
    for name in ('stem-music.ts','scene-music.ts'):
        shutil.copyfile(HERE / name,folder / name)
    shutil.copyfile(HERE.parent / 'game628-adaptive-music-20261201/mix.json',folder/'stem-mix.json')
    edit(folder,'candidate-audio.ts',[
        ("import voices from './audio-new-voices.json';", """import voices from './audio-new-voices.json';
import {StemMusic} from './stem-music.js';
import {SceneMusic} from './scene-music.js';"""),
        ("  private settings = false;", """  private stems?: StemMusic;
  readonly sceneMusic = new SceneMusic((state,reason)=>this.stems?.choose(state,reason));
  private settings = false;"""),
        ("  private report(type: string, id: string) {", "  private report(type:string,id:string,detail:Record<string,unknown>={}) {"),
        ("detail: {type, id}", "detail: {type, id, ...detail}"),
        ("      this.voices = new SynthAudioPort(vocal, {ctx});",
         "      this.voices = new SynthAudioPort(vocal, {ctx});\n"
         "      this.stems = new StemMusic(this.context,(type,id,detail)=>this.report(type,id,detail));\n"
         "      this.stems.load();"),
        ("    this.music.setMasterVolume(this.volume * reduction", "    this.stems?.volume(this.volume * .34 * (this.settings || (this.receipt && !this.sceneMusic.talking) ? .43 : 1));\n"
         "    this.music.setMasterVolume(this.volume * reduction"),
        ("    if (!this.context || page === 'face-studio') return;",
         "    if (!this.context || page === 'face-studio') return;\n"
         "    this.sceneMusic.walk(page,p,performance.now());"),
        ("    this.background(score, bed);",
         "    this.background(this.sceneMusic.usesStems && this.stems && !this.stems.broken ? '' : score, bed);"),
        ("    this.music.stopAll();", "    this.music.stopAll();\n    this.stems?.dispose();"),
    ])
    edit(folder,'world-interaction.ts',[
        ("    audio.setReceipt(false);","    audio.setReceipt(false);\n    audio.sceneMusic.setTalk(false);"),
        ("      if(selected.action==='talk' && cursor) audio.speak",
         "      audio.sceneMusic.setTalk(selected.action==='talk');\n      if(selected.action==='talk' && cursor) audio.speak"),
    ])
    edit(folder,'main.ts',[
        ("  if (previous.screen==='street' && view.screen!=='street') audio.background();",
         "  if (previous.screen==='street' && view.screen!=='street') {audio.sceneMusic.leave();audio.background();}"),
    ])
    edit(folder,'activity-overlay.ts',[
        ("import type { CandidateAudio }", "import type { Activity } from './scene-music.js';\nimport type { CandidateAudio }"),
        ("  let resume: (() => void) | undefined;", "  let resume: (() => void) | undefined;\n  let active: Activity|undefined;"),
        ("    restore?.();", "    active=undefined;\n    audio.sceneMusic.close();\n    restore?.();"),
        ("""    if (event.source === frame.contentWindow && event.origin === location.origin &&
        event.data?.kind === 'game628-activity-exit' && dialog.open) dialog.close();""",
         """    if (event.source !== frame.contentWindow || event.origin !== location.origin || !dialog.open) return;
    if (event.data?.kind === 'game628-activity-exit') dialog.close();
    if (event.data?.kind !== 'game628-stem-state') return;
    const mode = event.data.mode;
    if (active==='board') {
      if (mode==='gomoku') audio.sceneMusic.update('board','focus','gomoku');
      else if (mode==='cards') audio.sceneMusic.update('board','silent','card-table');
      else if (mode==='lobby') audio.sceneMusic.update('board','rest','board-lobby');
    }
    if (active==='fishing') {
      if (mode==='waiting' || mode==='bite') audio.sceneMusic.update('fishing','focus','fishing-'+mode);
      else if (mode==='action') audio.sceneMusic.update('fishing','rest','fishing-action');
    }"""),
        ("      resume = pause();", "      resume = pause();\n      active=place.key as Activity;\n      audio.sceneMusic.open(active);"),
    ])


def activity(kind,folder):
    variant.activity_with_variants(kind,folder)
    if kind=='board':
        edit(folder,'board-audio.ts',[
            ("    this.audio.background(mode === 'gomoku' ? 'chess-table' : mode ? 'card-table' : '');", """    const embedded = parent!==window;
    if (embedded && mode!==prior?.mode) {
      parent.postMessage({kind:'game628-stem-state',mode:mode==='gomoku'?'gomoku':mode?'cards':'lobby'},location.origin);
    }
    this.audio.background(mode==='gomoku' ? (embedded?'':'chess-table') : mode?'card-table':'');"""),
        ])
    if kind=='fishing':
        edit(folder,'host.ts',[
            ("audio.background('fishing-pond','pond');", "audio.background(parent!==window?'':'fishing-pond','pond');"),
            ("    if (phase !== lastPhase) { lastPhase = phase; if (sounds[phase]) audio.play(sounds[phase]); }", """    if (phase !== lastPhase) {
      lastPhase = phase;
      if (sounds[phase]) audio.play(sounds[phase]);
      if (parent!==window) parent.postMessage({
        kind:'game628-stem-state',mode:phase==='waiting'||phase==='bite'?phase:'action',
      },location.origin);
    }"""),
        ])


if __name__=='__main__':
    unified.patch_street = street
    unified.patch_activity = activity
    unified.main()
