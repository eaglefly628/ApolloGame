import { describe, expect, it } from 'vitest';
import { validateLayoutNode, resolveBindings, type LayoutNode } from '../../../src/ui/components/index.js';
import layout from './layout.json';

const phases = ['idle', 'casting', 'waiting', 'bite', 'hooked', 'fight-ready', 'fight-struggle', 'pull', 'strain', 'catch', 'escape'];
function flatten(node: LayoutNode): LayoutNode[] { return [node, ...(node.children ?? []).flatMap(flatten)]; }

describe('Fishing UI data', () => {
  it('validates each real phase and retains stable action and exit controls', () => {
    expect(validateLayoutNode(layout as LayoutNode)).toEqual([]);
    for (const phase of phases) {
      const tree = resolveBindings(layout as LayoutNode, { flag: id => id === `fishing.phase.${phase}` });
      expect(validateLayoutNode(tree)).toEqual([]);
      const nodes = flatten(tree);
      expect(nodes.filter(node => node.id.startsWith('fishing-status-')).map(node => node.id)).toEqual([`fishing-status-${phase}`]);
      expect(nodes.filter(node => node.type === 'Button').map(node => [node.id, node.props])).toEqual([
        ['fishing-action', { label: '钓鱼动作 · F', kind: 'ghost', action: 'fishing.action' }],
        ['fishing-exit', { label: '退出钓鱼', kind: 'ghost', action: 'fishing.exit' }],
      ]);
      expect(nodes.find(node => node.id === 'fishing-stage')?.layout?.minHeight).toBe(220);
      for (const id of ['fishing-action', 'fishing-exit']) {
        expect(nodes.find(node => node.id === id)?.layout?.minHeight).toBeGreaterThanOrEqual(44);
      }
    }
  });
  it('projects actual resource values through existing bindings', () => {
    const tree = resolveBindings(layout as LayoutNode, { flag: () => false,
      resource: id => ({ current: id === 'fishing.progress' ? 4 : id === 'fishing.tension' ? 2 : 7,
        max: id === 'fishing.progress' ? 4 : id === 'fishing.tension' ? 3 : 999 }) });
    const nodes = flatten(tree);
    expect(nodes.find(node => node.id === 'fishing-progress')?.props).toMatchObject({ value: 4, max: 4 });
    expect(nodes.find(node => node.id === 'fishing-tension')?.props).toMatchObject({ value: 2, max: 3 });
    expect(nodes.find(node => node.id === 'fishing-caught')?.props).toMatchObject({ text: '钓获 7' });
    expect(nodes.find(node => node.id === 'fishing-escaped')?.props).toMatchObject({ text: '脱钩 7' });
  });
});
