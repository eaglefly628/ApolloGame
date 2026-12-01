import type {Camera3D,Transform} from '../../src/engine/protocol/components.js';

interface Passage {
  xMin:number;
  xMax:number;
  label:string;
}
interface StreetFrame {
  height:number;
  distance:number;
  halfWidth:number;
  halfHeight:number;
  pitch:number;
}
export interface StreetsBlock {
  passages:Passage[];
  frontMouth:number;
  backMouth:number;
  streetFrame:StreetFrame;
  frontPivotZ:number;
  backPivotZ:number;
  frontScenery:string[];
  hall:{height:number;distance:number;fov:number;pitch:number};
}
type Pose = {pivotX:number;pivotY:number;pivotZ:number;distance:number;pitch:number;fov:number;near:number};

const clamp=(n:number)=>Math.min(1,Math.max(0,n));
const smooth=(t:number)=>{const x=clamp(t);return x*x*(3-2*x);};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const center=(entry:Passage)=>(entry.xMin+entry.xMax)/2;

function frameFor(street:StreetFrame,pivotZ:number,aspect:number,player:Transform):Pose {
  const halfAngle=Math.max(street.halfHeight,street.halfWidth/aspect)/street.distance;
  const pitchSin=Math.sin(street.pitch),pitchCos=Math.cos(street.pitch);
  const depth=street.distance+(pivotZ-player.y)*pitchCos+(street.height-.9)*pitchSin;
  const characterMargin=.6;
  const safeHalfWidth=Math.max(.4,halfAngle*aspect*depth-characterMargin);
  const x=Math.abs(player.x);
  const edgePan=Math.sign(player.x)*Math.max(0,(x-5.3)*.86,x-safeHalfWidth);
  return {
    pivotX:edgePan,pivotY:street.height,pivotZ,distance:street.distance,pitch:street.pitch,near:.1,
    fov:Math.atan(halfAngle)*360/Math.PI,
  };
}

export class BlockCamera {
  private pose?:Pose;
  private lastSample?:number;

  constructor(private readonly spec:StreetsBlock) {}

  showFrontScenery(z:number):boolean {
    return z>=this.spec.backMouth;
  }

  update(player:Transform, camera:Camera3D, aspect:number, timestamp:number):string {
    const {streetFrame,frontPivotZ,backPivotZ,hall,frontMouth,backMouth}=this.spec;
    const z=player.y;
    const inside=z<=frontMouth && z>=backMouth;
    const passage=this.spec.passages.reduce((nearest,item)=>
      Math.abs(center(item)-player.x)<Math.abs(center(nearest)-player.x)?item:nearest);
    const mouthDistance=Math.abs(player.x-center(passage))-(passage.xMax-passage.xMin)/2;
    const onApproach=inside?1:smooth(1-Math.max(0,mouthDistance)/1.25);
    const entryWeight=z>frontMouth?smooth((1.8-z)/3.0)*onApproach:smooth((1.8-z)/3.0);
    // Widen to the parallel street view only after the player has cleared the corridor.
    const backWeight=smooth((backMouth-z)/1.85);
    const exitWeight=z<backMouth ? mix(1,backWeight,onApproach) : backWeight;
    const from=frameFor(streetFrame,frontPivotZ,aspect,player);
    const to=frameFor(streetFrame,backPivotZ,aspect,player);
    const pass:Pose={
      pivotX:mix(center(passage),player.x,.18),
      pivotY:hall.height,pivotZ:z-.26,distance:hall.distance,pitch:hall.pitch,fov:hall.fov,near:.1,
    };
    const next=Object.fromEntries(Object.keys(pass).map(name=>{
      const key=name as keyof Pose;
      // Keep the eye lined up with the door while it passes under the arch.
      const exit=key==='pivotX'?smooth((exitWeight-.58)/.42):exitWeight;
      return [key,mix(mix(from[key],pass[key],entryWeight),to[key],exit)];
    })) as Pose;
    const dt=this.lastSample===undefined?Infinity:Math.min(.10,(timestamp-this.lastSample)/1000);
    const alpha=1-Math.exp(-10*Math.max(0,dt));
    this.lastSample=timestamp;
    this.pose=this.pose?Object.fromEntries(Object.keys(next).map(name=>{
      const key=name as keyof Pose;
      return [key,mix(this.pose![key],next[key],alpha)];
    })) as Pose:next;
    Object.assign(camera,{mode:'orbit',yaw:0,...this.pose});
    return inside?passage.label : z>frontMouth?'A 前街':'B 后街';
  }
}
