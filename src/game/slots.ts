import { secureRandom } from './rng';

export type SlotSymbolId =
  | 'wild'
  | 'scatter'
  | 'crown'
  | 'seven'
  | 'diamond'
  | 'bell'
  | 'bar'
  | 'spade'
  | 'cherry';

export interface SlotSymbolDef {
  id: SlotSymbolId;
  labelTh: string;
  weight: number;
  /** Multipliers applied to total bet for 3, 4, and 5 of a kind on a payline */
  payouts: { 3: number; 4: number; 5: number };
}

export const SLOT_SYMBOLS: readonly SlotSymbolDef[] = [
  { id: 'wild', labelTh: 'ไวลด์ x2', weight: 3, payouts: { 3: 5, 4: 18, 5: 50 } },
  { id: 'scatter', labelTh: 'สแคตเตอร์ (ฟรีสปิน)', weight: 4, payouts: { 3: 2, 4: 10, 5: 35 } },
  { id: 'crown', labelTh: 'มงกุฎทอง', weight: 6, payouts: { 3: 3, 4: 10, 5: 30 } },
  { id: 'seven', labelTh: 'เลขเจ็ด 777', weight: 8, payouts: { 3: 2.18, 4: 6.9, 5: 19.3 } },
  { id: 'diamond', labelTh: 'เพชรแท้', weight: 10, payouts: { 3: 1.58, 4: 4.8, 5: 12.2 } },
  { id: 'bell', labelTh: 'ระฆังทอง', weight: 13, payouts: { 3: 1.1, 4: 3.15, 5: 7.9 } },
  { id: 'bar', labelTh: 'ทองคำแท่ง', weight: 15, payouts: { 3: 0.84, 4: 2.28, 5: 6.1 } },
  { id: 'spade', labelTh: 'โพดำรอยัล', weight: 17, payouts: { 3: 0.54, 4: 1.47, 5: 4.15 } },
  { id: 'cherry', labelTh: 'เชอร์รี่', weight: 20, payouts: { 3: 0.42, 4: 1.06, 5: 3.15 } },
] as const;

export const SLOT_SYMBOL_MAP: Record<SlotSymbolId, SlotSymbolDef> = Object.fromEntries(
  SLOT_SYMBOLS.map((s) => [s.id, s])
) as Record<SlotSymbolId, SlotSymbolDef>;

/** 20 real online video slot fixed paylines (row indices 0..2 across 5 reels) */
export const SLOT_PAYLINES: readonly (readonly [number, number, number, number, number])[] = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [0, 0, 1, 0, 0],
  [2, 2, 1, 2, 2],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
  [0, 1, 1, 1, 0],
  [2, 1, 1, 1, 2],
  [1, 0, 1, 0, 1],
  [1, 2, 1, 2, 1],
  [0, 1, 0, 1, 0],
  [2, 1, 2, 1, 2],
  [1, 1, 0, 1, 1],
  [1, 1, 2, 1, 1],
  [0, 2, 0, 2, 0],
  [2, 0, 2, 0, 2],
  [0, 2, 2, 2, 0],
] as const;

// Virtual Reel Strips calibrated for ~96.5% RTP (Base + Free Spins)
const CLASSIC_STRIP_BASE: readonly SlotSymbolId[] = [
  'cherry', 'spade', 'bar', 'bell', 'cherry', 'spade', 'bar', 'diamond',
  'cherry', 'spade', 'bar', 'bell', 'seven', 'spade', 'cherry', 'bar',
  'bell', 'spade', 'cherry', 'bar', 'diamond', 'cherry', 'scatter', 'spade',
  'bar', 'bell', 'cherry', 'spade', 'crown', 'bar', 'cherry', 'spade',
  'bell', 'bar', 'cherry', 'spade', 'diamond', 'bar', 'bell', 'cherry',
  'spade', 'bar', 'seven', 'cherry', 'bell', 'spade', 'bar', 'cherry',
  'spade', 'bar', 'bell', 'diamond', 'cherry', 'spade', 'scatter', 'bar',
  'cherry', 'bell', 'spade', 'bar', 'cherry', 'wild', 'spade', 'bell',
  'bar', 'cherry', 'spade', 'diamond', 'bar', 'cherry', 'spade', 'bell',
  'cherry', 'bar', 'spade', 'crown', 'cherry', 'bar', 'bell', 'cherry',
  'spade', 'bar', 'diamond', 'cherry', 'bell', 'spade', 'bar', 'scatter',
  'cherry', 'spade', 'bar', 'bell', 'cherry', 'spade', 'bar', 'seven',
  'cherry', 'bar', 'bell', 'spade', 'cherry', 'diamond', 'bar', 'spade',
  'cherry', 'bell', 'bar', 'spade', 'cherry', 'bar', 'bell', 'spade',
  'cherry', 'bar', 'spade', 'bell', 'cherry', 'spade', 'bar', 'cherry',
  'spade', 'bar', 'bell', 'cherry', 'spade', 'bar', 'cherry', 'bell',
  'cherry', 'spade', 'bar', 'diamond', 'cherry', 'spade', 'bar', 'bell',
];

const CLASSIC_FS_STRIP_BASE: readonly SlotSymbolId[] = [
  'cherry', 'spade', 'bar', 'bell', 'diamond', 'spade', 'bar', 'cherry',
  'spade', 'bell', 'bar', 'seven', 'cherry', 'spade', 'bar', 'bell',
  'cherry', 'wild', 'spade', 'bar', 'bell', 'diamond', 'cherry', 'spade',
  'bar', 'crown', 'cherry', 'spade', 'bell', 'bar', 'cherry', 'spade',
  'diamond', 'bar', 'cherry', 'spade', 'bell', 'bar', 'seven', 'spade',
  'cherry', 'bar', 'bell', 'spade', 'cherry', 'bar', 'diamond', 'spade',
  'cherry', 'bell', 'bar', 'spade', 'cherry', 'crown', 'bar', 'spade',
  'cherry', 'bell', 'bar', 'spade', 'diamond', 'cherry', 'bar', 'spade',
  'cherry', 'bell', 'bar', 'spade', 'seven', 'cherry', 'bar', 'spade',
  'bell', 'cherry', 'bar', 'spade', 'cherry', 'wild', 'bar', 'spade',
  'cherry', 'bar', 'bell', 'spade', 'cherry', 'bar', 'spade', 'bell',
  'cherry', 'spade', 'bar', 'bell', 'cherry', 'bar', 'spade', 'diamond',
];

const CLASSIC_REEL_0 = CLASSIC_STRIP_BASE.map((s, idx) =>
  s === 'wild'
    ? 'cherry'
    : (s === 'crown' || s === 'seven') && idx % 2 === 0
    ? 'bar'
    : s === 'cherry' && idx % 3 === 0
    ? 'bell'
    : s === 'spade' && idx % 3 === 0
    ? 'diamond'
    : s
);
const CLASSIC_REEL_1 = CLASSIC_STRIP_BASE.map((s, idx) =>
  s === 'wild'
    ? 'spade'
    : (s === 'crown' || s === 'seven') && idx % 2 === 0
    ? 'cherry'
    : s === 'bar' && idx % 3 === 0
    ? 'spade'
    : s
);
const CLASSIC_REEL_2 = CLASSIC_STRIP_BASE.map((s, idx) =>
  s === 'wild' && idx < 100 ? 'bell' : s === 'crown' && idx % 2 === 0 ? 'spade' : s
);

const CLASSIC_REEL_STRIPS: readonly (readonly SlotSymbolId[])[] = [
  CLASSIC_REEL_0,
  [...CLASSIC_REEL_1.slice(23), ...CLASSIC_REEL_1.slice(0, 23)],
  [...CLASSIC_REEL_2.slice(47), ...CLASSIC_REEL_2.slice(0, 47)],
  [...CLASSIC_STRIP_BASE.slice(71), ...CLASSIC_STRIP_BASE.slice(0, 71)],
  [...CLASSIC_STRIP_BASE.slice(97), ...CLASSIC_STRIP_BASE.slice(0, 97)],
];

const CLASSIC_FS_REEL_0 = CLASSIC_FS_STRIP_BASE.map((s, idx) =>
  s === 'wild' ? 'cherry' : (s === 'crown' && idx % 2 === 0 ? 'bar' : s)
);

const CLASSIC_FS_REEL_STRIPS: readonly (readonly SlotSymbolId[])[] = [
  CLASSIC_FS_REEL_0,
  [...CLASSIC_FS_STRIP_BASE.slice(19), ...CLASSIC_FS_STRIP_BASE.slice(0, 19)],
  [...CLASSIC_FS_STRIP_BASE.slice(41), ...CLASSIC_FS_STRIP_BASE.slice(0, 41)],
  [...CLASSIC_FS_STRIP_BASE.slice(61), ...CLASSIC_FS_STRIP_BASE.slice(0, 61)],
  [...CLASSIC_FS_STRIP_BASE.slice(79), ...CLASSIC_FS_STRIP_BASE.slice(0, 79)],
];

export type SlotWinTier = 'none' | 'win' | 'big' | 'mega' | 'jackpot';

export interface PaylineWin {
  lineIndex: number;
  symbol: SlotSymbolId;
  count: 3 | 4 | 5;
  hasWildMultiplier: boolean;
  payout: number;
  positions: Array<{ row: number; col: number }>;
}

export interface SlotSpinResult {
  grid: SlotSymbolId[][];
  wins: PaylineWin[];
  scatterCount: number;
  scatterPositions: Array<{ row: number; col: number }>;
  scatterPayout: number;
  freeSpinsAwarded: number;
  appliedMultiplier: number;
  totalPayout: number;
  winTier: SlotWinTier;
  isJackpot: boolean;
}

const TOTAL_WEIGHT = SLOT_SYMBOLS.reduce((sum, s) => sum + s.weight, 0);

export function pickRandomSymbol(rng: () => number = secureRandom, boostScatter = false): SlotSymbolId {
  if (boostScatter && rng() < 0.08) return 'scatter';
  let roll = rng() * TOTAL_WEIGHT;
  for (const sym of SLOT_SYMBOLS) {
    roll -= sym.weight;
    if (roll <= 0) return sym.id;
  }
  return 'cherry';
}

export function evaluateSlotGrid(
  grid: readonly (readonly SlotSymbolId[])[],
  bet: number,
  globalMultiplier = 1
): SlotSpinResult {
  const wins: PaylineWin[] = [];
  let isJackpot = false;

  const scatterPositions: Array<{ row: number; col: number }> = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 5; c++) {
      if (grid[r][c] === 'scatter') {
        scatterPositions.push({ row: r, col: c });
      }
    }
  }
  const scatterCount = scatterPositions.length;
  let scatterPayout = 0;
  let freeSpinsAwarded = 0;
  if (scatterCount >= 3) {
    const clamped = Math.min(5, scatterCount) as 3 | 4 | 5;
    scatterPayout = Math.round(bet * SLOT_SYMBOL_MAP.scatter.payouts[clamped] * globalMultiplier);
    freeSpinsAwarded = scatterCount === 3 ? 8 : scatterCount === 4 ? 12 : 18;
  }

  SLOT_PAYLINES.forEach((line, lineIndex) => {
    const lineSymbols = line.map((row, col) => grid[row][col]);
    if (lineSymbols[0] === 'scatter') return;

    let target: SlotSymbolId = 'wild';
    for (const sym of lineSymbols) {
      if (sym === 'scatter') break;
      if (sym !== 'wild') {
        target = sym;
        break;
      }
    }

    let matchCount = 0;
    let usedWild = false;
    for (const sym of lineSymbols) {
      if (sym === 'scatter') break;
      if (sym === target || sym === 'wild') {
        if (sym === 'wild' && target !== 'wild') usedWild = true;
        matchCount++;
      } else {
        break;
      }
    }

    if (matchCount >= 3) {
      const count = matchCount as 3 | 4 | 5;
      const def = SLOT_SYMBOL_MAP[target];
      const wildBoost = usedWild ? 2 : 1;
      const payout = Math.round(bet * def.payouts[count] * wildBoost * globalMultiplier);
      if (count === 5 && (target === 'wild' || target === 'crown' || target === 'seven')) {
        isJackpot = true;
      }
      wins.push({
        lineIndex,
        symbol: target,
        count,
        hasWildMultiplier: usedWild,
        payout,
        positions: line.slice(0, matchCount).map((row, col) => ({ row, col })),
      });
    }
  });

  const linesTotal = wins.reduce((sum, w) => sum + w.payout, 0);
  const totalPayout = linesTotal + scatterPayout;

  let winTier: SlotWinTier = 'none';
  if (isJackpot || totalPayout >= bet * 30) {
    winTier = 'jackpot';
  } else if (totalPayout >= bet * 15) {
    winTier = 'mega';
  } else if (totalPayout >= bet * 5) {
    winTier = 'big';
  } else if (totalPayout > 0) {
    winTier = 'win';
  }

  return {
    grid: grid.map((r) => [...r]),
    wins,
    scatterCount,
    scatterPositions,
    scatterPayout,
    freeSpinsAwarded,
    appliedMultiplier: globalMultiplier,
    totalPayout,
    winTier,
    isJackpot,
  };
}

export function spinSlots(
  bet: number,
  options?: { globalMultiplier?: number; inFreeSpins?: boolean; forceBonus?: boolean; rng?: () => number }
): SlotSpinResult {
  const rng = options?.rng ?? secureRandom;
  const globalMultiplier = options?.globalMultiplier ?? 1;
  const strips = options?.inFreeSpins ? CLASSIC_FS_REEL_STRIPS : CLASSIC_REEL_STRIPS;

  const grid: SlotSymbolId[][] = Array.from({ length: 3 }, () => Array<SlotSymbolId>(5));
  for (let c = 0; c < 5; c++) {
    const strip = strips[c];
    const start = Math.floor(rng() * strip.length);
    for (let r = 0; r < 3; r++) {
      grid[r][c] = strip[(start + r) % strip.length];
    }
  }

  if (options?.forceBonus) {
    const cols = [0, 2, 4];
    for (const col of cols) {
      const row = Math.floor(rng() * 3);
      grid[row][col] = 'scatter';
    }
  }

  return evaluateSlotGrid(grid, bet, globalMultiplier);
}
