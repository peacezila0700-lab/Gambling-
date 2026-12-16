import { DiffType, EngineSwapId, TireCompound } from '../types/game';

export type TransmissionMode = 'auto' | 'manual';
export type VehicleGear = -1 | 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface EngineSwapSpec {
  id: EngineSwapId;
  nameTh: string;
  specTh: string;
  priceThb: number;
  powerMult: number;
  topSpeedBonus: number;
  redlineRpm: number;
  requiresEvBattery: boolean;
  isEv: boolean;
}

export const ENGINE_SWAPS: readonly EngineSwapSpec[] = [
  { id: 'stock', nameTh: 'เครื่องยนต์เดิมโรงงาน', specTh: 'สเปคเดิมมาตรฐาน', priceThb: 0, powerMult: 1.0, topSpeedBonus: 0, redlineRpm: 7200, requiresEvBattery: false, isEv: false },
  { id: 'k20_vtec', nameTh: 'Honda K20A Type R VTEC', specTh: 'รอบจัด 9,000 RPM • 320 แรงม้า', priceThb: 145000, powerMult: 1.18, topSpeedBonus: 6, redlineRpm: 9000, requiresEvBattery: false, isEv: false },
  { id: '2jz_gte', nameTh: 'Toyota 2JZ-GTE Twin-Turbo', specTh: '6 สูบเรียงระดับตำนาน • 780 แรงม้า', priceThb: 290000, powerMult: 1.36, topSpeedBonus: 12, redlineRpm: 8400, requiresEvBattery: false, isEv: false },
  { id: 'rb26_dett', nameTh: 'Nissan RB26DETT Nismo Z-Tune', specTh: 'Godzilla Twin-Turbo • 850 แรงม้า', priceThb: 340000, powerMult: 1.42, topSpeedBonus: 14, redlineRpm: 8800, requiresEvBattery: false, isEv: false },
  { id: 'v8_biturbo', nameTh: 'AMG 4.0L V8 Bi-Turbo', specTh: 'แรงบิดมหาศาล • 960 แรงม้า', priceThb: 580000, powerMult: 1.56, topSpeedBonus: 18, redlineRpm: 8200, requiresEvBattery: false, isEv: false },
  { id: 'v12_svj', nameTh: 'Lamborghini 6.5L V12 SVJ', specTh: 'เสียงกรีดร้อง V12 • 1,180 แรงม้า', priceThb: 1450000, powerMult: 1.76, topSpeedBonus: 24, redlineRpm: 9500, requiresEvBattery: false, isEv: false },
  { id: 'ev_tri_motor', nameTh: 'Plaid EV Tri-Motor 1,280 HP', specTh: 'แรงบิดไฟฟ้าทันที 0-100 ใน 1.9 วิ (ต้องมีชุดแบต EV!)', priceThb: 650000, powerMult: 1.85, topSpeedBonus: 22, redlineRpm: 12000, requiresEvBattery: true, isEv: true },
];

export function getEngineSwapSpec(id?: EngineSwapId): EngineSwapSpec {
  return ENGINE_SWAPS.find((e) => e.id === id) ?? ENGINE_SWAPS[0];
}

export interface VehiclePhysicsInput {
  steer: number; // -1..1
  throttle: number; // -1..1 (negative = brake then reverse)
  brake: boolean; // foot brake / handbrake / launch hold
  nos: boolean;
}

export interface VehiclePhysicsTuning {
  engineStage?: number; // 0..4
  turboStage?: number; // 0..4
  ecuStage?: number; // 0..3
  brakesStage?: number; // 0..3
  weightStage?: number; // 0..3
  suspensionStage?: number; // 0..3 (improves lateral grip & reduces roll)
  diffType?: DiffType;
  tireCompound?: TireCompound;
  engineSwap?: EngineSwapId;
  hasNosKit?: boolean;
  isElectric?: boolean;
  isEv?: boolean;
  vehicleHealth?: number; // 0..100 (<= 0 stalls engine!)
  roadGrip?: number; // 0.45..1.0 (from weather wetness/snow)
  hasFuel?: boolean; // false = engine stalls / limp coast
}

export interface VehiclePhysicsState {
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  yawRate: number;
  forwardSpeed: number;
  lateralSpeed: number;
  speed: number;
  isDrifting: boolean;
  isRevving: boolean;
  engineOn: boolean;
  transmissionMode: TransmissionMode;
  gear: VehicleGear;
  rpm: number;
  redlineRpm: number;
  launchBoost: number; // 0..1 stored from revving on brake
  nosCharge: number; // 0..100
  nosActive: boolean;
  boostPsi: number;
  fuelBurnDelta: number;
  pitchRad: number;
  rollRad: number;
}

export interface VehiclePhysicsBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const OPEN_WORLD_BOUNDS: VehiclePhysicsBounds = {
  minX: -430,
  maxX: 430,
  minZ: -430,
  maxZ: 430,
};

// Authentic 6-speed performance gearbox ratios (inspired by FL5 / R35 / 992 GT3)
const GEAR_RATIOS: Record<1 | 2 | 3 | 4 | 5 | 6, number> = {
  1: 3.65,
  2: 2.24,
  3: 1.56,
  4: 1.18,
  5: 0.93,
  6: 0.75,
};

const IDLE_RPM = 860;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/**
 * Computes normalized engine torque curve (0.35..1.18) across RPM range.
 * Low RPM lugs realistically; mid-to-high powerband pulls hard before slight taper at redline.
 */
export function computeEngineTorqueFactor(rpm: number, redlineRpm: number): number {
  const norm = clamp(rpm / Math.max(6000, redlineRpm), 0, 1.05);
  if (norm < 0.22) return 0.42 + norm * 1.1;
  if (norm < 0.58) return 0.66 + ((norm - 0.22) / 0.36) * 0.48; // strong mid-range surge
  if (norm < 0.88) return 1.14 + Math.sin(((norm - 0.58) / 0.3) * Math.PI) * 0.08; // peak powerband
  return Math.max(0.72, 1.14 - (norm - 0.88) * 2.4); // redline limiter taper
}

export function weatherToRoadGrip(weather: string): number {
  if (weather === 'snow' || weather === 'hail') return 0.48;
  if (weather === 'thunderstorm') return 0.58;
  if (weather === 'rain') return 0.72;
  if (weather === 'fog') return 0.92;
  return 1.0;
}

export function createVehiclePhysicsState(
  x = 0,
  z = 12,
  heading = Math.PI,
  initialNosCharge = 100
): VehiclePhysicsState {
  return {
    x,
    z,
    vx: 0,
    vz: 0,
    heading,
    yawRate: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    speed: 0,
    isDrifting: false,
    isRevving: false,
    engineOn: true,
    transmissionMode: 'auto',
    gear: 1,
    rpm: IDLE_RPM,
    redlineRpm: 7500,
    launchBoost: 0,
    nosCharge: clamp(initialNosCharge, 0, 100),
    nosActive: false,
    boostPsi: 0,
    fuelBurnDelta: 0,
    pitchRad: 0,
    rollRad: 0,
  };
}

export function shiftManualGear(state: VehiclePhysicsState, delta: 1 | -1): VehiclePhysicsState {
  const order: VehicleGear[] = [-1, 0, 1, 2, 3, 4, 5, 6];
  const idx = order.indexOf(state.gear);
  const nextIdx = clamp(idx + delta, 0, order.length - 1);
  return {
    ...state,
    transmissionMode: 'manual',
    gear: order[nextIdx],
  };
}

/**
 * Pure 2D planar vehicle physics step with realistic 6-speed gearbox, engine RPM torque curve,
 * brake+gas launch revving, clean reverse engagement, coasting inertia, weather wet-road grip,
 * handbrake drift slip, and suspension weight transfer.
 */
export function stepVehiclePhysics(
  state: VehiclePhysicsState,
  dtRaw: number,
  input: VehiclePhysicsInput,
  maxTopSpeed: number,
  isPlayerDriving: boolean,
  bounds: VehiclePhysicsBounds = OPEN_WORLD_BOUNDS,
  tuning: VehiclePhysicsTuning = {}
): VehiclePhysicsState {
  const dt = clamp(dtRaw, 0, 0.05);
  if (dt <= 0) return state;

  const engineStage = tuning.engineStage ?? 1;
  const turboStage = tuning.turboStage ?? 1;
  const ecuStage = tuning.ecuStage ?? 0;
  const brakesStage = tuning.brakesStage ?? 0;
  const weightStage = tuning.weightStage ?? 0;
  const suspensionStage = tuning.suspensionStage ?? 0;
  const diffType = tuning.diffType ?? 'open';
  const tireCompound = tuning.tireCompound ?? 'street';
  const swapSpec = getEngineSwapSpec(tuning.engineSwap);
  const isEvPowertrain = Boolean(tuning.isElectric || tuning.isEv || swapSpec.isEv);
  const vehicleHealth = tuning.vehicleHealth ?? 100;
  const baseRoadGrip = clamp(tuning.roadGrip ?? 1.0, 0.42, 1.05);
  const tireGripMult =
    tireCompound === 'semi_slick'
      ? baseRoadGrip < 0.78
        ? 0.88
        : 1.24
      : tireCompound === 'sport'
      ? 1.12
      : tireCompound === 'rain'
      ? baseRoadGrip < 0.85
        ? 1.28
        : 0.98
      : tireCompound === 'drift'
      ? 0.74
      : 1.0;
  const roadGrip = clamp(baseRoadGrip * tireGripMult, 0.38, 1.32);
  const hasFuel = isEvPowertrain ? true : (tuning.hasFuel ?? true);
  const redlineRpm = Math.max(swapSpec.redlineRpm, 7200 + Math.min(4, engineStage) * 450);

  const fwdX = Math.sin(state.heading);
  const fwdZ = Math.cos(state.heading);
  const rightX = Math.cos(state.heading);
  const rightZ = -Math.sin(state.heading);

  let forwardSpeed = state.vx * fwdX + state.vz * fwdZ;
  let lateralSpeed = state.vx * rightX + state.vz * rightZ;
  let gear = state.gear;
  let rpm = state.rpm;
  let launchBoost = state.launchBoost;
  let isRevving = false;

  const engineRunning = state.engineOn && hasFuel && vehicleHealth > 0;

  if (!isPlayerDriving) {
    const parkDrag = Math.exp(-2.8 * dt);
    forwardSpeed *= parkDrag;
    lateralSpeed *= Math.exp(-8.0 * dt);
    if (Math.abs(forwardSpeed) < 0.08) forwardSpeed = 0;
    if (Math.abs(lateralSpeed) < 0.05) lateralSpeed = 0;

    const vx = fwdX * forwardSpeed + rightX * lateralSpeed;
    const vz = fwdZ * forwardSpeed + rightZ * lateralSpeed;
    const x = clamp(state.x + vx * dt, bounds.minX, bounds.maxX);
    const z = clamp(state.z + vz * dt, bounds.minZ, bounds.maxZ);
    const idleFuel = engineRunning && !isEvPowertrain ? 0.008 * dt : 0;
    return {
      ...state,
      x,
      z,
      vx,
      vz,
      yawRate: lerp(state.yawRate, 0, dt * 8),
      forwardSpeed,
      lateralSpeed,
      speed: forwardSpeed,
      isDrifting: false,
      isRevving: false,
      rpm: lerp(rpm, engineRunning ? IDLE_RPM : 0, dt * 6),
      redlineRpm,
      launchBoost: 0,
      nosCharge: state.nosCharge ?? 100,
      nosActive: false,
      boostPsi: 0,
      fuelBurnDelta: idleFuel,
      pitchRad: lerp(state.pitchRad, 0, dt * 7),
      rollRad: lerp(state.rollRad, 0, dt * 7),
    };
  }

  const absFwdBefore = Math.abs(forwardSpeed);
  let nosCharge = clamp(state.nosCharge ?? 100, 0, 100);
  const wantsNos = Boolean(
    engineRunning && input.nos && tuning.hasNosKit && nosCharge > 0 && input.throttle > 0.05 && gear >= 1
  );
  let nosActive = false;
  if (wantsNos) {
    nosCharge = Math.max(0, nosCharge - 22 * dt);
    nosActive = nosCharge > 0;
  }

  const maxFwd = (nosActive ? Math.min(96, maxTopSpeed * 1.32) : maxTopSpeed) * (1 + turboStage * 0.045);
  const maxRev = -18;
  const prevForward = forwardSpeed;

  // Launch Control / Free-Revving: holding Brake + Throttle while near standstill OR revving in Neutral!
  const isLaunchHold = engineRunning && input.brake && input.throttle > 0.12 && absFwdBefore < 4.5;
  const isNeutralRev = engineRunning && gear === 0 && input.throttle > 0.08;
  if (isLaunchHold || isNeutralRev) {
    isRevving = true;
    const launchCap = isLaunchHold ? redlineRpm * 0.84 : redlineRpm * 0.96;
    const revTarget = IDLE_RPM + input.throttle * (launchCap - IDLE_RPM);
    // Subtle rev-limiter bounce near cap
    const bounce = rpm >= launchCap - 160 ? Math.sin(performance.now() * 0.06) * 210 : 0;
    rpm = lerp(rpm, revTarget + bounce, dt * 11);
    if (isLaunchHold) {
      launchBoost = clamp((rpm - IDLE_RPM) / Math.max(1000, launchCap - IDLE_RPM), 0, 1);
      // Hold car firmly on brakes while building revs/burnout
      forwardSpeed = lerp(forwardSpeed, 0, dt * 12);
    }
  }

  // Handbrake Drift activates when pressing brake while turning at speed (not launch hold!)
  const handbrakeDrift = !isLaunchHold && input.brake && Math.abs(input.steer) > 0.18 && forwardSpeed > 8;

  // Auto Transmission Shifting (seamless Reverse <-> 1..6)
  if (state.transmissionMode === 'auto') {
    if (input.throttle < -0.05 && forwardSpeed <= 0.65) {
      gear = -1;
    } else if (input.throttle > 0.05 && forwardSpeed >= -0.65 && gear <= 0) {
      gear = 1;
    } else if (gear >= 1 && forwardSpeed > 1) {
      const speedNorm = forwardSpeed / Math.max(25, maxFwd);
      if (speedNorm > 0.83) gear = 6;
      else if (speedNorm > 0.66) gear = 5;
      else if (speedNorm > 0.49) gear = 4;
      else if (speedNorm > 0.32) gear = 3;
      else if (speedNorm > 0.16) gear = 2;
      else gear = 1;
    } else if (absFwdBefore < 0.2 && input.throttle >= -0.02 && gear === -1) {
      gear = 1;
    }
  }

  // 1. Longitudinal Forces (Engine Torque Curve by Gear + Coasting + Brake + Clean Reverse)
  const rollingRes = 1.05;
  const aeroDrag = 0.002 * forwardSpeed * Math.abs(forwardSpeed);

  const brakeBonus = 1 + brakesStage * 0.16;
  const weightBonus = 1 + weightStage * 0.08;

  if (isLaunchHold) {
    // Already held on brakes building launch boost above
  } else if (handbrakeDrift) {
    forwardSpeed = Math.max(0, forwardSpeed - (6.8 * roadGrip + aeroDrag) * dt);
    if (engineRunning && input.throttle > 0.1 && gear >= 1) {
      forwardSpeed += input.throttle * 12 * roadGrip * dt;
    }
  } else if (input.brake && input.throttle >= -0.02) {
    // Pure brake pedal (stops cleanly without locking reverse)
    const brakeForce = 30 * brakeBonus * (0.62 + 0.38 * roadGrip);
    if (Math.abs(forwardSpeed) <= brakeForce * dt) {
      forwardSpeed = 0;
    } else {
      forwardSpeed -= Math.sign(forwardSpeed) * brakeForce * dt;
    }
  } else if (input.throttle < -0.04) {
    // Reverse/Brake pedal: decelerates forward motion first, then smoothly reverses!
    if (forwardSpeed > 0.5) {
      const brakeForce = 26 * brakeBonus * (0.65 + 0.35 * roadGrip);
      forwardSpeed = Math.max(0, forwardSpeed - (brakeForce + aeroDrag) * dt);
    } else if (engineRunning && (state.transmissionMode === 'auto' || gear === -1)) {
      gear = -1;
      const revAccel = 14.5 * (0.7 + 0.3 * roadGrip);
      forwardSpeed = Math.max(maxRev, forwardSpeed + input.throttle * revAccel * dt);
    }
  } else if (engineRunning && input.throttle > 0.02 && gear !== 0) {
    if (gear === -1) {
      // Manual reverse with throttle pedal
      const revAccel = 14.5 * (0.7 + 0.3 * roadGrip);
      forwardSpeed = Math.max(maxRev, forwardSpeed - input.throttle * revAccel * dt);
    } else if (forwardSpeed < -0.5) {
      forwardSpeed += 24 * brakeBonus * dt;
    } else {
      const ratio = GEAR_RATIOS[gear as 1 | 2 | 3 | 4 | 5 | 6];
      const gearTopSpeed = (maxFwd * 0.78) / ratio;
      const torqueFactor = isEvPowertrain
        ? 1.45 * (forwardSpeed < 28 ? 1.24 : 1.05)
        : computeEngineTorqueFactor(rpm, redlineRpm);
      const launchBonus = launchBoost > 0.15 && forwardSpeed < 16 ? 1 + launchBoost * 0.55 : 1;
      const basePower =
        (nosActive ? 28 : 17.5) *
        (1 + engineStage * 0.11 + turboStage * 0.08 + ecuStage * 0.07) *
        swapSpec.powerMult *
        weightBonus;
      // Wheel force scales with gear ratio & RPM torque curve (lugs in high gear at low speed!)
      const gearMultiplier = clamp(ratio * 0.46, 0.34, 1.48);
      let accel = input.throttle * basePower * torqueFactor * gearMultiplier * launchBonus * (0.68 + 0.32 * roadGrip);

      // Rev limiter cut when hitting current gear's top speed in Manual mode
      if (state.transmissionMode === 'manual' && forwardSpeed >= gearTopSpeed * 1.03) {
        accel = -4;
      }
      forwardSpeed += (accel - aeroDrag) * dt;
      if (forwardSpeed > maxFwd) {
        forwardSpeed = lerp(forwardSpeed, maxFwd, dt * 2.5);
      }
      launchBoost = Math.max(0, launchBoost - dt * 1.6);
    }
  } else {
    // True Coasting Inertia (car glides smoothly when off throttle!)
    const totalResist = (rollingRes + Math.abs(aeroDrag)) * dt;
    if (Math.abs(forwardSpeed) <= totalResist) {
      forwardSpeed = 0;
    } else {
      forwardSpeed -= Math.sign(forwardSpeed) * totalResist;
    }
    launchBoost = Math.max(0, launchBoost - dt * 2.2);
  }

  // Update Realistic Engine RPM when not free-revving
  if (!isRevving) {
    if (!engineRunning) {
      rpm = lerp(rpm, 0, dt * 5.5);
    } else if (gear === 0) {
      rpm = lerp(rpm, IDLE_RPM, dt * 6);
    } else if (gear === -1) {
      const revRatio = clamp(Math.abs(forwardSpeed) / Math.abs(maxRev), 0, 1);
      rpm = lerp(rpm, IDLE_RPM + revRatio * (redlineRpm * 0.62 - IDLE_RPM), dt * 9);
    } else {
      const ratio = GEAR_RATIOS[gear as 1 | 2 | 3 | 4 | 5 | 6];
      const gearTopSpeed = Math.max(10, (maxFwd * 0.78) / ratio);
      const speedRatioInGear = clamp(Math.abs(forwardSpeed) / gearTopSpeed, 0, 1.04);
      const wheelRpm = IDLE_RPM + speedRatioInGear * (redlineRpm - IDLE_RPM);
      const throttleBlip = input.throttle > 0.1 && Math.abs(forwardSpeed) < 3 ? input.throttle * 950 : 0;
      rpm = lerp(rpm, clamp(wheelRpm + throttleBlip, IDLE_RPM, redlineRpm + 180), dt * 10);
    }
  }

  // 2. Speed-Sensitive Steering & Angular Yaw Momentum
  const absFwd = Math.abs(forwardSpeed);
  let targetYawRate = 0;
  if (absFwd > 0.22) {
    const steerDir = forwardSpeed >= 0 ? 1 : -1;
    const lowSpeedRamp = clamp(absFwd / 8.0, 0, 1);
    const highSpeedDamp = handbrakeDrift
      ? 1.2
      : clamp(1.12 - (absFwd / Math.max(30, maxTopSpeed)) * 0.42, 0.56, 1.12);
    const maxTurnRate = 2.48 * lowSpeedRamp * highSpeedDamp * (0.78 + 0.22 * roadGrip);
    targetYawRate = -input.steer * maxTurnRate * steerDir;
  }

  const yawResponsiveness = handbrakeDrift ? 6.2 : 10.2 * (0.7 + 0.3 * roadGrip);
  const yawRate = lerp(state.yawRate, targetYawRate, dt * yawResponsiveness);
  const nextHeading = state.heading + yawRate * dt;

  // 3. Reproject velocity onto new heading (real lateral slip + wet/snow slippery roads!)
  const newFwdX = Math.sin(nextHeading);
  const newFwdZ = Math.cos(nextHeading);
  const newRightX = Math.cos(nextHeading);
  const newRightZ = -Math.sin(nextHeading);

  const worldVx = fwdX * forwardSpeed + rightX * lateralSpeed;
  const worldVz = fwdZ * forwardSpeed + rightZ * lateralSpeed;

  const nextFwd = worldVx * newFwdX + worldVz * newFwdZ;
  let nextLat = worldVx * newRightX + worldVz * newRightZ;

  const suspBonus = 1 + suspensionStage * 0.14;
  const diffGripMult = diffType === 'lsd' ? 1.15 : diffType === 'drift_welded' ? 0.76 : 1.0;
  const highSpeedCornerSlip = absFwd > 22 && Math.abs(input.steer) > 0.65 ? 4.3 : 7.5;
  const baseLateralGrip = handbrakeDrift ? 1.85 : highSpeedCornerSlip;
  const lateralGrip = baseLateralGrip * roadGrip * suspBonus * diffGripMult;
  nextLat *= Math.exp(-lateralGrip * dt);
  if (Math.abs(nextLat) < 0.04) nextLat = 0;

  if ((handbrakeDrift || (diffType === 'drift_welded' && Math.abs(input.steer) > 0.45)) && absFwd > 8) {
    nextLat = clamp(nextLat + input.steer * absFwd * (0.28 / Math.max(0.55, roadGrip)) * dt, -20, 20);
  }

  const finalVx = newFwdX * nextFwd + newRightX * nextLat;
  const finalVz = newFwdZ * nextFwd + newRightZ * nextLat;

  let nextX = state.x + finalVx * dt;
  let nextZ = state.z + finalVz * dt;
  let clampedVx = finalVx;
  let clampedVz = finalVz;

  if (nextX <= bounds.minX || nextX >= bounds.maxX) {
    nextX = clamp(nextX, bounds.minX, bounds.maxX);
    clampedVx *= -0.25;
  }
  if (nextZ <= bounds.minZ || nextZ >= bounds.maxZ) {
    nextZ = clamp(nextZ, bounds.minZ, bounds.maxZ);
    clampedVz *= -0.25;
  }

  // 4. Weight Transfer Suspension Pitch & Roll
  const longAccel = (nextFwd - prevForward) / Math.max(0.001, dt);
  const rollStiffness = Math.max(0.55, 1 - suspensionStage * 0.15);
  const targetPitch = clamp(-longAccel * 0.0022 * rollStiffness, -0.045, 0.055);
  const lateralG = (nextFwd * -yawRate) * 0.0018 + nextLat * 0.0035;
  const targetRoll = clamp(lateralG * rollStiffness, -0.095, 0.095);

  const pitchRad = lerp(state.pitchRad, targetPitch, dt * 8.5);
  const rollRad = lerp(state.rollRad, targetRoll, dt * 8.5);
  const isDrifting = (Math.abs(nextLat) > 2.5 && absFwd > 7.5) || isLaunchHold;
  const totalSpeed = Math.hypot(clampedVx, clampedVz) * (nextFwd >= -0.2 ? 1 : -1);

  const fuelBurnDelta =
    !engineRunning || isEvPowertrain
      ? 0
      : (0.008 +
          Math.max(0, input.throttle) * (0.09 + (rpm / Math.max(6000, redlineRpm)) * 0.11) +
          (nosActive ? 0.08 : 0)) *
        dt;

  const boostPsi = !engineRunning
    ? 0
    : isEvPowertrain
    ? clamp(Math.abs(input.throttle) * (12 + (Math.abs(nextFwd) / Math.max(25, maxFwd)) * 28), 0, 48)
    : clamp(
        Math.max(0, input.throttle) *
          (rpm / Math.max(6000, redlineRpm)) *
          (6 + turboStage * 5.5 + (swapSpec.powerMult - 1) * 14) +
          (nosActive ? 8 : 0),
        0,
        36
      );

  return {
    x: nextX,
    z: nextZ,
    vx: clampedVx,
    vz: clampedVz,
    heading: nextHeading,
    yawRate,
    forwardSpeed: nextFwd,
    lateralSpeed: nextLat,
    speed: totalSpeed,
    isDrifting,
    isRevving,
    engineOn: state.engineOn,
    transmissionMode: state.transmissionMode,
    gear,
    rpm: Math.round(rpm),
    redlineRpm,
    launchBoost,
    nosCharge,
    nosActive,
    boostPsi,
    fuelBurnDelta,
    pitchRad,
    rollRad,
  };
}
