import type {IWorld,Component} from '../../src/engine/core/types.js';
import type {State} from '../../src/engine/protocol/components.js';
type Patch={entity:string;component:string;values:Record<string,number>};
type Preset={label:string;input:string;carry:boolean;patches:Patch[]};
export type EnvironmentSpec={initial:string;stateEntity:string;durationMs:number;presets:Record<string,Preset>};
const fields:Record<string,Record<string,'scalar'|'color'>>={
 Light3D:{intensity:'scalar',color:'color',dirX:'scalar',dirY:'scalar',dirZ:'scalar'},
 Sky3D:{top:'color',bottom:'color',cloudTint:'color',clouds:'scalar',scroll:'scalar',env:'scalar'},
 Model3D:{tint:'color'},
 Material3D:{emissive:'color',emissiveIntensity:'scalar',opacity:'scalar',roughness:'scalar',color:'color'},
 Decal3D:{opacity:'scalar'},
 Fog3D:{color:'color',near:'scalar',far:'scalar'},
};
const mixColor=(a:number,b:number,t:number)=>[16,8,0].reduce((out,shift)=>out|(Math.round(((a>>shift)&255)*(1-t)+((b>>shift)&255)*t)<<shift),0);
/** Closed render-only environment recipe; never changes simulation entities or asset materials. */
export class RenderEnvironment{
 private tween?:{start:number;end:number;action:string;values:{target:Record<string,unknown>;field:string;from:number;to:number;kind:'scalar'|'color'}[]};
 private lastPreset?:string;
 constructor(private readonly world:IWorld,private readonly spec:EnvironmentSpec){
  if(!Object.hasOwn(spec.presets,this.current)||!Number.isFinite(spec.durationMs)||spec.durationMs<0)throw Error('Invalid environment state/duration');
  for(const preset of Object.values(spec.presets))for(const patch of preset.patches){
   if(!Object.hasOwn(fields,patch.component)||!world.getComponent(patch.entity,patch.component))throw Error('Invalid environment target: '+patch.entity+'/'+patch.component);
   for(const [field,value] of Object.entries(patch.values)){
    if(!Object.hasOwn(fields[patch.component],field)||typeof value!=='number'||!Number.isFinite(value))throw Error('Invalid environment field: '+field);
   }
  }
  this.select(this.current,0,0);
  this.update(0);
 }
 get current():string{
  return this.world.getComponent<State>(this.spec.stateEntity,'State')?.current??'';
 }
 inheritedInput(destination:EnvironmentSpec):string|undefined{
  const id=this.current;
  if(!Object.hasOwn(this.spec.presets,id)||!Object.hasOwn(destination.presets,id))return;
  if(this.spec.presets[id].carry&&destination.presets[id].carry)return destination.presets[id].input;
 }
 private select(action:string,now:number,duration=this.spec.durationMs){
  if(!Object.hasOwn(this.spec.presets,action))throw Error('Unknown logical environment preset: '+action);
  const preset=this.spec.presets[action];
  const values=[];
  for(const patch of preset.patches){const target=this.world.getComponent<Component>(patch.entity,patch.component)! as unknown as Record<string,unknown>;
   for(const [field,to] of Object.entries(patch.values)){
    const kind=fields[patch.component][field];
    const from=Number(target[field]??0);values.push({target,field,from,to,kind});
   }
  }
  this.lastPreset=action;
  this.tween={start:now,end:now+duration,action,values};console.info('[environment:transition]',action);
 }
 update(now:number){
  if(this.current!==this.lastPreset)this.select(this.current,now);
  const tween=this.tween;if(!tween)return;
  const raw=tween.end===tween.start?1:Math.max(0,Math.min(1,(now-tween.start)/(tween.end-tween.start))),t=raw*raw*(3-2*raw);
  for(const value of tween.values)value.target[value.field]=value.kind==='color'?mixColor(value.from,value.to,t):value.from+(value.to-value.from)*t;
  if(raw===1){console.info('[environment:commit]',tween.action);this.tween=undefined;}
 }
}
