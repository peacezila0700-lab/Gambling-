import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../state/gameState';
import { upgradeVehicleFullSpec } from './lifeSimulation';
import { isMotorcycleModel, resolveVehicleBodyStyle } from '../data/vehicles';
import {
  computeVehiclePerformanceProfile,
  createVehiclePhysicsState,
  stepVehiclePhysics,
} from '../engine/vehiclePhysics';
import {
  MEGA_LANDMARKS,
  getMegaLandmarkIcon,
  mapMegaLandmarkToCityAction,
} from '../engine/megaWorldCore';
import { LOBBY_GAMES } from '../components/SalonLobby';

test('Motorcycle detection strictly identifies 2-wheel bikes & scooters while never mistaking 4-wheel cars', () => {
  assert.equal(isMotorcycleModel('honda_wave'), true);
  assert.equal(isMotorcycleModel('yamaha_r1m'), true);
  assert.equal(isMotorcycleModel('street_bike'), true);
  assert.equal(isMotorcycleModel('ducati_panigale_v4'), true);
  assert.equal(isMotorcycleModel('custom_id', 'Ducati Panigale Superbike'), true);
  assert.equal(isMotorcycleModel('custom_id', 'Vespa Sprint 150'), true);
  assert.equal(resolveVehicleBodyStyle('yamaha_r1m'), 'bike');

  assert.equal(isMotorcycleModel('italian_super'), false);
  assert.equal(isMotorcycleModel('toyota_revo'), false);
  assert.equal(isMotorcycleModel('tesla_model3'), false);
});

test('Motorcycles strictly reject 4-wheel car upgrades (EV battery, NOS, V8/V12 swaps, widebody, spoilers, AWD, camber)', () => {
  const base = createInitialGameState('tycoon_heir');
  const bikeInst = {
    ...base.vehicles[0],
    instanceId: 'veh_bike_test',
    modelId: 'street_bike',
    nameTh: 'Yamaha YZF-R1M Superbike',
    topSpeed: 49,
  };
  const bikeState = {
    ...base,
    cashThb: 50_000_000,
    vehicles: [bikeInst],
    activeVehicleInstanceId: bikeInst.instanceId,
  };

  const bannedActions: Parameters<typeof upgradeVehicleFullSpec>[1][] = [
    { kind: 'install_ev_battery' },
    { kind: 'engine_swap', swapId: 'v12_svj' },
    { kind: 'drivetrain', drivetrain: 'awd', priceThb: 95000, labelTh: 'AWD' },
    { kind: 'nos' },
    { kind: 'nos_refill' },
    { kind: 'widebody' },
    { kind: 'spoiler' },
    { kind: 'spoiler_style', style: 'gt_carbon', priceThb: 35000, labelTh: 'GT Wing' },
    { kind: 'hood', style: 'vented', priceThb: 28000, labelTh: 'Vented Carbon Hood' },
    { kind: 'front_splitter' },
    { kind: 'rear_diffuser' },
    { kind: 'roof_scoop' },
    { kind: 'camber', camberDeg: -9, priceThb: 18000 },
    { kind: 'drift_angle_kit' },
    { kind: 'pro_drift_pkg' },
  ];

  for (const act of bannedActions) {
    const res = upgradeVehicleFullSpec(bikeState, act);
    assert.equal(res.success, false, `Bike must reject incompatible car mod: ${act.kind}`);
  }

  // Valid bike upgrades (ECU, engine stage, fitment clamped to zero offset) still succeed
  const ecuRes = upgradeVehicleFullSpec(bikeState, { kind: 'ecu' });
  assert.equal(ecuRes.success, true);

  const fitmentRes = upgradeVehicleFullSpec(ecuRes.state, {
    kind: 'fitment',
    wheelSizeScale: 0.96,
    wheelOffsetMm: 35, // must be forced to 0 on bikes
    priceThb: 18000,
  });
  assert.equal(fitmentRes.success, true);
  assert.equal(fitmentRes.state.vehicles[0].upgrades.wheelOffsetMm, 0);
});

test('Bike physics leans INWARD into turns, shifts sequentially upward without locking in 1st gear, and uses motorcycle mass/redline', () => {
  const bikeProf = computeVehiclePerformanceProfile(49, { isBike: true, isEv: false });
  assert.equal(bikeProf.massKg, 195);
  assert.ok(bikeProf.redlineRpm >= 12_000, 'Sportbike redline should reach >= 12,000 RPM');

  // Turning right (steer = +1) leans bike inward (+rollRad) vs car outward (-rollRad)
  let bikeState = createVehiclePhysicsState(0, 0, Math.PI);
  let carState = createVehiclePhysicsState(0, 0, Math.PI);

  // Accelerate straight first to build speed & progressive upshift
  for (let i = 0; i < 240; i++) {
    bikeState = stepVehiclePhysics(
      bikeState,
      1 / 60,
      { steer: 0, throttle: 1, brake: false, nos: false },
      49,
      true,
      undefined,
      { isBike: true, vehicleHealth: 100, hasFuel: true }
    );
    carState = stepVehiclePhysics(
      carState,
      1 / 60,
      { steer: 0, throttle: 1, brake: false, nos: false },
      49,
      true,
      undefined,
      { isBike: false, vehicleHealth: 100, hasFuel: true }
    );
  }
  assert.ok(bikeState.speed > 20, `Expected strong bike acceleration, got speed=${bikeState.speed}`);
  assert.ok(bikeState.gear >= 3, `Expected sequential upshift past gear 1-2, got gear=${bikeState.gear}`);

  // Steer right for 20 frames and verify opposite lean signs
  for (let i = 0; i < 20; i++) {
    bikeState = stepVehiclePhysics(
      bikeState,
      1 / 60,
      { steer: 1, throttle: 0.7, brake: false, nos: false },
      49,
      true,
      undefined,
      { isBike: true, vehicleHealth: 100, hasFuel: true }
    );
    carState = stepVehiclePhysics(
      carState,
      1 / 60,
      { steer: 1, throttle: 0.7, brake: false, nos: false },
      49,
      true,
      undefined,
      { isBike: false, vehicleHealth: 100, hasFuel: true }
    );
  }
  assert.ok(bikeState.rollRad > 0.08, `Bike turning right (steer=+1) must lean inward (+rollRad), got ${bikeState.rollRad}`);
  assert.ok(carState.rollRad < -0.01, `Car turning right (steer=+1) must roll outward (-rollRad), got ${carState.rollRad}`);
});

test('27 Casino games remain intact and Mega-World landmarks map cleanly without stale small-map coordinates', () => {
  assert.equal(LOBBY_GAMES.length, 27, 'All 27 casino games must be available in SalonLobby');

  const casinoLm = MEGA_LANDMARKS.find((l) => l.action === 'casino');
  assert.ok(casinoLm, 'Grand Marina Club & Casino must exist in MEGA_LANDMARKS');
  assert.equal(mapMegaLandmarkToCityAction(casinoLm.action), 'casino');
  assert.equal(getMegaLandmarkIcon(casinoLm.action), '🎰');

  for (const lm of MEGA_LANDMARKS) {
    const mapped = mapMegaLandmarkToCityAction(lm.action);
    assert.ok(mapped.length > 0);
    assert.ok(getMegaLandmarkIcon(lm.action).length > 0);
  }
});
