export type StreetGigType = 'taxi_vip' | 'express_delivery' | 'street_race';

export interface RoadCheckpoint {
  id: string;
  labelTh: string;
  x: number;
  z: number;
}

export interface StreetGigState {
  id: string;
  type: StreetGigType;
  titleTh: string;
  destinationTh: string;
  targetX: number;
  targetZ: number;
  distanceStartM: number;
  baseRewardThb: number;
  timeLimitSec: number;
  timeLeftSec: number;
  combo: number;
  completedCount: number;
}

export interface StreetGigArrivalResult {
  arrived: boolean;
  payoutThb: number;
  speedBonusThb: number;
  comboMultiplier: number;
  nextCombo: number;
  messageTh: string;
}

/**
 * Guaranteed open road-intersection checkpoints matching the rebuilt 5x5 road grid
 * (NS X = -140, -70, 0, 70, 102; EW Z = -140, -70, 0, 70, 140).
 */
export const ROAD_CHECKPOINTS: RoadCheckpoint[] = [
  { id: 'sathorn_north', labelTh: 'สี่แยกสาทรเหนือ–สีลม', x: 0, z: -70 },
  { id: 'asoke_south', labelTh: 'แยกอโศก–สุขุมวิท', x: 0, z: 70 },
  { id: 'thonglor_plaza', labelTh: 'ทองหล่อ ไนท์ไลฟ์ พลาซ่า', x: 70, z: 0 },
  { id: 'klongtoey_west', labelTh: 'ห้าแยกคลองเตยตะวันตก', x: -70, z: 0 },
  { id: 'miami_beach_main', labelTh: 'ถนนเลียบหาด Miami–Pattaya', x: 102, z: 0 },
  { id: 'beach_yacht_club', labelTh: 'ท่าเรือยอชต์คลับ ริมหาดเหนือ', x: 102, z: -70 },
  { id: 'beach_sunset_pier', labelTh: 'สะพานปลาซันเซ็ต ริมหาดใต้', x: 102, z: 70 },
  { id: 'luxury_mansion_n', labelTh: 'ย่านเพนต์เฮาส์หรู ฝั่งเหนือ', x: 70, z: -70 },
  { id: 'luxury_avenue_s', labelTh: 'อเวนิวช็อปปิ้ง ฝั่งใต้', x: 70, z: 70 },
  { id: 'slum_market_nw', labelTh: 'ตลาดสดชุมชน ฝั่งตะวันตก', x: -70, z: -70 },
  { id: 'warehouse_sw', labelTh: 'โกดังท่าเรือ ฝั่งตะวันตกเฉียงใต้', x: -70, z: 70 },
  { id: 'expressway_north', labelTh: 'ทางด่วนสายเหนือ (BTS ปลายทาง)', x: 0, z: -136 },
  { id: 'expressway_south', labelTh: 'ทางด่วนสายใต้ (สะพานแขวน)', x: 0, z: 136 },
  { id: 'west_ring_road', labelTh: 'ถนนวงแหวนตะวันตก', x: -136, z: 0 },
];

const GIG_META: Record<StreetGigType, { titleTh: string; baseMin: number; perMeter: number; speedMps: number }> = {
  taxi_vip: {
    titleTh: '🚕 รับส่งผู้โดยสาร VIP',
    baseMin: 1800,
    perMeter: 28,
    speedMps: 6.5,
  },
  express_delivery: {
    titleTh: '🛵 ส่งอาหาร & พัสดุด่วน',
    baseMin: 1400,
    perMeter: 22,
    speedMps: 6.0,
  },
  street_race: {
    titleTh: '🏁 เช็คพอยต์ซิ่งสตรีทเรซ',
    baseMin: 2800,
    perMeter: 38,
    speedMps: 10.5,
  },
};

export function startStreetGig(
  type: StreetGigType,
  playerX: number,
  playerZ: number,
  prevCombo = 0,
  completedCount = 0,
  rng: () => number = Math.random
): StreetGigState {
  const candidates = ROAD_CHECKPOINTS.filter((cp) => Math.hypot(cp.x - playerX, cp.z - playerZ) >= 52);
  const pool = candidates.length > 0 ? candidates : ROAD_CHECKPOINTS;
  const idx = Math.floor(rng() * pool.length) % pool.length;
  const target = pool[idx];

  const distM = Math.max(40, Math.round(Math.hypot(target.x - playerX, target.z - playerZ)));
  const meta = GIG_META[type];
  const baseRewardThb = Math.floor(meta.baseMin + distM * meta.perMeter);
  const timeLimitSec = Math.max(22, Math.min(75, Math.round(distM / meta.speedMps + 18)));

  return {
    id: `gig_${type}_${Date.now()}_${idx}`,
    type,
    titleTh: meta.titleTh,
    destinationTh: target.labelTh,
    targetX: target.x,
    targetZ: target.z,
    distanceStartM: distM,
    baseRewardThb,
    timeLimitSec,
    timeLeftSec: timeLimitSec,
    combo: prevCombo,
    completedCount,
  };
}

export function checkStreetGigArrival(
  gig: StreetGigState,
  playerX: number,
  playerZ: number,
  arrivalRadius = 10.5
): StreetGigArrivalResult {
  const dist = Math.hypot(playerX - gig.targetX, playerZ - gig.targetZ);
  if (dist > arrivalRadius) {
    return {
      arrived: false,
      payoutThb: 0,
      speedBonusThb: 0,
      comboMultiplier: 1,
      nextCombo: gig.combo,
      messageTh: '',
    };
  }

  const nextCombo = gig.combo + 1;
  const comboMultiplier = Math.min(2.5, 1 + (nextCombo - 1) * 0.25);
  const timeRatio = Math.max(0, Math.min(1, gig.timeLeftSec / Math.max(1, gig.timeLimitSec)));
  const speedBonusThb = Math.floor(gig.baseRewardThb * timeRatio * 0.45);
  const payoutThb = Math.floor((gig.baseRewardThb + speedBonusThb) * comboMultiplier);

  return {
    arrived: true,
    payoutThb,
    speedBonusThb,
    comboMultiplier,
    nextCombo,
    messageTh: `${gig.titleTh} ถึง ${gig.destinationTh}! รับ ฿${payoutThb.toLocaleString('th-TH')} (คอมโบ x${comboMultiplier.toFixed(2)})`,
  };
}

/**
 * Pure drift reward formula: rewards players who hold controlled drifts at speed
 * using the handbrake physics system.
 */
export function computeDriftPayout(driftSeconds: number, peakSpeedKmH: number): number {
  if (driftSeconds < 0.85 || peakSpeedKmH < 24) return 0;
  const speedFactor = Math.min(2.8, peakSpeedKmH / 45);
  const raw = driftSeconds * 320 * speedFactor;
  return Math.min(4500, Math.max(150, Math.floor(raw / 50) * 50));
}
