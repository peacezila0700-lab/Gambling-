import { DEFAULT_PC_RIG } from '../data/pcAndShops';
import { PcRigState } from '../types/game';

export type PcWorkloadMode = 'idle' | 'gaming_4k' | 'streaming_obs' | 'video_render' | 'ai_compute';
export type PcFanProfile = 'silent' | 'balanced' | 'turbo';

export interface PcHardwareSpecs {
  cpuCores: number;
  cpuBaseGhz: number;
  cpuBoostGhz: number;
  cpuTdpW: number;
  gpuVramGb: number;
  gpuBoostMhz: number;
  gpuTdpW: number;
  ramGb: number;
  ramMhz: number;
  psuCapacityW: number;
  coolingCapacityW: number;
  coolerThermalRes: number; // degC per Watt
  monitorHz: number;
  monitorResLabel: string;
}

export interface PcThermalState {
  cpuTempC: number;
  gpuTempC: number;
  vrmTempC: number;
  cpuLoadPct: number;
  gpuLoadPct: number;
  cpuClockGhz: number;
  gpuClockMhz: number;
  fanRpm: number;
  totalWatts: number;
  psuLoadPct: number;
  isThermalThrottling: boolean;
  isPsuWarning: boolean;
  throttlePenaltyPct: number;
  estimatedFps: number;
}

const CPU_SPECS = [
  { cores: 4, baseGhz: 3.4, boostGhz: 4.1, tdpW: 65 },
  { cores: 14, baseGhz: 3.5, boostGhz: 5.3, tdpW: 150 },
  { cores: 8, baseGhz: 4.7, boostGhz: 5.2, tdpW: 120 },
  { cores: 24, baseGhz: 3.6, boostGhz: 6.2, tdpW: 253 },
  { cores: 64, baseGhz: 3.2, boostGhz: 5.1, tdpW: 350 },
] as const;

const GPU_SPECS = [
  { vramGb: 4, boostMhz: 1665, tdpW: 75, score: 28 },
  { vramGb: 16, boostMhz: 2535, tdpW: 165, score: 62 },
  { vramGb: 16, boostMhz: 2610, tdpW: 320, score: 108 },
  { vramGb: 32, boostMhz: 2790, tdpW: 575, score: 175 },
  { vramGb: 64, boostMhz: 2920, tdpW: 1050, score: 265 },
] as const;

const RAM_SPECS = [
  { gb: 8, mhz: 2666 },
  { gb: 16, mhz: 5200 },
  { gb: 32, mhz: 6400 },
  { gb: 64, mhz: 7200 },
  { gb: 192, mhz: 6800 },
] as const;

const PSU_CAPACITIES = [550, 750, 1000, 1300, 1600] as const;

const COOLING_SPECS = [
  { capacityW: 85, thermalRes: 0.56 },   // Stock box cooler (throttles hard on high-end parts!)
  { capacityW: 185, thermalRes: 0.34 },  // Tower air cooler
  { capacityW: 320, thermalRes: 0.21 },  // 360mm AIO liquid
  { capacityW: 580, thermalRes: 0.13 },  // Custom EKWB hard-tube loop
  { capacityW: 1100, thermalRes: 0.085 }, // Dual-radiator chiller studio
] as const;

const MONITOR_SPECS = [
  { hz: 60, res: '1080p' },
  { hz: 165, res: '1440p' },
  { hz: 240, res: '3440×1440' },
  { hz: 240, res: 'Triple 4K' },
  { hz: 240, res: 'Quad 6K XDR' },
] as const;

function clampLevel(val: number | undefined): number {
  return Math.max(0, Math.min(4, Math.floor(val ?? 0)));
}

export function derivePcHardwareSpecs(rig?: PcRigState): PcHardwareSpecs {
  const r = rig ?? DEFAULT_PC_RIG;
  const cpu = CPU_SPECS[clampLevel(r.cpu)];
  const gpu = GPU_SPECS[clampLevel(r.gpu)];
  const ram = RAM_SPECS[clampLevel(r.ram)];
  const psuCapacityW = PSU_CAPACITIES[clampLevel(r.motherboard)];
  const cooling = COOLING_SPECS[clampLevel(r.cooling)];
  const monitor = MONITOR_SPECS[clampLevel(r.monitor)];

  return {
    cpuCores: cpu.cores,
    cpuBaseGhz: cpu.baseGhz,
    cpuBoostGhz: cpu.boostGhz,
    cpuTdpW: cpu.tdpW,
    gpuVramGb: gpu.vramGb,
    gpuBoostMhz: gpu.boostMhz,
    gpuTdpW: gpu.tdpW,
    ramGb: ram.gb,
    ramMhz: ram.mhz,
    psuCapacityW,
    coolingCapacityW: cooling.capacityW,
    coolerThermalRes: cooling.thermalRes,
    monitorHz: monitor.hz,
    monitorResLabel: monitor.res,
  };
}

export function createInitialPcThermalState(rig?: PcRigState): PcThermalState {
  const specs = derivePcHardwareSpecs(rig);
  return {
    cpuTempC: 37,
    gpuTempC: 35,
    vrmTempC: 38,
    cpuLoadPct: 6,
    gpuLoadPct: 4,
    cpuClockGhz: specs.cpuBaseGhz,
    gpuClockMhz: Math.round(specs.gpuBoostMhz * 0.45),
    fanRpm: 920,
    totalWatts: 62,
    psuLoadPct: Math.round((62 / specs.psuCapacityW) * 100),
    isThermalThrottling: false,
    isPsuWarning: false,
    throttlePenaltyPct: 0,
    estimatedFps: Math.min(specs.monitorHz, Math.round(GPU_SPECS[clampLevel(rig?.gpu)].score * 0.9)),
  };
}

const WORKLOAD_PROFILE: Record<PcWorkloadMode, { cpuLoad: number; gpuLoad: number; fpsDemand: number }> = {
  idle: { cpuLoad: 7, gpuLoad: 5, fpsDemand: 1.0 },
  gaming_4k: { cpuLoad: 64, gpuLoad: 96, fpsDemand: 1.0 },
  streaming_obs: { cpuLoad: 82, gpuLoad: 88, fpsDemand: 0.86 },
  video_render: { cpuLoad: 96, gpuLoad: 76, fpsDemand: 0.72 },
  ai_compute: { cpuLoad: 72, gpuLoad: 100, fpsDemand: 0.65 },
};

export function simulatePcThermalStep(
  prev: PcThermalState,
  rig: PcRigState | undefined,
  workload: PcWorkloadMode,
  fanProfile: PcFanProfile,
  overclocked: boolean,
  dtSec = 1.0,
  ambientC = 28
): PcThermalState {
  const specs = derivePcHardwareSpecs(rig);
  const profile = WORKLOAD_PROFILE[workload];
  const ocMult = overclocked ? 1.18 : 1.0;
  const ocClockBonus = overclocked ? 1.09 : 1.0;

  // Fan dissipation factor
  const fanCoolingMult = fanProfile === 'turbo' ? 1.24 : fanProfile === 'silent' ? 0.76 : 1.0;
  const effectiveCoolerRes = specs.coolerThermalRes / fanCoolingMult;

  const cpuActivePowerW = 18 + specs.cpuTdpW * (profile.cpuLoad / 100) * ocMult;
  const gpuActivePowerW = 16 + specs.gpuTdpW * (profile.gpuLoad / 100) * ocMult;
  const systemMiscW = 35 + clampLevel(rig?.ram) * 4 + clampLevel(rig?.monitor) * 6;
  const totalWatts = Math.round(cpuActivePowerW + gpuActivePowerW + systemMiscW);

  // CPU heat rises sharply if CPU watts exceed cooler capacity
  const cpuOverloadRatio = Math.max(1, cpuActivePowerW / specs.coolingCapacityW);
  const targetCpuTemp = ambientC + cpuActivePowerW * effectiveCoolerRes * Math.pow(cpuOverloadRatio, 0.35);

  // GPU has onboard heatsink + case airflow / waterblock benefit from cooling tier
  const gpuCoolingTiers = [1.14, 0.92, 0.72, 0.44, 0.32] as const;
  const caseAirflowFactor = gpuCoolingTiers[clampLevel(rig?.cooling)];
  const gpuFanGain = fanProfile === 'turbo' ? 0.85 : fanProfile === 'silent' ? 1.15 : 1.0;
  const targetGpuTemp = ambientC + 10 + gpuActivePowerW * 0.132 * caseAirflowFactor * gpuFanGain;

  // VRM temperature scales with total system watts & motherboard quality
  const mbScale = 1.0 - clampLevel(rig?.motherboard) * 0.11;
  const targetVrmTemp = ambientC + 11 + (cpuActivePowerW + gpuActivePowerW * 0.12) * 0.22 * mbScale;

  const alpha = Math.min(1, Math.max(0.08, dtSec * 0.32));
  const cpuTempC = Math.round((prev.cpuTempC + (targetCpuTemp - prev.cpuTempC) * alpha) * 10) / 10;
  const gpuTempC = Math.round((prev.gpuTempC + (targetGpuTemp - prev.gpuTempC) * alpha) * 10) / 10;
  const vrmTempC = Math.round((prev.vrmTempC + (targetVrmTemp - prev.vrmTempC) * alpha) * 10) / 10;

  // Thermal throttling engages above 90°C CPU or 84°C GPU
  const cpuExcess = Math.max(0, cpuTempC - 90);
  const gpuExcess = Math.max(0, gpuTempC - 84);
  const throttlePenaltyPct = Math.min(48, Math.round(cpuExcess * 2.4 + gpuExcess * 2.8));
  const isThermalThrottling = throttlePenaltyPct > 0;

  const psuLoadPct = Math.round((totalWatts / specs.psuCapacityW) * 100);
  const isPsuWarning = psuLoadPct >= 92;

  const throttleClockFactor = 1 - throttlePenaltyPct / 100;
  const psuCapFactor = isPsuWarning ? 0.85 : 1.0;

  const cpuClockGhz =
    Math.round(
      (specs.cpuBaseGhz + (specs.cpuBoostGhz - specs.cpuBaseGhz) * (profile.cpuLoad / 100)) *
        ocClockBonus *
        throttleClockFactor *
        psuCapFactor *
        100
    ) / 100;

  const gpuClockMhz = Math.round(
    specs.gpuBoostMhz * (0.45 + 0.55 * (profile.gpuLoad / 100)) * ocClockBonus * throttleClockFactor * psuCapFactor
  );

  const maxTemp = Math.max(cpuTempC, gpuTempC);
  const baseFan = fanProfile === 'turbo' ? 2850 : fanProfile === 'silent' ? 880 : 1200;
  const tempFanBoost = Math.max(0, maxTemp - 42) * (fanProfile === 'silent' ? 22 : 38);
  const fanRpm = Math.min(3400, Math.round(baseFan + tempFanBoost));

  const gpuRawScore = GPU_SPECS[clampLevel(rig?.gpu)].score;
  const cpuBonus = 1 + clampLevel(rig?.cpu) * 0.14;
  const ramBonus = 1 + clampLevel(rig?.ram) * 0.05;
  const rawFps =
    gpuRawScore *
    0.85 *
    cpuBonus *
    ramBonus *
    profile.fpsDemand *
    (overclocked ? 1.08 : 1.0) *
    throttleClockFactor *
    psuCapFactor;

  return {
    cpuTempC,
    gpuTempC,
    vrmTempC,
    cpuLoadPct: profile.cpuLoad,
    gpuLoadPct: profile.gpuLoad,
    cpuClockGhz,
    gpuClockMhz,
    fanRpm,
    totalWatts,
    psuLoadPct,
    isThermalThrottling,
    isPsuWarning,
    throttlePenaltyPct,
    estimatedFps: Math.max(12, Math.round(rawFps)),
  };
}
