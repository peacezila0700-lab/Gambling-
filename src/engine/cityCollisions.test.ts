import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  BEACH_START_X,
  CITY_LANDMARKS,
  CITY_ROAD_EW_ZS,
  CITY_ROAD_NS_XS,
  CityBoxCollider,
  DEEP_WATER_X,
  WATERLINE_X,
  coastalHighwayX,
  findNearestLandmark,
  getSurfaceAt,
  groundHeightAt,
  resolveCircleBuildingCollisions,
} from './cityCollisions';
import { buildCityDistricts } from './cityDistricts';
import { buildCityLandmarks } from './cityLandmarks';
import { buildCityMegaLandmarks } from './cityMegaLandmarks';
import { ResourceTracker } from './playerController';
import { CANAL_Z, EXPRESSWAY_EW } from './worldLayout';

function createNoopTracker(): ResourceTracker {
  return {
    trackGeo: <T extends THREE.BufferGeometry>(g: T) => g,
    trackMat: <T extends THREE.Material>(m: T) => m,
  };
}

test('resolveCircleBuildingCollisions pushes vehicle outside skyscraper AABB without NaN', () => {
  const building: CityBoxCollider = { minX: 16, maxX: 30, minZ: 16, maxZ: 30 };
  const res = resolveCircleBuildingCollisions(15.2, 22, 1.5, [building]);
  assert.equal(res.collided, true);
  assert.ok(res.x <= 14.51, `Expected x pushed outside minX-radius (<=14.5), got ${res.x}`);
  assert.equal(res.z, 22);
  assert.ok(Number.isFinite(res.x) && Number.isFinite(res.z));
});

test('resolveCircleBuildingCollisions leaves open road corridors completely unobstructed', () => {
  const buildings: CityBoxCollider[] = [
    { minX: 17, maxX: 31, minZ: 17, maxZ: 31 },
    { minX: -31, maxX: -17, minZ: -31, maxZ: -17 },
  ];
  for (const rx of CITY_ROAD_NS_XS) {
    const res = resolveCircleBuildingCollisions(rx, 0, 1.4, buildings);
    assert.equal(res.collided, false);
  }
  for (const rz of CITY_ROAD_EW_ZS) {
    const res = resolveCircleBuildingCollisions(0, rz, 1.4, buildings);
    assert.equal(res.collided, false);
  }
});

test('groundHeightAt prevents teleporting onto elevated flyover when driving underneath at ground level', () => {
  // Crossing directly under the elevated flyover deck (x=0, z=-140) while at y=0 MUST stay on ground y=0!
  assert.equal(groundHeightAt(0, -140, 0), 0);
  assert.equal(groundHeightAt(-50, -140, 0.2), 0);

  // Climbing smoothly up the East ramp from x=105 -> 0 reaches EXPRESSWAY_EW.deckY (6.8m)
  let y = 0;
  for (let x = EXPRESSWAY_EW.maxX; x >= EXPRESSWAY_EW.deckMaxX; x -= 1) {
    y = groundHeightAt(x, EXPRESSWAY_EW.z, y);
  }
  assert.equal(y, EXPRESSWAY_EW.deckY);
  assert.ok(Math.abs(coastalHighwayX(0) - coastalHighwayX(140)) > 5);
});

test('Victory Monument roundabout forms a true circular asphalt ring around the center island', () => {
  assert.equal(getSurfaceAt(18, 0), 'asphalt');
  assert.equal(getSurfaceAt(0, 18), 'asphalt');
  assert.equal(getSurfaceAt(-18, -10), 'asphalt');
  assert.equal(getSurfaceAt(14, 14), 'asphalt');
});

test('Beach shoreline height and South Urban Canal surface physics match visual geometry', () => {
  assert.equal(groundHeightAt(132, 0), 0);
  assert.ok(Math.abs(groundHeightAt(WATERLINE_X, 0) - -0.35) < 0.001);
  assert.equal(getSurfaceAt(BEACH_START_X + 2, 0), 'sand');
  assert.equal(getSurfaceAt(WATERLINE_X - 1, 0), 'sand');
  assert.equal(getSurfaceAt(WATERLINE_X + 1, 0), 'shallow_water');
  assert.equal(getSurfaceAt(DEEP_WATER_X + 1, 0), 'deep_water');

  // South Canal water off-bridge vs asphalt bridge decks
  assert.equal(getSurfaceAt(-100, CANAL_Z), 'shallow_water');
  assert.equal(groundHeightAt(-100, CANAL_Z), -0.45);
  assert.equal(getSurfaceAt(0, CANAL_Z), 'asphalt');
  assert.equal(groundHeightAt(0, CANAL_Z), 0);
});

test('findNearestLandmark detects all sculpted Bangkok-Miami interactive storefronts and mega-landmarks', () => {
  assert.ok(CITY_LANDMARKS.length >= 20, `Expected >= 20 landmarks, got ${CITY_LANDMARKS.length}`);
  for (const lm of CITY_LANDMARKS) {
    const found = findNearestLandmark(lm.markerX + 1.5, lm.markerZ - 1.5);
    assert.ok(found, `Expected to find landmark ${lm.id}`);
    assert.equal(found.id, lm.id);
  }
  assert.equal(findNearestLandmark(0, 0), null);
});

test('Static building, residential, and landmark colliders have zero unintended 3D overlaps', () => {
  const root = new THREE.Group();
  const tracker = createNoopTracker();
  const lmCtrl = buildCityLandmarks(root, tracker);
  const distCtrl = buildCityDistricts(root, tracker);
  const megaCtrl = buildCityMegaLandmarks(root, tracker);

  const tagged: Array<{ tag: string; box: CityBoxCollider }> = [
    ...lmCtrl.colliders.map((box, i) => ({ tag: `landmark[${i}]`, box })),
    ...distCtrl.colliders.map((box, i) => ({ tag: `district[${i}]`, box })),
    ...megaCtrl.colliders.map((box, i) => ({ tag: `mega[${i}]`, box })),
  ];

  const overlaps: string[] = [];
  for (let i = 0; i < tagged.length; i++) {
    for (let j = i + 1; j < tagged.length; j++) {
      const a = tagged[i].box;
      const b = tagged[j].box;
      const overlapX = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
      const overlapZ = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
      if (overlapX > 0.15 && overlapZ > 0.15) {
        overlaps.push(
          `${tagged[i].tag} (${a.minX.toFixed(1)}..${a.maxX.toFixed(1)}, ${a.minZ.toFixed(1)}..${a.maxZ.toFixed(1)}) vs ` +
            `${tagged[j].tag} (${b.minX.toFixed(1)}..${b.maxX.toFixed(1)}, ${b.minZ.toFixed(1)}..${b.maxZ.toFixed(1)})`
        );
      }
    }
  }
  assert.deepEqual(overlaps, [], `Detected overlapping static colliders:\n${overlaps.join('\n')}`);

  for (const lm of CITY_LANDMARKS) {
    const inside = tagged.find(
      ({ box }) => lm.markerX >= box.minX && lm.markerX <= box.maxX && lm.markerZ >= box.minZ && lm.markerZ <= box.maxZ
    );
    assert.equal(inside, undefined, `Landmark marker ${lm.id} (${lm.markerX}, ${lm.markerZ}) is trapped inside ${inside?.tag}`);
  }
});

test('curved coastal Highway boulevard registers as asphalt surface along its centerline', () => {
  for (const zSample of [-180, -60, 0, 60, 180]) {
    const cx = coastalHighwayX(zSample);
    assert.equal(
      getSurfaceAt(cx, zSample),
      'asphalt',
      `Expected coastalHighwayX(${zSample})=${cx.toFixed(1)} to be asphalt`
    );
  }
});

test('Static building and residential colliders never block N-S/E-W roads, coastal highway, or Airport Blvd', () => {
  const root = new THREE.Group();
  const tracker = createNoopTracker();
  const lmCtrl = buildCityLandmarks(root, tracker);
  const distCtrl = buildCityDistricts(root, tracker);
  const megaCtrl = buildCityMegaLandmarks(root, tracker);
  const allBoxes = [...lmCtrl.colliders, ...distCtrl.colliders, ...megaCtrl.colliders];

  // Check active urban N-S road lanes (X in CITY_ROAD_NS_XS, Z in [-255..255])
  for (const rx of CITY_ROAD_NS_XS) {
    for (let z = -255; z <= 255; z += 15) {
      if (rx === 0 && Math.abs(z) < 20) continue; // skip Victory Monument center island
      const hit = allBoxes.find((b) => rx >= b.minX && rx <= b.maxX && z >= b.minZ && z <= b.maxZ);
      assert.equal(hit, undefined, `N-S road x=${rx}, z=${z} blocked by collider ${JSON.stringify(hit)}`);
    }
  }

  // Check curved coastalHighwayX(z) centerline
  for (let z = -250; z <= 250; z += 12) {
    const cx = coastalHighwayX(z);
    const hit = allBoxes.find((b) => cx >= b.minX && cx <= b.maxX && z >= b.minZ && z <= b.maxZ);
    assert.equal(hit, undefined, `Coastal highway (${cx.toFixed(1)}, ${z}) blocked by collider ${JSON.stringify(hit)}`);
  }

  // Check straight Airport Blvd corridor (x = -40, z = -295..-215)
  for (let z = -295; z <= -215; z += 8) {
    const hit = allBoxes.find((b) => -40 >= b.minX && -40 <= b.maxX && z >= b.minZ && z <= b.maxZ);
    assert.equal(hit, undefined, `Airport Blvd (-40, ${z}) blocked by collider ${JSON.stringify(hit)}`);
  }
});

test('resolveCameraWallCollision pulls chase camera smoothly in front of blocking skyscraper walls', async () => {
  const { resolveCameraWallCollision } = await import('./cityCollisions');
  const wall: CityBoxCollider[] = [{ minX: -5, maxX: 5, minZ: 4, maxZ: 14 }];

  // Ray from focus (0, 0) to ideal camera (0, 10) hits wall front face at z = 4 - margin(0.65) = 3.35
  const blocked = resolveCameraWallCollision(0, 0, 0, 10, wall, 0.65);
  assert.equal(blocked.clipped, true);
  assert.ok(blocked.z <= 3.4 && blocked.z >= 2.1, `Expected camera pulled in front of wall, got z=${blocked.z}`);

  // Ray pointing away from wall (0, -10) stays unclipped
  const clear = resolveCameraWallCollision(0, 0, 0, -10, wall, 0.65);
  assert.equal(clear.clipped, false);
  assert.equal(clear.z, -10);
});

