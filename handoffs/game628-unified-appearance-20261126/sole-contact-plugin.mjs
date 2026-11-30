import { fileURLToPath } from 'node:url';

const avatar = fileURLToPath(new URL('./street-avatar.ts', import.meta.url));
const contract = fileURLToPath(new URL('./sole-contact.ts', import.meta.url));

// Presentation-only. Restrict the frozen contract to the reviewed player rig.
export function game628PlayerSoleContact() {
  return {
    name: 'game628-f2-player-sole-contact',
    enforce: 'pre',
    transform(source, id) {
      if (!id.endsWith('/src/renderer/three/models.ts')) return;
      const changes = [
        ['    this.instances.set(entityId, obj);', "    paintStreetAvatar(entityId, m.modelKey, obj);\n    this.instances.set(entityId, obj);"],
        ['  private lastMs = 0;', '  private playerSoleContact?: ReturnType<typeof bindSoles> | null;\n  private lastMs = 0;'],
        ['for (const [id, an] of this.anims) if (!this.drivers.has(id) && !this.locomotionDrivers.has(id)) an.mixer.update(dt);', `for (const [entity, an] of this.anims) {
      if (this.drivers.has(entity) || this.locomotionDrivers.has(entity)) continue;
      const key = this.keyOf.get(entity);
      if (entity !== 'player' || !key || !f2Rig.test(key) || (stock && !observe)) {
        an.mixer.update(dt);
        continue;
      }
      if (this.playerSoleContact === undefined) {
        this.playerSoleContact = bindSoles(this.instances.get(entity)!) ?? null;
      }
      const contact = this.playerSoleContact;
      if (contact) restoreSolePose(contact);
      an.mixer.update(dt);
      if (!contact || !an.clip) continue;
      const sample = groundMixedPose(contact, an.clip, !stock, observe);
      if (sample) window.dispatchEvent(new CustomEvent('game628:f2-contact', {
        detail: { modelKey: key, clip: an.clip, clipTime: an.action?.time, clipRate: an.action?.timeScale,
          time: performance.now(), ...sample },
      }));
    }`],
        ['    this.anims.delete(id);', "    this.anims.delete(id);\n    if (id === 'player') this.playerSoleContact = undefined;"],
      ];
      for (const [before, after] of changes) {
        if (source.split(before).length !== 2) throw new Error('F2 ModelPool anchor changed: ' + before);
        source = source.replace(before, after);
      }
      return `import { paintStreetAvatar } from ${JSON.stringify(avatar)};
import { bindSoles, groundMixedPose, restoreSolePose } from ${JSON.stringify(contract)};
const own = new URLSearchParams(location.search);
const outer = window.parent !== window && document.referrer ? new URL(document.referrer) : undefined;
function f2Flag(name: string): boolean {
  return own.get(name) === '1' || (outer?.origin === location.origin && outer.searchParams.get(name) === '1');
}
const stock = f2Flag('sole-baseline');
const observe = f2Flag('sole-probe');
const f2Rig = /^street-player-performances-martial(?:\\.face-v1-[0-2]{4}|\\.v2\\.[0-2][0-2][01][01](?:\\.[0-9a-z]{1,2})+)?$/;
` + source;
    },
  };
}
