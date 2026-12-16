import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createVehiclePhysicsState,
  shiftManualGear,
  stepVehiclePhysics,
  weatherToRoadGrip,
} from './vehiclePhysics';

test('vehicle coasts smoothly with real inertia when releasing throttle', () => {
  let state = createVehiclePhysicsState(0, 0, 0);
  for (let i = 0; i < 60; i++) {
    state = stepVehiclePhysics(state, 1 / 60, { steer: 0, throttle: 1, brake: false, nos: false }, 48, true);
  }
  const peakSpeed = state.speed;
  assert.ok(peakSpeed > 14, `Expected accelerated speed > 14, got ${peakSpeed}`);

  // Coast for 1.5 seconds with zero throttle
  for (let i = 0; i < 90; i++) {
    state = stepVehiclePhysics(state, 1 / 60, { steer: 0, throttle: 0, brake: false, nos: false }, 48, true);
  }
  assert.ok(
    state.speed > peakSpeed * 0.6,
    `Expected realistic coasting > 60% speed (${peakSpeed * 0.6}), got ${state.speed}`
  );
});

test('reverse works cleanly when pressing reverse from standstill or after braking', () => {
  let state = createVehiclePhysicsState(0, 0, 0);
  for (let i = 0; i < 45; i++) {
    state = stepVehiclePhysics(state, 1 / 60, { steer: 0, throttle: -0.8, brake: false, nos: false }, 48, true);
  }
  assert.equal(state.gear, -1);
  assert.ok(state.speed < -5, `Expected reverse speed < -5, got ${state.speed}`);
});

test('holding brake + throttle revs RPM up for launch control without rolling away', () => {
  let state = createVehiclePhysicsState(0, 0, 0);
  for (let i = 0; i < 30; i++) {
    state = stepVehiclePhysics(state, 1 / 60, { steer: 0, throttle: 1, brake: true, nos: false }, 48, true);
  }
  assert.equal(state.isRevving, true);
  assert.ok(state.rpm > 4500, `Expected launch rev RPM > 4500, got ${state.rpm}`);
  assert.ok(Math.abs(state.speed) < 0.8, `Expected car held on brake, got speed ${state.speed}`);
  assert.ok(state.launchBoost > 0.5, `Expected stored launchBoost > 0.5, got ${state.launchBoost}`);
});

test('engine OFF prevents acceleration and drops RPM to zero', () => {
  let state = { ...createVehiclePhysicsState(0, 0, 0), engineOn: false };
  for (let i = 0; i < 45; i++) {
    state = stepVehiclePhysics(state, 1 / 60, { steer: 0, throttle: 1, brake: false, nos: false }, 48, true);
  }
  assert.equal(state.speed, 0);
  assert.ok(state.rpm < 200, `Expected RPM near 0 when engine OFF, got ${state.rpm}`);
});

test('manual 6-speed shifting lugs in 6th gear vs pulls hard in 1st gear and snow reduces grip', () => {
  let s1 = createVehiclePhysicsState(0, 0, 0);
  s1 = { ...s1, transmissionMode: 'manual', gear: 1 };
  let s6 = shiftManualGear(shiftManualGear(shiftManualGear(shiftManualGear(shiftManualGear(s1, 1), 1), 1), 1), 1);
  assert.equal(s6.gear, 6);

  for (let i = 0; i < 40; i++) {
    s1 = stepVehiclePhysics(s1, 1 / 60, { steer: 0, throttle: 1, brake: false, nos: false }, 48, true);
    s6 = stepVehiclePhysics(s6, 1 / 60, { steer: 0, throttle: 1, brake: false, nos: false }, 48, true);
  }
  assert.ok(s1.speed > s6.speed * 1.5, `Expected 1st gear (${s1.speed}) to launch faster than 6th gear (${s6.speed})`);
  assert.ok(weatherToRoadGrip('snow') < weatherToRoadGrip('rain'));
  assert.ok(weatherToRoadGrip('rain') < weatherToRoadGrip('sunny'));
});

test('finite NOS bottle drains during boost, cuts out at 0%, and V12 engine swap outperforms stock', () => {
  let nosState = createVehiclePhysicsState(0, 0, 0, 30);
  for (let i = 0; i < 140; i++) {
    nosState = stepVehiclePhysics(
      nosState,
      1 / 60,
      { steer: 0, throttle: 1, brake: false, nos: true },
      48,
      true,
      undefined,
      { hasNosKit: true }
    );
  }
  assert.equal(nosState.nosCharge, 0);
  assert.equal(nosState.nosActive, false);

  let stock = createVehiclePhysicsState(0, 0, 0);
  let v12 = createVehiclePhysicsState(0, 0, 0);
  for (let i = 0; i < 90; i++) {
    stock = stepVehiclePhysics(stock, 1 / 60, { steer: 0, throttle: 1, brake: false, nos: false }, 48, true, undefined, { engineSwap: 'stock' });
    v12 = stepVehiclePhysics(v12, 1 / 60, { steer: 0, throttle: 1, brake: false, nos: false }, 48, true, undefined, { engineSwap: 'v12_svj' });
  }
  assert.ok(v12.speed > stock.speed * 1.2, `Expected V12 (${v12.speed}) faster than stock (${stock.speed})`);
  assert.ok(v12.redlineRpm >= 9400);
});

test('EV delivers stronger instant 0-100 launch than stock gas car and heavy throttle burns real fuel', () => {
  let gas = createVehiclePhysicsState(0, 0, 0);
  let ev = createVehiclePhysicsState(0, 0, 0);
  let idleFuel = 0;
  let raceFuel = 0;

  for (let i = 0; i < 60; i++) {
    gas = stepVehiclePhysics(gas, 1 / 60, { steer: 0, throttle: 1, brake: false, nos: false }, 46, true, undefined, { isElectric: false });
    ev = stepVehiclePhysics(ev, 1 / 60, { steer: 0, throttle: 1, brake: false, nos: false }, 46, true, undefined, { isElectric: true });
    raceFuel += gas.fuelBurnDelta;
  }
  let idleState = createVehiclePhysicsState(0, 0, 0);
  for (let i = 0; i < 60; i++) {
    idleState = stepVehiclePhysics(idleState, 1 / 60, { steer: 0, throttle: 0, brake: false, nos: false }, 46, true);
    idleFuel += idleState.fuelBurnDelta;
  }

  assert.ok(ev.speed > gas.speed * 1.15, `Expected EV launch (${ev.speed}) > gas launch (${gas.speed})`);
  assert.ok(raceFuel > idleFuel * 5, `Expected hard acceleration fuel burn (${raceFuel}) >> idle (${idleFuel})`);
});

test('EV burns zero fuel at full throttle while ICE burns fuel, and partial NOS drains to 0 and deactivates', () => {
  let ev = createVehiclePhysicsState(0, 0, 0);
  let ice = createVehiclePhysicsState(0, 0, 0);
  let evFuelBurn = 0;
  let iceFuelBurn = 0;

  for (let i = 0; i < 60; i++) {
    ev = stepVehiclePhysics(ev, 1 / 60, { steer: 0, throttle: 1, brake: false, nos: false }, 48, true, undefined, { isElectric: true });
    ice = stepVehiclePhysics(ice, 1 / 60, { steer: 0, throttle: 1, brake: false, nos: false }, 48, true, undefined, { isElectric: false });
    assert.equal(ev.fuelBurnDelta, 0);
    evFuelBurn += ev.fuelBurnDelta;
    iceFuelBurn += ice.fuelBurnDelta;
  }
  assert.equal(evFuelBurn, 0);
  assert.ok(iceFuelBurn > 0, `Expected ICE fuel burn > 0, got ${iceFuelBurn}`);

  let nosCar = createVehiclePhysicsState(0, 0, 0, 20);
  for (let i = 0; i < 120; i++) {
    nosCar = stepVehiclePhysics(
      nosCar,
      1 / 60,
      { steer: 0, throttle: 1, brake: false, nos: true },
      48,
      true,
      undefined,
      { hasNosKit: true }
    );
  }
  assert.equal(nosCar.nosCharge, 0);
  assert.equal(nosCar.nosActive, false);
});
