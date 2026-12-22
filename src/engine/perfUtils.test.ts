import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ColliderSpatialIndex,
  computePedestrianLodState,
  computeTrafficLodState,
  shouldEmitPoseUpdate,
  shouldUpdateShadowCascade,
} from './perfUtils';
import { computeTerrainBuffers } from './worldChunkWorker';
import type { PlayerPose } from './threeScene';

function makeBasePose(): PlayerPose {
  return {
    x: 0,
    z: 100,
    carX: 0,
    carZ: 100,
    heading: Math.PI,
    speedKmH: 0,
    rpm: 900,
    redlineRpm: 7200,
    gear: 1,
    engineOn: true,
    transmissionMode: 'auto',
    isRevving: false,
    roadGrip: 1,
    nosCharge: 100,
    nosActive: false,
    boostPsi: 0,
    coolantTempC: 88,
    isOverheating: false,
    tireTempC: 48,
    tireWearPct: 100,
    wheelSlipRatio: 0,
    drivetrain: 'rwd',
    cameraMode: 'chase',
    headlightsOn: true,
    signalMode: 'off',
    isBurnout: false,
    evBoostActive: false,
    evPowerKw: 0,
    fuelBurnDelta: 0,
    fps: 60,
    isDrifting: false,
    inVehicle: true,
    nearVehicle: true,
    isIndoors: false,
    activeVenueInterior: null,
    nearbyInteriorAction: null,
    nearbyInteriorLabelTh: null,
    nearbyLandmarkId: null,
    nearbyLandmarkAction: null,
    nearbyLandmarkPromptTh: null,
    surfaceType: 'asphalt',
    surfaceLabelTh: 'ถนนลาดยาง',
    alignmentPull: 0,
    hydrolocked: false,
    nearTrafficCar: null,
    districtTh: 'อนุสาวรีย์–สยาม CBD',
  };
}

describe('Zero-Quality-Loss Performance & LOD Decisions', () => {
  it('keeps near AI traffic at full visual fidelity (visible, shadows, spinning wheels, 1-frame terrain)', () => {
    const near = computeTrafficLodState(40 * 40);
    assert.equal(near.visible, true);
    assert.equal(near.castShadow, true);
    assert.equal(near.updateWheels, true);
    assert.equal(near.checkAiHeadway, true);
    assert.equal(near.terrainStride, 1);

    const mid = computeTrafficLodState(160 * 160);
    assert.equal(mid.visible, true);
    assert.equal(mid.castShadow, false);
    assert.equal(mid.updateWheels, false);
    assert.equal(mid.terrainStride, 4);

    const far = computeTrafficLodState(320 * 320);
    assert.equal(far.visible, false);
    assert.equal(far.checkAiHeadway, false);
  });

  it('keeps near fashion pedestrians at full 60Hz animation and degrades stride cleanly with distance', () => {
    const close = computePedestrianLodState(25 * 25);
    assert.equal(close.visible, true);
    assert.equal(close.animStride, 1);

    const mid = computePedestrianLodState(75 * 75);
    assert.equal(mid.visible, true);
    assert.equal(mid.animStride, 2);

    const far = computePedestrianLodState(120 * 120);
    assert.equal(far.visible, true);
    assert.equal(far.animStride, 4);

    const culled = computePedestrianLodState(160 * 160);
    assert.equal(culled.visible, false);
  });

  it('suppresses redundant idle pose emissions while emitting immediately on driving/revving/prompt changes', () => {
    const base = makeBasePose();
    // Identical idle tick at 100ms should NOT force a React re-render
    assert.equal(shouldEmitPoseUpdate(base, { ...base, rpm: 910, fps: 59 }, 100), false);
    // 1Hz heartbeat refreshes FPS cleanly
    assert.equal(shouldEmitPoseUpdate(base, { ...base, fps: 59 }, 1000), true);
    // Moving or revving emits immediately!
    assert.equal(shouldEmitPoseUpdate(base, { ...base, speedKmH: 2 }, 100), true);
    assert.equal(shouldEmitPoseUpdate(base, { ...base, rpm: 1400, isRevving: true }, 100), true);
    assert.equal(shouldEmitPoseUpdate(base, { ...base, nearbyLandmarkId: 'siam_paragon' }, 100), true);
  });

  it('deduplicates overlapping multi-cell colliders using zero-allocation queryRadiusInto across repeated epochs', () => {
    const idx = new ColliderSpatialIndex<{ minX: number; maxX: number; minZ: number; maxZ: number }>(16);
    const sharedBox = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };
    const farBox = { minX: 200, maxX: 210, minZ: 200, maxZ: 210 };
    idx.rebuild([sharedBox, farBox]);

    const scratch: Array<typeof sharedBox> = [];
    const r1 = idx.queryRadiusInto(0, 0, 24, scratch);
    assert.equal(r1, scratch);
    assert.equal(scratch.length, 1);
    assert.equal(scratch[0], sharedBox);

    const r2 = idx.queryRadiusInto(0, 0, 24, scratch);
    assert.equal(r2.length, 1);

    const r3 = idx.queryRadiusInto(-400, -400, 10, scratch);
    assert.equal(r3.length, 0);
  });

  it('always updates near CSM cascade every frame while staggering mid/far cascades unless forced', () => {
    for (let f = 0; f < 6; f++) {
      assert.equal(shouldUpdateShadowCascade(0, f, false), true);
    }
    assert.equal(shouldUpdateShadowCascade(1, 0, false), true);
    assert.equal(shouldUpdateShadowCascade(1, 1, false), false);
    assert.equal(shouldUpdateShadowCascade(1, 2, false), true);
    assert.equal(shouldUpdateShadowCascade(2, 0, false), true);
    assert.equal(shouldUpdateShadowCascade(2, 1, false), false);
    assert.equal(shouldUpdateShadowCascade(2, 2, false), false);
    assert.equal(shouldUpdateShadowCascade(2, 3, false), true);
    assert.equal(shouldUpdateShadowCascade(2, 1, true), true);
  });

  it('computes transferable terrain heightfield & linear RGB color buffers matching expected vertex counts', () => {
    const res = computeTerrainBuffers(0, 0, 6);
    const expectedCount = 7 * 7;
    assert.ok(res.heights instanceof Float32Array);
    assert.ok(res.colors instanceof Float32Array);
    assert.equal(res.heights.length, expectedCount);
    assert.equal(res.colors.length, expectedCount * 3);
    for (let i = 0; i < res.heights.length; i++) {
      assert.ok(Number.isFinite(res.heights[i]));
    }
    for (let i = 0; i < res.colors.length; i++) {
      assert.ok(res.colors[i] >= 0 && res.colors[i] <= 1);
    }
  });
});
