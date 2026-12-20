import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAerodynamicDownforce,
  createVehiclePhysicsState,
  stepVehiclePhysics,
} from './vehiclePhysics';
import { computeWallCollisionResponse } from './vehicleDamage';
import {
  COASTAL_LOOP_RADIUS_M,
  OUTER_RING_MOTORWAY_RADIUS_M,
  SUSPENSION_BRIDGES,
  TOLLWAY_EW,
  TOLLWAY_NS,
  TOLLWAY_SIDE_RAMPS,
  TOLLWAY_SIDE_RAMP_CENTER_OFFSET_M,
  getBaseTerrainHeight,
  getSuspensionBridgeDeckY,
  queryArchipelagoWaterChannel,
  resolveWorldSafetyBoundaries,
  queryMegaRoadField,
  sampleTollwaySideRamp,
} from './megaWorldCore';
import {
  classifyTrafficSpeedTier,
  computeLaneDisciplineOffset,
  computeRingLaneRadius,
} from './trafficRouting';
import { isPedestrianForbiddenZone } from './pedestrianPhysics';
import { evaluateSculptedHeadPoint } from './characterHeadBuilder';
import { solveAtmosphereState } from './atmosphereSolver';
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

test('Authentic Thai LHT: slow-LEFT (ขับช้าชิดซ้าย) and fast-RIGHT (ขับเร็วชิดขวาแซง) holds across all headings & rings', () => {
  // Vehicle speed tier classification
  assert.equal(classifyTrafficSpeedTier('bus', 11.2), 'slow');
  assert.equal(classifyTrafficSpeedTier('tuktuk', 12.2), 'slow');
  assert.equal(classifyTrafficSpeedTier('taxi', 14.5), 'slow');
  assert.equal(classifyTrafficSpeedTier('pickup', 15.4), 'slow');
  assert.equal(classifyTrafficSpeedTier('coupe', 21.0), 'fast');
  assert.equal(classifyTrafficSpeedTier('ev_sedan', 17.5), 'fast');
  assert.equal(classifyTrafficSpeedTier('bike', 18.2), 'fast');

  // Helper: in Three.js Y-up with fwd = (sin h, cos h), driver's LEFT = (cos h, -sin h)
  const assertSlowLeftFastRight = (
    label: string,
    heading: number,
    slowPos: [number, number],
    fastPos: [number, number]
  ) => {
    const leftX = Math.cos(heading);
    const leftZ = -Math.sin(heading);
    const dx = slowPos[0] - fastPos[0];
    const dz = slowPos[1] - fastPos[1];
    const dotLeft = dx * leftX + dz * leftZ;
    assert.ok(
      dotLeft > 2.5,
      `${label}: slow vehicle must be strictly to driver's LEFT of fast vehicle (dotLeft=${dotLeft.toFixed(2)}m)`
    );
  };

  // 1. Northbound & Southbound (CBD arterial, CBD grid, Suburb, Tollway NS)
  for (const kind of ['cbd_arterial', 'cbd_grid', 'suburb', 'tollway'] as const) {
    const slowOff = computeLaneDisciplineOffset('slow', kind);
    const fastOff = computeLaneDisciplineOffset('fast', kind);
    // Southbound (dir = +1, heading = 0, laneX = roadX + off)
    assertSlowLeftFastRight(`${kind} South`, 0, [slowOff, 0], [fastOff, 0]);
    // Northbound (dir = -1, heading = PI, laneX = roadX - off)
    assertSlowLeftFastRight(`${kind} North`, Math.PI, [-slowOff, 0], [-fastOff, 0]);
    // Eastbound (dir = +1, heading = +PI/2, laneZ = roadZ - off)
    assertSlowLeftFastRight(`${kind} East`, Math.PI / 2, [0, -slowOff], [0, -fastOff]);
    // Westbound (dir = -1, heading = -PI/2, laneZ = roadZ + off)
    assertSlowLeftFastRight(`${kind} West`, -Math.PI / 2, [0, slowOff], [0, fastOff]);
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
        assertSlowLeftFastRight(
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
  assert.ok(computeLaneDisciplineOffset('slow', 'tollway') < TOLLWAY_EW.halfWidth - 2.5);
  assert.ok(computeLaneDisciplineOffset('slow', 'tollway') < TOLLWAY_NS.halfWidth - 2.5);

  // 4. Pedestrians are strictly forbidden on ALL suspension bridges & ramps, allowed on dry CBD sidewalks
  for (const br of SUSPENSION_BRIDGES) {
    const mid = (br.spanStart + br.spanEnd) * 0.5;
    const x = br.axis === 'ew' ? mid : br.fixedCoord;
    const z = br.axis === 'ew' ? br.fixedCoord : mid;
    assert.equal(isPedestrianForbiddenZone(x, z, br.deckY), true, `Bridge ${br.id} must ban pedestrians`);
  }
  assert.equal(isPedestrianForbiddenZone(14, 115, 0), false, 'Dry CBD sidewalk must allow pedestrians');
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

test('Indoor atmosphere solver attenuates noon sunlight to prevent character face and shirt blowout', () => {
  const outdoorNoon = solveAtmosphereState(12.5, 'sunny', false);
  const indoorNoon = solveAtmosphereState(12.5, 'sunny', true);

  assert.ok(outdoorNoon.sunIntensity > 1.2, 'Outdoor noon sun should remain bright and crisp');
  assert.ok(indoorNoon.sunIntensity <= 0.6, `Indoor sun intensity should be attenuated, got ${indoorNoon.sunIntensity}`);
  assert.ok(indoorNoon.hemiIntensity <= 0.6, `Indoor hemi intensity should be attenuated, got ${indoorNoon.hemiIntensity}`);
  assert.ok(indoorNoon.fillIntensity <= 0.3, `Indoor fill intensity should be attenuated, got ${indoorNoon.fillIntensity}`);
  assert.ok(indoorNoon.sunIntensity < outdoorNoon.sunIntensity * 0.5);
});

test('Independent front splitter & rear GT wing control aero balance, drag, and new performance parts boost power', async () => {
  const { simulateDynoPull } = await import('./dynoEngine');
  const { computeVehiclePerformanceProfile } = await import('./vehiclePhysics');

  const frontBiased = computeAerodynamicDownforce(70, 1450, 50, {
    frontSplitterPct: 100,
    rearWingDeg: 0,
    hasSpoiler: true,
    hasWidebodyAero: true,
  });
  const rearBiased = computeAerodynamicDownforce(70, 1450, 50, {
    frontSplitterPct: 0,
    rearWingDeg: 18,
    hasSpoiler: true,
    hasWidebodyAero: true,
  });
  assert.ok(frontBiased.aeroBalanceFrontPct > rearBiased.aeroBalanceFrontPct + 12);
  assert.ok(rearBiased.rearDownforceKg > frontBiased.rearDownforceKg);
  assert.ok(rearBiased.extraDragCdA > frontBiased.extraDragCdA);

  const stock = computeVehiclePerformanceProfile(62, {
    engineStage: 1,
    turboStage: 1,
    ecuStage: 0,
  });
  const built = computeVehiclePerformanceProfile(62, {
    engineStage: 1,
    turboStage: 1,
    ecuStage: 0,
    titaniumExhaust: true,
    bigIntercooler: true,
    carbonDriveshaft: true,
    carbonAeroKit: true,
    fuelSystemStage: 3,
    dynoTune: { fuelOctane: 'race_102', throttleMap: 'race' } as any,
  });
  assert.ok(built.peakWhp > stock.peakWhp * 1.25, `Built WHP ${built.peakWhp} should beat stock ${stock.peakWhp} by >25%`);
  assert.ok(built.massKg < stock.massKg - 30, 'Titanium exhaust + carbon aero pack must cut vehicle mass');
  assert.ok(built.ratedTopSpeedMs > stock.ratedTopSpeedMs);

  const dynoBuilt = simulateDynoPull(62, {
    engineStage: 2,
    turboStage: 2,
    ecuStage: 2,
    bigIntercooler: true,
    hasSpoiler: true,
    dynoTune: { rearWingDeg: 14, frontSplitterPct: 80, fuelOctane: 'race_102' } as any,
  });
  assert.ok(dynoBuilt.downforceAt300Kg > dynoBuilt.downforceAt200Kg);
  assert.ok(dynoBuilt.downforceAt200Kg > dynoBuilt.downforceAt100Kg);
});

test('Island 3 marina coastline is organically varied and market catalog includes ETFs, bonds/REITs, and commodities', async () => {
  const { queryArchipelagoWaterChannel } = await import('./megaWorldCore');
  const { EXCHANGE_CATALOG, getLiveAssetQuote, getMarketNewsCatalyst, findExchangeAsset } = await import(
    '../sim/exchangeCatalog'
  );

  // Island 3 Marina Lagoon is centered at (1900, 1200): sample water boundary radius across 8 bearings
  const radii: number[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    let boundary = 400;
    for (let r = 400; r <= 750; r += 5) {
      const w = queryArchipelagoWaterChannel(1900 + Math.cos(a) * r, 1200 + Math.sin(a) * r);
      if (w.inWater) {
        boundary = r;
        break;
      }
    }
    radii.push(boundary);
  }
  const minR = Math.min(...radii);
  const maxR = Math.max(...radii);
  assert.ok(maxR - minR >= 25, `Island 3 marina shoreline must be organic, got spread ${maxR - minR}m`);

  // Expanded investment classes & dividends
  assert.ok(EXCHANGE_CATALOG.some((a) => a.category === 'etf_funds'));
  assert.ok(EXCHANGE_CATALOG.some((a) => a.category === 'bonds_reit'));
  assert.ok(EXCHANGE_CATALOG.some((a) => a.category === 'commodities'));
  assert.ok(EXCHANGE_CATALOG.some((a) => (a.dividendYieldPct ?? 0) >= 4.0));

  // News catalyst & non-trivial regime movement on BTC
  const cat0 = getMarketNewsCatalyst(0);
  const cat14 = getMarketNewsCatalyst(14);
  assert.notEqual(cat0.headlineTh, cat14.headlineTh);
  const btc = findExchangeAsset('BTC/USDT');
  const prices = Array.from({ length: 40 }, (_, i) => getLiveAssetQuote(btc, i * 4).priceUsd);
  const spreadPct = (Math.max(...prices) - Math.min(...prices)) / btc.basePriceUsd;
  assert.ok(spreadPct > 0.04, `Expected realistic market swing >4%, got ${(spreadPct * 100).toFixed(2)}%`);
});

test('All island & river bridges span water completely, land flush on terrain, and connect to paved roads', () => {
  // 1. Every single bridge in SUSPENSION_BRIDGES must cover 100% of water with >= 15m margin & flush ramp feet
  for (const br of SUSPENSION_BRIDGES) {
    for (let a = br.spanStart - br.rampLen - 30; a <= br.spanEnd + br.rampLen + 30; a += 2) {
      if (a >= br.spanStart && a <= br.spanEnd) continue;
      const x = br.axis === 'ew' ? a : br.fixedCoord;
      const z = br.axis === 'ew' ? br.fixedCoord : a;
      assert.equal(
        queryArchipelagoWaterChannel(x, z).inWater,
        false,
        `Bridge ${br.id} has open water outside main span at (${x}, ${z})`
      );
    }

    const footA = br.spanStart - br.rampLen;
    const footB = br.spanEnd + br.rampLen;
    for (const [label, foot, preOffset] of [
      ['start', footA, -8],
      ['end', footB, 8],
    ] as const) {
      const fx = br.axis === 'ew' ? foot : br.fixedCoord;
      const fz = br.axis === 'ew' ? br.fixedCoord : foot;
      const px = br.axis === 'ew' ? foot + preOffset : br.fixedCoord;
      const pz = br.axis === 'ew' ? br.fixedCoord : foot + preOffset;
      assert.equal(queryArchipelagoWaterChannel(fx, fz).inWater, false, `${br.id} ${label} foot is in water`);
      const deck = getSuspensionBridgeDeckY(br, foot);
      assert.ok(deck !== null, `${br.id} ${label} deck must exist`);
      const groundY = Math.max(0, getBaseTerrainHeight(fx, fz));
      if (br.rampLen > 0) {
        assert.ok(
          Math.abs(deck.y - groundY) <= 0.15,
          `${br.id} ${label} ramp foot mismatch: deck=${deck.y.toFixed(2)} vs ground=${groundY.toFixed(2)}`
        );
      } else {
        assert.equal(deck.y, br.deckY, `${br.id} ${label} flat toll bridge must match deckY`);
      }
      const adjRoad = queryMegaRoadField(px, pz, br.rampLen > 0 ? groundY : br.deckY);
      assert.equal(adjRoad.onRoad, true, `${br.id} ${label} must connect to a paved road at (${px}, ${pz})`);
    }
  }

  // 2. Island 3 Marina has bridges on all 4 cardinal sides (West, East, North, South)
  for (const id of ['bridge_marina_west', 'bridge_marina_east', 'bridge_marina_north', 'bridge_marina_south']) {
    assert.ok(
      SUSPENSION_BRIDGES.some((b) => b.id === id),
      `Missing Marina cardinal bridge: ${id}`
    );
  }

  // 3. Every 400m major CBD EW avenue across the Chao Phraya River (-2400..+2400) has a bridge
  for (let z = -2400; z <= 2400; z += 400) {
    assert.ok(
      SUSPENSION_BRIDGES.some((b) => b.axis === 'ew' && b.fixedCoord === z && b.spanStart < -300),
      `Missing Chao Phraya river bridge on major CBD avenue z=${z}`
    );
  }
});

test('Wall collision slides tangentially with zero grazing damage and enforces anti-spam cooldowns', () => {
  // 1. High-speed grazing scrape along a wall (vx = 50 m/s forward, vz = -3 m/s gently into wall with normal (0, 1))
  const graze = computeWallCollisionResponse({
    vx: 50,
    vz: -3,
    normalX: 0,
    normalZ: 1,
    nowSec: 10.0,
    lastDamageSec: -999,
    lastAudioSec: -999,
  });
  assert.equal(graze.damage, 0, 'Grazing a barrier even at 180 km/h must deal 0 damage');
  assert.ok(graze.vx > 48, `Car must slide smoothly along wall tangent (got vx=${graze.vx.toFixed(2)})`);
  assert.ok(graze.vz >= 0 && graze.vz < 1.0, 'Grazing must not violently pinball back out');

  // 2. Hard perpendicular wall slam (vz = -28 m/s straight into wall) deals bounded damage <= 10%
  const slam = computeWallCollisionResponse({
    vx: 0,
    vz: -28,
    normalX: 0,
    normalZ: 1,
    nowSec: 10.0,
    lastDamageSec: -999,
    lastAudioSec: -999,
  });
  assert.ok(slam.damage >= 5 && slam.damage <= 10, `Head-on wall slam should deal 5-10%, got ${slam.damage}`);
  assert.equal(slam.playSound, true);

  // 3. Consecutive next-frame contact (0.016s later) must deal 0 spam damage and suppress audio
  const spam = computeWallCollisionResponse({
    vx: 0,
    vz: -28,
    normalX: 0,
    normalZ: 1,
    nowSec: 10.016,
    lastDamageSec: 10.0,
    lastAudioSec: 10.0,
  });
  assert.equal(spam.damage, 0, 'Cooldown must block per-frame wall damage spam');
  assert.equal(spam.playSound, false, 'Cooldown must block per-frame wall crash audio spam');
});



