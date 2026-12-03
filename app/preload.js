const { contextBridge, ipcRenderer, webFrame } = require('electron');

contextBridge.exposeInMainWorld('aura', {
  hide: () => ipcRenderer.send('aura:hide'),
  quit: () => ipcRenderer.send('aura:quit'),
  openPlatform: (id) => ipcRenderer.send('aura:open-platform', id),
  openUrl: (url) => ipcRenderer.send('aura:open-url', url),
  settings: (s) => ipcRenderer.send('aura:settings', s),
  setPlaying: (v) => ipcRenderer.send('aura:playing', !!v),
  mini: (on) => ipcRenderer.send('aura:mini', on),
  miniCmd: (c) => ipcRenderer.send('aura:mini-cmd', c),
  displays: () => ipcRenderer.invoke('aura:displays'),
  audioAccess: () => ipcRenderer.invoke('aura:audio-access'),
  openPrivacy: () => ipcRenderer.invoke('aura:open-privacy'),
  savePng: (dataUrl, name) => ipcRenderer.invoke('aura:save-png', dataUrl, name),
  info: () => ipcRenderer.invoke('aura:info'),
  onKey: (fn) => ipcRenderer.on('aura:key', (_e, c) => fn(c)),
  onMiniState: (fn) => ipcRenderer.on('aura:mini-state', (_e, v) => fn(!!v)),
  setZoom: (z) => webFrame.setZoomFactor(Math.min(3, Math.max(0.4, Number(z) || 1))),
  displayInfo: () => ipcRenderer.invoke('aura:display-info'),
  onDisplayChanged: (fn) => ipcRenderer.on('aura:display-changed', () => fn()),
  checkUpdate: () => ipcRenderer.invoke('aura:check-update'),
  openRelease: (url) => ipcRenderer.invoke('aura:open-release', url),
  onUpdate: (fn) => ipcRenderer.on('aura:update', (_e, u) => fn(u)),
  platform: process.platform
});
