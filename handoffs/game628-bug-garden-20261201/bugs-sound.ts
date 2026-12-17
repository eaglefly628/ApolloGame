import {SynthAudioPort,type SfxSpec} from '@services/audio/index.js';

/** Candidate Foley data through the existing synth port. No game-owned AudioContext/DSP. */
export const BUG_SFX:Record<string,SfxSpec>={
 'net-equip':{partials:[{noise:true,dur:.11,gain:.055,attack:.025},{wave:'triangle',freq:230,freqTo:180,dur:.08,gain:.025}]},
 'net-air':{partials:[{noise:true,dur:.19,gain:.105,attack:.045}]},
 'net-miss':{partials:[{noise:true,dur:.24,gain:.065,attack:.045},{wave:'sine',freq:160,freqTo:85,dur:.13,gain:.018}]},
 'net-caught':{partials:[{noise:true,dur:.045,gain:.1},{wave:'sine',freq:784,freqTo:880,dur:.12,gain:.055},{wave:'triangle',freq:1174,at:.095,dur:.2,gain:.035}]},
 'wing-clue':{partials:[{noise:true,dur:.045,gain:.04},{noise:true,at:.09,dur:.04,gain:.035},{wave:'sine',freq:1480,freqTo:1720,at:.12,dur:.07,gain:.015}]},
 'bark-clue':{partials:[{noise:true,dur:.04,gain:.05},{wave:'triangle',freq:290,freqTo:180,dur:.04,gain:.025},{noise:true,at:.1,dur:.035,gain:.04}]},
 'bark-alert':{partials:[{noise:true,dur:.07,gain:.095},{wave:'triangle',freq:340,freqTo:520,dur:.095,gain:.035}]},
 'bark-escape':{partials:[{noise:true,dur:.06,gain:.11},{noise:true,at:.07,dur:.05,gain:.1},{noise:true,at:.13,dur:.07,gain:.085},{wave:'triangle',freq:320,freqTo:750,dur:.23,gain:.025}]},
 'wing-escape':{partials:[{noise:true,dur:.06,gain:.08},{noise:true,at:.06,dur:.06,gain:.065},{noise:true,at:.13,dur:.09,gain:.04}]},
 'foot-walk':{partials:[{noise:true,dur:.045,gain:.05},{wave:'sine',freq:105,freqTo:62,dur:.06,gain:.03}]},
 'foot-sneak':{partials:[{noise:true,dur:.05,gain:.014}]},
 'foot-run':{partials:[{noise:true,dur:.05,gain:.09},{wave:'sine',freq:125,freqTo:65,dur:.07,gain:.05}]},
};
type SoundBug={id:string;species:string;phase:string;x:number;z:number;y:number};
type SoundView={tick:number;equipped:boolean;swing:{tick:number;number:number};bugs:SoundBug[];lastEvent:{sequence:number;kind:string}};
type Pose={x:number;z:number;speed:number;sneak:boolean;run:boolean};
export function createBugSound(){
 const audio=new SynthAudioPort(BUG_SFX,{master:.65});
 let muted=false,lastEquip=false,lastSwing=-1,lastSequence=-1,lastFoot=-100,lastClue=-400;
 const prior=new Map<string,string>(),capturePlayed=new Set<string>(),events:{tick:number;clip:string;volume:number;atMs:number}[]=[];
 function play(clip:string,tick:number,volume=1){if(muted)return;audio.play(clip,{volume});events.push({tick,clip,volume,atMs:performance.now()});if(events.length>180)events.shift();}
 return {
  unlock:()=>audio.unlock(),
  mute(value:boolean){muted=value;audio.setMasterVolume(value?0:.65);if(value)audio.stopAll();},
  read:()=>({muted,events:events.slice()}),
  update(v:SoundView,p:Pose,active=true){
   if(!active)return;
   if(v.equipped!==lastEquip){play('net-equip',v.tick);lastEquip=v.equipped;}
   if(v.swing.tick>=12&&v.swing.number!==lastSwing){lastSwing=v.swing.number;play('net-air',v.tick);}
   if(v.lastEvent.sequence!==lastSequence){lastSequence=v.lastEvent.sequence;
    // Successful capture audio follows a state edge too, so a coalesced RAF cannot skip it.
    if(['empty','miss'].includes(v.lastEvent.kind))play('net-miss',v.tick);
   }
   for(const b of v.bugs){const was=prior.get(b.id);prior.set(b.id,b.phase);if(['held','stored'].includes(b.phase)&&!capturePlayed.has(b.id)){capturePlayed.add(b.id);if(was)play('net-caught',v.tick);}const volume=Math.max(0,1-Math.hypot(p.x-b.x,p.z-b.z)/9);
    if(volume<=0)continue;
    if(b.phase==='alert'&&was!==b.phase)play('bark-alert',v.tick,volume);
    if(b.phase==='flee'&&was!==b.phase)play(b.species==='beetle'?'bark-escape':'wing-escape',v.tick,volume);
   }
   if(v.tick-lastClue>=150){
    const closest=v.bugs.filter(b=>['fly','perch','still'].includes(b.phase)).sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0];
    if(closest){const volume=Math.max(0,1-Math.hypot(p.x-closest.x,p.z-closest.z)/7);if(volume>0){play(closest.species==='beetle'?'bark-clue':'wing-clue',v.tick,volume);lastClue=v.tick;}}
   }
   const every=p.sneak?40:p.run?16:27;
   if(p.speed>.001&&v.tick-lastFoot>=every){lastFoot=v.tick;play(p.sneak?'foot-sneak':p.run?'foot-run':'foot-walk',v.tick);}
  },
  dispose(){audio.stopAll();},
 };
}
