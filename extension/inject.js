// Работает внутри страницы плеера. Узнаёт трек через Media Session API
// (его используют Spotify, YouTube Music, SoundCloud и др.) и умеет нажимать
// их же кнопки «пауза / дальше / назад / перемотка».
(() => {
  if (window.__auraInjected) return;
  window.__auraInjected = true;
  const ms = navigator.mediaSession;
  if (!ms) return;

  const handlers = {};
  const origSet = ms.setActionHandler.bind(ms);
  ms.setActionHandler = (action, h) => { handlers[action] = h; return origSet(action, h); };

  let posState = null, posAt = 0;
  if (ms.setPositionState) {
    const origPos = ms.setPositionState.bind(ms);
    ms.setPositionState = (s) => { posState = s ? { ...s } : null; posAt = performance.now(); return origPos(s); };
  }

  const medias = new Set();
  const origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...a) { medias.add(this); return origPlay.apply(this, a); };

  function activeMedia() {
    let fallback = null;
    const all = [...medias, ...document.querySelectorAll('video, audio')];
    for (const m of all) {
      if (!m.paused && m.duration > 0) return m;
      if (!fallback && m.duration > 0) fallback = m;
    }
    return fallback;
  }
  function isPlaying() {
    if (ms.playbackState === 'playing') return true;
    if (ms.playbackState === 'paused') return false;
    const m = activeMedia();
    return !!(m && !m.paused);
  }
  function artwork(md) {
    const list = (md && md.artwork) || [];
    if (!list.length) return '';
    const size = (a) => Math.max(0, ...String(a.sizes || '0x0').split(/\s+/).map((s) => parseInt(s, 10) || 0));
    const best = [...list].sort((a, b) => size(b) - size(a))[0];
    try { return new URL(best.src, location.href).href; } catch { return best.src || ''; }
  }
  function snapshot() {
    const md = ms.metadata;
    if (!md || !md.title) return null;
    const playing = isPlaying();
    let position = 0, duration = 0;
    if (posState && posState.duration) {
      duration = posState.duration;
      const rate = playing ? (posState.playbackRate || 1) : 0;
      position = Math.min(duration, (posState.position || 0) + rate * (performance.now() - posAt) / 1000);
    } else {
      const m = activeMedia();
      if (m && isFinite(m.duration)) { duration = m.duration; position = m.currentTime; }
    }
    return { title: md.title, artist: md.artist || '', album: md.album || '', artwork: artwork(md), position, duration, playing };
  }

  let lastSig = '', lastSent = 0;
  // реклама на YouTube / YouTube Music тоже пишет Media Session — её не передаём
  const adShowing = () => !!document.querySelector('.ad-showing, .ytp-ad-player-overlay, ytmusic-player[ad-playing]');
  function push(force) {
    if (adShowing()) return;
    const s = snapshot();
    const sig = s ? `${s.title}|${s.artist}|${s.playing}|${s.artwork}` : 'none';
    const now = performance.now();
    if (!force && sig === lastSig && now - lastSent < 1000) return;
    if (!s && lastSig === 'none') return;
    lastSig = sig; lastSent = now;
    window.postMessage({ __aura: 'state', ...(s || { cleared: true }) }, '*');
  }
  setInterval(() => push(false), 250);

  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || !e.data.__auraCmd) return;
    const c = e.data.__auraCmd, v = e.data.value, m = activeMedia();
    const call = (a, extra) => {
      const h = handlers[a];
      if (typeof h !== 'function') return false;
      try { h({ action: a, ...extra }); return true; } catch { return false; }
    };
    if (c === 'play') { if (!call('play') && m) m.play(); }
    else if (c === 'pause') { if (!call('pause') && m) m.pause(); }
    else if (c === 'next') call('nexttrack');
    else if (c === 'prev') call('previoustrack');
    else if (c === 'seek') { if (!call('seekto', { seekTime: v, fastSeek: false }) && m) m.currentTime = v; }
    setTimeout(() => push(true), 200);
    setTimeout(() => push(true), 800);
  });
})();
