'use strict';
// Доустанавливает Electron, если его штатный распаковщик не справился.
// На новых Node (26+) extract-zip внутри electron/install.js молча обрывается:
// архив скачан, но распакован не до конца и нет path.txt — `npm start` падает.
// Здесь берём тот же архив (из кэша @electron/get) и распаковываем системным
// инструментом: ditto на Mac, tar на Windows 10+, unzip на Linux.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const electronDir = path.dirname(require.resolve('electron/package.json'));
const { version } = require('electron/package.json');
const distDir = path.join(electronDir, 'dist');
const platformPath = {
  darwin: 'Electron.app/Contents/MacOS/Electron',
  win32: 'electron.exe',
  linux: 'electron'
}[process.platform];

function installed() {
  try {
    const p = fs.readFileSync(path.join(electronDir, 'path.txt'), 'utf8');
    if (p !== platformPath) return false;
    const fw = path.join(distDir, 'Electron.app/Contents/Frameworks/Electron Framework.framework');
    return fs.existsSync(path.join(distDir, p)) && (process.platform !== 'darwin' || fs.existsSync(fw));
  } catch { return false; }
}

async function main() {
  if (!platformPath || process.env.ELECTRON_SKIP_BINARY_DOWNLOAD) return;
  if (installed()) return;
  console.log(`Aura: доустанавливаю Electron ${version}…`);
  const { downloadArtifact } = require('@electron/get');
  const zip = await downloadArtifact({
    version, artifactName: 'electron',
    platform: process.env.npm_config_platform || process.platform,
    arch: process.env.npm_config_arch || process.arch,
    force: false
  });
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(distDir, { recursive: true });
  if (process.platform === 'darwin') execFileSync('ditto', ['-x', '-k', zip, distDir], { stdio: 'inherit' });
  else if (process.platform === 'win32') execFileSync('tar', ['-xf', zip, '-C', distDir], { stdio: 'inherit' });
  else execFileSync('unzip', ['-q', '-o', zip, '-d', distDir], { stdio: 'inherit' });
  fs.writeFileSync(path.join(electronDir, 'path.txt'), platformPath);
  if (!installed()) throw new Error('после распаковки Electron так и не найден');
  console.log('Aura: Electron готов.');
}

main().catch((e) => {
  console.error('Aura: не удалось доустановить Electron:', e.message);
  process.exit(1);
});
