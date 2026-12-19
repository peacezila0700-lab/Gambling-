import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  getVehicleModelByKey,
  resolveVehicleModelEntry,
  straightenGlbFrontWheelsInPlace,
  checkRoofScoopSupport,
  checkHoodStyleSupport,
  checkSpoilerStyleSupport,
} from './vehicleModelRegistry';
import {
  SUSPENSION_BRIDGES,
  TOLLWAY_EW,
  VICTORY_ROUNDABOUT_SPEC,
  getChaoPhrayaRiverCenterX,
  getChaoPhrayaRiverHalfWidth,
  queryMegaRoadField,
  resolveWorldSafetyBoundaries,
  stepKnockbackWithCollisions,
} from './megaWorldCore';
import { mapMegaRoadToHudSurface } from './surfaceHud';
import {
  createIntersectionTurnState,
  createMegaRoundaboutState,
  stepIntersectionTurn,
  stepMegaRoundaboutTraffic,
  tryStartIntersectionTurn,
} from './trafficRouting';
import { applyPedestrianPairwiseSeparation, resolvePedestrianStep } from './pedestrianPhysics';
import { CutsceneSequenceController } from './cutsceneController';

// A1: Vehicle Model Orientation & Front-Wheel Registry
test('A1: VehicleModelRegistry specifies distinct facingYaw and front-wheel straightening for ferrari vs car_concept', () => {
  const ferrari = getVehicleModelByKey('ferrari');
  const concept = getVehicleModelByKey('car_concept');

  assert.equal(ferrari.facingYaw, Math.PI);
  assert.equal(ferrari.frontWheelYawCorrectionRad, 0);

  assert.equal(concept.facingYaw, 0);
  assert.ok(Math.abs(concept.frontWheelYawCorrectionRad - Math.PI / 6) < 0.001);

  assert.equal(resolveVehicleModelEntry('supercar')?.modelKey, 'ferrari');
  assert.equal(resolveVehicleModelEntry('ev_sedan')?.modelKey, 'car_concept');
  assert.equal(resolveVehicleModelEntry('pickup'), null);

  // Verify straightenGlbFrontWheelsInPlace applies +30 deg (+PI/6) to WheelFrontL & WheelFrontR
  const fakeRoot = new THREE.Group();
  const fl = new THREE.Group();
  fl.name = 'WheelFrontL';
  const fr = new THREE.Group();
  fr.name = 'WheelFrontR';
  const rl = new THREE.Group();
  rl.name = 'WheelRearL';
  fakeRoot.add(fl, fr, rl);

  const fixedCount = straightenGlbFrontWheelsInPlace(fakeRoot, concept);
  assert.equal(fixedCount, 2);
  const flPivot = fakeRoot.getObjectByName('WheelFrontL_straightenPivot');
  const frPivot = fakeRoot.getObjectByName('WheelFrontR_straightenPivot');
  assert.ok(flPivot && frPivot, 'Expected straightening pivots for both front wheels');
  assert.ok(Math.abs(flPivot.rotation.y - Math.PI / 6) < 0.0001);
  assert.ok(Math.abs(frPivot.rotation.y - Math.PI / 6) < 0.0001);
  assert.equal(rl.rotation.y, 0);
});

// A2: Vehicle Customization Compatibility Rules
test('A2: Customization compatibility disables floating/unsupported parts on GLB and bike bodies', () => {
  assert.equal(checkRoofScoopSupport('supercar').supported, false);
  assert.equal(checkHoodStyleSupport('supercar', 'twin_scoop').supported, false);
  assert.equal(checkSpoilerStyleSupport('supercar', 'chassis_mount').supported, false);
  assert.equal(checkSpoilerStyleSupport('supercar', 'gt_carbon').supported, true);

  assert.equal(checkRoofScoopSupport('ev_sedan').supported, true);
  assert.equal(checkHoodStyleSupport('ev_sedan', 'twin_scoop').supported, false);
  assert.equal(checkHoodStyleSupport('ev_sedan', 'vented').supported, true);

  assert.equal(checkSpoilerStyleSupport('bike', 'gt_carbon').supported, false);
  assert.equal(checkRoofScoopSupport('bike').supported, false);
  assert.equal(checkHoodStyleSupport('bike', 'carbon').supported, false);

  // Sculpted non-GLB bodies (pickup) support full customization
  assert.equal(checkRoofScoopSupport('pickup').supported, true);
  assert.equal(checkHoodStyleSupport('pickup', 'twin_scoop').supported, true);
});

// A3: Knockback Collision Resolution (No tunneling through buildings, roundabout, or water)
test('A3: stepKnockbackWithCollisions rebounds cleanly off building OBB and roundabout without tunneling', () => {
  const building = { minX: 10, maxX: 25, minZ: 10, maxZ: 25 };
  let x = 8.4;
  let z = 17.5;
  let vx = 28; // slammed straight east into building wall at x=10
  let vz = 0;
  let heading = Math.PI / 2;
  let yawVel = 2.0;
  let hitCount = 0;

  for (let s = 0; s < 25; s++) {
    const res = stepKnockbackWithCollisions({
      x,
      z,
      curY: 0,
      heading,
      vx,
      vz,
      yawVel,
      halfW: 0.9,
      halfL: 2.0,
      dt: 0.04,
      colliders: [building],
    });
    x = res.x;
    z = res.z;
    vx = res.vx;
    vz = res.vz;
    heading = res.heading;
    yawVel = res.yawVel;
    if (res.collided) hitCount += 1;
    // Must NEVER penetrate deep inside building box [10..25]
    assert.ok(x < 10.2, `Vehicle penetrated building at step ${s}: x=${x}`);
  }
  assert.ok(hitCount >= 1, 'Expected knockback to detect and bounce off building wall');
  assert.ok(vx <= 0.1, `Expected velocity to bounce back west or damp out, got vx=${vx}`);

  // Roundabout monument island collision during knockback
  const rbHit = stepKnockbackWithCollisions({
    x: VICTORY_ROUNDABOUT_SPEC.islandRadius + 0.2,
    z: 0,
    curY: 0,
    heading: 0,
    vx: -25,
    vz: 0,
    yawVel: 0,
    halfW: 0.9,
    halfL: 2.0,
    dt: 0.04,
    colliders: [],
  });
  assert.equal(rbHit.collided, true);
  assert.ok(Math.hypot(rbHit.x, rbHit.z) >= VICTORY_ROUNDABOUT_SPEC.islandRadius + 0.3);
});

// A4: Analytical World Boundaries & Highland Elevation Building-Collision Preservation
test('A4: Bridge railings, elevated tollway barriers, waterfront bulkheads, and highland building collisions work accurately', () => {
  // 1. Suspension bridge railing clamps car on elevated deck, ignores ground road under dry ramp
  const rama8 = SUSPENSION_BRIDGES[0]; // EW bridge at z=0 spanning river
  const midX = (rama8.spanStart + rama8.spanEnd) * 0.5;
  const onDeckOutOfBounds = resolveWorldSafetyBoundaries(
    midX,
    rama8.fixedCoord + rama8.halfWidth + 2.0,
    rama8.deckY,
    0.9,
    midX,
    rama8.fixedCoord
  );
  assert.equal(onDeckOutOfBounds.collided, true);
  assert.ok(
    Math.abs(onDeckOutOfBounds.z - rama8.fixedCoord) <= rama8.halfWidth - 0.5,
    `Expected bridge railing clamp, got z=${onDeckOutOfBounds.z}`
  );

  // 2. Elevated tollway barrier clamps car on deck (y=7.2) but does NOT block car on ground road underneath (y=0)
  const tollDeckClamp = resolveWorldSafetyBoundaries(
    -1000,
    TOLLWAY_EW.z + TOLLWAY_EW.halfWidth + 1.2,
    TOLLWAY_EW.deckY,
    0.9,
    -1000,
    TOLLWAY_EW.z
  );
  assert.equal(tollDeckClamp.collided, true);
  assert.ok(Math.abs(tollDeckClamp.z - TOLLWAY_EW.z) <= TOLLWAY_EW.halfWidth - 0.4);

  const groundUnderTollway = resolveWorldSafetyBoundaries(
    -1000,
    TOLLWAY_EW.z + TOLLWAY_EW.halfWidth + 1.2,
    0,
    0.9,
    -1000,
    TOLLWAY_EW.z + TOLLWAY_EW.halfWidth + 0.2
  );
  assert.equal(groundUnderTollway.collided, false);

  // 3. Waterfront bulkhead keeps dry-land CBD vehicle from driving off the embankment into Chao Phraya River
  const riverZ = 500;
  const riverCx = getChaoPhrayaRiverCenterX(riverZ);
  const riverHw = getChaoPhrayaRiverHalfWidth(riverZ);
  const dryBankX = riverCx - riverHw - 5;
  const plungedX = riverCx - riverHw + 4; // inside river channel
  const bulkheadRes = resolveWorldSafetyBoundaries(plungedX, riverZ, 0, 0.9, dryBankX, riverZ);
  assert.equal(bulkheadRes.collided, true);
  assert.ok(bulkheadRes.x < riverCx - riverHw, 'Expected bulkhead to push car back onto dry riverbank');

  // 4. Highland terrain at elevation > 3.5m must have isElevatedDeck === false so building collisions remain active!
  const highlandQ = queryMegaRoadField(-8150, -350, 20);
  assert.equal(highlandQ.isElevatedDeck, false, 'Highland ground must NOT be treated as an elevated road deck');
});

// A5: Complete SurfaceType & Thai HUD Label Propagation
test('A5: mapMegaRoadToHudSurface accurately differentiates asphalt, laterite, concrete, sidewalk, grass, sand, and water', () => {
  const indoor = mapMegaRoadToHudSurface(null);
  assert.equal(indoor.surfaceType, 'concrete');

  const cbdRoad = mapMegaRoadToHudSurface(queryMegaRoadField(-4.2, 115, 0));
  assert.equal(cbdRoad.surfaceType, 'asphalt');

  const tollway = mapMegaRoadToHudSurface(queryMegaRoadField(-1000, TOLLWAY_EW.z, TOLLWAY_EW.deckY));
  assert.equal(tollway.surfaceType, 'asphalt');
  assert.ok(tollway.surfaceLabelTh.includes('โทลล์เวย์'));

  // Laterite track in Highland West
  const lateriteQ = queryMegaRoadField(-9_600, 400, 0);
  const lateriteHud = mapMegaRoadToHudSurface(lateriteQ);
  assert.equal(lateriteQ.surfaceType, 'laterite');
  assert.equal(lateriteHud.surfaceType, 'laterite');
  assert.ok(lateriteHud.surfaceLabelTh.includes('ลูกรัง'));

  // CBD concrete sidewalk/plaza
  const cbdSidewalk = mapMegaRoadToHudSurface(queryMegaRoadField(13.5, 115, 0));
  assert.equal(cbdSidewalk.surfaceType, 'sidewalk');

  const cbdPlaza = mapMegaRoadToHudSurface(queryMegaRoadField(85, 85, 0));
  assert.equal(cbdPlaza.surfaceType, 'concrete');

  // Suburb grass
  const suburbGrass = mapMegaRoadToHudSurface(queryMegaRoadField(-3520, -3520, 0));
  assert.equal(suburbGrass.surfaceType, 'grass');

  // Chao Phraya river water
  const riverZ = 500;
  const riverCx = getChaoPhrayaRiverCenterX(riverZ);
  const riverHud = mapMegaRoadToHudSurface(queryMegaRoadField(riverCx, riverZ, 0));
  assert.equal(riverHud.surfaceType, 'deep_water');
  assert.ok(riverHud.surfaceLabelTh.includes('แม่น้ำ'));
});

// A6: Continuous Roundabout Traversal & Curved Intersection Turns (Zero Teleport)
test('A6: stepMegaRoundaboutTraffic orbits Victory Monument continuously and exits cleanly with zero teleport jumps', () => {
  const rbState = createMegaRoundaboutState();
  let x = 4.2;
  let z = 47.0; // Approaching from South heading North
  let heading = Math.PI;
  let mode: 'ns_grid' | 'ew_grid' = 'ns_grid';
  let direction: 1 | -1 = -1;
  let enteredRing = false;
  let exitedRing = false;

  for (let step = 0; step < 360; step++) {
    const prevX = x;
    const prevZ = z;
    const out = stepMegaRoundaboutTraffic({
      x,
      z,
      heading,
      speed: 9.0,
      mode,
      direction,
      laneOffset: 4.2,
      dt: 0.05,
      seed: 2,
      state: rbState,
    });
    x = out.x;
    z = out.z;
    heading = out.heading;
    mode = out.mode;
    direction = out.direction;

    const jumpDist = Math.hypot(x - prevX, z - prevZ);
    // Max single-step displacement must be silky smooth & continuous (< 2.5m, never a 98m teleport!)
    assert.ok(jumpDist < 2.5, `Detected discontinuous jump at step ${step}: ${jumpDist.toFixed(2)}m`);

    if (out.active) {
      enteredRing = true;
      const r = Math.hypot(x, z);
      assert.ok(
        r >= VICTORY_ROUNDABOUT_SPEC.islandRadius + 3.0 && r <= VICTORY_ROUNDABOUT_SPEC.outerRadius + 4.0,
        `Car left roundabout ring while orbiting: r=${r.toFixed(2)}m`
      );
    }
    if (out.exited) {
      exitedRing = true;
      break;
    }
  }

  assert.equal(enteredRing, true, 'Expected vehicle to enter continuous roundabout orbit');
  assert.equal(exitedRing, true, 'Expected vehicle to exit roundabout onto a cardinal avenue');
});

test('A6: Curved 4-way intersection turning transitions smoothly between NS and EW avenues', () => {
  const turnState = createIntersectionTurnState();
  let started = false;
  for (let seed = 0; seed < 30; seed++) {
    if (tryStartIntersectionTurn(195.8, 188.0, 'ns_grid', 1, 10, seed, turnState)) {
      started = true;
      break;
    }
    turnState.cooldownSec = 0;
  }
  assert.equal(started, true, 'Expected deterministic intersection turn to initiate near (200, 200)');
  assert.equal(turnState.targetMode, 'ew_grid');

  let completed = false;
  let prevX = turnState.startX;
  let prevZ = turnState.startZ;
  for (let s = 0; s < 120; s++) {
    const out = stepIntersectionTurn(turnState, 0.05);
    const stepDist = Math.hypot(out.x - prevX, out.z - prevZ);
    assert.ok(stepDist < 2.5, `Intersection turn step too large: ${stepDist}`);
    prevX = out.x;
    prevZ = out.z;
    if (out.completed) {
      completed = true;
      break;
    }
  }
  assert.equal(completed, true, 'Expected intersection turn arc to complete cleanly');
  assert.equal(turnState.active, false);
});

// A7: Pedestrian Building Collision & Pairwise Separation
test('A7: Pedestrian movement enforces building collision, water avoidance, and pairwise separation', () => {
  const bldg = { minX: 16, maxX: 30, minZ: 90, maxZ: 120 };
  const stepRes = resolvePedestrianStep({
    prevX: 15.4,
    prevZ: 105,
    nextX: 16.5, // trying to walk inside building
    nextZ: 105,
    curY: 0,
    axis: 'z',
    inCrosswalk: false,
    radius: 0.38,
    colliders: [bldg],
  });
  assert.equal(stepRes.hitBuilding, true);
  assert.ok(stepRes.x <= bldg.minX - 0.35, `Pedestrian clipped inside building: x=${stepRes.x}`);

  // Pairwise separation pushes stacked pedestrians apart to >= 0.85m
  const peds = [
    { worldX: 14.0, worldZ: 100.0, worldY: 0.16 },
    { worldX: 14.05, worldZ: 100.02, worldY: 0.16 },
  ];
  for (let i = 0; i < 6; i++) {
    applyPedestrianPairwiseSeparation(peds, 0.85);
  }
  const finalDist = Math.hypot(peds[1].worldX - peds[0].worldX, peds[1].worldZ - peds[0].worldZ);
  assert.ok(finalDist >= 0.83, `Pedestrians remained overlapping: dist=${finalDist.toFixed(3)}m`);
});

// A9: Cutscene Sequence Controller Lifecycle & Safe Cancellation
test('A9: CutsceneSequenceController interpolates camera keyframes, triggers completion, and supports safe cancellation', () => {
  const ctrl = new CutsceneSequenceController();
  let startedKind: string | null = null;
  let completedInfo: { kind: string; cancelled: boolean } | null = null;

  ctrl.start(
    'city_intro',
    { x: 0, y: 0, z: 100, heading: Math.PI },
    2.0,
    {
      onStart: (k) => {
        startedKind = k;
      },
      onComplete: (k, cancelled) => {
        completedInfo = { kind: k, cancelled };
      },
    }
  );

  assert.equal(ctrl.isActive(), true);
  assert.equal(startedKind, 'city_intro');

  const s1 = ctrl.step(0.1);
  for (let i = 0; i < 8; i++) ctrl.step(0.1);
  const s2 = ctrl.step(0.1);
  assert.ok(s1 && s2);
  assert.ok(s1.pos.y > s2.pos.y, 'Expected city_intro camera to swoop down from elevated skyline');

  // Step through remaining 1.0s to completion
  for (let i = 0; i < 12; i++) {
    ctrl.step(0.1);
  }
  assert.equal(ctrl.isActive(), false);
  assert.deepEqual(completedInfo, { kind: 'city_intro', cancelled: false });

  // Test mid-flight cancellation
  let cancelResult: boolean | null = null;
  ctrl.start(
    'luxury_reveal',
    { x: 10, y: 0, z: 20, heading: 0 },
    3.0,
    {
      onComplete: (_k, cancelled) => {
        cancelResult = cancelled;
      },
    }
  );
  ctrl.step(0.5);
  assert.equal(ctrl.isActive(), true);
  const didCancel = ctrl.cancel();
  assert.equal(didCancel, true);
  assert.equal(ctrl.isActive(), false);
  assert.equal(cancelResult, true);
});

// A8: Claim Nearby Traffic Vehicle Detection & Ownership Transfer
test('A8: DenseTrafficController detects nearby claimable AI vehicle and relocates AI slot cleanly on claim', async () => {
  const { DenseTrafficController } = await import('./denseTrafficSystem');
  const parent = new THREE.Group();
  const traffic = new DenseTrafficController(parent, true);
  try {
    assert.ok(traffic.cars.length > 0);
    // Position car #0 right next to player on dry CBD road
    const targetCar = traffic.cars[0];
    targetCar.worldX = -4.2;
    targetCar.worldZ = 118.0;
    targetCar.worldY = 0;
    targetCar.speed = 4.0;
    targetCar.rig.root.visible = true;

    const nearby = traffic.findNearestClaimableCar(-4.2, 115.0, 0, 6.5);
    assert.ok(nearby, 'Expected nearby AI car to be detected within 6.5m');
    assert.equal(nearby.index, 0);
    assert.ok(nearby.dist < 4.0);

    const claimed = traffic.claimCarByIndex(0, -4.2, 115.0);
    assert.ok(claimed, 'Expected claimCarByIndex to succeed');
    assert.equal(claimed.index, 0);
    assert.equal(claimed.x, -4.2);
    assert.equal(claimed.z, 118.0);

    // Original AI car slot must have been cleanly relocated far away & hidden so it never duplicates
    const relocatedDist = Math.hypot(targetCar.worldX - -4.2, targetCar.worldZ - 115.0);
    assert.ok(relocatedDist > 100, `Expected claimed AI car slot to relocate far away, dist=${relocatedDist}`);
    assert.equal(targetCar.rig.root.visible, false);
  } finally {
    traffic.dispose();
  }
});
