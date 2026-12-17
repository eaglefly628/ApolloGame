import {mountUI, validateLayoutNode, type LayoutNode} from '@ui/components/index.js';
import {avatarLayout} from './avatar-layout.js';
import {appearanceTheme} from './editor-appearance-theme.js';
import studio from './site/appearance-preview/scenes/avatar-studio.json';
import './workbench.css';

const root=document.getElementById('root')!;
root.parentElement!.style.minHeight='100vh';
root.parentElement!.style.background='#eee7da';
const flags=new Map([['looks.tab.head',true],['looks.headShape.11',true],['avatar.status.draft',true]]);
const tree=avatarLayout(studio.layout as LayoutNode,flags,false,true);
const issues=validateLayoutNode(tree);
if(issues.length) throw Error(JSON.stringify(issues));
mountUI(root,tree,{},appearanceTheme);
for (const button of root.querySelectorAll<HTMLButtonElement>('button[id^="headShape-"]')) {
  button.setAttribute('aria-pressed',String(button.id.endsWith('-selected')));
}
if(root.querySelectorAll('button[id^="headShape-"]').length!==12) throw Error('Expected 12 face options');
