'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {publish, validThumbnail} = require('../tools/checked-publication.cjs');
const {providersFromResponse, partitionProviderObservations} = require('../tools/fetch-availability.js');

test('publisher preserves exact output bytes and rejects unexpected paths, types and invalid JSON', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'matchapp-publish-test-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  fs.mkdirSync(path.join(root, 'data'));
  const file = 'data/availability.json';
  const content = JSON.stringify({titles: {'Café': {tmdbId: 1}}}, null, 2);
  publish(root, file, content);
  assert.throws(() => publish(root, file, '{'));
  assert.throws(() => publish(root, file, '{"titles":{"Movie":{"tmdbId":"unverified"}}}'));
  assert.throws(() => publish(root, file, '{"titles":{"Movie":{"tmdbId":42,"regions":{"BR":{"link":"https://example.org/?locale=BR"}}}}}'));
  assert.throws(() => publish(root, file, '[]'));
  assert.throws(() => publish(root, 'data/extra.json', content));
  assert.throws(() => publish(root, 'assets/music-videos/abcdefghijk.jpg', Buffer.alloc(4000)));
  assert.equal(fs.readFileSync(path.join(root, file), 'utf8'), content);
  assert.deepEqual(fs.readdirSync(path.join(root, 'data')), ['availability.json']);
});

test('music thumbnail checks require a complete, bounded JPEG envelope', () => {
  const image = Buffer.alloc(3072);
  image.set([0xff, 0xd8, 0xff]);
  assert.equal(validThumbnail(image), false);
  image.set([0xff, 0xd9], image.length - 2);
  assert.equal(validThumbnail(image), true);
  assert.equal(validThumbnail(image.subarray(0, 20)), false);
  assert.equal(validThumbnail(Buffer.alloc(3 * 1024 * 1024)), false);
});

test('offer records require a TMDB source page and a bounded provider name', () => {
  const checkedAt = new Date().toISOString();
  const record = link => ({results: {BR: {link, flatrate: [{provider_name: 'Provider'}]}}});
  const original = 'https://www.themoviedb.org/movie/123-title/watch?locale=BR';
  const good = providersFromResponse(record(original), checkedAt);
  assert.equal(partitionProviderObservations(good).regions.BR.link, original);
  const different = record('https://other.example/movie/123-title/watch?locale=BR');
  assert.throws(() => partitionProviderObservations(providersFromResponse(different, checkedAt)));
  assert.throws(() => providersFromResponse({results:{BR:{flatrate:[{provider_name:'x'.repeat(257)}]}}}, checkedAt));
});
