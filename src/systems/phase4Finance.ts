import { GameState, LifeOrigin } from '../types/game';
import {
  CasinoStats,
  CryptoAsset,
  FixedIncomeHolding,
  HousingTier,
  LifeSimState,
  OptionPosition,
  PerpPosition,
  PredictionMarket,
  RentalProperty,
  StockAsset,
  TcgCardItem,
  CsSkinItem,
} from '../sim/types';
import {
  calculatePerpUnrealizedPnl,
  createInitialCryptos,
  createInitialStocks,
  healAndSyncStocks,
  OPTION_CONTRACT_MULTIPLIER,
  tickCryptosAndPerps,
  tickStocksAndOptions,
} from '../sim/marketEngine';
import { createInitialPredictionMarkets, getNoPrice, tickPredictionMarkets } from '../sim/polymarketEngine';
import { resolvePsaGrade } from '../sim/gachaEngine';
import { createInitialEducation, createInitialRentals } from '../sim/bitlifeEngine';
import { createInitialOutfit } from '../sim/worldSimEngine';

export const USD_TO_THB = 35;
export const PHASE4_STORAGE_KEY = 'gta_bitlife_p4_finance_v1';
export const PHASE4_SCHEMA_VERSION = 1;

export interface Phase4FinanceState {
  version: number;
  origin: LifeOrigin;
  stocks: StockAsset[];
  options: OptionPosition[];
  fixedIncome: FixedIncomeHolding[];
  rentals: RentalProperty[];
  cryptos: CryptoAsset[];
  perps: PerpPosition[];
  markets: PredictionMarket[];
  skins: CsSkinItem[];
  cards: TcgCardItem[];
  casinoStats: CasinoStats;
  totalDividendAndPayoutThb: number;
  lastMarketNoteTh: string | null;
}

function getStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function createInitialPhase4State(origin: LifeOrigin = 'middle', currentDay = 1): Phase4FinanceState {
  const stocks = createInitialStocks().map((s) => {
    // Rich origin starts with 8 shares of VOOX & 100 shares of PTT; Middle starts with 25 shares of PTT
    if (origin === 'rich' && s.symbol === 'VOOX') return { ...s, sharesOwned: 8, avgCost: 520 };
    if (origin === 'rich' && s.symbol === 'PTT') return { ...s, sharesOwned: 100, avgCost: 0.99 };
    if (origin === 'middle' && s.symbol === 'PTT') return { ...s, sharesOwned: 25, avgCost: 0.99 };
    return { ...s, sharesOwned: 0, avgCost: 0 };
  });

  const fixedIncome: FixedIncomeHolding[] =
    origin === 'rich'
      ? [
          {
            id: 'fi_init_1',
            productId: 'gov_bond',
            nameTh: 'พันธบัตรรัฐบาลสหรัฐ (US Treasury)',
            kind: 'gov_bond',
            principal: 1500,
            currentValue: 1500,
            annualYield: 0.048,
            defaultRiskWeekly: 0,
            maturityDay: null,
            defaulted: false,
          },
        ]
      : [];

  return {
    version: PHASE4_SCHEMA_VERSION,
    origin,
    stocks,
    options: [],
    fixedIncome,
    rentals: createInitialRentals(),
    cryptos: createInitialCryptos(),
    perps: [],
    markets: createInitialPredictionMarkets(currentDay),
    skins: [],
    cards: [],
    casinoStats: { roundsPlayed: 0, netProfit: 0 },
    totalDividendAndPayoutThb: 0,
    lastMarketNoteTh: null,
  };
}

export function savePhase4State(fin: Phase4FinanceState): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(PHASE4_STORAGE_KEY, JSON.stringify(fin));
  } catch (e) {
    const isQuota =
      e instanceof DOMException &&
      (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22);
    if (isQuota) {
      try {
        const compacted: Phase4FinanceState = {
          ...fin,
          stocks: fin.stocks.map((s) => ({
            ...s,
            history: s.history.slice(-40),
            ohlc: s.ohlc?.slice(-40),
          })),
          cryptos: fin.cryptos.map((c) => ({
            ...c,
            history: c.history.slice(-40),
            ohlc: c.ohlc?.slice(-40),
          })),
        };
        storage.setItem(PHASE4_STORAGE_KEY, JSON.stringify(compacted));
      } catch {
        // Ignore secondary quota failure
      }
    }
  }
}

export function loadPhase4State(origin: LifeOrigin = 'middle', currentDay = 1): Phase4FinanceState {
  const storage = getStorage();
  if (!storage) return createInitialPhase4State(origin, currentDay);
  try {
    const raw = storage.getItem(PHASE4_STORAGE_KEY);
    if (!raw) return createInitialPhase4State(origin, currentDay);
    const parsed = JSON.parse(raw) as Partial<Phase4FinanceState>;
    if (
      parsed.version !== PHASE4_SCHEMA_VERSION ||
      !Array.isArray(parsed.stocks) ||
      !Array.isArray(parsed.cryptos) ||
      !Array.isArray(parsed.markets)
    ) {
      return createInitialPhase4State(origin, currentDay);
    }
    const fresh = createInitialPhase4State(parsed.origin ?? origin, currentDay);
    const healedStocks = healAndSyncStocks(parsed.stocks);
    return {
      ...fresh,
      ...parsed,
      stocks: healedStocks,
      options: Array.isArray(parsed.options) ? parsed.options : [],
      fixedIncome: Array.isArray(parsed.fixedIncome) ? parsed.fixedIncome : [],
      rentals: Array.isArray(parsed.rentals) ? parsed.rentals : createInitialRentals(),
      perps: Array.isArray(parsed.perps) ? parsed.perps : [],
      skins: Array.isArray(parsed.skins) ? parsed.skins : [],
      cards: Array.isArray(parsed.cards) ? parsed.cards : [],
      casinoStats: parsed.casinoStats ?? { roundsPlayed: 0, netProfit: 0 },
    };
  } catch {
    return createInitialPhase4State(origin, currentDay);
  }
}

export function computePhase4PortfolioUsd(fin: Phase4FinanceState): number {
  const stocksVal = fin.stocks.reduce((sum, s) => {
    const longVal = s.sharesOwned * s.price;
    const shortVal =
      (s.shortShares ?? 0) > 0
        ? (s.shortShares ?? 0) * ((s.shortAvgCost ?? s.price) * 2 - s.price)
        : 0;
    return sum + longVal + Math.max(0, shortVal);
  }, 0);

  const optionsVal = fin.options.reduce(
    (sum, o) => sum + o.contracts * OPTION_CONTRACT_MULTIPLIER * o.currentPremium,
    0
  );

  const fixedVal = fin.fixedIncome.reduce((sum, f) => sum + (f.defaulted ? 0 : f.currentValue), 0);
  const rentalVal = (fin.rentals ?? []).reduce((sum, r) => sum + (r.owned ? r.price : 0), 0);

  const cryptoVal = fin.cryptos.reduce((sum, c) => sum + c.spotOwned * c.price, 0);

  const perpVal = fin.perps.reduce((sum, p) => {
    const asset = fin.cryptos.find((c) => c.symbol === p.symbol);
    const mark = asset?.price ?? p.entryPrice;
    return sum + Math.max(0, p.margin + calculatePerpUnrealizedPnl(p, mark));
  }, 0);

  const polyVal = fin.markets.reduce((sum, m) => {
    if (m.resolvedOutcome) return sum;
    return sum + m.yesShares * m.yesPrice + m.noShares * getNoPrice(m.yesPrice);
  }, 0);

  const skinsVal = fin.skins.reduce((sum, s) => sum + s.marketValue, 0);
  const cardsVal = fin.cards.reduce(
    (sum, c) => sum + (c.gradingStatus === 'graded' ? c.gradedValue : c.rawValue),
    0
  );

  return Math.max(
    0,
    Math.round(stocksVal + optionsVal + fixedVal + rentalVal + cryptoVal + perpVal + polyVal + skinsVal + cardsVal)
  );
}

export function computePhase4PortfolioThb(fin: Phase4FinanceState): number {
  return Math.floor(computePhase4PortfolioUsd(fin) * USD_TO_THB);
}

/**
 * Builds a bridge LifeSimState snapshot compatible with TradingApp, PolymarketApp, and GachaTcgApp
 * using live USD-equivalent cash (`floor(cashThb / 35)`).
 */
export function buildSimStateBridge(game: GameState, fin: Phase4FinanceState): LifeSimState {
  const cashUsd = Math.max(0, Math.floor(game.cashThb / USD_TO_THB));
  const simOrigin: 'poor' | 'middle' | 'rich' =
    game.origin === 'rich' || game.origin === 'tycoon_heir' || game.origin === 'sme_owner'
      ? 'rich'
      : game.origin === 'poor' ||
        game.origin === 'slum_debt' ||
        game.origin === 'rural_migrant' ||
        game.origin === 'street_biker'
      ? 'poor'
      : 'middle';
  const activeHousing = game.realEstates.find((r) => r.propertyId === game.currentPropertyId);
  const tierMap: Record<string, HousingTier> = {
    dorm: 1,
    apartment: 1,
    condo: 2,
    luxury_condo: 3,
    house: 3,
    villa: 4,
    mansion: 5,
  };
  const housingTier: HousingTier = activeHousing ? (tierMap[activeHousing.tier] ?? 1) : 1;

  return {
    origin: simOrigin,
    day: game.day,
    hour: game.hour + game.minute / 60,
    cash: cashUsd,
    energy: game.stats.energy,
    stress: game.stats.stress,
    creditScore: game.bank.creditScore ?? 680,
    housingTier,
    stats: {
      health: game.stats.health,
      smarts: game.stats.smarts,
      looks: game.stats.looks,
      happiness: game.stats.happiness,
      reputation: game.stats.reputation,
      hunger: game.stats.hunger,
      tilt: game.stats.tilt,
      ageYears: game.stats.ageYears,
    },
    education: {
      ...createInitialEducation(simOrigin),
      completedIds: game.degrees.length > 0 ? [...game.degrees] : createInitialEducation(simOrigin).completedIds,
    },
    career: {
      jobId: game.career?.careerId ?? 'unemployed',
      titleTh: game.career?.titleTh ?? 'ว่างงาน',
      level: game.career?.level ?? 1,
      weeklySalary: Math.round(((game.career?.monthlySalaryThb ?? 0) / 4) / USD_TO_THB),
      performance: game.career?.performance ?? 50,
      employed: Boolean(game.career),
      warnings: 0,
      workedToday: game.career?.workedToday ?? false,
    },
    assets: [],
    fixedIncome: fin.fixedIncome,
    rentals: fin.rentals ?? createInitialRentals(),
    vehicles: [],
    activeVehicleId: game.activeVehicleInstanceId,
    inventory: [],
    outfit: createInitialOutfit(simOrigin),
    activeGig: null,
    weather: game.weather === 'rain' || game.weather === 'thunderstorm' || game.weather === 'snow' ? 'rain' : 'clear',
    partner: null,
    pets: [],
    crime: {
      wantedLevel: game.wantedLevel,
      heatLevel: game.heatLevel,
      inPrisonDays: game.inPrisonDays,
      totalCrimesCommitted: game.criminalRecord?.offenses.length ?? 0,
      mafiaRespect: 0,
      creditCardBalance: Math.round((game.bank.creditDebtThb ?? 0) / USD_TO_THB),
      creditCardLimit: Math.round((game.bank.creditLimitThb ?? 0) / USD_TO_THB),
      taxOwed: Math.round((game.taxState?.unpaidPenaltyThb ?? 0) / USD_TO_THB),
      taxEvadedCount: 0,
    },
    pendingEvent: null,
    friends: [],
    loans: [],
    stocks: fin.stocks,
    options: fin.options,
    cryptos: fin.cryptos,
    perps: fin.perps,
    markets: fin.markets,
    skins: fin.skins,
    cards: fin.cards,
    messages: [],
    casinoStats: fin.casinoStats,
    netWorthHistory: [],
    whatIfHistory: [],
    peakNetWorth: Math.floor(game.ledger.peakNetWorthThb / USD_TO_THB),
    totalPassiveEarned: Math.floor(fin.totalDividendAndPayoutThb / USD_TO_THB),
    totalSalaryEarned: Math.floor(game.ledger.totalEarnedThb / USD_TO_THB),
    endingType: null,
    bankrupt: game.bankrupt,
    endedReason: game.endedReason,
  };
}

/**
 * Applies a LifeSimState updater from TradingApp / PolymarketApp / GachaTcgApp back to GameState (in THB) + Phase4FinanceState.
 */
export function applyBridgeUpdate(
  prevGame: GameState,
  prevFin: Phase4FinanceState,
  updater: (prevSim: LifeSimState) => LifeSimState
): { game: GameState; fin: Phase4FinanceState; rejected: boolean } {
  const prevSim = buildSimStateBridge(prevGame, prevFin);
  const nextSim = updater(prevSim);

  const deltaUsd = nextSim.cash - prevSim.cash;
  const deltaThb = Math.round(deltaUsd * USD_TO_THB);

  // Guard against spending beyond THB cash balance
  if (deltaThb < 0 && prevGame.cashThb + deltaThb < 0) {
    return { game: prevGame, fin: prevFin, rejected: true };
  }

  const nextCashThb = deltaThb === 0 ? prevGame.cashThb : Math.floor(prevGame.cashThb + deltaThb);
  const nextFin: Phase4FinanceState = {
    ...prevFin,
    stocks: nextSim.stocks,
    options: nextSim.options,
    fixedIncome: nextSim.fixedIncome,
    rentals: nextSim.rentals,
    cryptos: nextSim.cryptos,
    perps: nextSim.perps,
    markets: nextSim.markets,
    skins: nextSim.skins,
    cards: nextSim.cards,
    casinoStats: nextSim.casinoStats,
  };

  const portfolioThb = computePhase4PortfolioThb(nextFin);
  const nextGame: GameState = {
    ...prevGame,
    cashThb: nextCashThb,
    bank: {
      ...prevGame.bank,
      balanceThb: nextCashThb,
    },
    stats: {
      ...prevGame.stats,
      stress: Math.max(0, Math.min(100, Math.round(nextSim.stress))),
    },
    ledger: {
      ...prevGame.ledger,
      peakNetWorthThb: Math.max(prevGame.ledger.peakNetWorthThb, nextCashThb + prevGame.bank.savingsThb + portfolioThb),
    },
  };

  savePhase4State(nextFin);
  return { game: nextGame, fin: nextFin, rejected: false };
}

/**
 * Ticks OHLC stock/crypto candles, options expiry, 125x perp liquidations, Polymarket resolutions,
 * Fixed Income daily yield, Rental weekly rent, and pending PSA 10 card grading.
 */
export function tickPhase4Markets(
  game: GameState,
  fin: Phase4FinanceState,
  rng: () => number = Math.random
): { game: GameState; fin: Phase4FinanceState; newsNoteTh: string | null } {
  const stockTick = tickStocksAndOptions(fin.stocks, fin.options, game.day, game.hour, rng);
  const cryptoTick = tickCryptosAndPerps(fin.cryptos, fin.perps, true, rng);
  const polyTick = tickPredictionMarkets(fin.markets, game.day, rng);

  // Fixed income daily accrual (~annualYield / 365), credit default risk roll, & maturity payout
  let fixedPayoutUsd = 0;
  let fixedDefaultedNote: string | null = null;
  const nextFixed: FixedIncomeHolding[] = [];
  for (const h of fin.fixedIncome) {
    if (h.defaulted) {
      nextFixed.push(h);
      continue;
    }
    if (h.defaultRiskWeekly > 0 && rng() < h.defaultRiskWeekly / 7) {
      nextFixed.push({ ...h, currentValue: 0, defaulted: true });
      if (!fixedDefaultedNote) {
        fixedDefaultedNote = `⚠️ ตราสาร "${h.nameTh}" ผิดนัดชำระหนี้ (Default) สูญเสียเงินต้น!`;
      }
      continue;
    }
    const dailyYield = (h.annualYield / 365) * h.currentValue;
    const nextVal = Number((h.currentValue + dailyYield).toFixed(2));
    if (h.maturityDay !== null && game.day >= h.maturityDay) {
      fixedPayoutUsd += nextVal;
    } else {
      nextFixed.push({ ...h, currentValue: nextVal });
    }
  }

  // Weekly rental property income (settled every 7th day)
  const weeklyRentalUsd =
    game.day > 0 && game.day % 7 === 0
      ? (fin.rentals ?? []).reduce((sum, r) => sum + (r.owned ? r.weeklyRent : 0), 0)
      : 0;

  // PSA card grading readiness check
  let psaCompletedCount = 0;
  const nextCards = fin.cards.map((c) => {
    if (c.gradingStatus === 'pending' && c.readyDay !== null && game.day >= c.readyDay) {
      psaCompletedCount += 1;
      return resolvePsaGrade(c, rng);
    }
    return c;
  });

  const totalAutoPayoutUsd =
    stockTick.expiredPayout -
    cryptoTick.fundingFeeTotal +
    polyTick.resolvedPayout +
    fixedPayoutUsd +
    weeklyRentalUsd;
  const payoutThb = Math.floor(totalAutoPayoutUsd * USD_TO_THB);

  const notes: string[] = [];
  if (stockTick.headline) notes.push(stockTick.headline);
  if (fixedDefaultedNote) notes.push(fixedDefaultedNote);
  if (cryptoTick.liquidatedNotes.length > 0) notes.push(cryptoTick.liquidatedNotes[0]);
  if (cryptoTick.rugNote) notes.push(cryptoTick.rugNote);
  if (polyTick.breakingNews) notes.push(polyTick.breakingNews);
  if (polyTick.resolvedNotes.length > 0) notes.push(polyTick.resolvedNotes[0]);
  if (weeklyRentalUsd > 0) notes.push(`🏘️ รับค่าเช่าอสังหาฯ รายสัปดาห์ +$${weeklyRentalUsd.toLocaleString('en-US')}`);
  if (psaCompletedCount > 0) notes.push(`💎 PSA 10: การ์ด ${psaCompletedCount} ใบประเมินเกรดเสร็จเรียบร้อย!`);
  if (payoutThb > 0) notes.push(`💵 รับเงินปันผล/ปิดตลาด +฿${payoutThb.toLocaleString('th-TH')}`);

  const nextCashThb =
    payoutThb === 0
      ? game.cashThb
      : game.cashThb < 0
      ? game.cashThb + payoutThb
      : Math.max(0, game.cashThb + payoutThb);
  const nextFin: Phase4FinanceState = {
    ...fin,
    stocks: stockTick.stocks,
    options: stockTick.options,
    fixedIncome: nextFixed,
    cryptos: cryptoTick.cryptos,
    perps: cryptoTick.perps,
    markets: polyTick.markets,
    cards: nextCards,
    totalDividendAndPayoutThb: fin.totalDividendAndPayoutThb + Math.max(0, payoutThb),
    lastMarketNoteTh: notes[0] ?? null,
  };

  const nextGame: GameState = {
    ...game,
    cashThb: nextCashThb,
    bank: {
      ...game.bank,
      balanceThb: nextCashThb,
    },
    ledger: {
      ...game.ledger,
      totalEarnedThb: game.ledger.totalEarnedThb + Math.max(0, payoutThb),
      peakNetWorthThb: Math.max(
        game.ledger.peakNetWorthThb,
        nextCashThb + game.bank.savingsThb + computePhase4PortfolioThb(nextFin)
      ),
    },
  };

  savePhase4State(nextFin);
  return { game: nextGame, fin: nextFin, newsNoteTh: notes[0] ?? null };
}

let liveTickCount = 0;
let lastLiveSaveMs = 0;

/**
 * Fast live intraday quote tick (runs automatically every ~0.25s–1.2s while Trading/Polymarket is open):
 * delivers lively realistic random price swings, live OHLC candles, mark-to-market 0DTE/Perp PnL,
 * periodic funding settlements, and throttled storage persistence.
 */
export function tickPhase4LiveQuote(
  game: GameState,
  fin: Phase4FinanceState,
  rng: () => number = Math.random
): { game: GameState; fin: Phase4FinanceState; flashNoteTh: string | null } {
  liveTickCount += 1;
  // Intraday chart animation ticks must NEVER silently drain pocket cash every few seconds;
  // 8-hour/daily perp funding is settled cleanly on real day/session ticks in tickPhase4Markets.
  const applyFunding = false;

  // Keep intraday micro-volatility calm & realistic so equities never suffer runaway variance drag
  const calmStocks = fin.stocks.map((s) => ({
    ...s,
    volatility: Math.max(s.baseVol * 0.65, Math.min(s.baseVol * 1.15, s.volatility)),
  }));
  const calmCryptos = fin.cryptos.map((c) => ({
    ...c,
    volatility: Math.max(c.baseVol * 0.85, Math.min(c.baseVol * 1.25, c.volatility)),
  }));

  const stockTick = tickStocksAndOptions(calmStocks, fin.options, game.day, game.hour, rng);
  const cryptoTick = tickCryptosAndPerps(calmCryptos, fin.perps, applyFunding, rng);
  const polyTick = tickPredictionMarkets(fin.markets, game.day, rng);

  const nextStocks = stockTick.stocks.map((s, idx) => ({
    ...s,
    volatility: Math.max(fin.stocks[idx].baseVol * 0.65, Math.min(fin.stocks[idx].baseVol * 1.65, s.volatility * 0.96)),
  }));
  const nextCryptos = cryptoTick.cryptos.map((c, idx) => ({
    ...c,
    volatility: Math.max(fin.cryptos[idx].baseVol * 0.75, Math.min(fin.cryptos[idx].baseVol * 2.1, c.volatility * 0.95)),
  }));

  const payoutUsd =
    stockTick.expiredPayout - (applyFunding ? cryptoTick.fundingFeeTotal : 0) + polyTick.resolvedPayout;
  const payoutThb = Math.floor(payoutUsd * USD_TO_THB);
  const nextCashThb =
    payoutThb === 0
      ? game.cashThb
      : game.cashThb < 0
      ? game.cashThb + payoutThb
      : Math.max(0, game.cashThb + payoutThb);

  const flashNoteTh =
    cryptoTick.liquidatedNotes[0] ??
    cryptoTick.rugNote ??
    stockTick.headline ??
    polyTick.breakingNews ??
    null;

  const nextFin: Phase4FinanceState = {
    ...fin,
    stocks: nextStocks,
    options: stockTick.options,
    cryptos: nextCryptos,
    perps: cryptoTick.perps,
    markets: polyTick.markets,
    totalDividendAndPayoutThb: fin.totalDividendAndPayoutThb + Math.max(0, payoutThb),
    lastMarketNoteTh: flashNoteTh ?? fin.lastMarketNoteTh,
  };

  const nextGame: GameState =
    payoutThb !== 0
      ? {
          ...game,
          cashThb: nextCashThb,
          bank: { ...game.bank, balanceThb: nextCashThb },
          ledger: {
            ...game.ledger,
            totalEarnedThb: game.ledger.totalEarnedThb + Math.max(0, payoutThb),
            peakNetWorthThb: Math.max(
              game.ledger.peakNetWorthThb,
              nextCashThb + game.bank.savingsThb + computePhase4PortfolioThb(nextFin)
            ),
          },
        }
      : game;

  const nowMs = Date.now();
  if (payoutThb !== 0 || flashNoteTh || nowMs - lastLiveSaveMs >= 4000) {
    lastLiveSaveMs = nowMs;
    savePhase4State(nextFin);
  }
  return { game: nextGame, fin: nextFin, flashNoteTh };
}
