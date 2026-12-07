import { fileURLToPath } from 'node:url';

const sourcePath = path => fileURLToPath(new URL(path, import.meta.url));

export function appearanceBuild(editor) {
  return {
    name: 'game628-appearance-presentation',
    enforce: 'pre',
    transform(source, id) {
      if (editor && id.endsWith('/src/renderer/three-renderer.ts')) {
        const anchor = '        const obj = this.models.ensure(this.scene, r.entityId, r.model3d);';
        if (source.split(anchor).length !== 2) throw Error('Game628 editor render anchor changed');
        const visit = '        if (obj) editorPaint.visit?.(r.entityId, obj);';
        return `import { editorPaint } from ${JSON.stringify(sourcePath('./editor-paint.ts'))};\n` +
          source.replace(anchor, anchor + '\n' + visit);
      }
      if (!editor && id.endsWith('/src/renderer/three/models.ts')) {
        const anchor = '    this.instances.set(entityId, obj);';
        if (source.split(anchor).length !== 2) throw Error('Game628 street render anchor changed');
        const paint = '    paintStreetAvatar(entityId, m.modelKey, obj);';
        return `import { paintStreetAvatar } from ${JSON.stringify(sourcePath('./street-avatar.ts'))};\n` +
          source.replace(anchor, paint + '\n' + anchor);
      }
    }
  };
}
