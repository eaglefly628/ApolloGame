import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {describe,it,expect,vi} from 'vitest';
import {Engine} from '../../../src/runtime/engine.js';
import {parseManifestDetailed} from '../../../src/assembly/manifest.js';
import {QueuedInputSource} from '../../../src/net/host/queued-input.js';
import {applyCommands} from '../../../src/net/commands.js';
import type {Flag,GameFlow,Timer} from '../../../src/engine/protocol/components.js';
import {buildFishingLifecycleManifest} from './build-lifecycle.js';
import {readFishingLifecycle} from './read-lifecycle.js';

function fixture() {
  const queue=new QueuedInputSource('p1'),engine=new Engine({tickRate:60,input:queue});
  const parsed=parseManifestDetailed(buildFishingLifecycleManifest());
  expect(parsed.warnings).toEqual([]);engine.load(parsed.blueprint);
  const flow=()=>engine.world.getComponent<GameFlow>('fishing-flow','GameFlow')!;
  const read=()=>readFishingLifecycle(engine.world.readView());
  const tick=(count=1)=>{for(let i=0;i<count;i++){
    applyCommands(engine.world,queue.commandsForTick(engine.world.getVersion()+1));engine.world.tick();
  }};
  const action=(name='fishing.action')=>{queue.enqueueAction(name);tick(2);};
  const until=(phase:string,limit=2000)=>{
    for(let i=0;i<limit;i++){
      if(flow().current===phase&&flow().entered&&read().phase===phase)return;
      tick();
    }
    throw Error(`Failed reaching ${phase}: ${flow().current}/${read().phase}`);
  };
  const enter=()=>{action('fishing.enter');until('idle');};
  const exit=()=>{action('fishing.exit');until('closed');};
  tick();
  return {engine,queue,flow,read,tick,action,until,enter,exit};
}
type Fixture=ReturnType<typeof fixture>;
function ready(f:Fixture) {
  f.action();f.until('bite');f.action();f.until('fight-ready');
}
function win(f:Fixture) {
  ready(f);
  for(let i=0;i<4;i++){
    f.until('fight-ready');f.action();
    if(i<3)f.until('fight-struggle');
  }
  f.until('catch');
}
function reach(phase:string) {
  const f=fixture();f.enter();
  if(phase==='idle')return f;
  if(phase==='catch'){win(f);return f;}
  f.action();f.until('casting');if(phase==='casting')return f;
  f.until('waiting');if(phase==='waiting')return f;
  if(phase==='escape'){f.action();f.until('escape');return f;}
  f.until('bite');if(phase==='bite')return f;
  f.action();f.until('hooked');if(phase==='hooked')return f;
  f.until('fight-ready');if(phase==='fight-ready')return f;
  if(phase==='pull'){f.action();f.until('pull');return f;}
  f.until('fight-struggle');if(phase==='fight-struggle')return f;
  f.action();f.until('strain');return f;
}

describe('same-session fishing lifecycle manifest',()=>{
  it('retains the original gameplay file hash and emits deterministic JSON',()=>{
    const data=readFileSync(new URL('../logic/fishing.json',import.meta.url));
    expect(createHash('sha256').update(data).digest('hex')).toBe('6238511a8911b899f9fee1dd166ae57ff59a76b57ece181a20e04253182f77fa');
    expect(buildFishingLifecycleManifest()).toEqual(buildFishingLifecycleManifest());
    expect(JSON.parse(readFileSync(new URL('./fishing-session.json',import.meta.url),'utf8'))).toEqual(buildFishingLifecycleManifest());
  });
  it('starts closed, ignores action, and exposes no false exit event',()=>{
    const f=fixture();for(let i=0;i<20;i++)f.action();
    expect(f.read()).toMatchObject({phase:'closed',active:false,exitReady:true,
      ledger:{caught:0,escaped:0,rounds:0,cancelled:0,exits:0},lastExit:{phase:null,reason:null}});
    expect(f.engine.world.getComponent<Flag>('fishing-input','Flag')!.active).toBe(false);
    expect(f.engine.world.getComponent<Timer>('fishing-deadline','Timer')!.elapsed).toBe(0);
    f.enter();expect(f.read()).toMatchObject({phase:'idle',active:true,exitReady:false,round:{progress:0,tension:0,reason:null}});
  });
  it('accepts down/action lifecycle inputs and ignores up',()=>{
    const f=fixture();
    f.queue.enqueue({source:'p1',key:'fishing.enter',phase:'up'});f.tick(5);expect(f.read().active).toBe(false);
    f.queue.enqueue({source:'p1',key:'fishing.enter',phase:'down'});f.until('idle');
    f.queue.enqueue({source:'p1',key:'fishing.exit',phase:'up'});f.tick(5);expect(f.read().active).toBe(true);
    f.queue.enqueue({source:'p1',key:'fishing.exit',phase:'down'});f.until('closed');expect(f.read().ledger.exits).toBe(1);
  });
  it.each(['idle','casting','waiting','bite','hooked','fight-ready','fight-struggle','pull','strain'])(
    'exits %s without forging a catch or an escape',phase=>{
      const f=reach(phase),before=f.read();f.exit();const after=f.read();
      const cancelled=phase==='idle'?0:1;
      expect(after).toMatchObject({phase:'closed',active:false,exitReady:true,
        ledger:{caught:0,escaped:0,rounds:phase==='idle'?0:1,cancelled,exits:1},
        round:{progress:0,tension:0,reason:null},
        lastExit:{phase,reason:cancelled?'cancelled':null,progress:before.round.progress,tension:before.round.tension,
          caught:0,escaped:0,rounds:before.ledger.rounds,cancelled},
      });
      f.tick(40);expect(f.read()).toEqual(after);
      expect(f.engine.world.getComponent<Timer>('fishing-deadline','Timer')!.elapsed).toBe(0);
    });
  it('keeps one settled catch when exiting and does not settle it again',()=>{
    const f=reach('catch');expect(f.read().ledger.caught).toBe(1);f.exit();
    expect(f.read()).toMatchObject({ledger:{caught:1,escaped:0,rounds:1,cancelled:0,exits:1},lastExit:{phase:'catch',caught:1,reason:null}});
    f.tick(100);expect(f.read().ledger.caught).toBe(1);
  });
  it('keeps one settled escape and its reason on exit',()=>{
    const f=reach('escape');f.exit();
    expect(f.read()).toMatchObject({ledger:{caught:0,escaped:1,rounds:1,cancelled:0,exits:1},lastExit:{phase:'escape',escaped:1,reason:'early'},round:{reason:null}});
  });
  it.each(['idle','waiting','bite','fight-ready','fight-struggle'])(
    'prioritizes same-tick exit over action in %s',phase=>{
      const f=reach(phase);
      f.queue.enqueueAction('fishing.action');f.queue.enqueueAction('fishing.exit');f.until('closed');
      expect(f.read().ledger).toMatchObject({caught:0,escaped:0,rounds:phase==='idle'?0:1,cancelled:phase==='idle'?0:1,exits:1});
    });
  it('wins a final-pull/action competition without booking the fourth pull',()=>{
    const f=fixture();f.enter();ready(f);
    for(let i=0;i<3;i++){f.until('fight-ready');f.action();f.until('fight-struggle');}
    f.until('fight-ready');expect(f.read().round.progress).toBe(3);
    f.queue.enqueueAction('fishing.action');f.queue.enqueueAction('fishing.exit');f.until('closed');
    expect(f.read()).toMatchObject({ledger:{caught:0,escaped:0,cancelled:1,exits:1},lastExit:{progress:3,phase:'fight-ready'}});
  });
  it('coalesces repeated exit actions and preserves its summary while closed',()=>{
    const f=reach('pull');for(let i=0;i<20;i++)f.queue.enqueueAction('fishing.exit');f.until('closed');
    const summary=f.read();
    for(let i=0;i<40;i++){f.action('fishing.exit');f.action();}
    f.until('closed');expect(f.read()).toEqual(summary);
  });
  it('keeps closed when enter and exit compete, but allows a fresh later enter',()=>{
    const f=fixture();f.queue.enqueueAction('fishing.enter');f.queue.enqueueAction('fishing.exit');f.tick(5);
    expect(f.read()).toMatchObject({phase:'closed',active:false,ledger:{exits:0}});
    f.enter();expect(f.read().active).toBe(true);
  });
  it('re-enters the same session with a clean round and retained authoritative ledger',()=>{
    const f=fixture();f.enter();win(f);f.exit();f.enter();
    expect(f.read()).toMatchObject({phase:'idle',round:{progress:0,tension:0,reason:null},ledger:{caught:1,escaped:0,rounds:1,exits:1}});
    f.action();f.until('waiting');f.action();f.until('escape');f.exit();
    expect(f.read().ledger).toEqual({caught:1,escaped:1,rounds:2,cancelled:0,exits:2});
  });
  it('repeatedly restores a completed closed snapshot without double settlement',()=>{
    const f=reach('catch');f.exit();const snapshot=f.engine.world.snapshot(),summary=f.read();
    for(let i=0;i<5;i++){
      const restored=fixture();restored.engine.world.restore(snapshot);restored.tick(20);
      expect(restored.read()).toEqual(summary);expect(restored.flow().entered).toBe(true);
    }
  });
  it('restores a result before its onEnter without booking twice',()=>{
    const f=fixture();f.enter();ready(f);
    for(let i=0;i<3;i++){f.until('fight-ready');f.action();f.until('fight-struggle');}
    f.until('fight-ready');f.action();
    for(let i=0;i<10&&f.flow().current!=='catch';i++)f.tick();
    expect(f.flow().current).toBe('catch');expect(f.flow().entered).toBe(false);
    const snapshot=f.engine.world.snapshot();
    for(let i=0;i<3;i++){
      const restored=fixture();restored.engine.world.restore(snapshot);restored.tick(5);restored.exit();
      expect(restored.read().ledger).toEqual({caught:1,escaped:0,rounds:1,cancelled:0,exits:1});
    }
  });
  it('has zero manifest or sorting warnings and deterministic repeated lifecycle hashes',()=>{
    const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
    try {
      const a=fixture(),b=fixture();
      for(let i=0;i<1000;i++){
        for(const f of [a,b]){
          if(i===1||i===500)f.queue.enqueueAction('fishing.enter');
          if(i===400||i===900)f.queue.enqueueAction('fishing.exit');
          if(['idle','bite','fight-ready'].includes(f.read().phase))f.queue.enqueueAction('fishing.action');
          f.tick();
        }
        expect(a.engine.hash()).toBe(b.engine.hash());
      }
      expect(warn.mock.calls).toEqual([]);
    }finally{warn.mockRestore();}
  });
});
