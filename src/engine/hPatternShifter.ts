import type { VehicleGear } from './vehiclePhysics';

export interface ShifterKnobPos {
  /** Normalized horizontal slot coordinate 0..1 */
  x: number;
  /** Normalized vertical slot coordinate 0..1 (0 = top row, 0.5 = neutral bar, 1 = bottom row) */
  y: number;
}

export interface ShifterStepResult {
  pos: ShifterKnobPos;
  gear: VehicleGear;
  changed: boolean;
}

export const GATE_COLS = [0.14, 0.38, 0.62, 0.86] as const;
export const NEUTRAL_Y = 0.5;
export const TOP_Y = 0.14;
export const BOTTOM_Y = 0.86;

const GATE_SNAP_HALF_W = 0.085;
const NEUTRAL_BAND_HALF_H = 0.14;
const ENGAGE_TOP_Y = 0.28;
const ENGAGE_BOTTOM_Y = 0.72;
const NEUTRAL_ENGAGE_MIN_Y = 0.35;
const NEUTRAL_ENGAGE_MAX_Y = 0.65;

export interface GateSlotDef {
  gear: VehicleGear;
  label: string;
  x: number;
  y: number;
}

export const H_GATE_SLOTS: readonly GateSlotDef[] = [
  { gear: 1, label: '1', x: GATE_COLS[0], y: TOP_Y },
  { gear: 2, label: '2', x: GATE_COLS[0], y: BOTTOM_Y },
  { gear: 3, label: '3', x: GATE_COLS[1], y: TOP_Y },
  { gear: 4, label: '4', x: GATE_COLS[1], y: BOTTOM_Y },
  { gear: 5, label: '5', x: GATE_COLS[2], y: TOP_Y },
  { gear: 6, label: '6', x: GATE_COLS[2], y: BOTTOM_Y },
  { gear: -1, label: 'R', x: GATE_COLS[3], y: BOTTOM_Y },
];

export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function getGateAnchorForGear(gear: VehicleGear): ShifterKnobPos {
  if (gear === 0) return { x: GATE_COLS[1], y: NEUTRAL_Y };
  const found = H_GATE_SLOTS.find((s) => s.gear === gear);
  return found ? { x: found.x, y: found.y } : { x: GATE_COLS[1], y: NEUTRAL_Y };
}

function nearestColIndex(x: number): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < GATE_COLS.length; i++) {
    const d = Math.abs(x - GATE_COLS[i]);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function detectGearAt(pos: ShifterKnobPos, currentGear: VehicleGear): VehicleGear {
  if (pos.y >= NEUTRAL_ENGAGE_MIN_Y && pos.y <= NEUTRAL_ENGAGE_MAX_Y) {
    return 0;
  }
  const colIdx = nearestColIndex(pos.x);
  if (Math.abs(pos.x - GATE_COLS[colIdx]) <= GATE_SNAP_HALF_W + 0.03) {
    if (pos.y <= ENGAGE_TOP_Y) {
      if (colIdx === 0) return 1;
      if (colIdx === 1) return 3;
      if (colIdx === 2) return 5;
    }
    if (pos.y >= ENGAGE_BOTTOM_Y) {
      if (colIdx === 0) return 2;
      if (colIdx === 1) return 4;
      if (colIdx === 2) return 6;
      if (colIdx === 3) return -1;
    }
  }
  return currentGear;
}

/**
 * Pure H-pattern slotted gate physics:
 * - Moving horizontally is ONLY permitted along the central Neutral crossbar (y ≈ 0.5).
 * - Moving vertically is ONLY permitted inside one of the 4 gear rails (1/2, 3/4, 5/6, R).
 * - Reverse column (col 3) only extends downward (no top slot).
 * - Dragging diagonally from e.g. gear 1 toward gear 3 pulls the knob down into Neutral first,
 *   then across to col 1, then up into 3 — just like a real mechanical stick shift!
 */
export function stepShifterKnob(
  prevPos: ShifterKnobPos,
  targetXRaw: number,
  targetYRaw: number,
  currentGear: VehicleGear
): ShifterStepResult {
  const tx = Math.max(GATE_COLS[0], Math.min(GATE_COLS[3], targetXRaw));
  const ty = Math.max(TOP_Y, Math.min(BOTTOM_Y, targetYRaw));

  const inNeutralBand = Math.abs(prevPos.y - NEUTRAL_Y) <= NEUTRAL_BAND_HALF_H;
  let nextX = prevPos.x;
  let nextY = prevPos.y;

  if (!inNeutralBand) {
    // Locked inside a vertical gear rail until pulled back through Neutral!
    const colIdx = nearestColIndex(prevPos.x);
    const railX = GATE_COLS[colIdx];
    const minRailY = colIdx === 3 ? NEUTRAL_Y : TOP_Y;
    nextX = railX;
    // Allow diagonal drag intent toward another column to pull knob smoothly toward Neutral
    if (Math.abs(tx - railX) > GATE_SNAP_HALF_W * 1.4) {
      const pullDir = NEUTRAL_Y > prevPos.y ? 1 : -1;
      const stepToNeutral = Math.min(Math.abs(NEUTRAL_Y - prevPos.y), Math.max(Math.abs(ty - prevPos.y), Math.abs(tx - railX) * 0.65));
      nextY = prevPos.y + pullDir * stepToNeutral;
    } else {
      nextY = Math.max(minRailY, Math.min(BOTTOM_Y, ty));
    }
  } else {
    // In the Neutral horizontal crossbar: freely slide left/right OR enter a vertical rail when aligned
    const colIdx = nearestColIndex(tx);
    const railX = GATE_COLS[colIdx];
    const alignedToRail = Math.abs(prevPos.x - railX) <= GATE_SNAP_HALF_W || Math.abs(tx - railX) <= GATE_SNAP_HALF_W;
    const minRailY = colIdx === 3 ? NEUTRAL_Y : TOP_Y;

    if (alignedToRail && Math.abs(ty - NEUTRAL_Y) > 0.08 && (colIdx !== 3 || ty > NEUTRAL_Y)) {
      nextX = railX;
      nextY = Math.max(minRailY, Math.min(BOTTOM_Y, ty));
    } else {
      nextX = tx;
      nextY = NEUTRAL_Y;
    }
  }

  const pos: ShifterKnobPos = { x: nextX, y: nextY };
  const nextGear = detectGearAt(pos, currentGear);
  return {
    pos,
    gear: nextGear,
    changed: nextGear !== currentGear,
  };
}

/**
 * When the user releases their finger/mouse, snap smoothly into the nearest engaged gear gate
 * or back onto the Neutral crossbar if released in the middle.
 */
export function snapKnobOnRelease(pos: ShifterKnobPos, currentGear: VehicleGear): ShifterStepResult {
  const colIdx = nearestColIndex(pos.x);
  const railX = GATE_COLS[colIdx];

  if (pos.y <= ENGAGE_TOP_Y + 0.08 && colIdx < 3) {
    const g: VehicleGear = colIdx === 0 ? 1 : colIdx === 1 ? 3 : 5;
    return { pos: { x: railX, y: TOP_Y }, gear: g, changed: g !== currentGear };
  }
  if (pos.y >= ENGAGE_BOTTOM_Y - 0.08) {
    const g: VehicleGear = colIdx === 0 ? 2 : colIdx === 1 ? 4 : colIdx === 2 ? 6 : -1;
    return { pos: { x: railX, y: BOTTOM_Y }, gear: g, changed: g !== currentGear };
  }
  return { pos: { x: railX, y: NEUTRAL_Y }, gear: 0, changed: currentGear !== 0 };
}
