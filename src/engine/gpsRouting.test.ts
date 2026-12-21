import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSmartRoadRoute, sampleGpsRouteMarkers } from './gpsRouting';
import { stepPoliceUnitAI } from './policeAi';
import { MEGA_LANDMARKS, TOLLWAY_EW, TOLLWAY_NS, BTS_SKYTRAIN_CORRIDOR, queryMegaRoadField } from './megaWorldCore';

test('computeSmartRoadRoute snaps urban routes to road grid, routes river crossings via bridges, and emits Thai turn guidance', () => {
  // Cross-river route from Siam CBD East -> Thonburi West must use a bridge & have multiple waypoints
  const riverRoute = computeSmartRoadRoute(24, 96, -1228, -372, 0);
  assert.equal(riverRoute.usesBridge, true, 'Cross-river route must route over a suspension bridge');
  assert.ok(riverRoute.waypoints.length >= 4, `Expected multi-leg bridge route, got ${riverRoute.waypoints.length}`);
  assert.ok(riverRoute.totalDistanceM > 1200);
  assert.ok(riverRoute.etaMinutes > 0);
  assert.ok(riverRoute.instructionTh.length > 0);

  // 3D road chevron sampler returns spaced markers aligned along the polyline
  const markers = sampleGpsRouteMarkers(riverRoute.waypoints, 20, 24, 24, 96, 400);
  assert.ok(markers.length >= 4, `Expected 3D GPS chevron markers, got ${markers.length}`);
  assert.ok(Number.isFinite(markers[0].yaw));
});

test('MEGA_LANDMARKS provides dense multi-branch gas stations, food venues, banks, garages, and hospitals off road asphalt', () => {
  const count = (actions: string[]) => MEGA_LANDMARKS.filter((lm) => actions.includes(lm.action)).length;
  assert.ok(count(['gas_station']) >= 12, `Expected >= 12 gas stations, got ${count(['gas_station'])}`);
  assert.ok(count(['food', 'restaurant', 'cafe']) >= 10, `Expected >= 10 food/cafe/restaurant venues`);
  assert.ok(count(['bank']) >= 6, `Expected >= 6 bank branches`);
  assert.ok(count(['garage']) >= 5, `Expected >= 5 garage workshops`);
  assert.ok(count(['hospital']) >= 3, `Expected >= 3 hospitals`);

  // Raised multi-level expressway & BTS clearance
  assert.ok(TOLLWAY_EW.deckY >= 10.0, `Expected raised EW tollway >= 10m, got ${TOLLWAY_EW.deckY}`);
  assert.ok(TOLLWAY_NS.deckY >= 10.0, `Expected raised NS tollway >= 10m, got ${TOLLWAY_NS.deckY}`);
  assert.ok(BTS_SKYTRAIN_CORRIDOR.deckY - TOLLWAY_EW.deckY >= 8.0, 'BTS must clear elevated tollway by >= 8m');

  // Curved elevated interchange loop around (-800, -800) supports elevated driving
  const loopQ = queryMegaRoadField(TOLLWAY_NS.x + 86 + Math.cos(Math.PI * 1.25) * 86, TOLLWAY_EW.z + 86 + Math.sin(Math.PI * 1.25) * 86, TOLLWAY_EW.deckY);
  assert.equal(loopQ.onRoad, true, 'Curved interchange loop must register as drivable road');
  assert.equal(loopQ.isElevatedDeck, true);
});

test('3-star police chase keeps units 0-2 actively pursuing/flanking instead of dumping everyone into roadblocks', () => {
  const roles = [0, 1, 2, 3].map((unitIndex) =>
    stepPoliceUnitAI({
      x: -40 - unitIndex * 8,
      z: 0,
      heading: Math.PI / 2,
      state: 'pursuit',
      searchTimerSec: 0,
      playerX: 0,
      playerZ: 0,
      playerVx: 20,
      playerVz: 0,
      wantedLevel: 3,
      dt: 0.05,
      unitIndex,
      colliders: [],
    })
  );
  assert.equal(roles[0].state, 'pursuit');
  assert.equal(roles[1].state, 'pursuit');
  assert.equal(roles[1].tacticalRole, 'flank_box_in');
  assert.equal(roles[2].state, 'pursuit');
  assert.equal(roles[2].tacticalRole, 'flank_box_in');
  assert.equal(roles[3].state, 'roadblock');
});

test('Police brake to a principled standoff stop instead of ramming a halted player, and search LKP when LOS breaks', () => {
  const stoppedRes = stepPoliceUnitAI({
    x: 6.5,
    z: 0,
    heading: -Math.PI / 2,
    state: 'pursuit',
    searchTimerSec: 0,
    playerX: 0,
    playerZ: 0,
    playerVx: 0,
    playerVz: 0,
    wantedLevel: 3,
    dt: 0.05,
    unitIndex: 0,
    colliders: [],
  });
  assert.equal(stoppedRes.tacticalRole, 'standoff_stop');
  assert.equal(stoppedRes.ramAuthorized, false, 'Must NEVER ram a halted suspect');
  assert.ok(stoppedRes.speed <= 2.5, `Cruiser should brake cleanly near stopped player, got speed=${stoppedRes.speed}`);

  const lostLos = stepPoliceUnitAI({
    x: 0,
    z: 0,
    heading: 0,
    state: 'pursuit',
    searchTimerSec: 0,
    playerX: 250,
    playerZ: 250,
    playerVx: 10,
    playerVz: 0,
    wantedLevel: 3,
    dt: 0.5,
    unitIndex: 0,
    colliders: [],
    lastKnownX: 40,
    lastKnownZ: 20,
  });
  assert.equal(lostLos.state, 'search');
  assert.equal(lostLos.hasLineOfSight, false);
  assert.equal(lostLos.lastKnownX, 40, 'Must preserve Last Known Position instead of cheating to player secret coords');
  assert.equal(lostLos.lastKnownZ, 20);
});
