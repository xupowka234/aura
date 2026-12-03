'use strict';
// Читает трек из приложения Spotify на Mac через AppleScript и управляет им.
const { execFile } = require('child_process');

const READ = `
if application "Spotify" is running then
  tell application "Spotify"
    try
      set t to current track
      set p to player position
      return (player state as string) & linefeed & (name of t) & linefeed & (artist of t) & linefeed & (album of t) & linefeed & (duration of t) & linefeed & (p as string) & linefeed & (artwork url of t) & linefeed & (id of t)
    on error
      return "none"
    end try
  end tell
else
  return "off"
end if`;

function osa(script) {
  return new Promise((resolve) => {
    execFile('osascript', ['-e', script], { timeout: 4000 }, (err, out) => resolve(err ? null : String(out).trim()));
  });
}

function startSpotifyBridge(server) {
  if (process.platform !== 'darwin') return;
  let active = false;
  let busy = false;
  let lastPlayingAt = 0;

  setInterval(async () => {
    if (busy) return;
    busy = true;
    const out = await osa(READ);
    busy = false;
    if (!out || out === 'off' || out === 'none') {
      if (active) { active = false; server.pushState({ type: 'state', cleared: true }); }
      return;
    }
    const [state, title, artist, album, durMs, pos, artwork, uri] = out.split('\n');
    const playing = state === 'playing';
    if (playing) lastPlayingAt = Date.now();
    // если Spotify на паузе больше 10 минут — не перехватываем экран у браузера
    if (!playing && Date.now() - lastPlayingAt > 10 * 60 * 1000 && !active) return;
    active = true;
    server.pushState({
      type: 'state', source: 'spotify-app', title, artist, album,
      artwork: artwork || '', uri: uri || '', duration: (Number(durMs) || 0) / 1000,
      position: Number(String(pos).replace(',', '.')) || 0, playing
    });
  }, 1000);

  server.onCommand(async (msg) => {
    if (msg.cmd === 'playItem') {
      const uri = msg.value && msg.value.uri;
      if (/^spotify:(track|episode):[A-Za-z0-9]+$/.test(uri || '')) await osa(`tell application "Spotify" to play track "${uri}"`);
      // поиск: Spotify сам включает первый найденный трек
      const q = String((msg.value && msg.value.search) || '').replace(/["\\:\r\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150);
      if (!uri && q) await osa(`tell application "Spotify" to play track "spotify:search:${q}"`);
      return;
    }
    // выбрана площадка «Spotify», но он ещё не играет — запустим
    if (!active) { if (msg.cmd === 'play') await osa('tell application "Spotify" to play'); return; }
    const map = { play: 'play', pause: 'pause', next: 'next track', prev: 'previous track' };
    if (map[msg.cmd]) await osa(`tell application "Spotify" to ${map[msg.cmd]}`);
    else if (msg.cmd === 'seek' && Number.isFinite(msg.value)) await osa(`tell application "Spotify" to set player position to ${Number(msg.value).toFixed(2)}`);
  });
}

module.exports = { startSpotifyBridge };
