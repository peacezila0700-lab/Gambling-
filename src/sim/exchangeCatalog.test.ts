import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateLotOrder,
  computePositionPnlThb,
  EXCHANGE_CATALOG,
  findExchangeAsset,
  getLiveAssetQuote,
  mortgageOwnedProperty,
  mortgageOwnedVehicle,
  redeemMortgagedAsset,
  sellOwnedProperty,
  sellOwnedVehicle,
  transferWebWallet,
} from './exchangeCatalog';
import { createInitialGameState } from '../state/gameState';

test('EXCHANGE_CATALOG contains at least 1,000 unique tradeable pairs across categories', () => {
  assert.ok(EXCHANGE_CATALOG.length >= 1000, `Expected >= 1000 pairs, got ${EXCHANGE_CATALOG.length}`);
  const uniqueSymbols = new Set(EXCHANGE_CATALOG.map((a) => a.symbol));
  assert.equal(uniqueSymbols.size, EXCHANGE_CATALOG.length);
  assert.equal(findExchangeAsset('BTC/USDT').symbol, 'BTC/USDT');
  assert.equal(findExchangeAsset('XAU/USD').symbol, 'XAU/USD');
  assert.equal(findExchangeAsset('PTT.BK').symbol, 'PTT.BK');
  for (const sym of ['AVGO', 'JPM', 'V', 'COST', 'COIN', 'PTTEP.BK', 'BBL.BK', 'CPN.BK', 'MINT.BK', 'SCC.BK']) {
    assert.equal(findExchangeAsset(sym).symbol, sym, `Expected real flagship ticker ${sym} in EXCHANGE_CATALOG`);
  }
});

test('Lot size calculation and isolated-margin PnL math work accurately', () => {
  const btc = findExchangeAsset('BTC/USDT');
  const quote = getLiveAssetQuote(btc, 10);
  assert.ok(quote.priceUsd > 0 && quote.askUsd > quote.bidUsd);

  const ord = calculateLotOrder({
    priceUsd: 90000,
    lotSize: 0.1,
    contractUnits: 1,
    leverage: 100,
    side: 'long',
  });
  assert.equal(ord.units, 0.1);
  assert.equal(ord.notionalUsd, 9000);
  assert.ok(ord.requiredMarginThb > 0);
  assert.ok(ord.liquidationPriceUsd < 90000);

  const pos = {
    positionId: 'p1',
    symbol: 'BTC/USDT',
    name: 'Bitcoin',
    side: 'long' as const,
    lots: 0.1,
    contractUnits: 1,
    leverage: 100,
    entryPrice: 90000,
    marginThb: ord.requiredMarginThb,
    openedDay: 1,
  };
  const gain = computePositionPnlThb(pos, 91000);
  assert.equal(gain, Math.round(1000 * 0.1 * 35)); // +$100 = +฿3,500
  const maxLoss = computePositionPnlThb(pos, 10000);
  assert.equal(maxLoss, -ord.requiredMarginThb); // isolated margin floor
});

test('Separate Web Wallets strictly require deposit and allow clean withdraw', () => {
  const s0 = { ...createInitialGameState('office_salary'), cashThb: 50000 };
  const dep = transferWebWallet(s0, 'casino', 'deposit', 12000);
  assert.equal(dep.ok, true);
  assert.equal(dep.state.cashThb, 38000);
  assert.equal(dep.state.casinoWalletThb, 12000);
  assert.equal(dep.state.exchangeWalletThb, 0);

  const over = transferWebWallet(dep.state, 'casino', 'withdraw', 20000);
  assert.equal(over.ok, false);

  const wd = transferWebWallet(dep.state, 'casino', 'withdraw', 5000);
  assert.equal(wd.ok, true);
  assert.equal(wd.state.cashThb, 43000);
  assert.equal(wd.state.casinoWalletThb, 7000);
});

test('Direct car & property mortgage, redemption, and resale work cleanly', () => {
  const s0 = createInitialGameState('tycoon_heir');
  const carId = s0.vehicles[0].instanceId;

  // Mortgage car -> instant cash, blocks resale until redeemed
  const mCar = mortgageOwnedVehicle(s0, carId);
  assert.equal(mCar.ok, true);
  assert.ok(mCar.state.cashThb > s0.cashThb);
  assert.equal(sellOwnedVehicle(mCar.state, carId).ok, false);

  // Redeem car mortgage -> then sell car cleanly
  const mortId = mCar.state.mortgagedAssets![0].mortgageId;
  const redeemed = redeemMortgagedAsset(mCar.state, mortId);
  assert.equal(redeemed.ok, true);
  assert.equal(redeemed.state.mortgagedAssets!.length, 0);

  const soldCar = sellOwnedVehicle(redeemed.state, carId);
  assert.equal(soldCar.ok, true);
  assert.equal(soldCar.state.vehicles.some((v) => v.instanceId === carId), false);

  // Owned property mortgage + redeem + sell
  const ownedProp = s0.realEstates.find((p) => p.owned);
  assert.ok(ownedProp, 'tycoon_heir starts with owned property');
  const mProp = mortgageOwnedProperty(s0, ownedProp!.propertyId);
  assert.equal(mProp.ok, true);
  assert.ok(mProp.state.cashThb > s0.cashThb);

  const fundedForRedeem = {
    ...mProp.state,
    cashThb: mProp.state.mortgagedAssets![0].redeemCostThb + 50_000,
  };
  const rProp = redeemMortgagedAsset(fundedForRedeem, mProp.state.mortgagedAssets![0].mortgageId);
  assert.equal(rProp.ok, true);

  const soldProp = sellOwnedProperty(rProp.state, ownedProp!.propertyId);
  assert.equal(soldProp.ok, true);
  assert.ok(soldProp.state.realEstates.length >= 1);
});

test('all 9 origin starting vehicles resolve in VEHICLE_CATALOG and stolen cars cannot be resold', async () => {
  const { THAI_ORIGINS } = await import('../data/origins');
  const { VEHICLE_CATALOG } = await import('../data/vehicles');
  const { estimateVehicleMarketValueThb, sellOwnedVehicle } = await import('./exchangeCatalog');
  const { createInitialGameState } = await import('../state/gameState');

  for (const origin of THAI_ORIGINS) {
    if (origin.startingVehicle) {
      const cat = VEHICLE_CATALOG.find((v) => v.modelId === origin.startingVehicle?.modelId);
      assert.ok(cat, `Missing catalog vehicle for ${origin.id}: ${origin.startingVehicle.modelId}`);
    }
  }

  const tycoon = createInitialGameState('tycoon_heir');
  assert.equal(tycoon.vehicles[0].modelId, 'lambo_revuelto');
  const tycoonCarVal = estimateVehicleMarketValueThb(tycoon, tycoon.vehicles[0].instanceId);
  assert.ok(tycoonCarVal > 25_000_000, `Expected Lambo Revuelto value > 25M, got ${tycoonCarVal}`);

  const porscheOrigin = THAI_ORIGINS.find((o) => o.startingVehicle?.modelId === 'porsche_911_gt3');
  assert.ok(porscheOrigin, 'Expected an origin starting with porsche_911_gt3');
  const porscheState = createInitialGameState(porscheOrigin.id);
  const porscheVal = estimateVehicleMarketValueThb(porscheState, porscheState.vehicles[0].instanceId);
  assert.ok(porscheVal > 15_000_000, `Expected Porsche 911 GT3 value > 15M, got ${porscheVal}`);

  const stolenCarState = {
    ...tycoon,
    vehicles: [
      {
        ...tycoon.vehicles[0],
        instanceId: 'stolen_hotwire_1',
        stolen: true,
      },
    ],
  };
  const sellRes = sellOwnedVehicle(stolenCarState, 'stolen_hotwire_1');
  assert.equal(sellRes.ok, false);
});

test('whale notionals clamp leverage per bracket and evaluateExchangeLiquidations catches long/short liquidations', async () => {
  const { calculateLotOrder, evaluateExchangeLiquidations, transferWebWallet } = await import('./exchangeCatalog');
  const { getLeverageBracketForNotional, PERP_LEVERAGE_BRACKETS } = await import('./marketRealism');
  const { createInitialGameState } = await import('../state/gameState');

  // $9.5M notional falls in Tier 4 (<= $20M) and clamps 100x leverage -> 20x
  const whale = calculateLotOrder({
    priceUsd: 95_000,
    lotSize: 100,
    contractUnits: 1,
    leverage: 100,
    side: 'long',
  });
  const expectedBracket = getLeverageBracketForNotional(whale.notionalUsd);
  assert.equal(whale.effectiveLeverage, Math.min(100, expectedBracket.maxLeverage));
  assert.equal(whale.effectiveLeverage, 20);

  // >$100M mega-whale order hits Tier 6 cap (5x)
  const megaWhale = calculateLotOrder({
    priceUsd: 1_500_000,
    lotSize: 100,
    contractUnits: 1,
    leverage: 100,
    side: 'long',
  });
  const topBracket = PERP_LEVERAGE_BRACKETS[PERP_LEVERAGE_BRACKETS.length - 1];
  assert.equal(megaWhale.effectiveLeverage, topBracket.maxLeverage);
  assert.equal(megaWhale.effectiveLeverage, 5);

  const positions = [
    {
      positionId: 'long_hit',
      symbol: 'BTC/USDT',
      name: 'Bitcoin',
      side: 'long' as const,
      lots: 0.1,
      contractUnits: 1,
      leverage: 50,
      entryPrice: 95_000,
      marginThb: 6_650,
      openedDay: 1,
      liquidationPriceUsd: 93_500,
    },
    {
      positionId: 'short_hit',
      symbol: 'ETH/USDT',
      name: 'Ethereum',
      side: 'short' as const,
      lots: 1,
      contractUnits: 1,
      leverage: 25,
      entryPrice: 3_000,
      marginThb: 4_200,
      openedDay: 1,
      liquidationPriceUsd: 3_110,
    },
    {
      positionId: 'long_safe',
      symbol: 'SOL/USDT',
      name: 'Solana',
      side: 'long' as const,
      lots: 1,
      contractUnits: 10,
      leverage: 10,
      entryPrice: 200,
      marginThb: 7_000,
      openedDay: 1,
      liquidationPriceUsd: 181,
    },
  ];
  const marks: Record<string, number> = {
    'BTC/USDT': 93_000,
    'ETH/USDT': 3_150,
    'SOL/USDT': 205,
  };
  const { surviving, liquidated } = evaluateExchangeLiquidations(positions, (sym) => marks[sym]);
  assert.deepEqual(
    liquidated.map((p) => p.positionId).sort(),
    ['long_hit', 'short_hit']
  );
  assert.deepEqual(
    surviving.map((p) => p.positionId),
    ['long_safe']
  );

  // accountFrozen blocks deposit into web wallets but allows withdraw
  const s0 = createInitialGameState('office_salary');
  const frozen = {
    ...s0,
    exchangeWalletThb: 5_000,
    bank: { ...s0.bank, accountFrozen: true },
  };
  assert.equal(transferWebWallet(frozen, 'exchange', 'deposit', 1_000).ok, false);
  assert.equal(transferWebWallet(frozen, 'exchange', 'withdraw', 1_000).ok, true);
});

test('validateStopLossTakeProfit and evaluateExchangeTriggers enforce Long/Short TP, SL, and liquidation priority', async () => {
  const { evaluateExchangeTriggers, validateStopLossTakeProfit } = await import('./exchangeCatalog');

  // Validation rejects inverted SL/TP and accepts valid bounds
  assert.ok(validateStopLossTakeProfit({ side: 'long', entryPrice: 100, stopLossUsd: 105 }).errorTh);
  assert.ok(validateStopLossTakeProfit({ side: 'long', entryPrice: 100, takeProfitUsd: 95 }).errorTh);
  assert.ok(validateStopLossTakeProfit({ side: 'short', entryPrice: 100, stopLossUsd: 95 }).errorTh);
  assert.ok(validateStopLossTakeProfit({ side: 'short', entryPrice: 100, takeProfitUsd: 105 }).errorTh);
  const validLong = validateStopLossTakeProfit({
    side: 'long',
    entryPrice: 100,
    stopLossUsd: 98,
    takeProfitUsd: 105,
  });
  assert.equal(validLong.errorTh, undefined);
  assert.equal(validLong.stopLossUsd, 98);
  assert.equal(validLong.takeProfitUsd, 105);

  const positions = [
    {
      positionId: 'long_tp',
      symbol: 'BTC/USDT',
      name: 'Bitcoin',
      side: 'long' as const,
      lots: 0.1,
      contractUnits: 1,
      leverage: 10,
      entryPrice: 90_000,
      marginThb: 31_500,
      openedDay: 1,
      liquidationPriceUsd: 82_000,
      stopLossUsd: 88_000,
      takeProfitUsd: 94_000,
    },
    {
      positionId: 'short_sl',
      symbol: 'ETH/USDT',
      name: 'Ethereum',
      side: 'short' as const,
      lots: 1,
      contractUnits: 10,
      leverage: 10,
      entryPrice: 3_000,
      marginThb: 10_500,
      openedDay: 1,
      liquidationPriceUsd: 3_280,
      stopLossUsd: 3_100,
      takeProfitUsd: 2_850,
    },
    {
      positionId: 'long_liq_beats_sl',
      symbol: 'SOL/USDT',
      name: 'Solana',
      side: 'long' as const,
      lots: 1,
      contractUnits: 10,
      leverage: 25,
      entryPrice: 200,
      marginThb: 2_800,
      openedDay: 1,
      liquidationPriceUsd: 193,
      stopLossUsd: 196,
      takeProfitUsd: 215,
    },
    {
      positionId: 'short_open',
      symbol: 'XAU/USD',
      name: 'Gold',
      side: 'short' as const,
      lots: 0.1,
      contractUnits: 10,
      leverage: 20,
      entryPrice: 2_600,
      marginThb: 4_550,
      openedDay: 1,
      liquidationPriceUsd: 2_720,
      stopLossUsd: 2_660,
      takeProfitUsd: 2_500,
    },
  ];

  const marks: Record<string, number> = {
    'BTC/USDT': 95_000, // hits Long TP
    'ETH/USDT': 3_120,  // hits Short SL (below liquidation 3,280)
    'SOL/USDT': 190,    // below both SL (196) and Liq (193) -> liquidation takes priority
    'XAU/USD': 2_580,   // safely open
  };

  const res = evaluateExchangeTriggers(positions, (sym) => marks[sym]);
  assert.deepEqual(res.liquidated.map((p) => p.positionId), ['long_liq_beats_sl']);
  assert.deepEqual(res.surviving.map((p) => p.positionId), ['short_open']);
  assert.equal(res.triggeredCloses.length, 2);

  const btcTrig = res.triggeredCloses.find((t) => t.position.positionId === 'long_tp');
  assert.equal(btcTrig?.reason, 'tp');
  assert.equal(btcTrig?.markPriceUsd, 95_000);

  const ethTrig = res.triggeredCloses.find((t) => t.position.positionId === 'short_sl');
  assert.equal(ethTrig?.reason, 'sl');
  assert.equal(ethTrig?.markPriceUsd, 3_120);
});

test('shared exchange market clock is strictly monotonic and quotes stay continuous across 12-tick regime boundaries', async () => {
  const {
    advanceExchangeMarketTick,
    findExchangeAsset,
    getExchangeMarketTick,
    getLiveAssetQuote,
    setExchangeMarketTickForTest,
    subscribeExchangeMarketTick,
  } = await import('./exchangeCatalog');

  setExchangeMarketTickForTest(40);
  assert.equal(getExchangeMarketTick(), 40);

  const seen: number[] = [];
  const unsub = subscribeExchangeMarketTick((t) => seen.push(t));
  const t1 = advanceExchangeMarketTick(1);
  const t2 = advanceExchangeMarketTick(1);
  unsub();
  assert.equal(t1, 41);
  assert.equal(t2, 42);
  assert.deepEqual(seen, [41, 42]);
  assert.equal(getExchangeMarketTick(), 42);

  // Verify BTC & ETH quotes never jump abruptly across 12-tick boundaries (ticks 40..100)
  for (const sym of ['BTC/USDT', 'ETH/USDT']) {
    const asset = findExchangeAsset(sym);
    let prev = getLiveAssetQuote(asset, 40).priceUsd;
    for (let t = 41; t <= 100; t++) {
      const cur = getLiveAssetQuote(asset, t).priceUsd;
      const pctJump = (Math.abs(cur - prev) / prev) * 100;
      assert.ok(
        pctJump < 2.5,
        `Expected ${sym} single-tick jump at tick ${t} < 2.5%, got ${pctJump.toFixed(2)}%`
      );
      prev = cur;
    }
  }
});

