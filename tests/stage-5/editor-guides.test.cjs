const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '../../src', name), 'utf8');
const html = read('foundation.template.html');
const browser = read('browser.js');
const editor = read('editor.js');

test('mission picker appends the shared ZIP action after generated missions', () => {
  assert.match(browser, /cards\.append\(openPackageCard\)/);
  assert.match(html, /id="mission-cards"[^>]*>\s*<button id="open-package-card"/);
});

test('settings layout and robot previews have live controls and both gripper states', () => {
  for (const id of ['layout-preview-caption', 'robot-grip-drawing', 'robot-grip-image', 'preview-grip-open', 'preview-grip-closed']) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
  assert.match(browser, /updateLayoutPreview\(\)/);
  assert.match(editor, /function updateRobotPreview\(\)/);
  assert.match(editor, /robotGripImages\[previewGripState\]/);
});

test('creation and navigation guides cover sharing and a U-shaped room', () => {
  assert.match(html, /Navigation quick start/);
  assert.match(html, /Save, load and share/);
  assert.match(html, /###\s*#####/);
  assert.match(html, /About this reconstruction/);
});
