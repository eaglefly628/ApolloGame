import { mountUI } from '../../src/ui/components/server.js';
import { apolloBrocade } from '../../src/ui/components/apollo-kit.js';
import { validateLayoutNode } from '../../src/ui/components/validate.js';
import type { LayoutNode } from '../../src/ui/components/types.js';
import layout from './site/entry-flow/layout.json';

const root = document.getElementById('root')!;
const tree = layout as LayoutNode;
const issues = validateLayoutNode(tree);
if (issues.length) throw new Error(JSON.stringify(issues));
const style = document.createElement('style');
style.textContent = '#face-card{background:#fff3de!important}';
document.head.append(style);
mountUI(root, {...tree, layout:{direction:'column',gap:8}}, {}, {
  ...apolloBrocade,
  bg0:'#f3e5cf', bg1:'#fff3de', bg2:'#edddbf',
  text:'#33251c', sub:'#684c37', dim:'#71523c', line:'#b99369',
  jade:'#913c29', jadeLine:'#a54c32', gold:'#8a4a33',
  fontSerif:'Songti SC, Noto Serif SC, serif',
  texture:undefined, panelTexture:undefined,
});
