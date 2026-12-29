import { DiffType, DrivetrainType, EngineSwapId, TireCompound, VehicleDynoTune } from '../types/game';

export type TransmissionMode = 'auto' | 'manual';
export type VehicleGear = -1 | 0 | 1 | 2 | 3 | 4 | 5 | 6;

export const DEFAULT_DYNO_TUNE: VehicleDynoTune = {
  finalDriveRatio: 3.65,
  boostPsiTarget: 16,
  revLimitOffset: 0,
  launchRpm: 4600,
  aeroDownforce: 35,
  frontSplitterPct: 45,
  rearWingDeg: 8,
  frontCamberDeg: -1.5,
  rearCamberDeg: -1.0,
  diffLockPct: 45,
  turboSpoolPct: 50,
  throttleMap: 'sport',
  fuelOctane: '95',
  evRegenLevel: 65,
  onePedalEv: true,
  evAwdBiasPct: 38,
  evInverterAmps: 1400,
  rideHeightMm: 0,
  springStiffness: 55,
  damperStiffness: 55,
  swayBarStiffness: 55,
  weightBiasPct: 52,
  brakeBiasPct: 58,
  tirePsi: 32,
  gearRatios: [3.58, 2.24, 1.56, 1.18, 0.94, 0.78],
  ignitionTimingDeg: 0,
  targetAfr: 12.2,
  antiLagLevel: 35,
  tractionAssistPct: 45,
  revMatchPct: 60,
};

const DEFAULT_GEAR_RATIOS: [number, number, number, number, number, number] = [
  3.58, 2.24, 1.56, 1.18, 0.94, 0.78,
];

/** Normalizes any partial VehicleDynoTune against DEFAULT_DYNO_TUNE with a fresh cloned 6-gear tuple. */
export function normalizeDynoTune(tune?: Partial<VehicleDynoTune>): VehicleDynoTune {
  const merged: VehicleDynoTune = {
    ...DEFAULT_DYNO_TUNE,
    ...(tune ?? {}),
  };
  const srcRatios =
    tune?.gearRatios && tune.gearRatios.length === 6
      ? tune.gearRatios
      : DEFAULT_DYNO_TUNE.gearRatios ?? DEFAULT_GEAR_RATIOS;
  merged.gearRatios = [
    Number(srcRatios[0] ?? DEFAULT_GEAR_RATIOS[0]),
    Number(srcRatios[1] ?? DEFAULT_GEAR_RATIOS[1]),
    Number(srcRatios[2] ?? DEFAULT_GEAR_RATIOS[2]),
    Number(srcRatios[3] ?? DEFAULT_GEAR_RATIOS[3]),
    Number(srcRatios[4] ?? DEFAULT_GEAR_RATIOS[4]),
    Number(srcRatios[5] ?? DEFAULT_GEAR_RATIOS[5]),
  ];
  return merged;
}

/** Compares all 29 Dyno ECU fields (including 6 gear ratios, fuel octane, timing, AFR, aero, dampers, camber, presetId). */
export function areDynoTunesEqual(
  a?: Partial<VehicleDynoTune> | null,
  b?: Partial<VehicleDynoTune> | null
): boolean {
  if (!a || !b) return false;
  const na = normalizeDynoTune(a);
  const nb = normalizeDynoTune(b);
  const near = (x: number | undefined, y: number | undefined, eps: number) =>
    Math.abs((x ?? 0) - (y ?? 0)) < eps;

  if (
    !near(na.finalDriveRatio, nb.finalDriveRatio, 0.005) ||
    !near(na.boostPsiTarget, nb.boostPsiTarget, 0.05) ||
    !near(na.revLimitOffset, nb.revLimitOffset, 1) ||
    !near(na.launchRpm, nb.launchRpm, 10) ||
    !near(na.aeroDownforce, nb.aeroDownforce, 0.5) ||
    !near(na.frontSplitterPct, nb.frontSplitterPct, 0.5) ||
    !near(na.rearWingDeg, nb.rearWingDeg, 0.1) ||
    !near(na.frontCamberDeg, nb.frontCamberDeg, 0.05) ||
    !near(na.rearCamberDeg, nb.rearCamberDeg, 0.05) ||
    !near(na.diffLockPct, nb.diffLockPct, 0.5) ||
    !near(na.turboSpoolPct, nb.turboSpoolPct, 0.5) ||
    (na.throttleMap ?? 'sport') !== (nb.throttleMap ?? 'sport') ||
    (na.fuelOctane ?? '95') !== (nb.fuelOctane ?? '95') ||
    !near(na.evRegenLevel, nb.evRegenLevel, 0.5) ||
    Boolean(na.onePedalEv ?? true) !== Boolean(nb.onePedalEv ?? true) ||
    !near(na.evAwdBiasPct, nb.evAwdBiasPct, 0.5) ||
    !near(na.evInverterAmps, nb.evInverterAmps, 10) ||
    !near(na.rideHeightMm, nb.rideHeightMm, 0.5) ||
    !near(na.springStiffness, nb.springStiffness, 0.5) ||
    !near(na.damperStiffness, nb.damperStiffness, 0.5) ||
    !near(na.swayBarStiffness, nb.swayBarStiffness, 0.5) ||
    !near(na.weightBiasPct, nb.weightBiasPct, 0.5) ||
    !near(na.brakeBiasPct, nb.brakeBiasPct, 0.5) ||
    !near(na.tirePsi, nb.tirePsi, 0.1) ||
    !near(na.ignitionTimingDeg, nb.ignitionTimingDeg, 0.1) ||
    !near(na.targetAfr, nb.targetAfr, 0.02) ||
    !near(na.antiLagLevel, nb.antiLagLevel, 0.5) ||
    !near(na.tractionAssistPct, nb.tractionAssistPct, 0.5) ||
    !near(na.revMatchPct, nb.revMatchPct, 0.5) ||
    (na.presetId ?? undefined) !== (nb.presetId ?? undefined)
  ) {
    return false;
  }

  const ga = na.gearRatios ?? DEFAULT_GEAR_RATIOS;
  const gb = nb.gearRatios ?? DEFAULT_GEAR_RATIOS;
  for (let i = 0; i < 6; i++) {
    if (Math.abs((ga[i] ?? DEFAULT_GEAR_RATIOS[i]) - (gb[i] ?? DEFAULT_GEAR_RATIOS[i])) >= 0.005) {
      return false;
    }
  }
  return true;
}

export interface EngineSwapSpec {
  id: EngineSwapId;
  nameTh: string;
  specTh: string;
  priceThb: number;
  powerMult: number;
  baseCrankHp: number;
  topSpeedBonus: number;
  redlineRpm: number;
  baseTorqueNm: number;
  requiresEvBattery: boolean;
  isEv: boolean;
  bikeCompatible?: boolean;
}

export const ENGINE_SWAPS: readonly EngineSwapSpec[] = [
  { id: 'stock', nameTh: 'เครื่องยนต์เดิมโรงงาน', specTh: 'สเปคเดิมมาตรฐาน', priceThb: 0, powerMult: 1.0, baseCrankHp: 0, topSpeedBonus: 0, redlineRpm: 7200, baseTorqueNm: 380, requiresEvBattery: false, isEv: false, bikeCompatible: true },
  { id: 'k20_vtec', nameTh: 'Honda K20A Type R VTEC', specTh: 'I4 รอบจัด 9,000 RPM เสียงเทคเปิด • 340 แรงม้า', priceThb: 145000, powerMult: 1.18, baseCrankHp: 340, topSpeedBonus: 6, redlineRpm: 9000, baseTorqueNm: 330, requiresEvBattery: false, isEv: false },
  { id: 'ej25_boxer', nameTh: 'Subaru EJ25 Boxer Turbo', specTh: 'สูบนอน 4 สูบ เสียงบ็อกเซอร์ทุ้มหนัก • 440 แรงม้า', priceThb: 210000, powerMult: 1.26, baseCrankHp: 440, topSpeedBonus: 9, redlineRpm: 7900, baseTorqueNm: 560, requiresEvBattery: false, isEv: false },
  { id: 'rotary_13b', nameTh: 'Mazda 13B-REW Twin-Rotor', specTh: 'โรตารี่ Brap รอบจัด 9,600 RPM • 520 แรงม้า', priceThb: 265000, powerMult: 1.32, baseCrankHp: 520, topSpeedBonus: 11, redlineRpm: 9600, baseTorqueNm: 490, requiresEvBattery: false, isEv: false },
  { id: 'diesel_30_turbo', nameTh: '3.0L Diesel Commonrail โบใหญ่', specTh: 'ดีเซลแรงบิดโหดควันดำ • 680 แรงม้า / 1,150 Nm', priceThb: 240000, powerMult: 1.31, baseCrankHp: 680, topSpeedBonus: 8, redlineRpm: 5600, baseTorqueNm: 1150, requiresEvBattery: false, isEv: false },
  { id: '2jz_gte', nameTh: 'Toyota 2JZ-GTE Twin-Turbo', specTh: '6 สูบเรียงระดับตำนาน • 780 แรงม้า', priceThb: 290000, powerMult: 1.38, baseCrankHp: 780, topSpeedBonus: 12, redlineRpm: 8400, baseTorqueNm: 790, requiresEvBattery: false, isEv: false },
  { id: 'rb26_dett', nameTh: 'Nissan RB26DETT Nismo Z-Tune', specTh: 'Godzilla Twin-Turbo • 850 แรงม้า', priceThb: 340000, powerMult: 1.44, baseCrankHp: 850, topSpeedBonus: 14, redlineRpm: 8800, baseTorqueNm: 830, requiresEvBattery: false, isEv: false },
  { id: 'v8_biturbo', nameTh: 'AMG 4.0L V8 Bi-Turbo', specTh: 'เสียงคำราม V8 แรงบิดมหาศาล • 960 แรงม้า', priceThb: 580000, powerMult: 1.56, baseCrankHp: 960, topSpeedBonus: 18, redlineRpm: 8200, baseTorqueNm: 1020, requiresEvBattery: false, isEv: false },
  { id: 'v8_supercharged', nameTh: '6.2L V8 Supercharged Hellcat', specTh: 'ซูเปอร์ชาร์จหอนสนั่น + V8 โหด • 1,040 แรงม้า', priceThb: 690000, powerMult: 1.64, baseCrankHp: 1040, topSpeedBonus: 20, redlineRpm: 7600, baseTorqueNm: 1180, requiresEvBattery: false, isEv: false },
  { id: 'v10_huracan', nameTh: '5.2L V10 NA Huracán Performante', specTh: 'V10 สูบเรียงกรีดร้อง 8,900 RPM • 1,080 แรงม้า', priceThb: 1050000, powerMult: 1.7, baseCrankHp: 1080, topSpeedBonus: 22, redlineRpm: 8900, baseTorqueNm: 910, requiresEvBattery: false, isEv: false },
  { id: 'v12_svj', nameTh: 'Lamborghini 6.5L V12 SVJ', specTh: 'เสียงกรีดร้อง V12 • 1,180 แรงม้า', priceThb: 1450000, powerMult: 1.78, baseCrankHp: 1180, topSpeedBonus: 24, redlineRpm: 9500, baseTorqueNm: 980, requiresEvBattery: false, isEv: false },
  { id: 'bike_i4_1000', nameTh: 'Superbike 1000cc I4 Titanium Race', specTh: 'สำหรับมอเตอร์ไซค์! 14,500 RPM • 245 แรงม้า', priceThb: 195000, powerMult: 1.52, baseCrankHp: 245, topSpeedBonus: 20, redlineRpm: 14500, baseTorqueNm: 165, requiresEvBattery: false, isEv: false, bikeCompatible: true },
  { id: 'ev_dual_performance', nameTh: 'Taycan 800V Dual-Motor Performance', specTh: 'มอเตอร์คู่ 800V 0-100 ใน 2.6 วิ • 680 แรงม้า (ต้องมีชุดแบต EV)', priceThb: 380000, powerMult: 1.48, baseCrankHp: 680, topSpeedBonus: 14, redlineRpm: 16000, baseTorqueNm: 980, requiresEvBattery: true, isEv: true },
  { id: 'ev_tri_motor', nameTh: 'Plaid EV Tri-Motor 1,280 HP', specTh: 'แรงบิดไฟฟ้าทันที 0-100 ใน 1.9 วิ (ต้องมีชุดแบต EV!)', priceThb: 650000, powerMult: 1.85, baseCrankHp: 1280, topSpeedBonus: 22, redlineRpm: 18000, baseTorqueNm: 1420, requiresEvBattery: true, isEv: true },
  { id: 'ev_quad_hyper', nameTh: 'Hyper-EV Quad-Motor 900V (1,914 HP)', specTh: '4 มอเตอร์อิสระระดับ Rimac/SU7 Ultra 22,000 RPM (ต้องมีชุดแบต EV!)', priceThb: 1380000, powerMult: 2.05, baseCrankHp: 1914, topSpeedBonus: 28, redlineRpm: 22000, baseTorqueNm: 2360, requiresEvBattery: true, isEv: true },
];

export function getEngineSwapSpec(id?: EngineSwapId): EngineSwapSpec {
  return ENGINE_SWAPS.find((e) => e.id === id) ?? ENGINE_SWAPS[0];
}

/** Realistic EV DC Fast-Charge Taper curve (10-80% super fast 250kW, 80-100% tapers gently to protect battery cells) */
export function computeEvFastChargeStep(currentSocPct: number, chargeStepPct = 20): {
  nextSocPct: number;
  peakKw: number;
  minutesRequired: number;
} {
  const soc = Math.max(0, Math.min(100, currentSocPct));
  const nextSocPct = Math.min(100, soc + chargeStepPct);
  const peakKw = soc < 55 ? 250 : soc < 80 ? 165 : 58;
  const kwhAdded = ((nextSocPct - soc) / 100) * 82; // 82 kWh pack
  const minutesRequired = Math.max(2, Math.round((kwhAdded / peakKw) * 60));
  return { nextSocPct, peakKw, minutesRequired };
}

export interface VehiclePhysicsInput {
  steer: number; // -1..1
  throttle: number; // -1..1 (negative = brake then reverse)
  brake: boolean; // foot brake / handbrake / launch & burnout hold
  nos: boolean; // ICE NOS bottle or EV Overboost/Ludicrous
}

export interface VehiclePhysicsTuning {
  engineStage?: number; // 0..4
  turboStage?: number; // 0..4
  ecuStage?: number; // 0..3
  coolingStage?: number; // 0..3
  clutchStage?: number; // 0..3
  drivetrain?: DrivetrainType;
  brakesStage?: number; // 0..3
  weightStage?: number; // 0..3
  suspensionStage?: number; // 0..3
  diffType?: DiffType;
  tireCompound?: TireCompound;
  engineSwap?: EngineSwapId;
  isEv?: boolean;
  isElectric?: boolean;
  isBike?: boolean;
  hasNosKit?: boolean;
  vehicleHealth?: number; // 0..100 (<= 0 stalls engine!)
  radiatorHealth?: number; // 0..100 (front impact degrades cooling -> overheat!)
  roadGrip?: number; // 0.45..1.0 (from weather wetness/snow)
  surfaceGripMult?: number; // 0.35..1.0 (asphalt / dirt / sand / water)
  surfaceRollingDrag?: number; // rolling resistance coefficient (0.013 asphalt .. 0.35 water)
  alignmentPull?: number; // -0.35..0.35 steering pull when front axle is bent
  hydrolocked?: boolean; // true when submerged in deep ocean -> engine stalls
  hasFuel?: boolean; // false = engine stalls / limp coast
  slopePitchRad?: number; // terrain incline pitch (+ = uphill)
  dynoTune?: Partial<VehicleDynoTune>;
  driftAngleKit?: boolean; // Wisefab 65-deg drift angle steering lock & deep-angle recovery
  antiLagPop?: boolean; // Anti-Lag Pop & Bang ECU tune (flames on lift-off & upshift)
  tcsMode?: 'on' | 'sport' | 'off'; // Traction control mode: OFF unlocks full rear tail-whip oversteer
  forgedInternals?: boolean; // Forged pistons & rods (+12% power, +600 RPM redline safety)
  camStage?: number; // 0..3 high-lift racing camshafts
  exhaustTune?: 'street' | 'straight' | 'antilag'; // Straight-pipe / anti-lag exhaust tuning
  hasSpoiler?: boolean; // Rear wing / GT spoiler active aero package
  hasWidebodyAero?: boolean; // Front splitter + rear diffuser + widebody ground effect
  titaniumExhaust?: boolean; // Titanium cat-back exhaust (-16 kg, +5.5% flow power)
  carbonDriveshaft?: boolean; // Carbon-fiber driveshaft (+4% drivetrain efficiency)
  bigIntercooler?: boolean; // Front-mount race intercooler (+7% boost density, cooler intake)
  sequentialGearbox?: boolean; // Motorsport sequential dog-box (0.032s shifts!)
  carbonAeroKit?: boolean; // Active carbon splitter + swan-neck GT wing + diffuser
  fuelSystemStage?: number; // 0..3 high-flow injectors & E85 flex pump
  evSolidStateBattery?: boolean; // Solid-State 900V high-discharge cell pack (-140 kg, +10% discharge)
  evCarbonRotor?: boolean; // Carbon-sleeve rotor (+3,000 RPM motor ceiling, +8% top-end power)
  evTwoSpeedGearbox?: boolean; // Porsche Taycan-style 2-speed EV gearbox (+launch & +Vmax)
  evTorqueVectoring?: boolean; // Quad-wheel active yaw torque vectoring (+cornering grip)
  evActiveThermalLoop?: boolean; // Sub-zero cryo inverter & cell chiller
  baseHorsepower?: number; // Optional factory crank HP from catalog for accurate WHP scaling
  baseMassKg?: number; // Optional factory curb weight (kg) from catalog
  bodyStyle?: string; // Optional chassis bodyStyle ('supercar' | 'suv' | 'pickup' | 'sedan' | ...) for CoG height & rollover threshold
  cogHeightM?: number; // Optional center-of-gravity height in meters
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
  wheelSpinSpeedMs: number;
  shiftTimerSec: number;
  isDrifting: boolean;
  isRevving: boolean;
  isBurnout: boolean;
  engineOn: boolean;
  transmissionMode: TransmissionMode;
  gear: VehicleGear;
  rpm: number;
  redlineRpm: number;
  launchBoost: number; // 0..1 stored from revving on brake
  nosCharge: number; // 0..100 finite bottle level (ICE only)
  nosActive: boolean; // ICE only (always false for EV!)
  evBoostActive: boolean; // EV Ludicrous / Overboost mode
  evPowerKw: number; // real-time EV motor kW (+ draw, - regen)
  boostPsi: number; // ICE turbo PSI (always 0 for EV!)
  coolantTempC: number; // 78..135°C (ICE radiator / EV inverter temp)
  isOverheating: boolean; // true when coolantTempC >= 108°C -> limp mode + hood steam
  tireTempC: number; // 30..155°C (optimal 70..105°C, overheated >120°C loses grip)
  tireWearPct: number; // 0..100 (burnouts & drifts degrade tire life!)
  wheelSlipRatio: number; // 0..1 rear wheelspin intensity
  fuelBurnDelta: number; // positive = fuel/battery drain, negative = EV regen recovery!
  pitchRad: number;
  rollRad: number;
  pitchVel?: number;
  rollVel?: number;
  slipAngleDeg?: number; // instantaneous rear-end drift / tail-whip slip angle in degrees
  isBackfiring?: boolean; // true during Anti-Lag Pop & Bang exhaust flame bursts
  overheatDamage?: number; // health % lost this step when coolant >= 111°C
  downforceKg?: number; // instantaneous aerodynamic downforce pressing tires to road (kgf)
  aeroSquatM?: number; // chassis vertical suspension compression from aerodynamic downforce (m)
  downforceAccelMs2?: number; // extra downward hold acceleration from aero wings (m/s^2)
  aeroBalanceFrontPct?: number; // % of total downforce acting on front axle (splitter vs rear wing)
  airbrakeActive?: boolean; // true when rear wing tilts upright as active airbrake >120 km/h
  rolloverAngleRad?: number; // 0 upright .. ±PI/2 on side .. ±PI inverted on roof
  rolloverAngularVel?: number; // rad/s chassis roll tipping velocity
  isFlipped?: boolean; // true when tipped past ~68 deg onto side or roof
  rolloverDamage?: number; // body/roof scrape damage accumulated this step while flipped
  latG?: number; // live lateral G-force (+ right, - left)
  longG?: number; // live longitudinal G-force (+ accel, - braking)
  brakeTempC?: number; // 50..880°C brake rotor temperature (glows red >380°C, fades when too hot)
  brakeFadePct?: number; // 0..45% braking power lost due to overheated rotors
  absActive?: boolean; // true when ABS is modulating heavy braking
  tcsActive?: boolean; // true when Traction Control is actively trimming wheelspin
  hydroplaning?: boolean; // true on wet roads >133 km/h with worn/slick tires
  shiftKickPulse?: number; // 0..1 decaying tactile gear engagement pulse
  isRevLimiting?: boolean; // true when bouncing off manual redline limiter
  shiftPhase?: 'none' | 'cut' | 'engage';
}

export interface MoneyShiftResult {
  triggered: boolean;
  damagePct: number;
  overRevRpm: number;
  coolantSpikeC: number;
  engineBlown: boolean;
}

/**
 * Pure mechanical money-shift evaluator (e.g. slamming 3 -> 1 or 2 -> 1 at redline).
 * Calculates real forced wheel-driven engine RPM and damages/blows the engine if over-revved.
 */
export function evaluateMoneyShift(
  newGear: VehicleGear,
  prevGear: VehicleGear,
  forwardSpeedMs: number,
  maxFwdMs: number,
  redlineRpm: number,
  isEv = false,
  customGearRatio?: number
): MoneyShiftResult {
  if (isEv || newGear <= 0 || (prevGear > 0 && newGear >= prevGear) || forwardSpeedMs < 6) {
    return { triggered: false, damagePct: 0, overRevRpm: 0, coolantSpikeC: 0, engineBlown: false };
  }
  const ratio =
    typeof customGearRatio === 'number' && Number.isFinite(customGearRatio) && customGearRatio > 0.3
      ? customGearRatio
      : GEAR_RATIOS[newGear as 1 | 2 | 3 | 4 | 5 | 6] ?? 1.0;
  // Must match stepVehiclePhysicsSubstep's 0.88 gear top-speed factor so shifting 1 -> N -> 1
  // at normal Gear 1 speeds NEVER falsely triggers a money-shift!
  const gearTopSpeed = newGear === 6 ? Math.max(24, maxFwdMs) : Math.max(14, (maxFwdMs * 0.88) / ratio);
  const rawWheelRpm = IDLE_RPM + (Math.max(0, forwardSpeedMs) / gearTopSpeed) * (redlineRpm - IDLE_RPM);
  const overRevRatio = rawWheelRpm / Math.max(1000, redlineRpm);
  if (overRevRatio <= 1.14) {
    return { triggered: false, damagePct: 0, overRevRpm: 0, coolantSpikeC: 0, engineBlown: false };
  }
  const damagePct = Math.min(100, Math.max(8, Math.round((overRevRatio - 1.08) * 95)));
  const overRevRpm = Math.round(Math.min(redlineRpm * 1.48, rawWheelRpm));
  const coolantSpikeC = Math.min(16, Math.round((overRevRatio - 1.08) * 28));
  const engineBlown = overRevRatio >= 1.42 || damagePct >= 95;
  return { triggered: true, damagePct, overRevRpm, coolantSpikeC, engineBlown };
}

export interface VehiclePhysicsBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const OPEN_WORLD_BOUNDS: VehiclePhysicsBounds = {
  minX: -2500,
  maxX: 2500,
  minZ: -2500,
  maxZ: 2500,
};

// Authentic 6-speed performance gearbox ratios
export const GEAR_RATIOS: Record<1 | 2 | 3 | 4 | 5 | 6, number> = {
  1: 3.58,
  2: 2.24,
  3: 1.56,
  4: 1.18,
  5: 0.94,
  6: 0.78,
};

const IDLE_RPM = 860;
const AIR_DENSITY = 1.225; // kg/m^3 sea level
const GRAVITY = 9.81;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/**
 * Normalized torque curve (0..1.18) across RPM range.
 * - ICE: realistic low-end lugging, turbo spool surge in midband, strong high-RPM pull, redline taper.
 * - EV: instant 100% peak torque from 0 RPM until base speed (~52% max RPM), then constant-power field weakening.
 */
export function computeEngineTorqueFactor(
  rpm: number,
  redlineRpm: number,
  isEv = false,
  turboStage = 1
): number {
  const norm = clamp(rpm / Math.max(5500, redlineRpm), 0, 1.06);
  if (isEv) {
    if (norm <= 0.52) return 1.16;
    // Constant power curve past base speed: T ~ 1/omega
    return clamp((1.16 * 0.52) / Math.max(0.52, norm), 0.54, 1.16);
  }
  const spoolBoost = Math.min(0.18, turboStage * 0.04);
  if (norm < 0.22) return 0.48 + norm * 1.15;
  if (norm < 0.54) return 0.73 + ((norm - 0.22) / 0.32) * (0.39 + spoolBoost);
  if (norm < 0.88) {
    return 1.12 + spoolBoost + Math.sin(((norm - 0.54) / 0.34) * Math.PI) * 0.08;
  }
  return Math.max(0.76, 1.12 + spoolBoost - (norm - 0.88) * 2.1);
}

export interface AerodynamicDownforceResult {
  clA: number;
  frontClA: number;
  rearClA: number;
  downforceN: number;
  downforceKg: number;
  frontDownforceKg: number;
  rearDownforceKg: number;
  aeroBalanceFrontPct: number;
  normalLoadMult: number;
  aeroSquatM: number;
  downforceAccelMs2: number;
  extraDragCdA: number;
}

/**
 * Pure quadratic aerodynamic downforce physics solver:
 * F_down = 0.5 * rho * (Cl_front * A + Cl_rear * A) * v^2
 * Models independent Front Splitter (0..100%) and Rear GT Wing angle (0..18 deg),
 * widebody/carbon ground effect, tire load sensitivity, squat/dive compression, and induced drag.
 */
export function computeAerodynamicDownforce(
  forwardSpeedMs: number,
  massKg: number,
  aeroSetting0To100 = 35,
  opts: {
    isBike?: boolean;
    hasSpoiler?: boolean;
    hasWidebodyAero?: boolean;
    carbonAeroKit?: boolean;
    frontSplitterPct?: number;
    rearWingDeg?: number;
    rideHeightMm?: number;
    ratedTopSpeedMs?: number;
    springNorm?: number;
  } = {}
): AerodynamicDownforceResult {
  const v = Math.max(0, Math.abs(forwardSpeedMs));
  const aeroNorm = clamp(aeroSetting0To100 / 100, 0, 1);
  const splitterNorm = clamp((opts.frontSplitterPct ?? aeroSetting0To100) / 100, 0, 1);
  const wingNorm = clamp((opts.rearWingDeg ?? (aeroSetting0To100 / 100) * 14) / 18, 0, 1);
  const rideHeightM = clamp(opts.rideHeightMm ?? 0, -45, 55);
  // Lower ride height intensifies underbody venturi ground-effect suction!
  const groundEffectMult = clamp(1.0 + (-rideHeightM / 45) * 0.22, 0.84, 1.24);
  const safeMass = Math.max(140, massKg);
  const springNorm = clamp(opts.springNorm ?? 1.0, 0.55, 1.65);

  let frontClA: number;
  let rearClA: number;
  if (opts.isBike) {
    frontClA = (0.11 + splitterNorm * 0.14) * groundEffectMult;
    rearClA = (0.06 + wingNorm * 0.12) * groundEffectMult;
  } else {
    const speedClassBonus = clamp(((opts.ratedTopSpeedMs ?? 52) - 46) / 46, 0, 1) * 0.52;
    const spoilerBonus = opts.hasSpoiler ? 0.65 : 0;
    const widebodyBonus = opts.hasWidebodyAero ? 0.38 : 0;
    const carbonKitBonus = opts.carbonAeroKit ? 0.72 : 0;
    frontClA =
      (0.2 + splitterNorm * 0.88 + aeroNorm * 0.22 + widebodyBonus * 0.45 + carbonKitBonus * 0.42 + speedClassBonus * 0.4) *
      groundEffectMult;
    rearClA =
      (0.24 + wingNorm * 1.15 + aeroNorm * 0.28 + spoilerBonus + widebodyBonus * 0.55 + carbonKitBonus * 0.58 + speedClassBonus * 0.6) *
      groundEffectMult;
  }
  const clA = frontClA + rearClA;
  const q = 0.5 * AIR_DENSITY * v * v;
  const downforceN = q * clA;
  const frontDownforceKg = (q * frontClA) / GRAVITY;
  const rearDownforceKg = (q * rearClA) / GRAVITY;
  const downforceKg = downforceN / GRAVITY;
  const aeroBalanceFrontPct = clA > 0.001 ? Math.round((frontClA / clA) * 100) : 45;
  // Induced drag rises quadratically with wing angle of attack
  const extraDragCdA = opts.isBike ? wingNorm * 0.04 : wingNorm * wingNorm * 0.14 + splitterNorm * 0.045;

  // Real tire load sensitivity (~0.88 exponent): high-speed aero plants the chassis flat on asphalt!
  const loadRatio = downforceN / (safeMass * GRAVITY);
  const normalLoadMult = clamp(1 + loadRatio * 0.9, 1.0, 2.75);
  const aeroSquatM = clamp(downforceN / (safeMass * 78 * springNorm), 0, 0.11);
  const downforceAccelMs2 = clamp(downforceN / safeMass, 0, 32);

  return {
    clA,
    frontClA,
    rearClA,
    downforceN,
    downforceKg,
    frontDownforceKg,
    rearDownforceKg,
    aeroBalanceFrontPct,
    normalLoadMult,
    aeroSquatM,
    downforceAccelMs2,
    extraDragCdA,
  };
}

/** Computes realistic vehicle mass, drag area CdA, peak torque (Nm), and theoretical top speed (m/s). */
export function computeVehiclePerformanceProfile(
  baseTopSpeedMs: number,
  tuning: VehiclePhysicsTuning = {}
): {
  massKg: number;
  cdA: number;
  drivetrainEff: number;
  peakTorqueNm: number;
  peakWhp: number;
  redlineRpm: number;
  finalDrive: number;
  aeroGripBonus: number;
  ratedTopSpeedMs: number;
  isEv: boolean;
} {
  const safeBaseTopSpeedMs =
    typeof baseTopSpeedMs === 'number' && Number.isFinite(baseTopSpeedMs) && baseTopSpeedMs > 0
      ? baseTopSpeedMs
      : 46;
  const engineStage = tuning.engineStage ?? 1;
  const turboStage = tuning.turboStage ?? 1;
  const ecuStage = tuning.ecuStage ?? 0;
  const coolingStage = clamp(tuning.coolingStage ?? 0, 0, 3);
  const clutchStage = clamp(tuning.clutchStage ?? 0, 0, 3);
  const weightStage = tuning.weightStage ?? 0;
  const isBike = Boolean(tuning.isBike);
  const swapSpec = getEngineSwapSpec(tuning.engineSwap);
  const isEv = !isBike && Boolean(tuning.isEv || tuning.isElectric || swapSpec.isEv);
  const drivetrain: DrivetrainType = isBike ? 'rwd' : tuning.drivetrain ?? (isEv ? 'awd' : 'rwd');
  const dyno = { ...DEFAULT_DYNO_TUNE, ...(tuning.dynoTune ?? {}) };

  const finalDrive = clamp(dyno.finalDriveRatio || 3.65, 2.9, 4.6);
  const aeroDownforce = clamp(dyno.aeroDownforce ?? 35, 0, 100);
  const revLimitOffset = clamp(dyno.revLimitOffset ?? 0, -400, 1200);
  const boostPsiTarget = clamp(dyno.boostPsiTarget ?? 16, 8, 34);
  const forgedBonusRpm = !isEv && tuning.forgedInternals ? 600 : 0;
  const camStage = !isEv ? clamp(tuning.camStage ?? 0, 0, 3) : 0;
  const exhaustBonus = !isEv && tuning.exhaustTune === 'antilag' ? 0.06 : !isEv && tuning.exhaustTune === 'straight' ? 0.035 : 0;

  const evRotorBonusRpm = isEv && tuning.evCarbonRotor ? 3000 : 0;
  const redlineRpm = isEv
    ? Math.max(14500, Math.max(15000, swapSpec.redlineRpm) + revLimitOffset + evRotorBonusRpm)
    : Math.max(
        isBike ? 11500 : 5400,
        Math.max(swapSpec.redlineRpm, (isBike ? 12200 : 7200) + Math.min(4, engineStage) * 380) +
          revLimitOffset +
          forgedBonusRpm +
          camStage * 220
      );

  const baseMass =
    typeof tuning.baseMassKg === 'number' && Number.isFinite(tuning.baseMassKg) && tuning.baseMassKg >= 90
      ? tuning.baseMassKg
      : isBike
      ? 195
      : isEv
      ? 1920
      : 1480;
  const exhaustWeightCut = !isEv && tuning.titaniumExhaust ? 16 : 0;
  const carbonWeightCut = tuning.carbonAeroKit ? 22 : 0;
  const evSolidStateWeightCut = isEv && tuning.evSolidStateBattery ? 140 : 0;
  const massKg = Math.max(
    95,
    Math.round(
      baseMass * (1 - weightStage * 0.068) * (drivetrain === 'awd' ? 1.03 : 1) -
        exhaustWeightCut -
        carbonWeightCut -
        evSolidStateWeightCut
    )
  );

  // Aerodynamic drag area (Cd * A) scales realistically with independent front splitter & rear GT wing angle!
  const baseCdA = isBike ? 0.33 : isEv ? 0.52 : 0.62;
  const wingDragFrac = clamp(
    (tuning.dynoTune?.rearWingDeg ?? (aeroDownforce / 100) * 14) / 18,
    0,
    1
  );
  const splitterDragFrac = clamp(
    (tuning.dynoTune?.frontSplitterPct ?? aeroDownforce) / 100,
    0,
    1
  );
  const cdA = baseCdA * (0.88 + (aeroDownforce / 100) * 0.14 + wingDragFrac * wingDragFrac * 0.16 + splitterDragFrac * 0.05);
  const aeroGripBonus =
    ((aeroDownforce / 100) * 0.18 + wingDragFrac * 0.14 + splitterDragFrac * 0.1 + (tuning.carbonAeroKit ? 0.12 : 0)) *
    (isBike ? 0.55 : 1.0);
  const drivetrainEff = clamp(
    (isBike
      ? 0.93 + clutchStage * 0.01
      : isEv
      ? (drivetrain === 'awd' ? 0.94 : 0.95) + (tuning.evTwoSpeedGearbox ? 0.02 : 0)
      : (drivetrain === 'awd' ? 0.85 : drivetrain === 'fwd' ? 0.9 : 0.88) + clutchStage * 0.015) +
      (tuning.carbonDriveshaft ? 0.038 : 0),
    0.82,
    0.985
  );

  // Fuel Octane + Bolt-On Performance Parts (ICE) & 800V-900V EV Hardware Upgrades
  const fuelOctane = dyno.fuelOctane ?? '95';
  const octaneGain = isEv
    ? 0
    : fuelOctane === 'race_102'
    ? 0.11
    : fuelOctane === 'e85'
    ? 0.07
    : fuelOctane === 'e20'
    ? -0.04
    : 0;
  const throttleGain =
    dyno.throttleMap === 'race' ? 0.035 : dyno.throttleMap === 'eco' ? -0.1 : dyno.throttleMap === 'normal' ? -0.04 : 0;
  const fuelSysStage = !isEv ? clamp(tuning.fuelSystemStage ?? 0, 0, 3) : 0;
  const intercoolerGain = !isEv && tuning.bigIntercooler ? 0.055 : 0;
  const tiExhaustGain = !isEv && tuning.titaniumExhaust ? 0.04 : 0;
  const evInverterAmps = isEv ? clamp(dyno.evInverterAmps ?? 1400, 800, 2200) : 1400;
  const evAmpsGain = isEv ? ((evInverterAmps - 1400) / 800) * 0.12 : 0;
  const boostGain = isEv
    ? (boostPsiTarget - 16) * 0.006 + evAmpsGain
    : Math.max(-0.04, (boostPsiTarget - 14) * 0.0085) * (turboStage > 0 ? 1 : 0.35);

  // Ignition timing advance & WOT target AFR power calibration
  const ignitionTimingDeg = isEv ? 0 : clamp(dyno.ignitionTimingDeg ?? 0, -6, 10);
  const timingGain = isEv ? 0 : ignitionTimingDeg * 0.0075;
  const targetAfr = isEv ? 0 : clamp(dyno.targetAfr ?? 12.2, 11.2, 13.8);
  // Leaner WOT AFR near 12.8-13.2 makes slightly more peak power than overly rich 11.2 (which cools & protects from knock)
  const afrGain = isEv
    ? 0
    : clamp((targetAfr - 12.2) * 0.016 - Math.max(0, targetAfr - 13.2) * 0.035, -0.04, 0.025);
  const antiLagLevel = isEv ? 0 : clamp(dyno.antiLagLevel ?? 35, 0, 100);
  const antiLagGain = !isEv && turboStage > 0 ? (antiLagLevel / 100) * 0.022 : 0;

  // EV-specific 800V/900V hardware power gains
  const evHardwareGain = isEv
    ? (tuning.evSolidStateBattery ? 0.1 : 0) +
      (tuning.evCarbonRotor ? 0.085 : 0) +
      (tuning.evTwoSpeedGearbox ? 0.065 : 0) +
      (tuning.evTorqueVectoring ? 0.055 : 0) +
      (tuning.evActiveThermalLoop ? 0.05 : 0)
    : 0;

  // Compute wheel horsepower strictly from engine output & drivetrain efficiency
  // (never coupled to aero drag or vehicle mass so weight reduction & low-drag setups never reduce WHP).
  // Use real-world additive gains + hypercar thermodynamic headroom curve so maxed hypercars reach
  // realistic ~2,200–3,200 WHP instead of compounding exponentially to 15,000+ HP.
  const stockBaseWhp =
    typeof tuning.baseHorsepower === 'number' &&
    Number.isFinite(tuning.baseHorsepower) &&
    tuning.baseHorsepower > 0
      ? Math.max(10, tuning.baseHorsepower * 0.88)
      : isBike
      ? Math.max(45, 130 * Math.pow(safeBaseTopSpeedMs / 46, 1.5))
      : Math.max(165, 218 * Math.pow(safeBaseTopSpeedMs / 46, 1.85));

  const swapBaseWhp = swapSpec.id !== 'stock' && swapSpec.baseCrankHp > 0 ? swapSpec.baseCrankHp * 0.88 : 0;
  // Engine swap replaces the block when stronger than stock; if installed on an already stronger hypercar,
  // provides a modest motorsport build headroom bonus so upgrades never regress or multiply by 1.8x on a W16.
  const effectiveBaseWhp = swapBaseWhp > stockBaseWhp ? swapBaseWhp : stockBaseWhp;
  const swapHeadroomGain =
    swapSpec.id !== 'stock' && swapBaseWhp <= stockBaseWhp
      ? Math.max(0.04, (swapSpec.powerMult - 1) * 0.16)
      : 0;

  const stageGain =
    engineStage * 0.08 +
    turboStage * 0.085 +
    ecuStage * 0.06 +
    coolingStage * 0.02 +
    clutchStage * 0.015;
  const hardwareGain =
    (tuning.forgedInternals ? 0.1 : 0) +
    camStage * 0.035 +
    exhaustBonus +
    fuelSysStage * 0.03 +
    intercoolerGain +
    tiExhaustGain +
    antiLagGain +
    evHardwareGain +
    swapHeadroomGain;
  const dynoTuneGain = boostGain + octaneGain + throttleGain + timingGain + afrGain;
  const rawAdditiveGain = stageGain + hardwareGain + dynoTuneGain;

  // High-output factory hypercar engines already run near peak thermal efficiency; scale extreme gains smoothly.
  const headroomScale = effectiveBaseWhp > 600 ? 1 / (1 + (effectiveBaseWhp - 600) / 1400) : 1.0;
  const powerMult = clamp(1 + rawAdditiveGain * headroomScale, 0.72, 3.25);

  // Taller final drive (lower number) & taller 6th gear increase Vmax; shorter gearing boosts acceleration
  const gear6Ratio = isEv
    ? 1.0
    : clamp(dyno.gearRatios && dyno.gearRatios.length === 6 ? dyno.gearRatios[5] ?? 0.78 : 0.78, 0.48, 1.35);
  const gearTopSpeedFactor = clamp(
    (3.65 / finalDrive) * (isEv ? 1.0 : clamp(Math.pow(0.78 / gear6Ratio, 0.42), 0.82, 1.22)),
    0.8,
    1.25
  );
  const dynoSpeedBoostFactor = clamp(
    1 +
      boostGain * 0.45 +
      octaneGain * 0.42 +
      throttleGain * 0.45 +
      timingGain * 0.42 +
      afrGain * 0.35 +
      exhaustBonus * 0.4 +
      clamp(revLimitOffset / 1000, -0.4, 1.2) * 0.045,
    0.85,
    1.26
  );
  const aeroDragSpeedFactor = clamp(1.04 - wingDragFrac * 0.065 - (aeroDownforce / 100) * 0.035, 0.92, 1.05);
  const evHardwareSpeedBonus = isEv
    ? (tuning.evSolidStateBattery ? 0.025 : 0) +
      (tuning.evCarbonRotor ? 0.042 : 0) +
      (tuning.evTwoSpeedGearbox ? 0.048 : 0) +
      (tuning.evTorqueVectoring ? 0.015 : 0) +
      (tuning.evActiveThermalLoop ? 0.018 : 0)
    : 0;
  const hardwareSpeedMult =
    1 +
    engineStage * 0.028 +
    turboStage * 0.032 +
    ecuStage * 0.022 +
    coolingStage * 0.01 +
    clutchStage * 0.008 +
    weightStage * 0.009 +
    (tuning.forgedInternals ? 0.025 : 0) +
    (tuning.titaniumExhaust ? 0.016 : 0) +
    (tuning.bigIntercooler ? 0.018 : 0) +
    (tuning.carbonDriveshaft ? 0.014 : 0) +
    (tuning.sequentialGearbox ? 0.012 : 0) +
    (tuning.carbonAeroKit ? 0.01 : 0) +
    fuelSysStage * 0.014 +
    camStage * 0.014 +
    evHardwareSpeedBonus;
  const ratedTopSpeedMs = clamp(
    (safeBaseTopSpeedMs + swapSpec.topSpeedBonus * 0.45) *
      hardwareSpeedMult *
      dynoSpeedBoostFactor *
      gearTopSpeedFactor *
      aeroDragSpeedFactor,
    24,
    148
  );

  const baseDrivetrainEff = isBike ? 0.93 : isEv ? 0.94 : 0.88;
  const peakWhp = Math.round(Math.max(10, effectiveBaseWhp * powerMult * (drivetrainEff / baseDrivetrainEff)));
  const peakRpmForHp = isEv ? redlineRpm * 0.62 : redlineRpm * 0.82;
  const peakOmega = (peakRpmForHp * 2 * Math.PI) / 60;
  const peakTorqueNm = Math.round(
    Math.max(swapSpec.baseTorqueNm * Math.min(2.2, powerMult) * 0.68, (peakWhp * 745.7) / Math.max(120, peakOmega * drivetrainEff))
  );

  return {
    massKg: Number.isFinite(massKg) ? massKg : 1500,
    cdA: Number.isFinite(cdA) ? cdA : 0.6,
    drivetrainEff: Number.isFinite(drivetrainEff) ? drivetrainEff : 0.9,
    peakTorqueNm: Number.isFinite(peakTorqueNm) ? peakTorqueNm : 420,
    peakWhp: Number.isFinite(peakWhp) ? peakWhp : 280,
    redlineRpm: Number.isFinite(redlineRpm) ? redlineRpm : 7500,
    finalDrive,
    aeroGripBonus: Number.isFinite(aeroGripBonus) ? aeroGripBonus : 0.08,
    ratedTopSpeedMs: Number.isFinite(ratedTopSpeedMs) ? ratedTopSpeedMs : 46,
    isEv,
  };
}

export function weatherToRoadGrip(weather: string): number {
  if (weather === 'snow' || weather === 'hail') return 0.48;
  if (weather === 'thunderstorm') return 0.58;
  if (weather === 'rain') return 0.72;
  if (weather === 'fog') return 0.92;
  return 1.0;
}

export function createVehiclePhysicsState(
  x = -4.2,
  z = 28,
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
    wheelSpinSpeedMs: 0,
    shiftTimerSec: 0,
    isDrifting: false,
    isRevving: false,
    isBurnout: false,
    engineOn: true,
    transmissionMode: 'auto',
    gear: 1,
    rpm: IDLE_RPM,
    redlineRpm: 7500,
    launchBoost: 0,
    nosCharge: clamp(initialNosCharge, 0, 100),
    nosActive: false,
    evBoostActive: false,
    evPowerKw: 0,
    boostPsi: 0,
    coolantTempC: 86,
    isOverheating: false,
    tireTempC: 48,
    tireWearPct: 100,
    wheelSlipRatio: 0,
    fuelBurnDelta: 0,
    pitchRad: 0,
    rollRad: 0,
    pitchVel: 0,
    rollVel: 0,
    slipAngleDeg: 0,
    isBackfiring: false,
    aeroBalanceFrontPct: 45,
    airbrakeActive: false,
    rolloverAngleRad: 0,
    rolloverAngularVel: 0,
    isFlipped: false,
    rolloverDamage: 0,
    latG: 0,
    longG: 0,
    brakeTempC: 65,
    brakeFadePct: 0,
    absActive: false,
    tcsActive: false,
    hydroplaning: false,
  };
}

/**
 * Computes Static Stability Factor (SSF) & dynamic lateral-G rollover threshold for 4-wheel vehicles.
 * High-CoG SUVs/pickups/lifted trucks roll much earlier than low-slung supercars;
 * aerodynamic downforce, lowered ride height, and stiffer sway bars actively suppress rollover.
 */
export function computeRolloverThresholdG(
  tuning: VehiclePhysicsTuning,
  downforceN: number,
  massKg: number
): number {
  const style = (tuning.bodyStyle ?? '').toLowerCase();
  let baseCogM = 0.52;
  let halfTrackM = 0.9;
  if (style === 'supercar') {
    baseCogM = 0.37;
    halfTrackM = 1.0;
  } else if (style === 'coupe') {
    baseCogM = 0.46;
    halfTrackM = 0.93;
  } else if (style === 'pickup') {
    baseCogM = 0.78;
    halfTrackM = 0.92;
  } else if (style === 'suv' || style === 'ev_suv') {
    baseCogM = 0.82;
    halfTrackM = 0.93;
  } else if (style === 'van' || style === 'bus' || style === 'truck') {
    baseCogM = 0.95;
    halfTrackM = 0.98;
  }
  const rideMm = clamp(tuning.dynoTune?.rideHeightMm ?? 0, -50, 60);
  const effectiveCogM = clamp((tuning.cogHeightM ?? baseCogM) + rideMm / 1000, 0.28, 1.35);
  const ssf = halfTrackM / effectiveCogM;
  const suspensionStage = clamp(tuning.suspensionStage ?? 0, 0, 3);
  const swayNorm = clamp((tuning.dynoTune?.swayBarStiffness ?? 55) / 55, 0.55, 1.65);
  const rollStiffBoost = 1 + suspensionStage * 0.06 + (swayNorm - 1) * 0.16;
  const downforceStabilizeMult = 1 + (Math.max(0, downforceN) / (Math.max(400, massKg) * GRAVITY)) * 0.72;
  return clamp(ssf * rollStiffBoost * downforceStabilizeMult, 0.92, 4.2);
}

/** Instantly rights a rolled/inverted vehicle back onto all four wheels safely. */
export function recoverFlippedVehicle(state: VehiclePhysicsState): VehiclePhysicsState {
  return {
    ...state,
    vx: 0,
    vz: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    speed: 0,
    yawRate: 0,
    wheelSpinSpeedMs: 0,
    rollRad: 0,
    rollVel: 0,
    pitchRad: 0,
    pitchVel: 0,
    rolloverAngleRad: 0,
    rolloverAngularVel: 0,
    isFlipped: false,
    rolloverDamage: 0,
    latG: 0,
    longG: 0,
    isDrifting: false,
    isBurnout: false,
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

export function setManualGear(state: VehiclePhysicsState, targetGear: VehicleGear): VehiclePhysicsState {
  return {
    ...state,
    transmissionMode: 'manual',
    gear: targetGear,
  };
}

/**
 * Physically grounded 2D planar vehicle dynamics:
 * - True aerodynamic drag (0.5 * rho * CdA * v^2) + rolling resistance (Crr * m * g) + drivetrain efficiency
 * - Calibrated torque-to-wheel tractive force so vehicles smoothly reach their real rated Top Speed
 * - Strict EV vs ICE separation (EV has NO NOS / exhaust flames, has Regen Braking & Overboost kW)
 * - Radiator coolant thermodynamics (crashes/hard driving overheat engine -> limp mode & hood steam)
 * - Real line-lock Burnout + Tire temperature & wear grip model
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
  const clampedDt = clamp(dtRaw, 0, 0.05);
  if (clampedDt <= 0) return state;

  const FIXED_MAX_DT = 1 / 60;
  const subSteps = clampedDt > 0.017 ? Math.min(4, Math.max(1, Math.ceil(clampedDt / FIXED_MAX_DT - 1e-6))) : 1;
  const subDt = clampedDt / subSteps;

  let cur = state;
  let totalFuelBurn = 0;
  let totalOverheatDmg = 0;
  let totalRolloverDmg = 0;
  for (let i = 0; i < subSteps; i++) {
    cur = stepVehiclePhysicsSubstep(cur, subDt, input, maxTopSpeed, isPlayerDriving, bounds, tuning);
    totalFuelBurn += cur.fuelBurnDelta;
    totalOverheatDmg += cur.overheatDamage ?? 0;
    totalRolloverDmg += cur.rolloverDamage ?? 0;
  }

  return subSteps > 1
    ? {
        ...cur,
        fuelBurnDelta: totalFuelBurn,
        overheatDamage: totalOverheatDmg,
        rolloverDamage: totalRolloverDmg,
      }
    : cur;
}

function stepVehiclePhysicsSubstep(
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

  const turboStage = tuning.turboStage ?? 1;
  const coolingStage = clamp(tuning.coolingStage ?? 0, 0, 3);
  const clutchStage = clamp(tuning.clutchStage ?? 0, 0, 3);
  const brakesStage = tuning.brakesStage ?? 0;
  const suspensionStage = tuning.suspensionStage ?? 0;
  const diffType = tuning.diffType ?? 'open';
  const tireCompound = tuning.tireCompound ?? 'street';
  const dyno = { ...DEFAULT_DYNO_TUNE, ...(tuning.dynoTune ?? {}) };

  const profile = computeVehiclePerformanceProfile(maxTopSpeed, tuning);
  const isEvPowertrain = profile.isEv;
  const drivetrain: DrivetrainType = tuning.drivetrain ?? (isEvPowertrain ? 'awd' : 'rwd');
  const redlineRpm = profile.redlineRpm;
  const vehicleHealth = tuning.vehicleHealth ?? 100;
  const radiatorHealth = tuning.radiatorHealth ?? Math.min(100, vehicleHealth + 10);
  const hasFuel = tuning.hasFuel ?? true;

  // Tire compound + temperature + wear + terrain surface grip multiplier
  const surfaceGripMult = clamp(tuning.surfaceGripMult ?? 1.0, 0.25, 1.05);
  const surfaceRollingDrag = clamp(tuning.surfaceRollingDrag ?? 0.013, 0.01, 0.6);
  const alignmentPull = clamp(tuning.alignmentPull ?? 0, -0.35, 0.35);
  const baseRoadGrip = clamp((tuning.roadGrip ?? 1.0) * surfaceGripMult, 0.24, 1.05);
  const compoundMult =
    tireCompound === 'semi_slick'
      ? baseRoadGrip < 0.78
        ? 0.86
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

  // Optimal tire grip window: 70..105°C (+8% warm grip); overheated >120°C or bald <25% drops grip!
  const tirePsi = clamp(dyno.tirePsi ?? 32, 18, 44);
  // Lower tire PSI (22-30) boosts launch/corner bite; baseline 32 PSI = 1.000x grip; high PSI (>34) lowers rolling drag
  const psiGripMult = tirePsi < 32 ? 1 + (32 - tirePsi) * 0.007 : 1 - (tirePsi - 32) * 0.0055;
  const psiDragMult = clamp(1.12 - (tirePsi - 18) * 0.0085, 0.84, 1.14);

  const tempGripFactor =
    state.tireTempC < 50
      ? 0.92 + (state.tireTempC / 50) * 0.08
      : state.tireTempC <= 108
      ? 1.0 + Math.sin(((state.tireTempC - 50) / 58) * Math.PI) * 0.08
      : Math.max(0.68, 1.0 - (state.tireTempC - 108) * 0.0085);
  const wearGripFactor = state.tireWearPct < 25 ? 0.72 + (state.tireWearPct / 25) * 0.28 : 1.0;

  const fwdX = Math.sin(Number.isFinite(state.heading) ? state.heading : 0);
  const fwdZ = Math.cos(Number.isFinite(state.heading) ? state.heading : 0);
  const rightX = Math.cos(Number.isFinite(state.heading) ? state.heading : 0);
  const rightZ = -Math.sin(Number.isFinite(state.heading) ? state.heading : 0);

  const safeVx = Number.isFinite(state.vx) ? state.vx : 0;
  const safeVz = Number.isFinite(state.vz) ? state.vz : 0;
  let forwardSpeed = safeVx * fwdX + safeVz * fwdZ;
  let lateralSpeed = safeVx * rightX + safeVz * rightZ;

  // Wet-road hydroplaning (>133 km/h on wet asphalt with worn/slick/drift tires; Rain tires prevent it!)
  const hydroplaning =
    baseRoadGrip < 0.78 &&
    Math.abs(forwardSpeed) > 37 &&
    tireCompound !== 'rain' &&
    (tireCompound === 'semi_slick' || tireCompound === 'drift' || state.tireWearPct < 45);
  const hydroGripMult = hydroplaning ? 0.58 : 1.0;
  const roadGrip = clamp(
    baseRoadGrip * compoundMult * tempGripFactor * wearGripFactor * psiGripMult * hydroGripMult,
    0.2,
    1.42
  );
  let gear = state.gear;
  let rpm = Number.isFinite(state.rpm) ? state.rpm : isEvPowertrain ? 0 : IDLE_RPM;
  let launchBoost = Number.isFinite(state.launchBoost) ? state.launchBoost : 0;
  let wheelSpinSpeedMs = Number.isFinite(state.wheelSpinSpeedMs) ? state.wheelSpinSpeedMs : 0;
  let shiftTimerSec = Math.max(0, (state.shiftTimerSec ?? 0) - dt);
  let isRevving = false;
  let isBurnout = false;
  let wheelSlipRatio = 0;
  const wasFlipped = Boolean(state.isFlipped);

  const engineRunning = state.engineOn && hasFuel && vehicleHealth > 0 && !tuning.hydrolocked && !wasFlipped;

  // Strict EV vs ICE separation: EVs NEVER use NOS; they use thermal EV Overboost instead!
  const canUseNos = !isEvPowertrain && Boolean(tuning.hasNosKit ?? false) && state.nosCharge > 0;
  const nosActive = isPlayerDriving && engineRunning && input.nos && canUseNos && input.throttle >= 0;
  const nosCharge = isEvPowertrain
    ? 0
    : nosActive
    ? Math.max(0, state.nosCharge - dt * 15.5)
    : state.nosCharge;

  const evOverboostThermalCap = tuning.evActiveThermalLoop ? 119 : 112;
  const evBoostActive =
    isPlayerDriving &&
    engineRunning &&
    isEvPowertrain &&
    input.nos &&
    input.throttle > 0.05 &&
    state.coolantTempC < evOverboostThermalCap;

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
    const coolDownTemp = lerp(state.coolantTempC, engineRunning ? 85 : 38, dt * 0.45);
    const coolTireTemp = lerp(state.tireTempC, 36, dt * 0.35);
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
      wheelSpinSpeedMs: lerp(wheelSpinSpeedMs, 0, dt * 8),
      shiftTimerSec: 0,
      isDrifting: false,
      isRevving: false,
      isBurnout: false,
      rpm: lerp(rpm, engineRunning ? (isEvPowertrain ? 0 : IDLE_RPM) : 0, dt * 6),
      redlineRpm,
      launchBoost: 0,
      nosCharge,
      nosActive: false,
      evBoostActive: false,
      evPowerKw: 0,
      boostPsi: 0,
      coolantTempC: coolDownTemp,
      isOverheating: coolDownTemp >= 108,
      tireTempC: coolTireTemp,
      wheelSlipRatio: 0,
      fuelBurnDelta: 0,
      pitchRad: lerp(state.pitchRad, 0, dt * 7),
      rollRad: lerp(state.rollRad, 0, dt * 7),
      slipAngleDeg: 0,
      isBackfiring: false,
    };
  }

  const absFwdBefore = Math.abs(forwardSpeed);
  const topSpeedBoostMult = nosActive ? 1.18 : evBoostActive ? 1.1 : 1.0;
  const limpMult = state.coolantTempC >= 108 ? 0.68 : 1.0;
  const maxFwd = clamp(profile.ratedTopSpeedMs * topSpeedBoostMult * limpMult, 28, 225);
  const maxRev = -20;
  const prevForward = forwardSpeed;

  const customRatios = dyno.gearRatios;
  const getGearRatio = (g: 1 | 2 | 3 | 4 | 5 | 6) =>
    customRatios && customRatios.length === 6
      ? clamp(customRatios[g - 1] ?? GEAR_RATIOS[g], 0.45, 4.5)
      : GEAR_RATIOS[g];

  // Auto Transmission Shifting with Throttle Sensitivity, Kickdown & Hysteresis
  // EVs are single-speed direct-drive (never stay trapped in Neutral when pressing gas/reverse!)
  const prevGear = gear;
  let shiftKickPulse = Math.max(0, (state.shiftKickPulse ?? 0) - dt * 6.5);
  let shiftPhase: 'none' | 'cut' | 'engage' = shiftTimerSec > 0 ? 'cut' : shiftKickPulse > 0.15 ? 'engage' : 'none';
  if (isEvPowertrain) {
    if (gear === 0) {
      if (input.throttle < -0.04 && forwardSpeed <= 0.65) gear = -1;
      else if (input.throttle > 0.04 && forwardSpeed >= -0.65) gear = 1;
      else if (absFwdBefore < 0.25) gear = 1;
    } else {
      if (input.throttle < -0.04 && forwardSpeed <= 0.65) gear = -1;
      else if (input.throttle > 0.04 && forwardSpeed >= -0.65) gear = 1;
      else if (absFwdBefore < 0.2 && gear === -1 && input.throttle >= -0.02) gear = 1;
    }
  } else if (state.transmissionMode === 'auto') {
    if (gear === 0) {
      // Stay in Neutral while player explicitly engaged N to rev engine!
    } else if (input.throttle < -0.05 && forwardSpeed <= 0.65) {
      gear = -1;
    } else if (input.throttle > 0.05 && forwardSpeed >= -0.65 && gear < 0) {
      gear = 1;
    } else if (gear >= 1 && forwardSpeed > 1) {
      const upshiftThresholds = [0, 0.21, 0.35, 0.51, 0.67, 0.83, 9.9];
      const downshiftThresholds = [0, -1, 0.14, 0.27, 0.42, 0.58, 0.72];
      const speedNorm = forwardSpeed / Math.max(25, maxFwd);
      const curG = clamp(gear, 1, 6) as 1 | 2 | 3 | 4 | 5 | 6;
      const gTop = Math.max(14, (maxFwd * 0.88) / getGearRatio(curG));
      const rpmNorm = (rpm - IDLE_RPM) / Math.max(1000, redlineRpm - IDLE_RPM);
      // Throttle-sensitive shift point: light cruise shifts calmly ~58%, full WOT pulls to ~92% redline!
      const throttleMagAuto = Math.max(0, input.throttle);
      const targetShiftRpmNorm = throttleMagAuto > 0.82 ? 0.92 : throttleMagAuto > 0.45 ? 0.78 : 0.58;
      // Auto Kickdown: slamming full gas at low-mid RPM drops 1 gear for instant surge!
      const canKickdown =
        curG > 1 &&
        throttleMagAuto > 0.86 &&
        rpmNorm < 0.56 &&
        forwardSpeed < Math.max(14, (maxFwd * 0.88) / getGearRatio((curG - 1) as 1 | 2 | 3 | 4 | 5 | 6)) * 0.84;
      if (canKickdown) {
        gear = (curG - 1) as VehicleGear;
      } else if (
        curG < 6 &&
        ((throttleMagAuto < 0.45 && rpmNorm > targetShiftRpmNorm && forwardSpeed > gTop * 0.54) ||
          (throttleMagAuto >= 0.45 && speedNorm > upshiftThresholds[curG] && rpmNorm > targetShiftRpmNorm * 0.82) ||
          (rpmNorm > 0.93 && forwardSpeed > gTop * 0.86))
      ) {
        gear = (curG + 1) as VehicleGear;
      } else if (curG > 1 && speedNorm < downshiftThresholds[curG] && rpmNorm < 0.46) {
        gear = (curG - 1) as VehicleGear;
      }
    } else if (absFwdBefore < 0.2 && input.throttle >= -0.02 && gear === -1) {
      gear = 1;
    }
  }
  const revMatchPct = clamp(dyno.revMatchPct ?? 60, 0, 100);
  const antiLagShiftHold = !isEvPowertrain ? clamp((dyno.antiLagLevel ?? 35) / 100, 0, 1) : 0;
  let shiftBackfirePulse = false;
  if (!isEvPowertrain && gear > prevGear && prevGear >= 1 && gear >= 2) {
    // Tactile Forza/GT3 clutch-cut duration: crisp palpable dip without bogging acceleration!
    shiftTimerSec = tuning.sequentialGearbox
      ? 0.048
      : Math.max(0.055, (0.098 - clutchStage * 0.016) * (1 - revMatchPct * 0.002));
    shiftKickPulse = 1.0;
    shiftPhase = 'cut';
    if (rpm > redlineRpm * 0.72) shiftBackfirePulse = true;
  } else if (!isEvPowertrain && gear >= 1 && gear < prevGear && prevGear >= 2 && forwardSpeed > 8) {
    // Crisp rev-match RPM blip on downshift + subtle pop!
    rpm = Math.min(redlineRpm * 0.96, rpm + 1350 * (0.65 + revMatchPct * 0.0035));
    shiftKickPulse = 0.75;
    shiftPhase = 'engage';
    shiftBackfirePulse = true;
  }
  // Real palpable power cut during clutch disengagement followed by crisp engagement surge!
  const shiftPowerCut =
    shiftTimerSec > 0
      ? tuning.sequentialGearbox
        ? 0.56
        : Math.min(0.76, 0.42 + clutchStage * 0.08 + antiLagShiftHold * 0.12)
      : shiftKickPulse > 0.42
      ? 1.14 // brief surge as clutch re-engages!
      : 1.0;

  const activeGearRatio = isEvPowertrain ? 1.0 : getGearRatio(clamp(gear, 1, 6) as 1 | 2 | 3 | 4 | 5 | 6);
  const activeGearTopSpeed = isEvPowertrain
    ? maxFwd
    : gear === 6
    ? maxFwd
    : Math.max(14, (maxFwd * 0.88) / activeGearRatio);

  // Line-Lock Burnout / 2-Step Launch Control & Neutral Free-Revving:
  const isLaunchHold = engineRunning && input.brake && input.throttle > 0.12 && absFwdBefore < 4.5;
  const isNeutralRev = engineRunning && !isEvPowertrain && gear === 0 && input.throttle > 0.06;
  const customLaunchRpm = clamp(
    tuning.dynoTune?.launchRpm !== undefined ? tuning.dynoTune.launchRpm : Math.max(4600, redlineRpm * 0.68),
    3000,
    redlineRpm * 0.94
  );
  if (isLaunchHold || isNeutralRev) {
    isRevving = true;
    isBurnout = isLaunchHold && gear !== 0;
    const launchCap = isLaunchHold ? (isEvPowertrain ? redlineRpm * 0.75 : customLaunchRpm) : redlineRpm * 0.97;
    const revTarget =
      (isEvPowertrain ? 1600 : IDLE_RPM) + input.throttle * (launchCap - (isEvPowertrain ? 1600 : IDLE_RPM));
    const bounce = !isEvPowertrain && rpm >= launchCap - 200 ? Math.sin(performance.now() * 0.085) * 260 : 0;
    rpm = lerp(rpm, revTarget + bounce, dt * 15);
    if (isLaunchHold) {
      launchBoost = clamp((rpm - IDLE_RPM) / Math.max(1000, launchCap - IDLE_RPM), 0, 1);
      const targetBurnoutSpinMs = clamp(input.throttle * activeGearTopSpeed * 0.94, 8, activeGearTopSpeed * 0.96);
      wheelSpinSpeedMs = lerp(wheelSpinSpeedMs, targetBurnoutSpinMs, dt * 11);
      wheelSlipRatio = clamp(input.throttle * (drivetrain === 'awd' ? 0.78 : 0.96), 0.35, 1.0);
      forwardSpeed = lerp(forwardSpeed, 0, dt * 13);
    } else {
      // Neutral free-revving lets car coast smoothly while engine revs freely!
      wheelSpinSpeedMs = lerp(wheelSpinSpeedMs, 0, dt * 12);
    }
  }

  const handbrakeDrift = !wasFlipped && !isLaunchHold && input.brake && Math.abs(input.steer) > 0.18 && forwardSpeed > 8;

  // Compute live quadratic aerodynamic downforce BEFORE braking, traction & cornering so every tire force benefits!
  const springNormPre = clamp((dyno.springStiffness ?? 55) / 55, 0.55, 1.65);
  const aeroState = computeAerodynamicDownforce(
    Math.max(0, forwardSpeed),
    profile.massKg,
    dyno.aeroDownforce ?? 35,
    {
      isBike: Boolean(tuning.isBike),
      hasSpoiler: Boolean(tuning.hasSpoiler),
      hasWidebodyAero: Boolean(tuning.hasWidebodyAero),
      carbonAeroKit: Boolean(tuning.carbonAeroKit),
      frontSplitterPct: tuning.dynoTune?.frontSplitterPct,
      rearWingDeg: tuning.dynoTune?.rearWingDeg,
      rideHeightMm: dyno.rideHeightMm,
      ratedTopSpeedMs: profile.ratedTopSpeedMs,
      springNorm: springNormPre,
    }
  );
  const hasAeroWing = Boolean(
    tuning.hasSpoiler || tuning.carbonAeroKit || (tuning.dynoTune?.rearWingDeg ?? 8) >= 6
  );
  const isFootBraking =
    !wasFlipped &&
    !isLaunchHold &&
    !handbrakeDrift &&
    ((input.brake && input.throttle >= -0.02 && Math.abs(forwardSpeed) > 0.5) ||
      (input.throttle < -0.04 && forwardSpeed > 0.5));
  const airbrakeActive = !Boolean(tuning.isBike) && !wasFlipped && hasAeroWing && isFootBraking && forwardSpeed > 33;
  const wingNormAirbrake = clamp((dyno.rearWingDeg ?? 8) / 18, 0.25, 1);
  const airbrakeCdA = airbrakeActive ? 0.55 + wingNormAirbrake * 0.72 + (tuning.carbonAeroKit ? 0.25 : 0) : 0;

  // Brake Rotor Thermal Model & Fade (stock rotors fade >500°C; Carbon-Ceramic Stage 3 resists fade up to 830°C!)
  const prevBrakeTempC = Number.isFinite(state.brakeTempC) ? (state.brakeTempC as number) : 65;
  const brakeHeatInput = isFootBraking ? Math.abs(forwardSpeed) * 1.55 * (1 - brakesStage * 0.11) : 0;
  const brakeCoolRate = (prevBrakeTempC - 55) * (0.045 + Math.abs(forwardSpeed) * 0.0045) * (1 + brakesStage * 0.15);
  const nextBrakeTempC = clamp(prevBrakeTempC + (brakeHeatInput - brakeCoolRate) * dt, 50, 880);
  const fadeStartTempC = 500 + brakesStage * 110;
  const brakeFadePct =
    nextBrakeTempC > fadeStartTempC
      ? clamp(((nextBrakeTempC - fadeStartTempC) / 360) * 44, 0, 44)
      : 0;
  const brakeFadeMult = 1 - brakeFadePct / 100;
  const absActive = isFootBraking && Math.abs(forwardSpeed) > 7 && (baseRoadGrip < 0.9 || Math.abs(forwardSpeed) > 26);

  // 1. Real Newton's Second Law Longitudinal Forces:
  // F_aero = 0.5 * rho * (CdA + activeAirbrakeCdA) * v^2, F_roll = Crr(surface) * m * g
  const effectiveCdA = profile.cdA + airbrakeCdA;
  const aeroForceN = 0.5 * AIR_DENSITY * effectiveCdA * forwardSpeed * Math.abs(forwardSpeed);
  const rollForceN = surfaceRollingDrag * psiDragMult * profile.massKg * GRAVITY * Math.sign(forwardSpeed || 1);
  const aeroDecel = aeroForceN / profile.massKg;
  const rollDecel = Math.abs(forwardSpeed) > 0.05 ? rollForceN / profile.massKg : 0;

  const brakeBiasPct = clamp(dyno.brakeBiasPct ?? 58, 40, 75);
  const frontBiasStoppingBonus = brakeBiasPct >= 54 ? 1 + (brakeBiasPct - 54) * 0.004 : 0.96;
  const rearBiasOversteerBoost = brakeBiasPct < 54 ? 1 + (54 - brakeBiasPct) * 0.025 : 1.0;
  const brakeBonus = (1 + brakesStage * 0.16) * frontBiasStoppingBonus * brakeFadeMult;
  const evRegenFactor = isEvPowertrain ? clamp(dyno.evRegenLevel / 100, 0, 1) : 0;
  let regenActive = false;

  const slopePitchRad = clamp(tuning.slopePitchRad ?? 0, -0.45, 0.45);
  const slopeAccel = -GRAVITY * Math.sin(slopePitchRad);

  const downforceBrakeMult = 1 + (aeroState.normalLoadMult - 1) * 0.58;
  const downforceTractionMult = 1 + (aeroState.normalLoadMult - 1) * 0.68;
  let tcsActive = false;

  if (wasFlipped) {
    // Inverted or on side: wheels are off the ground; body roof/door scrapes to a halt!
    const scrapeDrag = Math.exp(-2.4 * dt);
    forwardSpeed *= scrapeDrag;
    lateralSpeed *= scrapeDrag;
    if (Math.abs(forwardSpeed) < 0.12) forwardSpeed = 0;
    if (Math.abs(lateralSpeed) < 0.12) lateralSpeed = 0;
    wheelSpinSpeedMs = lerp(wheelSpinSpeedMs, 0, dt * 8);
  } else if (isLaunchHold) {
    // Line-lock burnout: front brakes clamp vehicle stationary while driven wheels spin and heat tires!
  } else if (handbrakeDrift) {
    forwardSpeed = Math.max(0, forwardSpeed - (6.4 * roadGrip + Math.abs(aeroDecel) - slopeAccel) * dt);
    if (engineRunning && input.throttle > 0.1 && gear >= 1) {
      forwardSpeed += input.throttle * 13.5 * roadGrip * dt;
      wheelSpinSpeedMs = Math.max(wheelSpinSpeedMs, forwardSpeed + 9.0 * input.throttle);
      wheelSlipRatio = Math.max(wheelSlipRatio, 0.72);
    } else {
      wheelSpinSpeedMs = lerp(wheelSpinSpeedMs, Math.max(0, forwardSpeed), dt * 10);
    }
  } else if (input.brake && input.throttle >= -0.02) {
    const brakeForce =
      ((11.5 + brakesStage * 2.1) * frontBiasStoppingBonus * brakeFadeMult * (0.72 + 0.28 * roadGrip) * downforceBrakeMult) +
      Math.abs(aeroDecel);
    if (isEvPowertrain && Math.abs(forwardSpeed) > 2.5) regenActive = true;
    const speedWithSlope = forwardSpeed + slopeAccel * dt;
    if (Math.abs(speedWithSlope) <= brakeForce * dt) {
      forwardSpeed = 0;
    } else {
      forwardSpeed = speedWithSlope - Math.sign(speedWithSlope) * brakeForce * dt;
    }
    wheelSpinSpeedMs = lerp(wheelSpinSpeedMs, Math.max(0, forwardSpeed), dt * 14);
  } else if (input.throttle < -0.04) {
    if (forwardSpeed > 0.5) {
      const brakeForce =
        (10.5 + brakesStage * 1.9) * brakeBonus * (0.7 + 0.3 * roadGrip) * downforceBrakeMult;
      if (isEvPowertrain && forwardSpeed > 2.5) regenActive = true;
      forwardSpeed = Math.max(0, forwardSpeed - (brakeForce + Math.abs(aeroDecel) - slopeAccel) * dt);
    } else if (engineRunning && (state.transmissionMode === 'auto' || isEvPowertrain || gear === -1)) {
      gear = -1;
      const revAccel = 14.8 * (0.7 + 0.3 * roadGrip);
      forwardSpeed = clamp(forwardSpeed + (input.throttle * revAccel + slopeAccel) * dt, maxRev, maxFwd);
    } else if (Math.abs(forwardSpeed) > 0.05 || Math.abs(slopeAccel) > 0.6) {
      forwardSpeed = clamp(forwardSpeed + slopeAccel * dt, maxRev, maxFwd);
    }
    wheelSpinSpeedMs = lerp(wheelSpinSpeedMs, Math.max(0, forwardSpeed), dt * 14);
  } else if (engineRunning && input.throttle > 0.02 && gear !== 0) {
    if (gear === -1 && state.transmissionMode === 'manual' && !isEvPowertrain) {
      const revAccel = 14.8 * (0.7 + 0.3 * roadGrip);
      forwardSpeed = clamp(forwardSpeed + (-input.throttle * revAccel + slopeAccel) * dt, maxRev, maxFwd);
      wheelSpinSpeedMs = lerp(wheelSpinSpeedMs, 0, dt * 14);
    } else if (forwardSpeed < -0.5) {
      // Braking out of reverse roll before shifting smoothly into Drive (1)
      forwardSpeed += ((11.2 + brakesStage * 1.9) * brakeBonus + slopeAccel) * dt;
      wheelSpinSpeedMs = lerp(wheelSpinSpeedMs, 0, dt * 14);
      if (forwardSpeed >= -0.65 && (isEvPowertrain || state.transmissionMode === 'auto')) {
        gear = 1;
      }
    } else {
      if (gear === -1 && (isEvPowertrain || state.transmissionMode === 'auto')) {
        gear = 1;
      }
      const ratio = activeGearRatio;
      const gearTopSpeed = activeGearTopSpeed;

      // Compute authentic wheel force from engine power / torque curve + gear multiplication.
      // Blend in aerodynamic top-end reserve only near rated Vmax so flat-road top speed matches Dyno Vmax
      // without inflating low-speed acceleration or polluting peakWhp with drag/mass.
      const torqueFactor = computeEngineTorqueFactor(rpm, redlineRpm, isEvPowertrain, turboStage);
      const rawWheelWatts = profile.peakWhp * 745.7;
      const vmaxReserveWatts =
        (0.5 * AIR_DENSITY * profile.cdA * profile.ratedTopSpeedMs * profile.ratedTopSpeedMs +
          0.013 * profile.massKg * GRAVITY) *
        profile.ratedTopSpeedMs *
        1.14;
      const highSpeedBlend = clamp(
        (forwardSpeed / Math.max(20, profile.ratedTopSpeedMs) - 0.52) / 0.42,
        0,
        1
      );
      const blendedWheelWatts = lerp(rawWheelWatts, Math.max(rawWheelWatts, vmaxReserveWatts), highSpeedBlend);
      const wheelPowerWatts =
        blendedWheelWatts * (nosActive ? 1.38 : evBoostActive ? 1.24 : 1.0) * limpMult;

      // Combine low-speed traction torque limit with true high-speed power curve P/v!
      // At low RPM / tall gear from standstill the engine genuinely lugs, while in its operating
      // powerband (higher gears at highway speed) it delivers full P/v so Vmax & taller gearing actually work!
      const effectiveSpeed = Math.max(isEvPowertrain ? 5.6 : tuning.isBike ? 5.8 : 6.8, forwardSpeed);
      const powerLimitedForceN = (wheelPowerWatts / effectiveSpeed) * clamp(torqueFactor, 0.65, 1.32);
      const gearTorqueScale = isEvPowertrain
        ? 1.95
        : clamp((ratio * profile.finalDrive) / 3.65, 0.42, 2.55);
      const gearRpmBandFrac = clamp(forwardSpeed / Math.max(14, gearTopSpeed), 0, 1);
      const lugFactor = isEvPowertrain
        ? 1.0
        : gear >= 3 && gearRpmBandFrac < 0.36
        ? clamp(0.28 + (gearRpmBandFrac / 0.36) * 0.72, 0.28, 1.0)
        : 1.0;
      const inPowerbandTopGear = !isEvPowertrain && gear >= 4 && gearRpmBandFrac >= 0.36;
      const effectiveGearForceMult = isEvPowertrain
        ? 1.75
        : inPowerbandTopGear
        ? Math.max(1.02, clamp(gearTorqueScale * 0.88, 0.85, 1.48))
        : clamp(gearTorqueScale * 0.82, 0.36, 1.48) * lugFactor;
      const tcsActiveSetting = (tuning.tcsMode ?? 'on') === 'on';
      const supercarGripBonus = tcsActiveSetting
        ? clamp((profile.peakWhp - 300) / 1100, 0, 0.28)
        : clamp((profile.peakWhp - 300) / 2200, 0, 0.08);

      const drivetrainTractionMult = drivetrain === 'awd' ? 1.24 : drivetrain === 'fwd' ? 0.94 : 1.0;
      const weightBiasPct = clamp(dyno.weightBiasPct ?? 52, 40, 62);
      const launchWeightBonus =
        drivetrain === 'fwd'
          ? 1 + (weightBiasPct - 52) * 0.006
          : drivetrain === 'rwd'
          ? 1 + (52 - weightBiasPct) * 0.008
          : 1.02;
      const tractionAssistMult = clamp(dyno.tractionAssistPct ?? 45, 0, 100) / 100;
      const tcsModeGripFactor = tcsActiveSetting ? 1.04 : (tuning.tcsMode ?? 'on') === 'sport' ? 0.95 : 0.88;
      const staticTractionCapN =
        profile.massKg *
        GRAVITY *
        ((isEvPowertrain ? 2.12 : 1.62 + supercarGripBonus) *
          roadGrip *
          drivetrainTractionMult *
          launchWeightBonus *
          downforceTractionMult *
          tcsModeGripFactor *
          (0.95 + tractionAssistMult * 0.1));
      const launchBonus = launchBoost > 0.15 && forwardSpeed < 18 ? 1 + launchBoost * 0.45 : 1;

      const demandedWheelForceN =
        powerLimitedForceN * effectiveGearForceMult * launchBonus * shiftPowerCut;

      const alreadySpinning = wheelSpinSpeedMs > Math.max(0, forwardSpeed) + 1.6 && input.throttle > 0.25;
      const spinThreshold =
        drivetrain === 'awd'
          ? (tcsActiveSetting ? 1.56 : 1.24)
          : (tcsActiveSetting ? 1.44 : 1.08);
      const torqueBreaksTraction =
        demandedWheelForceN > staticTractionCapN * spinThreshold &&
        forwardSpeed < gearTopSpeed * 0.86 &&
        input.throttle > 0.5;
      if (tcsActiveSetting && demandedWheelForceN > staticTractionCapN * 1.02 && input.throttle > 0.25) {
        tcsActive = true;
      }

      let rawTractiveN: number;
      if (alreadySpinning || torqueBreaksTraction) {
        const kineticCapN = staticTractionCapN * (drivetrain === 'awd' ? 0.92 : 0.86);
        rawTractiveN = Math.min(kineticCapN, demandedWheelForceN);
        const excessRatio = clamp(demandedWheelForceN / Math.max(1, staticTractionCapN) - 0.8, 0.16, 1.45);
        const targetSpinMs = clamp(
          Math.max(
            forwardSpeed + 5.8,
            forwardSpeed * (1 + excessRatio * 0.38),
            activeGearTopSpeed * (0.78 + input.throttle * 0.18)
          ),
          Math.max(0, forwardSpeed) + 3.0,
          gearTopSpeed * 0.98
        );
        wheelSpinSpeedMs = lerp(wheelSpinSpeedMs, targetSpinMs, dt * 8.8);
        wheelSlipRatio = Math.max(
          wheelSlipRatio,
          clamp((wheelSpinSpeedMs - Math.max(0, forwardSpeed)) / Math.max(8, activeGearTopSpeed * 0.62), 0.28, 0.98)
        );
        isBurnout = isBurnout || wheelSlipRatio >= 0.42;
      } else {
        rawTractiveN = Math.min(staticTractionCapN, demandedWheelForceN);
        wheelSpinSpeedMs = lerp(wheelSpinSpeedMs, Math.max(0, forwardSpeed), dt * 16);
      }

      let accel = (input.throttle * rawTractiveN) / profile.massKg;

      // Manual rev limiter fuel-cut bounce
      let isRevLimitingNow = false;
      if (!isEvPowertrain && state.transmissionMode === 'manual' && forwardSpeed >= gearTopSpeed * 1.01) {
        accel = -4.2;
        isRevLimitingNow = true;
      }
      if (isRevLimitingNow) {
        rpm = Math.min(redlineRpm + 90, redlineRpm - 180 + Math.sin(performance.now() * 0.09) * 240);
      }

      forwardSpeed += (accel + slopeAccel - aeroDecel - rollDecel) * dt;
      if (forwardSpeed > maxFwd) {
        forwardSpeed = lerp(forwardSpeed, maxFwd, dt * 3.0);
      }
      launchBoost = Math.max(0, launchBoost - dt * 1.6);
    }
  } else {
    // True Coasting Inertia + EV Regenerative Braking (with 1-Pedal Hold down to 0 km/h) + 3D Slope Gravity
    const onePedalHold = isEvPowertrain && dyno.onePedalEv !== false;
    const regenDecel =
      isEvPowertrain && Math.abs(forwardSpeed) > (onePedalHold ? 0.15 : 1.5)
        ? (onePedalHold ? 4.4 : 2.4) * Math.max(0.25, evRegenFactor)
        : 0;
    if (regenDecel > 0.2) regenActive = true;
    const totalResist = (Math.abs(rollDecel) + Math.abs(aeroDecel) + regenDecel) * dt;
    if (Math.abs(forwardSpeed) <= totalResist) {
      forwardSpeed = 0;
    } else {
      forwardSpeed -= Math.sign(forwardSpeed) * totalResist;
    }
    if (!onePedalHold && (Math.abs(forwardSpeed) > 0.05 || Math.abs(slopeAccel) > 0.6)) {
      forwardSpeed = clamp(forwardSpeed + slopeAccel * dt, maxRev, maxFwd);
    }
    wheelSpinSpeedMs = lerp(wheelSpinSpeedMs, Math.max(0, forwardSpeed), dt * 12);
    launchBoost = Math.max(0, launchBoost - dt * 2.2);
  }

  const isRevLimiting =
    !isEvPowertrain &&
    engineRunning &&
    state.transmissionMode === 'manual' &&
    gear >= 1 &&
    forwardSpeed >= activeGearTopSpeed * 1.0;

  // Update Realistic Engine / Motor RPM when not free-revving (driven wheels keep RPM alive during spin!)
  const drivenWheelSpeedMs = Math.max(Math.abs(forwardSpeed), wheelSpinSpeedMs);
  if (!isRevving && !isRevLimiting) {
    if (!engineRunning) {
      rpm = lerp(rpm, 0, dt * 5.5);
    } else if (isEvPowertrain) {
      const speedFrac = clamp(drivenWheelSpeedMs / Math.max(25, maxFwd), 0, 1.02);
      rpm = drivenWheelSpeedMs < 0.08 ? 0 : lerp(rpm, speedFrac * redlineRpm, dt * 14);
    } else if (gear === 0) {
      rpm = lerp(rpm, IDLE_RPM, dt * 7);
    } else if (gear === -1) {
      const revRatio = clamp(Math.abs(forwardSpeed) / Math.abs(maxRev), 0, 1);
      rpm = lerp(rpm, IDLE_RPM + revRatio * (redlineRpm * 0.62 - IDLE_RPM), dt * 11);
    } else {
      const ratio = getGearRatio(gear as 1 | 2 | 3 | 4 | 5 | 6);
      const gearTopSpeed = Math.max(14, (maxFwd * 0.88) / ratio);
      const speedRatioInGear = clamp(drivenWheelSpeedMs / gearTopSpeed, 0, 1.04);
      const wheelRpm = IDLE_RPM + speedRatioInGear * (redlineRpm - IDLE_RPM);
      const throttleBlip = input.throttle > 0.1 && Math.abs(forwardSpeed) < 3 ? input.throttle * 950 : 0;
      rpm = lerp(rpm, clamp(wheelRpm + throttleBlip, IDLE_RPM, redlineRpm + 180), dt * 18);
    }
  }

  const driftAngleKit = Boolean(tuning.driftAngleKit);
  const tcsMode = tuning.tcsMode ?? 'on';
  const tcsOversteerMult = tcsMode === 'off' ? 1.58 : tcsMode === 'sport' ? 1.24 : 0.85;
  const angleKitLockBoost = driftAngleKit ? 1.32 : 1.0;

  const absFwd = Math.abs(forwardSpeed);
  const speedNorm = clamp(absFwd / Math.max(30, maxFwd), 0, 1);
  // Real quadratic aerodynamic downforce + Front/Rear Aero Balance:
  // Front-heavy splitter sharpens high-speed turn-in; rear-heavy GT wing stabilizes rear slip!
  const highSpeedDownforceMult = aeroState.normalLoadMult * (1 + profile.aeroGripBonus * speedNorm * speedNorm * 0.55);
  const aeroBalanceBias = (aeroState.aeroBalanceFrontPct - 46) / 100; // + = front-heavy oversteer, - = rear-heavy stability
  const highSpeedAeroFactor = clamp((absFwd - 24) / 36, 0, 1);
  const aeroTurnInMult = clamp(1 + aeroBalanceBias * highSpeedAeroFactor * 0.95, 0.86, 1.2);
  const aeroRearStabilityMult = clamp(1 - aeroBalanceBias * highSpeedAeroFactor * 0.85, 0.82, 1.22);
  // Trail-braking / lift-off weight transfer loads front tires -> sharper turn-in while lightening rear
  const trailBrakeTurnBonus = isFootBraking && absFwd > 8 ? 1.15 : input.throttle <= 0.04 && absFwd > 14 ? 1.06 : 1.0;

  const effectiveSteer = wasFlipped ? 0 : clamp(input.steer + alignmentPull * clamp(absFwd / 14, 0, 1), -1, 1);
  let targetYawRate = 0;
  if (!wasFlipped && absFwd > 0.22) {
    const steerDir = forwardSpeed >= 0 ? 1 : -1;
    const lowSpeedRamp = clamp(absFwd / 9.0, 0, 1);
    const downforceTurnAuthority = clamp(1 + (aeroState.normalLoadMult - 1) * 0.42, 1.0, 1.48);
    const highSpeedDamp = handbrakeDrift
      ? 1.24 * angleKitLockBoost
      : clamp((1.06 - speedNorm * 0.56) * downforceTurnAuthority * aeroTurnInMult * trailBrakeTurnBonus, 0.46, 1.18) *
        (tcsMode === 'off' ? 1.08 : 1.0);
    // Weighted street-car turn rate that stays planted and responsive at 200+ km/h with real downforce
    const maxTurnRate = 1.72 * lowSpeedRamp * highSpeedDamp * (0.82 + 0.18 * roadGrip);
    targetYawRate = -effectiveSteer * maxTurnRate * steerDir;
  }

  const yawResponsiveness = wasFlipped
    ? 3.2
    : handbrakeDrift
    ? 5.6
    : 6.8 * (0.78 + 0.22 * roadGrip) * clamp(1 + (aeroState.normalLoadMult - 1) * 0.32, 1.0, 1.4);
  const yawRate = lerp(state.yawRate, targetYawRate, dt * yawResponsiveness);
  const nextHeading = state.heading + yawRate * dt;

  // 3. Lateral Slip & Realistic Rear Tail-Whip Oversteer Dynamics
  const newFwdX = Math.sin(nextHeading);
  const newFwdZ = Math.cos(nextHeading);
  const newRightX = Math.cos(nextHeading);
  const newRightZ = -Math.sin(nextHeading);

  const worldVx = fwdX * forwardSpeed + rightX * lateralSpeed;
  const worldVz = fwdZ * forwardSpeed + rightZ * lateralSpeed;

  const nextFwd = worldVx * newFwdX + worldVz * newFwdZ;
  let nextLat = worldVx * newRightX + worldVz * newRightZ;

  const springNorm = clamp((dyno.springStiffness ?? 55) / 55, 0.55, 1.65);
  const damperNorm = clamp((dyno.damperStiffness ?? 55) / 55, 0.55, 1.65);
  const swayNorm = clamp((dyno.swayBarStiffness ?? 55) / 55, 0.55, 1.65);
  const weightBiasPct = clamp(dyno.weightBiasPct ?? 52, 40, 62);
  const suspBonus = (1 + suspensionStage * 0.14) * (0.9 + springNorm * 0.1);
  const evAwdFrontBias = isEvPowertrain ? clamp(dyno.evAwdBiasPct ?? 38, 15, 55) : 40;
  const evRearDriftBias = isEvPowertrain && drivetrain === 'awd' && evAwdFrontBias <= 30;
  const evTvGripMult = isEvPowertrain && tuning.evTorqueVectoring ? 1.12 : 1.0;
  const diffGripMult = diffType === 'lsd' ? 1.18 : diffType === 'drift_welded' ? 0.68 : 1.04;
  const drivetrainLatMult =
    drivetrain === 'awd' ? (evRearDriftBias ? 1.05 : 1.18) : drivetrain === 'fwd' ? 1.1 : 1.04;
  const weightBalancePenalty = 1 - Math.abs(weightBiasPct - 50) * 0.008;
  const powerOversteer =
    !wasFlipped &&
    (drivetrain === 'rwd' || evRearDriftBias) &&
    input.throttle > 0.58 &&
    Math.abs(input.steer) > 0.35 &&
    absFwd > 7 &&
    (tcsMode !== 'on' || diffType === 'drift_welded' || tireCompound === 'drift' || evRearDriftBias);
  const highSpeedCornerSlip =
    powerOversteer
      ? 2.45 / tcsOversteerMult
      : absFwd > 24 && Math.abs(input.steer) > 0.72
      ? 8.4
      : 10.8;
  const baseLateralGrip = handbrakeDrift
    ? 1.6 / (rearBiasOversteerBoost * tcsOversteerMult)
    : highSpeedCornerSlip / (input.brake ? Math.min(1.35, rearBiasOversteerBoost) : 1);
  const lateralGrip =
    baseLateralGrip *
    roadGrip *
    suspBonus *
    diffGripMult *
    highSpeedDownforceMult *
    aeroRearStabilityMult *
    drivetrainLatMult *
    evTvGripMult *
    weightBalancePenalty *
    (0.94 + swayNorm * 0.06);
  nextLat *= Math.exp(-(wasFlipped ? 2.4 : lateralGrip) * dt);
  if (Math.abs(nextLat) < 0.04) nextLat = 0;

  // Tail-whip rear kickout ONLY on intentional drift, welded diff, or high-slip throttle (never normal street turns!)
  if (
    !wasFlipped &&
    (handbrakeDrift ||
      powerOversteer ||
      (diffType === 'drift_welded' && Math.abs(input.steer) > 0.35) ||
      (drivetrain === 'rwd' &&
        tcsMode !== 'on' &&
        wheelSlipRatio > 0.45 &&
        input.throttle > 0.5 &&
        Math.abs(input.steer) > 0.25)) &&
    absFwd > 6
  ) {
    const yawSlipBoost = drivetrain === 'awd' ? 0.52 : drivetrain === 'fwd' ? 0.32 : 1.18;
    const throttleKick = 0.55 + Math.max(0, input.throttle) * 0.95;
    nextLat = clamp(
      nextLat +
        input.steer *
          absFwd *
          (0.36 / Math.max(0.55, roadGrip)) *
          rearBiasOversteerBoost *
          yawSlipBoost *
          tcsOversteerMult *
          angleKitLockBoost *
          throttleKick *
          dt,
      -26,
      26
    );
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

  // 4. Weight Transfer Suspension Pitch, Roll & Authentic Rollover / Flip Dynamics
  const isBikePhys = Boolean(tuning.isBike);
  const longAccel = (nextFwd - prevForward) / Math.max(0.001, dt);
  const longG = Number(clamp(longAccel / GRAVITY, -4.5, 4.5).toFixed(2));
  const cornerRate = nextFwd * -yawRate; // >0 turning right, <0 turning left
  const isSlidingLateral = handbrakeDrift || powerOversteer || tireCompound === 'drift' || hydroplaning;
  const tireLatCapG = clamp(roadGrip * aeroState.normalLoadMult * (isSlidingLateral ? 0.72 : 1.42), 0.35, 3.6);
  const rawLatG = (cornerRate + ((nextLat - lateralSpeed) / Math.max(0.001, dt)) * 0.2) / GRAVITY;
  const scaledLatG = rawLatG * 0.44 * (isSlidingLateral ? 0.65 : 1.0);
  const latG = Number(clamp(scaledLatG, -tireLatCapG, tireLatCapG).toFixed(2));

  const downforceRollStabilizer = 1 + (aeroState.normalLoadMult - 1) * 0.42;
  const rollStiffness = Math.max(
    0.24,
    (1 - suspensionStage * 0.15) / ((springNorm * 0.72 + swayNorm * 0.28) * downforceRollStabilizer)
  );
  const targetPitch = clamp(-longAccel * (isBikePhys ? 0.0038 : 0.0024) * rollStiffness, -0.085, 0.085);
  const targetRoll = isBikePhys
    ? clamp(cornerRate * 0.022 + nextLat * 0.015, -0.54, 0.54)
    : clamp(-(cornerRate * 0.0024 + nextLat * 0.0036) * rollStiffness, -0.11, 0.11);

  const prevPitchVel = state.pitchVel ?? 0;
  const prevRollVel = state.rollVel ?? 0;
  const kSpring = (isBikePhys ? 42 : 52) * springNorm;
  const cDamper = (isBikePhys ? 10.5 : 11.5) * damperNorm;
  const pitchAccel = kSpring * (targetPitch - state.pitchRad) - cDamper * prevPitchVel;
  const pitchVel = clamp(prevPitchVel + pitchAccel * dt, -3.5, 3.5);
  const pitchRad = clamp(state.pitchRad + pitchVel * dt, -0.1, 0.1);

  const rollAccel = kSpring * (targetRoll - state.rollRad) - cDamper * prevRollVel;
  const rollVel = clamp(prevRollVel + rollAccel * dt, -5.5, 5.5);
  const maxRollLimit = isBikePhys ? 0.58 : 0.14;
  const rollRad = clamp(state.rollRad + rollVel * dt, -maxRollLimit, maxRollLimit);

  // Authentic 4-wheel Rollover Solver:
  // Overturning lateral moment (m * |a_lat| * h_cog) vs restoring moment ((m*g + F_downforce) * halfTrack)
  let rolloverAngleRad = Number.isFinite(state.rolloverAngleRad) ? (state.rolloverAngleRad as number) : 0;
  let rolloverAngularVel = Number.isFinite(state.rolloverAngularVel) ? (state.rolloverAngularVel as number) : 0;
  let isFlipped = wasFlipped;
  let rolloverDamage = 0;

  if (!isBikePhys) {
    const rolloverThresholdG = computeRolloverThresholdG(tuning, aeroState.downforceN, profile.massKg);
    const absLatG = Math.abs(latG);
    const tipSign = latG !== 0 ? -Math.sign(latG) : rolloverAngleRad !== 0 ? Math.sign(rolloverAngleRad) : 1;

    if (!isFlipped) {
      const overturnExcessG = absFwd > 13 ? Math.max(0, absLatG - rolloverThresholdG) : 0;
      const overturnTorque = tipSign * overturnExcessG * 16.5;
      const absAngle = Math.abs(rolloverAngleRad);
      // Below critical tipping angle (~0.58 rad = 33°), gravity pulls car back onto tires; past it, it tips over!
      const gravityTorque =
        absAngle < 0.58
          ? -Math.sin(rolloverAngleRad) * (11.5 * downforceRollStabilizer)
          : Math.sign(rolloverAngleRad) * Math.sin(Math.min(Math.PI * 0.5, absAngle)) * 12.8;
      const dampTorque = -rolloverAngularVel * (absAngle < 0.58 ? 4.4 : 2.1);

      if (overturnExcessG > 0 || absAngle > 0.002 || Math.abs(rolloverAngularVel) > 0.02) {
        rolloverAngularVel = clamp(rolloverAngularVel + (overturnTorque + gravityTorque + dampTorque) * dt, -9.0, 9.0);
        rolloverAngleRad = clamp(rolloverAngleRad + rolloverAngularVel * dt, -Math.PI, Math.PI);
        if (Math.abs(rolloverAngleRad) < 0.005 && Math.abs(rolloverAngularVel) < 0.05 && overturnExcessG <= 0) {
          rolloverAngleRad = 0;
          rolloverAngularVel = 0;
        }
      }
      if (Math.abs(rolloverAngleRad) >= 1.18) {
        isFlipped = true;
        // Initial rollover impact damage onto door/A-pillar/roof
        rolloverDamage += clamp(4.5 + absFwd * 0.25, 4, 18);
      }
    } else {
      // Settling onto side (±π/2) or roof (±π) depending on remaining angular momentum
      const sgn = rolloverAngleRad >= 0 ? 1 : -1;
      const targetRest = Math.abs(rolloverAngleRad) > 2.22 || Math.abs(rolloverAngularVel) > 2.6 ? sgn * Math.PI : sgn * (Math.PI * 0.5);
      const settleTorque = (targetRest - rolloverAngleRad) * 14.0 - rolloverAngularVel * 4.8;
      rolloverAngularVel = clamp(rolloverAngularVel + settleTorque * dt, -8.0, 8.0);
      rolloverAngleRad = clamp(rolloverAngleRad + rolloverAngularVel * dt, -Math.PI, Math.PI);
      if (absFwd > 2.2) {
        rolloverDamage += absFwd * 0.35 * dt;
      }
    }
  }

  const isDrifting = !isBikePhys && !isFlipped && ((Math.abs(nextLat) > 2.5 && absFwd > 7.5) || isBurnout);
  if (!isFlipped && Math.abs(nextLat) > 2.5 && absFwd > 7.5) {
    wheelSlipRatio = Math.max(wheelSlipRatio, clamp(Math.abs(nextLat) / 11, 0.25, 1.0));
  }

  const totalSpeed = Math.hypot(clampedVx, clampedVz) * (nextFwd >= -0.2 ? 1 : -1);
  const throttleMag = Math.max(0, input.throttle);
  const rpmRatio = clamp((rpm - (isEvPowertrain ? 0 : IDLE_RPM)) / Math.max(1000, redlineRpm - IDLE_RPM), 0, 1);

  // Turbo Boost PSI (ICE only) vs EV Power kW
  const targetBoostPsi =
    engineRunning && !isEvPowertrain && turboStage > 0
      ? throttleMag * (dyno.boostPsiTarget + (nosActive ? 5.5 : 0)) * (0.3 + rpmRatio * 0.7)
      : 0;
  const boostPsi = lerp(state.boostPsi, targetBoostPsi, dt * 7.5);

  const peakKw = profile.peakWhp * 0.7457;
  const targetEvKw = !isEvPowertrain || !engineRunning
    ? 0
    : regenActive
    ? -peakKw * 0.26 * evRegenFactor * clamp(absFwd / 25, 0.2, 1)
    : throttleMag * peakKw * (evBoostActive ? 1.2 : 0.92);
  const evPowerKw = lerp(state.evPowerKw, targetEvKw, dt * (regenActive ? 18 : 10));

  // 5. Radiator / Coolant Thermodynamics (thermostat-regulated cooling fan keeps healthy cars 86-97°C; damaged radiator overheats!)
  const coolingEff = clamp(radiatorHealth / 100, 0.15, 1.0);
  const radiatorCoolingBonus = 1 + coolingStage * 0.26 + (isEvPowertrain && tuning.evActiveThermalLoop ? 0.42 : 0);
  const airflowCooling = 1.0 + clamp(absFwd / 40, 0, 1.0) * 0.55;
  const thermostatOpenC = isEvPowertrain ? 46 : 86;
  const excessTempC = Math.max(0, state.coolantTempC - thermostatOpenC);
  const thermostatDissipation = excessTempC * (isEvPowertrain ? 0.36 : 0.38) * coolingEff * radiatorCoolingBonus;
  const heatLoad = !engineRunning
    ? -14
    : isEvPowertrain
    ? (evBoostActive ? (tuning.evActiveThermalLoop ? 10.2 : 14.0) : throttleMag * 6.8 + (isBurnout ? 8.5 : 0)) -
      (5.8 * coolingEff * airflowCooling * radiatorCoolingBonus + thermostatDissipation)
    : (throttleMag * 9.0 + rpmRatio * 5.2 + (nosActive ? 9.5 : 0) + (isBurnout ? 10.5 : 0)) -
      (7.2 * coolingEff * airflowCooling * radiatorCoolingBonus + thermostatDissipation);
  // Damaged radiator (<65%) adds baseline thermal creep even at moderate driving
  const radiatorPenalty = radiatorHealth < 65 && engineRunning ? ((65 - radiatorHealth) / 65) * 8.5 : 0;
  const targetTempFloor = engineRunning ? (isEvPowertrain ? 42 : 84) : 34;
  const nextCoolant = clamp(
    state.coolantTempC + (heatLoad + radiatorPenalty) * dt * 0.45,
    targetTempFloor,
    134
  );
  const isOverheating = nextCoolant >= 108;
  // Real fatal overheating: >= 111°C actively damages engine block/head gasket until seized!
  const overheatDamage =
    engineRunning && nextCoolant >= 111
      ? (1.6 + (nextCoolant - 111) * 0.42 + (throttleMag > 0.3 ? 1.8 : 0)) * dt
      : 0;

  // 6. Tire Thermodynamics & Tread Wear (Burnout & Drift visibly heat + burn rubber!)
  const tireHeatGain = isBurnout
    ? 22.0 * Math.max(0.4, throttleMag)
    : isDrifting
    ? 11.5 * wheelSlipRatio
    : absFwd > 15
    ? 1.4 * speedNorm
    : 0;
  const tireCooling = (state.tireTempC - 36) * (0.045 + 0.04 * speedNorm);
  const nextTireTemp = clamp(state.tireTempC + (tireHeatGain - tireCooling) * dt, 30, 155);
  const tireWearRate = isBurnout
    ? 2.1 * dt
    : isDrifting
    ? 0.55 * wheelSlipRatio * dt
    : absFwd > 25
    ? 0.015 * dt
    : 0;
  const nextTireWear = clamp(state.tireWearPct - tireWearRate, 0, 100);

  // 7. Fuel / EV Battery Consumption & Regen Recovery
  const evRangeEffMult = isEvPowertrain && tuning.evSolidStateBattery ? 0.82 : 1.0;
  const fuelBurnDelta = !engineRunning
    ? 0
    : isEvPowertrain
    ? regenActive
      ? -dt * 0.14 * evRegenFactor * clamp(absFwd / 22, 0.25, 1) // Regen recharges battery!
      : dt * (0.008 + throttleMag * 0.15 + (evBoostActive ? 0.12 : 0)) * evRangeEffMult
    : dt * (0.014 + throttleMag * 0.22 + (nosActive ? 0.09 : 0) + rpmRatio * 0.045);

  const slipAngleDeg =
    absFwd > 1.8 ? Number(((Math.atan2(nextLat, Math.max(1.5, Math.abs(nextFwd))) * 180) / Math.PI).toFixed(1)) : 0;
  const revLimiterFire =
    isRevving && !isEvPowertrain && rpm >= (isLaunchHold ? customLaunchRpm - 260 : redlineRpm * 0.88);
  const hasPopTune = Boolean(tuning.antiLagPop) || tuning.exhaustTune === 'antilag' || tuning.exhaustTune === 'straight';
  const isBackfiring =
    !isEvPowertrain &&
    engineRunning &&
    (revLimiterFire ||
      shiftBackfirePulse ||
      (hasPopTune && ((input.throttle <= 0.05 && rpm > redlineRpm * 0.5) || shiftTimerSec > 0.01)));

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
    wheelSpinSpeedMs: Number(wheelSpinSpeedMs.toFixed(2)),
    shiftTimerSec: Number(shiftTimerSec.toFixed(3)),
    isDrifting,
    isRevving,
    isBurnout,
    engineOn: state.engineOn,
    transmissionMode: state.transmissionMode,
    gear,
    rpm: Math.round(rpm),
    redlineRpm,
    launchBoost,
    nosCharge,
    nosActive,
    evBoostActive,
    evPowerKw: Math.round(evPowerKw),
    boostPsi,
    coolantTempC: Number(nextCoolant.toFixed(1)),
    isOverheating,
    tireTempC: Number(nextTireTemp.toFixed(1)),
    tireWearPct: Number(nextTireWear.toFixed(2)),
    wheelSlipRatio: Number(wheelSlipRatio.toFixed(2)),
    fuelBurnDelta,
    pitchRad,
    rollRad,
    pitchVel,
    rollVel,
    slipAngleDeg,
    isBackfiring,
    overheatDamage,
    downforceKg: Math.round(aeroState.downforceKg),
    aeroSquatM: Number(aeroState.aeroSquatM.toFixed(4)),
    downforceAccelMs2: Number(aeroState.downforceAccelMs2.toFixed(2)),
    aeroBalanceFrontPct: aeroState.aeroBalanceFrontPct,
    airbrakeActive,
    rolloverAngleRad: Number(rolloverAngleRad.toFixed(4)),
    rolloverAngularVel: Number(rolloverAngularVel.toFixed(3)),
    isFlipped,
    rolloverDamage: Number(rolloverDamage.toFixed(3)),
    latG,
    longG,
    brakeTempC: Math.round(nextBrakeTempC),
    brakeFadePct: Math.round(brakeFadePct),
    absActive,
    tcsActive,
    hydroplaning,
    shiftKickPulse: Number(shiftKickPulse.toFixed(3)),
    isRevLimiting,
    shiftPhase,
  };
}
