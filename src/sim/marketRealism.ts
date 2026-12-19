/**
 * Institutional-Grade Market Microstructure & VIP Casino Mathematics
 *
 * Implements:
 * 1. Square-Root Market Impact Law: I(Q) = Y * sigma * sqrt(Q / V) + halfSpread
 * 2. Tiered Perpetual Futures Risk Brackets (Binance/Bybit style Max Leverage vs Notional & MMR)
 * 3. Realistic Asset Liquidity Profiles (Market Cap, Average Daily Volume, Bid-Ask Spread, Borrow APR)
 * 4. Authentic VIP Casino Table Tiers & Theoretical RTP / House Edge Transparency
 */

export type LiquidityTier = 'MEGA' | 'LARGE' | 'MID' | 'THIN';
export type MarketSession = 'US' | 'SET' | 'CRYPTO_24_7';

export interface AssetMarketProfile {
  symbol: string;
  marketCapUsd: number;
  advUsd: number; // Average Daily Volume (USD)
  spreadBps: number; // Full bid-ask spread in basis points (100 bps = 1%)
  borrowAprPct: number; // Annualized short-selling stock borrow fee %
  session: MarketSession;
  tier: LiquidityTier;
}

export const ASSET_MARKET_PROFILES: Record<string, AssetMarketProfile> = {
  // ETFs, Gold & Dividend
  VOOX: { symbol: 'VOOX', marketCapUsd: 540_000_000_000, advUsd: 4_800_000_000, spreadBps: 1.5, borrowAprPct: 0.4, session: 'US', tier: 'MEGA' },
  QQQX: { symbol: 'QQQX', marketCapUsd: 295_000_000_000, advUsd: 9_200_000_000, spreadBps: 1.8, borrowAprPct: 0.45, session: 'US', tier: 'MEGA' },
  GLDX: { symbol: 'GLDX', marketCapUsd: 78_000_000_000, advUsd: 1_900_000_000, spreadBps: 2.5, borrowAprPct: 0.5, session: 'US', tier: 'MEGA' },
  DIVTH: { symbol: 'DIVTH', marketCapUsd: 14_500_000_000, advUsd: 160_000_000, spreadBps: 8, borrowAprPct: 1.8, session: 'SET', tier: 'LARGE' },

  // US Big Tech & AI
  NVDAX: { symbol: 'NVDAX', marketCapUsd: 3_420_000_000_000, advUsd: 34_000_000_000, spreadBps: 2, borrowAprPct: 0.5, session: 'US', tier: 'MEGA' },
  AAPLX: { symbol: 'AAPLX', marketCapUsd: 3_550_000_000_000, advUsd: 12_500_000_000, spreadBps: 1.5, borrowAprPct: 0.35, session: 'US', tier: 'MEGA' },
  MSFTX: { symbol: 'MSFTX', marketCapUsd: 3_180_000_000_000, advUsd: 9_800_000_000, spreadBps: 1.8, borrowAprPct: 0.35, session: 'US', tier: 'MEGA' },
  TSLAX: { symbol: 'TSLAX', marketCapUsd: 860_000_000_000, advUsd: 22_000_000_000, spreadBps: 3.5, borrowAprPct: 1.2, session: 'US', tier: 'MEGA' },
  METAX: { symbol: 'METAX', marketCapUsd: 1_480_000_000_000, advUsd: 7_400_000_000, spreadBps: 2.5, borrowAprPct: 0.45, session: 'US', tier: 'MEGA' },
  AMZNX: { symbol: 'AMZNX', marketCapUsd: 2_180_000_000_000, advUsd: 8_900_000_000, spreadBps: 2.2, borrowAprPct: 0.4, session: 'US', tier: 'MEGA' },
  GOOGX: { symbol: 'GOOGX', marketCapUsd: 2_210_000_000_000, advUsd: 6_200_000_000, spreadBps: 2.2, borrowAprPct: 0.4, session: 'US', tier: 'MEGA' },
  AMDX: { symbol: 'AMDX', marketCapUsd: 250_000_000_000, advUsd: 6_500_000_000, spreadBps: 3.5, borrowAprPct: 0.75, session: 'US', tier: 'MEGA' },
  PLTRX: { symbol: 'PLTRX', marketCapUsd: 148_000_000_000, advUsd: 4_100_000_000, spreadBps: 5, borrowAprPct: 1.5, session: 'US', tier: 'LARGE' },
  NFLXX: { symbol: 'NFLXX', marketCapUsd: 365_000_000_000, advUsd: 3_100_000_000, spreadBps: 4, borrowAprPct: 0.65, session: 'US', tier: 'LARGE' },

  // High-Beta / Meme / BioTech
  COINX: { symbol: 'COINX', marketCapUsd: 72_000_000_000, advUsd: 2_600_000_000, spreadBps: 7, borrowAprPct: 2.8, session: 'US', tier: 'LARGE' },
  MSTRX: { symbol: 'MSTRX', marketCapUsd: 82_000_000_000, advUsd: 5_200_000_000, spreadBps: 9, borrowAprPct: 6.5, session: 'US', tier: 'LARGE' },
  GMEX: { symbol: 'GMEX', marketCapUsd: 12_800_000_000, advUsd: 320_000_000, spreadBps: 18, borrowAprPct: 18.5, session: 'US', tier: 'MID' },
  AMCX: { symbol: 'AMCX', marketCapUsd: 1_850_000_000, advUsd: 48_000_000, spreadBps: 32, borrowAprPct: 29.0, session: 'US', tier: 'THIN' },
  BIOX: { symbol: 'BIOX', marketCapUsd: 920_000_000, advUsd: 22_000_000, spreadBps: 45, borrowAprPct: 24.0, session: 'US', tier: 'THIN' },

  // Thai SET Blue-Chips
  PTT: { symbol: 'PTT', marketCapUsd: 28_500_000_000, advUsd: 68_000_000, spreadBps: 12, borrowAprPct: 2.2, session: 'SET', tier: 'LARGE' },
  AOT: { symbol: 'AOT', marketCapUsd: 25_000_000_000, advUsd: 55_000_000, spreadBps: 12, borrowAprPct: 2.4, session: 'SET', tier: 'LARGE' },
  DELTA: { symbol: 'DELTA', marketCapUsd: 52_000_000_000, advUsd: 94_000_000, spreadBps: 16, borrowAprPct: 5.5, session: 'SET', tier: 'LARGE' },
  KBANK: { symbol: 'KBANK', marketCapUsd: 10_400_000_000, advUsd: 62_000_000, spreadBps: 11, borrowAprPct: 2.0, session: 'SET', tier: 'LARGE' },
  CPALL: { symbol: 'CPALL', marketCapUsd: 16_500_000_000, advUsd: 58_000_000, spreadBps: 12, borrowAprPct: 2.1, session: 'SET', tier: 'LARGE' },

  // Crypto Perp Majors
  BTC: { symbol: 'BTC', marketCapUsd: 1_860_000_000_000, advUsd: 48_000_000_000, spreadBps: 1.2, borrowAprPct: 3.5, session: 'CRYPTO_24_7', tier: 'MEGA' },
  ETH: { symbol: 'ETH', marketCapUsd: 402_000_000_000, advUsd: 24_000_000_000, spreadBps: 1.8, borrowAprPct: 4.0, session: 'CRYPTO_24_7', tier: 'MEGA' },
  SOL: { symbol: 'SOL', marketCapUsd: 104_000_000_000, advUsd: 6_800_000_000, spreadBps: 3.0, borrowAprPct: 5.5, session: 'CRYPTO_24_7', tier: 'MEGA' },
  BNB: { symbol: 'BNB', marketCapUsd: 93_000_000_000, advUsd: 2_400_000_000, spreadBps: 3.5, borrowAprPct: 4.2, session: 'CRYPTO_24_7', tier: 'LARGE' },
  XRP: { symbol: 'XRP', marketCapUsd: 138_000_000_000, advUsd: 7_500_000_000, spreadBps: 3.2, borrowAprPct: 4.8, session: 'CRYPTO_24_7', tier: 'MEGA' },
  SUI: { symbol: 'SUI', marketCapUsd: 12_200_000_000, advUsd: 1_450_000_000, spreadBps: 5.5, borrowAprPct: 6.5, session: 'CRYPTO_24_7', tier: 'LARGE' },
  AVAX: { symbol: 'AVAX', marketCapUsd: 18_400_000_000, advUsd: 890_000_000, spreadBps: 5.0, borrowAprPct: 6.0, session: 'CRYPTO_24_7', tier: 'LARGE' },
  ADA: { symbol: 'ADA', marketCapUsd: 38_000_000_000, advUsd: 1_600_000_000, spreadBps: 4.2, borrowAprPct: 5.2, session: 'CRYPTO_24_7', tier: 'LARGE' },

  // High-Risk Memecoins (Thinner books -> heavy slippage on big orders!)
  DOGE: { symbol: 'DOGE', marketCapUsd: 56_000_000_000, advUsd: 4_200_000_000, spreadBps: 6.0, borrowAprPct: 12.0, session: 'CRYPTO_24_7', tier: 'LARGE' },
  PEPEAI: { symbol: 'PEPEAI', marketCapUsd: 185_000_000, advUsd: 14_000_000, spreadBps: 45, borrowAprPct: 45.0, session: 'CRYPTO_24_7', tier: 'THIN' },
  WIF: { symbol: 'WIF', marketCapUsd: 2_850_000_000, advUsd: 520_000_000, spreadBps: 18, borrowAprPct: 22.0, session: 'CRYPTO_24_7', tier: 'MID' },
  BONK: { symbol: 'BONK', marketCapUsd: 2_900_000_000, advUsd: 410_000_000, spreadBps: 22, borrowAprPct: 25.0, session: 'CRYPTO_24_7', tier: 'MID' },
  SHIBX: { symbol: 'SHIBX', marketCapUsd: 95_000_000, advUsd: 7_500_000, spreadBps: 60, borrowAprPct: 55.0, session: 'CRYPTO_24_7', tier: 'THIN' },
  MOONCAT: { symbol: 'MOONCAT', marketCapUsd: 18_000_000, advUsd: 1_200_000, spreadBps: 120, borrowAprPct: 80.0, session: 'CRYPTO_24_7', tier: 'THIN' },
};

export function getAssetMarketProfile(symbol: string): AssetMarketProfile {
  return (
    ASSET_MARKET_PROFILES[symbol] ?? {
      symbol,
      marketCapUsd: 5_000_000_000,
      advUsd: 120_000_000,
      spreadBps: 15,
      borrowAprPct: 4.0,
      session: 'US',
      tier: 'MID',
    }
  );
}

export interface OrderSlippageQuote {
  markPrice: number;
  fillPrice: number;
  halfSpreadPct: number;
  marketImpactPct: number;
  totalSlippagePct: number;
  advSharePct: number;
  severity: 'low' | 'moderate' | 'high' | 'extreme';
  warningTh: string | null;
}

/**
 * Square-Root Market Impact Law:
 *   I(Q) = Y * sigma_daily * sqrt(Q / ADV)
 * combined with half the bid-ask spread.
 * Buy orders fill higher; Sell orders fill lower.
 */
export function computeOrderSlippage(
  symbol: string,
  markPrice: number,
  orderNotionalUsd: number,
  side: 'buy' | 'sell',
  hourlyVol: number
): OrderSlippageQuote {
  const profile = getAssetMarketProfile(symbol);
  const safeNotional = Math.max(0, orderNotionalUsd);
  const halfSpreadDec = (profile.spreadBps / 10000) * 0.5;
  // Convert hourly vol -> daily vol (~sqrt(8) for equities, ~sqrt(24) for 24/7 crypto)
  const hoursFactor = profile.session === 'CRYPTO_24_7' ? Math.sqrt(24) : Math.sqrt(8);
  const dailySigma = Math.max(0.012, hourlyVol * hoursFactor);
  // Instantaneous 5-min liquidity slice is ~4% of ADV; Y ≈ 0.72 empirical institutional constant
  const activeBookLiquidity = Math.max(25_000, profile.advUsd * 0.04);
  const qOverV = safeNotional / activeBookLiquidity;
  const impactDec = Math.min(0.18, 0.72 * dailySigma * Math.sqrt(qOverV));

  const totalSlipDec = halfSpreadDec + impactDec;
  const fillRaw =
    side === 'buy'
      ? markPrice * (1 + totalSlipDec)
      : Math.max(0.00001, markPrice * (1 - totalSlipDec));

  const fillPrice =
    fillRaw >= 10 ? Number(fillRaw.toFixed(2)) : Number(fillRaw.toFixed(5));

  const totalSlippagePct = totalSlipDec * 100;
  const advSharePct = (safeNotional / Math.max(1, profile.advUsd)) * 100;

  let severity: OrderSlippageQuote['severity'] = 'low';
  let warningTh: string | null = null;
  if (totalSlippagePct >= 3.5) {
    severity = 'extreme';
    warningTh = `คำสั่งใหญ่เกินสภาพคล่อง! กระทบราคา (Slippage) ${totalSlippagePct.toFixed(2)}% แนะนำทยอยแบ่งไม้ซื้อขาย`;
  } else if (totalSlippagePct >= 1.2) {
    severity = 'high';
    warningTh = `Orderbook บาง — คาดการณ์ Slippage ${totalSlippagePct.toFixed(2)}% จากขนาดไม้`;
  } else if (totalSlippagePct >= 0.35) {
    severity = 'moderate';
  }

  return {
    markPrice,
    fillPrice,
    halfSpreadPct: halfSpreadDec * 100,
    marketImpactPct: impactDec * 100,
    totalSlippagePct,
    advSharePct,
    severity,
    warningTh,
  };
}

/**
 * Authentic Binance / Bybit Tiered Perpetual Futures Risk Brackets.
 * Eliminates unrealistic "infinite 1000x" leverage — max leverage steps down
 * as position notional scales up, and Maintenance Margin Rate (MMR) rises.
 */
export interface PerpLeverageBracket {
  tier: number;
  maxNotionalUsd: number;
  maxLeverage: number;
  mmr: number; // Maintenance Margin Rate (decimal, e.g. 0.004 = 0.4%)
  labelTh: string;
}

export const PERP_LEVERAGE_BRACKETS: readonly PerpLeverageBracket[] = [
  { tier: 1, maxNotionalUsd: 250_000, maxLeverage: 125, mmr: 0.004, labelTh: 'Tier 1 (≤$250K)' },
  { tier: 2, maxNotionalUsd: 1_000_000, maxLeverage: 75, mmr: 0.0065, labelTh: 'Tier 2 (≤$1M)' },
  { tier: 3, maxNotionalUsd: 5_000_000, maxLeverage: 50, mmr: 0.01, labelTh: 'Tier 3 (≤$5M)' },
  { tier: 4, maxNotionalUsd: 20_000_000, maxLeverage: 20, mmr: 0.02, labelTh: 'Tier 4 (≤$20M)' },
  { tier: 5, maxNotionalUsd: 100_000_000, maxLeverage: 10, mmr: 0.04, labelTh: 'Tier 5 (≤$100M)' },
  { tier: 6, maxNotionalUsd: Number.POSITIVE_INFINITY, maxLeverage: 5, mmr: 0.08, labelTh: 'Tier 6 (Whale >$100M)' },
] as const;

export const ALLOWED_PERP_LEVERAGES = [2, 5, 10, 20, 50, 75, 100, 125] as const;

export function getLeverageBracketForNotional(notionalUsd: number): PerpLeverageBracket {
  const safe = Math.max(0, notionalUsd);
  for (const b of PERP_LEVERAGE_BRACKETS) {
    if (safe <= b.maxNotionalUsd) return b;
  }
  return PERP_LEVERAGE_BRACKETS[PERP_LEVERAGE_BRACKETS.length - 1];
}

export function getMaxNotionalForLeverage(leverage: number): number {
  let maxNotional = PERP_LEVERAGE_BRACKETS[0].maxNotionalUsd;
  for (const b of PERP_LEVERAGE_BRACKETS) {
    if (b.maxLeverage >= leverage) {
      maxNotional = b.maxNotionalUsd;
    }
  }
  return maxNotional;
}

export function getMaxMarginForLeverage(leverage: number): number {
  const maxNotional = getMaxNotionalForLeverage(leverage);
  if (!Number.isFinite(maxNotional)) return Number.POSITIVE_INFINITY;
  return Math.floor(maxNotional / Math.max(1, leverage));
}

export function calculateTieredLiquidationPrice(
  entryPrice: number,
  leverage: number,
  notionalUsd: number,
  side: 'long' | 'short'
): { liqPrice: number; mmr: number; bracket: PerpLeverageBracket; effectiveMaxLeverage: number } {
  const bracket = getLeverageBracketForNotional(notionalUsd);
  const clampedLev = Math.max(1, Math.min(125, leverage));
  const mmr = bracket.mmr;
  // Liquidation occurs when Equity = Margin + PnL <= Notional * MMR
  // => pctMove = 1/Leverage - MMR
  const dist = Math.max(0.002, 1 / clampedLev - mmr);
  const raw = side === 'long' ? entryPrice * (1 - dist) : entryPrice * (1 + dist);
  const liqPrice =
    raw >= 10 ? Number(Math.max(0.01, raw).toFixed(2)) : Number(Math.max(0.00001, raw).toFixed(5));
  return {
    liqPrice,
    mmr,
    bracket,
    effectiveMaxLeverage: bracket.maxLeverage,
  };
}

export function formatCompactUsd(amount: number): string {
  if (amount >= 1_000_000_000_000) return `$${(amount / 1_000_000_000_000).toFixed(2)}T`;
  if (amount >= 1_000_000_000) return `$${(amount / 1_000_000_000).toFixed(1)}B`;
  if (amount >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)}M`;
  if (amount >= 1_000) return `$${(amount / 1_000).toFixed(0)}K`;
  return `$${Math.round(amount)}`;
}

// ============================================================================
// VIP CASINO REALISM: TABLE TIERS & THEORETICAL HOUSE EDGE / RTP DIRECTORY
// ============================================================================

export type CasinoTableTierId = 'standard' | 'high_roller' | 'whale_prive';

export interface CasinoTableTier {
  id: CasinoTableTierId;
  nameTh: string;
  badge: string;
  minBetThb: number;
  maxBetThb: number;
  minBankrollThb: number;
  compRebatePct: number; // VIP rolling rebate (cashback on turnover)
  descTh: string;
}

export const CASINO_TABLE_TIERS: readonly CasinoTableTier[] = [
  {
    id: 'standard',
    nameTh: 'Main Floor (โต๊ะมาตรฐาน)',
    badge: 'STANDARD',
    minBetThb: 100,
    maxBetThb: 50_000,
    minBankrollThb: 0,
    compRebatePct: 0.0,
    descTh: 'เหมาะสำหรับมือใหม่-กลาง เดิมพันเริ่มต้น ฿100 สูงสุด ฿50,000/ไม้',
  },
  {
    id: 'high_roller',
    nameTh: 'Salon High Roller (VIP)',
    badge: 'VIP SALON',
    minBetThb: 2_500,
    maxBetThb: 500_000,
    minBankrollThb: 50_000,
    compRebatePct: 0.4,
    descTh: 'โต๊ะวงเงินสูง ฿2,500–฿500,000 พร้อมคืนยอดเทิร์น VIP 0.4%',
  },
  {
    id: 'whale_prive',
    nameTh: 'Monte-Carlo Whale Privé',
    badge: 'WHALE PRIVÉ',
    minBetThb: 25_000,
    maxBetThb: 10_000_000,
    minBankrollThb: 500_000,
    compRebatePct: 0.85,
    descTh: 'ห้องไพรเวทเจ้าสัว สูงสุด ฿10,000,000/ไม้ คืนยอดเทิร์น 0.85%',
  },
] as const;

export interface CasinoGameMathInfo {
  rtpPct: number;
  houseEdgePct: number;
  volatility: 'Low' | 'Medium' | 'High' | 'Extreme';
  rulesNoteTh: string;
}

export const CASINO_GAME_MATH: Record<string, CasinoGameMathInfo> = {
  blackjack: { rtpPct: 99.2, houseEdgePct: 0.8, volatility: 'Low', rulesNoteTh: 'จ่าย Blackjack 3:2 · Surrender คืนครึ่ง · ยอมรับ Even Money' },
  baccarat: { rtpPct: 98.94, houseEdgePct: 1.06, volatility: 'Low', rulesNoteTh: 'Banker Edge 1.06% (หักคอมฯ 5%) · Player 1.24% · Tie 14.36%' },
  roulette: { rtpPct: 97.3, houseEdgePct: 2.7, volatility: 'Medium', rulesNoteTh: 'European Single-Zero (0–36) · House Edge 1/37 = 2.70%' },
  poker: { rtpPct: 97.8, houseEdgePct: 2.2, volatility: 'Medium', rulesNoteTh: 'Heads-Up Texas Hold’em · BB เล่นก่อน Post-Flop' },
  sicbo: { rtpPct: 97.22, houseEdgePct: 2.78, volatility: 'High', rulesNoteTh: 'สูง/ต่ำ (Big/Small) Edge 2.78% · ตองเจาะจงผันผวนสูง' },
  thaihilo: { rtpPct: 97.2, houseEdgePct: 2.8, volatility: 'High', rulesNoteTh: 'ไฮโลไทย 3 ลูกเต๋า · 11 ไฮโลจ่าย 6.75:1 · ตอง 34:1' },
  pokdeng: { rtpPct: 98.2, houseEdgePct: 1.8, volatility: 'Medium', rulesNoteTh: 'ป๊อก 8/9 ชนะทันที · เลือกจั่วไพ่ใบที่ 3 เองได้ · สองเด้ง/ตองสมดุล' },
  dragontiger: { rtpPct: 97.06, houseEdgePct: 2.94, volatility: 'Low', rulesNoteTh: 'ไพ่ใบเดียว 1 สำรับ Dragon/Tiger · Tie คืนครึ่ง' },
  sportsbook: { rtpPct: 97.09, houseEdgePct: 2.91, volatility: 'Medium', rulesNoteTh: 'ค่าน้ำ (Vig/Overround) ~2.9% มาตรฐาน Pinnacle' },
  slots: { rtpPct: 96.5, houseEdgePct: 3.5, volatility: 'High', rulesNoteTh: 'Virtual Reel Strips + Cascade & Hold/Respin (96.2%–96.8% RTP)' },
  crash: { rtpPct: 97.0, houseEdgePct: 3.0, volatility: 'Extreme', rulesNoteTh: 'Provably Fair Exponential Crash (3% Instant Bust @ 1.00x)' },
  limbo: { rtpPct: 99.0, houseEdgePct: 1.0, volatility: 'Extreme', rulesNoteTh: 'ความน่าจะเป็น P(win) = 0.99 / Target Multiplier' },
  dice: { rtpPct: 99.0, houseEdgePct: 1.0, volatility: 'Medium', rulesNoteTh: 'Custom Odds Slider 2%–95% · House Edge คงที่ 1.00%' },
  mines: { rtpPct: 97.0, houseEdgePct: 3.0, volatility: 'High', rulesNoteTh: 'Combinatorial Grid Odds · คำนวณตัวคูณคงที่ 97.0% RTP' },
  plinko: { rtpPct: 98.9, houseEdgePct: 1.1, volatility: 'High', rulesNoteTh: 'Binomial Peg Distribution 8/12/16 แถว · หางแจ็คพอต 1000x' },
  keno: { rtpPct: 97.0, houseEdgePct: 3.0, volatility: 'Extreme', rulesNoteTh: 'จับสลาก 20 จาก 80 เลข (Low / Medium / High Hypergeometric)' },
  crazywheel: { rtpPct: 96.5, houseEdgePct: 3.5, volatility: 'High', rulesNoteTh: 'วงล้อ 54 ช่อง + Top Slot + Cash Hunt 108 เป้า' },
  icefishing: { rtpPct: 96.6, houseEdgePct: 3.4, volatility: 'High', rulesNoteTh: 'วงล้อ 53 ช่อง + 3 โบนัสบ่อน้ำแข็ง' },
  coinflip: { rtpPct: 96.4, houseEdgePct: 3.6, volatility: 'High', rulesNoteTh: '3-Phase Slot Qualification + Live Flip Multiplier' },
  moneydrop: { rtpPct: 96.7, houseEdgePct: 3.3, volatility: 'High', rulesNoteTh: 'แบ่งเงิน 4 ประตู A–D วางแผนกระจายความเสี่ยง + Card Clash' },
  chickenroad: { rtpPct: 97.5, houseEdgePct: 2.5, volatility: 'High', rulesNoteTh: 'ข้ามเลนรับตัวคูณสะสม 97.5% RTP คงที่ทุกเลน' },
  balloon: { rtpPct: 96.0, houseEdgePct: 4.0, volatility: 'High', rulesNoteTh: 'ปั๊มลูกโป่งสะสมตัวคูณ เสี่ยงแตกทุกจังหวะ' },
  penalty: { rtpPct: 96.0, houseEdgePct: 4.0, volatility: 'Medium', rulesNoteTh: 'ยิงจุดโทษ 5 มุม สตรีค x1.92–x30.72 (96.0% RTP)' },
  scratch: { rtpPct: 96.5, houseEdgePct: 3.5, volatility: 'Medium', rulesNoteTh: 'บัตรขูดลุ้นจับคู่ 3 สัญลักษณ์ สูงสุด 50x' },
  tower: { rtpPct: 97.5, houseEdgePct: 2.5, volatility: 'High', rulesNoteTh: 'ไต่หอคอย 8 ชั้น ตัวคูณ 97.5% RTP ทุกชั้น' },
  hilo: { rtpPct: 97.5, houseEdgePct: 2.5, volatility: 'Medium', rulesNoteTh: 'ทายไพ่สูง-ต่ำตามความน่าจะเป็นจริงของสำรับ 13 แต้ม' },
  wheelvip: { rtpPct: 96.5, houseEdgePct: 3.5, volatility: 'High', rulesNoteTh: 'วงล้อ VIP 16 ช่องสัดส่วนองศาตามน้ำหนักจริง (Classic/VIP 96.5%)' },
};

export function getCasinoGameMath(gameId: string): CasinoGameMathInfo {
  return (
    CASINO_GAME_MATH[gameId] ?? {
      rtpPct: 97.0,
      houseEdgePct: 3.0,
      volatility: 'Medium',
      rulesNoteTh: 'CSPRNG Provably Fair มาตรฐานสากล',
    }
  );
}
