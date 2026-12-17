import type { IWorld } from '@engine/core/types.js';
import type { Billboard3D, Fog3D, Light3D, Sky3D, Transform3D, Visibility } from '@engine/protocol/components.js';
import { daylight, regimes, type Regime } from './weather-palette.js';
import week from './weather-week.json';

export function weatherAt(day:number, minute:number):Regime {
  let selected:Regime='clear';
  for(const [start,entry] of week[day-1]??[]){
    if(Number(start)>minute)break;
    if(typeof entry==='string'&&Object.hasOwn(regimes,entry))selected=entry as Regime;
  }
  return selected;
}

const unit=(n:number)=>n-Math.floor(n);
const fogId='town-weather-fog';
const sunId='town-weather-sun';
const skySprites=[{key:'moon',size:3.7},{key:'stars',width:188,height:104}];
const rainCap=64, leafCap=16;
type Particle={transform:Transform3D;visibility:Visibility};
type Mode='home'|'bakery'|'street';

export class TownWeather {
  private readonly sky:Sky3D;
  private readonly clearSky:Sky3D;
  private readonly sunDisc:Particle;
  private readonly rain:Particle[];
  private readonly leaves:Particle[];
  private mode?:Mode;
  private minute=-1;
  private day=-1;
  private regime:Regime='clear';
  private source='';
  private nextFx=0;
  private light=daylight(0,0);
  private background=0xb7d4db;
  private readonly reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private readonly world:IWorld,private readonly sun:Light3D,private readonly ambient:Light3D,
    private readonly setBackground:(color:number)=>void,private readonly override?:Regime) {
    this.sky=world.getComponent<Sky3D>('sky','Sky3D')!;
    this.clearSky={...this.sky};
    for(const entry of skySprites)world.createEntity('town-weather-'+entry.key);
    world.createEntity(fogId);
    this.sunDisc=this.make(sunId,'sphere',0xffebac);
    this.rain=Array.from({length:rainCap},(_,i)=>this.make('town-weather-drop-'+i,'box',0xb7cddd));
    this.leaves=Array.from({length:leafCap},(_,i)=>this.make('town-weather-leaf-'+i,'sphere',0xc29947));
  }

  private make(id:string,shape:'sphere'|'box',color:number):Particle {
    const world=this.world;
    world.createEntity(id);
    world.addComponent(id,{type:'Transform3D',x:0,y:0,z:0});
    world.addComponent(id,{type:'Mesh3D',shape,width:1,height:1,depth:1,frontTint:color});
    world.addComponent(id,{type:'Material3D',preset:'matte',shading:'flat',color});
    world.addComponent(id,{type:'Visibility',visible:false});
    return {transform:world.getComponent<Transform3D>(id,'Transform3D')!,visibility:world.getComponent<Visibility>(id,'Visibility')!};
  }

  update(day:number,minute:number,elapsed:number,mode:Mode,x:number,z:number,lightingX:number,lightingZ:number) {
    const outdoor=mode==='street';
    if(this.day!==day||this.minute!==minute||this.mode!==mode){
      const regime=this.override??weatherAt(day,minute);
      const profile=regimes[regime];
      const key=day+'/'+regime+'/'+mode;
      if(this.source!==key)console.info('[town-weather:transition]',{day,minute,mode,regime});
      this.source=key;
      if(outdoor){
        const light=this.light=daylight(minute,profile.cloud);
        const skyLight=daylight(Math.floor(minute/24)*24,profile.cloud);
        // The town camera can clip the distant sky sphere. Its clear color
        // follows the same outdoor palette at the same update cadence.
        this.applyBackground(skyLight.horizon);
        Object.assign(this.sun,{color:light.day<.25?0x99b7ee:light.twilight>.45?0xffc38b:0xffebc1,
          intensity:light.direct,dirX:Math.cos(light.orbit)*(light.height>=0?-.82:.82),dirY:-Math.max(.24,Math.abs(light.height)),dirZ:-.62});
        Object.assign(this.ambient,{intensity:light.fill,color:light.day<.25?0xa0b8e8:0xd4dfef});
        Object.assign(this.sky,{top:skyLight.top,bottom:skyLight.horizon,clouds:profile.cloud>.14,
          cloudTint:profile.cloud>.8?0x687687:0xa0afbe,scroll:.02+profile.wind*.07});
        const fog=this.world.getComponent<Fog3D>(fogId,'Fog3D');
        const values={color:light.horizon,near:profile.fog*.32,far:profile.fog};
        if(fog)Object.assign(fog,values);
        else this.world.addComponent(fogId,{type:'Fog3D',...values});
      }else if(this.mode!==mode){
        this.world.removeComponent(fogId,'Fog3D');
        Object.assign(this.sky,this.clearSky);
        this.applyBackground(0xb7d4db);
        for(const entry of skySprites)this.world.removeComponent('town-weather-'+entry.key,'Billboard3D');
        for(const item of [...this.rain,...this.leaves,this.sunDisc])item.visibility.visible=false;
      }
      this.regime=regime;
      this.day=day;
      this.minute=minute;
      this.mode=mode;
      this.nextFx=0;
    }
    if(!outdoor||elapsed<this.nextFx)return;
    this.nextFx=elapsed+1/18;
    const profile=regimes[this.regime];
    const light=this.light;
    if(profile.pulse&&!this.reducedMotion){
      const pulse=Math.max(0,1-Math.abs(elapsed%17.7-4.3)/.22)*profile.pulse;
      this.sun.intensity=light.direct+pulse;
    }
    const skyZ=lightingZ-42;
    this.sunDisc.visibility.visible=light.sun>.14;
    if(this.sunDisc.visibility.visible)Object.assign(this.sunDisc.transform,{
      x:lightingX-Math.cos(light.orbit)*19,y:1.2+light.height*14,z:skyZ,scaleX:.91,scaleY:.91,scaleZ:.91});
    this.sprite('moon',light.moon,lightingX+Math.cos(light.orbit)*14,2-light.height*13,skyZ);
    this.sprite('stars',light.stars*.82,lightingX,18,skyZ-2);
    const snow=this.regime==='snow';
    const activeDrops=profile.base==='weather.rain'?Math.round(30*profile.rain):snow?30:0;
    for(const [i,{visibility,transform}] of this.rain.entries()){
      visibility.visible=i<activeDrops;
      if(!visibility.visible)continue;
      const phase=unit(elapsed*(snow?.45:2.0)+i*.618);
      const splash=!snow&&phase>.88;
      const dropZ=z+unit(i*.414)*11-7;
      const dropX=x+unit(i*.289)*16-8+phase*(snow?.54:profile.wind*1.6);
      Object.assign(transform,{x:dropX,y:splash?.065:snow?(1-phase)*5.7:(1-phase/.88)*5.7+.18,z:dropZ,
        rotZ:snow?phase*3:-profile.wind*.34,scaleX:snow?.047:splash?.11:.018+(i%4)*.0037,
        scaleY:snow?.047:splash?.017:(.21+(i%5)*.035)*profile.rain,scaleZ:snow?.047:.022});
    }
    for(const [i,{visibility,transform}] of this.leaves.entries()){
      visibility.visible=profile.wind>.17;
      if(!visibility.visible)continue;
      const phase=unit(elapsed*(.25+profile.wind*.32)+i*.127);
      const lift=Math.sin(phase*Math.PI)**3;
      Object.assign(transform,{x:x+unit(i*.341)*15-7+phase*profile.wind*2.8,
        y:.034+lift*profile.wind*.38,z:z+unit(i*.618)*6-4+lift*.17,
        scaleX:.145,scaleY:.020,scaleZ:.085,rotY:phase*5+i,rotX:lift*1.1});
    }
  }

  private applyBackground(color:number){
    if(color===this.background)return;
    this.background=color;
    this.setBackground(color);
  }

  private sprite(key:string,opacity:number,x:number,y:number,z:number) {
    const id='town-weather-'+key;
    const existing=this.world.getComponent<Billboard3D>(id,'Billboard3D');
    if(opacity<=.025){if(existing)this.world.removeComponent(id,'Billboard3D');return;}
    if(existing)Object.assign(existing,{opacity,x,y,z});
    else this.world.addComponent(id,{...skySprites.find(entry=>entry.key===key),type:'Billboard3D',tex:'cycle-'+key,blend:'add',opacity,x,y,z});
  }

  snapshot(){
    return {source:'town',day:this.day,minute:this.minute,regime:this.regime,
      presentation:this.mode==='home'?'room-presentation':this.mode==='bakery'?'bakery-baseline':'outdoor-weather',
      sun:{intensity:this.sun.intensity,color:this.sun.color},ambient:{intensity:this.ambient.intensity,color:this.ambient.color},
      background:this.background,fog:!!this.world.getComponent(fogId,'Fog3D'),rain:this.rain.filter(p=>p.visibility.visible).length,
      leaves:this.leaves.filter(p=>p.visibility.visible).length,shadowMap:1024};
  }
}
