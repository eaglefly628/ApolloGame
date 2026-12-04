import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {writeFile} from 'node:fs/promises';

// GLTFExporter uses FileReader for its in-memory GLB chunks.
globalThis.FileReader=class {
  readAsArrayBuffer(blob){blob.arrayBuffer().then(result=>{this.result=result;this.onloadend();});}
};
const p=(...args)=>new T.Vector3(...args);
const material=color=>new T.MeshStandardMaterial({color,roughness:.82});
const rubber=material(0x283031), trim=material(0x364646), metal=material(0xaab5a8);
const cream=material(0xe5cfa1), tail=material(0xa74336), jade=material(0x608c83), coral=material(0xc7754c);
function group(parent,name,at=p(0,0,0)){
  const node=new T.Group();node.name=name;node.position.copy(at);parent.add(node);return node;
}
function mesh(parent,name,geometry,mat,at){
  const o=new T.Mesh(geometry,mat);o.name=name;o.position.copy(at);parent.add(o);return o;
}
function box(parent,name,width,height,depth,mat,at){
  return mesh(parent,name,new T.BoxGeometry(width,height,depth),mat,at);
}
function bar(parent,name,from,to,r,mat){
  const direction=to.clone().sub(from);
  const result=mesh(parent,name,new T.CylinderGeometry(r,r,direction.length(),10),mat,from.clone().lerp(to,.5));
  result.quaternion.setFromUnitVectors(p(0,1,0),direction.normalize());
  return result;
}
function wheel(parent,name,at,r,d){
  const o=group(parent,name,at);
  for(const [label,radius,width,mat] of [['tire',r,d,rubber],['rim',r*.76,d+.009,metal],['hub',r*.33,d+.027,trim]]){
    mesh(o,label,new T.CylinderGeometry(radius,radius,width,20),mat,p(0,0,0)).rotation.x=Math.PI/2;
  }
  for(const side of [-1,1])for(let i=0;i<4;i++){
    const a=i*Math.PI/2;
    bar(o,'wheel-spoke',p(0,0,side*(d/2+.012)),p(Math.cos(a)*r*.63,Math.sin(a)*r*.63,side*(d/2+.012)),r*.036,trim);
  }
  return o;
}
function controls(body,front,r,height,color,scooter){
  const fork=group(body,'steering',p(front-.09,height-.08,0));
  wheel(fork,'frontWheel',p(.09,r-height+.08,0),r,scooter?.056:.098);
  const axleY=r-height+.08;
  for(const z of (scooter?[-.044,.044]:[-.071,.071]))bar(fork,'fork-leg',p(.09,axleY,z),p(0,0,z*.8),scooter?.019:.034,color);
  const sweep=scooter?0:-.13;
  bar(fork,'handlebar',p(sweep,.08,-.275),p(sweep,.08,.275),.025,metal);
  if(sweep)bar(fork,'swept-stem',p(0,0,0),p(sweep,.08,0),.031,metal);
  for(const [i,z] of [-.261,.261].entries()){
    const grip=group(fork,'grip'+i,p(sweep,.08,z));
    bar(grip,'rubber-grip',p(0,0,-.061),p(0,0,.061),.030,rubber);
    bar(grip,'brake-lever',p(.033,-.031,-.050),p(.064,-.035,.040),.008,trim);
  }
  return fork;
}
function electric(){
  const body=group(new T.Scene(),'electric-cycle');
  wheel(body,'rearWheel',p(-.61,.27,0),.27,.105);
  const steering=controls(body,.60,.27,1.12,jade,false);
  bar(body,'head-tube',p(.50,.69,0),p(.51,1.04,0),.056,jade);
  bar(body,'step-through',p(-.61,.27,0),p(.38,.40,0),.070,jade);
  bar(body,'down-tube',p(.34,.36,0),p(.53,.83,0),.057,jade);
  box(body,'battery',.43,.26,.16,trim,p(-.28,.52,0));
  box(body,'battery-panel',.33,.15,.17,jade,p(-.28,.54,0));
  bar(body,'seat-post',p(-.23,.41,0),p(-.24,.88,0),.047,metal);
  const seat=mesh(body,'saddle',new T.SphereGeometry(1,14,8),rubber,p(-.17,.90,0));
  seat.scale.set(.22,.060,.137);
  box(body,'rear-rack',.34,.045,.26,metal,p(-.62,.63,0));
  for(const z of [-.11,.11])bar(body,'rack-strut',p(-.62,.35,z*.60),p(-.63,.63,z),.015,trim);
  box(body,'rear-light',.06,.077,.135,tail,p(-.80,.63,0));
  box(steering,'headlamp',.11,.104,.15,cream,p(.06,-.11,0));
  for(const [i,z] of [-.16,.16].entries())box(body,'footboard'+i,.32,.035,.17,rubber,p(.03,.36,z));
  return body.parent;
}
function kick(){
  const body=group(new T.Scene(),'kick-scooter');
  wheel(body,'rearWheel',p(-.48,.112,0),.112,.057);
  const steering=controls(body,.48,.112,1.13,coral,true);
  bar(steering,'steering-tube',p(0,-.58,0),p(0,.08,0),.031,metal);
  bar(body,'folding-collar',p(.39,.40,0),p(.39,.59,0),.045,coral);
  box(body,'deck-frame',.69,.072,.27,coral,p(-.045,.136,0));
  box(body,'grip-tape',.60,.014,.247,rubber,p(-.052,.177,0));
  bar(body,'steerer-joint',p(.25,.16,0),p(.39,.50,0),.042,metal);
  for(const z of [-.055,.055])bar(body,'rear-dropout',p(-.48,.112,z),p(-.35,.136,z),.022,coral);
  box(body,'rear-brake',.18,.034,.10,trim,p(-.45,.231,0));
  box(body,'rear-reflector',.025,.041,.073,tail,p(-.545,.230,0));
  return body.parent;
}
for(const [name,scene] of [['ebike',electric()],['scooter',kick()]]){
  const bytes=await new GLTFExporter().parseAsync(scene,{binary:true});
  await writeFile(new URL('./art/'+name+'.glb',import.meta.url),new Uint8Array(bytes));
}
