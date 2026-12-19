import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BTS_CORRIDOR,
  DIAGONAL_BOULEVARDS,
  EXPRESSWAY_EW,
  EXPRESSWAY_INTERCHANGE_ARC,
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

test('NS West Expressway -> Curved Interchange -> EW Expressway supports continuous smooth driving without teleports', () => {
  assert.equal(groundHeightAt(EXPRESSWAY_NS_WEST.x, 0, 0), 0);

  // Climb North ramp onto NS West deck
  let y = 0;
  let maxGrade = 0;
  for (let z = EXPRESSWAY_NS_WEST.minZ; z <= -108; z += 2) {
    const nextY = groundHeightAt(EXPRESSWAY_NS_WEST.x, z, y);
    const grade = Math.abs(nextY - y) / 2;
    if (grade > maxGrade) maxGrade = grade;
    y = nextY;
  }
  assert.equal(y, EXPRESSWAY_NS_WEST.deckY);
  assert.ok(maxGrade <= 0.08, `Expected NS West ramp max grade <= 8%, got ${(maxGrade * 100).toFixed(2)}%`);

  // Traverse sweeping curved interchange onto EW Expressway deck
  const ic = EXPRESSWAY_INTERCHANGE_ARC;
  for (let s = 0; s <= 20; s++) {
    const ang = ic.startAngle + (s / 20) * (ic.endAngle - ic.startAngle);
    const ix = ic.cx + Math.cos(ang) * ic.radius;
    const iz = ic.cz + Math.sin(ang) * ic.radius;
    y = groundHeightAt(ix, iz, y);
    assert.equal(y, ic.deckY, `Interchange step ${s} must remain cleanly at deck height ${ic.deckY}m`);
  }

  // Cruise EW deck and descend East 105m ramp back to ground level with <= 8% max grade
  let maxEwGrade = 0;
  for (let x = -178; x <= EXPRESSWAY_EW.maxX; x += 2) {
    const nextY = groundHeightAt(x, EXPRESSWAY_EW.z, y);
    const grade = Math.abs(nextY - y) / 2;
    if (grade > maxEwGrade) maxEwGrade = grade;
    y = nextY;
  }
  assert.ok(y <= 0.05, `Expected clean touchdown at East ramp end, got ${y}`);
  assert.ok(maxEwGrade <= 0.08, `Expected EW ramp max grade <= 8%, got ${(maxEwGrade * 100).toFixed(2)}%`);

  // BTS Skytrain vertical clearance above EW Expressway deck must be >= 5.2m (EXAT/DOH standard)
  const btsClearance = BTS_CORRIDOR.deckY - EXPRESSWAY_EW.deckY;
  assert.ok(btsClearance >= 5.2, `Expected BTS clearance >= 5.2m, got ${btsClearance.toFixed(2)}m`);
});

test('Central Pocket Park (-105, -105) is completely free of diagonal boulevard asphalt overlaps', () => {
  for (let px = -126; px <= -84; px += 6) {
    for (let pz = -126; pz <= -84; pz += 6) {
      assert.equal(
        isOnDiagonalRoad(px, pz, 2),
        false,
        `Pocket Park point (${px}, ${pz}) must not overlap any diagonal boulevard`
      );
    }
  }
});
