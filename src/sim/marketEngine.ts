import {
  CryptoAsset,
  MarketRegime,
  OhlcCandle,
  OptionPosition,
  PerpPosition,
  StockAsset,
} from './types';

export const MAINTENANCE_MARGIN_RATE = 0.004; // 0.4% realistic crypto perp MMR
export const OPTION_CONTRACT_MULTIPLIER = 10; // scaled so retail bankroll can trade 0DTE cleanly

/** Box-Muller normal sample with optional custom RNG for deterministic tests */
export function gaussianRandom(rng: () => number = Math.random): number {
  let u = 0;
  let v = 0;
  while (u <= 1e-7) u = rng();
  while (v <= 1e-7) v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function roundPrice(p: number): number {
  return p >= 10 ? Number(p.toFixed(2)) : Number(p.toFixed(5));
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

function appendOhlcCandle(
  existing: OhlcCandle[] | undefined,
  open: number,
  close: number,
  vol: number,
  rng: () => number
): OhlcCandle[] {
  const wickScale = Math.min(0.018, vol * 0.42);
  const wickUp = Math.max(open, close) * (1 + rng() * wickScale);
  const wickDn = Math.max(0.00001, Math.min(open, close) * (1 - rng() * wickScale));
  const volume = Math.round((800 + rng() * 3400) * (1 + Math.abs(close - open) / Math.max(0.0001, open) * 18));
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
    const delta = (rnd() - 0.49) * vol * 2.2;
    rawCloses.unshift(Math.max(0.00001, prev / (1 + delta)));
  }
  const ohlc: OhlcCandle[] = [];
  for (let i = 0; i < rawCloses.length; i++) {
    const o = i === 0 ? rawCloses[0] * (1 + (rnd() - 0.5) * vol) : rawCloses[i - 1];
    const c = rawCloses[i];
    const wickUp = Math.max(o, c) * (1 + rnd() * vol * 0.9);
    const wickDn = Math.min(o, c) * Math.max(0.5, 1 - rnd() * vol * 0.9);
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

function makeStock(
  symbol: string,
  nameTh: string,
  sector: StockAsset['sector'],
  price: number,
  vol: number,
  regime: MarketRegime,
  divYield: number,
  seed: number,
  sharesOwned = 0,
  avgCost = 0
): StockAsset {
  const { history, ohlc } = buildSeededOhlc(price, vol, seed, 24);
  return {
    symbol,
    nameTh,
    sector,
    price,
    prevClose: history[Math.max(0, history.length - 2)] ?? price,
    history,
    ohlc,
    volatility: vol,
    baseVol: vol,
    regime,
    dividendYieldAnnual: divYield,
    sharesOwned,
    avgCost,
    shortShares: 0,
    shortAvgCost: 0,
  };
}

export function createInitialStocks(): StockAsset[] {
  return [
    // ETFs, Dividend & Gold (4)
    makeStock('VOOX', 'กองทุนดัชนี S&P 500 ETF', 'etf', 512, 0.0045, 'bull', 0.048, 101, 70, 485),
    makeStock('QQQX', 'กองทุนหุ้นเทคโนโลยี Nasdaq 100', 'etf', 468, 0.0068, 'bull', 0.018, 102),
    makeStock('GLDX', 'กองทุนทองคำแท่งโลก (Gold Spot)', 'gold', 248, 0.0052, 'bull', 0.0, 103),
    makeStock('DIVTH', 'กองทุนหุ้นปันผลสูง Blue-Chip', 'dividend', 120, 0.004, 'sideways', 0.085, 104),

    // US Big Tech & AI (10)
    makeStock('NVDAX', 'NVIDIA AI Semiconductor', 'tech', 142, 0.018, 'bull', 0.004, 201),
    makeStock('AAPLX', 'Apple Ecosystem & Devices', 'tech', 228, 0.009, 'bull', 0.012, 202),
    makeStock('MSFTX', 'Microsoft Cloud & Copilot AI', 'tech', 425, 0.0085, 'bull', 0.014, 203),
    makeStock('TSLAX', 'Tesla EV, FSD & Robotics', 'tech', 265, 0.024, 'volatile', 0, 204),
    makeStock('METAX', 'Meta Platforms & VR AI', 'tech', 585, 0.014, 'bull', 0.005, 205),
    makeStock('AMZNX', 'Amazon AWS & Global Commerce', 'tech', 206, 0.011, 'bull', 0, 206),
    makeStock('GOOGX', 'Alphabet Search & DeepMind', 'tech', 178, 0.010, 'sideways', 0.006, 207),
    makeStock('AMDX', 'AMD Data Center GPUs', 'tech', 154, 0.021, 'volatile', 0, 208),
    makeStock('PLTRX', 'Palantir Defense & AI Software', 'tech', 68, 0.026, 'bull', 0, 209),
    makeStock('NFLXX', 'Netflix Global Streaming', 'tech', 845, 0.015, 'bull', 0, 210),

    // High-Beta / Meme / Crypto Proxies (5)
    makeStock('COINX', 'Coinbase Crypto Exchange', 'volatile', 292, 0.034, 'volatile', 0, 301),
    makeStock('MSTRX', 'MicroStrategy Bitcoin Proxy', 'volatile', 368, 0.042, 'volatile', 0, 302),
    makeStock('GMEX', 'GameStop Meme Short-Squeeze', 'volatile', 29.5, 0.055, 'volatile', 0, 303),
    makeStock('AMCX', 'AMC Entertainment Meme Stock', 'volatile', 4.85, 0.052, 'bear', 0, 304),
    makeStock('BIOX', 'ApexGene BioTech (เสี่ยงสูง)', 'volatile', 28, 0.042, 'volatile', 0, 305),

    // Thai SET Blue-Chips (5)
    makeStock('PTT', 'ปตท. พลังงานแห่งชาติ (SET)', 'thai', 34.5, 0.007, 'sideways', 0.062, 401),
    makeStock('AOT', 'ท่าอากาศยานไทย ท่องเที่ยว (SET)', 'thai', 61.25, 0.0095, 'bull', 0.024, 402),
    makeStock('DELTA', 'เดลต้า อีเลคโทรนิคส์ ชิปไทย (SET)', 'thai', 148, 0.023, 'volatile', 0.008, 403),
    makeStock('KBANK', 'ธนาคารกสิกรไทย (SET)', 'thai', 152.5, 0.008, 'sideways', 0.054, 404),
    makeStock('CPALL', 'ซีพี ออลล์ 7-Eleven ไทย (SET)', 'thai', 64.0, 0.0085, 'sideways', 0.032, 405),
  ];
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
  // Higher regime transition probability (16%) so trends abruptly flip like real orderbooks
  if (rng() > 0.16) return current;
  const regimes: MarketRegime[] = ['bull', 'bear', 'sideways', 'volatile'];
  const filtered = regimes.filter((r) => r !== current);
  return filtered[Math.floor(rng() * filtered.length)] ?? 'volatile';
}

function regimeDrift(regime: MarketRegime, isEtf: boolean): number {
  if (isEtf) {
    if (regime === 'bull') return 0.00055;
    if (regime === 'sideways') return 0.0001;
    if (regime === 'bear') return -0.00065;
    return -0.00015;
  }
  switch (regime) {
    case 'bull':
      return 0.00085;
    case 'bear':
      return -0.00095;
    case 'sideways':
      return 0.0;
    case 'volatile':
      return -0.00025;
  }
}

/**
 * Realistic Unpredictable Market Step:
 * Combines GARCH(1,1) clustered volatility, hidden regime flips, fat-tail Student-t jumps,
 * sudden stop-hunt fakeout reversals, and asymmetric crash risk so players cannot trivially predict ticks.
 */
export function stepMarketPrice(
  price: number,
  volatility: number,
  baseVol: number,
  regime: MarketRegime,
  isEtf: boolean,
  rng: () => number = Math.random
): { nextPrice: number; nextVol: number; nextRegime: MarketRegime; shockPct: number } {
  // Realistic calm tick movement: eliminates absurd vertical spikes while keeping authentic trend shifts
  const nextRegime = maybeSwitchRegime(regime, rng);
  const drift = regimeDrift(nextRegime, isEtf) * 0.45;
  const z1 = gaussianRandom(rng);
  const microNoise = (rng() - 0.5) * baseVol * 0.35;

  // Rare modest news catalyst (~2.5% chance, max ~1.8x baseVol instead of 5.8x vertical rockets)
  let jump = 0;
  const jumpRoll = rng();
  if (jumpRoll < 0.025) {
    const isDip = rng() < 0.52;
    const magnitude = baseVol * (0.85 + rng() * 0.95);
    jump = isDip ? -magnitude : magnitude * 0.9;
  }

  const rawRet = drift + volatility * 0.38 * z1 + microNoise + jump;
  const maxStep = isEtf ? 0.015 : Math.min(0.045, Math.max(0.018, baseVol * 1.45));
  const clampedRet = Math.max(-maxStep, Math.min(maxStep, rawRet));
  const nextPrice = Math.max(0.00001, price * (1 + clampedRet));

  // Calm GARCH(1,1) volatility clustering
  const nextVol = Math.max(
    baseVol * 0.65,
    Math.min(
      baseVol * 1.85,
      Math.sqrt(0.78 * volatility * volatility + 0.16 * baseVol * baseVol + 0.06 * clampedRet * clampedRet)
    )
  );

  return {
    nextPrice: nextPrice >= 10 ? Number(nextPrice.toFixed(2)) : Number(nextPrice.toFixed(5)),
    nextVol,
    nextRegime,
    shockPct: clampedRet,
  };
}

/**
 * Realistic 0DTE option pricing (per share):
 * Combines intrinsic value + non-linear Theta time decay approaching market close (22:00)
 * + sharp Gamma convexity near the strike.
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

  // ATM options carry maximum extrinsic/gamma value; decays steeply as sqrt(time) -> 0
  const gammaBell = Math.exp(-(moneyness * moneyness) / (2 * sigma * sigma + 0.00015));
  const extrinsic = spot * sigma * 0.42 * gammaBell * Math.pow(timeFrac, 0.35);

  return Number(Math.max(0.05, intrinsic + extrinsic).toFixed(2));
}

/**
 * Exact crypto Perpetual Futures liquidation price with Maintenance Margin Rate.
 * Higher leverage brings liquidation dramatically closer to entry.
 */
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
    const step = stepMarketPrice(s.price, s.volatility, s.baseVol, s.regime, s.sector === 'etf', rng);
    if (Math.abs(step.shockPct) > 0.065 && !headline) {
      headline =
        step.shockPct > 0
          ? `หุ้น ${s.symbol} พุ่งแรง +${(step.shockPct * 100).toFixed(1)}% หลังแรงซื้อสถาบันเข้าไล่ราคา`
          : `หุ้น ${s.symbol} ดิ่งแรง ${(step.shockPct * 100).toFixed(1)}% จากแรงเทขายทำกำไรฉับพลัน`;
    }
    const nextHist = [...s.history, step.nextPrice].slice(-120);
    const nextOhlc = appendOhlcCandle(s.ohlc, s.price, step.nextPrice, step.nextVol, rng);
    return {
      ...s,
      price: step.nextPrice,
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
      // Dead rugged memecoin barely twitches near zero
      const tiny = Number(Math.max(0.00001, c.price * (0.98 + rng() * 0.04)).toFixed(6));
      return {
        ...c,
        prevPrice: c.price,
        price: tiny,
        history: [...c.history, tiny].slice(-40),
        ohlc: appendOhlcCandle(c.ohlc, c.price, tiny, 0.03, rng),
      };
    }

    // Memecoin Rugpull hazard!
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

    // Memecoin violent pump chance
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
      // 0.03% of notional every 8 hours drains high-leverage gamblers over time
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
