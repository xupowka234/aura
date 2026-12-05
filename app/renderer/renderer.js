'use strict';
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICON = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l10.6-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><rect x="5" y="5" width="2.5" height="14" rx="1"/><path d="M19 6.2v11.6a1 1 0 0 1-1.5.86L9 13.1a1.3 1.3 0 0 1 0-2.2l8.5-5.56A1 1 0 0 1 19 6.2z"/></svg>',
  next: '<svg viewBox="0 0 24 24"><rect x="16.5" y="5" width="2.5" height="14" rx="1"/><path d="M5 6.2v11.6a1 1 0 0 0 1.5.86L15 13.1a1.3 1.3 0 0 0 0-2.2L6.5 5.34A1 1 0 0 0 5 6.2z"/></svg>',
  lyrics: '<svg viewBox="0 0 24 24"><path d="M4 6h16v2H4zm0 5h11v2H4zm0 5h14v2H4z"/></svg>',
  video: '<svg viewBox="0 0 24 24"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h8A2.5 2.5 0 0 1 17 6.5v1.8l3.4-2.2a1 1 0 0 1 1.6.8v10.2a1 1 0 0 1-1.6.8L17 15.7v1.8a2.5 2.5 0 0 1-2.5 2.5h-8A2.5 2.5 0 0 1 4 17.5z"/></svg>',
  mini: '<svg viewBox="0 0 24 24"><path d="M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm0 2v10h16V7zm8 5h7v4h-7z"/></svg>',
  search: '<svg viewBox="0 0 24 24"><path d="M10.5 3a7.5 7.5 0 0 1 5.96 12.05l4.25 4.24-1.42 1.42-4.24-4.25A7.5 7.5 0 1 1 10.5 3zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zm0 2a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm1 2v4.6l3.2 1.9-1 1.7-4.2-2.5V7z"/></svg>'
};
$('#prev').innerHTML = ICON.prev;
$('#next').innerHTML = ICON.next;
$('#play').innerHTML = ICON.play;
$('#bLyr').innerHTML = ICON.lyrics;
$('#bVid').innerHTML = ICON.video;
$('#bClock').innerHTML = ICON.clock;
$('#bSearch').innerHTML = ICON.search;
$('#bMini').innerHTML = ICON.mini;
document.querySelector('#search .sico').innerHTML = ICON.search;

// ---------- площадки ----------
const G = {
  wave: '<svg viewBox="0 0 24 24"><path d="M5 9.2c4.8-1.7 10-1.4 14.2.9M6 13c3.9-1.2 8.1-1 11.6.8M7 16.6c2.9-.8 6-.7 8.6.6" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>',
  globe: '<svg viewBox="0 0 24 24"><g fill="none" stroke="#fff" stroke-width="2"><circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.5 2.4 2.5 13.6 0 16M12 4c-2.5 2.4-2.5 13.6 0 16"/></g></svg>',
  playc: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="#fff" stroke-width="2"/><path d="M10 8.6v6.8l5.6-3.4z"/></svg>',
  cloud: '<svg viewBox="0 0 24 24"><path d="M7.2 18h10.1a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.2 11.1 3.5 3.5 0 0 0 7.2 18z"/></svg>',
  note: '<svg viewBox="0 0 24 24"><path d="M9 17.5V7l10-2.2v10.4" fill="none" stroke="#fff" stroke-width="2"/><circle cx="7" cy="17.5" r="2.6"/><circle cx="17" cy="15.2" r="2.6"/></svg>',
  smile: '<svg viewBox="0 0 24 24"><path d="M9.5 6.5v8l6.5-4z"/><path d="M5.5 16.5c4 2.6 9 2.6 13 0" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
  spark: '<svg viewBox="0 0 24 24"><path d="M12 3l1.9 6.1L20 11l-6.1 1.9L12 19l-1.9-6.1L4 11l6.1-1.9z"/></svg>'
};
const PLAT = {
  'spotify-app': { name: 'Spotify', sub: 'приложение', bg: '#1DB954', g: G.wave, search: (q) => 'https://open.spotify.com/search/' + encodeURIComponent(q) },
  'spotify-web': { name: 'Spotify Web', sub: 'в Chrome', bg: 'linear-gradient(135deg,#1DB954,#138a3d)', g: G.globe, search: (q) => 'https://open.spotify.com/search/' + encodeURIComponent(q) },
  ytmusic: { name: 'YouTube Music', sub: 'в Chrome', bg: '#FF0033', g: G.playc, search: (q) => 'https://music.youtube.com/search?q=' + encodeURIComponent(q) },
  soundcloud: { name: 'SoundCloud', sub: 'в Chrome', bg: '#FF5500', g: G.cloud, search: (q) => 'https://soundcloud.com/search?q=' + encodeURIComponent(q) },
  amazon: { name: 'Amazon Music', sub: 'в Chrome', bg: '#1FB6C9', g: G.smile, search: (q) => 'https://music.amazon.com/search/' + encodeURIComponent(q) },
  apple: { name: 'Apple Music', sub: 'веб-версия в Chrome', bg: 'linear-gradient(135deg,#FB5C74,#FA233B)', g: G.note, search: (q) => 'https://music.apple.com/search?term=' + encodeURIComponent(q) },
  auto: { name: 'Автоматически', sub: 'что играет — то и показываем', bg: 'linear-gradient(135deg,#8b8b9a,#4b4b58)', g: G.spark },
  other: { name: 'Браузер', sub: '', bg: 'linear-gradient(135deg,#8b8b9a,#4b4b58)', g: G.globe }
};
const MENU_ORDER = ['spotify-app', 'spotify-web', 'ytmusic', 'soundcloud', 'amazon', 'apple'];
function platformOf(source = '') {
  if (source === 'spotify-app') return 'spotify-app';
  if (source === 'open.spotify.com') return 'spotify-web';
  if (source === 'music.youtube.com') return 'ytmusic';
  if (source === 'soundcloud.com') return 'soundcloud';
  if (/(^|\.)music\.apple\.com$/.test(source)) return 'apple';
  if (source === 'music.amazon.com') return 'amazon';
  return 'other';
}
const icoHtml = (id) => `<span class="ico" style="background:${PLAT[id].bg}">${PLAT[id].g}</span>`;

const S = {
  connected: false, extensions: 0, platform: 'auto',
  track: null, key: '', token: 0,
  pos: 0, posAt: 0, playing: false, duration: 0,
  lyrics: null, lyricIdx: -2,
  accent: [255, 70, 160],
  levelsAt: 0,
  videoIds: [], videoIdx: 0, ytReady: false, player: null, pendingVideo: false,
  vidLoadedAt: 0, vidPlayed: false, carIdx: -1
};

const curPos = () => (S.playing ? S.pos + (performance.now() - S.posAt) / 1000 : S.pos);
const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};

// ---------- связь с приложением/расширением ----------
let ws;
function connect() {
  ws = new WebSocket(`ws://${location.host}/ui`);
  ws.onopen = () => { S.connected = true; updateHint(); };
  ws.onclose = () => { S.connected = false; S.extensions = 0; updateHint(); setTimeout(connect, 1500); };
  ws.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.type === 'status') { S.extensions = m.extensions; updateHint(); }
    else if (m.type === 'platform') { S.platform = m.value; renderSrc(); updateHint(); }
    else if (m.type === 'state') onState(m);
    else if (m.type === 'levels') onLevels(m);
  };
}
function wsSend(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }
function cmd(c, value) { wsSend({ type: 'cmd', cmd: c, value }); }

function onState(m) {
  if (m.cleared || !m.title) { clearTrack(); return; }
  const key = `${m.artist || ''}|${m.title}`.toLowerCase();
  S.pos = m.position || 0; S.posAt = performance.now();
  S.playing = !!m.playing;
  if (m.duration) S.duration = m.duration;
  if (key !== S.key) {
    S.key = key; S.track = { ...m }; S.duration = m.duration || 0;
    onTrackChange(m);
  } else {
    if (m.artwork && m.artwork !== S.track.artwork) { S.track.artwork = m.artwork; loadArt(m.artwork); }
    S.track.source = m.source; S.track.uri = m.uri || S.track.uri; S.track.page = m.page || S.track.page;
    remember(S.track);
  }
  $('#play').innerHTML = S.playing ? ICON.pause : ICON.play;
  if (window.aura && window.aura.setPlaying && S.playing !== S.sentPlaying) { S.sentPlaying = S.playing; window.aura.setPlaying(S.playing); }
  renderSrc();
  updateHint();
}

function clearTrack() {
  S.track = null; S.key = ''; S.token++; S.playing = false; S.lyrics = null; S.lt = null;
  S.videoIds = []; hideVideo(); setLine(-1); $('#lnote').classList.add('hidden');
  $('#player').classList.add('idle');
  $('#title').textContent = 'Ничего не играет';
  $('#art').removeAttribute('src');
  $('#cover').style.backgroundImage = '';
  $('#play').innerHTML = ICON.play;
  $('#tcur').textContent = $('#tdur').textContent = '0:00';
  $('#fill').style.width = '0%';
  renderSrc(); renderLists(); updateHint();
}

function onTrackChange(m) {
  const token = ++S.token;
  $('#title').textContent = m.title;
  $('#artist').textContent = m.artist || '';
  $('#player').classList.remove('idle');
  S.lyrics = null; S.lt = null; S.lyricIdx = -2; setLine(-1); $('#lnote').classList.add('hidden'); document.body.classList.remove('haslyrics');
  if (m.artwork) loadArt(m.artwork);
  // нет обложки (или она огромной картинкой в тексте) — ищем по названию
  if (!m.artwork || m.artwork.startsWith('data:')) {
    fetchCover(m.artist, m.title).then((u) => {
      if (!u || token !== S.token) return;
      const had = S.track.artwork && !S.track.artwork.startsWith('data:') ? S.track.artwork : '';
      if (!had) { S.track.artwork = u; loadArt(u); remember(S.track); }
    });
  }
  S.carIdx = -1; // центр карусели — на новый трек
  remember(S.track);
  renderCarousel(); peekCarousel();
  // ждём чуть-чуть: часто длительность трека приходит вторым сообщением
  setTimeout(() => {
    if (token !== S.token) return;
    fetchLyrics(token);
    fetchVideo(token);
  }, 400);
}

// ---------- история: «Недавно играло» и карусель ----------
const HIST = 'aura:hist';
const isAd = (t) => !t.artist && /реклам|premium|without ads|ad-free/i.test(t.title || '');
let hist = store.get(HIST, []).filter((x) => x && x.key && x.title && !isAd(x));
function remember(t) {
  if (!t || isAd(t)) return;
  const key = `${t.artist || ''}|${t.title}`.toLowerCase();
  const old = hist.find((x) => x.key === key) || {};
  const item = {
    key, title: t.title, artist: t.artist || '',
    artwork: (t.artwork && t.artwork.length < 60000 ? t.artwork : '') || old.artwork || '',
    source: t.source || old.source || '', uri: t.uri || old.uri || '', page: t.page || old.page || ''
  };
  const same = hist[0] && hist[0].key === key && JSON.stringify(hist[0]) === JSON.stringify(item);
  if (same) return;
  hist = [item, ...hist.filter((x) => x.key !== key)].slice(0, 40);
  store.set(HIST, hist);
  renderLists();
}

// ---------- обложка и цвет ----------
function loadArt(url) {
  const src = url.startsWith('data:') ? url : '/api/art?url=' + encodeURIComponent(url);
  const img = new Image();
  img.onload = () => {
    $('#art').src = src;
    $('#cover').style.backgroundImage = `url("${src}")`;
    S.coverAccent = extractAccent(img);
    if (CFG.colorMode === 'cover') setAccent(S.coverAccent);
  };
  img.src = src;
}
function rgb2hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h /= 6; if (h < 0) h += 1;
  }
  return [h, max ? d / max : 0, max];
}
function hsv2rgb(h, s, v) {
  const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  const [r, g, b] = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}
function extractAccent(img) {
  try {
    const c = document.createElement('canvas'); c.width = c.height = 40;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, 40, 40);
    const d = x.getImageData(0, 0, 40, 40).data;
    const buckets = new Array(24).fill(0).map(() => ({ w: 0, h: 0 }));
    for (let i = 0; i < d.length; i += 4) {
      const [h, s, v] = rgb2hsv(d[i], d[i + 1], d[i + 2]);
      if (v < 0.22 || s < 0.25) continue;
      const w = s * s * v;
      const b = buckets[Math.floor(h * 24) % 24];
      b.w += w; b.h += h * w;
    }
    const best = buckets.reduce((a, b) => (b.w > a.w ? b : a));
    if (best.w < 2) return [235, 235, 255];
    return hsv2rgb(best.h / best.w, 0.75, 1);
  } catch { return [255, 70, 160]; }
}
function setAccent(rgb) {
  S.accent = rgb;
  document.documentElement.style.setProperty('--accent', rgb.join(', '));
}

// ---------- клип с YouTube ----------
// Официальные клипы часто запрещают встраивание (ошибки 101/150) — такие id
// сообщаем серверу, он их больше не выдаёт, а мы берём следующего кандидата.
// Если клип не заиграл за 12 с (капча, зависание) — тоже следующий.
const EMBED_BLOCKED = [100, 101, 150, 152, 153];
(function loadYT() {
  const s = document.createElement('script');
  s.src = 'https://www.youtube.com/iframe_api';
  s.onerror = () => console.warn('Aura: не удалось загрузить YouTube iframe API');
  document.head.appendChild(s);
})();
window.onYouTubeIframeAPIReady = () => { S.ytReady = true; if (S.pendingVideo) playCandidate(); };

const offsetKey = () => 'off:' + S.key;
const getOffset = () => Number(localStorage.getItem(offsetKey()) || 0);
const curVid = () => S.videoIds[S.videoIdx];
function targetVideoTime() {
  let t = curPos() + getOffset();
  const vd = S.player && S.player.getDuration ? S.player.getDuration() : 0;
  if (vd > 0) t = ((t % vd) + vd) % vd;
  return Math.max(0, t);
}

async function fetchVideo(token) {
  S.videoIds = []; S.videoIdx = 0; hideVideo();
  const m = S.track;
  const q = new URLSearchParams({ artist: m.artist || '', title: m.title, duration: String(Math.round(S.duration || 0)) });
  try {
    const j = await (await fetch('/api/video?' + q)).json();
    if (token !== S.token) return;
    S.videoIds = j.ids || [];
    S.videoIdx = Number(localStorage.getItem('vid:' + S.key) || 0) % Math.max(1, S.videoIds.length);
    playCandidate();
  } catch (e) { console.warn('Aura: поиск клипа не удался', e); }
}
function playCandidate() {
  const id = curVid();
  if (!id) { hideVideo(); return; }
  if (!S.ytReady) { S.pendingVideo = true; return; }
  S.pendingVideo = false;
  hideVideo();
  S.vidLoadedAt = performance.now(); S.vidPlayed = false;
  fitClip(id);
  const start = Math.floor(Math.max(0, curPos() + getOffset()));
  if (!S.player) {
    S.player = new YT.Player('yt', {
      videoId: id, width: '100%', height: '100%',
      playerVars: { autoplay: 1, mute: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, rel: 0, playsinline: 1, cc_load_policy: 0, start, origin: location.origin },
      events: {
        onReady: (e) => { e.target.mute(); noCaptions(); applyVideoCfg(); e.target.playVideo(); },
        onStateChange: onYTState,
        onError: onYTError
      }
    });
  } else {
    S.player.loadVideoById({ videoId: id, startSeconds: start });
    S.player.mute();
  }
}
function nextCandidate(reason) {
  if (!S.videoIds.length) return;
  S.videoIdx++;
  if (S.videoIdx >= S.videoIds.length) {
    S.videoIdx = 0; S.videoIds = []; hideVideo();
    toast('Встраиваемый клип не нашёлся — фон из обложки');
    return;
  }
  console.info('Aura: пробую следующий клип', reason || '');
  playCandidate();
}
function onYTError(e) {
  const code = e.data;
  let id = '';
  try { id = (S.player.getVideoData() || {}).video_id || ''; } catch {}
  id = id || curVid();
  console.warn('Aura: клип', id, 'ошибка YouTube', code);
  if (EMBED_BLOCKED.includes(code) && id) fetch(`/api/video/bad?id=${encodeURIComponent(id)}&code=${code}`).catch(() => {});
  if (id && id !== curVid()) return; // ошибка от старого клипа
  nextCandidate('ошибка ' + code);
}
// YouTube сам включает автосубтитры (по языку системы) — они вылезали внизу под плеером
function noCaptions() {
  try { S.player.setOption('captions', 'track', {}); } catch {}
  try { S.player.unloadModule('captions'); } catch {}
  try { S.player.unloadModule('cc'); } catch {}
}
function onYTState(e) {
  if (e.data === YT.PlayerState.PLAYING) { noCaptions(); S.vidPlayed = true; $('#ytwrap').classList.add('on'); }
  if (e.data === YT.PlayerState.BUFFERING || e.data === YT.PlayerState.CUED) noCaptions();
  if (e.data === YT.PlayerState.ENDED) { S.player.seekTo(0, true); S.player.playVideo(); }
}
function hideVideo() {
  $('#ytwrap').classList.remove('on');
  try { if (S.player && S.player.pauseVideo && !S.videoIds.length) S.player.pauseVideo(); } catch {}
}
// подгоняем клип под трек раз в секунду
setInterval(() => {
  const p = S.player;
  if (!p || !p.getPlayerState || !S.videoIds.length) return;
  try {
    const st = p.getPlayerState();
    if (document.hidden) { if (st === 1) p.pauseVideo(); return; } // окно свёрнуто — клип не нужен
    if (!S.playing) { if (st === 1) p.pauseVideo(); if (!S.vidPlayed) S.vidLoadedAt = performance.now(); return; }
    if (!S.vidPlayed && st !== 1 && performance.now() - S.vidLoadedAt > 12000) { nextCandidate('не запустился за 12 с'); return; }
    if (st === 2 || st === 5 || st === -1) p.playVideo();
    if (st !== 1) return;
    const target = targetVideoTime();
    if (Math.abs(p.getCurrentTime() - target) > 2.5) p.seekTo(target, true);
  } catch {}
}, 1000);

// ---------- часы и плеер ----------
function tickClock() {
  const d = new Date();
  const h = CFG.clock24 ? String(d.getHours()).padStart(2, '0') : String(d.getHours() % 12 || 12);
  $('#clock').textContent = `${h}:${String(d.getMinutes()).padStart(2, '0')}`;
  $('#date').textContent = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}
setInterval(tickClock, 1000); tickClock();

setInterval(() => {
  if (!S.track) return;
  const p = Math.min(curPos(), S.duration || Infinity);
  $('#tcur').textContent = fmt(p);
  $('#tdur').textContent = fmt(S.duration);
  $('#fill').style.width = S.duration ? `${(p / S.duration) * 100}%` : '0%';
}, 250);

$('#prev').onclick = () => cmd('prev');
$('#next').onclick = () => cmd('next');
$('#play').onclick = () => togglePlay();
$('#bar').onclick = (e) => {
  if (!S.duration) return;
  const r = $('#bar').getBoundingClientRect();
  const t = ((e.clientX - r.left) / r.width) * S.duration;
  S.pos = t; S.posAt = performance.now();
  cmd('seek', t);
};
function togglePlay() {
  cmd(S.playing ? 'pause' : 'play');
  if (!S.track) return;
  S.pos = curPos(); S.posAt = performance.now(); S.playing = !S.playing;
  $('#play').innerHTML = S.playing ? ICON.pause : ICON.play;
}

// ---------- выбор площадки ----------
function shownPlatform() {
  if (S.platform !== 'auto') return S.platform;
  return S.track ? platformOf(S.track.source) : 'auto';
}
function renderSrc() {
  const id = shownPlatform();
  $('#srcbtn').innerHTML = icoHtml(id);
  $('#srcbtn').title = `Площадка: ${PLAT[S.platform].name} (P)`;
  if (!S.track) $('#artist').textContent = idleText();
  if (!$('#srcmenu').classList.contains('hidden')) renderMenu();
}
function idleText() {
  const p = S.platform;
  if (p === 'auto') return 'Включи музыку в Spotify или в Chrome';
  if (p === 'spotify-app') return 'Включи музыку в приложении Spotify';
  return `Включи музыку на ${PLAT[p].name} в Chrome`;
}
function renderMenu() {
  const item = (id) => `<button class="smi${S.platform === id ? ' sel' : ''}" data-id="${id}">${icoHtml(id)}
    <span class="lbl">${PLAT[id].name}<span class="sub">${PLAT[id].sub}</span></span><span class="ck">✓</span></button>`;
  $('#srcmenu').innerHTML = MENU_ORDER.map(item).join('') + '<div class="smsep"></div>' + item('auto');
}
function toggleMenu(force) {
  const m = $('#srcmenu');
  const open = force ?? m.classList.contains('hidden');
  if (open) renderMenu();
  m.classList.toggle('hidden', !open);
}
function setPlatform(id) {
  if (!PLAT[id] || id === 'other') return;
  S.platform = id;
  wsSend({ type: 'platform', value: id });
  renderSrc(); updateHint();
  if (id === 'auto') toast('Автоматически: показываю то, что играет');
  else if (id === 'spotify-app' && window.aura && window.aura.platform !== 'darwin') toast('Открываю Spotify');
  else toast(id === 'spotify-app' ? 'Запускаю Spotify' : `Открываю ${PLAT[id].name} в Chrome`);
  if (id !== 'auto' && window.aura && window.aura.openPlatform) window.aura.openPlatform(id);
}
$('#srcbtn').onclick = (e) => { e.stopPropagation(); if (searchOpen()) openSearch(false); toggleMenu(); };
$('#srcmenu').onclick = (e) => {
  e.stopPropagation();
  const b = e.target.closest('.smi');
  if (b) { setPlatform(b.dataset.id); toggleMenu(false); }
};
addEventListener('click', () => { toggleMenu(false); if (searchOpen()) openSearch(false); });

// ---------- «Недавно играло» и карусель ----------
const artSrc = (u) => (!u ? '' : u.startsWith('data:') ? u : '/api/art?url=' + encodeURIComponent(u));
const thumb = (it) => (it.artwork ? `<img src="${esc(artSrc(it.artwork))}" alt="" loading="lazy">` : '<div class="ph"></div>');

function playItem(it) {
  if (!it) return;
  if (it.key === S.key) { togglePlay(); return; }
  if (/^spotify:/.test(it.uri || '')) { cmd('playItem', { uri: it.uri }); toast(`Включаю «${it.title}» в Spotify`); return; }
  if (platformOf(it.source) === 'spotify-app' || (S.platform === 'spotify-app' && !it.page)) { cmd('playItem', { search: `${it.artist} ${it.title}` }); toast(`Включаю «${it.title}» в Spotify`); return; }
  const plat = platformOf(it.source);
  let url = '';
  if (/^https:\/\/(music\.youtube\.com\/watch|soundcloud\.com\/[^/?]+\/[^/?]+)/.test(it.page || '')) url = it.page;
  else url = (PLAT[plat] && PLAT[plat].search ? PLAT[plat] : PLAT[S.platform].search ? PLAT[S.platform] : PLAT.ytmusic).search(`${it.artist} ${it.title}`);
  if (window.aura && window.aura.openUrl) window.aura.openUrl(url);
  toast(`Открываю «${it.title}» в Chrome`);
}

// обложки по названию (для Windows и сайтов без обложки) + дозаполнение истории
const coverTried = new Set();
async function fetchCover(artist, title) {
  try { return (await (await fetch('/api/cover?' + new URLSearchParams({ artist: artist || '', title: title || '' }))).json()).url || ''; } catch { return ''; }
}
let coverBusy = false;
async function fillCovers() {
  if (coverBusy) return;
  coverBusy = true;
  let changed = false;
  for (const it of hist.slice(0, 20)) {
    if ((it.artwork && !it.artwork.startsWith('data:')) || coverTried.has(it.key)) continue;
    coverTried.add(it.key);
    const u = await fetchCover(it.artist, it.title);
    if (u) { it.artwork = u; changed = true; }
  }
  coverBusy = false;
  if (changed) { store.set(HIST, hist); renderLists(); }
}

function renderLists() {
  setTimeout(fillCovers, 300);
  // список слева: самое свежее сверху, текущий трек подсвечен
  const list = hist.slice(0, 12);
  $('#playlist').classList.toggle('hidden', !list.length);
  $('#plitems').innerHTML = list.map((it, i) =>
    `<div class="pli${it.key === S.key ? ' cur' : ''}" data-i="${i}">${thumb(it)}<div class="t"><div class="n">${esc(it.title)}</div><div class="a">${esc(it.artist)}</div></div></div>`).join('');
  renderCarousel();
}
$('#plitems').onclick = (e) => { const el = e.target.closest('.pli'); if (el) playItem(hist[Number(el.dataset.i)]); };

// карусель: слева то, что играло раньше, в центре — текущий трек
function carItems() { return hist.slice(0, 15).reverse(); }
function renderCarousel() {
  const items = carItems();
  $('#carousel').classList.toggle('has', items.length > 0);
  if (S.carIdx < 0 || S.carIdx >= items.length) {
    const cur = items.findIndex((x) => x.key === S.key);
    S.carIdx = cur >= 0 ? cur : items.length - 1;
  }
  const box = $('#cards');
  // переиспользуем карточки, чтобы работали плавные переходы
  const byKey = new Map([...box.children].map((el) => [el.dataset.key, el]));
  const keep = new Set();
  items.forEach((it, i) => {
    let el = byKey.get(it.key);
    if (!el) { el = document.createElement('div'); el.className = 'card glass'; el.dataset.key = it.key; box.appendChild(el); }
    const html = `${thumb(it)}<div class="n">${esc(it.title)}</div><div class="a">${esc(it.artist)}</div>`;
    if (el._html !== html) { el.innerHTML = html; el._html = html; }
    el.dataset.i = i;
    keep.add(it.key);
    const d = i - S.carIdx, ad = Math.abs(d);
    const x = Math.sign(d) * (ad === 0 ? 0 : 12 + (ad - 1) * 9.5); // vh
    const rot = Math.max(-45, Math.min(45, -d * 24));
    el.style.transform = `translateX(calc(-50% + ${x}vh)) translateZ(${-ad * 70}px) rotateY(${rot}deg) scale(${ad === 0 ? 1.08 : 1})`;
    el.style.opacity = ad > 4 ? 0 : 1 - ad * 0.16;
    el.style.zIndex = 100 - ad;
    el.style.pointerEvents = ad > 4 ? 'none' : '';
    el.classList.toggle('center', it.key === S.key);
  });
  for (const [k, el] of byKey) if (!keep.has(k)) el.remove();
}
$('#cards').onclick = (e) => {
  const el = e.target.closest('.card');
  if (!el) return;
  const i = Number(el.dataset.i);
  if (i === S.carIdx) playItem(carItems()[i]); else { S.carIdx = i; renderCarousel(); }
};
$('#carousel').addEventListener('wheel', (e) => {
  const n = carItems().length;
  if (!n) return;
  const step = Math.sign(e.deltaX || e.deltaY);
  S.carIdx = Math.max(0, Math.min(n - 1, S.carIdx + step));
  renderCarousel();
}, { passive: true });
let peekTimer;
function peekCarousel() {
  $('#carousel').classList.add('peek');
  clearTimeout(peekTimer); peekTimer = setTimeout(() => $('#carousel').classList.remove('peek'), 5000);
}

// ---------- поиск песни ----------
// Каталог — Deezer (через наш сервер). Включаем на выбранной площадке:
// приложение Spotify сразу играет первый найденный трек, YouTube Music и
// Apple Music открываются в Chrome на странице трека, остальные — на поиске.
function targetPlatform() {
  if (S.platform !== 'auto') return S.platform;
  const cur = S.track ? platformOf(S.track.source) : '';
  if (cur && cur !== 'other') return cur;
  return window.aura && window.aura.platform === 'darwin' ? 'spotify-app' : 'ytmusic';
}
const SR = { tracks: [], artists: [], seq: 0, timer: 0 };
function openSearch(open = true) {
  $('#search').classList.toggle('hidden', !open);
  document.body.classList.toggle('searching', open);
  if (open) {
    toggleMenu(false);
    $('#sWhere').textContent = 'включу в: ' + PLAT[targetPlatform()].name;
    const i = $('#sInput'); i.focus(); i.select();
    if (!SR.tracks.length && !i.value) renderSearch();
  } else $('#sInput').blur();
}
const searchOpen = () => !$('#search').classList.contains('hidden');
function renderSearch(note) {
  const tr = SR.tracks, ar = SR.artists;
  $('#sTracksHead').textContent = SR.title || 'Треки';
  $('#sTracksHead').classList.toggle('hidden', !tr.length);
  $('#sArtistsHead').classList.toggle('hidden', !ar.length);
  $('#sTracks').innerHTML = tr.map((t, i) => `<div class="st" data-i="${i}" title="${esc(t.artist)} — ${esc(t.title)}">${t.artwork ? `<img src="${esc(artSrc(t.artwork))}" alt="" loading="lazy">` : '<div class="ph"></div>'}<div class="n">${esc(t.title)}</div><div class="a">${esc(t.artist)}</div></div>`).join('');
  $('#sArtists').innerHTML = ar.map((a, i) => `<div class="sa" data-i="${i}">${a.picture ? `<img src="${esc(artSrc(a.picture))}" alt="" loading="lazy">` : '<div class="ph"></div>'}<div class="n">${esc(a.name)}</div></div>`).join('');
  $('#sEmpty').textContent = note || (!tr.length && !ar.length ? ($('#sInput').value.trim() ? 'Ничего не нашлось' : 'Напиши название песни или исполнителя') : '');
}
async function runSearch(q) {
  const seq = ++SR.seq;
  if (!q) { SR.tracks = []; SR.artists = []; SR.title = ''; renderSearch(); return; }
  renderSearch('Ищу…');
  try {
    const j = await (await fetch('/api/search?q=' + encodeURIComponent(q))).json();
    if (seq !== SR.seq) return;
    if (j.error) throw new Error(j.error);
    SR.tracks = j.tracks || []; SR.artists = j.artists || []; SR.title = '';
    renderSearch();
  } catch (e) { if (seq === SR.seq) { SR.tracks = []; SR.artists = []; renderSearch('Поиск не удался: ' + e.message); } }
}
$('#sInput').addEventListener('input', () => {
  clearTimeout(SR.timer);
  const q = $('#sInput').value.trim();
  SR.timer = setTimeout(() => runSearch(q), 300);
});
$('#sInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && SR.tracks[0]) { e.preventDefault(); playSearchTrack(SR.tracks[0]); }
});
$('#sTracks').onclick = (e) => { const el = e.target.closest('.st'); if (el) playSearchTrack(SR.tracks[Number(el.dataset.i)]); };
$('#sArtists').onclick = async (e) => {
  const el = e.target.closest('.sa');
  if (!el) return;
  const a = SR.artists[Number(el.dataset.i)];
  const seq = ++SR.seq;
  try {
    const j = await (await fetch('/api/artist-top?id=' + a.id)).json();
    if (seq !== SR.seq) return;
    SR.tracks = j.tracks || []; SR.title = 'Популярное: ' + a.name;
    renderSearch();
    $('#sTracks').scrollLeft = 0;
  } catch {}
};
$('#search').addEventListener('click', (e) => e.stopPropagation());
$('#bSearch').onclick = (e) => { e.stopPropagation(); openSearch(!searchOpen()); };

async function playSearchTrack(t) {
  if (!t) return;
  const plat = targetPlatform();
  const q = `${t.artist} ${t.title}`;
  if (plat === 'spotify-app') {
    cmd('playItem', { search: q });
    toast(`Включаю «${t.title}» в Spotify`);
  } else if (plat === 'ytmusic' || plat === 'apple') {
    toast(`Ищу «${t.title}» на ${PLAT[plat].name}…`);
    let url = '';
    try { url = (await (await fetch(`/api/play-link?${new URLSearchParams({ artist: t.artist, title: t.title, platform: plat })}`)).json()).url || ''; } catch {}
    if (window.aura) window.aura.openUrl(url || PLAT[plat].search(q));
    toast(url ? `Открываю «${t.title}» в Chrome` : `Открыл поиск на ${PLAT[plat].name} — выбери трек`);
  } else {
    if (window.aura) window.aura.openUrl(PLAT[plat].search(q));
    toast(`Открыл поиск на ${PLAT[plat].name} — нажми на трек`);
  }
  openSearch(false);
}

// ---------- подсказки ----------
let chipDismissed = false;
function updateHint() {
  const hint = $('#hint'), chip = $('#chip');
  const web = !['auto', 'spotify-app'].includes(S.platform);
  let html = '';
  if (!S.connected) html = 'Запускаюсь…';
  else if (S.track) html = '';
  else if (web && !S.extensions)
    html = `Для <b>${PLAT[S.platform].name}</b> нужно расширение Aura в Chrome.<br>Оно не подключено — установи его (инструкция в README) и обнови вкладку с музыкой.`;
  else if (S.platform === 'auto' && !S.extensions)
    html = 'Включи музыку в приложении <b>Spotify</b>, найди песню поиском (<b>/</b>) или выбери площадку кнопкой слева в плеере.<br><br>Для Spotify Web, YouTube Music, SoundCloud, Apple и Amazon Music нужно расширение Aura в Chrome — оно не подключено (инструкция в README).';
  hint.innerHTML = html;
  hint.classList.toggle('hidden', !html);

  // рамка «не слышит» музыку — предлагаем включить звук системы
  const noLevels = performance.now() - S.levelsAt > 3000;
  const showChip = !html && S.track && S.playing && noLevels && !SYS.on && !chipDismissed;
  if (showChip && !chip._set) {
    const fromBrowser = S.track.source !== 'spotify-app' && S.track.source !== 'system';
    chip.innerHTML = `<b>Рамка не слышит музыку.</b> Нажми, чтобы она двигалась в такт звуку системы${fromBrowser ? ' (или нажми иконку Aura в Chrome на вкладке с музыкой)' : ''}. <span class="x" title="Не показывать">✕</span>`;
    chip._set = true;
  }
  if (!showChip) chip._set = false;
  chip.classList.toggle('hidden', !showChip);
}
$('#chip').onclick = (e) => {
  if (e.target.classList.contains('x')) chipDismissed = true;
  else setCfg('sysAudio', true);
  updateHint();
};
setInterval(updateHint, 3000);

function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.classList.add('on');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('on'), 1800);
}

// ---------- клавиши и кнопки ----------
function nextVideo() {
  if (!S.videoIds.length) { toast('Клип для этой песни не найден'); return; }
  S.videoIdx = (S.videoIdx + 1) % S.videoIds.length;
  localStorage.setItem('vid:' + S.key, String(S.videoIdx));
  playCandidate();
  toast(`Клип ${S.videoIdx + 1} из ${S.videoIds.length}`);
}
function toggleBody(cls, btn) {
  const off = document.body.classList.toggle(cls);
  if (btn) $(btn).classList.toggle('offbtn', off);
}
const BODY_FLAGS = { nolyrics: '#bLyr', noclock: '#bClock', noplaylist: null };
for (const cls of Object.keys(BODY_FLAGS)) if (store.get('aura:' + cls, false)) toggleBody(cls, BODY_FLAGS[cls]);
function flag(cls) { toggleBody(cls, BODY_FLAGS[cls]); store.set('aura:' + cls, document.body.classList.contains(cls)); }

addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) {
    if (e.code === 'Escape') { e.preventDefault(); if (searchOpen()) openSearch(false); else e.target.blur(); }
    return;
  }
  if (e.metaKey || e.ctrlKey) {
    if (e.code === 'KeyF') { e.preventDefault(); openSearch(true); }
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') { e.preventDefault(); stepUiScale(0.1); }
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract') { e.preventDefault(); stepUiScale(-0.1); }
    else if (e.code === 'Digit0' || e.code === 'Numpad0') { e.preventDefault(); stepUiScale(0); }
    return; // остальные сочетания с Cmd/Ctrl не трогаем
  }
  const k = e.code;
  if (k === 'Slash') { e.preventDefault(); openSearch(true); }
  else if (k === 'Space') { e.preventDefault(); togglePlay(); }
  else if (k === 'ArrowLeft' || k === 'ArrowRight') {
    if (!S.key) return;
    const step = (e.shiftKey ? 5 : 1) * (k === 'ArrowRight' ? 1 : -1);
    const v = getOffset() + step;
    localStorage.setItem(offsetKey(), String(v));
    if (S.player && S.player.seekTo) S.player.seekTo(targetVideoTime(), true);
    toast(`Сдвиг клипа: ${v > 0 ? '+' : ''}${v} с`);
  }
  else if (k === 'BracketRight') shiftLyrics(0.5);   // текст раньше
  else if (k === 'BracketLeft') shiftLyrics(-0.5);   // текст позже
  else if (k === 'KeyV') { if (e.shiftKey) openPanel('clips'); else nextVideo(); }
  else if (k === 'KeyP') toggleMenu();
  else if (k === 'KeyL') flag('nolyrics');
  else if (k === 'KeyC') flag('noclock');
  else if (k === 'KeyB') flag('noplaylist');
  else if (k === 'KeyF') cycleFrameStyle();
  else if (k === 'KeyG') cycleColor();
  else if (k === 'KeyM') openMini();
  else if (k === 'KeyT') cycleSleep();
  else if (k === 'KeyK') saveCard();
  else if (k === 'KeyI') openPanel('stats');
  else if (k === 'KeyS' || k === 'Comma') openPanel('settings');
  else if (k === 'KeyH') $('#help').classList.toggle('hidden');
  else if (k === 'Escape') {
    if (searchOpen()) openSearch(false);
    else if (closePanels()) {}
    else if (!$('#srcmenu').classList.contains('hidden')) toggleMenu(false);
    else if (!$('#help').classList.contains('hidden')) $('#help').classList.add('hidden');
    else if (window.aura) window.aura.hide();
  }
});
$('#bLyr').onclick = () => flag('nolyrics');
$('#bClock').onclick = () => flag('noclock');
$('#bVid').onclick = (e) => { e.stopPropagation(); openPanel('clips'); };
$('#bMini').onclick = () => openMini();
$('#bHide').onclick = () => window.aura && window.aura.hide();
$('#bQuit').onclick = () => window.aura && window.aura.quit();
$('#bHelp').onclick = (e) => { e.stopPropagation(); $('#help').classList.toggle('hidden'); };
$('#bSet').onclick = (e) => { e.stopPropagation(); openPanel('settings'); };

// глобальные клавиши (Ctrl+Alt+Пробел / ← / →) и кнопки мини-окна приходят из main
if (window.aura && window.aura.onKey) {
  window.aura.onKey((c) => { if (c === 'play') togglePlay(); else if (c === 'next' || c === 'prev') cmd(c); });
}

let mouseTimer;
addEventListener('mousemove', () => {
  document.body.classList.add('mouse');
  clearTimeout(mouseTimer);
  mouseTimer = setTimeout(() => {
    // не прячем, пока открыто меню или панель
    if ($('#srcmenu').classList.contains('hidden') && !searchOpen() && !anyPanelOpen()) document.body.classList.remove('mouse');
  }, 3000);
});
