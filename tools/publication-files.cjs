'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Avoid testing a path and opening it again. Read the already-open regular file.
function readOptional(file, encoding = 'utf8') {
  let handle;
  try {
    handle = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0));
  } catch (err) {
    if (err.code === 'ENOENT') return undefined;
    throw err;
  }
  try {
    if (!fs.fstatSync(handle).isFile()) throw Error('Expected a regular file: ' + file);
    return fs.readFileSync(handle, encoding);
  } finally { fs.closeSync(handle); }
}

// Publish complete bytes in the same filesystem. A failed write leaves the old file intact.
function publish(file, bytes) {
  const dir = fs.mkdtempSync(path.join(path.dirname(file), '.publish-'));
  const staged = path.join(dir, 'content');
  try {
    fs.writeFileSync(staged, bytes, {flag: 'wx', mode: 0o644});
    fs.renameSync(staged, file);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
}
module.exports = {readOptional, publish};
