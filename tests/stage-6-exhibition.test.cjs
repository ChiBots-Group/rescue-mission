const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

test('exhibition ends at the time limit and preserves a completed result', () => {
  const source = readFileSync(require.resolve('../src/browser.js'), 'utf8');
  const helper = source.slice(source.indexOf('function exhibitionOutcome('), source.indexOf('function exhibitionTouch('));
  const outcome = runInNewContext(helper + '; exhibitionOutcome');
  assert.equal(outcome({ phase: 'running', elapsed: 9.9 }, 10), null);
  assert.equal(outcome({ phase: 'running', elapsed: 10 }, 10), 'failed');
  assert.equal(outcome({ phase: 'failed', elapsed: 3 }, 10), 'failed');
  assert.equal(outcome({ phase: 'complete', elapsed: 10 }, 10), 'complete');
});

test('exhibition settings and attract controls are bundled in the portable page', () => {
  const html = readFileSync(require.resolve('../src/foundation.template.html'), 'utf8');
  for (const id of ['enter-exhibition', 'exhibition-mission', 'exhibition-limit', 'exhibition-idle',
    'exhibition-fullscreen', 'exhibition-start', 'exhibition-attract', 'exhibition-exit']) {
    assert.ok(html.includes('id="' + id + '"'));
  }
});

