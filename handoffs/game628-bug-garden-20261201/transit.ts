import town from './town.json';
import plan from './planner.v0.json';

export type Stop = typeof town.stops[number];
type Position = {x:number;z:number;yaw:number};
type Span = {length:number; at:(distance:number)=>Position};
const data = town.route;
const [east, park] = town.stops;
const schedule=plan.routes[0].service;
const visits=schedule.stopVisits;
const parkArrival=visits[1].arrivalOffsetMinutes;
const parkDeparture=visits[1].departureOffsetMinutes!;
const eastReturn=visits[2].arrivalOffsetMinutes;
const firstArrival=schedule.firstOriginDepartureMinute+visits[0].arrivalOffsetMinutes;
const lastReturn=schedule.lastOriginDepartureMinute+eastReturn;
const secondsPerMinute=plan.clock.trialRealSecondsPerTownMinute;
export const lateReturnStart=(schedule.lastOriginDepartureMinute+parkDeparture-data.startMinute)*secondsPerMinute-.4;
const mod=(n:number,d:number)=>(n%d+d)%d;
const townMinute=(now:number)=>data.startMinute+now/secondsPerMinute;
const minuteOfDay=(now:number)=>mod(townMinute(now),plan.clock.minutesPerDay);
if(plan.routes[0].stopOrder.join('/')!==[east.id,park.id,east.id].join('/'))
  throw Error('v0 route and scene station IDs differ');

const line = (from: number, to: number, z: number): Span => {
  const sign=Math.sign(to-from);
  return {length:Math.abs(to-from),at:s=>({x:from+sign*s,z,yaw:sign*Math.PI/2})};
};
const turn = (x:number, fromZ:number, sign:number):Span => ({
  length: Math.PI*data.turnRadius,
  at(distance) {
    const angle=distance/data.turnRadius;
    return {x:x+sign*data.turnRadius*Math.sin(angle),
      z:fromZ+sign*data.turnRadius*(1-Math.cos(angle)),yaw:sign*Math.PI/2-angle};
  },
});
const tracks = [
  [line(east.busX,data.turnEast,east.busZ),turn(data.turnEast,east.busZ,1),line(data.turnEast,park.busX,park.busZ)],
  [line(park.busX,data.turnWest,park.busZ),turn(data.turnWest,park.busZ,-1),line(data.turnWest,east.busX,east.busZ)],
];
const lengths=tracks.map(track=>track.reduce((sum,span)=>sum+span.length,0));
const dock=(stop:Stop)=>({x:stop.busX,z:stop.busZ,yaw:stop.direction*Math.PI/2});
const ramp=.11;
function distanceAt(u:number):number {
  if (u<ramp) return u*u/(2*ramp*(1-ramp));
  if (u>1-ramp) return 1-distanceAt(1-u);
  return (u-ramp/2)/(1-ramp);
}
const moving=(p:Position,target:Stop,trip:number)=>({...p,station:null,target:target.id,trip,
  clip:'Doors_Closed',boardable:false,alightable:false,moving:true,stopElapsed:0});
function dwell(stop:Stop,target:Stop,trip:number,elapsed:number,total:number,mayBoard:boolean) {
  const open=elapsed>=data.doorMotion&&elapsed+data.boardingSeconds<total-data.doorMotion;
  return {...dock(stop),station:stop.id,target:target.id,trip,
    clip:elapsed<data.doorMotion?'Doors_Open':elapsed>=total-data.doorMotion?'Doors_Close':'Doors_OpenHold',
    boardable:mayBoard&&open,alightable:open,moving:false,stopElapsed:elapsed};
}
function track(index:number, progress:number, trip:number) {
  const target=town.stops[1-index];
  let distance=lengths[index]*distanceAt(progress);
  for(const span of tracks[index]){
    if(distance<=span.length) return moving(span.at(distance),target,trip);
    distance-=span.length;
  }
  return moving(dock(target),target,trip);
}

export function busAt(now:number) {
  const minute=minuteOfDay(now);
  if(townMinute(now)<plan.clock.minutesPerDay&&minute>=firstArrival-2&&minute<firstArrival){
    const pose={...dock(east),x:east.busX-18*(1-distanceAt((minute-(firstArrival-2))/2))};
    return moving(pose,east,schedule.firstOriginDepartureMinute);
  }
  if(minute<firstArrival-2 || minute>=lastReturn+2) {
    return {...dock(east),x:townMinute(now)<firstArrival-2?east.busX-18:east.busX,station:null,target:east.id,trip:null,clip:'Doors_Closed',
      boardable:false,alightable:false,moving:false,stopElapsed:0};
  }
  const index=Math.min(schedule.departureCount-1,Math.floor((minute-firstArrival)/schedule.headwayMinutes));
  const trip=schedule.firstOriginDepartureMinute+index*schedule.headwayMinutes;
  const since=minute-trip;
  if(since<0)return dwell(east,park,trip,(since-visits[0].arrivalOffsetMinutes)*secondsPerMinute,
    schedule.preboardMinutesAtOrigin*secondsPerMinute,true);
  if(since<parkArrival)return track(0,since/parkArrival,trip);
  if(since<parkDeparture)return dwell(park,east,trip,(since-parkArrival)*secondsPerMinute,
    (parkDeparture-parkArrival)*secondsPerMinute,true);
  if(since<eastReturn)return track(1,(since-parkDeparture)/(eastReturn-parkDeparture),trip);
  return dwell(east,park,trip,(since-eastReturn)*secondsPerMinute,2*secondsPerMinute,false);
}
export function nextArrival(now:number, station:Stop) {
  const base=station.id===east.id?firstArrival:schedule.firstOriginDepartureMinute+parkArrival;
  const minute=minuteOfDay(now);
  const count=Math.max(0,Math.ceil((minute-base)/schedule.headwayMinutes));
  if(count>=schedule.departureCount)return undefined;
  return now+(base+count*schedule.headwayMinutes-minute)*secondsPerMinute;
}
export function townClock(seconds:number) {
  const minute=Math.floor(minuteOfDay(seconds)+1e-8);
  return [Math.floor(minute/60), minute%60].map(n=>String(n).padStart(2,'0')).join(':');
}
export function busAnchor(pose:Position, point:readonly number[]) {
  const cos=Math.cos(pose.yaw), sin=Math.sin(pose.yaw);
  return {x:pose.x+point[0]*cos+point[2]*sin,y:point[1],z:pose.z+point[2]*cos-point[0]*sin};
}
