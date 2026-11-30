import {readFileSync} from 'node:fs';
import {describe,it,expect,vi} from 'vitest';
import {Engine} from '../../../src/runtime/engine.js';
import {parseManifest,parseManifestDetailed} from '../../../src/assembly/manifest.js';
import {QueuedInputSource} from '../../../src/net/host/queued-input.js';
import {applyCommands} from '../../../src/net/commands.js';
import type {GameFlow,Flag,Resource,Timer} from '../../../src/engine/protocol/components.js';

const manifest=JSON.parse(readFileSync(new URL('./fishing.json',import.meta.url),'utf8'));
function fixture() {
  const queue=new QueuedInputSource('p1');
  const engine=new Engine({tickRate:60,input:queue});
  engine.load(parseManifest(structuredClone(manifest)));
  const flow=()=>engine.world.getComponent<GameFlow>('fishing-flow','GameFlow')!;
  const phase=()=>[...engine.world.query('Flag')].map(([id])=>engine.world.getComponent<Flag>(id,'Flag')!)
    .find(flag=>flag.id.startsWith('fishing.phase.')&&flag.active)!.id.slice('fishing.phase.'.length);
  const resource=(id:string)=>engine.world.getComponent<Resource>('fishing-'+id,'Resource')!.current;
  const reason=()=>[...engine.world.query('Flag')].map(([id])=>engine.world.getComponent<Flag>(id,'Flag')!)
    .find(flag=>flag.id.startsWith('fishing.reason.')&&flag.active)?.id.slice('fishing.reason.'.length)??'';
  const tick=(count=1)=>{for(let i=0;i<count;i++){
    applyCommands(engine.world,queue.commandsForTick(engine.world.getVersion()+1));
    engine.world.tick();
  }};
  const press=()=>{queue.enqueueAction('fishing.action');tick(2);};
  const until=(target:string,limit=2000)=>{
    for(let i=0;i<limit;i++) {
      if(flow().current===target && phase()===target && flow().entered) return;
      tick();
    }
    throw Error(`did not reach ${target}; actual=${flow().current}/${phase()}`);
  };
  tick(); // Execute the initial onEnter before accepting the first UI action.
  return {engine,queue,flow,phase,resource,reason,tick,press,until};
}
type Fixture=ReturnType<typeof fixture>;
function hook(f:Fixture) {
  f.press();f.until('waiting');f.until('bite');f.press();f.until('fight-ready');
}
function win(f:Fixture) {
  hook(f);
  for(let i=0;i<4;i++) {
    f.until('fight-ready');f.press();
    if(i<3) f.until('fight-struggle');
  }
  f.until('catch');
}

describe('Game628 fishing: pure-data existing-capability loop',()=>{
  it('has no manifest schema, provider, graph or reference warnings',()=>{
    expect(parseManifestDetailed(manifest).warnings).toEqual([]);
  });
  it('casts, waits, hooks, lands four timed pulls and books exactly one fish',()=>{
    const f=fixture();
    expect(f.engine.tickRate).toBe(60);
    win(f);
    expect(f.resource('progress')).toBe(4);
    expect(f.resource('caught')).toBe(1);
    expect(f.resource('rounds')).toBe(1);
    expect(f.resource('escaped')).toBe(0);
    f.tick(300);
    expect(f.resource('caught')).toBe(1);
    expect(f.phase()).toBe('catch');
  });
  it('rejects an early lift while waiting',()=>{
    const f=fixture();f.press();f.until('waiting');f.press();f.until('escape');
    expect(f.reason()).toBe('early');
    expect(f.resource('caught')).toBe(0);
    expect(f.resource('escaped')).toBe(1);
  });
  it('expires a missed bite and does not keep waiting forever',()=>{
    const f=fixture();f.press();f.until('bite');f.until('escape',130);
    expect(f.reason()).toBe('missed');
    expect(f.resource('escaped')).toBe(1);
    expect(f.resource('progress')).toBe(0);
  });
  it('one no-input fight misses three windows and ends with a broken line',()=>{
    const f=fixture();hook(f);f.until('escape',1000);
    expect(f.reason()).toBe('line-break');
    expect(f.resource('tension')).toBe(3);
    expect(f.resource('caught')).toBe(0);
  });
  it('bad-time taps add tension and same-tick duplicate actions coalesce',()=>{
    const f=fixture();hook(f);f.until('fight-struggle');
    expect(f.resource('tension')).toBe(1); // missed the preceding ready window
    for(let i=0;i<20;i++) f.queue.enqueueAction('fishing.action');
    f.tick(3);f.until('strain');
    expect(f.resource('tension')).toBe(2);
    expect(f.resource('progress')).toBe(0);
    f.until('fight-struggle');f.press();f.until('escape');
    expect(f.resource('tension')).toBe(3);
    expect(f.reason()).toBe('line-break');
  });
  it('cannot click through the pull animation to farm four pulls in one window',()=>{
    const f=fixture();hook(f);f.press();f.until('pull');
    for(let i=0;i<8;i++){f.queue.enqueueAction('fishing.action');f.tick();}
    expect(f.resource('progress')).toBe(1);
    expect(f.resource('caught')).toBe(0);
    f.until('fight-struggle');
    expect(f.resource('progress')).toBe(1);
  });
  it('accepts keyboard down, ignores up, and keeps UI semantic actions working',()=>{
    const f=fixture();
    f.queue.enqueue({source:'p1',key:'fishing.action',phase:'up'});f.tick(3);
    expect(f.phase()).toBe('idle');
    f.queue.enqueue({source:'p1',key:'fishing.action',phase:'down'});f.tick(2);f.until('waiting');
    f.queue.enqueue({source:'p1',key:'fishing.action',phase:'up'});f.tick(3);
    expect(f.phase()).toBe('waiting');
    f.until('bite');f.press();f.until('fight-ready');
    expect(f.resource('rounds')).toBe(1);
  });
  it('bounds a restored fight by the overall timer',()=>{
    const f=fixture();hook(f);
    f.engine.world.getComponent<Timer>('fishing-deadline','Timer')!.elapsed=899;
    f.until('escape',5);
    expect(f.reason()).toBe('timeout');
    expect(f.resource('escaped')).toBe(1);
  });
  it('restarts after a result, clears round state, and preserves the fish ledger',()=>{
    const f=fixture();win(f);f.press();f.until('idle');
    expect(f.resource('progress')).toBe(0);
    expect(f.resource('tension')).toBe(0);
    expect(f.reason()).toBe('');
    expect(f.resource('caught')).toBe(1);
    expect(f.engine.world.getComponent<Flag>('fishing-result','Flag')!.active).toBe(false);
    win(f);
    expect(f.resource('caught')).toBe(2);
    expect(f.resource('rounds')).toBe(2);
  });
  it('restores a mid-fight snapshot and deterministically lands the same fish',()=>{
    const a=fixture();hook(a);a.press();a.until('fight-struggle');a.tick(8);
    const b=fixture();b.engine.world.restore(a.engine.world.snapshot());
    for(let i=0;i<500;i++){
      for(const f of [a,b]){
        if(f.phase()==='fight-ready'&&f.flow().entered)f.queue.enqueueAction('fishing.action');
        f.tick();
      }
      expect(a.engine.hash()).toBe(b.engine.hash());
    }
    expect(a.phase()).toBe('catch');expect(b.resource('caught')).toBe(1);
  });
  it('emits one exclusive phase flag and coherent group flags after every entry',()=>{
    const f=fixture();
    for(let i=0;i<1100;i++){
      if(f.phase()==='idle'||f.phase()==='bite')f.queue.enqueueAction('fishing.action');
      f.tick();
      const flags=[...f.engine.world.query('Flag')].map(([id])=>f.engine.world.getComponent<Flag>(id,'Flag')!)
        .filter(flag=>flag.id.startsWith('fishing.phase.')&&flag.active);
      expect(flags.map(flag=>flag.id)).toEqual(['fishing.phase.'+f.phase()]);
    }
  });
  it('has stable seeded replay hashes and no sorting/strict declaration warnings',()=>{
    const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
    try {
      const a=fixture(),b=fixture();
      for(let i=0;i<1200;i++){
        for(const f of [a,b]){
          if(['idle','bite','fight-ready','catch','escape'].includes(f.phase())&&f.flow().entered)
            f.queue.enqueueAction('fishing.action');
          f.tick();
        }
        expect(a.engine.hash()).toBe(b.engine.hash());
      }
      const messages=warn.mock.calls.map(args=>args.map(String).join(' '));
      expect(messages.filter(message=>/topological-sort|Circular|严格|未声明/.test(message))).toEqual([]);
    } finally {warn.mockRestore();}
  });
});
