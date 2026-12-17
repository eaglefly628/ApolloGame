import roster from './schedules/residents.v0.1.json';
import locations from './schedules/places.v0.1.json';
import bindingsFile from './schedules/runtime-bindings.json';
import probes from './schedules/crowd-acceptance.v0.1.json';
import plan from './planner.v0.json';
import town from './town.json';
import type {Point} from './frame-proof.js';

export type Area='front'|'back'|'bakery'|'glass'|'park';
export type Place={x:number;z:number;area:Area;y?:number};
export type Stay={start:number;end:number;place:string;activity:string;via?:string};
export type Person=typeof roster.residents[number];
export const residents=roster.residents;
export const cases=probes.cases;
export type Probe=typeof probes.cases[number];
const bindings=bindingsFile as Record<string,Place>;
const course=plan.routes[0].service;
export const rotation=(day:number)=>roster.rotation.oneBasedDayPattern[(day-1)%roster.rotation.oneBasedDayPattern.length] as keyof typeof roster.transitDuty.owners;
export const asMinute=(clock:string)=>{
  const symbolic=/^@(early|middle|late)\.(start|end)$/.exec(clock);
  if(symbolic){
    const [a,b]=roster.transitDuty.cycleRanges[symbolic[1] as 'early'|'middle'|'late'];
    return symbolic[2]==='start'
      ?course.firstOriginDepartureMinute+a*course.headwayMinutes+course.stopVisits[0].arrivalOffsetMinutes
      :course.firstOriginDepartureMinute+(b-1)*course.headwayMinutes+course.stopVisits.at(-1)!.arrivalOffsetMinutes;
  }
  const [h,m]=clock.split(':').map(Number);return h*60+m;
};
export function driverFor(day:number,trip:number|null){
  if(trip===null)return undefined;
  const cycle=(trip-course.firstOriginDepartureMinute)/course.headwayMinutes;
  const duty=Object.entries(roster.transitDuty.cycleRanges).find(([,range])=>cycle>=range[0]&&cycle<range[1])?.[0] as 'early'|'middle'|'late'|undefined;
  return duty?roster.transitDuty.owners[rotation(day)][duty]:undefined;
}
const place=(x:number,z:number,area:Area):Place=>({x,z,area});
const distance=(a:Place,b:Place)=>Math.hypot(a.x-b.x,a.z-b.z);
export function bound(id:string,resident?:string){
  const p=bindings[id];if(!p)return undefined;
  // Per-role waiting offsets avoid having three targets occupy one stand.
  const slots:Record<string,Record<string,readonly [number,number]>>={
    'bike-pickup':{'resident-05':[0,0],'resident-26':[-.90,.82],'resident-13':[.80,.65]},
    'east-stop-service':{'resident-10':[0,0],'resident-12':[-.95,.77],'resident-17':[.64,0]},
    'park-walk':{'resident-18':[0,0],'resident-21':[-1.08,1.17]},
    'bakery-prep':{'resident-03':[-1.85,0],'resident-06':[0,0]},
  };
  const [dx,dz]=slots[id]?.[resident??'']??[0,0];
  return {...p,x:p.x+dx,z:p.z+dz};
}
export const deferred=Object.keys(locations.places).filter(k=>!bindings[k]&&k!=='bus-driver-seat');
export function itinerary(person:Person,day:number):Stay[]{
  const variants=person.variantStays as Record<string,string[][]>|undefined;
  const stays=variants?.[rotation(day)]??person.stays;
  return stays.map(([start,end,place,activity,via])=>({start:asMinute(start),end:asMinute(end),place,activity,via}));
}
function guideStreet(a:Place,b:Place,via?:string):Place[]{
  const points:Place[]=[];
  const backA=a.area==='back',backB=b.area==='back';
  const goesPark=a.area==='park'||b.area==='park';
  if(goesPark){
    if(a.area==='park'&&b.area==='park')return [place(b.x,20.22,'park'),b];
    const walk=[place(115,2.45,'front'),place(295,2.45,'front'),place(295,20.22,'park')];
    if(a.area==='park')points.push(place(a.x,20.22,'park'),...walk.reverse());
    else if(b.area==='park'){
      if(backA)points.push(place(a.x,-13.8,'back'),place(105,-13.8,'back'),place(105,2.45,'front'));
      if(a.x<115||backA)points.push(walk[0]);
      points.push(walk[1],walk[2],place(b.x,20.22,'park'),b);
      return points;
    }
  }
  const from=points.at(-1)??a;
  if((from.area==='back')!==backB){
    const options=town.street.passages;
    const cross=options.find(p=>p.id===via)??[...options].sort((p,q)=>
      Math.abs(p.x-from.x)+Math.abs(p.x-b.x)-Math.abs(q.x-from.x)-Math.abs(q.x-b.x))[0];
    points.push(place(from.x,from.area==='back'?-13.8:2.45,from.area),
      place(cross.x,from.area==='back'?-13.8:2.45,from.area),place(cross.x,backB?-13.8:2.45,backB?'back':'front'));
  }else if(from.area!=='park')points.push(place(from.x,backB?-13.8:2.45,backB?'back':'front'));
  points.push(place(b.x,backB?-13.8:2.45,b.area),b);
  return points;
}
export function route(a:Place,b:Place,via?:string):Place[]{
  if(a.area==='bakery'||b.area==='bakery'){
    if(a.area===b.area){
      const aisle=Math.min(a.z,b.z)<-41.2?-42.48:-40.34;
      return [place(a.x,aisle,'bakery'),place(b.x,aisle,'bakery'),b];
    }
    // The far-depth room is viewed through the already-tested bakery scene door.
    // A visible resident is never sent through the artificial depth offset.
    return a.area==='bakery'?[place(60,-39.52,'bakery'),place(60,-38.4,'bakery')]:[];
  }
  if(a.area==='glass'||b.area==='glass'){
    const service=bindings['glass-service-door'];
    if(a.area===b.area)return [b];
    if(a.area==='glass')return [service,place(89.87,1.24,'glass'),place(89.94,2.45,'front'),...guideStreet(bindings['catcafe-door'],b,via)];
    return [...guideStreet(a,bindings['catcafe-door'],via),place(89.94,1.24,'front'),service,b];
  }
  return guideStreet(a,b,via);
}
export function sliceOf(person:Person,day:number,minute:number){
  const stays=itinerary(person,day);
  return {stay:stays.find(s=>minute>=s.start&&minute<s.end),
    previous:[...stays].reverse().find(s=>minute>=s.end),
    next:stays.find(s=>minute<s.start)};
}
export function logicalPosition(person:Person,day:number,minute:number){
  const {stay,previous,next}=sliceOf(person,day,minute);
  if(stay)return {place:stay.place,activity:stay.activity,arrive:stay.start,point:bound(stay.place,person.id),via:stay.via};
  const a=previous&&bound(previous.place,person.id),b=next&&bound(next.place,person.id);
  let point:Place|undefined;
  if(a&&b&&previous&&next){
    const points=route(a,b,next.via);let p=a,amount=(minute-previous.end)*plan.clock.trialRealSecondsPerTownMinute*locations.pedestrianGraph.defaultWalkMetersPerSecond;
    for(const q of points){
      const length=distance(p,q);
      if(length>amount){point={...q,x:p.x+(q.x-p.x)*amount/length,z:p.z+(q.z-p.z)*amount/length};break;}
      amount-=length;p=q;
    }
    point??=p;
  }
  return {place:next?.place??person.home,activity:'途中',arrive:next?.start??minute,point,via:next?.via};
}
export const xyz=(p:Place):Point=>({x:p.x,y:p.y??0,z:p.z});
export const limits=roster.presentationBudget;
