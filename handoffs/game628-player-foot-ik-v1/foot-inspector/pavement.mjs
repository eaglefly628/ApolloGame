import { BackSide, FrontSide, Quaternion, Vector3 } from 'three';

const surfaces = new WeakMap();
const cellSize = .45;
const cell = value => Math.floor(value / cellSize);
const key = (x, z) => x + ':' + z;

export function bindPavement(street) {
  let surface = surfaces.get(street);
  if (surface) return surface;
  street.updateWorldMatrix(true, true);
  const cells = new Map(), broad = [];
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  street.traverse(mesh => {
    if (!mesh.isMesh || !mesh.name.startsWith('street__')) return;
    const vertices = mesh.geometry.getAttribute('position');
    const indices = mesh.geometry.getIndex();
    const count = indices?.count ?? vertices.count;
    const vertex = (i, point) =>
      point.fromBufferAttribute(vertices, indices ? indices.getX(i) : i).applyMatrix4(mesh.matrixWorld);
    for (let i = 0; i + 2 < count; i += 3) {
      vertex(i, a);
      vertex(i + 1, b);
      vertex(i + 2, c);
      const bx = b.x - a.x, bz = b.z - a.z, cx = c.x - a.x, cz = c.z - a.z;
      const area = bx * cz - bz * cx;
      if (Math.abs(area) < 1e-10 || (area > 0 && mesh.material.side === FrontSide) ||
        (area < 0 && mesh.material.side === BackSide)) continue;
      const triangle = { x: a.x, y: a.y, z: a.z, bx, bz, cx, cz, by: b.y - a.y, cy: c.y - a.y,
        inverse: 1 / area, mesh: mesh.name };
      const x0 = cell(Math.min(a.x, b.x, c.x)), x1 = cell(Math.max(a.x, b.x, c.x));
      const z0 = cell(Math.min(a.z, b.z, c.z)), z1 = cell(Math.max(a.z, b.z, c.z));
      if ((x1 - x0 + 1) * (z1 - z0 + 1) > 400) {
        broad.push(triangle);
        continue;
      }
      for (let x = x0; x <= x1; x++) {
        for (let z = z0; z <= z1; z++) {
          const id = key(x, z);
          if (!cells.has(id)) cells.set(id, []);
          cells.get(id).push(triangle);
        }
      }
    }
  });
  surface = (point, ground) => {
    let highest = ground - 2.55, mesh;
    for (const group of [cells.get(key(cell(point.x), cell(point.z))) ?? [], broad]) {
      for (const t of group) {
        const x = point.x - t.x, z = point.z - t.z;
        const u = (x * t.cz - z * t.cx) * t.inverse;
        const v = (t.bx * z - t.bz * x) * t.inverse;
        if (u < -1e-8 || v < -1e-8 || u + v > 1 + 1e-8) continue;
        const y = t.y + t.by * u + t.cy * v;
        if (y > highest && y <= ground + .45) {
          highest = y;
          mesh = t.mesh;
        }
      }
    }
    return mesh && { point: new Vector3(point.x, highest, point.z), mesh };
  };
  surfaces.set(street, surface);
  return surface;
}

export function soleSupportHeight(shoe, rotation, rootY, sample) {
  const foot = shoe.foot;
  const ankle = foot.getWorldPosition(new Vector3());
  const delta = rotation?.clone().multiply(foot.getWorldQuaternion(new Quaternion()).invert());
  const candidate = new Vector3();
  const vertices = shoe.points.map(point => {
    candidate.copy(point).applyMatrix4(foot.matrixWorld);
    if (delta) candidate.sub(ankle).applyQuaternion(delta).add(ankle);
    return candidate.clone();
  });
  const lowest = Math.min(...vertices.map(point => point.y));
  // Test the contacting edge on both sides of the shoe, so one vertex over a grout joint
  // cannot cause the whole sole to sink below an adjacent tile.
  const low = vertices.filter(point => point.y <= lowest + .008);
  const keys = new Set();
  let support = -Infinity;
  for (const point of low) {
    const key = `${Math.round(point.x * 500)}:${Math.round(point.z * 500)}`;
    if (keys.has(key)) continue;
    keys.add(key);
    const hit = sample(point, rootY);
    if (hit) support = Math.max(support, hit.point.y - (point.y - lowest));
  }
  return Number.isFinite(support) ? support - rootY : 0;
}
