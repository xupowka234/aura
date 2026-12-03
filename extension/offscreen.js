// Слушает звук вкладки, считает 24 частотные полосы ~30 раз в секунду.
let ctx = null, stream = null, timer = null;

chrome.runtime.onMessage.addListener((m) => {
  if (!m || m.target !== 'offscreen') return;
  if (m.type === 'start') start(m.streamId).catch((e) => console.warn('Aura capture', e));
  if (m.type === 'stop') stop();
});

async function start(id) {
  stop();
  stream = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: id } },
    video: false
  });
  ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(stream);
  src.connect(ctx.destination); // чтобы музыку было слышно
  const an = ctx.createAnalyser();
  an.fftSize = 2048;
  an.smoothingTimeConstant = 0.55;
  src.connect(an);
  const data = new Uint8Array(an.frequencyBinCount);

  const N = 24, ny = ctx.sampleRate / 2, edges = [];
  for (let i = 0; i <= N; i++) {
    const f = 30 * Math.pow(14000 / 30, i / N);
    edges.push(Math.max(1, Math.round((f / ny) * an.frequencyBinCount)));
  }
  timer = setInterval(() => {
    an.getByteFrequencyData(data);
    const bands = [];
    for (let i = 0; i < N; i++) {
      const a = edges[i], b = Math.max(edges[i + 1], a + 1);
      let s = 0; for (let k = a; k < b; k++) s += data[k];
      bands.push(Math.round(s / (b - a)));
    }
    chrome.runtime.sendMessage({ type: 'levels', bands }).catch(() => {});
  }, 33);

  stream.getAudioTracks()[0].onended = () => {
    stop();
    chrome.runtime.sendMessage({ type: 'capture-ended' }).catch(() => {});
  };
}

function stop() {
  clearInterval(timer); timer = null;
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null;
  if (ctx) ctx.close();
  ctx = null;
}
