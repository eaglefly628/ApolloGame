import { Box3, Vector3 } from 'three';
import { bindShoe } from '../transition-candidate/heel-contact.mjs';
import { bindPavement } from './pavement.mjs';

const probes = new WeakMap();
const shoeColors = ['#ff8dd1', '#72dfff'];
const blue = '#a8adff', green = '#69f2ae', yellow = '#ffe26d';
const corners = Array.from({ length: 8 }, (_, i) => [i & 1, (i >> 1) & 1, (i >> 2) & 1]);
const edges = corners.flatMap((_, i) => [1, 2, 4].filter(bit => (i & bit) === 0).map(bit => [i, i + bit]));

function bindFeet(player) {
  return ['Left', 'Right'].map(side => {
    const sole = player.getObjectByName(side + '-sole');
    const shoe = bindShoe(player.getObjectByName(side + 'Foot'), sole);
    const box = new Box3().setFromBufferAttribute(sole.geometry.getAttribute('position'));
    const boxPoints = corners.map(([x, y, z]) =>
      new Vector3(x ? box.max.x : box.min.x, y ? box.max.y : box.min.y, z ? box.max.z : box.min.z));
    return { sole, shoe, boxPoints };
  });
}

export function inspectFootFrame(canvas, world, playerState, street, camera) {
  const consumer = window.top?.game628FootInspector;
  if (!consumer?.wantsFrame() || !playerState?.model || !street) return;
  const { model, clip, phase } = playerState;
  const transform = world.getComponent('player', 'Transform');
  const shape = world.getComponent('player', 'Shape');
  if (!transform || !shape) return;
  let probe = probes.get(model);
  if (!probe) {
    probe = { feet: bindFeet(model), pavement: bindPavement(street) };
    probes.set(model, probe);
  }
  const ground = model.getWorldPosition(new Vector3()).y;
  const { x, y: z } = transform;
  const groundAt = point => probe.pavement(point, ground);
  const lines = [], dots = [];
  const project = point => {
    const p = point.clone().project(camera);
    return [(p.x + 1) * .5, (1 - p.y) * .5];
  };
  const line = (a, b, color, dashed = false) => lines.push({ a: project(a), b: project(b), color, dashed });
  const dot = (p, color) => dots.push({ at: project(p), color });
  const poly = (points, color, dashed = false) => points.forEach((point, i) => line(point, points[(i + 1) % points.length], color, dashed));
  const at = (x, z) => new Vector3(x, ground, z);
  poly([at(x - .77, z - .47), at(x + .77, z - .47), at(x + .77, z + .47), at(x - .77, z + .47)], yellow, true);
  if (shape.kind === 'circle') {
    poly(Array.from({ length: 48 }, (_, i) => {
      const angle = i * Math.PI / 24;
      return at(x + shape.radius * Math.cos(angle), z + shape.radius * Math.sin(angle));
    }), blue);
  }
  // Connect observed surface samples in a row. Split the line at tile edges or missing ground.
  let previous;
  for (let i = 0; i <= 12; i++) {
    const hit = groundAt(at(x - .72 + i * .12, z));
    if (hit && previous && Math.abs(hit.point.y - previous.point.y) < .012) line(previous.point, hit.point, green);
    if (hit) dot(hit.point, green);
    previous = hit;
  }
  const feet = probe.feet.map(({ sole, shoe, boxPoints }, i) => {
    for (const [a, b] of edges) line(
      boxPoints[a].clone().applyMatrix4(sole.matrixWorld), boxPoints[b].clone().applyMatrix4(sole.matrixWorld), shoeColors[i]);
    return [shoe.heel, shoe.front].map(points => {
      const point = points.map(p => p.clone().applyMatrix4(shoe.foot.matrixWorld))
        .reduce((a, b) => a.y <= b.y ? a : b);
      const hit = groundAt(point);
      if (hit) {
        line(hit.point, point, shoeColors[i], true);
        dot(hit.point, green);
      }
      dot(point, shoeColors[i]);
      return { soleY: point.y, x: point.x, z: point.z, surfaceY: hit?.point.y ?? null,
        surface: hit?.mesh ?? null, gap: hit ? point.y - hit.point.y : null };
    });
  });
  consumer.receive(canvas, {
    time: performance.now(), player: { x, z }, clip, phase, floorY: ground,
    collider: { kind: shape.kind, radius: shape.radius ?? null, vertical: !!world.getComponent('player', 'Collider3D') },
    center: project(at(x, z)), lines, dots, feet, targets: playerState.feet,
  });
}
