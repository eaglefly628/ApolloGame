import {WebAudioPort} from '@services/audio/web-audio.js';
import {StemMusic} from './stem-music.js';
import {ServiceAudio,scoreForService,serviceMix,serviceTracks,type ServiceAction} from './service-audio.js';
import cues from './route-cues.json';

const base = '/games/game628/audio/';
export type RouteScene = keyof typeof cues.beds;
export type RouteSound = {scene:RouteScene; moving:boolean; dialogue:boolean};
export type TownAudioMessage = {kind:'game628-town-audio'; attempt:string} & (
  {route:RouteSound; service?:never} | {service:ServiceAction; route?:never}
);

export class ReleaseAudio {
  private readonly music = new WebAudioPort({...cues.music,...serviceTracks},base);
  private readonly doors = new WebAudioPort(cues.doors,base);
  private readonly beds = Object.entries(cues.beds).map(([scene,file])=>({
    scene,file,gain:0,element:undefined as HTMLAudioElement|undefined,
  }));
  private context?:AudioContext;
  private stems?:StemMusic;
  private route?:RouteSound;
  private score = '';
  private volume = .65;
  private overlay = false;
  private unlocked = false;
  private fade = 0;
  readonly services = new ServiceAudio(effect=>{
    this.update();
    if(effect) this.door(effect);
  });

  unlock() {
    if(this.unlocked) return;
    this.unlocked = true;
    this.update();
  }

  setVolume(percent:number) {
    this.volume = percent/100;
    this.setLevels();
  }

  setOverlay(open:boolean) {
    this.overlay = open;
    this.update();
  }

  setRoute(next:RouteSound) {
    if(!Object.hasOwn(cues.beds,next.scene)) return;
    const previous = this.route?.scene;
    this.route = next;
    if(!this.stems && typeof AudioContext !== 'undefined') {
      try {
        this.context = new AudioContext();
        this.stems = new StemMusic(this.context,()=>{});
        void this.stems.load().then(()=>this.update());
      } catch (error) {
        console.warn('[628-audio] Street transport unavailable',error);
      }
    }
    if(this.context?.state==='suspended') void this.context.resume().catch(()=>{});
    this.update();
    const doorway = (scene:RouteScene)=>scene==='home'||scene==='bakery';
    if(previous!==undefined && previous!==next.scene) {
      if(doorway(next.scene)) this.door('door.open');
      else if(doorway(previous)) this.door('door.close');
    }
  }

  returnToTitle() {
    this.route = undefined;
    this.services.reset();
    this.stems?.dispose();
    this.stems = undefined;
    void this.context?.close().catch(()=>{});
    this.context = undefined;
    this.update();
  }

  dispose() {
    this.unlocked = false;
    this.returnToTitle();
    cancelAnimationFrame(this.fade);
    for(const bed of this.beds) bed.element?.pause();
  }

  private door(effect:string) {
    this.doors.play(effect,{volume:cues.mix.door*this.volume});
  }

  private get reduction() {
    return this.overlay || this.services.current?.dialogue || this.route?.dialogue ? serviceMix.dialogue : 1;
  }

  private update() {
    if(!this.unlocked) {
      if(this.score) this.music.stop(this.score);
      this.score='';
      return;
    }
    const scene = this.route?.scene;
    const visit = this.services.current;
    const outdoors = !visit && (scene==='street'||scene==='park');
    const score = visit ? scoreForService(visit.place) : !scene ? 'title'
      : outdoors && (!this.stems || this.stems.broken) ? 'fallback' : '';
    const state = !outdoors ? 'silent' : this.route?.dialogue ? 'chat' : this.route?.moving ? 'walk' : 'rest';
    this.stems?.choose(state,visit?.place ?? scene ?? 'title');
    if(this.score!==score) {
      if(this.score) this.music.stop(this.score);
      this.score=score;
      this.setLevels();
      if(score) this.music.play(score,{loop:true});
    }
    this.setLevels();
    const bedScene=visit ? undefined : scene;
    if(this.activeBed!==bedScene) {
      this.activeBed=bedScene;
      void this.fadeBeds();
    }
  }

  private activeBed?:RouteScene;
  private bedChange=0;

  private setLevels() {
    const effective=this.volume*this.reduction;
    const scoreGain=this.services.current ? serviceMix.interior : this.score==='title' ? cues.mix.title : cues.mix.street;
    this.music.setMasterVolume(effective*scoreGain);
    this.stems?.volume(effective*cues.mix.street);
    for(const bed of this.beds) if(bed.element) bed.element.volume=effective*cues.mix.bed*bed.gain;
  }

  private async fadeBeds() {
    cancelAnimationFrame(this.fade);
    const change=++this.bedChange;
    const active=this.beds.find(bed=>bed.scene===this.activeBed);
    if(active) {
      if(!active.element) {
        active.element=new Audio(base+active.file);
        active.element.loop=true;
        active.element.volume=0;
      }
      if(active.element.paused || active.element.readyState<3) {
        try {
          // Keep the outgoing bed audible until the browser can play the next loop.
          await active.element.play();
        } catch (error) {
          console.warn('[628-audio] Keeping the current ambient layer',error);
          return;
        }
      }
    }
    if(change!==this.bedChange || !this.unlocked)return;
    const from=this.beds.map(bed=>bed.gain);
    const start=performance.now();
    const step=(now:number)=>{
      const fraction=Math.max(0,Math.min(1,(now-start)/cues.mix.fadeMs));
      this.beds.forEach((bed,index)=>{
        const target=bed===active ? 1 : 0;
        const gain=from[index]!;
        bed.gain=gain+(target-gain)*fraction;
      });
      this.setLevels();
      if(fraction<1) this.fade=requestAnimationFrame(step);
    };
    this.fade=requestAnimationFrame(step);
  }
}
