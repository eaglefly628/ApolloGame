export const homeBounds={minX:46.58,maxX:57.78,minY:-64.60,maxY:-58.74};
const yardCamera={mode:'orbit',projection:'perspective',fov:44,yaw:.12,pitch:.55,
  distance:7.25,pivotX:55.43,pivotY:.68,pivotZ:-62.13};
export const inYard=(x)=>x>52.92;

const grid=.25;
const origin={x:46.6,z:-64.6};
const chair={id:'stool',label:'圆木凳',entity:'r4-stool',proxy:'home-proxy-stool-footprint',
  width:.55,depth:.565,x:49.4,z:-62.155,shadow:'r4-stool-shadow',children:[]};
const table={id:'table',label:'木桌',entity:'r4-worktop',proxy:'home-proxy-worktop-footprint',
  width:1.27,depth:.76,x:49.4,z:-62.68,shadow:'r4-table-shadow',
  children:['r4-plant-table','home-keepsake-cup']};
const props={stool:chair,table};
const layoutLimits={minX:46.7,maxX:52.75,minZ:-64.61,maxZ:-59.39};
const reserved=[
  {x:49.03,z:-59.95,width:1.25,depth:1.25}, // street doorway
  {x:52.43,z:-61.64,width:1.29,depth:1.30}, // yard doorway
  {x:48.92,z:-61.10,width:.84,depth:.42}, // sofa approach / spawn lane
  {x:47.215,z:-64.415,width:1.23,depth:.59},
  {x:47.08,z:-61.96,width:.94,depth:2.12},
  {x:51.68,z:-64.10,width:2.35,depth:1.15},
];

function isPose(p) {
  return p && Object.getPrototypeOf(p)===Object.prototype
    && Object.keys(p).length===3 && Number.isInteger(p.i)&&Number.isInteger(p.j)
    && Number.isInteger(p.q)&&p.q>=0&&p.q<4;
}

function footprint(id,p) {
  const def=props[id];
  const x=p?origin.x+p.i*grid:def.x;
  const z=p?origin.z+p.j*grid:def.z;
  const q=p?.q??0;
  const width=q%2?def.depth:def.width;
  const depth=q%2?def.width:def.depth;
  return {x,z,q,width,depth};
}

function overlap(a,b,pad=0) {
  return Math.abs(a.x-b.x)<(a.width+b.width)/2+pad
    && Math.abs(a.z-b.z)<(a.depth+b.depth)/2+pad;
}

function allowed(id,p,layout,player) {
  if(!Object.hasOwn(props,id)||!isPose(p))return false;
  const a=footprint(id,p);
  if(a.x-a.width/2<layoutLimits.minX||a.x+a.width/2>layoutLimits.maxX
    ||a.z-a.depth/2<layoutLimits.minZ||a.z+a.depth/2>layoutLimits.maxZ)return false;
  if(reserved.some(b=>overlap(a,b,.04)))return false;
  if(Object.keys(props).some(other=>other!==id&&overlap(a,footprint(other,layout[other]),.06)))return false;
  return !player||!overlap(a,{x:player.x,z:player.y,width:.5,depth:.5},.07);
}

export function validFurniture(layout) {
  if(layout===undefined)return true;
  return layout && Object.getPrototypeOf(layout)===Object.prototype
    && Object.entries(layout).every(([id,pose])=>allowed(id,pose,layout));
}

export function commitFurniture(state,command) {
  if(state.location!=='home-room')throw Error('请回小屋再布置。');
  const id=command.target;
  const {pose,previous}=JSON.parse(command.item);
  const current=state.homeFurniture??{};
  if(JSON.stringify(current[id]??null)!==JSON.stringify(previous))throw Error('家具已变动，请重新选位置。');
  if(!allowed(id,pose,current))throw Error('这里放不下。');
  state.homeFurniture={...current,[id]:pose};
  return '布置已保存';
}

export class HomeRoom {
  constructor() {
    this.active=false;
    this.id=null;
    this.pending=false;
    this.notice='';
    this.rendered=null;
  }

  isYard(place,player) {return place==='home'&&inYard(player.x);}

  camera(camera,inside,player,placementCamera) {
    if(!inside)return;
    if(inYard(player.x))Object.assign(camera,yardCamera);
    else if(this.active)Object.assign(camera,{...placementCamera,distance:5.8,pitch:.48,fov:43});
  }

  create(world) {
    for(const id of ['home-furniture-ghost','home-furniture-ground'])world.createEntity(id);
    world.addComponent('home-furniture-ghost',{type:'Transform3D',x:0,y:0,z:0});
    world.addComponent('home-furniture-ground',{type:'Transform3D',x:0,y:0,z:0});
    this.original={};
    for(const def of Object.values(props)){
      for(const id of [def.entity,def.shadow,...def.children]){
        const t=world.getComponent(id,'Transform3D');
        if(t)this.original[id]={...t};
      }
    }
  }

  apply(world,state,inside) {
    if(!inside){this.rendered=null;return;}
    const current=state.homeFurniture??{};
    if(this.rendered===state)return;
    this.rendered=state;
    for(const [id,def] of Object.entries(props)){
      const pose=current[id];
      const a=footprint(id,pose);
      const yaw=a.q*Math.PI/2;
      const visual=this.original[def.entity];
      Object.assign(world.getComponent(def.entity,'Transform3D'),{...visual,x:a.x,z:a.z,rotY:yaw});
      const proxy=world.getComponent(def.proxy,'Transform');
      const bounds=world.getComponent(def.proxy,'Shape');
      Object.assign(proxy,{x:a.x,y:a.z});
      Object.assign(bounds,{width:a.width,height:a.depth});
      for(const child of [def.shadow,...def.children]){
        const t=world.getComponent(child,'Transform3D');
        const base=this.original[child];
        if(!base||!t)continue;
        const dx=base.x-def.x,dz=base.z-def.z;
        Object.assign(t,{x:a.x+dx*Math.cos(yaw)+dz*Math.sin(yaw),
          z:a.z-dx*Math.sin(yaw)+dz*Math.cos(yaw),rotY:(base.rotY??0)+yaw});
        const decal=world.getComponent(child,'Decal3D');
        if(decal)decal.rotation=yaw;
      }
      const ownContact=world.getComponent(def.entity,'Decal3D');
      if(ownContact)ownContact.rotation=yaw;
      if(!pose){
        // Preserve the inherited collision offset before the first edit.
        Object.assign(proxy,id==='table'?{x:49.405,y:-62.69}:{x:49.395,y:-62.1525});
      }
    }
  }

  clear(world) {
    world.removeComponent('home-furniture-ghost','Model3D');
    world.removeComponent('home-furniture-ground','Decal3D');
  }

  preview(world,layout,player) {
    this.clear(world);
    if(!this.id||!this.active)return;
    const def=props[this.id],pose=this.pose,a=footprint(this.id,pose);
    const good=allowed(this.id,pose,layout,player);
    this.notice=good?'可放置':'这里放不下';
    const src=world.getComponent(def.entity,'Model3D');
    const old=footprint(this.id,layout[this.id]);
    if(Math.hypot(old.x-a.x,old.z-a.z)>.09||old.q!==a.q){
      Object.assign(world.getComponent('home-furniture-ghost','Transform3D'),{x:a.x,y:0,z:a.z,rotY:a.q*Math.PI/2});
      world.addComponent('home-furniture-ghost',{...src,modelKey:src.modelKey,type:'Model3D',tint:good?0x9cbd84:0xe68d73});
    }
    Object.assign(world.getComponent('home-furniture-ground','Transform3D'),{x:a.x,z:a.z});
    world.addComponent('home-furniture-ground',{type:'Decal3D',kind:'ring',
      width:a.width+.12,height:a.depth+.12,y:.012,opacity:.85,color:good?0x70a348:0xc15642});
  }

  key(event,ctx) {
    if(!this.active||event.isComposing||event.altKey||event.metaKey||event.ctrlKey)return false;
    const action={'Escape':'cancel','ArrowLeft':'left','ArrowRight':'right',
      'ArrowUp':'back','ArrowDown':'front','KeyR':'rotate'}[event.code];
    if(!action)return false;
    event.preventDefault();
    event.stopImmediatePropagation();
    if(!(event.repeat&&(action==='cancel'||action==='rotate')))void this.action(action,ctx);
    return true;
  }

  bindPointer(surface,camera,context) {
    let pointer=null;
    const move=event=>{
      const cam=camera(),box=surface.getBoundingClientRect();
      if(!cam||!box.width||!box.height)return;
      const sx=(2*(event.clientX-box.left)/box.width-1)*box.width/box.height;
      const sy=1-2*(event.clientY-box.top)/box.height;
      const yaw=cam.yaw,pitch=cam.pitch,t=Math.tan(cam.fov*Math.PI/360);
      const sin=Math.sin,cos=Math.cos;
      const fx=cos(pitch)*sin(yaw),fy=sin(pitch),fz=cos(pitch)*cos(yaw);
      const dy=-fy+sy*t*cos(pitch);
      if(dy>=-.01)return;
      const dx=-fx+sx*t*cos(yaw)-sy*t*sin(pitch)*sin(yaw);
      const dz=-fz-sx*t*sin(yaw)-sy*t*sin(pitch)*cos(yaw);
      const k=-(cam.pivotY+fy*cam.distance)/dy;
      this.pose.i=Math.min(25,Math.max(0,Math.round((cam.pivotX+fx*cam.distance+k*dx-origin.x)/grid)));
      this.pose.j=Math.min(21,Math.max(0,Math.round((cam.pivotZ+fz*cam.distance+k*dz-origin.z)/grid)));
      const {world,life,player,update}=context();
      this.preview(world,life.state().homeFurniture??{},player);
      update();
    };
    surface.addEventListener('pointerdown',event=>{
      if(!this.active||!this.id||this.pending||event.button!==0||pointer!==null)return;
      pointer=event.pointerId;
      surface.setPointerCapture(pointer);
      move(event);
    });
    surface.addEventListener('pointermove',event=>{
      if(this.active&&this.id&&!this.pending&&pointer===event.pointerId)move(event);
    });
    const finish=event=>{if(pointer===event.pointerId)pointer=null;};
    surface.addEventListener('pointerup',finish);
    surface.addEventListener('pointercancel',finish);
    surface.addEventListener('lostpointercapture',finish);
  }

  panel(button) {
    if(!this.active)return [];
    const make=(id,label,disabled=false)=>button('home-decor-'+id,label,'home-decor-'+id,disabled);
    const label={id:'home-decor-status',type:'Label',
      props:{text:this.notice||'选择家具',color:'text',size:13}};
    const rows=[{id:'home-decor-select',type:'Panel',props:{bare:true},layout:{direction:'row',gap:5},
      children:[make('table',table.label,this.pending),make('stool',chair.label,this.pending),make('cancel','取消',this.pending)]}];
    if(this.id)rows.push({id:'home-decor-move',type:'Panel',props:{bare:true},layout:{direction:'row',gap:5},
      children:[make('left','左',this.pending),make('right','右',this.pending),make('back','向窗',this.pending),
        make('front','向门',this.pending),make('rotate','旋转',this.pending),
        make('confirm','确认',this.pending||this.notice==='这里放不下')]});
    return [{id:'home-decor-panel',type:'Panel',props:{bg:'raised',edge:'gold'},
      layout:{direction:'column',align:'start',gap:5,padding:7},children:[label,...rows]}];
  }

  async action(key,{world,life,place,player,update,release}) {
    if(key==='open'){
      if(place!=='home'||inYard(player.x)||life.busy())return;
      release();
      this.active=true;this.id=null;this.notice='选择家具';
      update();
      document.getElementById('home-decor-table')?.focus();
      return;
    }
    if(!this.active||this.pending)return;
    if(key==='cancel'){
      this.active=false;this.id=null;this.notice='';
      this.clear(world);release();update();
      document.getElementById('home-decor-open')?.focus();
      return;
    }
    const layout=life.state().homeFurniture??{};
    if(Object.hasOwn(props,key)){
      if(this.id===key)return;
      this.id=key;
      const a=footprint(key,layout[key]);
      this.pose={i:Math.round((a.x-origin.x)/grid),j:Math.round((a.z-origin.z)/grid),q:a.q};
    }else if(!this.id)return;
    else if(key==='confirm'){
      if(!allowed(this.id,this.pose,layout,player)){this.notice='这里放不下';update();return;}
      this.pending=true;update();
      const result=await life.dispatch('home-furniture',{target:this.id,
        item:JSON.stringify({pose:this.pose,previous:layout[this.id]??null})});
      this.pending=false;
      if(result.ok){
        this.active=false;this.id=null;this.clear(world);release();
        this.apply(world,life.state(),true);
      }
      this.notice=result.message;
      update();
      if(result.ok)document.getElementById('home-decor-open')?.focus();
      return;
    }else if(key==='rotate')this.pose.q=(this.pose.q+1)%4;
    else if(key==='left')this.pose.i--;
    else if(key==='right')this.pose.i++;
    else if(key==='back')this.pose.j--;
    else if(key==='front')this.pose.j++;
    this.pose.i=Math.min(25,Math.max(0,this.pose.i));
    this.pose.j=Math.min(21,Math.max(0,this.pose.j));
    this.preview(world,layout,player);update();
  }
}
