export interface SalonPersistState {
  bankroll: number;
  roundsPlayed: number;
  netProfit: number;
  refillsUsed: number;
}

const STORAGE_KEY = 'royal_salon_state_v1';

export const INITIAL_BANKROLL = 10000;

export function loadSalonState(): SalonPersistState {
  if (typeof window === 'undefined') {
    return { bankroll: INITIAL_BANKROLL, roundsPlayed: 0, netProfit: 0, refillsUsed: 0 };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { bankroll: INITIAL_BANKROLL, roundsPlayed: 0, netProfit: 0, refillsUsed: 0 };
    }
    const parsed = JSON.parse(raw) as Partial<SalonPersistState>;
    return {
      bankroll:
        typeof parsed.bankroll === 'number' && Number.isFinite(parsed.bankroll) && parsed.bankroll >= 0
          ? Math.round(parsed.bankroll)
          : INITIAL_BANKROLL,
      roundsPlayed:
        typeof parsed.roundsPlayed === 'number' && parsed.roundsPlayed >= 0
          ? Math.round(parsed.roundsPlayed)
          : 0,
      netProfit:
        typeof parsed.netProfit === 'number' && Number.isFinite(parsed.netProfit)
          ? Math.round(parsed.netProfit)
          : 0,
      refillsUsed:
        typeof parsed.refillsUsed === 'number' && parsed.refillsUsed >= 0
          ? Math.round(parsed.refillsUsed)
          : 0,
    };
  } catch {
    return { bankroll: INITIAL_BANKROLL, roundsPlayed: 0, netProfit: 0, refillsUsed: 0 };
  }
}

export function saveSalonState(state: SalonPersistState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatChips(amount: number): string {
  return Math.round(amount).toLocaleString('en-US');
}
