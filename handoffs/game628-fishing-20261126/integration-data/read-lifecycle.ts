import type {IWorld} from '../../../src/engine/core/types.js';
import type {Flag,Resource} from '../../../src/engine/protocol/components.js';
import {FISHING_PHASES,FISHING_EXIT_REASONS} from './contract.js';

/** Read-only projection for HUD/callbacks; never mutates simulation state. */
export function readFishingLifecycle(world:IWorld) {
  const flags=new Map<string,boolean>(),resources=new Map<string,number>();
  for(const [id] of world.query('Flag')) {const f=world.getComponent<Flag>(id,'Flag')!;flags.set(f.id,f.active);}
  for(const [id] of world.query('Resource')) {const r=world.getComponent<Resource>(id,'Resource')!;resources.set(r.id,r.current);}
  const value=(name:string)=>resources.get('fishing.'+name)??0;
  return {
    phase:FISHING_PHASES.find(phase=>flags.get('fishing.phase.'+phase))??'closed',
    active:flags.get('fishing.active')??false,
    exitReady:flags.get('fishing.exit.ready')??false,
    ledger:{caught:value('caught'),escaped:value('escaped'),rounds:value('rounds'),cancelled:value('cancelled'),exits:value('exits')},
    round:{progress:value('progress'),tension:value('tension'),reason:FISHING_EXIT_REASONS.find(reason=>flags.get('fishing.reason.'+reason))??null},
    lastExit:{
      phase:FISHING_PHASES.find(phase=>flags.get('fishing.exit.phase.'+phase))??null,
      reason:FISHING_EXIT_REASONS.find(reason=>flags.get('fishing.exit.reason.'+reason))??null,
      progress:value('exit.progress'),tension:value('exit.tension'),caught:value('exit.caught'),escaped:value('exit.escaped'),rounds:value('exit.rounds'),cancelled:value('exit.cancelled'),
    },
  };
}
