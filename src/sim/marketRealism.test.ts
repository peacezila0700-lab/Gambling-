import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CASINO_TABLE_TIERS,
  calculateTieredLiquidationPrice,
  computeOrderSlippage,
  getCasinoGameMath,
  getLeverageBracketForNotional,
} from './marketRealism';

test('square-root market impact gives realistic buy/sell spread and thin memecoins slip more than mega-cap ETFs', () => {
  const etfSmall = computeOrderSlippage('VOOX', 520, 10_000, 'buy', 0.008);
  const memeSmall = computeOrderSlippage('MOONCAT', 0.015, 10_000, 'buy', 0.08);
  const memeHuge = computeOrderSlippage('MOONCAT', 0.015, 450_000, 'buy', 0.08);
  const btcSell = computeOrderSlippage('BTC', 95_000, 150_000, 'sell', 0.02);

  assert.ok(etfSmall.fillPrice > etfSmall.markPrice, 'Buy fill price must exceed mark price');
  assert.ok(btcSell.fillPrice < btcSell.markPrice, 'Sell fill price must sit below mark price');
  assert.ok(
    memeSmall.totalSlippagePct > etfSmall.totalSlippagePct * 5,
    `Thin memecoin slippage (${memeSmall.totalSlippagePct}%) must dwarf mega-cap ETF (${etfSmall.totalSlippagePct}%)`
  );
  assert.ok(memeHuge.totalSlippagePct > memeSmall.totalSlippagePct, 'Larger notional order increases square-root impact');
  assert.equal(memeHuge.severity, 'extreme');
  assert.ok(memeHuge.warningTh !== null);
});

test('tiered perp leverage brackets cap notional leverage and raise MMR for larger positions', () => {
  const tier1 = getLeverageBracketForNotional(100_000);
  const tier3 = getLeverageBracketForNotional(3_000_000);
  const whale = getLeverageBracketForNotional(250_000_000);

  assert.equal(tier1.maxLeverage, 125);
  assert.equal(tier3.maxLeverage, 50);
  assert.equal(whale.maxLeverage, 5);
  assert.ok(whale.mmr > tier3.mmr && tier3.mmr > tier1.mmr);

  const longLiq = calculateTieredLiquidationPrice(100_000, 50, 200_000, 'long');
  const shortLiq = calculateTieredLiquidationPrice(100_000, 50, 200_000, 'short');
  assert.ok(longLiq.liqPrice < 100_000 && longLiq.liqPrice > 97_000, `Unexpected long liqPrice ${longLiq.liqPrice}`);
  assert.ok(shortLiq.liqPrice > 100_000 && shortLiq.liqPrice < 103_000, `Unexpected short liqPrice ${shortLiq.liqPrice}`);
});

test('VIP casino salon tiers and theoretical RTP math are strictly ordered and complete', () => {
  assert.equal(CASINO_TABLE_TIERS.length, 3);
  assert.ok(CASINO_TABLE_TIERS[2].maxBetThb > CASINO_TABLE_TIERS[1].maxBetThb);
  assert.ok(CASINO_TABLE_TIERS[2].compRebatePct > CASINO_TABLE_TIERS[1].compRebatePct);

  const bj = getCasinoGameMath('blackjack');
  const bac = getCasinoGameMath('baccarat');
  assert.ok(bj.rtpPct > 99 && bj.houseEdgePct < 1);
  assert.ok(Math.abs(bac.rtpPct + bac.houseEdgePct - 100) < 0.05);
});
