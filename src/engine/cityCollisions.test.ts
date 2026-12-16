import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CITY_LANDMARKS,
  CITY_ROAD_EW_ZS,
  CITY_ROAD_NS_XS,
  CityBoxCollider,
  coastalHighwayX,
  findNearestLandmark,
  getSurfaceAt,
  groundHeightAt,
  resolveCircleBuildingCollisions,
} from './cityCollisions';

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

  // Climbing smoothly up the West ramp from x=-135 -> -95 -> 0 reaches y=7.5m
  let y = 0;
  for (let x = -135; x <= 0; x += 2) {
    y = groundHeightAt(x, -140, y);
  }
  assert.equal(y, 7.5);
  assert.ok(Math.abs(coastalHighwayX(0) - coastalHighwayX(140)) > 5);
});

test('Victory Monument roundabout forms a true circular asphalt ring around the center island', () => {
  assert.equal(getSurfaceAt(18, 0), 'asphalt');
  assert.equal(getSurfaceAt(0, 18), 'asphalt');
  assert.equal(getSurfaceAt(-18, -10), 'asphalt');
  assert.equal(getSurfaceAt(14, 14), 'asphalt');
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
