import type { IWorld } from '../../../src/engine/core/types.js';
import type { Command } from '../../../src/net/commands.js';
import type { Bounds, CrowdAvoidance, FaceDir, Shape, Steering, Transform, Transform3D } from '../../../src/engine/protocol/components.js';

export const bicycleId = 'shop-bicycle';
const guideId = 'shop-bicycle-guide';
const bikes = new WeakMap<object, Bicycle>();
const halfPi = Math.PI / 2;
const maxSpeed = .055;
const approach = (value: number, target: number, step: number) =>
  value + Math.max(-step, Math.min(step, target - value));

export function bicycleFor(world: object) { return bikes.get(world); }

export function bindBicycle(world: IWorld) {
  if (!world.getComponent(bicycleId, 'Model3D')) return;
  const bike = new Bicycle(world);
  bikes.set(world, bike);
  return bike;
}

export class Bicycle {
  mounted = false;
  heading = -halfPi;
  steer = 0;
  distance = 0;
  actualSpeed = 0;
  poseErrors?: {feet: number[]; hands: number[]};
  turning = 0;
  result = 'parked';
  private speed = 0;
  private dismount = false;
  private flip = false;
  private lastVersion = -1;
  private player: Transform;
  private bike: Transform;
  private pose: Transform3D;
  private guide: Transform;
  private face: FaceDir;
  private shape: Shape;
  private parkingShape: Shape;
  private avoid?: CrowdAvoidance;
  private walkRadius: number;
  private avoidDefaults?: {radius: number; maxSpeed: number};

  constructor(private world: IWorld) {
    this.player = world.getComponent<Transform>('player', 'Transform')!;
    this.bike = world.getComponent<Transform>(bicycleId, 'Transform')!;
    this.pose = world.getComponent<Transform3D>(bicycleId, 'Transform3D')!;
    this.guide = world.getComponent<Transform>(guideId, 'Transform')!;
    this.face = world.getComponent<FaceDir>('player', 'FaceDir')!;
    this.shape = world.getComponent<Shape>('player', 'Shape')!;
    this.parkingShape = world.getComponent<Shape>(bicycleId, 'Shape')!;
    this.avoid = world.getComponent<CrowdAvoidance>('player', 'CrowdAvoidance');
    this.walkRadius = this.shape.radius!;
    if (this.avoid) this.avoidDefaults = {radius: this.avoid.radius, maxSpeed: this.avoid.maxSpeed};
  }

  private free(x: number, y: number, radius: number, ignorePeople = false) {
    const bounds = this.world.getComponent<Bounds>('player', 'Bounds')!;
    if (x < bounds.minX + radius || x > bounds.maxX - radius ||
        y < bounds.minY + radius || y > bounds.maxY - radius) return false;
    for (const [id] of this.world.query('Transform', 'Shape')) {
      if (id === 'player' || id === bicycleId) continue;
      const shape = this.world.getComponent<Shape>(id, 'Shape')!;
      if (ignorePeople && this.world.getComponent(id, 'CrowdAvoidance')) continue;
      if (!((shape.category ?? 1) & (this.shape.mask ?? 0xffff)) && (shape.category ?? 1) !== 4) continue;
      const other = this.world.getComponent<Transform>(id, 'Transform')!;
      const dx = Math.abs(x - other.x), dy = Math.abs(y - other.y);
      if (shape.kind === 'circle' && Math.hypot(dx, dy) < radius + (shape.radius ?? 0)) return false;
      if (shape.kind === 'box' && Math.hypot(Math.max(0, dx - (shape.width ?? 0) / 2),
        Math.max(0, dy - (shape.height ?? 0) / 2)) < radius) return false;
    }
    return true;
  }

  private bikeFree(x: number, y: number, heading: number) {
    return [-.59, .62].every(offset =>
      this.free(x + Math.sin(heading) * offset, y + Math.cos(heading) * offset, .24, true));
  }

  private mount() {
    if (Math.hypot(this.player.x - this.bike.x, this.player.y - this.bike.y) > 1.2) {
      this.result = 'too-far';
      return false;
    }
    if (!this.bikeFree(this.bike.x, this.bike.y, this.heading)) {
      this.result = 'bike-blocked';
      return false;
    }
    this.player.x = this.bike.x;
    this.player.y = this.bike.y;
    this.mounted = true;
    this.result = 'mounted';
    this.parkingShape.mask = 0;
    this.shape.radius = .39;
    if (this.avoid) Object.assign(this.avoid, {radius: .39, maxSpeed});
    this.world.addComponent('player', {type: 'Relation', kind: 'target', targetId: guideId});
    this.world.addComponent('player', {type: 'Steering', mode: 'seek', speed: 0, stopRange: 0});
    return true;
  }

  private leave() {
    for (const side of [1, -1]) {
      const x = this.bike.x + side * .78 * Math.cos(this.heading);
      const y = this.bike.y - side * .78 * Math.sin(this.heading);
      if (!this.free(x, y, this.walkRadius)) continue;
      this.mounted = false;
      this.result = 'dismounted';
      this.dismount = this.flip = false;
      this.turning = this.steer = this.actualSpeed = this.speed = 0;
      this.player.x = x;
      this.player.y = y;
      this.shape.radius = this.walkRadius;
      this.parkingShape.mask = 1;
      if (this.avoid && this.avoidDefaults) Object.assign(this.avoid, this.avoidDefaults);
      this.world.removeComponent('player', 'Steering');
      this.world.removeComponent('player', 'Relation');
      return;
    }
    this.dismount = false;
    this.result = 'exit-blocked';
  }

  commands(commands: Command[]) {
    this.afterTick();
    const actions = commands.flatMap(command => command.actions ?? []);
    const toggle = actions.some(action => action.key === 'bicycle.toggle');
    const turn = actions.some(action => action.key === 'bicycle.turn');
    if (this.mounted) {
      if (toggle) this.dismount = true;
    } else if (!toggle || !this.mount()) return commands;
    if (turn && !this.turning) this.flip = true;
    const drive = commands.find(command => command.playerId === 'p1' && (command.move.dx || command.move.dy))?.move;
    const braking = this.dismount || this.flip || this.turning > 0 || (drive?.dy ?? 0) > 0;
    const throttle = (drive?.dy ?? 0) < 0;
    const target = braking ? 0 : throttle ? maxSpeed : 0;
    this.speed = approach(this.speed, target, braking ? .0045 : throttle ? .0018 : .0013);
    if (this.speed < .002 && this.dismount) {
      this.leave();
      return [];
    }
    if (this.speed < .002 && this.flip) {
      this.flip = false;
      const fits = [1, 2, 3, 4, 5, 6].every(step =>
        this.bikeFree(this.player.x, this.player.y, this.heading + step * Math.PI / 6));
      this.turning = fits ? Math.PI : 0;
      this.result = fits ? 'turning' : 'turn-blocked';
    }
    if (this.turning > 0) {
      this.steer = approach(this.steer, 0, .045);
      const step = Math.min(this.turning, Math.PI / 38);
      this.heading += step;
      this.turning -= step;
      if (this.turning < 1e-8) {
        this.turning = 0;
        this.result = 'turned';
      }
    } else {
      const wanted = this.speed < .003 ? 0 : (drive?.dx ?? 0) * .32;
      this.steer = approach(this.steer, wanted, .045);
      const heading = this.heading + this.speed * Math.tan(this.steer) / 1.06;
      if (this.bikeFree(this.player.x, this.player.y, heading)) this.heading = heading;
      if (this.result === 'mounted') this.result = 'riding';
    }
    const dx = Math.sin(this.heading), dy = Math.cos(this.heading);
    const safe = this.bikeFree(this.player.x + dx * this.speed, this.player.y + dy * this.speed, this.heading);
    this.guide.x = this.player.x + dx * 2;
    this.guide.y = this.player.y + dy * 2;
    const steering = this.world.getComponent<Steering>('player', 'Steering')!;
    steering.speed = safe && !this.turning ? this.speed : 0;
    return []; // Only the steering capability supplies movement while mounted.
  }

  afterTick() {
    if (!this.mounted) return;
    const version = this.world.getVersion();
    if (this.lastVersion === version) return;
    this.lastVersion = version;
    this.actualSpeed = Math.hypot(this.player.x - this.bike.x, this.player.y - this.bike.y);
    this.distance += this.actualSpeed;
    this.bike.x = this.pose.x = this.player.x;
    this.bike.y = this.pose.z = this.player.y;
    this.pose.rotY = this.heading - halfPi;
    this.face.x = Math.sin(this.heading);
    this.face.y = Math.cos(this.heading);
  }

  snapshot() {
    return {mounted: this.mounted, x: this.bike.x, y: this.bike.y, heading: this.heading,
      speed: this.actualSpeed, distance: this.distance, steer: this.steer, result: this.result,
      poseErrors: this.mounted ? this.poseErrors : undefined};
  }
}
