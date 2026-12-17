import { SynthAudioPort, type SfxSpec } from '../../src/services/audio/synth-audio.js';
import bank from '../../public/games/game628/audio/dialogue.json';

const receivers: Readonly<Record<string, string>> = bank.receivers;
const lines = bank.lines as Readonly<Record<string, SfxSpec>>;

interface DialogueAudioOutput {
  play(clipId: string): void;
  stopAll(): void;
}

// Observe the existing active dialogue receiver and node after each host update.
// All pitches and timings come from the bank. The sim and subtitle source stay separate.
export class DialogueAudio {
  private current: string | undefined;
  private muted = false;

  constructor(private readonly output: DialogueAudioOutput = new SynthAudioPort(lines)) {}

  present(receiver?: string, node?: string): void {
    const role = receiver && Object.hasOwn(receivers, receiver) ? receivers[receiver] : undefined;
    const clip = role && node ? `${role}.${node}` : undefined;
    const next = clip && Object.hasOwn(lines, clip) ? clip : undefined;

    if (this.current === next) return;
    if (this.current) this.output.stopAll();
    this.current = next;
    if (next && !this.muted) this.output.play(next);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && this.current) this.output.stopAll();
  }
}
