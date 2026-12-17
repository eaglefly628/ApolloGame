import { apolloBrocade, mountUI, validateLayoutNode, type LayoutNode } from '../../src/ui/components/index.js';
import { HomeNavigation } from './home-navigation.mjs';

const navigation = new HomeNavigation();
const text = navigation.hint('home', {x: 49, y: -61.5});
const footer: LayoutNode = {
  id: 'footer',
  type: 'Panel',
  props: {},
  layout: {direction: 'row', align: 'center', gap: 7, padding: 12},
  children: [
    {type: 'Label', id: 'home-door-direction', props: {text, size: 14, bold: true, color: 'text'}},
  ],
};
const issues = validateLayoutNode(footer);
if (issues.length) throw new Error(JSON.stringify(issues));
mountUI(document.getElementById('root')!, footer, {}, {...apolloBrocade, text: '#33251c'});
