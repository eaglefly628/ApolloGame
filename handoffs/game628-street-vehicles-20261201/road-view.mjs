import { Vector3 } from 'three';
import road from './road.json';

const lastFrame = new WeakMap();
const zoomStates = new WeakMap();
export function bicycleCamera(world, mounted, playerZ) {
  const key = world.root ?? world;
  const now = performance.now();
  const target = mounted ? 1 : 0;
  const previous = zoomStates.get(key) ?? {blend:0,time:now};
  const elapsed = Math.min(.1, Math.max(0,(now-previous.time)/1000));
  let blend = target + (previous.blend-target)*Math.exp(-elapsed/.19);
  if (Math.abs(blend-target) < .001) blend = target;
  zoomStates.set(key,{blend,time:now});
  const walkZ = Math.max(2.9, Math.min(7.2,playerZ));
  return {blend, distance:17.4+(road.camera.distance-17.4)*blend,
    y:.98+(road.camera.targetY-.98)*blend,
    z: walkZ+(road.camera.targetZ-walkZ)*blend};
}

export function streetHeight(z) {
  const fraction = Math.max(0, Math.min(1, (z - 4.41) / (road.curb - 4.41)));
  return road.surfaceY * fraction;
}

function projectedBox(cam, x, y, z, length, height, width) {
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
  for (const dx of [-length/2,length/2]) for (const dy of [0,height]) for (const dz of [-width/2,width/2]) {
    const p = new Vector3(x+dx,y+dy,z+dz).project(cam);
    left = Math.min(left,p.x); right = Math.max(right,p.x);
    bottom = Math.min(bottom,p.y); top = Math.max(top,p.y);
  }
  return {left,right,bottom,top, fits:left >= -1 && right <= 1 && bottom >= -1 && top <= 1};
}

export function measureRoadView(world, cam, bike, zoom) {
  if (!bike) return;
  cam.updateMatrixWorld(true);
  const { centerX, centerZ, length, height, width } = road.bus;
  lastFrame.set(world.root ?? world, {
    zoom,
    bus: projectedBox(cam,centerX,road.surfaceY,centerZ,length,height,width),
    bike: projectedBox(cam,bike.position.x,road.surfaceY,bike.position.z,1.68,1.6,1.68),
  });
}

export function roadFrame(world) { return lastFrame.get(world.root ?? world); }
