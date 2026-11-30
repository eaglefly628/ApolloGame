import { apolloBrocade, type UITheme } from '@ui/components/index.js';

// Game 628《小生活》UI 风格，梧桐街暖纸、深墨、橄榄绿选中态和砖红确认。
export const appearanceTheme: UITheme = {
  ...apolloBrocade,
  bg0: '#f3e5cf', bg1: '#fff3de', bg2: '#f1e1c5',
  text: '#33251c', sub: '#684c37', dim: '#71523c', line: '#a98156',
  jade: '#963e2b', jadeLine: '#a54c32', gold: '#8a4a33', ok: '#565b32',
  fontSerif: 'Songti SC, Noto Serif SC, serif',
  texture: undefined, panelTexture: undefined,
};
