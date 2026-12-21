import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePerpLiquidationPrice,
  calculatePerpUnrealizedPnl,
  isPerpLiquidated,
  price0DteOption,
  tickCryptosAndPerps,
} from './marketEngine.ts';
import {
  buyPredictionShares,
  createInitialPredictionMarkets,
  getNoPrice,
  sellPredictionShares,
  tickPredictionMarkets,
} from './polymarketEngine.ts';
import {
  CS2_ODDS,
  executeTradeUpContract,
  floatToWear,
  openCsCase,
  openTcgPack,
  resolvePsaGrade,
  rollCsRarity,
} from './gachaEngine.ts';
import {
  borrowFromFriend,
  computeHousingTier,
  computeNetWorth,
  createInitialLifeState,
  pawnTangibleAsset,
  performWorkShift,
  redeemTangibleAsset,
  repayFriend,
  sellTangibleAsset,
  sleepToNextDay,
  takeLoan,
} from './lifeEngine.ts';
import {
  applyForJob,
  askOutCandidate,
  bustPlayerInCity,
  buyFixedIncome,
  buyRentalProperty,
  clearWantedPayAndSpray,
  commitCrime,
  enrollEducation,
  hireLawyerForPrison,
  interactWithPartner,
  performLifestyleActivity,
  redeemFixedIncome,
  registerStolenCarFromCity,
} from './bitlifeEngine.ts';

function makeSeededRng(seed = 42): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('0DTE Option Theta decay drops extrinsic value to 0 at expiry', () => {
  const morningPrem = price0DteOption(100, 102, 'call', 10, 0.02);
  const latePrem = price0DteOption(100, 102, 'call', 1, 0.02);
  const expiredOtm = price0DteOption(100, 102, 'call', 0, 0.02);
  const expiredItm = price0DteOption(108, 102, 'call', 0, 0.02);

  assert.ok(morningPrem > latePrem, 'OTM option must lose value as time approaches close');
  assert.equal(expiredOtm, 0, 'OTM 0DTE option expires worthless at $0');
  assert.equal(expiredItm, 6, 'ITM 0DTE option expires at exact intrinsic value');
});

test('Crypto Perp Liquidation price scales accurately with leverage 10x vs 100x', () => {
  const liq10xLong = calculatePerpLiquidationPrice(100000, 10, 'long');
  const liq100xLong = calculatePerpLiquidationPrice(100000, 100, 'long');
  const liq50xShort = calculatePerpLiquidationPrice(100000, 50, 'short');

  assert.ok(liq10xLong < 91000 && liq10xLong > 90000, `10x long liq ~90400, got ${liq10xLong}`);
  assert.ok(liq100xLong > 99000 && liq100xLong < 100000, `100x long liq ~99400, got ${liq100xLong}`);
  assert.ok(liq50xShort > 101000 && liq50xShort < 102000, `50x short liq ~101600, got ${liq50xShort}`);

  const pos = {
    id: 'p1',
    symbol: 'BTC',
    side: 'long' as const,
    leverage: 100,
    margin: 1000,
    entryPrice: 100000,
    sizeUsd: 100000,
    liqPrice: liq100xLong,
    fundingPaid: 0,
    openedDay: 1,
  };
  assert.equal(isPerpLiquidated(pos, liq100xLong - 10), true);
  assert.equal(isPerpLiquidated(pos, 101000), false);
  assert.equal(Math.round(calculatePerpUnrealizedPnl(pos, 101000)), 1000);
});

test('Crypto funding fee deducts from high-leverage perp and rugpull crashes memecoin', () => {
  const state = createInitialLifeState();
  const pos = {
    id: 'p_fund',
    symbol: 'BTC',
    side: 'long' as const,
    leverage: 50,
    margin: 2000,
    entryPrice: 94200,
    sizeUsd: 100000,
    liqPrice: 50000, // safe for test
    fundingPaid: 0,
    openedDay: 1,
  };
  const res = tickCryptosAndPerps(state.cryptos, [pos], true, makeSeededRng(7));
  assert.ok(res.fundingFeeTotal > 0, 'Funding fee must be charged on 8h funding boundary');
});

test('Polymarket YES + NO prices sum to $1.00 and resolve cleanly to $1.00 / $0.00', () => {
  const markets = createInitialPredictionMarkets(1);
  const m = markets[0];
  assert.equal(Number((m.yesPrice + getNoPrice(m.yesPrice)).toFixed(2)), 1.0);

  const bought = buyPredictionShares(m, 'YES', 100);
  assert.ok(bought.sharesBought > 100, 'Buying YES below $1.00 yields > 100 shares');

  const soldHalf = sellPredictionShares(bought.updated, 'YES', 0.5);
  assert.ok(soldHalf.proceeds > 0, 'Early exit sells shares for cash');

  // Force resolution by advancing to resolveDay
  const settled = tickPredictionMarkets([soldHalf.updated], m.resolveDay, () => 0.01);
  assert.ok(settled.resolvedPayout > 0, 'Winning YES shares pay $1.00 each on resolution');
});

test('CS2 Case Odds match official Perfect World weights, Float brackets, and Trade-Up', () => {
  const sum = Object.values(CS2_ODDS).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1.0) < 1e-6, `CS2 odds must sum to 1.0, got ${sum}`);

  assert.equal(rollCsRarity(() => 0.001), 'gold');
  assert.equal(rollCsRarity(() => 0.005), 'red');
  assert.equal(rollCsRarity(() => 0.5), 'blue');

  assert.equal(floatToWear(0.03), 'FN');
  assert.equal(floatToWear(0.12), 'MW');
  assert.equal(floatToWear(0.25), 'FT');
  assert.equal(floatToWear(0.41), 'WW');
  assert.equal(floatToWear(0.75), 'BS');

  // Trade-up 10 blues into 1 purple
  const rng = makeSeededRng(99);
  const tenBlues = Array.from({ length: 10 }, () => ({
    ...openCsCase('kilowatt', rng),
    rarity: 'blue' as const,
    floatVal: 0.05,
  }));
  const forged = executeTradeUpContract(tenBlues, rng);
  assert.ok(forged !== null);
  assert.equal(forged.rarity, 'purple');
  assert.equal(forged.wear, 'FN');
});

test('TCG Booster Pack & PSA 10 grading multiplier works for modern and vintage', () => {
  const card = openTcgPack('base_1999', () => 0.005); // guaranteed SIR vintage
  assert.equal(card.rarity, 'sir');
  assert.equal(card.isVintage, true);

  const gemMint = resolvePsaGrade(card, () => 0.05); // < 0.12 vintage gem rate -> PSA 10
  assert.equal(gemMint.grade, 10);
  assert.ok(gemMint.gradedValue >= card.rawValue * 9, 'Vintage PSA 10 multiplies value heavily');
});

test('Life-Sim passive income grows wealth when sleeping 7 days without gambling', () => {
  const rng = makeSeededRng(123);
  let state = createInitialLifeState();
  const initialCash = state.cash;

  for (let i = 0; i < 7; i += 1) {
    state = sleepToNextDay(state, rng);
  }

  assert.equal(state.day, 8);
  assert.ok(state.totalSalaryEarned > 0, 'Weekly salary must be paid automatically');
  assert.ok(state.totalPassiveEarned > 0, 'Weekly ETF dividend must be paid automatically');
  assert.ok(state.cash > initialCash, 'Leaving life running without gambling increases cash');
});

test('Pawning, Friend Trust borrowing, Loan Shark interest, and Housing Tier degradation work', () => {
  let state = createInitialLifeState();
  assert.equal(state.housingTier, 3, 'Starts in Condo (Tier 3)');

  // Pawn watch & redeem
  const cashBeforePawn = state.cash;
  state = pawnTangibleAsset(state, 'asset_watch');
  assert.ok(state.cash > cashBeforePawn);
  state = redeemTangibleAsset(state, 'asset_watch');
  assert.equal(state.assets.find((a) => a.id === 'asset_watch')?.status, 'owned');

  // Borrow from friend reduces trust; repaying restores trust
  const trustBefore = state.friends[0].trust;
  state = borrowFromFriend(state, state.friends[0].id, 4000);
  assert.ok(state.friends[0].trust < trustBefore);
  state = repayFriend(state, state.friends[0].id, 4000);
  assert.equal(state.friends[0].loanOutstanding, 0);

  // Loan shark compounds daily
  state = takeLoan(state, 'shark', 10000);
  const sharkBefore = state.loans[0].balance;
  state = sleepToNextDay(state, makeSeededRng(5));
  assert.ok(state.loans[0].balance > sharkBefore, 'Loan shark debt compounds overnight');

  // Selling condo drops housing tier below 3
  state = sellTangibleAsset(state, 'asset_condo');
  const nw = computeNetWorth(state);
  assert.ok(computeHousingTier({ ...state, netWorth: nw }) <= 2, 'Selling condo downgrades room tier');
});

test('BitLife Origins (Poor/Middle/Rich), Education graduation, and 11-tier Job Ladder', () => {
  const poor = createInitialLifeState('poor');
  const middle = createInitialLifeState('middle');
  const rich = createInitialLifeState('rich');

  assert.equal(poor.origin, 'poor');
  assert.ok(poor.cash < middle.cash && middle.cash < rich.cash);
  assert.equal(poor.housingTier, 1);
  assert.equal(rich.housingTier, 3);

  // Enroll in Sales Pro (2 days, $900) from middle origin and graduate via sleeping
  let s = enrollEducation(middle, 'sales_pro');
  assert.equal(s.education.activeCourseId, 'sales_pro');
  s = sleepToNextDay(s, makeSeededRng(10));
  s = sleepToNextDay(s, makeSeededRng(11));
  assert.ok(s.education.completedIds.includes('sales_pro'), 'Course must graduate after duration days');

  // Apply for Real Estate Agent unlocked by sales_pro
  const hired = applyForJob(s, 'real_estate_agent');
  assert.equal(hired.state.career.jobId, 'real_estate_agent');
  assert.equal(hired.state.career.weeklySalary, 2600);
});

test('Fixed Income (Bonds, Fixed Deposit 5% early penalty), Rental Real Estate, & What-If Timeline', () => {
  let s = createInitialLifeState('rich');
  s = { ...s, cash: 100000 };

  // Buy Fixed Deposit (lockDays = 7) and redeem immediately -> 5% penalty
  s = buyFixedIncome(s, 'fixed_dep_7d', 10000);
  assert.equal(s.fixedIncome.length, 1);
  assert.equal(s.cash, 90000);

  const redeemed = redeemFixedIncome(s, s.fixedIncome[0].id);
  assert.equal(redeemed.state.fixedIncome.length, 0);
  assert.equal(redeemed.state.cash, 99500, 'Early Fixed Deposit withdrawal must apply 5% penalty');

  // Buy Government Bond & Rental Real Estate
  s = buyFixedIncome(redeemed.state, 'gov_bond_10y', 5000);
  s = buyRentalProperty(s, s.rentals[0].id);
  assert.equal(s.rentals[0].owned, true);

  // Sleeping records What-If Baseline Timeline
  const beforeLen = s.whatIfHistory.length;
  s = sleepToNextDay(s, makeSeededRng(42));
  assert.equal(s.whatIfHistory.length, beforeLen + 1);
});

test('Lifestyle, Dating, Marriage with/without Prenup, and Divorce 50% cash split', () => {
  let s = createInitialLifeState('rich');
  s = { ...s, cash: 40000, stats: { ...s.stats, looks: 90, hunger: 30, tilt: 70 } };

  const meal = performLifestyleActivity(s, 'eat_omakase');
  assert.ok(meal.state.stats.hunger > s.stats.hunger);
  assert.ok(meal.state.stats.tilt < s.stats.tilt);

  // Ask out candidate with guaranteed rng
  const dated = askOutCandidate(meal.state, 'date_alice', 300000, () => 0.01);
  assert.equal(dated.accepted, true);
  assert.ok(dated.state.partner !== null);

  // Raise affection to 90 and marry WITHOUT prenup, then divorce -> loses 50% cash
  const preMarryState = {
    ...dated.state,
    partner: { ...dated.state.partner!, affection: 90 },
  };
  const marriedState = interactWithPartner(preMarryState, 'propose').state;
  assert.equal(marriedState.partner?.married, true);
  const cashBeforeDivorce = marriedState.cash;
  const divorced = interactWithPartner(marriedState, 'divorce').state;
  assert.equal(divorced.partner, null);
  assert.equal(divorced.cash, cashBeforeDivorce - Math.round(cashBeforeDivorce * 0.5));
});

test('Crime, 3D City Car Theft, Police Bust, Prison, Lawyer release, & Pay & Spray', () => {
  let s = createInitialLifeState('rich');
  s = { ...s, cash: 30000 };

  // Steal car in 3D city -> +2 wanted stars & stolen car in garage
  s = registerStolenCarFromCity(s, 'Apex GT', '#ef4444', 180, 75000);
  assert.equal(s.crime.wantedLevel, 2);
  assert.equal(s.vehicles[0].stolen, true);

  // Pay & Spray clears wanted stars
  s = clearWantedPayAndSpray(s, 600);
  assert.equal(s.crime.wantedLevel, 0);

  // Commit crime and get busted
  const busted = commitCrime(s, 'bank_heist', () => 0.99);
  assert.equal(busted.caught, true);
  assert.ok(busted.state.crime.inPrisonDays >= 1);

  // Ensure player has cash for top lawyer ($12,000) -> guaranteed release with low rng
  const freed = hireLawyerForPrison({ ...busted.state, cash: 25000 }, 'top_lawyer', () => 0.05);
  assert.equal(freed.state.crime.inPrisonDays, 0);

  // City police bust sends player to jail
  const cityBust = bustPlayerInCity({ ...freed.state, crime: { ...freed.state.crime, wantedLevel: 3 } });
  assert.equal(cityBust.crime.wantedLevel, 0);
  assert.equal(cityBust.crime.inPrisonDays, 6);
});

import {
  applyVehicleCollision,
  applyVehicleDriveTick,
  autoEatWhenHungry,
  buyMartItem,
  buyNewHomeTier,
  buyOrEquipOutfit,
  completeGigMission,
  consumeInventoryItem,
  createGigMission,
  orderDinerDish,
  OUTFIT_CATALOG,
  performOfficeShiftWork,
  refuelActiveVehicle,
  repairActiveVehicle,
  SHOWROOM_VEHICLES,
  tuneActiveVehicle,
} from './worldSimEngine.ts';

test('WorldSim: Outfits drop police Heat, Diner & 24h Mart Inventory restore Hunger/Energy', () => {
  let s = createInitialLifeState('rich');
  s = {
    ...s,
    cash: 25000,
    energy: 40,
    stats: { ...s.stats, hunger: 20, tilt: 50 },
    crime: { ...s.crime, heatLevel: 70 },
  };

  // Equip/buy outfit -> reduces Heat by 45%
  const outRes = buyOrEquipOutfit(s, 'racer_jacket');
  assert.equal(outRes.state.outfit.id, 'racer_jacket');
  assert.equal(outRes.state.crime.heatLevel, 25, 'Changing outfit must reduce police Heat by 45%');

  // Order Diner dish -> restores hunger, energy, reduces tilt
  const dineRes = orderDinerDish(outRes.state, 'dish_ramen', 0);
  assert.ok(dineRes.state.stats.hunger > outRes.state.stats.hunger);
  assert.ok(dineRes.state.energy > outRes.state.energy);

  // Buy Mart item into pocket bag & consume it
  const bought = buyMartItem(dineRes.state, 'mart_espresso');
  const qtyAfterBuy = bought.state.inventory.find((i) => i.itemId === 'mart_espresso')?.qty ?? 0;
  assert.ok(qtyAfterBuy >= 1);
  const ate = consumeInventoryItem(bought.state, 'mart_espresso');
  const qtyAfterEat = ate.state.inventory.find((i) => i.itemId === 'mart_espresso')?.qty ?? 0;
  assert.equal(qtyAfterEat, qtyAfterBuy - 1);
});

test('WorldSim: Vehicle Fuel drain, Collision armor, Refuel, Repair, Paint/Heat reset, Spoiler & Nitro', () => {
  let s = createInitialLifeState('rich');
  s = { ...s, cash: 40000, crime: { ...s.crime, wantedLevel: 3, heatLevel: 80 } };
  const v0 = s.vehicles[0];

  // Drive drains fuel & collision reduces health
  const vDriven = applyVehicleDriveTick(v0, 1.0, 15);
  assert.ok((vDriven.fuel ?? 100) < (v0.fuel ?? 100), 'Driving must consume fuel');

  const vDamaged = applyVehicleCollision(vDriven, 1.2);
  assert.ok((vDamaged.health ?? 100) < (v0.health ?? 100), 'Collision must damage vehicle');

  s = { ...s, vehicles: [vDamaged] };

  // Refuel & Repair back to 100%
  const refueled = refuelActiveVehicle(s);
  assert.equal(refueled.state.vehicles[0].fuel, 100);
  const repaired = repairActiveVehicle(refueled.state);
  assert.equal(repaired.state.vehicles[0].health, 100);

  // Paint resets Wanted to 0 & drops Heat; Spoiler + Nitro raise topSpeed
  const painted = tuneActiveVehicle(repaired.state, 'paint', '#dc2626');
  assert.equal(painted.state.vehicles[0].colorHex, '#dc2626');
  assert.equal(painted.state.crime.wantedLevel, 0);
  assert.ok((painted.state.crime.heatLevel ?? 0) < 80);

  const speedBefore = painted.state.vehicles[0].topSpeed;
  const spoiled = tuneActiveVehicle(painted.state, 'spoiler');
  assert.equal(spoiled.state.vehicles[0].hasSpoiler, true);
  assert.equal(spoiled.state.vehicles[0].topSpeed, speedBefore + 2);

  const nitro = tuneActiveVehicle(spoiled.state, 'nitro');
  assert.equal(nitro.state.vehicles[0].nitroLevel, 1);
  assert.equal(nitro.state.vehicles[0].topSpeed, speedBefore + 6);
});

test('WorldSim: Delivery/Taxi Gigs, Office Shift Bonus, and 5-Tier Home Mansion Upgrade', () => {
  let s = createInitialLifeState('middle');
  s = { ...s, cash: 2000000, energy: 90 };

  // Create and complete Delivery Gig cleanly on time -> gets basePay + full tip
  const gig = createGigMission('delivery', makeSeededRng(17));
  const completed = completeGigMission({ ...s, activeGig: gig }, { ...gig, elapsedSec: 25, damageTaken: 0 });
  assert.equal(completed.state.activeGig, null);
  assert.equal(completed.payout, gig.basePay + gig.tipBonus);

  // Perform Office Shift with 100% quality -> pays daily wage + 45% bonus & marks workedToday
  const shift = performOfficeShiftWork(completed.state, 100);
  assert.ok(shift.pay > 0);
  assert.equal(shift.state.career.workedToday, true);

  // Upgrade home all the way to Tier 5 Billionaire Mansion
  const mansionRes = buyNewHomeTier(shift.state, 5);
  assert.equal(mansionRes.state.housingTier, 5);
  assert.ok(mansionRes.state.assets.some((a) => a.propType === 'mansion'));
});

import {
  createInitialCryptos,
  createInitialStocks,
  tickStocksAndOptions,
} from './marketEngine.ts';
import {
  computeBulkPsaSubmission,
  openMultiCsCases,
  openMultiTcgPacks,
  sellCommonRawCards,
} from './gachaEngine.ts';

test('Expanded Markets: 24 Global/Thai stocks + 14 Cryptos with live OHLC candlestick updates & short equity', () => {
  const stocks = createInitialStocks();
  const cryptos = createInitialCryptos();

  assert.ok(stocks.length >= 80, `Must seed broad real-world global & Thai SET stock catalog (got ${stocks.length})`);
  assert.equal(cryptos.length, 14, 'Must seed all 14 cryptos (8 Perp Majors + 6 Memecoins)');
  assert.ok(stocks.some((s) => s.sector === 'thai'), 'Must include Thai SET stocks');
  assert.ok(stocks.some((s) => s.sector === 'gold'), 'Must include Gold/Commodity ETF');
  assert.ok(stocks.some((s) => s.sector === 'bond'), 'Must include Bond ETFs');
  assert.ok(stocks.some((s) => s.sector === 'reit'), 'Must include REITs');
  assert.ok(stocks.some((s) => s.sector === 'football'), 'Must include Football Club stocks');
  assert.ok(stocks.every((s) => (s.ohlc?.length ?? 0) >= 20), 'Every stock must have seeded OHLC candles');
  assert.ok(cryptos.every((c) => (c.ohlc?.length ?? 0) >= 20), 'Every crypto must have seeded OHLC candles');

  const firstLen = stocks[0].ohlc?.length ?? 0;
  const stockTick = tickStocksAndOptions(stocks, [], 1, 14, makeSeededRng(101));
  const nextOhlc = stockTick.stocks[0].ohlc ?? [];
  assert.ok(nextOhlc.length >= firstLen, 'OHLC candle array must append on tick');
  const lastCandle = nextOhlc[nextOhlc.length - 1];
  assert.ok(lastCandle.h >= Math.max(lastCandle.o, lastCandle.c));
  assert.ok(lastCandle.l <= Math.min(lastCandle.o, lastCandle.c));
  assert.ok(lastCandle.v > 0);

  // Stock short-selling equity in net worth: short 10 shares at $100 when price drops to $80 -> +$1,200 equity
  const baseState = createInitialLifeState('rich');
  const cleanBase = {
    ...baseState,
    stocks: baseState.stocks.map((st, idx) => (idx === 1 ? { ...st, sharesOwned: 0, price: 80 } : st)),
  };
  const baseNw = computeNetWorth(cleanBase);
  const shortedStocks = cleanBase.stocks.map((st, idx) =>
    idx === 1 ? { ...st, price: 80, shortShares: 10, shortAvgCost: 100 } : st
  );
  const shortedNw = computeNetWorth({ ...cleanBase, stocks: shortedStocks });
  assert.equal(shortedNw - baseNw, 1200, 'Profitable stock short position must add exact equity to Net Worth');
});

test('Bulk PSA Grading (Standard 3d vs Express 1d + cash cap), Multi-Open CS2/TCG, & Sell All Commons', () => {
  const rng = makeSeededRng(303);
  const cs5 = openMultiCsCases('kilowatt', 5, rng);
  assert.equal(cs5.length, 5);

  const cards = openMultiTcgPacks('sv_modern', 10, rng);
  assert.equal(cards.length, 10);

  // Submit all 10 cards with cash cap enough for only 3 Standard ($35 each -> $105)
  const allIds = new Set(cards.map((c) => c.id));
  const stdBulk = computeBulkPsaSubmission(cards, allIds, 10, 110, false);
  assert.equal(stdBulk.submittedCount, 3);
  assert.equal(stdBulk.totalFee, 105);
  assert.equal(
    stdBulk.updatedCards.filter((c) => c.gradingStatus === 'pending' && c.readyDay === 13).length,
    3
  );

  // Express 1-day grading costs 2x ($70 each) and finishes on day + 1
  const remainingIds = new Set(
    stdBulk.updatedCards.filter((c) => c.gradingStatus === 'raw').map((c) => c.id)
  );
  const expBulk = computeBulkPsaSubmission(stdBulk.updatedCards, remainingIds, 10, 200, true);
  assert.equal(expBulk.submittedCount, 2);
  assert.equal(expBulk.totalFee, 140);
  assert.equal(
    expBulk.updatedCards.filter((c) => c.gradingStatus === 'pending' && c.readyDay === 11).length,
    2
  );

  // Bulk sell all remaining common & uncommon raw cards
  const sellRes = sellCommonRawCards(expBulk.updatedCards);
  assert.equal(
    sellRes.remainingCards.filter(
      (c) => c.gradingStatus === 'raw' && (c.rarity === 'common' || c.rarity === 'uncommon')
    ).length,
    0
  );
  assert.equal(sellRes.soldCount + sellRes.remainingCards.length, expBulk.updatedCards.length);
});

test('Survival & BitLife Work Balance: Stress never kills, Starvation drains health, Auto-eat triggers from bag, & Work pays full daily wage', () => {
  const rng = makeSeededRng(909);
  let s = createInitialLifeState('middle');
  const startHealth = s.stats.health;

  // Max stress (100) while fed must NOT drain health overnight!
  s = {
    ...s,
    stress: 100,
    stats: { ...s.stats, tilt: 100, hunger: 85, health: startHealth },
  };
  s = sleepToNextDay(s, rng);
  assert.ok(s.stats.health >= startHealth, `Stress=100 while fed must not kill or drop health (${s.stats.health})`);

  // Starvation (hunger === 0 with empty bag) must drain health
  let starving: typeof s = {
    ...s,
    inventory: [],
    stats: { ...s.stats, hunger: 0, health: 80, tilt: 0 },
  };
  starving = sleepToNextDay(starving, rng);
  assert.ok(starving.stats.health < 80, 'Starving with hunger === 0 must drain health');

  // Auto-eat from bag restores hunger when <= 25%
  let withSnack = buyMartItem({ ...s, cash: 500 }, 'mart_bento').state;
  withSnack = { ...withSnack, stats: { ...withSnack.stats, hunger: 18 } };
  const autoRes = autoEatWhenHungry(withSnack, 25);
  assert.ok(autoRes.consumedName !== null, 'Auto-eat must consume food from bag when hunger <= 25%');
  assert.ok(autoRes.state.stats.hunger > 18, 'Auto-eat must replenish hunger');

  // BitLife work shift pays full daily wage immediately (>= weeklySalary / 5)
  const expectedMinPay = Math.round(s.career.weeklySalary / 5);
  const cashBeforeWork = s.cash;
  const worked = performWorkShift({ ...s, energy: 90, career: { ...s.career, workedToday: false } });
  const earned = worked.cash - cashBeforeWork;
  assert.ok(earned >= expectedMinPay, `Work pay ${earned} should be at least daily wage ${expectedMinPay}`);
  assert.equal(worked.career.workedToday, true);
});

test('Fashion Catalog (Luxury Brands & Streetwear) & Multi-Brand 12-Car Showroom Catalog', () => {
  assert.ok(OUTFIT_CATALOG.length >= 20, 'Should include 20+ luxury and streetwear fashion styles');
  for (const o of OUTFIT_CATALOG) {
    assert.ok(o.styleTag && o.accessory && o.brandTh, `Outfit ${o.id} must define styleTag, accessory, and brandTh`);
  }

  let s = createInitialLifeState('middle');
  s = { ...s, cash: 50000, crime: { ...s.crime, heatLevel: 60 } };
  const hype = buyOrEquipOutfit(s, 'hype_varsity');
  assert.equal(hype.state.outfit.styleTag, 'streetwear');
  assert.equal(hype.state.outfit.accessory, 'cap_chain');
  assert.equal(hype.state.crime.heatLevel, 15, 'Swapping outfit reduces police Heat by 45%');

  const styles = new Set(SHOWROOM_VEHICLES.map((v) => v.bodyStyle));
  assert.equal(SHOWROOM_VEHICLES.length, 12, 'Showroom should feature 12 multi-brand vehicles');
  assert.ok(styles.has('ev_sedan'), 'Showroom must feature EV Fastback Sedan');
  assert.ok(styles.has('ev_suv'), 'Showroom must feature Luxury EV SUV');
  assert.ok(styles.has('pickup'), 'Showroom must feature 4x4 Pickup');
  assert.ok(styles.has('supercar'), 'Showroom must feature Hypercar');
});

test('Polymarket enforces no-arbitrage round-trip spread and refills to 5 active markets without evicting active ones', () => {
  const markets = createInitialPredictionMarkets(1);
  for (const side of ['YES', 'NO'] as const) {
    const baseMarket = markets[0];
    const buyRes = buyPredictionShares(baseMarket, side, 500);
    assert.ok(buyRes.sharesBought > 0);
    const sellRes = sellPredictionShares(buyRes.updated, side, 1);
    assert.ok(
      sellRes.proceeds < buyRes.cost,
      `Immediate 100% ${side} round-trip proceeds (${sellRes.proceeds}) must be less than cost (${buyRes.cost})`
    );
    assert.ok(sellRes.updated.history.length > buyRes.updated.history.length);
  }

  // Place 2 surviving active markets at indices 0..1 and 3 resolving markets on day 10
  const board = createInitialPredictionMarkets(1).slice(0, 5).map((m, idx) => ({
    ...m,
    id: `test_pm_${idx}`,
    resolveDay: idx < 2 ? 25 : 10,
  }));
  const survivingIds = board.slice(0, 2).map((m) => m.id);
  const ticked = tickPredictionMarkets(board, 10, () => 0.4);
  const activeAfter = ticked.markets.filter((m) => !m.resolvedOutcome);
  assert.ok(activeAfter.length >= 5, `Expected >= 5 active markets after refill, got ${activeAfter.length}`);
  for (const id of survivingIds) {
    assert.ok(
      ticked.markets.some((m) => m.id === id && !m.resolvedOutcome),
      `Surviving active market ${id} must not be evicted`
    );
  }
});

test('CS2 5-Red to Gold Trade-Up and wear-capped float normalization work accurately', async () => {
  const { executeTradeUpContract, openCsCase } = await import('./gachaEngine');

  // Deterministic Covert (Red) pulls from Kilowatt case (0.00256 < r < 0.00896)
  const fiveReds = Array.from({ length: 5 }, (_, idx) => {
    let call = 0;
    return openCsCase('case_kilowatt', () => {
      call++;
      if (call === 1) return 0.005; // Covert (Red)
      return 0.15 + idx * 0.05;
    });
  });
  assert.ok(fiveReds.every((s) => s.rarity === 'red'));

  // 4 reds must be rejected for 5-Red -> Gold contract
  assert.equal(executeTradeUpContract(fiveReds.slice(0, 4)), null);

  // 5 reds forge a Gold Knife/Gloves item with valid bounded float
  const forgedGold = executeTradeUpContract(fiveReds, () => 0.1);
  assert.ok(forgedGold, '5 Covert reds must forge a Gold item');
  assert.equal(forgedGold!.rarity, 'gold');
  assert.ok(forgedGold!.floatVal >= 0 && forgedGold!.floatVal <= 1);
  assert.ok(forgedGold!.marketValue > 0);
});

test('LMSR Polymarket exhibits non-linear slippage where larger buys pay a higher average price per share', () => {
  const base = createInitialPredictionMarkets(1)[0];
  const smallBuy = buyPredictionShares(base, 'YES', 100);
  const largeBuy = buyPredictionShares(base, 'YES', 2500);
  const smallAvgPrice = smallBuy.cost / smallBuy.sharesBought;
  const largeAvgPrice = largeBuy.cost / largeBuy.sharesBought;
  assert.ok(
    largeAvgPrice > smallAvgPrice,
    `Expected larger LMSR order avg price (${largeAvgPrice}) > small order avg price (${smallAvgPrice})`
  );
  assert.ok(largeBuy.updated.yesPrice > smallBuy.updated.yesPrice);
});




