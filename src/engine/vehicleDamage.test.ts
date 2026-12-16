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

test('evaluateCollisionImpact scales car-vs-car structural damage meaningfully', () => {
  const tap = evaluateCollisionImpact(12, 'car');
  const heavy = evaluateCollisionImpact(90, 'car');
  assert.ok(tap.vehicleDamagePct >= 1 && tap.vehicleDamagePct <= 5);
  assert.ok(heavy.vehicleDamagePct >= 25 && heavy.vehicleDamagePct <= 45);
  assert.equal(heavy.wantedIncrease, 1);
});

test('deriveMechanicalSymptoms produces progressive real mechanical symptoms down to stall', () => {
  const healthy = deriveMechanicalSymptoms(95, 0, 1.0);
  assert.equal(healthy.smokeTier, 'none');
  assert.equal(healthy.torqueMultiplier, 1);
  assert.equal(healthy.symptomBadgesTh.length, 0);

  const steam = deriveMechanicalSymptoms(55, 1, 1.0);
  assert.equal(steam.radiatorDamaged, true);
  assert.equal(steam.smokeTier, 'white_steam');
  assert.ok(steam.alignmentPull > 0);
  assert.ok(steam.coolantHeatRateMult > 1.3);

  const critical = deriveMechanicalSymptoms(20, -1, 1.0);
  assert.equal(critical.flatTire, true);
  assert.equal(critical.engineMisfire, true);
  assert.equal(critical.headlightBroken, true);
  assert.equal(critical.smokeTier, 'dark_smoke');
  assert.ok(critical.extraRollingDrag >= 0.4);

  const dead = deriveMechanicalSymptoms(0, 1, 1.0);
  assert.equal(dead.engineStalled, true);
  assert.equal(dead.torqueMultiplier, 0);
  assert.equal(dead.smokeTier, 'engine_fire');
});
