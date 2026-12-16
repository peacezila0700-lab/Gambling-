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
