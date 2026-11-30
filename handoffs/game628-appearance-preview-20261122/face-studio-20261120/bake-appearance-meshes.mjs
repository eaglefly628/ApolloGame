import { BoxGeometry, CapsuleGeometry, ExtrudeGeometry, Path, Shape, SphereGeometry, TorusGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { facialMeshes } from './bake-facial-library.mjs';
import { additionalAccessories } from './bake-accessories.mjs';

function framedRim() {
  const contour = (path, x, y, radius) => {
    path.moveTo(-x + radius, -y);
    path.lineTo(x - radius, -y);
    path.quadraticCurveTo(x, -y, x, -y + radius);
    path.lineTo(x, y - radius);
    path.quadraticCurveTo(x, y, x - radius, y);
    path.lineTo(-x + radius, y);
    path.quadraticCurveTo(-x, y, -x, y - radius);
    path.lineTo(-x, -y + radius);
    path.quadraticCurveTo(-x, -y, -x + radius, -y);
    return path;
  };
  const outline = contour(new Shape(), 8, 5.9, 2.3);
  outline.holes.push(contour(new Path(), 6.6, 4.5, 1.4));
  return new ExtrudeGeometry(outline, { depth: 1.1, bevelEnabled: false, curveSegments: 3 });
}

function glasses(square) {
  const sides = [-1, 1].flatMap(side => {
    const ring = square ? framedRim() : new TorusGeometry(7, .82, 5, 20).scale(1.11, .86, 1).toNonIndexed();
    return [
      ring.translate(side * 10.4, 6.2, 27.8),
      new BoxGeometry(2.1, 1.35, 13).toNonIndexed().rotateY(side * -.34).translate(side * 20, 6.2, 21.2),
    ];
  });
  return mergeGeometries([...sides, new BoxGeometry(6.6, 1.2, 1.5).toNonIndexed().translate(0, 8.2, 28)]);
}

const meshes = [
  ['look-glasses-round', glasses(false), 6],
  ['look-glasses-square', glasses(true), 6],
  ['look-moustache', mergeGeometries([-1, 1].map(side =>
    new SphereGeometry(1, 10, 6).toNonIndexed().scale(5.6, 1.75, 1.7)
      .rotateZ(-side * .26).translate(side * 4.6, -5.05, 26.7))), 7],
  ['look-beard', new CapsuleGeometry(1, 1, 4, 8).toNonIndexed().scale(4.5, 3.1, 1.65)
    .rotateX(.25).translate(0, -15.15, 22.9), 7],
];
const buffers = [];
let byteOffset = 0;
const entries = [
  ...[...meshes, ...additionalAccessories].map(([name, geometry, material]) => ({ name, geometry, material, instances: [] })),
  ...facialMeshes,
].map(({name, geometry, material, instances}) => {
  const attributes = ['position', 'normal'].map(key => {
    const array = geometry.getAttribute(key).array;
    const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    const view = { byteOffset, byteLength: bytes.byteLength, target: 34962 };
    byteOffset += bytes.byteLength;
    buffers.push(bytes);
    const accessor = { componentType: 5126, count: array.length / 3, type: 'VEC3' };
    if (key === 'position') {
      geometry.computeBoundingBox();
      accessor.min = geometry.boundingBox.min.toArray();
      accessor.max = geometry.boundingBox.max.toArray();
    }
    return { view, accessor };
  });
  geometry.dispose();
  return { name, attributes, material, instances };
});
const bytes = Buffer.concat(buffers);

function components(model, binary, index) {
  const accessor = model.accessors[index];
  const view = model.bufferViews[accessor.bufferView];
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const stride = view.byteStride ?? 12;
  return Array.from({ length: accessor.count }, (_, i) =>
    [0, 4, 8].map(offset => binary.readFloatLE(start + i * stride + offset)));
}

function headMorphs(model, binary, primitive, profiles, append) {
  const positions = components(model, binary, primitive.attributes.POSITION);
  const normals = components(model, binary, primitive.attributes.NORMAL);
  const { min, max } = model.accessors[primitive.attributes.POSITION];
  const height = max[1] - min[1];
  return profiles.slice(1).map(([jaw, cheek, temple, length]) => {
    const positionChanges = [];
    const normalChanges = [];
    for (const [index, [x, y]] of positions.entries()) {
      const level = (y - min[1]) / height;
      const lower = level < 0.55;
      const mix = lower ? level / 0.55 : (level - 0.55) / 0.45;
      const from = lower ? jaw : cheek;
      const to = lower ? cheek : temple;
      const width = from + (to - from) * mix;
      const slope = (to - from) / (height * (lower ? 0.55 : 0.45));
      const [nx, ny, nz] = normals[index];
      const dx = nx / width;
      const dy = (ny - dx * x * slope) / length;
      const magnitude = Math.hypot(dx, dy, nz) || 1;
      positionChanges.push(x * (width - 1), (y - max[1]) * (length - 1), 0);
      normalChanges.push(dx / magnitude - nx, dy / magnitude - ny, nz / magnitude - nz);
    }
    return {
      POSITION: append(positionChanges, true),
      NORMAL: append(normalChanges, false),
    };
  });
}

export function addAppearanceMeshes(model, headProfiles, rigBinary) {
  const head = model.nodes.find(node => node.name === 'Head');
  head.children = [...new Set([...head.children, ...model.nodes.flatMap((node, index) =>
    /^face-(eyes|brows|nose|mouth)-[0-2]$/.test(node.name) ? [index] : [],
  )])];
  const fringe = model.nodes.find(node => node.name === 'fringe-0');
  for (let index = 0; index < 10; index++) {
    head.children.push(model.nodes.push({
      ...fringe, name: `hair-extra-${index}`, scale: [.001, .001, .001],
    }) - 1);
  }

  const buffer = model.buffers.length;
  const modelBuffers = [bytes];
  let nextOffset = bytes.length;
  const append = (values, bounded) => {
    const data = Buffer.alloc(values.length * 4);
    values.forEach((value, index) => data.writeFloatLE(value, index * 4));
    const bufferView = model.bufferViews.push({ buffer, byteOffset: nextOffset, byteLength: data.length, target: 34962 }) - 1;
    nextOffset += data.length;
    modelBuffers.push(data);
    const accessor = { bufferView, componentType: 5126, count: values.length / 3, type: 'VEC3' };
    if (bounded) {
      const axes = [0, 1, 2].map(axis => values.filter((_, index) => index % 3 === axis));
      accessor.min = axes.map(values => Math.min(...values));
      accessor.max = axes.map(values => Math.max(...values));
    }
    return model.accessors.push(accessor) - 1;
  };
  const headMesh = model.meshes[model.nodes.find(node => node.name === 'head').mesh];
  headMesh.weights = headProfiles.slice(1).map(() => 0);
  for (const primitive of headMesh.primitives) primitive.targets = headMorphs(model, rigBinary, primitive, headProfiles, append);

  model.buffers.push({ byteLength: nextOffset, uri: 'data:application/octet-stream;base64,' + Buffer.concat(modelBuffers).toString('base64') });
  for (const { name, attributes, material, instances } of entries) {
    const mesh = model.meshes.length;
    const accessors = attributes.map(({view, accessor}) => {
      const bufferView = model.bufferViews.length;
      model.bufferViews.push({ buffer, ...view });
      return model.accessors.push({ bufferView, ...accessor }) - 1;
    });
    model.meshes.push({ name, primitives: [{ material, attributes: { POSITION: accessors[0], NORMAL: accessors[1] } }] });
    for (const suffix of instances.length ? instances : ['']) {
      const nodeName = suffix ? `${name}-${suffix}` : name;
      head.children.push(model.nodes.push({ name: nodeName, mesh, ...(suffix ? {scale:[.001,.001,.001]} : {}) }) - 1);
    }
  }
}
