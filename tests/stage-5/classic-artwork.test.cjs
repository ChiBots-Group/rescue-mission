const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { builtInArtwork } = require('../../src/artwork-library.js');
const { inspectArtwork } = require('../../src/mission-artwork.js');

test('Classic illustrations have distinct pixels and historical provenance', () => {
  const classic = builtInArtwork.assets.filter(asset => asset.library === 'classic-inspired');
  assert.equal(classic.length, 8);
  for (const art of classic) {
    const generic = builtInArtwork.assets.find(asset => asset.id === 'generic-starter/' + art.usage);
    assert.notEqual(art.data, generic.data);
    assert.match(art.provenance, /Original pixel illustration/);
    assert.match(art.provenance, /No source pixels reused/);
    assert.ok(art.creator && art.license);
    const image = inspectArtwork(Uint8Array.from(Buffer.from(art.data, 'base64')));
    assert.deepEqual([image.width, image.height], [16, 16]);
  }
});

test('portable build embeds decorative mission backgrounds', () => {
  const html = readFileSync('dist/foundation/index.html', 'utf8');
  assert.doesNotMatch(html, /\/\* MISSION_CARD_ART \*\//);
  assert.match(html, /data:image\/svg\+xml,/);
  for (const id of ['training/recovery', 'two-floor-preview', 'navigation-challenge', 'provisional-classic']) {
    assert.ok(html.includes('.mission-card[data-mission="' + id + '"]'));
  }
  assert.match(html, /button\.setAttribute\('data-mission', id\)/);
  assert.match(html, /forced-colors:active/);
});
