import type {AssetManager} from '@assets/index.js';
import type {Component,IWorld} from '@engine/core/types.js';
import town from './town.json';

type Entities=Record<string,Record<string,object>>;
type Chunk={id:string;minX:number;maxX:number;url:string;models:string[]};
export type StreamIndex={chunks:Chunk[];assets:Record<string,{src:string;bytes:number}>};
type Entry={at:number; ready?:Entities; active:string[]; abort:AbortController};
type Event={id:string;kind:string;clock:number;x:number;speed:number;reason?:string};
const spec=town.stream;
export async function readJson<T>(url:string,signal?:AbortSignal):Promise<T>{
  const r=await fetch(url,{signal});
  if(!r.ok)throw Error(url+' returned '+r.status);
  return r.json();
}
const between=(x:number,c:Chunk)=>Math.max(c.minX-x,x-c.maxX,0);

export class StorefrontStream {
  private entries=new Map<string,Entry>();
  private retry=new Map<string,number>();
  private events:Event[]=[];
  private time=0;
  private x=0;
  private speed=0;
  private peakBytes=0;
  private peakActive=0;
  private disposeEviction:()=>void;

  constructor(private world:IWorld,private assets:AssetManager,private index:StreamIndex) {
    const ids=new Set(index.chunks.map(c=>c.id));
    if(ids.size!==index.chunks.length)throw Error('duplicate street blocks');
    assets.registerGroups(Object.fromEntries(index.chunks.map(c=>[c.id,c.models])));
    this.disposeEviction=assets.onEvict(({key})=>this.log(key,'evict'));
  }
  private log(id:string,kind:string,reason?:string) {
    this.events.push({id,kind,x:this.x,speed:this.speed,clock:this.time,reason});
    if(this.events.length>512)this.events.shift();
  }
  private request(chunk:Chunk,reason:string) {
    const entry:Entry={at:this.time,active:[],abort:new AbortController()};
    this.entries.set(chunk.id,entry);
    this.log(chunk.id,'prefetch',reason);
    Promise.all([
      readJson<{id:string;entities:Entities}>(chunk.url,entry.abort.signal),
      this.assets.preloadGroup(chunk.id),
    ]).then(([data])=>{
      if(this.entries.get(chunk.id)!==entry)return;
      if(data.id!==chunk.id)throw Error('street block ID mismatch: '+chunk.id);
      entry.ready=data.entities;
      this.log(chunk.id,'ready',reason);
    }).catch(error=>{
      if(this.entries.get(chunk.id)!==entry)return;
      this.log(chunk.id,'retry',String(error));
      this.release(chunk.id,entry);
      this.retry.set(chunk.id,this.time+1.5);
    });
    return entry;
  }
  private activate(id:string,entry:Entry) {
    for(const [key,components] of Object.entries(entry.ready!)){
      const entity=id+'/'+key;
      this.world.createEntity(entity);
      for(const [type,data] of Object.entries(components))
        this.world.addComponent(entity,{...data,type} as Component);
      entry.active.push(entity);
    }
    this.log(id,'activate');
  }
  private release(id:string,entry:Entry) {
    this.entries.delete(id);
    for(const key of entry.active)this.world.destroyEntity(key);
    entry.abort.abort();
    this.assets.releaseGroup(id);
    this.log(id,'retire');
  }
  update(x:number,speed:number,time:number,destination?:number) {
    this.x=x;this.time=time;this.speed=speed;
    const front=spec.forward+Math.abs(speed)*spec.lookAhead;
    const behind=Math.abs(speed)<.12?spec.forward:spec.appear;
    const left=x-(speed>=0?behind:front),right=x+(speed>=0?front:behind);
    const interest=this.index.chunks.map(chunk=>({
      chunk, distance:between(x,chunk),
      destination:destination!==undefined&&between(destination,chunk)===0,
      prefetch:chunk.minX<=right&&chunk.maxX>=left,
    })).sort((a,b)=>Number(b.destination)-Number(a.destination)||a.distance-b.distance);
    for(const {chunk,distance,destination:target,prefetch} of interest) {
      const wants=target||prefetch;
      let entry=this.entries.get(chunk.id);
      if(!entry&&wants&&(this.retry.get(chunk.id)??0)<=time) {
        const reason=target?'destination':distance<=behind?'nearby':'direction-speed';
        entry=this.request(chunk,reason);
      }
      if(!entry)continue;
      if(wants)entry.at=time;
      if(entry.ready&&!entry.active.length&&(distance<=spec.appear||target))this.activate(chunk.id,entry);
      if(!wants&&distance>spec.keep&&time-entry.at>=spec.hold)this.release(chunk.id,entry);
    }
    const state=this.snapshot();
    this.peakBytes=Math.max(this.peakBytes,state.bytes);
    this.peakActive=Math.max(this.peakActive,state.active);
  }
  snapshot() {
    const loaded=Object.entries(this.index.assets).filter(([key])=>this.assets.isLoaded(key));
    const sections=[...this.entries].map(([id,entry])=>({id,ready:!!entry.ready,active:entry.active.length}));
    const active=sections.filter(section=>section.active).length;
    return {sections,active,peakActive:this.peakActive,
      bytes:loaded.reduce((sum,[,asset])=>sum+asset.bytes,0),peakBytes:this.peakBytes,
      events:[...this.events]};
  }
  dispose() {
    for(const [id,entry] of this.entries)this.release(id,entry);
    this.disposeEviction();
  }
}
