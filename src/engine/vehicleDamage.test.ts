import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveMechanicalSymptoms, evaluateCollisionImpact } from './vehicleDamage';

test('evaluateCollisionImpact triggers pedestrian knockdown and fatal outcome at realistic speeds', () => {
  const lowBump = evaluateCollisionImpact(18, 'pedestrian');
  assert.equal(lowBump.pedestrianKnockedDown, true);
  assert.equal(lowBump.pedestrianFatal, false);
  assert.equal(lowBump.wantedIncrease, 1);

  const highCrash = evaluateCollisionImpact(68, 'pedestrian');
  assert.equal(highCrash.pedestrianKnockedDown, true);
  assert.equal(highCrash.pedestrianFatal, true);
  assert.equal(highCrash.wantedIncrease, 2);
});

test('evaluateCollisionImpact scales car-vs-car structural damage durably without instant wrecks', () => {
  const tap = evaluateCollisionImpact(15, 'car');
  const heavy = evaluateCollisionImpact(90, 'car');
  assert.ok(tap.vehicleDamagePct <= 2);
  assert.ok(heavy.vehicleDamagePct >= 8 && heavy.vehicleDamagePct <= 18);
  assert.equal(heavy.wantedIncrease, 1);
  // Light wall bumps & street props should not shred car HP
  assert.ok(evaluateCollisionImpact(20, 'wall').vehicleDamagePct <= 1);
  assert.equal(evaluateCollisionImpact(30, 'prop').vehicleDamagePct, 0);
});

test('deriveMechanicalSymptoms keeps tires intact (gunfire only) and reserves alignment pull for severe damage', () => {
  const healthy = deriveMechanicalSymptoms(95, 0, 1.0);
  assert.equal(healthy.smokeTier, 'none');
  assert.equal(healthy.torqueMultiplier, 1);
  assert.equal(healthy.flatTire, false);
  assert.equal(healthy.alignmentPull, 0);
  assert.equal(healthy.symptomBadgesTh.length, 0);

  // Moderate damage (55% HP) must NOT bend alignment, leak steam, or blow tires
  const mid = deriveMechanicalSymptoms(55, 1, 1.0);
  assert.equal(mid.radiatorDamaged, false);
  assert.equal(mid.flatTire, false);
  assert.equal(mid.alignmentPull, 0);

  const critical = deriveMechanicalSymptoms(20, -1, 1.0);
  assert.equal(critical.flatTire, false, 'Crashes must never pop tires; gunfire only!');
  assert.equal(critical.engineMisfire, true);
  assert.equal(critical.headlightBroken, true);
  assert.equal(critical.smokeTier, 'dark_smoke');
  assert.ok(critical.alignmentPull < 0);

  const dead = deriveMechanicalSymptoms(0, 1, 1.0);
  assert.equal(dead.engineStalled, true);
  assert.equal(dead.torqueMultiplier, 0);
  assert.equal(dead.flatTire, false);
  assert.equal(dead.smokeTier, 'engine_fire');
});
