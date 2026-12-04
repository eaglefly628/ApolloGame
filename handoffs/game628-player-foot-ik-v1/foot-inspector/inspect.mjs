const byId = id => document.getElementById(id);
const status = byId('status'), game = byId('game'), view = byId('view'), seek = byId('seek');
const ctx = view.getContext('2d');
const capture = document.createElement('canvas');
const copy = capture.getContext('2d', { alpha: false });
const maxFrames = 240;
let frames = [], recording = false, live = false, activeIndex = 0, paintVersion = 0;
const set = (id, text) => { byId(id).textContent = text; };

function setLive(value) {
  live = value;
  if (value && !game.getAttribute('src')) game.src = '/play';
  game.hidden = !value;
  view.hidden = value;
  byId('review').hidden = value;
  byId('record').disabled = !value || recording;
  byId('pause').disabled = !recording;
  status.value = value ? '用 WASD 或方向键走动，开始录制后可逐帧检查。' : '';
}
const mm = value => value === null ? '未命中' : (value * 1000).toFixed(1) + ' mm';

async function draw(index) {
  if (!frames.length) return;
  const version = ++paintVersion;
  activeIndex = Math.min(frames.length - 1, Math.max(0, index));
  const frame = frames[activeIndex], first = frames[0].info.time;
  const { info } = frame;
  seek.max = frames.length - 1;
  seek.value = activeIndex;
  byId('previous').disabled = activeIndex === 0;
  byId('next').disabled = activeIndex >= frames.length - 1;
  status.value = `第 ${activeIndex + 1} / ${frames.length} 帧 · +${(info.time - first).toFixed(0)} ms`;
  const collider = info.collider.kind === 'circle' ? 'XZ 碰撞圆 R=' + mm(info.collider.radius) : info.collider.kind;
  const vertical = info.collider.vertical ? '有 Collider3D' : '无垂直 Collider3D';
  const labels = { approach: '下落', 'heel-roll': '脚跟接触', support: '承重', swing: '摆动' };
  const targetText = info.targets ? ' · ' + info.targets.map(({ contact, surface }, i) =>
    (i ? '右鞋' : '左鞋') + ' ' + labels[contact] + (surface === null ? '' : ' 目标地面 ' + mm(info.floorY + surface))).join(' / ') : '';
  set('phase', `${info.clip} · Clip 相位 ${info.phase?.toFixed(3) ?? '—'} s · IK Y=${mm(info.floorY)} · ${collider} · ${vertical}${targetText}`);
  const rows = info.feet.flatMap((foot, side) => foot.map((point, i) => {
    const row = document.createElement('tr');
    for (const value of [(side ? '右' : '左') + (i ? '前掌' : '后跟'),
      mm(point.soleY), mm(point.surfaceY), mm(point.gap), point.surface ?? '—']) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
    return row;
  }));
  byId('samples').replaceChildren(...rows);
  const bitmap = new Image();
  bitmap.src = frame.image;
  await bitmap.decode();
  if (version !== paintVersion || live) return;
  const sw = bitmap.naturalWidth, sh = bitmap.naturalHeight;
  const zoom = byId('zoom').checked;
  const w = zoom ? sw * .24 : sw;
  const h = zoom ? sh * .31 : sh;
  const sx = zoom ? Math.min(sw - w, Math.max(0, info.center[0] * sw - w * .5)) : 0;
  const sy = zoom ? Math.min(sh - h, Math.max(0, info.center[1] * sh - h * .70)) : 0;
  view.width = Math.min(1120, sw);
  view.height = Math.round(view.width * h / w);
  ctx.drawImage(bitmap, sx, sy, w, h, 0, 0, view.width, view.height);
  if (!byId('overlay').checked) return;
  const xy = ([x, y]) => [(x * sw - sx) * view.width / w, (y * sh - sy) * view.height / h];
  for (const { a, b, color, dashed } of info.lines) {
    ctx.beginPath();
    ctx.moveTo(...xy(a));
    ctx.lineTo(...xy(b));
    ctx.setLineDash(dashed ? [5, 4] : []);
    ctx.strokeStyle = '#132022';
    ctx.lineWidth = 3.4;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.7;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const { at, color } of info.dots) {
    ctx.beginPath();
    ctx.arc(...xy(at), 3.1, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#132022';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function stop() {
  recording = false;
  if (!frames.length) {
    setLive(true);
    status.value = '这次没有录到街景。进到梧桐街后再录一段。';
    return;
  }
  setLive(false);
  draw(Math.max(0, frames.findIndex(frame => frame.info.clip === 'walk')));
}

async function example() {
  const response = await fetch('/foot-inspector/example.json');
  if (!response.ok) {
    setLive(true);
    return;
  }
  const captured = await response.json();
  recording = false;
  frames = captured;
  setLive(false);
  const params = new URLSearchParams(location.search);
  const frameNumber = Number(params.get('frame'));
  const matchingPhase = params.get('phase');
  let index = frames.findIndex(frame => frame.info.clip === 'walk' && frame.info.phase > .71);
  if (Number.isInteger(frameNumber) && frameNumber >= 1) index = frameNumber - 1;
  else if (matchingPhase !== null && Number.isFinite(Number(matchingPhase))) {
    const target = Number(matchingPhase);
    let gap = Infinity;
    const hasTargets = frames.some(({ info }) => info.targets);
    frames.forEach(({ info }, i) => {
      if (info.clip !== 'walk' || !Number.isFinite(info.phase) || (hasTargets && !info.targets)) return;
      const distance = Math.abs(target - info.phase);
      if (distance < gap) {
        gap = distance;
        index = i;
      }
    });
  }
  draw(Math.max(0, index));
}

window.game628FootInspector = {
  wantsFrame: () => recording,
  receive(canvas, info) {
    if (!recording || frames.length >= maxFrames) return;
    const width = Math.min(960, canvas.width), height = Math.round(canvas.height * width / canvas.width);
    if (capture.width !== width || capture.height !== height) {
      capture.width = width;
      capture.height = height;
    }
    copy.drawImage(canvas, 0, 0, width, height);
    frames.push({ image: capture.toDataURL('image/jpeg', .7), info });
    if (frames.length % 10 === 0) status.value = `正在录制 · ${frames.length} 帧`;
    if (frames.length === maxFrames) stop();
  },
  getFrames: () => frames,
};
byId('example').addEventListener('click', example);
byId('live').addEventListener('click', () => {
  recording = false;
  setLive(true);
});
byId('record').addEventListener('click', () => {
  frames = [];
  recording = true;
  byId('record').disabled = true;
  byId('pause').disabled = false;
  status.value = '开始录制。走动后点击「停止并逐帧」。';
});
byId('pause').addEventListener('click', stop);
byId('previous').addEventListener('click', () => draw(activeIndex - 1));
byId('next').addEventListener('click', () => draw(activeIndex + 1));
seek.addEventListener('input', () => draw(Number(seek.value)));
for (const id of ['zoom', 'overlay']) byId(id).addEventListener('change', () => draw(activeIndex));
byId('export').addEventListener('click', () => {
  if (!frames.length) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(frames[activeIndex].info, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `game628-frame-${activeIndex + 1}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
example().catch(() => setLive(true));
