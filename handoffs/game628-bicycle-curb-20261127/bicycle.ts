import type { IWorld } from '../../src/engine/core/types.js';
import type { Command } from '../../src/net/commands.js';
import type { Bounds, CrowdAvoidance, FaceDir, Shape, Steering, Transform, Transform3D } from '../../src/engine/protocol/components.js';
import road from './road.json';
import { planAlignedTurn } from './turn-path.mjs';

export const bicycleId = 'shop-bicycle';
const guideId = 'shop-bicycle-guide';
const bikes = new WeakMap<object, Bicycle>();
const halfPi = Math.PI / 2;
const maxSpeed = .055;
const wheelbase = 1.06;
const turnRadius = 1.35;
type TurnPoint = {x: number; y: number; heading: number; steer: number};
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
  wheelDistance = 0;
  actualSpeed = 0;
  poseErrors?: {feet: number[]; hands: number[]};
  private turnPath: TurnPoint[] = [];
  private turnIndex = 0;
  private turnStall = 0;
  private turnOrigin?: {x:number; y:number; heading:number};
  private turnSide?: number;
  private directionKey = 0;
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
  private bounds: Bounds;
  private walkMinY: number;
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
    this.bounds = world.getComponent<Bounds>('player', 'Bounds')!;
    this.walkMinY = this.bounds.minY;
    if (this.avoid) this.avoidDefaults = {radius: this.avoid.radius, maxSpeed: this.avoid.maxSpeed};
  }

  private free(x: number, y: number, radius: number, vehicle = false) {
    const bounds = this.bounds;
    if (x < bounds.minX + radius || x > bounds.maxX - radius ||
        y < (vehicle ? road.curb : this.walkMinY) + radius || y > (vehicle ? road.farEdge : road.sidewalkEdge) - radius) return false;
    for (const [id] of this.world.query('Transform', 'Shape')) {
      if (id === 'player' || id === bicycleId) continue;
      const shape = this.world.getComponent<Shape>(id, 'Shape')!;
      if (vehicle && this.world.getComponent(id, 'CrowdAvoidance')) continue;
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
    return this.free(x,y,.39,true) && [-.59, .62].every(offset =>
      this.free(x + Math.sin(heading) * offset, y + Math.cos(heading) * offset, .24, true));
  }

  private mount() {
    if (this.player.y < 3.28 || Math.abs(this.player.x-this.bike.x) > 1.05 ||
        this.bike.y > road.parkingLimit) {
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
    this.bounds.minY = road.curb;
    this.bounds.maxY = road.farEdge;
    if (this.avoid) Object.assign(this.avoid, {radius: .39, maxSpeed});
    this.world.addComponent('player', {type: 'Relation', kind: 'target', targetId: guideId});
    this.world.addComponent('player', {type: 'Steering', mode: 'seek', speed: 0, stopRange: 0});
    return true;
  }

  private leave() {
    if (this.bike.y > road.parkingLimit) {
      this.dismount = false;
      this.result = 'park-at-curb';
      return;
    }
    for (const offset of [0,.52,-.52]) {
      const x = this.bike.x + offset;
      const y = road.sidewalkEdge-this.walkRadius-.04;
      if (!this.free(x, y, this.walkRadius)) continue;
      this.mounted = false;
      this.result = 'dismounted';
      this.dismount = this.flip = false;
      this.steer = this.actualSpeed = this.speed = this.directionKey = 0;
      this.player.x = x;
      this.player.y = y;
      this.shape.radius = this.walkRadius;
      this.bounds.minY = this.walkMinY;
      this.bounds.maxY = road.sidewalkEdge;
      this.parkingShape.mask = 1;
      if (this.avoid && this.avoidDefaults) Object.assign(this.avoid, this.avoidDefaults);
      this.world.removeComponent('player', 'Steering');
      this.world.removeComponent('player', 'Relation');
      return;
    }
    this.dismount = false;
    this.result = 'exit-blocked';
  }

  private planTurn() {
    this.turnOrigin = {x:this.player.x,y:this.player.y,heading:this.heading};
    const route = planAlignedTurn(this.turnOrigin,turnRadius,wheelbase,point => {
      if (!this.bikeFree(point.x,point.y,point.heading)) return -Infinity;
      const frontZ = point.y+.62*Math.cos(point.heading);
      const rearZ = point.y-.59*Math.cos(point.heading);
      return Math.min(
        point.y-road.curb-.39, road.farEdge-point.y-.39,
        frontZ-road.curb-.24, road.farEdge-frontZ-.24,
        rearZ-road.curb-.24, road.farEdge-rearZ-.24);
    });
    this.turnSide = route?.side;
    return route?.points ?? [];
  }

  private driveTo(x: number, y: number, speed: number) {
    this.guide.x = x;
    this.guide.y = y;
    this.world.getComponent<Steering>('player', 'Steering')!.speed = speed;
  }

  private driveTurn() {
    let point = this.turnPath[this.turnIndex];
    let remaining = Math.hypot(point.x-this.player.x,point.y-this.player.y);
    if (remaining < .0001) {
      this.turnIndex++;
      this.turnStall = 0;
      point = this.turnPath[this.turnIndex];
      if (!point) {
        this.turnPath = [];
        this.steer = 0;
        this.result = 'turned';
        this.driveTo(this.player.x,this.player.y,0);
        return;
      }
      remaining = Math.hypot(point.x-this.player.x,point.y-this.player.y);
    } else if (++this.turnStall > 18) {
      this.turnPath = [];
      this.steer = 0;
      this.result = 'turn-blocked';
      this.driveTo(this.player.x,this.player.y,0);
      return;
    }
    this.heading = point.heading;
    this.steer = point.steer;
    this.driveTo(point.x,point.y,Math.min(maxSpeed,remaining));
  }

  commands(commands: Command[]) {
    this.afterTick();
    const drive = commands.find(command => command.playerId === 'p1' && (command.move.dx || command.move.dy))?.move;
    const direction = Math.sign(drive?.dx ?? 0);
    const previousDirection = this.directionKey;
    this.directionKey = direction;
    if (this.turnPath.length) {
      this.driveTurn();
      return [];
    }
    const actions = commands.flatMap(command => command.actions ?? []);
    const toggle = actions.some(action => action.key === 'bicycle.toggle');
    const turn = actions.some(action => action.key === 'bicycle.turn');
    if (this.mounted) {
      if (toggle && !this.flip) this.dismount = true;
    } else if (!toggle || !this.mount()) return commands;
    const side = Math.sign(Math.sin(this.heading)) || -1;
    if (!this.dismount && (turn || (direction && direction !== previousDirection && direction !== side))) {
      this.flip = true;
      this.result = 'turning';
    }
    const braking = this.dismount || this.flip;
    const throttle = direction === side;
    this.speed = approach(this.speed, braking || !throttle ? 0 : maxSpeed,
      braking ? .0045 : throttle ? .0018 : .0022);
    if (this.speed < .002 && this.dismount) {
      this.driveTo(this.player.x,this.player.y,0);
      this.leave();
      return [];
    }
    if (this.speed < .002 && this.flip) {
      this.flip = false;
      this.speed = 0;
      this.turnPath = this.planTurn();
      this.turnIndex = this.turnStall = 0;
      if (this.turnPath.length) this.driveTurn();
      else {
        this.result = 'turn-blocked';
        this.driveTo(this.player.x,this.player.y,0);
      }
      return [];
    }
    const wanted = braking || this.speed < .003 ? 0 : -(drive?.dy ?? 0)*side*.32;
    this.steer = approach(this.steer,wanted,.045);
    const heading = this.heading + this.speed*Math.tan(this.steer)/wheelbase;
    if (!braking && Math.abs(Math.sin(heading)) > .44 && this.bikeFree(this.player.x,this.player.y,heading)) this.heading = heading;
    if (this.result === 'mounted') this.result = 'riding';
    const dx = Math.sin(this.heading), dy = Math.cos(this.heading);
    const safe = this.bikeFree(this.player.x+dx*this.speed,this.player.y+dy*this.speed,this.heading);
    this.driveTo(this.player.x+dx*2,this.player.y+dy*2,safe ? this.speed : 0);
    return [];
  }

  afterTick() {
    if (!this.mounted) return;
    const version = this.world.getVersion();
    if (this.lastVersion === version) return;
    this.lastVersion = version;
    const dx = this.player.x - this.bike.x, dy = this.player.y - this.bike.y;
    this.actualSpeed = Math.hypot(dx,dy);
    this.distance += this.actualSpeed;
    this.wheelDistance += dx*Math.sin(this.heading)+dy*Math.cos(this.heading);
    this.bike.x = this.pose.x = this.player.x;
    this.bike.y = this.pose.z = this.player.y;
    this.pose.rotY = this.heading - halfPi;
    this.face.x = Math.sin(this.heading);
    this.face.y = Math.cos(this.heading);
  }

  snapshot() {
    return {mounted: this.mounted, x: this.bike.x, y: this.bike.y, heading: this.heading,
      turnOrigin:this.turnOrigin, turnSide:this.turnSide,
      turning: this.turnPath.length > 0 || this.flip, turnProgress: this.turnPath.length ? this.turnIndex/this.turnPath.length : 0,
      speed: this.actualSpeed, distance: this.distance, steer: this.steer, result: this.result,
      poseErrors: this.mounted ? this.poseErrors : undefined};
  }
}
