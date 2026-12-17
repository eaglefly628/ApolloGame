import type {Transform} from '../../src/engine/protocol/components.js';
import type {GameAudio} from './game-audio.js';
import type {Conversation} from './street-conversation.js';
import cues from './cues.json';

type WeatherCue = {music: string; ambience: string; covered?: string; surface?: string};
const weather = cues.weather as Record<string, WeatherCue>;

export class StreetSound {
  private side: 'front' | 'back' = 'front';
  private previous?: {x: number; y: number};
  private distance = 0;
  private index = 0;
  private contactDelay = 0;
  private running = false;
  private target = '';
  private voice = '';

  constructor(private readonly audio: GameAudio) {}

  stop() {
    this.audio.speak();
    this.previous = undefined;
    this.distance = 0;
    this.target = '';
    this.voice = '';
    this.running = false;
  }

  sync(position: Transform, location: string, weatherId: string, running: boolean, conversation: Conversation) {
    if (location === 'A 前街') this.side = 'front';
    if (location === 'B 后街') this.side = 'back';
    const covered = location !== 'A 前街' && location !== 'B 后街';
    const base = cues[this.side];
    const climate = Object.hasOwn(weather, weatherId) ? weather[weatherId] : undefined;
    this.audio.background(conversation.music ?? climate?.music ?? base.music,
      (covered ? climate?.covered : undefined) ?? climate?.ambience ?? base.ambience,
      weatherId === 'weather.rain' ? 'rain' : 'street');

    if (conversation.target !== this.target) {
      this.audio.play(conversation.target ? 'dialogue.open' : 'dialogue.close');
      this.target = conversation.target;
    }
    if (conversation.voice !== this.voice) {
      this.voice = conversation.voice;
      this.audio.speak(this.voice);
    }

    const stride = cues.footstep;
    const delta = this.previous ? Math.hypot(position.x - this.previous.x, position.y - this.previous.y) : 0;
    this.previous = {x: position.x, y: position.y};
    if (delta > stride.resetMeters) {
      this.distance = 0;
      return;
    }
    if (delta < stride.minimumMeters) {
      if (++this.contactDelay > 6) {
        this.distance = 0;
        if (this.running) {
          this.audio.play('movement.run-stop');
          this.running = false;
        }
      }
      return;
    }
    this.contactDelay = 0;
    if (running !== this.running) this.audio.play(running ? 'movement.run-start' : 'movement.run-stop');
    this.running = running;
    const step = running ? stride.runMeters : stride.walkMeters;
    this.distance += delta;
    if (this.distance < step) return;
    this.distance -= step;
    const surface = (!covered && climate?.surface) || base.surface;
    this.audio.play(`footstep.${surface}.${this.index++ % 3 + 1}`, running ? 1 : .76);
  }
}
