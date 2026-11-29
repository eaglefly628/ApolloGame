import { defineConfig, mergeConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import street from '../game628-pedestrian-life-20261121/vite.config.mjs';
import cape from '../game628-cape-runtime-r7-diagnostic-20261121/vite.config.mjs';

const hookPath = fileURLToPath(new URL('sole-contact.ts', import.meta.url));
const root = fileURLToPath(new URL('./', import.meta.url));
const flags = `
const parameters = new URLSearchParams(location.search);
const stock = parameters.get('sole-baseline') === '1';
const observe = parameters.get('sole-probe') === '1';
function contactActor(entity, key) {
  return (entity === 'player' && key?.startsWith('street-player-')) ||
    (entity.startsWith('resident-') && key?.startsWith('life-resident-')) ||
    (/^avatar-[0-2]{4}$/.test(entity) && key === entity);
}
`;
const update = `for (const [entity, an] of this.anims) {
      let contact = this.soleContacts.get(entity) ?? undefined;
      if (!this.soleContacts.has(entity)) {
        contact = contactActor(entity, this.keyOf.get(entity)) ? bindSoles(this.instances.get(entity)!) : undefined;
        this.soleContacts.set(entity, contact ?? null);
      }
      if (contact) restoreSolePose(contact);
      an.mixer.update(dt);
      if (!contact || !an.clip || (stock && !observe)) continue;
      const sample = groundMixedPose(contact, an.clip, !stock, observe);
      if (sample && observe) window.dispatchEvent(new CustomEvent('game628:sole-contact', {
        detail: { entity, clip: an.clip, time: nowMs, clipTime: an.action?.time, ...sample },
      }));
    }`;
const hook = {
  name: 'game628-local-sole-contact',
  enforce: 'pre',
  transform(source, id) {
    if (!id.endsWith('/src/renderer/three/models.ts')) return;
    const replacements = [
      ['  private lastMs = 0;', '  private readonly soleContacts = new Map<string, ReturnType<typeof bindSoles> | null>();\n  private lastMs = 0;'],
      ['for (const [, an] of this.anims) an.mixer.update(dt);', update],
      ['    this.anims.delete(id);', '    this.anims.delete(id);\n    this.soleContacts.delete(id);'],
    ];
    for (const [before, after] of replacements) {
      if (source.split(before).length !== 2) throw new Error('Unexpected ModelPool source: ' + before);
      source = source.replace(before, after);
    }
    return 'import { bindSoles, groundMixedPose, restoreSolePose } from ' + JSON.stringify(hookPath) + ';\n' + flags + source;
  },
};

export default defineConfig(({ mode }) => {
  const build = mode === 'cape' ? 'cape' : 'street';
  return mergeConfig(build === 'cape' ? cape : street, {
    publicDir: false,
    plugins: [hook],
    build: { outDir: root + 'build-' + build, emptyOutDir: true },
  });
});
