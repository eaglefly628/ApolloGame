import {GameAudio} from './game-audio.js';

type BicycleState = {
  mounted: boolean;
  speed: number;
  distance: number;
  result: string;
};
type RideWindow = Window & {apolloPrototype?: {bicycle?: () => BicycleState}};

// Observe the packaged ride host. Its input and simulation remain in charge.
const audio = new GameAudio();
const inherited = document.referrer ? new URL(document.referrer).searchParams.get('audio-volume') : null;
if (inherited !== null && /^\d{1,3}$/.test(inherited) && Number(inherited) <= 100) {
  audio.setVolume(Number(inherited));
}
const pedalKeys = new Set(['KeyW', 'ArrowUp']);
const brakeKeys = new Set(['KeyS', 'ArrowDown']);
const pressed = new Set<string>();
let previous: BicycleState | undefined;
let mechanicalDistance = 0;
let frame = 0;

function update() {
  const state = (window as RideWindow).apolloPrototype?.bicycle?.();
  if (state && previous) {
    if (state.mounted !== previous.mounted) {
      audio.play(state.mounted ? 'bike.mount' : 'bike.dismount');
      mechanicalDistance = state.distance;
    } else if (state.mounted) {
      const pedaling = [...pedalKeys].some(key => pressed.has(key));
      const braking = [...brakeKeys].some(key => pressed.has(key));
      if (braking && previous.speed > .012 && state.speed <= .012) audio.play('bike.brake');
      if (state.speed > .005 && state.distance - mechanicalDistance > (pedaling ? .78 : 1.35)) {
        mechanicalDistance = state.distance;
        audio.play(pedaling ? 'bike.pedal' : 'bike.freewheel', .8);
      }
    }
  }
  previous = state;
  frame = requestAnimationFrame(update);
}

function start() {
  audio.unlock();
  audio.background('street-day', 'front-day', 'street');
  if (!frame) frame = requestAnimationFrame(update);
}

window.addEventListener('pointerdown', start, {capture: true});
window.addEventListener('keydown', event => {
  if (pedalKeys.has(event.code) || brakeKeys.has(event.code)) pressed.add(event.code);
  start();
}, {capture: true});
window.addEventListener('keyup', event => pressed.delete(event.code));
window.addEventListener('blur', () => pressed.clear());
window.addEventListener('pagehide', () => {
  cancelAnimationFrame(frame);
  audio.dispose();
});
