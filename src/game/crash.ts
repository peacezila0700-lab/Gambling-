import { secureRandom } from './rng';

/**
 * Provably-fair CSPRNG Crash multiplier generator:
 * - 3% house edge (~3% instant crash at 1.00x)
 * - Uncapped-style high-volatility tail up to 10,000x (matching Spaceman / Aviator)
 */
export function generateCrashPoint(rng: () => number = secureRandom): number {
  const r = Math.max(0.00001, Math.min(0.99999, rng()));
  if (r < 0.03) return 1.0;
  const raw = 0.97 / (1 - r);
  const clamped = Math.min(10000, Math.max(1.01, raw));
  return Math.floor(clamped * 100) / 100;
}

export function multiplierAtElapsedSeconds(elapsedSec: number): number {
  const val = Math.exp(0.115 * Math.max(0, elapsedSec));
  return Math.floor(val * 100) / 100;
}

export function computeCrashCashoutReturn(stake: number, multiplier: number): number {
  return Math.round(stake * multiplier);
}
