import { mountUI, validateLayoutNode, type LayoutNode } from '../../src/ui/components/index.js';
import { activityControls, activitySign, activityTheme } from './layout.js';
import places from './places.json';

const tree: LayoutNode = {
  id: 'activity-audit', type: 'Screen', props: { bg: 'raised' },
  layout: { direction: 'column', gap: 16, padding: 12 },
  children: [activityControls('公交接驳'), ...places.map(place=>activitySign(place.id,place.title))],
};
const issues = validateLayoutNode(tree);
if (issues.length) throw new Error(JSON.stringify(issues));
mountUI(document.getElementById('root')!,tree,{},activityTheme);
