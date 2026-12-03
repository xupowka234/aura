'use strict';
// Мини-режим: отдельное маленькое окно поверх всех. Само подключается к Aura,
// показывает трек и текущую строку текста, кнопки шлют команды плееру.
const $ = (s) => document.querySelector(s);
const ICON = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l10.6-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><rect x="5" y="5" width="2.5" height="14" rx="1"/><path d="M19 6.2v11.6a1 1 0 0 1-1.5.86L9 13.1a1.3 1.3 0 0 1 0-2.2l8.5-5.56A1 1 0 0 1 19 6.2z"/></svg>',
  next: '<svg viewBox="0 0 24 24"><rect x="16.5" y="5" width="2.5" height="14" rx="1"/><path d="M5 6.2v11.6a1 1 0 0 0 1.5.86L15 13.1a1.3 1.3 0 0 0 0-2.2L6.5 5.34A1 1 0 0 0 5 6.2z"/></svg>',
  big: '<svg viewBox="0 0 24 24"><path d="M4 4h6v2H6v4H4zm10 0h6v6h-2V6h-4zM4 14h2v4h4v2H4zm14 0h2v6h-6v-2h4z"/></svg>'
};
$('#prev').innerHTML = ICON.prev; $('#next').innerHTML = ICON.next; $('#play').innerHTML = ICON.play; $('#big').innerHTML = ICON.big;

const S = { key: '', token: 0, pos: 0, posAt: 0, playing: false, duration: 0, lines: null, idx: -2 };
const curPos = () => (S.playing ? S.pos + (performance.now() - S.posAt) / 1000 : S.pos);
const artSrc = (u) => (!u ? '' : u.startsWith('data:') ? u : '/api/art?url=' + encodeURIComponent(u));

let ws;
function connect() {
  ws = new WebSocket(`ws://${location.host}/ui`);
  ws.onclose = () => setTimeout(connect, 1500);
  ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.type === 'state') onState(m); };
}
const cmd = (c, value) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'cmd', cmd: c, value })); };

function onState(m) {
  if (m.cleared || !m.title) {
    S.key = ''; S.lines = null; S.playing = false;
    $('#title').textContent = 'Ничего не играет'; $('#artist').textContent = ''; $('#line').textContent = '';
    $('#art').removeAttribute('src'); $('#bg').style.backgroundImage = ''; $('#play').innerHTML = ICON.play;
    return;
  }
  const key = `${m.artist || ''}|${m.title}`.toLowerCase();
  S.pos = m.position || 0; S.posAt = performance.now(); S.playing = !!m.playing;
  if (m.duration) S.duration = m.duration;
  if (key !== S.key) {
    S.key = key; S.lines = null; S.idx = -2; $('#line').textContent = '';
    $('#title').textContent = m.title; $('#artist').textContent = m.artist || '';
    const token = ++S.token;
    setTimeout(() => token === S.token && fetchLyrics(m, token), 500);
  }
  if (m.artwork) {
    const src = artSrc(m.artwork);
    if ($('#art').getAttribute('src') !== src) {
      $('#art').src = src; $('#bg').style.backgroundImage = `url("${src}")`;
      const img = new Image(); img.onload = () => accentFrom(img); img.src = src;
    }
  }
  $('#play').innerHTML = S.playing ? ICON.pause : ICON.play;
}
async function fetchLyrics(m, token) {
  const q = new URLSearchParams({ artist: m.artist || '', title: m.title, album: m.album || '', duration: String(Math.round(S.duration || 0)) });
  try {
    const j = await (await fetch('/api/lyrics?' + q)).json();
    if (token === S.token && j.synced && j.synced.length) S.lines = j.synced;
  } catch {}
}
function accentFrom(img) {
  try {
    const c = document.createElement('canvas'); c.width = c.height = 24;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 24, 24);
    const d = x.getImageData(0, 0, 24, 24).data;
    let best = [255, 70, 160], bw = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      const w = (mx - mn) * mx;
      if (w > bw) { bw = w; best = [r, g, b]; }
    }
    const k = 255 / Math.max(1, ...best);
    document.documentElement.style.setProperty('--accent', best.map((v) => Math.round(v * k)).join(', '));
  } catch {}
}

function tick() {
  if (S.lines) {
    const p = curPos() + 0.25;
    let lo = 0, hi = S.lines.length - 1, ans = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (S.lines[mid].t <= p) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
    if (ans !== S.idx) { S.idx = ans; $('#line').textContent = ans >= 0 ? S.lines[ans].text : ''; }
  }
  $('#prog').style.width = S.duration ? `${Math.min(100, (curPos() / S.duration) * 100)}%` : '0';
  requestAnimationFrame(tick);
}

$('#prev').onclick = () => cmd('prev');
$('#next').onclick = () => cmd('next');
$('#play').onclick = () => { cmd(S.playing ? 'pause' : 'play'); S.pos = curPos(); S.posAt = performance.now(); S.playing = !S.playing; $('#play').innerHTML = S.playing ? ICON.pause : ICON.play; };
$('#big').onclick = () => window.aura && window.aura.mini(false);
$('#close').onclick = () => window.aura && window.aura.mini(false);
addEventListener('keydown', (e) => { if (e.code === 'Escape') window.aura && window.aura.mini(false); if (e.code === 'Space') $('#play').click(); });

connect();
requestAnimationFrame(tick);
