'use strict';
// ---------- клип без чёрных полос ----------
// YouTube отдаёт кадры из середины ролика (hq1/hq2/hq3.jpg). По ним находим,
// где у клипа чёрные полосы, узнаём настоящие пропорции и увеличиваем плеер.
// По тем же кадрам оцениваем, светлый ли клип: на светлом включаем подложку под текст.
const clipAspect = new Map();
const clipBright = new Map();
async function measureClip(id) {
  const box = { l: 1e9, t: 1e9, r: -1, b: -1 };
  const scores = [];
  await Promise.all(['hq1', 'hq2', 'hq3'].map((n) => new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = 120, h = 90, c = document.createElement('canvas'); c.width = w; c.height = h;
        const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
        const d = x.getImageData(0, 0, w, h).data;
        const bright = (i) => d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 > 26;
        const rows = [], cols = new Array(w).fill(0);
        for (let y = 0; y < h; y++) {
          let n = 0;
          for (let xx = 0; xx < w; xx++) if (bright((y * w + xx) * 4)) { n++; cols[xx]++; }
          rows.push(n);
        }
        const t = rows.findIndex((n) => n > w * 0.04), b = h - 1 - [...rows].reverse().findIndex((n) => n > w * 0.04);
        const l = cols.findIndex((n) => n > h * 0.04), r = w - 1 - [...cols].reverse().findIndex((n) => n > h * 0.04);
        if (t >= 0 && l >= 0 && b - t > 12 && r - l > 12) {
          box.l = Math.min(box.l, l); box.t = Math.min(box.t, t); box.r = Math.max(box.r, r); box.b = Math.max(box.b, b);
          // яркость середины кадра — там, где часы и текст
          const x0 = l + Math.round((r - l) * 0.15), x1 = r - Math.round((r - l) * 0.15);
          const y0 = t + Math.round((b - t) * 0.08), y1 = t + Math.round((b - t) * 0.75);
          let sum = 0, light = 0, n = 0;
          for (let y = y0; y <= y1; y++) for (let xx = x0; xx <= x1; xx++) {
            const i = (y * w + xx) * 4, L = (d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722) / 255;
            sum += L; if (L > 0.68) light++; n++;
          }
          if (n) scores.push(Math.max(0, Math.min(1, (sum / n - 0.3) / 0.32 + (light / n) * 0.5)));
        }
      } catch {}
      res();
    };
    img.onerror = res;
    img.src = '/api/art?url=' + encodeURIComponent(`https://i.ytimg.com/vi/${id}/${n}.jpg`);
  })));
  // берём среднее между средним и самым светлым кадром — клипы с яркими сценами тоже ловим
  const bright = scores.length ? (scores.reduce((x, y) => x + y, 0) / scores.length + Math.max(...scores)) / 2 : 0;
  if (box.r < 0) return { a: 16 / 9, bright };
  const a = (box.r - box.l + 1) / (box.b - box.t + 1);
  return { a: a > 1.68 && a < 1.88 ? 16 / 9 : a, bright };
}
// уровень подложки под текстом: 0 — нет, 1 — максимум
function updateBacking() {
  const b = CFG.lyricBacking === 'on' ? 1 : CFG.lyricBacking === 'off' ? 0 : (clipBright.get(curVid()) || 0);
  document.documentElement.style.setProperty('--backing', b.toFixed(2));
}
async function fitClip(id) {
  if (id && !clipAspect.has(id)) {
    clipAspect.set(id, 16 / 9);
    const m = await measureClip(id).catch(() => ({ a: 16 / 9, bright: 0 }));
    clipAspect.set(id, m.a); clipBright.set(id, m.bright);
    if (id !== curVid()) return;
  }
  updateBacking();
  const a = clipAspect.get(curVid()) || 16 / 9;
  let s = 1.18;
  if (CFG.clipFill && Math.abs(a - 16 / 9) > 0.05) {
    const vw = innerWidth, vh = innerHeight;
    const iw = Math.max(vw, vh * 16 / 9), ih = iw * 9 / 16;
    const [cw, ch] = a >= 16 / 9 ? [iw, iw / a] : [ih * a, ih];
    s = Math.min(3, Math.max(1.18, Math.max(vw / cw, vh / ch) * 1.03));
  }
  $('#ytwrap').style.setProperty('--clip-scale', s.toFixed(3));
}
addEventListener('resize', () => fitClip());

// ---------- панели ----------
const PANELS = ['settings', 'stats', 'clips'];
const anyPanelOpen = () => PANELS.some((p) => !$('#' + p).classList.contains('hidden'));
function closePanels() {
  let closed = false;
  for (const p of PANELS) if (!$('#' + p).classList.contains('hidden')) { $('#' + p).classList.add('hidden'); closed = true; }
  document.body.classList.remove('sidepanel');
  return closed;
}
function openPanel(name) {
  const el = $('#' + name);
  const wasOpen = !el.classList.contains('hidden');
  closePanels();
  if (wasOpen) return;
  if (searchOpen()) openSearch(false);
  toggleMenu(false);
  if (name === 'settings') renderSettings();
  if (name === 'stats') renderStats();
  if (name === 'clips') renderClips();
  el.classList.remove('hidden');
  document.body.classList.add('mouse');
  document.body.classList.toggle('sidepanel', name === 'settings');
}
for (const p of PANELS) $('#' + p).addEventListener('click', (e) => e.stopPropagation());
addEventListener('click', () => closePanels());

// ---------- выбор клипа картинками ----------
function renderClips() {
  const ids = S.videoIds;
  $('#clipgrid').innerHTML = ids.length
    ? ids.map((id, i) => `<div class="clip${i === S.videoIdx ? ' cur' : ''}" data-i="${i}">
        <img src="https://i.ytimg.com/vi/${esc(id)}/mqdefault.jpg" alt="" loading="lazy">
        <span class="num">${i + 1}</span><button class="ban" title="Больше не показывать этот клип">✕</button></div>`).join('')
    : `<div class="empty">${S.track ? 'Для этой песни не нашлось клипа, который можно встроить.' : 'Сейчас ничего не играет.'}</div>`;
}
$('#clipgrid').onclick = (e) => {
  const el = e.target.closest('.clip');
  if (!el) return;
  const i = Number(el.dataset.i), id = S.videoIds[i];
  if (e.target.classList.contains('ban')) {
    fetch(`/api/video/bad?id=${encodeURIComponent(id)}&code=1`).catch(() => {});
    S.videoIds.splice(i, 1);
    const wasCur = i === S.videoIdx;
    if (i < S.videoIdx) S.videoIdx--;
    if (S.videoIdx >= S.videoIds.length) S.videoIdx = 0;
    if (wasCur) { if (S.videoIds.length) playCandidate(); else hideVideo(); }
    toast('Этот клип больше не покажу');
  } else {
    S.videoIdx = i;
    localStorage.setItem('vid:' + S.key, String(i));
    playCandidate();
  }
  renderClips();
};

// ---------- мини-режим ----------
function openMini() {
  if (!window.aura || !window.aura.mini) return;
  closePanels();
  window.aura.mini(true);
}
if (window.aura && window.aura.onMiniState) window.aura.onMiniState((on) => $('#bMini').classList.toggle('offbtn', on));

// ---------- таймер сна ----------
const SLEEP_STEPS = [0, 15, 30, 60, 'track'];
S.sleep = { step: 0, until: 0, key: '' };
function setSleep(step) {
  const v = SLEEP_STEPS[step];
  S.sleep = { step, until: typeof v === 'number' && v ? Date.now() + v * 60000 : 0, key: v === 'track' ? S.key : '' };
  toast(!v ? 'Таймер сна выключен' : v === 'track' ? 'Остановлю музыку после этого трека' : `Остановлю музыку через ${v} мин`);
  updateSleep();
  if (!$('#settings').classList.contains('hidden')) renderSettings();
}
function cycleSleep() { setSleep((S.sleep.step + 1) % SLEEP_STEPS.length); }
function sleepStop() {
  if (S.playing) { cmd('pause'); S.pos = curPos(); S.posAt = performance.now(); S.playing = false; $('#play').innerHTML = ICON.play; }
  S.sleep = { step: 0, until: 0, key: '' };
  toast('Таймер сна: музыка остановлена. Спокойной ночи');
  updateSleep();
}
function updateSleep() {
  const el = $('#sleepind');
  const v = SLEEP_STEPS[S.sleep.step];
  if (!v) { el.classList.add('hidden'); return; }
  if (v === 'track') {
    if (S.key && S.sleep.key && S.key !== S.sleep.key) { sleepStop(); return; }
    if (!S.sleep.key && S.key) S.sleep.key = S.key;
    el.textContent = '☾ после трека';
  } else {
    const left = Math.max(0, S.sleep.until - Date.now());
    if (!left) { sleepStop(); return; }
    el.textContent = `☾ ${fmt(left / 1000)}`;
  }
  el.classList.remove('hidden');
}
setInterval(updateSleep, 1000);
$('#sleepind').onclick = (e) => { e.stopPropagation(); setSleep(0); };

// ---------- карточка «сейчас играет» ----------
function loadImg(src) {
  return new Promise((res) => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}
function wrapText(x, text, maxW) {
  const words = text.split(/\s+/), lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}
async function saveCard() {
  if (!S.track) { toast('Сначала включи музыку'); return; }
  toast('Рисую карточку…');
  await document.fonts.ready;
  const Wc = 1080, Hc = 1920;
  const c = document.createElement('canvas'); c.width = Wc; c.height = Hc;
  const x = c.getContext('2d');
  const [r, g, b] = S.accent;
  const acc = (a) => `rgba(${r},${g},${b},${a})`;
  const art = await loadImg(S.track.artwork ? artSrc(S.track.artwork) : '');
  x.fillStyle = '#0b0b10'; x.fillRect(0, 0, Wc, Hc);
  if (art) {
    x.save(); x.filter = 'blur(70px) saturate(1.5) brightness(.5)';
    const sc = Math.max(Wc / art.width, Hc / art.height) * 1.2;
    x.drawImage(art, (Wc - art.width * sc) / 2, (Hc - art.height * sc) / 2, art.width * sc, art.height * sc);
    x.restore();
  }
  const vg = x.createLinearGradient(0, 0, 0, Hc); vg.addColorStop(0, 'rgba(0,0,0,.25)'); vg.addColorStop(0.55, 'rgba(0,0,0,.1)'); vg.addColorStop(1, 'rgba(0,0,0,.7)');
  x.fillStyle = vg; x.fillRect(0, 0, Wc, Hc);
  // светящаяся рамка
  x.save(); x.shadowColor = acc(1); x.shadowBlur = 60; x.strokeStyle = acc(0.9); x.lineWidth = 10;
  x.beginPath(); x.roundRect(30, 30, Wc - 60, Hc - 60, 60); x.stroke(); x.restore();
  // обложка
  const S0 = 720, ax = (Wc - S0) / 2, ay = 300;
  x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 60; x.shadowOffsetY = 20;
  x.beginPath(); x.roundRect(ax, ay, S0, S0, 44); x.fillStyle = '#222'; x.fill(); x.restore();
  if (art) { x.save(); x.beginPath(); x.roundRect(ax, ay, S0, S0, 44); x.clip(); x.drawImage(art, ax, ay, S0, S0); x.restore(); }
  // текст
  x.textAlign = 'center'; x.fillStyle = '#fff';
  x.font = '800 66px Inter, system-ui, sans-serif';
  let y = ay + S0 + 120;
  for (const l of wrapText(x, S.track.title, Wc - 160).slice(0, 2)) { x.fillText(l, Wc / 2, y); y += 78; }
  x.font = '500 42px Inter, system-ui, sans-serif'; x.fillStyle = 'rgba(255,255,255,.72)';
  x.fillText(S.track.artist || '', Wc / 2, y); y += 110;
  const L = S.lt && S.lt.lines, li = S.lyricIdx;
  const line = L && li >= 0 && L[li] ? L[li].text : '';
  if (line) {
    x.font = '800 58px Inter, system-ui, sans-serif'; x.fillStyle = '#fff';
    x.save(); x.shadowColor = acc(0.9); x.shadowBlur = 40;
    for (const l of wrapText(x, `«${line.toLowerCase()}»`, Wc - 180).slice(0, 3)) { x.fillText(l, Wc / 2, y); y += 70; }
    x.restore();
  }
  x.font = '600 30px Inter, system-ui, sans-serif'; x.fillStyle = acc(0.95);
  x.fillText(`AURA · ${new Date().toLocaleDateString()}`, Wc / 2, Hc - 110);
  const url = c.toDataURL('image/png');
  if (window.aura && window.aura.savePng) {
    const file = await window.aura.savePng(url, `${S.track.artist} - ${S.track.title}`);
    toast(file ? 'Карточка сохранена в «Изображения/Aura»' : 'Не удалось сохранить карточку');
  } else {
    const a = document.createElement('a'); a.href = url; a.download = 'aura.png'; a.click();
  }
}

// ---------- статистика ----------
const STATS_KEY = 'aura:stats';
const STATS = store.get(STATS_KEY, { days: {} });
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let statKey = '', statSec = 0, statDirty = 0;
setInterval(() => {
  if (!S.playing || !S.track) return;
  if (statKey !== S.key) { statKey = S.key; statSec = 0; }
  const day = (STATS.days[today()] ||= { sec: 0, tracks: {} });
  const t = (day.tracks[S.key] ||= { sec: 0, plays: 0, title: S.track.title, artist: S.track.artist || '', artwork: '' });
  if (S.track.artwork && S.track.artwork.length < 2000) t.artwork = S.track.artwork;
  day.sec++; t.sec++; statSec++;
  if (statSec === 30) t.plays++; // прослушиванием считаем 30+ секунд
  if (++statDirty >= 15) saveStats();
}, 1000);
function saveStats() {
  statDirty = 0;
  const keys = Object.keys(STATS.days).sort();
  while (keys.length > 200) delete STATS.days[keys.shift()];
  store.set(STATS_KEY, STATS);
}
addEventListener('beforeunload', saveStats);

let statRange = 7;
function renderStats() {
  const now = new Date();
  const from = statRange ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - statRange + 1) : new Date(0);
  const tracks = {}, artists = {};
  let sec = 0, plays = 0;
  for (const [d, day] of Object.entries(STATS.days)) {
    if (new Date(d + 'T00:00:00') < from) continue;
    sec += day.sec;
    for (const [k, t] of Object.entries(day.tracks)) {
      const a = (tracks[k] ||= { ...t, sec: 0, plays: 0 });
      a.sec += t.sec; a.plays += t.plays; if (t.artwork) a.artwork = t.artwork;
      plays += t.plays;
      const an = (t.artist || '—').split(/,|&| feat\.? | ft\.? /i)[0].trim() || '—';
      artists[an] = (artists[an] || 0) + t.sec;
    }
  }
  const topT = Object.values(tracks).sort((a, b) => b.sec - a.sec).slice(0, 8);
  const topA = Object.entries(artists).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxA = topA.length ? topA[0][1] : 1;
  const hrs = sec / 3600;
  const dur = hrs >= 1 ? `${hrs.toFixed(1).replace('.', ',')} ч` : `${Math.round(sec / 60)} мин`;
  const mins = (s) => (s >= 3600 ? `${(s / 3600).toFixed(1).replace('.', ',')} ч` : `${Math.max(1, Math.round(s / 60))} мин`);
  $('#statbody').innerHTML = `
    <div class="tabs">${[[7, 'Неделя'], [30, 'Месяц'], [0, 'Всё время']].map(([v, n]) => `<button data-r="${v}" class="${statRange === v ? 'sel' : ''}">${n}</button>`).join('')}</div>
    <div class="nums"><div><b>${dur}</b><span>музыки</span></div><div><b>${plays}</b><span>прослушиваний</span></div><div><b>${Object.keys(artists).length}</b><span>исполнителей</span></div></div>
    ${!sec ? '<div class="empty">Пока пусто — статистика копится, пока играет музыка.</div>' : `
    <div class="sh">Топ исполнителей</div>
    ${topA.map(([n, s], i) => `<div class="arow"><span class="rk">${i + 1}</span><span class="an">${esc(n)}</span><span class="bar"><i style="width:${(s / maxA) * 100}%"></i></span><span class="am">${mins(s)}</span></div>`).join('')}
    <div class="sh">Топ треков</div>
    <div class="tgrid">${topT.map((t) => `<div class="trow">${t.artwork ? `<img src="${esc(artSrc(t.artwork))}" alt="">` : '<div class="ph"></div>'}<div class="tt"><div class="n">${esc(t.title)}</div><div class="a">${esc(t.artist)} · ${t.plays} раз · ${mins(t.sec)}</div></div></div>`).join('')}</div>`}`;
}
$('#statbody').onclick = (e) => { const b = e.target.closest('[data-r]'); if (b) { statRange = Number(b.dataset.r); renderStats(); } };

// YouTube выбирает качество при загрузке ролика — перезагружаем клип с той же секунды
function reloadClipForQuality() {
  const id = curVid();
  if (!S.player || !id || !S.player.loadVideoById) return;
  let t = 0;
  try { t = S.player.getCurrentTime() || 0; } catch {}
  setTimeout(() => { try { S.player.loadVideoById({ videoId: id, startSeconds: t + 0.4 }); S.player.mute(); } catch {} }, 150);
}
// ---------- окно настроек ----------
const QNAMES = { tiny: '144p', small: '240p', medium: '360p', large: '480p', hd720: '720p', hd1080: '1080p', hd1440: '1440p', hd2160: '4K', highres: '8K' };
function qualityNow() {
  let q = '';
  try { q = S.player && S.player.getPlaybackQuality ? S.player.getPlaybackQuality() : ''; } catch {}
  return q && QNAMES[q] ? `сейчас ${QNAMES[q]}` : 'YouTube подбирает качество по размеру плеера';
}
let displays = [];
async function loadDisplays() { try { displays = window.aura && window.aura.displays ? await window.aura.displays() : []; } catch { displays = []; } }
let appInfo = { packaged: false };
const tgl = (k, label, note) => `<label class="row tg"><span>${label}${note ? `<small>${note}</small>` : ''}</span><input type="checkbox" data-k="${k}" ${CFG[k] ? 'checked' : ''}><i></i></label>`;
const rng = (k, label, min, max, step) => `<label class="row rg"><span>${label}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${CFG[k]}"></label>`;
function renderSettings() {
  const mac = window.aura && window.aura.platform === 'darwin';
  const swatch = (m) => {
    const bg = m === 'cover' ? `conic-gradient(from 0deg, rgb(${(S.coverAccent || [255, 70, 160]).join(',')}), #222, rgb(${(S.coverAccent || [255, 70, 160]).join(',')}))`
      : m === 'custom' ? CFG.customColor : `linear-gradient(135deg, ${PALETTES[m].c.join(', ')})`;
    return `<button class="sw${CFG.colorMode === m ? ' sel' : ''}" data-color="${m}" title="${esc(colorModeName(m))}" style="background:${bg}">${m === 'cover' ? '<span>A</span>' : ''}</button>`;
  };
  const sleepV = SLEEP_STEPS[S.sleep.step];
  $('#setbody').innerHTML = `
    <div class="sh">Рамка</div>
    <div class="chips">${Object.entries(FRAME_STYLES).map(([k, n]) => `<button data-style="${k}" class="${CFG.frameStyle === k ? 'sel' : ''}">${n}</button>`).join('')}</div>
    <div class="row"><span>Цвет: <b>${esc(colorModeName(CFG.colorMode))}</b></span></div>
    <div class="swatches">${COLOR_MODES.map(swatch).join('')}<label class="pick" title="Выбрать свой цвет"><input type="color" id="cpick" value="${CFG.customColor}">＋</label></div>
    ${rng('frameGain', 'Яркость', 0.3, 2, 0.05)}
    ${rng('frameSize', 'Толщина', 0.5, 2, 0.05)}
    ${tgl('sysAudio', 'В такт звуку системы', mac ? 'для приложения Spotify и любых плееров; macOS попросит доступ к записи экрана и звука' : 'для любых плееров')}
    <div class="sh">Текст песни</div>
    ${tgl('karaoke', 'Караоке: подсветка по словам')}
    <div class="row"><span>Подложка под текстом<small>мягкое матовое размытие за текстом и часами на светлых клипах</small></span></div>
    <div class="chips">${[['auto', 'Авто'], ['on', 'Всегда'], ['off', 'Выкл']].map(([v, n]) => `<button data-backing="${v}" class="${CFG.lyricBacking === v ? 'sel' : ''}">${n}</button>`).join('')}</div>
    ${rng('lyricScale', 'Размер текста', 0.7, 1.5, 0.05)}
    <div class="note">Текст спешит или отстаёт — клавиши <kbd>[</kbd> и <kbd>]</kbd>.</div>
    <div class="sh">Интерфейс</div>
    ${tgl('uiAuto', 'Одинаковый размер на любом экране', DISP.h ? `экран ${DISP.w}×${DISP.h}, масштаб системы ${Math.round(DISP.sf * 100)}% — Aura подстроится сама` : 'подстраивается под разрешение и масштаб системы')}
    <label class="row rg"><span>Масштаб интерфейса <b id="uiPct">${Math.round(CFG.uiScale * 100)}%</b></span><input type="range" data-k="uiScale" min="0.7" max="1.5" step="0.05" value="${CFG.uiScale}"></label>
    <div class="note">Быстро: <kbd>${mac ? '⌘' : 'Ctrl'} +</kbd> <kbd>${mac ? '⌘' : 'Ctrl'} −</kbd> <kbd>${mac ? '⌘' : 'Ctrl'} 0</kbd> (сброс)</div>
    <div class="sh">Видео</div>
    <div class="row"><span>Качество клипа<small>${esc(qualityNow())}</small></span></div>
    <div class="chips">${[['auto', 'Авто'], ['max', 'Максимум'], ['eco', 'Экономия']].map(([v, n]) => `<button data-quality="${v}" class="${CFG.videoQuality === v ? 'sel' : ''}">${n}</button>`).join('')}</div>
    ${rng('sharpness', 'Чёткость', 0, 1, 0.05)}
    ${tgl('hardSharpen', 'Сильная резкость', 'настоящий фильтр резкости — заметно нагружает процессор и батарею')}
    <div class="row"><span>Частота анимаций<small>рамка, текст, карусель · экран: ${HZ.hz} Гц${HZ.hz <= 60 ? ' (у этого экрана максимум 60 FPS)' : ''}</small></span></div>
    <div class="chips">${[[0, `Как у экрана (${HZ.hz})`], [60, '60'], [30, '30 — экономия']].map(([v, n]) => `<button data-fps="${v}" class="${Number(CFG.fps) === v ? 'sel' : ''}">${n}</button>`).join('')}</div>
    <div class="sh">Клип и часы</div>
    ${tgl('clipFill', 'Убирать чёрные полосы у клипов')}
    ${tgl('clock24', '24-часовой формат')}
    <div class="sh">Экран и запуск</div>
    <label class="row"><span>Экран</span><select data-k="display">${(displays.length ? displays : [{ id: '', label: 'Основной', primary: true }]).map((d) => `<option value="${d.id}" ${(CFG.display == null ? d.primary : Number(CFG.display) === d.id) ? 'selected' : ''}>${esc(d.label)}${d.primary ? ' (основной)' : ''}</option>`).join('')}</select></label>
    ${tgl('screensaver', 'Заставка', 'Aura сама откроется, если компьютер простаивает, а музыка играет')}
    <label class="row"><span>Через</span><select data-k="idleMin">${[1, 2, 3, 5, 10, 15].map((m) => `<option value="${m}" ${CFG.idleMin === m ? 'selected' : ''}>${m} мин</option>`).join('')}</select></label>
    ${tgl('autostart', 'Запускать при входе в систему', appInfo.packaged ? '' : 'работает в собранном приложении (Aura.app / установщик)')}
    ${tgl('shortcuts', 'Глобальные клавиши', (mac ? '⌃⌥' : 'Ctrl+Alt+') + 'Пробел — пауза, ' + (mac ? '⌃⌥' : 'Ctrl+Alt+') + '← → — треки')}
    <div class="sh">Таймер сна</div>
    <div class="chips">${SLEEP_STEPS.map((v, i) => `<button data-sleep="${i}" class="${S.sleep.step === i ? 'sel' : ''}">${!v ? 'Выкл' : v === 'track' ? 'После трека' : v + ' мин'}</button>`).join('')}</div>
    <div class="sh">Версия</div>
    <div class="row"><span>Aura ${esc(appInfo.version || '')}<small>${appInfo.update ? `доступна версия ${esc(appInfo.update.version)}` : 'новые версии — на GitHub'}</small></span>
      <span class="chips"><button data-act="update">${appInfo.update ? 'Скачать' : 'Проверить'}</button></span></div>
    <div class="sh">Ещё</div>
    <div class="chips"><button data-act="stats">Статистика</button><button data-act="mini">Мини-режим</button><button data-act="card">Карточка для сторис</button><button data-act="clips">Выбрать клип</button></div>`;
  if (sleepV === undefined) S.sleep.step = 0;
}
$('#setbody').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.style) { SPARKS.length = 0; setCfg('frameStyle', b.dataset.style); }
  else if (b.dataset.color) setCfg('colorMode', b.dataset.color);
  else if (b.dataset.backing) setCfg('lyricBacking', b.dataset.backing);
  else if (b.dataset.quality) { setCfg('videoQuality', b.dataset.quality); reloadClipForQuality(); setTimeout(renderSettings, 5000); }
  else if (b.dataset.fps) setCfg('fps', Number(b.dataset.fps));
  else if (b.dataset.sleep) setSleep(Number(b.dataset.sleep));
  else if (b.dataset.act === 'stats') { openPanel('stats'); return; }
  else if (b.dataset.act === 'mini') { openMini(); return; }
  else if (b.dataset.act === 'card') { closePanels(); saveCard(); return; }
  else if (b.dataset.act === 'clips') { openPanel('clips'); return; }
  else if (b.dataset.act === 'update') { checkForUpdates(true); return; }
  renderSettings();
});
$('#setbody').addEventListener('input', (e) => {
  const el = e.target;
  if (el.id === 'cpick') { CFG.customColor = el.value; setCfg('colorMode', 'custom'); return; }
  const k = el.dataset.k;
  if (!k) return;
  if (el.type === 'checkbox') setCfg(k, el.checked);
  else if (k === 'uiScale') { $('#uiPct').textContent = Math.round(el.value * 100) + '%'; }
  else if (el.type === 'range') setCfg(k, Number(el.value));
  else if (k === 'display') setCfg(k, el.value === '' ? null : Number(el.value));
  else if (k === 'idleMin') setCfg(k, Number(el.value));
});
$('#setbody').addEventListener('change', (e) => {
  if (e.target.dataset && e.target.dataset.k === 'uiScale') { setCfg('uiScale', Number(e.target.value)); renderSettings(); return; }
  if (e.target.id === 'cpick' || e.target.type === 'checkbox') renderSettings();
});

// ---------- уведомление с кнопками ----------
function showNotice(html, buttons = []) {
  const n = $('#notice');
  n.innerHTML = `<div>${html}</div><div class="nb">${buttons.map((b, i) => `<button data-i="${i}">${esc(b.label)}</button>`).join('')}<button data-i="x">Закрыть</button></div>`;
  n.classList.remove('hidden');
  n.onclick = (e) => {
    e.stopPropagation();
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.i !== 'x' && buttons[b.dataset.i]) buttons[b.dataset.i].fn();
    n.classList.add('hidden');
  };
}

// ---------- обновления ----------
function showUpdate(u) {
  if (!u) return;
  appInfo.update = u;
  const seen = store.get('aura:update-seen', '');
  if (!u.manual && seen === u.version) return; // уже показывали эту версию
  store.set('aura:update-seen', u.version);
  const notes = u.notes ? `<br><small style="opacity:.6;white-space:pre-line">${esc(u.notes.slice(0, 300))}</small>` : '';
  showNotice(`<b>Вышла Aura ${esc(u.version)}</b> — у тебя ${esc(appInfo.version || '')}. Скачай новую версию и поставь поверх старой: настройки и история сохранятся.${notes}`,
    [{ label: 'Скачать', fn: () => window.aura.openRelease(u.url) }]);
}
async function checkForUpdates(manual) {
  if (!window.aura || !window.aura.checkUpdate) return;
  const r = await window.aura.checkUpdate();
  if (r && r.update) { showUpdate({ ...r.update, manual: true }); }
  else if (manual) toast(r && r.ok ? `У тебя последняя версия (${r.current})` : 'Не получилось проверить — нет интернета?');
  if (!$('#settings').classList.contains('hidden')) renderSettings();
}
if (window.aura && window.aura.onUpdate) window.aura.onUpdate((u) => showUpdate(u));

// ---------- запуск ----------
(async () => {
  $('#player').classList.add('idle');
  applyCfg();
  renderSrc();
  renderLists();
  connect();
  updateHint();
  sendMainSettings();
  await loadDisplayInfo();
  applyZoom();
  await loadDisplays();
  try { if (window.aura && window.aura.info) appInfo = await window.aura.info(); } catch {}
  if (CFG.sysAudio) setSysAudio(true, true);
})();
