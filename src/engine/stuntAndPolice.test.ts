import test from 'node:test';
import assert from 'node:assert/strict';
import { generateStuntRamps, queryStuntRampSurface } from './stuntJumpManager';
import { stepPoliceUnitAI } from './policeAi';
import { queryMegaRoadField } from './megaWorldCore';
import { evaluateTrafficCollisionFault } from './denseTrafficSystem';

test('Stunt ramps generate 24 varied non-identical jumps across all 6 styles', () => {
  const ramps = generateStuntRamps(7);
  assert.equal(ramps.length, 24);
  const styles = new Set(ramps.map((r) => r.style));
  assert.equal(styles.size, 6, 'Expected all 6 distinct ramp architectures');
  const widths = new Set(ramps.map((r) => r.width.toFixed(1)));
  const heights = new Set(ramps.map((r) => r.height.toFixed(1)));
  assert.ok(widths.size >= 10, 'Expected varied ramp widths instead of copy-pasted dimensions');
  assert.ok(heights.size >= 10, 'Expected varied ramp heights instead of copy-pasted dimensions');
});

test('queryStuntRampSurface rises monotonically from ramp foot to launch lip', () => {
  const ramps = generateStuntRamps(0);
  const ramp = ramps[0];
  const sinH = Math.sin(ramp.heading);
  const cosH = Math.cos(ramp.heading);

  const foot = queryStuntRampSurface(
    ramps,
    ramp.x - sinH * (ramp.length * 0.45),
    ramp.z - cosH * (ramp.length * 0.45),
    2.0
  );
  const lip = queryStuntRampSurface(
    ramps,
    ramp.x + sinH * (ramp.length * 0.45),
    ramp.z + cosH * (ramp.length * 0.45),
    2.0
  );

  assert.equal(foot.onRamp, true);
  assert.equal(lip.onRamp, true);
  assert.equal(lip.nearLip, true);
  assert.ok(lip.surfaceY > foot.surfaceY + ramp.height * 0.6);
  assert.ok(lip.slope > foot.slope);
});

test('Police cruisers cap speed realistically and disable ramming when player blasts at 300 km/h', () => {
  // 300 km/h = 83.33 m/s
  const highSpeed = stepPoliceUnitAI({
    x: 0,
    z: -20,
    heading: 0,
    state: 'pursuit',
    searchTimerSec: 0,
    playerX: 0,
    playerZ: 0,
    playerVx: 0,
    playerVz: 83.33,
    wantedLevel: 5,
    dt: 0.05,
    unitIndex: 0,
    colliders: [],
  });
  assert.ok(highSpeed.speed <= 54.01, `Expected capped cruiser speed <= 54 m/s, got ${highSpeed.speed}`);
  assert.equal(highSpeed.ramAuthorized, false, 'Police must not ram player at 300 km/h; switch to standoff gunfire');

  const star2Cap = stepPoliceUnitAI({
    x: 0,
    z: -20,
    heading: 0,
    state: 'pursuit',
    searchTimerSec: 0,
    playerX: 0,
    playerZ: 0,
    playerVx: 0,
    playerVz: 75,
    wantedLevel: 2,
    dt: 0.05,
    unitIndex: 0,
    colliders: [],
  });
  assert.ok(star2Cap.speed <= 40.01, `Expected 2-star cap <= 40 m/s, got ${star2Cap.speed}`);
});

test('All 24 stunt ramps stay completely off driving lanes, water, and the CBD spawn avenue', () => {
  const ramps = generateStuntRamps(0);
  for (const r of ramps) {
    if (Math.abs(r.z) < 200) {
      assert.ok(
        Math.abs(r.x) >= 28,
        `Ramp ${r.id} (${r.nameTh}) at x=${r.x}, z=${r.z} must stay off the central CBD avenue`
      );
    }
    const sinH = Math.sin(r.heading);
    const cosH = Math.cos(r.heading);
    const samples: Array<[number, number]> = [
      [0, 0],
      [-r.length * 0.5, 0],
      [r.length * 0.5, 0],
      [0, -r.width * 0.5],
      [0, r.width * 0.5],
      [-r.length * 0.5, -r.width * 0.5],
      [-r.length * 0.5, r.width * 0.5],
      [r.length * 0.5, -r.width * 0.5],
      [r.length * 0.5, r.width * 0.5],
    ];
    for (const [lz, lx] of samples) {
      const wx = r.x + lz * sinH + lx * cosH;
      const wz = r.z + lz * cosH - lx * sinH;
      const field = queryMegaRoadField(wx, wz, 0);
      assert.equal(
        field.onRoad,
        false,
        `Ramp ${r.id} (${r.nameTh}) overlaps road at (${wx.toFixed(1)}, ${wz.toFixed(1)})`
      );
      assert.notEqual(
        field.surfaceType,
        'water',
        `Ramp ${r.id} (${r.nameTh}) sits in water at (${wx.toFixed(1)}, ${wz.toFixed(1)})`
      );
    }
  }
});

test('evaluateTrafficCollisionFault never blames the player when hit by an NPC car', () => {
  // Normal points from NPC -> player (+Z when NPC is behind player)
  const parkedHit = evaluateTrafficCollisionFault(0, 0, 0, 14, 0, 1);
  assert.equal(parkedHit.fault, 'npc');
  assert.equal(parkedHit.heatDelta, 0);

  // NPC rear-ends player moving forward in same direction
  const rearEnded = evaluateTrafficCollisionFault(0, 12, 0, 22, 0, 1);
  assert.equal(rearEnded.fault, 'npc');
  assert.equal(rearEnded.heatDelta, 0);

  // Player rear-ends slower NPC car ahead (normal points -Z from NPC back to player)
  const playerRearEnds = evaluateTrafficCollisionFault(0, 24, 0, 10, 0, -1);
  assert.equal(playerRearEnds.fault, 'player');
  assert.ok(playerRearEnds.heatDelta >= 7);

  // Ambiguous gentle side-swipe -> shared / 0 heat
  const gentleSwipe = evaluateTrafficCollisionFault(-2.5, 10, 2.5, 10, 1, 0);
  assert.equal(gentleSwipe.fault, 'shared');
  assert.equal(gentleSwipe.heatDelta, 0);
});
