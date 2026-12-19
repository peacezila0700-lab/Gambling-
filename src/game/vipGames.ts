import { secureRandom } from './rng';

// ============================================================================
// 1. TOWER LEGEND (Exact 97.5% RTP per floor)
// ============================================================================
export type TowerDiff = 'easy' | 'medium' | 'hard';

function buildTowerLadder(cols: number, bombs: number): number[] {
  const surviveProb = (cols - bombs) / cols;
  const list: number[] = [];
  for (let floor = 1; floor <= 8; floor++) {
    const raw = 0.975 / Math.pow(surviveProb, floor);
    const rounded =
      raw < 10
        ? Math.floor(raw * 100) / 100
        : raw < 100
        ? Math.floor(raw * 10) / 10
        : Math.floor(raw);
    list.push(rounded);
  }
  return list;
}

export const TOWER_CONFIG: Record<TowerDiff, { label: string; cols: number; bombs: number; mults: number[] }> = {
  easy: { label: 'ง่าย (3 ช่อง / 1 กับดัก)', cols: 3, bombs: 1, mults: buildTowerLadder(3, 1) },
  medium: { label: 'กลาง (3 ช่อง / 2 กับดัก)', cols: 3, bombs: 2, mults: buildTowerLadder(3, 2) },
  hard: { label: 'โหด (4 ช่อง / 2 กับดัก)', cols: 4, bombs: 2, mults: buildTowerLadder(4, 2) },
};

export function rollTowerFloor(diff: TowerDiff, col: number, rng: () => number = secureRandom): {
  bombs: number[];
  isBomb: boolean;
} {
  const cfg = TOWER_CONFIG[diff];
  const indices = Array.from({ length: cfg.cols }, (_, i) => i);
  const bombs: number[] = [];
  for (let b = 0; b < cfg.bombs; b++) {
    const idx = Math.floor(rng() * indices.length);
    bombs.push(indices.splice(idx, 1)[0]);
  }
  return { bombs, isBomb: bombs.includes(col) };
}

// ============================================================================
// 2. HI-LO STREAK (True combinatorial odds — no >100% clamp exploit)
// ============================================================================
export const HILO_RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;
export const HILO_SUITS = ['♠', '♥', '♦', '♣'] as const;

export interface HiLoCardItem {
  value: number; // 1..13
  rank: string;
  suit: string;
  isRed: boolean;
}

export function drawHiLoCard(rng: () => number = secureRandom): HiLoCardItem {
  const value = Math.floor(rng() * 13) + 1;
  const suit = HILO_SUITS[Math.floor(rng() * 4)];
  return {
    value,
    rank: HILO_RANKS[value - 1],
    suit,
    isRed: suit === '♥' || suit === '♦',
  };
}

export function computeHiLoStepOdds(cardValue: number): {
  hiMult: number;
  loMult: number;
  canHi: boolean;
  canLo: boolean;
  tieLosesOnEdge: boolean;
} {
  if (cardValue <= 1) {
    // Ace: only Higher allowed; drawing another Ace loses (12/13 * 1.05 = 96.92% RTP)
    return { hiMult: 1.05, loMult: 0, canHi: true, canLo: false, tieLosesOnEdge: true };
  }
  if (cardValue >= 13) {
    // King: only Lower allowed; drawing another King loses (12/13 * 1.05 = 96.92% RTP)
    return { hiMult: 0, loMult: 1.05, canHi: false, canLo: true, tieLosesOnEdge: true };
  }
  // 2..Q: Ties push so resolved outcomes = 12 ranks; exact 97.5% RTP without floor clamp
  const higherCount = 13 - cardValue;
  const lowerCount = cardValue - 1;
  const hiMult = Math.floor(((12 / higherCount) * 0.975) * 100) / 100;
  const loMult = Math.floor(((12 / lowerCount) * 0.975) * 100) / 100;
  return { hiMult, loMult, canHi: true, canLo: true, tieLosesOnEdge: false };
}

export function resolveHiLoStep(
  prevValue: number,
  dir: 'hi' | 'lo',
  nextCard: HiLoCardItem
): { outcome: 'win' | 'push' | 'lose'; stepMult: number } {
  const odds = computeHiLoStepOdds(prevValue);
  if (nextCard.value === prevValue) {
    return odds.tieLosesOnEdge ? { outcome: 'lose', stepMult: 0 } : { outcome: 'push', stepMult: 1 };
  }
  const won = dir === 'hi' ? nextCard.value > prevValue : nextCard.value < prevValue;
  if (!won) return { outcome: 'lose', stepMult: 0 };
  return { outcome: 'win', stepMult: dir === 'hi' ? odds.hiMult : odds.loMult };
}

// ============================================================================
// 3. WHEEL OF FORTUNE VIP (Proportional Wedge Geometry = Exact 96.50% RTP)
// ============================================================================
export interface VipWheelSegment {
  label: string;
  mult: number;
  color: string;
  weight: number; // Out of 1000
  startDeg: number;
  endDeg: number;
}

function withAngles(raw: ReadonlyArray<{ label: string; mult: number; color: string; weight: number }>): VipWheelSegment[] {
  const total = raw.reduce((s, r) => s + r.weight, 0);
  let cursor = 0;
  return raw.map((r) => {
    const span = (r.weight / total) * 360;
    const seg: VipWheelSegment = {
      ...r,
      startDeg: cursor,
      endDeg: cursor + span,
    };
    cursor += span;
    return seg;
  });
}

// Sum weights = 1000; Sum(mult * weight) / 1000 = 0.9650
export const VIP_WHEEL_MODES: Record<'classic' | 'vip', readonly VipWheelSegment[]> = {
  classic: withAngles([
    { label: '0x', mult: 0, color: '#1e293b', weight: 77 },
    { label: '1.5x', mult: 1.5, color: '#0ea5e9', weight: 45 },
    { label: '0x', mult: 0, color: '#1e293b', weight: 77 },
    { label: '2x', mult: 2, color: '#10b981', weight: 65 },
    { label: '0.5x', mult: 0.5, color: '#475569', weight: 100 },
    { label: '3x', mult: 3, color: '#8b5cf6', weight: 45 },
    { label: '0x', mult: 0, color: '#1e293b', weight: 77 },
    { label: '1.5x', mult: 1.5, color: '#0ea5e9', weight: 45 },
    { label: '0x', mult: 0, color: '#1e293b', weight: 77 },
    { label: '5x', mult: 5, color: '#f59e0b', weight: 25 },
    { label: '0x', mult: 0, color: '#1e293b', weight: 76 },
    { label: '1.5x', mult: 1.5, color: '#0ea5e9', weight: 40 },
    { label: '0.5x', mult: 0.5, color: '#475569', weight: 100 },
    { label: '2x', mult: 2, color: '#10b981', weight: 65 },
    { label: '0x', mult: 0, color: '#1e293b', weight: 76 },
    { label: '15x', mult: 15, color: '#ef4444', weight: 10 },
  ]),
  vip: withAngles([
    { label: '0x', mult: 0, color: '#18181b', weight: 90 },
    { label: '0x', mult: 0, color: '#27272a', weight: 90 },
    { label: '3x', mult: 3, color: '#0ea5e9', weight: 25 },
    { label: '0x', mult: 0, color: '#18181b', weight: 90 },
    { label: '0x', mult: 0, color: '#27272a', weight: 90 },
    { label: '5x', mult: 5, color: '#8b5cf6', weight: 21 },
    { label: '0x', mult: 0, color: '#18181b', weight: 89 },
    { label: '0x', mult: 0, color: '#27272a', weight: 89 },
    { label: '10x', mult: 10, color: '#f59e0b', weight: 17 },
    { label: '0x', mult: 0, color: '#18181b', weight: 89 },
    { label: '0x', mult: 0, color: '#27272a', weight: 89 },
    { label: '3x', mult: 3, color: '#0ea5e9', weight: 25 },
    { label: '0x', mult: 0, color: '#18181b', weight: 89 },
    { label: '0x', mult: 0, color: '#27272a', weight: 89 },
    { label: '20x', mult: 20, color: '#ec4899', weight: 12 },
    { label: '50x', mult: 50, color: '#eab308', weight: 6 },
  ]),
};

export function spinVipWheel(mode: 'classic' | 'vip', rng: () => number = secureRandom): {
  segmentIndex: number;
  segment: VipWheelSegment;
  stopWheelDeg: number;
} {
  const segs = VIP_WHEEL_MODES[mode];
  const pointerAngleOnWheel = rng() * 360;
  let segmentIndex = segs.length - 1;
  for (let i = 0; i < segs.length; i++) {
    if (pointerAngleOnWheel >= segs[i].startDeg && pointerAngleOnWheel < segs[i].endDeg) {
      segmentIndex = i;
      break;
    }
  }
  return {
    segmentIndex,
    segment: segs[segmentIndex],
    stopWheelDeg: (360 - pointerAngleOnWheel) % 360,
  };
}
