import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VehiclePhysicsState,
  computeEngineTorqueFactor,
  createVehiclePhysicsState,
  evaluateMoneyShift,
  setManualGear,
  shiftManualGear,
  stepVehiclePhysics,
  weatherToRoadGrip,
} from './vehiclePhysics';
import { simulateDynoPull } from './dynoEngine';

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
  const s6 = shiftManualGear(shiftManualGear(shiftManualGear(shiftManualGear(shiftManualGear(s1, 1), 1), 1), 1), 1);
  assert.equal(s6.gear, 6);

  let s6Sim = s6;
  for (let i = 0; i < 40; i++) {
    s1 = stepVehiclePhysics(s1, 1 / 60, { steer: 0, throttle: 1, brake: false, nos: false }, 48, true);
    s6Sim = stepVehiclePhysics(s6Sim, 1 / 60, { steer: 0, throttle: 1, brake: false, nos: false }, 48, true);
  }
  assert.ok(s1.speed > s6Sim.speed * 1.5, `Expected 1st gear (${s1.speed}) to launch faster than 6th gear (${s6Sim.speed})`);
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

test('strict EV vs ICE separation: EV uses kW + regen braking, never activates NOS, and has instant low-RPM torque', () => {
  const evLowTorque = computeEngineTorqueFactor(1200, 16500, true, 0);
  const iceLowTorque = computeEngineTorqueFactor(1200, 8000, false, 1);
  assert.ok(evLowTorque > iceLowTorque, `Expected EV low-RPM torque (${evLowTorque}) > ICE (${iceLowTorque})`);

  let ev = createVehiclePhysicsState(0, 0, 0, 100);
  for (let i = 0; i < 60; i++) {
    ev = stepVehiclePhysics(
      ev,
      1 / 60,
      { steer: 0, throttle: 1, brake: false, nos: true },
      58,
      true,
      undefined,
      { engineSwap: 'ev_tri_motor', hasNosKit: true, isEv: true }
    );
  }
  assert.equal(ev.nosActive, false, 'EV must never activate chemical NOS');
  assert.equal(ev.nosCharge, 0, 'EV nosCharge stays 0');
  assert.equal(ev.boostPsi, 0, 'EV has 0 turbo PSI');
  assert.equal(ev.evBoostActive, true, 'Holding NOS input on EV engages EV Overboost');
  assert.ok(ev.evPowerKw > 250, `Expected positive EV motor kW draw, got ${ev.evPowerKw}`);

  // Braking while moving triggers negative kW regen & battery recovery
  let totalRegenDelta = 0;
  for (let i = 0; i < 18; i++) {
    ev = stepVehiclePhysics(
      ev,
      1 / 60,
      { steer: 0, throttle: 0, brake: true, nos: false },
      58,
      true,
      undefined,
      { engineSwap: 'ev_tri_motor', isEv: true, dynoTune: { evRegenLevel: 90 } }
    );
    totalRegenDelta += ev.fuelBurnDelta;
  }
  assert.ok(ev.evPowerKw < 0, `Expected EV regen braking negative kW, got ${ev.evPowerKw}`);
  assert.ok(totalRegenDelta < 0, `Expected EV regen negative fuelBurnDelta, got ${totalRegenDelta}`);
});

test('damaged radiator overheats coolant into limp mode (>= 108C) and line-lock burnout heats & wears tires', () => {
  let hot = { ...createVehiclePhysicsState(0, 0, 0), coolantTempC: 102 };
  for (let i = 0; i < 240; i++) {
    hot = stepVehiclePhysics(
      hot,
      1 / 30,
      { steer: 0, throttle: 1, brake: false, nos: false },
      50,
      true,
      undefined,
      { radiatorHealth: 20, vehicleHealth: 45 }
    );
  }
  assert.equal(hot.isOverheating, true, `Expected coolant >= 108C, got ${hot.coolantTempC}`);

  let burnout = createVehiclePhysicsState(0, 0, 0);
  for (let i = 0; i < 120; i++) {
    burnout = stepVehiclePhysics(
      burnout,
      1 / 30,
      { steer: 0, throttle: 1, brake: true, nos: false },
      50,
      true
    );
  }
  assert.equal(burnout.isBurnout, true);
  assert.ok(burnout.tireTempC > 75, `Expected burnout to heat tires > 75C, got ${burnout.tireTempC}`);
  assert.ok(burnout.tireWearPct < 98, `Expected burnout to wear tires < 98%, got ${burnout.tireWearPct}`);
});

test('simulateDynoPull produces realistic WHP/torque curve, knock risk, and responds to tuning', () => {
  const stockPull = simulateDynoPull(62, {
    engineStage: 0,
    turboStage: 0,
    ecuStage: 0,
    dynoTune: { boostPsiTarget: 12, finalDriveRatio: 3.65, aeroDownforce: 20 },
  });
  const stage3Pull = simulateDynoPull(62, {
    engineStage: 3,
    turboStage: 3,
    ecuStage: 3,
    tireCompound: 'semi_slick',
    dynoTune: { boostPsiTarget: 26, finalDriveRatio: 4.15, aeroDownforce: 30, revLimitOffset: 600 },
  });
  const overboostedStock = simulateDynoPull(62, {
    engineStage: 0,
    turboStage: 1,
    ecuStage: 0,
    dynoTune: { boostPsiTarget: 28, revLimitOffset: 800 },
  });

  assert.ok(stockPull.points.length >= 30);
  assert.ok(stage3Pull.peakWhp > stockPull.peakWhp * 1.4, `Expected stage 3 WHP (${stage3Pull.peakWhp}) >> stock (${stockPull.peakWhp})`);
  assert.ok(stage3Pull.zeroTo100Sec < stockPull.zeroTo100Sec, `Expected faster 0-100 on stage 3`);
  assert.ok(stage3Pull.quarterMileSec < stockPull.quarterMileSec);
  assert.ok(overboostedStock.knockRiskPct > 40, `Expected high knock risk on overboosted stock block, got ${overboostedStock.knockRiskPct}%`);

  // Verify real-world physics law: WHP === Wheel Torque (Nm) at 7,127 RPM (5,252 RPM in lb-ft)
  const nearCross = stage3Pull.points.reduce((best, p) =>
    Math.abs(p.rpm - 7127) < Math.abs(best.rpm - 7127) ? p : best
  );
  const expectedWhp = (nearCross.torqueNm * nearCross.rpm) / 7127;
  assert.ok(
    Math.abs(nearCross.whp - expectedWhp) <= 3,
    `At ${nearCross.rpm} RPM, WHP (${nearCross.whp}) must equal torqueNm*RPM/7127 (${expectedWhp.toFixed(1)})`
  );
});

test('burnout brake release keeps driven wheel spin speed and engine RPM high without collapsing', () => {
  let ice = createVehiclePhysicsState(0, 0, 0);
  for (let i = 0; i < 45; i++) {
    ice = stepVehiclePhysics(ice, 1 / 60, { steer: 0, throttle: 1, brake: true, nos: false }, 58, true, undefined, {
      engineStage: 3,
      turboStage: 3,
      drivetrain: 'rwd',
    });
  }
  assert.equal(ice.isBurnout, true);
  const holdRpm = ice.rpm;
  assert.ok(holdRpm > 5000, `Expected burnout hold RPM > 5000, got ${holdRpm}`);
  assert.ok(ice.wheelSpinSpeedMs > 10, `Expected wheelSpinSpeedMs > 10 during burnout, got ${ice.wheelSpinSpeedMs}`);

  // Release brake while holding throttle: RPM must stay high (> 4800) instead of collapsing!
  for (let i = 0; i < 6; i++) {
    ice = stepVehiclePhysics(ice, 1 / 60, { steer: 0, throttle: 1, brake: false, nos: false }, 58, true, undefined, {
      engineStage: 3,
      turboStage: 3,
      drivetrain: 'rwd',
    });
  }
  assert.ok(ice.rpm > 4800, `Expected post-burnout release RPM > 4800, got ${ice.rpm}`);
  assert.ok(ice.wheelSlipRatio > 0.25, `Expected post-burnout tire slip > 0.25, got ${ice.wheelSlipRatio}`);
  assert.ok(ice.wheelSpinSpeedMs > ice.forwardSpeed, `Expected spinning driven wheels faster than chassis speed`);
});

test('AWD launch, Cooling Stage 3 thermal dissipation, and Clutch Stage 3 dyno gains work measurably', () => {
  let hotBase = { ...createVehiclePhysicsState(0, 0, 0), coolantTempC: 96 };
  let hotCooled = { ...createVehiclePhysicsState(0, 0, 0), coolantTempC: 96 };
  for (let i = 0; i < 120; i++) {
    hotBase = stepVehiclePhysics(hotBase, 1 / 30, { steer: 0, throttle: 1, brake: false, nos: false }, 55, true, undefined, {
      coolingStage: 0,
    });
    hotCooled = stepVehiclePhysics(hotCooled, 1 / 30, { steer: 0, throttle: 1, brake: false, nos: false }, 55, true, undefined, {
      coolingStage: 3,
    });
  }
  assert.ok(
    hotCooled.coolantTempC < hotBase.coolantTempC,
    `Expected Cooling St.3 (${hotCooled.coolantTempC}C) < St.0 (${hotBase.coolantTempC}C)`
  );

  const rwdDyno = simulateDynoPull(58, {
    engineStage: 2,
    turboStage: 2,
    drivetrain: 'rwd',
    coolingStage: 0,
    clutchStage: 0,
    dynoTune: { boostPsiTarget: 22 },
  });
  const awdProDyno = simulateDynoPull(58, {
    engineStage: 2,
    turboStage: 2,
    drivetrain: 'awd',
    coolingStage: 3,
    clutchStage: 3,
    dynoTune: { boostPsiTarget: 22 },
  });
  assert.ok(awdProDyno.zeroTo100Sec < rwdDyno.zeroTo100Sec, `Expected AWD + Clutch St.3 faster 0-100`);
  assert.ok(awdProDyno.knockRiskPct < rwdDyno.knockRiskPct, `Expected Cooling St.3 to lower knock risk`);
});

test('healthy ICE and EV vehicles stay cool (< 104C, no overheat) during 15s sustained full-throttle driving', () => {
  let ice = createVehiclePhysicsState(0, 0, 0);
  let ev = createVehiclePhysicsState(0, 0, 0);
  for (let i = 0; i < 450; i++) {
    ice = stepVehiclePhysics(ice, 1 / 30, { steer: 0, throttle: 1, brake: false, nos: false }, 55, true, undefined, {
      radiatorHealth: 100,
      coolingStage: 0,
    });
    ev = stepVehiclePhysics(ev, 1 / 30, { steer: 0, throttle: 1, brake: false, nos: false }, 58, true, undefined, {
      isEv: true,
      radiatorHealth: 100,
      coolingStage: 0,
    });
  }
  assert.equal(ice.isOverheating, false, `Healthy ICE must not overheat; got ${ice.coolantTempC}C`);
  assert.ok(ice.coolantTempC < 104, `Expected healthy ICE < 104C, got ${ice.coolantTempC}C`);
  assert.equal(ev.isOverheating, false, `Healthy EV must not overheat; got ${ev.coolantTempC}C`);
  assert.ok(ev.coolantTempC < 90, `Expected healthy EV < 90C, got ${ev.coolantTempC}C`);
});

test('braking deceleration operates in realistic 1.1G-1.8G envelope without instant 7.6G freeze', () => {
  let stock = { ...createVehiclePhysicsState(0, 0, 0), forwardSpeed: 28, vx: 0, vz: 28, speed: 28 };
  let brembo = { ...createVehiclePhysicsState(0, 0, 0), forwardSpeed: 28, vx: 0, vz: 28, speed: 28 };
  for (let i = 0; i < 60; i++) {
    stock = stepVehiclePhysics(stock, 1 / 60, { steer: 0, throttle: 0, brake: true, nos: false }, 55, true);
    brembo = stepVehiclePhysics(brembo, 1 / 60, { steer: 0, throttle: 0, brake: true, nos: false }, 55, true, undefined, {
      brakesStage: 3,
    });
  }
  const stockDrop = 28 - stock.forwardSpeed;
  const bremboDrop = 28 - brembo.forwardSpeed;
  assert.ok(stockDrop > 10.0 && stockDrop < 14.0, `Expected stock 1s drop 10-14 m/s (~1.17G), got ${stockDrop}`);
  assert.ok(bremboDrop > stockDrop && bremboDrop < 20.5, `Expected Stage-3 brakes faster stop (${bremboDrop})`);
});

test('3D slope gravity pulls stationary cars downhill and affects uphill vs flat climb speed', () => {
  let uphillCoast = createVehiclePhysicsState(0, 0, 0);
  let downhillCoast = createVehiclePhysicsState(0, 0, 0);
  let uphillDrive = createVehiclePhysicsState(0, 0, 0);
  let flatDrive = createVehiclePhysicsState(0, 0, 0);

  for (let i = 0; i < 60; i++) {
    uphillCoast = stepVehiclePhysics(uphillCoast, 1 / 60, { steer: 0, throttle: 0, brake: false, nos: false }, 52, true, undefined, {
      slopePitchRad: 0.25,
    });
    downhillCoast = stepVehiclePhysics(downhillCoast, 1 / 60, { steer: 0, throttle: 0, brake: false, nos: false }, 52, true, undefined, {
      slopePitchRad: -0.25,
    });
    uphillDrive = stepVehiclePhysics(uphillDrive, 1 / 60, { steer: 0, throttle: 0.6, brake: false, nos: false }, 52, true, undefined, {
      slopePitchRad: 0.22,
    });
    flatDrive = stepVehiclePhysics(flatDrive, 1 / 60, { steer: 0, throttle: 0.6, brake: false, nos: false }, 52, true, undefined, {
      slopePitchRad: 0,
    });
  }

  assert.ok(uphillCoast.forwardSpeed < -0.5, `Expected uphill slope to roll car backward, got ${uphillCoast.forwardSpeed}`);
  assert.ok(downhillCoast.forwardSpeed > 0.5, `Expected downhill slope to roll car forward, got ${downhillCoast.forwardSpeed}`);
  assert.ok(uphillDrive.forwardSpeed < flatDrive.forwardSpeed, `Expected slower climb uphill than flat`);
});

test('fixed <=1/60s sub-stepping makes dt=0.05 consistent with 3x dt=1/60s and integrates 2nd-order suspension', () => {
  let coarse = createVehiclePhysicsState(0, 0, 0);
  let fine = createVehiclePhysicsState(0, 0, 0);
  let coarseFuel = 0;
  let fineFuel = 0;

  for (let i = 0; i < 10; i++) {
    coarse = stepVehiclePhysics(coarse, 0.05, { steer: 0.35, throttle: 1, brake: false, nos: false }, 56, true);
    coarseFuel += coarse.fuelBurnDelta;
    for (let s = 0; s < 3; s++) {
      fine = stepVehiclePhysics(fine, 1 / 60, { steer: 0.35, throttle: 1, brake: false, nos: false }, 56, true);
      fineFuel += fine.fuelBurnDelta;
    }
  }

  assert.ok(Math.abs(coarse.x - fine.x) < 0.05, `Expected sub-stepped X match (${coarse.x} vs ${fine.x})`);
  assert.ok(Math.abs(coarse.z - fine.z) < 0.05, `Expected sub-stepped Z match (${coarse.z} vs ${fine.z})`);
  assert.ok(Math.abs(coarse.forwardSpeed - fine.forwardSpeed) < 0.05, `Expected speed match`);
  assert.ok(Math.abs(coarseFuel - fineFuel) < 0.005, `Expected summed fuel burn match (${coarseFuel} vs ${fineFuel})`);
  assert.ok(typeof fine.pitchVel === 'number' && typeof fine.rollVel === 'number');
  assert.ok(Math.abs(fine.rollRad) > 0.001, `Expected cornering roll angle from 2nd-order spring-damper`);
});

test('RWD tail-whip oversteer with TCS OFF & Drift Angle Kit breaks rear traction realistically and Anti-Lag backfires on lift-off', () => {
  let tcsOff = createVehiclePhysicsState(0, 0, 0);
  let tcsOn = createVehiclePhysicsState(0, 0, 0);

  // Build speed first
  for (let i = 0; i < 60; i++) {
    tcsOff = stepVehiclePhysics(tcsOff, 1 / 60, { steer: 0, throttle: 1, brake: false, nos: false }, 62, true, undefined, {
      engineStage: 3,
      turboStage: 3,
      drivetrain: 'rwd',
      diffType: 'drift_welded',
      tireCompound: 'drift',
      driftAngleKit: true,
      antiLagPop: true,
      tcsMode: 'off',
    });
    tcsOn = stepVehiclePhysics(tcsOn, 1 / 60, { steer: 0, throttle: 1, brake: false, nos: false }, 62, true, undefined, {
      engineStage: 3,
      turboStage: 3,
      drivetrain: 'rwd',
      diffType: 'open',
      driftAngleKit: false,
      tcsMode: 'on',
    });
  }

  // Steer hard under full power -> RWD TCS OFF + Welded Diff + Drift Kit whips the tail out cleanly
  let peakSlipOff = 0;
  let peakSlipOn = 0;
  let driftedOff = false;
  for (let i = 0; i < 55; i++) {
    tcsOff = stepVehiclePhysics(tcsOff, 1 / 60, { steer: 0.9, throttle: 1, brake: i < 12, nos: false }, 62, true, undefined, {
      engineStage: 3,
      turboStage: 3,
      drivetrain: 'rwd',
      diffType: 'drift_welded',
      tireCompound: 'drift',
      driftAngleKit: true,
      antiLagPop: true,
      tcsMode: 'off',
    });
    tcsOn = stepVehiclePhysics(tcsOn, 1 / 60, { steer: 0.9, throttle: 1, brake: i < 12, nos: false }, 62, true, undefined, {
      engineStage: 3,
      turboStage: 3,
      drivetrain: 'rwd',
      diffType: 'open',
      driftAngleKit: false,
      tcsMode: 'on',
    });
    peakSlipOff = Math.max(peakSlipOff, Math.abs(tcsOff.slipAngleDeg ?? 0));
    peakSlipOn = Math.max(peakSlipOn, Math.abs(tcsOn.slipAngleDeg ?? 0));
    if (tcsOff.isDrifting) driftedOff = true;
  }

  assert.equal(driftedOff, true, 'Expected RWD TCS OFF + Welded Diff + Drift Kit to break rear traction into tail-whip drift');
  assert.ok(peakSlipOff > 10, `Expected significant tail-whip slip angle > 10 deg, got ${peakSlipOff.toFixed(1)}`);
  assert.ok(peakSlipOff > peakSlipOn * 1.4, `Expected TCS OFF slip (${peakSlipOff.toFixed(1)}) >> TCS ON (${peakSlipOn.toFixed(1)})`);

  // Lift off throttle at high RPM -> Anti-Lag Pop & Bang fires exhaust backfire
  let sawBackfire = false;
  for (let i = 0; i < 15; i++) {
    tcsOff = stepVehiclePhysics(tcsOff, 1 / 60, { steer: 0, throttle: 0, brake: false, nos: false }, 62, true, undefined, {
      engineStage: 3,
      turboStage: 3,
      drivetrain: 'rwd',
      diffType: 'drift_welded',
      tireCompound: 'drift',
      driftAngleKit: true,
      antiLagPop: true,
      tcsMode: 'off',
    });
    if (tcsOff.isBackfiring) sawBackfire = true;
  }
  assert.equal(sawBackfire, true, 'Expected Anti-Lag Pop & Bang to trigger exhaust backfire on high-RPM lift-off');
});

test('EV starts cleanly from gear 0 or gear -1 into forward drive without Neutral/reverse trap or NaN burnout', () => {
  // Starting EV in gear 0: pressing forward throttle engages gear 1 and accelerates forward immediately
  let evNeutral: VehiclePhysicsState = { ...createVehiclePhysicsState(0, 0, 0), gear: 0 };
  for (let i = 0; i < 45; i++) {
    evNeutral = stepVehiclePhysics(evNeutral, 1 / 60, { steer: 0, throttle: 1, brake: false, nos: false }, 58, true, undefined, {
      isEv: true,
      engineSwap: 'ev_tri_motor',
    });
  }
  assert.equal(evNeutral.gear, 1, `Expected EV to engage gear 1 cleanly from Neutral, got ${evNeutral.gear}`);
  assert.ok(evNeutral.forwardSpeed > 8, `Expected EV forward speed > 8 m/s, got ${evNeutral.forwardSpeed}`);
  assert.ok(Number.isFinite(evNeutral.fuelBurnDelta) && Number.isFinite(evNeutral.rpm));

  // Starting EV rolling gently backward in gear -1: pressing forward throttle shifts to gear 1 and accelerates forward
  let evRev: VehiclePhysicsState = { ...createVehiclePhysicsState(0, 0, 0), gear: -1, forwardSpeed: -0.4, vz: -0.4, speed: -0.4 };
  for (let i = 0; i < 45; i++) {
    evRev = stepVehiclePhysics(evRev, 1 / 60, { steer: 0, throttle: 1, brake: false, nos: false }, 58, true, undefined, {
      isEv: true,
      engineSwap: 'ev_tri_motor',
    });
  }
  assert.equal(evRev.gear, 1, `Expected EV to shift from reverse (-1) to Drive (1), got ${evRev.gear}`);
  assert.ok(evRev.forwardSpeed > 8, `Expected EV recovery forward speed > 8 m/s, got ${evRev.forwardSpeed}`);
});

test('Normal dry-road cornering stays planted without excessive sliding or twitchy yaw spin', () => {
  let state: VehiclePhysicsState = {
    ...createVehiclePhysicsState(0, 0, 0),
    forwardSpeed: 24,
    vz: 24,
    speed: 24,
    gear: 3,
  };
  let maxSlipDeg = 0;
  let maxYawRate = 0;
  for (let i = 0; i < 60; i++) {
    state = stepVehiclePhysics(
      state,
      1 / 60,
      { steer: 0.65, throttle: 0.45, brake: false, nos: false },
      72,
      true,
      undefined,
      { drivetrain: 'rwd', tcsMode: 'on', tireCompound: 'street', diffType: 'open' }
    );
    maxSlipDeg = Math.max(maxSlipDeg, Math.abs(state.slipAngleDeg ?? 0));
    maxYawRate = Math.max(maxYawRate, Math.abs(state.yawRate));
  }
  assert.ok(maxSlipDeg < 6.0, `Expected planted dry-road slip angle < 6 deg, got ${maxSlipDeg.toFixed(2)}`);
  assert.ok(maxYawRate < 1.35, `Expected smooth street-car yaw rate < 1.35 rad/s, got ${maxYawRate.toFixed(2)}`);
  assert.equal(state.isDrifting, false, 'Normal street cornering must not accidentally trigger drift');
});

test('setManualGear switches directly to any H-pattern gear (R, N, 1-6) in manual mode', () => {
  const base = createVehiclePhysicsState(0, 0, 0);
  const g4 = setManualGear(base, 4);
  assert.equal(g4.transmissionMode, 'manual');
  assert.equal(g4.gear, 4);
  const rev = setManualGear(g4, -1);
  assert.equal(rev.gear, -1);
  const neutral = setManualGear(rev, 0);
  assert.equal(neutral.gear, 0);
});

test('evaluateMoneyShift damages or blows engine on high-speed downshifts (e.g. 2->1 / 4->1) and leaves upshifts safe', () => {
  // Upshift is always safe
  assert.equal(evaluateMoneyShift(2, 1, 18, 70, 7500, false).triggered, false);
  // High-speed 4 -> 1 money shift blows the engine
  const catastrophic = evaluateMoneyShift(1, 4, 42, 70, 7500, false);
  assert.equal(catastrophic.triggered, true);
  assert.equal(catastrophic.engineBlown, true);
  assert.ok(catastrophic.damagePct >= 95);
  // Aggressive 2 -> 1 at high speed causes real engine damage & temp spike
  const harsh = evaluateMoneyShift(1, 2, 24, 70, 7500, false);
  assert.equal(harsh.triggered, true);
  assert.ok(harsh.damagePct >= 15);
  assert.ok(harsh.overRevRpm > 7500);
});

test('Fatal overheating >= 111C continuously drains real engine health every step', () => {
  const hot: VehiclePhysicsState = {
    ...createVehiclePhysicsState(0, 0, 0),
    coolantTempC: 122,
    isOverheating: true,
    forwardSpeed: 10,
    vz: 10,
    speed: 10,
    gear: 2,
  };
  const next = stepVehiclePhysics(
    hot,
    1 / 60,
    { steer: 0, throttle: 1, brake: false, nos: false },
    70,
    true,
    undefined,
    { radiatorHealth: 20 }
  );
  assert.ok((next.overheatDamage ?? 0) > 0, 'Overheated engine at 122C must take active health damage');
});





