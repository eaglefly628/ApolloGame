import {afterEach, describe, expect, it, vi} from 'vitest';
import {MemorySavePort, sealEnvelope, type SaveEnvelope} from '../../src/services/save/index.js';
import {invCount} from '../../src/skills/tier2/inventory.js';
import economyConfig from '../../library/game628-life-slice/economy.json';
import content from '../../library/game628-life-slice/content.json';
import {shift, knowsUsual, type Command, type LifeState} from '../../library/game628-life-slice/logic.js';
import {createLifeRuntime, codec, SLOT, type LifeRuntime} from './life-runtime.js';
import {stores} from './shop.js';

// All business actions travel through QueuedInputSource -> real Engine -> SavePort.
// No applyCommand calls, fake rule systems, or mutations of runtime.read() results.
const sessions: LifeRuntime[] = [];
let quoteSequence = 0;
type Options = Partial<Parameters<typeof createLifeRuntime>[0]>;
async function open(port = new MemorySavePort(), options: Options = {}) {
  const runtime = await createLifeRuntime({port, now: () => 123, realDate: '2026-12-01', ...options});
  sessions.push(runtime);
  return runtime;
}
async function act(runtime: LifeRuntime, kind: string, command?: Partial<Command>) {
  const result = await runtime.dispatch(kind, command);
  expect(result, `${kind}: ${result.message}`).toMatchObject({ok: true});
  return result;
}
function quoteShelf(runtime: LifeRuntime, item: string) {
  runtime.beginQuote(`display-bakery-room-${item}`, ++quoteSequence);
}
async function shelf(runtime: LifeRuntime, item: string) {
  quoteShelf(runtime, item);
  const result = await runtime.economy.buy(stores[0], item, 1);
  expect(result, `实体价签购买 ${item}`).toEqual({ok: true});
}
async function finishShift(runtime: LifeRuntime, confirmation: 'ask' | 'remember') {
  await runtime.setLocation('bakery-room');
  await act(runtime, 'start');
  await act(runtime, 'read-order');
  await act(runtime, confirmation);
  await act(runtime, 'take', {item: 'wholemeal'});
  await act(runtime, 'bag');
  await act(runtime, 'serve');
}
function count(state: LifeState, item: string) { return invCount(state.bag, item); }
function belongings(state: LifeState) {
  return Object.fromEntries([...new Set(state.bag.items.map(item => item.kind))]
    .sort().map(kind => [kind, count(state, kind)]));
}
function wages(state: LifeState) { return state.ledger.filter(entry => entry.id.startsWith('wage:')); }
afterEach(() => { for (const runtime of sessions.splice(0)) runtime.dispose(); quoteSequence = 0; vi.restoreAllMocks(); });

describe('Game628 life business integration through the actual runtime', () => {
  it('first asks the regular customer, then remembers him on a second paid shift on the same real date', async () => {
    const runtime = await open();
    expect(knowsUsual(runtime.read())).toBe(false);
    await runtime.setLocation('bakery-room');
    await act(runtime, 'start');
    await act(runtime, 'read-order');
    expect(await runtime.dispatch('remember')).toMatchObject({ok: false});
    expect(shift(runtime.read())?.stage).toBe('order');
    await act(runtime, 'ask');
    expect(knowsUsual(runtime.read())).toBe(true);
    for (const [kind, arg] of [['take', {item: 'wholemeal'}], ['bag', {}], ['serve', {}], ['pay', {}]] as const)
      await act(runtime, kind, arg);
    expect(runtime.read().wallet.common).toBe(60);
    const personalityAfterDayOne = runtime.read().personality;
    await act(runtime, 'sleep');
    expect(runtime.read()).toMatchObject({townDay: 2, realDate: '2026-12-01'});
    await finishShift(runtime, 'remember');
    expect(shift(runtime.read())).toMatchObject({day: 2, remembered: true, stage: 'complete'});
    await act(runtime, 'pay');
    const state = runtime.read();
    expect(state.wallet.common).toBe(80);
    expect(state.skills).toEqual({preparation: 2, service: 2});
    expect(wages(state)).toHaveLength(2);
    expect(new Set(wages(state).map(entry => entry.id)).size).toBe(2);
    expect(state.personality.curiosity).toBe(personalityAfterDayOne.curiosity);
    expect(state.relations.find(relation => relation.from === 'resident-08' && relation.to === 'player')?.affection).toBe(2);
    expect(state.knowledge['resident-08'].some(memory => memory.facts.includes('这个帮工记得我的早餐。'))).toBe(true);
  });

  it('never pays the same shift twice, including command replay and a reopened save', async () => {
    const port = new MemorySavePort(), runtime = await open(port);
    await finishShift(runtime, 'ask');
    await act(runtime, 'pay', {id: 'pay:first'});
    const paid = runtime.read();
    await act(runtime, 'pay', {id: 'pay:first'});
    expect(await runtime.dispatch('pay', {id: 'pay:again'})).toMatchObject({ok: false});
    expect(runtime.read().wallet).toEqual(paid.wallet);
    expect(wages(runtime.read())).toEqual(wages(paid));
    runtime.dispose();
    const reopened = await open(port);
    await act(reopened, 'pay', {id: 'pay:first'});
    expect(await reopened.dispatch('pay', {id: 'pay:after-load'})).toMatchObject({ok: false});
    expect(reopened.read().wallet).toEqual(paid.wallet);
    expect(wages(reopened.read())).toEqual(wages(paid));
  });

  it('keeps bank transfers conservative and rejects a reused transaction ID with changed payload', async () => {
    const port = new MemorySavePort(), runtime = await open(port);
    await act(runtime, 'deposit', {id: 'bank:unique', amount: 10});
    expect(runtime.read()).toMatchObject({wallet: {common: 30}, bank: {common: 170}});
    await act(runtime, 'deposit', {id: 'bank:unique', amount: 10});
    expect(await runtime.dispatch('deposit', {id: 'bank:unique', amount: 11})).toMatchObject({ok: false, message: expect.stringContaining('冲突')});
    expect(await runtime.dispatch('withdraw', {id: 'bank:unique', amount: 10})).toMatchObject({ok: false});
    expect(await runtime.dispatch('deposit', {amount: 1000})).toMatchObject({ok: false});
    await act(runtime, 'withdraw', {id: 'bank:return', amount: 7});
    const state = runtime.read();
    expect(state.wallet.common + state.bank.common).toBe(200);
    expect(state.ledger.filter(entry => entry.id === 'bank:unique')).toHaveLength(1);
    expect(state.ledger.filter(entry => entry.id.startsWith('bank:')).every(entry => entry.postings.reduce((total, posting) => total + posting.amount, 0) === 0)).toBe(true);
    runtime.dispose();
    const reopened = await open(port);
    await act(reopened, 'deposit', {id: 'bank:unique', amount: 10});
    expect(reopened.read().wallet).toEqual(state.wallet);
    expect(reopened.read().bank).toEqual(state.bank);
  });

  it('uses the real shelf catalog adapter as a view of the same wallet, stock and bag', async () => {
    const port = new MemorySavePort(), runtime = await open(port);
    const store = stores.find(store => store.id === 'bakery')!;
    const product = store.products.find(product => product.id === 'wholemeal')!;
    await runtime.setLocation('bakery-room');
    quoteShelf(runtime, product.id);
    expect(await runtime.economy.buy(store, product.id, 1)).toEqual({ok: true});
    expect(await runtime.economy.buy(store, product.id, 1)).toEqual({ok: true});
    expect(runtime.economy.balance()).toBe(37);
    expect(runtime.economy.owned(store, product)).toBe(1);
    expect(runtime.economy.stock(store, product)).toBe(5);
    expect(runtime.economy.bag()).toEqual({used: 4, capacity: 16});
    expect(runtime.read().ledger.filter(entry => entry.id.startsWith('buy:'))).toHaveLength(1);
    await act(runtime, 'deposit', {amount: 5});
    expect(runtime.economy.balance()).toBe(32);
    runtime.dispose();
    const reopened = await open(port);
    expect(reopened.economy.balance()).toBe(32);
    expect(reopened.economy.owned(store, product)).toBe(count(reopened.read(), product.id));
    expect(reopened.economy.stock(store, product)).toBe(5);
  });

  it('rejects purchases without a live matching shelf quote, including raw commands and stale revisions', async () => {
    const runtime = await open();
    await runtime.setLocation('bakery-room');
    const store = stores[0], initial = runtime.read();
    expect(await runtime.economy.buy(store, 'wholemeal', 1)).toMatchObject({ok: false});
    quoteShelf(runtime, 'wholemeal');
    expect(await runtime.dispatch('buy', {item: 'wholemeal'})).toMatchObject({ok: false});
    quoteShelf(runtime, 'wholemeal');
    expect(await runtime.economy.buy({...store, id: 'not-bakery', target: 'not-bakery'}, 'wholemeal', 1)).toMatchObject({ok: false});
    quoteShelf(runtime, 'wholemeal');
    expect(await runtime.economy.buy(store, 'toast', 1)).toMatchObject({ok: false});
    quoteShelf(runtime, 'cup'); // Known item with a price, but outside the actual shelf catalog.
    expect(await runtime.economy.buy(store, 'cup', 1)).toMatchObject({ok: false});
    quoteShelf(runtime, 'wholemeal');
    await act(runtime, 'rest');
    expect(await runtime.economy.buy(store, 'wholemeal', 1)).toMatchObject({ok: false});
    expect(runtime.read().wallet).toEqual(initial.wallet);
    expect(runtime.read().bank).toEqual(initial.bank);
    expect(runtime.read().stock).toEqual(initial.stock);
    expect(runtime.read().bag).toEqual(initial.bag);
    expect(runtime.read().ledger).toEqual(initial.ledger);
    await shelf(runtime, 'wholemeal');
    expect(runtime.read().wallet.common).toBe(37);
  });

  it('stacks purchases, splits and sorts without loss, then consumes exactly one food', async () => {
    const runtime = await open();
    await runtime.setLocation('bakery-room');
    await shelf(runtime, 'wholemeal');
    await shelf(runtime, 'wholemeal');
    expect(runtime.read().bag.items.filter(item => item.kind === 'wholemeal')).toEqual([{kind: 'wholemeal', count: 2}]);
    const before = belongings(runtime.read());
    const index = runtime.read().bag.items.findIndex(item => item.kind === 'wholemeal');
    await act(runtime, 'split', {target: String(index)});
    expect(runtime.read().bag.items.filter(item => item.kind === 'wholemeal')).toHaveLength(2);
    expect(belongings(runtime.read())).toEqual(before);
    await act(runtime, 'sort');
    expect(belongings(runtime.read())).toEqual(before);
    const energy = runtime.read().body.energy;
    await act(runtime, 'use', {id: 'food:once', item: 'wholemeal'});
    expect(count(runtime.read(), 'wholemeal')).toBe(1);
    expect(runtime.read().body.energy).toBeGreaterThan(energy);
    await act(runtime, 'use', {id: 'food:once', item: 'wholemeal'});
    expect(count(runtime.read(), 'wholemeal')).toBe(1);
    expect(count(runtime.read(), 'watch')).toBe(1);
  });

  it('persists one placed cup and retrieves it without creating a second cup', async () => {
    const port = new MemorySavePort(), runtime = await open(port);
    await runtime.setLocation('home-room');
    await act(runtime, 'place', {item: 'cup'});
    expect(count(runtime.read(), 'cup')).toBe(0);
    expect(runtime.read().placed).toEqual({'home:table': 'cup'});
    expect(await runtime.dispatch('place', {item: 'cup'})).toMatchObject({ok: false});
    runtime.dispose();
    const reopened = await open(port);
    expect(reopened.read().placed).toEqual({'home:table': 'cup'});
    await act(reopened, 'pickup', {id: 'cup:pickup'});
    await act(reopened, 'pickup', {id: 'cup:pickup'});
    expect(await reopened.dispatch('pickup')).toMatchObject({ok: false});
    expect(count(reopened.read(), 'cup')).toBe(1);
    expect(reopened.read().placed).toEqual({});
  });

  it('round-trips eras and saves with one shared purse and bag; unavailable watch use explains why', async () => {
    const port = new MemorySavePort(), runtime = await open(port);
    await runtime.setLocation('bakery-room');
    await shelf(runtime, 'wholemeal');
    const modern = runtime.read();
    await act(runtime, 'era', {era: 'ancient'});
    expect(runtime.read().wallet).toEqual(modern.wallet);
    expect(belongings(runtime.read())).toEqual(belongings(modern));
    expect(await runtime.dispatch('use', {item: 'watch'})).toMatchObject({ok: false, message: expect.stringMatching(/授时网络.*没有信号/)});
    expect(runtime.view('bag').items.find(item => item.kind === 'watch')?.note).toContain('当地无授时网络');
    await shelf(runtime, 'wholemeal');
    expect(runtime.read().wallet.common).toBe(33); // Modern 3, ancient 4, one purse.
    quoteShelf(runtime, 'toast');
    expect(await runtime.economy.buy(stores[0], 'toast', 1)).toMatchObject({ok: false});
    const ancient = runtime.read();
    runtime.dispose();
    const reopened = await open(port);
    expect(reopened.read()).toEqual(ancient);
    await act(reopened, 'era', {era: 'modern'});
    expect(reopened.read().wallet).toEqual(ancient.wallet);
    expect(belongings(reopened.read())).toEqual(belongings(ancient));
    expect(count(reopened.read(), 'wholemeal')).toBe(2);
    expect(await reopened.dispatch('use', {item: 'watch'})).toMatchObject({ok: true});
    expect(reopened.read().ledger.filter(entry => entry.reason === '按明示汇率换币')).toHaveLength(0);
  });

  it('requires an explicit displayed exchange and charges each confirmed conversion once', async () => {
    const config = {...structuredClone(economyConfig), currencyMode: 'exchange'};
    const port = new MemorySavePort(), runtime = await open(port, {config});
    expect(runtime.view('test').settingsNote).toContain('1 元 → 2 文');
    await act(runtime, 'era', {era: 'ancient'});
    expect(runtime.read().wallet).toEqual({common: 0, modern: 40, ancient: 0});
    await runtime.setLocation('bakery-room');
    quoteShelf(runtime, 'wholemeal');
    expect(await runtime.economy.buy(stores[0], 'wholemeal', 1)).toMatchObject({ok: false});
    await act(runtime, 'era', {era: 'modern'});
    await act(runtime, 'exchange', {id: 'exchange:one', amount: 10});
    await act(runtime, 'exchange', {id: 'exchange:one', amount: 10});
    expect(runtime.read().wallet).toEqual({common: 0, modern: 30, ancient: 20});
    expect(await runtime.dispatch('exchange', {id: 'exchange:one', amount: 20})).toMatchObject({ok: false});
    await act(runtime, 'era', {era: 'ancient'});
    await shelf(runtime, 'wholemeal');
    expect(runtime.read().wallet).toEqual({common: 0, modern: 30, ancient: 16});
    expect(await runtime.dispatch('exchange', {amount: 3})).toMatchObject({ok: false});
    await act(runtime, 'exchange', {id: 'exchange:return', amount: 16});
    expect(runtime.read().wallet).toEqual({common: 0, modern: 38, ancient: 0});
    expect(runtime.read().bank.modern).toBe(160);
    runtime.dispose();
    const reopened = await open(port);
    await act(reopened, 'exchange', {id: 'exchange:return', amount: 16});
    expect(reopened.read().wallet).toEqual({common: 0, modern: 38, ancient: 0});
    expect(reopened.read().ledger.filter(entry => entry.reason === '按明示汇率换币')).toHaveLength(2);
  });

  it('sleeping through an unfinished order earns neither wage nor completed-task skill', async () => {
    const runtime = await open();
    await runtime.setLocation('bakery-room');
    await act(runtime, 'start');
    await act(runtime, 'read-order');
    const before = runtime.read();
    await act(runtime, 'sleep');
    const after = runtime.read();
    expect(after.wallet).toEqual(before.wallet);
    expect(after.bank).toEqual(before.bank);
    expect(after.skills).toEqual({preparation: 0, service: 0});
    expect(wages(after)).toHaveLength(0);
    expect(Object.values(after.shifts)[0].stage).toBe('missed');
    expect(after).toMatchObject({townDay: 2, realDate: '2026-12-01'});
    await runtime.setLocation('bakery-room');
    expect(await runtime.dispatch('pay')).toMatchObject({ok: false});
  });

  it.each(['checksum', 'future schema', 'incomplete state'] as const)('rejects %s without overwriting the original save', async kind => {
    const port = new MemorySavePort(), runtime = await open(port);
    const saved = (await port.read(SLOT))!;
    runtime.dispose();
    let damaged: SaveEnvelope;
    if (kind === 'checksum') damaged = {...saved, checksum: 'deliberately-bad'};
    else if (kind === 'future schema') damaged = sealEnvelope(saved.data, {...codec, schema: codec.schema + 1}, 123);
    else {
      const data = structuredClone(saved.data) as Record<string, unknown>;
      delete data.bag;
      damaged = sealEnvelope(data, codec, 123);
    }
    await port.write(SLOT, damaged);
    await expect(open(port)).rejects.toThrow(kind === 'checksum' ? /checksum/ : kind === 'future schema' ? /schema/ : /账本.*背包/);
    expect(await port.read(SLOT)).toEqual(damaged);
  });

  it.each([{allowTs: false}, {features: {tsCarts: false}}])('honors the TS authorization gate %j before creating a save', async options => {
    const port = new MemorySavePort();
    await expect(open(port, options)).rejects.toThrow('未获 TS 运行授权');
    expect(await port.list()).toEqual([]);
  });

  it('keeps resident identity stable when allocating a player birthday and imports scoped prehistory', async () => {
    const port = new MemorySavePort(), runtime = await open(port, {birthday: 17});
    const state = runtime.read();
    expect(state.birthday).toBe(17);
    expect(state.people).toHaveLength(30);
    expect(state.people.map(person => person.id)).toEqual(content.residents.map(person => person.id));
    expect(state.people.find(person => person.id === 'resident-17')).toMatchObject({name: '西莉亚', birthday: 31});
    expect(new Set([state.birthday, ...state.people.map(person => person.birthday)]).size).toBe(31);
    expect(state.events.filter(event => event.prehistory)).toHaveLength(18);
    expect(state.relations).toHaveLength(70);
    expect(state.relations.find(relation => relation.from === 'resident-03' && relation.to === 'resident-08')).toMatchObject({familiarity: 82, affection: 34, trust: 72});
    expect(state.relations.find(relation => relation.from === 'resident-08' && relation.to === 'resident-03')).toMatchObject({familiarity: 78, affection: 48, trust: 83});
    for (const event of content.history) for (const [owner, facts] of Object.entries(event.known))
      expect(state.knowledge[owner].find(memory => memory.eventId === event.id)?.facts).toEqual(facts);
    expect(state.knowledge.player ?? []).toEqual([]);
    expect(state.memories.player ?? []).toEqual([]);
    const sylvieRepair = state.knowledge['resident-07'].find(memory => memory.eventId === 'history-06')!;
    expect(sylvieRepair.facts.join('')).not.toContain('车篮');
    expect(state.knowledge['resident-05'].find(memory => memory.eventId === 'history-15')?.facts.join('')).not.toContain('狗');
    const eventIds = new Set(state.events.map(event => event.id));
    expect(state.relations.every(relation => relation.evidence.every(id => eventIds.has(id)))).toBe(true);
    runtime.dispose();
    expect((await open(port, {birthday: 8})).read().people).toEqual(state.people);
  });

  it('rolls back a failed durable purchase before retrying the same ID once storage recovers', async () => {
    class FailingPort extends MemorySavePort {
      fail = false;
      override async write(slot: string, envelope: SaveEnvelope) {
        if (this.fail) throw Error('simulated disk full');
        return super.write(slot, envelope);
      }
    }
    const port = new FailingPort(), runtime = await open(port);
    await runtime.setLocation('bakery-room');
    const before = runtime.read(), saved = await port.read(SLOT);
    quoteShelf(runtime, 'wholemeal');
    port.fail = true;
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await runtime.economy.buy(stores[0], 'wholemeal', 1)).toMatchObject({ok: false});
    await runtime.flush();
    expect(runtime.read()).toEqual(before);
    expect(await port.read(SLOT)).toEqual(saved);
    expect(runtime.view().saveStatus).toContain('回退');
    expect(warning).toHaveBeenCalledWith('[life:save-reject]', 'simulated disk full');
    port.fail = false;
    expect(await runtime.economy.buy(stores[0], 'wholemeal', 1)).toEqual({ok: true});
    expect(await runtime.economy.buy(stores[0], 'wholemeal', 1)).toEqual({ok: true});
    expect(runtime.read().wallet.common).toBe(37);
    expect(count(runtime.read(), 'wholemeal')).toBe(1);
    expect(runtime.read().ledger.filter(entry => entry.id.startsWith('buy:'))).toHaveLength(1);
  });

  it('rejects a competing action while a committed save is pending, then persists the next action in order', async () => {
    class DeferredPort extends MemorySavePort {
      release: (() => void) | undefined;
      hold = false;
      override async write(slot: string, envelope: SaveEnvelope) {
        if (this.hold) await new Promise<void>(resolve => { this.release = resolve; });
        return super.write(slot, envelope);
      }
    }
    const port = new DeferredPort(), runtime = await open(port);
    port.hold = true;
    const first = runtime.dispatch('deposit', {id: 'serial:first', amount: 10});
    expect(runtime.busy()).toBe(true);
    expect(await runtime.dispatch('withdraw', {id: 'serial:second', amount: 5})).toMatchObject({ok: false, message: expect.stringContaining('正在保存')});
    expect(runtime.read().wallet.common).toBe(40);
    expect(runtime.economy.balance()).toBe(40);
    expect(runtime.view('wallet').wallet).toContain('40 ');
    expect((await port.read(SLOT))!.data).toMatchObject({wallet: {common: 40}});
    port.hold = false;
    expect(port.release).toBeTypeOf('function');
    port.release!();
    expect(await first).toMatchObject({ok: true});
    await runtime.flush();
    expect(runtime.busy()).toBe(false);
    await act(runtime, 'withdraw', {id: 'serial:second', amount: 5});
    const final = runtime.read();
    expect(final).toMatchObject({wallet: {common: 35}, bank: {common: 165}});
    runtime.dispose();
    expect((await open(port)).read()).toEqual(final);
  });
});
