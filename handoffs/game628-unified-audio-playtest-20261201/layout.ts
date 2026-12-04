import { apolloBrocade, type LayoutNode } from '../../src/ui/components/index.js';

export const activityTheme = { ...apolloBrocade, jade: '#783642' };

export function activityControls(title: string): LayoutNode {
  return {
    id: 'activity-controls', type: 'Panel', props: { bg: 'raised' },
    layout: { direction: 'row', align: 'center', padding: 6, gap: 12 },
    children: [
      { id: 'activity-heading', type: 'Label', props: { text: title, size: 'lg', bold: true, color: 'text' },
        layout: { flex: 1, minWidth: 0 } },
      { id: 'activity-return', type: 'Button', props: { label: '回梧桐街', action: 'activity.return', kind: 'primary' },
        layout: { width: 120, minHeight: 44 } },
    ],
  };
}

export function activitySign(id: string, title: string): LayoutNode {
  return {
    id: id + '-sign', type: 'Panel', props: { bg: 'raised', edge: 'gold' },
    layout: { width: 96, height: 31, padding: 3, radius: 8, align: 'center', justify: 'center' },
    children: [
      { id: id + '-label', type: 'Label', props: { text: title, size: 'sm', color: 'text', bold: true } },
    ],
  };
}
