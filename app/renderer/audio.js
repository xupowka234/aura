'use strict';
// ---------- звук и свечение ----------
// Уровни звука приходят из двух мест: расширение Chrome (захват вкладки) или
// звук всей системы (getDisplayMedia с системным звуком) — тогда рамка
// двигается в такт и под приложение Spotify, и под что угодно.
const BANDS = 24;
const bands = new Float32Array(BANDS);
const smooth = new Float32Array(BANDS);
function onLevels(m) {
  if (!Array.isArray(m.bands)) return;
  if (SYS.on && performance.now() - S.levelsAt < 500 && S.levelsFrom === 'sys') return; // системный звук важнее
  S.levelsAt = performance.now(); S.levelsFrom = 'ext';
  for (let i = 0; i < BANDS; i++) bands[i] = (m.bands[i] || 0) / 255;
  if (!$('#chip').classList.contains('hidden')) updateHint();
}

// ----- звук системы -----
const SYS = { on: false, stream: null, ctx: null, an: null, data: null, edges: null };
async function setSysAudio(on, silent = false) {
  if (!on) { stopSys(); return; }
  if (SYS.on) return;
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: { width: 2, height: 2, frameRate: 1 }, audio: true });
    stream.getVideoTracks().forEach((t) => t.stop());
    if (!stream.getAudioTracks().length) throw Object.assign(new Error('система не отдала звук'), { name: 'NoAudio' });
    const ctx = new AudioContext();
    const an = ctx.createAnalyser();
    an.fftSize = 2048; an.smoothingTimeConstant = 0.6;
    ctx.createMediaStreamSource(stream).connect(an);
    // 24 полосы по логарифмической шкале 40 Гц … 14 кГц
    const nyq = ctx.sampleRate / 2, bins = an.frequencyBinCount;
    SYS.edges = Array.from({ length: BANDS + 1 }, (_, i) => Math.min(bins - 1, Math.max(1, Math.round((40 * Math.pow(14000 / 40, i / BANDS)) / nyq * bins))));
    Object.assign(SYS, { on: true, stream, ctx, an, data: new Uint8Array(bins) });
    stream.getAudioTracks()[0].addEventListener('ended', () => { stopSys(); });
    if (!silent) toast('Рамка слушает звук системы');
    updateHint();
  } catch (e) {
    stopSys();
    console.warn('Aura: звук системы недоступен', e);
    // при запуске не сдаёмся и не выключаем настройку — повторим при первом клике/клавише
    if (silent) {
      if (!SYS.waiting) {
        SYS.waiting = true;
        const retry = () => { SYS.waiting = false; removeEventListener('pointerdown', retry, true); removeEventListener('keydown', retry, true); if (CFG.sysAudio) setSysAudio(true); };
        addEventListener('pointerdown', retry, true); addEventListener('keydown', retry, true);
      }
      return;
    }
    if (CFG.sysAudio) { CFG.sysAudio = false; saveCfg(); }
    const mac = window.aura && window.aura.platform === 'darwin';
    let access = 'unknown';
    try { access = window.aura && window.aura.audioAccess ? await window.aura.audioAccess() : 'unknown'; } catch {}
    const where = '<b>Системные настройки → Конфиденциальность и безопасность → Запись экрана и системного звука</b>';
    const html = !mac
      ? 'Не получилось включить звук системы: ' + esc(e.message || e.name)
      : access === 'granted'
        ? `macOS не отдала Aura звук, хотя доступ включён. Так бывает после обновления Aura: в ${where} <b>выключи и снова включи Aura</b> (в обоих списках, если она есть в двух), потом перезапусти Aura и включи «В такт звуку системы» ещё раз.<br><small style="opacity:.55">${esc(e.name)}: ${esc(e.message)}</small>`
        : `Чтобы рамка двигалась в такт любой музыке, дай Aura доступ: ${where} → включи Aura, потом перезапусти её.`;
    showNotice(html, mac ? [{ label: 'Открыть настройки', fn: () => window.aura.openPrivacy() }] : []);
    if (typeof renderSettings === 'function') renderSettings();
  }
}
function stopSys() {
  try { if (SYS.stream) SYS.stream.getTracks().forEach((t) => t.stop()); } catch {}
  try { if (SYS.ctx) SYS.ctx.close(); } catch {}
  Object.assign(SYS, { on: false, stream: null, ctx: null, an: null, data: null });
}
function readSys() {
  if (!SYS.on || !SYS.an) return;
  SYS.an.getByteFrequencyData(SYS.data);
  let sum = 0;
  for (let i = 0; i < BANDS; i++) {
    const a = SYS.edges[i], b = Math.max(a + 1, SYS.edges[i + 1]);
    let m = 0;
    for (let k = a; k < b; k++) m = Math.max(m, SYS.data[k]);
    bands[i] = m / 255; sum += m;
  }
  if (sum > 30) { S.levelsAt = performance.now(); S.levelsFrom = 'sys'; } // тишина — не считаем «живым» звуком
}

// ----- холст -----
const cv = $('#glow');
const gx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 1.5);
  W = innerWidth; H = innerHeight;
  cv.width = W * DPR; cv.height = H * DPR;
  gx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
addEventListener('resize', resize);
resize();

function bandAt(f) { // f: 0..1 → значение полосы с интерполяцией
  const x = f * (BANDS - 1), i = Math.floor(x), k = x - i;
  return smooth[i] * (1 - k) + smooth[Math.min(BANDS - 1, i + 1)] * k;
}
function edgeWave(len, scale, t, phase) {
  const N = 48, pts = [];
  for (let k = 0; k <= N; k++) {
    const u = k / N;
    const f = Math.abs(u * 2 - 1);                 // басы в центре, верха по краям
    const wob = Math.sin(t / 380 + u * 9 + phase) * 0.04 + Math.sin(t / 900 - u * 5) * 0.03;
    pts.push([u * len, Math.max(0, bandAt(f) + wob) * scale]);
  }
  return pts;
}
function drawWave(pts, mapXY, grad) {
  gx.beginPath();
  let [x0, y0] = mapXY(pts[0][0], 0); gx.moveTo(x0, y0);
  [x0, y0] = mapXY(pts[0][0], pts[0][1]); gx.lineTo(x0, y0);
  for (let i = 1; i < pts.length - 1; i++) {
    const [ax, ay] = mapXY(pts[i][0], pts[i][1]);
    const [bx, by] = mapXY((pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    gx.quadraticCurveTo(ax, ay, bx, by);
  }
  const last = pts[pts.length - 1];
  [x0, y0] = mapXY(last[0], last[1]); gx.lineTo(x0, y0);
  [x0, y0] = mapXY(last[0], 0); gx.lineTo(x0, y0);
  gx.closePath();
  gx.fillStyle = grad; gx.fill();
}
function softEdges(c, th, a) {
  const edge = (x0, y0, x1, y1, rx, ry, rw, rh) => {
    const gr = gx.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, c(a)); gr.addColorStop(1, c(0));
    gx.fillStyle = gr; gx.fillRect(rx, ry, rw, rh);
  };
  edge(0, 0, th, 0, 0, 0, th, H);
  edge(W, 0, W - th, 0, W - th, 0, th, H);
  edge(0, 0, 0, th, 0, 0, W, th);
  edge(0, H, 0, H - th, 0, H - th, W, th);
}

// ----- стили рамки -----
const STYLE = {
  wave(t, c, bass, sz) {
    softEdges(c, (10 + bass * 55) * sz, 0.22 + bass * 0.45);
    const maxB = H * 0.11 * sz, maxT = H * 0.05 * sz, maxS = W * 0.025 * sz;
    const gB = gx.createLinearGradient(0, H, 0, H - maxB); gB.addColorStop(0, c(0.95)); gB.addColorStop(0.35, c(0.45)); gB.addColorStop(1, c(0));
    drawWave(edgeWave(W, maxB, t, 0), (x, y) => [x, H - y], gB);
    const gT = gx.createLinearGradient(0, 0, 0, maxT); gT.addColorStop(0, c(0.8)); gT.addColorStop(1, c(0));
    drawWave(edgeWave(W, maxT, t, 2), (x, y) => [x, y], gT);
    const gL = gx.createLinearGradient(0, 0, maxS, 0); gL.addColorStop(0, c(0.7)); gL.addColorStop(1, c(0));
    drawWave(edgeWave(H, maxS, t, 4), (x, y) => [y, x], gL);
    const gR = gx.createLinearGradient(W, 0, W - maxS, 0); gR.addColorStop(0, c(0.7)); gR.addColorStop(1, c(0));
    drawWave(edgeWave(H, maxS, t, 6), (x, y) => [W - y, x], gR);
  },
  // ровная неоновая линия по краю экрана, толще и ярче на басах
  neon(t, c, bass, sz) {
    softEdges(c, (18 + bass * 60) * sz, 0.18 + bass * 0.4);
    const lw = (3 + bass * 10) * sz, inset = lw / 2 + 2, r = 26;
    gx.save();
    gx.shadowColor = c(0.95); gx.shadowBlur = (18 + bass * 40) * sz;
    gx.strokeStyle = c(0.55 + bass * 0.45); gx.lineWidth = lw;
    gx.beginPath();
    gx.roundRect ? gx.roundRect(inset, inset, W - inset * 2, H - inset * 2, r) : gx.rect(inset, inset, W - inset * 2, H - inset * 2);
    gx.stroke();
    gx.lineWidth = Math.max(1, lw * 0.35); gx.strokeStyle = 'rgba(255,255,255,' + (0.35 + bass * 0.5) + ')';
    gx.stroke();
    gx.restore();
  },
  // искры летят от краёв внутрь, их больше на громких частотах
  sparks(t, c, bass, sz) {
    softEdges(c, (8 + bass * 40) * sz, 0.16 + bass * 0.35);
    const n = Math.floor((bass * 6 + 0.4) * sz * 2);
    for (let k = 0; k < n && SPARKS.length < 420; k++) {
      const side = Math.floor(Math.random() * 4), u = Math.random();
      const e = bandAt(Math.abs(u * 2 - 1));
      if (Math.random() > e + 0.1) continue;
      const sp = (1.2 + e * 5) * sz;
      const [x, y, vx, vy] = side === 0 ? [u * W, H, 0, -sp] : side === 1 ? [u * W, 0, 0, sp] : side === 2 ? [0, u * H, sp, 0] : [W, u * H, -sp, 0];
      SPARKS.push({ x, y, vx: vx + (Math.random() - 0.5) * 1.2, vy: vy + (Math.random() - 0.5) * 1.2, life: 1, r: (1 + Math.random() * 2.4) * sz });
    }
    gx.save();
    for (let i = SPARKS.length - 1; i >= 0; i--) {
      const p = SPARKS[i];
      p.x += p.vx; p.y += p.vy; p.vx *= 0.985; p.vy *= 0.985; p.life -= 0.012;
      if (p.life <= 0) { SPARKS.splice(i, 1); continue; }
      gx.fillStyle = c(p.life * 0.9);
      gx.shadowColor = c(1); gx.shadowBlur = 10;
      gx.beginPath(); gx.arc(p.x, p.y, p.r * (0.6 + p.life * 0.6), 0, Math.PI * 2); gx.fill();
    }
    gx.restore();
  },
  // мощное свечение всех краёв, «дышит» на басах
  pulse(t, c, bass, sz) {
    const th = (30 + Math.pow(bass, 1.4) * 260) * sz;
    softEdges(c, th, 0.25 + bass * 0.65);
    const g = gx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, c(0)); g.addColorStop(1, c(0.12 + bass * 0.3));
    gx.fillStyle = g; gx.fillRect(0, 0, W, H);
  }
};
const SPARKS = [];

// частота экрана — меряем по интервалам кадров в первые секунды
const HZ = { samples: [], hz: 60, last: 0 };
let lastDraw = 0;
function frame(t) {
  if (HZ.samples.length < 120) {
    if (HZ.last) HZ.samples.push(t - HZ.last);
    HZ.last = t;
    if (HZ.samples.length === 120) {
      const s = [...HZ.samples].sort((a, b) => a - b), med = s[60];
      HZ.hz = [30, 48, 50, 60, 75, 90, 100, 120, 144, 165, 240].reduce((best, h) => (Math.abs(1000 / h - med) < Math.abs(1000 / best - med) ? h : best), 60);
    }
  }
  // ограничение частоты анимаций (экономия батареи)
  if (CFG.fps && t - lastDraw < 1000 / CFG.fps - 2) { requestAnimationFrame(frame); return; }
  lastDraw = t;
  readSys();
  const live = performance.now() - S.levelsAt < 1500;
  for (let i = 0; i < BANDS; i++) {
    let target;
    if (live) target = Math.pow(bands[i], 1.8) * (0.8 + i / BANDS * 0.7);
    else if (S.playing) target = 0.28 + 0.14 * Math.sin(t / 520 + i * 0.7) * Math.sin(t / 1300 + i * 0.2);
    else target = 0.12 + 0.04 * Math.sin(t / 1600 + i);
    smooth[i] += (target - smooth[i]) * (target > smooth[i] ? 0.45 : 0.1);
  }
  let bass = 0; for (let i = 0; i < 4; i++) bass += smooth[i]; bass /= 4;

  const pal = paletteRgb(CFG.colorMode);
  // палитра: рисуем рамку белой, потом перекрашиваем вращающимся градиентом
  const [r, g, b] = pal ? [255, 255, 255] : S.accent;
  const gain = CFG.frameGain;
  const c = (a) => `rgba(${r},${g},${b},${Math.min(1, a * gain)})`;
  gx.clearRect(0, 0, W, H);
  if (!document.hidden) {
    gx.globalCompositeOperation = 'lighter';
    (STYLE[CFG.frameStyle] || STYLE.wave)(t, c, bass, CFG.frameSize);
    if (pal) {
      gx.globalCompositeOperation = 'source-in';
      const grad = gx.createConicGradient(t / 6000, W / 2, H / 2);
      pal.forEach((col, i) => grad.addColorStop(i / pal.length, `rgb(${col.join(',')})`));
      grad.addColorStop(1, `rgb(${pal[0].join(',')})`);
      gx.fillStyle = grad; gx.fillRect(0, 0, W, H);
    }
    gx.globalCompositeOperation = 'source-over';
  }

  updateLyrics();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// при палитре акцент интерфейса (часы, кнопки, текст) тоже плавно перетекает
setInterval(() => {
  const pal = paletteRgb(CFG.colorMode);
  if (!pal || document.hidden) return;
  const x = (performance.now() / 6000 / (Math.PI * 2) * pal.length) % pal.length;
  const i = Math.floor(x), k = x - i, a = pal[i], b = pal[(i + 1) % pal.length];
  setAccent(a.map((v, j) => Math.round(v + (b[j] - v) * k)));
}, 200);

function cycleColor() {
  const next = COLOR_MODES[(COLOR_MODES.indexOf(CFG.colorMode) + 1) % COLOR_MODES.length];
  setCfg('colorMode', next);
  toast('Цвет: ' + colorModeName(next));
  if (typeof renderSettings === 'function') renderSettings();
}

function cycleFrameStyle() {
  const keys = Object.keys(FRAME_STYLES);
  const next = keys[(keys.indexOf(CFG.frameStyle) + 1) % keys.length];
  SPARKS.length = 0;
  setCfg('frameStyle', next);
  toast('Рамка: ' + FRAME_STYLES[next]);
  if (typeof renderSettings === 'function') renderSettings();
}
