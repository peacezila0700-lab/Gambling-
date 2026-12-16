import { secureRandom } from './rng';

export type RouletteColor = 'green' | 'red' | 'black';

export const EUROPEAN_WHEEL_ORDER: readonly number[] = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24,
  16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
] as const;

export const ROULETTE_RED_NUMBERS = new Set<number>([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

/** Authentic Evolution European Roulette Racetrack Sector Numbers */
export const VOISINS_NUMBERS: readonly number[] = [
  22, 18, 29, 7, 28, 12, 35, 3, 26, 0, 32, 15, 19, 4, 21, 2, 25,
] as const;

export const TIERS_NUMBERS: readonly number[] = [
  27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33,
] as const;

export const ORPHELINS_NUMBERS: readonly number[] = [
  1, 20, 14, 31, 9, 17, 34, 6,
] as const;

export const JEU_ZERO_NUMBERS: readonly number[] = [
  12, 35, 3, 26, 0, 32, 15,
] as const;

export type RouletteOutsideKey =
  | 'red'
  | 'black'
  | 'even'
  | 'odd'
  | 'low'
  | 'high'
  | 'dozen1'
  | 'dozen2'
  | 'dozen3'
  | 'col1'
  | 'col2'
  | 'col3';

/** Key format: 'num:0'..'num:36' for straight bets, or a RouletteOutsideKey */
export type RouletteBetKey = `num:${number}` | RouletteOutsideKey;

export type RouletteBets = Partial<Record<RouletteBetKey, number>>;

export interface RouletteSettlement {
  winningNumber: number;
  color: RouletteColor;
  totalBet: number;
  totalReturn: number;
  netProfit: number;
  winningKeys: RouletteBetKey[];
}

export interface RouletteStatistics {
  hotNumbers: number[];
  coldNumbers: number[];
  redPct: number;
  blackPct: number;
  zeroPct: number;
  evenPct: number;
  oddPct: number;
}

export function getRouletteColor(num: number): RouletteColor {
  if (num === 0) return 'green';
  return ROULETTE_RED_NUMBERS.has(num) ? 'red' : 'black';
}

/** Returns target number + `radius` physical wheel neighbors on each side */
export function getWheelNeighbors(centerNumber: number, radius = 2): number[] {
  const idx = EUROPEAN_WHEEL_ORDER.indexOf(centerNumber);
  if (idx === -1) return [centerNumber];
  const len = EUROPEAN_WHEEL_ORDER.length;
  const result: number[] = [];
  for (let offset = -radius; offset <= radius; offset++) {
    const wrapped = (idx + offset + len) % len;
    result.push(EUROPEAN_WHEEL_ORDER[wrapped]);
  }
  return result;
}

export function computeRouletteStats(history: readonly number[]): RouletteStatistics {
  const total = history.length || 1;
  const freq = new Map<number, number>();
  for (const n of EUROPEAN_WHEEL_ORDER) freq.set(n, 0);

  let redCount = 0;
  let blackCount = 0;
  let zeroCount = 0;
  let evenCount = 0;
  let oddCount = 0;

  for (const n of history) {
    freq.set(n, (freq.get(n) ?? 0) + 1);
    const col = getRouletteColor(n);
    if (col === 'green') zeroCount++;
    else if (col === 'red') redCount++;
    else blackCount++;

    if (n !== 0) {
      if (n % 2 === 0) evenCount++;
      else oddCount++;
    }
  }

  const sortedByFreqDesc = [...EUROPEAN_WHEEL_ORDER].sort((a, b) => {
    const diff = (freq.get(b) ?? 0) - (freq.get(a) ?? 0);
    return diff !== 0 ? diff : a - b;
  });

  const sortedByFreqAsc = [...EUROPEAN_WHEEL_ORDER].sort((a, b) => {
    const diff = (freq.get(a) ?? 0) - (freq.get(b) ?? 0);
    return diff !== 0 ? diff : a - b;
  });

  return {
    hotNumbers: sortedByFreqDesc.slice(0, 5),
    coldNumbers: sortedByFreqAsc.slice(0, 5),
    redPct: Math.round((redCount / total) * 100),
    blackPct: Math.round((blackCount / total) * 100),
    zeroPct: Math.round((zeroCount / total) * 100),
    evenPct: Math.round((evenCount / total) * 100),
    oddPct: Math.round((oddCount / total) * 100),
  };
}

export type LightningRouletteMap = Record<number, number>;

const ROULETTE_LIGHTNING_MULTS = [50, 100, 150, 200, 300, 500] as const;

export function drawLightningRouletteNumbers(rng: () => number = secureRandom): LightningRouletteMap {
  const count = 1 + Math.floor(rng() * 5); // 1 to 5 Lucky Numbers
  const map: LightningRouletteMap = {};
  const keys = Object.keys(map);
  let attempts = 0;
  while (Object.keys(map).length < count && attempts < 60) {
    attempts++;
    const num = Math.floor(rng() * 37);
    if (map[num] !== undefined) continue;
    const mult = ROULETTE_LIGHTNING_MULTS[Math.floor(rng() * ROULETTE_LIGHTNING_MULTS.length)];
    map[num] = mult;
  }
  void keys;
  return map;
}

export function isRouletteBetWinner(
  key: RouletteBetKey,
  winningNumber: number,
  lightningMap?: LightningRouletteMap
): { won: boolean; multiplier: number } {
  if (key.startsWith('num:')) {
    const target = Number(key.slice(4));
    if (target !== winningNumber) return { won: false, multiplier: 0 };
    if (lightningMap) {
      const bolt = lightningMap[winningNumber];
      // Evolution Lightning Roulette: 29:1 base (30x return) or Lightning multiplier (e.g. 500:1 -> 501x return)
      return { won: true, multiplier: bolt ? bolt + 1 : 30 };
    }
    return { won: true, multiplier: 36 }; // Standard 35:1 + stake
  }

  if (winningNumber === 0) {
    return { won: false, multiplier: 0 };
  }

  switch (key) {
    case 'red':
      return { won: ROULETTE_RED_NUMBERS.has(winningNumber), multiplier: 2 };
    case 'black':
      return { won: !ROULETTE_RED_NUMBERS.has(winningNumber), multiplier: 2 };
    case 'even':
      return { won: winningNumber % 2 === 0, multiplier: 2 };
    case 'odd':
      return { won: winningNumber % 2 === 1, multiplier: 2 };
    case 'low':
      return { won: winningNumber >= 1 && winningNumber <= 18, multiplier: 2 };
    case 'high':
      return { won: winningNumber >= 19 && winningNumber <= 36, multiplier: 2 };
    case 'dozen1':
      return { won: winningNumber >= 1 && winningNumber <= 12, multiplier: 3 };
    case 'dozen2':
      return { won: winningNumber >= 13 && winningNumber <= 24, multiplier: 3 };
    case 'dozen3':
      return { won: winningNumber >= 25 && winningNumber <= 36, multiplier: 3 };
    case 'col1':
      return { won: winningNumber % 3 === 1, multiplier: 3 };
    case 'col2':
      return { won: winningNumber % 3 === 2, multiplier: 3 };
    case 'col3':
      return { won: winningNumber % 3 === 0, multiplier: 3 };
    default:
      return { won: false, multiplier: 0 };
  }
}

export function settleRouletteBets(
  bets: RouletteBets,
  winningNumber: number,
  lightningMap?: LightningRouletteMap
): RouletteSettlement {
  let totalBet = 0;
  let totalReturn = 0;
  const winningKeys: RouletteBetKey[] = [];

  for (const [rawKey, amount] of Object.entries(bets)) {
    if (!amount || amount <= 0) continue;
    const key = rawKey as RouletteBetKey;
    totalBet += amount;
    const check = isRouletteBetWinner(key, winningNumber, lightningMap);
    if (check.won) {
      winningKeys.push(key);
      totalReturn += amount * check.multiplier;
    }
  }

  return {
    winningNumber,
    color: getRouletteColor(winningNumber),
    totalBet,
    totalReturn,
    netProfit: totalReturn - totalBet,
    winningKeys,
  };
}

export function spinRouletteNumber(rng: () => number = secureRandom): number {
  const index = Math.floor(rng() * EUROPEAN_WHEEL_ORDER.length);
  return EUROPEAN_WHEEL_ORDER[index];
}
