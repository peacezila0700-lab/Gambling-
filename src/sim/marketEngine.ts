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
  sharesOwned?: number;
  avgCost?: number;
  footballState?: FootballClubState;
}

function makeStock(spec: MakeStockSpec): StockAsset {
  const { history, ohlc } = buildSeededOhlc(spec.price, spec.vol, spec.seed, 24);
  const owned = spec.sharesOwned ?? 0;
  const marketCapUsd = spec.price * spec.totalShares;
  const quarterlyProfitUsd = Math.round(marketCapUsd * (spec.sector === 'football' ? 0.014 : 0.018));
  return {
    symbol: spec.symbol,
    nameTh: spec.nameTh,
    sector: spec.sector,
    price: spec.price,
    prevClose: history[Math.max(0, history.length - 2)] ?? spec.price,
    fairValue: spec.price,
    currency: spec.currency ?? 'USD',
    totalShares: spec.totalShares,
    publicFloat: Math.max(0, spec.totalShares - owned),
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
 * Complete 35-stock catalog with realistic prices (USD & accurate THB-converted SET stocks),
 * calibrated total shares across Tier 1..4 so players can scale from SMEs & Thai football clubs
 * up to global mega-caps, automakers, real estate developers, and European football giants.
 */
export function createInitialStocks(): StockAsset[] {
  return [
    // --- ETFs, Dividend & Gold (4) ---
    makeStock({ symbol: 'VOOX', nameTh: 'กองทุนดัชนี S&P 500 ETF', sector: 'etf', price: 545, vol: 0.0045, regime: 'bull', divYield: 0.048, seed: 101, totalShares: 500000, sharesOwned: 70, avgCost: 520 }),
    makeStock({ symbol: 'QQQX', nameTh: 'กองทุนหุ้นเทคโนโลยี Nasdaq 100', sector: 'etf', price: 492, vol: 0.0068, regime: 'bull', divYield: 0.018, seed: 102, totalShares: 400000 }),
    makeStock({ symbol: 'GLDX', nameTh: 'กองทุนทองคำแท่งโลก (Gold Spot)', sector: 'gold', price: 256, vol: 0.0052, regime: 'bull', divYield: 0.0, seed: 103, totalShares: 350000 }),
    makeStock({ symbol: 'DIVTH', nameTh: 'กองทุนหุ้นปันผลสูง Blue-Chip', sector: 'dividend', price: 124, vol: 0.004, regime: 'sideways', divYield: 0.085, seed: 104, totalShares: 200000 }),

    // --- US Big Tech & AI (10) ---
    makeStock({ symbol: 'NVDAX', nameTh: 'NVIDIA AI Semiconductor', sector: 'tech', price: 142, vol: 0.016, regime: 'bull', divYield: 0.004, seed: 201, totalShares: 1200000 }),
    makeStock({ symbol: 'AAPLX', nameTh: 'Apple Ecosystem & Devices', sector: 'tech', price: 228, vol: 0.009, regime: 'bull', divYield: 0.012, seed: 202, totalShares: 1500000 }),
    makeStock({ symbol: 'MSFTX', nameTh: 'Microsoft Cloud & Copilot AI', sector: 'tech', price: 425, vol: 0.0085, regime: 'bull', divYield: 0.014, seed: 203, totalShares: 1000000 }),
    makeStock({ symbol: 'METAX', nameTh: 'Meta Platforms & VR AI', sector: 'tech', price: 585, vol: 0.013, regime: 'bull', divYield: 0.005, seed: 205, totalShares: 650000 }),
    makeStock({ symbol: 'AMZNX', nameTh: 'Amazon AWS & Global Commerce', sector: 'tech', price: 206, vol: 0.011, regime: 'bull', divYield: 0, seed: 206, totalShares: 1100000 }),
    makeStock({ symbol: 'GOOGX', nameTh: 'Alphabet Search & DeepMind', sector: 'tech', price: 178, vol: 0.010, regime: 'sideways', divYield: 0.006, seed: 207, totalShares: 1200000 }),
    makeStock({ symbol: 'AMDX', nameTh: 'AMD Data Center GPUs', sector: 'tech', price: 154, vol: 0.018, regime: 'volatile', divYield: 0, seed: 208, totalShares: 420000 }),
    makeStock({ symbol: 'PLTRX', nameTh: 'Palantir Defense & AI Software', sector: 'tech', price: 68, vol: 0.022, regime: 'bull', divYield: 0, seed: 209, totalShares: 380000 }),
    makeStock({ symbol: 'NFLXX', nameTh: 'Netflix Global Streaming', sector: 'tech', price: 845, vol: 0.014, regime: 'bull', divYield: 0, seed: 210, totalShares: 220000 }),

    // --- Automakers (4: Tesla + Japanese, German & Italian Supercar Makers) ---
    makeStock({ symbol: 'TSLAX', nameTh: 'Tesla EV, FSD & Robotics', sector: 'auto', price: 265, vol: 0.020, regime: 'volatile', divYield: 0, seed: 204, totalShares: 700000 }),
    makeStock({ symbol: 'MODENX', nameTh: 'Modena Automobili (ซูเปอร์คาร์อิตาลี)', sector: 'auto', price: 96, vol: 0.014, regime: 'bull', divYield: 0.015, seed: 211, totalShares: 60000 }),
    makeStock({ symbol: 'TOYOX', nameTh: 'Toyo Global Motors (รถญี่ปุ่น/ไฮบริด)', sector: 'auto', price: 185, vol: 0.009, regime: 'sideways', divYield: 0.032, seed: 212, totalShares: 450000 }),
    makeStock({ symbol: 'BAVARX', nameTh: 'Bavaria Motorsport GmbH (สปอร์ตเยอรมัน)', sector: 'auto', price: 118, vol: 0.011, regime: 'bull', divYield: 0.028, seed: 213, totalShares: 260000 }),

    // --- Real Estate Developers (3: Homes, Condos, Luxury Villas) ---
    makeStock({ symbol: 'SIAMDEV', nameTh: 'สยามแลนด์ พร็อพเพอร์ตี้ (บ้านเดี่ยว/ทาวน์โฮม)', sector: 'realestate', price: 14.5, vol: 0.010, regime: 'sideways', divYield: 0.058, seed: 221, totalShares: 40000, currency: 'THB' }),
    makeStock({ symbol: 'CHAOX', nameTh: 'เจ้าพระยา ไฮไรส์ คอนโดมิเนียม (คอนโดหรู)', sector: 'realestate', price: 32.0, vol: 0.012, regime: 'bull', divYield: 0.045, seed: 222, totalShares: 85000, currency: 'THB' }),
    makeStock({ symbol: 'MIAMILUX', nameTh: 'MiamiBay Luxury Estates (พูลวิลล่า/คฤหาสน์)', sector: 'realestate', price: 74.0, vol: 0.014, regime: 'bull', divYield: 0.038, seed: 223, totalShares: 120000 }),

    // --- Football Clubs (5: Thai League -> Premier League -> La Liga Billionaire Toys) ---
    makeStock({
      symbol: 'SIAMFC',
      nameTh: 'สโมสรฟุตบอล สยาม ยูไนเต็ด FC (ไทยลีก)',
      sector: 'football',
      price: 18.0,
      vol: 0.014,
      regime: 'bull',
      divYield: 0.02,
      seed: 231,
      totalShares: 35000,
      currency: 'THB',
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
      symbol: 'BARCAX',
      nameTh: 'สโมสร บาร์เซโลน่า เอฟซี (ลาลีกา)',
      sector: 'football',
      price: 145.0,
      vol: 0.013,
      regime: 'bull',
      divYield: 0.008,
      seed: 234,
      totalShares: 500000,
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

    // --- High-Beta / Meme / Crypto Proxies / BioTech (5) ---
    makeStock({ symbol: 'COINX', nameTh: 'Coinbase Crypto Exchange', sector: 'volatile', price: 292, vol: 0.026, regime: 'volatile', divYield: 0, seed: 301, totalShares: 240000 }),
    makeStock({ symbol: 'MSTRX', nameTh: 'MicroStrategy Bitcoin Proxy', sector: 'volatile', price: 368, vol: 0.030, regime: 'volatile', divYield: 0, seed: 302, totalShares: 180000 }),
    makeStock({ symbol: 'GMEX', nameTh: 'GameStop Meme Short-Squeeze', sector: 'volatile', price: 29.5, vol: 0.034, regime: 'volatile', divYield: 0, seed: 303, totalShares: 45000 }),
    makeStock({ symbol: 'AMCX', nameTh: 'AMC Entertainment Cinema', sector: 'volatile', price: 4.85, vol: 0.032, regime: 'sideways', divYield: 0, seed: 304, totalShares: 30000 }),
    makeStock({ symbol: 'BIOX', nameTh: 'ApexGene BioTech (วิจัยยา FDA)', sector: 'volatile', price: 28, vol: 0.028, regime: 'volatile', divYield: 0, seed: 305, totalShares: 25000 }),

    // --- Thai SET Blue-Chips (5 — REAL USD equivalents matching actual SET THB prices!) ---
    // PTT ≈ ฿34.65 ($0.99), AOT ≈ ฿61.25 ($1.75), DELTA ≈ ฿148.05 ($4.23), KBANK ≈ ฿152.60 ($4.36), CPALL ≈ ฿64.05 ($1.83)
    makeStock({ symbol: 'PTT', nameTh: 'ปตท. พลังงานแห่งชาติ (SET)', sector: 'thai', price: 0.99, vol: 0.007, regime: 'sideways', divYield: 0.062, seed: 401, totalShares: 1800000, currency: 'THB' }),
    makeStock({ symbol: 'AOT', nameTh: 'ท่าอากาศยานไทย ท่องเที่ยว (SET)', sector: 'thai', price: 1.75, vol: 0.009, regime: 'bull', divYield: 0.024, seed: 402, totalShares: 950000, currency: 'THB' }),
    makeStock({ symbol: 'DELTA', nameTh: 'เดลต้า อีเลคโทรนิคส์ ชิปไทย (SET)', sector: 'thai', price: 4.23, vol: 0.018, regime: 'volatile', divYield: 0.008, seed: 403, totalShares: 650000, currency: 'THB' }),
    makeStock({ symbol: 'KBANK', nameTh: 'ธนาคารกสิกรไทย (SET)', sector: 'thai', price: 4.36, vol: 0.008, regime: 'sideways', divYield: 0.054, seed: 404, totalShares: 820000, currency: 'THB' }),
    makeStock({ symbol: 'CPALL', nameTh: 'ซีพี ออลล์ 7-Eleven ไทย (SET)', sector: 'thai', price: 1.83, vol: 0.0085, regime: 'sideways', divYield: 0.032, seed: 405, totalShares: 1100000, currency: 'THB' }),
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

    const totalShares = existing.totalShares ?? template.totalShares ?? 100000;
    const sharesOwned = Math.min(totalShares, Math.max(0, existing.sharesOwned ?? 0));
    const publicFloat =
      existing.publicFloat !== undefined
        ? Math.max(0, Math.min(totalShares - sharesOwned, existing.publicFloat))
        : Math.max(0, totalShares - sharesOwned);

    return {
      ...template,
      ...existing,
      sector: template.sector,
      currency: template.currency,
      price: roundPrice(fixedPrice),
      prevClose: roundPrice(fixedPrevClose),
      fairValue: roundPrice(fairValue),
      totalShares,
      sharesOwned,
      publicFloat,
      pentUpDemand: existing.pentUpDemand ?? 0,
      lastCloseDay: existing.lastCloseDay ?? 1,
      quarterlyProfitUsd: existing.quarterlyProfitUsd ?? template.quarterlyProfitUsd,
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
 * Buying shares drains Public Float and pushes the REAL market price UP non-linearly
 * as float shrinks (Low-Float / Short Squeeze mechanics).
 */
export function executeMarketImpactBuy(
  stock: StockAsset,
  budgetUsd: number,
  rng: () => number = Math.random
): {
  updatedStock: StockAsset;
  sharesBought: number;
  actualCostUsd: number;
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
      avgFillPrice: stock.price,
      priceImpactPct: 0,
      reachedMonopoly: stock.sharesOwned >= totalShares * 0.999,
      reachedCeo: stock.sharesOwned >= totalShares * 0.51,
    };
  }

  const prevOwnedPct = stock.sharesOwned / totalShares;
  const rawShares = budgetUsd / stock.price;
  const sharesToBuy = Math.min(remainingFloat, rawShares);

  // Float absorption ratio determines real orderbook climb (low float = steep squeeze!)
  const floatFractionAbsorbed = sharesToBuy / Math.max(1, remainingFloat);
  const totalFractionBought = sharesToBuy / totalShares;
  const scarcityMultiplier = remainingFloat / totalShares < 0.25 ? 2.4 : remainingFloat / totalShares < 0.5 ? 1.55 : 1.0;

  // Realistic market impact: small retail orders nudge slightly, whale sweeps squeeze hard
  const rawImpact =
    (Math.pow(floatFractionAbsorbed, 0.78) * 0.18 + totalFractionBought * 0.55) * scarcityMultiplier;
  const priceImpactPct = Math.min(0.65, Math.max(0.0005, rawImpact));

  const avgFillPrice = roundPrice(stock.price * (1 + priceImpactPct * 0.48));
  const affordableShares = Math.min(remainingFloat, budgetUsd / Math.max(0.0001, avgFillPrice));
  const actualCostUsd = Math.min(budgetUsd, Math.round(affordableShares * avgFillPrice * 100) / 100);
  const nextSharesOwned = Number(Math.min(totalShares, stock.sharesOwned + affordableShares).toFixed(4));
  const nextPublicFloat = Number(Math.max(0, totalShares - nextSharesOwned).toFixed(4));
  const isCornered = nextPublicFloat <= Math.max(0.5, totalShares * 0.001);

  const nextMarketPrice = roundPrice(stock.price * (1 + priceImpactPct));
  const nextAvgCost =
    nextSharesOwned > 0
      ? Number(((stock.sharesOwned * stock.avgCost + actualCostUsd) / nextSharesOwned).toFixed(3))
      : avgFillPrice;

  const nextOwnedPct = nextSharesOwned / totalShares;
  const nextPentUp = isCornered
    ? Math.min(100, (stock.pentUpDemand ?? 15) + 25)
    : Math.min(100, (stock.pentUpDemand ?? 0) + floatFractionAbsorbed * 30);

  const updatedStock: StockAsset = {
    ...stock,
    price: nextMarketPrice,
    sharesOwned: isCornered ? totalShares : nextSharesOwned,
    publicFloat: isCornered ? 0 : nextPublicFloat,
    avgCost: nextAvgCost,
    pentUpDemand: Number(nextPentUp.toFixed(1)),
    history: [...stock.history, nextMarketPrice].slice(-120),
    ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextMarketPrice, stock.volatility, rng, 2.2),
  };

  return {
    updatedStock,
    sharesBought: isCornered ? totalShares - stock.sharesOwned : affordableShares,
    actualCostUsd,
    avgFillPrice,
    priceImpactPct: Number((priceImpactPct * 100).toFixed(2)),
    reachedMonopoly: prevOwnedPct < 0.999 && isCornered,
    reachedCeo: prevOwnedPct < 0.51 && nextOwnedPct >= 0.51,
  };
}

/**
 * Executes a real market-impact SELL order.
 * - SCARCITY DRIP-SELL (Monopoly Whale Move!): When the player holds >= 92% of the company
 *   with pent-up institutional demand and releases a tiny drip (1 share up to <= 1.2% of total shares),
 *   starved institutional bids compete for the scarce share and PUSH the market price HIGHER!
 * - HEAVY DUMP: Selling large blocks (>2% of company) floods supply and pulls price down naturally.
 */
export function executeMarketImpactSell(
  stock: StockAsset,
  sharesToSellRaw: number,
  rng: () => number = Math.random
): {
  updatedStock: StockAsset;
  sharesSold: number;
  proceedsUsd: number;
  avgFillPrice: number;
  priceChangePct: number;
  triggeredScarcitySpike: boolean;
} {
  const totalShares = Math.max(1, stock.totalShares ?? 100000);
  const sharesToSell = Math.min(stock.sharesOwned, Math.max(0, sharesToSellRaw));
  if (sharesToSell <= 0 || stock.price <= 0) {
    return {
      updatedStock: stock,
      sharesSold: 0,
      proceedsUsd: 0,
      avgFillPrice: stock.price,
      priceChangePct: 0,
      triggeredScarcitySpike: false,
    };
  }

  const ownedFracBefore = stock.sharesOwned / totalShares;
  const sellFracOfCompany = sharesToSell / totalShares;
  const pentUp = stock.pentUpDemand ?? 0;

  // Scarcity Price Discovery: Cornered whale releasing 1 share or <= 1.2% into hungry demand!
  const isCorneredWhale = ownedFracBefore >= 0.92;
  const isTinyDrip = sharesToSell <= 5 || sellFracOfCompany <= 0.012;
  const triggeredScarcitySpike = isCorneredWhale && isTinyDrip && pentUp >= 10;

  let priceChangeFrac = 0;
  let nextPentUp = pentUp;
  let avgFillPrice = stock.price;

  if (triggeredScarcitySpike) {
    // Hungry funds fight over the scarce drip share -> pushes price UP (+2.5% to +11%)
    const spike = Math.min(0.11, 0.022 + (pentUp / 100) * 0.088);
    priceChangeFrac = spike;
    avgFillPrice = roundPrice(stock.price * (1 + spike * 0.85));
    // Consume part of pent-up demand so it can't be exploited infinitely in 1 second
    nextPentUp = Math.max(0, pentUp - Math.max(8, sellFracOfCompany * 1400));
  } else {
    // Normal supply-demand sell pressure: larger blocks push price down
    const dumpImpact = Math.min(
      0.42,
      Math.pow(sellFracOfCompany, 0.72) * 0.65 + (sellFracOfCompany > 0.1 ? 0.08 : 0.002)
    );
    priceChangeFrac = -dumpImpact;
    avgFillPrice = roundPrice(stock.price * (1 - dumpImpact * 0.45));
    nextPentUp = Math.max(0, pentUp - sellFracOfCompany * 220);
  }

  const fairFloor = Math.max(0.01, (stock.fairValue ?? stock.price) * 0.25);
  const nextMarketPrice = roundPrice(Math.max(fairFloor, stock.price * (1 + priceChangeFrac)));
  const proceedsUsd = Math.round(sharesToSell * avgFillPrice * 100) / 100;
  const nextSharesOwned = Number(Math.max(0, stock.sharesOwned - sharesToSell).toFixed(4));
  const cleanedOwned = nextSharesOwned < 0.001 ? 0 : nextSharesOwned;
  const nextPublicFloat = Number(Math.min(totalShares, totalShares - cleanedOwned).toFixed(4));

  const updatedStock: StockAsset = {
    ...stock,
    price: nextMarketPrice,
    sharesOwned: cleanedOwned,
    publicFloat: nextPublicFloat,
    pentUpDemand: Number(nextPentUp.toFixed(1)),
    history: [...stock.history, nextMarketPrice].slice(-120),
    ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextMarketPrice, stock.volatility, rng, 1.9),
  };

  return {
    updatedStock,
    sharesSold: sharesToSell,
    proceedsUsd,
    avgFillPrice,
    priceChangePct: Number((priceChangeFrac * 100).toFixed(2)),
    triggeredScarcitySpike,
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

    // Gentle organic fundamental earnings growth over time
    const nextFairValue = isNewDay
      ? roundPrice(fairValue * (1 + (s.rdLevel ?? 1) * 0.0006 + (rng() - 0.48) * 0.004))
      : fairValue;

    if (isCorneredMonopoly) {
      // MONOPOLY PHYSICS: Float is 0% — external sellers cannot crash the price!
      // Price stays rock-steady at the elevated monopoly floor while pent-up demand builds up.
      const gentleFloorDrift = Math.max(0, (nextFairValue - s.price) * 0.004);
      const lockedPrice = roundPrice(Math.max(s.price, s.price + gentleFloorDrift));
      const nextPentUp = Number(
        Math.min(100, (s.pentUpDemand ?? 10) + 4.5 + (s.marketingLevel ?? 1) * 0.8).toFixed(1)
      );
      const nextHist = [...s.history, lockedPrice].slice(-120);
      const nextOhlc = appendOhlcCandle(s.ohlc, s.price, lockedPrice, 0.001, rng, 0.25);
      return {
        ...s,
        price: lockedPrice,
        prevClose: nextPrevClose,
        lastCloseDay: day,
        fairValue: nextFairValue,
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
    const nextPentUp =
      ownedFrac >= 0.6
        ? Number(Math.min(100, (s.pentUpDemand ?? 0) + ownedFrac * 2.2).toFixed(1))
        : Math.max(0, Number(((s.pentUpDemand ?? 0) * 0.95).toFixed(1)));

    return {
      ...s,
      price: boundedPrice,
      prevClose: nextPrevClose,
      lastCloseDay: day,
      fairValue: nextFairValue,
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
