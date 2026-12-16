import { secureRandom } from './rng';

export type SicBoBetKey =
  | 'small'
  | 'big'
  | 'odd'
  | 'even'
  | 'anyTriple'
  | 'total:4'
  | 'total:5'
  | 'total:6'
  | 'total:7'
  | 'total:8'
  | 'total:9'
  | 'total:10'
  | 'total:11'
  | 'total:12'
  | 'total:13'
  | 'total:14'
  | 'total:15'
  | 'total:16'
  | 'total:17'
  | 'triple:1'
  | 'triple:2'
  | 'triple:3'
  | 'triple:4'
  | 'triple:5'
  | 'triple:6';

export type SicBoBets = Partial<Record<SicBoBetKey, number>>;
export type SicBoLightningMap = Partial<Record<SicBoBetKey, number>>;

export interface SicBoResult {
  dice: [number, number, number];
  total: number;
  isTriple: boolean;
  totalBet: number;
  totalReturn: number;
  netProfit: number;
  winningKeys: SicBoBetKey[];
}

const TOTAL_BASE_ODDS: Record<number, number> = {
  4: 50,
  5: 20,
  6: 15,
  7: 12,
  8: 8,
  9: 6,
  10: 6,
  11: 6,
  12: 6,
  13: 8,
  14: 12,
  15: 15,
  16: 20,
  17: 50,
};

export function rollSicBoDice(rng: () => number = secureRandom): [number, number, number] {
  return [
    1 + Math.floor(rng() * 6),
    1 + Math.floor(rng() * 6),
    1 + Math.floor(rng() * 6),
  ];
}

/** Evolution Super Sic Bo / Pragmatic Mega Sic Bo random multipliers up to 1,000x */
export function drawSicBoLightning(rng: () => number = secureRandom): SicBoLightningMap {
  const candidates: Array<{ key: SicBoBetKey; mults: number[] }> = [
    { key: 'total:4', mults: [100, 150, 250] },
    { key: 'total:5', mults: [40, 60, 100] },
    { key: 'total:6', mults: [25, 40, 60] },
    { key: 'total:7', mults: [20, 30, 50] },
    { key: 'total:8', mults: [15, 25, 35] },
    { key: 'total:9', mults: [12, 18, 25] },
    { key: 'total:10', mults: [12, 18, 25] },
    { key: 'total:11', mults: [12, 18, 25] },
    { key: 'total:12', mults: [12, 18, 25] },
    { key: 'total:13', mults: [15, 25, 35] },
    { key: 'total:14', mults: [20, 30, 50] },
    { key: 'total:15', mults: [25, 40, 60] },
    { key: 'total:16', mults: [40, 60, 100] },
    { key: 'total:17', mults: [100, 150, 250] },
    { key: 'anyTriple', mults: [50, 80, 120] },
    { key: 'triple:1', mults: [300, 500, 1000] },
    { key: 'triple:2', mults: [300, 500, 1000] },
    { key: 'triple:3', mults: [300, 500, 1000] },
    { key: 'triple:4', mults: [300, 500, 1000] },
    { key: 'triple:5', mults: [300, 500, 1000] },
    { key: 'triple:6', mults: [300, 500, 1000] },
  ];

  const count = 3 + Math.floor(rng() * 4); // 3 to 6 lightning spots
  const pool = [...candidates];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const picked = pool.slice(0, count);
  const map: SicBoLightningMap = {};
  for (const item of picked) {
    map[item.key] = item.mults[Math.floor(rng() * item.mults.length)];
  }
  return map;
}

export function settleSicBoBets(
  bets: SicBoBets,
  dice: [number, number, number],
  lightningMap: SicBoLightningMap = {}
): SicBoResult {
  const total = dice[0] + dice[1] + dice[2];
  const isTriple = dice[0] === dice[1] && dice[1] === dice[2];

  let totalBet = 0;
  let totalReturn = 0;
  const winningKeys: SicBoBetKey[] = [];

  for (const [rawKey, amt] of Object.entries(bets)) {
    if (!amt || amt <= 0) continue;
    const key = rawKey as SicBoBetKey;
    totalBet += amt;

    let won = false;
    let baseOdds = 0;

    if (key === 'small') {
      won = !isTriple && total >= 4 && total <= 10;
      baseOdds = 1;
    } else if (key === 'big') {
      won = !isTriple && total >= 11 && total <= 17;
      baseOdds = 1;
    } else if (key === 'odd') {
      won = !isTriple && total % 2 === 1;
      baseOdds = 1;
    } else if (key === 'even') {
      won = !isTriple && total % 2 === 0;
      baseOdds = 1;
    } else if (key === 'anyTriple') {
      won = isTriple;
      baseOdds = 30;
    } else if (key.startsWith('total:')) {
      const target = Number(key.slice(6));
      won = total === target;
      baseOdds = TOTAL_BASE_ODDS[target] ?? 6;
    } else if (key.startsWith('triple:')) {
      const face = Number(key.slice(7));
      won = isTriple && dice[0] === face;
      baseOdds = 150;
    }

    if (won) {
      winningKeys.push(key);
      const lightningOdds = lightningMap[key];
      const finalOdds = lightningOdds && lightningOdds > baseOdds ? lightningOdds : baseOdds;
      totalReturn += amt * (1 + finalOdds);
    }
  }

  return {
    dice,
    total,
    isTriple,
    totalBet,
    totalReturn,
    netProfit: totalReturn - totalBet,
    winningKeys,
  };
}
