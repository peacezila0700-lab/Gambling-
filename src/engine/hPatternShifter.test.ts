import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GATE_COLS,
  NEUTRAL_Y,
  TOP_Y,
  BOTTOM_Y,
  getGateAnchorForGear,
  snapKnobOnRelease,
  stepShifterKnob,
} from './hPatternShifter';

test('H-pattern shifter slides smoothly from N -> left & up into 1st -> straight down into 2nd', () => {
  let pos = getGateAnchorForGear(0);
  let gear = 0 as -1 | 0 | 1 | 2 | 3 | 4 | 5 | 6;

  // Slide left along Neutral crossbar to col 0 (1/2 rail)
  let step = stepShifterKnob(pos, GATE_COLS[0], NEUTRAL_Y, gear);
  pos = step.pos;
  gear = step.gear;
  assert.equal(gear, 0);
  assert.ok(Math.abs(pos.x - GATE_COLS[0]) < 0.01);

  // Slide up into 1st gear
  step = stepShifterKnob(pos, GATE_COLS[0], TOP_Y, gear);
  pos = step.pos;
  gear = step.gear;
  assert.equal(gear, 1);
  assert.equal(step.changed, true);

  // Slide down through Neutral into 2nd gear
  step = stepShifterKnob(pos, GATE_COLS[0], BOTTOM_Y, gear);
  pos = step.pos;
  gear = step.gear;
  assert.equal(gear, 2);
});

test('H-pattern shifter prevents diagonal jumps straight from 1st to 3rd through metal divider', () => {
  const start = getGateAnchorForGear(1);
  const attempt = stepShifterKnob(start, GATE_COLS[1], TOP_Y, 1);
  // Must stay pinned to col 0 rail while pulling down toward Neutral first
  assert.equal(attempt.pos.x, GATE_COLS[0]);
  assert.ok(attempt.pos.y > start.y, 'Diagonal drag should pull knob down toward Neutral first');
  assert.notEqual(attempt.gear, 3, 'Cannot teleport directly from 1st into 3rd without passing Neutral');
});

test('H-pattern shifter locks Reverse cleanly in far-right bottom slot and prevents moving above Neutral in R rail', () => {
  const rNeutral = { x: GATE_COLS[3], y: NEUTRAL_Y };
  const upAttempt = stepShifterKnob(rNeutral, GATE_COLS[3], TOP_Y, 0);
  assert.ok(upAttempt.pos.y >= NEUTRAL_Y, 'Reverse rail must not allow sliding upward past Neutral');

  const down = stepShifterKnob(rNeutral, GATE_COLS[3], BOTTOM_Y, 0);
  assert.equal(down.gear, -1);
  assert.equal(snapKnobOnRelease({ x: GATE_COLS[3], y: 0.48 }, -1).gear, 0);
});
