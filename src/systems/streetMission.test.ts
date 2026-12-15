import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkStreetGigArrival,
  computeDriftPayout,
  ROAD_CHECKPOINTS,
  startStreetGig,
} from './streetMission';

test('startStreetGig selects a valid distant road checkpoint with integer THB payout', () => {
  const gig = startStreetGig('taxi_vip', 0, 12, 0, 0, () => 0.42);
  assert.ok(gig.distanceStartM >= 52, `Expected checkpoint >= 52m away, got ${gig.distanceStartM}`);
  assert.ok(Number.isInteger(gig.baseRewardThb) && gig.baseRewardThb >= 1800);
  assert.ok(ROAD_CHECKPOINTS.some((cp) => cp.x === gig.targetX && cp.z === gig.targetZ));
});

test('checkStreetGigArrival pays speed + combo multiplier upon reaching checkpoint', () => {
  const gig = startStreetGig('street_race', 0, 12, 2, 2, () => 0.1);
  const miss = checkStreetGigArrival(gig, gig.targetX + 30, gig.targetZ);
  assert.equal(miss.arrived, false);
  assert.equal(miss.payoutThb, 0);

  const hit = checkStreetGigArrival(gig, gig.targetX + 2, gig.targetZ - 2);
  assert.equal(hit.arrived, true);
  assert.equal(hit.nextCombo, 3);
  assert.equal(hit.comboMultiplier, 1.5);
  assert.ok(Number.isInteger(hit.payoutThb) && hit.payoutThb > gig.baseRewardThb);
});

test('computeDriftPayout rewards sustained fast drifts and ignores tiny slides', () => {
  assert.equal(computeDriftPayout(0.3, 60), 0);
  assert.equal(computeDriftPayout(2.0, 12), 0);
  const payout = computeDriftPayout(2.2, 72);
  assert.ok(Number.isInteger(payout) && payout >= 400 && payout <= 4500);
});
