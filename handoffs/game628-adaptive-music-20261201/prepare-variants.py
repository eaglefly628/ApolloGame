"""Add the new interaction variants to another isolated local Wutong candidate."""
import importlib.util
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

patch_street, patch_activity = unified.patch_street, unified.patch_activity


def variants(folder):
    assets = unified.audio_prepare.AUDIO / 'adaptive-20261201'
    shutil.copyfile(assets / 'interaction-effects.json', folder / 'audio-variants.json')
    shutil.copyfile(HERE / 'effect-map.json', folder / 'audio-variant-map.json')
    unified.edit(folder, 'candidate-audio.ts', [
        ("import voices from './audio-new-voices.json';", """import voices from './audio-new-voices.json';
import extraClips from './audio-variants.json';
import effectMap from './audio-variant-map.json';
const families = effectMap as Record<string,string>;
"""),
        ("{ ...baseEffects, ...additions }", "{ ...baseEffects, ...additions, ...extraClips }"),
        ("  private step = 0;", "  private step = 0;\n  private readonly variationIndex = new Map<string,number>();"),
        ("    this.effects.play(id, {volume: gain});\n    this.report('effect', id);", """    const family = families[id];
    let clip = id;
    if (family) {
      const index = this.variationIndex.get(family) ?? 0;
      clip = family + '.' + (index % 4 + 1);
      this.variationIndex.set(family,index+1);
    }
    this.effects.play(clip, {volume: gain});
    this.report('effect', id);
    if (family) this.report('effect-variant', clip);"""),
    ])


def street_with_variants(folder):
    patch_street(folder)
    variants(folder)
    unified.edit(folder,'main.ts',[
        ("function key(event:KeyboardEvent){", """function key(event:KeyboardEvent){
  if (event.key==='Tab' && !event.repeat && (view.overlay || view.screen!=='street')) audio.play('ui.focus',.48);"""),
    ])


def activity_with_variants(kind,folder):
    patch_activity(kind,folder)
    variants(folder)


if __name__ == '__main__':
    unified.patch_street = street_with_variants
    unified.patch_activity = activity_with_variants
    unified.main()
