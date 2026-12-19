import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateCandlesByTimeframe, stepMarketPrice } from '../sim/marketEngine';
import { OhlcCandle } from '../sim/types';
import { computeThaiProgressiveTax } from './taxSystem';

test('aggregateCandlesByTimeframe preserves authentic OHLC high/low/open/close/volume', () => {
  const raw: OhlcCandle[] = [
    { o: 100, h: 105, l: 98, c: 103, v: 1000 },
    { o: 103, h: 112, l: 101, c: 110, v: 1500 },
    { o: 110, h: 111, l: 95, c: 97, v: 2200 },
    { o: 97, h: 104, l: 96, c: 102, v: 1800 },
  ];

  const m1 = aggregateCandlesByTimeframe(raw, '1m');
  assert.equal(m1.length, 4);

  const m5 = aggregateCandlesByTimeframe(raw, '5m');
  assert.equal(m5.length, 2);
  assert.deepEqual(m5[0], { o: 100, h: 112, l: 98, c: 110, v: 2500 });
  assert.deepEqual(m5[1], { o: 110, h: 111, l: 95, c: 102, v: 4000 });
});

test('stepMarketPrice moves calmly within realistic per-tick bounds without absurd vertical spikes', () => {
  let seed = 424242;
  const rng = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  let price = 150;
  let vol = 0.014;
  let regime: 'bull' | 'bear' | 'sideways' | 'volatile' = 'sideways';
  for (let i = 0; i < 200; i++) {
    const prev = price;
    const step = stepMarketPrice(price, vol, 0.014, regime, false, rng);
    const pctChange = Math.abs((step.nextPrice - prev) / prev);
    assert.ok(
      pctChange <= 0.0451,
      `Stock tick move ${(pctChange * 100).toFixed(2)}% exceeded 4.5% realistic cap`
    );
    price = step.nextPrice;
    vol = step.nextVol;
    regime = step.nextRegime;
  }
});

test('computeThaiProgressiveTax calculates exact Thai ภ.ง.ด.90/91 progressive brackets & deductions', () => {
  // Exempt bracket: 200,000 gross - 60,000 personal deduction = 140,000 net taxable -> 0 THB tax
  const low = computeThaiProgressiveTax(200_000, 60_000, 0);
  assert.equal(low.netTaxableIncomeThb, 140_000);
  assert.equal(low.totalDueThb, 0);

  // 560,000 gross - 60,000 deduction = 500,000 net taxable:
  // 0-150k: 0, 150k-300k @ 5% = 7,500, 300k-500k @ 10% = 20,000 -> total 27,500
  const mid = computeThaiProgressiveTax(560_000, 60_000, 0);
  assert.equal(mid.netTaxableIncomeThb, 500_000);
  assert.equal(mid.baseTaxThb, 27_500);
  assert.equal(mid.totalDueThb, 27_500);

  // 1,060,000 gross - 60,000 deduction = 1,000,000 net taxable:
  // 27,500 + (250k @ 15% = 37,500) + (250k @ 20% = 50,000) = 115,000
  const high = computeThaiProgressiveTax(1_060_000, 60_000, 2_500);
  assert.equal(high.baseTaxThb, 115_000);
  assert.equal(high.totalDueThb, 117_500);

  // Adding RMF/ThaiESG deduction reduces tax owed
  const withRmf = computeThaiProgressiveTax(1_060_000, 260_000, 0);
  assert.ok(withRmf.baseTaxThb < high.baseTaxThb, 'Tax deductions must strictly reduce tax owed');
});
