import { Box3, Quaternion, Vector3 } from 'three';
import { solveTwoBone } from '../game628-cat-turn-20261121/apollo-two-bone.mjs';
import profile from './profile.json';

const UP = new Vector3(0, 1, 0);
const LOCAL_X = new Vector3(1, 0, 0);
const LOCAL_Z = new Vector3(0, 0, 1);
const point = object => object.getWorldPosition(new Vector3());
const rotation = object => object.getWorldQuaternion(new Quaternion());
const clamp = value => Math.max(0, Math.min(1, value));
const blend = value => clamp(value) ** 2 * (3 - 2 * clamp(value));
const horizontal = v => v.setY(0);
const box = new Box3();

function localVertexPositions(sole, foot) {
  const attribute = sole.geometry.getAttribute('position');
  const scale = foot.getWorldScale(new Vector3());
  return Array.from({ length: attribute.count }, (_, i) => {
    const p = sole.localToWorld(new Vector3().fromBufferAttribute(attribute, i));
    return foot.worldToLocal(p).multiply(scale);
  });
}

function bindLeg(model, side, inverseYaw) {
  const foot = model.getObjectByName(side + 'Foot');
  const sole = model.getObjectByName(side + '-sole');
  const lower = foot?.parent;
  const upper = lower?.parent;
  if (!sole?.isMesh || !upper || upper.name !== side + 'UpperLeg') throw new Error('Unexpected traveler shoe binding: ' + side);
  const vertices = localVertexPositions(sole, foot);
  const ankle = point(foot);
  const neutral = inverseYaw.clone().multiply(rotation(foot));
  const inHeading = p => p.clone().applyQuaternion(neutral);
  const localSole = vertices.map(inHeading);
  const frontZ = Math.max(...localSole.map(p => p.z));
  const rearZ = Math.min(...localSole.map(p => p.z));
  const centerX = (Math.min(...localSole.map(p => p.x)) + Math.max(...localSole.map(p => p.x))) / 2;
  const baseY = Math.min(...localSole.map(p => p.y));
  const inverseNeutral = neutral.clone().invert();
  const front = new Vector3(centerX, baseY, frontZ - .013).applyQuaternion(inverseNeutral);
  const heel = new Vector3(centerX, baseY, rearZ + .018).applyQuaternion(inverseNeutral);
  const initial = ankle.clone().add(front.clone().applyQuaternion(rotation(foot))).setY(profile.plantY);
  const rest = initial.clone().sub(point(model)).applyQuaternion(inverseYaw);
  const length = point(upper).distanceTo(point(lower)) + point(lower).distanceTo(ankle);
  return { side, foot, sole, lower, upper, vertices, neutral, front, heel, rest, length,
    plant: { point: initial, yaw: inverseYaw.clone().invert() }, window: 0, roll: 0 };
}

function setWorldRotation(node, q) {
  node.quaternion.copy(rotation(node.parent).invert().multiply(q));
  node.updateWorldMatrix(false, true);
}

function rotateToward(node, next, desired) {
  const p = point(node);
  const turn = new Quaternion().setFromUnitVectors(point(next).sub(p).normalize(), desired.clone().sub(p).normalize());
  setWorldRotation(node, turn.multiply(rotation(node)));
}

function applyLeg(leg, target, forward) {
  const upper = point(leg.upper), lower = point(leg.lower), foot = point(leg.foot);
  const pole = upper.clone().add(forward).addScaledVector(lower.clone().sub(upper), .12);
  const result = solveTwoBone(upper, lower, foot, target.ankle, pole);
  if (!result) return;
  rotateToward(leg.upper, leg.lower, result.mid);
  rotateToward(leg.lower, leg.foot, result.end);
  setWorldRotation(leg.foot, target.rotation);
}

function kneeAngle(leg) {
  const knee = point(leg.lower);
  return point(leg.upper).sub(knee).angleTo(point(leg.foot).sub(knee));
}

function constrainSwing(leg, target, prior, support, relativeYaw, dt) {
  const hip = point(leg.upper), middle = point(leg.lower), old = point(leg.foot);
  const a = middle.distanceTo(hip), b = old.distanceTo(middle);
  const threshold = dt * profile.swingKneeRadPerS;
  const bendAt = ankle => Math.acos(fit((a * a + b * b - ankle.distanceToSquared(hip)) / (2 * a * b), 1));
  const original = target.ankle.clone();
  if (Math.abs(bendAt(original) - prior.bend) <= threshold) return new Vector3();
  const offset = leg.front.clone().applyQuaternion(target.rotation);
  const lateral = LOCAL_X.clone().applyQuaternion(relativeYaw).multiplyScalar(leg.side === 'Left' ? 1 : -1);

  // Search back toward the last presented swing position. The planted shoe stays untouched.
  const reference = prior.ankle.clone().setY(original.y);
  let best = original;
  let error = Math.abs(bendAt(original) - prior.bend);
  for (let i = 1; i <= 16; i++) {
    const solution = original.clone().lerp(reference, i / 16);
    const separation = solution.clone().add(offset).sub(support).dot(lateral);
    solution.addScaledVector(lateral, Math.max(0, profile.swingSeparationM * .70 - separation));
    const difference = Math.abs(bendAt(solution) - prior.bend);
    if (difference < error) { best = solution; error = difference; }
    if (difference <= threshold) break;
  }
  target.ankle.copy(best);
  return best.clone().sub(original);
}

function footTarget(leg, anchor, roll, rise) {
  const tilt = new Quaternion().setFromAxisAngle(LOCAL_X.clone().applyQuaternion(anchor.yaw), roll);
  const q = tilt.multiply(anchor.yaw).multiply(leg.neutral);
  const localFront = leg.front.clone().applyQuaternion(q);
  const low = Math.min(...leg.vertices.map(v => v.clone().applyQuaternion(q).y));
  const ankle = anchor.point.clone().sub(localFront).setY(profile.plantY + rise - low);
  return { ankle, rotation: q };
}

const yawOf = direction => new Quaternion().setFromAxisAngle(UP, Math.atan2(direction.x, direction.z));
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const yawAngle = q => {
  const forward = LOCAL_Z.clone().applyQuaternion(q);
  return Math.atan2(forward.x, forward.z);
};
const fit = (n, limit) => Math.max(-limit, Math.min(limit, n));

const quaternionAt = angle => new Quaternion().setFromAxisAngle(UP, angle);

function lanePlacement(from, to, support, startYaw, endYaw, actualYaw, progress, side) {
  const local = (point, yaw) => horizontal(point.clone().sub(support)).applyQuaternion(quaternionAt(-yaw));
  const fromOffset = local(from, startYaw);
  const offset = fromOffset.clone().lerp(local(to, endYaw), progress);
  const sign = side === 0 ? 1 : -1;
  // Start at the captured shoe center and open up to the configured lane without a takeoff snap.
  const originalWidth = Math.min(profile.swingSeparationM, sign * fromOffset.x);
  const minimumWidth = originalWidth + (profile.swingSeparationM - originalWidth) * progress;
  offset.x = sign * Math.max(minimumWidth, sign * offset.x);
  return offset.applyQuaternion(quaternionAt(actualYaw)).add(support).setY(profile.plantY);
}

export class PlayerFeet {
  constructor(model) {
    this.model = model;
    this.hips = model.getObjectByName('Hips');
    this.lastRoot = point(model);
    this.heading = LOCAL_Z.clone().applyQuaternion(rotation(model)).setY(0).normalize();
    const inverseYaw = yawOf(this.heading).invert();
    this.legs = ['Left', 'Right'].map(side => bindLeg(model, side, inverseYaw));
    this.nodes = [this.hips, ...this.legs.flatMap(leg => [leg.upper, leg.lower, leg.foot])];
    this.original = this.nodes.map(() => ({ p: new Vector3(), q: new Quaternion() }));
    this.pending = 0;
    this.quiet = 0;
    this.serial = 1;
    this.next = 0;
    this.status = 'idle';
    this.swing = undefined;
    this.projected = false;
    this.rebind = false;
    this.bodyYaw = yawAngle(rotation(model));
    this.turnSign = 1;
    this.lastSwing = undefined;
    this.lastPose = this.legs.map(leg => ({ ankle: point(leg.foot), bend: kneeAngle(leg) }));
    this.previousHip = point(this.hips);
    this.neutralHipY = this.previousHip.y;
  }

  restore() {
    if (!this.projected) return;
    for (const [i, node] of this.nodes.entries()) {
      node.position.copy(this.original[i].p);
      node.quaternion.copy(this.original[i].q);
    }
    this.projected = false;
  }

  placement(root, side, lead, endYaw) {
    const yaw = quaternionAt(endYaw);
    const stance = this.legs[1 - side].plant.point;
    const goal = this.legs[side].rest.clone().applyQuaternion(yaw).addScaledVector(this.heading, lead).add(root).setY(profile.plantY);
    const outward = LOCAL_X.clone().applyQuaternion(yaw).multiplyScalar(side === 0 ? 1 : -1);
    const offset = horizontal(goal.clone().sub(stance));
    const width = offset.dot(outward);
    goal.addScaledVector(outward, Math.max(0, profile.swingSeparationM - width));
    return { point: goal, yaw };
  }

  stepYaw() {
    const wanted = yawAngle(yawOf(this.heading));
    let difference = wrap(wanted - this.bodyYaw);
    if (Math.abs(difference) > Math.PI - .12) difference = this.turnSign * Math.abs(difference);
    if (Math.abs(difference) > .3) this.turnSign = Math.sign(difference);
    return this.bodyYaw + fit(difference, profile.turnAngleRad);
  }

  start(root, first, turning) {
    let i = this.next;
    const length = turning ? profile.turnStepDistanceM : first ? profile.firstStepDistanceM : profile.stepDistanceM;
    const lead = turning ? length : length + profile.leadM;
    const endYaw = this.stepYaw();
    if (turning && first) {
      const travel = this.legs.map((leg, side) =>
        leg.plant.point.distanceToSquared(this.placement(root, side, lead, endYaw).point));
      i = travel[0] < travel[1] ? 0 : 1;
    }
    this.swing = { i, from: this.legs[i].plant, to: this.placement(root, i, lead, endYaw),
      length, moved: 0, owed: 0, phase: 0, turning, fromRise: 0, startYaw: this.bodyYaw, endYaw };
    this.pending = 0;
    this.status = turning ? 'pivot' : first ? 'start' : 'walk';
  }

  land(anchor, end) {
    const { i } = this.swing;
    this.legs[i].plant = anchor;
    this.legs[i].window = this.serial++;
    this.next = 1 - i;
    this.swing = undefined;
    this.lastSwing = undefined;
    this.pending = 0;
    this.status = end;
  }

  stride(root, delta, dt, originallyWalking) {
    const distance = delta.length();
    const moving = distance > 0.00015 && (originallyWalking || this.status !== 'idle');
    const direction = moving ? delta.clone().normalize() : this.heading;
    const change = moving ? direction.dot(this.heading) : 1;
    if (moving) {
      this.quiet = 0;
      this.heading.copy(direction);
    } else this.quiet += dt;
    if (distance > profile.maxRootDeltaM) return false;

    if (moving && !this.swing) {
      this.pending += distance;
      if (this.status === 'walk' || this.pending >= profile.startDistanceM) {
        const turn = Math.abs(wrap(yawAngle(yawOf(direction)) - this.bodyYaw)) > 1.02;
        this.start(root, this.status === 'idle', turn);
      }
    }
    const step = this.swing;
    if (step && moving) {
      if (step.settle || (change < .6 && !step.turning)) {
        // Start the compact turn from the last actual swing target and leave the opposite plant intact.
        const source = this.lastSwing;
        if (source) {
          step.from = source.anchor;
          step.fromRise = source.rise;
          step.length = profile.turnStepDistanceM;
          step.moved = 0;
          step.owed = 0;
            step.startYaw = this.bodyYaw;
          step.endYaw = this.stepYaw();
          step.to = this.placement(root, step.i, step.length, step.endYaw);
        }
        step.turning = true;
        step.settle = undefined;
        this.status = 'pivot';
      }
      step.owed += distance;
      // Preserve accepted distance while damping catch-up ticks that would jump the swing phase.
      const advanced = Math.min(step.owed, dt * profile.maxSwingClockMps);
      step.moved += advanced;
      step.owed -= advanced;
      step.phase = clamp(step.moved / step.length);
      if (step.phase < .96) {
        const remaining = Math.max(0, step.length - step.moved);
        const desired = this.placement(root, step.i, remaining + (step.turning ? 0 : profile.leadM), step.endYaw);
        const change = desired.point.clone().sub(step.to.point);
        const maxAdjust = distance * 2.0;
        step.to.point.add(change.clampLength(0, maxAdjust));
        step.to.yaw.rotateTowards(desired.yaw, dt * 6);
      }
      if (step.phase === 1) step.landAs = 'walk';
    } else if (step && this.quiet >= profile.stopGraceS) {
      if (!step.settle) {
        if (this.lastSwing) {
          step.from = this.lastSwing.anchor;
          step.fromRise = this.lastSwing.rise;
        }
        step.startYaw = this.bodyYaw;
        step.endYaw = this.bodyYaw;
        step.to = this.placement(root, step.i, 0, step.endYaw);
        step.phase = 0;
        step.settle = { elapsed: 0 };
      }
      this.status = 'settle';
      step.settle.elapsed += dt;
      step.phase = clamp(step.settle.elapsed / profile.settleS);
      if (step.phase === 1) step.landAs = 'idle';
    } else if (!step && this.quiet >= profile.stopGraceS) {
      this.status = 'idle';
      this.pending = 0;
    }
    return true;
  }

  update(clip, dt, observe = false) {
    this.model.updateWorldMatrix(true, true);
    const root = point(this.model);
    const delta = horizontal(root.clone().sub(this.lastRoot));
    this.lastRoot.copy(root);
    if (clip !== 'idle' && clip !== 'walk') {
      this.rebind = true;
      return;
    }
    if (this.rebind || !this.stride(root, delta, dt, clip === 'walk')) {
      Object.assign(this, new PlayerFeet(this.model));
      this.rebind = false;
    }
    for (const [i, node] of this.nodes.entries()) {
      this.original[i].p.copy(node.position);
      this.original[i].q.copy(node.quaternion);
    }
    const step = this.swing;
    if (step) {
      const desiredYaw = step.startYaw + wrap(step.endYaw - step.startYaw) * blend(step.phase);
      this.bodyYaw = wrap(this.bodyYaw + fit(wrap(desiredYaw - this.bodyYaw), dt * profile.bodyTurnRate));
    }
    const reference = quaternionAt(this.bodyYaw);
    this.model.quaternion.copy(rotation(this.model.parent).invert().multiply(reference));
    this.model.updateWorldMatrix(false, true);

    const targets = this.legs.map((leg, i) => {
      if (step?.i !== i) {
        const compact = step?.turning || (step && Math.abs(wrap(step.endYaw - step.startYaw)) > .35);
        const roll = step ? (compact ? profile.turnRollRadians : profile.ankleRollRadians) *
          blend((step.phase - (compact ? .42 : .58)) / (compact ? .58 : .42)) :
          this.status === 'walk' && this.next === i ? leg.roll : 0;
        leg.roll += Math.max(-dt * 5, Math.min(dt * 5, roll - leg.roll));
        return footTarget(leg, leg.plant, leg.roll, 0);
      }
      const horizontalBlend = blend(step.phase);
      const plant = this.legs[1 - i].plant.point;
      const anchor = {
        point: lanePlacement(step.from.point, step.to.point, plant, step.startYaw, step.endYaw, this.bodyYaw, horizontalBlend, i),
        yaw: step.from.yaw.clone().slerp(reference, horizontalBlend),
      };
      const remainingRise = (1 - horizontalBlend) * step.fromRise;
      const clearance = step.settle && step.fromRise > .015 ? 0 :
        step.settle || step.turning ? profile.turnLiftM : profile.liftM;
      const rise = remainingRise + clearance * Math.sin(Math.PI * step.phase) ** 2;
      this.lastSwing = { anchor, rise };
      leg.roll = Math.max(0, leg.roll - dt * 4);
      return footTarget(leg, anchor, leg.roll, rise);
    });
    const activeSwing = this.swing;

    // Balance toward the midpoint between the two targets before testing reach.
    const hips = point(this.hips);
    const anchorMidpoint = targets[0].ankle.clone().lerp(targets[1].ankle, .5);
    const shift = horizontal(anchorMidpoint.sub(hips)).multiplyScalar(.48).clampLength(0, .18);
    const desiredHip = hips.clone().add(shift);
    const inMotion = this.status !== 'idle' || this.pending > 0;
    const nominalY = this.neutralHipY - (inMotion ? .061 : .018);
    desiredHip.y = this.previousHip.y + Math.max(-dt * .53, Math.min(dt * .17, nominalY - this.previousHip.y));
    const hipTarget = this.previousHip.clone().add(desiredHip.sub(this.previousHip).clampLength(0, dt * 1.65));
    this.hips.position.copy(this.hips.parent.worldToLocal(hipTarget.clone()));
    this.hips.updateWorldMatrix(false, true);
    const shiftBudget = dt * .72;
    const reachShift = new Vector3();
    for (const i of activeSwing ? [1 - activeSwing.i, activeSwing.i] : [0, 1]) {
      const leg = this.legs[i], hip = point(leg.upper), ankle = targets[i].ankle;
      const reach = leg.length - profile.kneeMarginM;
      const planar = horizontal(ankle.clone().sub(hip).sub(reachShift));
      const limit = Math.sqrt(Math.max(0, reach ** 2 - (hip.y - ankle.y) ** 2));
      const excess = Math.max(0, planar.length() - limit);
      if (excess) reachShift.add(planar.normalize().multiplyScalar(excess)).clampLength(0, shiftBudget);
    }
    if (reachShift.lengthSq()) {
      hipTarget.add(reachShift);
      this.hips.position.copy(this.hips.parent.worldToLocal(hipTarget.clone()));
      this.hips.updateWorldMatrix(false, true);
    }
    let drop = 0;
    for (const [i, leg] of this.legs.entries()) {
      const hip = point(leg.upper), ankle = targets[i].ankle;
      const reach = leg.length - profile.kneeMarginM;
      const planarSq = (hip.x - ankle.x) ** 2 + (hip.z - ankle.z) ** 2;
      drop = Math.max(drop, hip.y - ankle.y - Math.sqrt(Math.max(0, reach ** 2 - planarSq)));
    }
    if (drop) {
      hipTarget.y -= drop;
      this.hips.position.copy(this.hips.parent.worldToLocal(hipTarget.clone()));
      this.hips.updateWorldMatrix(false, true);
    }
    this.previousHip.copy(hipTarget);
    if (activeSwing) {
      const i = activeSwing.i;
      const correction = constrainSwing(this.legs[i], targets[i], this.lastPose[i], this.legs[1 - i].plant.point, reference, dt);
      this.lastSwing.anchor.point.add(correction);
      if (activeSwing.landAs) this.land(this.lastSwing.anchor, activeSwing.landAs);
    }
    const axis = horizontal(targets[0].ankle.clone().sub(targets[1].ankle));
    const forward = LOCAL_Z.clone().applyQuaternion(rotation(this.model));
    for (const [i, leg] of this.legs.entries()) {
      applyLeg(leg, targets[i], forward);
      this.lastPose[i] = { ankle: point(leg.foot), bend: kneeAngle(leg) };
    }
    this.projected = true;
    if (observe) return {
      clip, dt, root: root.toArray(), acceptedM: delta.length(), status: this.status,
      bodyYaw: this.bodyYaw, targetLaneM: axis.dot(LOCAL_X.clone().applyQuaternion(new Quaternion().setFromAxisAngle(UP, this.bodyYaw))),
      swing: this.swing?.i ?? null, phase: this.swing?.phase ?? null, hip: point(this.hips).toArray(),
      shoes: this.legs.map((leg, i) => {
        const p = point(leg.foot), q = rotation(leg.foot);
        const knee = point(leg.lower);
        return { side: leg.side, supported: this.swing?.i !== i, window: leg.window, rollRad: leg.roll,
          sole: box.setFromObject(leg.sole, true).min.y, ankle: p.toArray(),
          front: leg.front.clone().applyQuaternion(q).add(p).toArray(),
          upper: point(leg.upper).toArray(),
          heel: leg.heel.clone().applyQuaternion(q).add(p).toArray(), knee: knee.toArray(),
          kneeBend: point(leg.upper).sub(knee).angleTo(p.clone().sub(knee)),
          goal: leg.plant.point.toArray(),
        };
      }),
    };
  }
}
