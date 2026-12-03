'use strict';
// afterPack для electron-builder: подписываем Mac-приложение «ad-hoc» (без
// платного сертификата Apple). Без подписи macOS на M-чипах не запускает
// изменённый Electron и пишет, что приложение «повреждено».
//
// Важно: обычная ad-hoc подпись привязана к отпечатку (cdhash) сборки, и после
// каждой пересборки macOS «забывает» выданные разрешения (запись экрана и звука,
// управление Spotify). Поэтому главному приложению задаём требование по
// идентификатору — разрешения переживают обновления Aura.
const { execFileSync } = require('child_process');
const path = require('path');

exports.default = async function afterPack(ctx) {
  if (ctx.electronPlatformName !== 'darwin') return;
  const app = path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.app`);
  const id = ctx.packager.appInfo.id;
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
  execFileSync('codesign', ['--force', '--sign', '-', `-r=designated => identifier "${id}"`, app], { stdio: 'inherit' });
  console.log('  • ad-hoc подпись готова', app);
};
