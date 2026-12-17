import type { StemState } from './stem-music.js';

export type Activity = 'board'|'fishing'|'bus';
const room = (page:string) => page==='milk-tea-room'||page==='bakery-room';

export class SceneMusic {
  private page = '';
  private talk = false;
  private moving = false;
  private distance = 0;
  private lastMotion = -Infinity;
  private position?:{x:number;y:number};
  private activity?:{kind:Activity; state:StemState; reason:string};

  constructor(private readonly choose:(state:StemState,reason:string)=>void) {}

  get usesStems() { return this.page!=='' && this.page!=='face-studio' && !room(this.page); }
  get talking() { return this.talk; }

  walk(page:string, pose:{x:number;y:number}, now:number) {
    if (page!==this.page) {
      this.page = page;
      this.resetMotion();
    }
    const step = this.position ? Math.hypot(pose.x-this.position.x,pose.y-this.position.y) : 0;
    this.position = {x:pose.x,y:pose.y};
    if (step>.001 && step<.30) {
      this.distance += step;
      this.lastMotion = now;
      if (this.distance>.08) this.moving=true;
    } else if (step>=.30 || now-this.lastMotion>460) {
      this.distance=0;
      this.moving=false;
    }
    this.apply();
  }

  setTalk(talk:boolean) { this.talk=talk; this.apply(); }

  open(kind:Activity) {
    this.activity = {kind,state:kind==='bus'?'silent':'rest',reason:kind+'-entry'};
    this.apply();
  }

  update(kind:Activity, state:StemState, reason:string) {
    if (this.activity?.kind!==kind) return;
    this.activity = {kind,state,reason};
    this.apply();
  }

  close() {
    this.activity=undefined;
    this.resetMotion();
    this.apply();
  }

  leave() {
    this.page='';
    this.talk=false;
    this.close();
  }

  private resetMotion() {
    this.position=undefined;
    this.moving=false;
    this.distance=0;
    this.lastMotion=-Infinity;
  }

  private apply() {
    const activity = this.activity;
    if (activity) this.choose(activity.state,activity.reason);
    else if (!this.usesStems) this.choose('silent',this.page||'title');
    else if (this.talk) this.choose('chat','dialogue-open');
    else this.choose(this.moving?'walk':'rest',this.moving?'street-motion':'street-still');
  }
}
