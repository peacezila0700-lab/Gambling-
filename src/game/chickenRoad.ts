import { secureRandom } from './rng';

export type ChickenDifficulty = 'easy' | 'medium' | 'hard' | 'hardcore';

export interface ChickenDifficultyConfig {
  id: ChickenDifficulty;
  labelTh: string;
  lanes: number;
  trapProbability: number;
  multipliers: number[];
}

function buildLadder(lanes: number, trapProb: number): number[] {
  const list: number[] = [];
  let accum = 1;
  const surviveProb = 1 - trapProb;
  for (let i = 0; i < lanes; i++) {
    // 97% RTP fair step scaling
    accum = (accum * 0.97) / surviveProb;
    const rounded =
      accum < 10
        ? Math.floor(accum * 100) / 100
        : accum < 100
        ? Math.floor(accum * 10) / 10
        : Math.floor(accum);
    list.push(Math.max(1.02, rounded));
  }
  return list;
}

export const CHICKEN_CONFIGS: Record<ChickenDifficulty, ChickenDifficultyConfig> = {
  easy: {
    id: 'easy',
    labelTh: 'ง่าย (24 เลน)',
    lanes: 24,
    trapProbability: 1 / 25,
    multipliers: buildLadder(24, 1 / 25),
  },
  medium: {
    id: 'medium',
    labelTh: 'ปานกลาง (22 เลน)',
    lanes: 22,
    trapProbability: 3 / 25,
    multipliers: buildLadder(22, 3 / 25),
  },
  hard: {
    id: 'hard',
    labelTh: 'ยาก (20 เลน)',
    lanes: 20,
    trapProbability: 5 / 25,
    multipliers: buildLadder(20, 5 / 25),
  },
  hardcore: {
    id: 'hardcore',
    labelTh: 'นรก (15 เลน · สูงสุด x10,000+)',
    lanes: 15,
    trapProbability: 12 / 25,
    multipliers: buildLadder(15, 12 / 25),
  },
};

/**
 * Determines the 0-indexed lane where a hazard hits, or `lanes` if all lanes are safe
 * (reaching the Golden Egg jackpot!).
 */
export function rollChickenCrashLane(
  difficulty: ChickenDifficulty,
  rng: () => number = secureRandom
): number {
  const cfg = CHICKEN_CONFIGS[difficulty];
  for (let lane = 0; lane < cfg.lanes; lane++) {
    if (rng() < cfg.trapProbability) {
      return lane;
    }
  }
  return cfg.lanes;
}

export function computeChickenPayout(bet: number, multiplier: number): number {
  return Math.round(bet * multiplier);
}
