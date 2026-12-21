import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PoliceAiState,
  RoundaboutTrafficState,
  stepPoliceUnitAI,
  stepRoundaboutTraffic,
} from './policeAi';
import { CityBoxCollider, VICTORY_ROUNDABOUT } from './cityCollisions';

test('stepRoundaboutTraffic orbits clockwise around Victory Monument and exits cleanly without infinite looping', () => {
  let x = 4.2;
  let z = -26;
  let axis: 'x' | 'z' = 'z';
  let dir: 1 | -1 = 1;
  let rb: RoundaboutTrafficState = {
    inRoundabout: false,
    angle: 0,
    radius: 17,
    targetExitAngle: 0,
    traveledRad: 0,
  };

  let entered = false;
  let exited = false;
  for (let i = 0; i < 240; i++) {
    const out = stepRoundaboutTraffic({
      x,
      z,
      axis,
      dir,
      speed: 14,
      dt: 0.05,
      rb,
      exitSeed: 1,
    });
    x = out.x;
    z = out.z;
    axis = out.axis;
    dir = out.dir;
    rb = out.rb;

    const r = Math.hypot(x, z);
    assert.ok(r >= VICTORY_ROUNDABOUT.innerRadius, `Vehicle must stay outside monument island (r=${r})`);
    if (rb.inRoundabout) entered = true;
    if (entered && !rb.inRoundabout) {
      exited = true;
      break;
    }
  }

  assert.equal(entered, true, 'Vehicle should smoothly enter the circular roundabout');
  assert.equal(exited, true, 'Vehicle must cleanly exit onto a cardinal avenue rather than looping forever');
  assert.ok(Math.hypot(x, z) > VICTORY_ROUNDABOUT.outerRadius, 'Exited vehicle should be outside roundabout ring');
});

test('stepPoliceUnitAI transitions across patrol, pursuit, roadblock, and search evasion cleanly', () => {
  const wall: CityBoxCollider = { minX: -5, maxX: 5, minZ: 15, maxZ: 25 };

  // Wanted 0 -> Patrol with sirens off
  const patrol = stepPoliceUnitAI({
    x: 0,
    z: 0,
    heading: 0,
    state: 'patrol',
    searchTimerSec: 0,
    playerX: 20,
    playerZ: 20,
    playerVx: 0,
    playerVz: 0,
    wantedLevel: 0,
    dt: 0.05,
    unitIndex: 0,
    colliders: [wall],
  });
  assert.equal(patrol.state, 'patrol');
  assert.equal(patrol.sirensOn, false);

  // Wanted 1 nearby -> Pursuit with sirens on and obstacle avoidance
  const pursuit = stepPoliceUnitAI({
    x: 0,
    z: 10,
    heading: 0,
    state: 'patrol',
    searchTimerSec: 0,
    playerX: 0,
    playerZ: 40,
    playerVx: 0,
    playerVz: 10,
    wantedLevel: 1,
    dt: 0.1,
    unitIndex: 0,
    colliders: [wall],
  });
  assert.equal(pursuit.state, 'pursuit');
  assert.equal(pursuit.sirensOn, true);
  assert.notEqual(pursuit.heading, 0, 'Police cruiser should steer around building wall ahead instead of ramming straight into it');

  // Wanted 2 unit #2 with fast-moving player -> Roadblock
  const roadblock = stepPoliceUnitAI({
    x: 40,
    z: 50,
    heading: 0,
    state: 'pursuit',
    searchTimerSec: 0,
    playerX: 0,
    playerZ: 10,
    playerVx: 15,
    playerVz: 0,
    wantedLevel: 2,
    dt: 0.1,
    unitIndex: 2,
    colliders: [],
  });
  assert.equal(roadblock.state, 'roadblock');
  assert.equal(roadblock.roadblockActive, true);

  // Far distance (>108m) -> Search mode and eventual clean evasion decay after 12.5s
  let searchState = stepPoliceUnitAI({
    x: 0,
    z: 0,
    heading: 0,
    state: 'pursuit',
    searchTimerSec: 12.4,
    playerX: 160,
    playerZ: 0,
    playerVx: 0,
    playerVz: 0,
    wantedLevel: 2,
    dt: 0.2,
    unitIndex: 0,
    colliders: [],
  });
  assert.equal(searchState.state, 'search');
  assert.equal(searchState.evadedWantedDecay, true);
});

test('stepPoliceUnitAI roadblock intercepts player movement vector and collider prevents wall clipping', () => {
  // Player driving East (+X) at 20 m/s from (0,0) while cruiser initially faces North (heading=0):
  // At 3 stars, unit #3 deploys the single ahead tactical roadblock (leaving units 0-2 chasing!).
  const roadblockEast = stepPoliceUnitAI({
    x: 10,
    z: 45,
    heading: 0,
    state: 'pursuit',
    searchTimerSec: 0,
    playerX: 0,
    playerZ: 0,
    playerVx: 20,
    playerVz: 0,
    wantedLevel: 3,
    dt: 0.25,
    unitIndex: 3,
    colliders: [],
  });
  assert.equal(roadblockEast.state, 'roadblock');
  assert.ok(roadblockEast.x > 10, `Expected cruiser to steer East ahead of player (+X), got x=${roadblockEast.x}`);

  // Cruiser with wall directly in front cannot penetrate wall collider AABB
  const wall: CityBoxCollider = { minX: 4, maxX: 14, minZ: 4, maxZ: 14 };
  const blocked = stepPoliceUnitAI({
    x: 9,
    z: 1.5,
    heading: 0,
    state: 'pursuit',
    searchTimerSec: 0,
    playerX: 9,
    playerZ: 25,
    playerVx: 0,
    playerVz: 0,
    wantedLevel: 2,
    dt: 0.5,
    unitIndex: 0,
    colliders: [wall],
  });
  const insideWall = blocked.x > wall.minX && blocked.x < wall.maxX && blocked.z > wall.minZ && blocked.z < wall.maxZ;
  assert.equal(insideWall, false, 'Police unit must never clip inside building collider');
});

test('stepPoliceUnitAI enforces graduated 1-5 star tacticalRole and ramAuthorized escalation', () => {
  const star1Slow = stepPoliceUnitAI({
    x: -40,
    z: 0,
    heading: 0,
    state: 'pursuit',
    searchTimerSec: 0,
    playerX: 0,
    playerZ: 0,
    playerVx: 10,
    playerVz: 0,
    wantedLevel: 1,
    dt: 0.2,
    unitIndex: 0,
    colliders: [],
  });
  assert.equal(star1Slow.tacticalRole, 'pullover_warning');
  assert.equal(star1Slow.ramAuthorized, false);

  const star1Fast = stepPoliceUnitAI({
    x: -40,
    z: 0,
    heading: 0,
    state: 'pursuit',
    searchTimerSec: 0,
    playerX: 0,
    playerZ: 0,
    playerVx: 26,
    playerVz: 0,
    wantedLevel: 1,
    dt: 0.2,
    unitIndex: 0,
    colliders: [],
  });
  assert.equal(star1Fast.tacticalRole, 'observe_trail');
  assert.equal(star1Fast.ramAuthorized, false);

  const star3Flanker = stepPoliceUnitAI({
    x: 60,
    z: 30,
    heading: 0,
    state: 'pursuit',
    searchTimerSec: 0,
    playerX: 0,
    playerZ: 0,
    playerVx: 16,
    playerVz: 0,
    wantedLevel: 3,
    dt: 0.2,
    unitIndex: 1,
    colliders: [],
  });
  assert.equal(star3Flanker.state, 'pursuit');
  assert.equal(star3Flanker.tacticalRole, 'flank_box_in');

  const star3Barricade = stepPoliceUnitAI({
    x: 60,
    z: 30,
    heading: 0,
    state: 'pursuit',
    searchTimerSec: 0,
    playerX: 0,
    playerZ: 0,
    playerVx: 16,
    playerVz: 0,
    wantedLevel: 3,
    dt: 0.2,
    unitIndex: 3,
    colliders: [],
  });
  assert.equal(star3Barricade.state, 'roadblock');
  assert.equal(star3Barricade.tacticalRole, 'roadblock_barricade');
  assert.equal(star3Barricade.roadblockActive, true);
  assert.equal(star3Barricade.ramAuthorized, false);

  const star4Swat = stepPoliceUnitAI({
    x: -60,
    z: -40,
    heading: 0,
    state: 'pursuit',
    searchTimerSec: 0,
    playerX: 0,
    playerZ: 0,
    playerVx: 18,
    playerVz: 0,
    wantedLevel: 4,
    dt: 0.2,
    unitIndex: 0,
    colliders: [],
  });
  assert.equal(star4Swat.tacticalRole, 'swat_intercept');
  assert.equal(star4Swat.ramAuthorized, true);
});

test('stepPoliceUnitAI closes smoothly for controlled rear-quarter PIT pursuit at wanted >= 2 without overshooting', () => {
  let policeX = 0;
  let policeZ = -22;
  let heading = 0;
  let state: PoliceAiState = 'pursuit';
  let minDist = Infinity;

  // Player fleeing forward along +Z at 14 m/s from (0, 0)
  for (let i = 0; i < 65; i++) {
    const t = i * 0.05;
    const playerZ = 14 * t;
    const out = stepPoliceUnitAI({
      x: policeX,
      z: policeZ,
      heading,
      state,
      searchTimerSec: 0,
      playerX: 0,
      playerZ,
      playerVx: 0,
      playerVz: 14,
      wantedLevel: 2,
      dt: 0.05,
      unitIndex: 0,
      colliders: [],
    });
    policeX = out.x;
    policeZ = out.z;
    heading = out.heading;
    state = out.state;
    const d = Math.hypot(0 - policeX, playerZ - policeZ);
    minDist = Math.min(minDist, d);
  }

  assert.ok(minDist < 4.5, `Expected pursuit cruiser to close smoothly within controlled PIT range (<4.5m), got minDist=${minDist.toFixed(2)}m`);
});


