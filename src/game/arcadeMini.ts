import { secureRandom } from './rng';

/**
 * Pure engines for Mines (Spribe), Plinko (Spribe/SmartSoft), and Penalty Shoot-out (Evoplay).
 */

// ==================== 1. MINES (5x5 Grid) ====================

export function computeMinesMultiplier(minesCount: number, safeRevealed: number): number {
  if (safeRevealed <= 0) return 1;
  const totalTiles = 25;
  const clampedMines = Math.max(1, Math.min(24, minesCount));
  let prob = 1;
  for (let i = 0; i < safeRevealed; i++) {
    prob *= (totalTiles - clampedMines - i) / (totalTiles - i);
  }
  if (prob <= 0) return 1;
  const raw = 0.97 / prob;
  return raw < 10
    ? Math.floor(raw * 100) / 100
    : raw < 100
    ? Math.floor(raw * 10) / 10
    : Math.floor(raw);
}

export function generateMinesBoard(minesCount: number, rng: () => number = secureRandom): boolean[] {
  const clamped = Math.max(1, Math.min(24, minesCount));
  const indices = Array.from({ length: 25 }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  const mines = Array<boolean>(25).fill(false);
  for (let k = 0; k < clamped; k++) {
    mines[indices[k]] = true;
  }
  return mines;
}

// ==================== 2. PLINKO (8, 12, 16 Rows) ====================

export type PlinkoRows = 8 | 12 | 16;
export type PlinkoRisk = 'low' | 'medium' | 'high';

export const PLINKO_MULTIPLIERS: Record<PlinkoRows, Record<PlinkoRisk, readonly number[]>> = {
  8: {
    low: [5.6, 2.1, 1.1, 1.0, 0.5, 1.0, 1.1, 2.1, 5.6],
    medium: [13, 3, 1.3, 0.7, 0.4, 0.7, 1.3, 3, 13],
    high: [29, 4, 1.5, 0.3, 0.2, 0.3, 1.5, 4, 29],
  },
  12: {
    low: [10, 3, 1.6, 1.4, 1.1, 1.0, 0.5, 1.0, 1.1, 1.4, 1.6, 3, 10],
    medium: [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33],
    high: [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170],
  },
  16: {
    low: [16, 9, 2, 1.4, 1.4, 1.2, 1.1, 1.0, 0.5, 1.0, 1.1, 1.2, 1.4, 1.4, 2, 9, 16],
    medium: [110, 41, 10, 5, 3, 1.5, 1, 0.5, 0.3, 0.5, 1, 1.5, 3, 5, 10, 41, 110],
    high: [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2, 0.2, 0.2, 2, 4, 9, 26, 130, 1000],
  },
};

export interface PlinkoDropOutcome {
  directions: ('L' | 'R')[];
  bucketIndex: number;
  multiplier: number;
}

export function simulatePlinkoDrop(
  rows: PlinkoRows,
  risk: PlinkoRisk,
  rng: () => number = secureRandom
): PlinkoDropOutcome {
  const directions: ('L' | 'R')[] = [];
  let bucketIndex = 0;
  for (let r = 0; r < rows; r++) {
    const goRight = rng() >= 0.5;
    directions.push(goRight ? 'R' : 'L');
    if (goRight) bucketIndex++;
  }
  const table = PLINKO_MULTIPLIERS[rows][risk];
  return {
    directions,
    bucketIndex,
    multiplier: table[bucketIndex] ?? 1,
  };
}

// ==================== 3. PENALTY SHOOT-OUT (Evoplay) ====================

export const PENALTY_LADDER: readonly number[] = [1.92, 3.84, 7.68, 15.36, 30.72] as const;

export type GoalCorner = 0 | 1 | 2 | 3 | 4; // Top-L, Top-R, Center, Bot-L, Bot-R

export interface PenaltyKickOutcome {
  playerCorner: GoalCorner;
  keeperCorner: GoalCorner;
  scored: boolean;
}

export function shootPenaltyKick(
  playerCorner: GoalCorner,
  rng: () => number = secureRandom
): PenaltyKickOutcome {
  // Keeper saves with 1/5 (20%) + slight edge (~23% total save rate, ~77% goal rate, fair ~96% RTP per step)
  const keeperRoll = rng();
  if (keeperRoll < 0.23) {
    return { playerCorner, keeperCorner: playerCorner, scored: false };
  }
  const others: GoalCorner[] = ([0, 1, 2, 3, 4] as GoalCorner[]).filter((c) => c !== playerCorner);
  const keeperCorner = others[Math.floor(rng() * others.length)];
  return { playerCorner, keeperCorner, scored: true };
}
