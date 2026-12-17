import type {IWorld} from '@engine/core/types.js';
import type {AnimState3D,Bounds,Transform,Transform3D,Velocity,WorldUI3D} from '@engine/protocol/components.js';
import {appendTrace,findDebugTrace} from '@skills/debug-trace.js';
import {pathFollowAt} from '@skills/tier2/path-follow.js';
import data from './morning.json';
import town from './town.json';
import {availableStock,currency,knowsUsual,parseTime,shift,workId,type Command} from './cart/logic.js';
import type {LifeRuntime} from './life-runtime.js';
import {invCount} from '@skills/tier2/inventory.js';

type Place = {x:number;y:number};
type Action = {key:string;label:string};
type Event = {event:string;clock:string;detail:string};
type DriverLeg = 'home'|'approach'|'shop'|'counter'|'exit'|'station'|'cab';
const driverId = 'resident-08';
const gap = (a:Place,b:Place)=>Math.hypot(a.x-b.x,a.y-b.y);
const dock = town.stops[0];
const staff = '许桂兰';

export class Morning {
  place:'street'|'home'|'bakery'='street';
  get room(){return this.place==='bakery';}
  notice = '';
  private readonly player:Transform;
  private readonly bounds:Bounds;
  private readonly streetBounds:Bounds;
  private readonly driver:Transform;
  private readonly driverVelocity:Velocity;
  private readonly parcel:Transform3D;
  private readonly driverAnim:AnimState3D;
  private readonly interiorProps:{id:string;place:'home'|'bakery';label?:WorldUI3D}[]=[];
  private leg:DriverLeg='home';
  private orderWas='';
  private events:Event[]=[];
  private elapsed=0;
  private clockAnchor=0;
  private minuteAnchor=0;
  private held=true;
  private scheduled=false;
  confirmation?:{kind:string;id:string;label:string;amount?:number;target?:string};

  constructor(private readonly world:IWorld,readonly life:LifeRuntime,private readonly clockText:(time:number)=>string) {
   this.minuteAnchor=life.state().minute;
    this.player=world.getComponent<Transform>('player','Transform')!;
    this.bounds=world.getComponent<Bounds>('player','Bounds')!;
    this.streetBounds={...this.bounds};
    this.driver=world.getComponent<Transform>(driverId,'Transform')!;
    this.parcel=world.getComponent<Transform3D>('morning-parcel','Transform3D')!;
    this.driverVelocity=world.getComponent<Velocity>(driverId,'Velocity')!;
    this.driverAnim=world.getComponent<AnimState3D>(driverId,'AnimState3D')!;
    for(const [id] of world.query('Transform3D')){
      const prop=world.getComponent<Transform3D>(id,'Transform3D')!;
      if(prop.z>-37||id.startsWith('resident-'))continue;
      const label=world.getComponent<WorldUI3D>(id,'WorldUI3D');
      this.interiorProps.push({id,place:prop.z < -56?'home':'bakery',label});
    }
    this.showPlace();
    this.orderWas=this.order;
  }

  private showPlace(){
    for(const prop of this.interiorProps){
      const units=prop.id.match(/^retail-wholemeal-(\d+)$/);
      const visible=prop.place===this.place && (prop.id!=='morning-parcel'||this.parcelVisible()) &&
        (!units || Number(units[1])<this.stock());
      this.world.addComponent(prop.id,{type:'Visibility',visible});
      if(prop.label){
        if(visible)this.world.addComponent(prop.id,prop.label);
        else this.world.removeComponent(prop.id,'WorldUI3D');
      }
    }
  }

  startAtHome(){
    this.place='home';
    Object.assign(this.bounds,data.homeBounds);
    Object.assign(this.player,data.homeStart);
    this.showPlace();
  }

  restore(){
    const location=this.life.state().location;
    if(location==='bakery-room'){this.held=false;this.moveTo('bakery',{x:data.roomExit.x,y:data.roomExit.y-.44});}
    else if(location==='crowd-street'){this.held=false;this.moveTo('street',data.home);}
    else this.startAtHome();
  }
  private moveTo(place:Morning['place'],pos:Place){
    this.place=place;
    Object.assign(this.bounds,place==='home'?data.homeBounds:place==='bakery'?data.roomBounds:this.streetBounds);
    Object.assign(this.player,pos);
    this.showPlace();
  }
  settings(){return this.life.state().config.values;}
  private parcelVisible(){return ['shelve','complete','paid'].includes(this.shift);}
  private get shift(){return shift(this.life.state())?.stage??'available';}
  private get fulfilled(){return this.life.state().fulfillment[this.life.state().townDay];}
  private get order(){return this.fulfilled==='player'?'served':this.fulfilled?'covered':
    this.leg==='counter'&&this.minute()>=parseTime(this.settings().economy.bakery.usualOrderAt)?'pending':'waiting';}
  cash(){const s=this.life.state();return s.wallet[currency(s)];}
  bank(){const s=this.life.state();return s.bank[currency(s)];}
  stock(){return availableStock(this.life.state(),'wholemeal');}
  minute(){return Math.min(1439,Math.floor(this.minuteAnchor+(this.held?0:(this.elapsed-this.clockAnchor)/this.settings().clock.activeTownMinutePerRealSeconds)));}
  time(){return (this.minuteAnchor-town.route.startMinute)*this.settings().clock.activeTownMinutePerRealSeconds+(this.held?0:this.elapsed-this.clockAnchor);}
  preTick(elapsed:number){this.elapsed=elapsed;}

  record(event:string,detail:string,kind:'decision'|'transition'|'reject'|'commit'='transition'){
    const tick=this.world.getVersion(),entry={event,clock:this.clockText(this.time()),detail};
    this.events.push(entry);
    if(this.events.length>96)this.events.shift();
    appendTrace(findDebugTrace(this.world),tick,'game628-life-values',kind,event,detail);
  }
  async command(kind:string,arg:Partial<Command>={}){
    const result=await this.life.dispatch(kind,{...arg,day:this.life.state().townDay,minute:this.minute()});
    if(kind!=='clock')this.notice=result.message;
    return result;
  }

  actions():Action[]{
    if(this.confirmation||this.life.busy())return [];
    if(this.place==='home'){
      if(gap(this.player,data.homeExit)<.78)return [{key:'leave-home',label:'出门去后街'}];
      if(gap(this.player,data.bed)<.78)return [{key:'open-bed',label:'在床边休息'}];
      return [];
    }
    if(this.room){
      if(gap(this.player,data.roomExit)<.72)return [{key:'exit-bakery',label:'回梧桐街'}];
      const actions:Action[]=[];
      const open=parseTime(this.settings().economy.bakery.openedAt),end=parseTime(this.settings().economy.bakery.takeoverAt);
      if(gap(this.player,data.counter)<.75){
        if(this.shift==='available'&&!this.fulfilled&&this.minute()>=open&&this.minute()<end)actions.push({key:'start',label:'找桂兰接早班'});
        if(this.shift==='complete')actions.push({key:'pay',label:'找桂兰结班'});
      }
      if(gap(this.player,data.customer)<1.2&&this.order==='pending'){
        if(this.shift==='order'){
          actions.push({key:'ask',label:'是全麦吗？'});
          if(knowsUsual(this.life.state()))actions.push({key:'remember',label:'记得：一份全麦'});
        }
        if(this.shift==='fetch')actions.push({key:'serve',label:'交付全麦'},{key:'wrong-bread',label:'试拿黄油可颂'});
      }
      if(this.shift==='bag'&&gap(this.player,data.packing)<.68)actions.push({key:'bag',label:'给预订面包装袋'});
      if(this.shift==='shelve'&&gap(this.player,data.pickup)<.68)actions.push({key:'shelve',label:'放到预订取货处'});
      if(gap(this.player,data.shelf)<.80)actions.push({key:'open-shelf',label:'查看全麦价签'});
      return actions;
    }
    return [
      ...(gap(this.player,data.door)<.74?[{key:'enter-bakery',label:'进面包房'}]:[]),
      ...(gap(this.player,data.home)<.80?[{key:'enter-home',label:'进我的小屋'}]:[]),
    ];
  }
  closeConfirmation(){this.confirmation=undefined;}
  openAccount(kind:'withdraw'|'deposit',amount:number){
    if(!this.life.busy())this.confirmation={id:crypto.randomUUID(),kind,label:kind==='withdraw'?'确认取 '+amount+' 元':'确认存 '+amount+' 元',amount};
  }
  async confirm(){
    const confirmation=this.confirmation;
    if(!confirmation||this.life.busy())return false;
    const {kind,id,amount,target}=confirmation;
    const result=await this.command(kind,{id,amount,target,...(kind==='buy'?{item:'wholemeal'}:{})});
    this.record(result.ok?'confirmed-'+kind:'rejected-'+kind,result.message,result.ok?'commit':'reject');
    if(!result.ok)return true;
    this.confirmation=undefined;
    if(kind==='sleep'){
      this.minuteAnchor=this.life.state().minute;this.clockAnchor=this.elapsed;this.held=true;
      this.leg='home';this.orderWas='';this.scheduled=false;
      this.world.removeComponent(driverId,'PathFollow');
      Object.assign(this.driver,data.driverHome);
      this.driverVelocity.vx=this.driverVelocity.vy=0;
      this.driverAnim.clip='idle';
      this.startAtHome();
    }
    this.showPlace();
    return true;
  }
  async act(key:string){
    if(!this.actions().some(a=>a.key===key))return false;
    if(key==='open-bed'){
      this.confirmation={kind:'sleep',id:crypto.randomUUID(),label:'确认睡到下一清晨'};
    }else if(key==='open-shelf'){
      const unit=this.settings().economy.bakery.retailPrices.wholemeal;
      this.confirmation={kind:'buy',id:this.life.beginQuote(),label:'确认购买全麦 · '+unit+' 元',amount:1,target:'wholemeal-shelf'};
    }else if(key==='wrong-bread'){
      this.notice='周启明：这次是全麦。把可颂放回去再找找。';
      this.record(key,'未扣库存','reject');
    }else if(['leave-home','enter-home','enter-bakery','exit-bakery'].includes(key)){
      if(key==='enter-bakery'&&this.minute()<parseTime(this.settings().economy.bakery.openedAt)){
        this.notice='门牌：07:00 开门。';return true;
      }
      const place=key==='enter-home'?'home':key==='enter-bakery'?'bakery':'street';
      const location=place==='home'?'home-room':place==='bakery'?'bakery-room':'crowd-street';
      if(!(await this.command('location',{target:location})).ok)return true;
      if(key==='leave-home'&&this.held){this.clockAnchor=this.elapsed;this.held=false;}
      const pos=key==='leave-home'?data.home:key==='enter-home'?{x:data.homeExit.x,y:data.homeExit.y-.55}:
        key==='enter-bakery'?{x:data.roomExit.x,y:data.roomExit.y-.44}:data.door;
      this.moveTo(place,pos);
      this.notice=key==='enter-bakery'&&this.fulfilled==='resident-03'?'许桂兰：启明那份全麦我已经交给他了。':'';
      this.record(key,location);
    }else{
      const id=key==='pay'?'claim:'+workId(this.life.state()):undefined;
      const target=key==='pay'?workId(this.life.state()):undefined;
      const result=await this.command(key,{id,target,...(key==='serve'?{item:'wholemeal'}:{})});
      this.record(result.ok?key:'rejected-'+key,result.message,result.ok?'commit':'reject');
      if(key==='shelve'&&result.ok)Object.assign(this.parcel,{x:data.pickup.x,z:-41.57,y:1.13});
      this.showPlace();
    }
    return true;
  }

  async board(stop:string,trip:number|null){
    const s=this.life.state();
    const result=await this.command('bus-fare',{id:'fare:'+s.townDay+':'+stop+':'+trip});
    if(!result.ok)return false;
    const served=s.knowledge['resident-08']?.some(k=>s.events.some(e=>e.id===k.eventId&&e.kind==='served'&&e.townDay===s.townDay));
    this.notice=stop===dock.id?(served?data.lines.recall:data.lines.greeting):'车费已付。到站后从前门下车。';
    this.record('boarding-dialogue',this.notice,'decision');
    return true;
  }

  private route(leg:DriverLeg,points:Place[]){
    this.leg=leg;
    this.world.addComponent(driverId,{type:'PathFollow',...pathFollowAt(points,data.driverWalkingSpeed/60,{arriveRadius:.045})});
    this.driverAnim.clip='walk';
    this.record('driver-'+leg,points.map(p=>[p.x,p.y].join(',')).join(' → '));
  }

  private schedule(){
    switch(this.leg){
      case 'home':
        if(this.minute()>=data.departureMinute)
          this.route('approach',[...data.driverCorridor,data.door]);
        break;
      case 'approach':
        if(gap(this.driver,data.door)<.10){
          Object.assign(this.driver,data.roomExit);
          this.route('shop',[{x:60,y:-39.55},data.customer]);
        }
        break;
      case 'shop':
        if(gap(this.driver,data.customer)<.10){
          this.leg='counter';
          this.driverAnim.clip='idle';
          this.record('driver-counter','实际到达顾客侧');
        }
        break;
      case 'counter':
        if(this.order==='served'||this.order==='covered'){
          this.route('exit',[{x:60,y:-39.55},data.roomExit]);
        }
        break;
      case 'exit':
        if(gap(this.driver,data.roomExit)<.10){
          Object.assign(this.driver,data.door);
          this.route('station',[{x:60,y:2.45},{x:dock.x,y:2.45},{x:dock.x,y:dock.z}]);
        }
        break;
      case 'station':
        if(gap(this.driver,{x:dock.x,y:dock.z})<.10){
          this.leg='cab';
          this.driverAnim.clip='idle';
          this.record('driver-cab','步行到东站签到等待车辆');
        }
        break;
    }
  }

  postTick(){
    if((this.life.state().townDay-1)%4<2&&this.minute()<730)this.schedule();
    if(this.leg==='counter'&&!this.fulfilled&&!this.life.busy()&&!this.scheduled&&
        this.minute()>=parseTime(this.settings().economy.bakery.takeoverAt)){
      this.scheduled=true;
      const day=this.life.state().townDay;
      void this.command('takeover',{id:'order:'+day+':covered'}).then(result=>{
        if(!result.ok)this.record('takeover-rejected',result.message,'reject');
        else this.showPlace();
      });
    }
    if(this.order!==this.orderWas){
      this.orderWas=this.order;
      if(this.room&&this.order==='pending')this.notice=data.lines.order;
    }

  }
  liveDriver(){
    const {vx,vy}=this.driverVelocity;
    return {leg:this.leg,x:this.driver.x,z:this.driver.y,walking:this.driverAnim.clip==='walk',
      yaw:Math.abs(vx)+Math.abs(vy)>.001?Math.atan2(vx,vy):undefined};
  }
  snapshot(){
    const s=this.life.state();
    return {room:this.room,place:this.place,order:this.order,shift:this.shift,served:this.fulfilled==='player',
      wallet:this.cash(),bank:this.bank(),sales:s.sales[s.townDay]??0,stock:this.stock(),
      wholemeal:invCount(s.bag,'wholemeal'),energy:s.body.energy,mood:s.body.mood,
      skills:s.skills,townDay:s.townDay,realDate:s.realDate,
      driver:{leg:this.leg,x:this.driver.x,z:this.driver.y},events:[...this.events]};
  }
}
