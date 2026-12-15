import { SlotSymbolId } from './slots';
import { secureRandom } from './rng';

// ==================== 1. PRAGMATIC PLAY OLYMPUS 1000 (6x5 Virtual Reels + 9 Regular Syms + 15,000x Cap) ====================

export type OlympusSymId =
  | 'crown'
  | 'hourglass'
  | 'ring'
  | 'chalice'
  | 'ruby'
  | 'amethyst'
  | 'topaz'
  | 'emerald'
  | 'sapphire'
  | 'scatter'
  | 'orb';

export interface OlympusCell {
  sym: OlympusSymId;
  orbMult?: number;
}

export interface OlympusTumbleStep {
  grid: OlympusCell[][]; // 5 rows x 6 cols
  winningSyms: OlympusSymId[];
  stepBaseWin: number;
}

export interface OlympusSpinResult {
  steps: OlympusTumbleStep[];
  finalGrid: OlympusCell[][];
  scatterCount: number;
  freeSpinsAwarded: number;
  roundOrbSum: number;
  appliedMultiplier: number;
  newAccumulatedMult: number;
  maxWinCapped: boolean;
  totalPayout: number;
}

// Authentic Gates of Olympus 1000 Paytable (multiplier of total bet for 8-9, 10-11, 12+ anywhere)
export const OLYMPUS_PAYTABLE: Record<
  Exclude<OlympusSymId, 'scatter' | 'orb'>,
  { 8: number; 10: number; 12: number }
> = {
  crown: { 8: 10, 10: 25, 12: 50 },
  hourglass: { 8: 2.5, 10: 10, 12: 25 },
  ring: { 8: 2, 10: 5, 12: 15 },
  chalice: { 8: 1.5, 10: 2, 12: 12 },
  ruby: { 8: 1.0, 10: 1.5, 12: 10 },
  amethyst: { 8: 0.8, 10: 1.2, 12: 8 },
  topaz: { 8: 0.5, 10: 1.0, 12: 5 },
  emerald: { 8: 0.4, 10: 0.9, 12: 4 },
  sapphire: { 8: 0.25, 10: 0.75, 12: 2 },
};

// Virtual Reel Strips (6 distinct strips, realistic symbol clustering & frequency)
const BASE_OLYMPUS_STRIP: readonly OlympusSymId[] = [
  'sapphire', 'sapphire', 'emerald', 'topaz', 'amethyst', 'ruby',
  'chalice', 'sapphire', 'emerald', 'emerald', 'topaz', 'ring',
  'orb', 'sapphire', 'topaz', 'amethyst', 'ruby', 'hourglass',
  'emerald', 'sapphire', 'chalice', 'topaz', 'amethyst', 'scatter',
  'ruby', 'emerald', 'sapphire', 'ring', 'crown', 'topaz',
  'amethyst', 'emerald', 'sapphire', 'chalice', 'ruby', 'orb',
  'topaz', 'sapphire', 'amethyst', 'emerald', 'hourglass', 'ring',
  'ruby', 'chalice', 'crown', 'sapphire', 'emerald', 'topaz',
];

const OLYMPUS_REEL_STRIPS: readonly (readonly OlympusSymId[])[] = [
  BASE_OLYMPUS_STRIP,
  [...BASE_OLYMPUS_STRIP.slice(8), ...BASE_OLYMPUS_STRIP.slice(0, 8)],
  [...BASE_OLYMPUS_STRIP.slice(16), ...BASE_OLYMPUS_STRIP.slice(0, 16)],
  [...BASE_OLYMPUS_STRIP.slice(24), ...BASE_OLYMPUS_STRIP.slice(0, 24)],
  [...BASE_OLYMPUS_STRIP.slice(32), ...BASE_OLYMPUS_STRIP.slice(0, 32)],
  [...BASE_OLYMPUS_STRIP.slice(40), ...BASE_OLYMPUS_STRIP.slice(0, 40)],
];

// Authentic Gates of Olympus 1000 Orb Values + Weighted Distribution
const OLYMPUS_ORB_WEIGHTS: ReadonlyArray<{ mult: number; weight: number }> = [
  { mult: 2, weight: 280 },
  { mult: 3, weight: 220 },
  { mult: 4, weight: 160 },
  { mult: 5, weight: 130 },
  { mult: 6, weight: 90 },
  { mult: 8, weight: 75 },
  { mult: 10, weight: 65 },
  { mult: 12, weight: 45 },
  { mult: 15, weight: 35 },
  { mult: 20, weight: 24 },
  { mult: 25, weight: 18 },
  { mult: 50, weight: 10 },
  { mult: 100, weight: 5 },
  { mult: 250, weight: 2 },
  { mult: 500, weight: 1 },
  { mult: 1000, weight: 0.45 },
];

export const OLYMPUS_MAX_WIN_MULT = 15000;

function rollOlympusOrb(rng: () => number, minOrb: number): number {
  const eligible = OLYMPUS_ORB_WEIGHTS.filter((o) => o.mult >= minOrb);
  const totalW = eligible.reduce((s, o) => s + o.weight, 0);
  let r = rng() * totalW;
  for (const item of eligible) {
    r -= item.weight;
    if (r <= 0) return item.mult;
  }
  return eligible[0].mult;
}

function makeCellFromSym(
  sym: OlympusSymId,
  rng: () => number,
  anteBet: boolean,
  minOrb: number
): OlympusCell {
  // Ante bet doubles scatter opportunity on non-orb stops
  if (anteBet && sym === 'sapphire' && rng() < 0.045) {
    return { sym: 'scatter' };
  }
  if (sym === 'orb') {
    return { sym: 'orb', orbMult: rollOlympusOrb(rng, minOrb) };
  }
  return { sym };
}

export function spinOlympus1000(
  bet: number,
  options?: {
    anteBet?: boolean;
    inFreeSpins?: boolean;
    accumulatedMult?: number;
    forceBonus?: 'normal' | 'super';
    rng?: () => number;
  }
): OlympusSpinResult {
  const rng = options?.rng ?? secureRandom;
  const ante = Boolean(options?.anteBet);
  const inFreeSpins = Boolean(options?.inFreeSpins);
  const prevAccum = options?.accumulatedMult ?? 0;
  const minOrb = options?.forceBonus === 'super' ? 10 : 2;

  // Initialize virtual reel pointers for each of the 6 columns
  const stripCursors = OLYMPUS_REEL_STRIPS.map((strip) => Math.floor(rng() * strip.length));

  const nextStopForCol = (c: number): OlympusCell => {
    const strip = OLYMPUS_REEL_STRIPS[c];
    stripCursors[c] = (stripCursors[c] - 1 + strip.length) % strip.length;
    return makeCellFromSym(strip[stripCursors[c]], rng, ante, minOrb);
  };

  let grid: OlympusCell[][] = Array.from({ length: 5 }, () => Array<OlympusCell>(6));
  for (let c = 0; c < 6; c++) {
    // Fill column bottom-to-top from consecutive stops on its virtual reel strip
    for (let r = 4; r >= 0; r--) {
      grid[r][c] = nextStopForCol(c);
    }
  }

  if (options?.forceBonus) {
    const cols = [0, 1, 3, 5];
    for (const c of cols) {
      grid[Math.floor(rng() * 5)][c] = { sym: 'scatter' };
    }
  }

  const steps: OlympusTumbleStep[] = [];
  let baseWinSum = 0;

  for (let tumble = 0; tumble < 12; tumble++) {
    const counts = new Map<OlympusSymId, number>();
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 6; c++) {
        const s = grid[r][c].sym;
        if (s !== 'scatter' && s !== 'orb') {
          counts.set(s, (counts.get(s) ?? 0) + 1);
        }
      }
    }

    const winningSyms: OlympusSymId[] = [];
    let stepBaseWin = 0;
    for (const [sym, cnt] of counts.entries()) {
      if (cnt >= 8) {
        winningSyms.push(sym);
        const payDef = OLYMPUS_PAYTABLE[sym as Exclude<OlympusSymId, 'scatter' | 'orb'>];
        const tierMult = cnt >= 12 ? payDef[12] : cnt >= 10 ? payDef[10] : payDef[8];
        stepBaseWin += Math.round(bet * tierMult);
      }
    }

    steps.push({
      grid: grid.map((row) => row.map((cell) => ({ ...cell }))),
      winningSyms,
      stepBaseWin,
    });

    if (winningSyms.length === 0) break;
    baseWinSum += stepBaseWin;

    // Collapse & drop next consecutive stops from each column's virtual reel strip
    const winSet = new Set(winningSyms);
    const nextGrid: OlympusCell[][] = Array.from({ length: 5 }, () => Array<OlympusCell>(6));
    for (let c = 0; c < 6; c++) {
      const surviving: OlympusCell[] = [];
      for (let r = 0; r < 5; r++) {
        if (!winSet.has(grid[r][c].sym)) surviving.push(grid[r][c]);
      }
      while (surviving.length < 5) {
        surviving.unshift(nextStopForCol(c));
      }
      for (let r = 0; r < 5; r++) {
        nextGrid[r][c] = surviving[r];
      }
    }
    grid = nextGrid;
  }

  let scatterCount = 0;
  let roundOrbSum = 0;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 6; c++) {
      const cell = grid[r][c];
      if (cell.sym === 'scatter') scatterCount++;
      if (cell.sym === 'orb' && cell.orbMult !== undefined) {
        roundOrbSum += cell.orbMult;
      }
    }
  }

  const freeSpinsAwarded = scatterCount >= 4 ? (inFreeSpins ? 5 : 15) : 0;

  // Authentic Gates of Olympus 1000 Free Spins Rule:
  // Global accumulated multiplier ONLY applies & grows when there is a win AND at least 1 new Orb lands on that spin!
  let appliedMultiplier = 1;
  let newAccumulatedMult = prevAccum;
  if (baseWinSum > 0) {
    if (inFreeSpins) {
      if (roundOrbSum > 0) {
        newAccumulatedMult = prevAccum + roundOrbSum;
        appliedMultiplier = Math.max(1, newAccumulatedMult);
      } else {
        appliedMultiplier = 1;
      }
    } else {
      appliedMultiplier = Math.max(1, roundOrbSum);
    }
  }

  const scatterPay =
    scatterCount >= 4 ? Math.round(bet * (scatterCount === 4 ? 3 : scatterCount === 5 ? 5 : 100)) : 0;
  const rawPayout = baseWinSum * appliedMultiplier + scatterPay;
  const maxCap = Math.round(bet * OLYMPUS_MAX_WIN_MULT);
  const maxWinCapped = rawPayout > maxCap;
  const totalPayout = Math.min(rawPayout, maxCap);

  return {
    steps,
    finalGrid: grid,
    scatterCount,
    freeSpinsAwarded,
    roundOrbSum,
    appliedMultiplier,
    newAccumulatedMult,
    maxWinCapped,
    totalPayout,
  };
}

// ==================== 2. PG SOFT MAHJONG CASCADE (2,000 Ways + Virtual Reels + Gold Frames -> Wild) ====================

export interface PgCell {
  sym: SlotSymbolId;
  goldFrame: boolean;
}

export interface PgCascadeStep {
  cols: PgCell[][]; // 5 columns of heights [4,5,5,5,4]
  multiplier: number;
  stepPayout: number;
  winningPositions: Set<string>;
}

export interface PgSpinResult {
  steps: PgCascadeStep[];
  scatterCount: number;
  freeSpinsAwarded: number;
  totalPayout: number;
}

const PG_HEIGHTS = [4, 5, 5, 5, 4] as const;

// Virtual Reel Strips for 5-column Mahjong Ways layout
const PG_BASE_STRIP: readonly SlotSymbolId[] = [
  'cherry', 'spade', 'bar', 'cherry', 'bell', 'spade', 'diamond', 'cherry',
  'bar', 'spade', 'seven', 'cherry', 'bell', 'scatter', 'spade', 'bar',
  'diamond', 'cherry', 'crown', 'spade', 'bar', 'bell', 'cherry', 'spade',
  'seven', 'bar', 'cherry', 'wild', 'diamond', 'spade', 'bell', 'cherry',
  'bar', 'crown', 'spade', 'cherry', 'bell', 'diamond', 'bar', 'spade',
];

const PG_REEL_STRIPS: readonly (readonly SlotSymbolId[])[] = [
  PG_BASE_STRIP,
  [...PG_BASE_STRIP.slice(7), ...PG_BASE_STRIP.slice(0, 7)],
  [...PG_BASE_STRIP.slice(14), ...PG_BASE_STRIP.slice(0, 14)],
  [...PG_BASE_STRIP.slice(21), ...PG_BASE_STRIP.slice(0, 21)],
  [...PG_BASE_STRIP.slice(28), ...PG_BASE_STRIP.slice(0, 28)],
];

// Calibrated exact Ways-Per-Bet paytable (no arbitrary fudge factor!)
const PG_WAYS_PAY: Record<SlotSymbolId, { 3: number; 4: number; 5: number }> = {
  cherry: { 3: 0.08, 4: 0.2, 5: 0.5 },
  spade: { 3: 0.1, 4: 0.25, 5: 0.7 },
  bar: { 3: 0.14, 4: 0.35, 5: 1.0 },
  bell: { 3: 0.2, 4: 0.55, 5: 1.6 },
  diamond: { 3: 0.3, 4: 0.85, 5: 2.5 },
  seven: { 3: 0.45, 4: 1.4, 5: 4.0 },
  crown: { 3: 0.75, 4: 2.4, 5: 7.5 },
  wild: { 3: 1.2, 4: 4.0, 5: 12.0 },
  scatter: { 3: 0, 4: 0, 5: 0 },
};

export function spinPgCascade(
  bet: number,
  options?: { inFreeSpins?: boolean; forceBonus?: boolean; rng?: () => number }
): PgSpinResult {
  const rng = options?.rng ?? secureRandom;
  const multTrail = options?.inFreeSpins ? [2, 4, 6, 10] : [1, 2, 3, 5];
  const cursors = PG_REEL_STRIPS.map((s) => Math.floor(rng() * s.length));

  const nextPgCell = (colIdx: number): PgCell => {
    const strip = PG_REEL_STRIPS[colIdx];
    cursors[colIdx] = (cursors[colIdx] - 1 + strip.length) % strip.length;
    const sym = strip[cursors[colIdx]];
    const canGold = colIdx >= 1 && colIdx <= 3 && sym !== 'wild' && sym !== 'scatter';
    // In Free Spins, Reel 3 (colIdx === 2) is heavily Gold-Plated like Mahjong Ways 2!
    const goldProb = options?.inFreeSpins && colIdx === 2 ? 0.85 : 0.22;
    return { sym, goldFrame: canGold && rng() < goldProb };
  };

  let cols: PgCell[][] = PG_HEIGHTS.map((h, colIdx) => {
    const col = Array<PgCell>(h);
    for (let r = h - 1; r >= 0; r--) {
      col[r] = nextPgCell(colIdx);
    }
    return col;
  });

  if (options?.forceBonus) {
    for (const c of [0, 2, 4]) {
      cols[c][Math.floor(rng() * PG_HEIGHTS[c])] = { sym: 'scatter', goldFrame: false };
    }
  }

  const steps: PgCascadeStep[] = [];
  let totalPayout = 0;

  for (let cascade = 0; cascade < 8; cascade++) {
    const mult = multTrail[Math.min(cascade, multTrail.length - 1)];
    const winPositions = new Set<string>();
    let stepPayout = 0;

    const col0Syms = new Set(cols[0].map((c) => c.sym).filter((s) => s !== 'scatter'));
    for (const target of col0Syms) {
      const matchPerCol: number[] = [];
      let ways = 1;
      for (let c = 0; c < 5; c++) {
        let countInCol = 0;
        for (let r = 0; r < cols[c].length; r++) {
          const s = cols[c][r].sym;
          if (s === target || s === 'wild') countInCol++;
        }
        if (countInCol === 0) break;
        matchPerCol.push(countInCol);
        ways *= countInCol;
      }

      if (matchPerCol.length >= 3) {
        const len = matchPerCol.length as 3 | 4 | 5;
        stepPayout += Math.round(bet * PG_WAYS_PAY[target][len] * ways * mult);
        for (let c = 0; c < len; c++) {
          for (let r = 0; r < cols[c].length; r++) {
            const s = cols[c][r].sym;
            if (s === target || s === 'wild') winPositions.add(`${c}-${r}`);
          }
        }
      }
    }

    steps.push({
      cols: cols.map((col) => col.map((cell) => ({ ...cell }))),
      multiplier: mult,
      stepPayout,
      winningPositions: winPositions,
    });

    if (winPositions.size === 0) break;
    totalPayout += stepPayout;

    // Gold-framed winning symbols turn into Wild; non-gold winning symbols vanish
    const nextCols: PgCell[][] = cols.map((col, colIdx) => {
      const kept: PgCell[] = [];
      for (let r = 0; r < col.length; r++) {
        const key = `${colIdx}-${r}`;
        if (winPositions.has(key)) {
          if (col[r].goldFrame) {
            kept.push({ sym: 'wild', goldFrame: false });
          }
        } else {
          kept.push(col[r]);
        }
      }
      while (kept.length < PG_HEIGHTS[colIdx]) {
        kept.unshift(nextPgCell(colIdx));
      }
      return kept;
    });
    cols = nextCols;
  }

  let scatterCount = 0;
  for (const col of cols) {
    for (const cell of col) {
      if (cell.sym === 'scatter') scatterCount++;
    }
  }
  const freeSpinsAwarded = scatterCount >= 3 ? (options?.inFreeSpins ? 6 : 12) : 0;
  totalPayout = Math.min(totalPayout, Math.round(bet * 25000));

  return { steps, scatterCount, freeSpinsAwarded, totalPayout };
}

// ==================== 3. HACKSAW DUELREELS VS (15 Paylines + 2-Sided Outlaw vs Lawman Duel) ====================

export interface DuelReelColumnInfo {
  col: number;
  triggered: boolean;
  multiplier: number;
  outlawMult: number;
  lawmanMult: number;
  winner: 'outlaw' | 'lawman' | null;
}

export interface DuelSpinResult {
  grid: SlotSymbolId[][]; // 5x5
  duelReels: DuelReelColumnInfo[];
  scatterCount: number;
  freeSpinsAwarded: number;
  winningLines: number[];
  totalPayout: number;
}

const DUEL_MULTS = [2, 3, 4, 5, 6, 8, 10, 15, 20, 25, 50, 100] as const;

// 15 authentic Hacksaw Wanted Dead or a Wild 5x5 Paylines
export const DUEL_PAYLINES: readonly (readonly [number, number, number, number, number])[] = [
  [0, 0, 0, 0, 0],
  [1, 1, 1, 1, 1],
  [2, 2, 2, 2, 2],
  [3, 3, 3, 3, 3],
  [4, 4, 4, 4, 4],
  [0, 1, 2, 3, 4],
  [4, 3, 2, 1, 0],
  [0, 0, 1, 2, 2],
  [4, 4, 3, 2, 2],
  [2, 1, 0, 1, 2],
  [2, 3, 4, 3, 2],
  [1, 0, 0, 0, 1],
  [3, 4, 4, 4, 3],
  [1, 2, 3, 2, 1],
  [3, 2, 1, 2, 3],
];

const DUEL_LINE_PAY: Record<SlotSymbolId, { 3: number; 4: number; 5: number }> = {
  cherry: { 3: 0.1, 4: 0.4, 5: 1.0 },
  spade: { 3: 0.15, 4: 0.5, 5: 1.2 },
  bar: { 3: 0.25, 4: 0.8, 5: 2.0 },
  bell: { 3: 0.4, 4: 1.2, 5: 3.5 },
  diamond: { 3: 0.6, 4: 2.0, 5: 5.0 },
  seven: { 3: 1.0, 4: 3.5, 5: 10.0 },
  crown: { 3: 2.0, 4: 6.0, 5: 20.0 },
  wild: { 3: 2.5, 4: 8.0, 5: 20.0 },
  scatter: { 3: 0, 4: 0, 5: 0 },
};

function pickDuelMult(rng: () => number): number {
  const idx = Math.min(DUEL_MULTS.length - 1, Math.floor(Math.pow(rng(), 2.2) * DUEL_MULTS.length));
  return DUEL_MULTS[idx];
}

export function spinDuelReels(
  bet: number,
  options?: { inFreeSpins?: boolean; superMode?: boolean; forceBonus?: boolean; rng?: () => number }
): DuelSpinResult {
  const rng = options?.rng ?? secureRandom;
  const baseSyms: SlotSymbolId[] = ['cherry', 'spade', 'bar', 'bell', 'diamond', 'seven', 'crown'];
  const grid: SlotSymbolId[][] = Array.from({ length: 5 }, () =>
    Array.from({ length: 5 }, () => {
      const roll = rng();
      if (roll < 0.045) return 'scatter';
      if (roll < 0.095) return 'wild';
      // Skew slightly toward lower symbols for authentic Hacksaw volatility
      const sIdx = Math.min(baseSyms.length - 1, Math.floor(Math.pow(rng(), 1.35) * baseSyms.length));
      return baseSyms[sIdx];
    })
  );

  if (options?.forceBonus) {
    for (const c of [0, 2, 4]) {
      grid[Math.floor(rng() * 5)][c] = 'scatter';
    }
  }

  // Count scatters before VS reels expand into full-reel Wilds
  let scatterCount = 0;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      if (grid[r][c] === 'scatter') scatterCount++;
    }
  }

  // DuelReels VS trigger chance per column with 2-sided Outlaw vs Lawman duel
  const vsChance = options?.superMode ? 0.34 : options?.inFreeSpins ? 0.25 : 0.12;
  const duelReels: DuelReelColumnInfo[] = [];
  for (let c = 0; c < 5; c++) {
    const triggered = rng() < vsChance;
    if (triggered) {
      const outlawMult = pickDuelMult(rng);
      const lawmanMult = pickDuelMult(rng);
      const winner: 'outlaw' | 'lawman' = rng() < 0.5 ? 'outlaw' : 'lawman';
      const winningMult = winner === 'outlaw' ? outlawMult : lawmanMult;
      duelReels.push({
        col: c,
        triggered: true,
        multiplier: winningMult,
        outlawMult,
        lawmanMult,
        winner,
      });
      for (let r = 0; r < 5; r++) {
        grid[r][c] = 'wild';
      }
    } else {
      duelReels.push({
        col: c,
        triggered: false,
        multiplier: 1,
        outlawMult: 1,
        lawmanMult: 1,
        winner: null,
      });
    }
  }

  let totalPayout = 0;
  const winningLines: number[] = [];

  DUEL_PAYLINES.forEach((line, lineIdx) => {
    const lineSyms = line.map((r, c) => grid[r][c]);
    if (lineSyms[0] === 'scatter') return;
    let target: SlotSymbolId = 'wild';
    for (const s of lineSyms) {
      if (s !== 'wild' && s !== 'scatter') {
        target = s;
        break;
      }
    }
    let count = 0;
    let duelMultSum = 0;
    for (let c = 0; c < 5; c++) {
      const s = lineSyms[c];
      if (s === target || s === 'wild') {
        count++;
        if (duelReels[c].triggered) duelMultSum += duelReels[c].multiplier;
      } else {
        break;
      }
    }
    if (count >= 3) {
      const base = DUEL_LINE_PAY[target][count as 3 | 4 | 5];
      const mult = Math.max(1, duelMultSum);
      totalPayout += Math.round(bet * base * mult);
      winningLines.push(lineIdx);
    }
  });

  const freeSpinsAwarded = scatterCount >= 3 ? (options?.inFreeSpins ? 4 : 10) : 0;
  totalPayout = Math.min(totalPayout, Math.round(bet * 12500));

  return { grid, duelReels, scatterCount, freeSpinsAwarded, winningLines, totalPayout };
}
