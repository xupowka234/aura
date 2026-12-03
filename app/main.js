'use strict';
const {
  app, BrowserWindow, globalShortcut, ipcMain, screen, shell, dialog, session,
  desktopCapturer, powerMonitor, systemPreferences, Menu
} = require('electron');
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { createServer, PORT } = require('./server');
const { startSpotifyBridge } = require('./spotify-mac');
const { startWindowsBridge } = require('./windows-media');

const HOTKEY = 'CommandOrControl+Shift+A';
// Откуда брать обновления: релизы на GitHub
const REPO = 'xupowka234/aura';
const RELEASES = `https://github.com/${REPO}/releases`;
// Глобальные клавиши управления музыкой (работают, даже когда Aura свёрнута)
const MEDIA_KEYS = { 'Control+Alt+Space': 'play', 'Control+Alt+Right': 'next', 'Control+Alt+Left': 'prev' };
let win = null;
let mini = null;
let cfg = { display: null, screensaver: false, idleMin: 3, autostart: false, shortcuts: true };
let playing = false;

// Звук системы для рамки в такт: на Mac — через ScreenCaptureKit (macOS 13+)
app.commandLine.appendSwitch('enable-features', 'MacLoopbackAudioForScreenShare,MacSckSystemAudioLoopbackOverride');

const startHidden = process.argv.includes('--hidden') ||
  (process.platform === 'darwin' && app.getLoginItemSettings().wasOpenedAtLogin);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showWin());

  app.whenReady().then(async () => {
    const server = createServer({
      rendererDir: path.join(__dirname, 'renderer'),
      cacheFile: path.join(app.getPath('userData'), 'cache.json')
    });
    try {
      await server.listen();
    } catch (e) {
      dialog.showErrorBox('Aura', `Не удалось запустить (порт ${PORT} занят?).\nВозможно, Aura уже открыта.\n${e.message}`);
      app.quit();
      return;
    }
    startSpotifyBridge(server);
    startWindowsBridge(server);
    fixYouTubeReferer();
    allowSystemAudio();
    if (process.platform === 'darwin' && app.dock) app.dock.setIcon(path.join(__dirname, 'renderer', 'icon.png'));
    setupMenu();
    createWindow();
    globalShortcut.register(HOTKEY, toggleWin);
    // экран поменялся (другое разрешение, масштаб системы, второй монитор) — интерфейс пересчитает масштаб
    const notify = () => { if (win) win.webContents.send('aura:display-changed'); };
    screen.on('display-metrics-changed', notify);
    screen.on('display-added', notify);
    screen.on('display-removed', notify);
    applyShortcuts();
    setInterval(screensaverTick, 2000);
    setTimeout(checkUpdate, 8000);
    setInterval(checkUpdate, 6 * 3600 * 1000);
  });

  app.on('activate', () => showWin());
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => globalShortcut.unregisterAll());

  ipcMain.on('aura:hide', () => hideWin());
  ipcMain.on('aura:quit', () => app.quit());
  ipcMain.on('aura:open-platform', (_e, id) => openPlatform(id));
  ipcMain.on('aura:open-url', (_e, url) => openInChrome(url));
  ipcMain.on('aura:settings', (_e, s) => applySettings(s));
  ipcMain.on('aura:playing', (_e, v) => { playing = !!v; });
  ipcMain.on('aura:mini', (_e, on) => toggleMini(on));
  ipcMain.on('aura:mini-cmd', (_e, c) => { if (win) win.webContents.send('aura:key', c); });
  ipcMain.handle('aura:displays', () => screen.getAllDisplays().map((d, i) => ({
    id: d.id, label: `${d.label || 'Экран ' + (i + 1)} — ${d.size.width}×${d.size.height}`,
    primary: d.id === screen.getPrimaryDisplay().id
  })));
  ipcMain.handle('aura:audio-access', () => (process.platform === 'darwin' ? systemPreferences.getMediaAccessStatus('screen') : 'granted'));
  ipcMain.handle('aura:open-privacy', () => {
    if (process.platform === 'darwin') shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
  });
  ipcMain.handle('aura:save-png', (_e, dataUrl, name) => savePng(dataUrl, name));
  ipcMain.handle('aura:info', () => ({ packaged: app.isPackaged, version: app.getVersion(), update: lastUpdate }));
  ipcMain.handle('aura:check-update', () => checkUpdate(true));
  ipcMain.handle('aura:open-release', (_e, url) => {
    const u = String(url || '');
    shell.openExternal(u.startsWith(RELEASES) ? u : RELEASES);
  });
  ipcMain.handle('aura:display-info', () => {
    const d = win ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay();
    return { w: d.size.width, h: d.size.height, sf: d.scaleFactor };
  });
}

// ---------- площадки ----------
const WEB = {
  'spotify-web': 'https://open.spotify.com/',
  ytmusic: 'https://music.youtube.com/',
  soundcloud: 'https://soundcloud.com/discover',
  apple: 'https://music.apple.com/',
  amazon: 'https://music.amazon.com/'
};
const ALLOWED_HOSTS = /^https:\/\/(open\.spotify\.com|music\.youtube\.com|www\.youtube\.com|soundcloud\.com|(beta\.)?music\.apple\.com|music\.amazon\.com|www\.deezer\.com)\//;

function run(cmd, args) {
  return new Promise((resolve) => execFile(cmd, args, { timeout: 8000 }, (err) => resolve(!err)));
}
// Веб-плееры открываем именно в Chrome: там работает расширение Aura
async function openInChrome(url) {
  if (typeof url !== 'string' || !ALLOWED_HOSTS.test(url)) return;
  let ok = false;
  if (process.platform === 'darwin') ok = await run('open', ['-a', 'Google Chrome', url]);
  else if (process.platform === 'win32') ok = !/[&^|<>"%]/.test(url) && await run('cmd', ['/c', 'start', '', 'chrome', url]);
  else ok = await run('google-chrome', [url]);
  if (!ok) shell.openExternal(url);
}
async function openPlatform(id) {
  if (id === 'spotify-app') {
    if (process.platform === 'darwin' && await run('open', ['-a', 'Spotify'])) return;
    shell.openExternal('spotify:').catch(() => openInChrome(WEB['spotify-web']));
    return;
  }
  if (WEB[id]) openInChrome(WEB[id]);
}

// Встроенному плееру YouTube нужен Referer, иначе ошибки 152/153
// («ошибка конфигурации видеоплеера»). Подставляем адрес Aura, если его нет.
function fixYouTubeReferer() {
  const filter = { urls: ['https://www.youtube.com/*', 'https://www.youtube-nocookie.com/*'] };
  session.defaultSession.webRequest.onBeforeSendHeaders(filter, (d, cb) => {
    const h = d.requestHeaders;
    if (!h.Referer && !h.referer) h.Referer = `http://127.0.0.1:${PORT}/`;
    cb({ requestHeaders: h });
  });
}

// Звук системы: интерфейс просит getDisplayMedia, мы отдаём экран + системный звук.
// Видео интерфейс сразу выключает — нужен только звук для рамки.
function allowSystemAudio() {
  session.defaultSession.setDisplayMediaRequestHandler(async (_req, cb) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } });
      if (!sources.length) throw new Error('нет доступа к экрану');
      cb({ video: sources[0], audio: 'loopback' });
    } catch {
      cb({});
    }
  }, { useSystemPicker: false });
}

function savePng(dataUrl, name) {
  const m = /^data:image\/png;base64,(.+)$/.exec(String(dataUrl || ''));
  if (!m) return null;
  const dir = path.join(app.getPath('pictures'), 'Aura');
  fs.mkdirSync(dir, { recursive: true });
  const safe = String(name || 'aura').replace(/[\\/:*?"<>|\n\r]+/g, ' ').trim().slice(0, 80) || 'aura';
  const d = new Date(), pad = (n) => String(n).padStart(2, '0');
  const file = path.join(dir, `${safe} ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}.png`);
  fs.writeFileSync(file, Buffer.from(m[1], 'base64'));
  shell.showItemInFolder(file);
  return file;
}

// ---------- настройки из интерфейса ----------
function applySettings(s) {
  if (!s || typeof s !== 'object') return;
  const prev = cfg;
  cfg = {
    display: s.display == null ? null : Number(s.display),
    screensaver: !!s.screensaver,
    idleMin: Math.min(60, Math.max(1, Number(s.idleMin) || 3)),
    autostart: !!s.autostart,
    shortcuts: s.shortcuts !== false
  };
  if (cfg.display !== prev.display) moveToDisplay();
  if (cfg.autostart !== prev.autostart && app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: cfg.autostart, args: ['--hidden'] });
  }
  if (cfg.shortcuts !== prev.shortcuts) applyShortcuts();
}
function applyShortcuts() {
  for (const k of Object.keys(MEDIA_KEYS)) { try { globalShortcut.unregister(k); } catch {} }
  if (!cfg.shortcuts) return;
  for (const [k, c] of Object.entries(MEDIA_KEYS)) {
    try { globalShortcut.register(k, () => { if (win) win.webContents.send('aura:key', c); }); } catch {}
  }
}
function targetDisplay() {
  return screen.getAllDisplays().find((d) => d.id === cfg.display) || screen.getPrimaryDisplay();
}
function moveToDisplay() {
  if (!win) return;
  const { bounds } = targetDisplay();
  const cur = win.getBounds();
  if (cur.x === bounds.x && cur.y === bounds.y && cur.width === bounds.width) return;
  const wasFull = win.isFullScreen();
  const place = () => {
    win.setBounds(bounds);
    if (wasFull || win.isVisible()) win.setFullScreen(true);
  };
  if (wasFull) { win.once('leave-full-screen', () => setTimeout(place, 300)); win.setFullScreen(false); } else place();
}

// ---------- заставка: показываемся сами, когда компьютер простаивает ----------
let autoShown = false, autoShownAt = 0;
function screensaverTick() {
  if (!win) return;
  const idle = powerMonitor.getSystemIdleTime();
  if (autoShown) {
    if (idle < 2 && Date.now() - autoShownAt > 4000) { autoShown = false; hideWin(); }
    return;
  }
  const visible = win.isVisible() && !win.isMinimized() && win.isFocused();
  if (cfg.screensaver && playing && !visible && !mini && idle >= cfg.idleMin * 60) {
    autoShown = true; autoShownAt = Date.now();
    showWin();
  }
}

// Меню без пункта «Вид»: его масштабирование (Cmd +/−) мешало бы настройке масштаба Aura.
// «Правка» нужна, чтобы в поиске работали Cmd+C / Cmd+V.
function setupMenu() {
  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]));
  } else {
    Menu.setApplicationMenu(null);
  }
}

// ---------- обновления ----------
// Подписи Apple у Aura нет, поэтому macOS не даст ей обновить саму себя.
// Вместо этого раз в 6 часов смотрим последний релиз на GitHub и, если он новее,
// предлагаем скачать его одной кнопкой.
let lastUpdate = null;
const verNum = (v) => String(v || '').replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
function newer(a, b) {
  const x = verNum(a), y = verNum(b);
  for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
  return false;
}
async function checkUpdate(manual = false) {
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Aura-updater' }
    });
    if (!r.ok) return { ok: false, current: app.getVersion() };
    const j = await r.json();
    const latest = String(j.tag_name || '').replace(/^v/, '');
    const url = String(j.html_url || RELEASES);
    const notes = String(j.body || '').slice(0, 600);
    lastUpdate = newer(latest, app.getVersion()) ? { version: latest, url, notes } : null;
    if (lastUpdate && win) win.webContents.send('aura:update', { ...lastUpdate, manual });
    return { ok: true, current: app.getVersion(), latest, update: lastUpdate };
  } catch {
    return { ok: false, current: app.getVersion() };
  }
}

// ---------- окна ----------
function createWindow() {
  const { bounds } = targetDisplay();
  win = new BrowserWindow({
    x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height,
    frame: false, backgroundColor: '#000000', show: false, title: 'Aura',
    icon: path.join(__dirname, 'renderer', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required'
    }
  });
  win.loadURL(`http://127.0.0.1:${PORT}/`);
  win.once('ready-to-show', () => {
    win.setFullScreen(true); // на Mac — настоящий полноэкранный режим, Dock и меню скрыты
    if (!startHidden) win.show();
  });
  // Ссылки открываем в обычном браузере, а не внутри приложения
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`http://127.0.0.1:${PORT}`)) { e.preventDefault(); shell.openExternal(url); }
  });
  win.on('closed', () => { win = null; if (mini) mini.close(); });
}

// Мини-режим: маленькое окно поверх всех с обложкой, строкой текста и кнопками
function toggleMini(on) {
  const want = on == null ? !mini : !!on;
  if (!want) { if (mini) mini.close(); return; }
  if (mini) { mini.show(); return; }
  const { workArea } = targetDisplay();
  const W = 400, H = 132;
  mini = new BrowserWindow({
    x: workArea.x + workArea.width - W - 24, y: workArea.y + workArea.height - H - 24, width: W, height: H,
    frame: false, transparent: true, resizable: false, alwaysOnTop: true, skipTaskbar: true, hasShadow: true,
    fullscreenable: false, title: 'Aura mini', backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true }
  });
  mini.setAlwaysOnTop(true, 'floating');
  mini.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mini.loadURL(`http://localhost:${PORT}/mini.html`); // другой адрес — свой масштаб, не как у главного окна
  mini.on('closed', () => { mini = null; if (win) win.webContents.send('aura:mini-state', false); showWin(); });
  if (win) win.webContents.send('aura:mini-state', true);
  hideWin();
}

function hideWin() {
  if (!win) return;
  if (process.platform === 'darwin') {
    // полноэкранное окно на Mac сначала выводим из полноэкранного режима, иначе остаётся чёрный экран
    if (win.isFullScreen()) { win.once('leave-full-screen', () => win && win.hide()); win.setFullScreen(false); } else win.hide();
  } else win.minimize();
}
function showWin() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  if (!win.isFullScreen()) win.setFullScreen(true);
}
function toggleWin() {
  if (!win) return;
  if (win.isVisible() && !win.isMinimized() && win.isFocused()) hideWin(); else showWin();
}
