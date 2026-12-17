import cues from './service-cues.json';

export type ServicePlace = keyof typeof cues.places;
export type ServiceAction = {
  type: 'service.enter' | 'service.exit';
  place: ServicePlace;
  visit: string;
} | {
  type: 'service.dialogue';
  place: ServicePlace;
  visit: string;
  open: boolean;
};

type Visit = {place:ServicePlace; visit:string; dialogue:boolean};

export class ServiceAudio {
  private visit?:Visit;

  constructor(private readonly changed:(effect?:string)=>void) {}

  get current() { return this.visit; }

  dispatch(action:ServiceAction):boolean {
    if (!action || !Object.hasOwn(cues.places,action.place) ||
        typeof action.visit!=='string' || !action.visit.trim()) return false;
    const cue = cues.places[action.place];
    const current = this.visit;
    if (action.type===cues.actions.enter) {
      if (current) return false;
      this.visit = {place:action.place,visit:action.visit,dialogue:false};
      this.changed(cue.enter);
      return true;
    }
    if (current?.place!==action.place || current.visit!==action.visit) return false;

    if (action.type===cues.actions.exit) {
      this.visit=undefined;
      this.changed(cue.exit);
      return true;
    }
    if (action.type===cues.actions.dialogue && 'open' in action &&
        typeof action.open==='boolean' && current.dialogue!==action.open) {
      this.visit = {...current,dialogue:action.open};
      this.changed();
      return true;
    }
    return false;
  }

  reset() {
    if (!this.visit) return;
    this.visit=undefined;
    this.changed();
  }
}

export const serviceTracks = Object.fromEntries(
  Object.values(cues.places).map(cue=>[cue.music,cue.file])
);
export const serviceMix = cues.mix;
export const scoreForService = (place:ServicePlace) => cues.places[place].music;
