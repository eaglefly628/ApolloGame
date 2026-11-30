import { BoxGeometry, CatmullRomCurve3, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const oval = (width, height, count = 20) => Array.from({length: count}, (_, index) => {
  const theta = Math.PI * 2 * index / count;
  return [width * Math.cos(theta), height * Math.sin(theta)];
});
function tube(points, thickness, closed = false) {
  return new TubeGeometry(new CatmullRomCurve3(points.map(point => new Vector3(...point)), closed),
    Math.max(8, points.length * 2), thickness, 5, closed).toNonIndexed();
}
const solid = (sx, sy, sz, x, y, z) => new SphereGeometry(1, 10, 6).toNonIndexed().scale(sx, sy, sz).translate(x, y, z);
const beam = (width, height, depth, x, y, z) => new BoxGeometry(width,height,depth).toNonIndexed().translate(x,y,z);

function frames(path, radius, { centers = 10.1, y = 6.2, z = 29.5, bridge = 7.7, closed = true, accent } = {}) {
  return mergeGeometries([
    ...[-1, 1].flatMap(side => [
      tube(path.map(([x, dy]) => [side * (centers + x), y + dy, z - Math.max(0, x) * .08]), radius, closed),
      tube([[side * (centers + 8),y+.9,z-.4],[side * 22.5,y+.2,z-4.5],[side * 26.5,y-1,z-12]], radius * .78),
      ...(accent ? [tube(accent.map(([x, dy]) => [side * (centers + x), y + dy, z + .12]), radius * 1.12)] : []),
    ]),
    tube([[-3.3,bridge-.4,z], [0,bridge+.35,z+.55], [3.3,bridge-.4,z]], radius * .81),
  ]);
}

const hexagon = [[-8,-1],[-4.7,-5.1],[4.8,-5.1],[8.2,-1.4],[5.2,4.7],[-5.2,4.7]];
const catEye = [[-8,-.4],[-7,3.1],[-2,3.7],[3.6,4.3],[9.4,6.4],[8.5,1.2],[5.3,-4.1],[0,-5],[-5.8,-3.8]];
const halfRim = [[-8.1,-.65],[-6.1,3.9],[-1,4.8],[4.2,4.3],[8.25,3.1],[8.4,-.45]];
const workRim = [[-8.5,0],[-6.8,4.7],[-2.5,5.5],[5.4,5],[8.5,2.7],[8.4,-3.5],[5.9,-5.4],[-5.8,-5.6],[-8.1,-3.2]];

export const additionalAccessories = [
  ['look-glasses-oval', frames(oval(8.5, 4.6),.64), 6],
  ['look-glasses-cat', frames(catEye,.85), 6],
  ['look-glasses-half', frames(halfRim,.68,{closed:false}), 6],
  ['look-glasses-hex', frames(hexagon,.72), 6],
  ['look-glasses-brow', frames(oval(8.25,4.6),.57,{accent:[[-8,1],[-6.5,3.6],[-1.5,4.7],[3.4,4.5],[8,2.35]]}), 6],
  ['look-glasses-goggles', mergeGeometries([
    frames(workRim,1.26,{y:6.6,bridge:8.6,z:31}),
    beam(2.4,2.1,2.8,-20,7.4,28), beam(2.4,2.1,2.8,20,7.4,28),
  ]), 6],
  ['look-moustache-curled', mergeGeometries([-1,1].map(side => tube([
    [side*.6,-4.9,26.9],[side*4,-5.9,27.1],[side*7.4,-5.2,26.7],[side*10.5,-3.5,25.9],[side*11,-2.2,25.5],
  ],1.21))), 7],
  ['look-moustache-wide', mergeGeometries([-1,1].map(side => solid(6.6,1.68,1.48,side*5.65,-4.6,26.4))), 7],
  ['look-beard-jaw', mergeGeometries([-1,1].map(side => tube([
    [side*.3,-17.4,23.7],[side*6.2,-17.05,23.8],[side*12.6,-16,22.4],[side*18,-13.9,20.1],
  ],1.75))), 7],
  ['look-beard-full', mergeGeometries([
    solid(16,4.7,3.4,0,-15.4,21.9),
    ...[-1,1].map(side => tube([
      [side*9,-17.7,22.0],[side*17.8,-15.2,20.8],[side*22.3,-10.5,16.8],[side*25,-5.5,12.5],
    ],3.08)),
  ]), 7],
];
