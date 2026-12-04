import type { IWorld } from '../../src/engine/core/types.js';
import type { Command } from '../../src/net/commands.js';
import type { Bounds, CrowdAvoidance, FaceDir, Shape, Steering, Transform, Transform3D } from '../../src/engine/protocol/components.js';
import road from './road.json';
import profiles from './vehicles.json';
import { planAlignedTurn } from './turn-path.mjs';

const fleets = new WeakMap<object, StreetVehicles>();
const halfPi = Math.PI / 2;
type Profile = typeof profiles[number];
type TurnPoint = {x: number; y: number; heading: number; steer: number};
const approach = (value: number, target: number, step: number) =>
  value + Math.max(-step, Math.min(step, target - value));

export const bicycleFor = (world: object) => fleets.get(world)?.selected;
export const vehiclesFor = (world: object) => fleets.get(world)?.vehicles ?? [];

export function bindBicycle(world: IWorld) {
  if (!world.getComponent(profiles[0].id, 'Model3D')) return;
  const fleet = new StreetVehicles(world);
  fleets.set(world, fleet);
  return fleet;
}

class StreetVehicles {
  readonly vehicles: Bicycle[];
  selected: Bicycle;
  constructor(private world: IWorld) {
    this.vehicles = profiles.filter(p=>world.getComponent(p.id,'Model3D')).map(p=>new Bicycle(world,p));
    this.selected = this.vehicles[0];
  }
  get mounted() { return this.selected.mounted; }
  afterTick() { this.selected.afterTick(); }
  snapshot() { return this.selected.snapshot(); }
  commands(commands: Command[]) {
    if(!this.mounted){
      const toggle=commands.some(command=>command.actions?.some(action=>action.key==='bicycle.toggle'));
      if(!toggle)return commands;
      const player=this.world.getComponent<Transform>('player','Transform')!;
      const candidates=this.vehicles.filter(vehicle=>vehicle.canBoard(player));
      const nearest=candidates.sort((a,b)=>a.distanceTo(player)-b.distanceTo(player))[0];
      if(!nearest)return commands;
      this.selected=nearest;
    }
    return this.selected.commands(commands);
  }
}

export class Bicycle {
  mounted = false;
  heading = -halfPi;
  steer = 0;
  distance = 0;
  wheelDistance = 0;
  kickPhase = 0;
  pushing = false;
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

  constructor(private world: IWorld, readonly profile: Profile) {
    this.heading=profile.direction*halfPi;
    this.player = world.getComponent<Transform>('player', 'Transform')!;
    this.bike = world.getComponent<Transform>(profile.id, 'Transform')!;
    this.pose = world.getComponent<Transform3D>(profile.id, 'Transform3D')!;
    this.guide = world.getComponent<Transform>(profile.id+'-guide', 'Transform')!;
    this.face = world.getComponent<FaceDir>('player', 'FaceDir')!;
    this.shape = world.getComponent<Shape>('player', 'Shape')!;
    this.parkingShape = world.getComponent<Shape>(profile.id, 'Shape')!;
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
      if (id === 'player' || id === this.profile.id) continue;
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
    const {radius,axles,wheelClearance}=this.profile;
    return this.free(x,y,radius,true) && axles.every(offset =>
      this.free(x + Math.sin(heading) * offset, y + Math.cos(heading) * offset, wheelClearance, true));
  }

  distanceTo(player: Transform) {return Math.hypot(this.bike.x-player.x,this.bike.y-player.y);}
  canBoard(player: Transform) {
    return player.y>=3.28 && Math.abs(player.x-this.bike.x)<=1.05 && this.bike.y<=road.parkingLimit;
  }
  private mount() {
    if (!this.canBoard(this.player)) {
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
    this.shape.radius = this.profile.radius;
    this.bounds.minY = road.curb;
    this.bounds.maxY = road.farEdge;
    if (this.avoid) Object.assign(this.avoid, {radius: this.profile.radius, maxSpeed:this.profile.speed});
    this.world.addComponent('player', {type: 'Relation', kind: 'target', targetId: this.profile.id+'-guide'});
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
      this.pushing=false;this.kickPhase=0;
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
    const {radius,axles,wheelClearance,turnRadius,wheelbase}=this.profile;
    const route = planAlignedTurn(this.turnOrigin,turnRadius,wheelbase,point => {
      if (!this.bikeFree(point.x,point.y,point.heading)) return -Infinity;
      return Math.min(point.y-road.curb-radius,road.farEdge-point.y-radius,...axles.flatMap(offset=>{
        const z=point.y+offset*Math.cos(point.heading);
        return [z-road.curb-wheelClearance,road.farEdge-z-wheelClearance];
      }));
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
    this.driveTo(point.x,point.y,Math.min(this.profile.speed,remaining));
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
    const {kind,speed,acceleration,drag,wheelbase}=this.profile;
    const kick=kind==='scooter'&&!braking&&throttle;
    if(kick&&!this.pushing)this.kickPhase=0;
    if(kick)this.kickPhase=(this.kickPhase+1/49)%1;
    this.pushing=kick;
    const power=kick?(this.kickPhase>=.13&&this.kickPhase<.52?acceleration:0):acceleration;
    this.speed = approach(this.speed,braking||!throttle?0:speed,braking?.0045:throttle?power:drag);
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
    return {id:this.profile.id,kind:this.profile.kind,pushing:this.pushing,kickPhase:this.kickPhase,mounted: this.mounted, x: this.bike.x, y: this.bike.y, heading: this.heading,
      turnOrigin:this.turnOrigin, turnSide:this.turnSide,
      turning: this.turnPath.length > 0 || this.flip, turnProgress: this.turnPath.length ? this.turnIndex/this.turnPath.length : 0,
      speed: this.actualSpeed, distance: this.distance, steer: this.steer, result: this.result,
      poseErrors: this.mounted ? this.poseErrors : undefined};
  }
}
