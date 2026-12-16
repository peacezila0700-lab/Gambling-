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
    const knockedDown = spd >= 12;
    const fatal = spd >= 42;
    const vehicleDamagePct = spd >= 42 ? Math.min(12, Math.round(spd * 0.14)) : Math.min(4, Math.round(spd * 0.06));
    return {
      vehicleDamagePct,
      pedestrianKnockedDown: knockedDown,
      pedestrianFatal: fatal,
      cameraShake: Math.min(0.8, spd / 80),
      wantedIncrease: fatal ? 2 : knockedDown ? 1 : 0,
      damageNoteTh: fatal
        ? '🚑 ชนคนเดินเท้าอย่างรุนแรง (เสียชีวิตในที่เกิดเหตุ) — ตำรวจตั้งด่านไล่ล่า & รถพยาบาลกำลังมา!'
        : knockedDown
        ? '⚠️ ชนคนเดินเท้าล้มบาดเจ็บ — ตำรวจรับแจ้งเหตุแล้ว!'
        : 'เฉี่ยวชนคนเดินเท้าเล็กน้อย',
    };
  }

  if (target === 'car') {
    const rawDmg = spd < 14 ? 2 : Math.min(44, Math.round((spd - 8) * 0.42));
    return {
      vehicleDamagePct: rawDmg,
      pedestrianKnockedDown: false,
      pedestrianFatal: false,
      cameraShake: Math.min(1.0, spd / 75),
      wantedIncrease: spd >= 55 ? 1 : 0,
      damageNoteTh:
        rawDmg >= 22
          ? `💥 ชนรถอย่างรุนแรง! โครงรถยุบ & ช่วงล่างเสียหาย (-${rawDmg}%)`
          : rawDmg >= 10
          ? `💥 ชนรถบนถนน กันชนยุบ & ศูนย์ล้อเพี้ยน (-${rawDmg}%)`
          : `💥 เฉี่ยวชนรถบนถนน (-${rawDmg}%)`,
    };
  }

  if (target === 'wall') {
    const rawDmg = spd < 18 ? 2 : Math.min(48, Math.round((spd - 10) * 0.46));
    return {
      vehicleDamagePct: rawDmg,
      pedestrianKnockedDown: false,
      pedestrianFatal: false,
      cameraShake: Math.min(1.0, spd / 70),
      wantedIncrease: 0,
      damageNoteTh:
        rawDmg >= 20
          ? `💥 ชนกำแพงหนัก! หม้อน้ำและห้องเครื่องรับแรงกระแทก (-${rawDmg}%)`
          : `💥 ครูดกำแพง/เสา (-${rawDmg}%)`,
    };
  }

  // Street props (hydrants, signs, bins)
  const rawDmg = spd < 25 ? 1 : Math.min(10, Math.round(spd * 0.09));
  return {
    vehicleDamagePct: rawDmg,
    pedestrianKnockedDown: false,
    pedestrianFatal: false,
    cameraShake: Math.min(0.45, spd / 120),
    wantedIncrease: 0,
    damageNoteTh: `ชนวัตถุริมถนน (-${rawDmg}%)`,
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
  const radiatorDamaged = hp < 62;
  const headlightBroken = hp < 44;
  const engineMisfire = hp < 38 && hp > 0;
  const flatTire = hp < 28;
  const engineStalled = hp <= 0;

  // Alignment pulls subtly once front suspension takes hits below 68%
  const pullMag = hp < 68 ? ((68 - hp) / 68) * 0.16 : 0;
  const alignmentPull = hitSideSign === 0 ? (hp < 50 ? pullMag * 0.55 : 0) : hitSideSign * pullMag;

  // Misfire pulses torque down intermittently like a damaged cylinder / loose ignition coil
  let torqueMultiplier = 1.0;
  if (engineStalled) {
    torqueMultiplier = 0;
  } else if (engineMisfire) {
    const sputterWave = Math.sin(elapsedSec * 14.5) * Math.cos(elapsedSec * 5.3);
    torqueMultiplier = sputterWave > 0.35 ? 0.38 : 0.74;
  } else if (radiatorDamaged) {
    torqueMultiplier = 0.9;
  }

  const coolantHeatRateMult = hp < 25 ? 2.1 : radiatorDamaged ? 1.55 : 1.0;
  const extraRollingDrag = flatTire ? 0.42 : hp < 50 ? 0.1 : 0;

  let smokeTier: VehicleMechanicalSymptoms['smokeTier'] = 'none';
  if (hp <= 15) smokeTier = 'engine_fire';
  else if (hp < 36) smokeTier = 'dark_smoke';
  else if (hp < 62) smokeTier = 'white_steam';

  const symptomBadgesTh: string[] = [];
  if (engineStalled) symptomBadgesTh.push('🔥 เครื่องยนต์ดับสนิท (ต้องซ่อม/เรียกรถลาก)');
  else {
    if (smokeTier === 'engine_fire') symptomBadgesTh.push('🔥 ไฟไหม้ห้องเครื่อง!');
    if (engineMisfire) symptomBadgesTh.push('⚙️ เครื่องสะดุด/สูบไม่ครบ');
    if (flatTire) symptomBadgesTh.push('🛞 ยางแตก/ล้อเบี้ยว');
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
