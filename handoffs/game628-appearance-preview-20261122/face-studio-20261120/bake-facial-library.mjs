import {
  CatmullRomCurve3, ExtrudeGeometry, IcosahedronGeometry, Shape, SphereGeometry,
  TubeGeometry, Vector3,
} from 'three';

const oval = () => new SphereGeometry(1, 10, 6).toNonIndexed();
const lowPoly = () => new IcosahedronGeometry(1, 0);
const plate = points => {
  const profile = new Shape();
  profile.moveTo(...points[0]);
  for (const point of points.slice(1)) profile.lineTo(...point);
  profile.closePath();
  return new ExtrudeGeometry(profile, { depth: .6, bevelEnabled: true, bevelThickness: .1, bevelSize: .09, bevelSegments: 1, steps: 1 });
};
const stroke = (points, thickness = .15) => new TubeGeometry(
  new CatmullRomCurve3(points.map(([x, y]) => new Vector3(x, y, .15))),
  8, thickness, 5, false,
).toNonIndexed();

const eye = {
  oval: oval(),
  almond: plate([[-.96, 0],[-.63,.52],[-.2,.85],[.35,.77],[.72,.44],[.96, .05],[.52,-.53],[.04,-.80],[-.54,-.58]]),
  drop: plate([[-.92,-.24],[-.74,.38],[-.23,.86],[.25,.83],[.69,.44],[.90,-.22],[.54,-.68],[.06,-.85],[-.56,-.72]]),
  half: plate([[-.92,.35],[-.30,.48],[.31,.44],[.94,.29],[.75,-.32],[.46,-.65],[-.11,-.78],[-.65,-.56],[-.88,-.23]]),
  wedge: plate([[-.94,-.26],[-.57,.23],[.17,.39],[.95,.69],[.75,-.14],[.26,-.55],[-.29,-.61]]),
  square: plate([[-.85,-.52],[-.90,.48],[-.57,.83],[.59,.86],[.88,.55],[.85,-.58],[.48,-.83],[-.56,-.84]]),
  diamond: plate([[-.92,.03],[-.22,.86],[.21,.89],[.89,.02],[.17,-.88],[-.23,-.88]]),
  up: stroke([[-.85,-.56],[-.48,.18],[0,.57],[.43,.19],[.85,-.53]],.20),
  down: stroke([[-.87,.55],[-.41,-.13],[0,-.61],[.47,-.13],[.86,.50]],.19),
  line: stroke([[-.85,-.12],[-.39,.06],[.31,.08],[.85,-.08]],.20),
};
const brow = {
  taper: plate([[-.9,-.61],[-.89,.51],[-.34,.62],[.23,.42],[.93,.08],[.46,-.43],[-.27,-.52]]),
  arc: stroke([[-.88,-.38],[-.52,.20],[-.06,.58],[.48,.29],[.88,-.34]],.25),
  bar: plate([[-.85,-.52],[-.91,.39],[-.58,.67],[.71,.60],[.91,.34],[.77,-.50]]),
  arch: plate([[-.93,-.38],[-.42,.12],[.04,.75],[.45,.47],[.94,-.33],[.50,-.42],[.03,.22],[-.34,-.18],[-.67,-.61]]),
  dot: oval(),
  wave: stroke([[-.87,-.35],[-.61,.28],[-.19,.47],[.26,.19],[.6,.27],[.88,.51]],.21),
};
const nose = {
  oval: oval(),
  snub: lowPoly().scale(1, .81, 1).rotateX(-.38),
  peak: lowPoly().rotateX(.45).scale(.88, 1, 1.16),
  bridge: lowPoly().rotateX(-.23).scale(.86, 1.08, .92),
  button: oval().scale(1, .94, 1.13),
  drop: oval().rotateX(.40).scale(.86, 1.09, 1),
};
const mouth = {
  smile: stroke([[-.87,.54],[-.57,-.11],[0,-.52],[.57,-.12],[.87,.51]],.22),
  tilt: stroke([[-.91,-.22],[-.43,-.07],[.14,-.20],[.56,-.06],[.88,.55]],.21),
  'open-smile': plate([[-.93,.54],[-.45,.28],[.10,.28],[.62,.41],[.91,.63],[.79,-.01],[.50,-.59],[.11,-.79],[-.42,-.68],[-.75,-.19]]),
  oval: oval().scale(.88,.86,.38),
  frown: stroke([[-.9,-.50],[-.48,.17],[0,.52],[.50,.13],[.87,-.51]],.21),
  line: stroke([[-.87,-.06],[-.39,.09],[.39,.09],[.87,-.04]],.25),
  wave: stroke([[-.91,.08],[-.53,-.20],[-.07,.38],[.36,.26],[.87,-.47]],.22),
  lip: plate([[-.95,0],[-.50,.35],[-.17,.64],[.06,.36],[.31,.58],[.76,.22],[.95,-.1],[.58,-.50],[.14,-.64],[-.43,-.45]]),
};
const detail = {
  teeth: plate([[-.84,.12],[-.40,-.22],[.36,-.22],[.8,.12],[.69,.48],[-.7,.44]]),
  tongue: oval().scale(.8,.54,.4),
};

// Low-poly forms use the existing resident palette. Parts share meshes within each loaded avatar.
export const facialMeshes = [
  ['eyes', eye, 6, true], ['brows', brow, 7, true], ['nose', nose, 3, false],
  ['mouth', mouth, 6, false], ['detail', detail, 1, false],
].flatMap(([part, shapes, material, pair]) => Object.entries(shapes).map(([shape, geometry]) => ({
  name: `look-feature-${part}-${shape}`, geometry, material: shape === 'tongue' ? 5 : material,
  instances: pair ? ['left', 'right'] : ['center'],
})));
