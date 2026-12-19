import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ColliderSpatialIndex,
  computeAdaptivePixelRatio,
  computePedestrianLodState,
  computeTrafficLodState,
  isMobileOrTabletDevice,
} from './perfUtils';

test('Phase F: ColliderSpatialIndex matches linear broad-phase query and prunes distant colliders', () => {
  const boxes = [
    { id: 'near_a', minX: -4, maxX: 4, minZ: -4, maxZ: 4 },
    { id: 'near_b', minX: 10, maxX: 18, minZ: -2, maxZ: 6 },
    { id: 'mid_c', minX: 60, maxX: 70, minZ: 40, maxZ: 50 },
    { id: 'far_d', minX: 300, maxX: 320, minZ: -280, maxZ: -260 },
  ];

  const index = new ColliderSpatialIndex<typeof boxes[number]>(32);
  index.rebuild(boxes);

  const qx = 2;
  const qz = 2;
  const radius = 12;
  const result = index.queryRadius(qx, qz, radius).map((b) => b.id).sort();
  assert.deepEqual(result, ['near_a', 'near_b']);
  assert.ok(!result.includes('far_d'), 'Expected distant collider to be pruned by spatial grid');

  const farQuery = index.queryRadius(310, -270, 5).map((b) => b.id);
  assert.deepEqual(farQuery, ['far_d']);
  assert.ok(index.cellCount >= 4);
});

test('Phase F: computeAdaptivePixelRatio scales down under load and recovers cleanly inside bounds', () => {
  // Desktop overloaded -> lowers DPR toward 0.75
  assert.equal(computeAdaptivePixelRatio(32, 1.2, 2.0, false), 1.1);
  assert.equal(computeAdaptivePixelRatio(40, 0.75, 2.0, false), 0.75);

  // Desktop headroom -> recovers gently toward capped deviceDpr (<= 2.0)
  assert.equal(computeAdaptivePixelRatio(12, 1.0, 2.0, false), 1.05);
  assert.equal(computeAdaptivePixelRatio(10, 2.0, 3.0, false), 2.0);

  // Mobile clamps tighter (0.65 .. 1.5)
  assert.equal(computeAdaptivePixelRatio(36, 0.7, 2.0, true), 0.65);
  assert.equal(computeAdaptivePixelRatio(11, 1.5, 3.0, true), 1.5);
});

test('Phase F: traffic and pedestrian LOD thresholds protect frame pacing without breaking near quality', () => {
  const nearCar = computeTrafficLodState(30 * 30);
  assert.equal(nearCar.visible, true);
  assert.equal(nearCar.castShadow, true);
  assert.equal(nearCar.updateWheels, true);
  assert.equal(nearCar.terrainStride, 1);

  const midCar = computeTrafficLodState(150 * 150);
  assert.equal(midCar.visible, true);
  assert.equal(midCar.castShadow, false);
  assert.equal(midCar.updateWheels, false);

  const farCar = computeTrafficLodState(320 * 320);
  assert.equal(farCar.visible, false);
  assert.equal(farCar.checkAiHeadway, false);

  const nearPed = computePedestrianLodState(20 * 20);
  assert.equal(nearPed.visible, true);
  assert.equal(nearPed.animStride, 1);

  const farPed = computePedestrianLodState(160 * 160);
  assert.equal(farPed.visible, false);
});

test('isMobileOrTabletDevice detects Xiaomi Pad 6 landscape & desktop-site touch tablets', () => {
  const prevWindow = globalThis.window;
  const prevNavigator = globalThis.navigator;
  try {
    // Xiaomi Pad 6 Android Chrome landscape (1440px CSS wide)
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { innerWidth: 1440, matchMedia: () => ({ matches: true }) },
    });
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { userAgent: 'Mozilla/5.0 (Linux; Android 13; 23043RP34G) AppleWebKit/537.36 Chrome/126.0', maxTouchPoints: 10 },
    });
    assert.equal(isMobileOrTabletDevice(), true);

    // Desktop-site mode on tablet (desktop UA + coarse pointer + multitouch)
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0', maxTouchPoints: 10 },
    });
    assert.equal(isMobileOrTabletDevice(), true);

    // Normal desktop PC
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { innerWidth: 1440, matchMedia: () => ({ matches: false }) },
    });
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0', maxTouchPoints: 0 },
    });
    assert.equal(isMobileOrTabletDevice(), false);
  } finally {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: prevWindow });
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNavigator });
  }
});
