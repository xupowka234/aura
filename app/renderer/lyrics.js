'use strict';
// ---------- текст песни ----------
// S.lt — «лента» строк: [{t, text, words?}], estimated=true если тайминги примерные
// (у песни есть только обычный текст без синхронизации).

const loffKey = () => 'loff:' + S.key;
const lyricOffset = () => Number(localStorage.getItem(loffKey()) || 0);

async function fetchLyrics(token) {
  const m = S.track;
  const q = new URLSearchParams({ artist: m.artist || '', title: m.title, album: m.album || '', duration: String(Math.round(S.duration || 0)) });
  try {
    const j = await (await fetch('/api/lyrics?' + q)).json();
    if (token !== S.token) return;
    S.lyrics = j;
    buildTimeline();
  } catch {}
}

function buildTimeline() {
  const L = S.lyrics;
  S.lyricIdx = -2;
  S.lt = null;
  $('#lnote').classList.add('hidden');
  document.body.classList.remove('haslyrics');
  if (!L) return;
  if (L.synced && L.synced.length) { S.lt = { lines: L.synced, estimated: false }; document.body.classList.add('haslyrics'); return; }
  if (!L.plain) return;
  // обычный текст: раскладываем строки по длине песни пропорционально их длине
  const lines = L.plain.split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !/^\[.*\]$/.test(s));
  const dur = S.duration || 180;
  if (!lines.length || dur < 20) return;
  const intro = Math.min(15, dur * 0.07), outro = dur * 0.05;
  const span = Math.max(10, dur - intro - outro);
  const weights = lines.map((s) => s.length + 10);
  const total = weights.reduce((a, b) => a + b, 0);
  let t = intro;
  S.lt = { lines: lines.map((text, i) => { const o = { t, text }; t += (weights[i] / total) * span; return o; }), estimated: true };
  $('#lnote').classList.remove('hidden');
  document.body.classList.add('haslyrics');
}

function currentLyricIndex(p) {
  const L = S.lt && S.lt.lines;
  if (!L || !L.length) return -1;
  let lo = 0, hi = L.length - 1, ans = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (L[mid].t <= p) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
  return ans;
}

// слова строки с долями времени для караоке
function splitWords(line, nextT) {
  if (line.words && line.words.length) {
    return line.words.map((w, i) => ({ w: w.w, t0: w.t, t1: (line.words[i + 1] ? line.words[i + 1].t : Math.min(nextT, w.t + 1.2)) }));
  }
  const words = line.text.split(/\s+/).filter(Boolean);
  const chars = line.text.length;
  // поют примерно 12–14 символов в секунду, но не дольше, чем до следующей строки
  const dur = Math.max(0.8, Math.min(nextT - line.t - 0.15, chars / 12.5 + 0.3));
  const total = words.reduce((a, w) => a + w.length + 1, 0);
  let t = line.t;
  return words.map((w) => { const d = ((w.length + 1) / total) * dur; const o = { w, t0: t, t1: t + d }; t += d; return o; });
}

let curLineEl = null, curWords = null;
function setLine(idx) {
  const box = $('#lyrics');
  for (const el of box.querySelectorAll('.line:not(.out)')) {
    el.classList.add('out');
    setTimeout(() => el.remove(), 500);
  }
  curLineEl = null; curWords = null;
  const L = S.lt && S.lt.lines;
  const line = L && idx >= 0 ? L[idx] : null;
  if (!line || !line.text) return;
  const nextLine = L.slice(idx + 1).find((l) => l.text);
  const nextT = L[idx + 1] ? L[idx + 1].t : line.t + 6;
  const el = document.createElement('div');
  el.className = 'line';
  if (CFG.karaoke && !S.lt.estimated) {
    curWords = splitWords(line, nextT);
    curWords.forEach((w, i) => {
      const sp = document.createElement('span');
      sp.className = 'w'; sp.textContent = w.w;
      el.appendChild(sp);
      if (i < curWords.length - 1) el.appendChild(document.createTextNode(' '));
      w.el = sp; w.p = -1;
    });
  } else {
    el.textContent = line.text;
  }
  if (nextLine) { const n = document.createElement('span'); n.className = 'next'; n.textContent = nextLine.text; el.appendChild(n); }
  box.appendChild(el);
  curLineEl = el;
}

// вызывается каждый кадр из frame()
function updateLyrics() {
  if (!S.lt) return;
  const p = curPos() + 0.25 + lyricOffset();
  const idx = currentLyricIndex(p);
  if (idx !== S.lyricIdx) { S.lyricIdx = idx; setLine(idx); }
  if (!curWords) return;
  for (const w of curWords) {
    const v = Math.max(0, Math.min(1, (p - w.t0) / Math.max(0.05, w.t1 - w.t0)));
    if (Math.abs(v - w.p) > 0.015 || (v === 1 && w.p !== 1)) { w.p = v; w.el.style.setProperty('--p', v.toFixed(3)); }
  }
}

function shiftLyrics(step) {
  if (!S.key) return;
  const v = Math.round((lyricOffset() + step) * 10) / 10;
  localStorage.setItem(loffKey(), String(v));
  S.lyricIdx = -2;
  toast(`Сдвиг текста: ${v > 0 ? '+' : ''}${v.toFixed(1)} с`);
}
