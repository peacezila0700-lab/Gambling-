export interface JackpotPools {
  mini: number;
  major: number;
  grand: number;
  totalContributedThb: number;
}

export type JackpotTier = 'mini' | 'major' | 'grand';

export const JACKPOT_STORAGE_KEY = 'bangkok_slot_jackpots_v1';

export const JACKPOT_BASE_SEEDS: Readonly<Record<JackpotTier, number>> = {
  mini: 50_000,
  major: 250_000,
  grand: 1_500_000,
};

export function createInitialJackpotPools(): JackpotPools {
  return {
    mini: JACKPOT_BASE_SEEDS.mini,
    major: JACKPOT_BASE_SEEDS.major,
    grand: JACKPOT_BASE_SEEDS.grand,
    totalContributedThb: 0,
  };
}

export function loadJackpotPools(): JackpotPools {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(JACKPOT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<JackpotPools>;
        return {
          mini: Math.max(JACKPOT_BASE_SEEDS.mini, Math.floor(Number(parsed.mini) || JACKPOT_BASE_SEEDS.mini)),
          major: Math.max(JACKPOT_BASE_SEEDS.major, Math.floor(Number(parsed.major) || JACKPOT_BASE_SEEDS.major)),
          grand: Math.max(JACKPOT_BASE_SEEDS.grand, Math.floor(Number(parsed.grand) || JACKPOT_BASE_SEEDS.grand)),
          totalContributedThb: Math.max(0, Math.floor(Number(parsed.totalContributedThb) || 0)),
        };
      }
    }
  } catch {
    // Ignore storage read errors in SSR/node tests
  }
  return createInitialJackpotPools();
}

export function saveJackpotPools(pools: JackpotPools): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(JACKPOT_STORAGE_KEY, JSON.stringify(pools));
    }
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Adds strictly 1.5% of the real wagered bet (0.5% Mini / 0.5% Major / 0.5% Grand).
 * Zero fake timer inflation.
 */
export function contributeBetToJackpot(pools: JackpotPools, betThb: number): JackpotPools {
  const safeBet = Math.max(0, Number(betThb) || 0);
  if (safeBet <= 0) return pools;
  const share = safeBet * 0.005;
  return {
    mini: Math.round((pools.mini + share) * 100) / 100,
    major: Math.round((pools.major + share) * 100) / 100,
    grand: Math.round((pools.grand + share) * 100) / 100,
    totalContributedThb: Math.round((pools.totalContributedThb + safeBet * 0.015) * 100) / 100,
  };
}

/**
 * Evaluates a jackpot win strictly tied to a genuine hit multiplier:
 * - Below 15x: strictly null (cannot trigger on losses or small wins)
 * - >= 120x: eligible for GRAND (prob <= 0.18)
 * - >= 45x:  eligible for MAJOR (prob <= 0.12)
 * - >= 15x:  eligible for MINI  (prob <= 0.08)
 */
export function evaluateJackpotWin(
  pools: JackpotPools,
  betThb: number,
  winThb: number,
  rngUnit: number = Math.random()
): { tier: JackpotTier; amountThb: number; nextPools: JackpotPools } | null {
  const safeBet = Math.max(0, Number(betThb) || 0);
  const safeWin = Math.max(0, Number(winThb) || 0);
  if (safeBet <= 0 || safeWin <= 0) return null;

  const mult = safeWin / safeBet;
  if (mult < 15) return null;

  const roll = Math.max(0, Math.min(0.999999, rngUnit));

  if (mult >= 120 && roll < 0.18) {
    const amountThb = Math.floor(pools.grand);
    return {
      tier: 'grand',
      amountThb,
      nextPools: { ...pools, grand: JACKPOT_BASE_SEEDS.grand },
    };
  }
  if (mult >= 45 && roll < 0.12) {
    const amountThb = Math.floor(pools.major);
    return {
      tier: 'major',
      amountThb,
      nextPools: { ...pools, major: JACKPOT_BASE_SEEDS.major },
    };
  }
  if (mult >= 15 && roll < 0.08) {
    const amountThb = Math.floor(pools.mini);
    return {
      tier: 'mini',
      amountThb,
      nextPools: { ...pools, mini: JACKPOT_BASE_SEEDS.mini },
    };
  }
  return null;
}
