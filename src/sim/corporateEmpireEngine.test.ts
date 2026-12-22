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
import { StockAsset } from './types';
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

  // 4. Drip-sell just 1 share while cornered on a fresh day -> Scarcity Price Discovery nudges price UP modestly
  const priceBeforeDrip = stock.price;
  const drip = executeMarketImpactSell(stock, 1, rng, 10);
  assert.equal(drip.triggeredScarcitySpike, true, 'Selling 1 share while cornered with demand must trigger scarcity spike');
  assert.ok(drip.updatedStock.price > priceBeforeDrip, 'Scarcity drip-sell must push market price HIGHER');
  assert.ok(drip.updatedStock.price <= priceBeforeDrip * 1.03, 'Scarcity drip-sell must stay capped to realistic single-day gain');

  // 4b. Second drip-sell on the SAME day must NOT trigger another scarcity spike
  const dripSameDay = executeMarketImpactSell(drip.updatedStock, 1, rng, 10);
  assert.equal(dripSameDay.triggeredScarcitySpike, false, 'Cannot spam 1-share drip-sell multiple times on same day');

  // 5. Heavy dump of 40% -> pulls price down naturally
  const dump = executeMarketImpactSell(drip.updatedStock, totalShares * 0.4, rng, 11);
  assert.equal(dump.triggeredScarcitySpike, false);
  assert.ok(dump.updatedStock.price < drip.updatedStock.price, 'Heavy 40% dump must pull price down');
});

test('executive boardroom OTC negotiation handles counter-offers, walk-outs, and realistic lock-up settlement', () => {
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

  // Realistic negotiated Private Placement (-4.5% with all-cash + 30d lockup) closes deal!
  const fresh = createDealNegotiationSession(stock, 'otc_discount_buy');
  const accepted = submitDealOffer(fresh, {
    offerPriceUsd: stock.price * 0.955,
    tactic: 'all_cash_fast',
    sweeteners: { allCashUpfront: true, keepChairmanSeat: true, lockup30Days: true },
  });
  assert.equal(accepted.status, 'accepted', 'Realistic OTC private placement (-4.5%) with sweeteners must close deal');
  assert.equal(accepted.agreedLockupDays, 30, 'Lock-up sweetener must enforce 30-day lock-up');

  const settled = settleAcceptedOtcDeal(stock, accepted, 15_000_000_000, Math.random, 5);
  assert.equal(settled.ok, true);
  assert.ok(settled.updatedStock.sharesOwned >= fresh.targetShares);
  assert.ok(settled.cashDeltaUsd < 0);
  assert.equal(settled.updatedStock.price, stock.price, 'Private placement buy must NOT pump open-market price');
  assert.equal(settled.updatedStock.lockupUntilDay, 35, 'Shares must be locked for 30 days');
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
  assert.equal(carRes.ok, true);
  assert.ok(carRes.product && carRes.product.carBlueprint && carRes.product.carBlueprint.horsepower === 1120);
  assert.ok(carRes.updatedStock.price > modenx.price);

  // Real Estate Studio (now requires real upfront devCostUsd and credits profit to corporate treasury)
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
      unitPriceThb: 24500000,
    },
    5,
    rng
  );
  assert.equal(reRes.ok, true);
  assert.ok(reRes.devCostUsd > 1_000_000, 'Real estate project must require real upfront construction capital');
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

  // Corporate Finance Dividend (pays from real treasury and adjusts price ex-dividend)
  const div = executeCorporateFinanceAction(match.updatedStock, 'special_dividend', rng, 5);
  assert.equal(div.ok, true);
  assert.ok(div.cashDeltaUsd > 0, 'Special dividend must pay real cash to player');
  assert.ok(div.updatedStock.price <= match.updatedStock.price, 'Ex-dividend price must not jump higher');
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

// ---------------------------------------------------------------------------
// ANTI-EXPLOIT & NO-ARBITRAGE VERIFICATION SUITE
// ---------------------------------------------------------------------------

test('ANTI-EXPLOIT: open-market Buy -> immediate Sell (lump-sum & micro-sells) ALWAYS loses spread + fees', () => {
  const rng = makeSeededRng(2026);
  const stocks = createInitialStocks();
  const testSymbols = ['NVDAX', 'PTT', 'SIAMFC', 'BIOX'];

  for (const sym of testSymbols) {
    const base = stocks.find((s) => s.symbol === sym)!;
    for (const budget of [2_000, 150_000, 2_500_000]) {
      // 1. Lump-sum Buy -> Immediate Sell
      const buy = executeMarketImpactBuy(base, budget, rng);
      assert.ok(buy.sharesBought > 0);
      assert.ok(
        buy.updatedStock.price < buy.avgFillPrice,
        `${sym} ($${budget}): resting market price (${buy.updatedStock.price}) must be strictly below avgFillPrice (${buy.avgFillPrice})`
      );

      const sellAll = executeMarketImpactSell(buy.updatedStock, buy.sharesBought, rng, 1);
      assert.ok(
        sellAll.proceedsUsd < buy.actualCostUsd,
        `${sym} ($${budget}) lump-sum round-trip printed money! cost=${buy.actualCostUsd}, proceeds=${sellAll.proceedsUsd}`
      );

      // 2. Buy -> Split into 15 micro-sells (defeats temporary-impact splitting exploits)
      let curStock = buy.updatedStock;
      let totalMicroProceeds = 0;
      const chunk = buy.sharesBought / 15;
      for (let i = 0; i < 15; i++) {
        const qty = i === 14 ? curStock.sharesOwned : chunk;
        const micro = executeMarketImpactSell(curStock, qty, rng, 1);
        totalMicroProceeds += micro.proceedsUsd;
        curStock = micro.updatedStock;
      }
      assert.ok(
        totalMicroProceeds < buy.actualCostUsd,
        `${sym} ($${budget}) 15x micro-sell split printed money! cost=${buy.actualCostUsd}, proceeds=${totalMicroProceeds}`
      );
    }
  }

  // Small $2,000 retail buy on mega-cap NVDAX must not trigger fake 0.05% price floor pump
  const nvda = stocks.find((s) => s.symbol === 'NVDAX')!;
  const retailBuy = executeMarketImpactBuy(nvda, 2_000, rng);
  const retailMovePct = ((retailBuy.updatedStock.price - nvda.price) / nvda.price) * 100;
  assert.ok(retailMovePct < 0.01, `Retail $2k NVDAX order moved price too much: ${retailMovePct.toFixed(4)}%`);
});

test('ANTI-EXPLOIT: OTC cannot be used to pump money (discount cap, lock-up, takeover premium, exit discount, cooldown)', () => {
  const rng = makeSeededRng(3030);
  const stocks = createInitialStocks();
  const base = stocks.find((s) => s.symbol === 'SIAMFC')!;

  // 1. OTC private placement rejects deep discounts (>6%)
  const otcBuySess = createDealNegotiationSession(base, 'otc_discount_buy');
  const rejectedDeep = submitDealOffer(otcBuySess, {
    offerPriceUsd: base.price * 0.90,
    tactic: 'final_ultimatum',
    sweeteners: { allCashUpfront: true, keepChairmanSeat: true, lockup30Days: true },
  });
  assert.notEqual(rejectedDeep.status, 'accepted', 'OTC private placement must reject -10% discount');

  // 2. Tiny 1-share OTC block is rejected at settlement
  const tinySess = createDealNegotiationSession(base, 'otc_discount_buy', 1);
  const tinyAcc = submitDealOffer(tinySess, {
    offerPriceUsd: base.price * 0.99,
    tactic: 'all_cash_fast',
    sweeteners: { allCashUpfront: true, keepChairmanSeat: false, lockup30Days: false },
  });
  assert.equal(tinyAcc.status, 'accepted');
  const tinySettled = settleAcceptedOtcDeal(base, tinyAcc, 10_000_000, rng, 1);
  assert.equal(tinySettled.ok, false, 'Tiny 1-share OTC block below minimum notional must be rejected');

  // 3. Valid OTC Private Placement locks shares & blocks both open-market sell and OTC exit sell until expiry
  const validSess = createDealNegotiationSession(base, 'otc_discount_buy');
  const validAcc = submitDealOffer(validSess, {
    offerPriceUsd: base.price * 0.96,
    tactic: 'all_cash_fast',
    sweeteners: { allCashUpfront: true, keepChairmanSeat: false, lockup30Days: false },
  });
  assert.equal(validAcc.status, 'accepted');
  const settled = settleAcceptedOtcDeal(base, validAcc, 500_000_000, rng, 2);
  assert.equal(settled.ok, true);
  assert.ok((settled.advisoryFeeUsd ?? 0) > 0, 'Must charge 0.5% advisory fee');

  // Immediate open-market sell must be BLOCKED by lock-up
  const blockedOpenSell = executeMarketImpactSell(settled.updatedStock, 100, rng, 5);
  assert.equal(blockedOpenSell.lockedBlocked, true, 'Locked OTC shares cannot be sold on open market before expiry');
  assert.equal(blockedOpenSell.sharesSold, 0);

  // Immediate OTC block_exit_sell must ALSO be blocked (by cooldown & lock-up)
  const exitSess = createDealNegotiationSession(settled.updatedStock, 'block_exit_sell', 100);
  // Check block_exit_sell NEVER accepts above-market offers!
  const aboveMktExit = submitDealOffer(exitSess, {
    offerPriceUsd: settled.updatedStock.price * 1.01,
    tactic: 'final_ultimatum',
    sweeteners: { allCashUpfront: true, keepChairmanSeat: true, lockup30Days: true },
  });
  assert.notEqual(aboveMktExit.status, 'accepted', 'OTC block_exit_sell must NEVER pay above market price');

  const realisticExit = submitDealOffer(exitSess, {
    offerPriceUsd: settled.updatedStock.price * 0.94,
    tactic: 'all_cash_fast',
    sweeteners: { allCashUpfront: true, keepChairmanSeat: false, lockup30Days: false },
  });
  assert.equal(realisticExit.status, 'accepted');
  const blockedOtcExit = settleAcceptedOtcDeal(settled.updatedStock, realisticExit, 500_000_000, rng, 10);
  assert.equal(blockedOtcExit.ok, false, 'Locked OTC shares cannot be exited via OTC before lock-up expires');

  // After lock-up expires (day >= 16), selling works cleanly
  const unlockedSell = executeMarketImpactSell(settled.updatedStock, 100, rng, 16);
  assert.equal(unlockedSell.lockedBlocked, false);
  assert.equal(unlockedSell.sharesSold, 100);

  // 4. Takeover Close requires Control Premium (> market price) and rejects discounts
  const takeoverSess = createDealNegotiationSession(base, 'takeover_close');
  const discountedTakeover = submitDealOffer(takeoverSess, {
    offerPriceUsd: base.price * 0.99,
    tactic: 'final_ultimatum',
    sweeteners: { allCashUpfront: true, keepChairmanSeat: true, lockup30Days: true },
  });
  assert.notEqual(discountedTakeover.status, 'accepted', 'Takeover Close must require control premium above market');
});

test('ANTI-EXPLOIT: CEO dividend, buyback, real estate, and intraday pentUpDemand cannot print free infinite money', () => {
  const rng = makeSeededRng(4040);
  const stocks = createInitialStocks();
  const base = stocks.find((s) => s.symbol === 'SIAMDEV')!;
  const ceoStock = {
    ...base,
    sharesOwned: Math.round((base.totalShares ?? 100000) * 0.8),
    publicFloat: Math.round((base.totalShares ?? 100000) * 0.2),
    quarterlyProfitUsd: 200_000,
  };

  // 1. Special Dividend works once, drops price ex-dividend, then hits 7-day cooldown
  const div1 = executeCorporateFinanceAction(ceoStock, 'special_dividend', rng, 10);
  assert.equal(div1.ok, true);
  assert.ok(div1.cashDeltaUsd > 0);
  assert.ok(div1.updatedStock.quarterlyProfitUsd! < ceoStock.quarterlyProfitUsd);

  const divCooldown = executeCorporateFinanceAction(div1.updatedStock, 'special_dividend', rng, 12);
  assert.equal(divCooldown.ok, false, 'Special dividend must enforce 7-day cooldown');
  assert.equal(divCooldown.cashDeltaUsd, 0);

  // Empty treasury cannot print $50k floor dividends
  const emptyTreasury = { ...ceoStock, quarterlyProfitUsd: 0 };
  const divEmpty = executeCorporateFinanceAction(emptyTreasury, 'special_dividend', rng, 20);
  assert.equal(divEmpty.ok, false, 'Empty corporate treasury cannot pay free special dividends');
  assert.equal(divEmpty.cashDeltaUsd, 0);

  // 2. Share Buyback spends real corporate treasury & enforces cooldown
  const bb1 = executeCorporateFinanceAction(ceoStock, 'share_buyback', rng, 10);
  assert.equal(bb1.ok, true);
  assert.ok(bb1.updatedStock.quarterlyProfitUsd! < ceoStock.quarterlyProfitUsd, 'Buyback must spend real corporate treasury');
  const bbCooldown = executeCorporateFinanceAction(bb1.updatedStock, 'share_buyback', rng, 11);
  assert.equal(bbCooldown.ok, false, 'Share buyback must enforce 7-day cooldown');

  // 3. Real estate launch enforces 7-day cooldown & requires upfront devCostUsd
  const re1 = launchRealEstateProject(
    ceoStock,
    {
      projectNameTh: 'Siam Tower',
      propertyType: 'condo',
      districtTh: 'สาทร',
      units: 50,
      luxuryGrade: 2,
      unitPriceThb: 10_000_000,
    },
    10,
    rng
  );
  assert.equal(re1.ok, true);
  assert.ok(re1.devCostUsd > 1_000_000);
  const re2 = launchRealEstateProject(
    re1.updatedStock,
    {
      projectNameTh: 'Siam Tower 2',
      propertyType: 'condo',
      districtTh: 'สาทร',
      units: 50,
      luxuryGrade: 2,
      unitPriceThb: 10_000_000,
    },
    12,
    rng
  );
  assert.equal(re2.ok, false, 'Real estate launch must enforce 7-day cooldown');

  // 4. Intraday same-day ticks must NOT refill pentUpDemand infinitely
  let s: StockAsset = {
    ...ceoStock,
    sharesOwned: ceoStock.totalShares!,
    publicFloat: 0,
    pentUpDemand: 20,
    lastCloseDay: 10,
    lastDividendDay: 10,
  };
  for (let h = 10; h <= 16; h++) {
    s = tickStocksAndOptions([s], [], 10, h, rng).stocks[0];
  }
  assert.equal(s.pentUpDemand, 20, 'Same-day intraday ticks must not refill pentUpDemand');
});
