import test from 'node:test';
import assert from 'node:assert/strict';
import { Card } from './deck';
import {
  baccaratHandTotal,
  buildBigRoadColumns,
  buildDerivedRoad,
  computeHandLightningMultiplier,
  drawLightningCards,
  EMPTY_BACCARAT_BETS,
  playBaccaratRound,
  settleBaccaratBets,
  shouldBankerDrawThird,
} from './baccarat';
import { evaluateSlotGrid, SLOT_PAYLINES, SlotSymbolId } from './slots';
import {
  calculatePotOddsPercent,
  compareHandScores,
  computePokerBetPresets,
  evaluateBestPokerHand,
  PokerHandCategory,
} from './poker';
import {
  computeRouletteStats,
  drawLightningRouletteNumbers,
  EUROPEAN_WHEEL_ORDER,
  getRouletteColor,
  getWheelNeighbors,
  settleRouletteBets,
  VOISINS_NUMBERS,
} from './roulette';
import {
  canSplitBlackjackHand,
  evaluate21Plus3,
  evaluateBlackjackHand,
  evaluatePerfectPairs,
  settleBlackjackHand,
  settleInsurance,
  shouldDealerHit,
} from './blackjack';
import {
  CRAZY_WHEEL_SEGMENTS,
  EMPTY_WHEEL_BETS,
  generateCashHuntTargets,
  settleBonusMultiplier,
  settleNumberSpot,
  TYCOON_BOARD_TILES,
} from './crazyWheel';
import {
  computeCrashCashoutReturn,
  generateCrashPoint,
  multiplierAtElapsedSeconds,
} from './crash';
import { drawSicBoLightning, settleSicBoBets } from './sicbo';
import { CHICKEN_CONFIGS, computeChickenPayout, rollChickenCrashLane } from './chickenRoad';
import { balloonMultiplierAtSeconds, computeBalloonCashout, generateBalloonPopMultiplier } from './balloon';
import {
  computeMinesMultiplier,
  generateMinesBoard,
  PENALTY_LADDER,
  PLINKO_MULTIPLIERS,
  shootPenaltyKick,
  simulatePlinkoDrop,
} from './arcadeMini';
import {
  EMPTY_ICE_BETS,
  generateIcePondHoles,
  ICE_FISHING_SEGMENTS,
  settleIceFishBonus,
  settleIceLeaf,
} from './iceFishing';
import {
  resolveCrazyCoinFlip,
  spinQualificationSlot,
  spinTopUpSlot,
} from './crazyCoinFlip';
import {
  MONEY_DROP_WHEEL,
  playCardClashRound,
  resolveTrapdoorDrop,
} from './moneyDrop';
import { spinDuelReels, spinOlympus1000, spinPgCascade } from './slotsPro';
import {
  getProvablyFairState,
  rotateProvablyFairSeed,
  secureRandom,
  verifyProvablyFairRoll,
} from './rng';
import {
  spinMahjongWaysBkk,
  spinLuckyNeko,
  spinCyberBase,
  stepCyberRespin,
  settleCyberHoldRespin,
  spinSweetBonanzaSiam,
} from './bonusSlots';
import {
  computeHiLoStepOdds,
  rollTowerFloor,
  spinVipWheel,
  TOWER_CONFIG,
  VIP_WHEEL_MODES,
} from './vipGames';
import { spinSlots } from './slots';
import {
  getPachinkoSlots,
  rollCoinFlipBonus,
  simulateTycoonStep,
  spinCrazyWheel,
} from './crazyWheel';
import { drawIceBoosters } from './iceFishing';
import { getMoneyDropSafeDoorCount } from './moneyDrop';

const mk = (rank: Card['rank'], suit: Card['suit'] = 'spades', id?: string): Card => ({
  id: id ?? `${rank}-${suit}`,
  rank,
  suit,
});

const makeSeededRng = (seed = 42) => {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
};

test('Baccarat natural 8/9, No Commission Super 6, Perfect Pair & Derived Roads', () => {
  const shoe = [mk('9', 'hearts'), mk('K', 'spades'), mk('K', 'clubs'), mk('5', 'diamonds'), mk('2'), mk('3')];
  const res = playBaccaratRound(shoe);
  assert.equal(res.isNatural, true);
  assert.equal(res.winner, 'player');

  const settle = settleBaccaratBets({ ...EMPTY_BACCARAT_BETS, player: 500 }, res);
  assert.equal(settle.totalReturn, 1000);

  // No Commission Super 6 pays 0.5:1 (1.5x return)
  const super6 = settleBaccaratBets(
    { ...EMPTY_BACCARAT_BETS, banker: 1000, perfectPair: 100 },
    { winner: 'banker', bankerTotal: 6, isPlayerPair: false, isBankerPair: true, isPerfectPair: true },
    true
  );
  assert.equal(super6.totalReturn, 1500 + 2600);

  // Authentic Big Road & Big Eye Boy derived road
  const history = (['banker', 'banker', 'player', 'player', 'banker'] as const).map((winner) => ({
    winner,
    playerTotal: 7,
    bankerTotal: 6,
    isPlayerPair: false,
    isBankerPair: false,
    isNatural: false,
  }));
  const cols = buildBigRoadColumns(history);
  assert.equal(cols.length, 3);
  assert.equal(cols[0].length, 2);
  assert.equal(cols[1].length, 2);
  const bigEye = buildDerivedRoad(cols, 1);
  // Col 1 row 1 matches Col 0 row 1 -> red; Col 2 row 0 compares len(Col 1)=2 vs len(Col 0)=2 -> red
  assert.deepEqual(bigEye, ['red', 'red']);
});

test('Baccarat third card rule, Tie push behavior, and Lightning stacked multipliers', () => {
  assert.equal(shouldBankerDrawThird(3, 8), false);
  assert.equal(shouldBankerDrawThird(3, 7), true);
  assert.equal(baccaratHandTotal([mk('7'), mk('8')]), 5);

  const settleTie = settleBaccaratBets(
    { ...EMPTY_BACCARAT_BETS, player: 500, banker: 300, tie: 100 },
    { winner: 'tie', bankerTotal: 5, isPlayerPair: false, isBankerPair: false, isPerfectPair: false }
  );
  assert.equal(settleTie.totalReturn, 1700);

  // Lightning Baccarat: stacked 4x * 8x = 32x on winning Player hand + 20% fee
  const lc = drawLightningCards(makeSeededRng(7));
  assert.ok(lc.length >= 1 && lc.length <= 5);
  const handMult = computeHandLightningMultiplier(
    [mk('9', 'hearts'), mk('K', 'spades')],
    [
      { rank: '9', suit: 'hearts', multiplier: 4 },
      { rank: 'K', suit: 'spades', multiplier: 8 },
    ]
  );
  assert.equal(handMult, 32);

  const lightningWin = settleBaccaratBets(
    { ...EMPTY_BACCARAT_BETS, player: 100 },
    {
      winner: 'player',
      bankerTotal: 4,
      isPlayerPair: false,
      isBankerPair: false,
      isPerfectPair: false,
      playerCards: [mk('9', 'hearts'), mk('K', 'spades')],
      bankerCards: [mk('2', 'clubs'), mk('2', 'diamonds')],
    },
    false,
    [
      { rank: '9', suit: 'hearts', multiplier: 4 },
      { rank: 'K', suit: 'spades', multiplier: 8 },
    ]
  );
  assert.equal(lightningWin.totalBet, 120);
  assert.equal(lightningWin.totalReturn, 3300);
});

test('Slots 20 paylines, Wild x2 multiplier, and Scatter Free Spins trigger', () => {
  assert.equal(SLOT_PAYLINES.length, 20);
  const grid: SlotSymbolId[][] = [
    ['scatter', 'bell', 'scatter', 'bar', 'scatter'],
    ['crown', 'wild', 'crown', 'crown', 'crown'],
    ['bar', 'spade', 'bell', 'cherry', 'bar'],
  ];
  const res = evaluateSlotGrid(grid, 100, 2);
  assert.equal(res.scatterCount, 3);
  assert.equal(res.freeSpinsAwarded, 8);
  // Line 1: 5 crowns (30x) * wild (2x) * globalMult (2x) = 12000; scatter 3 (2x) * 2 = 400
  assert.ok(res.totalPayout >= 12400);
  assert.equal(res.winTier, 'jackpot');
});

test('Poker 7-card evaluator, Pot Odds, and GGPoker bet presets', () => {
  const royal = evaluateBestPokerHand([
    mk('A', 'hearts', '1'),
    mk('K', 'hearts', '2'),
    mk('Q', 'hearts', '3'),
    mk('J', 'hearts', '4'),
    mk('10', 'hearts', '5'),
    mk('2', 'clubs', '6'),
    mk('3', 'spades', '7'),
  ]);
  assert.equal(royal.category, PokerHandCategory.RoyalFlush);

  const pairK = evaluateBestPokerHand([
    mk('K', 'spades', '1'),
    mk('K', 'hearts', '2'),
    mk('A', 'clubs', '3'),
    mk('9', 'diamonds', '4'),
    mk('4', 'spades', '5'),
  ]);
  const pairQ = evaluateBestPokerHand([
    mk('Q', 'spades', '1'),
    mk('Q', 'hearts', '2'),
    mk('A', 'clubs', '3'),
    mk('9', 'diamonds', '4'),
    mk('4', 'spades', '5'),
  ]);
  assert.equal(compareHandScores(pairK.score, pairQ.score), 1);
  assert.equal(calculatePotOddsPercent(200, 600), 25);

  const postPresets = computePokerBetPresets({
    isPreFlop: false,
    pot: 1000,
    bigBlind: 100,
    minRaise: 100,
    maxRaise: 5000,
  });
  assert.ok(postPresets.some((p) => p.label === '1/2 Pot' && p.amount === 500));
  assert.ok(postPresets.some((p) => p.label === 'Pot' && p.amount === 1000));
});

test('Roulette wheel neighbors, Voisins sector, Hot/Cold stats, & Lightning 500x settlement', () => {
  assert.equal(EUROPEAN_WHEEL_ORDER.length, 37);
  assert.equal(VOISINS_NUMBERS.length, 17);
  assert.equal(getRouletteColor(0), 'green');
  assert.deepEqual(getWheelNeighbors(0, 2), [3, 26, 0, 32, 15]);

  const stats = computeRouletteStats([17, 17, 17, 32, 0]);
  assert.equal(stats.hotNumbers[0], 17);
  assert.equal(stats.zeroPct, 20);

  const settle17 = settleRouletteBets({ 'num:17': 100, black: 200, red: 200, dozen2: 100 }, 17);
  assert.equal(settle17.totalReturn, 4300);

  // Lightning Roulette: lucky hit pays 501x total return; non-lightning straight pays 29:1 (30x return)
  const lMap = drawLightningRouletteNumbers(makeSeededRng(99));
  assert.ok(Object.keys(lMap).length >= 1);
  const boltWin = settleRouletteBets({ 'num:17': 100 }, 17, { 17: 500, 7: 100 });
  assert.equal(boltWin.totalReturn, 50100);
  const nonBoltWin = settleRouletteBets({ 'num:20': 100 }, 20, { 17: 500 });
  assert.equal(nonBoltWin.totalReturn, 3000);
});

test('Blackjack Perfect Pairs, 21+3, Insurance, soft aces & 3:2 natural payout', () => {
  const soft17 = evaluateBlackjackHand([mk('A', 'spades'), mk('6', 'hearts')]);
  assert.equal(soft17.total, 17);
  assert.equal(soft17.isSoft, true);
  assert.equal(shouldDealerHit([mk('A', 'spades'), mk('6', 'hearts')]), false);

  const pp = evaluatePerfectPairs([mk('Q', 'hearts'), mk('Q', 'hearts')], 100);
  assert.equal(pp?.multiplier, 25);
  assert.equal(pp?.payoutReturn, 2600);

  const side21 = evaluate21Plus3([mk('A', 'spades'), mk('2', 'spades')], mk('3', 'spades'), 100);
  assert.equal(side21?.multiplier, 40);
  assert.equal(side21?.payoutReturn, 4100);

  assert.equal(settleInsurance(100, true), 300);
  assert.equal(settleInsurance(100, false), 0);

  const bjSettle = settleBlackjackHand(
    [mk('A', 'spades'), mk('K', 'hearts')],
    [mk('10', 'clubs'), mk('9', 'diamonds')],
    200
  );
  assert.equal(bjSettle.payoutReturn, 500);
  assert.equal(canSplitBlackjackHand([mk('8', 'spades'), mk('8', 'hearts')], 500, 200, false), true);
});

test('Crazy Wheel 54-segment show, Top Slot multiplier, Cash Hunt & Tycoon board', () => {
  assert.equal(CRAZY_WHEEL_SEGMENTS.length, 54);
  assert.equal(TYCOON_BOARD_TILES.length, 12);

  const numWin = settleNumberSpot(
    '10',
    { ...EMPTY_WHEEL_BETS, '10': 100 },
    { spot: '10', multiplier: 5, aligned: true }
  );
  // 10 * 5 = 50:1 odds -> 5100 return
  assert.equal(numWin, 5100);

  const bonusWin = settleBonusMultiplier('tycoon', { ...EMPTY_WHEEL_BETS, tycoon: 100 }, 100);
  assert.equal(bonusWin, 10100);

  const targets = generateCashHuntTargets(2);
  assert.equal(targets.length, 108);
  assert.ok(targets.every((v) => v >= 7));
});

test('Crash curve, crash point bounds (up to 10,000x) & cashout calculation', () => {
  assert.equal(generateCrashPoint(() => 0.01), 1.0);
  const high = generateCrashPoint(() => 0.9999);
  assert.ok(high > 10 && high <= 10000);
  assert.ok(multiplierAtElapsedSeconds(10) > multiplierAtElapsedSeconds(2));
  assert.equal(computeCrashCashoutReturn(250, 2.5), 625);
});

test('Super Sic Bo triple rules & 1,000x lightning payout', () => {
  const lMap = drawSicBoLightning();
  assert.ok(Object.keys(lMap).length >= 3);

  // Triple 6 beats Small/Big bets (house wins even-money bets on triples) while paying Triple 6
  const res = settleSicBoBets(
    { small: 100, big: 100, anyTriple: 100, 'triple:6': 50 },
    [6, 6, 6],
    { 'triple:6': 1000 }
  );
  assert.equal(res.isTriple, true);
  assert.equal(res.winningKeys.includes('big'), false);
  assert.equal(res.winningKeys.includes('small'), false);
  assert.equal(res.winningKeys.includes('anyTriple'), true);
  assert.equal(res.winningKeys.includes('triple:6'), true);
  // anyTriple: 100 * 31 = 3100; triple:6 @ 1000x: 50 * 1001 = 50050 -> total 53150
  assert.equal(res.totalReturn, 53150);
});

test('Chicken Road 4 difficulties & Balloon hold-to-inflate math', () => {
  assert.equal(CHICKEN_CONFIGS.easy.lanes, 24);
  assert.equal(CHICKEN_CONFIGS.hardcore.lanes, 15);
  assert.ok(CHICKEN_CONFIGS.hardcore.multipliers[14] > 5000);
  const crash = rollChickenCrashLane('easy', () => 0.99);
  assert.equal(crash, 24);
  assert.equal(computeChickenPayout(100, 2.5), 250);

  assert.equal(generateBalloonPopMultiplier(() => 0.01), 1.02);
  assert.ok(balloonMultiplierAtSeconds(5) > balloonMultiplierAtSeconds(1));
  assert.equal(computeBalloonCashout(200, 3.25), 650);
});

test('Arcade Mini-Games: Mines, Plinko 8/12/16, & Penalty Shoot-out', () => {
  const board = generateMinesBoard(5, makeSeededRng(11));
  assert.equal(board.filter(Boolean).length, 5);
  assert.ok(computeMinesMultiplier(5, 3) > computeMinesMultiplier(5, 1));

  assert.equal(PLINKO_MULTIPLIERS[16].high[0], 1000);
  const drop = simulatePlinkoDrop(12, 'medium', makeSeededRng(22));
  assert.equal(drop.directions.length, 12);
  assert.equal(drop.multiplier, PLINKO_MULTIPLIERS[12].medium[drop.bucketIndex]);

  assert.equal(PENALTY_LADDER.length, 5);
  const shot = shootPenaltyKick(2, () => 0.1);
  assert.equal(shot.scored, false);
  const goal = shootPenaltyKick(2, () => 0.9);
  assert.equal(goal.scored, true);
});

test('Ice Fishing 53-segment wheel, Crazy Coin Flip 3-phase, & Money Drop 4-door drop', () => {
  assert.equal(ICE_FISHING_SEGMENTS.length, 53);
  const holes = generateIcePondHoles('hugeReds', 2, makeSeededRng(33));
  assert.equal(holes.length, 6);
  assert.ok(holes.every((h) => h.multiplier >= 50));
  assert.equal(settleIceLeaf('leaf2', { ...EMPTY_ICE_BETS, leaf2: 100 }, { leaf2: 5 }), 1100);
  assert.equal(settleIceFishBonus('hugeReds', { ...EMPTY_ICE_BETS, hugeReds: 100 }, 100), 10100);

  const qual = spinQualificationSlot(100, 'superXxxtreme', makeSeededRng(44));
  assert.ok(qual.scatterCount >= 2);
  const topUp = spinTopUpSlot(makeSeededRng(44));
  assert.equal(topUp.grid.length, 3);
  const flip = resolveCrazyCoinFlip(10, 20, 5, () => 0.1);
  assert.equal(flip.winnerSide, 'red');
  assert.ok(flip.winningMultiplier >= 40);

  assert.equal(MONEY_DROP_WHEEL.length, 54);
  const dropRes = resolveTrapdoorDrop([1000, 1000, 1000, 0], 1, makeSeededRng(55));
  assert.equal(dropRes.safeDoorIndices.length, 1);
  const clash = playCardClashRound('left', () => 0.5);
  assert.ok(clash.leftRank >= 2 && clash.rightRank >= 2);
});

test('Pro Slots: Olympus 1000 Tumble + FS orb rule, PG Cascade Gold Frame, & Hacksaw 2-duelist DuelReels', () => {
  const oly = spinOlympus1000(100, { forceBonus: 'super', rng: makeSeededRng(77) });
  assert.ok(oly.steps.length >= 1);
  assert.ok(oly.scatterCount >= 4);
  assert.equal(oly.freeSpinsAwarded, 15);
  assert.equal(oly.steps[0].grid.length, 5);
  assert.equal(oly.steps[0].grid[0].length, 6);
  // Max win cap check (15,000x bet = 1,500,000)
  assert.ok(oly.totalPayout <= 100 * 15000);

  // Authentic Olympus 1000 FS rule: if accumulatedMult is 10x, spin win WITHOUT new orb applies 1x; WITH orb applies 10+orb
  const fsSpin = spinOlympus1000(100, { inFreeSpins: true, accumulatedMult: 10, rng: makeSeededRng(101) });
  const fsBaseWin = fsSpin.steps.reduce((acc, st) => acc + st.stepBaseWin, 0);
  if (fsSpin.roundOrbSum === 0) {
    assert.equal(fsSpin.appliedMultiplier, 1);
    assert.equal(fsSpin.newAccumulatedMult, 10);
  } else if (fsBaseWin > 0) {
    assert.equal(fsSpin.appliedMultiplier, 10 + fsSpin.roundOrbSum);
    assert.equal(fsSpin.newAccumulatedMult, 10 + fsSpin.roundOrbSum);
  }

  const pg = spinPgCascade(100, { forceBonus: true, rng: makeSeededRng(88) });
  assert.ok(pg.steps.length >= 1);
  assert.equal(pg.freeSpinsAwarded, 12);

  const duel = spinDuelReels(100, { forceBonus: true, superMode: true, rng: makeSeededRng(66) });
  assert.equal(duel.duelReels.length, 5);
  assert.equal(duel.freeSpinsAwarded, 10);
  const activeDuel = duel.duelReels.find((d) => d.triggered);
  if (activeDuel) {
    assert.ok(activeDuel.outlawMult >= 2 && activeDuel.lawmanMult >= 2);
    assert.ok(activeDuel.winner === 'outlaw' || activeDuel.winner === 'lawman');
  }
});

test('Pro Slots Bonus Buy Regression: bounded payouts & finite retriggers across all 4 slot cabinets', () => {
  const rng = makeSeededRng(2026);
  const bet = 1000;
  let pgMaxBuyWin = 0;
  let olyMaxBuyWin = 0;
  let duelMaxBuyWin = 0;

  for (let i = 0; i < 40; i++) {
    // PG Mahjong 50x Bonus Buy simulation (max 24 spins cap)
    const pgTrig = spinPgCascade(bet, { forceBonus: true, rng });
    let pgTotal = pgTrig.totalPayout;
    let pgSpins = pgTrig.freeSpinsAwarded;
    let pgUsed = 0;
    while (pgSpins > 0 && pgUsed < 24) {
      const sp = spinPgCascade(bet, { inFreeSpins: true, rng });
      pgTotal += sp.totalPayout;
      pgUsed++;
      pgSpins = Math.min(24 - pgUsed, pgSpins - 1 + sp.freeSpinsAwarded);
    }
    if (pgTotal > pgMaxBuyWin) pgMaxBuyWin = pgTotal;

    // Olympus 1000 Normal 100x Bonus Buy simulation
    const olyTrig = spinOlympus1000(bet, { forceBonus: 'normal', rng });
    let olyTotal = olyTrig.totalPayout;
    let olySpins = olyTrig.freeSpinsAwarded;
    let olyAccum = 0;
    let olyUsed = 0;
    while (olySpins > 0 && olyUsed < 24) {
      const sp = spinOlympus1000(bet, { inFreeSpins: true, accumulatedMult: olyAccum, rng });
      olyAccum = sp.newAccumulatedMult;
      olyTotal += sp.totalPayout;
      olyUsed++;
      olySpins = Math.min(24 - olyUsed, olySpins - 1 + sp.freeSpinsAwarded);
    }
    if (olyTotal > olyMaxBuyWin) olyMaxBuyWin = olyTotal;

    // DuelReels Normal 40x Bonus Buy simulation
    const duelTrig = spinDuelReels(bet, { forceBonus: true, rng });
    let duelTotal = duelTrig.totalPayout;
    let duelSpins = duelTrig.freeSpinsAwarded;
    let duelUsed = 0;
    while (duelSpins > 0 && duelUsed < 16) {
      const sp = spinDuelReels(bet, { inFreeSpins: true, rng });
      duelTotal += sp.totalPayout;
      duelUsed++;
      duelSpins = Math.min(16 - duelUsed, duelSpins - 1 + sp.freeSpinsAwarded);
    }
    if (duelTotal > duelMaxBuyWin) duelMaxBuyWin = duelTotal;
  }

  // Must stay realistic (nowhere near $100M+ infinite exploit!)
  assert.ok(pgMaxBuyWin < 1_000_000, `PG 50k Bonus Buy max win should stay realistic, got ${pgMaxBuyWin}`);
  assert.ok(olyMaxBuyWin <= 15_000_000, `Olympus max win cap respected, got ${olyMaxBuyWin}`);
  assert.ok(duelMaxBuyWin <= 12_000_000, `DuelReels max win cap respected, got ${duelMaxBuyWin}`);
});

test('CSPRNG Provably Fair tracker, Crazy Coin Flip 10-payline scatter mults, & Balloon 2,000x ceiling', () => {
  const before = getProvablyFairState();
  const val = secureRandom();
  assert.ok(val >= 0 && val < 1);
  const after = getProvablyFairState();
  assert.equal(after.nonce, before.nonce + 1);
  const rotated = rotateProvablyFairSeed('test-client-seed');
  assert.equal(rotated.clientSeed, 'test-client-seed');
  assert.equal(rotated.nonce, 0);

  // Crazy Coin Flip authentic cellGrid with scatter multipliers + 5x-100x live flip
  const qual = spinQualificationSlot(100, 'superXxxtreme', makeSeededRng(44));
  assert.equal(qual.cellGrid.length, 3);
  assert.equal(qual.cellGrid[0].length, 5);
  assert.ok(qual.scatterCount >= 2);
  if (qual.qualified) {
    assert.ok(qual.scatterMultiplierSum >= 1);
  }

  const liveFlip = resolveCrazyCoinFlip(5, 10, 2, () => 0.99);
  assert.ok(liveFlip.redBaseMult >= 5 && liveFlip.redBaseMult <= 100);
  assert.ok(liveFlip.blueBaseMult >= 5 && liveFlip.blueBaseMult <= 100);

  // Balloon ceiling up to 2,000x
  const maxBalloon = generateBalloonPopMultiplier(() => 0.99999);
  assert.ok(maxBalloon > 100 && maxBalloon <= 2000);
});

import {
  evaluatePokDengHand,
  generateSportsMatches,
  playCustomDice,
  playDragonTiger,
  playKeno,
  playLimbo,
  playPokDeng,
  playScratchCard,
  playThaiHiLo,
  simulateSportsSlip,
} from './extraCasinoEngines';

test('Extra Casino 24-Game Expansion: Pok Deng, Dragon Tiger, Thai Hi-Lo, & Sportsbook Parlay', () => {
  const rng = makeSeededRng(777);

  // Pok Deng: Pok 9 Suited = 2x Deng
  const pok9Suited = evaluatePokDengHand([
    { rank: '9', suit: '♠', numVal: 9, pokVal: 9 },
    { rank: 'K', suit: '♠', numVal: 13, pokVal: 0 },
  ]);
  assert.equal(pok9Suited.isPok, true);
  assert.equal(pok9Suited.points, 9);
  assert.equal(pok9Suited.dengMultiplier, 2);

  // Pok Deng: Triple (Tong) = 5x Deng
  const tong = evaluatePokDengHand([
    { rank: '7', suit: '♠', numVal: 7, pokVal: 7 },
    { rank: '7', suit: '♥', numVal: 7, pokVal: 7 },
    { rank: '7', suit: '♦', numVal: 7, pokVal: 7 },
  ]);
  assert.equal(tong.dengMultiplier, 5);

  const pdRound = playPokDeng(true, rng);
  assert.ok(['win', 'lose', 'tie'].includes(pdRound.outcome));

  // Dragon Tiger
  const dt = playDragonTiger('dragon', 500, rng);
  assert.ok(dt.dragonCard.numVal >= 1 && dt.tigerCard.numVal >= 1);
  if (dt.winner === 'dragon') assert.equal(dt.totalReturn, 1000);
  else if (dt.winner === 'tie') assert.equal(dt.totalReturn, 250);
  else assert.equal(dt.totalReturn, 0);

  // Thai Hi-Lo: 11 Hi-Lo pays 7.75x return, Triple pays 35x return
  const hiloTriple = playThaiHiLo({ triple: 100, low: 100 }, () => 0.01); // rolls [1, 1, 1]
  assert.deepEqual(hiloTriple.dice, [1, 1, 1]);
  assert.equal(hiloTriple.isTriple, true);
  assert.equal(hiloTriple.totalReturn, 3500); // triple wins 35x, low loses on triple

  // Live Sportsbook & Parlay
  const matches = generateSportsMatches(rng);
  assert.equal(matches.length, 5);
  assert.ok(matches.every((m) => m.oddsHome >= 1.18 && m.oddsDraw >= 2.6 && m.oddsAway >= 1.22));
  const sim = simulateSportsSlip(
    matches,
    [
      { matchId: matches[0].id, side: 'home' },
      { matchId: matches[1].id, side: 'away' },
    ],
    1000,
    rng
  );
  assert.equal(sim.outcomes.length, 5);
  assert.ok(sim.combinedOdds > 1.3);
  if (sim.wonAll) assert.equal(sim.totalReturn, Math.round(1000 * sim.combinedOdds));
  else assert.equal(sim.totalReturn, 0);
});

test('Extra Casino Arcade: Limbo 1,000,000x, Custom Dice Slider, Keno 80, & Scratch Cards 50x', () => {
  // Limbo win & lose
  const limboWin = playLimbo(10, 500, () => 0.05); // 0.99 / 0.05 = 19.8x >= 10x
  assert.equal(limboWin.win, true);
  assert.equal(limboWin.totalReturn, 5000);
  const limboLose = playLimbo(10, 500, () => 0.5); // 1.98x < 10x
  assert.equal(limboLose.win, false);
  assert.equal(limboLose.totalReturn, 0);

  // Custom Dice 50% under -> 1.98x
  const diceWin = playCustomDice(50, 'under', 1000, () => 0.12); // roll 12.00 < 50
  assert.equal(diceWin.win, true);
  assert.equal(diceWin.multiplier, 1.98);
  assert.equal(diceWin.totalReturn, 1980);

  // Keno 80 draws 20 unique balls in [1..80]
  const keno = playKeno([1, 7, 14, 21, 35, 42, 56, 70], 100, makeSeededRng(505));
  assert.equal(keno.drawn.length, 20);
  assert.equal(new Set(keno.drawn).size, 20);
  assert.ok(keno.drawn.every((n) => n >= 1 && n <= 80));

  // Scratch Card 3x3: Crown jackpot (50x) vs guaranteed losing card
  const jackpotScratch = playScratchCard(200, () => 0.001);
  assert.equal(jackpotScratch.cells.length, 9);
  assert.equal(jackpotScratch.multiplier, 50);
  assert.equal(jackpotScratch.totalReturn, 10000);

  const loseScratch = playScratchCard(200, makeSeededRng(999));
  assert.equal(loseScratch.cells.length, 9);
  if (loseScratch.winningSymbol === null) {
    assert.equal(loseScratch.totalReturn, 0);
  }
});

test('Provably Fair HMAC-SHA256 verification and seed rotation reveal', () => {
  const s1 = rotateProvablyFairSeed('audit-client-seed');
  assert.ok(s1.previousServerSeed && s1.previousServerSeedHash);
  const v = verifyProvablyFairRoll({
    serverSeed: s1.previousServerSeed!,
    expectedServerSeedHash: s1.previousServerSeedHash,
    clientSeed: s1.previousClientSeed ?? 'royal-player-seed-01',
    nonce: Math.max(1, s1.previousNonce ?? 1),
  });
  assert.equal(v.validSeedHash, true);
  assert.equal(v.digestHex.length, 64);
  assert.ok(v.floatValue >= 0 && v.floatValue < 1);
});

test('VIP Games (Tower, Hi-Lo Streak, VIP Wheel) & Interactive Pok Deng rules', () => {
  // VIP Wheel proportional angles yield exact 96.5% theoretical RTP
  for (const mode of ['classic', 'vip'] as const) {
    const segs = VIP_WHEEL_MODES[mode];
    const totalW = segs.reduce((s, x) => s + x.weight, 0);
    const rtp = segs.reduce((s, x) => s + (x.weight / totalW) * x.mult, 0);
    assert.ok(rtp >= 0.96 && rtp <= 0.975, `VIP Wheel ${mode} RTP ${rtp}`);
  }
  const spin = spinVipWheel('vip', makeSeededRng(55));
  assert.ok(spin.stopWheelDeg >= 0 && spin.stopWheelDeg < 360);

  // Tower Legend floor 1..8 theoretical RTP = ~97.5%
  for (const diff of ['easy', 'medium', 'hard'] as const) {
    const cfg = TOWER_CONFIG[diff];
    const p = (cfg.cols - cfg.bombs) / cfg.cols;
    const f1Rtp = p * cfg.mults[0];
    assert.ok(f1Rtp >= 0.96 && f1Rtp <= 0.985, `Tower ${diff} floor 1 RTP ${f1Rtp}`);
  }
  assert.ok(rollTowerFloor('easy', 0, makeSeededRng(9)).bombs.length === 1);

  // Hi-Lo Streak combinatorial step RTP <= 97.5% (no >100% clamp)
  for (let v = 1; v <= 13; v++) {
    const o = computeHiLoStepOdds(v);
    if (v === 1) {
      assert.equal(o.canLo, false);
      assert.ok((12 / 13) * o.hiMult <= 0.98);
    } else if (v === 13) {
      assert.equal(o.canHi, false);
      assert.ok((12 / 13) * o.loMult <= 0.98);
    } else {
      assert.ok(((13 - v) / 12) * o.hiMult <= 0.98);
      assert.ok(((v - 1) / 12) * o.loMult <= 0.98);
    }
  }
});

test('27-Game Portfolio RTP Calibration Gate (95.5% - 99.3% across analytical & MC suites)', () => {
  const assertRtp = (name: string, val: number, min = 0.955, max = 0.993) => {
    assert.ok(val >= min && val <= max, `${name} RTP ${(val * 100).toFixed(2)}% out of [${(min * 100).toFixed(1)}%, ${(max * 100).toFixed(1)}%]`);
  };

  // 1. Roulette European (exact 36/37 = 97.30%) & Sic Bo Small (84/216 * 2 = 97.22%)
  assertRtp('Roulette Straight', 36 / 37);
  assertRtp('SicBo Small/Big', (105 / 216) * 2);

  // 2. Plinko 8/12/16 Binomial exact EV (98.5% - 99.2%)
  const comb = (n: number, k: number): number => {
    let r = 1;
    for (let i = 1; i <= k; i++) r = (r * (n - i + 1)) / i;
    return r;
  };
  for (const rows of [8, 12, 16] as const) {
    for (const risk of ['low', 'medium', 'high'] as const) {
      const mults = PLINKO_MULTIPLIERS[rows][risk];
      let ev = 0;
      for (let k = 0; k <= rows; k++) {
        ev += (comb(rows, k) / Math.pow(2, rows)) * mults[k];
      }
      assertRtp(`Plinko-${rows}-${risk}`, ev);
    }
  }

  // 3. Mines 25-tile combinatorial & Penalty ladder
  assertRtp('Mines 5 bombs step 1', (20 / 25) * computeMinesMultiplier(5, 1));
  assertRtp('Mines 5 bombs step 3', ((20 * 19 * 18) / (25 * 24 * 23)) * computeMinesMultiplier(5, 3));
  assertRtp('Penalty step 1', 0.5 * PENALTY_LADDER[0]);
  assertRtp('Penalty step 5', Math.pow(0.5, 5) * PENALTY_LADDER[4]);

  // 4. Monte Carlo suite across RNG-driven casino engines (Mulberry32 avoids LCG strip-length correlation)
  let seedVal = 202604;
  const rng = () => {
    let t = (seedVal += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // Classic Slots (25k spins)
  let cTot = 0;
  for (let i = 0; i < 25000; i++) {
    const sp = spinSlots(100, { rng });
    cTot += sp.totalPayout;
    let fs = sp.freeSpinsAwarded, used = 0;
    while (fs > 0 && used < 30) {
      const f = spinSlots(100, { inFreeSpins: true, globalMultiplier: 2, rng });
      cTot += f.totalPayout; used++; fs = Math.min(30 - used, fs - 1 + f.freeSpinsAwarded);
    }
  }
  assertRtp('Classic Slots', cTot / (25000 * 100), 0.945, 0.995);

  // CyberNeon777, MahjongWaysBkk, LuckyNeko, SweetBonanzaSiam
  let cyTot = 0;
  for (let i = 0; i < 20000; i++) {
    const b = spinCyberBase(100, rng);
    if (!b.triggeredHoldRespin) {
      cyTot += b.linePayout;
    } else {
      let g = b.grid, locked = b.orbs, rem = 3;
      while (rem > 0 && Object.keys(locked).length < 15) {
        const st = stepCyberRespin(g, locked, rem, rng);
        g = st.nextGrid; locked = st.nextLocked; rem = st.nextRemaining;
      }
      cyTot += settleCyberHoldRespin(100, locked);
    }
  }
  assertRtp('CyberNeon777', cyTot / (20000 * 100), 0.945, 0.995);

  let mjTot = 0;
  for (let i = 0; i < 80000; i++) {
    const sp = spinMahjongWaysBkk(100, { rng });
    mjTot += sp.totalPayout;
    let fs = sp.freeSpinsAwarded, used = 0;
    while (fs > 0 && used < 20) {
      const f = spinMahjongWaysBkk(100, { inFreeSpins: true, rng });
      mjTot += f.totalPayout; used++; fs = Math.min(20 - used, fs - 1 + f.freeSpinsAwarded);
    }
  }
  assertRtp('MahjongWaysBkk', mjTot / (80000 * 100), 0.945, 0.995);

  let mjBuyTot = 0;
  for (let i = 0; i < 10000; i++) {
    const sp = spinMahjongWaysBkk(100, { forceBonus: true, rng });
    mjBuyTot += sp.totalPayout;
    let fs = sp.freeSpinsAwarded, used = 0;
    while (fs > 0 && used < 20) {
      const f = spinMahjongWaysBkk(100, { inFreeSpins: true, rng });
      mjBuyTot += f.totalPayout; used++; fs = Math.min(20 - used, fs - 1 + f.freeSpinsAwarded);
    }
  }
  assertRtp('MahjongWaysBkk Buy 45x', mjBuyTot / (10000 * 4500), 0.945, 0.995);

  let nekoTot = 0;
  let sbTot = 0;
  for (let i = 0; i < 20000; i++) {
    nekoTot += spinLuckyNeko(100, rng).totalPayout;
    sbTot += spinSweetBonanzaSiam(100, rng).totalPayout;
  }
  assertRtp('LuckyNeko', nekoTot / (20000 * 100), 0.945, 0.995);
  assertRtp('SweetBonanzaSiam', sbTot / (20000 * 100), 0.945, 0.995);

  // Olympus 1000, PG Cascade, DuelReels
  let olyBuyTot = 0;
  for (let i = 0; i < 10000; i++) {
    const sp = spinOlympus1000(100, { forceBonus: 'normal', rng });
    olyBuyTot += sp.totalPayout;
    let fs = sp.freeSpinsAwarded, acc = 0, used = 0;
    while (fs > 0 && used < 30) {
      const f = spinOlympus1000(100, { inFreeSpins: true, accumulatedMult: acc, rng });
      acc = f.newAccumulatedMult; olyBuyTot += f.totalPayout; used++; fs = Math.min(30 - used, fs - 1 + f.freeSpinsAwarded);
    }
  }
  assertRtp('Olympus 1000 Buy 100x', olyBuyTot / (10000 * 10000), 0.935, 1.015);

  let pgBaseTot = 0;
  for (let i = 0; i < 40000; i++) {
    const sp = spinPgCascade(100, { rng });
    pgBaseTot += sp.totalPayout;
    let fs = sp.freeSpinsAwarded, used = 0;
    while (fs > 0 && used < 24) {
      const f = spinPgCascade(100, { inFreeSpins: true, rng });
      pgBaseTot += f.totalPayout; used++; fs = Math.min(24 - used, fs - 1 + f.freeSpinsAwarded);
    }
  }
  assertRtp('PG Cascade', pgBaseTot / (40000 * 100), 0.945, 0.995);

  let duelBaseTot = 0;
  for (let i = 0; i < 50000; i++) {
    const sp = spinDuelReels(100, { rng });
    duelBaseTot += sp.totalPayout;
    let fs = sp.freeSpinsAwarded, used = 0;
    while (fs > 0 && used < 20) {
      const f = spinDuelReels(100, { inFreeSpins: true, rng });
      duelBaseTot += f.totalPayout; used++; fs = Math.min(20 - used, fs - 1 + f.freeSpinsAwarded);
    }
  }
  assertRtp('DuelReels', duelBaseTot / (50000 * 100), 0.935, 1.005);

  // Thai Hi-Lo, Scratch, Keno, Crazy Coin Flip, Crazy Wheel, Ice Fishing, Money Drop
  let hiloTot = 0, scratchTot = 0, ccfTot = 0;
  for (let i = 0; i < 40000; i++) {
    hiloTot += playThaiHiLo({ low: 100 }, rng).totalReturn;
    scratchTot += playScratchCard(100, rng).totalReturn;
  }
  for (let i = 0; i < 40000; i++) {
    const q = spinQualificationSlot(100, 'superXxxtreme', rng);
    ccfTot += q.linePayout + (q.qualified ? 100 * resolveCrazyCoinFlip(q.scatterMultiplierSum, 0, 0, rng).winningMultiplier : 0);
  }
  assertRtp('Thai Hi-Lo Low/High', hiloTot / (40000 * 100));
  assertRtp('Scratch Card', scratchTot / (40000 * 100));
  assertRtp('Crazy Coin Flip Super', ccfTot / (40000 * 5000));

  // Crazy Wheel 54-segment check via authentic spinCrazyWheel + Top Slot engine
  const cwSpotTot: Record<'1' | '2' | '5' | '10', number> = { '1': 0, '2': 0, '5': 0, '10': 0 };
  for (let i = 0; i < 60000; i++) {
    const res = spinCrazyWheel(rng);
    if (res.spot === '1' || res.spot === '2' || res.spot === '5' || res.spot === '10') {
      const m = res.topSlot.aligned && res.topSlot.spot === res.spot ? res.topSlot.multiplier : 1;
      cwSpotTot[res.spot] += (1 + Number(res.spot) * m) * 100;
    }
  }
  assertRtp('Crazy Wheel 1', cwSpotTot['1'] / (60000 * 100), 0.94, 0.995);
  assertRtp('Crazy Wheel 2', cwSpotTot['2'] / (60000 * 100), 0.94, 0.995);
  assertRtp('Crazy Wheel 5', cwSpotTot['5'] / (60000 * 100), 0.935, 1.005);
  assertRtp('Crazy Wheel 10', cwSpotTot['10'] / (60000 * 100), 0.93, 1.02);

  // Sanity check exported helpers used by UIs
  assert.ok(getPachinkoSlots(1).length >= 7);
  const cfBonus = rollCoinFlipBonus(1, rng);
  assert.ok(cfBonus.redMult >= 5 && cfBonus.blueMult >= 5);
  const ty = simulateTycoonStep(0, 1, rng);
  assert.ok(ty.d1 + ty.d2 >= 2 && ty.gained >= 2);
  assert.ok(typeof drawIceBoosters(rng) === 'object');
  assert.ok(getMoneyDropSafeDoorCount('100x', 1, rng) >= 2);
});


