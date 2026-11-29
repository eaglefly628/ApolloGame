// Assembly only: builds ordinary engine manifest data before engine.load().
// Runtime rule evaluation remains in the existing flow/keybind/effect capabilities.
import base from '../logic/fishing.json';
import type {Manifest} from '../../../src/assembly/manifest-core.js';
import type {ConditionExpr,FlowAction,FlowState,FlowTransition,GameFlow} from '../../../src/engine/protocol/components.js';
import {FISHING_PHASES,FISHING_EXIT_REASONS} from './contract.js';
const roundPhases = new Set<string>(['casting','waiting','bite','hooked','fight-ready','fight-struggle','pull','strain']);
const snapshots = ['progress','tension','caught','escaped','rounds','cancelled'] as const;
const flag = (id:string,value:boolean):FlowAction => ({kind:'set-flag',targetId:id,value});
const add = (id:string,value:number):FlowAction => ({kind:'modify-resource',targetId:id,value,op:'add'});
const set = (id:string,value:number):FlowAction => ({kind:'modify-resource',targetId:id,value,op:'set'});
const isFlag = (id:string):ConditionExpr => ({kind:'flag',id});

/** Fresh isolated data, retaining the original gameplay manifest untouched. */
export function buildFishingLifecycleManifest():Manifest {
  const manifest = structuredClone(base) as Manifest;
  const entities = manifest.entities;
  const flow = entities['fishing-flow'].GameFlow as Omit<GameFlow,'type'>;
  const originalStates = flow.states;
  const addFlag = (entity:string,id:string,active=false) => {entities[entity]={Flag:{id,active}};};
  const addResource = (entity:string,id:string,max:number) => {entities[entity]={Resource:{id,current:0,min:0,max}};};

  addFlag('fishing-phase-closed','fishing.phase.closed',true);
  addFlag('fishing-active','fishing.active');
  addFlag('fishing-exit-ready','fishing.exit.ready',true);
  addFlag('fishing-enter-requested','fishing.enter.requested');
  addFlag('fishing-exit-requested','fishing.exit.requested');
  addResource('fishing-cancelled','fishing.cancelled',999999);
  addResource('fishing-exits','fishing.exits',999999);
  for(const phase of FISHING_PHASES) {
    addFlag('fishing-exit-phase-'+phase,'fishing.exit.phase.'+phase);
    const phaseFlag = entities['fishing-phase-'+phase].Flag as {active:boolean};
    phaseFlag.active = phase==='closed';
  }
  for(const reason of FISHING_EXIT_REASONS) addFlag('fishing-exit-reason-'+reason,'fishing.exit.reason.'+reason);
  for(const resource of snapshots) {
    const source=entities['fishing-'+resource].Resource as {max:number};
    addResource('fishing-exit-'+resource,'fishing.exit.'+resource,source.max);
    entities['fishing-exit-copy-'+resource]={Effect:{
      onSignal:'fishing.exit.accepted',kind:'modify-resource',targetId:'fishing.exit.'+resource,
      op:'set',value:0,valueFrom:{resourceId:'fishing.'+resource},
    }};
  }
  for(const action of ['enter','exit']) {
    for(const phase of ['action','down']) entities[`fishing-${action}-${phase}`]={
      KeyBinding:{key:'fishing.'+action,signal:'fishing.'+action,phase,source:'player'},
    };
    entities[`fishing-${action}-request`]={Effect:{
      onSignal:'fishing.'+action,kind:'set-flag',targetId:`fishing.${action}.requested`,value:true,
    }};
  }

  entities['fishing-exit-accepted']={EventWhen:{
    signal:'fishing.exit.accepted',mode:'edge',armed:false,
    when:{kind:'and',of:[isFlag('fishing.active'),isFlag('fishing.exit.requested')]},
  }};
  for(const reason of FISHING_EXIT_REASONS.filter(reason=>reason!=='cancelled')) {
    entities['fishing-exit-reason-event-'+reason]={EventWhen:{
      signal:'fishing.exit.reason.'+reason,mode:'edge',armed:false,
      when:{kind:'and',of:[isFlag('fishing.active'),isFlag('fishing.exit.requested'),isFlag('fishing.reason.'+reason)]},
    }};
    entities['fishing-exit-reason-copy-'+reason]={Effect:{
      onSignal:'fishing.exit.reason.'+reason,kind:'set-flag',targetId:'fishing.exit.reason.'+reason,value:true,
    }};
  }
  // The existing Timer has no running switch. Resetting it while closed keeps it
  // at exactly zero at every completed tick without adding another interpreter.
  entities['fishing-closed-timer']={EventWhen:{
    signal:'fishing.closed.timer',mode:'level',armed:false,when:isFlag('fishing.phase.closed'),
  }};
  entities['fishing-closed-timer-reset']={Effect:{
    onSignal:'fishing.closed.timer',kind:'reset-timer',targetEntity:'fishing-deadline',value:900,
  }};
  entities['fishing-closed-input-reset']={Effect:{
    onSignal:'fishing.closed.timer',kind:'set-flag',targetId:'fishing.input',value:false,order:100,
  }};

  const exitTransition = (phase:string):FlowTransition => ({
    to:'closed',
    when:isFlag('fishing.exit.requested'),
    do:[
      flag('fishing.input',false),add('fishing.exits',1),
      ...(roundPhases.has(phase)?[add('fishing.cancelled',1)]:[]),
      ...FISHING_PHASES.map(name=>flag('fishing.exit.phase.'+name,name===phase)),
      ...FISHING_EXIT_REASONS.map(name=>flag('fishing.exit.reason.'+name,name===(roundPhases.has(phase)?'cancelled':undefined))),
    ],
  });
  for(const state of originalStates) {
    // Settle on the winning/losing transition itself. An exit already latched
    // before that transition therefore wins and cannot book a phantom result.
    state.onEnter=(state.onEnter??[]).filter(action=>!(action.kind==='modify-resource'&&['fishing.caught','fishing.escaped'].includes(action.targetId)));
    state.onEnter.push(flag('fishing.phase.closed',false),flag('fishing.active',true),flag('fishing.exit.ready',false));
    for(const transition of state.transitions??[]) {
      if(transition.to==='catch') (transition.do??=[]).push(add('fishing.caught',1));
      if(transition.to==='escape') (transition.do??=[]).push(add('fishing.escaped',1));
    }
    state.transitions=[exitTransition(state.id),...(state.transitions??[])];
  }
  const closed:FlowState={id:'closed',onEnter:[
    ...FISHING_PHASES.map(name=>flag('fishing.phase.'+name,name==='closed')),
    ...['input','enter.requested','exit.requested','active','fighting','cast-active','result'].map(name=>flag('fishing.'+name,false)),
    ...FISHING_EXIT_REASONS.filter(reason=>reason!=='cancelled').map(reason=>flag('fishing.reason.'+reason,false)),
    set('fishing.progress',0),set('fishing.tension',0),flag('fishing.exit.ready',true),
  ],transitions:[
    // Exit also wins a simultaneous enter while closed, without a new exit ID.
    {when:isFlag('fishing.exit.requested'),to:'closed',do:[flag('fishing.enter.requested',false),flag('fishing.exit.requested',false),flag('fishing.input',false)]},
    {when:isFlag('fishing.enter.requested'),to:'idle',do:[flag('fishing.enter.requested',false),flag('fishing.exit.requested',false),flag('fishing.input',false),flag('fishing.exit.ready',false)]},
  ]};
  flow.current='closed';flow.entered=false;flow.elapsed=0;flow.states=[closed,...originalStates];
  return manifest;
}
