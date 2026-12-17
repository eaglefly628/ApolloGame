import { apolloBrocade, apolloOnyx, type UITheme } from '../../src/ui/components/index.js';
import paperUrl from './ui-art/workshop-paper.svg?url';
import frameUrl from './ui-art/workshop-frame.svg?url';
import brickUrl from './ui-art/button-brick.svg?url';

// Vite may inline SVG. Preserve XML quotes through the renderer's existing safeUrl.
const safeSvg = (url: string) => url.startsWith('data:image/svg+xml,')
  ? url.replace(/['"()\\\s]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`) : url;
export const LIFE_SKINS = { paper: safeSvg(paperUrl), frame: safeSvg(frameUrl), brick: safeSvg(brickUrl) };
const buttons = { primary: { skin: LIFE_SKINS.brick, skinSlice: 9 }, hero: { skin: LIFE_SKINS.brick, skinSlice: 9 } };

/** Game628's established paper / wood / brick house, using existing shop artwork. */
export const LIFE_THEME: UITheme = {
  ...apolloBrocade,
  bg0: '#f3e5cf', bg1: '#fff3de', bg2: '#f1e1c5', bg3: '#fff8e8', pageBg: '#f3e5cf',
  text: '#33251c', sub: '#684c37', dim: '#71523c', line: '#b99369',
  jade: '#963e2b', jadeLine: '#a54c32', jadeWash: 'rgba(150,62,43,.12)',
  gold: '#8a4a33', ok: '#565b32', okWash: 'rgba(86,91,50,.12)',
  fontUi: 'PingFang SC, Noto Sans SC, system-ui, sans-serif',
  fontSerif: 'Songti SC, Noto Serif SC, serif', texture: '', wash: '', panelTexture: '',
  buttonSkins: buttons,
};

/** Contrast-audit substitute only, not another product art direction. */
export const LIFE_DARK_AUDIT_THEME: UITheme = {
  ...apolloOnyx, sub: '#bcc9d5', dim: '#a9bbce', texture: '', wash: '', panelTexture: '', buttonSkins: buttons,
};
export const lifeThemeFor = (kind: 'paper' | 'dark' = 'paper') => kind === 'dark' ? LIFE_DARK_AUDIT_THEME : LIFE_THEME;
