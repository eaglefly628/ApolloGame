import {stores} from './shop.js';

type Part = {x:number; y:number; z:number; color:number;
  box?:[number,number,number]; cylinder?:[number,number]; sphere?:[number,number,number]};
export type Wall = [number,number,number,number];

export const displays = [
  {id:'croissant', room:'bakery-room', store:'bakery', x:-1.18, z:-1.56,
    parts:[
      {x:-.20,y:.12,z:.06,sphere:[.15,.10,.20],color:0xb9702d},
      {x:0,y:.16,z:-.05,sphere:[.23,.13,.17],color:0xe6a452},
      {x:.20,y:.12,z:.06,sphere:[.15,.10,.20],color:0xb9702d},
      {x:0,y:.16,z:-.11,sphere:[.065,.135,.13],color:0xf6bc74},
    ]},
  {id:'toast', room:'bakery-room', store:'bakery', x:1.18, z:-1.56,
    parts:[
      {x:0,y:.13,z:0,box:[.53,.26,.43],color:0xad6430},
      {x:0,y:.21,z:0,sphere:[.28,.16,.23],color:0xca8244},
      {x:.285,y:.13,z:.05,box:[.05,.26,.40],color:0xfce3a4},
      {x:.355,y:.035,z:.11,box:[.06,.055,.38],color:0xeac682},
    ]},
  {id:'wholemeal',room:'bakery-room',store:'bakery',x:-2.45,z:.0,parts:[
    {x:0,y:.12,z:0,sphere:[.32,.15,.22],color:0x8b552c},
    {x:-.10,y:.245,z:0,box:[.035,.015,.22],color:0xe6c48c},
    {x:.10,y:.245,z:0,box:[.035,.015,.22],color:0xe6c48c},
  ]},
] satisfies readonly {id:string;room:string;store:string;x:number;z:number;parts:Part[]}[];

export const rooms = {
  'bakery-room': {store:stores[0]!, accent:0xae7951, floor:0xc99e73, wall:0xe7d0ad, runner:0xa36d50},
};
export const roomNames = Object.fromEntries(Object.entries(rooms).map(([room,data])=>[room,data.store.name]));
export const doorSpawn: Record<string,{x:number;y:number}> = {
  bakery:{x:-5.45,y:1.68}, 'milk-tea':{x:-7.25,y:1.78},
};
// A counter divider is both a solid and an interaction line-of-sight obstacle.
export const divider: Wall = [-.14,-2.58,.14,-.64];

const box=(x:number,y:number,z:number,width:number,height:number,depth:number,color:number)=>({
  Transform3D:{x,y,z},Mesh3D:{shape:'box',width,height,depth},Material3D:{color,roughness:.9},
});
function solid(x:number,z:number,width:number,depth:number) {
  return {Transform:{x,y:z,rotation:0,scaleX:1,scaleY:1},Shape:{kind:'box',width,height:depth},Visibility:{visible:false}};
}
export function displayRoom(name:keyof typeof rooms) {
  const appearance=rooms[name];
  const objects:Record<string,unknown> = {
    floor:box(0,-.12,0,7.1,.20,5,appearance.floor),
    back:box(0,1,-2.62,7.1,2,.20,appearance.wall),
    left:box(-3.5,.45,0,.18,.9,5,appearance.wall),
    right:box(3.5,.45,0,.18,.9,5,appearance.wall),
    backTrim:box(0,.31,-2.49,6.9,.10,.06,appearance.accent),
    dividerFace:box(0,.62,-1.61,.28,1.24,1.94,appearance.accent),
    dividerSolid:solid(0,-1.61,.28,1.94),
    door:box(0,.015,2.17,1.35,.04,.55,0x815a3c),
    runner:box(0,.003,.95,1.12,.015,1.78,appearance.runner),
  };
  if(name==='bakery-room'){
    objects.sideboard=box(-2.55,.31,-1.78,.94,.62,.56,appearance.accent);
    objects.breadTray={Transform3D:{x:-2.55,y:.62,z:-1.78},Model3D:{modelKey:'market-bread-tray',scale:1}};
  }
  for(let index=0;index<8;index++){
    const x=-3.05+index*.87;
    objects['plank-'+index]=box(x,-.018,0,.048,.007,4.96,0x977454);
  }
  for(const display of displays.filter(item=>item.room===name)){
    const {id,x,z}=display;
    objects['plinth-'+id]=box(x,.39,z,1.25,.78,.76,appearance.accent);
    objects['plinth-solid-'+id]=solid(x,z,1.25,.76);
    objects['plate-'+id]=box(x,.795,z,.82,.032,.54,0xebce98);
    objects['tag-'+id]=box(x,.68,z+.387,.35,.18,.025,0xffedcc);
    display.parts.forEach((part:Part,index)=>{
      const at={x:x+part.x,y:.81+part.y,z:z+part.z};
      const material={color:part.color,roughness:.86};
      if(part.box) objects[id+'-'+index]=box(at.x,at.y,at.z,...part.box,part.color);
      else if(part.cylinder) objects[id+'-'+index]={Transform3D:at,Mesh3D:{shape:'cylinder',width:part.cylinder[0]*2,height:part.cylinder[1]},Material3D:material};
      else if(part.sphere) objects[id+'-'+index]={Transform3D:{...at,scaleX:part.sphere[0],scaleY:part.sphere[1],scaleZ:part.sphere[2]},Mesh3D:{shape:'sphere',width:2,height:2},Material3D:material};
    });
  }
  return objects;
}
