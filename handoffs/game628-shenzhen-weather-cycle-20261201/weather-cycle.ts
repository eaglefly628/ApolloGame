import type { IWorld } from '../../src/engine/core/types.js';
import type { Billboard3D, Camera3D, Color, Decal3D, Fog3D, Light3D, Sky3D, Transform3D, Visibility } from '../../src/engine/protocol/components.js';

export const regimes = {
  clear:   {label:'晴朗',     base:'weather.clear', wind:0,    cloud:0,   fog:170, rain:1,    pulse:0},
  cloudy:  {label:'阴天',     base:'weather.clear', wind:.08,  cloud:.46, fog:122, rain:1,    pulse:0},
  wind:    {label:'季风阵风', base:'weather.clear', wind:.72,  cloud:.22, fog:130, rain:1,    pulse:0},
  humid:   {label:'回南潮湿', base:'weather.fog',   wind:.08,  cloud:.58, fog:62,  rain:1,    pulse:0},
  rain:    {label:'小雨',     base:'weather.rain',  wind:.16,  cloud:.54, fog:112, rain:1,    pulse:0},
  shower:  {label:'雷阵雨',   base:'weather.rain',  wind:.36,  cloud:.66, fog:88,  rain:1.12, pulse:.38},
  storm:   {label:'暴风雨',   base:'weather.rain',  wind:.72,  cloud:.89, fog:53,  rain:1.5,  pulse:.55},
  typhoon: {label:'台风风雨', base:'weather.rain',  wind:1,    cloud:.98, fog:42,  rain:1.85, pulse:.26},
  snow:    {label:'飘雪',     base:'weather.snow',  wind:.12,  cloud:.62, fog:78,  rain:1,    pulse:0},
} as const;
export type Regime = keyof typeof regimes;
const clamp = (x:number) => Math.min(1,Math.max(0,x));
const mix = (a:number,b:number,t:number) => a + (b-a)*t;
const color = (a:number,b:number,t:number) => [16,8,0].reduce((v,k)=>v | (Math.round(mix((a>>k)&255,(b>>k)&255,t))<<k),0);
const smooth = (x:number) => {const t=clamp(x);return t*t*(3-2*t);};
export const wrapMinutes = (minutes:number) => (minutes%1440+1440)%1440;

export function daylight(minutes:number, cloud:number) {
  const orbit=(wrapMinutes(minutes)-360)*Math.PI/720;
  const height=Math.sin(orbit);
  const day=smooth((height+.12)/.41);
  const twilight=(1-smooth(Math.abs(height)/.45))*(1-smooth((-height-.05)/.24));
  const night=1-smooth((height+.28)/.24);
  return {
    orbit,height,day,night,twilight,
    top:color(color(0x091631,0x438cce,day),color(0x15202f,0x647887,day),cloud*.81),
    horizon:color(color(color(0x1d324d,0xb5d6ec,day),0xf0a678,twilight*.82),0x798898,cloud*.76),
    direct:mix(.11,3.12,day)*(1-cloud*.76),
    fill:mix(.32,.95,day)*(1-cloud*.27),
    stars:night*(1-cloud)**2,
    sun:smooth((height+.022)/.09)*(1-cloud)**2,
    moon:smooth((-height+.01)/.16)*(1-cloud)**2,
  };
}

type Leaf = {id:string;transform:Transform3D;home:{x:number;z:number;rotY:number};visibility:Visibility};
type Rain = {transform:Transform3D;width:number;length:number;angle:number};
const slots = [{key:'moon',size:4.0},{key:'stars',width:134,height:72}];
export class WeatherCycle {
  minutes=480;
  mode:Regime='clear';
  playing=false;
  skyView=false;
  private last=0;
  private updateAt=0;
  private weatherAt=0;
  private readonly sun:Light3D;
  private readonly sky:Sky3D;
  private readonly ambient:Light3D;
  private readonly sunDisc:Transform3D;
  private readonly sunDiscColor:Color;
  private readonly sunDiscVisible:Visibility;
  private readonly fog:Fog3D;
  private readonly lamps:{light:Light3D;strength:number}[];
  private readonly leaves:Leaf[];
  private readonly rain:Rain[];
  private readonly damp:Decal3D[];
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private readonly world:IWorld) {
    this.sun=world.getComponent('sun','Light3D')!;
    this.sky=world.getComponent('sky','Sky3D')!;
    this.ambient=world.getComponent('ambient','Light3D')!;
    this.sunDisc=world.getComponent('cycle-sun-disc','Transform3D')!;
    this.sunDiscColor=world.getComponent('cycle-sun-disc','Color')!;
    this.sunDiscVisible=world.getComponent('cycle-sun-disc','Visibility')!;
    this.fog=world.getComponent('weather-fog','Fog3D')!;
    this.lamps=[...world.query('Light3D')].filter(([id])=>id.startsWith('lamp-')).map(([id])=>{
      const light=world.getComponent<Light3D>(id,'Light3D')!;
      return {light,strength:light.intensity};
    });
    this.leaves=[...world.query('Visibility')].filter(([id])=>id.startsWith('cycle-leaf-')).map(([id])=>{
      const transform=world.getComponent<Transform3D>(id,'Transform3D')!;
      return {id,transform,home:{x:transform.x,z:transform.z,rotY:transform.rotY??0},visibility:world.getComponent<Visibility>(id,'Visibility')!};
    });
    this.rain=[...world.query('Transform3D')].filter(([id])=>/^weather-(?:rain-|bakery-drop-)/.test(id)).map(([id])=>{
      const transform=world.getComponent<Transform3D>(id,'Transform3D')!;
      return {transform,width:transform.scaleX??.012,length:transform.scaleY??.2,angle:transform.rotZ??0};
    });
    this.damp=[...world.query('Decal3D')].filter(([id])=>id.startsWith('weather-bakery-wet-'))
      .map(([id])=>world.getComponent<Decal3D>(id,'Decal3D')!);
    for(const {key} of slots) world.createEntity('cycle-sky-'+key);
  }
  setTime(minutes:number) {
    if(!Number.isFinite(minutes)) return;
    this.minutes=wrapMinutes(minutes);
    this.playing=false;
    this.updateAt=0;
  }
  setMode(mode:Regime, now:number) {
    this.mode=mode;
    this.weatherAt=now;
    this.updateAt=0;
    const {rain,wind}=regimes[mode];
    for(const {transform,width,length,angle} of this.rain) {
      transform.scaleX=width*Math.sqrt(rain);
      transform.scaleY=length*rain;
      transform.rotZ=angle+Math.max(0,rain-1)*wind*.29;
    }
    return regimes[mode].base;
  }
  tick(now:number,camera:Camera3D) {
    const dt=this.last?Math.min(.2,(now-this.last)/1000):0;
    this.last=now;
    if(this.playing) this.minutes=wrapMinutes(this.minutes+dt*12);
    if(this.skyView) Object.assign(camera,{pivotY:10.2,pitch:-.06,distance:19,fov:43});
    if(now<this.updateAt) return;
    this.updateAt=now+66;
    const {cloud,wind,fog,pulse}=regimes[this.mode];
    const light=daylight(this.minutes,cloud);
    const elapsed=Math.max(0,(now-this.weatherAt)/1000);
    const slot=elapsed%13.7;
    const lightning=this.reducedMotion?0:pulse*Math.max(0,1-Math.abs(slot-3.3)/.15);
    const dir=light.height>=0?light.orbit:light.orbit+Math.PI;
    Object.assign(this.sun,{intensity:light.direct+lightning, color:color(0xa9c6fa,color(0xfff2d5,0xff9b64,light.twilight),light.day),
      dirX:Math.cos(dir)*.84,dirY:-Math.max(.11,Math.abs(light.height)),dirZ:-.51});
    Object.assign(this.ambient,{intensity:light.fill+lightning*.24,color:color(0xa2bde8,0xe1ebfa,light.day)});
    // The stock sky renderer rebuilds its canvas texture when a palette changes.
    const skyLight=daylight(Math.floor(this.minutes/24)*24,cloud);
    Object.assign(this.sky,{top:skyLight.top,bottom:skyLight.horizon,clouds:cloud>.14,
      cloudTint:color(0x5d6d8a,0xc1c8cd,skyLight.day*(1-cloud*.43)),scroll:.02+wind*.09});
    Object.assign(this.fog,{color:light.horizon,near:mix(7,63,clamp((fog-42)/128)),far:fog});
    if(this.mode==='humid')for(const decal of this.damp)decal.opacity=.20;
    for(const {light:lamp,strength} of this.lamps) lamp.intensity=strength*clamp(light.night+cloud*.32);
    const pivot=camera.pivotX??0,z=(camera.pivotZ??0)-42;
    Object.assign(this.sunDisc,{x:pivot-Math.cos(light.orbit)*18,y:2.7+light.height*13,z});
    this.sunDiscVisible.visible=light.sun>.025;
    this.sunDiscColor.alpha=light.sun;
    this.sprite('moon',light.moon,pivot+Math.cos(light.orbit)*14,3.5-light.height*12,z);
    this.sprite('stars',light.stars*.95,pivot,14,z-1);
    for(const [i,{transform,home,visibility}] of this.leaves.entries()) {
      visibility.visible=wind>.17;
      if(!visibility.visible) continue;
      const phase=((elapsed*(.28+wind*.27)+i*.127)%1+1)%1;
      const advance=smooth(phase);
      const lift=Math.sin(phase*Math.PI)**3;
      transform.x=home.x+advance*(1.1+wind*2.5);
      transform.z=home.z+Math.sin(advance*Math.PI)*(.13+wind*.25);
      transform.y=.035+lift*(.12+wind*.42);
      transform.rotY=home.rotY+advance*(1+wind*7);
      transform.rotX=lift*Math.sin(phase*11+i)*1.4;
      transform.scaleX=.135;transform.scaleY=.019;transform.scaleZ=.078;
    }
  }

  private sprite(key:string,opacity:number,x:number,y:number,z:number) {
    const id='cycle-sky-'+key;
    const existing=this.world.getComponent<Billboard3D>(id,'Billboard3D');
    if(opacity<=.025) {
      if(existing) this.world.removeComponent(id,'Billboard3D');
      return;
    }
    if(existing) {Object.assign(existing,{opacity,x,y,z});return;}
    const size=slots.find(slot=>slot.key===key)!;
    this.world.addComponent(id,{type:'Billboard3D',...size,tex:'cycle-'+key,blend:'add',opacity,x,y,z});
  }
}
