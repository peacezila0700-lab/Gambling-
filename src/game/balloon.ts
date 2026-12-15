import { secureRandom } from './rng';

/**
 * SmartSoft Balloon / BalloonX CSPRNG hold-to-inflate engine:
 * - 4% instant/early pop risk
 * - High-volatility tail up to 2,000x
 */
export function generateBalloonPopMultiplier(rng: () => number = secureRandom): number {
  const r = Math.max(0.00001, Math.min(0.99999, rng()));
  if (r < 0.04) return 1.02;
  const raw = 0.96 / (1 - r);
  const clamped = Math.min(2000, Math.max(1.05, raw));
  return Math.floor(clamped * 100) / 100;
}

export function balloonMultiplierAtSeconds(elapsedSec: number): number {
  const val = Math.exp(0.24 * Math.max(0, elapsedSec));
  return Math.floor(val * 100) / 100;
}

export function computeBalloonCashout(bet: number, multiplier: number): number {
  return Math.round(bet * multiplier);
}
