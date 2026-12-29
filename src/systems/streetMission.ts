import { HANDCRAFTED_SPLINE_ROADS } from '../engine/handcraftedRoads';

export type StreetGigType =
  | 'taxi_vip'
  | 'express_delivery'
  | 'street_race'
  | 'delivery_3d'
  | 'taxi_vip_3d'
  | 'touge_time_attack';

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
  /** Optional multi-stage route for 3D delivery / VIP taxi / Touge Time Attack */
  stageIndex?: number;
  totalStages?: number;
  waypoints?: RoadCheckpoint[];
}

export interface StreetGigArrivalResult {
  arrived: boolean;
  /** True when player reached an intermediate checkpoint and gig continues to next stage */
  stageAdvanced?: boolean;
  updatedGig?: StreetGigState;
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
  delivery_3d: {
    titleTh: '🛵 ไรเดอร์ด่วน 3D (รับ→ส่ง)',
    baseMin: 2400,
    perMeter: 26,
    speedMps: 7.5,
  },
  taxi_vip_3d: {
    titleTh: '🚕 แท็กซี่ VIP 3D (รับแขก→ส่ง)',
    baseMin: 3200,
    perMeter: 32,
    speedMps: 8.5,
  },
  touge_time_attack: {
    titleTh: '⛰️ Touge Time Attack (เขาใหญ่ 8 โค้ง)',
    baseMin: 6500,
    perMeter: 24,
    speedMps: 16.0,
  },
};

export function getTougeCheckpoints(): RoadCheckpoint[] {
  const touge = HANDCRAFTED_SPLINE_ROADS.find((r) => r.id === 'bkk_touge_pass');
  if (!touge || touge.samples.length < 3) {
    return [
      { id: 'touge_1', labelTh: 'ตีนเขาทางขึ้น Touge', x: -380, z: -420 },
      { id: 'touge_2', labelTh: 'โค้งกลางเขา hairpin', x: -510, z: -560 },
      { id: 'touge_3', labelTh: 'ยอดเขา Touge Summit', x: -640, z: -670 },
    ];
  }
  const indices = [
    Math.floor(touge.samples.length * 0.15),
    Math.floor(touge.samples.length * 0.42),
    Math.floor(touge.samples.length * 0.72),
    touge.samples.length - 1,
  ];
  const labels = ['โค้งแรกทางขึ้น Touge', 'โค้งเอสกลางเขา (S-Bend)', 'แฮร์พินสันเขา', 'เส้นชัยยอดเขา Touge Summit'];
  return indices.map((pi, idx) => {
    const pt = touge.samples[Math.min(touge.samples.length - 1, pi)];
    return {
      id: `touge_cp_${idx + 1}`,
      labelTh: labels[idx] ?? `เช็คพอยต์ ${idx + 1}`,
      x: Math.round(pt.x),
      z: Math.round(pt.z),
    };
  });
}

export function startStreetGig(
  type: StreetGigType,
  playerX: number,
  playerZ: number,
  prevCombo = 0,
  completedCount = 0,
  rng: () => number = Math.random
): StreetGigState {
  const meta = GIG_META[type];

  if (type === 'touge_time_attack') {
    const cps = getTougeCheckpoints();
    const first = cps[0];
    const totalDist = cps.reduce((sum, cp, i) => {
      if (i === 0) return sum + Math.hypot(cp.x - playerX, cp.z - playerZ);
      return sum + Math.hypot(cp.x - cps[i - 1].x, cp.z - cps[i - 1].z);
    }, 0);
    const distM = Math.max(200, Math.round(totalDist));
    const timeLimitSec = Math.max(70, Math.min(160, Math.round(distM / meta.speedMps + 35)));
    return {
      id: `gig_${type}_${Date.now()}`,
      type,
      titleTh: meta.titleTh,
      destinationTh: `[1/${cps.length}] ${first.labelTh}`,
      targetX: first.x,
      targetZ: first.z,
      distanceStartM: distM,
      baseRewardThb: Math.floor(meta.baseMin + distM * meta.perMeter),
      timeLimitSec,
      timeLeftSec: timeLimitSec,
      combo: prevCombo,
      completedCount,
      stageIndex: 0,
      totalStages: cps.length,
      waypoints: cps,
    };
  }

  if (type === 'delivery_3d' || type === 'taxi_vip_3d') {
    const pickupPool = ROAD_CHECKPOINTS.filter((cp) => Math.hypot(cp.x - playerX, cp.z - playerZ) >= 40);
    const pList = pickupPool.length > 0 ? pickupPool : ROAD_CHECKPOINTS;
    const pickupIdx = Math.floor(rng() * pList.length) % pList.length;
    const pickup = pList[pickupIdx];

    const dropPool = ROAD_CHECKPOINTS.filter(
      (cp) => cp.id !== pickup.id && Math.hypot(cp.x - pickup.x, cp.z - pickup.z) >= 68
    );
    const dList = dropPool.length > 0 ? dropPool : ROAD_CHECKPOINTS.filter((c) => c.id !== pickup.id);
    const drop = dList[Math.floor(rng() * dList.length) % dList.length];

    const waypoints: RoadCheckpoint[] = [
      { ...pickup, labelTh: type === 'delivery_3d' ? `รับออเดอร์: ${pickup.labelTh}` : `รับผู้โดยสาร VIP: ${pickup.labelTh}` },
      { ...drop, labelTh: type === 'delivery_3d' ? `ส่งถึงลูกค้า: ${drop.labelTh}` : `ส่งแขกถึงหมาย: ${drop.labelTh}` },
    ];
    const distM = Math.max(
      90,
      Math.round(Math.hypot(pickup.x - playerX, pickup.z - playerZ) + Math.hypot(drop.x - pickup.x, drop.z - pickup.z))
    );
    const timeLimitSec = Math.max(45, Math.min(120, Math.round(distM / meta.speedMps + 25)));
    return {
      id: `gig_${type}_${Date.now()}_${pickupIdx}`,
      type,
      titleTh: meta.titleTh,
      destinationTh: `[1/2] ${waypoints[0].labelTh}`,
      targetX: waypoints[0].x,
      targetZ: waypoints[0].z,
      distanceStartM: distM,
      baseRewardThb: Math.floor(meta.baseMin + distM * meta.perMeter),
      timeLimitSec,
      timeLeftSec: timeLimitSec,
      combo: prevCombo,
      completedCount,
      stageIndex: 0,
      totalStages: 2,
      waypoints,
    };
  }

  const candidates = ROAD_CHECKPOINTS.filter((cp) => Math.hypot(cp.x - playerX, cp.z - playerZ) >= 52);
  const pool = candidates.length > 0 ? candidates : ROAD_CHECKPOINTS;
  const idx = Math.floor(rng() * pool.length) % pool.length;
  const target = pool[idx];

  const distM = Math.max(40, Math.round(Math.hypot(target.x - playerX, target.z - playerZ)));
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

  // Advance multi-stage waypoints before final completion payout
  if (gig.waypoints && gig.waypoints.length > 1) {
    const curStage = gig.stageIndex ?? 0;
    if (curStage < gig.waypoints.length - 1) {
      const nextStage = curStage + 1;
      const nextCp = gig.waypoints[nextStage];
      const updatedGig: StreetGigState = {
        ...gig,
        stageIndex: nextStage,
        destinationTh: `[${nextStage + 1}/${gig.waypoints.length}] ${nextCp.labelTh}`,
        targetX: nextCp.x,
        targetZ: nextCp.z,
        timeLeftSec: Math.min(gig.timeLimitSec, gig.timeLeftSec + 14),
      };
      return {
        arrived: false,
        stageAdvanced: true,
        updatedGig,
        payoutThb: 0,
        speedBonusThb: 0,
        comboMultiplier: 1,
        nextCombo: gig.combo,
        messageTh: `✅ ผ่านจุดที่ ${curStage + 1}/${gig.waypoints.length}! มุ่งหน้าไป ${nextCp.labelTh} (+14s)`,
      };
    }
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
