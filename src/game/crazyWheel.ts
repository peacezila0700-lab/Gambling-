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

/** Authentic 54-segment Evolution Crazy Time / Money Wheel distribution */
export const CRAZY_WHEEL_SEGMENTS: readonly WheelSpot[] = [
  'tycoon', '1', '2', '5', '1', '2', 'coinflip', '1', '5',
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

const TOP_SLOT_MULTIPLIERS = [2, 3, 4, 5, 7, 10, 15, 20, 25, 50] as const;

export function rollTopSlot(rng: () => number = secureRandom): TopSlotResult {
  const spots: WheelSpot[] = ['1', '2', '5', '10', 'coinflip', 'cashhunt', 'pachinko', 'tycoon'];
  const spot = spots[Math.floor(rng() * spots.length)];
  const multiplier = TOP_SLOT_MULTIPLIERS[Math.floor(rng() * TOP_SLOT_MULTIPLIERS.length)];
  const aligned = rng() < 0.62;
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

/** Generate 12 hidden multipliers for the interactive Cash Hunt shooting gallery */
export function generateCashHuntTargets(topMult: number, rng: () => number = secureRandom): number[] {
  const shuffled = [5, 8, 10, 12, 15, 20, 25, 35, 50, 75, 100, 150];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.map((val) => val * topMult);
}

/** Monopoly Live / เซียนเศรษฐี 12-tile circular board */
export interface TycoonBoardTile {
  nameTh: string;
  multiplier: number;
  kind: 'property' | 'chance' | 'hotel';
}

export const TYCOON_BOARD_TILES: readonly TycoonBoardTile[] = [
  { nameTh: 'จุดเริ่มต้น', multiplier: 5, kind: 'property' },
  { nameTh: 'สุขุมวิท', multiplier: 8, kind: 'property' },
  { nameTh: 'การ์ดเสี่ยงโชค', multiplier: 15, kind: 'chance' },
  { nameTh: 'สีลม', multiplier: 12, kind: 'property' },
  { nameTh: 'ทองหล่อ', multiplier: 18, kind: 'property' },
  { nameTh: 'โบนัส 2x', multiplier: 25, kind: 'chance' },
  { nameTh: 'เยาวราช', multiplier: 20, kind: 'property' },
  { nameTh: 'สาทร', multiplier: 30, kind: 'property' },
  { nameTh: 'โรงแรมหรู', multiplier: 50, kind: 'hotel' },
  { nameTh: 'อโศก', multiplier: 25, kind: 'property' },
  { nameTh: 'เพลินจิต', multiplier: 40, kind: 'property' },
  { nameTh: 'เพนท์เฮาส์ทองคำ', multiplier: 100, kind: 'hotel' },
] as const;
