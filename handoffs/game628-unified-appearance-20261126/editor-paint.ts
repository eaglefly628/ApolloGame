import type { Object3D } from 'three';

export const editorPaint: { visit?: (id: string, object: Object3D) => void } = {};
