// Мост между страницей плеера и фоном расширения.
window.addEventListener('message', (e) => {
  if (e.source !== window || !e.data || e.data.__aura !== 'state') return;
  const { __aura, ...s } = e.data;
  try { chrome.runtime.sendMessage({ type: 'state', source: location.hostname, page: location.href, ...s }); } catch {}
});

chrome.runtime.onMessage.addListener((m) => {
  if (m && m.type === 'cmd') window.postMessage({ __auraCmd: m.cmd, value: m.value }, '*');
});
