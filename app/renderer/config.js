'use strict';
// Настройки Aura: хранятся в браузерном хранилище окна, часть уходит в main
// (экран, заставка, автозапуск, глобальные клавиши).
const CFG_KEY = 'aura:cfg';
const CFG_DEFAULTS = {
  clock24: true,
  frameStyle: 'wave',      // wave | neon | sparks | pulse
  frameGain: 1,            // яркость рамки 0.3…2
  frameSize: 1,            // толщина рамки 0.5…2
  colorMode: 'cover',      // cover | custom
  customColor: '#ff46a0',
  lyricScale: 1,           // размер текста 0.7…1.5
  karaoke: true,           // подсветка по словам
  lyricBacking: 'auto',    // подложка под текстом: auto | on | off
  sysAudio: false,         // рамка от звука системы
  clipFill: true,          // убирать чёрные полосы у клипов
  videoQuality: 'auto',    // auto | max | eco
  sharpness: 0,            // чёткость клипа 0…1 (контраст/цвет, на видеокарте)
  hardSharpen: false,      // сильная резкость (матрица 3×3, нагружает процессор)
  fps: 0,                  // частота анимаций: 0 — как у экрана, 60, 30
  uiAuto: true,            // одинаковый размер интерфейса на любом экране
  uiScale: 1,              // масштаб интерфейса 0.7…1.5 (поверх авто)
  display: null,           // id экрана
  screensaver: false,
  idleMin: 3,
  autostart: false,
  shortcuts: true
};
const FRAME_STYLES = { wave: 'Волна', neon: 'Неон', sparks: 'Искры', pulse: 'Пульс' };
// Цвета подсветки: из обложки, свой, или палитра, которая перетекает по рамке
const PALETTES = {
  rainbow: { name: 'Радуга', c: ['#ff3b3b', '#ffb800', '#3bff6f', '#00d5ff', '#7a5cff', '#ff3bd4'] },
  sunset: { name: 'Закат', c: ['#ff2e63', '#ff8a00', '#ffd23f'] },
  cyber: { name: 'Киберпанк', c: ['#00f0ff', '#ff00e6'] },
  vapor: { name: 'Вейпорвейв', c: ['#ff71ce', '#01cdfe', '#05ffa1', '#b967ff'] },
  aurora: { name: 'Аврора', c: ['#00ffa3', '#00b3ff', '#a64dff'] },
  lava: { name: 'Лава', c: ['#ff1e00', '#ff6a00', '#ffb300'] },
  ocean: { name: 'Океан', c: ['#0047ff', '#00c2ff', '#00ffd5'] },
  acid: { name: 'Кислота', c: ['#b6ff00', '#00ff6a', '#fff200'] },
  sakura: { name: 'Сакура', c: ['#ff7eb3', '#ffc4e1', '#c58bff'] },
  ice: { name: 'Лёд', c: ['#ffffff', '#9be7ff', '#5ab8ff'] },
  gold: { name: 'Золото', c: ['#ffd700', '#fff1a8', '#ff9f1c'] },
  blood: { name: 'Кровь', c: ['#ff0033', '#ff4d6d', '#8a0020'] }
};
const COLOR_MODES = ['cover', ...Object.keys(PALETTES), 'custom'];
const colorModeName = (m) => (m === 'cover' ? 'Из обложки' : m === 'custom' ? 'Свой цвет' : (PALETTES[m] || {}).name || m);
const paletteRgb = (m) => (PALETTES[m] ? PALETTES[m].c.map(hexToRgb) : null);

const CFG = (() => {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(CFG_KEY) || '{}') || {}; } catch {}
  return { ...CFG_DEFAULTS, ...saved };
})();

function saveCfg() {
  try { localStorage.setItem(CFG_KEY, JSON.stringify(CFG)); } catch {}
}
function sendMainSettings() {
  if (!window.aura || !window.aura.settings) return;
  window.aura.settings({
    display: CFG.display, screensaver: CFG.screensaver, idleMin: CFG.idleMin,
    autostart: CFG.autostart, shortcuts: CFG.shortcuts
  });
}
function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return [255, 70, 160];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
// вызывается после любого изменения
function applyCfg() {
  const root = document.documentElement.style;
  root.setProperty('--lyric-scale', String(CFG.lyricScale));
  document.body.classList.toggle('nokaraoke', !CFG.karaoke);
  if (typeof setAccent === 'function') {
    const pal = paletteRgb(CFG.colorMode);
    setAccent(pal ? pal[0] : CFG.colorMode === 'custom' ? hexToRgb(CFG.customColor) : (S.coverAccent || [255, 70, 160]));
  }
  if (typeof tickClock === 'function') tickClock();
  if (typeof fitClip === 'function') fitClip();
  if (typeof updateBacking === 'function') updateBacking();
  applyVideoCfg();
  applyZoom();
}
function setCfg(k, v) {
  CFG[k] = v;
  saveCfg();
  applyCfg();
  if (['display', 'screensaver', 'idleMin', 'autostart', 'shortcuts'].includes(k)) sendMainSettings();
  if (k === 'sysAudio' && typeof setSysAudio === 'function') setSysAudio(v);
}

// ---------- видео: качество и чёткость ----------
function applyVideoCfg() {
  const k = CFG.videoQuality === 'max' ? 2 : CFG.videoQuality === 'eco' ? 0.4 : 1;
  document.documentElement.style.setProperty('--yt-k', String(k));
  const v = Math.max(0, Math.min(1, Number(CFG.sharpness) || 0));
  document.documentElement.style.setProperty('--clar-c', (1 + v * 0.14).toFixed(3));
  document.documentElement.style.setProperty('--clar-s', (1 + v * 0.18).toFixed(3));
  document.body.classList.toggle('clarity', v > 0.01 && !CFG.hardSharpen);
  document.body.classList.toggle('sharp', !!CFG.hardSharpen);
  const a = CFG.hardSharpen ? 0.25 + v * 0.35 : 0;
  const km = document.getElementById('sharpk');
  if (km) km.setAttribute('kernelMatrix', `0 ${-a} 0 ${-a} ${1 + 4 * a} ${-a} 0 ${-a} 0`);
  try {
    if (typeof S !== 'undefined' && S.player && S.player.setPlaybackQuality) {
      S.player.setPlaybackQuality(CFG.videoQuality === 'max' ? 'highres' : CFG.videoQuality === 'eco' ? 'medium' : 'default');
    }
  } catch {}
}

// ---------- масштаб интерфейса ----------
// Часы, текст и клип считаются от размера экрана (vh/vw) и так одинаковы везде.
// Плеер, панели, кнопки — в пикселях, и на экране с масштабом системы 150% они
// выглядят крупнее, чем при 100%. В режиме «Авто» подгоняем масштаб страницы под
// высоту экрана: при любом разрешении и масштабе системы интерфейс занимает ту же
// долю экрана. Эталон — 950 точек по высоте (MacBook Air 13–15").
const UI_REF_H = 950;
let DISP = { w: 0, h: 0, sf: 1 };
async function loadDisplayInfo() {
  try { if (window.aura && window.aura.displayInfo) DISP = await window.aura.displayInfo(); } catch {}
}
function uiZoom() {
  const auto = CFG.uiAuto && DISP.h ? Math.min(2.5, Math.max(0.6, DISP.h / UI_REF_H)) : 1;
  return auto * (Number(CFG.uiScale) || 1);
}
function applyZoom() {
  if (window.aura && window.aura.setZoom) window.aura.setZoom(uiZoom());
}
function stepUiScale(d) {
  const v = d === 0 ? 1 : Math.round(Math.min(1.5, Math.max(0.7, (Number(CFG.uiScale) || 1) + d)) * 100) / 100;
  setCfg('uiScale', v);
  if (typeof toast === 'function') toast(`Масштаб интерфейса: ${Math.round(v * 100)}%`);
  if (typeof renderSettings === 'function' && !document.getElementById('settings').classList.contains('hidden')) renderSettings();
}
if (window.aura && window.aura.onDisplayChanged) window.aura.onDisplayChanged(async () => { await loadDisplayInfo(); applyZoom(); });
