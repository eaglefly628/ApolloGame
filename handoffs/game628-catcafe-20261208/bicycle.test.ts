// author: bicycle implementation — regression through the real shared cart entry.
import {describe, expect, it} from 'vitest';
import {applyCommand, initialState, validateState, type Command, type LifeState} from './cart/logic.js';
import {CASE_TIMES, causal} from './case-types.js';
import {BICYCLE_CONFIG} from './bicycle.js';
import {recallCase} from './social-case.js';

function fixture(config?: LifeState['config']) {
  let state = initialState('2026-12-06', 'bike-regression', 31, config);
  let n = 0;
  validateState(state);
  return {
    get state() { return state; },
    dispatch(command: Command, ok = true) {
      state = applyCommand(state, command);
      validateState(state);
      expect(state.last?.ok, state.notice).toBe(ok);
      return state;
    },
    cmd(kind: string, args: Partial<Command> = {}, ok = true) {
      return this.dispatch({id: 'bike-command-' + ++n, kind, ...args}, ok);
    },
  };
}

function reserved(config?: LifeState['config']) {
  const f = fixture(config);
  f.cmd('location', {target: 'bike-repair'});
  f.cmd('bike-accept');
  f.cmd('location', {target: 'home-room'});
  f.cmd('sleep');
  f.cmd('location', {target: 'bike-repair'});
  f.cmd('clock', {day: 2, minute: CASE_TIMES.diagnose});
  expect(causal(f.state)).toMatchObject({day: 2, reserved: true, bike: {accepted: true, doneBy: 'none'}});
  return f;
}

function diagnosed(f: ReturnType<typeof fixture>) {
  f.cmd('bike-spin');
  f.cmd('bike-brake');
  f.cmd('bike-fender');
}

function readyToReturn(f: ReturnType<typeof fixture>, offset = 1) {
  diagnosed(f);
  f.cmd('bike-adjust', {amount: offset});
  f.cmd('bike-spin');
  f.cmd('bike-road');
}

describe('one actual bicycle order in the life cart', () => {
  it('pays only after every hands-on step and return, using the existing wallet and skill', () => {
    const f = reserved(), wallet = f.state.wallet.common, xp = f.state.skills.bikeRepair;
    const orderId = causal(f.state).orderId;
    readyToReturn(f);
    expect(f.state.wallet.common).toBe(wallet);
    expect(f.state.skills.bikeRepair).toBe(xp);
    expect(causal(f.state).bike).toMatchObject({paid: false, doneBy: 'none', roadVerified: true});
    f.cmd('bike-return');
    expect(causal(f.state).orderId).toBe(orderId);
    expect(causal(f.state).bike).toMatchObject({paid: true, doneBy: 'player'});
    expect(f.state.wallet.common).toBe(wallet + BICYCLE_CONFIG.wage);
    expect(f.state.skills.bikeRepair).toBe(xp + BICYCLE_CONFIG.bikeRepairXp);
    const wages = f.state.ledger.filter(t => t.id === 'bike-wage:' + orderId);
    expect(wages).toHaveLength(1);
    expect(wages[0].postings.reduce((sum, posting) => sum + posting.amount, 0)).toBe(0);
    expect(wages[0].postings).toEqual([
      {account: 'wallet', currency: 'common', amount: BICYCLE_CONFIG.wage},
      {account: 'external', currency: 'common', amount: -BICYCLE_CONFIG.wage},
    ]);
  });

  it('rejects skipped checks, direct adjustment, direct road test and direct return', () => {
    const f = reserved(), before = structuredClone(causal(f.state).bike);
    for (const kind of ['bike-brake', 'bike-fender', 'bike-road', 'bike-return', 'bike-unknown']) {
      f.cmd(kind, {}, false);
      expect(causal(f.state).bike).toEqual(before);
    }
    f.cmd('bike-adjust', {amount: 1}, false);
    expect(causal(f.state).bike).toEqual(before);
    f.cmd('bike-spin');
    f.cmd('bike-fender', {}, false);
    f.cmd('bike-brake');
    f.cmd('bike-adjust', {amount: 1}, false);
    f.cmd('bike-fender');
    f.cmd('bike-return', {}, false);
  });

  it('lets the player reserve the future order, but not inspect before the actual appointment', () => {
    const f = fixture();
    f.cmd('location', {target: 'bike-repair'});
    f.cmd('bike-accept');
    const orderId = causal(f.state).orderId;
    expect(causal(f.state).reserved).toBe(false);
    f.cmd('bike-spin', {}, false);
    f.cmd('location', {target: 'home-room'});
    f.cmd('sleep');
    f.cmd('location', {target: 'bike-repair'});
    f.cmd('clock', {day: 2, minute: CASE_TIMES.diagnose - 1});
    f.cmd('bike-spin', {}, false);
    expect(causal(f.state).bike.wheelChecked).toBe(false);
    f.cmd('clock', {day: 2, minute: CASE_TIMES.diagnose});
    f.cmd('bike-spin');
    expect(causal(f.state).orderId).toBe(orderId);
  });

  it('does not inspect without an actual reservation if the underlying bread reservation failed', () => {
    const config = structuredClone(initialState('2026-12-06').config);
    config.dailyStock.wholemeal = 1;
    const f = fixture(config);
    f.cmd('location', {target: 'bike-repair'});
    f.cmd('bike-accept');
    f.cmd('location', {target: 'home-room'});
    f.cmd('sleep');
    f.cmd('location', {target: 'bakery-room'});
    f.cmd('buy', {item: 'wholemeal', amount: 1});
    f.cmd('clock', {day: 2, minute: CASE_TIMES.diagnose});
    f.cmd('location', {target: 'bike-repair'});
    f.cmd('bike-spin', {}, false);
    expect(causal(f.state)).toMatchObject({reserved: false, bike: {wheelChecked: false, paid: false}});
  });

  it('gives NPC completion no player wage or XP and refuses late acceptance', () => {
    const f = fixture(), wallet = f.state.wallet.common, xp = f.state.skills.bikeRepair;
    f.cmd('sleep');
    f.cmd('clock', {day: 2, minute: CASE_TIMES.diagnose});
    f.cmd('location', {target: 'bike-repair'});
    f.cmd('bike-spin', {}, false);
    f.cmd('clock', {day: 2, minute: CASE_TIMES.repair});
    expect(causal(f.state).bike.doneBy).toBe('npc');
    f.cmd('bike-accept', {}, false);
    f.cmd('bike-return', {}, false);
    expect(f.state.wallet.common).toBe(wallet);
    expect(f.state.skills.bikeRepair).toBe(xp);
    expect(f.state.ledger.some(t => t.id.startsWith('bike-wage:'))).toBe(false);
  });

  it('rejects foreign orders, unexpected amounts, wrong locations and the wrong era', () => {
    const f = reserved();
    f.cmd('bike-spin', {target: 'some-other-order'}, false);
    f.cmd('bike-spin', {amount: 99}, false);
    f.cmd('bike-spin', {item: 'wholemeal'}, false);
    f.cmd('location', {target: 'crowd-street'});
    f.cmd('bike-spin', {}, false);
    f.cmd('location', {target: 'bike-pickup'});
    f.cmd('bike-spin');
    f.cmd('era', {era: 'ancient'});
    f.cmd('bike-brake', {}, false);
    expect(causal(f.state).bike.brakeExcluded).toBe(false);
  });

  it('rejects noninteger and out-of-range offsets without destroying the current adjustment', () => {
    const f = reserved();
    diagnosed(f);
    for (const amount of [-3, 3, .5, NaN, Infinity]) {
      f.cmd('bike-adjust', {amount}, false);
      expect(causal(f.state).bike.offset).toBe(0);
    }
    f.cmd('bike-adjust', {}, false);
    expect(causal(f.state).bike.offset).toBe(0);
  });

  it('requires an actual successful re-spin after either qualifying offset', () => {
    for (const offset of [1, 2]) {
      const f = reserved();
      diagnosed(f);
      f.cmd('bike-adjust', {amount: offset});
      f.cmd('bike-road', {}, false);
      f.cmd('bike-return', {}, false);
      f.cmd('bike-spin');
      f.cmd('bike-return', {}, false);
      f.cmd('bike-road');
      f.cmd('bike-return');
      expect(causal(f.state).bike.doneBy).toBe('player');
    }
  });

  it('keeps the rubbing noise for all three nonqualifying offsets', () => {
    const f = reserved();
    diagnosed(f);
    for (const offset of [-2, -1, 0]) {
      f.cmd('bike-adjust', {amount: offset});
      f.cmd('bike-spin');
      expect(causal(f.state).bike.spinVerified).toBe(false);
      f.cmd('bike-road', {}, false);
      f.cmd('bike-return', {}, false);
    }
    expect(f.state.skills.bikeRepair).toBe(0);
  });

  it('invalidates both verification steps after a later adjustment, even to the same number', () => {
    const f = reserved();
    readyToReturn(f);
    f.cmd('bike-adjust', {amount: 1});
    expect(causal(f.state).bike).toMatchObject({spinVerified: false, roadVerified: false});
    f.cmd('bike-return', {}, false);
    f.cmd('bike-road', {}, false);
    f.cmd('bike-spin');
    f.cmd('bike-road');
    f.cmd('bike-return');
  });

  it('deduplicates wages and XP by order across repeated request IDs and new request IDs', () => {
    const f = reserved();
    readyToReturn(f);
    const command = {id: 'finish-this-order-once', kind: 'bike-return'};
    f.dispatch(command);
    const wallet = structuredClone(f.state.wallet), xp = f.state.skills.bikeRepair, ledger = f.state.ledger.length;
    f.dispatch(command);
    f.cmd('bike-return');
    f.cmd('bike-return');
    expect(f.state.wallet).toEqual(wallet);
    expect(f.state.skills.bikeRepair).toBe(xp);
    expect(f.state.ledger).toHaveLength(ledger);
    expect(f.state.events.filter(e => e.kind === 'bike-returned')).toHaveLength(1);
    f.cmd('bike-adjust', {amount: 0}, false);
  });

  it('does not consume a request or grant XP on a failed wallet transaction, and permits retry', () => {
    const config = structuredClone(initialState('2026-12-06').config);
    config.startingWallet = config.values.economy.balanceRangePerAccount[1] - 1;
    const f = reserved(config);
    readyToReturn(f);
    const before = structuredClone(f.state), pay = {id: 'retry-after-room-in-wallet', kind: 'bike-return'};
    f.dispatch(pay, false);
    expect(f.state.ledger).toEqual(before.ledger);
    expect(f.state.skills.bikeRepair).toBe(before.skills.bikeRepair);
    expect(f.state.events).toEqual(before.events);
    expect(causal(f.state).bike).toMatchObject({paid: false, doneBy: 'none'});
    f.cmd('deposit', {amount: BICYCLE_CONFIG.wage});
    f.dispatch(pay);
    expect(f.state.ledger.filter(t => t.id.startsWith('bike-wage:'))).toHaveLength(1);
  });

  it('clamps the existing repair skill to its existing range rather than adding another XP field', () => {
    const config = structuredClone(initialState('2026-12-06').config);
    config.values.player.skills.initialXp.bikeRepair = 99;
    const f = reserved(config);
    readyToReturn(f);
    f.cmd('bike-return');
    expect(f.state.skills.bikeRepair).toBe(100);
    expect(Object.keys(f.state.skills)).toEqual(Object.keys(config.values.player.skills.initialXp));
  });

  it('does not hand over reserved bread at 13:18 while the accepted repair is unfinished', () => {
    const f = reserved();
    f.cmd('clock', {day: 2, minute: CASE_TIMES.pickup});
    expect(causal(f.state)).toMatchObject({delivered: false, promise: {status: 'pending'}, bike: {doneBy: 'none'}});
    expect(f.state.events.some(e => e.kind === 'case-pickup')).toBe(false);
    readyToReturn(f);
    f.cmd('bike-return');
    expect(causal(f.state)).toMatchObject({delivered: true, promise: {status: 'fulfilled'}, bike: {doneBy: 'player'}});
    expect(f.state.events.filter(e => e.kind === 'case-pickup')).toHaveLength(1);
  });

  it('keeps a closed-shop pickup pending, then fulfills once at the next 07:05 end stamp', () => {
    const f = reserved(), orderId = causal(f.state).orderId;
    f.cmd('clock', {day: 2, minute: CASE_TIMES.pickupClose});
    readyToReturn(f);f.cmd('bike-return');
    const stock = structuredClone(f.state.stock), ledger = structuredClone(f.state.ledger);
    expect(causal(f.state)).toMatchObject({delivered: false, promise: {status: 'pending'}});
    f.cmd('location', {target: 'home-room'});f.cmd('sleep');
    expect(causal(f.state).delivered).toBe(false);
    f.cmd('clock', {day: 3, minute: CASE_TIMES.reserve - 1});
    expect(causal(f.state).delivered).toBe(false);
    f.cmd('clock', {day: 3, minute: CASE_TIMES.reserve});
    expect(causal(f.state)).toMatchObject({day: 2, orderId, delivered: true, promise: {status: 'fulfilled'}});
    expect(f.state.events.find(e => e.kind === 'case-pickup')).toMatchObject({townDay: 3, minute: 425});
    f.cmd('clock', {day: 3, minute: CASE_TIMES.reserve + 1});
    expect(f.state.events.filter(e => e.kind === 'case-pickup')).toHaveLength(1);
    expect(f.state.stock).toEqual(stock);expect(f.state.ledger).toEqual(ledger);
  });

  it('uses the actual next-day real date when offline resumes a closed-shop pickup at opening', () => {
    const f = reserved();
    f.cmd('clock', {day: 2, minute: CASE_TIMES.pickupClose});
    readyToReturn(f);f.cmd('bike-return');
    f.cmd('clock', {day: 2, minute: CASE_TIMES.pickupClose, hostNow: Date.parse('2026-12-06T05:30:00Z')});
    const orderId = causal(f.state).orderId, stock = structuredClone(f.state.stock);
    const nextOpen = f.state.hostTime + (1440 + CASE_TIMES.reserve - CASE_TIMES.pickupClose) * 60_000;
    f.cmd('offline', {hostNow: nextOpen, realDate: '2026-12-07'});
    expect(f.state.events.find(e => e.kind === 'case-pickup')).toMatchObject({townDay: 3, minute: 425, realDate: '2026-12-07'});
    expect(causal(f.state).orderId).toBe(orderId);expect(f.state.stock).toEqual(stock);
    f.cmd('offline', {hostNow: nextOpen, realDate: '2026-12-07'});
    expect(f.state.events.filter(e => e.kind === 'case-pickup')).toHaveLength(1);
    expect(f.state.ledger.filter(t => t.id === 'bike-wage:' + orderId)).toHaveLength(1);
  });

  it('gives the actual diagnosis and completion to three participants, never automatically to Guilan', () => {
    const f = reserved();
    readyToReturn(f);
    f.cmd('bike-return');
    for (const kind of ['bike-diagnosed', 'bike-returned']) {
      const event = f.state.events.find(e => e.kind === kind)!;
      expect(event.case).toMatchObject({orderId: causal(f.state).orderId, topic: 'bicycle-noise', certainty: 'observed', claim: kind === 'bike-diagnosed' ? 'fender-contact' : 'repaired'});
      for (const owner of ['player', 'resident-19', 'resident-08']) {
        expect(f.state.knowledge[owner].some(k => k.eventId === event.id)).toBe(true);
      }
      expect(f.state.knowledge['resident-03'].some(k => k.eventId === event.id)).toBe(false);
      expect(event.case!.evidence.length).toBeGreaterThan(0);
      expect(event.case!.evidence.every(id => f.state.events.some(e => e.id === id))).toBe(true);
    }
    expect(f.state.events.filter(e => e.kind === 'case-diagnosis' || e.kind === 'case-repair')).toHaveLength(0);
    expect(recallCase(f.state, 'resident-03').answer).toContain('还没收到检查结果');
  });

  it('makes the player-completed diagnosis usable by the actual relay and preserves the corrected guess', () => {
    const f = reserved();
    readyToReturn(f);
    f.cmd('bike-return');
    const originalGuess = f.state.events.find(e => e.case?.claim === 'brake-guess')!;
    const diagnosis = f.state.events.find(e => e.kind === 'bike-diagnosed')!;
    expect(diagnosis.case?.corrects).toBe(originalGuess.id);
    expect(f.state.knowledge['resident-03'].find(k => k.eventId === originalGuess.id)?.correctedBy).toBeUndefined();
    f.cmd('location', {target: 'bakery-room'});
    f.cmd('case-relay-now');
    const relay = f.state.events.find(e => e.kind === 'case-relay')!;
    expect(relay.case?.evidence).toEqual([diagnosis.id]);
    expect(f.state.knowledge['resident-03'].find(k => k.eventId === originalGuess.id)?.correctedBy).toBe(relay.id);
    expect(f.state.events.some(e => e.id === originalGuess.id)).toBe(true);
    expect(recallCase(f.state, 'resident-03').answer).toContain('已经更正');
    f.cmd('case-relay-now');
    expect(f.state.events.filter(e => e.kind === 'case-relay')).toHaveLength(1);
    expect(f.state.ledger.filter(t => t.id.startsWith('bike-wage:'))).toHaveLength(1);
  });

  it('does not rewrite a later successful recheck as current noise when brake/fender buttons repeat', () => {
    const f = reserved();
    readyToReturn(f);
    const events = f.state.events.length;
    f.cmd('bike-brake');
    f.cmd('bike-fender');
    expect(f.state.events).toHaveLength(events);
    expect(causal(f.state).bike).toMatchObject({spinVerified: true, roadVerified: true});
  });
});
