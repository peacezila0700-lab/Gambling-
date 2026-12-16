import { secureRandom } from './rng';

/**
 * Evolution Ice Fishing Live Game Show Engine:
 * - Authentic 53-segment Arctic Money Wheel (Leaf 1, Leaf 2 + 3 Fish Bonus segments)
 * - Random Arctic Multiplier Boosts (2x to 10x) on segments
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
    labelTh: 'บ่อปลาฟ้า (Lil\' Blues)',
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

/** 53-segment wheel: 23 Leaf1, 20 Leaf2, 5 Lil' Blues, 3 Big Oranges, 2 Huge Reds */
export const ICE_FISHING_SEGMENTS: readonly IceFishingSpot[] = (() => {
  const segs: IceFishingSpot[] = [];
  const bonuses: IceFishingSpot[] = [
    'hugeReds', 'lilBlues', 'bigOranges', 'lilBlues', 'lilBlues',
    'bigOranges', 'lilBlues', 'hugeReds', 'bigOranges', 'lilBlues',
  ];
  for (let i = 0; i < 53; i++) {
    if (i % 5 === 0 && bonuses.length > 0 && i < 50) {
      segs.push(bonuses.shift()!);
    } else {
      segs.push(i % 2 === 0 ? 'leaf1' : 'leaf2');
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
  const shuffled: IceFishingSpot[] = ['leaf1', 'leaf2', 'lilBlues', 'bigOranges', 'hugeReds'];
  const count = 1 + Math.floor(rng() * 3);
  const multPool = [2, 3, 4, 5, 7, 10];
  const map: IceBoosterMap = {};
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  for (let i = 0; i < count; i++) {
    map[shuffled[i]] = multPool[Math.floor(rng() * multPool.length)];
  }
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
      { name: 'ปลาทราウトน้ำแข็ง', mult: 4 },
      { name: 'ปลาแซลมอนฟ้า', mult: 8 },
      { name: 'ปลาซาร์ดีนผลึก', mult: 12 },
      { name: 'ปลากะพงอาร์กติก', mult: 18 },
      { name: 'ปลานิลเงิน', mult: 25 },
      { name: 'ปลามังกรฟ้า', mult: 50 },
    ],
    bigOranges: [
      { name: 'ปลาคาร์ปทอง', mult: 10 },
      { name: 'ปลาปักเป้าส้ม', mult: 15 },
      { name: 'ปลาเรนโบว์ส้ม', mult: 25 },
      { name: 'ปลาซาลาแมนเดอร์', mult: 40 },
      { name: 'ปลากะพงไฟ', mult: 75 },
      { name: 'ราชันย์ปลาส้ม', mult: 120 },
    ],
    hugeReds: [
      { name: 'ปลาหมึกยักษ์แดง', mult: 25 },
      { name: 'ปลากระโทงแดง', mult: 50 },
      { name: 'ฉลามอาร์กติก', mult: 80 },
      { name: 'ปลาวาฬคริมสัน', mult: 150 },
      { name: 'ปูยักษ์คิงแครบ', mult: 250 },
      { name: 'พญานาคน้ำแข็ง', mult: 500 },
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
