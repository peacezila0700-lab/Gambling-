import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMegaRoundaboutState,
  createIntersectionTurnState,
  stepMegaRoundaboutTraffic,
  tryStartIntersectionTurn,
} from './trafficRouting';
import { buildModularBuildingSpec } from './modularArchitecture';
import { arrestPlayer, payBailOrBribe } from '../systems/deepLifeSystems';
import { createInitialGameState } from '../state/gameState';
import { CBD_BLOCK_SPACING_M, VICTORY_ROUNDABOUT_SPEC } from './megaWorldCore';

test('Roundabout exits follow Thailand left-hand traffic (LHT)', () => {
  const cases: Array<{ exitDir: 'north' | 'south' | 'east' | 'west'; angle: number; mode: 'ns_grid' | 'ew_grid'; dir: 1 | -1; laneOffset: number }> = [
    { exitDir: 'south', angle: Math.PI * 0.5, mode: 'ns_grid', dir: 1, laneOffset: 4.2 },
    { exitDir: 'north', angle: -Math.PI * 0.5, mode: 'ns_grid', dir: -1, laneOffset: 4.2 },
    { exitDir: 'east', angle: 0, mode: 'ew_grid', dir: 1, laneOffset: 4.2 },
    { exitDir: 'west', angle: Math.PI, mode: 'ew_grid', dir: -1, laneOffset: 4.2 },
  ];

  for (const tc of cases) {
    const state = createMegaRoundaboutState();
    state.active = true;
    state.exitDir = tc.exitDir;
    state.angle = tc.angle;
    state.sweptRad = 1.5;
    state.minSweepRad = 1.0;

    const r = VICTORY_ROUNDABOUT_SPEC.outerRadius;
    const res = stepMegaRoundaboutTraffic({
      state,
      dt: 0.05,
      x: VICTORY_ROUNDABOUT_SPEC.cx + Math.cos(tc.angle) * r,
      z: VICTORY_ROUNDABOUT_SPEC.cz + Math.sin(tc.angle) * r,
      speed: 8,
      heading: 0,
      mode: tc.mode,
      direction: tc.dir,
      laneOffset: tc.laneOffset,
      seed: 1,
    });

    assert.equal(res.exited, true, `expected exit for ${tc.exitDir}`);
    assert.equal(res.mode, tc.mode);
    assert.equal(res.direction, tc.dir);
    // Thailand LHT: ns_grid dir=+1 -> +offset, dir=-1 -> -offset; ew_grid dir=+1 -> -offset, dir=-1 -> +offset
    const expectedLane = tc.mode === 'ns_grid' ? tc.dir * tc.laneOffset : -tc.dir * tc.laneOffset;
    assert.equal(res.laneCoord, expectedLane, `LHT laneCoord mismatch for ${tc.exitDir}`);
  }
});

test('Intersection turns land on Thailand left-hand traffic (LHT) lanes', () => {
  // Find a deterministic seed that turns right at the CBD intersection (nearestIx = CBD_BLOCK_SPACING_M, nearestIz = 0)
  const ix = CBD_BLOCK_SPACING_M;
  const iz = 0;
  let turned = false;
  for (let seed = 0; seed < 40; seed++) {
    const st = createIntersectionTurnState();
    const ok = tryStartIntersectionTurn(ix + 4.2, iz - 11.0, 'ns_grid', 1, 10, seed, st);
    if (ok) {
      turned = true;
      assert.equal(st.targetMode, 'ew_grid');
      const expected = iz + (st.targetDirection > 0 ? -4.2 : 4.2);
      assert.equal(st.targetLaneCoord, expected);
      break;
    }
  }
  assert.equal(turned, true, 'expected at least one seed to initiate an intersection turn');

  let turnedEw = false;
  for (let seed = 0; seed < 40; seed++) {
    const st = createIntersectionTurnState();
    const ok = tryStartIntersectionTurn(ix - 11.0, iz - 4.2, 'ew_grid', 1, 10, seed, st);
    if (ok) {
      turnedEw = true;
      assert.equal(st.targetMode, 'ns_grid');
      const expected = ix + (st.targetDirection > 0 ? 4.2 : -4.2);
      assert.equal(st.targetLaneCoord, expected);
      break;
    }
  }
  assert.equal(turnedEw, true, 'expected at least one seed to initiate an EW->NS turn');
});

test('Residential houses vary canopies and roof styles across seeds instead of identical copies', () => {
  const canopyFlags = new Set<boolean>();
  const roofStyles = new Set<string>();
  for (let seed = 0; seed < 8; seed++) {
    const spec = buildModularBuildingSpec('residential_house', 14, 12, 7.5, seed);
    canopyFlags.add(spec.hasGroundCanopy);
    roofStyles.add(spec.roof);
  }
  assert.ok(canopyFlags.size >= 2, 'Expected both houses with and without carports/canopies');
  assert.ok(roofStyles.size >= 2, 'Expected multiple roof styles across residential houses');
});

test('Severe arrests enforce harder prison terms and lock instant bail below good behavior 60', () => {
  const base = createInitialGameState('middle');
  const funded = { ...base, cashThb: 500_000 };
  const jailed = arrestPlayer(funded, 'ยิงสู้เจ้าหน้าที่และหลบหนี', 4);
  assert.ok(jailed.inPrisonDays >= 8);
  assert.equal(jailed.criminalRecord?.pendingBailThb, 192_000);

  const blocked = payBailOrBribe(jailed, 'bail');
  assert.equal(blocked.ok, false);
  assert.match(blocked.messageTh, /60\/100/);

  const goodBehavior = {
    ...jailed,
    criminalRecord: { ...jailed.criminalRecord!, prisonGoodBehavior: 60 },
  };
  const allowed = payBailOrBribe(goodBehavior, 'bail');
  assert.equal(allowed.ok, true);
  assert.equal(allowed.nextState.inPrisonDays, 0);
});
