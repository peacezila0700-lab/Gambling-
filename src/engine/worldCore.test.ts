import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findHomePlotByPropertyId,
  getBaseTerrainHeight,
  MEGA_HOME_PLOTS,
  queryMegaRoadField,
  SUSPENSION_BRIDGES,
} from './megaWorldCore';
import {
  computeEvFastChargeStep,
  createVehiclePhysicsState,
  DEFAULT_DYNO_TUNE,
  getEngineSwapSpec,
  OPEN_WORLD_BOUNDS,
  stepVehiclePhysics,
} from './vehiclePhysics';
import { REAL_ESTATE_CATALOG } from '../data/realEstate';

test('Chao Phraya suspension bridges & outer islands have continuous dry roads', () => {
  for (const bridge of SUSPENSION_BRIDGES) {
    const mid = (bridge.spanStart + bridge.spanEnd) * 0.5;
    const x = bridge.axis === 'ew' ? mid : bridge.fixedCoord;
    const z = bridge.axis === 'ew' ? bridge.fixedCoord : mid;
    const q = queryMegaRoadField(x, z, bridge.deckY);
    assert.equal(q.onRoad, true, `Bridge ${bridge.id} midpoint should be onRoad`);
    assert.ok(q.groundY >= 4.0, `Bridge ${bridge.id} groundY should be elevated above water (got ${q.groundY})`);
  }

  // Island 4 (Highland Mountain) road grid must be dry and onRoad (sea level = -0.35m)
  const isl4Road = queryMegaRoadField(-8600, -200, 12);
  assert.equal(isl4Road.onRoad, true, 'Island 4 road hub should be onRoad');
  assert.ok(isl4Road.groundY >= 0.0, `Island 4 road must be dry above sea level (got ${isl4Road.groundY})`);

  // Island 5 (Airport & Circuit) flat tarmac road grid must be dry and onRoad (sea level = -0.35m)
  const isl5Road = queryMegaRoadField(-640, -9600, 1);
  assert.equal(isl5Road.onRoad, true, 'Island 5 road hub should be onRoad');
  assert.ok(isl5Road.groundY >= 0.0, `Island 5 road must be dry above sea level (got ${isl5Road.groundY})`);
});

test('All 11 real estate properties map to dry real-world walk-in house plots', () => {
  assert.ok(MEGA_HOME_PLOTS.length >= 11, `Expected at least 11 home plots, got ${MEGA_HOME_PLOTS.length}`);
  for (const prop of REAL_ESTATE_CATALOG) {
    const plot = findHomePlotByPropertyId(prop.propertyId);
    assert.ok(plot, `Missing plot for property ${prop.propertyId}`);
    const groundY = getBaseTerrainHeight(plot.x, plot.z);
    assert.ok(
      groundY >= 0.0,
      `Plot ${plot.propertyId} at (${plot.x}, ${plot.z}) should sit on dry ground, got y=${groundY}`
    );
  }
});

test('Stationary Neutral revving and Brake+Gas 2-Step Launch Control rev freely & trigger backfire', () => {
  // 1) Neutral gear free-revving
  let state = createVehiclePhysicsState(0, 100, Math.PI, 100);
  state = { ...state, gear: 0, engineOn: true };
  let peakRpm = 0;
  let sawBackfire = false;
  for (let i = 0; i < 90; i++) {
    state = stepVehiclePhysics(
      state,
      1 / 60,
      { throttle: 1, steer: 0, brake: false, nos: false },
      58,
      true,
      OPEN_WORLD_BOUNDS,
      { engineSwap: 'rb26_dett', exhaustTune: 'antilag', antiLagPop: true }
    );
    if (state.rpm > peakRpm) peakRpm = state.rpm;
    if (state.isBackfiring) sawBackfire = true;
  }
  assert.equal(state.gear, 0, 'Neutral gear must remain 0 while stationary revving');
  assert.ok(Math.abs(state.forwardSpeed) < 0.5, 'Car in Neutral must stay stationary while revving');
  assert.ok(peakRpm > 6500, `Neutral revving should climb past 6500 RPM, got ${peakRpm}`);
  assert.equal(state.isRevving, true, 'isRevving should be true during Neutral revving');
  assert.equal(sawBackfire, true, 'Anti-lag / rev limiter should emit exhaust backfire');

  // 2) Brake + Gas 2-Step Launch Control in Gear 1
  let lcState = createVehiclePhysicsState(0, 100, Math.PI, 100);
  lcState = { ...lcState, gear: 1, engineOn: true };
  for (let i = 0; i < 60; i++) {
    lcState = stepVehiclePhysics(
      lcState,
      1 / 60,
      { throttle: 1, steer: 0, brake: true, nos: false },
      58,
      true,
      OPEN_WORLD_BOUNDS,
      {
        engineSwap: 'v10_huracan',
        dynoTune: { ...DEFAULT_DYNO_TUNE, launchRpm: 4800 },
      }
    );
  }
  assert.equal(lcState.isRevving, true, 'Brake+Gas at standstill must activate 2-Step Launch Control revving');
  assert.ok(lcState.rpm >= 3800 && lcState.rpm <= 5400, `Launch Control RPM should hold near 4800, got ${lcState.rpm}`);
});

test('EV 1-Pedal Hold decelerates to zero and DC fast-charging tapers realistically above 80% SoC', () => {
  let ev = createVehiclePhysicsState(0, 100, Math.PI, 100);
  ev = { ...ev, forwardSpeed: 18, vx: 0, vz: -18, speed: 18, engineOn: true };
  for (let i = 0; i < 240; i++) {
    ev = stepVehiclePhysics(
      ev,
      1 / 60,
      { throttle: 0, steer: 0, brake: false, nos: false },
      62,
      true,
      OPEN_WORLD_BOUNDS,
      {
        isEv: true,
        engineSwap: 'ev_tri_motor',
        dynoTune: { ...DEFAULT_DYNO_TUNE, onePedalEv: true, evRegenLevel: 100 },
      }
    );
  }
  assert.ok(Math.abs(ev.forwardSpeed) < 1.2, `1-Pedal EV should regen-brake nearly to full stop, got ${ev.forwardSpeed}`);

  const lowSocCharge = computeEvFastChargeStep(25, 20);
  const highSocCharge = computeEvFastChargeStep(85, 20);
  assert.ok(
    lowSocCharge.peakKw > highSocCharge.peakKw,
    `DC fast charge should taper above 80% SoC (25%: ${lowSocCharge.peakKw}kW vs 85%: ${highSocCharge.peakKw}kW)`
  );

  // Verify new Superbike 1000cc I4 engine swap exists and revs past 13,500 RPM
  const sbk = getEngineSwapSpec('bike_i4_1000');
  assert.ok(sbk.redlineRpm >= 13500, `Superbike I4 should rev >= 13,500 RPM, got ${sbk.redlineRpm}`);
});
