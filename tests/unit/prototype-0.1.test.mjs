import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const fixture = readFileSync(new URL('../fixtures/prototype-0.1.html', import.meta.url));
const core = fixture.toString().split('<script>')[1].split('const game=new RobotMission();')[0];
const { RobotMission, LEVEL, cast } = runInNewContext(core + '\n({ RobotMission, LEVEL, cast })');

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} expected near ${expected}`);
}

function drive(game, linear, angular, seconds) {
  let remaining = seconds;
  while (remaining > 0) {
    const dt = Math.min(remaining, 0.02);
    game.drive(linear, angular, dt);
    remaining -= dt;
  }
}

function face(game, heading) {
  const delta = Math.atan2(Math.sin(heading - game.a), Math.cos(heading - game.a));
  drive(game, 0, Math.sign(delta), Math.abs(delta) / 2.25);
  near(Math.sin(game.a - heading), 0);
  near(Math.cos(game.a - heading), 1);
}

function go(game, x, y) {
  const distance = Math.hypot(x - game.x, y - game.y);
  face(game, Math.atan2(y - game.y, x - game.x));
  drive(game, 1, 0, distance / 1.8);
  near(game.x, x);
  near(game.y, y);
}

test('fixture preserves the original Git blob and map', () => {
  const hash = createHash('sha1').update(`blob ${fixture.length}\0`).update(fixture).digest('hex');
  assert.equal(hash, '61cd1ca5e5794f07bf3841bfa767c539ee1b7d86');
  assert.equal(LEVEL.length, 12);
  assert.ok(LEVEL.every(row => row.length === 13));
});

test('ready and reset pose, timer, and camera ray', () => {
  const game = new RobotMission();
  game.drive(1, 0, 0.02);
  assert.equal(game.elapsed, 0);
  game.start();
  near(cast(game.x, game.y, game.a).d, 1.2);
  drive(game, 1, 0, 0.5);
  near(game.y, 9.3);
  drive(game, 0, 1, 0.2);
  near(game.a, -Math.PI / 2 + 0.45);
  near(game.elapsed, 0.7);
  game.reset();
  assert.equal(game.phase, 'ready');
  near(game.x, 2.5);
  near(game.y, 10.2);
  near(game.a, -Math.PI / 2);
  assert.equal(game.elapsed, 0);
  assert.equal(game.carrying, false);
});

test('robot slides along a wall when the X component is blocked', () => {
  const game = new RobotMission();
  game.start();
  go(game, 1.21, 10.2);
  face(game, -3 * Math.PI / 4);
  game.drive(1, 0, 0.04);
  near(game.x, 1.21);
  near(game.y, 10.2 - 1.8 * 0.04 / Math.sqrt(2));
});

test('line of sight blocks recovery even in range and facing the target', () => {
  const game = new RobotMission();
  game.start();
  // Add a corner wall between two open cells to isolate the sight check.
  const originalRow = LEVEL[2];
  LEVEL[2] = originalRow.slice(0, 10) + '1' + originalRow.slice(11);
  try {
    game.x = 9.75;
    game.y = 2.5;
    game.a = Math.atan2(-0.8, 0.75);
    assert.equal(game.canRecover(), false);
    game.recover();
    assert.equal(game.carrying, false);
  } finally {
    LEVEL[2] = originalRow;
  }
});

test('drive a full rescue, reject poor facing, and auto-deliver at home', () => {
  const game = new RobotMission();
  game.start();
  game.recover();
  assert.equal(game.carrying, false);
  for (const [x, y] of [[2.5, 9.5], [11.5, 9.5], [11.5, 7.5], [9.5, 7.5], [9.5, 1.7]]) {
    go(game, x, y);
  }
  game.recover();
  assert.equal(game.carrying, false);
  face(game, 0);
  assert.equal(game.canRecover(), true);
  game.recover();
  assert.equal(game.carrying, true);
  assert.equal(game.phase, 'running');
  for (const [x, y] of [[9.5, 7.5], [11.5, 7.5], [11.5, 9.5], [3.5, 9.5], [3.5, 10.2]]) {
    go(game, x, y);
  }
  face(game, Math.PI);
  drive(game, 1, 0, 2);
  assert.equal(game.phase, 'complete');
  assert.ok(Math.hypot(game.x - 2.5, game.y - 10.2) < 0.85);
  const elapsed = game.elapsed;
  drive(game, 1, 0, 0.1);
  assert.equal(game.elapsed, elapsed);
});
