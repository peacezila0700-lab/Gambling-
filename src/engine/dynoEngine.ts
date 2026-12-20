import {
  computeAerodynamicDownforce,
  computeEngineTorqueFactor,
  computeVehiclePerformanceProfile,
  DEFAULT_DYNO_TUNE,
  VehiclePhysicsTuning,
} from './vehiclePhysics';

export interface DynoCurvePoint {
  rpm: number;
  torqueNm: number;
  whp: number;
  afr: number; // Air-Fuel Ratio (ICE ~11.6..14.7; EV = 0)
  boostPsi: number; // Turbo PSI (ICE) or 0 (EV)
  evKw: number; // EV motor kW
}

export interface DynoPullResult {
  points: DynoCurvePoint[];
  peakWhp: number;
  peakWhpRpm: number;
  peakTorqueNm: number;
  peakTorqueRpm: number;
  zeroTo100Sec: number;
  zeroTo200Sec: number;
  quarterMileSec: number;
  quarterMileKmh: number;
  topSpeedKmh: number;
  massKg: number;
  powerToWeightHpPerTon: number;
  cdA: number;
  isEv: boolean;
  knockRiskPct: number; // High boost + lean AFR risk
  downforceAt100Kg: number;
  downforceAt200Kg: number;
  downforceAt300Kg: number;
  frontDownforceAt250Kg: number;
  rearDownforceAt250Kg: number;
  aeroBalanceFrontPct: number;
  extraDragCdA: number;
}

/**
 * Pure Chassis Dynamometer Simulation (Dynojet-style 4th-gear WOT sweep).
 * Uses real formula: HP = (Torque_Nm * RPM * 2 * PI / 60) / 745.7,
 * plus physics-integrated 0-100, 0-200, 1/4 mile, and aerodynamic top speed estimates.
 */
export function simulateDynoPull(
  baseTopSpeedMs: number,
  tuning: VehiclePhysicsTuning
): DynoPullResult {
  const profile = computeVehiclePerformanceProfile(baseTopSpeedMs, tuning);
  const turboStage = tuning.turboStage ?? 1;
  const ecuStage = tuning.ecuStage ?? 0;
  const dyno = { ...DEFAULT_DYNO_TUNE, ...(tuning.dynoTune ?? {}) };

  const startRpm = profile.isEv ? 1000 : 1800;
  const endRpm = profile.redlineRpm;
  const steps = 36;
  const points: DynoCurvePoint[] = [];

  let peakWhp = 0;
  let peakWhpRpm = startRpm;
  let peakTorqueNm = 0;
  let peakTorqueRpm = startRpm;

  // Normalize curve so peak WHP aligns closely with profile.peakWhp
  let rawPeakWhp = 1;
  const rawSamples: { rpm: number; rawTq: number; rawWhp: number; boost: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const frac = i / steps;
    const rpm = Math.round(startRpm + frac * (endRpm - startRpm));
    const tf = computeEngineTorqueFactor(rpm, endRpm, profile.isEv, turboStage);
    const boost =
      !profile.isEv && turboStage > 0
        ? Number((dyno.boostPsiTarget * (0.28 + Math.min(1, frac * 1.35) * 0.72)).toFixed(1))
        : 0;
    const rawTq = profile.peakTorqueNm * tf * profile.drivetrainEff;
    const omega = (rpm * 2 * Math.PI) / 60;
    const rawWhp = (rawTq * omega) / 745.7;
    if (rawWhp > rawPeakWhp) rawPeakWhp = rawWhp;
    rawSamples.push({ rpm, rawTq, rawWhp, boost });
  }

  const whpNorm = profile.peakWhp / rawPeakWhp;

  for (let i = 0; i < rawSamples.length; i++) {
    const s = rawSamples[i];
    const frac = i / steps;
    const torqueNm = Math.round(s.rawTq * whpNorm);
    const whp = Math.round(s.rawWhp * whpNorm);
    const evKw = profile.isEv ? Math.round(whp * 0.7457) : 0;
    // Realistic WOT Air-Fuel Ratio: 13.4 at spool -> enriches to 11.7 under high boost to prevent knock
    const afr = profile.isEv
      ? 0
      : Number((13.2 - frac * 1.15 - (s.boost > 18 ? (s.boost - 18) * 0.035 : 0) + ecuStage * 0.05).toFixed(2));

    if (whp > peakWhp) {
      peakWhp = whp;
      peakWhpRpm = s.rpm;
    }
    if (torqueNm > peakTorqueNm) {
      peakTorqueNm = torqueNm;
      peakTorqueRpm = s.rpm;
    }
    points.push({ rpm: s.rpm, torqueNm, whp, afr, boostPsi: s.boost, evKw });
  }

  // Forward integrate straight-line acceleration for 0-100, 0-200, and 402.3m (1/4 mile)
  const dt = 0.05;
  let v = 0; // m/s
  let dist = 0;
  let t = 0;
  let zeroTo100Sec = 18;
  let zeroTo200Sec = 35;
  let quarterMileSec = 18;
  let quarterMileKmh = 140;
  let hit100 = false;
  let hit200 = false;
  let hitQuarter = false;

  const tireMult =
    tuning.tireCompound === 'semi_slick'
      ? 1.22
      : tuning.tireCompound === 'sport'
      ? 1.12
      : tuning.tireCompound === 'drift'
      ? 0.84
      : 1.0;
  const drivetrainMult =
    tuning.drivetrain === 'awd' ? 1.24 : tuning.drivetrain === 'fwd' ? 0.94 : 1.0;
  const clutchBonus = 1 + (tuning.clutchStage ?? 0) * 0.025;
  const gearLaunchMult = Math.max(0.85, Math.min(1.22, dyno.finalDriveRatio / 3.65));
  const peakWheelWatts = peakWhp * 745.7;
  const tractionMaxN =
    profile.massKg * 9.81 * 1.28 * tireMult * drivetrainMult * (profile.isEv ? 1.15 : 1.0);

  while (t < 30 && (!hitQuarter || !hit200)) {
    const vEff = Math.max(9.5, v);
    const driveN = Math.min(
      tractionMaxN,
      (peakWheelWatts / vEff) * (v < 28 ? gearLaunchMult : 1.0) * clutchBonus
    );
    const aeroN = 0.5 * 1.225 * profile.cdA * v * v;
    const rollN = 0.013 * profile.massKg * 9.81;
    const a = Math.max(0.05, (driveN - aeroN - rollN) / profile.massKg);
    v = Math.min(profile.ratedTopSpeedMs, v + a * dt);
    dist += v * dt;
    t += dt;

    const kmh = v * 3.6;
    if (!hit100 && kmh >= 100) {
      hit100 = true;
      zeroTo100Sec = Number(t.toFixed(2));
    }
    if (!hit200 && kmh >= 200) {
      hit200 = true;
      zeroTo200Sec = Number(t.toFixed(2));
    }
    if (!hitQuarter && dist >= 402.336) {
      hitQuarter = true;
      quarterMileSec = Number(t.toFixed(2));
      quarterMileKmh = Math.round(kmh);
    }
  }

  const topSpeedKmh = Math.round(profile.ratedTopSpeedMs * 3.6);
  const powerToWeightHpPerTon = Math.round((peakWhp / profile.massKg) * 1000);
  const coolingKnockOffset =
    (tuning.coolingStage ?? 0) * 2.5 + (tuning.bigIntercooler ? 4.5 : 0);
  const octaneKnockBonus =
    dyno.fuelOctane === 'race_102'
      ? 10
      : dyno.fuelOctane === 'e85'
      ? 6.5
      : dyno.fuelOctane === 'e20'
      ? -3.5
      : 0;
  const knockRiskPct = profile.isEv
    ? Math.max(0, Math.round((dyno.boostPsiTarget - (22 + coolingKnockOffset * 0.5)) * 3))
    : Math.max(
        0,
        Math.min(
          95,
          Math.round(
            Math.max(
              0,
              dyno.boostPsiTarget -
                (14 +
                  ecuStage * 4 +
                  (tuning.engineStage ?? 0) * 2 +
                  (tuning.fuelSystemStage ?? 0) * 1.6 +
                  coolingKnockOffset +
                  octaneKnockBonus)
            ) *
              5.2 +
              Math.max(0, dyno.revLimitOffset - 400) * 0.04
          )
        )
      );

  const aeroOpts = {
    frontSplitterPct: tuning.dynoTune?.frontSplitterPct,
    rearWingDeg: tuning.dynoTune?.rearWingDeg,
    rideHeightMm: dyno.rideHeightMm ?? 0,
    hasSpoiler: Boolean(tuning.hasSpoiler),
    hasWidebodyAero: Boolean(tuning.hasWidebodyAero),
    carbonAeroKit: Boolean(tuning.carbonAeroKit),
  };
  const aeroPct = dyno.aeroDownforce ?? 45;
  const aero100 = computeAerodynamicDownforce(100 / 3.6, profile.massKg, aeroPct, aeroOpts);
  const aero200 = computeAerodynamicDownforce(200 / 3.6, profile.massKg, aeroPct, aeroOpts);
  const aero250 = computeAerodynamicDownforce(250 / 3.6, profile.massKg, aeroPct, aeroOpts);
  const aero300 = computeAerodynamicDownforce(300 / 3.6, profile.massKg, aeroPct, aeroOpts);

  return {
    points,
    peakWhp,
    peakWhpRpm,
    peakTorqueNm,
    peakTorqueRpm,
    zeroTo100Sec,
    zeroTo200Sec,
    quarterMileSec,
    quarterMileKmh,
    topSpeedKmh,
    massKg: profile.massKg,
    powerToWeightHpPerTon,
    cdA: Number((profile.cdA + aero200.extraDragCdA).toFixed(2)),
    isEv: profile.isEv,
    knockRiskPct,
    downforceAt100Kg: Math.round(aero100.downforceKg),
    downforceAt200Kg: Math.round(aero200.downforceKg),
    downforceAt300Kg: Math.round(aero300.downforceKg),
    frontDownforceAt250Kg: Math.round(aero250.frontDownforceKg),
    rearDownforceAt250Kg: Math.round(aero250.rearDownforceKg),
    aeroBalanceFrontPct: Math.round(aero250.aeroBalanceFrontPct),
    extraDragCdA: Number(aero200.extraDragCdA.toFixed(3)),
  };
}
