import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCHIPELAGO_ISLANDS_5,
  ARCHIPELAGO_RING_RADIUS_M,
  CHUNK_SIZE_M,
  COASTAL_LOOP_RADIUS_M,
  DEFAULT_ROAD_SPAWN,
  MEGA_HOME_PLOTS,
  MEGA_LANDMARKS,
  OUTER_RING_MOTORWAY_RADIUS_M,
  SUSPENSION_BRIDGES,
  TOLL_PLAZAS,
  TOLLWAY_EW,
  TOLLWAY_NS,
  WORLD_HALF_EXTENT_M,
  canPlaceBuildingFootprint,
  canPlaceRoadsideProp,
  checkVehicleObbCollision,
  computeOnFootMoveVector,
  estimateDriveMinutes,
  findNearbyTollPlaza,
  getBaseTerrainHeight,
  getChaoPhrayaRiverCenterX,
  getMegaBiomeAt,
  hashChunkSeed,
  queryMegaRoadField,
  resolveRoundaboutCircleCollision,
  resolveSafeVehicleSpawn,
  resolveVehicleObbBuildingCollisions,
} from './megaWorldCore';

test('100km open world supports >10 minute continuous motorway and coastal island loop drives', () => {
  assert.equal(WORLD_HALF_EXTENT_M * 2, 100_000);
  const motorwayLoopMeters = 2 * Math.PI * OUTER_RING_MOTORWAY_RADIUS_M;
  const coastalLoopMeters = 2 * Math.PI * COASTAL_LOOP_RADIUS_M;
  const archipelagoLoopMeters = 2 * Math.PI * ARCHIPELAGO_RING_RADIUS_M;

  // Driving 140 km/h around outer ring motorway alone takes > 16 minutes; coastal loop > 36 minutes!
  assert.ok(estimateDriveMinutes(motorwayLoopMeters, 140) > 15);
  assert.ok(estimateDriveMinutes(coastalLoopMeters, 140) > 35);
  assert.ok(estimateDriveMinutes(archipelagoLoopMeters, 160) > 95);
});

test('Road-First SDF guarantees ZERO trees, streetlamps, or buildings ever spawn on any asphalt road across diverse chunks', () => {
  const testChunks: Array<[number, number]> = [
    [0, 0], // Victory Monument + CBD center
    [1, 0], // CBD Avenue
    [0, -2], // CBD + EW Tollway
    [-2, -2], // EW x NS Tollway Interchange
    [8, 8], // Suburbs
    [15, 0], // Outer Ring Motorway
    [34, 0], // Coastal Island Loop
    [-22, -2], // West Highland & Tollway
  ];

  let testedBuildings = 0;
  let testedTrees = 0;
  let testedLamps = 0;

  for (const [cx, cz] of testChunks) {
    const rng = hashChunkSeed(cx, cz, 7);
    const x0 = cx * CHUNK_SIZE_M;
    const z0 = cz * CHUNK_SIZE_M;

    for (let i = 0; i < 60; i++) {
      const px = x0 + rng() * CHUNK_SIZE_M;
      const pz = z0 + rng() * CHUNK_SIZE_M;

      if (canPlaceBuildingFootprint(px, pz, 14, 14)) {
        testedBuildings++;
        const centerQ = queryMegaRoadField(px, pz, 0);
        assert.equal(centerQ.onRoad, false, `Building center (${px},${pz}) must NEVER sit on road`);
        assert.ok(centerQ.distToAsphaltEdge >= 5.5);
      }

      if (canPlaceRoadsideProp(px, pz, 'tree')) {
        testedTrees++;
        const q = queryMegaRoadField(px, pz, 0);
        assert.equal(q.onRoad, false, `Tree (${px},${pz}) must NEVER sit on road`);
        assert.ok(q.distToAsphaltEdge >= 4.2);
      }

      if (canPlaceRoadsideProp(px, pz, 'lamp')) {
        testedLamps++;
        const q = queryMegaRoadField(px, pz, 0);
        assert.equal(q.onRoad, false, `Lamp (${px},${pz}) must NEVER sit on road`);
        assert.equal(q.nearIntersection, false);
        assert.ok(q.distToAsphaltEdge >= 1.6);
      }
    }
  }

  assert.ok(testedBuildings > 40, `Expected valid buildable lots across chunks, got ${testedBuildings}`);
  assert.ok(testedTrees > 60, `Expected valid roadside/park trees, got ${testedTrees}`);
  assert.ok(testedLamps >= 1, `Expected valid roadside lamps`);
});

test('Elevated Tollway prevents teleporting from underpass and climbs smoothly up C1 parabolic ramp', () => {
  // Driving underneath EW elevated tollway at (0, -800) on ground y=0 stays on ground y=0
  const under = queryMegaRoadField(0, TOLLWAY_EW.z, 0);
  assert.equal(under.groundY, 0);
  assert.equal(under.isElevatedDeck, false);

  // Driving smoothly up the East ramp (4340 -> 4200) climbs cleanly to deckY = 7.2m
  let y = 0;
  for (let x = TOLLWAY_EW.elevatedMaxX + TOLLWAY_EW.rampLen; x >= TOLLWAY_EW.elevatedMaxX; x -= 2) {
    y = queryMegaRoadField(x, TOLLWAY_EW.z, y).groundY;
  }
  assert.ok(Math.abs(y - TOLLWAY_EW.deckY) < 0.05, `Expected smooth climb to ${TOLLWAY_EW.deckY}m, got ${y}`);

  // All 8 Toll Plazas sit directly on tollway asphalt and are detected by findNearbyTollPlaza
  assert.equal(TOLL_PLAZAS.length, 8);
  for (const tp of TOLL_PLAZAS) {
    const q = queryMegaRoadField(tp.x, tp.z, tp.elevated ? TOLLWAY_EW.deckY : 0);
    assert.equal(q.onRoad, true, `Toll plaza ${tp.id} must sit on tollway road`);
    assert.equal(findNearbyTollPlaza(tp.x + 5, tp.z - 4)?.id, tp.id);
  }
});

test('All biomes, ocean causeways, landmarks, and real home plots sit cleanly in valid world zones', () => {
  assert.equal(getMegaBiomeAt(0, 0).biome, 'cbd');
  assert.equal(getMegaBiomeAt(3_600, -3_600).biome, 'suburb');
  assert.equal(getMegaBiomeAt(6_000, 0).biome, 'motorway_belt');
  assert.equal(getMegaBiomeAt(13_600, 0).biome, 'coast');
  assert.equal(getMegaBiomeAt(-9_500, 1_200).biome, 'highland');
  assert.equal(getMegaBiomeAt(24_000, 24_000).biome, 'ocean');
  assert.equal(getMegaBiomeAt(42_000, 0).biome, 'outer_island');

  // Ocean Causeway Bridge at (24,000, 0) is elevated asphalt above the ocean
  const bridge = queryMegaRoadField(24_000, 0, 5.2);
  assert.equal(bridge.onRoad, true);
  assert.equal(bridge.roadKind, 'causeway');
  assert.ok(bridge.groundY >= 5.0);

  // Every Mega Landmark & Home Plot must stay strictly OFF road asphalt
  for (const lm of MEGA_LANDMARKS) {
    const q = queryMegaRoadField(lm.x, lm.z, 0);
    assert.equal(q.onRoad, false, `Landmark ${lm.id} at (${lm.x},${lm.z}) must not block road asphalt`);
  }
  for (const hp of MEGA_HOME_PLOTS) {
    const q = queryMegaRoadField(hp.x, hp.z, 0);
    assert.equal(q.onRoad, false, `Home plot ${hp.propertyId} at (${hp.x},${hp.z}) must not block road asphalt`);
  }
  // N-S Tollway also registers cleanly
  assert.equal(queryMegaRoadField(TOLLWAY_NS.x, 0, TOLLWAY_NS.deckY).roadKind, 'tollway');
});

test('Safe vehicle spawn and true-circle Victory Monument roundabout never trap cars on spawn or turns', () => {
  // Default spawn sits on open CBD boulevard asphalt completely clear of the central monument island
  const spawnQ = queryMegaRoadField(DEFAULT_ROAD_SPAWN.x, DEFAULT_ROAD_SPAWN.z, 0);
  assert.equal(spawnQ.onRoad, true);
  assert.equal(resolveRoundaboutCircleCollision(DEFAULT_ROAD_SPAWN.x, DEFAULT_ROAD_SPAWN.z, 1.55).collided, false);

  // Legacy (0, 12) spawn inside Victory Monument island is automatically relocated to the open boulevard
  const rescued = resolveSafeVehicleSpawn(0, 12);
  assert.equal(rescued.x, DEFAULT_ROAD_SPAWN.x);
  assert.equal(rescued.z, DEFAULT_ROAD_SPAWN.z);
  assert.equal(rescued.yaw, DEFAULT_ROAD_SPAWN.yaw);

  // Driving all 360 degrees around the roundabout ring at r=32m (including 45° diagonal corners!) has 0 false collisions
  for (let deg = 0; deg < 360; deg += 15) {
    const rad = (deg * Math.PI) / 180;
    const rx = Math.cos(rad) * 32;
    const rz = Math.sin(rad) * 32;
    assert.equal(
      resolveRoundaboutCircleCollision(rx, rz, 1.55).collided,
      false,
      `Roundabout lane at ${deg}° (${rx.toFixed(1)}, ${rz.toFixed(1)}) must remain completely clear`
    );
  }

  // Driving into the monument center pushes smoothly outward along the radial normal
  const hit = resolveRoundaboutCircleCollision(0, 12, 1.55);
  assert.equal(hit.collided, true);
  assert.ok(hit.z >= 24.5);
  assert.equal(hit.normalZ, 1);
});

test('On-foot camera-decoupled walking moves straight forward/backward/right without spinning in circles', () => {
  const camYaw = Math.PI; // Facing North (-Z), screen-right is (+X)

  // Pushing joystick UP gives screen normY = -1 -> forwardInput = -normY = +1 (walks straight North -Z)
  let x = 0;
  let z = 0;
  for (let i = 0; i < 60; i++) {
    const m = computeOnFootMoveVector(camYaw, 1, 0);
    x += m.dirX * 0.1;
    z += m.dirZ * 0.1;
  }
  assert.ok(Math.abs(x) < 1e-6, `Expected straight walk (x≈0), got x=${x}`);
  assert.ok(Math.abs(z - -6) < 1e-6, `Expected z=-6 after 60 forward steps, got z=${z}`);

  // Pushing joystick DOWN (forwardInput = -1) walks straight South (+Z) toward camera without spinning
  const back = computeOnFootMoveVector(camYaw, -1, 0);
  assert.ok(Math.abs(back.dirX) < 1e-6);
  assert.ok(Math.abs(back.dirZ - 1) < 1e-6);

  // Pushing joystick RIGHT (rightInput = +1) walks straight East (+X)
  const right = computeOnFootMoveVector(camYaw, 0, 1);
  assert.ok(Math.abs(right.dirX - 1) < 1e-6);
  assert.ok(Math.abs(right.dirZ) < 1e-6);
});

test('Tight 2D SAT OBB car-to-car & car-to-building collisions have ZERO phantom air gaps', () => {
  // Two sedans driving side-by-side in adjacent lanes separated by 2.35m (halfW=0.88 each => 1.76m combined, 0.59m clear gap)
  const passRes = checkVehicleObbCollision(0, 0, 0, 0.88, 2.02, 2.35, 0, 0, 0.88, 2.02);
  assert.equal(passRes.collided, false, 'Expected side-by-side lane passing at 2.35m to have ZERO phantom collision');

  // Genuine side-swipe at 1.55m center-to-center (overlap ~0.21m)
  const hitRes = checkVehicleObbCollision(0, 0, 0, 0.88, 2.02, 1.55, 0, 0, 0.88, 2.02);
  assert.equal(hitRes.collided, true);
  assert.ok(hitRes.overlap > 0.15 && hitRes.overlap < 0.3);
  assert.ok(hitRes.normalX < -0.99, 'Expected push-out normal pointing away from right car (-X)');

  // Driving parallel 12cm clear of a building facade (building minX=10, car center at x=9.00, halfW=0.88 => edge at 9.88)
  const building = [{ minX: 10, maxX: 30, minZ: -10, maxZ: 10 }];
  const clearBld = resolveVehicleObbBuildingCollisions(9.0, 0, 0, 0.88, 2.02, building);
  assert.equal(clearBld.collided, false, 'Expected 12cm clearance off building facade to have ZERO phantom hit');

  // Clipping into the building wall pushes cleanly out to x <= 9.11
  const hitBld = resolveVehicleObbBuildingCollisions(9.45, 0, 0, 0.88, 2.02, building);
  assert.equal(hitBld.collided, true);
  assert.ok(hitBld.x <= 9.12, `Expected clean push-out outside building wall, got x=${hitBld.x}`);
});

test('5-Island Archipelago carves Chao Phraya River & sea straits while suspension bridges carry cars dry above water', () => {
  // Chao Phraya River flows directly between Island 1 (CBD East) and Island 2 (Thonburi West)
  const riverMid = getMegaBiomeAt(-508, 0);
  assert.equal(riverMid.biome, 'river');
  assert.equal(canPlaceBuildingFootprint(-508, 200, 14, 14), false, 'Buildings must never spawn in Chao Phraya River');
  assert.equal(canPlaceRoadsideProp(-508, 200, 'tree'), false, 'Trees must never spawn in Chao Phraya River');

  // Driving straight across Rama VIII Suspension Bridge at Z=0 carries the vehicle at y=8.6m above the river
  const rama8 = queryMegaRoadField(-508, 0, 0);
  assert.equal(rama8.onRoad, true);
  assert.equal(rama8.isElevatedDeck, true);
  assert.ok(rama8.groundY >= 8.0, `Expected Rama VIII deck >= 8.0m above river, got ${rama8.groundY}`);

  // Island 3 (Leonida Marina & Grand Casino Key) is surrounded by a sea strait and dry at its Casino center
  const marinaStrait = getMegaBiomeAt(1_250, 1_200);
  assert.equal(marinaStrait.biome, 'ocean');
  const marinaBridge = queryMegaRoadField(1_250, 1_200, 0);
  assert.equal(marinaBridge.onRoad, true);
  assert.ok(marinaBridge.groundY >= 6.0, `Expected Marina Bridge deck >= 6.0m, got ${marinaBridge.groundY}`);

  // Island 4 (Doi Suthep Highland) & Island 5 (Airport) are separated by navigable sea straits with elevated bridges
  assert.equal(getMegaBiomeAt(-6_570, 0).biome, 'ocean');
  assert.ok(queryMegaRoadField(-6_570, 0, 0).groundY >= 8.5);
  assert.equal(getMegaBiomeAt(0, -6_900).biome, 'ocean');
  assert.ok(queryMegaRoadField(0, -6_900, 0).groundY >= 8.5);

  // Every Landmark & Home Plot remains strictly on dry land (never river or ocean)
  for (const lm of MEGA_LANDMARKS) {
    const b = getMegaBiomeAt(lm.x, lm.z);
    assert.notEqual(b.biome, 'river', `Landmark ${lm.id} must be on dry land, not river`);
    assert.notEqual(b.biome, 'ocean', `Landmark ${lm.id} must be on dry land, not ocean`);
  }
  for (const hp of MEGA_HOME_PLOTS) {
    const b = getMegaBiomeAt(hp.x, hp.z);
    assert.notEqual(b.biome, 'river', `Home plot ${hp.propertyId} must be on dry land, not river`);
    assert.notEqual(b.biome, 'ocean', `Home plot ${hp.propertyId} must be on dry land, not ocean`);
  }
});

test('Under-bridge dry driving stays on ground without snapping onto decks, and surfaceType distinguishes asphalt, laterite, concrete, grass, sand, water', () => {
  // Driving on dry ground along cross-avenues/ramps underneath Rama VIII elevated spans keeps groundY=0
  const dryUnderRamaWest = queryMegaRoadField(-700, 0, 0);
  assert.equal(dryUnderRamaWest.isElevatedDeck, false);
  assert.equal(dryUnderRamaWest.groundY, 0);

  // Over Chao Phraya river channel, suspension bridge carries vehicles dry at deck height >= 8.0m
  const overRiver = queryMegaRoadField(-508, 0, 0);
  assert.equal(overRiver.isElevatedDeck, true);
  assert.ok(overRiver.groundY >= 8.0);
  assert.equal(overRiver.surfaceType, 'asphalt');

  // Laterite dirt/gravel track in Highland West & Rural Suburb returns distinct 'laterite' surfaceType
  const highlandLaterite = queryMegaRoadField(-9_600, 400, 0);
  assert.equal(highlandLaterite.onRoad, true);
  assert.equal(highlandLaterite.roadKind, 'laterite_track');
  assert.equal(highlandLaterite.surfaceType, 'laterite');

  // Off-road surfaces resolve cleanly across CBD plaza (concrete), park/suburb grass, water channel, and ocean
  const cbdPlazaLot = queryMegaRoadField(68, 68, 0);
  assert.equal(cbdPlazaLot.onRoad, false);
  assert.equal(cbdPlazaLot.surfaceType, 'concrete');

  const suburbLawn = queryMegaRoadField(3_068, 3_068, 0);
  assert.equal(suburbLawn.onRoad, false);
  assert.equal(suburbLawn.surfaceType, 'grass');

  const riverWater = queryMegaRoadField(-508, 220, 0);
  assert.equal(riverWater.surfaceType, 'water');
});

test('Big Audit V2 invariants: submerged riverbeds, Doi Suthep mountain relief, Bangsaen Cove, smooth bridge/causeway ramps, and 5-island warps', () => {
  // 1. 0% of Chao Phraya riverbed & strait centerline points may poke above water (-0.75m)
  for (let z = -6_400; z <= 6_400; z += 400) {
    const cx = getChaoPhrayaRiverCenterX(z);
    const bedY = getBaseTerrainHeight(cx, z);
    assert.ok(bedY < -0.8, `Riverbed at (${cx.toFixed(1)}, ${z}) poked above water: ${bedY.toFixed(2)}m`);
  }
  assert.ok(getBaseTerrainHeight(-6_570, 0) < -0.8, 'Western highland strait must stay submerged');
  assert.ok(getBaseTerrainHeight(0, -6_900) < -0.8, 'Northern airport strait must stay submerged');
  assert.ok(getBaseTerrainHeight(0, 6_900) < -0.8, 'Southern harbor strait must stay submerged');

  // 2. Island 4 (Doi Suthep Mountain) has genuine highland elevation & flanking peaks
  const highlandRoadY = getBaseTerrainHeight(-9_000, 0);
  const mountainPeakY = getBaseTerrainHeight(-9_000, -1_200);
  assert.ok(highlandRoadY >= 6.0, `Expected climbable highland road >= 6m, got ${highlandRoadY.toFixed(2)}m`);
  assert.ok(mountainPeakY >= 24.0, `Expected Doi Suthep peak >= 24m, got ${mountainPeakY.toFixed(2)}m`);

  // 3. Bangsaen Cove east of suburb_east_villa has beach sand & turquoise ocean
  assert.equal(getMegaBiomeAt(13_600, 0).biome, 'coast');
  assert.equal(getMegaBiomeAt(13_525, 250).biome, 'beach');
  assert.equal(getMegaBiomeAt(13_780, 260).biome, 'ocean');

  // 4. Smooth C1 ocean causeway ramp with no vertical cliff jumps
  let prevCausewayY = queryMegaRoadField(14_050, 0, 0).groundY;
  for (let x = 14_055; x <= 14_230; x += 5) {
    const nextY = queryMegaRoadField(x, 0, prevCausewayY).groundY;
    assert.ok(
      Math.abs(nextY - prevCausewayY) < 0.7,
      `Causeway cliff jump at x=${x}: ${prevCausewayY.toFixed(2)} -> ${nextY.toFixed(2)}`
    );
    prevCausewayY = nextY;
  }

  // 5. All 23 suspension bridges & 5 island warp points land cleanly on dry asphalt
  assert.equal(SUSPENSION_BRIDGES.length, 23);
  for (const isl of ARCHIPELAGO_ISLANDS_5) {
    const q = queryMegaRoadField(isl.warpX, isl.warpZ, 0);
    assert.equal(q.onRoad, true, `Island warp ${isl.id} at (${isl.warpX}, ${isl.warpZ}) must sit on asphalt road`);
    assert.equal(q.surfaceType, 'asphalt', `Island warp ${isl.id} must be asphalt, got ${q.surfaceType}`);
  }
  // Highway curb-flush CBD auto POIs sit close to main boulevard (<= 28m from road centerline) without blocking asphalt
  const garage = MEGA_LANDMARKS.find((l) => l.id === 'cbd_garage')!;
  const showroom = MEGA_LANDMARKS.find((l) => l.id === 'cbd_showroom')!;
  assert.ok(Math.abs(garage.x) <= 28, `Expected cbd_garage flush beside avenue, got x=${garage.x}`);
  assert.ok(Math.abs(showroom.x) <= 28, `Expected cbd_showroom flush beside avenue, got x=${showroom.x}`);
});

test('buildRoadSnappedGpsPath snaps diagonal CBD routes onto 200m orthogonal road avenues', async () => {
  const { buildRoadSnappedGpsPath } = await import('./megaWorldCore');
  const path = buildRoadSnappedGpsPath(-4, 115, 420, -310);
  assert.ok(path.length >= 3, `Expected multi-segment road-snapped path, got ${path.length} pts`);
  assert.deepEqual(path[0], { x: -4, z: 115 });
  assert.deepEqual(path[path.length - 1], { x: 420, z: -310 });
  // At least one intermediate corner must align on the 200m CBD avenue grid
  const hasGridCorner = path
    .slice(1, -1)
    .some((pt) => Math.abs(pt.x % 200) === 0 || Math.abs(pt.z % 200) === 0);
  assert.equal(hasGridCorner, true, `Expected intermediate turn snapped to 200m CBD grid: ${JSON.stringify(path)}`);
});





