import type { ButtonProps, LabelProps, LayoutConstraints, LayoutNode, PanelProps } from '../../src/ui/components/types.js';
import type { LifeAction, LifePanelTab, LifeView } from './contract.js';
import { LIFE_SKINS } from './theme.js';

const TABS: { id: LifePanelTab; label: string }[] = [
  { id: 'work', label: '工作' }, { id: 'bag', label: '背包' }, { id: 'memory', label: '记事' },
  { id: 'wallet', label: '钱包' }, { id: 'test', label: '测试' },
];
const label = (id: string, text: string, props: Partial<LabelProps> = {}): LayoutNode =>
  ({ id, type: 'Label', props: { text, size: 'sm', color: 'text', ...props }, layout: { minWidth: 0 } });
const group = (id: string, children: LayoutNode[], layout: LayoutConstraints = {}, props: PanelProps = {}): LayoutNode =>
  ({ id, type: 'Panel', props: { bare: true, ...props }, layout: { direction: 'column', gap: 8, minWidth: 0, ...layout }, children });
const button = (id: string, action: LifeAction, layout: LayoutConstraints = {}): LayoutNode => ({
  id, type: 'Button', props: {
    label: action.label, action: action.id, ...(action.arg !== undefined ? { actionArg: action.arg } : {}),
    kind: action.primary ? 'primary' : 'ghost', disabled: !!action.disabled,
  } satisfies ButtonProps,
  layout: { minHeight: 44, minWidth: 44, padding: 6, press3d: true, ...layout },
});
const actions = (id: string, source: LifeAction[]) => group(id, source.map((action, i) => button(`${id}-${i}`, action)),
  { direction: 'grid', minCol: 96, gap: 8 });
const navigation = (prefix: string, active?: LifePanelTab) => group(`${prefix}-nav`, TABS.map(tab => button(`${prefix}-open-${tab.id}`,
  { id: 'life.open', arg: tab.id, label: tab.label, disabled: tab.id === active }, { padding: 2 })),
  { direction: 'grid', minCol: 44, gap: 4 });
const list = (id: string, source: string[], empty: string) => group(id,
  (source.length ? source : [empty]).map((text, i) => label(`${id}-${i}`, text)), { gap: 10 });

/** Compact read-only state projection. The scene host owns positioning and opening panels. */
export function buildLifeHud(view: LifeView): LayoutNode {
  return group('life-hud', [group('life-hud-paper', [
    label('life-hud-clocks', `${view.realDate} · 镇内第${view.townDay}日 ${view.time} · ${view.era}`),
    label('life-hud-wallet', `零钱 ${view.wallet} · ${view.saveStatus}`, { color: 'sub' }),
    navigation('life-hud'),
  ], { padding: 8, gap: 4 }, { bare: false, bg: 'panel', shadow: { y: 3 } })], { maxWidth: 380 });
}

/** A normal-flow panel for the host's existing native dialog. No business decisions here. */
export function buildLifePanel(view: LifeView, tab: LifePanelTab): LayoutNode {
  const content: LayoutNode[] = [];
  if (tab === 'work') content.push(
    group('life-work-note', [
      label('life-work-context', view.context, { color: 'sub' }),
      label('life-work-stage', view.stage, { size: 'lg', bold: true, font: 'serif' }),
      ...(view.speaker ? [label('life-work-speaker', view.speaker, { bold: true })] : []),
      label('life-work-dialogue', view.dialogue || '到店里，听听今天有什么需要帮忙的。'),
    ], { padding: 10 }, { bare: false, bg: 'raised' }),
    actions('life-work-actions', view.actions),
  );
  if (tab === 'bag') content.push(
    label('life-bag-summary', view.bagSummary),
    ...(view.items.length ? view.items.map((item, i) => group(`life-item-${i}`, [
      label(`life-item-${i}-name`, `${item.name} ×${item.count}`, { bold: true }),
      label(`life-item-${i}-note`, item.note || item.kind, { color: 'sub' }),
      actions(`life-item-${i}-actions`, item.actions),
    ], { padding: 10 }, { bare: false, bg: 'raised' })) : [label('life-bag-empty', '背包里还没有物品。')]),
    actions('life-bag-actions', view.actions),
  );
  if (tab === 'memory') content.push(
    group('life-self', [label('life-personality-title', '慢慢形成的性格', { bold: true }), label('life-personality', view.personality),
      label('life-body-title', '此刻的状态', { bold: true }), label('life-body', view.body)], { padding: 10 }, { bare: false, bg: 'raised' }),
    label('life-memory-title', '我记得的事', { size: 'lg', bold: true, font: 'serif' }),
    list('life-memories', view.memories, '还没有记下新的共同经历。'), actions('life-memory-actions', view.actions),
  );
  if (tab === 'wallet') content.push(
    group('life-balances', [label('life-wallet-balance', `随身零钱 ${view.wallet}`, { size: 'lg', bold: true }),
      label('life-bank-balance', `银行存款 ${view.bank}`)], { padding: 10 }, { bare: false, bg: 'raised' }),
    actions('life-wallet-actions', view.actions),
    label('life-ledger-title', '收支记录', { size: 'lg', bold: true, font: 'serif' }),
    list('life-ledger', view.ledger, '还没有收支记录。'),
  );
  if (tab === 'test') content.push(
    label('life-test-boundary', '测试切换时代 · 尚未正式联通', { bold: true }),
    label('life-test-note', view.settingsNote),
    label('life-build', `候选版本 ${view.buildId}`, { color: 'sub' }), actions('life-test-actions', view.actions),
  );
  return group('life-panel', [group('life-panel-frame', [group('life-panel-paper', [
    group('life-panel-header', [label('life-panel-title', `生活手记 · ${TABS.find(item => item.id === tab)!.label}`, { size: 'lg', bold: true, font: 'serif' }),
      button('life-close', { id: 'life.close', label: '返回街坊' }, { minWidth: 76 })], { direction: 'column' }),
    navigation('life-panel', tab),
    label('life-panel-clocks', `现实 ${view.realDate}\n镇内第${view.townDay}日 ${view.time} · ${view.era}`, { color: 'sub' }),
    ...content,
    ...(view.notice ? [group('life-notice', [label('life-notice-text', view.notice, { bold: true })], { padding: 10 }, { bare: false, bg: 'raised' })] : []),
    label('life-save-status', view.saveStatus, { color: 'sub' }),
  ], { padding: 10, gap: 12 }, { bare: false, bg: 'panel' })],
  { padding: 0 }, { bare: false, bg: 'panel', skin: LIFE_SKINS.frame, skinSlice: 19 })], { maxWidth: 650 });
}
