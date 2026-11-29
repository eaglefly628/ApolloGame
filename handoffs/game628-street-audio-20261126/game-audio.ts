import {SynthAudioPort, type AudioCtxLike, type SfxSpec} from '../../src/services/audio/synth-audio.js';
import {SynthMusicPort, type MusicTrack} from '../../src/services/audio/synth-music.js';
import {WebAudioPort} from '../../src/services/audio/web-audio.js';
import musicData from '../../public/games/game628/audio/music.json';
import effectsData from '../../public/games/game628/audio/effects.json';
import dialogueData from '../../public/games/game628/audio/dialogue.json';
import catalog from '../../public/games/game628/audio/catalog.json';
import cues from './cues.json';

type StorageData = {volume: number};
const storageKey = 'game628.audio';
const tracks = musicData as Record<string, MusicTrack>;
type BackgroundMix = keyof typeof cues.mixer.background;
const softenedTracks = new Map<string, MusicTrack>();

function trackFor(id: string, background: BackgroundMix): MusicTrack {
  const source = tracks[id]!;
  if (background === 'interior') return source;
  const cached = softenedTracks.get(id);
  if (cached) return cached;
  const band = cues.mixer.streetVoicing;
  const softened: MusicTrack = {
    ...source,
    notes: source.notes.map(note => note.freq >= band.softenFromHz ? {
      ...note,
      wave: 'sine',
      gain: (note.gain ?? .06) * (note.freq >= band.upperRegisterHz ? band.upperRegisterGain : 1),
    } : note),
  };
  softenedTracks.set(id, softened);
  return softened;
}
const effects = effectsData as Record<string, SfxSpec>;
const voices = dialogueData.lines as Record<string, SfxSpec>;
const ambienceUrls = Object.fromEntries(Object.entries(catalog.ambience).map(([id, item]) => [id, item.file]));

export class GameAudio {
  private effect?: SynthAudioPort;
  private voice?: SynthAudioPort;
  private music?: SynthMusicPort;
  private context?: AudioContext;
  private readonly ambiance = new WebAudioPort(ambienceUrls, '/games/game628/audio/');
  private playingMusic = '';
  private playingAmbience = '';
  private playingVoice = '';
  private paused = false;
  private backgroundMix: BackgroundMix = 'interior';
  private readonly debug = [location.search, document.referrer ? new URL(document.referrer).search : '']
    .some(search => new URLSearchParams(search).has('audio-probe'));
  volume = 65;

  constructor() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}') as Partial<StorageData>;
      if (typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 100) this.volume = saved.volume;
    } catch {
      // Preferences are optional in browsers that block storage.
    }
  }

  private emit(type: string, id: string) {
    if (this.debug) window.dispatchEvent(new CustomEvent('game628:audio', {
      detail: {type, id, volume: this.volume, mix: this.backgroundMix, ...this.backgroundLevels()},
    }));
  }

  unlock() {
    if (!this.context) {
      const Audio = window.AudioContext ?? (window as Window & {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
      if (!Audio) return;
      try {
        this.context = new Audio();
      } catch (error) {
        console.warn('[game628:audio] context unavailable', error);
        return;
      }
      const ctx = this.context as AudioCtxLike;
      this.effect = new SynthAudioPort(effects, {ctx});
      this.voice = new SynthAudioPort(voices, {ctx});
      this.music = new SynthMusicPort({ctx});
      this.applyMix();
    }
    if (this.context.state === 'suspended') void this.context.resume().catch(error => {
      console.warn('[game628:audio] resume unavailable', error);
    });
  }

  get unlocked() { return !!this.context; }

  setVolume(value: number) {
    this.volume = Math.max(0, Math.min(100, value));
    try { localStorage.setItem(storageKey, JSON.stringify({volume: this.volume})); } catch { /* optional */ }
    this.applyMix();
    if (!this.volume) {
      this.voice?.stopAll();
      this.effect?.stopAll();
    }
  }

  setPaused(paused: boolean) {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) this.speak();
    this.applyMix();
  }

  private backgroundLevels() {
    const level = this.volume / 100;
    const {music, ambience} = cues.mixer.background[this.backgroundMix];
    const reduction = this.paused || this.playingVoice ? cues.mixer.duck : 1;
    return {musicGain: level * music * reduction, ambienceGain: level * ambience * reduction};
  }

  private applyMix() {
    const level = this.volume / 100;
    const {effect, voice} = cues.mixer;
    const {musicGain, ambienceGain} = this.backgroundLevels();
    this.music?.setVolume(musicGain);
    this.ambiance.setMasterVolume(ambienceGain);
    this.effect?.setMasterVolume(level * effect);
    this.voice?.setMasterVolume(level * voice);
  }

  background(music: string, ambience = '', mix: BackgroundMix = 'interior') {
    if (!this.unlocked) return;
    const voicingChanged = (mix === 'interior') !== (this.backgroundMix === 'interior');
    if (mix !== this.backgroundMix) {
      this.backgroundMix = mix;
      this.applyMix();
    }
    if (music !== this.playingMusic || (music && voicingChanged)) {
      this.playingMusic = music;
      if (music && Object.hasOwn(tracks, music)) this.music?.play(trackFor(music, mix));
      else this.music?.stop();
      this.emit('music', music);
    }
    if (ambience !== this.playingAmbience) {
      if (this.playingAmbience) this.ambiance.stop(this.playingAmbience);
      this.playingAmbience = ambience;
      if (ambience) this.ambiance.play(ambience, {loop: true});
      this.emit('ambience', ambience);
    }
  }

  play(id: string, gain = 1) {
    if (!this.effect || !this.volume || !Object.hasOwn(effects, id)) return;
    this.effect.play(id, {volume: gain});
    this.emit('effect', id);
  }

  speak(id = '') {
    const clip = this.paused || !this.volume || !Object.hasOwn(voices, id) ? '' : id;
    if (clip === this.playingVoice) return;
    if (this.playingVoice) {
      this.voice?.stopAll();
      this.emit('voice-stop', this.playingVoice);
    }
    this.playingVoice = clip;
    this.applyMix();
    if (clip && this.voice) {
      this.voice.play(clip);
      this.emit('voice', clip);
    }
  }

  dispose() {
    this.speak();
    this.effect?.stopAll();
    this.ambiance.stopAll();
    this.music?.stop();
    if (this.context) void this.context.close().catch(() => {});
  }
}

declare global {
  interface Window { game628Audio?: GameAudio }
}
