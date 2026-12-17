import type {IWorld} from '@engine/core/types.js';
import type {AnimState3D,Transform3D,Visibility} from '@engine/protocol/components.js';
import {busAnchor,busAt} from './transit.js';
import {asMinute,bound,driverFor,limits,logicalPosition,residents,rotation,route,xyz,type Place,type Probe} from './schedule-runtime.js';
import {currentFrame,inView,type Point} from './frame-proof.js';
import type {Morning} from './morning.js';
import assembly from './bus-assembly.json';
import town from './town.json';

type Bus=ReturnType<typeof busAt>;
type Activity=ReturnType<typeof logicalPosition>;
type Change={id:string;event:string;reason:string;minute:number;frame:number};
type Lease={point:Place;goal?:Place;destination:string;path:Place[];area:Place['area'];exiting:boolean;driver:boolean;entering:boolean};
const threshold=assembly.anchors.front_threshold;
const seat=assembly.anchors.driver_seat;
const localGround=assembly.anchors.front_boarding_ground;
const dist=(a:Place,b:Place)=>Math.hypot(a.x-b.x,a.z-b.z);
const front=(x:number,z=2.45):Place=>({x,z,area:'front'});
const park=(x:number,z=20.22):Place=>({x,z,area:'park'});
const back=(x:number,z=-13.8):Place=>({x,z,area:'back'});

export class TownCrowd {
  private leases=new Map<string,Lease>();
  private wait=new Map<string,{minute:number;place:string}>();
  private actors=new Map<string,{pose:Transform3D;show:Visibility;anim:AnimState3D}>();
  private changes:Change[]=[];
  private logical=new Map<string,Activity>();
  private offscreen=new Map<string,number>();
  private driver?:string;
  private riderTransfer?:{id:string;kind:'board'|'leave';start:number};
  private lastDriver?:string;
  private activeDialogue?:string;
  private minute=0;
  private day=0;
  private departed=new Set<string>();
  private expired=new Set<string>();
  private first=true;
  private fixtureStarted=false;
  private lastBusDistance=Infinity;
  private focus:Point={x:0,y:0,z:0};

  constructor(private readonly world:IWorld,private readonly morning:Morning,private readonly probe?:Probe){
    for(const {id} of residents){
      this.actors.set(id,{pose:world.getComponent<Transform3D>(id,'Transform3D')!,
        show:world.getComponent<Visibility>(id,'Visibility')!,anim:world.getComponent<AnimState3D>(id,'AnimState3D')!});
    }
  }

  lounge(){
    const candidate=[...this.leases].find(([id,row])=>!row.driver&&!row.entering&&!row.exiting&&
      Math.hypot(row.point.x-this.focus.x,row.point.z-this.focus.z)<1.18&&
      (this.morning.place==='bakery')===(row.area==='bakery')&&id!=='resident-08'&&id!=='resident-03');
    return candidate?.[0];
  }
  name(id:string){return residents.find(p=>p.id===id)?.name;}
  talk(id:string){
    if(!this.leases.has(id))return false;
    this.activeDialogue=id;this.log(id,'dialogue','nearby resident retained during dialogue');
    return true;
  }
  closeTalk(){this.activeDialogue=undefined;}
  get speaking(){return this.activeDialogue;}
  log(id:string,event:string,reason:string){
    this.changes.push({id,event,reason,minute:this.minute,frame:currentFrame().frame});
    if(this.changes.length>400)this.changes.shift();
  }
  private assign(id:string,from:Place,destination:string,goal:Place,reason:string,via?:string){
    if(this.leases.has(id)||this.leases.size>=limits.maxNpcPresentationsPerCameraGroup)return;
    const row:Lease={point:{...from},goal,destination,path:dist(from,goal)>.045?route(from,goal,via):[],area:from.area,exiting:false,driver:false,entering:dist(from,goal)>.045};
    this.leases.set(id,row);this.wait.delete(id);this.log(id,'enter',reason);
    this.draw(id,row.point,false);
  }
  private remove(id:string,reason:string){
    if(id===this.activeDialogue)return;
    this.leases.delete(id);this.offscreen.delete(id);
    this.setVisible(id,false);
    this.log(id,'release',reason);
  }
  private setVisible(id:string,visible:boolean){
    const a=this.actors.get(id)!;
    if(a.show.visible===visible)return;
    a.show.visible=visible;
    // An explicit replacement also invalidates the renderer's cached entity list.
    this.world.addComponent(id,{type:'Visibility',visible});
    a.show=this.world.getComponent<Visibility>(id,'Visibility')!;
  }
  private draw(id:string,p:Place,walking:boolean,rot?:number){
    const a=this.actors.get(id)!;
    Object.assign(a.pose,xyz(p));
    if(rot!==undefined)a.pose.rotY=rot;
    a.anim.clip=walking?'walk':'idle';
    const sceneOK=this.morning.place==='bakery'?p.area==='bakery':this.morning.place==='street'&&p.area!=='bakery';
    this.setVisible(id,sceneOK);
  }
  private entry(goal:Place){
    const lane=goal.area==='back'?back:goal.area==='park'?park:front;
    const low=goal.area==='park'?277.5:1,high=goal.area==='park'?309.5:120;
    const base=goal.area==='glass'?89.93:goal.x;
    if(goal.area==='bakery'){
      const start={x:60,z:-38.45,area:'bakery' as const};
      return this.morning.place!=='bakery'||!inView(xyz(start),.9)?start:undefined;
    }
    const options=[base-14,base+14,base-24,base+24,low,high].filter(x=>x>=low&&x<=high).map(x=>lane(x));
    const screened=options.filter(p=>!inView(xyz(p),1.65)).sort((a,b)=>dist(a,goal)-dist(b,goal))[0];
    if(screened)return screened;
    // At 21:9 the full riverside sidewalk can be visible. Use the real
    // eastern connecting sidewalk, then the painted x=295 crossing.
    if(goal.area==='park'){
      const approach=front(282);
      if(!inView(xyz(approach),1.65))return approach;
    }
    return undefined;
  }
  private leave(id:string,row:Lease){
    if(id===this.activeDialogue||row.exiting)return;
    if(row.area==='bakery'){
      row.exiting=true;row.path=route(row.point,front(60));return;
    }
    const end=this.entry(row.point);
    if(end){row.exiting=true;row.path=route(row.point,end);}
  }
  private advance(id:string,row:Lease,dt:number){
    if(id===this.activeDialogue)return;
    let available=dt*1.45;
    let yaw:number|undefined;
    while(row.path.length&&available>0){
      const next=row.path[0],d=dist(row.point,next);
      if(d>.025)yaw=Math.atan2(next.x-row.point.x,next.z-row.point.z);
      if(d<=available+.002){row.point={...next};available-=d;row.path.shift();}
      else{
        row.point={...row.point,x:row.point.x+(next.x-row.point.x)*available/d,z:row.point.z+(next.z-row.point.z)*available/d};
        available=0;
      }
    }
    row.area=row.point.area;
    if(!row.path.length){
      row.entering=false;
      if(row.exiting){
        if(!inView(xyz(row.point),1.1)||this.morning.place!=='bakery'&&row.area==='bakery'){
          this.remove(id,'finished route beyond lens or inside closed door');
          return;
        }
        // A visible doorway is held until physically obscured or outside the camera.
        const onward=this.entry(row.point);
        if(onward&&row.area!=='bakery')row.path=route(row.point,onward);
      }
    }
    this.draw(id,row.point,yaw!==undefined,yaw);
  }
  private activateFixture(day:number,pose:Bus){
    if(!this.probe||this.fixtureStarted)return;
    this.fixtureStarted=true;
    const probe=this.probe;
    for(const id of [...probe.priority,...probe.initialOrdinaryLeases]){
      const tag=(probe.candidates as Record<string,string|undefined>)[id];
      if(!tag)continue;
      if(tag==='bus-driver-seat'){
        const body=busAnchor(pose,seat);
        const goal:Place={...body,y:.39,area:body.z>12?'park':'front'};
        this.assign(id,goal,tag,goal,'initial pressure snapshot: existing driver');
        this.driver=id;
        if(this.leases.has(id))this.leases.get(id)!.driver=true;
      }else{
        const point=bound(tag,id);
        if(point)this.assign(id,point,tag,point,'initial pressure snapshot: already in venue');
      }
    }
    for(const id of probe.expectedWaitingOrder){
      const when=(probe.queueAsOf as Record<string,string|undefined>)[id];
      const place=(probe.candidates as Record<string,string|undefined>)[id];
      if(when&&place)this.wait.set(id,{minute:asMinute(when),place});
    }
    this.day=day;
  }
  private updateDriver(owner:string|undefined,pose:Bus,elapsed:number){
    const mark=busAnchor(pose,seat);
    const separation=Math.abs(mark.x-this.focus.x);
    const approaching=separation<this.lastBusDistance-.001;
    this.lastBusDistance=separation;
    if(this.riderTransfer){
      const t=this.riderTransfer,row=this.leases.get(t.id);
      if(!row){this.riderTransfer=undefined;return;}
      const a=busAnchor(pose,localGround),b=busAnchor(pose,threshold),c=busAnchor(pose,seat);
      c.y=.39;
      const phase=Math.min(1,(elapsed-t.start)/1.65);
      const path=t.kind==='board'?[a,b,c]:[c,b,a];
      const q=phase<.5?path[0]:path[1],r=phase<.5?path[1]:path[2],f=phase<.5?phase*2:phase*2-1;
      row.point={x:q.x+(r.x-q.x)*f,z:q.z+(r.z-q.z)*f,y:q.y+(r.y-q.y)*f,area:'front'};
      this.draw(t.id,row.point,phase<1,pose.yaw);
      if(phase>=1){
        this.riderTransfer=undefined;
        if(t.kind==='board'){
          row.driver=true;this.driver=t.id;this.log(t.id,'bus-seat','walked through door to driver anchor');
        }else{
          row.driver=false;this.driver=undefined;this.lastDriver=t.id;
          this.log(t.id,'bus-exit','returned via door at east stop');
          this.leave(t.id,row);
        }
      }
      return;
    }
    if(this.driver){
      const active=this.driver,row=this.leases.get(active)!;
      if(owner&&owner!==active&&pose.station===town.stops[0].id&&(pose.boardable||pose.alightable)){
        this.riderTransfer={id:active,kind:'leave',start:elapsed};
        return;
      }
      const body=busAnchor(pose,seat);
      row.point={...body,y:.39,area:body.z>12?'park':'front'};
      this.draw(active,row.point,false,pose.yaw);
      // Release a distant bus only when it has physically driven out of the lens.
      const hidden=!inView(xyz(row.point),2.1)&&Math.abs(row.point.x-this.focus.x)>29;
      if(hidden&&pose.moving&&this.activeDialogue!==active){
        this.remove(active,'vehicle drove beyond camera group');
        this.driver=undefined;
      }
      return;
    }
    if(!owner)return;
    const row=this.leases.get(owner);
    if(row&&pose.station===town.stops[0].id&&pose.boardable&&dist(row.point,front(town.stops[0].x,town.stops[0].z))<2.1){
      this.riderTransfer={id:owner,kind:'board',start:elapsed};
      this.log(owner,'bus-board','east stop stationary, boardable');
    }else if(!row&&!this.activeDialogue&&approaching&&separation<33&&
        !inView({...busAnchor(pose,seat),y:.39},1.8)&&pose.moving&&this.leases.size<limits.maxNpcPresentationsPerCameraGroup){
      const position={...busAnchor(pose,seat),y:.39,area:pose.z>12?'park' as const:'front' as const};
      this.assign(owner,position,'bus-driver-seat',position,'already in vehicle, entered camera group from outside');
      this.driver=owner;this.leases.get(owner)!.driver=true;
    }
  }
  tick(day:number,minute:number,elapsed:number,dt:number,focus:Point,pose:Bus){
    this.focus=focus;this.minute=minute;
    if(this.day&&day!==this.day){
      // Wake is a camera cut inside the private home. Previous street leases are now out of sight.
      for(const id of this.leases.keys())this.remove(id,'day advanced while scene was closed');
      this.wait.clear();this.departed.clear();this.expired.clear();
      this.driver=undefined;this.riderTransfer=undefined;this.lastDriver=undefined;
    }
    this.day=day;
    this.activateFixture(day,pose);
    const owner=driverFor(day,pose.trip);
    this.logical=new Map(residents.map(person=>[person.id,logicalPosition(person,day,minute)]));
    if(this.probe){
      for(const [id,place] of Object.entries(this.probe.candidates)){
        if(!place||this.departed.has(id))continue;
        this.logical.set(id,{place,activity:'pressure snapshot',arrive:this.wait.get(id)?.minute??asMinute(this.probe.time),point:bound(place,id),via:undefined});
      }
      for(const id of this.departed)this.logical.delete(id);
    }
    const breakfast=rotation(day)==='early-duty'&&minute<450&&!this.probe;
    const leon=this.morning.liveDriver();
    if(breakfast&&leon.leg!=='home'){
      const coords:Place={x:leon.x,z:leon.z,area:leon.z<-37?'bakery':leon.z<-11.5?'back':'front'};
      this.logical.set('resident-08',{place:leon.leg==='cab'?'wutong-east':'breakfast-physical',activity:leon.leg,arrive:416,point:coords,via:'central-corridor'});
      if(leon.leg!=='cab'){
        const row=this.leases.get('resident-08');
        if(row){
          row.point=coords;row.area=coords.area;row.path=[];row.entering=false;row.destination='breakfast-physical';
          this.draw('resident-08',coords,leon.walking,leon.yaw);
        }
      }
    }
    if(owner&&!this.driver&&!this.riderTransfer){
      const scheduled=this.logical.get(owner);
      if(!scheduled?.point&&(!this.probe||(this.probe.candidates as Record<string,string|undefined>)[owner]==='bus-driver-seat')&&pose.station===town.stops[0].id){
        this.logical.set(owner,{place:'wutong-east',activity:'准备接车',arrive:minute,point:bound('wutong-east',owner),via:'east-corridor'});
      }
    }
    this.updateDriver(owner,pose,elapsed);
    const wanted=[...this.logical].filter(([id,a])=>a.point&&
      (this.probe?Object.hasOwn(this.probe.candidates,id):this.relevant(a.point)));
    const key=(id:string)=>id===owner||id==='resident-03'&&this.morning.room||
      id==='resident-08'&&breakfast||!!this.probe?.priority.includes(id);
    for(const [id,row] of this.leases){
      if(row.driver||this.riderTransfer?.id===id)continue;
      if(breakfast&&id==='resident-08'&&leon.leg!=='home'&&leon.leg!=='cab')continue;
      const a=wanted.find(([candidate])=>candidate===id)?.[1];
      if(!a?.point)this.leave(id,row);
      else if(!row.exiting&&row.destination!==a.place&&!row.entering&&id!==this.activeDialogue){
        const next=route(row.point,a.point,a.via);
        if(next.length){row.path=next;row.goal=a.point;row.destination=a.place;}
        else this.leave(id,row);
      }
      this.advance(id,row,dt);
      const count=!inView(xyz(row.point),1.35)&&(!a?.point||!this.relevant(row.point))?(this.offscreen.get(id)??0)+1:0;
      this.offscreen.set(id,count);
      if(count>15&&!key(id))this.remove(id,'offscreen for 16 consecutive frames');
    }
    const cap=limits.maxNpcPresentationsPerCameraGroup;
    const parkDeparture=pose.moving&&!this.driver&&focus.z>14&&this.lastBusDistance>29;
    const ordinary=cap-limits.reservedPriorityNpcSlots+Number(parkDeparture);
    for(const [id,a] of wanted){
      if(this.leases.has(id)||this.departed.has(id)||this.expired.has(id+'|'+a.place))continue;
      if(!this.wait.has(id)){
        this.wait.set(id,{minute:Math.min(minute,a.arrive),place:a.place});
        this.log(id,'wait','logical arrival, presentation awaiting lane or seat');
      }
    }
    for(const [id,wait] of this.wait){
      if(this.leases.has(id)){this.wait.delete(id);continue;}
      const plan=this.logical.get(id);
      if(!plan||plan.place!==wait.place||!key(id)&&minute-wait.minute>=limits.waitingEntranceTimeoutTownMinutes){
        this.wait.delete(id);this.expired.add(id+'|'+wait.place);this.log(id,'wait-ended','visit or queue window expired');
      }
    }
    const ordered=wanted.filter(([id])=>this.wait.has(id)).sort(([a],[b])=>
      Number(key(b))-Number(key(a))||(this.wait.get(a)!.minute-this.wait.get(b)!.minute)||a.localeCompare(b));
    for(const [id,a] of ordered){
      if(this.leases.size>=cap)break;
      const occupiedOrdinary=[...this.leases.keys()].filter(i=>!key(i)).length;
      if(!key(id)&&occupiedOrdinary>=ordinary)continue;
      const goal=a.point!;
      const roomEntry=this.morning.room&&goal.area==='bakery'&&key(id)&&
        (this.first||currentFrame().frame===0||!inView(xyz({x:60,z:-38.45,area:'bakery'}),1));
      const origin=this.first||roomEntry?goal:this.entry(goal);
      if(!origin)continue;
      if(id==='resident-08'&&breakfast&&leon.leg!=='cab'){
        if(!this.first&&inView(xyz(goal),1.18))continue;
        this.assign(id,goal,a.place,goal,'actual breakfast path outside view');
      }else this.assign(id,origin,a.place,goal,this.first?'initial visible group':'pre-reserved at screened waypoint',a.via);
    }
    this.first=false;
  }
  private relevant(p:Place){
    if(this.morning.place==='home')return false;
    if(p.area==='bakery')return this.morning.room;
    if(this.morning.room)return false;
    return Math.abs(p.x-this.focus.x)<31&&Math.abs(p.z-this.focus.z)<23;
  }
  leaveFixture(id:string){
    if(!this.probe||!this.leases.has(id))return false;
    this.departed.add(id);
    const row=this.leases.get(id)!;
    this.leave(id,row);
    return row.exiting;
  }
  report(){
    return {population:residents.length,day:this.day,minute:this.minute,driver:this.driver,previousDriver:this.lastDriver,
      transfer:this.riderTransfer,dialogue:this.activeDialogue,
      leases:[...this.leases].map(([id,l])=>({id,place:l.destination,point:l.point,exiting:l.exiting,entering:l.entering,driver:l.driver})),
      waiting:[...this.wait].sort(([a,w],[b,q])=>w.minute-q.minute||a.localeCompare(b)).map(([id,w])=>({id,...w})),
      logical:[...this.logical].map(([id,a])=>({id,...a})),changes:this.changes.slice()};
  }
}
