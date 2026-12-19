import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computePedestrianLodState,
  computeTrafficLodState,
  shouldEmitPoseUpdate,
} from './perfUtils';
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
});
