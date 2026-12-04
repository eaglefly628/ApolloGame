import { defineConfig, mergeConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import contactPreview from '../game628-foot-contact-20261122/vite.config.mjs';

const file = name => fileURLToPath(new URL(name, import.meta.url));
const footInspectorHook = {
  name: 'game628-actual-frame-foot-inspector',
  enforce: 'pre',
  transform(source, id) {
    if (id.endsWith('/src/renderer/three/models.ts')) {
      const anchor = '  get count(): number {';
      if (source.split(anchor).length !== 2) throw new Error('ModelPool inspection anchor changed');
      return source.replace(anchor, `  inspectionModel(id: string) {
    const anim = this.anims.get(id);
    return { model: this.instances.get(id), clip: anim?.clip, phase: anim?.action?.time,
      feet: id === 'player' ? this.playerTransition?.supportTargets : undefined };
  }

${anchor}`);
    }
    if (!id.endsWith('/src/renderer/three-renderer.ts')) return;
    const anchor = '    else this.gl.render(this.scene, cam);';
    if (source.split(anchor).length !== 2) throw new Error('Renderer inspection anchor changed');
    return 'import { inspectFootFrame } from ' + JSON.stringify(file('foot-inspector/probe.mjs')) + ';\n' +
      source.replace(anchor, `${anchor}
    inspectFootFrame(this.gl.domElement, world,
      this.models.inspectionModel('player'), this.models.inspectionModel('reference-street').model, cam);`);
  },
};
const contactLightHook = {
  name: 'game628-street-shadow-contact',
  enforce: 'pre',
  transform(source, id) {
    if (!id.endsWith('/src/renderer/three/lights.ts')) return;
    const anchor = '    cam.near = 0.1; cam.far = d * 3.5;';
    if (source.split(anchor).length !== 2) throw new Error('LightRig shadow camera anchor changed');
    return source.replace(anchor, `${anchor}
    // The street has a deep shadow frustum. Bound the bias in scene metres so
    // wide shots do not pull the directional shadow away from planted shoes.
    const depth = cam.far - cam.near;
    const legacy = new URLSearchParams(window.top?.location.search ?? location.search).get('shadow-baseline') === '1';
    this.key.shadow.bias = legacy ? -0.0004 : -Math.min(0.0004, 0.008 / depth);
    if (new URLSearchParams(window.top?.location.search ?? location.search).get('shadow-probe') === '1') {
      window.dispatchEvent(new CustomEvent('game628:shadow-depth', {
        detail: { depth, bias: this.key.shadow.bias, lightDirection: u },
      }));
    }`);
  },
};
const transitionHook = (firmContact, contactLight = false, soleEdge = false) => ({
  name: 'game628-player-foot-transition',
  enforce: 'pre',
  transform(source, id) {
    if (!id.endsWith('/src/renderer/three/models.ts')) return;
    const independent = ['independent-feet', 'right-heel-first', 'continuous-landing', 'monotone-landing'].includes(firmContact);
    const surfaceSetup = independent ? `
      const pavementModel = transitionPlayer ? this.instances.get('reference-street') : undefined;
      const sampleSurface = pavementModel ? bindPavement(pavementModel) : undefined;
      const independentGround = sampleSurface && this.playerTransition?.usesIndependentSupport(an.clip, an.action?.time);` : '';
    const terrain = independent ? ', sampleSurface' : '';
    const fields = (contactLight ? '  private playerSoleShadow?: SoleShadow;\n' : '') +
      (soleEdge ? '  private disposePlayerSoleEdge?: () => void;\n' : '');
    const addSoleEdge = soleEdge ? '\n        this.disposePlayerSoleEdge ??= lowerVisibleSoleEdges(contact);' : '';
    const disposeSoleEdge = soleEdge ? '\n      this.disposePlayerSoleEdge?.();\n      this.disposePlayerSoleEdge = undefined;' : '';
    const updateShadow = contactLight ? `
        if (!shadowBaseline) {
          this.playerSoleShadow ??= new SoleShadow(contact);
          this.playerSoleShadow.update(an.clip === 'walk' || an.clip === 'idle');
        }` : '';
    const disposeShadow = contactLight ? `
      this.playerSoleShadow?.dispose();
      this.playerSoleShadow = undefined;` : '';
    const changes = [
      ['  private lastMs = 0;', fields + '  private playerTransition?: FootTransition;\n  private lastMs = 0;'],
      ['      if (contact) restoreSolePose(contact);', `      const transitionPlayer = entity === 'player' &&
        this.keyOf.get(entity) === 'street-player-performances-martial' && !stock;
      if (transitionPlayer) this.playerTransition?.restore();
      if (contact) restoreSolePose(contact);`],
      ['      const sample = groundMixedPose(contact, an.clip, !stock, observe);', `      ${surfaceSetup}
      const sample = groundMixedPose(contact, an.clip, !stock${independent ? ' && !independentGround' : ''}, observe);
      if (transitionPlayer) {
        this.playerTransition ??= new FootTransition(contact, ${JSON.stringify(firmContact)});${addSoleEdge}
        const trace = this.playerTransition.apply(an.clip, dt, transitionProbe, an.action?.time${terrain});${updateShadow}
        if (trace) window.dispatchEvent(new CustomEvent('game628:transition-contact', {
          detail: { time: nowMs, ...trace },
        }));
      }`],
      ['    this.anims.delete(id);', `    this.anims.delete(id);
    if (id === 'player') {
      this.playerTransition = undefined;${disposeShadow}${disposeSoleEdge}
    }`],
    ];
    for (const [before, after] of changes) {
      if (source.split(before).length !== 2) throw new Error('ModelPool anchor changed: ' + before);
      source = source.replace(before, after);
    }
    const shadowImport = contactLight ? `import { SoleShadow } from ${JSON.stringify(file('transition-candidate/sole-shadow.mjs'))};
const shadowBaseline = new URLSearchParams(window.top?.location.search ?? location.search).get('shadow-baseline') === '1';
` : '';
    const pavementImport = independent ? 'import { bindPavement } from ' + JSON.stringify(file('foot-inspector/pavement.mjs')) + ';\n' : '';
    const soleEdgeImport = soleEdge ? 'import { lowerVisibleSoleEdges } from ' + JSON.stringify(file('transition-candidate/sole-edge.mjs')) + ';\n' : '';
    return pavementImport + shadowImport + soleEdgeImport + `import { FootTransition } from ${JSON.stringify(file('transition-candidate/transition.mjs'))};
const transitionProbe = new URLSearchParams(window.top?.location.search ?? location.search).get('transition-probe') === '1';
` + source;
  },
});
const stepHook = {
  name: 'game628-player-foot-ik-v1',
  enforce: 'pre',
  transform(source, id) {
    if (!id.endsWith('/src/renderer/three/models.ts')) return;
    const changes = [
      ['  private lastMs = 0;', '  private playerFeet?: PlayerFeet;\n  private lastMs = 0;'],
      ['      if (contact) restoreSolePose(contact);', `      const isPlayer = entity === 'player' && this.keyOf.get(entity) === profile.modelKey;
      if (isPlayer) this.playerFeet?.restore();
      if (contact) restoreSolePose(contact);`],
      ['      an.mixer.update(dt);', `      an.mixer.update(dt);
      if (isPlayer && !baseline && an.clip) {
        if (!this.playerFeet) this.playerFeet = new PlayerFeet(this.instances.get(entity)!);
        const trace = this.playerFeet.update(an.clip, dt, observePlayer);
        if (trace) window.dispatchEvent(new CustomEvent('game628:player-foot', { detail: trace }));
        continue;
      }
      if (isPlayer && baseline && observePlayer && contact && an.clip) {
        const sample = groundMixedPose(contact, an.clip, true, true);
        if (sample) window.dispatchEvent(new CustomEvent('game628:player-baseline', { detail: { ...sample, clip: an.clip } }));
        continue;
      }`],
      ['    this.anims.delete(id);', "    this.anims.delete(id);\n    if (id === 'player') this.playerFeet = undefined;"],
    ];
    for (const [before, after] of changes) {
      if (source.split(before).length !== 2) throw new Error('ModelPool anchor changed: ' + before);
      source = source.replace(before, after);
    }
    return `import {PlayerFeet} from ${JSON.stringify(file('player-feet.mjs'))};
import profile from ${JSON.stringify(file('profile.json'))};
const outerParameters = new URLSearchParams(window.top?.location.search ?? location.search);
const observePlayer = outerParameters.get('foot-probe') === '1';
const baseline = outerParameters.get('foot-baseline') === '1';
` + source;
  },
};

export default defineConfig(context => {
  const original = contactPreview({ ...context, mode: 'street' });
  if (context.mode === 'authored-walk') {
    return mergeConfig(original, {
      build: { outDir: file('build-authored-walk'), emptyOutDir: true },
    });
  }
  if (['ground-contact-light', 'foot-inspector', 'independent-feet', 'right-heel-first', 'continuous-landing', 'monotone-landing', 'sole-edge'].includes(context.mode)) {
    const debug = context.mode !== 'ground-contact-light' ? [footInspectorHook] : [];
    const soleEdge = context.mode === 'sole-edge';
    const mode = soleEdge ? 'monotone-landing' : ['independent-feet', 'right-heel-first', 'continuous-landing', 'monotone-landing'].includes(context.mode) ? context.mode : 'balanced-stop';
    return mergeConfig(original, {
      plugins: [transitionHook(mode, true, soleEdge), contactLightHook, ...debug],
      build: { outDir: file('build-' + context.mode), emptyOutDir: true },
    });
  }
  if (['transition-walk', 'heel-contact', 'heel-first', 'recovery-step', 'balanced-stop'].includes(context.mode)) {
    const firmContact = context.mode === 'transition-walk' ? false : context.mode;
    return mergeConfig(original, {
      plugins: [transitionHook(firmContact)],
      build: { outDir: file('build-' + context.mode), emptyOutDir: true },
    });
  }
  return mergeConfig(original, {
    plugins: [stepHook],
    build: { outDir: file('build'), emptyOutDir: true },
  });
});
