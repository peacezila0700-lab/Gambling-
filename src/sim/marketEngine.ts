import {
  CryptoAsset,
  FootballClubState,
  MarketRegime,
  OhlcCandle,
  OptionPosition,
  PerpPosition,
  StockAsset,
  StockSector,
} from './types';
import { getAssetMarketProfile } from './marketRealism';

export const MAINTENANCE_MARGIN_RATE = 0.004; // 0.4% realistic crypto perp MMR
export const OPTION_CONTRACT_MULTIPLIER = 10; // scaled so retail bankroll can trade 0DTE cleanly
export const STOCK_BROKERAGE_FEE_RATE = 0.0015; // 0.15% realistic brokerage + clearing commission
export const STOCK_SELL_LEVY_RATE = 0.001; // 0.10% exchange/SEC/SET sell transaction levy

/** Box-Muller normal sample with optional custom RNG for deterministic tests */
export function gaussianRandom(rng: () => number = Math.random): number {
  let u = 0;
  let v = 0;
  while (u <= 1e-7) u = rng();
  while (v <= 1e-7) v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function roundPrice(p: number): number {
  if (p >= 100) return Number(p.toFixed(2));
  if (p >= 1) return Number(p.toFixed(3));
  return Number(p.toFixed(5));
}

export type MarketTimeframe = '1m' | '5m' | '15m' | '1H' | '1D';

export const TIMEFRAME_BUCKET_SIZE: Record<MarketTimeframe, number> = {
  '1m': 1,
  '5m': 2,
  '15m': 4,
  '1H': 6,
  '1D': 10,
};

/**
 * Aggregates raw 1m OHLC candles into higher timeframes (5m, 15m, 1H, 1D) while preserving
 * authentic open/high/low/close and summed volume for each bucket.
 */
export function aggregateCandlesByTimeframe(
  candles: OhlcCandle[],
  timeframe: MarketTimeframe
): OhlcCandle[] {
  if (!candles || candles.length === 0) return [];
  const step = TIMEFRAME_BUCKET_SIZE[timeframe] ?? 1;
  if (step <= 1) return candles;
  const out: OhlcCandle[] = [];
  for (let i = 0; i < candles.length; i += step) {
    const slice = candles.slice(i, i + step);
    if (slice.length === 0) continue;
    const o = slice[0].o;
    const c = slice[slice.length - 1].c;
    let h = slice[0].h;
    let l = slice[0].l;
    let v = 0;
    for (const bar of slice) {
      if (bar.h > h) h = bar.h;
      if (bar.l < l) l = bar.l;
      v += bar.v;
    }
    out.push({ o, h, l, c, v });
  }
  return out.length >= 2 ? out : candles;
}

export function appendOhlcCandle(
  existing: OhlcCandle[] | undefined,
  open: number,
  close: number,
  vol: number,
  rng: () => number,
  volumeBoost = 1
): OhlcCandle[] {
  const wickScale = Math.min(0.014, Math.max(0.001, vol * 0.36));
  const wickUp = Math.max(open, close) * (1 + rng() * wickScale);
  const wickDn = Math.max(0.00001, Math.min(open, close) * (1 - rng() * wickScale));
  const volume = Math.round(
    (900 + rng() * 3400) *
      volumeBoost *
      (1 + (Math.abs(close - open) / Math.max(0.0001, open)) * 18)
  );
  const candle: OhlcCandle = {
    o: roundPrice(open),
    h: roundPrice(wickUp),
    l: roundPrice(wickDn),
    c: roundPrice(close),
    v: volume,
  };
  return [...(existing ?? []), candle].slice(-120);
}

function buildSeededOhlc(
  endPrice: number,
  vol: number,
  seed: number,
  count = 24
): { history: number[]; ohlc: OhlcCandle[] } {
  let s = seed >>> 0;
  const rnd = () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
  const rawCloses: number[] = [endPrice];
  for (let i = 1; i < count; i++) {
    const prev = rawCloses[0];
    const delta = (rnd() - 0.5) * Math.min(0.025, vol * 1.4);
    rawCloses.unshift(Math.max(endPrice * 0.72, prev / (1 + delta)));
  }
  const ohlc: OhlcCandle[] = [];
  for (let i = 0; i < rawCloses.length; i++) {
    const o = i === 0 ? rawCloses[0] * (1 + (rnd() - 0.5) * vol * 0.5) : rawCloses[i - 1];
    const c = rawCloses[i];
    const wickUp = Math.max(o, c) * (1 + rnd() * Math.min(0.015, vol * 0.65));
    const wickDn = Math.min(o, c) * Math.max(0.75, 1 - rnd() * Math.min(0.015, vol * 0.65));
    ohlc.push({
      o: roundPrice(o),
      h: roundPrice(wickUp),
      l: roundPrice(wickDn),
      c: roundPrice(c),
      v: Math.round(1200 + rnd() * 9800),
    });
  }
  return {
    history: rawCloses.map(roundPrice),
    ohlc,
  };
}

interface MakeStockSpec {
  symbol: string;
  nameTh: string;
  sector: StockSector;
  price: number;
  vol: number;
  regime: MarketRegime;
  divYield: number;
  seed: number;
  totalShares: number;
  currency?: 'USD' | 'THB';
  exchangeLabel?: string;
  marketCapBUsd?: number; // real-world market cap in Billions USD
  peRatio?: number | null;
  beta?: number;
  productsTh?: string;
  descriptionTh?: string;
  sharesOwned?: number;
  avgCost?: number;
  footballState?: FootballClubState;
}

function defaultExchangeForSector(sector: StockSector, currency?: 'USD' | 'THB'): string {
  if (currency === 'THB' || sector === 'thai') return 'SET';
  if (sector === 'football') return 'NYSE/LSE';
  if (sector === 'gold') return 'COMEX';
  if (sector === 'bond') return 'TREASURY';
  if (sector === 'reit') return 'SET/REIT';
  if (sector === 'tech' || sector === 'etf') return 'NASDAQ';
  return 'NYSE';
}

export function deriveRealisticTotalShares(
  price: number,
  marketCapBUsd?: number,
  fallbackShares = 10_000_000
): number {
  if (typeof marketCapBUsd === 'number' && Number.isFinite(marketCapBUsd) && marketCapBUsd > 0) {
    const raw = (marketCapBUsd * 1_000_000_000) / Math.max(0.01, price);
    return Math.max(1_000_000, Math.round(raw));
  }
  return Math.max(1_000_000, Math.round(fallbackShares));
}

export function formatCompactShares(shares: number): string {
  const abs = Math.abs(shares);
  if (!Number.isFinite(abs)) return '0';
  if (abs >= 1_000_000_000) return `${(shares / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${(shares / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${(shares / 1_000).toFixed(1)}K`;
  return Math.round(shares).toLocaleString('en-US');
}

function makeStock(spec: MakeStockSpec): StockAsset {
  const { history, ohlc } = buildSeededOhlc(spec.price, spec.vol, spec.seed, 24);
  const owned = spec.sharesOwned ?? 0;
  const realisticTotalShares = deriveRealisticTotalShares(spec.price, spec.marketCapBUsd, spec.totalShares);
  const gameMktCapUsd = spec.price * realisticTotalShares;
  const quarterlyProfitUsd = Math.round(gameMktCapUsd * (spec.sector === 'football' ? 0.014 : 0.015));
  return {
    symbol: spec.symbol,
    nameTh: spec.nameTh,
    sector: spec.sector,
    price: spec.price,
    prevClose: history[Math.max(0, history.length - 2)] ?? spec.price,
    fairValue: spec.price,
    currency: spec.currency ?? 'USD',
    exchangeLabel: spec.exchangeLabel ?? defaultExchangeForSector(spec.sector, spec.currency),
    marketCapUsd: spec.marketCapBUsd ? Math.round(spec.marketCapBUsd * 1_000_000_000) : Math.round(gameMktCapUsd),
    peRatio: spec.peRatio !== undefined ? spec.peRatio : spec.sector === 'gold' || spec.sector === 'bond' ? null : Number((12 + (spec.seed % 28)).toFixed(1)),
    beta: spec.beta ?? Number(Math.max(0.15, Math.min(2.6, spec.vol * 75)).toFixed(2)),
    productsTh: spec.productsTh,
    descriptionTh: spec.descriptionTh,
    totalShares: realisticTotalShares,
    publicFloat: Math.max(0, realisticTotalShares - owned),
    pentUpDemand: 0,
    lastCloseDay: 1,
    quarterlyProfitUsd,
    rdLevel: 1,
    marketingLevel: 1,
    privatized: false,
    customProducts: [],
    footballState: spec.footballState,
    history,
    ohlc,
    volatility: spec.vol,
    baseVol: spec.vol,
    regime: spec.regime,
    dividendYieldAnnual: spec.divYield,
    sharesOwned: owned,
    avgCost: spec.avgCost ?? 0,
    shortShares: 0,
    shortAvgCost: 0,
  };
}

/**
 * Complete 86-stock real-world inspired catalog across Global Mega-Caps, US Tech/AI,
 * Finance, Healthcare, Consumer, Energy/Industrial, Auto & Luxury, Thai SET Blue-Chips,
 * ETFs/Indices/Bonds/REITs/Commodities, Real Estate Developers, and Football Clubs.
 * All Thai SET prices are accurate USD equivalents (÷35 THB/USD).
 */
export function createInitialStocks(): StockAsset[] {
  return [
    // --- ETFs, Indices, Bonds, REITs & Commodities (10) ---
    makeStock({ symbol: 'VOOX', nameTh: 'Vanguard S&P 500 ETF', sector: 'etf', price: 545, vol: 0.0045, regime: 'bull', divYield: 0.015, seed: 101, totalShares: 500000, sharesOwned: 70, avgCost: 520, exchangeLabel: 'NYSE Arca', marketCapBUsd: 1320, peRatio: 26.4, beta: 1.0, productsTh: 'ดัชนี 500 บริษัทใหญ่ที่สุดของสหรัฐฯ' }),
    makeStock({ symbol: 'QQQX', nameTh: 'Invesco Nasdaq 100 ETF', sector: 'etf', price: 492, vol: 0.0068, regime: 'bull', divYield: 0.007, seed: 102, totalShares: 400000, exchangeLabel: 'NASDAQ', marketCapBUsd: 312, peRatio: 32.8, beta: 1.18, productsTh: 'ดัชนี 100 หุ้นเทคโนโลยีชั้นนำสหรัฐฯ' }),
    makeStock({ symbol: 'DIAX', nameTh: 'SPDR Dow Jones Industrial ETF', sector: 'etf', price: 428, vol: 0.0042, regime: 'bull', divYield: 0.019, seed: 105, totalShares: 320000, exchangeLabel: 'NYSE Arca', marketCapBUsd: 36, peRatio: 22.1, beta: 0.88, productsTh: 'ดัชนี 30 หุ้นบลูชิพอุตสาหกรรมสหรัฐฯ' }),
    makeStock({ symbol: 'SET50X', nameTh: 'ThaiDEX SET50 Index ETF', sector: 'etf', price: 0.27, vol: 0.0055, regime: 'sideways', divYield: 0.038, seed: 106, totalShares: 800000, currency: 'THB', exchangeLabel: 'SET', marketCapBUsd: 12, peRatio: 15.8, beta: 0.92, productsTh: 'ดัชนี 50 บริษัทชั้นนำตลาดหลักทรัพย์ไทย' }),
    makeStock({ symbol: 'DIVTH', nameTh: 'กองทุนหุ้นปันผลสูง Blue-Chip', sector: 'dividend', price: 124, vol: 0.004, regime: 'sideways', divYield: 0.068, seed: 104, totalShares: 200000, exchangeLabel: 'NYSE', marketCapBUsd: 64, peRatio: 14.2, beta: 0.65, productsTh: 'รวมหุ้นจ่ายเงินปันผลสม่ำเสมอระดับโลก' }),
    makeStock({ symbol: 'GLDX', nameTh: 'Gold Spot ETF (ทองคำแท่งโลก)', sector: 'gold', price: 256, vol: 0.0052, regime: 'bull', divYield: 0.0, seed: 103, totalShares: 350000, exchangeLabel: 'COMEX', marketCapBUsd: 78, peRatio: null, beta: 0.22, productsTh: 'ทองคำแท่งบริสุทธิ์ 99.99% สำรองในคลัง' }),
    makeStock({ symbol: 'SLVX', nameTh: 'Silver Trust ETF (แร่เงินโลก)', sector: 'gold', price: 30.8, vol: 0.0095, regime: 'volatile', divYield: 0.0, seed: 107, totalShares: 420000, exchangeLabel: 'COMEX', marketCapBUsd: 14, peRatio: null, beta: 0.62, productsTh: 'โลหะเงินอุตสาหกรรมและเครื่องประดับ' }),
    makeStock({ symbol: 'OILX', nameTh: 'Brent Crude Oil Fund (น้ำมันดิบ)', sector: 'energy', price: 74.2, vol: 0.013, regime: 'volatile', divYield: 0.0, seed: 108, totalShares: 360000, exchangeLabel: 'ICE', marketCapBUsd: 9, peRatio: null, beta: 0.85, productsTh: 'สัญญาซื้อขายน้ำมันดิบเบรนท์ล่วงหน้า' }),
    makeStock({ symbol: 'US10Y', nameTh: 'US Treasury 10Y Bond ETF', sector: 'bond', price: 96.4, vol: 0.0028, regime: 'sideways', divYield: 0.043, seed: 109, totalShares: 600000, exchangeLabel: 'TREASURY', marketCapBUsd: 185, peRatio: null, beta: 0.12, productsTh: 'พันธบัตรรัฐบาลสหรัฐฯ อายุ 10 ปี' }),
    makeStock({ symbol: 'THBOND', nameTh: 'พันธบัตรรัฐบาลไทย (TH Gov Bond)', sector: 'bond', price: 28.6, vol: 0.0022, regime: 'sideways', divYield: 0.029, seed: 110, totalShares: 550000, currency: 'THB', exchangeLabel: 'ThaiBMA', marketCapBUsd: 42, peRatio: null, beta: 0.08, productsTh: 'ตราสารหนี้รัฐบาลไทยความเสี่ยงต่ำมาก' }),
    makeStock({ symbol: 'BKKREIT', nameTh: 'ทรัสต์อสังหาฯ ออฟฟิศ/ห้างกทม. (REIT)', sector: 'reit', price: 0.34, vol: 0.0046, regime: 'sideways', divYield: 0.072, seed: 111, totalShares: 700000, currency: 'THB', exchangeLabel: 'SET/REIT', marketCapBUsd: 3.8, peRatio: 13.5, beta: 0.45, productsTh: 'ค่าเช่าอาคารสำนักงานสีลมและศูนย์การค้า' }),

    // --- US Big Tech, AI, Semiconductors & Software (20) ---
    makeStock({ symbol: 'NVDAX', nameTh: 'NVIDIA Corp (ชิป AI & GPU)', sector: 'tech', price: 142, vol: 0.016, regime: 'bull', divYield: 0.0003, seed: 201, totalShares: 1200000, marketCapBUsd: 3480, peRatio: 54.2, beta: 1.65, productsTh: 'Blackwell GPU, CUDA AI, GeForce RTX, Data Center' }),
    makeStock({ symbol: 'AAPLX', nameTh: 'Apple Inc (iPhone & Ecosystem)', sector: 'tech', price: 228, vol: 0.009, regime: 'bull', divYield: 0.0045, seed: 202, totalShares: 1500000, marketCapBUsd: 3450, peRatio: 35.1, beta: 1.12, productsTh: 'iPhone, Mac, iPad, Vision Pro, Services' }),
    makeStock({ symbol: 'MSFTX', nameTh: 'Microsoft Corp (Azure & Copilot AI)', sector: 'tech', price: 425, vol: 0.0085, regime: 'bull', divYield: 0.0075, seed: 203, totalShares: 1000000, marketCapBUsd: 3160, peRatio: 33.6, beta: 0.96, productsTh: 'Windows, Office 365, Azure Cloud, Xbox, OpenAI Partner' }),
    makeStock({ symbol: 'GOOGX', nameTh: 'Alphabet Inc (Google & DeepMind)', sector: 'tech', price: 178, vol: 0.010, regime: 'bull', divYield: 0.0045, seed: 207, totalShares: 1200000, marketCapBUsd: 2190, peRatio: 23.4, beta: 1.05, productsTh: 'Google Search, YouTube, Android, Cloud, Waymo' }),
    makeStock({ symbol: 'AMZNX', nameTh: 'Amazon.com (AWS & E-Commerce)', sector: 'tech', price: 206, vol: 0.011, regime: 'bull', divYield: 0, seed: 206, totalShares: 1100000, marketCapBUsd: 2160, peRatio: 41.2, beta: 1.24, productsTh: 'AWS Cloud, Prime Video, Global Marketplace' }),
    makeStock({ symbol: 'METAX', nameTh: 'Meta Platforms (IG, FB, Llama AI)', sector: 'tech', price: 585, vol: 0.013, regime: 'bull', divYield: 0.0035, seed: 205, totalShares: 650000, marketCapBUsd: 1475, peRatio: 27.9, beta: 1.32, productsTh: 'Facebook, Instagram, WhatsApp, Quest VR, Ads' }),
    makeStock({ symbol: 'TSMX', nameTh: 'TSMC (โรงงานผลิตชิปอันดับ 1 โลก)', sector: 'tech', price: 192, vol: 0.013, regime: 'bull', divYield: 0.014, seed: 214, totalShares: 780000, exchangeLabel: 'NYSE', marketCapBUsd: 995, peRatio: 28.4, beta: 1.28, productsTh: 'ชิป 3nm/2nm ให้ Apple, NVIDIA, AMD' }),
    makeStock({ symbol: 'AVGOX', nameTh: 'Broadcom Inc (AI Networking & VMware)', sector: 'tech', price: 176, vol: 0.014, regime: 'bull', divYield: 0.013, seed: 215, totalShares: 620000, marketCapBUsd: 820, peRatio: 38.5, beta: 1.35, productsTh: 'Custom AI ASICs, Ethernet Switch, VMware' }),
    makeStock({ symbol: 'AMDX', nameTh: 'AMD (Ryzen & Instinct AI GPUs)', sector: 'tech', price: 154, vol: 0.018, regime: 'volatile', divYield: 0, seed: 208, totalShares: 420000, marketCapBUsd: 249, peRatio: 44.0, beta: 1.72, productsTh: 'Ryzen CPU, EPYC Server, MI300X AI' }),
    makeStock({ symbol: 'ORCLX', nameTh: 'Oracle Corp (Database & Cloud AI)', sector: 'tech', price: 184, vol: 0.011, regime: 'bull', divYield: 0.009, seed: 216, totalShares: 480000, exchangeLabel: 'NYSE', marketCapBUsd: 510, peRatio: 39.2, beta: 1.04, productsTh: 'Oracle Cloud Infrastructure, Enterprise DB' }),
    makeStock({ symbol: 'CRMX', nameTh: 'Salesforce Inc (Enterprise CRM)', sector: 'tech', price: 326, vol: 0.011, regime: 'sideways', divYield: 0.005, seed: 217, totalShares: 310000, exchangeLabel: 'NYSE', marketCapBUsd: 312, peRatio: 46.8, beta: 1.18, productsTh: 'CRM Cloud, Slack, Tableau, Agentforce' }),
    makeStock({ symbol: 'NFLXX', nameTh: 'Netflix Inc (Global Streaming)', sector: 'tech', price: 845, vol: 0.014, regime: 'bull', divYield: 0, seed: 210, totalShares: 220000, marketCapBUsd: 362, peRatio: 44.5, beta: 1.26, productsTh: 'Streaming สมาชิก 280M+ คนทั่วโลก' }),
    makeStock({ symbol: 'ADBEX', nameTh: 'Adobe Inc (Photoshop & Firefly AI)', sector: 'tech', price: 512, vol: 0.012, regime: 'sideways', divYield: 0, seed: 218, totalShares: 240000, marketCapBUsd: 226, peRatio: 40.3, beta: 1.21, productsTh: 'Creative Cloud, PDF, Firefly GenAI' }),
    makeStock({ symbol: 'QCOMX', nameTh: 'Qualcomm (Snapdragon Mobile & Auto)', sector: 'tech', price: 164, vol: 0.013, regime: 'sideways', divYield: 0.021, seed: 219, totalShares: 360000, marketCapBUsd: 183, peRatio: 18.6, beta: 1.25, productsTh: 'Snapdragon SoC, 5G Modem, Auto Cockpit' }),
    makeStock({ symbol: 'INTCX', nameTh: 'Intel Corp (x86 CPU & Foundry)', sector: 'tech', price: 24.5, vol: 0.019, regime: 'bear', divYield: 0, seed: 220, totalShares: 880000, marketCapBUsd: 105, peRatio: null, beta: 1.38, productsTh: 'Core Ultra CPU, Xeon, Intel Foundry' }),
    makeStock({ symbol: 'PLTRX', nameTh: 'Palantir Technologies (AI Defense)', sector: 'tech', price: 68, vol: 0.022, regime: 'bull', divYield: 0, seed: 209, totalShares: 380000, marketCapBUsd: 154, peRatio: 185.0, beta: 2.15, productsTh: 'AIP, Gotham Defense, Foundry Analytics' }),
    makeStock({ symbol: 'UBERX', nameTh: 'Uber Technologies (Ride & Eats)', sector: 'tech', price: 72.4, vol: 0.014, regime: 'bull', divYield: 0, seed: 224, totalShares: 420000, exchangeLabel: 'NYSE', marketCapBUsd: 152, peRatio: 33.4, beta: 1.34, productsTh: 'Uber Mobility, Uber Eats, Freight' }),
    makeStock({ symbol: 'ABNBX', nameTh: 'Airbnb Inc (ที่พักทั่วโลก)', sector: 'tech', price: 138, vol: 0.013, regime: 'sideways', divYield: 0, seed: 225, totalShares: 290000, marketCapBUsd: 88, peRatio: 19.2, beta: 1.19, productsTh: 'แพลตฟอร์มบ้านพักและท่องเที่ยวระดับโลก' }),
    makeStock({ symbol: 'SPOTX', nameTh: 'Spotify Technology (Music Streaming)', sector: 'tech', price: 468, vol: 0.015, regime: 'bull', divYield: 0, seed: 226, totalShares: 180000, exchangeLabel: 'NYSE', marketCapBUsd: 94, peRatio: 72.1, beta: 1.48, productsTh: 'สตรีมเพลง พอดแคสต์ 640M+ ผู้ใช้' }),
    makeStock({ symbol: 'SHOPX', nameTh: 'Shopify Inc (E-Commerce Engine)', sector: 'tech', price: 108, vol: 0.018, regime: 'bull', divYield: 0, seed: 227, totalShares: 310000, exchangeLabel: 'NYSE', marketCapBUsd: 140, peRatio: 68.5, beta: 1.78, productsTh: 'ระบบร้านค้าออนไลน์และชำระเงิน SME' }),

    // --- US Finance, Banking & Insurance (5) ---
    makeStock({ symbol: 'BRKX', nameTh: 'Berkshire Hathaway B (Buffett)', sector: 'finance', price: 468, vol: 0.0055, regime: 'bull', divYield: 0, seed: 241, totalShares: 420000, exchangeLabel: 'NYSE', marketCapBUsd: 1010, peRatio: 21.8, beta: 0.72, productsTh: 'GEICO, BNSF Railway, Energy & Cash Reserves' }),
    makeStock({ symbol: 'JPMX', nameTh: 'JPMorgan Chase & Co (ธนาคารอันดับ 1 US)', sector: 'finance', price: 244, vol: 0.0082, regime: 'bull', divYield: 0.021, seed: 242, totalShares: 520000, exchangeLabel: 'NYSE', marketCapBUsd: 685, peRatio: 13.4, beta: 0.94, productsTh: 'Retail Banking, Investment Bank, Asset Mgmt' }),
    makeStock({ symbol: 'BACX', nameTh: 'Bank of America Corp', sector: 'finance', price: 45.8, vol: 0.0095, regime: 'sideways', divYield: 0.023, seed: 243, totalShares: 820000, exchangeLabel: 'NYSE', marketCapBUsd: 352, peRatio: 13.9, beta: 1.18, productsTh: 'Commercial Banking, Merrill Wealth' }),
    makeStock({ symbol: 'VX', nameTh: 'Visa Inc (เครือข่ายบัตรโลก)', sector: 'finance', price: 312, vol: 0.0068, regime: 'bull', divYield: 0.0075, seed: 244, totalShares: 460000, exchangeLabel: 'NYSE', marketCapBUsd: 622, peRatio: 31.4, beta: 0.91, productsTh: 'VisaNet Payment Rails 200+ ประเทศ' }),
    makeStock({ symbol: 'MAX', nameTh: 'Mastercard Inc (Global Payments)', sector: 'finance', price: 524, vol: 0.0072, regime: 'bull', divYield: 0.0055, seed: 245, totalShares: 320000, exchangeLabel: 'NYSE', marketCapBUsd: 482, peRatio: 36.8, beta: 0.95, productsTh: 'Cross-border Card & Fintech Rails' }),

    // --- US Healthcare & Pharma (3) ---
    makeStock({ symbol: 'LLYX', nameTh: 'Eli Lilly & Co (ยาลดน้ำหนัก GLP-1)', sector: 'health', price: 795, vol: 0.012, regime: 'bull', divYield: 0.0068, seed: 251, totalShares: 210000, exchangeLabel: 'NYSE', marketCapBUsd: 754, peRatio: 64.2, beta: 0.68, productsTh: 'Zepbound, Mounjaro, ยามะเร็งและอัลไซเมอร์' }),
    makeStock({ symbol: 'UNHX', nameTh: 'UnitedHealth Group (ประกันสุขภาพ US)', sector: 'health', price: 512, vol: 0.0085, regime: 'sideways', divYield: 0.016, seed: 252, totalShares: 250000, exchangeLabel: 'NYSE', marketCapBUsd: 472, peRatio: 22.8, beta: 0.58, productsTh: 'UnitedHealthcare, Optum Analytics' }),
    makeStock({ symbol: 'JNJX', nameTh: 'Johnson & Johnson (เวชภัณฑ์โลก)', sector: 'health', price: 148, vol: 0.0055, regime: 'sideways', divYield: 0.033, seed: 253, totalShares: 480000, exchangeLabel: 'NYSE', marketCapBUsd: 356, peRatio: 16.4, beta: 0.52, productsTh: 'Pharmaceuticals & MedTech Devices' }),

    // --- US Consumer, Retail & Entertainment (8) ---
    makeStock({ symbol: 'WMTX', nameTh: 'Walmart Inc (ค้าปลีกอันดับ 1 โลก)', sector: 'consumer', price: 92.4, vol: 0.0062, regime: 'bull', divYield: 0.009, seed: 261, totalShares: 740000, exchangeLabel: 'NYSE', marketCapBUsd: 742, peRatio: 37.8, beta: 0.54, productsTh: '10,500+ สาขาทั่วโลก, Sam’s Club, Grocery' }),
    makeStock({ symbol: 'COSTX', nameTh: 'Costco Wholesale Corp', sector: 'consumer', price: 942, vol: 0.0068, regime: 'bull', divYield: 0.005, seed: 262, totalShares: 180000, marketCapBUsd: 418, peRatio: 54.6, beta: 0.72, productsTh: 'Warehouse Club สมาชิกรายปี & Kirkland' }),
    makeStock({ symbol: 'KOX', nameTh: 'The Coca-Cola Co (ปันผลราชา)', sector: 'consumer', price: 63.2, vol: 0.0046, regime: 'sideways', divYield: 0.031, seed: 263, totalShares: 680000, exchangeLabel: 'NYSE', marketCapBUsd: 272, peRatio: 25.4, beta: 0.56, productsTh: 'Coca-Cola, Sprite, Fanta, Minute Maid' }),
    makeStock({ symbol: 'PEPX', nameTh: 'PepsiCo Inc (เครื่องดื่มและขนมขบเคี้ยว)', sector: 'consumer', price: 158, vol: 0.005, regime: 'sideways', divYield: 0.034, seed: 264, totalShares: 420000, marketCapBUsd: 217, peRatio: 21.2, beta: 0.52, productsTh: 'Pepsi, Lay’s, Doritos, Gatorade, Quaker' }),
    makeStock({ symbol: 'MCDX', nameTh: 'McDonald’s Corp (ฟาสต์ฟู้ดโลก)', sector: 'consumer', price: 294, vol: 0.0058, regime: 'bull', divYield: 0.024, seed: 265, totalShares: 310000, exchangeLabel: 'NYSE', marketCapBUsd: 211, peRatio: 25.6, beta: 0.66, productsTh: '41,000+ สาขาและค่าเช่าที่ดินแฟรนไชส์' }),
    makeStock({ symbol: 'SBUXX', nameTh: 'Starbucks Corp (กาแฟระดับโลก)', sector: 'consumer', price: 96.8, vol: 0.010, regime: 'sideways', divYield: 0.025, seed: 266, totalShares: 390000, marketCapBUsd: 110, peRatio: 28.9, beta: 0.92, productsTh: 'กาแฟพิเศษ 38,000+ สาขาทั่วโลก' }),
    makeStock({ symbol: 'NKEX', nameTh: 'Nike Inc (รองเท้าและชุดกีฬา)', sector: 'consumer', price: 78.5, vol: 0.012, regime: 'sideways', divYield: 0.020, seed: 267, totalShares: 420000, exchangeLabel: 'NYSE', marketCapBUsd: 118, peRatio: 24.1, beta: 1.08, productsTh: 'Jordan, Air Max, Apparel, สปอนเซอร์นักกีฬา' }),
    makeStock({ symbol: 'DISX', nameTh: 'Walt Disney Co (สวนสนุก & สตูดิโอ)', sector: 'consumer', price: 112, vol: 0.011, regime: 'sideways', divYield: 0.009, seed: 268, totalShares: 440000, exchangeLabel: 'NYSE', marketCapBUsd: 204, peRatio: 21.8, beta: 1.14, productsTh: 'Disneyland, Marvel, Pixar, ESPN, Disney+' }),

    // --- US Energy, Aerospace & Industrial (4) ---
    makeStock({ symbol: 'XOMX', nameTh: 'ExxonMobil Corp (พลังงานยักษ์ใหญ่)', sector: 'energy', price: 116, vol: 0.0088, regime: 'sideways', divYield: 0.034, seed: 271, totalShares: 580000, exchangeLabel: 'NYSE', marketCapBUsd: 512, peRatio: 14.5, beta: 0.88, productsTh: 'น้ำมัน ก๊าซธรรมชาติ โรงกลั่น และปิโตรเคมี' }),
    makeStock({ symbol: 'BAX', nameTh: 'Boeing Co (อากาศยานและกลาโหม)', sector: 'industrial', price: 168, vol: 0.015, regime: 'volatile', divYield: 0, seed: 272, totalShares: 310000, exchangeLabel: 'NYSE', marketCapBUsd: 124, peRatio: null, beta: 1.42, productsTh: 'เครื่องบิน 737/777/787 และดาวเทียม' }),
    makeStock({ symbol: 'CATX', nameTh: 'Caterpillar Inc (เครื่องจักรกลหนัก)', sector: 'industrial', price: 382, vol: 0.0098, regime: 'bull', divYield: 0.015, seed: 273, totalShares: 240000, exchangeLabel: 'NYSE', marketCapBUsd: 186, peRatio: 17.8, beta: 1.09, productsTh: 'รถขุด รถตัก เหมืองแร่ และเครื่องกำเนิดไฟฟ้า' }),
    makeStock({ symbol: 'LMTX', nameTh: 'Lockheed Martin (F-35 Defense)', sector: 'industrial', price: 518, vol: 0.0075, regime: 'bull', divYield: 0.025, seed: 274, totalShares: 210000, exchangeLabel: 'NYSE', marketCapBUsd: 122, peRatio: 18.9, beta: 0.48, productsTh: 'F-35 Lightning II, ขีปนาวุธ, ระบบอวกาศ' }),

    // --- Automakers & Global Luxury (6) ---
    makeStock({ symbol: 'TSLAX', nameTh: 'Tesla Inc (EV, FSD & Robotics)', sector: 'auto', price: 265, vol: 0.020, regime: 'volatile', divYield: 0, seed: 204, totalShares: 700000, marketCapBUsd: 840, peRatio: 74.5, beta: 2.08, productsTh: 'Model 3/Y/S/X, Cybertruck, Megapack, Optimus' }),
    makeStock({ symbol: 'MODENX', nameTh: 'Ferrari N.V. (ซูเปอร์คาร์อิตาลี)', sector: 'auto', price: 448, vol: 0.012, regime: 'bull', divYield: 0.006, seed: 211, totalShares: 60000, exchangeLabel: 'NYSE/BIT', marketCapBUsd: 81, peRatio: 52.4, beta: 0.96, productsTh: '296 GTB, SF90, Purosangue, F1 Scuderia' }),
    makeStock({ symbol: 'P911X', nameTh: 'Porsche AG (สปอร์ตเยอรมัน 911)', sector: 'auto', price: 64.5, vol: 0.011, regime: 'sideways', divYield: 0.036, seed: 228, totalShares: 160000, exchangeLabel: 'XETRA', marketCapBUsd: 59, peRatio: 14.8, beta: 1.05, productsTh: 'Porsche 911 GT3, Taycan EV, Cayenne' }),
    makeStock({ symbol: 'TOYOX', nameTh: 'Toyota Motor (รถญี่ปุ่น/ไฮบริดอันดับ 1)', sector: 'auto', price: 185, vol: 0.009, regime: 'sideways', divYield: 0.032, seed: 212, totalShares: 450000, exchangeLabel: 'NYSE/TSE', marketCapBUsd: 242, peRatio: 8.6, beta: 0.78, productsTh: 'Camry, Corolla, Lexus, Hybrid & Hilux' }),
    makeStock({ symbol: 'BAVARX', nameTh: 'BMW Group (สปอร์ตและ M Motorsport)', sector: 'auto', price: 86.4, vol: 0.011, regime: 'sideways', divYield: 0.068, seed: 213, totalShares: 260000, exchangeLabel: 'XETRA', marketCapBUsd: 54, peRatio: 6.4, beta: 1.02, productsTh: 'BMW 3/5/7 Series, M4, Rolls-Royce, MINI' }),
    makeStock({ symbol: 'LVMHX', nameTh: 'LVMH Moët Hennessy (ลักชูรีอันดับ 1 โลก)', sector: 'consumer', price: 138, vol: 0.010, regime: 'sideways', divYield: 0.022, seed: 229, totalShares: 260000, exchangeLabel: 'EURONEXT', marketCapBUsd: 345, peRatio: 23.1, beta: 0.98, productsTh: 'Louis Vuitton, Dior, Tiffany, Rolex rival Tag Heuer' }),

    // --- Real Estate Developers (4) ---
    makeStock({ symbol: 'SIAMDEV', nameTh: 'สยามแลนด์ พร็อพเพอร์ตี้ (บ้านเดี่ยว/ทาวน์โฮม)', sector: 'realestate', price: 0.41, vol: 0.010, regime: 'sideways', divYield: 0.058, seed: 221, totalShares: 40000, currency: 'THB', marketCapBUsd: 1.4, peRatio: 9.8, beta: 0.85, productsTh: 'บ้านเดี่ยว ทาวน์โฮม และชุมชนชานเมือง' }),
    makeStock({ symbol: 'CHAOX', nameTh: 'เจ้าพระยา ไฮไรส์ คอนโดมิเนียม (คอนโดหรู)', sector: 'realestate', price: 0.92, vol: 0.012, regime: 'bull', divYield: 0.045, seed: 222, totalShares: 85000, currency: 'THB', marketCapBUsd: 2.1, peRatio: 11.4, beta: 1.02, productsTh: 'คอนโดมิเนียมติด BTS และริมแม่น้ำเจ้าพระยา' }),
    makeStock({ symbol: 'LHX', nameTh: 'Land & Houses (LH อสังหาฯ ไทย)', sector: 'realestate', price: 0.16, vol: 0.0085, regime: 'sideways', divYield: 0.068, seed: 230, totalShares: 160000, currency: 'THB', marketCapBUsd: 1.9, peRatio: 10.6, beta: 0.78, productsTh: 'บ้านมัณฑนา, นันทวัน, Terminal 21' }),
    makeStock({ symbol: 'MIAMILUX', nameTh: 'MiamiBay Luxury Estates (พูลวิลล่า/คฤหาสน์)', sector: 'realestate', price: 74.0, vol: 0.014, regime: 'bull', divYield: 0.038, seed: 223, totalShares: 120000, exchangeLabel: 'NYSE', marketCapBUsd: 8.8, peRatio: 16.2, beta: 1.16, productsTh: 'พูลวิลล่าริมทะเลและคฤหาสน์ Super Luxury' }),

    // --- Football Clubs (6: Thai League -> Premier League -> Bundesliga -> La Liga) ---
    makeStock({
      symbol: 'SIAMFC',
      nameTh: 'สโมสรฟุตบอล สยาม ยูไนเต็ด FC (ไทยลีก)',
      sector: 'football',
      price: 0.52,
      vol: 0.014,
      regime: 'bull',
      divYield: 0.02,
      seed: 231,
      totalShares: 35000,
      currency: 'THB',
      exchangeLabel: 'SET/Sport',
      marketCapBUsd: 0.018,
      peRatio: 22.0,
      beta: 1.05,
      productsTh: 'ค่าตั๋ว, สปอนเซอร์, ลิขสิทธิ์ถ่ายทอดสดไทยลีก',
      footballState: {
        leagueTh: 'ไทยลีก 1 (Thai League)',
        stadiumNameTh: 'สยาม อารีน่า สเตเดียม',
        stadiumCapacity: 28000,
        squadRating: 74,
        fanbaseMillions: 3.4,
        leaguePosition: 3,
        trophiesWon: 2,
        wins: 14,
        draws: 5,
        losses: 3,
        ticketPriceUsd: 16,
        sponsorAnnualUsd: 3800000,
        starPlayers: ['ธีรศิลป์ สยาม (ST 78)', 'ชนาธิป เมืองทอง (CAM 80)'],
        lastMatchSummaryTh: 'สยาม ยูไนเต็ด ชนะ 2-0 ในบ้าน',
      },
    }),
    makeStock({
      symbol: 'LIVERX',
      nameTh: 'สโมสร ลิเวอร์พูล เอฟซี (พรีเมียร์ลีก)',
      sector: 'football',
      price: 112.0,
      vol: 0.012,
      regime: 'bull',
      divYield: 0.012,
      seed: 232,
      totalShares: 420000,
      exchangeLabel: 'LSE/Sports',
      marketCapBUsd: 5.3,
      peRatio: 38.0,
      beta: 0.92,
      productsTh: 'Anfield, Premier League, UCL, Global Merch',
      footballState: {
        leagueTh: 'พรีเมียร์ลีก อังกฤษ (Premier League)',
        stadiumNameTh: 'แอนฟิลด์ ปาร์ก',
        stadiumCapacity: 61000,
        squadRating: 87,
        fanbaseMillions: 98.0,
        leaguePosition: 2,
        trophiesWon: 19,
        wins: 22,
        draws: 6,
        losses: 4,
        ticketPriceUsd: 88,
        sponsorAnnualUsd: 85000000,
        starPlayers: ['โมฮาเหม็ด ซาลาห์ (RW 90)', 'เฟอร์จิล ฟาน ไดค์ (CB 89)'],
        lastMatchSummaryTh: 'ลิเวอร์พูล ชนะ 3-1 ในเกมบิ๊กแมตช์',
      },
    }),
    makeStock({
      symbol: 'MANUTD',
      nameTh: 'สโมสร แมนเชสเตอร์ ยูไนเต็ด (พรีเมียร์ลีก)',
      sector: 'football',
      price: 128.0,
      vol: 0.015,
      regime: 'volatile',
      divYield: 0.01,
      seed: 233,
      totalShares: 450000,
      exchangeLabel: 'NYSE: MANU',
      marketCapBUsd: 6.2,
      peRatio: 44.5,
      beta: 1.08,
      productsTh: 'Old Trafford, Commercial Empire, Global Fans',
      footballState: {
        leagueTh: 'พรีเมียร์ลีก อังกฤษ (Premier League)',
        stadiumNameTh: 'โอลด์ แทรฟฟอร์ด',
        stadiumCapacity: 74300,
        squadRating: 84,
        fanbaseMillions: 145.0,
        leaguePosition: 5,
        trophiesWon: 20,
        wins: 17,
        draws: 7,
        losses: 8,
        ticketPriceUsd: 92,
        sponsorAnnualUsd: 105000000,
        starPlayers: ['บรูโน่ แฟร์นันด์ส (CAM 88)', 'ค็อบบี้ ไมนู (CM 82)'],
        lastMatchSummaryTh: 'แมนฯ ยูไนเต็ด เสมอ 1-1 เกมเยือน',
      },
    }),
    makeStock({
      symbol: 'BAYERNX',
      nameTh: 'สโมสร บาเยิร์น มิวนิค (บุนเดสลีกา)',
      sector: 'football',
      price: 119.0,
      vol: 0.011,
      regime: 'bull',
      divYield: 0.014,
      seed: 236,
      totalShares: 410000,
      exchangeLabel: 'XETRA',
      marketCapBUsd: 5.0,
      peRatio: 35.0,
      beta: 0.85,
      productsTh: 'Allianz Arena, Bundesliga, UCL',
      footballState: {
        leagueTh: 'บุนเดสลีกา เยอรมนี (Bundesliga)',
        stadiumNameTh: 'อัลลิอันซ์ อารีน่า',
        stadiumCapacity: 75000,
        squadRating: 88,
        fanbaseMillions: 112.0,
        leaguePosition: 1,
        trophiesWon: 33,
        wins: 24,
        draws: 4,
        losses: 3,
        ticketPriceUsd: 82,
        sponsorAnnualUsd: 98000000,
        starPlayers: ['แฮร์รี่ เคน (ST 90)', 'จามาล มูเซียล่า (CAM 89)'],
        lastMatchSummaryTh: 'บาเยิร์น ถล่ม 4-1 เกมเหย้า',
      },
    }),
    makeStock({
      symbol: 'BARCAX',
      nameTh: 'สโมสร บาร์เซโลน่า เอฟซี (ลาลีกา)',
      sector: 'football',
      price: 145.0,
      vol: 0.013,
      regime: 'bull',
      divYield: 0.008,
      seed: 234,
      totalShares: 500000,
      exchangeLabel: 'BME/Sport',
      marketCapBUsd: 5.6,
      peRatio: 42.0,
      beta: 0.96,
      productsTh: 'Camp Nou, La Masia Academy, La Liga',
      footballState: {
        leagueTh: 'ลาลีกา สเปน (La Liga)',
        stadiumNameTh: 'สปอติฟาย คัมป์ นู',
        stadiumCapacity: 99300,
        squadRating: 88,
        fanbaseMillions: 162.0,
        leaguePosition: 2,
        trophiesWon: 27,
        wins: 23,
        draws: 5,
        losses: 4,
        ticketPriceUsd: 96,
        sponsorAnnualUsd: 118000000,
        starPlayers: ['ลามีน ยามาล (RW 88)', 'เปดรี้ กอนซาเลซ (CM 88)'],
        lastMatchSummaryTh: 'บาร์เซโลน่า ถล่ม 4-0 คัมป์นูแตก',
      },
    }),
    makeStock({
      symbol: 'MADRID',
      nameTh: 'สโมสร เรอัล มาดริด ซีเอฟ (ลาลีกา)',
      sector: 'football',
      price: 168.0,
      vol: 0.011,
      regime: 'bull',
      divYield: 0.015,
      seed: 235,
      totalShares: 550000,
      exchangeLabel: 'BME/Sport',
      marketCapBUsd: 6.6,
      peRatio: 45.0,
      beta: 0.88,
      productsTh: 'Santiago Bernabéu, 15x UCL, Galácticos',
      footballState: {
        leagueTh: 'ลาลีกา สเปน (La Liga)',
        stadiumNameTh: 'ซานติอาโก เบร์นาเบว',
        stadiumCapacity: 85000,
        squadRating: 91,
        fanbaseMillions: 195.0,
        leaguePosition: 1,
        trophiesWon: 36,
        wins: 26,
        draws: 4,
        losses: 2,
        ticketPriceUsd: 115,
        sponsorAnnualUsd: 148000000,
        starPlayers: ['คีเลียน เอ็มบัปเป้ (ST 92)', 'จู๊ด เบลลิงแฮม (CAM 91)'],
        lastMatchSummaryTh: 'เรอัล มาดริด ชนะ 3-0 คว้าจ่าฝูง',
      },
    }),

    // --- High-Beta / Crypto Proxies / Meme / BioTech (5) ---
    makeStock({ symbol: 'COINX', nameTh: 'Coinbase Global (กระดานเทรดคริปโต US)', sector: 'volatile', price: 292, vol: 0.026, regime: 'volatile', divYield: 0, seed: 301, totalShares: 240000, marketCapBUsd: 73, peRatio: 48.2, beta: 2.45, productsTh: 'Exchange Fee, USDC Yield, Custody' }),
    makeStock({ symbol: 'MSTRX', nameTh: 'MicroStrategy (Bitcoin Treasury)', sector: 'volatile', price: 368, vol: 0.030, regime: 'volatile', divYield: 0, seed: 302, totalShares: 180000, marketCapBUsd: 82, peRatio: null, beta: 2.6, productsTh: 'ถือครอง Bitcoin กว่า 400,000+ BTC' }),
    makeStock({ symbol: 'GMEX', nameTh: 'GameStop Corp (Meme Short-Squeeze)', sector: 'volatile', price: 29.5, vol: 0.034, regime: 'volatile', divYield: 0, seed: 303, totalShares: 45000, exchangeLabel: 'NYSE', marketCapBUsd: 13, peRatio: 96.0, beta: 2.35, productsTh: 'ค้าปลีกเกมและการ์ดสะสม PSA' }),
    makeStock({ symbol: 'AMCX', nameTh: 'AMC Entertainment (โรงภาพยนตร์ US)', sector: 'volatile', price: 4.85, vol: 0.032, regime: 'sideways', divYield: 0, seed: 304, totalShares: 30000, exchangeLabel: 'NYSE', marketCapBUsd: 1.8, peRatio: null, beta: 2.2, productsTh: 'เครือโรงภาพยนตร์ IMAX ทั่วสหรัฐฯ' }),
    makeStock({ symbol: 'BIOX', nameTh: 'ApexGene BioTech (วิจัยยา FDA)', sector: 'volatile', price: 28, vol: 0.028, regime: 'volatile', divYield: 0, seed: 305, totalShares: 25000, marketCapBUsd: 4.2, peRatio: null, beta: 1.95, productsTh: 'Gene Therapy & mRNA Pipeline' }),

    // --- Thai SET Blue-Chips (14 — ACCURATE USD equivalents matching real SET THB prices ÷ 35!) ---
    makeStock({ symbol: 'PTT', nameTh: 'ปตท. พลังงานแห่งชาติ (SET)', sector: 'thai', price: 0.99, vol: 0.007, regime: 'sideways', divYield: 0.062, seed: 401, totalShares: 1800000, currency: 'THB', marketCapBUsd: 28.2, peRatio: 9.8, beta: 0.88, productsTh: 'น้ำมัน ก๊าซธรรมชาติ โรงแยกก๊าซ ท่อส่งทั่วประเทศ' }),
    makeStock({ symbol: 'PTTEP', nameTh: 'ปตท.สผ. สำรวจและผลิตปิโตรเลียม (SET)', sector: 'thai', price: 3.68, vol: 0.0095, regime: 'sideways', divYield: 0.068, seed: 406, totalShares: 900000, currency: 'THB', marketCapBUsd: 14.6, peRatio: 7.4, beta: 0.96, productsTh: 'แหล่งก๊าซเอราวัณ บงกช ตะวันออกกลาง' }),
    makeStock({ symbol: 'OR', nameTh: 'ปตท. น้ำมันและการค้าปลีก Café Amazon (SET)', sector: 'thai', price: 0.41, vol: 0.0082, regime: 'sideways', divYield: 0.036, seed: 407, totalShares: 1200000, currency: 'THB', marketCapBUsd: 4.9, peRatio: 16.5, beta: 0.82, productsTh: 'สถานี PTT Station, Café Amazon 4,200+ สาขา' }),
    makeStock({ symbol: 'AOT', nameTh: 'ท่าอากาศยานไทย ท่องเที่ยว (SET)', sector: 'thai', price: 1.75, vol: 0.009, regime: 'bull', divYield: 0.015, seed: 402, totalShares: 950000, currency: 'THB', marketCapBUsd: 25.0, peRatio: 44.2, beta: 1.05, productsTh: 'สุวรรณภูมิ, ดอนเมือง, ภูเก็ต, เชียงใหม่' }),
    makeStock({ symbol: 'DELTA', nameTh: 'เดลต้า อีเลคโทรนิคส์ ชิป/เพาเวอร์ AI (SET)', sector: 'thai', price: 4.23, vol: 0.018, regime: 'volatile', divYield: 0.004, seed: 403, totalShares: 650000, currency: 'THB', marketCapBUsd: 52.8, peRatio: 82.0, beta: 1.65, productsTh: 'AI Data Center Power Supply, EV Chargers' }),
    makeStock({ symbol: 'ADVANC', nameTh: 'แอดวานซ์ อินโฟร์ เซอร์วิส AIS (SET)', sector: 'thai', price: 8.14, vol: 0.0068, regime: 'bull', divYield: 0.038, seed: 408, totalShares: 620000, currency: 'THB', marketCapBUsd: 24.2, peRatio: 24.5, beta: 0.65, productsTh: '5G Mobile, AIS Fibre3, Enterprise Cloud' }),
    makeStock({ symbol: 'GULF', nameTh: 'กัลฟ์ เอ็นเนอร์จี โรงไฟฟ้า/Data Center (SET)', sector: 'thai', price: 1.74, vol: 0.011, regime: 'bull', divYield: 0.018, seed: 409, totalShares: 880000, currency: 'THB', marketCapBUsd: 20.4, peRatio: 39.0, beta: 1.08, productsTh: 'โรงไฟฟ้า IPP, พลังงานหมุนเวียน, Cloud AI' }),
    makeStock({ symbol: 'CPALL', nameTh: 'ซีพี ออลล์ 7-Eleven ไทย (SET)', sector: 'thai', price: 1.83, vol: 0.0085, regime: 'sideways', divYield: 0.022, seed: 405, totalShares: 1100000, currency: 'THB', marketCapBUsd: 16.4, peRatio: 22.8, beta: 0.86, productsTh: '7-Eleven 14,800+ สาขา, Makro, Lotus’s' }),
    makeStock({ symbol: 'BDMS', nameTh: 'กรุงเทพดุสิตเวชการ โรงพยาบาล (SET)', sector: 'thai', price: 0.78, vol: 0.0065, regime: 'bull', divYield: 0.028, seed: 410, totalShares: 980000, currency: 'THB', marketCapBUsd: 12.4, peRatio: 27.6, beta: 0.58, productsTh: 'รพ.กรุงเทพ, สมิติเวช, บีเอ็นเอช 58 แห่ง' }),
    makeStock({ symbol: 'KBANK', nameTh: 'ธนาคารกสิกรไทย (SET)', sector: 'thai', price: 4.36, vol: 0.008, regime: 'sideways', divYield: 0.054, seed: 404, totalShares: 820000, currency: 'THB', marketCapBUsd: 10.3, peRatio: 7.8, beta: 0.92, productsTh: 'K PLUS, สินเชื่อ SME, Wealth Management' }),
    makeStock({ symbol: 'SCB', nameTh: 'เอสซีบี เอกซ์ ธนาคารไทยพาณิชย์ (SET)', sector: 'thai', price: 3.32, vol: 0.0078, regime: 'sideways', divYield: 0.088, seed: 411, totalShares: 860000, currency: 'THB', marketCapBUsd: 11.2, peRatio: 8.9, beta: 0.84, productsTh: 'SCB EASY, CardX, InnovestX, AutoX' }),
    makeStock({ symbol: 'BBL', nameTh: 'ธนาคารกรุงเทพ (SET)', sector: 'thai', price: 4.28, vol: 0.0072, regime: 'sideways', divYield: 0.052, seed: 412, totalShares: 680000, currency: 'THB', marketCapBUsd: 8.2, peRatio: 6.4, beta: 0.80, productsTh: 'สินเชื่อรายใหญ่และสาขาอาเซียน' }),
    makeStock({ symbol: 'SCC', nameTh: 'ปูนซิเมนต์ไทย SCG (SET)', sector: 'thai', price: 6.45, vol: 0.0092, regime: 'sideways', divYield: 0.036, seed: 413, totalShares: 520000, currency: 'THB', marketCapBUsd: 7.7, peRatio: 26.5, beta: 0.95, productsTh: 'ปูนซีเมนต์ วัสดุก่อสร้าง ปิโตรเคมี แพคเกจจิ้ง' }),
    makeStock({ symbol: 'CPN', nameTh: 'เซ็นทรัลพัฒนา CentralWorld (SET)', sector: 'thai', price: 1.72, vol: 0.0086, regime: 'bull', divYield: 0.032, seed: 414, totalShares: 740000, currency: 'THB', marketCapBUsd: 7.7, peRatio: 16.8, beta: 0.94, productsTh: 'CentralWorld, Central Phuket, 42 ศูนย์การค้า' }),
  ];
}

/**
 * Heals corrupted saved stocks from older versions where unchecked negative drift crushed
 * prices down to -99%..100%, and merges newly added catalog stocks (Football Clubs, Automakers, Real Estate).
 */
export function healAndSyncStocks(savedStocks: StockAsset[]): StockAsset[] {
  const freshCatalog = createInitialStocks();
  const bySymbol = new Map<string, StockAsset>();
  for (const s of savedStocks) {
    bySymbol.set(s.symbol, s);
  }

  return freshCatalog.map((template) => {
    const existing = bySymbol.get(template.symbol);
    if (!existing) return template;

    const fairValue =
      existing.fairValue && existing.fairValue > template.price * 0.25
        ? existing.fairValue
        : template.price;

    // Detect legacy -99% crash bug OR old Thai stock 35x THB-as-USD bug
    const isCrashed = !Number.isFinite(existing.price) || existing.price < fairValue * 0.18;
    const isLegacyThaiOverpriced =
      template.currency === 'THB' && existing.price > template.price * 12;

    const fixedPrice = isCrashed || isLegacyThaiOverpriced ? template.price : existing.price;
    const fixedPrevClose =
      isCrashed || isLegacyThaiOverpriced || !Number.isFinite(existing.prevClose) || existing.prevClose <= 0
        ? fixedPrice
        : Math.max(fixedPrice * 0.7, Math.min(fixedPrice * 1.3, existing.prevClose));

    const templateTotalShares = template.totalShares ?? 10_000_000;
    const isLegacySmallShareCount =
      !existing.totalShares || existing.totalShares < templateTotalShares * 0.2;
    const totalShares = isLegacySmallShareCount
      ? templateTotalShares
      : existing.totalShares!;
    const sharesOwned = Math.min(totalShares, Math.max(0, existing.sharesOwned ?? 0));
    const publicFloat = isLegacySmallShareCount
      ? Math.max(0, totalShares - sharesOwned)
      : existing.publicFloat !== undefined
      ? Math.max(0, Math.min(totalShares - sharesOwned, existing.publicFloat))
      : Math.max(0, totalShares - sharesOwned);

    return {
      ...template,
      ...existing,
      sector: template.sector,
      currency: template.currency,
      exchangeLabel: template.exchangeLabel,
      marketCapUsd: Math.round(fixedPrice * totalShares),
      peRatio: template.peRatio,
      beta: template.beta,
      productsTh: template.productsTh,
      descriptionTh: template.descriptionTh,
      price: roundPrice(fixedPrice),
      prevClose: roundPrice(fixedPrevClose),
      fairValue: roundPrice(fairValue),
      totalShares,
      sharesOwned,
      publicFloat,
      pentUpDemand: existing.pentUpDemand ?? 0,
      lastCloseDay: existing.lastCloseDay ?? 1,
      quarterlyProfitUsd: isLegacySmallShareCount
        ? template.quarterlyProfitUsd
        : existing.quarterlyProfitUsd ?? template.quarterlyProfitUsd,
      rdLevel: existing.rdLevel ?? 1,
      marketingLevel: existing.marketingLevel ?? 1,
      privatized: existing.privatized ?? false,
      customProducts: existing.customProducts ?? [],
      footballState: existing.footballState ?? template.footballState,
      history: isCrashed || isLegacyThaiOverpriced ? template.history : existing.history,
      ohlc: isCrashed || isLegacyThaiOverpriced ? template.ohlc : existing.ohlc,
      avgCost:
        sharesOwned > 0 && (isCrashed || isLegacyThaiOverpriced)
          ? roundPrice(fixedPrice)
          : existing.avgCost,
    };
  });
}

function makeCrypto(
  symbol: string,
  nameTh: string,
  price: number,
  vol: number,
  regime: MarketRegime,
  isMeme: boolean,
  rugRisk: number,
  seed: number
): CryptoAsset {
  const { history, ohlc } = buildSeededOhlc(price, vol, seed, 24);
  return {
    symbol,
    nameTh,
    price,
    prevPrice: history[Math.max(0, history.length - 2)] ?? price,
    history,
    ohlc,
    volatility: vol,
    baseVol: vol,
    regime,
    isMeme,
    rugRiskPerTick: rugRisk,
    rugged: false,
    spotOwned: 0,
    avgCost: 0,
  };
}

export function createInitialCryptos(): CryptoAsset[] {
  return [
    // 8 Major Perp Cryptos
    makeCrypto('BTC', 'Bitcoin (BTC-PERP)', 94200, 0.014, 'bull', false, 0, 501),
    makeCrypto('ETH', 'Ethereum (ETH-PERP)', 3320, 0.019, 'sideways', false, 0, 502),
    makeCrypto('SOL', 'Solana (SOL-PERP)', 218, 0.028, 'volatile', false, 0, 503),
    makeCrypto('BNB', 'BNB Smart Chain (BNB-PERP)', 645, 0.016, 'bull', false, 0, 504),
    makeCrypto('XRP', 'Ripple Cross-Border (XRP-PERP)', 2.42, 0.032, 'volatile', false, 0, 505),
    makeCrypto('SUI', 'Sui Layer-1 High Speed (SUI-PERP)', 4.15, 0.036, 'bull', false, 0, 506),
    makeCrypto('AVAX', 'Avalanche Subnet (AVAX-PERP)', 44.8, 0.029, 'volatile', false, 0, 507),
    makeCrypto('ADA', 'Cardano Smart Chain (ADA-PERP)', 1.08, 0.027, 'sideways', false, 0, 508),

    // 6 High-Risk Memecoins (Spot + Rugpull Risk)
    makeCrypto('DOGE', 'Dogecoin (มีมรุ่นใหญ่)', 0.39, 0.065, 'volatile', true, 0.001, 601),
    makeCrypto('PEPEAI', 'PepeAI 420 (Memecoin ซิ่ง)', 0.042, 0.12, 'volatile', true, 0.008, 602),
    makeCrypto('WIF', 'Dogwifhat Solana Meme', 2.85, 0.095, 'volatile', true, 0.004, 603),
    makeCrypto('BONK', 'Bonk Dog Coin (Solana)', 0.00042, 0.11, 'volatile', true, 0.006, 604),
    makeCrypto('SHIBX', 'Shiba Turbo 2.0', 0.0029, 0.10, 'volatile', true, 0.007, 605),
    makeCrypto('MOONCAT', 'MoonCat Inu (เสี่ยง Rugpull สูง)', 0.0085, 0.18, 'volatile', true, 0.018, 606),
  ];
}

function maybeSwitchRegime(current: MarketRegime, rng: () => number): MarketRegime {
  if (rng() > 0.12) return current;
  const regimes: MarketRegime[] = ['bull', 'bear', 'sideways', 'volatile'];
  const filtered = regimes.filter((r) => r !== current);
  return filtered[Math.floor(rng() * filtered.length)] ?? 'sideways';
}

/**
 * Balanced equity drift (slightly positive long-term equity risk premium, matching real markets).
 */
function regimeDrift(regime: MarketRegime, isEtf: boolean): number {
  if (isEtf) {
    if (regime === 'bull') return 0.00045;
    if (regime === 'sideways') return 0.00008;
    if (regime === 'bear') return -0.00035;
    return 0.0;
  }
  switch (regime) {
    case 'bull':
      return 0.00065;
    case 'bear':
      return -0.00055;
    case 'sideways':
      return 0.00005;
    case 'volatile':
      return 0.00005;
  }
}

/**
 * Realistic Mean-Reverting Log-Return Market Step:
 * Eliminates geometric variance drag (-0.5*sigma^2 compensated in log-space) and anchors
 * equities gently around fundamental Fair Value so blue-chip stocks NEVER decay to -99%.
 */
export function stepMarketPrice(
  price: number,
  volatility: number,
  baseVol: number,
  regime: MarketRegime,
  isEtf: boolean,
  rng: () => number = Math.random,
  fairValue?: number
): { nextPrice: number; nextVol: number; nextRegime: MarketRegime; shockPct: number } {
  const nextRegime = maybeSwitchRegime(regime, rng);
  const drift = regimeDrift(nextRegime, isEtf) * 0.55;
  const z1 = gaussianRandom(rng);
  const sigma = Math.min(0.032, Math.max(0.002, volatility * 0.28));

  // Fundamental mean-reversion pull when stock drifts far from fairValue
  let meanRevPull = 0;
  if (fairValue && fairValue > 0 && price > 0) {
    const logRatio = Math.log(fairValue / price);
    // Stronger value-buying floor when deeply undervalued, gentle pull when overbought
    const pullStrength = logRatio > 0.25 ? 0.065 : 0.018;
    meanRevPull = Math.max(-0.012, Math.min(0.022, logRatio * pullStrength));
  }

  // Balanced rare news catalyst (50/50 direction, symmetric magnitude)
  let jump = 0;
  if (rng() < 0.018) {
    const dir = rng() < 0.52 ? 1 : -1;
    const magnitude = Math.min(0.035, baseVol * (0.75 + rng() * 0.85));
    jump = dir * magnitude;
  }

  // Exact log-normal step: E[exp(sigma*Z - 0.5*sigma^2)] === 1 (zero variance drag!)
  const rawLogRet = drift + meanRevPull + sigma * z1 - 0.5 * sigma * sigma + jump;
  const maxStep = isEtf ? 0.012 : Math.min(0.038, Math.max(0.015, baseVol * 1.35));
  const clampedLogRet = Math.max(-maxStep, Math.min(maxStep, rawLogRet));

  const floorPrice = fairValue && fairValue > 0 ? Math.max(0.01, fairValue * 0.22) : 0.00001;
  const rawNext = Math.max(floorPrice, price * Math.exp(clampedLogRet));
  const nextPrice = roundPrice(rawNext);
  const actualShockPct = (nextPrice - price) / Math.max(0.00001, price);

  const nextVol = Math.max(
    baseVol * 0.65,
    Math.min(
      baseVol * 1.65,
      Math.sqrt(0.82 * volatility * volatility + 0.14 * baseVol * baseVol + 0.04 * actualShockPct * actualShockPct)
    )
  );

  return {
    nextPrice,
    nextVol,
    nextRegime,
    shockPct: actualShockPct,
  };
}

/**
 * Executes a real market-impact BUY order on the open stock exchange.
 * Uses Almgren-Chriss temporary vs permanent price impact + real bid-ask spread + 0.15% brokerage commission.
 * Strictly no-arbitrage: avgFillPrice >= post-trade mid-price, so instant Buy->Sell round-trips ALWAYS lose spread + fees.
 */
export function executeMarketImpactBuy(
  stock: StockAsset,
  budgetUsd: number,
  rng: () => number = Math.random
): {
  updatedStock: StockAsset;
  sharesBought: number;
  actualCostUsd: number;
  feeUsd: number;
  avgFillPrice: number;
  priceImpactPct: number;
  reachedMonopoly: boolean;
  reachedCeo: boolean;
} {
  const totalShares = Math.max(1, stock.totalShares ?? 100000);
  const remainingFloat = Math.max(0, stock.publicFloat ?? totalShares - stock.sharesOwned);
  if (budgetUsd <= 0 || remainingFloat <= 0.0001 || stock.price <= 0) {
    return {
      updatedStock: stock,
      sharesBought: 0,
      actualCostUsd: 0,
      feeUsd: 0,
      avgFillPrice: stock.price,
      priceImpactPct: 0,
      reachedMonopoly: stock.sharesOwned >= totalShares * 0.999,
      reachedCeo: stock.sharesOwned >= totalShares * 0.51,
    };
  }

  const profile = getAssetMarketProfile(stock.symbol);
  const halfSpread = (profile.spreadBps / 10000) * 0.5;
  const netBudgetUsd = budgetUsd / (1 + STOCK_BROKERAGE_FEE_RATE);

  const prevOwnedPct = stock.sharesOwned / totalShares;
  const rawShares = netBudgetUsd / stock.price;
  const sharesToBuy = Math.min(remainingFloat, rawShares);

  // Real orderbook liquidity (instant 5-min depth ~4% of ADV) + float squeeze for massive whale sweeps
  const activeBookLiquidity = Math.max(50_000, profile.advUsd * 0.04);
  const bookRatio = (sharesToBuy * stock.price) / activeBookLiquidity;
  const floatFractionAbsorbed = sharesToBuy / Math.max(1, remainingFloat);
  const totalFractionBought = sharesToBuy / totalShares;
  const scarcityMultiplier =
    remainingFloat / totalShares < 0.25 ? 1.85 : remainingFloat / totalShares < 0.5 ? 1.35 : 1.0;

  const dailySigma = Math.max(0.012, stock.volatility * Math.sqrt(8));
  const bookImpact = 0.62 * dailySigma * Math.sqrt(Math.max(0, bookRatio));
  const floatImpact =
    (Math.pow(floatFractionAbsorbed, 0.85) * 0.16 + totalFractionBought * 0.38) * scarcityMultiplier;
  const totalImpact = Math.min(0.48, Math.max(0, bookImpact + floatImpact));

  // Almgren-Chriss split: execution walks up the ask ladder (0.65x totalImpact + halfSpread),
  // while market makers replenish so permanent resting price shift is strictly smaller (0.35x totalImpact).
  const fillSlipDec = halfSpread + totalImpact * 0.65;
  const permImpactDec = totalImpact * 0.35;

  const avgFillPrice = roundPrice(stock.price * (1 + fillSlipDec));
  const affordableShares = Math.min(remainingFloat, netBudgetUsd / Math.max(0.00001, avgFillPrice));
  const grossCost = affordableShares * avgFillPrice;
  const feeUsd = Math.round(grossCost * STOCK_BROKERAGE_FEE_RATE * 100) / 100;
  const actualCostUsd = Math.min(budgetUsd, Math.round((grossCost + feeUsd) * 100) / 100);

  const nextSharesOwned = Number(Math.min(totalShares, stock.sharesOwned + affordableShares).toFixed(4));
  const nextPublicFloat = Number(Math.max(0, totalShares - nextSharesOwned).toFixed(4));
  const isCornered = nextPublicFloat <= Math.max(0.5, totalShares * 0.001);

  const nextMarketPrice = roundPrice(stock.price * (1 + permImpactDec));
  const nextAvgCost =
    nextSharesOwned > 0
      ? Number(((stock.sharesOwned * stock.avgCost + actualCostUsd) / nextSharesOwned).toFixed(3))
      : avgFillPrice;

  const nextOwnedPct = nextSharesOwned / totalShares;
  const nextPentUp = isCornered
    ? Math.min(100, (stock.pentUpDemand ?? 15) + 18)
    : Math.min(100, (stock.pentUpDemand ?? 0) + floatFractionAbsorbed * 22);

  const updatedStock: StockAsset = {
    ...stock,
    price: nextMarketPrice,
    sharesOwned: isCornered ? totalShares : nextSharesOwned,
    publicFloat: isCornered ? 0 : nextPublicFloat,
    avgCost: nextAvgCost,
    pentUpDemand: Number(nextPentUp.toFixed(1)),
    history: [...stock.history, nextMarketPrice].slice(-120),
    ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextMarketPrice, stock.volatility, rng, 1.8),
  };

  return {
    updatedStock,
    sharesBought: isCornered ? totalShares - stock.sharesOwned : affordableShares,
    actualCostUsd,
    feeUsd,
    avgFillPrice,
    priceImpactPct: Number((permImpactDec * 100).toFixed(2)),
    reachedMonopoly: prevOwnedPct < 0.999 && isCornered,
    reachedCeo: prevOwnedPct < 0.51 && nextOwnedPct >= 0.51,
  };
}

/**
 * Executes a real market-impact SELL order on the open stock exchange.
 * - Enforces OTC private-placement lock-up periods (lockedShares cannot be dumped early).
 * - Charges real bid-ask half-spread + 0.15% brokerage commission + 0.10% sell levy.
 * - Scarcity drip-sell (when >= 92% owned) is capped by valuation gravity (<= 1.65x fairValue)
 *   and limited to once per trading day to prevent infinite-pump exploits.
 */
export function executeMarketImpactSell(
  stock: StockAsset,
  sharesToSellRaw: number,
  rng: () => number = Math.random,
  currentDay = 1
): {
  updatedStock: StockAsset;
  sharesSold: number;
  proceedsUsd: number;
  feeUsd: number;
  avgFillPrice: number;
  priceChangePct: number;
  triggeredScarcitySpike: boolean;
  lockedBlocked: boolean;
  lockupUntilDay?: number;
} {
  const totalShares = Math.max(1, stock.totalShares ?? 100000);
  const lockActive = (stock.lockedShares ?? 0) > 0 && currentDay < (stock.lockupUntilDay ?? 0);
  const activeLockedShares = lockActive ? Math.min(stock.sharesOwned, stock.lockedShares ?? 0) : 0;
  const sellableShares = Math.max(0, stock.sharesOwned - activeLockedShares);

  if (sellableShares <= 0.0001 && stock.sharesOwned > 0 && lockActive) {
    return {
      updatedStock: stock,
      sharesSold: 0,
      proceedsUsd: 0,
      feeUsd: 0,
      avgFillPrice: stock.price,
      priceChangePct: 0,
      triggeredScarcitySpike: false,
      lockedBlocked: true,
      lockupUntilDay: stock.lockupUntilDay,
    };
  }

  const sharesToSell = Math.min(sellableShares, Math.max(0, sharesToSellRaw));
  if (sharesToSell <= 0 || stock.price <= 0) {
    return {
      updatedStock: stock,
      sharesSold: 0,
      proceedsUsd: 0,
      feeUsd: 0,
      avgFillPrice: stock.price,
      priceChangePct: 0,
      triggeredScarcitySpike: false,
      lockedBlocked: false,
    };
  }

  const profile = getAssetMarketProfile(stock.symbol);
  const halfSpread = (profile.spreadBps / 10000) * 0.5;
  const ownedFracBefore = stock.sharesOwned / totalShares;
  const sellFracOfCompany = sharesToSell / totalShares;
  const pentUp = stock.pentUpDemand ?? 0;
  const fairValue = Math.max(0.01, stock.fairValue ?? stock.price);
  const valRatio = stock.price / fairValue;

  // Valuation-capped, once-per-day scarcity discovery (no infinite 1-share pump glitch!)
  const isCorneredWhale = ownedFracBefore >= 0.92;
  const isTinyDrip = sharesToSell <= 5 || sellFracOfCompany <= 0.005;
  const dripCooldownReady = currentDay > (stock.lastDripSellDay ?? 0);
  const belowValuationCap = valRatio < 1.65;
  const triggeredScarcitySpike =
    isCorneredWhale && isTinyDrip && pentUp >= 30 && dripCooldownReady && belowValuationCap;

  let priceChangeFrac = 0;
  let nextPentUp = pentUp;
  let avgFillPrice = stock.price;
  let nextLastDripDay = stock.lastDripSellDay;

  if (triggeredScarcitySpike) {
    // Smoothly decays to 0 as price approaches 1.65x fundamental fairValue
    const valHeadroom = Math.max(0.1, (1.65 - valRatio) / 0.65);
    const spike = Math.min(0.025, (0.006 + (pentUp / 100) * 0.018) * Math.min(1, valHeadroom));
    priceChangeFrac = spike;
    avgFillPrice = roundPrice(stock.price * (1 + spike * 0.6 - halfSpread));
    nextPentUp = Math.max(0, pentUp - 30);
    nextLastDripDay = currentDay;
  } else {
    const activeBookLiquidity = Math.max(50_000, profile.advUsd * 0.04);
    const bookRatio = (sharesToSell * stock.price) / activeBookLiquidity;
    const dailySigma = Math.max(0.012, stock.volatility * Math.sqrt(8));
    const bookImpact = 0.62 * dailySigma * Math.sqrt(Math.max(0, bookRatio));
    const floatDump = Math.pow(sellFracOfCompany, 0.78) * 0.52 + (sellFracOfCompany > 0.1 ? 0.06 : 0);
    const totalSellImpact = Math.min(0.48, Math.max(0, bookImpact + floatDump));

    priceChangeFrac = -(totalSellImpact * 0.42);
    avgFillPrice = roundPrice(Math.max(0.00001, stock.price * (1 - halfSpread - totalSellImpact * 0.65)));
    nextPentUp = Math.max(0, pentUp - sellFracOfCompany * 260);
  }

  const fairFloor = Math.max(0.01, fairValue * 0.25);
  const nextMarketPrice = roundPrice(Math.max(fairFloor, stock.price * (1 + priceChangeFrac)));
  const grossProceeds = sharesToSell * avgFillPrice;
  const feeRate = STOCK_BROKERAGE_FEE_RATE + STOCK_SELL_LEVY_RATE;
  const feeUsd = Math.round(grossProceeds * feeRate * 100) / 100;
  const proceedsUsd = Math.max(0, Math.round((grossProceeds - feeUsd) * 100) / 100);

  const nextSharesOwned = Number(Math.max(0, stock.sharesOwned - sharesToSell).toFixed(4));
  const cleanedOwned = nextSharesOwned < 0.001 ? 0 : nextSharesOwned;
  const nextPublicFloat = Number(Math.min(totalShares, totalShares - cleanedOwned).toFixed(4));

  const updatedStock: StockAsset = {
    ...stock,
    price: nextMarketPrice,
    sharesOwned: cleanedOwned,
    publicFloat: nextPublicFloat,
    lockedShares: lockActive ? Math.min(cleanedOwned, activeLockedShares) : 0,
    lockupUntilDay: lockActive ? stock.lockupUntilDay : undefined,
    lastDripSellDay: nextLastDripDay,
    pentUpDemand: Number(nextPentUp.toFixed(1)),
    history: [...stock.history, nextMarketPrice].slice(-120),
    ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextMarketPrice, stock.volatility, rng, 1.7),
  };

  return {
    updatedStock,
    sharesSold: sharesToSell,
    proceedsUsd,
    feeUsd,
    avgFillPrice,
    priceChangePct: Number((priceChangeFrac * 100).toFixed(2)),
    triggeredScarcitySpike,
    lockedBlocked: false,
  };
}

/**
 * Realistic 0DTE option pricing (per share):
 */
export function price0DteOption(
  spot: number,
  strike: number,
  optionType: 'call' | 'put',
  hoursLeft: number,
  hourlyVol: number
): number {
  const intrinsic =
    optionType === 'call' ? Math.max(0, spot - strike) : Math.max(0, strike - spot);

  if (hoursLeft <= 0.02) {
    return Number(intrinsic.toFixed(2));
  }

  const timeFrac = Math.max(0.01, hoursLeft / 12);
  const sigma = Math.max(0.008, hourlyVol * Math.sqrt(hoursLeft) * 1.45);
  const moneyness = Math.abs(spot - strike) / Math.max(1, spot);

  const gammaBell = Math.exp(-(moneyness * moneyness) / (2 * sigma * sigma + 0.00015));
  const extrinsic = spot * sigma * 0.42 * gammaBell * Math.pow(timeFrac, 0.35);

  return Number(Math.max(0.05, intrinsic + extrinsic).toFixed(2));
}

export function calculatePerpLiquidationPrice(
  entryPrice: number,
  leverage: number,
  side: 'long' | 'short',
  mmr: number = MAINTENANCE_MARGIN_RATE
): number {
  const clampedLev = Math.max(1, Math.min(1000, leverage));
  const effMmr = clampedLev > 125 ? Math.min(mmr, 0.25 / clampedLev) : mmr;
  const dist = Math.max(0.0007, 1 / clampedLev - effMmr);
  const raw = side === 'long' ? entryPrice * (1 - dist) : entryPrice * (1 + dist);
  return raw >= 10 ? Number(Math.max(0.01, raw).toFixed(2)) : Number(Math.max(0.00001, raw).toFixed(5));
}

export function calculatePerpUnrealizedPnl(pos: PerpPosition, markPrice: number): number {
  const pctChange =
    pos.side === 'long'
      ? (markPrice - pos.entryPrice) / pos.entryPrice
      : (pos.entryPrice - markPrice) / pos.entryPrice;
  return pos.sizeUsd * pctChange;
}

export function isPerpLiquidated(pos: PerpPosition, markPrice: number): boolean {
  if (pos.side === 'long') {
    return markPrice <= pos.liqPrice;
  }
  return markPrice >= pos.liqPrice;
}

export function tickStocksAndOptions(
  stocks: StockAsset[],
  options: OptionPosition[],
  day: number,
  hour: number,
  rng: () => number = Math.random
): {
  stocks: StockAsset[];
  options: OptionPosition[];
  expiredPayout: number;
  headline: string | null;
} {
  let headline: string | null = null;
  const nextStocks = stocks.map((s) => {
    const totalShares = Math.max(1, s.totalShares ?? 100000);
    const ownedFrac = s.sharesOwned / totalShares;
    const isCorneredMonopoly = ownedFrac >= 0.98 || s.privatized;
    const fairValue = s.fairValue && s.fairValue > 0 ? s.fairValue : s.price;

    // Reset prevClose cleanly on each new trading day!
    const isNewDay = day > (s.lastCloseDay ?? 0);
    const nextPrevClose = isNewDay ? s.price : s.prevClose;

    // Gentle organic fundamental earnings growth & real retained earnings accrual on new trading days
    const nextFairValue = isNewDay
      ? roundPrice(fairValue * (1 + (s.rdLevel ?? 1) * 0.0005 + (rng() - 0.48) * 0.004))
      : fairValue;
    const lockExpired = (s.lockedShares ?? 0) > 0 && day >= (s.lockupUntilDay ?? 0);
    const nextLockedShares = lockExpired ? 0 : s.lockedShares;
    const nextLockupUntilDay = lockExpired ? undefined : s.lockupUntilDay;

    const companyFairCap = nextFairValue * totalShares;
    const maxRetainedCap = Math.round(companyFairCap * 0.025);
    const dailyOrganicProfit = isNewDay
      ? Math.round(companyFairCap * 0.00018 * (1 + ((s.rdLevel ?? 1) - 1) * 0.07))
      : 0;
    const nextQuarterlyProfit = isNewDay
      ? Math.min(maxRetainedCap, Math.max(0, (s.quarterlyProfitUsd ?? 0) + dailyOrganicProfit))
      : s.quarterlyProfitUsd;

    if (isCorneredMonopoly) {
      // MONOPOLY PHYSICS: Float is 0% — external sellers cannot crash the price,
      // but valuation gravity still anchors extreme bubbles (>1.45x fairValue) back toward fundamentals on new days.
      const bubbleDrag =
        isNewDay && s.price > nextFairValue * 1.45 ? -(s.price - nextFairValue * 1.45) * 0.035 : 0;
      const gentleFloorDrift = Math.max(0, (nextFairValue - s.price) * 0.004);
      const lockedPrice = roundPrice(Math.max(nextFairValue * 0.5, s.price + gentleFloorDrift + bubbleDrag));
      // Pent-up demand only builds on genuine new trading days (never every 1-second intraday animation tick)
      const nextPentUp = isNewDay
        ? Number(Math.min(100, (s.pentUpDemand ?? 10) + 6.5 + (s.marketingLevel ?? 1) * 1.0).toFixed(1))
        : (s.pentUpDemand ?? 10);
      const nextHist = [...s.history, lockedPrice].slice(-120);
      const nextOhlc = appendOhlcCandle(s.ohlc, s.price, lockedPrice, 0.001, rng, 0.25);
      return {
        ...s,
        price: lockedPrice,
        prevClose: nextPrevClose,
        lastCloseDay: day,
        fairValue: nextFairValue,
        quarterlyProfitUsd: nextQuarterlyProfit,
        lockedShares: nextLockedShares,
        lockupUntilDay: nextLockupUntilDay,
        pentUpDemand: nextPentUp,
        history: nextHist,
        ohlc: nextOhlc,
      };
    }

    const step = stepMarketPrice(
      s.price,
      s.volatility,
      s.baseVol,
      s.regime,
      s.sector === 'etf',
      rng,
      nextFairValue
    );

    // Daily circuit breaker (+/- 15% blue-chips, +/- 25% volatile) relative to prevClose
    const maxDailySwing = s.sector === 'volatile' ? 0.25 : 0.15;
    const minDayPrice = roundPrice(Math.max(nextFairValue * 0.22, nextPrevClose * (1 - maxDailySwing)));
    const maxDayPrice = roundPrice(nextPrevClose * (1 + maxDailySwing));
    const boundedPrice = Math.max(minDayPrice, Math.min(maxDayPrice, step.nextPrice));

    if (Math.abs(step.shockPct) > 0.032 && !headline) {
      headline =
        step.shockPct > 0
          ? `หุ้น ${s.symbol} ปรับขึ้น +${(step.shockPct * 100).toFixed(1)}% หลังแรงซื้อสถาบันเข้าสะสม`
          : `หุ้น ${s.symbol} ย่อตัว ${(step.shockPct * 100).toFixed(1)}% จากแรงขายทำกำไรระยะสั้น`;
    }

    const nextHist = [...s.history, boundedPrice].slice(-120);
    const nextOhlc = appendOhlcCandle(s.ohlc, s.price, boundedPrice, step.nextVol, rng);
    const nextPentUp = isNewDay
      ? ownedFrac >= 0.6
        ? Number(Math.min(100, (s.pentUpDemand ?? 0) + ownedFrac * 4.5).toFixed(1))
        : Math.max(0, Number(((s.pentUpDemand ?? 0) * 0.92).toFixed(1)))
      : (s.pentUpDemand ?? 0);

    return {
      ...s,
      price: boundedPrice,
      prevClose: nextPrevClose,
      lastCloseDay: day,
      fairValue: nextFairValue,
      quarterlyProfitUsd: nextQuarterlyProfit,
      lockedShares: nextLockedShares,
      lockupUntilDay: nextLockupUntilDay,
      pentUpDemand: nextPentUp,
      volatility: step.nextVol,
      regime: step.nextRegime,
      history: nextHist,
      ohlc: nextOhlc,
    };
  });

  const hoursLeft = Math.max(0, 22 - hour);
  let expiredPayout = 0;
  const activeOptions: OptionPosition[] = [];

  for (const opt of options) {
    const underlying = nextStocks.find((s) => s.symbol === opt.symbol);
    if (!underlying) continue;
    const isExpired = day > opt.expiryDay || (day === opt.expiryDay && hour >= 22);
    if (isExpired) {
      const intrinsic =
        opt.optionType === 'call'
          ? Math.max(0, underlying.price - opt.strike)
          : Math.max(0, opt.strike - underlying.price);
      expiredPayout += intrinsic * opt.contracts * OPTION_CONTRACT_MULTIPLIER;
    } else {
      const newPrem = price0DteOption(
        underlying.price,
        opt.strike,
        opt.optionType,
        hoursLeft,
        underlying.volatility
      );
      activeOptions.push({ ...opt, currentPremium: newPrem });
    }
  }

  return { stocks: nextStocks, options: activeOptions, expiredPayout, headline };
}

export function tickCryptosAndPerps(
  cryptos: CryptoAsset[],
  perps: PerpPosition[],
  applyFunding: boolean,
  rng: () => number = Math.random
): {
  cryptos: CryptoAsset[];
  perps: PerpPosition[];
  liquidatedNotes: string[];
  fundingFeeTotal: number;
  rugNote: string | null;
} {
  let rugNote: string | null = null;

  const nextCryptos = cryptos.map((c) => {
    if (c.rugged) {
      const tiny = Number(Math.max(0.00001, c.price * (0.98 + rng() * 0.04)).toFixed(6));
      return {
        ...c,
        prevPrice: c.price,
        price: tiny,
        history: [...c.history, tiny].slice(-40),
        ohlc: appendOhlcCandle(c.ohlc, c.price, tiny, 0.03, rng),
      };
    }

    if (c.isMeme && rng() < c.rugRiskPerTick) {
      const crashPrice = Number(Math.max(0.00001, c.price * 0.05).toFixed(6));
      rugNote = `RUGPULL! ทีมพัฒนา ${c.symbol} เทขายสภาพคล่องหมดเกลี้ยง ราคาดิ่ง -95% ในพริบตา!`;
      return {
        ...c,
        prevPrice: c.price,
        price: crashPrice,
        rugged: true,
        volatility: 0.03,
        history: [...c.history, crashPrice].slice(-40),
        ohlc: appendOhlcCandle(c.ohlc, c.price, crashPrice, 0.15, rng),
      };
    }

    if (c.isMeme && rng() < 0.045) {
      const pump = 1.25 + rng() * 0.65;
      const pumped = Number((c.price * pump).toFixed(5));
      return {
        ...c,
        prevPrice: c.price,
        price: pumped,
        volatility: Math.min(0.28, c.volatility * 1.25),
        history: [...c.history, pumped].slice(-40),
        ohlc: appendOhlcCandle(c.ohlc, c.price, pumped, 0.18, rng),
      };
    }

    const step = stepMarketPrice(c.price, c.volatility, c.baseVol, c.regime, false, rng);
    return {
      ...c,
      prevPrice: c.price,
      price: step.nextPrice,
      volatility: step.nextVol,
      regime: step.nextRegime,
      history: [...c.history, step.nextPrice].slice(-40),
      ohlc: appendOhlcCandle(c.ohlc, c.price, step.nextPrice, step.nextVol, rng),
    };
  });

  const survivingPerps: PerpPosition[] = [];
  const liquidatedNotes: string[] = [];
  let fundingFeeTotal = 0;

  for (const pos of perps) {
    const asset = nextCryptos.find((c) => c.symbol === pos.symbol);
    if (!asset) continue;

    if (isPerpLiquidated(pos, asset.price)) {
      liquidatedNotes.push(
        `ล้างพอร์ต! ${pos.symbol} ${pos.side.toUpperCase()} ${pos.leverage}x แตะราคาบังคับปิด $${asset.price.toLocaleString('en-US')} (เสียมาร์จิ้น $${Math.round(pos.margin).toLocaleString('en-US')})`
      );
      continue;
    }

    let nextFundingPaid = pos.fundingPaid;
    if (applyFunding) {
      const fee = Math.round(pos.sizeUsd * 0.0003 * 100) / 100;
      fundingFeeTotal += fee;
      nextFundingPaid += fee;
    }

    survivingPerps.push({
      ...pos,
      fundingPaid: nextFundingPaid,
    });
  }

  return {
    cryptos: nextCryptos,
    perps: survivingPerps,
    liquidatedNotes,
    fundingFeeTotal,
    rugNote,
  };
}
