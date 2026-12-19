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
  const surviveProb = 1 - trapProb;
  for (let i = 0; i < lanes; i++) {
    // 97.5% exact RTP at every lane step (no geometric compounding decay)
    const raw = 0.975 / Math.pow(surviveProb, i + 1);
    const rounded =
      raw < 10
        ? Math.floor(raw * 100) / 100
        : raw < 100
        ? Math.floor(raw * 10) / 10
        : Math.floor(raw);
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
