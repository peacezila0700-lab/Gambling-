/**
 * Pure AAA 3D Driving Feel Engine (Forza Horizon / GTA V / Assetto Corsa inspired):
 * - Dynamic velocity-aligned Chase / Close-Chase / Hood / Cockpit / Bumper camera math
 * - Speed-sensitive progressive analog steering & drift counter-steer blend
 * - 4-wheel independent visual suspension articulation from chassis pitch, roll, heave & bumps
 *
 * Pure deterministic math (zero Three.js/DOM globals) so every formula is unit-tested via node:test.
 */

export type DrivingCameraMode = 'chase' | 'chase_close' | 'hood' | 'cockpit' | 'bumper';

export const DRIVING_CAMERA_ORDER: readonly DrivingCameraMode[] = [
  'chase',
  'chase_close',
  'hood',
  'cockpit',
  'bumper',
];

export function nextDrivingCameraMode(current: DrivingCameraMode): DrivingCameraMode {
  const idx = DRIVING_CAMERA_ORDER.indexOf(current);
  if (idx < 0) return 'chase';
  return DRIVING_CAMERA_ORDER[(idx + 1) % DRIVING_CAMERA_ORDER.length];
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * Math.max(0, dt)));
}

function wrapAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  const diff = wrapAngle(target - current);
  return current + diff * (1 - Math.exp(-lambda * Math.max(0, dt)));
}

/**
 * Progressive Speed-Sensitive Analog Steering Filter:
 * Converts raw digital keyboard (-1/0/+1) or touch input into weighted, smooth automotive steering.
 * - Snappy turn-in at city speeds, calmer precision at 200+ km/h highway speeds
 * - Fast self-centering caster return when input is released
 * - Subtle natural drift counter-steer assist when tail kicks out
 */
export interface ProgressiveSteerState {
  filteredSteer: number;
}

export function createProgressiveSteerState(): ProgressiveSteerState {
  return { filteredSteer: 0 };
}

export function stepProgressiveSteering(
  state: ProgressiveSteerState,
  rawSteerInput: number,
  forwardSpeedMs: number,
  slipAngleDeg: number,
  dtRaw: number,
  isTouchAnalog = false
): number {
  const dt = clamp(dtRaw, 0, 0.08);
  const raw = clamp(rawSteerInput, -1, 1);
  const absSpeed = Math.abs(forwardSpeedMs);
  const speedNorm = clamp(absSpeed / 78, 0, 1);

  // At very high speeds (>180 km/h), slightly temper full keyboard lock so lane changes feel razor-planted
  // while still preserving full authority during drift/low-speed maneuvers.
  const highSpeedAuthority = isTouchAnalog
    ? clamp(1.0 - speedNorm * 0.22, 0.76, 1.0)
    : clamp(1.0 - speedNorm * speedNorm * 0.34, 0.64, 1.0);
  const targetSteer = raw * highSpeedAuthority;

  const isReleasing = Math.abs(raw) < 0.04;
  const isCounterSteering = raw * state.filteredSteer < -0.05;
  // Fast pneumatic caster return & counter-steer snap, progressive turn-in ramp
  const baseRate = isReleasing
    ? 12.5
    : isCounterSteering
    ? 14.0
    : isTouchAnalog
    ? 13.0
    : lerp(8.6, 5.2, speedNorm);

  state.filteredSteer = damp(state.filteredSteer, targetSteer, baseRate, dt);
  if (isReleasing && Math.abs(state.filteredSteer) < 0.008) {
    state.filteredSteer = 0;
  }

  // Gentle real-world front-wheel self-aligning caster torque during drifts when not fighting it
  const absSlip = Math.abs(slipAngleDeg);
  let casterNudge = 0;
  if (absSpeed > 8 && absSlip > 10 && Math.abs(raw) < 0.25) {
    casterNudge = clamp((-Math.sign(slipAngleDeg) * (absSlip - 10)) / 48, -0.32, 0.32);
  }

  return clamp(state.filteredSteer + casterNudge, -1, 1);
}

/**
 * 4-Wheel Independent Visual Suspension Articulation:
 * Computes per-wheel vertical offsets [FL, FR, RL, RR] so tires visually stay planted on asphalt
 * while the sprung body squats on launch, dives under braking, rolls in corners, and absorbs road ripples.
 */
export interface FourWheelSuspensionInput {
  pitchRad: number; // + nose-down (braking) or nose-up depending on vehicleController sign
  rollRad: number; // + roll right/left
  landingHeaveM: number; // downward chassis drop on landing
  aeroSquatM: number; // downward chassis drop from aero downforce
  speedMs: number;
  nowSec: number;
  surfaceRoughness: number; // 0 = smooth asphalt, 0.5 = concrete, 1.0 = laterite/dirt/sand
  wheelBaseHalfM?: number;
  trackHalfM?: number;
  isAirborne?: boolean;
}

export interface FourWheelSuspensionOutput {
  /** Per-wheel vertical offset inside chassis space [FL, FR, RL, RR] in meters */
  wheelOffsetsM: [number, number, number, number];
  /** Average road micro-heave transmitted into chassis */
  chassisRippleY: number;
}

export function computeFourWheelSuspensionOffsets(
  input: FourWheelSuspensionInput
): FourWheelSuspensionOutput {
  const wbHalf = input.wheelBaseHalfM ?? 1.38;
  const trHalf = input.trackHalfM ?? 0.9;
  const maxTravel = 0.13;

  if (input.isAirborne) {
    // Wheels droop smoothly downward at full suspension rebound when airborne!
    const droop = -0.11;
    return {
      wheelOffsetsM: [droop, droop, droop, droop],
      chassisRippleY: 0,
    };
  }

  // Compensate chassis pitch/roll/heave so wheels remain grounded in their wheel arches
  // Note: chassisGroup.rotation.x = pitchRad -> front (+Z) drops by -pitchRad * wbHalf
  //       chassisGroup.rotation.z = rollRad  -> right (+X) rises by +rollRad * trHalf
  const baseCompression = input.landingHeaveM * 0.85 + input.aeroSquatM * 0.72;
  const frontComp = baseCompression + input.pitchRad * wbHalf * 0.78;
  const rearComp = baseCompression - input.pitchRad * wbHalf * 0.78;
  const rightComp = -input.rollRad * trHalf * 0.82;
  const leftComp = input.rollRad * trHalf * 0.82;

  // High-frequency road-surface micro-undulation per corner (offset phases between front & rear axles!)
  const absSpd = Math.abs(input.speedMs);
  const speedAmp = clamp(absSpd / 55, 0, 1) * (0.0055 + clamp(input.surfaceRoughness, 0, 1.2) * 0.024);
  const phase = input.nowSec * (11 + absSpd * 0.52);
  const rFL = Math.sin(phase * 1.03) * speedAmp;
  const rFR = Math.sin(phase * 1.11 + 1.4) * speedAmp;
  const rRL = Math.sin(phase * 1.03 - 1.85) * speedAmp;
  const rRR = Math.sin(phase * 1.11 - 0.45) * speedAmp;

  const fl = clamp(frontComp + leftComp + rFL, -maxTravel, maxTravel);
  const fr = clamp(frontComp + rightComp + rFR, -maxTravel, maxTravel);
  const rl = clamp(rearComp + leftComp + rRL, -maxTravel, maxTravel);
  const rr = clamp(rearComp + rightComp + rRR, -maxTravel, maxTravel);

  const chassisRippleY = (rFL + rFR + rRL + rRR) * 0.12;
  return {
    wheelOffsetsM: [fl, fr, rl, rr],
    chassisRippleY,
  };
}

/**
 * Dynamic AAA Driving Camera Rig State & Solver:
 * - Velocity-aligned drift swing-out so you see the car's side profile drifting around corners
 * - Spring-damped longitudinal lag (stretches back on hard acceleration/NOS, compresses forward under braking)
 * - Smooth speed-reactive FOV expansion (55° -> 74° -> 80° on NOS)
 * - Subtle high-G cornering horizon bank, gear-shift kick impulse, road rumble & collision trauma shake
 * - Cockpit driver G-force head sway & look-to-apex anticipation
 */
export interface DynamicDrivingCamState {
  trailingYaw: number;
  longOffset: number;
  longOffsetVel: number;
  latSwing: number;
  fov: number;
  rollBankRad: number;
  trauma: number;
  shiftKick: number;
  lastGear: number;
  cockpitHeadX: number;
  cockpitHeadZ: number;
  cockpitLookYaw: number;
  initialized: boolean;
}

export function createDynamicDrivingCamState(initialHeading = Math.PI): DynamicDrivingCamState {
  return {
    trailingYaw: initialHeading,
    longOffset: 0,
    longOffsetVel: 0,
    latSwing: 0,
    fov: 56,
    rollBankRad: 0,
    trauma: 0,
    shiftKick: 0,
    lastGear: 1,
    cockpitHeadX: 0,
    cockpitHeadZ: 0,
    cockpitLookYaw: 0,
    initialized: false,
  };
}

export function triggerCameraTrauma(state: DynamicDrivingCamState, amount: number): void {
  state.trauma = clamp(state.trauma + Math.max(0, amount), 0, 1.0);
}

export interface DynamicDrivingCamInput {
  mode: DrivingCameraMode;
  dt: number;
  nowSec: number;
  focusX: number;
  focusY: number;
  focusZ: number;
  heading: number;
  vx: number;
  vz: number;
  forwardSpeed: number;
  lateralSpeed: number;
  longG: number;
  latG: number;
  slipAngleDeg: number;
  steerInput: number;
  gear: number;
  nosActive: boolean;
  evBoostActive: boolean;
  isPortrait: boolean;
  orbitYaw: number;
  orbitPitch: number;
  surfaceRoughness: number;
}

export interface DynamicDrivingCamOutput {
  idealX: number;
  idealY: number;
  idealZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  fov: number;
  rollBankRad: number;
  shakeX: number;
  shakeY: number;
  /** Cockpit local driver head G-force offset & look-to-apex yaw */
  cockpitHeadOffsetX: number;
  cockpitHeadOffsetZ: number;
  cockpitLookApexYaw: number;
}

export function stepDynamicDrivingCamera(
  state: DynamicDrivingCamState,
  input: DynamicDrivingCamInput
): DynamicDrivingCamOutput {
  const dt = clamp(input.dt, 0.001, 0.08);
  if (!state.initialized) {
    state.trailingYaw = input.heading;
    state.lastGear = input.gear;
    state.initialized = true;
  }

  // Detect crisp upshift surge & downshift engine-brake dip (Forza / GT3 tactile shift punch!)
  if (input.gear > state.lastGear && input.gear >= 2 && input.forwardSpeed > 6) {
    state.shiftKick = Math.min(0.62, state.shiftKick + 0.48);
  } else if (input.gear >= 1 && input.gear < state.lastGear && input.forwardSpeed > 8) {
    state.shiftKick = Math.max(-0.34, state.shiftKick - 0.22);
  }
  state.lastGear = input.gear;
  state.shiftKick = damp(state.shiftKick, 0, 8.8, dt);

  // Decay impact trauma quadratically for organic camera shake
  state.trauma = Math.max(0, state.trauma - dt * 1.85);

  const absSpeed = Math.abs(input.forwardSpeed);
  const speedNorm = clamp(absSpeed / 76, 0, 1.2);
  const boostActive = input.nosActive || input.evBoostActive;

  // 1. Velocity-aligned trailing azimuth (the hallmark of Forza/GTA/NFS chase cam!):
  //    When moving forward, blend heading with velocity direction so drifts swing the car's flank into view!
  const planarSpeed = Math.hypot(input.vx, input.vz);
  let targetYaw = input.heading;
  if (input.forwardSpeed > 4.5 && planarSpeed > 4.5) {
    const velYaw = Math.atan2(input.vx, input.vz);
    const driftBlend = clamp((Math.abs(input.slipAngleDeg) - 4) / 32, 0, 0.76);
    const velocityWeight = clamp(0.2 + driftBlend * 0.62, 0.2, 0.8);
    const yawDelta = wrapAngle(velYaw - input.heading);
    targetYaw = input.heading + clamp(yawDelta, -0.62, 0.62) * velocityWeight;
  } else if (input.forwardSpeed < -3.0 && Math.abs(input.orbitYaw) < 0.05) {
    targetYaw = input.heading;
  }

  const yawFollowRate =
    input.mode === 'chase_close'
      ? lerp(6.6, 9.2, clamp(speedNorm, 0, 1))
      : lerp(5.4, 7.8, clamp(speedNorm, 0, 1));
  state.trailingYaw = dampAngle(state.trailingYaw, targetYaw, yawFollowRate, dt);

  // 2. Spring-damper longitudinal acceleration pull-back & braking compression
  const boostPull = boostActive ? 0.9 : 0;
  const targetLongOffset = clamp(
    input.longG * 0.52 + speedNorm * 0.6 + boostPull + state.shiftKick * 1.05,
    -1.05,
    2.15
  );
  const longSpringAccel = 34 * (targetLongOffset - state.longOffset) - 8.6 * state.longOffsetVel;
  state.longOffsetVel = clamp(state.longOffsetVel + longSpringAccel * dt, -7.5, 7.5);
  state.longOffset = clamp(state.longOffset + state.longOffsetVel * dt, -1.15, 2.35);

  // Subtle lateral swing framing the car slightly off-center when cornering hard
  const targetLatSwing = clamp(input.latG * 0.28 + (input.slipAngleDeg / 42) * 0.44, -0.92, 0.92);
  state.latSwing = damp(state.latSwing, targetLatSwing, 5.8, dt);

  // 3. Speed-reactive dynamic FOV expansion
  const baseFov =
    input.mode === 'cockpit'
      ? 67
      : input.mode === 'hood'
      ? 65
      : input.mode === 'bumper'
      ? 72
      : input.mode === 'chase_close'
      ? 57
      : 54;
  const speedFovGain =
    input.mode === 'cockpit'
      ? clamp(absSpeed * 0.16, 0, 12)
      : input.mode === 'bumper'
      ? clamp(absSpeed * 0.28, 0, 18)
      : clamp(absSpeed * 0.29, 0, 21.0);
  const boostFovGain = boostActive ? (input.mode === 'cockpit' ? 5.0 : 8.5) : 0;
  const shiftFovPulse = state.shiftKick * 2.6;
  const targetFov = clamp(baseFov + speedFovGain + boostFovGain + shiftFovPulse, 52, 88);
  state.fov = damp(state.fov, targetFov, boostActive ? 9.5 : 6.4, dt);

  // 4. Subtle horizon banking lean during high-G cornering (feels alive without dizziness)
  const bankStrength =
    input.mode === 'cockpit' ? 0.018 : input.mode === 'hood' ? 0.022 : input.mode === 'bumper' ? 0.028 : 0.03;
  const targetBank = clamp(-input.latG * bankStrength, -0.068, 0.068);
  state.rollBankRad = damp(state.rollBankRad, targetBank, 7.6, dt);

  // 5. Road speed micro-vibration + quadratic collision trauma shake
  const speedVibration =
    clamp((absSpeed - 22) / 55, 0, 1) * (0.012 + clamp(input.surfaceRoughness, 0, 1) * 0.028) +
    (boostActive ? 0.016 : 0);
  const traumaSq = state.trauma * state.trauma;
  const totalShake = speedVibration + traumaSq * 0.26;
  const shakeX =
    totalShake > 0.0005
      ? (Math.sin(input.nowSec * 47.3) * 0.65 + Math.cos(input.nowSec * 83.1) * 0.35) * totalShake
      : 0;
  const shakeY =
    totalShake > 0.0005
      ? (Math.cos(input.nowSec * 53.7) * 0.65 + Math.sin(input.nowSec * 97.4) * 0.35) * totalShake * 0.8
      : 0;

  // 6. Cockpit driver G-force head sway & look-to-apex anticipation
  const targetHeadX = clamp(-input.latG * 0.055, -0.09, 0.09);
  const targetHeadZ = clamp(-input.longG * 0.042 - (boostActive ? 0.04 : 0), -0.085, 0.075);
  const targetLookApex = clamp(
    (-input.steerInput * 0.12 - (input.slipAngleDeg * Math.PI) / 180 * 0.28) * clamp(absSpeed / 18, 0, 1),
    -0.28,
    0.28
  );
  state.cockpitHeadX = damp(state.cockpitHeadX, targetHeadX, 8.5, dt);
  state.cockpitHeadZ = damp(state.cockpitHeadZ, targetHeadZ, 9.0, dt);
  state.cockpitLookYaw = damp(state.cockpitLookYaw, targetLookApex, 6.5, dt);

  // 7. Compute heroic low-slung Chase / Close-Chase world position & forward look target
  const isClose = input.mode === 'chase_close';
  const baseDist = isClose
    ? input.isPortrait
      ? 6.1
      : 4.85
    : input.isPortrait
    ? 8.2
    : 6.15;
  const baseHeight = isClose
    ? input.isPortrait
      ? 1.95
      : 1.56
    : input.isPortrait
    ? 2.48
    : 1.88;
  // Slightly lower default pitch than legacy 0.24 so the car sits heroically in the lower-third foreground!
  const effectivePitch = clamp(input.orbitPitch - 0.11, -0.1, 0.56);
  const dist = Math.max(3.6, baseDist + state.longOffset);
  const yaw = state.trailingYaw + input.orbitYaw;

  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);

  const idealX = input.focusX - Math.sin(yaw) * Math.cos(effectivePitch) * dist + rightX * state.latSwing;
  const idealY = Math.max(input.focusY + 0.72, input.focusY + baseHeight + Math.sin(effectivePitch) * dist * 0.65);
  const idealZ = input.focusZ - Math.cos(yaw) * Math.cos(effectivePitch) * dist + rightZ * state.latSwing;

  const lookAheadDist = isClose ? 7.5 : 6.2;
  const lookX = input.focusX + Math.sin(input.heading) * lookAheadDist + rightX * (state.latSwing * 0.35);
  const lookY = input.focusY + (isClose ? 0.96 : 1.06);
  const lookZ = input.focusZ + Math.cos(input.heading) * lookAheadDist + rightZ * (state.latSwing * 0.35);

  return {
    idealX,
    idealY,
    idealZ,
    lookX,
    lookY,
    lookZ,
    fov: state.fov,
    rollBankRad: state.rollBankRad,
    shakeX,
    shakeY,
    cockpitHeadOffsetX: state.cockpitHeadX,
    cockpitHeadOffsetZ: state.cockpitHeadZ,
    cockpitLookApexYaw: state.cockpitLookYaw,
  };
}
