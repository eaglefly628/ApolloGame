const status = document.querySelector('#status');
const transport = document.querySelector('#transport');
const controls = document.querySelector('#states');
const data = await fetch('./mix.json').then(response => {
  if (!response.ok) throw new Error('状态表没有载入');
  return response.json();
}).catch(error => { status.textContent = error.message; });
if (data) mount(data);

function mount({bpm, transitionBeats, stems, states}) {
  const beat = 60 / bpm;
  let ctx, session, buffers, pending;
  let state = states[0];
  let busy = false;
  const buttons = states.map(next => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = next.label;
    button.addEventListener('click', () => choose(next));
    controls.append(button);
    return button;
  });

  function show() {
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(states[i] === state)));
    status.textContent = state.description;
  }

  function choose(next) {
    state = next;
    show();
    if (!session) return;
    const now = ctx.currentTime;
    const offset = Math.max(0, now + .03 - session.start);
    const at = session.start + Math.ceil(offset / beat) * beat;
    for (const [i, track] of session.tracks.entries()) {
      const {from, to, start, end} = track.ramp;
      const progress = now <= start ? 0 : Math.min(1, (now-start) / (end-start));
      const level = from + (to-from) * progress;
      const finish = at + beat * transitionBeats;
      track.gain.cancelScheduledValues(now);
      track.gain.setValueAtTime(level, now);
      track.gain.setValueAtTime(level, at);
      track.gain.linearRampToValueAtTime(next.levels[i], finish);
      track.ramp = {from:level,to:next.levels[i],start:at,end:finish};
    }
  }

  async function enable() {
    if (busy) return;
    if (session) {
      for (const track of session.tracks) {
        track.source.stop();
        track.source.disconnect();
        track.node.disconnect();
      }
      session = undefined;
      transport.textContent = '播放';
      return;
    }
    if (!window.AudioContext) {
      status.textContent = '此浏览器无法同步播放分轨。请打开状态切换试听文件。';
      return;
    }
    busy = true;
    transport.disabled = true;
    try {
      ctx ??= new AudioContext();
      await ctx.resume();
      status.textContent = '正在读取五个声部…';
      pending ??= Promise.all(stems.map(async name => {
        const response = await fetch('./' + name + '.flac');
        if (!response.ok) throw new Error('音频文件没有载入');
        return ctx.decodeAudioData(await response.arrayBuffer());
      }));
      buffers = await pending;
      if (buffers.some(buffer => buffer.length !== buffers[0].length)) throw new Error('分轨长度不一致');
      const start = ctx.currentTime + .12;
      const tracks = buffers.map((buffer, i) => {
        const node = ctx.createGain();
        node.gain.value = state.levels[i];
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(node).connect(ctx.destination);
        source.start(start);
        return {source, node, gain:node.gain,
          ramp:{from:state.levels[i],to:state.levels[i],start,end:start+beat}};
      });
      session = {start, tracks};
      transport.textContent = '停止';
      show();
    } catch {
      pending = undefined;
      status.textContent = '分轨没有启动。可以重试，也可以打开录好的状态切换试听。';
    } finally {
      busy = false;
      transport.disabled = false;
    }
  }

  transport.addEventListener('click', enable);
  transport.disabled = false;
  show();
}
