import type { Mesh } from 'three';
import profiles from './head-profiles.json';

function profileAt(shape: number, height: number) {
  const profile = profiles[shape - 8];
  if (!profile) return;
  const rows = profile.rows;
  const upperIndex = rows.findIndex(row => row[0]! >= height);
  const upper = rows[upperIndex < 0 ? rows.length - 1 : upperIndex]!;
  const lower = rows[Math.max(0, upperIndex - 1)]!;
  const t = upperIndex <= 0 ? 1 : (height - lower[0]!) / (upper[0]! - lower[0]!);
  const mix = (i: number) => lower[i]! + (upper[i]! - lower[i]!) * t;
  return {width:mix(1), lift:mix(2), depth:mix(3), forward:mix(4)};
}

const featureDepth:Record<string,number> = {eyes:.75,brows:1.7,mouth:1.3,detail:1.3};

export function fitHeadFeature(mesh: Mesh, shape: number, part: string) {
  const fit = profileAt(shape, mesh.position.y);
  if (!fit) return;
  mesh.position.set(mesh.position.x * fit.width, mesh.position.y + fit.lift,
    mesh.position.z * fit.depth + fit.forward - (featureDepth[part] ?? 0));
}

export function fitHeadAccessory(mesh: Mesh, shape: number, baked: boolean) {
  if (shape < 8 && !mesh.userData.headFitRest) return;
  const rest = mesh.userData.headFitRest ??= {position:mesh.position.clone(), scale:mesh.scale.clone()};
  mesh.position.copy(rest.position);
  mesh.scale.copy(rest.scale);
  if (shape < 8) return;
  if (baked && !mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  // Baked accessory and original facial vertices already use the Head frame.
  const center = baked ? mesh.geometry.boundingBox : undefined;
  const y = rest.position.y + (center ? (center.min.y + center.max.y) * .5 * rest.scale.y : 0);
  const fit = profileAt(shape, y);
  if (!fit) return;
  mesh.position.set(rest.position.x * fit.width, rest.position.y + fit.lift,
    rest.position.z * fit.depth + fit.forward);
  if (baked) mesh.scale.set(rest.scale.x * fit.width, rest.scale.y, rest.scale.z * fit.depth);
}
