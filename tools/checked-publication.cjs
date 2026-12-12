'use strict';

const fs = require('node:fs');
const path = require('node:path');

const targets = new Map([
  ['data/availability.json', 16 * 1024 * 1024],
  ['kids/artwork.json', 2 * 1024 * 1024],
  ['trending/this-week/index.html', 4 * 1024 * 1024],
  ['artifacts/live-smoke/report.json', 16 * 1024 * 1024]
]);

// Publish only an expected data file or a verified, size-bounded YouTube poster.
// Stage beside the destination so failures preserve the last good file and a
// pre-existing link at the destination can never be followed during the write.
function publish(root, relative, data) {
  if (/^assets\/music-videos\/[\w-]{11}\.jpg$/.test(relative)) {
    if (!validThumbnail(data)) throw Error('Invalid music video thumbnail');
  } else {
    const limit = targets.get(relative);
    if (!limit || typeof data !== 'string' || !data || Buffer.byteLength(data) > limit)
      throw Error('Unexpected publication path or size');
    if (relative.endsWith('.json')) {
      const value = JSON.parse(data);
      if (!value || typeof value !== 'object' || Array.isArray(value))
        throw Error('Expected a JSON object');
    } else if (!/^<!doctype html>/i.test(data) || !/<\/html>\s*$/i.test(data)) {
      throw Error('Incomplete trending page');
    }
  }
  const base = fs.realpathSync(root);
  const output = path.join(base, relative);
  const parent = path.dirname(output);
  if (fs.realpathSync(parent) !== parent) throw Error('Unexpected output directory alias');
  const staging = fs.mkdtempSync(path.join(parent, '.matchapp-publish-'));
  const temporary = path.join(staging, 'content');
  try {
    fs.writeFileSync(temporary, data, {flag: 'wx', mode: relative.startsWith('artifacts/') ? 0o600 : 0o644});
    fs.renameSync(temporary, output);
  } finally {
    fs.rmSync(staging, {recursive: true, force: true});
  }
}

function validThumbnail(data) {
  return Buffer.isBuffer(data) && data.length >= 3000 && data.length <= 2 * 1024 * 1024 &&
    data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff &&
    data.at(-2) === 0xff && data.at(-1) === 0xd9;
}

module.exports = {publish, validThumbnail};
