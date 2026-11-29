import { Box3, Mesh, Vector3 } from 'three';
import type { Object3D } from 'three';

const flatWalk = /^(idle|walk(?:-[a-z]+)?)$/;
type Contact = { model: Object3D; hips: Object3D; shoes: [Mesh, Mesh]; undo?: Vector3 };

export function bindSoles(model: Object3D): Contact | undefined {
  const hips = model.getObjectByName('Hips');
  const left = model.getObjectByName('Left-sole');
  const right = model.getObjectByName('Right-sole');
  if (!hips?.parent || !(left instanceof Mesh) || !(right instanceof Mesh) ||
      !left.geometry.getAttribute('position') || !right.geometry.getAttribute('position')) return;
  // These two preview rigs have rigid shoes parented under the animated leg chains.
  return { model, hips, shoes: [left, right] };
}

const box = new Box3();
const world = new Vector3();

export function restoreSolePose(contact: Contact): void {
  if (!contact.undo) return;
  contact.hips.position.copy(contact.undo);
  contact.undo = undefined;
}

function shoeHeight(shoe: Mesh, ground: number) {
  return box.setFromObject(shoe, true).min.y - ground;
}

export function groundMixedPose(contact: Contact, clip: string, apply: boolean, measure: boolean) {
  if (!flatWalk.test(clip)) return;
  const { model, hips, shoes } = contact;
  model.updateWorldMatrix(true, true);
  // Both current preview surfaces are authored at model-root height. The lower
  // visible shoe controls the vertical correction; the swing shoe stays free.
  const ground = model.matrixWorld.elements[13];
  const left = shoeHeight(shoes[0], ground);
  const right = shoeHeight(shoes[1], ground);
  const distance = Math.min(left, right);
  if (!Number.isFinite(distance)) return;
  const offset = apply && Math.abs(distance) <= 0.12 ? -distance : 0;
  if (offset !== 0) {
    contact.undo = hips.position.clone();
    hips.getWorldPosition(world);
    world.y += offset;
    hips.position.copy(hips.parent!.worldToLocal(world));
    hips.updateWorldMatrix(false, true);
  }
  if (measure) {
    const height = offset ? Math.min(shoeHeight(shoes[0], ground), shoeHeight(shoes[1], ground)) : distance;
    return { left, right, height, offset };
  }
}
