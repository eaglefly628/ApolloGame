type Crossing = 'board' | 'alight';
const kind = 'game628-bus-audio';
const root = '/games/game628/audio/';
let sequence = 0;

export function postBusAudio(crossing: Crossing) {
  const attempt = new URL(location.href).searchParams.get('entryAttempt');
  if (parent !== window && attempt) {
    parent.postMessage({kind, attempt, crossing, sequence: ++sequence}, location.origin);
  }
}

export function bindBusAudio(frame: HTMLIFrameElement, initialVolume: number) {
  let media: ReturnType<typeof prepareMedia> | undefined;
  let volume = initialVolume;
  let aboard = false;
  let lastSequence = 0;

  function prepareMedia() {
    const prepare = (file: string, loop = false) => {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.loop = loop;
      audio.src = root + file;
      audio.load();
      return audio;
    };
    return {
      board: prepare('effects/bus.stop-jingle.m4a'),
      alight: prepare('effects/bus.arrive.m4a'),
      cabin: prepare('ambience/bus-cabin.flac', true),
    };
  }
  function setVolume(percent: number) {
    volume = percent;
    if (!media) return;
    media.board.volume = media.alight.volume = volume / 100 * .42;
    media.cabin.volume = volume / 100 * .23;
  }
  function play(audio: HTMLAudioElement) {
    audio.currentTime = 0;
    void audio.play().catch(error => console.warn('[628:bus-audio] Playback unavailable', error));
  }
  function reset() {
    if (media && !media.cabin.paused) media.cabin.pause();
    aboard = false;
    lastSequence = 0;
  }
  function prepare() {
    media ??= prepareMedia();
    setVolume(volume);
  }
  frame.addEventListener('load', () => {
    reset();
    if (frame.src && new URL(frame.src).pathname === '/play.html') prepare();
  });
  window.addEventListener('pagehide', reset);
  window.addEventListener('message', event => {
    const message = event.data;
    if (event.origin !== location.origin || event.source !== frame.contentWindow ||
        message?.kind !== kind || !frame.src) return;
    const entry = new URL(frame.src);
    const attempt = entry.searchParams.get('entryAttempt');
    if (entry.pathname !== '/play.html' || !attempt || message.attempt !== attempt ||
        !Number.isSafeInteger(message.sequence) || message.sequence <= lastSequence) return;
    if (!media) return;
    if (message.crossing === 'board' && !aboard) {
      aboard = true;
      play(media.cabin);
      play(media.board);
    } else if (message.crossing === 'alight' && aboard) {
      aboard = false;
      media.cabin.pause();
      play(media.alight);
    } else {
      return;
    }
    lastSequence = message.sequence;
  });
  return {setVolume};
}
