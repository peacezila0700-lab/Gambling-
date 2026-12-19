import { secureRandom } from './rng';

/**
 * Pure calibrated casino engines for the 4 Bonus Slot Cabinets:
 * 1. Mahjong Ways BKK (5x4 gold-frame ways cascade)
 * 2. Lucky Neko Fortune (5x4 +2x cat multiplier ways)
 * 3. Cyber Neon 777 (5x3 Payline + Hold & Respin Jackpot Orbs)
 * 4. Sweet Bonanza Siam (6x5 Scatter Pay + Rainbow Bombs)
 */

// ==================== 1. MAHJONG WAYS BKK ====================
export interface MahjongTile {
  id: string;
  emoji: string;
  label: string;
  payout: number;
  isGold: boolean;
  isWild?: boolean;
  isScatter?: boolean;
}

export const MAHJONG_POOL: Array<{ id: string; emoji: string; label: string; payout: number; weight: number }> = [
  { id: 'fa', emoji: '🀅', label: '发 มังกรเขียว', payout: 2.1, weight: 8 },
  { id: 'zhong', emoji: '🀄', label: '中 มังกรแดง', payout: 1.6, weight: 10 },
  { id: 'bai', emoji: '🀆', label: '白 ไพ่ขาว', payout: 1.15, weight: 13 },
  { id: 'wan', emoji: '🀇', label: 'หมื่นทอง', payout: 0.78, weight: 18 },
  { id: 'tiao', emoji: '🀐', label: 'ไผ่หยก', payout: 0.56, weight: 21 },
  { id: 'tong', emoji: '🀙', label: 'เหรียญกลม', payout: 0.44, weight: 24 },
  { id: 'scatter', emoji: '🏮', label: 'โคม Scatter', payout: 0, weight: 0.95 },
];

export function rollMahjongTile(col: number, rng: () => number = secureRandom, inFreeSpins = false): MahjongTile {
  const pool = inFreeSpins ? MAHJONG_POOL.map((p) => (p.id === 'scatter' ? { ...p, weight: 0.15 } : p)) : MAHJONG_POOL;
  const total = pool.reduce((s, p) => s + p.weight, 0);
  let r = rng() * total;
  let picked = pool[pool.length - 1];
  for (const item of pool) {
    r -= item.weight;
    if (r <= 0) {
      picked = item;
      break;
    }
  }
  const isScatter = picked.id === 'scatter';
  const isGold = !isScatter && col >= 1 && col <= 3 && rng() < (inFreeSpins ? 0.203 : 0.16);
  return {
    id: picked.id,
    emoji: picked.emoji,
    label: picked.label,
    payout: picked.payout,
    isGold,
    isScatter,
  };
}

export function makeMahjongGrid(rng: () => number = secureRandom, inFreeSpins = false): MahjongTile[][] {
  return Array.from({ length: 4 }, () =>
    Array.from({ length: 5 }, (_, c) => rollMahjongTile(c, rng, inFreeSpins))
  );
}

export interface MahjongCascadeStep {
  grid: MahjongTile[][];
  matched: Set<string>;
  mult: number;
  stepPayout: number;
}

export interface MahjongSpinResult {
  steps: MahjongCascadeStep[];
  finalGrid: MahjongTile[][];
  scatterCount: number;
  freeSpinsAwarded: number;
  totalPayout: number;
}

export function spinMahjongWaysBkk(
  bet: number,
  options?: { inFreeSpins?: boolean; forceBonus?: boolean; rng?: () => number }
): MahjongSpinResult {
  const rng = options?.rng ?? secureRandom;
  const inFreeSpins = Boolean(options?.inFreeSpins);
  const multSteps = inFreeSpins ? [6, 10, 16, 25] : [1, 2, 3, 5];

  let currentGrid = makeMahjongGrid(rng, inFreeSpins);
  if (options?.forceBonus) {
    currentGrid[1][1] = { id: 'scatter', emoji: '🏮', label: 'โคม Scatter', payout: 0, isGold: false, isScatter: true };
    currentGrid[2][2] = { id: 'scatter', emoji: '🏮', label: 'โคม Scatter', payout: 0, isGold: false, isScatter: true };
    currentGrid[1][3] = { id: 'scatter', emoji: '🏮', label: 'โคม Scatter', payout: 0, isGold: false, isScatter: true };
  }

  const steps: MahjongCascadeStep[] = [];
  let totalPayout = 0;

  for (let step = 0; step < 8; step++) {
    const matched = new Set<string>();
    let stepWin = 0;
    const baseSymbols = new Set<string>();
    for (let r = 0; r < 4; r++) {
      const cell = currentGrid[r][0];
      if (!cell.isScatter && !cell.isWild) baseSymbols.add(cell.id);
    }

    baseSymbols.forEach((symId) => {
      const colsMatched: number[][] = [];
      for (let c = 0; c < 5; c++) {
        const rowsInCol: number[] = [];
        for (let r = 0; r < 4; r++) {
          if (currentGrid[r][c].id === symId || currentGrid[r][c].isWild) rowsInCol.push(r);
        }
        if (rowsInCol.length > 0) colsMatched.push(rowsInCol);
        else break;
      }
      if (colsMatched.length >= 3) {
        const ways = colsMatched.reduce((acc, rows) => acc * rows.length, 1);
        const symMeta = MAHJONG_POOL.find((p) => p.id === symId);
        const lengthBoost = colsMatched.length === 3 ? 0.00628 : colsMatched.length === 4 ? 0.0172 : 0.0486;
        stepWin += Math.round(bet * (symMeta?.payout ?? 0.45) * lengthBoost * Math.min(ways, 8));
        colsMatched.forEach((rows, cIdx) => rows.forEach((rIdx) => matched.add(`${rIdx}-${cIdx}`)));
      }
    });

    const mult = multSteps[Math.min(step, multSteps.length - 1)];
    const payoutNow = stepWin > 0 ? Math.round(stepWin * mult) : 0;
    steps.push({
      grid: currentGrid.map((row) => row.map((tile) => ({ ...tile }))),
      matched,
      mult,
      stepPayout: payoutNow,
    });

    if (payoutNow <= 0) break;
    totalPayout += payoutNow;

    const nextG = currentGrid.map((row) => [...row]);
    for (let c = 0; c < 5; c++) {
      const kept: MahjongTile[] = [];
      for (let r = 3; r >= 0; r--) {
        if (matched.has(`${r}-${c}`)) {
          if (currentGrid[r][c].isGold) {
            kept.unshift({
              id: 'wild',
              emoji: '🪙',
              label: 'WILD ทอง',
              payout: 0,
              isGold: false,
              isWild: true,
            });
          }
        } else {
          kept.unshift(currentGrid[r][c]);
        }
      }
      while (kept.length < 4) kept.unshift(rollMahjongTile(c, rng, inFreeSpins));
      for (let r = 0; r < 4; r++) nextG[r][c] = kept[r];
    }
    currentGrid = nextG;
  }

  let scatterCount = 0;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 5; c++) {
      if (currentGrid[r][c].isScatter) scatterCount += 1;
    }
  }
  const freeSpinsAwarded = scatterCount >= 3 ? (inFreeSpins ? 4 : 8 + (scatterCount - 3) * 2) : 0;

  return {
    steps,
    finalGrid: currentGrid,
    scatterCount,
    freeSpinsAwarded,
    totalPayout: Math.min(totalPayout, bet * 5000),
  };
}

// ==================== 2. LUCKY NEKO FORTUNE ====================
export const NEKO_SYMBOLS = [
  { id: 'cat', emoji: '🐱', name: 'เนโกะ +2x', pay: 0, weight: 3.5 },
  { id: 'drum', emoji: '🥁', name: 'กลองไทโกะ', pay: 2.35, weight: 9 },
  { id: 'lantern', emoji: '🏮', name: 'โคมญี่ปุ่น', pay: 1.65, weight: 12 },
  { id: 'fan', emoji: '🪭', name: 'พัดแดง', pay: 1.18, weight: 15 },
  { id: 'sushi', emoji: '🍣', name: 'ซูชิโอโทโร่', pay: 0.85, weight: 20 },
  { id: 'onigiri', emoji: '🍙', name: 'โอนิกิริ', pay: 0.62, weight: 25 },
  { id: 'wild', emoji: '⛩️', name: 'WILD ศาลเจ้า', pay: 0, weight: 2.8 },
] as const;

export type NekoSym = (typeof NEKO_SYMBOLS)[number];

export function rollNekoSymbol(rng: () => number = secureRandom): NekoSym {
  const total = NEKO_SYMBOLS.reduce((s, x) => s + x.weight, 0);
  let r = rng() * total;
  for (const s of NEKO_SYMBOLS) {
    r -= s.weight;
    if (r <= 0) return s;
  }
  return NEKO_SYMBOLS[5];
}

export function spinLuckyNeko(bet: number, rng: () => number = secureRandom): {
  grid: NekoSym[][];
  cats: number;
  roundMult: number;
  totalPayout: number;
} {
  const grid = Array.from({ length: 4 }, () => Array.from({ length: 5 }, () => rollNekoSymbol(rng)));
  let cats = 0;
  grid.forEach((row) => row.forEach((cell) => { if (cell.id === 'cat') cats += 1; }));
  const roundMult = 1 + cats * 2;

  let baseWin = 0;
  const firstColIds = new Set(grid.map((r) => r[0].id).filter((id) => id !== 'cat' && id !== 'wild'));
  firstColIds.forEach((symId) => {
    let len = 0;
    let ways = 1;
    for (let c = 0; c < 5; c++) {
      let count = 0;
      for (let r = 0; r < 4; r++) {
        if (grid[r][c].id === symId || grid[r][c].id === 'wild') count += 1;
      }
      if (count > 0) {
        len += 1;
        ways *= count;
      } else {
        break;
      }
    }
    if (len >= 3) {
      const meta = NEKO_SYMBOLS.find((x) => x.id === symId);
      const lenFactor = len === 3 ? 0.0198 : len === 4 ? 0.0606 : 0.1798;
      baseWin += Math.round(bet * (meta?.pay ?? 0.5) * lenFactor * Math.min(ways, 6));
    }
  });

  return {
    grid,
    cats,
    roundMult,
    totalPayout: Math.min(bet * 5000, Math.round(baseWin * roundMult)),
  };
}

// ==================== 3. CYBER NEON 777 (Hold & Respin) ====================
export interface CyberCell {
  kind: 'normal' | 'orb';
  emoji: string;
  label: string;
  orbMult?: number;
  orbTier?: 'cash' | 'MINI' | 'MINOR' | 'MAJOR' | 'GRAND';
}

export const CYBER_NORMALS = [
  { emoji: '7️⃣', label: '777', pay: 4.5, w: 8 },
  { emoji: '💎', label: 'เพชร', pay: 3.0, w: 12 },
  { emoji: '⚡', label: 'โวลต์', pay: 2.0, w: 18 },
  { emoji: '🍒', label: 'เชอร์รี่', pay: 1.2, w: 24 },
  { emoji: '🔔', label: 'ระฆัง', pay: 1.0, w: 26 },
] as const;

export function rollCyberCell(respinMode = false, rng: () => number = secureRandom): CyberCell {
  const orbChance = respinMode ? 0.091 : 0.0752;
  if (rng() < orbChance) {
    const r = rng();
    if (r < 0.0008) return { kind: 'orb', emoji: '👑', label: 'GRAND 250x', orbMult: 250, orbTier: 'GRAND' };
    if (r < 0.005) return { kind: 'orb', emoji: '🟣', label: 'MAJOR 60x', orbMult: 60, orbTier: 'MAJOR' };
    if (r < 0.025) return { kind: 'orb', emoji: '🔵', label: 'MINOR 20x', orbMult: 20, orbTier: 'MINOR' };
    if (r < 0.095) return { kind: 'orb', emoji: '🟢', label: 'MINI 8x', orbMult: 8, orbTier: 'MINI' };
    const cashMults = [1, 1.5, 2, 3, 5];
    const m = cashMults[Math.floor(rng() * cashMults.length)];
    return { kind: 'orb', emoji: '⚡', label: `${m}x`, orbMult: m, orbTier: 'cash' };
  }
  const total = CYBER_NORMALS.reduce((s, x) => s + x.w, 0);
  let p = rng() * total;
  for (const item of CYBER_NORMALS) {
    p -= item.w;
    if (p <= 0) return { kind: 'normal', emoji: item.emoji, label: item.label };
  }
  return { kind: 'normal', emoji: '🔔', label: 'ระฆัง' };
}

export function spinCyberBase(bet: number, rng: () => number = secureRandom): {
  grid: CyberCell[][];
  orbs: Record<string, CyberCell>;
  triggeredHoldRespin: boolean;
  linePayout: number;
} {
  const grid = Array.from({ length: 3 }, () => Array.from({ length: 5 }, () => rollCyberCell(false, rng)));
  const orbs: Record<string, CyberCell> = {};
  grid.forEach((row, r) => row.forEach((cell, c) => { if (cell.kind === 'orb') orbs[`${r}-${c}`] = cell; }));

  if (Object.keys(orbs).length >= 4) {
    return { grid, orbs, triggeredHoldRespin: true, linePayout: 0 };
  }

  let linePayout = 0;
  for (let r = 0; r < 3; r++) {
    const first = grid[r][0];
    if (first.kind !== 'normal') continue;
    let streak = 1;
    for (let c = 1; c < 5; c++) {
      if (grid[r][c].kind === 'normal' && grid[r][c].emoji === first.emoji) streak += 1;
      else break;
    }
    if (streak >= 3) {
      const meta = CYBER_NORMALS.find((x) => x.emoji === first.emoji);
      const factor = streak === 3 ? 0.25 : streak === 4 ? 0.75 : 2.4;
      linePayout += Math.round(bet * (meta?.pay ?? 1) * factor);
    }
  }
  return { grid, orbs, triggeredHoldRespin: false, linePayout };
}

export function stepCyberRespin(
  grid: CyberCell[][],
  locked: Record<string, CyberCell>,
  respinsLeft: number,
  rng: () => number = secureRandom
): {
  nextGrid: CyberCell[][];
  nextLocked: Record<string, CyberCell>;
  gotNewOrb: boolean;
  nextRemaining: number;
} {
  const nextLocked = { ...locked };
  let gotNewOrb = false;
  const nextGrid = grid.map((row, r) =>
    row.map((cell, c) => {
      const key = `${r}-${c}`;
      if (nextLocked[key]) return nextLocked[key];
      const rolled = rollCyberCell(true, rng);
      if (rolled.kind === 'orb') {
        nextLocked[key] = rolled;
        gotNewOrb = true;
      }
      return rolled;
    })
  );
  const totalOrbs = Object.keys(nextLocked).length;
  const nextRemaining = totalOrbs >= 15 ? 0 : gotNewOrb ? 3 : respinsLeft - 1;
  return { nextGrid, nextLocked, gotNewOrb, nextRemaining };
}

export function settleCyberHoldRespin(bet: number, locked: Record<string, CyberCell>): number {
  const totalOrbs = Object.keys(locked).length;
  const sumMult = Object.values(locked).reduce((s, o) => s + (o.orbMult ?? 0), 0);
  const fullBoardBonus = totalOrbs >= 15 ? 100 : 0;
  return Math.round(bet * (sumMult + fullBoardBonus));
}

// ==================== 4. SWEET BONANZA SIAM ====================
export interface SiamFruit {
  id: string;
  emoji: string;
  name: string;
  pay8: number;
  weight: number;
  bombMult?: number;
}

export const SIAM_FRUITS: readonly SiamFruit[] = [
  { id: 'durian', emoji: '🍈', name: 'ทุเรียนทอง', pay8: 2.8, weight: 9 },
  { id: 'mango', emoji: '🥭', name: 'มะม่วงสุก', pay8: 1.85, weight: 13 },
  { id: 'coconut', emoji: '🥥', name: 'มะพร้าวน้ำหอม', pay8: 1.25, weight: 16 },
  { id: 'pineapple', emoji: '🍍', name: 'สับปะรด', pay8: 0.92, weight: 19 },
  { id: 'watermelon', emoji: '🍉', name: 'แตงโม', pay8: 0.72, weight: 22 },
  { id: 'banana', emoji: '🍌', name: 'กล้วยหอม', pay8: 0.56, weight: 25 },
  { id: 'bomb', emoji: '💣', name: 'ระเบิดคูณ', pay8: 0, weight: 3.2 },
];

export function rollSiamCell(rng: () => number = secureRandom): SiamFruit {
  const total = SIAM_FRUITS.reduce((s, x) => s + x.weight, 0);
  let r = rng() * total;
  for (const f of SIAM_FRUITS) {
    r -= f.weight;
    if (r <= 0) {
      if (f.id === 'bomb') {
        const mults = [2, 3, 5, 8, 12, 25, 50];
        const pick = mults[Math.floor(Math.pow(rng(), 2.6) * mults.length)];
        return { ...f, bombMult: pick, name: `x${pick}` };
      }
      return f;
    }
  }
  return SIAM_FRUITS[5];
}

export function spinSweetBonanzaSiam(bet: number, rng: () => number = secureRandom): {
  grid: SiamFruit[][];
  winSet: Set<string>;
  bombSum: number;
  totalPayout: number;
} {
  const grid = Array.from({ length: 5 }, () => Array.from({ length: 6 }, () => rollSiamCell(rng)));
  const counts: Record<string, number> = {};
  let bombSum = 0;
  grid.forEach((row) =>
    row.forEach((cell) => {
      if (cell.id === 'bomb') bombSum += cell.bombMult ?? 2;
      else counts[cell.id] = (counts[cell.id] ?? 0) + 1;
    })
  );

  let baseWin = 0;
  const winSet = new Set<string>();
  Object.entries(counts).forEach(([id, cnt]) => {
    if (cnt >= 8) {
      winSet.add(id);
      const meta = SIAM_FRUITS.find((f) => f.id === id);
      const extra = cnt >= 12 ? 0.542 : cnt >= 10 ? 0.332 : 0.166;
      baseWin += Math.round(bet * (meta?.pay8 ?? 0.5) * extra);
    }
  });

  const appliedMult = baseWin > 0 && bombSum > 0 ? bombSum : 1;
  return {
    grid,
    winSet,
    bombSum,
    totalPayout: Math.min(bet * 5000, Math.round(baseWin * appliedMult)),
  };
}
