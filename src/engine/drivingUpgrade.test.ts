import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAerodynamicDownforce,
  createVehiclePhysicsState,
  stepVehiclePhysics,
} from './vehiclePhysics';
import {
  COASTAL_LOOP_RADIUS_M,
  OUTER_RING_MOTORWAY_RADIUS_M,
  TOLLWAY_EW,
  TOLLWAY_NS,
  TOLLWAY_SIDE_RAMPS,
  TOLLWAY_SIDE_RAMP_CENTER_OFFSET_M,
  resolveWorldSafetyBoundaries,
  queryMegaRoadField,
  sampleTollwaySideRamp,
} from './megaWorldCore';
import {
  classifyTrafficSpeedTier,
  computeLaneDisciplineOffset,
  computeRingLaneRadius,
} from './trafficRouting';
import { evaluateSculptedHeadPoint } from './characterHeadBuilder';
import { arrestPlayer, stepPrisonDay } from '../systems/deepLifeSystems';
import { createInitialGameState } from '../state/gameState';

test('Aerodynamic downforce scales quadratically with speed and responds to aero kits & dyno tuning', () => {
  const lowV = computeAerodynamicDownforce(30, 1450, 50, { hasSpoiler: true });
  const highV = computeAerodynamicDownforce(60, 1450, 50, { hasSpoiler: true });

  // F_down = 0.5 * rho * ClA * v^2 -> doubling speed quadruples downforce
  assert.ok(highV.downforceN > 0);
  assert.ok(Math.abs(highV.downforceN / lowV.downforceN - 4.0) < 0.01);
  assert.ok(Math.abs(highV.downforceKg / lowV.downforceKg - 4.0) < 0.01);
  assert.ok(highV.normalLoadMult > lowV.normalLoadMult);
  assert.ok(highV.aeroSquatM > lowV.aeroSquatM);
  assert.ok(highV.downforceAccelMs2 > lowV.downforceAccelMs2);

  // Adding rear spoiler + widebody + max dyno downforce strongly increases downforce
  const stockAero = computeAerodynamicDownforce(65, 1450, 10, { hasSpoiler: false, hasWidebodyAero: false });
  const fullAero = computeAerodynamicDownforce(65, 1450, 100, {
    hasSpoiler: true,
    hasWidebodyAero: true,
    ratedTopSpeedMs: 92,
  });
  assert.ok(fullAero.downforceKg > stockAero.downforceKg * 3.0);
  assert.ok(fullAero.normalLoadMult > 1.45);
});

test('High downforce measurably improves high-speed braking and telemetry in stepVehiclePhysics', () => {
  let lowAeroState = createVehiclePhysicsState(0, 0, 0);
  lowAeroState.vz = 68;
  lowAeroState.forwardSpeed = 68;
  lowAeroState.speed = 68;

  let highAeroState = createVehiclePhysicsState(0, 0, 0);
  highAeroState.vz = 68;
  highAeroState.forwardSpeed = 68;
  highAeroState.speed = 68;

  for (let i = 0; i < 60; i++) {
    lowAeroState = stepVehiclePhysics(
      lowAeroState,
      0.016,
      { steer: 0, throttle: -1, brake: true, nos: false },
      90,
      true,
      undefined,
      { dynoTune: { aeroDownforce: 0 }, hasSpoiler: false, hasWidebodyAero: false, roadGrip: 1 }
    );
    highAeroState = stepVehiclePhysics(
      highAeroState,
      0.016,
      { steer: 0, throttle: -1, brake: true, nos: false },
      90,
      true,
      undefined,
      { dynoTune: { aeroDownforce: 100 }, hasSpoiler: true, hasWidebodyAero: true, roadGrip: 1 }
    );
  }

  assert.ok(
    highAeroState.forwardSpeed < lowAeroState.forwardSpeed - 1.5,
    `High-aero car should brake harder at high speed: high=${highAeroState.forwardSpeed.toFixed(2)} vs low=${lowAeroState.forwardSpeed.toFixed(2)}`
  );
  assert.ok((highAeroState.downforceKg ?? 0) > (lowAeroState.downforceKg ?? 0) * 2.0);
  assert.ok((highAeroState.aeroSquatM ?? 0) > (lowAeroState.aeroSquatM ?? 0));
});

test('All 10 elevated expressway slip on-ramps climb smoothly C1 from ground to deckY and open merge windows', () => {
  assert.equal(TOLLWAY_SIDE_RAMPS.length, 10);

  for (const ramp of TOLLWAY_SIDE_RAMPS) {
    const crossCenter = ramp.tollFixedCoord + ramp.side * TOLLWAY_SIDE_RAMP_CENTER_OFFSET_M;
    const dir = ramp.topCoord >= ramp.groundCoord ? 1 : -1;
    const rampLen = Math.abs(ramp.topCoord - ramp.groundCoord);

    let prevY = -1;
    for (let step = 0; step <= 20; step++) {
      const along = ramp.groundCoord + dir * (rampLen * (step / 20));
      const x = ramp.axis === 'ew' ? along : crossCenter;
      const z = ramp.axis === 'ew' ? crossCenter : along;
      const sample = sampleTollwaySideRamp(ramp, x, z);
      assert.ok(sample !== null, `Ramp ${ramp.id} must sample cleanly at step ${step}`);
      assert.ok(sample.y >= prevY - 1e-6, `Ramp ${ramp.id} elevation must be monotonically non-decreasing`);
      if (prevY >= 0) {
        assert.ok(sample.y - prevY <= 0.85, `Ramp ${ramp.id} must have smooth slope without cliff jumps`);
      }
      prevY = sample.y;
    }

    // Foot starts at ground (y = 0) and crest reaches deckY (7.2m)
    const footX = ramp.axis === 'ew' ? ramp.groundCoord : crossCenter;
    const footZ = ramp.axis === 'ew' ? crossCenter : ramp.groundCoord;
    const topX = ramp.axis === 'ew' ? ramp.topCoord + dir * 20 : crossCenter;
    const topZ = ramp.axis === 'ew' ? crossCenter : ramp.topCoord + dir * 20;

    const footSample = sampleTollwaySideRamp(ramp, footX, footZ);
    const mergeSample = sampleTollwaySideRamp(ramp, topX, topZ);
    assert.ok(footSample && Math.abs(footSample.y) < 0.05);
    assert.ok(mergeSample && Math.abs(mergeSample.y - ramp.deckY) < 0.05 && mergeSample.inMergeZone);

    // queryMegaRoadField reports paved tollway asphalt at the merge apron
    const rq = queryMegaRoadField(topX, topZ, ramp.deckY);
    assert.equal(rq.onRoad, true, `Ramp ${ramp.id} merge apron must be drivable asphalt`);
    assert.equal(rq.roadKind, 'tollway');
    assert.ok(rq.groundY >= ramp.deckY - 0.1);

    // Barrier clamp MUST allow crossing from side ramp into main tollway deck inside merge window
    const bridgeCross = ramp.tollFixedCoord + ramp.side * (TOLLWAY_EW.halfWidth + 1.5);
    const bx = ramp.axis === 'ew' ? ramp.topCoord + dir * 22 : bridgeCross;
    const bz = ramp.axis === 'ew' ? bridgeCross : ramp.topCoord + dir * 22;
    const prevBridgeCross = ramp.tollFixedCoord + ramp.side * (TOLLWAY_EW.halfWidth - 2.0);
    const px = ramp.axis === 'ew' ? ramp.topCoord + dir * 22 : prevBridgeCross;
    const pz = ramp.axis === 'ew' ? prevBridgeCross : ramp.topCoord + dir * 22;
    const clamped = resolveWorldSafetyBoundaries(bx, bz, ramp.deckY, 0.9, px, pz);
    assert.equal(
      clamped.collided,
      false,
      `Ramp ${ramp.id} merge window must be open so cars can merge smoothly onto main expressway deck`
    );
  }
});

test('Slow-right (ขับช้าชิดขวา) and fast-left (ขับเร็วชิดซ้าย) holds in exact 3D vectors across all headings & rings', () => {
  // Vehicle speed tier classification
  assert.equal(classifyTrafficSpeedTier('bus', 11.2), 'slow');
  assert.equal(classifyTrafficSpeedTier('tuktuk', 12.2), 'slow');
  assert.equal(classifyTrafficSpeedTier('taxi', 14.5), 'slow');
  assert.equal(classifyTrafficSpeedTier('pickup', 15.4), 'slow');
  assert.equal(classifyTrafficSpeedTier('coupe', 21.0), 'fast');
  assert.equal(classifyTrafficSpeedTier('ev_sedan', 17.5), 'fast');
  assert.equal(classifyTrafficSpeedTier('bike', 18.2), 'fast');

  // Helper: in Three.js Y-up with fwd = (sin h, cos h), driver's RIGHT = (-cos h, sin h)
  const assertSlowRightFastLeft = (
    label: string,
    heading: number,
    slowPos: [number, number],
    fastPos: [number, number]
  ) => {
    const rightX = -Math.cos(heading);
    const rightZ = Math.sin(heading);
    const dx = slowPos[0] - fastPos[0];
    const dz = slowPos[1] - fastPos[1];
    const dotRight = dx * rightX + dz * rightZ;
    assert.ok(
      dotRight > 2.5,
      `${label}: slow vehicle must be strictly to driver's RIGHT of fast vehicle (dotRight=${dotRight.toFixed(2)}m)`
    );
  };

  // 1. Northbound & Southbound (CBD arterial, CBD grid, Suburb, Tollway NS)
  for (const kind of ['cbd_arterial', 'cbd_grid', 'suburb', 'tollway'] as const) {
    const slowOff = computeLaneDisciplineOffset('slow', kind);
    const fastOff = computeLaneDisciplineOffset('fast', kind);
    // Southbound (dir = +1, heading = 0, laneX = roadX + off)
    assertSlowRightFastLeft(`${kind} South`, 0, [slowOff, 0], [fastOff, 0]);
    // Northbound (dir = -1, heading = PI, laneX = roadX - off)
    assertSlowRightFastLeft(`${kind} North`, Math.PI, [-slowOff, 0], [-fastOff, 0]);
    // Eastbound (dir = +1, heading = +PI/2, laneZ = roadZ - off)
    assertSlowRightFastLeft(`${kind} East`, Math.PI / 2, [0, -slowOff], [0, -fastOff]);
    // Westbound (dir = -1, heading = -PI/2, laneZ = roadZ + off)
    assertSlowRightFastLeft(`${kind} West`, -Math.PI / 2, [0, slowOff], [0, fastOff]);
  }

  // 2. Outer Ring Motorway & Coastal Loop (both CW and CCW travel directions at arbitrary angle)
  const testAngles = [0, 0.7, Math.PI * 0.5, 2.3, -1.2];
  for (const isCoastal of [false, true]) {
    const baseR = isCoastal ? COASTAL_LOOP_RADIUS_M : OUTER_RING_MOTORWAY_RADIUS_M;
    for (const dir of [1, -1] as const) {
      const slowR = computeRingLaneRadius(baseR, dir, 'slow', isCoastal);
      const fastR = computeRingLaneRadius(baseR, dir, 'fast', isCoastal);
      for (const angle of testAngles) {
        const heading = Math.atan2(-Math.sin(angle) * dir, Math.cos(angle) * dir);
        const slowPos: [number, number] = [Math.cos(angle) * slowR, Math.sin(angle) * slowR];
        const fastPos: [number, number] = [Math.cos(angle) * fastR, Math.sin(angle) * fastR];
        assertSlowRightFastLeft(
          `${isCoastal ? 'Coastal' : 'Ring'} dir=${dir} a=${angle.toFixed(1)}`,
          heading,
          slowPos,
          fastPos
        );
        // Verify both slow and fast lanes remain squarely on paved highway asphalt
        const qSlow = queryMegaRoadField(slowPos[0], slowPos[1], 0);
        const qFast = queryMegaRoadField(fastPos[0], fastPos[1], 0);
        assert.equal(qSlow.onRoad, true, `Slow ring lane must stay on asphalt`);
        assert.equal(qFast.onRoad, true, `Fast ring lane must stay on asphalt`);
      }
    }
  }

  // 3. Verify tollway slow & fast lanes stay safely inside tollway deck half-width (11.5m)
  assert.ok(computeLaneDisciplineOffset('fast', 'tollway') < TOLLWAY_EW.halfWidth - 2.5);
  assert.ok(computeLaneDisciplineOffset('fast', 'tollway') < TOLLWAY_NS.halfWidth - 2.5);
});

test('Sculpted 3D character head has exact left-right symmetry, recessed sockets, nose contour, and V-line jaw taper', () => {
  const r = 0.162;
  // Bilateral symmetry check
  const leftEye = evaluateSculptedHeadPoint(-0.33, 0.06, 0.942, r, false);
  const rightEye = evaluateSculptedHeadPoint(0.33, 0.06, 0.942, r, false);
  assert.ok(Math.abs(leftEye[0] + rightEye[0]) < 1e-6);
  assert.ok(Math.abs(leftEye[1] - rightEye[1]) < 1e-6);
  assert.ok(Math.abs(leftEye[2] - rightEye[2]) < 1e-6);

  // Eye socket is recessed inward relative to brow & nose bridge
  const brow = evaluateSculptedHeadPoint(0.31, 0.23, 0.922, r, false);
  const noseTip = evaluateSculptedHeadPoint(0, -0.2, 0.98, r, false);
  assert.ok(noseTip[2] > leftEye[2] + 0.025, 'Sculpted nose tip must project smoothly forward of eye sockets');
  assert.ok(brow[2] > leftEye[2], 'Brow arch sits gently forward of recessed eye socket');

  // V-line jaw narrows cleanly relative to mid-cheek width
  const midCheek = evaluateSculptedHeadPoint(0.75, 0.0, 0.66, r, false);
  const lowerJaw = evaluateSculptedHeadPoint(0.75, -0.62, 0.23, r, false);
  assert.ok(lowerJaw[0] < midCheek[0] * 0.85, 'Lower jaw must taper cleanly inward');
});

test('Arresting player enters prison with servable daily activities that release cleanly to inPrisonDays === 0', () => {
  let state = createInitialGameState('office_salary');
  state = { ...state, cashThb: 0, wantedLevel: 3 };
  state = arrestPlayer(state, 'ขับรถหลบหนีและปะทะเจ้าหน้าที่ตำรวจ', 3);
  assert.ok(state.inPrisonDays >= 2);
  assert.equal(state.wantedLevel, 0);

  // Even with 0 THB cash, free daily prison activities must reduce sentence to 0 and release player!
  let released = false;
  let guard = 0;
  while (state.inPrisonDays > 0 && guard < 20) {
    const res = stepPrisonDay(state, 'work');
    state = res.nextState;
    released = res.released;
    guard++;
  }
  assert.equal(state.inPrisonDays, 0);
  assert.equal(released, true);
  assert.ok(state.cashThb > 0, 'Prison laundry work earns allowance while serving time');
});

