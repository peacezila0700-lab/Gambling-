import { DEFAULT_PC_RIG } from '../data/pcAndShops';
import { SmartphoneModelDef } from '../data/phones';
import { derivePcHardwareSpecs } from '../engine/pcThermals';
import { PcRigState } from '../types/game';

export type PhoneNotchStyle = 'dynamic_island' | 'punch_hole' | 'teardrop' | 'fold_bezel' | 'luxury_bezel';

export interface SmartphoneOsProfile {
  osName: string;
  osVersion: string;
  chipName: string;
  ramGb: number;
  storageGb: number;
  refreshHz: 60 | 90 | 120 | 144 | 165;
  notchStyle: PhoneNotchStyle;
  bootDelayMs: number;
  appLaunchDelayMs: number;
  maxRecentApps: number;
  signalLabel: '4G' | '5G' | '5G+';
  cameraGradeTh: string;
  streamBonusPct: number;
  batteryDrainPerHour: number;
  performanceScore: number; // 0-100
  speedSummaryTh: string;
  isBudgetSlow: boolean;
}

export interface PcOsProfile {
  osName: string;
  osBuild: string;
  bootDelayMs: number;
  appLaunchDelayMs: number;
  ssdReadMbSec: number;
  ssdLabelTh: string;
  ramTotalGb: number;
  ramUsedGb: number;
  ramUsagePct: number;
  maxSmoothWindows: number;
  isRamConstrained: boolean;
  streamMaxRes: '720p30' | '1080p60' | '1440p60' | '4K60 HDR';
  streamBitrateKbps: number;
  streamDroppedFramesPct: number;
  streamIncomeMult: number;
  cinebenchScore: number;
  threeDMarkScore: number;
  overallTierTh: string;
  bottleneckTipTh: string;
}

function clampTier(v: number | undefined): number {
  return Math.max(0, Math.min(4, Math.floor(v ?? 0)));
}

/**
 * Pure deterministic Smartphone OS hardware profile derived from equipped phone model.
 * Budget phones genuinely boot/open apps slower & cap refresh/background slots;
 * Flagship/Ultra/Luxury devices run snappy 120-165Hz with 0ms app transitions.
 */
export function computeSmartphoneOsProfile(phone: SmartphoneModelDef): SmartphoneOsProfile {
  const brand = (phone.brand ?? '').toLowerCase();
  const model = (phone.nameTh ?? '').toLowerCase();
  const price = phone.priceThb;

  // Authentic OS flavor + version per brand
  let osName = 'Android';
  let osVersion = '15';
  let notchStyle: PhoneNotchStyle = price >= 18000 ? 'punch_hole' : 'teardrop';

  if (brand.includes('apple')) {
    osName = 'iOS';
    osVersion = price >= 35000 ? '26 Pro' : '26';
    notchStyle = 'dynamic_island';
  } else if (brand.includes('samsung')) {
    osName = 'One UI';
    osVersion = '8.0';
    notchStyle = model.includes('fold') || model.includes('flip') ? 'fold_bezel' : 'punch_hole';
  } else if (brand.includes('xiaomi') || brand.includes('redmi') || brand.includes('poco')) {
    osName = 'HyperOS';
    osVersion = '3.0';
    notchStyle = price >= 12000 ? 'punch_hole' : 'teardrop';
  } else if (brand.includes('huawei')) {
    osName = 'HarmonyOS';
    osVersion = 'NEXT';
    notchStyle = model.includes('xt') || model.includes('mate x') ? 'fold_bezel' : 'dynamic_island';
  } else if (brand.includes('asus') || brand.includes('rog') || brand.includes('redmagic')) {
    osName = 'ROG Gaming UI';
    osVersion = '9.0';
    notchStyle = 'punch_hole';
  } else if (brand.includes('nothing')) {
    osName = 'Nothing OS';
    osVersion = '3.5';
    notchStyle = 'punch_hole';
  } else if (brand.includes('google') || brand.includes('pixel')) {
    osName = 'Pixel Android';
    osVersion = '16';
    notchStyle = 'punch_hole';
  } else if (brand.includes('vertu') || brand.includes('caviar')) {
    osName = 'Sovereign OS';
    osVersion = 'VIP';
    notchStyle = 'luxury_bezel';
  } else if (brand.includes('oppo') || brand.includes('oneplus')) {
    osName = brand.includes('oneplus') ? 'OxygenOS' : 'ColorOS';
    osVersion = '16';
  } else if (brand.includes('vivo')) {
    osName = 'OriginOS';
    osVersion = '5';
  }

  // Hardware specs scaled cleanly by tier & price
  let chipName = 'Helio G81 Budget';
  let ramGb = 4;
  let storageGb = 64;
  let refreshHz: 60 | 90 | 120 | 144 | 165 = 60;
  let bootDelayMs = 680;
  let appLaunchDelayMs = 280;
  let maxRecentApps = 2;
  let signalLabel: '4G' | '5G' | '5G+' = '4G';
  let cameraGradeTh = '1080p พื้นฐาน';
  let streamBonusPct = 0;
  let batteryDrainPerHour = 6.2;
  let performanceScore = 26;
  let speedSummaryTh = 'เครื่องประหยัด · เปิดแอปหน่วงเล็กน้อย';

  if (phone.tierTh === 'ประหยัด') {
    chipName = price >= 5500 ? 'Snapdragon 685' : 'Helio G81 Entry';
    ramGb = price >= 5500 ? 6 : 4;
    storageGb = price >= 5500 ? 128 : 64;
    refreshHz = price >= 6000 ? 90 : 60;
    bootDelayMs = price >= 5500 ? 520 : 720;
    appLaunchDelayMs = price >= 5500 ? 220 : 300;
    maxRecentApps = 2;
    signalLabel = price >= 6500 ? '5G' : '4G';
    cameraGradeTh = '1080p 30fps';
    streamBonusPct = 0;
    batteryDrainPerHour = 6.0;
    performanceScore = Math.min(42, Math.round(22 + (price / 8000) * 20));
    speedSummaryTh = 'เครื่องประหยัด · เปิดแอปช้าและสลับแอปได้น้อย';
  } else if (phone.tierTh === 'ระดับกลาง') {
    chipName = brand.includes('apple') ? 'Apple A16 Bionic' : 'Dimensity 8300 Ultra';
    ramGb = 8;
    storageGb = 256;
    refreshHz = model.includes('rog') || brand.includes('rog') || brand.includes('redmagic') ? 165 : 120;
    bootDelayMs = 260;
    appLaunchDelayMs = 115;
    maxRecentApps = 4;
    signalLabel = '5G';
    cameraGradeTh = '4K 30fps OIS';
    streamBonusPct = 10;
    batteryDrainPerHour = 4.8;
    performanceScore = Math.min(72, Math.round(50 + ((price - 8000) / 17000) * 22));
    speedSummaryTh = 'ระดับกลาง · ลื่นไหล 120Hz สลับแอปไว';
  } else if (phone.tierTh === 'เรือธง') {
    chipName = brand.includes('apple')
      ? 'Apple A19 Pro'
      : brand.includes('asus') || brand.includes('rog') || brand.includes('redmagic')
      ? 'Snapdragon 8 Elite OC'
      : 'Snapdragon 8 Elite';
    ramGb = 12;
    storageGb = 512;
    refreshHz = model.includes('rog') || brand.includes('asus') || brand.includes('rog') || brand.includes('redmagic') ? 165 : 120;
    bootDelayMs = 90;
    appLaunchDelayMs = 0;
    maxRecentApps = 6;
    signalLabel = '5G+';
    cameraGradeTh = '4K 60fps ProRAW';
    streamBonusPct = 24;
    batteryDrainPerHour = 3.9;
    performanceScore = Math.min(92, Math.round(78 + ((price - 25000) / 35000) * 14));
    speedSummaryTh = 'เรือธง · เปิดแอปทันที 0ms ไร้หน่วง';
  } else if (phone.tierTh === 'อัลตร้า') {
    chipName = brand.includes('apple') ? 'Apple A19 Pro Max' : 'Snapdragon 8 Elite Gen 5';
    ramGb = 16;
    storageGb = 1024;
    refreshHz = model.includes('rog') || brand.includes('asus') || brand.includes('rog') || brand.includes('redmagic') ? 165 : 144;
    bootDelayMs = 0;
    appLaunchDelayMs = 0;
    maxRecentApps = 8;
    signalLabel = '5G+';
    cameraGradeTh = '8K Cinema Dolby Vision';
    streamBonusPct = 36;
    batteryDrainPerHour = 3.4;
    performanceScore = 96;
    speedSummaryTh = 'Ultra Flagship · เปิดทันที + หลายแอปพร้อมกัน';
  } else {
    // ลักชัวรีสั่งทำ (Vertu / Caviar Gold)
    chipName = 'Custom Titanium Secure SoC';
    ramGb = 24;
    storageGb = 2048;
    refreshHz = 144;
    bootDelayMs = 0;
    appLaunchDelayMs = 0;
    maxRecentApps = 8;
    signalLabel = '5G+';
    cameraGradeTh = '8K Cinema + Satellite VIP';
    streamBonusPct = 50;
    batteryDrainPerHour = 2.8;
    performanceScore = 100;
    speedSummaryTh = 'Luxury VIP · เร็วสุดขีด + บารมีสังคมสูงสุด';
  }

  return {
    osName,
    osVersion,
    chipName,
    ramGb,
    storageGb,
    refreshHz,
    notchStyle,
    bootDelayMs,
    appLaunchDelayMs,
    maxRecentApps,
    signalLabel,
    cameraGradeTh,
    streamBonusPct,
    batteryDrainPerHour,
    performanceScore,
    speedSummaryTh,
    isBudgetSlow: appLaunchDelayMs >= 200,
  };
}

const SSD_TIERS = [
  { readMbSec: 540, bootMs: 1150, labelTh: 'SATA III SSD 540 MB/s' },
  { readMbSec: 3500, bootMs: 720, labelTh: 'NVMe Gen3 3,500 MB/s' },
  { readMbSec: 7400, bootMs: 420, labelTh: 'NVMe Gen4 7,400 MB/s' },
  { readMbSec: 14500, bootMs: 210, labelTh: 'PCIe Gen5 14,500 MB/s' },
  { readMbSec: 28000, bootMs: 110, labelTh: 'RAID-0 Gen5 28,000 MB/s' },
] as const;

/**
 * Pure deterministic Desktop PC OS telemetry & capability profile derived from 10 PC parts.
 * Drives BIOS/OS boot speed, window multitasking RAM usage, OBS output bitrate/resolution,
 * benchmark scores (CineBench / 3DMark), and smart Thai bottleneck recommendations.
 */
export function computePcOsProfile(
  rig: PcRigState | undefined,
  openWindowCount: number,
  isStreaming: boolean,
  isBenchmarking: boolean
): PcOsProfile {
  const r = { ...DEFAULT_PC_RIG, ...(rig ?? {}) };
  const specs = derivePcHardwareSpecs(r);
  const cpuLv = clampTier(r.cpu);
  const gpuLv = clampTier(r.gpu);
  const ramLv = clampTier(r.ram);
  const ssdLv = clampTier(r.ssd);
  const mbLv = clampTier(r.motherboard);
  const coolLv = clampTier(r.cooling);
  const camLv = clampTier(r.camera);
  const micLv = clampTier(r.mic);

  const ssd = SSD_TIERS[ssdLv];
  // CPU slightly speeds up POST/OS init on top of SSD read speed
  const bootDelayMs = Math.max(90, Math.round(ssd.bootMs - cpuLv * 25));
  const appLaunchDelayMs = Math.max(0, Math.round(240 - ssdLv * 45 - cpuLv * 20));

  // Real RAM usage from OS kernel + open desktop windows + stream/benchmark workload
  const safeWindows = Math.max(0, Math.floor(openWindowCount));
  const baseOsRamGb = 3.2;
  const windowRamGb = safeWindows * 1.45;
  const workloadRamGb = (isStreaming ? 3.6 : 0) + (isBenchmarking ? 5.2 : 0);
  const ramUsedGb = Math.min(specs.ramGb, Math.round((baseOsRamGb + windowRamGb + workloadRamGb) * 10) / 10);
  const ramUsagePct = Math.min(100, Math.round((ramUsedGb / specs.ramGb) * 100));

  const maxSmoothWindows = Math.max(2, Math.min(8, Math.floor((specs.ramGb - 2.5) / 1.8)));
  const isRamConstrained = ramUsagePct >= 85 || safeWindows > maxSmoothWindows;

  // OBS Streaming resolution, bitrate & dropped frames scaled by GPU + CPU + Camera + Mic
  const streamPower = gpuLv * 2 + cpuLv * 1.5 + camLv * 1.5 + micLv * 0.8;
  let streamMaxRes: PcOsProfile['streamMaxRes'] = '720p30';
  let streamBitrateKbps = 3500;
  if (streamPower >= 17) {
    streamMaxRes = '4K60 HDR';
    streamBitrateKbps = 24000;
  } else if (streamPower >= 11) {
    streamMaxRes = '1440p60';
    streamBitrateKbps = 12000;
  } else if (streamPower >= 5.5) {
    streamMaxRes = '1080p60';
    streamBitrateKbps = 6500;
  }

  const streamDroppedFramesPct = isRamConstrained
    ? Math.min(18, 4 + Math.max(0, safeWindows - maxSmoothWindows) * 3)
    : gpuLv === 0 && isStreaming
    ? 4.5
    : 0;

  const streamIncomeMult =
    Math.round((1 + gpuLv * 0.22 + cpuLv * 0.14 + camLv * 0.28 + micLv * 0.22 + clampTier(r.chairDesk) * 0.14) * 100) /
    100;

  // Deterministic CineBench R24 (CPU) & 3DMark TimeSpy (GPU) scores
  const cinebenchBase = [420, 1180, 1620, 2450, 4120][cpuLv];
  const cinebenchScore = Math.round(cinebenchBase * (1 + ramLv * 0.04 + coolLv * 0.03));

  const threeDMarkBase = [3450, 11800, 19600, 31400, 46800][gpuLv];
  const threeDMarkScore = Math.round(threeDMarkBase * (1 + cpuLv * 0.05 + mbLv * 0.02));

  // Overall tier label & smart bottleneck detection
  const avgLv = (cpuLv + gpuLv + ramLv + ssdLv + coolLv) / 5;
  const overallTierTh =
    avgLv >= 3.6
      ? 'S-Tier Studio Workstation'
      : avgLv >= 2.5
      ? 'Pro Creator / 4K Gaming Rig'
      : avgLv >= 1.3
      ? 'Mid-Range Streamer PC'
      : 'Entry Office / Starter PC';

  let bottleneckTipTh = 'ฮาร์ดแวร์สมดุลดีเยี่ยม พร้อมลุยเกม 4K และไลฟ์สตรีมเต็มกำลัง';
  if (coolLv + 1 < Math.max(cpuLv, gpuLv)) {
    bottleneckTipTh = 'ชุดระบายความร้อนต่ำกว่า CPU/GPU — แนะนำอัปเกรด Cooling เพื่อกันเครื่องร้อนลดสปีด';
  } else if (mbLv + 1 < gpuLv) {
    bottleneckTipTh = 'PSU/เมนบอร์ดจ่ายไฟตึงมือ — ควรอัปเกรด Motherboard & PSU รองรับการ์ดจอแรง';
  } else if (ssdLv < 2 && (cpuLv >= 2 || gpuLv >= 2)) {
    bottleneckTipTh = 'SSD ยังช้าทำให้เปิดเครื่องและโหลดโปรแกรมหน่วง — อัปเกรด NVMe Gen4/Gen5 จะบูตไวขึ้นมาก';
  } else if (ramLv === 0) {
    bottleneckTipTh = 'RAM 8GB ตึงเมื่อเปิดหลายหน้าต่างพร้อม OBS — แนะนำอัปเกรดเป็น 16GB–32GB';
  } else if (gpuLv < cpuLv) {
    bottleneckTipTh = 'การ์ดจอตามหลัง CPU — อัปเกรด GPU เพื่อดัน FPS และสตรีมภาพคมชัดขึ้น';
  }

  return {
    osName: avgLv >= 2.5 ? 'BangkokOS Pro Workstation' : 'BangkokOS 11 Home',
    osBuild: 'v6.5 LTS',
    bootDelayMs,
    appLaunchDelayMs,
    ssdReadMbSec: ssd.readMbSec,
    ssdLabelTh: ssd.labelTh,
    ramTotalGb: specs.ramGb,
    ramUsedGb,
    ramUsagePct,
    maxSmoothWindows,
    isRamConstrained,
    streamMaxRes,
    streamBitrateKbps,
    streamDroppedFramesPct,
    streamIncomeMult,
    cinebenchScore,
    threeDMarkScore,
    overallTierTh,
    bottleneckTipTh,
  };
}
