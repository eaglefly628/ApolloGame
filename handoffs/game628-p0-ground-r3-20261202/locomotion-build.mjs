import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
const file=path=>fileURLToPath(new URL(path,import.meta.url));
const {strikes}=JSON.parse(readFileSync(file('run-asset.json')));
export function locomotionBuild(){
  return {name:'game628-p0-locomotion',enforce:'pre',transform(code,id){
    if(!id.endsWith('/src/renderer/three/models.ts'))return;
    const replace=(anchor,replacement)=>{
      if(code.split(anchor).length!==2)throw Error('Locomotion renderer anchor changed: '+anchor);
      code=code.replace(anchor,replacement);
    };
    replace('  private lastMs = 0;', '  private p0Contact?: ReturnType<typeof attachP0>;\n  private lastMs = 0;');
    replace('      next.reset();', `      const p0Switch = entityId === 'player' && isP0Model(this.keyOf.get(entityId)) && an.action &&
        ((an.clip === 'walk' && a.clip === 'run') || (an.clip === 'run' && a.clip === 'walk'));
      const p0Previous = p0Switch ? an.action!.time / an.action!.getClip().duration : 0;
      next.reset();
      if (p0Switch) next.time = matchP0Gait(p0Previous, a.clip) * clip.duration;`);
    replace('next.fadeIn(0.25);','next.fadeIn(p0Switch ? 0.16 : 0.25);');
    replace('an.action.fadeOut(0.25);','an.action.fadeOut(p0Switch ? 0.16 : 0.25);');
    replace('    for (const [id, an] of this.anims) if (!this.drivers.has(id) && !this.locomotionDrivers.has(id)) an.mixer.update(dt);', `    for (const [id, an] of this.anims) {
      if (this.drivers.has(id) || this.locomotionDrivers.has(id)) continue;
      const key = this.keyOf.get(id);
      if (id === 'player' && isP0Model(key)) this.p0Contact ??= attachP0(this.instances.get(id)!);
      const p0 = id === 'player' && isP0Model(key) ? this.p0Contact : undefined;
      p0?.restore();
      if (p0) p0.advance(an.clip, an.action, an.mixer, dt, key);
      else an.mixer.update(dt);
      if (an.clip) p0?.apply(an.clip, dt, an.action?.time, key!);
    }`);
    replace('    this.anims.delete(id);', "    this.anims.delete(id);\n    if (id === 'player') { this.p0Contact?.dispose(); this.p0Contact = undefined; }");
    return `import {attachP0, isP0Model} from ${JSON.stringify(file('./feet.mjs'))};
const p0Run = ${JSON.stringify(strikes)}, p0Walk = [.607/1.4,1.307/1.4];
function matchP0Gait(time: number, next: string) {
  const from = next === 'run' ? p0Walk : p0Run, to = next === 'run' ? p0Run : p0Walk;
  const phase = (time - from[0] + 1) % 1;
  const a = (from[1]-from[0]+1)%1, b = (to[1]-to[0]+1)%1;
  return (to[0] + (phase < a ? phase*b/a : b+(phase-a)*(1-b)/(1-a))) % 1;
}
`+code;
  }};
}
