// What electron-builder packs with: package.json's `build`, and where the
// engine comes from. Always given by name (`--config scripts/packaging.cjs`);
// without it there is no address for castLabs' engine, and packing stops.
//
// electron-builder downloads the engine itself, and would check it against a
// list lying beside it on the same page: whoever could replace the one could
// replace the other. castLabs' `electron` package carries the checksums of
// its own engine files, and package-lock.json pins that package to a commit,
// so those are what the download is held to. They come along with each engine
// update; there is nothing to write down by hand.
const { build } = require('../package.json');
const checksums = require('electron/checksums.json');
const { version } = require('electron/package.json');

const engines = ['linux-x64', 'linux-arm64', 'win32-x64', 'win32-arm64'];
for (const engine of engines) {
  const file = `electron-v${version}-${engine}.zip`;
  if (!/^[0-9a-f]{64}$/.test(checksums[file] ?? '')) throw new Error(`No checksum for the engine ${file}`);
}

// Where the engine is had from goes by the downloader's own variable:
// electron-builder 26.18 forgets `checksums` when `mirrorOptions` is given
// beside it, and forgets a plain `mirror` when `checksums` is.
process.env.ELECTRON_MIRROR = 'https://github.com/castlabs/electron-releases/releases/download/';

module.exports = { ...build, electronDownload: { checksums } };
