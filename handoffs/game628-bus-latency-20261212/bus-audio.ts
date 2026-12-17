type Crossing = 'board' | 'alight';
const kind = 'game628-bus-audio';
const root = '/games/game628/audio/';
const arrivalCue = root + 'effects/bus.arrive.m4a';
let sequence = 0;

export function postBusAudio(crossing: Crossing) {
  const attempt = new URL(location.href).searchParams.get('entryAttempt');
  if (parent !== window && attempt) {
    const committedAt = performance.timeOrigin + performance.now();
    parent.postMessage({kind, attempt, crossing, sequence: ++sequence, committedAt}, location.origin);
  }
}

export function bindBusAudio(frame: HTMLIFrameElement, initialVolume: number) {
  let media: ReturnType<typeof prepareMedia> | undefined;
  let volume = initialVolume;
  let aboard = false;
  let lastSequence = 0;
  let context: AudioContext | undefined;
  let arrival: AudioBuffer | undefined;
  let gain: GainNode | undefined;
  let source: AudioBufferSourceNode | undefined;

  function unlock(event: Event) {
    if (!event.isTrusted || typeof AudioContext === 'undefined') return;
    if (!context) {
      context = new AudioContext({latencyHint:'interactive'});
      const current = context;
      gain = current.createGain();
      gain.connect(current.destination);
      setVolume(volume);
      void fetch(arrivalCue).then(response => {
        if (!response.ok) throw new Error(`Bus arrival audio: ${response.status}`);
        return response.arrayBuffer();
      }).then(bytes => current.decodeAudioData(bytes)).then(buffer => {arrival = buffer;})
        .catch(error => console.warn('[628:bus-audio] Arrival decode unavailable', error));
    }
    if (context.state === 'suspended') void context.resume().catch(() => {});
  }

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
    if (gain) gain.gain.value = volume / 100 * .42;
    if (!media) return;
    media.board.volume = media.alight.volume = volume / 100 * .42;
    media.cabin.volume = volume / 100 * .23;
  }
  function play(audio: HTMLAudioElement) {
    audio.currentTime = 0;
    void audio.play().catch(error => console.warn('[628:bus-audio] Playback unavailable', error));
  }
  function playArrival() {
    if (!context || context.state !== 'running' || !arrival || !gain) {
      if (media) play(media.alight);
      return;
    }
    source?.stop();
    const next = context.createBufferSource();
    next.buffer = arrival;
    next.connect(gain);
    next.onended = () => {
      next.disconnect();
      if (source === next) source = undefined;
    };
    source = next;
    next.start();
  }
  function reset() {
    if (media && !media.cabin.paused) media.cabin.pause();
    aboard = false;
    lastSequence = 0;
    source?.stop();
    source = undefined;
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
  window.addEventListener('pointerdown', unlock, {capture:true});
  window.addEventListener('keydown', unlock, {capture:true});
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
      playArrival();
    } else {
      return;
    }
    lastSequence = message.sequence;
  });
  return {setVolume};
}
