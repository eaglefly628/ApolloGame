import { apolloOnyx, mountUI, validateLayoutNode, type LayoutNode } from '../../src/ui/components/index.js';
import { daylight } from '../../games/game-i/themes.js';
import scene from '../game628-weather-work/site/scenes/crowd-street.json';
import {sceneLayout} from '../game628-weather-work/transition-layout.js';

const layout = sceneLayout(scene.layout as LayoutNode);
const issues = validateLayoutNode(layout);
if (issues.length) throw Error(JSON.stringify(issues));
mountUI(document.getElementById('root')!,layout,{},import.meta.env.VITE_CYCLE_LIGHT === '1' ? daylight : apolloOnyx);
