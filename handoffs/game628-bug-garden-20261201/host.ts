import {Engine} from '@runtime/engine.js';
import {parseManifest} from '@assembly/manifest.js';
import {AssetManager,ModelAssetLoader,ImageAssetLoader} from '@assets/index.js';
import {ThreeRenderer} from '@renderer/three-renderer.js';
import {TouchInputSource} from '@net/host/touch-input.js';
import {KeyboardInputSource} from '@net/host/local-input.js';
import {QueuedInputSource} from '@net/host/queued-input.js';
import {createAnimationDriver} from '@engine/animation/driver.js';
import {IndexedDbSavePort,sealEnvelope} from '@services/save/index.js';
import {invAdd} from '@skills/tier2/inventory.js';
import {parseAssetIndex,registerAssetIndex,buildMaterialCatalog} from '@assets/asset-index.js';
import gardenScene from './art/scene.json';
import gardenIndexRaw from './art/index.json';
import gardenAnchors from './art/anchors.json';
import gardenCollision from './art/collision.json';
import gardenCamera from './art/camera.json';
import gardenLight from './art/light.json';
import {createBugs,bugsCapability,type Bugs} from './bugs.js';
import {bugSceneEntities,syncBugPresentation} from './bug-scene.js';
import {createBugSound} from './bugs-sound.js';
import {BUG_THEME} from './bug-theme.js';
import {BUG_NET_DRIVER} from './net-motion.js';
import {apolloBrocade,mountUI,validateLayoutNode,type LayoutNode} from '@ui/components/index.js';
import type {AnimState3D,Camera3D,Controllable,Light3D,Transform,Transform3D} from '@engine/protocol/components.js';
import {StorefrontStream,readJson,type StreamIndex} from './stream.js';
import {busAt,busAnchor,nextArrival,townClock,type Stop} from './transit.js';
import town from './town.json';
import {createLifeRuntime,newPort,LIFE_CODEC,LIFE_SLOT} from './life-runtime.js';
import values from './cart/gameplay-values-v0.json';
import {unpaidRent,ITEMS,initialState,validateState,type Command} from './cart/logic.js';
import {Morning} from './morning.js';
import {findDebugTrace} from '@skills/debug-trace.js';
import assembly from './bus-assembly.json';
import {TownCrowd} from './crowd.js';
import {asMinute,cases,deferred} from './schedule-runtime.js';
import {currentFrame,observeFrames,sampledFrames} from './frame-proof.js';

const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const smooth=(t:number)=>t*t*(3-2*t);
type Point={x:number;y:number;z:number};
const interpolate=(a:Point,b:Point,t:number)=>({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t),z:lerp(a.z,b.z,t)});
type Transfer={kind:'board'|'alight';started:number;ground:Point;stop:Stop;target:Stop};
type ClockMemory=Performance & {memory?:{usedJSHeapSize:number}};

async function main() {
  const root=document.getElementById('root')!;
  let stage:HTMLElement;
  let waiting:Stop|undefined;
  let aboard:Stop|undefined;
  let crossing:Transfer|undefined;
  let shift=false,sneak=false,muted=false;
  let bugs:Bugs|undefined;
  let actualSpeed=0;
  let inputLease:'bugcatch'|'fishing'='bugcatch';
  const sound=createBugSound();
  const bugQueue=new QueuedInputSource('p1');
  const query=new URLSearchParams(location.search);
  const qa=query.get('qa')==='1';
  const probe=qa?cases.find(c=>c.id===query.get('crowd')):undefined;
  let wide=query.get('wide')==='1';
  observeFrames(!!probe);
  const fixtureTime=Date.parse(query.get('at')??'2026-12-02T02:00:00.000Z');
  const now=()=>qa?fixtureTime:Date.now();
  if(!Number.isSafeInteger(now()))throw Error('Invalid fixture timestamp');
  const date=new Intl.DateTimeFormat('sv-SE',{timeZone:values.clock.prototypeTimeZone}).format(now());
  const fullPractice=query.get('bag')==='full';
  const storage=fullPractice?new IndexedDbSavePort({ns:qa?'game628-bug-garden-r1-full-life-qa':'game628-bug-garden-r1-full-life',ls:null,strictRead:true}):newPort(qa);
  let writeFault:'before'|'after'|undefined;
  const port={
    read:storage.read.bind(storage),list:storage.list.bind(storage),remove:storage.remove.bind(storage),
    async write(...args:Parameters<typeof storage.write>){
      const fault=writeFault;writeFault=undefined;
      if(fault==='before')throw Error('QA: SavePort rejected this write');
      await storage.write(...args);
      if(fault==='after')throw Error('QA: SavePort response was lost');
    },
  };
  let birthday=31;
  const firstVisit=!(await port.list()).length;
  if(!(await port.list()).length){
    birthday=await new Promise<number>(resolve=>{
      const tree=(day:number):LayoutNode=>({id:'profile-setup',type:'Screen',props:{center:true},children:[
        {id:'profile-setup-panel',type:'Panel',props:{},layout:{padding:24,gap:12},children:[
          {id:'profile-title',type:'Label',props:{text:'小花园 · 捕虫美术候选',size:'lg',bold:true}},
          {id:'birthday',type:'Slider',props:{label:'生日号',min:1,max:31,step:1,value:day,action:'birthday'}},
          {id:'profile-start',type:'Button',props:{label:'走进花园（独立存档）',action:'profile-start',kind:'primary'}},
        ]},
      ]});
      let day=31;
      const setup=mountUI(root,tree(day),{},BUG_THEME,{enqueueAction:(action,arg)=>{
        if(action==='birthday'){
          const n=Number(arg?.arg);
          if(Number.isInteger(n)&&n>=1&&n<=31)day=n;
        }
        if(action==='profile-start'){void sound.unlock();setup();resolve(day);}
      }});
    });
  }
  if(fullPractice&&firstVisit){
    const seed=initialState(date,'bug-rework-full',birthday);seed.config.bagSlots=seed.bag.slots=4;
    invAdd(seed.bag,'wholemeal',1);seed.hostTime=now();validateState(seed);
    await port.write(LIFE_SLOT,sealEnvelope(seed,LIFE_CODEC,now()));
  }
  const life=await createLifeRuntime({port,now,realDate:date,birthday});
  if(firstVisit){
    const opened=await life.dispatch('location',{target:'crowd-street',day:life.state().townDay,minute:life.state().minute});
    if(!opened.ok)throw Error(opened.message);
  }
  if(probe){
    const minute=asMinute(probe.time);
    const clock=await life.dispatch('clock',{id:'crowd-fixture-clock:'+probe.id,day:1,minute});
    const place=await life.dispatch('location',{id:'crowd-fixture-place:'+probe.id,day:1,minute,target:'crowd-street'});
    if(!clock.ok||!place.ok)throw Error('Crowd fixture could not be opened');
  }
  let time=0;
  let account=false,profile=false,boarding=false;
  let touch:TouchInputSource|undefined;
  let speed=0;
  let peakHeap:number|undefined;
  let peakGeometries=0,peakTextures=0;
  let near:Stop|undefined;
  let disposed=false;
  let map=false;
  let pose=busAt(time);
  let message='花丛里有振翅声，树皮上偶尔传来窸窣声。';
  let morning:Morning;
  const busEvents:{event:string;station:string;time:number;clock:string;playerX:number}[]=[];
  const log=(event:string,station:string)=>{
    busEvents.push({event,station,time,clock:townClock(time),playerX:player.x});
    if(busEvents.length>160)busEvents.shift();
  };
  const modelLoader=new ModelAssetLoader(),imageLoader=new ImageAssetLoader();
  const assets=new AssetManager({load:descriptor=>descriptor.kind==='model'||descriptor.kind==='skeletal-animation'?modelLoader.load(descriptor):imageLoader.load(descriptor)});
  const gardenIndex=parseAssetIndex(gardenIndexRaw);
  registerAssetIndex(assets,gardenIndex);
  const [index,manifest]=await Promise.all([readJson<StreamIndex>('/stream-index.json'),readJson('/world.json')]);
  for(const [key,{src}] of Object.entries(index.assets))assets.register({key,src,kind:'model'});
  const bugAssets=await readJson('/art/bug-net-index-v2.json');
  registerAssetIndex(assets,parseAssetIndex(bugAssets));
  await assets.load('bug/traveler-net-v2');
  await Promise.all(gardenIndex.assets.filter(a=>a.status==='filled'&&(a.type==='mesh'||a.type==='texture')).map(a=>assets.load(a.id)));
  const keymap={
    KeyW:{dy:-1},ArrowUp:{dy:-1},KeyS:{dy:1},ArrowDown:{dy:1},
    KeyA:{dx:-1},ArrowLeft:{dx:-1},KeyD:{dx:1},ArrowRight:{dx:1},
  } as const;
  const keyboard=new KeyboardInputSource('p1',window,keymap);
  const engine:Engine=new Engine({tickRate:60,input:{commandsForTick:tick=>{
    const commands=keyboard.commandsForTick(tick);
    const active=bugs?.read();
    const owner=map||account||profile||morning.confirmation||crowd.speaking?'menu':aboard||crossing||morning.place!=='street'?'interaction':inputLease;
    const face=world.getComponent<{type:'FaceDir';x:number;y:number}>('player','FaceDir')!;
    bugs?.step({day:life.state().townDay,minute:morning.minute(),owner,stance:sneak?'sneak':shift?'run':'walk',crouching:sneak,
      pose:{x:player.x,z:player.y,y:0,fx:face.x,fz:face.y,speed:actualSpeed}});
    walking.speed=(sneak?.52:shift?town.motion.run:town.motion.walk)/60;
    const events=bugQueue.commandsForTick(tick).flatMap(c=>c.actions??[]);
    morning.preTick(tick/60);
    const drag=touch?.commandsForTick(tick)[0]?.move;
    const move=aboard||crossing||map||account||profile||morning.confirmation||crowd.speaking||life.busy()||active?.swing.tick||active?.delivery==='pending'||inputLease!=='bugcatch'
      ?{dx:0,dy:0}:drag&&(drag.dx||drag.dy)?drag:commands[0]?.move??{dx:0,dy:0};
    return [{playerId:'p1',tick,move,actions:events}];
  }}});
  (manifest as {capabilities:string[]}).capabilities.push('t2-animation-driver');
  const blueprint=parseManifest(manifest);
  blueprint.capabilities.push(bugsCapability);
  // The garden consumes the existing town player/clock/Inventory contracts, while
  // its static scene, collision and assets have their own explicit data sources.
  // Remove the old platform/road/store presentation and colliders from this copy.
  const originalPresentation=['Model3D','Mesh3D','WorldUI3D','Sky3D','Fog3D','Post3D','Material3D','Glow3D','Decal3D','Line3D','Pivot3D','Anim3D'];
  for(const [id,parts] of Object.entries(blueprint.entities)){
    if(id==='player'||id==='camera'||id==='sun'||id==='ambient')continue;
    const row=parts as Record<string,unknown>;
    for(const component of originalPresentation)delete row[component];
    delete row.Shape;delete row.Mass;
    if(row.Light3D)delete row.Light3D;
  }
  Object.assign(blueprint.entities,gardenScene.entities,gardenCollision.entities,gardenLight.entities);
  const creatures=bugSceneEntities();
  for(const key of Object.keys(creatures))if(/^bug-flower-(stem|petal|heart)-/.test(key))delete creatures[key];
  Object.assign(blueprint.entities,creatures);
  Object.assign(blueprint.entities.camera.Camera3D!,gardenCamera.Camera3D);
  const limits=gardenAnchors.bounds;
  blueprint.entities.player.Bounds={minX:limits.minX,maxX:limits.maxX,minY:limits.minZ,maxY:limits.maxZ};
  blueprint.entities.player.Model3D!.modelKey='bug/traveler-net-v2';
  delete blueprint.entities.player.AnimState3D;
  delete blueprint.entities.player.WorldUI3D;
  blueprint.entities.player.AnimationDriver3D=structuredClone(BUG_NET_DRIVER) as any;
  blueprint.entities.player.AnimationDriverPlayback3D=createAnimationDriver(BUG_NET_DRIVER) as any;
  engine.load(blueprint);
  const world=engine.world;
  if(query.get('trace')==='1'){
    world.createEntity('morning-debug');
    world.addComponent('morning-debug',{type:'DebugTrace',events:[],max:160});
  }
  morning=new Morning(world,life,townClock);
  const player=world.getComponent<Transform>('player','Transform')!;
  morning.restore();
  Object.assign(player,{x:gardenAnchors.spawn.x,y:gardenAnchors.spawn.z});
  Object.assign(world.getComponent('player','FaceDir')!,{x:gardenAnchors.spawn.fx,y:gardenAnchors.spawn.fz});
  bugs=await createBugs({world,life,port:new IndexedDbSavePort({ns:(qa?'game628-bug-garden-r1-world-qa':'game628-bug-garden-r1-world')+(fullPractice?'-full':''),ls:null,strictRead:true}),now,sessionId:'park-'+crypto.randomUUID(),enqueue:(name,arg)=>bugQueue.enqueueAction(name,{arg})});
  const restored=bugs.restorePose();
  Object.assign(player,restored?{x:restored.x,y:restored.z}:{x:gardenAnchors.spawn.x,y:gardenAnchors.spawn.z});
  if(restored)Object.assign(world.getComponent('player','FaceDir')!,{x:restored.fx,y:restored.fz});
  if(probe){
    const start=probe.id==='morning-bakery'?{x:55.8,y:2.45}:
      probe.id==='dusk-park'?{x:297.5,y:19.4}:{x:101.1,y:2.55};
    Object.assign(player,start);
  }
  time=morning.time();
  pose=busAt(time);
  const crowd=new TownCrowd(world,morning,probe);
  const walking=world.getComponent<Controllable>('player','Controllable')!;
  const bus=world.getComponent<Transform3D>('bus','Transform3D')!;
  const doors=world.getComponent<AnimState3D>('bus','AnimState3D')!;
  const camera=world.getComponent<Camera3D>('camera','Camera3D')!;
  const sun=world.getComponent<Light3D>('sun','Light3D')!;
  const ambient=world.getComponent<Light3D>('ambient','Light3D')!;
  const ambientDay=ambient.intensity;
  let lightingMinute=-1;
  Object.assign(bus,{x:pose.x,z:pose.z,rotY:pose.yaw});
  Object.assign(camera,gardenCamera.Camera3D);
  const stream=new StorefrontStream(world,assets,index);
  const typeLabel=(id:string,text:string,size:number,bold=false):LayoutNode=>({
    type:'Label',id,props:{text,size,bold,color:'text'},
  });
  const button=(id:string,text:string,action:string,disabled=false):LayoutNode=>({
    type:'Button',id,props:{label:text,action,disabled,shape:'pill',kind:'primary'},layout:{minHeight:44,minWidth:44},
  });
  const eta = (stop:Stop)=>{
    const arrival=nextArrival(time,stop);
    return arrival===undefined?'今日末班已过，可步行回程':'下一班 '+townClock(arrival);
  };
  function layout():LayoutNode {
    const canBoard=near?.id===pose.station&&pose.boardable&&!aboard&&!crossing&&morning.cash()>=morning.settings().economy.bus.fare;
    const actions=!aboard&&!crossing&&!map&&!account&&!profile?morning.actions():[];
    const s=life.state(),narrow=window.innerWidth<1100;
    const bug=bugs!.read();
    const summary=morning.snapshot();
    const pending=morning.confirmation;
    const nearby=!actions.length&&!near&&!aboard&&!crossing&&!map?crowd.lounge():undefined;
    const footer:LayoutNode[]=[
      ...(morning.place==='street'&&!aboard&&!crossing?[
        button('bug-equip',bug.equipped?'收网 [Q]':'拿网 [Q]','bug-equip',bug.swing.tick>0||!!bug.held),
        button('bug-swing','挥网 [J]','bug-swing',!bug.equipped||bug.swing.tick>0||!!bug.held),
      ]:[]),
      ...actions.map(({key,label})=>button(key,label,key)),
      ...(nearby?[button('resident-greeting','和'+crowd.name(nearby)+'打招呼','resident-greeting')]:[]),
      ...(near&&!aboard&&!crossing?[button('wait',waiting?'取消候车':'等下一班','wait',!canBoard&&nextArrival(time,near)===undefined)]:[]),
      ...(canBoard?[button('board','前往'+targetStop(),'board',life.busy())]:[]),
    ];
    function targetStop(){return town.stops.find(stop=>stop.id===pose.target)!.label;}
    const panels:LayoutNode[]=[];
    if(pending){
      if(pending.kind==='buy')panels.push(typeLabel('retail-detail','全麦面包 · 库存 '+summary.stock+' · 随身 '+summary.wholemeal,15));
      panels.push(button('confirm',pending.label,'confirm',life.busy()),button('dismiss','取消','dismiss',life.busy()));
    }else if(crowd.speaking){
      const resident=crowd.speaking;
      const rel=s.relations.find(r=>r.from==='player'&&r.to===resident);
      panels.push(typeLabel('resident-dialogue',crowd.name(resident)+' · 熟悉 '+(rel?.familiarity??0),17,true),
        button('resident-close','结束交谈','resident-close',life.busy()));
    }else if(account){
      panels.push(typeLabel('ledger-summary','可用零钱 '+summary.wallet+' 元 · 银行 '+summary.bank+' 元',18,true),
        button('request-withdraw','取款 40 元','request-withdraw',life.busy()),
        button('request-deposit','存款 40 元','request-deposit',life.busy()),
        ...(unpaidRent(s).length?[button('rent-due','缴付 '+unpaidRent(s)[0]+' 房租','rent-due',life.busy())]:[]),
        button('save-exit','保存并退出','save-exit',life.busy()),
        button('close-panel','返回场景','close-panel',life.busy()));
    }else if(profile){
      const p=s.personality,a=s.attributes,rank=(xp:number)=>s.config.values.player.skills.rankThresholds.filter(t=>xp>=t).length-1;
      const names={preparation:'备餐',service:'接待',bikeRepair:'修车',animalCare:'动物照料',fishing:'钓鱼',chess:'国际象棋',alcoholTolerance:'酒量'};
      if(bug.held)panels.push(typeLabel('bug-held-state',bug.delivery==='full'?'网里还留着虫 · 上次入包时背包已满':'网里还留着虫 · 等待确认入包',15,true),
        button('bug-retry','重试放入背包','bug-retry',bug.delivery==='pending'),
        button('bug-release','放回原处','bug-release',bug.delivery!=='full'));
      panels.push(typeLabel('profile-base','生日 '+s.birthday+' 号 · 细心 '+p.carefulness+' · 好奇 '+p.curiosity+' · 外向 '+p.sociability,14),
        typeLabel('profile-attributes','知识 '+a.knowledge+' · 力量 '+a.strength+' · 体力 '+a.endurance,14),
        typeLabel('profile-skills',Object.entries(s.skills).map(([k,xp])=>names[k as keyof typeof names]+' '+xp+' XP'+(xp?'（'+rank(xp)+'档）':'')).join(' · '),14),
        typeLabel('profile-inventory','背包 '+s.bag.items.length+'/'+s.bag.slots+' 格 · '+s.bag.items.map(item=>(ITEMS[item.kind]?.name??item.kind)+' ×'+item.count).join(' / '),14),
        typeLabel('profile-relations',s.relations.filter(rel=>rel.from==='player').map(rel=>s.people.find(p=>p.id===rel.to)?.name+' · 熟悉 '+rel.familiarity).join(' ｜ ')||'还没和街坊见面。',14),
        typeLabel('profile-preferences','留存积蓄 '+s.preferences.spendVsSave+' · 社区投入 '+s.preferences.ownTimeVsCommunity,14),
        button('save-priority','调整积蓄取向','save-priority',life.busy()),button('community-priority','调整社区取向','community-priority',life.busy()),
        ...(summary.wholemeal?[button('eat','吃一份全麦','eat',life.busy())]:[]),
        button('close-panel','返回场景','close-panel',life.busy()));
    }
    const hint=morning.place==='home'?'向下走到门口，按 E 出门。':morning.room?'靠近柜台和取货位，按 E 互动。':aboard?'目的站 '+aboard.label+' · 开门后下车':
      crossing?(crossing.kind==='board'?'正在上车':'正在下车'):
      waiting?(pose.station===waiting.id?
        (pose.boardable?'车门已开，请选目的站':pose.clip==='Doors_Close'?'本班正在关门':'车辆在站，等待开门'):
        eta(waiting)+' · '+waiting.label):
      near?near.label+' · '+eta(near):message;
    return {id:'town',type:'Screen',props:{fill:true},layout:{direction:'column'},children:[
      {id:'toolbar',type:'Panel',props:{},layout:{direction:narrow?'column':'row',align:narrow?'stretch':'center',gap:narrow?4:14,padding:narrow?7:12},children:[
        typeLabel('header',fullPractice?'花园捕虫 · 满包练习':'捕虫小花园',24,true),
        typeLabel('clock','现实 '+summary.realDate+' · 镇内第 '+summary.townDay+' 日 '+townClock(time),narrow?14:17,true),
        typeLabel('wallet','背包 '+bug.bag.used+'/'+bug.bag.capacity+' · '+(bug.equipped?'网已拿起':'生活随行'),15,true),
        ...(summary.energy<=s.config.values.player.states.energy.tiredAtOrBelow?[typeLabel('tired','有些累了',14)]:[]),
        {id:'tabs',type:'Panel',props:{bare:true},layout:{direction:'row',gap:7},children:[
          button('account-button','随身账户','account'),button('profile-button','档案与背包','profile'),button('bug-sound',muted?'声音：关':'声音：开','bug-sound'),
          ...(!narrow?[button('aspect-button',wide?'切到 16:9':'切到 21:9','aspect')]:[]),
          // The independent garden does not advertise a formal town travel connection.
        ]},
      ]},
      {id:'town-stage',type:'Panel',props:{bare:true},layout:{flex:1}},
      ...(morning.notice?[{id:'notice',type:'Panel' as const,props:{bg:'raised' as const},layout:{padding:8},children:[typeLabel('notice-text',morning.notice,17,true)]}]:[]),
      {id:'footer',type:'Panel',props:{},layout:{direction:narrow||panels.length?'column':'row',align:narrow||panels.length?'stretch':'center',gap:7,padding:narrow?7:12},children:[
        ...(!panels.length?[typeLabel('controls','Q 拿网 · 按住 C 轻步 · J 挥网 · Shift 跑步',14),...footer]:panels),
      ]},
    ]};
  }
  function updateUi() {
    ui.update(layout());
    const overlay=document.getElementById('overview')!;
    overlay.hidden=!map;
  }
  const model=layout();
  const issues=validateLayoutNode(model);
  if(issues.length)throw Error(JSON.stringify(issues));
  const ui=mountUI(root,model,{},BUG_THEME,{enqueueAction:name=>{
    if(name==='bug-sound'){void sound.unlock();muted=!muted;sound.mute(muted);updateUi();return;}
    if(name==='bug-equip'||name==='bug-swing'){void sound.unlock();bugs!.action(name==='bug-equip'?'equip':'swing');return;}
    if(name==='bug-retry'||name==='bug-release'){profile=false;bugs!.action(name==='bug-retry'?'retry':'release');updateUi();return;}
    if(name==='aspect'){wide=!wide;fit();updateUi();return;}
    if(name==='resident-close'){crowd.closeTalk();updateUi();return;}
    if(name==='resident-greeting'){greet();return;}
    if(crowd.speaking)return;
    if(name==='map'){map=!map;updateUi();return;}
    if(life.busy())return;
    if(name==='wait'){waitOrBoard(false);return;}
    if(name==='board'){waitOrBoard(true);return;}
    if(name==='account'||name==='profile'){
      if(morning.confirmation)return;
      account=name==='account'&&!account;profile=name==='profile'&&!profile;updateUi();return;
    }
    if(name==='close-panel'||name==='dismiss'){morning.closeConfirmation();account=false;profile=false;updateUi();return;}
    if(name==='request-withdraw'||name==='request-deposit'){
      morning.openAccount(name==='request-withdraw'?'withdraw':'deposit',values.acceptance.withdrawAmount);updateUi();return;
    }
    if(name==='save-exit'){
      void bugs!.flush().then(()=>morning.command('clock')).then(result=>{if(result.ok)location.reload();else updateUi();});
      return;
    }
    if(name==='rent-due'){
      const month=unpaidRent(life.state())[0];
      if(month)morning.confirmation={kind:'pay-rent',id:'rent-payment:'+month,target:month,
        label:'确认付 '+month+' 房租 · '+morning.settings().economy.rent.amount+' 元'};
      updateUi();return;
    }
    if(name==='confirm'){void morning.confirm().then(()=>{account=false;afterAction();});return;}
    if(name==='eat'){void morning.command('use',{item:'wholemeal'}).then(afterAction);return;}
    if(name==='save-priority'||name==='community-priority'){
      const target=name==='save-priority'?'spendVsSave':'ownTimeVsCommunity';
      const next=(life.state().preferences[target]+25)%125;
      void morning.command('preference',{target,amount:next}).then(afterAction);return;
    }
    interactWithBakery(name);
  }});
  stage=document.getElementById('town-stage')!;
  touch=new TouchInputSource('p1',stage,{mode:'drag',deadZone:6,range:50});
  const surface=document.createElement('div');
  surface.className='town-world-surface';surface.id='bug-world-surface';surface.tabIndex=0;surface.setAttribute('aria-label','小花园，WASD行走，C轻步，Q拿网，J挥网');
  stage.append(surface);
  function fit(){
    const width=stage.clientWidth,height=stage.clientHeight;
    if(innerWidth<680&&!wide){surface.style.width=width+'px';surface.style.height=height+'px';return;}
    const columns=wide?21:16;
    const unit=Math.max(1,Math.floor(Math.min(width/columns,height/9)));
    surface.style.width=columns*unit+'px';surface.style.height=9*unit+'px';
  }
  fit();
  const stageResize=new ResizeObserver(fit);
  stageResize.observe(stage);
  const renderer=new ThreeRenderer({width:surface.clientWidth,height:surface.clientHeight,assets,
    dprCap:1.35,shadowMapSize:2048,background:0xc9d6bb,materials:buildMaterialCatalog(gardenIndex)});
  // Pure render projection runs immediately before the existing renderer, so insect poses
  // and the fixed-tick D1 character sample use the same committed state (no RAF of lag).
  engine.attachRenderer({init:target=>renderer.init(target as HTMLElement),sync:readOnly=>{
    syncBugPresentation(world,bugs!.read(),{playerId:'player',sneak,moving:actualSpeed>.001,run:shift&&!sneak});
    renderer.sync(readOnly);
  },destroy:()=>renderer.destroy()},surface);
  function waitOrBoard(canUseDefault:boolean) {
    if(!near||aboard||crossing||map||account||profile||morning.confirmation||life.busy())return;
    if(canUseDefault&&pose.boardable&&pose.station===near.id){
      if(morning.cash()<morning.settings().economy.bus.fare){message='车费为 '+morning.settings().economy.bus.fare+'，也可以步行前往公园。';return;}
      const target=town.stops.find(stop=>stop.id===pose.target);
      if(!target||target.id===near.id)return;
      crossing={kind:'board',started:time,stop:near,target,ground:{x:player.x,y:0,z:player.y}};
      waiting=undefined;
      log('board-start',near.id);
    }else if(waiting===near){
      waiting=undefined;
    }else{
      waiting=near;
      log('wait',near.id);
    }
    updateUi();
  }
  function transfer(pass:Transfer) {
    const threshold=busAnchor(pose,assembly.anchors.front_threshold);
    const seat=busAnchor(pose,[.0,.43,3.45]);
    const f=Math.min(1,(time-pass.started)/town.route.boardingSeconds);
    const [a,b]=pass.kind==='board'?[pass.ground,seat]:[seat,pass.ground];
    const point=f<.5?interpolate(a,threshold,smooth(f*2)):interpolate(threshold,b,smooth(f*2-1));
    if(f<1)return point;
    if(pass.kind==='board'){
      if(!boarding){
        boarding=true;
        void morning.board(pass.stop.id,pose.trip).then(ok=>{
          crossing=undefined;boarding=false;
          if(ok){aboard=pass.target;log('board',pass.stop.id);}
          else world.removeComponent('player','Transform3D');
        });
      }
      return seat;
    }
    crossing=undefined;
    aboard=undefined;
    player.x=pass.ground.x;player.y=pass.ground.z;
    world.removeComponent('player','Transform3D');
    log('alight',pass.stop.id);
    morning.notice='';
    message='可在站牌等回程，也可沿人行道走回梧桐街。';
    return undefined;
  }
  function afterAction(){
    viewX=lastX=player.x;
    viewZ=player.y;
    viewYaw=0;
    speed=0;
    updateUi();
  }
  function interactWithBakery(action?:string){
    if(aboard||crossing||map||account||profile||morning.confirmation||life.busy())return false;
    const key=action??morning.actions()[0]?.key;
    if(!key)return false;
    const place=morning.place;
    void morning.act(key).then(()=>{
      if(place!==morning.place)afterAction();
      else updateUi();
    });
    return true;
  }
  function greet(){
    if(account||profile||map||near||aboard||crossing||morning.confirmation||life.busy())return false;
    const id=crowd.lounge();
    if(!id||!crowd.talk(id))return false;
    void morning.command('greet',{id:'street-greeting:'+life.state().townDay+':'+id,target:id}).then(updateUi);
    updateUi();
    return true;
  }
  const pressed=(e:KeyboardEvent)=>{
    if(e.code.startsWith('Shift'))shift=true;
    const target=e.target as HTMLElement|null;
    if(target?.closest('input,textarea,select,[contenteditable=true]'))return;
    if(e.code==='KeyC'){sneak=true;e.preventDefault();}
    if((e.code==='KeyQ'||e.code==='KeyJ')&&!e.repeat&&!map&&!account&&!profile&&!morning.confirmation&&!crowd.speaking&&!aboard&&!crossing&&morning.place==='street'&&inputLease==='bugcatch'){
      void sound.unlock();bugs!.action(e.code==='KeyQ'?'equip':'swing');e.preventDefault();
    }
    // Garden candidate has no admitted bakery/bus scene; its old E route stays closed.
    if(e.code==='Escape'&&!life.busy()&&crowd.speaking){crowd.closeTalk();updateUi();return;}
    if(e.code==='Escape'&&!life.busy()&&(map||account||profile||morning.confirmation)){map=false;account=false;profile=false;morning.closeConfirmation();updateUi();}
  };
  const released=(e:KeyboardEvent)=>{if(e.code.startsWith('Shift'))shift=false;if(e.code==='KeyC')sneak=false;};
  const blur=()=>{shift=false;sneak=false;};
  window.addEventListener('keydown',pressed);
  window.addEventListener('keyup',released);
  window.addEventListener('blur',blur);
  let lastX=player.x,lastZ=player.y,lastTime=0,uiTime=-1,lastWorldTick=world.getVersion();
  let lastStation:string|null=pose.station;
  let attachPose:Transform3D|undefined;
  let viewX=player.x,viewZ=player.y,viewYaw=0;
  const off=engine.subscribe(()=>{
    morning.postTick();
    const tick=world.getVersion();
    time=morning.time();
    const elapsed=tick/engine.tickRate;
    const dt=Math.max(0,elapsed-lastTime);
    const next=busAt(time);
    if(next.station!==lastStation){
      if(next.station)log('arrive',next.station);
      else if(lastStation)log(next.moving?'depart':'service-closed',lastStation);
      lastStation=next.station;
    }
    pose=next;
    Object.assign(bus,{x:pose.x,z:pose.z,rotY:pose.yaw});
    if(doors.clip!==pose.clip)doors.clip=pose.clip;
    if(aboard&&pose.station===aboard.id&&pose.alightable&&!crossing){
      crossing={kind:'alight',started:time,stop:aboard,target:aboard,ground:busAnchor(pose,assembly.anchors.front_boarding_ground)};
      log('alight-start',aboard.id);
    }
    const position=crossing?transfer(crossing):aboard?busAnchor(pose,[0,.43,3.45]):undefined;
    if(position){
      if(!attachPose||!world.getComponent('player','Transform3D')){
        world.addComponent('player',{type:'Transform3D',...position,rotY:pose.yaw});
        attachPose=world.getComponent<Transform3D>('player','Transform3D');
      }
      if(attachPose)Object.assign(attachPose,position,{rotY:pose.yaw});
    }
    const x=position?.x??player.x;
    const z=position?.z??player.y;
    const simulatedTicks=world.getVersion()-lastWorldTick;
    actualSpeed=simulatedTicks>0?Math.hypot(x-lastX,z-lastZ)/simulatedTicks:actualSpeed;
    lastWorldTick=world.getVersion();lastZ=z;
    if(dt>0){
      const measured=(x-lastX)/dt;
      const damping=Math.min(1,dt*12);
      speed=lerp(speed,measured,damping);
      lastX=x;lastTime=elapsed;
      viewX=lerp(viewX,x+Math.max(-3,Math.min(3,speed*.28)),Math.min(1,dt*6));
      viewZ=lerp(viewZ,z,Math.min(1,dt*6));
      const doorView=Math.abs(x-town.stops[0].x)<6 && (waiting===town.stops[0] ||
        pose.station===town.stops[0].id && (near===town.stops[0] || !!crossing));
      viewYaw=lerp(viewYaw,doorView&&!morning.room?2.08:0,Math.min(1,dt*3));
    }
    const interior=morning.place!=='street';
    // Authored full-garden camera is the normal play camera, not a diagnostic close-up.
    Object.assign(camera,gardenCamera.Camera3D);
    const ride=aboard??(crossing?.kind==='board'?crossing.target:undefined);
    // Independent garden has no town street/storefront stream.
    const minute=morning.minute();
    // Art candidate uses its authored outdoor daylight; the town clock still advances.
    // No crowd admission or street streaming in this separate garden preview.
    const bugView=bugs!.read();
    sound.update(bugView,{x:player.x,z:player.y,speed:actualSpeed,sneak,run:shift&&!sneak},!map&&!account&&!profile&&!crowd.speaking);
    const render=renderer.readStats();
    peakGeometries=Math.max(peakGeometries,render.geometries);
    peakTextures=Math.max(peakTextures,render.textures);
    near=!position?town.stops.find(stop=>Math.hypot(stop.x-player.x,stop.z-player.y)<=town.route.boardRadius):undefined;
    if(waiting&&near!==waiting)waiting=undefined;
    const heap=(performance as ClockMemory).memory?.usedJSHeapSize;
    if(heap!==undefined)peakHeap=Math.max(peakHeap??0,heap);
    if(uiTime<0||elapsed-uiTime>=.15){uiTime=elapsed;updateUi();}
  });
  Object.defineProperty(window,'townSlice',{value:()=>({
    time,x:player.x,z:player.y,visibleX:attachPose&&world.getComponent('player','Transform3D')?attachPose.x:player.x,
    speed,clock:townClock(time),trace:findDebugTrace(world)?.events.slice(),morning:morning.snapshot(),bus:{...pose},near:near?.id,waiting:waiting?.id,aboard:aboard?.id,crossing:crossing?.kind,
    peakHeap,peakGeometries,peakTextures,viewYaw,stream:stream.snapshot(),events:[...busEvents],models:renderer.readStats().models,
    permanent:{player:!!world.getComponent('player','Transform'),bus:!!world.getComponent('bus','Model3D'),
      curb:!!world.getComponent('road-curb','Shape'),passes:town.street.passages.every(p=>!!world.getComponent(p.id,'Mesh3D'))},
  })});
  if(qa)Object.defineProperty(window,'lifeValuesQA',{value:{
    read:life.read,
    checkpoint:(minute:number)=>life.dispatch('clock',{day:life.state().townDay,minute}),
    dispatch:(kind:string,arg:Partial<Command>)=>morning.command(kind,arg),
    fault:(type:'before'|'after')=>{writeFault=type;},
  }});
  if(qa)Object.defineProperty(window,'townCrowdQA',{value:{
    frame:currentFrame,frames:sampledFrames,report:()=>crowd.report(),leave:(id:string)=>crowd.leaveFixture(id),deferred,
  }});
  if(qa)Object.defineProperty(window,'bugExperienceQA',{value:{
    read:()=>bugs!.read(),pose:()=>({x:player.x,z:player.y,face:world.getComponent('player','FaceDir')}),life:life.read,
    flush:async()=>{await bugs!.flush();const saved=await morning.command('clock');if(!saved.ok)throw Error(saved.message);},sound:()=>sound.read(),camera:()=>({...camera}),
    owner:(owner:'bugcatch'|'fishing')=>{inputLease=owner;},
    uiIssues:()=>validateLayoutNode(layout()),
    animation:()=>world.getComponent('player','AnimationDriverPlayback3D'),
    inspect:()=>({worldVersion:world.getVersion(),surface:{w:surface.clientWidth,h:surface.clientHeight},stats:renderer.readStats(),animationDiagnostics:renderer.getAnimationDiagnostics(),staticSceneEntities:Object.keys(gardenScene.entities),modelEntities:[...world.query('Model3D')].map(([id])=>id)}),
  }});
  surface.focus();
  engine.start();
  window.addEventListener('pagehide',()=>{
    if(disposed)return;disposed=true;off();engine.stop();keyboard.dispose();
    window.removeEventListener('keydown',pressed);window.removeEventListener('keyup',released);window.removeEventListener('blur',blur);
    stageResize.disconnect();touch?.dispose();bugs?.dispose();sound.dispose();life.dispose();stream.dispose();renderer.destroy();assets.clear();ui();
  },{once:true});
}
void main().catch(error=>{
  console.error('[town:mount-reject]',error);
  const root=document.getElementById('root')!;
  root.textContent='梧桐街试玩未能启动。请刷新。';
});
