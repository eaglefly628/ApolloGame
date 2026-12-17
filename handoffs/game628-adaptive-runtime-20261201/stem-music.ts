// Local review transport. Audio is presentation only and never updates the world.
import mix from './stem-mix.json';

export type StemState = 'rest' | 'walk' | 'chat' | 'focus' | 'silent';
const levels = Object.fromEntries(mix.states.map(state => [state.id,state.levels]));
const beatSeconds = 60 / mix.bpm;
const folder = '/games/game628/audio/adaptive-20261201/';

type Ramp = {from:number; to:number; start:number; end:number};
type Track = {source:AudioBufferSourceNode; fader:GainNode; ramp:Ramp};
type Cue = {state:StemState; reason:string};
type Session = {at:number; tracks:Track[]};

export class StemMusic {
  private readonly master:GainNode;
  private loading?:Promise<void>;
  private session?:Session;
  private disposed = false;
  private cue:Cue = {state:'silent', reason:'title'};
  broken = false;

  constructor(
    private readonly context: AudioContext,
    private readonly debug: (type:string,id:string,detail:Record<string,unknown>)=>void,
  ) {
    this.master = context.createGain();
    this.master.gain.value = 0;
    this.master.connect(context.destination);
  }

  load() {
    this.loading ??= this.start().catch(error => {
      if (this.disposed) return;
      this.broken = true;
      console.warn('[game628:stems] using scene score',error);
    });
  }

  private async start() {
    const buffers = await Promise.all(mix.stems.map(async name => {
      const response = await fetch(folder+name+'.flac');
      if (!response.ok) throw Error('Missing stem: '+name);
      return this.context.decodeAudioData(await response.arrayBuffer());
    }));
    if (this.disposed) return;
    if (buffers.some(buffer=>buffer.length!==buffers[0]?.length)) throw Error('Stem loop lengths differ');
    const at = this.context.currentTime + .12;
    const state = this.cue.state;
    const tracks = buffers.map((buffer,index) => {
      const fader = this.context.createGain();
      const level = state==='silent' ? 0 : levels[state][index]!;
      fader.gain.value = level;
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(fader).connect(this.master);
      source.start(at);
      return {source,fader,ramp:{from:level,to:level,start:at,end:at+beatSeconds}};
    });
    this.session = {at,tracks};
    this.debug('stem-start',state,{reason:this.cue.reason,at,frames:buffers[0]?.length,tracks:tracks.length});
  }

  choose(state:StemState, reason:string) {
    if (this.cue.state===state && this.cue.reason===reason) return;
    const changed = this.cue.state!==state;
    this.cue = {state,reason};
    const session = this.session;
    if (!session) return;
    const now = this.context.currentTime;
    const beat = Math.max(0, Math.ceil((now+.03-session.at)/beatSeconds));
    const at = session.at + beat * beatSeconds;
    const targets = state==='silent' ? mix.stems.map(()=>0) : levels[state];
    if (changed) session.tracks.forEach((track,index) => {
      const {from,to,start,end} = track.ramp;
      const fraction = Math.max(0,Math.min(1,(now-start)/(end-start)));
      const current = from + (to-from)*fraction;
      const gain = track.fader.gain;
      const target = targets[index]!;
      const finish = at + mix.transitionBeats * beatSeconds;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(current,now);
      gain.setValueAtTime(current,at);
      gain.linearRampToValueAtTime(target,finish);
      track.ramp = {from:current,to:target,start:at,end:finish};
    });
    this.debug('stem-state',state,{reason,at,beat,origin:session.at,targets,changed});
  }

  volume(value:number) {
    this.master.gain.setTargetAtTime(value,this.context.currentTime,.04);
  }

  dispose() {
    this.disposed = true;
    for (const track of this.session?.tracks ?? []) {
      track.source.stop();
      track.source.disconnect();
      track.fader.disconnect();
    }
    this.master.disconnect();
    this.session = undefined;
  }
}
