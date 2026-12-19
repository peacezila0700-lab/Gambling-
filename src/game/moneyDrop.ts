import { secureRandom } from './rng';

/**
 * Playtech The Money Drop Live Engine:
 * - 54-segment Money Drop Wheel ('8x', '15x', '30x', '100x', '250x', '1000x', 'cardClash')
 * - Multi-round 4 Trapdoor Platforms (A, B, C, D) calibrated to 96.0%-97.3% RTP on every spot
 * - Card Clash side duel
 */

export type MoneyDropSpot = '8x' | '15x' | '30x' | '100x' | '250x' | '1000x' | 'cardClash';

export interface MoneyDropSpotConfig {
  id: MoneyDropSpot;
  labelTh: string;
  shortLabel: string;
  multiplier: number;
  dropRounds: number;
  color: string;
  textColor: string;
}

export const MONEY_DROP_CONFIGS: Record<MoneyDropSpot, MoneyDropSpotConfig> = {
  '8x': { id: '8x', labelTh: '8x (1 รอบ)', shortLabel: '8x', multiplier: 8, dropRounds: 1, color: '#0284C7', textColor: '#FFFFFF' },
  '15x': { id: '15x', labelTh: '15x (1 รอบ)', shortLabel: '15x', multiplier: 15, dropRounds: 1, color: '#0D9488', textColor: '#FFFFFF' },
  '30x': { id: '30x', labelTh: '30x (2 รอบ)', shortLabel: '30x', multiplier: 30, dropRounds: 2, color: '#16A34A', textColor: '#FFFFFF' },
  '100x': { id: '100x', labelTh: '100x (2 รอบ)', shortLabel: '100x', multiplier: 100, dropRounds: 2, color: '#CA8A04', textColor: '#0B0F13' },
  '250x': { id: '250x', labelTh: '250x (3 รอบ)', shortLabel: '250x', multiplier: 250, dropRounds: 3, color: '#EA580C', textColor: '#FFFFFF' },
  '1000x': { id: '1000x', labelTh: '1,000x (3 รอบ)', shortLabel: '1000x', multiplier: 1000, dropRounds: 3, color: '#DC2626', textColor: '#FFFFFF' },
  cardClash: { id: 'cardClash', labelTh: 'Card Clash (เปิดไพ่)', shortLabel: 'ไพ่', multiplier: 0, dropRounds: 0, color: '#9333EA', textColor: '#FFFFFF' },
};

/** 54-segment distribution calibrated with trapdoor rounds for 96.0%-97.3% RTP on all 7 bet spots */
export const MONEY_DROP_WHEEL: readonly MoneyDropSpot[] = (() => {
  const pool: MoneyDropSpot[] = [
    ...Array<MoneyDropSpot>(26).fill('8x'),
    ...Array<MoneyDropSpot>(14).fill('15x'),
    ...Array<MoneyDropSpot>(7).fill('30x'),
    ...Array<MoneyDropSpot>(2).fill('100x'),
    ...Array<MoneyDropSpot>(2).fill('250x'),
    '1000x',
    ...Array<MoneyDropSpot>(2).fill('cardClash'),
  ];
  const out: MoneyDropSpot[] = [];
  let lo = 0;
  let hi = pool.length - 1;
  while (lo <= hi) {
    out.push(pool[lo++]);
    if (lo <= hi) out.push(pool[hi--]);
  }
  return out;
})();

export type MoneyDropBets = Record<MoneyDropSpot, number>;

export const EMPTY_MONEY_DROP_BETS: MoneyDropBets = {
  '8x': 0,
  '15x': 0,
  '30x': 0,
  '100x': 0,
  '250x': 0,
  '1000x': 0,
  cardClash: 0,
};

export interface TrapdoorDropOutcome {
  safeDoorIndices: number[];
  survivingCash: number;
}

export function getMoneyDropSafeDoorCount(
  spot: MoneyDropSpot,
  dropRound: number, // 1-indexed
  rng: () => number = secureRandom
): number {
  if (spot === '8x' || spot === '15x') return 1;
  if (spot === '30x') return 2;
  if (spot === '100x') {
    if (dropRound === 1) return rng() < 0.1 ? 3 : 2;
    return 2;
  }
  if (spot === '250x') {
    if (dropRound <= 2) return 2;
    return rng() < 0.66 ? 2 : 1;
  }
  if (spot === '1000x') {
    if (dropRound === 1) return 2;
    if (dropRound === 2) return rng() < 0.67 ? 2 : 1;
    return 1;
  }
  return 1;
}

export function resolveTrapdoorDrop(
  allocations: [number, number, number, number],
  safeDoorCount = 1,
  rng: () => number = secureRandom
): TrapdoorDropOutcome {
  const indices = [0, 1, 2, 3];
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  const safeDoorIndices = indices.slice(0, Math.min(3, Math.max(1, safeDoorCount)));
  const survivingCash = safeDoorIndices.reduce((sum, idx) => sum + allocations[idx], 0);
  return { safeDoorIndices, survivingCash };
}

export interface CardClashRoundResult {
  leftRank: number; // 2..14
  rightRank: number; // 2..14
  winner: 'left' | 'right' | 'tie';
  multiplierWon: number;
}

export function playCardClashRound(
  pick: 'left' | 'right',
  rng: () => number = secureRandom
): CardClashRoundResult {
  const leftRank = 2 + Math.floor(rng() * 13);
  const rightRank = 2 + Math.floor(rng() * 13);
  const winner: 'left' | 'right' | 'tie' =
    leftRank > rightRank ? 'left' : rightRank > leftRank ? 'right' : 'tie';
  // 2/54 segments * ((6/13)*38 + (1/13)*110) = 96.30% RTP
  const multiplierWon = winner === 'tie' ? 110 : winner === pick ? 38 : 0;
  return { leftRank, rightRank, winner, multiplierWon };
}
