import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPipelineCapabilities,
  resolveWetRoadParams,
  solveAtmosphereState,
} from './atmosphereSolver';
import { BtsTrainSimulation } from './btsSkytrain';
import {
  buildIntersectionSignPlacements,
  evalCatmullRom2D,
  generateCurbFilletPoints,
} from './roadGeometry';
import { buildWaterfrontProfile } from './waterfrontProfile';

test('C3: atmosphere solver produces distinct sunrise vs sunset hues and smooth continuity', () => {
  const sunrise = solveAtmosphereState(6.2, 'sunny', false);
  const sunset = solveAtmosphereState(18.4, 'sunny', false);
  const midday = solveAtmosphereState(12.5, 'sunny', false);

  assert.equal(sunrise.phase, 'sunrise');
  assert.equal(sunset.phase, 'sunset');
  assert.equal(midday.phase, 'midday');
  // Sunset should be noticeably warmer/deeper amber than sunrise
  assert.ok(sunset.horizonColor.g < sunrise.horizonColor.g);
  // Smooth step around 17:00 without sudden jumps
  const a = solveAtmosphereState(16.95, 'sunny', false);
  const b = solveAtmosphereState(17.05, 'sunny', false);
  assert.ok(Math.abs(a.sunIntensity - b.sunIntensity) < 0.08);
  assert.ok(Math.abs(a.cloudCover - b.cloudCover) < 0.05);
});

test('C3: weather drives fog, cloud cover, wet-road PBR sheen, and honest capability flags', () => {
  const sunny = solveAtmosphereState(12.5, 'sunny', false);
  const rain = solveAtmosphereState(12.5, 'rain', false);
  const storm = solveAtmosphereState(12.5, 'thunderstorm', false);

  assert.ok(rain.cloudCover > sunny.cloudCover);
  assert.ok(storm.fogDensity > rain.fogDensity);
  assert.ok(storm.wetness > rain.wetness);
  assert.ok(rain.rainIntensity > 0.5 && sunny.rainIntensity === 0);

  const dryMats = resolveWetRoadParams(0);
  const wetMats = resolveWetRoadParams(1);
  assert.ok(wetMats.cityRoughness < dryMats.cityRoughness);
  assert.ok(wetMats.cityEnvMapIntensity > dryMats.cityEnvMapIntensity);
  assert.ok(wetMats.highwayColorScale < dryMats.highwayColorScale);

  const caps = getPipelineCapabilities(false, false);
  assert.equal(caps.rayTracingEnabled, false);
  assert.equal(caps.ssrEnabled, false);
  assert.equal(caps.wetRoadMode, 'pbr_roughness_sheen');
});

test('C4: BTS Skytrain decelerates, stops at station, opens doors, boards/exits player, and departs', () => {
  const sim = new BtsTrainSimulation({
    direction: 1,
    startZ: -80,
    cruiseSpeed: 22,
    stations: [{ id: 'siam', nameTh: 'BTS สยาม', z: 0 }],
    minZ: -120,
    maxZ: 120,
    dwellSec: 2.0,
    doorAnimSec: 0.5,
  });

  // Step until arriving and opening doors at Siam
  let reachedBoarding = false;
  for (let i = 0; i < 400; i++) {
    sim.step(0.05);
    if (sim.phase === 'boarding') {
      reachedBoarding = true;
      break;
    }
  }
  assert.equal(reachedBoarding, true);
  assert.equal(sim.speed, 0);
  assert.equal(sim.doorOpen, 1);
  assert.equal(sim.currentStation?.id, 'siam');

  const countBefore = sim.passengers;
  assert.equal(sim.boardPlayer(), true);
  assert.equal(sim.playerOnBoard, true);
  assert.equal(sim.passengers, countBefore + 1);

  const exited = sim.exitPlayer();
  assert.equal(exited?.id, 'siam');
  assert.equal(sim.playerOnBoard, false);

  // Dwell finishes -> doors close -> train accelerates back toward cruise
  let departed = false;
  for (let i = 0; i < 150; i++) {
    sim.step(0.05);
    if ((sim.phase === 'accelerating' || sim.phase === 'cruising') && sim.speed > 0) {
      departed = true;
      break;
    }
  }
  assert.equal(departed, true);
  assert.equal(sim.doorOpen, 0);
  assert.ok(sim.speed > 0);
});

test('C1: curb fillet arc endpoints stay tangent and smooth Catmull-Rom passes through control points', () => {
  const r = 3.2;
  const pts = generateCurbFilletPoints(10, 10, 1, 1, r, 6);
  assert.equal(pts.length, 7);
  // Start tangent to x=10, z=10+r ; end tangent to x=10+r, z=10
  assert.ok(Math.abs(pts[0].x - 10) < 1e-6);
  assert.ok(Math.abs(pts[0].z - (10 + r)) < 1e-6);
  assert.ok(Math.abs(pts[pts.length - 1].x - (10 + r)) < 1e-6);
  assert.ok(Math.abs(pts[pts.length - 1].z - 10) < 1e-6);

  const mid = evalCatmullRom2D({ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 20, z: 10 }, { x: 30, z: 10 }, 0);
  assert.ok(Math.abs(mid.x - 10) < 1e-6);
  assert.ok(Math.abs(mid.z - 0) < 1e-6);

  const signs = buildIntersectionSignPlacements(100, 100, 12, true);
  assert.equal(signs.length, 3);
  assert.equal(signs[0].label, '60');
});

test('C2: waterfront embankment profile generates battered wall, rip-rap boulders, scuppers, and pilings', () => {
  const prof = buildWaterfrontProfile(20, 42, false);
  assert.ok(prof.wallBatterRad > 0.1);
  assert.ok(prof.scupperOffsetsX.length >= 2);
  assert.ok(prof.boulders.length >= 12);
  assert.ok(prof.pilings.length >= 3);
  // Deterministic check
  const prof2 = buildWaterfrontProfile(20, 42, false);
  assert.deepEqual(prof.boulders[0], prof2.boulders[0]);
});
