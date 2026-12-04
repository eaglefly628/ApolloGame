import type { ClubView } from './contract.js';
import type { CandidateAudio } from './candidate-audio.js';

export class BoardAudio {
  private prior?: ClubView;
  private round = '';

  constructor(private readonly audio: CandidateAudio) {}

  present(next: ClubView, round: string) {
    const prior = this.prior;
    const previousRound = this.round;
    this.prior = next;
    this.round = round;
    const mode = next.mode;
    this.audio.setReceipt(next.rulesOpen || Boolean(next.result));
    this.audio.background(mode === 'gomoku' ? 'chess-table' : mode ? 'card-table' : '');
    if (!mode) return;
    if (prior?.mode !== mode || previousRound !== round) {
      this.audio.play(mode === 'holdem' ? 'table.card-deal' : mode === 'mahjong' ? 'table.tile' : 'table.ready');
      return;
    }
    if (mode === 'gomoku' && next.board?.lastMove != null && next.board.lastMove !== prior.board?.lastMove) {
      this.audio.play('resident.chess-piece');
    }
    if (mode === 'holdem' && (next.community?.length ?? 0) > (prior.community?.length ?? 0)) {
      this.audio.play('table.card-deal');
    } else if (mode === 'holdem' && (next.pot ?? 0) > (prior.pot ?? 0)) {
      this.audio.play('table.chip');
    }
    const tiles = (view: ClubView) => (view.rivers ?? []).reduce((sum, river) => sum + river.tiles.length, 0);
    if (mode === 'mahjong' && tiles(next) > tiles(prior)) this.audio.play('table.tile');
    if (next.result && !prior.result) this.audio.play('table.end');
  }
}
