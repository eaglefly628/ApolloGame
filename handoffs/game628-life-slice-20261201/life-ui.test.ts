import { describe, expect, it } from 'vitest';
import { validateLayoutNode, type LayoutNode } from '../../src/ui/components/index.js';
import { buildLifeHud, buildLifePanel } from './life-ui.js';
import { lifeAuditView } from './life-ui.audit.js';
const all = (node: LayoutNode): LayoutNode[] => [node, ...(node.children ?? []).flatMap(all)];
const tabs = ['work', 'bag', 'memory', 'wallet', 'test'] as const;
describe('life UI state projection', () => {
  it('validates six surfaces without mutating state, duplicate IDs or scaling', () => {
    const view = lifeAuditView(), before = JSON.stringify(view);
    for (const tree of [buildLifeHud(view), ...tabs.map(tab => buildLifePanel(view, tab))]) {
      expect(validateLayoutNode(tree)).toEqual([]);
      const nodes = all(tree);
      expect(new Set(nodes.map(n => n.id)).size).toBe(nodes.length);
      expect(nodes.every(n => n.layout?.scale === undefined)).toBe(true);
      expect(tree.type).toBe('Panel');
    }
    expect(JSON.stringify(view)).toBe(before);
  });
  it('provides five named native touch entrances and separates both clocks', () => {
    const nodes = all(buildLifeHud(lifeAuditView()));
    expect(nodes.filter(n => n.type === 'Button').map(n => n.props)).toEqual(tabs.map(tab => expect.objectContaining({ action: 'life.open', actionArg: tab })));
    expect(nodes.find(n => n.id === 'life-hud-clocks')?.props).toMatchObject({ text: expect.stringContaining('2026-12-01 · 镇内第12日 08:30') });
    for (const node of nodes.filter(n => n.type === 'Button')) expect(node.layout?.minHeight).toBeGreaterThanOrEqual(44);
  });
  it('passes only host-provided actions and arguments without inventing business actions', () => {
    const view = lifeAuditView(); view.actions = [{ id: 'host.only', label: '规则提供', arg: '0', primary: true, disabled: true }];
    for (const tab of tabs) {
      const nodes = all(buildLifePanel(view, tab));
      expect(nodes.filter(n => n.type === 'Button' && (n.props as {action?:string}).action === 'host.only')).toHaveLength(1);
      expect(nodes.find(n => (n.props as {action?:string}).action === 'host.only')?.props).toMatchObject({ actionArg: '0', disabled: true, kind: 'primary' });
      expect(nodes.find(n => n.id === 'life-close')?.props).toMatchObject({ action: 'life.close' });
    }
  });
  it('preserves per-item actions, keeps personality apart from current body state and labels test limitations', () => {
    const view = lifeAuditView();
    expect(all(buildLifePanel(view, 'bag')).find(n => n.id === 'life-item-0-actions-0')?.props).toMatchObject({ action: 'life.item.use', actionArg: 'wholewheat' });
    const memory = all(buildLifePanel(view, 'memory'));
    expect(memory.find(n => n.id === 'life-personality')?.props).toMatchObject({ text: view.personality });
    expect(memory.find(n => n.id === 'life-body')?.props).toMatchObject({ text: view.body });
    expect(all(buildLifePanel(view, 'test')).find(n => n.id === 'life-test-boundary')?.props).toMatchObject({ text: expect.stringContaining('尚未正式联通') });
  });
  it('keeps all touch controls named and >=44px and displays empty lists explicitly', () => {
    const view = lifeAuditView(); view.items = []; view.memories = []; view.ledger = []; view.actions = [];
    for (const tab of tabs) for (const node of all(buildLifePanel(view, tab)).filter(n => n.type === 'Button')) {
      expect(String((node.props as {label:string}).label).trim()).not.toBe('');
      expect(node.layout?.minWidth).toBeGreaterThanOrEqual(44);
      expect(node.layout?.minHeight).toBeGreaterThanOrEqual(44);
    }
    expect(all(buildLifePanel(view, 'bag')).find(n => n.id === 'life-bag-empty')).toBeDefined();
    expect(all(buildLifePanel(view, 'memory')).find(n => n.id === 'life-memories-0')?.props).toMatchObject({ text: '还没有记下新的共同经历。' });
  });
});
