import { mountUI, validateLayoutNode } from '../../src/ui/components/index.js';
import type { CandidateAudio } from './candidate-audio.js';
import { activityControls, activityTheme } from './activity-layout.js';
import places from './activity-places.json';

export function activityOverlay(audio: CandidateAudio) {
  const dialog = document.querySelector<HTMLDialogElement>('#activity-modal')!;
  const frame = document.querySelector<HTMLIFrameElement>('#activity-frame')!;
  const controls = document.querySelector<HTMLElement>('#activity-bar')!;
  let unmount: ReturnType<typeof mountUI> | undefined;
  let resume: (() => void) | undefined;
  const lifecycle = new AbortController();

  dialog.addEventListener('close', () => {
    if (parent !== window) parent.postMessage({kind:'game628-activity-modal',open:false},location.origin);
    frame.removeAttribute('src');
    unmount?.();
    unmount = undefined;
    const restore = resume;
    resume = undefined;
    restore?.();
    audio.play('ui.cancel', .65);
  }, {signal:lifecycle.signal});

  window.addEventListener('message', event => {
    if (event.source === frame.contentWindow && event.origin === location.origin &&
        event.data?.kind === 'game628-activity-exit' && dialog.open) dialog.close();
  }, {signal:lifecycle.signal});

  return {
    get open() { return dialog.open; },
    enter(key: string, pause: () => () => void) {
      const place = places.find(entry => entry.key === key);
      if (!place || dialog.open || resume) return;
      const toolbar = activityControls(place.title);
      const issues = validateLayoutNode(toolbar);
      if (issues.length) throw new Error(JSON.stringify(issues));
      unmount = mountUI(controls, toolbar, {}, activityTheme, {
        enqueueAction(name) { if (name === 'activity.return') dialog.close(); },
      });
      controls.querySelector('button')?.setAttribute('autofocus', '');
      frame.title = place.title;
      const url = new URL('/activities/' + place.key + '/', location.origin);
      url.searchParams.set('audio-level', String(audio.volume));
      if (new URLSearchParams(location.search).has('audio-probe') ||
          new URLSearchParams(document.referrer ? new URL(document.referrer).search : '').has('audio-probe')) {
        url.searchParams.set('audio-probe','');
        url.searchParams.set('qa','1');
      }
      resume = pause();
      audio.speak();
      audio.background();
      audio.play('scene.indoor', .53);
      frame.src = url.href;
      dialog.showModal();
      if (parent !== window) parent.postMessage({kind:'game628-activity-modal',open:true},location.origin);
    },
    dispose() {
      lifecycle.abort();
      frame.removeAttribute('src');
      unmount?.();
      resume = undefined;
    },
  };
}
