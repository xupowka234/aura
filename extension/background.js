// Держит связь с приложением Aura (ws://127.0.0.1:47823) и передаёт туда трек и звук.
const WS_URL = 'ws://127.0.0.1:47823/ext';
let ws = null;
let activeTab = null;
let lastState = null;
let capturingTab = null;
let retry = null;

function connect() {
  if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
  try { ws = new WebSocket(WS_URL); } catch { return; }
  ws.onopen = () => { if (lastState) send(lastState); };
  ws.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.type === 'cmd' && activeTab != null) {
      chrome.tabs.sendMessage(activeTab, { type: 'cmd', cmd: m.cmd, value: m.value }).catch(() => {});
    }
  };
  ws.onclose = () => { ws = null; clearTimeout(retry); retry = setTimeout(connect, 2000); };
  ws.onerror = () => {};
}
function send(o) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(o));
  else connect();
}

chrome.alarms.create('aura-keepalive', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(() => connect());
chrome.runtime.onStartup.addListener(connect);
chrome.runtime.onInstalled.addListener(connect);
connect();

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || msg.target === 'offscreen') return;
  if (msg.type === 'state' && sender.tab) {
    const tabId = sender.tab.id;
    // Главная вкладка — та, где сейчас играет музыка
    if (msg.playing || activeTab === null || activeTab === tabId) {
      activeTab = tabId;
      lastState = { ...msg, tabId };
      send(lastState);
    }
  } else if (msg.type === 'levels') {
    send(msg);
  } else if (msg.type === 'capture-ended') {
    capturingTab = null;
    chrome.action.setBadgeText({ text: '' });
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabId === activeTab) {
    activeTab = null;
    lastState = { type: 'state', cleared: true };
    send(lastState);
  }
});

// Клик по иконке: слушаем звук этой вкладки, чтобы рамка двигалась в такт
chrome.action.onClicked.addListener(async (tab) => {
  if (capturingTab === tab.id) {
    await chrome.runtime.sendMessage({ target: 'offscreen', type: 'stop' }).catch(() => {});
    capturingTab = null;
    chrome.action.setBadgeText({ text: '' });
    return;
  }
  try {
    const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
    if (!(await chrome.offscreen.hasDocument())) {
      await chrome.offscreen.createDocument({
        url: 'offscreen.html', reasons: ['USER_MEDIA'], justification: 'Анализ звука вкладки для подсветки в такт музыке'
      });
    }
    await chrome.runtime.sendMessage({ target: 'offscreen', type: 'start', streamId });
    capturingTab = tab.id;
    chrome.action.setBadgeText({ text: 'ON' });
    chrome.action.setBadgeBackgroundColor({ color: '#ff3d8b' });
  } catch (e) {
    console.warn('Aura: не удалось захватить звук', e);
    chrome.action.setBadgeText({ text: '!' });
  }
});
