import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../state/gameState.ts';
import { VEHICLE_CATALOG } from '../data/vehicles.ts';
import { OUTFIT_CATALOG, WATCH_CATALOG } from '../data/fashion.ts';
import { addHeat, calculateWantedLevel, coolDownHeat, payPoliceFineOrBribe } from './crimeSystem.ts';

test('catalogs meet Phase 2 size and unique ID guarantees', () => {
  assert.equal(VEHICLE_CATALOG.length, 100);
  const vehIds = new Set(VEHICLE_CATALOG.map((v) => v.modelId));
  assert.equal(vehIds.size, 100);

  assert.ok(OUTFIT_CATALOG.length >= 50);
  assert.ok(WATCH_CATALOG.length >= 50);
});

test('wanted level and heat system escalate and clear cleanly', () => {
  assert.equal(calculateWantedLevel(0), 0);
  assert.equal(calculateWantedLevel(15), 1);
  assert.equal(calculateWantedLevel(50), 3);
  assert.equal(calculateWantedLevel(92), 5);

  const s0 = createInitialGameState('middle'); // 85,000 THB
  const s1 = addHeat(s0, 30);
  assert.equal(s1.heatLevel, 30);
  assert.equal(s1.wantedLevel, 2);

  const s2 = coolDownHeat(s1, 10);
  assert.equal(s2.heatLevel, 20);
  assert.equal(s2.wantedLevel, 1);

  const fineRes = payPoliceFineOrBribe(s2, 'fine');
  assert.equal(fineRes.success, true);
  assert.equal(fineRes.state.wantedLevel, 0);
  assert.equal(fineRes.state.heatLevel, 0);
  assert.equal(fineRes.state.cashThb, 85000 - 2500);
});
