export type CollisionTargetKind = 'car' | 'wall' | 'pedestrian' | 'prop';

export interface CollisionOutcome {
  vehicleDamagePct: number;
  pedestrianKnockedDown: boolean;
  pedestrianFatal: boolean;
  cameraShake: number;
  wantedIncrease: number;
  damageNoteTh: string;
}

export interface VehicleMechanicalSymptoms {
  integrityPct: number;
  radiatorDamaged: boolean;
  engineMisfire: boolean;
  engineStalled: boolean;
  headlightBroken: boolean;
  flatTire: boolean;
  alignmentPull: number; // -0.22..+0.22 rad/s steering pull
  coolantHeatRateMult: number; // 1.0..2.2
  torqueMultiplier: number; // 0..1.0
  extraRollingDrag: number;
  smokeTier: 'none' | 'white_steam' | 'dark_smoke' | 'engine_fire';
  symptomBadgesTh: string[];
}

/**
 * Pure deterministic impact physics evaluator inspired by GTA V & BeamNG simcade damage models.
 * Calculates chassis damage, pedestrian knockdown/fatality thresholds, and wanted escalation.
 */
export function evaluateCollisionImpact(
  impactSpeedKmH: number,
  target: CollisionTargetKind
): CollisionOutcome {
  const spd = Math.max(0, Math.abs(impactSpeedKmH));

  if (target === 'pedestrian') {
    const knockedDown = spd >= 14;
    const fatal = spd >= 46;
    const vehicleDamagePct = spd >= 46 ? Math.min(4, Math.round(spd * 0.05)) : Math.min(2, Math.round(spd * 0.03));
    return {
      vehicleDamagePct,
      pedestrianKnockedDown: knockedDown,
      pedestrianFatal: fatal,
      cameraShake: Math.min(0.6, spd / 95),
      wantedIncrease: fatal ? 2 : knockedDown ? 1 : 0,
      damageNoteTh: fatal
        ? '🚑 ชนคนเดินเท้าอย่างรุนแรง (เสียชีวิตในที่เกิดเหตุ) — ตำรวจตั้งด่านไล่ล่า & รถพยาบาลกำลังมา!'
        : knockedDown
        ? '⚠️ ชนคนเดินเท้าล้มบาดเจ็บ — ตำรวจรับแจ้งเหตุแล้ว!'
        : 'เฉี่ยวชนคนเดินเท้าเล็กน้อย',
    };
  }

  if (target === 'car') {
    const rawDmg = spd < 22 ? (spd < 12 ? 0 : 1) : Math.min(18, Math.round((spd - 18) * 0.16));
    return {
      vehicleDamagePct: rawDmg,
      pedestrianKnockedDown: false,
      pedestrianFatal: false,
      cameraShake: Math.min(0.75, spd / 95),
      wantedIncrease: spd >= 70 ? 1 : 0,
      damageNoteTh:
        rawDmg >= 12
          ? `💥 ชนรถอย่างแรง! โครงรถยุบ (-${rawDmg}%)`
          : rawDmg >= 4
          ? `💥 ชนรถบนถนน (-${rawDmg}%)`
          : rawDmg > 0
          ? `เฉี่ยวชนเล็กน้อย (-${rawDmg}%)`
          : 'แตะกันเบาๆ ไม่เสียหาย',
    };
  }

  if (target === 'wall') {
    const rawDmg = spd < 26 ? (spd < 14 ? 0 : 1) : Math.min(20, Math.round((spd - 22) * 0.18));
    return {
      vehicleDamagePct: rawDmg,
      pedestrianKnockedDown: false,
      pedestrianFatal: false,
      cameraShake: Math.min(0.8, spd / 90),
      wantedIncrease: 0,
      damageNoteTh:
        rawDmg >= 12
          ? `💥 ชนกำแพงหนัก! ห้องเครื่องรับแรงกระแทก (-${rawDmg}%)`
          : rawDmg > 0
          ? `ครูดกำแพง/เสาเล็กน้อย (-${rawDmg}%)`
          : 'แตะกำแพงเบาๆ ไม่เสียหาย',
    };
  }

  // Street props (hydrants, signs, bins)
  const rawDmg = spd < 40 ? 0 : Math.min(4, Math.round(spd * 0.035));
  return {
    vehicleDamagePct: rawDmg,
    pedestrianKnockedDown: false,
    pedestrianFatal: false,
    cameraShake: Math.min(0.32, spd / 150),
    wantedIncrease: 0,
    damageNoteTh: rawDmg > 0 ? `ชนวัตถุริมถนน (-${rawDmg}%)` : 'เฉี่ยววัตถุริมถนน',
  };
}

/**
 * Pure mechanical symptom model translating vehicle integrity (0..100%) into realistic driving effects:
 * radiator overheating, alignment pull, engine misfire sputters, flat tire drag, headlight flicker, and total stall.
 */
export function deriveMechanicalSymptoms(
  integrityPct: number,
  hitSideSign: -1 | 0 | 1,
  elapsedSec: number
): VehicleMechanicalSymptoms {
  const hp = Math.max(0, Math.min(100, integrityPct));
  const radiatorDamaged = hp < 42;
  const headlightBroken = hp < 30;
  const engineMisfire = hp < 22 && hp > 0;
  // Tires ONLY blow from actual gunfire/tire shots (tracked per-wheel in vehicleController._blownTires), NEVER general crashes!
  const flatTire = false;
  const engineStalled = hp <= 0;

  // Alignment only pulls noticeably after severe front suspension damage (HP < 35%)
  const pullMag = hp < 35 ? ((35 - hp) / 35) * 0.09 : 0;
  const alignmentPull = hitSideSign === 0 ? (hp < 25 ? pullMag * 0.45 : 0) : hitSideSign * pullMag;

  // Misfire pulses torque down intermittently like a damaged cylinder / loose ignition coil
  let torqueMultiplier = 1.0;
  if (engineStalled) {
    torqueMultiplier = 0;
  } else if (engineMisfire) {
    const sputterWave = Math.sin(elapsedSec * 14.5) * Math.cos(elapsedSec * 5.3);
    torqueMultiplier = sputterWave > 0.35 ? 0.52 : 0.82;
  } else if (radiatorDamaged) {
    torqueMultiplier = 0.94;
  }

  const coolantHeatRateMult = hp < 18 ? 1.85 : radiatorDamaged ? 1.38 : 1.0;
  const extraRollingDrag = hp < 25 ? 0.08 : 0;

  let smokeTier: VehicleMechanicalSymptoms['smokeTier'] = 'none';
  if (hp <= 12) smokeTier = 'engine_fire';
  else if (hp < 26) smokeTier = 'dark_smoke';
  else if (hp < 42) smokeTier = 'white_steam';

  const symptomBadgesTh: string[] = [];
  if (engineStalled) symptomBadgesTh.push('🔥 เครื่องยนต์ดับสนิท (ต้องซ่อม/เรียกรถลาก)');
  else {
    if (smokeTier === 'engine_fire') symptomBadgesTh.push('🔥 ไฟไหม้ห้องเครื่อง!');
    if (engineMisfire) symptomBadgesTh.push('⚙️ เครื่องสะดุด/สูบไม่ครบ');
    if (radiatorDamaged) symptomBadgesTh.push('🌡️ หม้อน้ำรั่ว/ไอน้ำพุ่ง');
    if (Math.abs(alignmentPull) > 0.04) symptomBadgesTh.push('🔧 ศูนย์ล้อเพี้ยน (พวงมาลัยดึง)');
    if (headlightBroken) symptomBadgesTh.push('💡 ไฟหน้าแตก/กระพริบ');
  }

  return {
    integrityPct: hp,
    radiatorDamaged,
    engineMisfire,
    engineStalled,
    headlightBroken,
    flatTire,
    alignmentPull,
    coolantHeatRateMult,
    torqueMultiplier,
    extraRollingDrag,
    smokeTier,
    symptomBadgesTh,
  };
}

export interface WallCollisionResponse {
  vx: number;
  vz: number;
  normalImpactSpeed: number;
  damage: number;
  playSound: boolean;
  soundIntensity: number;
}

/**
 * Pure GTA-style wall sliding & perpendicular impact response:
 * - Removes inward normal velocity so cars glide smoothly along walls/barriers without bounce-spamming.
 * - Damage scales ONLY from perpendicular normal impact speed (grazing at 200 km/h deals 0 damage!).
 * - Enforces strict cooldowns so continuous wall scraping never drains health every frame.
 */
export function computeWallCollisionResponse(input: {
  vx: number;
  vz: number;
  normalX: number;
  normalZ: number;
  nowSec: number;
  lastDamageSec: number;
  lastAudioSec: number;
}): WallCollisionResponse {
  const nLen = Math.hypot(input.normalX, input.normalZ);
  const nx = nLen > 1e-5 ? input.normalX / nLen : 0;
  const nz = nLen > 1e-5 ? input.normalZ / nLen : 1;

  const dot = input.vx * nx + input.vz * nz;
  if (dot >= 0) {
    return {
      vx: input.vx,
      vz: input.vz,
      normalImpactSpeed: 0,
      damage: 0,
      playSound: false,
      soundIntensity: 0,
    };
  }

  const normalImpactSpeed = -dot;
  const isHeavySlam = normalImpactSpeed >= 15.0;
  const isModerateBump = normalImpactSpeed >= 6.5;

  // Gentle bounce ONLY on hard perpendicular slams so cars slide cleanly instead of pinballing back into walls
  const restitution = isHeavySlam ? 1.12 : isModerateBump ? 1.05 : 1.01;
  const tangentKeep = isHeavySlam ? 0.86 : isModerateBump ? 0.93 : 0.975;

  // Split into normal & tangent components for authentic wall sliding
  const tx = -nz;
  const tz = nx;
  const tangentSpeed = input.vx * tx + input.vz * tz;
  const outNormalSpeed = normalImpactSpeed * (restitution - 1.0);
  const outTangentSpeed = tangentSpeed * tangentKeep;

  const vx = nx * outNormalSpeed + tx * outTangentSpeed;
  const vz = nz * outNormalSpeed + tz * outTangentSpeed;

  const damageReady = input.nowSec - input.lastDamageSec >= 0.6;
  let damage = 0;
  if (damageReady && normalImpactSpeed >= 6.5) {
    if (normalImpactSpeed < 15.0) {
      damage = Math.max(1, Math.min(4, Math.round(1 + ((normalImpactSpeed - 6.5) / 8.5) * 3)));
    } else {
      damage = Math.min(10, Math.round(4 + ((normalImpactSpeed - 15.0) / 18.0) * 6));
    }
  }

  const audioReady = input.nowSec - input.lastAudioSec >= 0.45;
  const playSound = audioReady && normalImpactSpeed >= 4.2;
  const soundIntensity = playSound ? Math.min(1.0, Math.max(0.22, normalImpactSpeed / 26)) : 0;

  return {
    vx,
    vz,
    normalImpactSpeed,
    damage,
    playSound,
    soundIntensity,
  };
}

