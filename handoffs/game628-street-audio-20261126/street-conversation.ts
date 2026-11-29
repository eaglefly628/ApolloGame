import {CAPABILITY_INDEX, resolveCapabilities} from '../../src/assembly/capability-registry.js';
import {finishManifest, prepareManifest, type Manifest} from '../../src/assembly/manifest-core.js';
import type {IWorld} from '../../src/engine/core/types.js';
import type {State, Transform3D} from '../../src/engine/protocol/components.js';
import {optionAvailable, type DialogueScript} from '../../src/skills/tier3/dialogue.js';
import {resolveDialogue, type DialogueSource, type LayoutNode} from '../../src/ui/components/index.js';
import {interactionCapability, type InteractionAgent} from '../game628-interaction-pilot-20261120/interaction.js';
import actorsData from './street-dialogue.json';

const actors = actorsData as unknown as Record<string, {
  label: string; voice: string; entry: string; music: string | null; counterFrontZ: number;
  script: Omit<DialogueScript, 'type'>;
}>;

export function prepareStreetConversation(manifest: Manifest) {
  if (!manifest.capabilities) throw Error('Street manifest must declare its capabilities');
  const prepared = prepareManifest(manifest, CAPABILITY_INDEX);
  const player = prepared.entities.player;
  if (!player) throw Error('Street dialogue requires the player');
  Object.assign(player, {InteractionAgent: {
    playerId: 'p1', radius: 2.65, minDot: .4, target: '', candidate: '', held: false,
    sequence: 0, event: '', receiver: '', inactive: '',
  }});
  for (const [id, actor] of Object.entries(actors)) {
    const entity = prepared.entities[id];
    const pose = entity?.Transform3D as Transform3D | undefined;
    if (!entity || !pose) throw Error(`Street dialogue requires ${id}`);
    // The conversation target is the accessible counter front on the sidewalk.
    entity.Transform = {x: pose.x, y: actor.counterFrontZ, rotation: 0, scaleX: 1, scaleY: 1};
    Object.assign(entity, {InteractionTarget: {
      dialogueEntity: actor.script.fsmId, enabled: true, priority: 0, entry: actor.entry, inactive: 'inactive',
    }});
    prepared.entities[actor.script.fsmId] = {
      DialogueScript: actor.script,
      State: {fsmId: actor.script.fsmId, current: 'inactive'},
    };
  }
  const caps = resolveCapabilities([...new Set([...prepared.capIds, 't3-dialogue'])]);
  return finishManifest(prepared, [...caps, interactionCapability]).blueprint;
}

export function readConversation(world: IWorld) {
  const agent = world.getComponent<InteractionAgent>('player', 'InteractionAgent');
  const target = agent?.target ?? '';
  const receiver = agent?.receiver ?? '';
  const script = receiver ? world.getComponent<DialogueScript>(receiver, 'DialogueScript') : undefined;
  const node = receiver ? world.getComponent<State>(receiver, 'State')?.current : undefined;
  const current = node && script?.nodes[node];
  const line = current && current.kind!=='check' ? current : undefined;
  const speaker = actors[target];
  const candidate = actors[agent?.candidate ?? '']?.label;
  return {
    target, receiver, node, candidate, line,
    key: [target, candidate, node, agent?.sequence].join('|'),
    voice: speaker && node && line ? `${speaker.voice}.${node}` : '',
    music: speaker?.music ?? undefined,
  };
}

export type Conversation = ReturnType<typeof readConversation>;

export function conversationPanel(state: Conversation, world?: IWorld): LayoutNode {
  const line = state.line;
  const base: LayoutNode = {
    id: 'street-conversation', type: 'Panel', props: {edge: 'gold'},
    layout: {direction: 'column', gap: 6, padding: 9, maxWidth: 760},
    children: [],
  };
  if (!line) {
    base.children = [{
      id: 'conversation-hint', type: 'Label',
      props: {text: state.candidate ? `E · 与${state.candidate}交谈` : '靠近并面向店主，按 E 交谈', color: 'text'},
    }];
    if (state.candidate) base.children.push({
      id: 'conversation-open', type: 'Button', props: {label: '交谈', action: 'interaction.confirm', kind: 'quiet'},
    });
    return base;
  }

  const source: DialogueSource = {
    current: receiver => receiver === state.receiver ? {
      kind: line.kind, speaker: line.speaker, text: line.kind === 'choice' ? line.prompt : line.text,
      options: line.kind === 'choice' ? line.options.map(option => ({
        label: option.text, available: !world || optionAvailable(world, option),
      })) : [],
    } : undefined,
  };
  base.children = [
    {id: 'street-dialogue-text', type: 'dialog', props: {bind: state.receiver, typewriter: 0, edge: 'gold', advanceAction: 'interaction.confirm'}},
    ...(line.kind === 'choice' ? [{
      id: 'street-dialogue-choices', type: 'choiceList', props: {bind: state.receiver, chooseAction: 'interaction.choose', hoverSheen: true},
    } as LayoutNode] : []),
    {id: 'conversation-actions', type: 'Panel', props: {bare: true}, layout: {direction: 'row', gap: 8},
      children: [
        ...(line.kind === 'choice' ? [] : [{
          id: 'conversation-continue', type: 'Button',
          props: {label: line.next === null ? '结束 · E' : '继续 · E', action: 'interaction.confirm', kind: 'primary'},
        } as LayoutNode]),
        {id: 'conversation-exit', type: 'Button', props: {label: '告辞 · Esc', action: 'interaction.cancel', kind: 'quiet'}},
      ],
    },
  ];
  return resolveDialogue(base, source);
}
