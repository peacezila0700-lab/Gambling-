import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUS_SHELTER_SPOTS,
  CITY_ROUTINE_ANCHORS,
  createInitialNpcRoutine,
  resolveNpcSimLod,
  stepNpcRoutine,
} from './npcRoutines';
import {
  computeCongestionFactor,
  evaluateEmergencyYield,
  evaluatePedestrianHazard,
  evaluateRoadClosure,
} from './trafficRouting';
import { stepPoliceUnitAI } from './policeAi';

test('Phase D2: resolveNpcSimLod classifies near, medium, and far tiers accurately', () => {
  assert.equal(resolveNpcSimLod(0), 'near');
  assert.equal(resolveNpcSimLod(44 * 44), 'near');
  assert.equal(resolveNpcSimLod(45 * 45), 'medium');
  assert.equal(resolveNpcSimLod(109 * 109), 'medium');
  assert.equal(resolveNpcSimLod(110 * 110), 'far');
  assert.equal(resolveNpcSimLod(220 * 220), 'far');
});

test('Phase D1/D2: stepNpcRoutine reacts to danger (flee), rain (shelter/hurry), and far LOD bypass', () => {
  const base = {
    ...createInitialNpcRoutine(1, false),
    activity: 'walk' as const,
    timerSec: 10,
    cooldownSec: 0,
  };

  // Danger / panic immediately forces flee & run clip
  const panicked = stepNpcRoutine(base, 0.1, {
    x: 0,
    z: 100,
    isPanicking: true,
    hourOfDay: 14,
    anchors: CITY_ROUTINE_ANCHORS,
    weather: 'sunny',
    simLod: 'near',
  });
  assert.equal(panicked.nextState.activity, 'flee');
  assert.equal(panicked.clipHint, 'run');
  assert.equal(panicked.pauseMovement, false);
  assert.ok(panicked.speedMult > 2);

  // Rain near a bus shelter triggers shelter_rain
  const shelter = BUS_SHELTER_SPOTS[0];
  const sheltered = stepNpcRoutine(base, 0.1, {
    x: shelter.x + 1.0,
    z: shelter.z + 1.0,
    isPanicking: false,
    hourOfDay: 14,
    anchors: CITY_ROUTINE_ANCHORS,
    weather: 'rain',
    simLod: 'near',
  });
  assert.equal(sheltered.nextState.activity, 'shelter_rain');
  assert.equal(sheltered.pauseMovement, true);

  // Rain away from shelter makes pedestrian hurry
  const hurrying = stepNpcRoutine(base, 0.1, {
    x: 500,
    z: 500,
    isPanicking: false,
    hourOfDay: 14,
    anchors: [],
    weather: 'rain',
    simLod: 'near',
  });
  assert.equal(hurrying.nextState.activity, 'walk');
  assert.ok(hurrying.speedMult > 1.2);

  // Clear weather exits shelter_rain back to walking
  const dryAgain = stepNpcRoutine(sheltered.nextState, 0.1, {
    x: shelter.x,
    z: shelter.z,
    isPanicking: false,
    hourOfDay: 14,
    anchors: CITY_ROUTINE_ANCHORS,
    weather: 'sunny',
    simLod: 'near',
  });
  assert.equal(dryAgain.nextState.activity, 'walk');
  assert.equal(dryAgain.pauseMovement, false);

  // Far LOD uses low-cost statistical walking regardless of rain or nearby anchors
  const farStep = stepNpcRoutine(
    { ...base, activity: 'phone_check' },
    0.5,
    {
      x: shelter.x,
      z: shelter.z,
      isPanicking: false,
      hourOfDay: 12,
      anchors: CITY_ROUTINE_ANCHORS,
      weather: 'rain',
      simLod: 'far',
    }
  );
  assert.equal(farStep.simLod, 'far');
  assert.equal(farStep.nextState.activity, 'walk');
  assert.equal(farStep.pauseMovement, false);
});

test('Phase D2: stepNpcRoutine triggers meal and work activities at matching city anchors and hours', () => {
  const restaurant = CITY_ROUTINE_ANCHORS.find((a) => a.kind === 'restaurant')!;
  const office = CITY_ROUTINE_ANCHORS.find((a) => a.kind === 'office')!;

  let sawEat = false;
  let sawWork = false;
  for (let i = 0; i < 40; i++) {
    const state = {
      ...createInitialNpcRoutine(i, false),
      activity: 'walk' as const,
      timerSec: 10,
      cooldownSec: 0,
    };
    const mealRes = stepNpcRoutine(state, 0.1, {
      x: restaurant.x + 1,
      z: restaurant.z + 1,
      isPanicking: false,
      hourOfDay: 12.5,
      anchors: CITY_ROUTINE_ANCHORS,
      simLod: 'near',
    });
    if (mealRes.nextState.activity === 'eat') sawEat = true;

    const workRes = stepNpcRoutine(state, 0.1, {
      x: office.x + 1,
      z: office.z + 1,
      isPanicking: false,
      hourOfDay: 14,
      anchors: CITY_ROUTINE_ANCHORS,
      simLod: 'near',
    });
    if (workRes.nextState.activity === 'work') sawWork = true;
  }
  assert.ok(sawEat, 'Expected at least one NPC to eat at a restaurant anchor');
  assert.ok(sawWork, 'Expected at least one NPC to work at an office anchor during work hours');
});

test('Phase D3: emergency yield, pedestrian hazard, road closure, and congestion helpers', () => {
  // Emergency vehicle yield: ignores sirens off
  const noSiren = evaluateEmergencyYield(0, 0, 0, [{ x: 0, z: -10, sirensOn: false }], 28);
  assert.equal(noSiren.shouldYield, false);
  assert.equal(noSiren.speedScale, 1);

  // Emergency vehicle behind with sirens on slows & pulls left (negative offset in LHT)
  const yieldRes = evaluateEmergencyYield(0, 0, 0, [{ x: 0, z: -10, sirensOn: true }], 28);
  assert.equal(yieldRes.shouldYield, true);
  assert.ok(yieldRes.speedScale < 0.7);
  assert.ok(yieldRes.pullOverOffset < 0);

  // Pedestrian hazard ahead inside lane corridor
  const pedAhead = evaluatePedestrianHazard(0, 0, 0, [{ x: 0.8, z: 8 }], 13.5, 2.35);
  assert.equal(pedAhead.hazardAhead, true);
  assert.ok(pedAhead.nearestGapM > 7 && pedAhead.nearestGapM < 9);

  // Off-lane or behind pedestrians do not trigger braking
  const pedSafe = evaluatePedestrianHazard(
    0,
    0,
    0,
    [
      { x: 5.5, z: 8 },
      { x: 0, z: -5 },
    ],
    13.5,
    2.35
  );
  assert.equal(pedSafe.hazardAhead, false);

  // Road closure detection
  const closures = [{ x: 0, z: 18, radius: 6 }];
  assert.equal(evaluateRoadClosure(0, 0, 0, closures, 16), true);
  assert.equal(evaluateRoadClosure(50, 0, 0, closures, 16), false);

  // Congestion scaling
  assert.equal(computeCongestionFactor(1), 1.0);
  assert.equal(computeCongestionFactor(2), 1.0);
  assert.ok(computeCongestionFactor(5) < 1.0 && computeCongestionFactor(5) > 0.56);
  assert.equal(computeCongestionFactor(10), 0.56);
});

test('Phase D4: police AI suspicion, stuck obstacle recovery, traffic nudge, and arrest attempt', () => {
  // Suspicion rises when wanted === 0 and player speeds nearby
  let state = stepPoliceUnitAI({
    x: 0,
    z: 0,
    heading: 0,
    state: 'patrol',
    searchTimerSec: 0,
    playerX: 10,
    playerZ: 15,
    playerVx: 0,
    playerVz: 35,
    wantedLevel: 0,
    dt: 1.5,
    unitIndex: 0,
    colliders: [],
    suspicionLevel: 0,
  });
  assert.equal(state.state, 'suspicion');
  assert.equal(state.sirensOn, false);
  assert.ok(state.suspicionLevel > 0.35);

  // Stuck obstacle recovery reverses and turns when stuckTimerSec >= 1.2
  const stuckRes = stepPoliceUnitAI({
    x: 0,
    z: 0,
    heading: 0,
    state: 'pursuit',
    searchTimerSec: 0,
    playerX: 0,
    playerZ: 30,
    playerVx: 0,
    playerVz: 10,
    wantedLevel: 2,
    dt: 0.1,
    unitIndex: 0,
    colliders: [],
    stuckTimerSec: 1.5,
  });
  assert.equal(stuckRes.recoveryActive, true);
  assert.ok(stuckRes.z < 0, 'Expected cruiser to reverse during obstacle recovery');

  // Traffic awareness nudge steers clear of vehicle directly ahead (open road away from roundabout center)
  const nudgeRes = stepPoliceUnitAI({
    x: 120,
    z: 0,
    heading: 0,
    state: 'pursuit',
    searchTimerSec: 0,
    playerX: 120,
    playerZ: 40,
    playerVx: 0,
    playerVz: 0,
    wantedLevel: 2,
    dt: 0.1,
    unitIndex: 0,
    colliders: [],
    nearbyTraffic: [{ x: 120.2, z: 6 }],
  });
  assert.notEqual(nudgeRes.heading, 0, 'Expected police unit to steer away from blocking traffic');

  // Arrest attempt completes when close to a slow/stopped wanted player
  let arrestState = stepPoliceUnitAI({
    x: 0,
    z: 0,
    heading: 0,
    state: 'pursuit',
    searchTimerSec: 0,
    playerX: 0,
    playerZ: 4,
    playerVx: 0,
    playerVz: 0.5,
    wantedLevel: 1,
    dt: 0.5,
    unitIndex: 0,
    colliders: [],
    arrestProgress: 0.85,
  });
  assert.equal(arrestState.arrestAttempted, true);
  assert.equal(arrestState.arrestProgress, 1);
});
