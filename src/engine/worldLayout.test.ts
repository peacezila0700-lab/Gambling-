import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BTS_CORRIDOR,
  DIAGONAL_BOULEVARDS,
  EXPRESSWAY_NS_WEST,
  isInsideMajorZone,
  isOnAirportRunway,
  isOnDiagonalRoad,
  isOnRacetrackRoad,
  isOnTougeRoad,
  MAJOR_ZONES,
  TOUGE_WAYPOINTS,
  URBAN_NS_ROADS,
} from './worldLayout';
import { getSurfaceAt, groundHeightAt } from './cityCollisions';

test('worldLayout removes legacy western mountain-cutting grid lines and clears BTS from Victory Monument', () => {
  assert.ok(Math.min(...URBAN_NS_ROADS) >= -210);
  const btsDistFromOrigin = Math.abs(BTS_CORRIDOR.x);
  assert.ok(btsDistFromOrigin >= 40, `Expected BTS >= 40m from Victory Monument, got ${btsDistFromOrigin}`);
});

test('getSurfaceAt detects all diagonal boulevards, Touge S-curve, Airport runway, and Racetrack as paved roads', () => {
  for (const d of DIAGONAL_BOULEVARDS) {
    const mx = (d.x1 + d.x2) * 0.5;
    const mz = (d.z1 + d.z2) * 0.5;
    assert.equal(isOnDiagonalRoad(mx, mz), true, `Diagonal midpoint ${d.id} should match`);
    assert.equal(getSurfaceAt(mx, mz), 'asphalt', `Diagonal ${d.id} surface must be asphalt`);
  }

  for (const wp of TOUGE_WAYPOINTS.slice(1, 6)) {
    assert.equal(isOnTougeRoad(wp.x, wp.z), true);
    assert.equal(getSurfaceAt(wp.x, wp.z), 'mountain_road');
  }

  const rw = MAJOR_ZONES.AIRPORT_ZONE.runway;
  assert.equal(isOnAirportRunway((rw.x1 + rw.x2) * 0.5, rw.z), true);
  assert.equal(getSurfaceAt((rw.x1 + rw.x2) * 0.5, rw.z), 'asphalt');

  const rt = MAJOR_ZONES.RACETRACK_ZONE.startLine;
  assert.equal(isOnRacetrackRoad(rt.x, rt.z), true);
  assert.equal(getSurfaceAt(rt.x, rt.z), 'asphalt');
  assert.equal(isInsideMajorZone(rt.x, rt.z), true);
});

test('NS West Expressway supports smooth ramp climbing without teleporting from ground level', () => {
  assert.equal(groundHeightAt(EXPRESSWAY_NS_WEST.x, 0, 0), 0);

  let y = 0;
  for (let z = EXPRESSWAY_NS_WEST.minZ; z <= 0; z += 2) {
    y = groundHeightAt(EXPRESSWAY_NS_WEST.x, z, y);
  }
  assert.equal(y, EXPRESSWAY_NS_WEST.deckY);
});
