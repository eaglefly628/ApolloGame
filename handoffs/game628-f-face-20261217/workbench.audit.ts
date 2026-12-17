import { mountUI, type LayoutNode } from '../../src/ui/components/index.js';
import { validateLayoutNode } from '../../src/ui/components/validate.js';
import { appearanceTheme } from '../game628-unified-appearance-20261126/editor-appearance-theme.js';
import legacy from './base-workbench.css?inline';
import styles from './workbench.css?inline';

const captures = import.meta.glob('./evidence/tree-*.json', { eager:true, import:'default' });
for (const [path, tree] of Object.entries(captures)) {
  const issues = validateLayoutNode(tree as LayoutNode);
  if(issues.length) throw new Error(path + ' ' + JSON.stringify(issues));
}

const panel = import.meta.env.VITE_F_AUDIT_PANEL ?? 'head';
const tree = captures['./evidence/tree-'+panel+'.json'] as LayoutNode;
if (!tree) throw new Error('Missing active editor layout '+panel);
const root = document.getElementById('root')!;
root.style.height='100dvh';
root.style.width='100%';
const stylesheet = document.createElement('style');
stylesheet.textContent = legacy+'\n'+styles;
document.head.appendChild(stylesheet);
mountUI(root,tree,{},appearanceTheme);
