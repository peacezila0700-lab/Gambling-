import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../state/gameState.ts';
import {
  applyBridgeUpdate,
  computePhase4PortfolioThb,
  createInitialPhase4State,
  tickPhase4Markets,
  USD_TO_THB,
} from './phase4Finance.ts';
import { computeBulkPsaSubmission, openMultiCsCases } from '../sim/gachaEngine.ts';
import { buyPredictionShares } from '../sim/polymarketEngine.ts';

test('Phase 4 THB <-> USD bridge buys stocks, Polymarket, and CS2 cases accurately without negative cash', () => {
  const game = createInitialGameState('rich'); // 750,000 THB (~$21,428)
  const fin = createInitialPhase4State('rich', 1);

  // 1. Buy 10 shares of NVDAX ($142/sh = $1,420 = 49,700 THB)
  const stockTrade = applyBridgeUpdate(game, fin, (sim) => {
    const cost = 10 * 142;
    return {
      ...sim,
      cash: sim.cash - cost,
      stocks: sim.stocks.map((s) =>
        s.symbol === 'NVDAX' ? { ...s, price: 142, sharesOwned: s.sharesOwned + 10, avgCost: 142 } : s
      ),
    };
  });
  assert.equal(stockTrade.rejected, false);
  assert.equal(stockTrade.game.cashThb, 750000 - 10 * 142 * USD_TO_THB);
  assert.ok(computePhase4PortfolioThb(stockTrade.fin) > 49000);

  // 2. Buy Polymarket YES shares ($500 = 17,500 THB)
  const polyTrade = applyBridgeUpdate(stockTrade.game, stockTrade.fin, (sim) => {
    const res = buyPredictionShares(sim.markets[0], 'YES', 500);
    return {
      ...sim,
      cash: sim.cash - res.cost,
      markets: sim.markets.map((m, i) => (i === 0 ? res.updated : m)),
    };
  });
  assert.equal(polyTrade.rejected, false);
  assert.equal(polyTrade.game.cashThb, stockTrade.game.cashThb - 500 * USD_TO_THB);
  assert.ok(polyTrade.fin.markets[0].yesShares > 0);

  // 3. Open 5 CS2 Kilowatt Cases ($15 * 5 = $75 = 2,625 THB) & check skins inventory
  const gachaPull = applyBridgeUpdate(polyTrade.game, polyTrade.fin, (sim) => {
    const skins = openMultiCsCases('kilowatt', 5, () => 0.5);
    return {
      ...sim,
      cash: sim.cash - 75,
      skins: [...skins, ...sim.skins],
    };
  });
  assert.equal(gachaPull.rejected, false);
  assert.equal(gachaPull.fin.skins.length, 5);
  assert.equal(gachaPull.game.cashThb, polyTrade.game.cashThb - 75 * USD_TO_THB);

  // 4. Reject excessive spend above cash balance
  const overSpend = applyBridgeUpdate(gachaPull.game, gachaPull.fin, (sim) => ({
    ...sim,
    cash: -5000,
  }));
  assert.equal(overSpend.rejected, true);
  assert.equal(overSpend.game.cashThb, gachaPull.game.cashThb);
});

test('Phase 4 market tick updates candles and resolves pending PSA 10 grading cleanly', () => {
  const game = { ...createInitialGameState('middle'), day: 4 };
  let fin = createInitialPhase4State('middle', 1);

  const submitted = computeBulkPsaSubmission(
    [
      {
        id: 'card_test_1',
        packId: 'modern_151',
        setNameTh: 'Scarlet & Violet 151',
        cardName: 'Charizard ex SAR',
        rarity: 'sir',
        isVintage: false,
        rawValue: 220,
        gradingStatus: 'raw',
        grade: null,
        gradedValue: 220,
        readyDay: null,
        accentHex: '#F59E0B',
        displayed: false,
      },
    ],
    new Set(['card_test_1']),
    1,
    1000,
    true // express (+1 day -> readyDay = 2)
  );
  fin = { ...fin, cards: submitted.updatedCards };

  const ticked = tickPhase4Markets(game, fin, () => 0.05);
  assert.equal(ticked.fin.cards[0].gradingStatus, 'graded');
  assert.equal(ticked.fin.cards[0].grade, 10);
  assert.ok(ticked.fin.cards[0].gradedValue > 220);
});
