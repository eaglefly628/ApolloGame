import { mountUI, resolveBindings, apolloBrocade, type LayoutNode } from '../../../src/ui/components/index.js';
import { daylight } from '../../../games/game-i/themes.js';
import layout from './layout.json';
import themeData from './theme.json';

const phase = import.meta.env.VITE_FISHING_UI_PHASE ?? 'fight-ready';
const theme = import.meta.env.VITE_FISHING_UI_THEME === 'daylight' ? daylight : { ...apolloBrocade, ...themeData };
mountUI(document.getElementById('root')!, resolveBindings(layout as LayoutNode, {
  flag: id => id === `fishing.phase.${phase}`,
  resource: id => ({ current: id === 'fishing.progress' ? 2 : id === 'fishing.tension' ? 1 : 3,
    max: id === 'fishing.progress' ? 4 : id === 'fishing.tension' ? 3 : 999 }),
}), {}, theme);
