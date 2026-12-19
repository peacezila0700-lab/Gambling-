import { secureRandom } from './rng';

/**
 * Evolution Ice Fishing Live Game Show Engine:
 * - Authentic 53-segment Arctic Money Wheel (24 Leaf1, 16 Leaf2, 8 Lil' Blues, 4 Big Oranges, 1 Huge Red)
 * - Calibrated Arctic Multiplier Boosts (96.2%-97.4% RTP across every bet spot)
 * - Interactive 3-tier Fish Pond Bonus (Lil' Blues, Big Oranges, Huge Reds)
 */

export type IceFishingSpot = 'leaf1' | 'leaf2' | 'lilBlues' | 'bigOranges' | 'hugeReds';

export interface IceSpotConfig {
  id: IceFishingSpot;
  labelTh: string;
  shortLabel: string;
  color: string;
  textColor: string;
  baseOdds: number;
  isBonus: boolean;
}

export const ICE_SPOT_CONFIGS: Record<IceFishingSpot, IceSpotConfig> = {
  leaf1: {
    id: 'leaf1',
    labelTh: 'ใบไม้ 1',
    shortLabel: '1',
    color: '#0EA5E9',
    textColor: '#FFFFFF',
    baseOdds: 1,
    isBonus: false,
  },
  leaf2: {
    id: 'leaf2',
    labelTh: 'ใบไม้ 2',
    shortLabel: '2',
    color: '#2563EB',
    textColor: '#FFFFFF',
    baseOdds: 2,
    isBonus: false,
  },
  lilBlues: {
    id: 'lilBlues',
    labelTh: "บ่อปลาฟ้า (Lil' Blues)",
    shortLabel: 'ปลาฟ้า',
    color: '#38BDF8',
    textColor: '#0B0F13',
    baseOdds: 0,
    isBonus: true,
  },
  bigOranges: {
    id: 'bigOranges',
    labelTh: 'บ่อปลาส้ม (Big Oranges)',
    shortLabel: 'ปลาส้ม',
    color: '#F97316',
    textColor: '#FFFFFF',
    baseOdds: 0,
    isBonus: true,
  },
  hugeReds: {
    id: 'hugeReds',
    labelTh: 'บ่อปลายักษ์แดง (Huge Reds)',
    shortLabel: 'ปลาแดง',
    color: '#EF4444',
    textColor: '#FFFFFF',
    baseOdds: 0,
    isBonus: true,
  },
};

/** 53-segment wheel: 24 Leaf1, 16 Leaf2, 8 Lil' Blues, 4 Big Oranges, 1 Huge Reds */
export const ICE_FISHING_SEGMENTS: readonly IceFishingSpot[] = (() => {
  const segs: IceFishingSpot[] = Array<IceFishingSpot>(53).fill('leaf1');
  // Place 1 Huge Red at top, 4 Big Oranges evenly, 8 Lil' Blues evenly, 16 Leaf2 evenly, rest Leaf1
  segs[0] = 'hugeReds';
  for (const idx of [7, 20, 33, 46]) segs[idx] = 'bigOranges';
  for (const idx of [3, 10, 17, 24, 30, 37, 43, 50]) segs[idx] = 'lilBlues';
  let leaf2Placed = 0;
  for (let i = 1; i < 53 && leaf2Placed < 16; i += 2) {
    if (segs[i] === 'leaf1') {
      segs[i] = 'leaf2';
      leaf2Placed += 1;
    }
  }
  for (let i = 0; i < 53 && leaf2Placed < 16; i++) {
    if (segs[i] === 'leaf1') {
      segs[i] = 'leaf2';
      leaf2Placed += 1;
    }
  }
  return segs;
})();

export type IceFishingBets = Record<IceFishingSpot, number>;

export const EMPTY_ICE_BETS: IceFishingBets = {
  leaf1: 0,
  leaf2: 0,
  lilBlues: 0,
  bigOranges: 0,
  hugeReds: 0,
};

export type IceBoosterMap = Partial<Record<IceFishingSpot, number>>;

export function drawIceBoosters(rng: () => number = secureRandom): IceBoosterMap {
  const map: IceBoosterMap = {};
  const multPool = [2, 3, 4, 5]; // mean 3.5 -> E[M-1] = 2.5
  // Calibrated per-spot boost probabilities matching 96.2%-97.4% RTP
  if (rng() < 0.056) map.leaf1 = multPool[Math.floor(rng() * multPool.length)];
  if (rng() < 0.04) map.leaf2 = multPool[Math.floor(rng() * multPool.length)];
  if (rng() < 0.036) map.lilBlues = multPool[Math.floor(rng() * multPool.length)];
  if (rng() < 0.032) map.bigOranges = multPool[Math.floor(rng() * multPool.length)];
  if (rng() < 0.03) map.hugeReds = multPool[Math.floor(rng() * multPool.length)];
  return map;
}

export interface IceFishCatch {
  holeIndex: number;
  fishNameTh: string;
  multiplier: number;
  isAllCatch?: boolean;
}

export function generateIcePondHoles(
  pond: 'lilBlues' | 'bigOranges' | 'hugeReds',
  booster: number,
  rng: () => number = secureRandom
): IceFishCatch[] {
  const pools: Record<typeof pond, Array<{ name: string; mult: number }>> = {
    lilBlues: [
      { name: 'ปลาเทราต์น้ำแข็ง', mult: 2 },
      { name: 'ปลาแซลมอนฟ้า', mult: 3 },
      { name: 'ปลาซาร์ดีนผลึก', mult: 4 },
      { name: 'ปลากะพงอาร์กติก', mult: 5 },
      { name: 'ปลานิลเงิน', mult: 7 },
      { name: 'ปลามังกรฟ้า', mult: 9 },
    ],
    bigOranges: [
      { name: 'ปลาคาร์ปทอง', mult: 4 },
      { name: 'ปลาปักเป้าส้ม', mult: 6 },
      { name: 'ปลาเรนโบว์ส้ม', mult: 9 },
      { name: 'ปลาซาลาแมนเดอร์', mult: 11 },
      { name: 'ปลากะพงไฟ', mult: 15 },
      { name: 'ราชันย์ปลาส้ม', mult: 21 },
    ],
    hugeReds: [
      { name: 'ปลาหมึกยักษ์แดง', mult: 25 },
      { name: 'ปลากระโทงแดง', mult: 30 },
      { name: 'ฉลามอาร์กติก', mult: 38 },
      { name: 'ปลาวาฬคริมสัน', mult: 48 },
      { name: 'ปูยักษ์คิงแครบ', mult: 60 },
      { name: 'พญานาคน้ำแข็ง', mult: 80 },
    ],
  };

  const picked = [...pools[pond]];
  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }
  return picked.map((item, idx) => ({
    holeIndex: idx,
    fishNameTh: item.name,
    multiplier: item.mult * Math.max(1, booster),
  }));
}

export function settleIceLeaf(
  spot: 'leaf1' | 'leaf2',
  bets: IceFishingBets,
  boosters: IceBoosterMap
): number {
  const stake = bets[spot];
  if (stake <= 0) return 0;
  const base = ICE_SPOT_CONFIGS[spot].baseOdds;
  const mult = boosters[spot] ?? 1;
  return stake * (1 + base * mult);
}

export function settleIceFishBonus(
  spot: 'lilBlues' | 'bigOranges' | 'hugeReds',
  bets: IceFishingBets,
  fishMultiplier: number
): number {
  const stake = bets[spot];
  if (stake <= 0) return 0;
  return stake * (1 + fishMultiplier);
}
