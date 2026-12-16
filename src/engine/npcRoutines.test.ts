import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialNpcRoutine,
  findNearestRoutineAnchor,
  NpcRoutineAnchor,
  stepNpcRoutine,
} from './npcRoutines';
import { isCbdCoreBuildingLot } from './cityDistricts';

const SAMPLE_ANCHORS: NpcRoutineAnchor[] = [
  { id: 'market_1', kind: 'market', x: 14.8, z: 42, faceAngle: -Math.PI / 2 },
  { id: 'park_1', kind: 'park', x: -105, z: -105, faceAngle: 0 },
];

test('beachfront joggers run continuously faster than sidewalk strollers', () => {
  const jogger = createInitialNpcRoutine(2, true);
  const walker = createInitialNpcRoutine(1, false);
  const jogStep = stepNpcRoutine(jogger, 0.05, {
    x: 114.5,
    z: 10,
    isPanicking: false,
    hourOfDay: 8,
    anchors: SAMPLE_ANCHORS,
  });
  const walkStep = stepNpcRoutine(walker, 0.05, {
    x: 12.5,
    z: -10,
    isPanicking: false,
    hourOfDay: 8,
    anchors: SAMPLE_ANCHORS,
  });
  assert.equal(jogStep.nextState.activity, 'jog');
  assert.equal(jogStep.clipHint, 'run');
  assert.ok(jogStep.speedMult > walkStep.speedMult * 1.5);
});

test('pedestrian pauses to browse street market facing the stall, and panic immediately breaks the pause', () => {
  let state = createInitialNpcRoutine(3, false);
  state = { ...state, activity: 'walk', cooldownSec: 0, timerSec: 5 };

  let browsed = false;
  for (let i = 0; i < 6; i++) {
    const res = stepNpcRoutine(state, 0.1, {
      x: 15.2,
      z: 42.1,
      isPanicking: false,
      hourOfDay: 19,
      anchors: SAMPLE_ANCHORS,
    });
    state = res.nextState;
    if (state.activity === 'browse_market') {
      browsed = true;
      assert.equal(res.pauseMovement, true);
      assert.equal(res.desiredHeading, -Math.PI / 2);
      break;
    }
    state = { ...state, cooldownSec: 0 };
  }
  assert.equal(browsed, true, 'Expected pedestrian near market stall to stop and browse');

  // Panic must immediately break stationary browse_market state
  const panicRes = stepNpcRoutine(state, 0.05, {
    x: 15.2,
    z: 42.1,
    isPanicking: true,
    hourOfDay: 19,
    anchors: SAMPLE_ANCHORS,
  });
  assert.equal(panicRes.pauseMovement, false);
  assert.equal(panicRes.clipHint, 'run');
  assert.ok(panicRes.speedMult >= 2.0);
});

test('district zoning keeps skyscrapers strictly in CBD core and clears suburbs, park & beachfront', () => {
  assert.equal(isCbdCoreBuildingLot(20, 20), true, 'Central Sathorn-Silom core should allow CBD towers');
  assert.equal(isCbdCoreBuildingLot(-105, 110), false, 'Southern/western suburb village must exclude skyscrapers');
  assert.equal(isCbdCoreBuildingLot(86, 20), false, 'Eastern beachfront strip must exclude skyscrapers');
  assert.equal(isCbdCoreBuildingLot(-105, -105), false, 'Central park block must exclude skyscrapers');
  assert.equal(findNearestRoutineAnchor(15, 42, SAMPLE_ANCHORS)?.id, 'market_1');
});
