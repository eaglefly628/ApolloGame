const ROOT_RESPONSE_MS = 38;
const CAMERA_OFFSET_RESPONSE_MS = 115;
const TELEPORT_METERS = 0.25;
const CAMERA_CUT_METERS = 1.25;
const SETTLED_METERS = 0.0005;

function approach(current, target, elapsed, response) {
  const next = target + (current - target) * Math.exp(-elapsed / response);
  return Math.abs(next - target) < SETTLED_METERS ? target : next;
}

export function bindGroundPresentation(renderer, canInterpolate, now = () => performance.now()) {
  let frame;
  let cameraOffset;

  renderer.g628PresentGroundPose = (entity, pose) => {
    if (entity !== 'player') return pose;
    if (Math.abs(pose.y) > 0.05 || !canInterpolate()) {
      frame = cameraOffset = undefined;
      return pose;
    }

    const time = now();
    const gap = frame ? time - frame.time : Infinity;
    const cut = gap > 120 || Math.hypot(pose.x - frame.rawX, pose.z - frame.rawZ) > TELEPORT_METERS;
    if (cut) cameraOffset = undefined;

    const x = cut ? pose.x : approach(frame.x, pose.x, gap, ROOT_RESPONSE_MS);
    const z = cut ? pose.z : approach(frame.z, pose.z, gap, ROOT_RESPONSE_MS);
    frame = {time, gap, x, z, rawX: pose.x, rawZ: pose.z};
    return x === pose.x && z === pose.z ? pose : {...pose, x, z};
  };

  renderer.g628PresentGroundPivot = (pivot, orbit) => {
    if (!frame || !orbit || !canInterpolate()) {
      cameraOffset = undefined;
      return pivot;
    }

    const targetX = pivot.x - frame.rawX;
    const targetZ = pivot.z - frame.rawZ;
    if (!cameraOffset ||
        Math.hypot(targetX - cameraOffset.x, targetZ - cameraOffset.z) > CAMERA_CUT_METERS) {
      cameraOffset = {x: targetX, z: targetZ};
    } else {
      cameraOffset.x = approach(cameraOffset.x, targetX, frame.gap, CAMERA_OFFSET_RESPONSE_MS);
      cameraOffset.z = approach(cameraOffset.z, targetZ, frame.gap, CAMERA_OFFSET_RESPONSE_MS);
    }
    return {...pivot, x: frame.x + cameraOffset.x, z: frame.z + cameraOffset.z};
  };
}
