import { GameState } from '../types/game';
import { saveGameState, transact } from '../state/gameState';

export function calculateWantedLevel(heatLevel: number): number {
  const clamped = Math.max(0, Math.min(100, heatLevel));
  if (clamped >= 85) return 5;
  if (clamped >= 65) return 4;
  if (clamped >= 45) return 3;
  if (clamped >= 25) return 2;
  if (clamped >= 10) return 1;
  return 0;
}

export function addHeat(state: GameState, deltaHeat: number): GameState {
  const nextHeat = Math.max(0, Math.min(100, Math.round(state.heatLevel + deltaHeat)));
  const nextWanted = calculateWantedLevel(nextHeat);
  if (nextHeat === state.heatLevel && nextWanted === state.wantedLevel) return state;
  const next: GameState = {
    ...state,
    heatLevel: nextHeat,
    wantedLevel: nextWanted,
  };
  saveGameState(next);
  return next;
}

export const HEAT_BY_WANTED_STAR = [0, 15, 30, 50, 75, 95] as const;

export function setWantedAndHeat(
  state: GameState,
  targetWanted: number,
  explicitHeat?: number
): GameState {
  const wantedLevel = Math.max(0, Math.min(5, Math.floor(targetWanted)));
  const heatLevel =
    wantedLevel === 0
      ? 0
      : Math.max(
          HEAT_BY_WANTED_STAR[wantedLevel],
          Math.min(100, Math.round(explicitHeat ?? HEAT_BY_WANTED_STAR[wantedLevel]))
        );
  if (wantedLevel === state.wantedLevel && heatLevel === state.heatLevel) return state;
  return {
    ...state,
    wantedLevel,
    heatLevel,
  };
}

export function coolDownHeat(state: GameState, amount = 4): GameState {
  if (state.heatLevel <= 0 && state.wantedLevel === 0) return state;
  return addHeat(state, -Math.abs(amount));
}

export function getTrafficFineThb(wantedLevel: number): number {
  const level = Math.max(1, Math.min(5, Math.floor(wantedLevel)));
  return level * 2500;
}

export function payPoliceFineOrBribe(
  state: GameState,
  mode: 'fine' | 'bribe'
): { state: GameState; success: boolean; message: string } {
  if (state.wantedLevel <= 0 && state.heatLevel <= 0) {
    return {
      state,
      success: false,
      message: 'ตอนนี้คุณไม่มีหมายจับหรือค่าความร้อนตำรวจ (0 ดาว)',
    };
  }
  const baseFine = getTrafficFineThb(Math.max(1, state.wantedLevel));
  const amount = mode === 'bribe' ? Math.floor(baseFine * 1.4) : baseFine;
  const reason = mode === 'bribe' ? 'เคลียร์คดีนอกรอบ (สินบน)' : 'จ่ายค่าปรับตำรวจจราจร';

  const tx = transact(state, -amount, reason);
  if (!tx.success) {
    return {
      state,
      success: false,
      message: `เงินไม่พอจ่ายค่าปรับ ฿${amount.toLocaleString('th-TH')} — ขับหนีตำรวจให้พ้นระยะ!`,
    };
  }

  const cleared: GameState = {
    ...tx.state,
    heatLevel: 0,
    wantedLevel: 0,
  };
  saveGameState(cleared);
  return {
    state: cleared,
    success: true,
    message:
      mode === 'bribe'
        ? `🕶️ เคลียร์ดาวจับกุมเรียบร้อย (-฿${amount.toLocaleString('th-TH')})`
        : `🚓 จ่ายค่าปรับตามกฎหมาย (-฿${amount.toLocaleString('th-TH')}) เคลียร์ 0 ดาว`,
  };
}
