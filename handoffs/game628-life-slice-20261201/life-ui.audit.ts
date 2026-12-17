import { mountUI } from '../../src/ui/components/index.js';
import type { LifePanelTab, LifeView } from './contract.js';
import { buildLifeHud, buildLifePanel } from './life-ui.js';
import { lifeThemeFor } from './theme.js';

/** Deliberately long deterministic data; this fixture does not run life rules or save. */
export function lifeAuditView(tab: LifePanelTab | 'hud' = 'work'): LifeView {
  const view: LifeView = {
    buildId: 'life-slice-20261201', realDate: '2026-12-01', townDay: 12, time: '08:30', era: '当代', wallet: '120 枚', bank: '800 枚',
    context: '面包房早班 · 已接下这班工作', stage: '第二班 · 熟客又来了', speaker: '老周', dialogue: '今天也来一份老样子。还记得我喜欢哪种吗？',
    notice: '零钱和经历会保留；睡到下一次天亮，现实日期不会改变。',
    actions: [{ id: 'life.work.ask', label: '再确认一下', arg: 'resident-03' }, { id: 'life.work.serve', label: '装好全麦面包', primary: true },
      { id: 'life.work.wage', label: '本班工钱已结清', disabled: true }],
    personality: '细心而慢热，熟悉以后愿意主动搭话。', body: '精力 74 / 100 · 心情平静', bagSummary: '随身背包 3 / 12 格',
    items: [{ kind: 'food', name: '全麦面包', count: 2, note: '今天刚出炉；可带回小屋。', actions: [{ id: 'life.item.use', label: '吃一份', arg: 'wholewheat' }] },
      { kind: 'cup', name: '旧瓷杯', count: 1, note: '可摆在小屋桌上；这个时代暂时不能出售。', actions: [{ id: 'life.item.place', label: '放到桌上', arg: 'cup', primary: true }] }],
    memories: ['现实12月1日 · 镇内第11日 09:15：老周说，他常买全麦面包。', '现实12月1日 · 镇内第12日 08:28：这次我不用再问，老周笑着认出了我。'],
    ledger: ['第11日早班 · 工钱 +20 · 已结清', '第12日早班 · 工钱 +20 · 已结清', '面包房实际货架 · 全麦面包 −8'],
    settingsNote: '这是跨时代保存与物品限制的候选测试。一份钱包、银行和背包持续使用；切换前请先查看保存状态。', saveStatus: '已保存',
  };
  if (tab === 'wallet') view.actions = [{ id: 'life.bank.deposit', label: '存入 20', arg: '20', primary: true }, { id: 'life.bank.withdraw', label: '取出 20', arg: '20' }];
  if (tab === 'test') view.actions = [{ id: 'life.test.era', label: '切到旧时', arg: 'old' }, { id: 'life.test.era', label: '回到当代', arg: 'modern', disabled: true }];
  if (tab === 'memory' || tab === 'bag' || tab === 'hud') view.actions = [];
  return view;
}

if (typeof document !== 'undefined') {
  const query = new URLSearchParams(location.search);
  const requested = query.get('tab') ?? import.meta.env.VITE_LIFE_AUDIT_TAB ?? 'work';
  const tab = ['hud', 'work', 'bag', 'memory', 'wallet', 'test'].includes(requested) ? requested as LifePanelTab | 'hud' : 'work';
  const view = lifeAuditView(tab);
  const theme = query.get('theme') === 'dark' || import.meta.env.VITE_LIFE_AUDIT_THEME === 'dark' ? 'dark' : 'paper';
  const emitted: { name: string; value: unknown }[] = [];
  mountUI(document.getElementById('root')!, tab === 'hud' ? buildLifeHud(view) : buildLifePanel(view, tab), {}, lifeThemeFor(theme),
    { enqueueAction: (name, value) => { emitted.push({ name, value }); } });
  Object.assign(window, { __lifeUiAudit: { emitted } });
}
