'use strict';
// Windows: читаем трек из системной панели «Сейчас играет» (Global System Media
// Transport Controls) — так видно приложение Spotify, Яндекс Музыку и другие
// плееры без расширения. Работает через встроенный PowerShell, без установки.
const { spawn, execFile } = require('child_process');

const PRELUDE = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation` + '`' + String.raw`1' })[0]
function Await($op, [Type]$t) { $task = $asTask.MakeGenericMethod($t).Invoke($null, @($op)); $null = $task.Wait(-1); $task.Result }
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType=WindowsRuntime]
$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
function Pick() {
  $all = @($mgr.GetSessions()) | Where-Object { $_.SourceAppUserModelId -notmatch '(?i)chrome|msedge|firefox|brave|opera|vivaldi' }
  $p = $all | Where-Object { $_.GetPlaybackInfo().PlaybackStatus -eq 'Playing' } | Select-Object -First 1
  if ($p) { return $p }
  return $all | Select-Object -First 1
}
`;

const WATCH = PRELUDE + String.raw`
$lastKey = ''; $art = ''
while ($true) {
  try {
    $s = Pick
    if (-not $s) { '{"none":true}' } else {
      $props = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
      $tl = $s.GetTimelineProperties(); $pb = $s.GetPlaybackInfo()
      $playing = ($pb.PlaybackStatus -eq 'Playing')
      $pos = $tl.Position.TotalSeconds
      if ($playing) { $pos += ([DateTimeOffset]::Now - $tl.LastUpdatedTime).TotalSeconds }
      $key = "$($props.Artist)|$($props.Title)"
      if ($key -ne $lastKey) {
        $lastKey = $key; $art = ''
        try {
          if ($props.Thumbnail) {
            $st = Await ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
            $r = [Windows.Storage.Streams.DataReader]::new($st)
            $n = Await ($r.LoadAsync([uint32]$st.Size)) ([uint32])
            $b = New-Object byte[] $n; $r.ReadBytes($b)
            $art = 'data:image/jpeg;base64,' + [Convert]::ToBase64String($b)
          }
        } catch { $art = '' }
      }
      [pscustomobject]@{ app = $s.SourceAppUserModelId; title = $props.Title; artist = $props.Artist; album = $props.AlbumTitle;
        duration = $tl.EndTime.TotalSeconds; position = $pos; playing = $playing; artwork = $art } | ConvertTo-Json -Compress
    }
  } catch { '{"error":' + (ConvertTo-Json -Compress "$_") + '}' }
  Start-Sleep -Milliseconds 1000
}
`;

const control = (body) => PRELUDE + `\n$s = Pick\nif ($s) { ${body} }\n`;
const CMDS = {
  play: control('$null = Await ($s.TryPlayAsync()) ([bool])'),
  pause: control('$null = Await ($s.TryPauseAsync()) ([bool])'),
  next: control('$null = Await ($s.TrySkipNextAsync()) ([bool])'),
  prev: control('$null = Await ($s.TrySkipPreviousAsync()) ([bool])')
};
const seekCmd = (sec) => control(`$null = Await ($s.TryChangePlaybackPositionAsync([long](${Number(sec).toFixed(3)} * 10000000))) ([bool])`);
const encode = (script) => Buffer.from(script, 'utf16le').toString('base64');
const psArgs = (script) => ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encode(script)];

function startWindowsBridge(server, log = console.log) {
  if (process.platform !== 'win32') return;
  let active = false;
  let lastArt = '', lastKey = '';

  function watch() {
    const ps = spawn('powershell.exe', psArgs(WATCH), { windowsHide: true });
    let buf = '';
    ps.stdout.setEncoding('utf8');
    ps.stdout.on('data', (chunk) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith('{')) continue;
        let m; try { m = JSON.parse(line); } catch { continue; }
        if (m.error) { log('Aura/Windows:', m.error); continue; }
        if (m.none || !m.title) {
          if (active) { active = false; server.pushState({ type: 'state', cleared: true }); }
          continue;
        }
        const key = `${m.artist}|${m.title}`;
        if (key !== lastKey) {
          lastKey = key; lastArt = '';
          // обложку из системной панели заменяем на ссылку из каталога: она чётче,
          // легче и сохраняется в «Недавно играло»
          const k = key;
          if (server.findCover) server.findCover(m.artist || '', m.title).then((u) => { if (u && k === lastKey) lastArt = u; });
        }
        if (m.artwork && !/^https?:/.test(lastArt)) lastArt = m.artwork;
        active = true;
        server.pushState({
          type: 'state', source: /spotify/i.test(m.app || '') ? 'spotify-app' : 'system',
          title: m.title, artist: m.artist || '', album: m.album || '', artwork: lastArt,
          duration: Number(m.duration) || 0, position: Number(m.position) || 0, playing: !!m.playing
        });
      }
    });
    ps.on('error', (e) => log('Aura/Windows: PowerShell не запустился:', e.message));
    ps.on('exit', () => setTimeout(watch, 3000)); // упал — перезапускаем
  }
  watch();

  const runPs = (script) => new Promise((res) => execFile('powershell.exe', psArgs(script), { windowsHide: true, timeout: 8000 }, () => res()));
  server.onCommand(async (msg) => {
    if (msg.cmd === 'playItem') {
      const q = String((msg.value && msg.value.search) || '').replace(/["\\:\r\n&^|<>%]/g, ' ').trim().slice(0, 150);
      const uri = msg.value && msg.value.uri;
      const target = /^spotify:(track|episode):[A-Za-z0-9]+$/.test(uri || '') ? uri : q ? `spotify:search:${q}` : '';
      if (target) execFile('explorer.exe', [target], { windowsHide: true }, () => {});
      return;
    }
    if (!active) return;
    if (CMDS[msg.cmd]) await runPs(CMDS[msg.cmd]);
    else if (msg.cmd === 'seek' && Number.isFinite(msg.value)) await runPs(seekCmd(msg.value));
  });
}

module.exports = { startWindowsBridge };
