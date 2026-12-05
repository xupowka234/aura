'use strict';
// Локальный сервер Aura: отдаёт интерфейс, ищет клипы на YouTube (без ключа),
// берёт тексты песен с LRCLIB и связывает интерфейс с расширением через WebSocket.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = 47823;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json'
};

// ---------- площадки ----------
const PLATFORMS = ['auto', 'spotify-app', 'spotify-web', 'ytmusic', 'soundcloud', 'apple', 'amazon'];
function platformOf(source = '') {
  if (source === 'spotify-app') return 'spotify-app';
  if (source === 'open.spotify.com') return 'spotify-web';
  if (source === 'music.youtube.com') return 'ytmusic';
  if (source === 'soundcloud.com') return 'soundcloud';
  if (/(^|\.)music\.apple\.com$/.test(source)) return 'apple';
  if (source === 'music.amazon.com') return 'amazon';
  return 'other'; // youtube.com, deezer — только в режиме «Автоматически»
}

// ---------- нормализация названий ----------
function normalize(artist = '', title = '') {
  let a = String(artist).replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').trim();
  let t = String(title).trim();
  // YouTube: «Артист - Песня (Official Video)»
  const m = t.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (m) {
    const sq = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const left = sq(m[1]), al = sq(a);
    const first = sq(a.split(/[ ,&]/)[0] || '');
    if (!a || (first && left.includes(first)) || (left && al.includes(left)) || (al && left.includes(al))) { a = m[1].trim(); t = m[2].trim(); }
  }
  t = t.replace(/\s*[(\[][^)\]]*(official|video|audio|lyric|visuali[sz]er|hd|4k|explicit|clip)[^)\]]*[)\]]/gi, '').trim();
  const cleanTitle = t
    .replace(/\s*[(\[](feat|ft|with)\.?[^)\]]*[)\]]/gi, '')
    .replace(/\s+(feat|ft)\.?\s.+$/i, '')
    .replace(/\s+-\s+.*(remaster|version|edit|mix|mono|stereo).*$/i, '')
    .trim();
  return { artist: a, title: t, cleanTitle: cleanTitle || t };
}

// ---------- поиск YouTube без API-ключа ----------
const ytText = (t) => (!t ? '' : t.simpleText || (t.runs || []).map((r) => r.text).join(''));
function parseLen(s) {
  if (!s) return 0;
  return s.split(':').map(Number).reduce((acc, n) => acc * 60 + (n || 0), 0);
}
function extractJsonAfter(html, marker) {
  let i = html.indexOf(marker);
  if (i < 0) return null;
  i = html.indexOf('{', i);
  let depth = 0, inStr = false, esc = false;
  for (let j = i; j < html.length; j++) {
    const c = html[j];
    if (inStr) {
      if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return JSON.parse(html.slice(i, j + 1)); }
  }
  return null;
}
function parseSearchHtml(html) {
  const data = extractJsonAfter(html, 'ytInitialData');
  const out = [];
  const seen = new Set();
  (function walk(o) {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { for (const x of o) walk(x); return; }
    const v = o.videoRenderer;
    if (v && v.videoId && !seen.has(v.videoId)) {
      seen.add(v.videoId);
      out.push({
        id: v.videoId, title: ytText(v.title),
        channel: ytText(v.ownerText) || ytText(v.longBylineText),
        length: parseLen(ytText(v.lengthText))
      });
    }
    for (const k in o) walk(o[k]);
  })(data);
  return out;
}
async function ytSearch(q) {
  const url = 'https://www.youtube.com/results?hl=en&gl=US&search_query=' + encodeURIComponent(q);
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9', Cookie: 'SOCS=CAI; CONSENT=YES+cb' } });
  if (!r.ok) throw new Error('YouTube ответил ' + r.status);
  return parseSearchHtml(await r.text());
}
function rankVideos(list, artist, title, duration) {
  const A = artist.toLowerCase().split(',')[0].trim();
  const T = title.toLowerCase();
  const tCore = T.replace(/\(.*?\)|\[.*?\]/g, '').trim();
  const bad = /sped up|slowed|nightcore|reverb|\b8d\b|karaoke|instrumental|\bcover\b|reaction|remix|\blive\b|tutorial|1 hour|10 hours|loop/;
  return list.map((v, i) => {
    const n = v.title.toLowerCase(), c = v.channel.toLowerCase();
    let s = -i * 0.3;
    if (/official (music )?video|music video|\(video\)|official visual/.test(n)) s += 6; else if (/official/.test(n)) s += 2;
    if (/lyric|letra|текст/.test(n)) s -= 6;
    if (/\baudio\b|visuali[sz]er/.test(n)) s -= 3;
    if (bad.test(n) && !bad.test(T)) s -= 6;
    if (A && (c.includes(A) || /vevo/.test(c))) s += 3;
    if (tCore && n.includes(tCore)) s += 3;
    if (duration && v.length) {
      const d = v.length - duration;
      if (d < -15) s -= 3;
      if (d > 240) s -= 4;
    }
    return { ...v, s };
  }).sort((a, b) => b.s - a.s);
}

// ---------- тексты песен (LRCLIB, бесплатно) ----------
function parseLrc(lrc) {
  const lines = [];
  const ts = (m, sec) => Number(m) * 60 + Number(sec);
  for (const raw of lrc.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (!stamps.length) continue;
    const body = raw.replace(/\[[^\]]*\]/g, '');
    // «расширенный» LRC: <мм:сс.сс> перед каждым словом — тайминги для караоке
    let words = null;
    if (/<\d+:\d+(?:\.\d+)?>/.test(body)) {
      words = [];
      for (const m of body.matchAll(/<(\d+):(\d+(?:\.\d+)?)>([^<]*)/g)) {
        const w = m[3].trim();
        if (w) words.push({ t: ts(m[1], m[2]), w });
      }
      if (!words.length) words = null;
    }
    const text = body.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    for (const st of stamps) lines.push(words ? { t: ts(st[1], st[2]), text, words } : { t: ts(st[1], st[2]), text });
  }
  return lines.sort((a, b) => a.t - b.t);
}
async function lrc(pathAndQuery) {
  const r = await fetch('https://lrclib.net' + pathAndQuery, { headers: { 'User-Agent': 'Aura/0.1 (personal music visualizer)' } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('LRCLIB ответил ' + r.status);
  return r.json();
}
function pickLyrics(list, duration) {
  if (!Array.isArray(list) || !list.length) return null;
  const score = (x) => (x.syncedLyrics ? 0 : 1000) + (duration && x.duration ? Math.abs(x.duration - duration) : 50);
  const best = [...list].sort((a, b) => score(a) - score(b))[0];
  if (duration && best.duration && Math.abs(best.duration - duration) > 20) return null;
  return best;
}

// ---------- поиск треков (Deezer — открытый каталог без ключа) ----------
async function deezer(pathAndQuery) {
  const r = await fetch('https://api.deezer.com' + pathAndQuery, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error('Deezer ответил ' + r.status);
  const j = await r.json();
  if (j.error) throw new Error('Deezer: ' + (j.error.message || 'ошибка'));
  return j;
}
const dzTrack = (x) => ({
  id: x.id, title: x.title, artist: (x.artist && x.artist.name) || '',
  album: (x.album && x.album.title) || '', duration: x.duration || 0,
  artwork: (x.album && (x.album.cover_xl || x.album.cover_big || x.album.cover_medium)) || ''
});
async function searchCatalog(q) {
  const enc = encodeURIComponent(q);
  const [t, a] = await Promise.all([deezer(`/search?limit=20&q=${enc}`), deezer(`/search/artist?limit=8&q=${enc}`).catch(() => ({ data: [] }))]);
  return {
    tracks: (t.data || []).map(dzTrack),
    artists: (a.data || []).map((x) => ({ id: x.id, name: x.name, picture: x.picture_big || x.picture_medium || '' }))
  };
}
async function artistTop(id) {
  const j = await deezer(`/artist/${Number(id)}/top?limit=20`);
  return { tracks: (j.data || []).map(dzTrack) };
}
// Ролик для YouTube Music: лучше всего «Artist - Topic» (студийная версия)
async function ytMusicLink(artist, title) {
  const list = await ytSearch(`${artist} ${title}`);
  const A = artist.toLowerCase(), T = title.toLowerCase();
  const scored = list.slice(0, 12).map((v, i) => {
    const n = v.title.toLowerCase(), c = v.channel.toLowerCase();
    let s = -i * 0.4;
    if (/ - topic$/.test(c)) s += 6;
    if (A && c.includes(A.split(/[ ,&]/)[0])) s += 2;
    if (T && n.includes(T)) s += 3;
    if (/sped up|slowed|nightcore|karaoke|cover|reaction|1 hour|remix/.test(n) && !/remix/.test(T)) s -= 5;
    return { ...v, s };
  }).sort((x, y) => y.s - x.s);
  return scored[0] ? `https://music.youtube.com/watch?v=${scored[0].id}` : '';
}
async function appleLink(artist, title) {
  const term = encodeURIComponent(`${artist} ${title}`);
  for (const c of ['ru', 'us']) {
    const r = await fetch(`https://itunes.apple.com/search?media=music&entity=song&limit=5&country=${c}&term=${term}`).catch(() => null);
    const j = r && r.ok ? await r.json().catch(() => null) : null;
    const hit = j && (j.results || []).find((x) => x.trackName && x.trackName.toLowerCase().includes(title.toLowerCase().slice(0, 12)));
    if (hit) return hit.trackViewUrl;
  }
  return '';
}

function createServer({ rendererDir, cacheFile, log = console.log }) {
  let cache = { videos2: {}, lyrics: {} };
  try { cache = Object.assign(cache, JSON.parse(fs.readFileSync(cacheFile, 'utf8'))); } catch {}
  delete cache.videos; // старый формат: 6 кандидатов без запаса
  cache.bad = cache.bad || {}; // id клипов, которые нельзя встроить
  const good = (ids) => ids.filter((id) => !cache.bad[id]);
  let saveTimer;
  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { fs.mkdirSync(path.dirname(cacheFile), { recursive: true }); fs.writeFileSync(cacheFile, JSON.stringify(cache)); }
      catch (e) { log('Не удалось сохранить кэш:', e.message); }
    }, 1000);
  };
  const inflight = new Map();
  const once = (key, fn) => {
    if (inflight.has(key)) return inflight.get(key);
    const p = fn().finally(() => inflight.delete(key));
    inflight.set(key, p);
    return p;
  };

  async function findVideo(rawArtist, rawTitle, duration) {
    const { artist, title } = normalize(rawArtist, rawTitle);
    const key = `${artist}|${title}`.toLowerCase();
    if (cache.videos2[key]) return { ids: good(cache.videos2[key]), cached: true };
    return once('v:' + key, async () => {
      // Официальные клипы лейблов часто запрещают встраивание (ошибка 150),
      // поэтому берём кандидатов с запасом из двух запросов.
      const [a, b] = await Promise.all([
        ytSearch(`${artist} ${title} official music video`).catch(() => []),
        ytSearch(`${artist} ${title}`).catch(() => [])
      ]);
      const seen = new Set();
      const merged = [...a, ...b].filter((v) => !seen.has(v.id) && seen.add(v.id));
      const ids = rankVideos(merged, artist, title, duration).slice(0, 12).map((v) => v.id);
      if (ids.length) { cache.videos2[key] = ids; save(); }
      return { ids: good(ids) };
    });
  }

  // Обложка по названию: Deezer (открытый каталог). Нужна, когда плеер не отдал
  // обложку (Windows, некоторые сайты) или отдал огромной картинкой в тексте.
  cache.covers = cache.covers || {};
  async function findCover(rawArtist, rawTitle) {
    const { artist, cleanTitle } = normalize(rawArtist, rawTitle);
    const key = `${artist}|${cleanTitle}`.toLowerCase();
    if (!cleanTitle) return '';
    if (key in cache.covers) return cache.covers[key];
    return once('c:' + key, async () => {
      const sq = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
      const A = sq(artist.split(/,|&| feat\.? | ft\.? /i)[0]);
      const pick = (list) => {
        const ok = list.filter((x) => !A || sq(x.artist && x.artist.name).includes(A) || A.includes(sq(x.artist && x.artist.name)));
        const x = ok[0] || null;
        return x && x.album ? (x.album.cover_xl || x.album.cover_big || x.album.cover_medium || '') : '';
      };
      let url = '';
      try {
        const q1 = encodeURIComponent(`artist:"${artist}" track:"${cleanTitle}"`);
        url = pick((await deezer(`/search?limit=10&q=${q1}`)).data || []);
        if (!url) url = pick((await deezer(`/search?limit=10&q=${encodeURIComponent(`${artist} ${cleanTitle}`)}`)).data || []);
      } catch { return ''; } // сеть упала — не запоминаем, попробуем позже
      cache.covers[key] = url; save();
      return url;
    });
  }

  async function getLyrics(rawArtist, rawTitle, album, duration) {
    const { artist, title, cleanTitle } = normalize(rawArtist, rawTitle);
    const key = `${artist}|${cleanTitle}`.toLowerCase();
    if (cache.lyrics[key]) return cache.lyrics[key];
    return once('l:' + key, async () => {
      let found = null;
      if (album && duration) {
        const q = new URLSearchParams({ artist_name: artist, track_name: title, album_name: album, duration: String(Math.round(duration)) });
        found = await lrc('/api/get?' + q).catch(() => null);
      }
      for (const t of [...new Set([title, cleanTitle])]) {
        if (found) break;
        found = pickLyrics(await lrc('/api/search?' + new URLSearchParams({ track_name: t, artist_name: artist })), duration);
      }
      if (!found) found = pickLyrics(await lrc('/api/search?' + new URLSearchParams({ q: `${artist} ${cleanTitle}` })), duration);
      const out = found
        ? { synced: found.syncedLyrics ? parseLrc(found.syncedLyrics) : null, plain: found.plainLyrics || null, instrumental: !!found.instrumental }
        : { synced: null, plain: null, notFound: true };
      if (!out.notFound) { cache.lyrics[key] = out; save(); }
      return out;
    });
  }

  const json = (res, obj, code = 200) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(obj));
  };

  async function proxyArt(u, res) {
    if (!u || !/^https:\/\//.test(u)) { res.writeHead(400); return res.end(); }
    const r = await fetch(u, { headers: { 'User-Agent': UA } });
    if (!r.ok) { res.writeHead(502); return res.end(); }
    const buf = Buffer.from(await r.arrayBuffer());
    res.writeHead(200, { 'Content-Type': r.headers.get('content-type') || 'image/jpeg', 'Cache-Control': 'max-age=86400' });
    res.end(buf);
  }

  function serveStatic(p, res) {
    const rel = p === '/' ? 'index.html' : decodeURIComponent(p).replace(/^\/+/, '');
    const file = path.normalize(path.join(rendererDir, rel));
    if (!file.startsWith(path.normalize(rendererDir))) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(data);
    });
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, ORIGIN);
    const q = url.searchParams;
    try {
      if (url.pathname === '/api/video') return json(res, await findVideo(q.get('artist') || '', q.get('title') || '', Number(q.get('duration')) || 0));
      if (url.pathname === '/api/lyrics') return json(res, await getLyrics(q.get('artist') || '', q.get('title') || '', q.get('album') || '', Number(q.get('duration')) || 0));
      if (url.pathname === '/api/video/bad') {
        const id = q.get('id') || '';
        if (/^[\w-]{11}$/.test(id)) { cache.bad[id] = Number(q.get('code')) || 1; save(); }
        return json(res, { ok: true });
      }
      if (url.pathname === '/api/cover') return json(res, { url: await findCover(q.get('artist') || '', q.get('title') || '') });
      if (url.pathname === '/api/search') {
        const term = (q.get('q') || '').trim().slice(0, 200);
        return json(res, term ? await searchCatalog(term) : { tracks: [], artists: [] });
      }
      if (url.pathname === '/api/artist-top') return json(res, await artistTop(q.get('id')));
      if (url.pathname === '/api/play-link') {
        const a = q.get('artist') || '', t = q.get('title') || '', p = q.get('platform') || '';
        const link = p === 'ytmusic' ? await ytMusicLink(a, t) : p === 'apple' ? await appleLink(a, t) : '';
        return json(res, { url: link });
      }
      if (url.pathname === '/api/art') return await proxyArt(q.get('url'), res);
      return serveStatic(url.pathname, res);
    } catch (e) {
      log('Ошибка', url.pathname, e.message);
      if (!res.headersSent) json(res, { error: e.message }, 500); else res.end();
    }
  });

  // ---------- WebSocket: расширение <-> интерфейс ----------
  // Источников два: приложение Spotify (AppleScript) и расширение Chrome.
  // Площадка, выбранная в меню, решает, чей трек показывать и кому слать команды.
  const wss = new WebSocketServer({ noServer: true });
  const ui = new Set(), ext = new Set();
  const cmdHandlers = [];
  const send = (c, o) => { if (c.readyState === 1) c.send(JSON.stringify(o)); };
  const toUi = (o) => { for (const c of ui) send(c, o); };
  const status = () => toUi({ type: 'status', extensions: ext.size });

  let platform = PLATFORMS.includes(cache.platform) ? cache.platform : 'auto';
  const states = { app: null, ext: null };      // последнее состояние каждого источника
  const startedAt = { app: 0, ext: 0 };         // когда источник начал играть
  let shown = null;                             // 'app' | 'ext' | null

  const allowed = (st) => !!st && !st.cleared && !!st.title &&
    (platform === 'auto' || platformOf(st.source) === platform);

  function pick() {
    const c = ['app', 'ext'].filter((k) => allowed(states[k]));
    if (c.length < 2) return c[0] || null;
    const playing = c.filter((k) => states[k].playing);
    if (playing.length === 1) return playing[0];
    // оба играют (или оба на паузе) — берём тот, что включили последним
    if (startedAt.app !== startedAt.ext) return startedAt.app > startedAt.ext ? 'app' : 'ext';
    return shown && c.includes(shown) ? shown : c[0];
  }
  function update(from) {
    const next = pick();
    if (next !== shown || (next && next === from)) {
      shown = next;
      toUi(next ? states[next] : { type: 'state', cleared: true });
    }
  }
  function setState(from, msg) {
    const prev = states[from];
    const sameTrack = prev && !prev.cleared && prev.title === msg.title && prev.artist === msg.artist;
    if (msg.playing && !(sameTrack && prev.playing)) startedAt[from] = Date.now();
    states[from] = msg;
    update(from);
  }
  function route(msg) {
    const toApp = () => { for (const h of cmdHandlers) { try { h(msg); } catch {} } };
    const toExt = () => { for (const c of ext) send(c, msg); };
    if (msg.cmd === 'playItem') {
      const v = msg.value || {};
      if (typeof v.uri === 'string' && v.uri.startsWith('spotify:')) return toApp();
      if (typeof v.search === 'string' && v.search.trim()) return toApp();
      return; // веб-треки открывает main.js по ссылке
    }
    if (shown === 'app') return toApp();
    if (shown === 'ext') return toExt();
    // ничего не играет: «играть» отправляем выбранной площадке
    if (platform === 'spotify-app') toApp();
    else if (platform === 'auto') { if (ext.size) toExt(); else toApp(); }
    else toExt();
  }

  server.on('upgrade', (req, sock, head) => {
    const { pathname } = new URL(req.url, ORIGIN);
    const origin = req.headers.origin || '';
    // Чужие сайты не смогут подключиться и управлять музыкой
    const isExt = pathname === '/ext' && origin.startsWith('chrome-extension://');
    const isUi = pathname === '/ui' && (origin === ORIGIN || origin === `http://localhost:${PORT}`);
    if (!isExt && !isUi) { sock.destroy(); return; }
    wss.handleUpgrade(req, sock, head, (ws) => {
      const group = isExt ? ext : ui;
      group.add(ws);
      ws.on('close', () => { group.delete(ws); status(); });
      ws.on('error', () => {});
      ws.on('message', (buf) => {
        let msg; try { msg = JSON.parse(buf); } catch { return; }
        if (isExt) {
          if (msg.type === 'state') setState('ext', msg);
          else if (msg.type === 'levels' && shown !== 'app') toUi(msg);
        } else if (msg.type === 'cmd') {
          route(msg);
        } else if (msg.type === 'platform' && PLATFORMS.includes(msg.value)) {
          platform = msg.value; cache.platform = platform; save();
          toUi({ type: 'platform', value: platform });
          update(null);
          if (!shown) toUi({ type: 'state', cleared: true });
        }
      });
      if (isUi) {
        send(ws, { type: 'platform', value: platform });
        if (shown) send(ws, states[shown]);
      }
      status();
    });
  });

  return {
    // состояние из приложения Spotify (не из браузера)
    pushState: (msg) => setState('app', msg),
    findCover: (artist, title) => findCover(artist, title).catch(() => ''),
    onCommand: (fn) => cmdHandlers.push(fn),
    getPlatform: () => platform,
    listen: () => new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(PORT, '127.0.0.1', () => resolve(PORT));
    }),
    close: () => server.close()
  };
}

module.exports = { createServer, PORT, PLATFORMS, platformOf, normalize, parseSearchHtml, rankVideos, parseLrc };
