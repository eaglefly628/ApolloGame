import { SynthAudioPort, type AudioCtxLike, type SfxSpec } from '../../src/services/audio/synth-audio.js';
import { WebAudioPort } from '../../src/services/audio/web-audio.js';
import baseEffects from './audio-base-effects.json';
import additions from './audio-new-effects.json';
import voices from './audio-new-voices.json';

const clips = { ...baseEffects, ...additions } as Record<string, SfxSpec>;
const vocal = voices as Record<string, SfxSpec>;
const media = (base: string, names: readonly string[]) =>
  Object.fromEntries(names.map(name => [name, base + name + '.flac']));
const prefix = '/games/game628/audio/';
const activity = 'activity-20261201/';
const theme = {
  'env.day': 'clear', 'weather.clear': 'clear', 'weather.rain': 'drizzle',
  'weather.snow': 'heavy-snow', 'env.evening': 'lyric-night', 'env.night': 'lyric-night',
  'weather.fog': 'clear',
} as const;

export class CandidateAudio {
  private readonly music = new WebAudioPort({
    ...media(activity, ['clear', 'drizzle', 'heavy-snow', 'lyric-night', 'milk-tea']),
    ...media('play-music-20261201/', ['card-table', 'chess-table', 'fishing-pond']),
  }, prefix);
  private readonly ambiance = new WebAudioPort({
    ...media(activity, ['clear-ambience', 'drizzle-ambience', 'heavy-snow-ambience']),
    ...media('ambience/', ['street-night', 'bakery-room', 'pond', 'bus-cabin']),
  }, prefix);
  private context?: AudioContext;
  private effects?: SynthAudioPort;
  private voices?: SynthAudioPort;
  private settings = false;
  private receipt = false;
  private speech = false;
  private speechEnd?: number;
  private score = '';
  private bed = '';
  private position?: {x: number; y: number};
  private distance = 0;
  private step = 0;
  private motion = '';
  private area = '';
  volume = .65;

  private report(type: string, id: string) {
    if (new URLSearchParams(location.search).has('audio-probe')) {
      window.dispatchEvent(new CustomEvent('game628:activity-audio', {detail: {type, id}}));
    }
  }

  unlock() {
    if (!this.context && window.AudioContext) {
      try {
        this.context = new AudioContext();
        const ctx = this.context as AudioCtxLike;
        this.effects = new SynthAudioPort(clips, {ctx});
        this.voices = new SynthAudioPort(vocal, {ctx});
        this.mix();
      } catch (error) {
        console.warn('[game628:activity-audio] context unavailable', error);
      }
    }
    if (this.context?.state === 'suspended') void this.context.resume().catch(() => {});
  }

  setVolume(percent: number) {
    this.volume = Math.max(0, Math.min(1, percent / 100));
    if (!this.volume) {
      this.effects?.stopAll();
      this.speak();
    }
    this.mix();
  }

  setMenu(open: boolean) { if (this.settings !== open) { this.settings = open; this.mix(); } }
  setReceipt(open: boolean) { if (this.receipt !== open) { this.receipt = open; this.mix(); } }

  private mix() {
    const reduction = this.settings || this.receipt || this.speech ? .43 : 1;
    this.music.setMasterVolume(this.volume * reduction * (this.score === 'milk-tea' ? .50 : .34));
    this.ambiance.setMasterVolume(this.volume * reduction * .23);
    this.effects?.setMasterVolume(this.volume * .62);
    this.voices?.setMasterVolume(this.volume * .75);
  }

  background(score = '', bed = '') {
    if (!this.context) return;
    if (score !== this.score) {
      if (this.score) this.music.stop(this.score);
      this.score = score;
      this.mix();
      if (score) this.music.play(score, {loop: true});
      this.report('music', score);
    }
    if (bed !== this.bed) {
      if (this.bed) this.ambiance.stop(this.bed);
      this.bed = bed;
      if (bed) this.ambiance.play(bed, {loop: true});
      this.report('ambience', bed);
    }
  }

  play(id: string, gain = 1) {
    if (!this.effects || !this.volume || !Object.hasOwn(clips, id)) return;
    this.effects.play(id, {volume: gain});
    this.report('effect', id);
  }

  speak(id = '') {
    this.voices?.stopAll();
    window.clearTimeout(this.speechEnd);
    const clip = vocal[id];
    this.speech = Boolean(clip && this.voices && this.volume);
    this.mix();
    if (!this.speech) return;
    this.voices?.play(id);
    this.report('voice', id);
    const hold = Math.max(...clip.partials.map(part => (part.at ?? 0) + (part.dur ?? .12)));
    this.speechEnd = window.setTimeout(() => {
      this.speech = false;
      this.mix();
    }, hold * 1000);
  }

  walk(page: string, weather: string, p: {x: number; y: number}, running: boolean) {
    if (!this.context || page === 'face-studio') return;
    const shop = page === 'milk-tea-room' || page === 'bakery-room';
    const score = page === 'milk-tea-room' ? 'milk-tea' : (theme[weather as keyof typeof theme] ?? 'clear');
    const bed = shop ? (page === 'bakery-room' ? 'bakery-room' : '') :
      score === 'lyric-night' ? 'street-night' : score + '-ambience';
    this.background(score, bed);
    if (page !== this.area) {
      this.area = page;
      this.position = undefined;
      this.distance = 0;
      this.motion = '';
    }
    const delta = this.position ? Math.hypot(p.x - this.position.x, p.y - this.position.y) : 0;
    this.position = {x: p.x, y: p.y};
    if (delta > .35) this.distance = 0;
    if (delta < .001 || delta > .35) {
      if (this.motion === 'run') this.play('movement.run-stop', .7);
      this.motion = '';
      return;
    }
    if (running && this.motion !== 'run') this.play('movement.run-start', .7);
    if (!running && this.motion === 'run') this.play('movement.run-stop', .7);
    this.motion = running ? 'run' : 'walk';
    this.distance += delta;
    const stride = running ? .79 : .60;
    if (this.distance < stride) return;
    this.distance -= stride;
    const surface = shop ? 'wood' : weather === 'weather.snow' ? 'snow' : 'stone';
    this.play(`footstep.${surface}.${++this.step % 3 + 1}`, running ? .83 : .64);
  }

  dispose() {
    this.speak();
    this.effects?.stopAll();
    this.music.stopAll();
    this.ambiance.stopAll();
    if (this.context) void this.context.close().catch(() => {});
  }
}

declare global { interface Window { game628CandidateAudio?: CandidateAudio } }
