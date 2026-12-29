import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFourWheelSuspensionOffsets,
  createDynamicDrivingCamState,
  createProgressiveSteerState,
  DRIVING_CAMERA_ORDER,
  nextDrivingCameraMode,
  stepDynamicDrivingCamera,
  stepProgressiveSteering,
  triggerCameraTrauma,
} from './drivingFeelEngine';

test('nextDrivingCameraMode cycles cleanly through all 5 AAA driving cameras', () => {
  let mode = DRIVING_CAMERA_ORDER[0];
  assert.equal(mode, 'chase');
  const visited: string[] = [mode];
  for (let i = 0; i < DRIVING_CAMERA_ORDER.length; i++) {
    mode = nextDrivingCameraMode(mode);
    visited.push(mode);
  }
  assert.deepEqual(visited, ['chase', 'chase_close', 'hood', 'cockpit', 'bumper', 'chase']);
});

test('stepProgressiveSteering smooths digital keyboard step, self-centers on release, and stabilizes at highway speed', () => {
  const st = createProgressiveSteerState();
  // Instant +1 keyboard press should ramp progressively rather than teleporting to 1.0 on frame 1
  const firstStep = stepProgressiveSteering(st, 1, 15, 0, 0.016, false);
  assert.ok(firstStep > 0.05 && firstStep < 0.35, `Expected smooth ramp, got ${firstStep}`);

  // Holding steer at low city speed approaches high lock authority
  let cityVal = firstStep;
  for (let i = 0; i < 40; i++) {
    cityVal = stepProgressiveSteering(st, 1, 10, 0, 0.016, false);
  }
  assert.ok(cityVal > 0.9, `Expected full low-speed authority, got ${cityVal}`);

  // Releasing key self-centers swiftly via caster return
  let releasedVal = cityVal;
  for (let i = 0; i < 30; i++) {
    releasedVal = stepProgressiveSteering(st, 0, 20, 0, 0.016, false);
  }
  assert.ok(Math.abs(releasedVal) < 0.02, `Expected caster return near 0, got ${releasedVal}`);

  // At 260 km/h (~72 m/s) highway speed, max keyboard lock is tempered for razor stability
  const hiState = createProgressiveSteerState();
  let hiVal = 0;
  for (let i = 0; i < 80; i++) {
    hiVal = stepProgressiveSteering(hiState, 1, 72, 0, 0.016, false);
  }
  assert.ok(hiVal < 0.78 && hiVal > 0.62, `Expected tempered highway steering authority, got ${hiVal}`);

  // During a high slip-angle drift with neutral key input, front wheels get gentle self-aligning caster assist
  const driftState = createProgressiveSteerState();
  const casterNudge = stepProgressiveSteering(driftState, 0, 22, 26, 0.016, false);
  assert.ok(casterNudge < -0.05, `Expected counter-steer caster assist against +26° slip, got ${casterNudge}`);
});

test('computeFourWheelSuspensionOffsets keeps wheels grounded under braking dive, corner roll, and droops when airborne', () => {
  // Braking dive (+pitchRad pitches front downward -> front wheels compress upward inside chassis space)
  const brakeSusp = computeFourWheelSuspensionOffsets({
    pitchRad: 0.06,
    rollRad: 0,
    landingHeaveM: 0,
    aeroSquatM: 0,
    speedMs: 0,
    nowSec: 0,
    surfaceRoughness: 0,
    isAirborne: false,
  });
  assert.ok(brakeSusp.wheelOffsetsM[0] > 0.04 && brakeSusp.wheelOffsetsM[1] > 0.04);
  assert.ok(brakeSusp.wheelOffsetsM[2] < -0.04 && brakeSusp.wheelOffsetsM[3] < -0.04);

  // Cornering roll (+rollRad lifts right side -> left wheels compress upward, right wheels extend downward)
  const rollSusp = computeFourWheelSuspensionOffsets({
    pitchRad: 0,
    rollRad: 0.07,
    landingHeaveM: 0,
    aeroSquatM: 0,
    speedMs: 0,
    nowSec: 0,
    surfaceRoughness: 0,
    isAirborne: false,
  });
  assert.ok(rollSusp.wheelOffsetsM[0] > rollSusp.wheelOffsetsM[1], 'FL should compress more than FR under +roll');
  assert.ok(rollSusp.wheelOffsetsM[2] > rollSusp.wheelOffsetsM[3], 'RL should compress more than RR under +roll');

  // Airborne jump droops all 4 wheels downward cleanly
  const airSusp = computeFourWheelSuspensionOffsets({
    pitchRad: 0.05,
    rollRad: 0.02,
    landingHeaveM: 0,
    aeroSquatM: 0,
    speedMs: 35,
    nowSec: 2,
    surfaceRoughness: 0.5,
    isAirborne: true,
  });
  assert.deepEqual(airSusp.wheelOffsetsM, [-0.11, -0.11, -0.11, -0.11]);
});

test('stepDynamicDrivingCamera widens FOV with speed + NOS, swings toward drift velocity, and applies trauma shake + cockpit G-sway', () => {
  const camState = createDynamicDrivingCamState(0);

  // Idle baseline chase framing
  const idle = stepDynamicDrivingCamera(camState, {
    mode: 'chase',
    dt: 0.016,
    nowSec: 1.0,
    focusX: 0,
    focusY: 0,
    focusZ: 0,
    heading: 0,
    vx: 0,
    vz: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    longG: 0,
    latG: 0,
    slipAngleDeg: 0,
    steerInput: 0,
    gear: 1,
    nosActive: false,
    evBoostActive: false,
    isPortrait: false,
    orbitYaw: 0,
    orbitPitch: 0.24,
    surfaceRoughness: 0.05,
  });
  const idleDist = Math.hypot(idle.idealX, idle.idealZ);
  assert.ok(idle.fov >= 54 && idle.fov <= 58, `Idle chase FOV should be ~55-56°, got ${idle.fov}`);

  // High-speed NOS acceleration + upshift from gear 1 -> 2 + drift slip angle
  let fast = idle;
  for (let i = 0; i < 60; i++) {
    fast = stepDynamicDrivingCamera(camState, {
      mode: 'chase',
      dt: 0.016,
      nowSec: 1.1 + i * 0.016,
      focusX: 0,
      focusY: 0,
      focusZ: 0,
      heading: 0,
      vx: 14, // velocity angled right relative to heading 0 (+Z)
      vz: 48,
      forwardSpeed: 50,
      lateralSpeed: 14,
      longG: 1.15,
      latG: 0.9,
      slipAngleDeg: 22,
      steerInput: -0.4,
      gear: i >= 5 ? 2 : 1,
      nosActive: true,
      evBoostActive: false,
      isPortrait: false,
      orbitYaw: 0,
      orbitPitch: 0.24,
      surfaceRoughness: 0.08,
    });
  }
  const fastDist = Math.hypot(fast.idealX, fast.idealZ);
  assert.ok(fast.fov > idle.fov + 14, `Expected wide high-speed+NOS FOV, idle=${idle.fov}, fast=${fast.fov}`);
  assert.ok(fastDist > idleDist + 0.8, `Expected longitudinal accel pull-back, idle=${idleDist}, fast=${fastDist}`);
  assert.ok(Math.abs(fast.rollBankRad) > 0.01, `Expected subtle cornering horizon bank, got ${fast.rollBankRad}`);
  assert.ok(Math.abs(fast.cockpitHeadOffsetX) > 0.02, 'Expected cockpit lateral G-force head sway');
  assert.ok(Math.abs(fast.cockpitLookApexYaw) > 0.05, 'Expected cockpit look-to-apex yaw');

  // Collision trauma shake peaks then decays cleanly
  triggerCameraTrauma(camState, 0.85);
  assert.ok(camState.trauma >= 0.8);
  let maxShake = 0;
  for (let i = 0; i < 5; i++) {
    const out = stepDynamicDrivingCamera(camState, {
      mode: 'chase',
      dt: 0.016,
      nowSec: 4.0 + i * 0.019,
      focusX: 0,
      focusY: 0,
      focusZ: 0,
      heading: 0,
      vx: 0,
      vz: 0,
      forwardSpeed: 0,
      lateralSpeed: 0,
      longG: 0,
      latG: 0,
      slipAngleDeg: 0,
      steerInput: 0,
      gear: 1,
      nosActive: false,
      evBoostActive: false,
      isPortrait: false,
      orbitYaw: 0,
      orbitPitch: 0.24,
      surfaceRoughness: 0,
    });
    maxShake = Math.max(maxShake, Math.hypot(out.shakeX, out.shakeY));
  }
  assert.ok(maxShake > 0.08, `Expected strong trauma shake impulse, got ${maxShake}`);

  for (let i = 0; i < 50; i++) {
    stepDynamicDrivingCamera(camState, {
      mode: 'chase',
      dt: 0.02,
      nowSec: 5.0 + i * 0.02,
      focusX: 0,
      focusY: 0,
      focusZ: 0,
      heading: 0,
      vx: 0,
      vz: 0,
      forwardSpeed: 0,
      lateralSpeed: 0,
      longG: 0,
      latG: 0,
      slipAngleDeg: 0,
      steerInput: 0,
      gear: 1,
      nosActive: false,
      evBoostActive: false,
      isPortrait: false,
      orbitYaw: 0,
      orbitPitch: 0.24,
      surfaceRoughness: 0,
    });
  }
  assert.equal(camState.trauma, 0, 'Trauma should decay completely to 0');
});
