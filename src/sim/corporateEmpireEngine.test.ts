import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialStocks,
  executeMarketImpactBuy,
  executeMarketImpactSell,
  formatCompactShares,
  healAndSyncStocks,
  tickStocksAndOptions,
} from './marketEngine';
import {
  createDealNegotiationSession,
  executeCorporateFinanceAction,
  FOOTBALL_TRANSFER_MARKET,
  getOwnershipProfile,
  launchCustomCarModel,
  launchRealEstateProject,
  settleAcceptedOtcDeal,
  signFootballTransfer,
  simulateFootballMatchday,
  submitDealOffer,
  upgradeFootballStadium,
} from './corporateEmpireEngine';

function makeSeededRng(seed = 42): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('500-tick stock simulation never collapses to -99% and resets prevClose each day', () => {
  const rng = makeSeededRng(1337);
  let stocks = createInitialStocks();
  assert.ok(stocks.length >= 35, 'Should include all original + automaker + realestate + football stocks');

  // Verify Thai SET prices are realistic USD equivalents (~$0.99 for PTT = ฿34.65)
  const ptt = stocks.find((s) => s.symbol === 'PTT');
  assert.ok(ptt && ptt.price < 2 && ptt.currency === 'THB', 'PTT should be ~$0.99 USD (~฿34.65)');

  for (let tick = 1; tick <= 500; tick++) {
    const day = 1 + Math.floor(tick / 12);
    const hour = 9 + (tick % 12);
    const res = tickStocksAndOptions(stocks, [], day, hour, rng);
    stocks = res.stocks;
  }

  for (const s of stocks) {
    const fair = s.fairValue ?? s.price;
    assert.ok(
      s.price >= fair * 0.22,
      `${s.symbol} crashed unrealistically to ${s.price} vs fairValue ${fair}`
    );
    const dailyChg = Math.abs((s.price - s.prevClose) / Math.max(0.01, s.prevClose));
    assert.ok(
      dailyChg <= 0.30,
      `${s.symbol} daily change exceeded circuit breaker: ${(dailyChg * 100).toFixed(1)}%`
    );
  }
});

test('healAndSyncStocks recovers legacy -99% crashed saves and merges new football/auto stocks', () => {
  const legacy = createInitialStocks()
    .filter((s) => s.symbol === 'NVDAX' || s.symbol === 'PTT')
    .map((s) =>
      s.symbol === 'NVDAX'
        ? { ...s, price: 0.0001, prevClose: 142, sharesOwned: 10 }
        : { ...s, price: 34.5, prevClose: 34.5, sharesOwned: 20 }
    );

  const healed = healAndSyncStocks(legacy);
  const nvda = healed.find((s) => s.symbol === 'NVDAX')!;
  const ptt = healed.find((s) => s.symbol === 'PTT')!;
  const madrid = healed.find((s) => s.symbol === 'MADRID');

  assert.ok(nvda.price > 100, 'Crashed NVDAX must be restored to realistic price');
  assert.equal(nvda.sharesOwned, 10, 'Player sharesOwned must be preserved');
  assert.ok(ptt.price < 2, 'Legacy 35x overpriced Thai PTT must be healed to USD equivalent');
  assert.ok(madrid && madrid.sector === 'football', 'New football club stocks must be merged in');
});

test('real market-impact buying squeezes price, 100% locks monopoly floor, and 1-share drip-sell spikes price further', () => {
  const rng = makeSeededRng(99);
  const stocks = createInitialStocks();
  let stock = stocks.find((s) => s.symbol === 'SIAMFC')!;
  const initialPrice = stock.price;
  const totalShares = stock.totalShares!;

  // 1. Buy ~60% of the club -> price must rise & unlock CEO status
  const buy1 = executeMarketImpactBuy(stock, totalShares * initialPrice * 0.72, rng);
  assert.ok(buy1.updatedStock.price > initialPrice * 1.15, 'Large open-market sweep must push price up');
  assert.equal(getOwnershipProfile(buy1.updatedStock).isCeo, true, 'Holding >= 51% must grant CEO/Chairman');
  stock = buy1.updatedStock;

  // 2. Sweep remaining float to 100% Monopoly
  const buy2 = executeMarketImpactBuy(stock, totalShares * stock.price * 2.0, rng);
  assert.equal(buy2.reachedMonopoly, true, 'Sweeping remaining float must reach 100% monopoly');
  assert.equal(buy2.updatedStock.publicFloat, 0, 'Public float must be 0 at 100% ownership');
  stock = buy2.updatedStock;

  // 3. Tick market while holding 100% -> price must NOT crash and pentUpDemand must grow
  const lockedPriceBefore = stock.price;
  const pentUpBefore = stock.pentUpDemand ?? 0;
  for (let i = 0; i < 6; i++) {
    const t = tickStocksAndOptions([stock], [], 2 + i, 12, rng);
    stock = t.stocks[0];
  }
  assert.ok(stock.price >= lockedPriceBefore, 'Monopoly 100% price must remain locked/steady without external dumps');
  assert.ok((stock.pentUpDemand ?? 0) > pentUpBefore, 'Pent-up institutional demand must build while cornered');

  // 4. Drip-sell just 1 share while cornered -> Scarcity Price Discovery pushes price UP!
  const priceBeforeDrip = stock.price;
  const drip = executeMarketImpactSell(stock, 1, rng);
  assert.equal(drip.triggeredScarcitySpike, true, 'Selling 1 share while cornered with demand must trigger scarcity spike');
  assert.ok(drip.updatedStock.price > priceBeforeDrip, 'Scarcity drip-sell must push market price HIGHER');

  // 5. Heavy dump of 40% -> pulls price down naturally
  const dump = executeMarketImpactSell(drip.updatedStock, totalShares * 0.4, rng);
  assert.equal(dump.triggeredScarcitySpike, false);
  assert.ok(dump.updatedStock.price < drip.updatedStock.price, 'Heavy 40% dump must pull price down');
});

test('executive boardroom OTC negotiation handles counter-offers, walk-outs, and discount block settlement', () => {
  const stocks = createInitialStocks();
  const stock = stocks.find((s) => s.symbol === 'MODENX')!;
  const session0 = createDealNegotiationSession(stock, 'otc_discount_buy');
  assert.equal(session0.status, 'open');
  assert.ok(session0.counterparty.portraitUrl.startsWith('/src/assets/images/exec_'));

  // Insulting lowball (-45%) triggers counter-offer and drains patience
  const session1 = submitDealOffer(session0, {
    offerPriceUsd: stock.price * 0.55,
    tactic: 'liquidity_pressure',
    sweeteners: { allCashUpfront: false, keepChairmanSeat: false, lockup30Days: false },
  });
  assert.ok(session1.patience < session0.patience, 'Lowball must drain counterparty patience');
  assert.ok(session1.status === 'open' || session1.status === 'walked_away');

  // Reasonable negotiated discount with all-cash + lockup sweeteners closes deal!
  const fresh = createDealNegotiationSession(stock, 'otc_discount_buy');
  const accepted = submitDealOffer(fresh, {
    offerPriceUsd: stock.price * 0.85,
    tactic: 'all_cash_fast',
    sweeteners: { allCashUpfront: true, keepChairmanSeat: true, lockup30Days: true },
  });
  assert.equal(accepted.status, 'accepted', 'Fair OTC offer with sweeteners must close deal');

  const settled = settleAcceptedOtcDeal(stock, accepted, 15_000_000_000);
  assert.equal(settled.ok, true);
  assert.ok(settled.updatedStock.sharesOwned >= fresh.targetShares);
  assert.ok(settled.cashDeltaUsd < 0);
});

test('CEO studios (Automaker Car Design, Real Estate Project, Football Club, Corporate Finance) mutate company state cleanly', () => {
  const rng = makeSeededRng(777);
  const stocks = createInitialStocks();

  // Automaker Car Design Studio
  const modenxBase = stocks.find((s) => s.symbol === 'MODENX')!;
  const modenx = { ...modenxBase, sharesOwned: Math.round((modenxBase.totalShares ?? 100000) * 0.6) };
  const carRes = launchCustomCarModel(
    modenx,
    {
      modelNameTh: 'Modena Siam V12 GT',
      bodyStyle: 'supercar',
      fuelType: 'hybrid',
      drivetrain: 'awd',
      horsepower: 1120,
      weightKg: 1420,
      downforce: 92,
      colorHex: '#dc2626',
      retailPriceThb: 38000000,
    },
    5,
    rng
  );
  assert.ok(carRes.product.carBlueprint && carRes.product.carBlueprint.horsepower === 1120);
  assert.ok(carRes.updatedStock.price > modenx.price);

  // Real Estate Studio
  const siamdevBase = stocks.find((s) => s.symbol === 'SIAMDEV')!;
  const siamdev = { ...siamdevBase, sharesOwned: Math.round((siamdevBase.totalShares ?? 100000) * 0.6) };
  const reRes = launchRealEstateProject(
    siamdev,
    {
      projectNameTh: 'Siam Riverside Penthouse',
      propertyType: 'condo',
      districtTh: 'สาทร–เจ้าพระยา',
      units: 80,
      luxuryGrade: 3,
      unitPriceThb: 18500000,
    },
    5,
    rng
  );
  assert.ok(reRes.presaleProfitUsd > 0);
  assert.ok(reRes.updatedStock.fairValue! > siamdev.fairValue!);

  // Football Club Chairman Studio
  const clubBase = stocks.find((s) => s.symbol === 'SIAMFC')!;
  const club = { ...clubBase, sharesOwned: Math.round((clubBase.totalShares ?? 100000) * 0.6) };
  const signed = signFootballTransfer(club, FOOTBALL_TRANSFER_MARKET[0], 5, rng);
  assert.ok(signed.updatedStock.footballState!.squadRating > club.footballState!.squadRating);
  const stadium = upgradeFootballStadium(signed.updatedStock, rng);
  assert.ok(stadium.updatedStock.footballState!.stadiumCapacity > club.footballState!.stadiumCapacity);
  const match = simulateFootballMatchday(stadium.updatedStock, rng);
  assert.ok(match.matchRevenueUsd > 0);

  // Corporate Finance Dividend
  const div = executeCorporateFinanceAction(match.updatedStock, 'special_dividend', rng);
  assert.ok(div.cashDeltaUsd > 0, 'Special dividend must pay real cash to player');
});

test('stocks carry realistic real-world shares outstanding (billions for mega-caps) and migrate legacy low-share saves', () => {
  const stocks = createInitialStocks();
  const nvda = stocks.find((s) => s.symbol === 'NVDAX')!;
  const aapl = stocks.find((s) => s.symbol === 'AAPLX')!;
  const ptt = stocks.find((s) => s.symbol === 'PTT')!;
  const delta = stocks.find((s) => s.symbol === 'DELTA')!;
  const aot = stocks.find((s) => s.symbol === 'AOT')!;

  assert.ok((nvda.totalShares ?? 0) > 20_000_000_000, `NVDAX must have >20B shares, got ${nvda.totalShares}`);
  assert.ok((aapl.totalShares ?? 0) > 14_000_000_000, `AAPLX must have >14B shares, got ${aapl.totalShares}`);
  assert.ok((ptt.totalShares ?? 0) > 25_000_000_000, `PTT must have >25B shares, got ${ptt.totalShares}`);
  assert.ok((delta.totalShares ?? 0) > 10_000_000_000, `DELTA must have >10B shares, got ${delta.totalShares}`);
  assert.ok((aot.totalShares ?? 0) > 12_000_000_000, `AOT must have >12B shares, got ${aot.totalShares}`);
  assert.equal(formatCompactShares(24_507_042_254), '24.51B');
  assert.equal(formatCompactShares(180_803_571), '180.80M');

  // Legacy save with fake 1,200,000 totalShares must upgrade to real ~24.5B shares while keeping player sharesOwned
  const legacySave = [{ ...nvda, totalShares: 1_200_000, publicFloat: 1_199_990, sharesOwned: 10 }];
  const migrated = healAndSyncStocks(legacySave).find((s) => s.symbol === 'NVDAX')!;
  assert.ok((migrated.totalShares ?? 0) > 20_000_000_000, 'Legacy low share count must migrate to real-world scale');
  assert.equal(migrated.sharesOwned, 10, 'Player owned share count must stay exact after migration');
  assert.equal(migrated.publicFloat, migrated.totalShares! - 10, 'Public float must recalculate cleanly');
});
