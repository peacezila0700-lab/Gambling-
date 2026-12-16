import test from 'node:test';
import assert from 'node:assert/strict';
import { getLhtLaneCoord, getTrafficSignalState, LHT_LANE_OFFSET } from './cityCollisions';
import { createVehiclePhysicsState, stepVehiclePhysics, VehiclePhysicsState } from './vehiclePhysics';
import { createInitialGameState } from '../state/gameState';
import { upgradeVehicleFullSpec } from '../systems/lifeSimulation';

test('getLhtLaneCoord positions traffic in true Thailand left-hand lanes across all 4 headings', () => {
  // Moving North (dir=-1 along Z): driver is heading -Z, left side is -X (roadCenter - offset)
  assert.equal(getLhtLaneCoord('z', 0, -1), -LHT_LANE_OFFSET);
  // Moving South (dir=+1 along Z): driver is heading +Z, left side is +X (roadCenter + offset)
  assert.equal(getLhtLaneCoord('z', 0, 1), LHT_LANE_OFFSET);
  // Moving East (dir=+1 along X): driver is heading +X, left side is -Z (roadCenter - offset)
  assert.equal(getLhtLaneCoord('x', 50, 1), 50 - LHT_LANE_OFFSET);
  // Moving West (dir=-1 along X): driver is heading -X, left side is +Z (roadCenter + offset)
  assert.equal(getLhtLaneCoord('x', 50, -1), 50 + LHT_LANE_OFFSET);
});

test('getTrafficSignalState cycles cleanly through NS green/yellow, EW green/yellow, and all-red clearance', () => {
  const nsGreen = getTrafficSignalState(2, 18);
  assert.equal(nsGreen.ns, 'green');
  assert.equal(nsGreen.ew, 'red');
  assert.equal(nsGreen.pedCrossNs, false);

  const nsYellow = getTrafficSignalState(7.2, 18);
  assert.equal(nsYellow.ns, 'yellow');
  assert.equal(nsYellow.ew, 'red');

  const allRed1 = getTrafficSignalState(8.8, 18);
  assert.equal(allRed1.ns, 'red');
  assert.equal(allRed1.ew, 'red');

  const ewGreen = getTrafficSignalState(11.0, 18);
  assert.equal(ewGreen.ns, 'red');
  assert.equal(ewGreen.ew, 'green');
  assert.equal(ewGreen.pedCrossNs, true);

  const ewYellow = getTrafficSignalState(16.8, 18);
  assert.equal(ewYellow.ns, 'red');
  assert.equal(ewYellow.ew, 'yellow');
});

test('custom gear ratios, tire PSI, brake bias, and suspension stiffness measurably affect vehicle physics', () => {
  let shortGears: VehiclePhysicsState = {
    ...createVehiclePhysicsState(0, 0, 0),
    vx: 0,
    vz: 18,
    forwardSpeed: 18,
    speed: 18,
    transmissionMode: 'manual',
    gear: 3,
  };
  let tallGears: VehiclePhysicsState = {
    ...createVehiclePhysicsState(0, 0, 0),
    vx: 0,
    vz: 18,
    forwardSpeed: 18,
    speed: 18,
    transmissionMode: 'manual',
    gear: 3,
  };

  for (let i = 0; i < 60; i++) {
    shortGears = stepVehiclePhysics(
      shortGears,
      1 / 60,
      { steer: 0, throttle: 1, brake: false, nos: false },
      62,
      true,
      undefined,
      { dynoTune: { gearRatios: [3.9, 2.75, 2.05, 1.55, 1.2, 0.96], tirePsi: 28, springStiffness: 75, damperStiffness: 75 } }
    );
    tallGears = stepVehiclePhysics(
      tallGears,
      1 / 60,
      { steer: 0, throttle: 1, brake: false, nos: false },
      62,
      true,
      undefined,
      { dynoTune: { gearRatios: [2.3, 1.5, 0.95, 0.78, 0.65, 0.55], tirePsi: 38, springStiffness: 35, damperStiffness: 35 } }
    );
  }
  assert.ok(
    shortGears.speed > tallGears.speed + 1.0,
    `Short 3rd gear (${shortGears.speed.toFixed(2)}) should accelerate faster than tall 3rd gear (${tallGears.speed.toFixed(2)})`
  );

  // Rear-biased trail braking induces stronger corner yaw rotation than front-biased braking
  let straightFront: VehiclePhysicsState = { ...createVehiclePhysicsState(0, 0, 0), vz: 30, forwardSpeed: 30, speed: 30 };
  let straightRear: VehiclePhysicsState = { ...createVehiclePhysicsState(0, 0, 0), vz: 30, forwardSpeed: 30, speed: 30 };
  for (let i = 0; i < 18; i++) {
    straightFront = stepVehiclePhysics(straightFront, 1 / 60, { steer: 0.7, throttle: 0, brake: true, nos: false }, 52, true, undefined, {
      dynoTune: { brakeBiasPct: 68 },
    });
    straightRear = stepVehiclePhysics(straightRear, 1 / 60, { steer: 0.7, throttle: 0, brake: true, nos: false }, 52, true, undefined, {
      dynoTune: { brakeBiasPct: 36 },
    });
  }
  assert.ok(Math.abs(straightRear.heading) > Math.abs(straightFront.heading), 'Rear brake bias should induce stronger trail-braking rotation');
});

test('upgradeVehicleFullSpec persists custom wheel offset and rim diameter fitment', () => {
  const base = createInitialGameState();
  const rich = { ...base, cashThb: 500000, bank: { ...base.bank, balanceThb: 500000 } };
  const res = upgradeVehicleFullSpec(rich, {
    kind: 'fitment',
    wheelOffsetMm: 14,
    wheelSizeScale: 1.08,
    priceThb: 8500,
  });
  assert.equal(res.success, true);
  const activeVeh = res.state.vehicles.find((v) => v.instanceId === res.state.activeVehicleInstanceId)!;
  assert.equal(activeVeh.upgrades?.wheelOffsetMm, 14);
  assert.equal(activeVeh.upgrades?.wheelSizeScale, 1.08);
});
