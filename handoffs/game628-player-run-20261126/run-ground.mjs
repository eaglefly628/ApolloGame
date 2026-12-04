import { Box3, Vector3 } from 'three';
import { bindShoe } from '../game628-player-foot-ik-v1/transition-candidate/heel-contact.mjs';
import { soleSupportHeight } from '../game628-player-foot-ik-v1/foot-inspector/pavement.mjs';

const box = new Box3();
const pivot = new Vector3();
const bound = new WeakMap();

export function keepRunAboveGround(contact, sampleSurface) {
  const rootY = contact.model.matrixWorld.elements[13];
  let shoes = bound.get(contact);
  if (!shoes) {
    shoes = ['Left', 'Right'].map((side, i) => bindShoe(contact.model.getObjectByName(side + 'Foot'), contact.shoes[i]));
    bound.set(contact, shoes);
  }
  const lift = Math.max(0, ...shoes.map((shoe, i) => {
    const ground = sampleSurface ? soleSupportHeight(shoe, undefined, rootY, sampleSurface) : 0;
    return rootY + ground - box.setFromObject(contact.shoes[i], true).min.y;
  }));
  if (lift <= 0) return;
  // Clear blend penetration while preserving the source clip's airborne phase.
  const { hips } = contact;
  contact.undo = hips.position.clone();
  hips.getWorldPosition(pivot);
  pivot.y += lift;
  hips.position.copy(hips.parent.worldToLocal(pivot));
  hips.updateWorldMatrix(false, true);
}
