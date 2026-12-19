import { secureRandom } from './rng';

export type WheelSpot = '1' | '2' | '5' | '10' | 'coinflip' | 'cashhunt' | 'pachinko' | 'tycoon';

export interface WheelSegmentDef {
  id: WheelSpot;
  label: string;
  color: string;
  textColor: string;
}

export const WHEEL_SPOTS: Record<WheelSpot, WheelSegmentDef> = {
  '1': { id: '1', label: '1', color: '#3B82F6', textColor: '#FFFFFF' },
  '2': { id: '2', label: '2', color: '#EAB308', textColor: '#0B0F13' },
  '5': { id: '5', label: '5', color: '#EC4899', textColor: '#FFFFFF' },
  '10': { id: '10', label: '10', color: '#8B5CF6', textColor: '#FFFFFF' },
  coinflip: { id: 'coinflip', label: 'เหรียญ', color: '#0284C7', textColor: '#FFFFFF' },
  cashhunt: { id: 'cashhunt', label: 'ล่าขุมทรัพย์', color: '#16A34A', textColor: '#FFFFFF' },
  pachinko: { id: 'pachinko', label: 'ปาจิงโกะ', color: '#A855F7', textColor: '#FFFFFF' },
  tycoon: { id: 'tycoon', label: 'เซียนเศรษฐี', color: '#DC2626', textColor: '#FFFFFF' },
};

/** Authentic 54-segment Evolution Crazy Time / Money Wheel distribution (21x1, 13x2, 7x5, 4x10, 4xcoinflip, 2xcashhunt, 2xpachinko, 1xtycoon) */
export const CRAZY_WHEEL_SEGMENTS: readonly WheelSpot[] = [
  'tycoon', '1', '2', '5', '1', '1', 'coinflip', '1', '5',
  '2', '10', '1', 'pachinko', '1', '2', '1', '5', '2',
  'cashhunt', '1', '2', '1', '10', '1', 'coinflip', '1', '2',
  '5', '1', '2', 'pachinko', '1', '5', '1', '10', '2',
  '1', 'cashhunt', '1', '2', '5', '1', '2', 'coinflip', '1',
  '10', '1', '2', '1', '5', '2', 'coinflip', '1', '2',
] as const;

export type CrazyWheelBets = Record<WheelSpot, number>;

export const EMPTY_WHEEL_BETS: CrazyWheelBets = {
  '1': 0,
  '2': 0,
  '5': 0,
  '10': 0,
  coinflip: 0,
  cashhunt: 0,
  pachinko: 0,
  tycoon: 0,
};

export interface TopSlotResult {
  spot: WheelSpot;
  multiplier: number;
  aligned: boolean;
}

const TOP_SLOT_BY_SPOT: Record<WheelSpot, { alignProb: number; multPool: readonly number[] }> = {
  '1': { alignProb: 0.72, multPool: [4, 6, 6, 7, 9] },
  '2': { alignProb: 0.68, multPool: [5, 6, 7, 8, 9] },
  '5': { alignProb: 0.64, multPool: [3, 4, 5, 5, 6] },
  '10': { alignProb: 0.56, multPool: [2, 3, 4, 5, 6] },
  coinflip: { alignProb: 0.48, multPool: [2, 3, 4, 5] },
  cashhunt: { alignProb: 0.48, multPool: [2, 3, 4, 5] },
  pachinko: { alignProb: 0.48, multPool: [2, 3, 4, 5] },
  tycoon: { alignProb: 0.48, multPool: [2, 3, 4, 5] },
};

export function rollTopSlot(rng: () => number = secureRandom): TopSlotResult {
  const spots: WheelSpot[] = ['1', '2', '5', '10', 'coinflip', 'cashhunt', 'pachinko', 'tycoon'];
  const spot = spots[Math.floor(rng() * spots.length)];
  const cfg = TOP_SLOT_BY_SPOT[spot];
  const multiplier = cfg.multPool[Math.floor(rng() * cfg.multPool.length)];
  const aligned = rng() < cfg.alignProb;
  return { spot, multiplier, aligned };
}

export function spinCrazyWheel(rng: () => number = secureRandom): {
  segmentIndex: number;
  spot: WheelSpot;
  topSlot: TopSlotResult;
} {
  const segmentIndex = Math.floor(rng() * CRAZY_WHEEL_SEGMENTS.length);
  return {
    segmentIndex,
    spot: CRAZY_WHEEL_SEGMENTS[segmentIndex],
    topSlot: rollTopSlot(rng),
  };
}

export function isBonusSpot(spot: WheelSpot): boolean {
  return spot === 'coinflip' || spot === 'cashhunt' || spot === 'pachinko' || spot === 'tycoon';
}

export function settleNumberSpot(
  spot: '1' | '2' | '5' | '10',
  bets: CrazyWheelBets,
  topSlot: TopSlotResult
): number {
  const stake = bets[spot];
  if (stake <= 0) return 0;
  const baseOdds = Number(spot);
  const mult = topSlot.aligned && topSlot.spot === spot ? topSlot.multiplier : 1;
  return stake * (1 + baseOdds * mult);
}

export function settleBonusMultiplier(
  spot: 'coinflip' | 'cashhunt' | 'pachinko' | 'tycoon',
  bets: CrazyWheelBets,
  bonusMultiplier: number
): number {
  const stake = bets[spot];
  if (stake <= 0) return 0;
  return stake * (1 + bonusMultiplier);
}

export function rollCoinFlipBonus(topMult: number, rng: () => number = secureRandom): {
  redMult: number;
  blueMult: number;
} {
  const pool = [5, 7, 9, 10, 12, 15, 16];
  const pick = () => pool[Math.floor(rng() * pool.length)] * Math.max(1, topMult);
  return { redMult: pick(), blueMult: pick() };
}

export function getPachinkoSlots(topMult: number): number[] {
  return [8, 12, 15, 20, 45, 30, 24].map((v) => v * Math.max(1, topMult));
}

/** Generate authentic 108 hidden multipliers for the interactive Cash Hunt shooting gallery */
export function generateCashHuntTargets(topMult: number, rng: () => number = secureRandom): number[] {
  const mults: number[] = [];
  // 108 targets: mean 21.85 -> with Top Slot mean 1.15x, 2/54 * (1 + 21.85 * 1.15) = 96.77% RTP
  const weights: Array<[number, number]> = [
    [7, 12],
    [10, 16],
    [12, 15],
    [15, 16],
    [20, 16],
    [25, 13],
    [35, 9],
    [50, 6],
    [75, 3],
    [100, 2],
  ];
  for (const [val, count] of weights) {
    for (let i = 0; i < count; i++) mults.push(val);
  }
  for (let i = mults.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [mults[i], mults[j]] = [mults[j], mults[i]];
  }
  return mults.map((val) => val * Math.max(1, topMult));
}

/** Monopoly Live / เซียนเศรษฐี 12-tile circular board */
export interface TycoonBoardTile {
  nameTh: string;
  multiplier: number;
  kind: 'property' | 'chance' | 'hotel';
}

export const TYCOON_BOARD_TILES: readonly TycoonBoardTile[] = [
  { nameTh: 'จุดเริ่มต้น', multiplier: 2, kind: 'property' },
  { nameTh: 'สุขุมวิท', multiplier: 4, kind: 'property' },
  { nameTh: 'การ์ดเสี่ยงโชค', multiplier: 8, kind: 'chance' },
  { nameTh: 'สีลม', multiplier: 6, kind: 'property' },
  { nameTh: 'ทองหล่อ', multiplier: 10, kind: 'property' },
  { nameTh: 'โบนัส 2x', multiplier: 14, kind: 'chance' },
  { nameTh: 'เยาวราช', multiplier: 10, kind: 'property' },
  { nameTh: 'สาทร', multiplier: 15, kind: 'property' },
  { nameTh: 'โรงแรมหรู', multiplier: 22, kind: 'hotel' },
  { nameTh: 'อโศก', multiplier: 12, kind: 'property' },
  { nameTh: 'เพลินจิต', multiplier: 18, kind: 'property' },
  { nameTh: 'เพนท์เฮาส์ทองคำ', multiplier: 28, kind: 'hotel' },
] as const;

export function simulateTycoonStep(
  pos: number,
  topMult: number,
  rng: () => number = secureRandom
): { d1: number; d2: number; nextPos: number; gained: number; isDouble: boolean } {
  const d1 = 1 + Math.floor(rng() * 6);
  const d2 = 1 + Math.floor(rng() * 6);
  const nextPos = (pos + d1 + d2) % TYCOON_BOARD_TILES.length;
  const gained = TYCOON_BOARD_TILES[nextPos].multiplier * Math.max(1, topMult);
  return { d1, d2, nextPos, gained, isDouble: d1 === d2 };
}
