import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  HANDCRAFTED_SPLINE_ROADS,
  isCbdGridSuppressedAt,
  shouldSuppressSplineGuardrailAt,
} from '../engine/handcraftedRoads';
import {
  getBaseTerrainHeight,
  queryArchipelagoWaterChannel,
  queryMegaRoadField,
} from '../engine/megaWorldCore';
import {
  ALL_CITY_DISTRICT_PROFILES,
  getCityDistrictAt,
  MAP_DISTRICT_LABELS,
} from '../engine/cityZoning';
import { getPropertyStyleSpec, WalkInHouseManager } from '../engine/walkInHouseManager';

test('All 8 handcrafted spline roads stay completely clear of river and strait water', () => {
  assert.equal(HANDCRAFTED_SPLINE_ROADS.length, 8);
  for (const road of HANDCRAFTED_SPLINE_ROADS) {
    for (const s of road.samples) {
      const ch = queryArchipelagoWaterChannel(s.x, s.z);
      assert.equal(
        ch.inWater,
        false,
        `Spline ${road.id} sample (${s.x.toFixed(1)}, ${s.z.toFixed(1)}) landed inside ${ch.waterKind}`
      );
    }
  }
  const flyover = HANDCRAFTED_SPLINE_ROADS.find((r) => r.id === 'sathorn_flyover_curve');
  assert.ok(flyover, 'Expected sathorn_flyover_curve road');
  assert.equal(flyover.isElevatedFlyover, true);
  const peakY = Math.max(...flyover.samples.map((s) => s.y));
  assert.ok(peakY > 5, `Expected sathorn_flyover_curve peak elevation > 5m, got ${peakY}`);
});

test('Every handcrafted spline road midpoint (including new curves & elevated flyover) is drivable in queryMegaRoadField', () => {
  for (const road of HANDCRAFTED_SPLINE_ROADS) {
    const mid = road.samples[Math.floor(road.samples.length / 2)];
    const q = queryMegaRoadField(mid.x, mid.z, mid.y);
    assert.equal(
      q.onRoad,
      true,
      `Expected midpoint of ${road.id} (${mid.x.toFixed(1)}, ${mid.z.toFixed(1)}, y=${mid.y.toFixed(1)}) to be drivable road`
    );
  }
});

test('Guardrails suppress at spline endpoints and urban intersections, and redundant CBD grid lines yield to splines', () => {
  for (const road of HANDCRAFTED_SPLINE_ROADS) {
    assert.equal(shouldSuppressSplineGuardrailAt(road, 0), true, `${road.id} start should suppress guardrail`);
    assert.equal(
      shouldSuppressSplineGuardrailAt(road, road.samples.length - 1),
      true,
      `${road.id} end should suppress guardrail`
    );
  }

  // Chao Phraya S-curve replaces X=-400 (check z=100 away from active Z=0 EW boulevard!)
  assert.equal(isCbdGridSuppressedAt('ns', -400, 100), true);
  assert.equal(queryMegaRoadField(-400, 100, 0).onRoad, false, 'Suppressed X=-400 centerline must not register as road');

  // Touge Mountain Park suppresses internal straight grid lines
  assert.equal(isCbdGridSuppressedAt('ns', -1200, -1200), true);
  assert.equal(isCbdGridSuppressedAt('ew', -1200, -1200), true);

  // Sukhumvit Crescent replaces X=600, Z=600 inside [400..800]
  assert.equal(isCbdGridSuppressedAt('ns', 600, 600), true);
  assert.equal(isCbdGridSuppressedAt('ew', 600, 600), true);

  // Coastal Bay S-curve replaces Z=1000 inside [200..1000]
  assert.equal(isCbdGridSuppressedAt('ew', 1000, 600), true);

  // Victory Monument / Yaowarat / Thonglor core avenues stay active
  assert.equal(isCbdGridSuppressedAt('ns', 200, -100), false);
  assert.equal(isCbdGridSuppressedAt('ns', 200, 180), false);
});

test('Sculpted Touge mountain hill dome stays flat at tollways and touge start while rising >= 30m at summit', () => {
  assert.ok(getBaseTerrainHeight(-800, -1200) < 1.5, 'TOLLWAY_NS must remain flat');
  assert.ok(getBaseTerrainHeight(-1200, -800) < 1.5, 'TOLLWAY_EW must remain flat');
  assert.ok(getBaseTerrainHeight(-980, -850) < 1.5, 'Touge start must remain flat');
  assert.ok(getBaseTerrainHeight(-1210, -1350) >= 30, 'Touge summit hill must rise >= 30m');
  assert.ok(getBaseTerrainHeight(-1180, -1240) >= 35, 'BANGKOK hillside sign ridge must rise >= 35m');
});

test('City districts enforce distinct architectural palettes, height profiles, and map labels', () => {
  assert.ok(ALL_CITY_DISTRICT_PROFILES.length >= 7);
  assert.ok(MAP_DISTRICT_LABELS.length >= 7);

  const yaowarat = getCityDistrictAt(250, -150);
  assert.equal(yaowarat.id, 'yaowarat_chinatown');
  assert.ok(yaowarat.maxHeightM <= 20);
  assert.equal(yaowarat.allowedArchetypes.includes('office'), false);
  assert.equal(yaowarat.allowedArchetypes.includes('hotel'), false);

  const siam = getCityDistrictAt(0, 0);
  assert.equal(siam.id, 'siam_victory_core');
  assert.ok(siam.maxHeightM >= 80);

  const ids = new Set([
    getCityDistrictAt(0, 0).id,
    getCityDistrictAt(250, -150).id,
    getCityDistrictAt(300, 200).id,
    getCityDistrictAt(-350, 100).id,
    getCityDistrictAt(-1200, -1200).id,
    getCityDistrictAt(600, 1000).id,
    getCityDistrictAt(-1100, 800).id,
  ]);
  assert.equal(ids.size, 7, 'All 7 named districts must resolve distinctly');
});

test('WalkInHouseManager produces 6 distinct house archetypes with distinct bounds and all 4 hotspots', () => {
  const samples: Array<[string, Parameters<typeof getPropertyStyleSpec>[1]]> = [
    ['prop_dorm_1', 'dorm'],
    ['prop_apt_1', 'apartment'],
    ['prop_condo_1', 'condo'],
    ['prop_house_suburb', 'villa'],
    ['prop_villa_1', 'villa'],
    ['prop_mansion_2', 'mansion'],
  ];
  const archetypes = new Set(samples.map(([id, tier]) => getPropertyStyleSpec(id, tier).archetype));
  assert.equal(archetypes.size, 6, 'Expected 6 distinct HouseArchetype values');

  const roofStyles = new Set(samples.map(([id, tier]) => getPropertyStyleSpec(id, tier).roofStyle));
  assert.equal(roofStyles.size, 6, 'Expected 6 distinct RoofStyle values');

  const parent = new THREE.Group();
  const mgr = new WalkInHouseManager(parent);
  const sizes: string[] = [];

  for (const [propId, tier] of [
    ['prop_dorm_1', 'dorm'],
    ['prop_villa_1', 'villa'],
    ['prop_mansion_2', 'mansion'],
  ] as const) {
    mgr.rebuild(propId, tier);
    const box = new THREE.Box3().setFromObject(mgr.root);
    const size = new THREE.Vector3();
    box.getSize(size);
    sizes.push(`${size.x.toFixed(1)}x${size.y.toFixed(1)}x${size.z.toFixed(1)}`);

    const plot = mgr.getActivePlot();
    for (const action of ['sleep', 'pc', 'closet', 'kitchen'] as const) {
      let found = false;
      for (let dx = -12; dx <= 12 && !found; dx += 1.5) {
        for (let dz = -10; dz <= 10 && !found; dz += 1.5) {
          const hs = mgr.findNearbyHotspot(plot.x + dx, plot.z + dz, 2.5);
          if (hs?.action === action) found = true;
        }
      }
      assert.equal(found, true, `Property ${propId} must have reachable ${action} hotspot`);
    }
  }

  assert.equal(new Set(sizes).size, 3, `Expected 3 distinct bounding boxes, got ${sizes.join(', ')}`);
  mgr.dispose();
});
