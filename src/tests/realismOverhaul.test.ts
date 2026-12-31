import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeBookExecutionSlippage,
  computeIndicators,
  evaluatePendingExchangeOrders,
  findExchangeAsset,
  generateOrderBook,
  getAssetOhlcHistory,
  getLiveAssetQuote,
  getLiveUsdToThbRate,
  recordExchangeOrderImpact,
  resetExchangeOrderImpactForTests,
} from '../sim/exchangeCatalog';
import { computeAmortizedLoanTerms, getMacroSnapshotForDay } from '../systems/macroEconomy';
import {
  computeNetWorthThb,
  financePropertyPurchase,
  prepayInstallmentLoan,
  processDueInstallmentLoans,
} from '../systems/economySystem';
import { createInitialGameState } from '../state/gameState';
import {
  contributeBetToJackpot,
  createInitialJackpotPools,
  evaluateJackpotWin,
  JACKPOT_BASE_SEEDS,
} from '../game/slotJackpot';
import type { ExchangePendingOrder } from '../types/game';

test('Trading: OHLCV history returns 48 valid bars and indicators stay within bounds', () => {
  resetExchangeOrderImpactForTests();
  const asset = findExchangeAsset('BTC/USDT');
  const bars = getAssetOhlcHistory(asset, 80, 1, 48);
  assert.equal(bars.length, 48);
  for (const b of bars) {
    assert.ok(b.h >= Math.max(b.o, b.c), 'High must be >= max(O,C)');
    assert.ok(b.l <= Math.min(b.o, b.c), 'Low must be <= min(O,C)');
    assert.ok(b.v > 0, 'Volume must be positive');
  }
  const ind = computeIndicators(bars);
  assert.equal(ind.ema9.length, 48);
  assert.equal(ind.ema21.length, 48);
  assert.equal(ind.bbUpper.length, 48);
  assert.equal(ind.bbLower.length, 48);
  assert.equal(ind.rsi14.length, 48);
  for (let i = 0; i < 48; i++) {
    assert.ok(ind.rsi14[i] >= 0 && ind.rsi14[i] <= 100, `RSI out of bounds: ${ind.rsi14[i]}`);
    assert.ok(ind.bbUpper[i] >= ind.bbLower[i], 'Bollinger upper must be >= lower');
  }
});

test('Trading: Stateful order impact moves quote in trade direction and live FX stays realistic', () => {
  resetExchangeOrderImpactForTests();
  const asset = findExchangeAsset('BTC/USDT');
  const baseQ = getLiveAssetQuote(asset, 100);
  recordExchangeOrderImpact(asset.symbol, 'long', 1_200_000, 100);
  const afterBuy = getLiveAssetQuote(asset, 100);
  assert.ok(afterBuy.priceUsd > baseQ.priceUsd, 'Large market buy must push price up');

  resetExchangeOrderImpactForTests();
  recordExchangeOrderImpact(asset.symbol, 'short', 1_200_000, 100);
  const afterSell = getLiveAssetQuote(asset, 100);
  assert.ok(afterSell.priceUsd < baseQ.priceUsd, 'Large market sell must push price down');
  resetExchangeOrderImpactForTests();

  const fx1 = getLiveUsdToThbRate(40);
  const fx2 = getLiveUsdToThbRate(55);
  assert.ok(fx1 > 28 && fx1 < 42, `FX rate out of range: ${fx1}`);
  assert.ok(fx2 > 28 && fx2 < 42, `FX rate out of range: ${fx2}`);
});

test('Trading: Order book depth is cumulative, symbol-seeded, and slippage scales with order size', () => {
  const btcBook = generateOrderBook(90_000, 50, 'BTC/USDT');
  const ethBook = generateOrderBook(90_000, 50, 'ETH/USDT');
  assert.equal(btcBook.asks.length, 6);
  assert.equal(btcBook.bids.length, 6);
  assert.ok(btcBook.asks[0].total > btcBook.asks[5].total);
  assert.ok(btcBook.bids[5].total > btcBook.bids[0].total);
  assert.ok(btcBook.imbalancePct >= -100 && btcBook.imbalancePct <= 100);
  assert.ok(btcBook.spreadBps > 0);
  assert.notEqual(btcBook.asks[0].size, ethBook.asks[0].size, 'Order books should be symbol-seeded');

  const smallSlip = computeBookExecutionSlippage(btcBook, 'long', 1_000);
  const hugeSlip = computeBookExecutionSlippage(btcBook, 'long', 500_000);
  assert.ok(hugeSlip.slippagePct >= smallSlip.slippagePct, 'Larger orders must experience >= slippage');
});

test('Trading: Pending Limit and Stop orders trigger cleanly against live bid/ask quotes', () => {
  const orders: ExchangePendingOrder[] = [
    {
      orderId: 'lim_buy',
      symbol: 'BTC/USDT',
      name: 'Bitcoin',
      orderType: 'limit',
      side: 'long',
      triggerPriceUsd: 90_000,
      lots: 0.1,
      contractUnits: 1,
      leverage: 10,
      marginThb: 30_000,
      totalDebitThb: 30_100,
      createdDay: 1,
    },
    {
      orderId: 'stop_sell',
      symbol: 'BTC/USDT',
      name: 'Bitcoin',
      orderType: 'stop',
      side: 'short',
      triggerPriceUsd: 89_000,
      lots: 0.1,
      contractUnits: 1,
      leverage: 10,
      marginThb: 30_000,
      totalDebitThb: 30_100,
      createdDay: 1,
    },
  ];
  const noHit = evaluatePendingExchangeOrders(orders, () => ({ bidUsd: 90_500, askUsd: 90_600 }));
  assert.equal(noHit.triggered.length, 0);
  assert.equal(noHit.remaining.length, 2);

  const hitBuy = evaluatePendingExchangeOrders(orders, () => ({ bidUsd: 89_800, askUsd: 89_900 }));
  assert.equal(hitBuy.triggered.length, 1);
  assert.equal(hitBuy.triggered[0].order.orderId, 'lim_buy');
  assert.equal(hitBuy.remaining.length, 1);

  const hitBoth = evaluatePendingExchangeOrders(orders, () => ({ bidUsd: 88_900, askUsd: 89_000 }));
  assert.equal(hitBoth.triggered.length, 2);
  assert.equal(hitBoth.remaining.length, 0);
});

test('Finance: Macro economy cycles cleanly across 4 regimes and loan amortization math is accurate', () => {
  const r1 = getMacroSnapshotForDay(1);
  const r2 = getMacroSnapshotForDay(16);
  const r3 = getMacroSnapshotForDay(31);
  const r4 = getMacroSnapshotForDay(46);
  const r5 = getMacroSnapshotForDay(61);
  assert.equal(new Set([r1.regimeId, r2.regimeId, r3.regimeId, r4.regimeId]).size, 4);
  assert.equal(r5.regimeId, r1.regimeId);

  const terms = computeAmortizedLoanTerms(1_000_000, 6, 36);
  assert.ok(terms.monthlyPaymentThb > 30_000 && terms.monthlyPaymentThb < 31_000);
  assert.ok(terms.totalInterestThb > 0);
  assert.equal(terms.totalPayableThb, Math.max(1_000_000, terms.monthlyPaymentThb * 36));
});

test('Finance: Installment purchase subtracts loan principal in net worth, supports prepayment, and repossesses after 3 misses', () => {
  const base = createInitialGameState();
  base.cashThb = 10_000_000;
  base.bank.balanceThb = 10_000_000;
  base.bank.checkingThb = 0;
  base.bank.savingsThb = 0;
  const nwBefore = computeNetWorthThb(base);

  const fin = financePropertyPurchase(base, 'prop_condo_1', 0.2, 36);
  assert.equal(fin.success, true);
  assert.equal(fin.state.installmentLoans?.length, 1);
  const loan = fin.state.installmentLoans![0];
  const nwAfter = computeNetWorthThb(fin.state);
  // Buying via loan should NOT magically add free equity (net worth equals before +/- rounding)
  assert.ok(Math.abs(nwAfter - nwBefore) < 5, `Expected honest net worth, before=${nwBefore} after=${nwAfter}`);

  // Partial prepayment reduces principal
  const partial = prepayInstallmentLoan(fin.state, loan.loanId, 200_000);
  assert.equal(partial.success, true);
  assert.equal(partial.state.installmentLoans![0].principalRemainingThb, loan.principalRemainingThb - 200_000);

  // Full payoff removes loan and increases credit score
  const rem = partial.state.installmentLoans![0].principalRemainingThb;
  const full = prepayInstallmentLoan(partial.state, loan.loanId, rem);
  assert.equal(full.success, true);
  assert.equal(full.state.installmentLoans?.length, 0);
  assert.ok((full.state.bank.creditScore ?? 0) >= (base.bank.creditScore ?? 0));

  // 3 missed payments triggers repossession
  const broke = {
    ...fin.state,
    cashThb: 0,
    bank: { ...fin.state.bank, balanceThb: 0, checkingThb: 0, savingsThb: 0 },
  };
  const miss1 = processDueInstallmentLoans(broke, loan.nextDueDay);
  assert.equal(miss1.nextLoans[0].missedPayments, 1);
  assert.equal(miss1.repossessedPropertyIds.length, 0);

  const miss2 = processDueInstallmentLoans({ ...broke, installmentLoans: miss1.nextLoans }, miss1.nextLoans[0].nextDueDay);
  assert.equal(miss2.nextLoans[0].missedPayments, 2);
  assert.equal(miss2.repossessedPropertyIds.length, 0);

  const miss3 = processDueInstallmentLoans({ ...broke, installmentLoans: miss2.nextLoans }, miss2.nextLoans[0].nextDueDay);
  assert.equal(miss3.nextLoans.length, 0);
  assert.deepEqual(miss3.repossessedPropertyIds, ['prop_condo_1']);
});

test('Slots: Jackpot pools receive exact 1.5% split (0.5/0.5/0.5) and never pay out below 15x win', () => {
  const init = createInitialJackpotPools();
  const after = contributeBetToJackpot(init, 1000);
  assert.equal(after.mini, JACKPOT_BASE_SEEDS.mini + 5);
  assert.equal(after.major, JACKPOT_BASE_SEEDS.major + 5);
  assert.equal(after.grand, JACKPOT_BASE_SEEDS.grand + 5);
  assert.equal(after.totalContributedThb, 15);

  // Even with lowest possible RNG roll, < 15x wins strictly return null
  assert.equal(evaluateJackpotWin(after, 100, 0, 0), null);
  assert.equal(evaluateJackpotWin(after, 100, 1499, 0), null);

  // Genuine >= 15x hit with winning roll awards MINI and resets pool to base seed
  const miniHit = evaluateJackpotWin(after, 100, 1500, 0.01);
  assert.ok(miniHit);
  assert.equal(miniHit.tier, 'mini');
  assert.equal(miniHit.amountThb, Math.floor(after.mini));
  assert.equal(miniHit.nextPools.mini, JACKPOT_BASE_SEEDS.mini);

  // Genuine >= 120x hit with winning roll awards GRAND and resets grand pool
  const grandHit = evaluateJackpotWin(after, 100, 12000, 0.01);
  assert.ok(grandHit);
  assert.equal(grandHit.tier, 'grand');
  assert.equal(grandHit.amountThb, Math.floor(after.grand));
  assert.equal(grandHit.nextPools.grand, JACKPOT_BASE_SEEDS.grand);
});
