import { defineConfig, mergeConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import walk from '../game628-player-foot-ik-v1/vite.config.mjs';

const file = name => fileURLToPath(new URL(name, import.meta.url));
const asset = JSON.parse(readFileSync(file('run-asset.json'), 'utf8'));
const sprintImport = 'import { bindSprint } from ' + JSON.stringify(file('sprint.ts')) + ';\n';
const host = '/handoffs/game628-pedestrian-life-20261121/';
const replace = (source, original, next) => {
  if (source.split(original).length !== 2) throw new Error('Run candidate anchor changed: ' + original);
  return source.replace(original, next);
};

const runHook = {
  name: 'game628-player-run',
  enforce: 'pre',
  transform(source, id) {
    if (id.endsWith(host + 'host.ts')) {
      source = replace(source, 'keys:KeyboardInputSource;queue:', 'keys:KeyboardInputSource;sprint?:ReturnType<typeof bindSprint>;queue:');
      source = replace(source, 'v.off();v.keys.dispose();', 'v.off();v.keys.dispose();v.sprint?.dispose();');
      source = replace(source, 'if(v?.enabled){for(const command', `if(v?.enabled){
      v.sprint?.update(commands.some(command => command.playerId === 'p1' && (command.move.dx || command.move.dy)));
      for(const command`);
      source = replace(source, 'renderer,keys,queue,enabled:', 'renderer,keys,sprint:bindSprint(engine.world,window),queue,enabled:');
      return sprintImport + source;
    }
    if (id.endsWith(host + 'character-presentation.ts')) {
      source = replace(source, '   const clip = social ?', `   const control = entity === 'player' && this.world.getComponent<import('../../src/engine/protocol/components.js').Controllable>(entity, 'Controllable');
   const model = entity === 'player' && this.world.getComponent<import('../../src/engine/protocol/components.js').Model3D>(entity, 'Model3D');
   const running = model && model.modelKey === sprintModel && control && control.speed === runSpeedPerTick && speed > .024;
   const clip = social ?`);
      source = replace(source, 'moving ? recipe.walk :', "moving ? running ? 'run' : recipe.walk :");
      source = replace(source, 'speed / recipe.nominalSpeedPerTick', `speed / (running ? ${asset.nominalSpeedPerTick} : recipe.nominalSpeedPerTick)`);
      return 'import { sprintModel, runSpeedPerTick } from ' + JSON.stringify(file('sprint.ts')) + ';\n' + source;
    }
    if (id.endsWith('/src/renderer/three/models.ts')) {
      source = replace(source, '      next.reset();', `      const changesGait = entityId === 'player' && an.action &&
        ((an.clip === 'walk' && a.clip === 'run') || (an.clip === 'run' && a.clip === 'walk'));
      const previousPhase = changesGait ? an.action!.time / an.action!.getClip().duration : 0;
      next.reset();
      if (changesGait) {
        const strikes = a.clip === 'run' ? ${JSON.stringify(asset.strikes)} : [.607 / 1.4, 1.307 / 1.4];
        const previous = a.clip === 'walk' ? ${JSON.stringify(asset.strikes)} : [.607 / 1.4, 1.307 / 1.4];
        const phase = (previousPhase - previous[0] + 1) % 1;
        const firstSpan = (previous[1] - previous[0] + 1) % 1;
        const nextSpan = (strikes[1] - strikes[0] + 1) % 1;
        const mapped = phase < firstSpan ? phase * nextSpan / firstSpan :
          nextSpan + (phase - firstSpan) * (1 - nextSpan) / (1 - firstSpan);
        next.time = (strikes[0] + mapped) % 1 * clip.duration;
      }`);
      source = replace(source, 'next.fadeIn(0.25);', 'next.fadeIn(changesGait ? 0.16 : 0.25);');
      source = replace(source, "id === 'player' ? this.playerTransition?.supportTargets", "id === 'player' && anim?.clip === 'walk' ? this.playerTransition?.supportTargets");
      source = replace(source, "an.clip === 'walk' || an.clip === 'idle');", "an.clip === 'walk' || an.clip === 'idle' || an.clip === 'run');");
      source = replace(source, "        const trace = this.playerTransition.apply(",
        "        if (an.clip === 'run') keepRunAboveGround(contact, sampleSurface);\n        const trace = this.playerTransition.apply(");
      return 'import { keepRunAboveGround } from ' + JSON.stringify(file('run-ground.mjs')) + ';\n' +
        replace(source, 'an.action.fadeOut(0.25);', 'an.action.fadeOut(changesGait ? 0.16 : 0.25);');
    }
  },
};

export default defineConfig(context => mergeConfig(walk({...context, mode: 'sole-edge'}), {
  plugins: [runHook],
  build: {outDir: file('build'), emptyOutDir: true},
}));
