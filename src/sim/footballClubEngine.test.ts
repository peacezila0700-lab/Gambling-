import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialStocks } from './marketEngine';
import {
  NAMING_RIGHTS_DEALS,
  SHIRT_SPONSORS,
  buyPlayerFromMarket,
  computeEffectiveTeamRating,
  computeWeeklyWageBill,
  ensureDeepFootballState,
  promoteYouthPlayer,
  renewPlayerContract,
  sellSquadPlayer,
  setClubTactics,
  setClubTicketPrice,
  signSponsorDeal,
  simulateDeepMatchday,
  sortLeagueTable,
  upgradeClubFacility,
  upgradeClubStaff,
} from './footballClubEngine';
import type { StockAsset } from './types';

function makeOwnedClub(symbol = 'LIVERX'): StockAsset {
  const stocks = createInitialStocks();
  const raw = stocks.find((s) => s.symbol === symbol);
  assert.ok(raw, `Stock ${symbol} must exist`);
  return {
    ...raw,
    footballState: ensureDeepFootballState(raw),
  };
}

test('ensureDeepFootballState generates 18-player squad, 8-club league table, transfer market, and youth candidates', () => {
  const stock = makeOwnedClub('LIVERX');
  const club = stock.footballState!;

  assert.equal(club.squad?.length, 18, 'Squad should start with 18 named players');
  assert.equal(club.leagueTable?.length, 8, 'League table should have 8 clubs');
  assert.ok((club.transferMarket?.length ?? 0) >= 6, 'Transfer market should list players');
  assert.ok((club.youthCandidates?.length ?? 0) >= 3, 'Youth academy should offer prospects');
  assert.ok(computeWeeklyWageBill(club) > 0, 'Weekly wage bill must be positive');
  assert.ok(computeEffectiveTeamRating(club) >= 50, 'Effective rating should be realistic');
  assert.ok(club.leagueTable!.some((r) => r.isPlayerClub), 'League table must include player club');
});

test('tactics, ticket price elasticity, staff upgrades, and facility upgrades update club cleanly', () => {
  let stock = makeOwnedClub('SIAMFC');
  const baseRating = computeEffectiveTeamRating(stock.footballState!);

  stock = setClubTactics(stock, '4-3-3', 'gegenpress');
  assert.equal(stock.footballState!.formation, '4-3-3');
  assert.equal(stock.footballState!.tacticStyle, 'gegenpress');

  stock = setClubTicketPrice(stock, 180);
  assert.equal(stock.footballState!.ticketPriceUsd, 180);
  stock = setClubTicketPrice(stock, 9999);
  assert.ok(stock.footballState!.ticketPriceUsd <= 260, 'Ticket price must be clamped');

  const prevTrainingLvl = stock.footballState!.facilities!.trainingLevel;
  const facRes = upgradeClubFacility(stock, 'trainingLevel');
  assert.ok(facRes.costUsd > 0, `Facility upgrade should cost money: ${facRes.summaryTh}`);
  stock = facRes.updatedStock;
  assert.equal(stock.footballState!.facilities!.trainingLevel, prevTrainingLvl + 1);

  const staffRes = upgradeClubStaff(stock, 'headCoachLevel');
  assert.ok(staffRes.costUsd > 0, `Staff upgrade should cost money: ${staffRes.summaryTh}`);
  stock = staffRes.updatedStock;
  assert.ok(computeEffectiveTeamRating(stock.footballState!) >= baseRating, 'Rating should benefit from upgrades');
});

test('transfer market buy/sell, contract renewal, and youth promotion manage squad & budget', () => {
  let stock = makeOwnedClub('LIVERX');
  const target = stock.footballState!.transferMarket![0];

  const buyRes = buyPlayerFromMarket(stock, target.id, 1);
  assert.ok(buyRes.feeUsd > 0, `Buying player should charge fee: ${buyRes.summaryTh}`);
  stock = buyRes.updatedStock;
  assert.equal(stock.footballState!.squad!.length, 19);
  assert.ok(stock.footballState!.squad!.some((p) => p.id === target.id));

  // Renew contract (+2 years)
  const player = stock.footballState!.squad![0];
  const oldYears = player.contractYears;
  const renewRes = renewPlayerContract(stock, player.id);
  assert.ok(renewRes.signingBonusUsd > 0, `Renewing contract should return bonus: ${renewRes.summaryTh}`);
  stock = renewRes.updatedStock;
  assert.equal(
    stock.footballState!.squad!.find((p) => p.id === player.id)?.contractYears,
    Math.min(5, oldYears + 2)
  );

  // Promote youth prospect
  const prospect = stock.footballState!.youthCandidates![0];
  const promoRes = promoteYouthPlayer(stock, prospect.id, 2);
  stock = promoRes.updatedStock;
  assert.ok(stock.footballState!.squad!.some((p) => p.id === prospect.id));

  // Sell player
  const sellRes = sellSquadPlayer(stock, target.id);
  assert.ok(sellRes.proceedsUsd > 0, `Selling player should yield proceeds: ${sellRes.summaryTh}`);
  stock = sellRes.updatedStock;
  assert.ok(!stock.footballState!.squad!.some((p) => p.id === target.id));
});

test('sponsor deals check club rating requirements and apply annual revenue', () => {
  let stock = makeOwnedClub('SIAMFC');
  const starterShirt = SHIRT_SPONSORS[0];
  const luxuryShirt = SHIRT_SPONSORS[SHIRT_SPONSORS.length - 1];

  const failRes = signSponsorDeal(stock, luxuryShirt);
  assert.equal(failRes.updatedStock.footballState?.shirtSponsorNameTh, stock.footballState?.shirtSponsorNameTh, 'Low-rated club cannot sign luxury watch shirt sponsor');

  const okRes = signSponsorDeal(stock, starterShirt);
  stock = okRes.updatedStock;
  assert.equal(stock.footballState!.shirtSponsorNameTh, starterShirt.nameTh);

  const namingRes = signSponsorDeal(stock, NAMING_RIGHTS_DEALS[0]);
  assert.equal(namingRes.updatedStock.footballState!.namingRightsNameTh, NAMING_RIGHTS_DEALS[0].nameTh);
});

test('simulateDeepMatchday plays full 14-round season, sorts league table, and awards trophy log', () => {
  let stock = makeOwnedClub('MANUTD');
  const initialPlayed = stock.footballState!.leagueTable!.find((r) => r.isPlayerClub)!.played;
  assert.equal(initialPlayed, 0);

  for (let i = 0; i < 14; i++) {
    const res = simulateDeepMatchday(stock, 100 + i);
    stock = res.updatedStock;
    assert.ok(res.summaryTh.length > 0, 'Each matchday must produce a Thai match summary');
  }

  const club = stock.footballState!;
  assert.ok((club.matchHistory?.length ?? 0) >= 14, 'Match history should log all 14 matches');
  const sorted = sortLeagueTable(club.leagueTable!);
  assert.ok(sorted[0].pts >= sorted[1].pts, 'League table must sort by points descending');
  assert.ok(club.seasonNumber! >= 2, 'After 14 rounds season should roll into season 2');
});

test('simulateDeepMatchday tracks matchday possession, shots, cards, FFP status, and Domestic Cup stages', () => {
  let stock = makeOwnedClub('LIVERX');
  assert.ok(stock.footballState!.cupStage, 'Initial club should have a Domestic Cup stage');
  assert.ok(stock.footballState!.ffpStatus, 'Initial club should compute FFP status');

  for (let i = 0; i < 6; i++) {
    const res = simulateDeepMatchday(stock, 500 + i);
    stock = res.updatedStock;
  }

  const club = stock.footballState!;
  const latestLog = club.matchHistory![0];
  assert.ok(latestLog, 'Latest match log must exist');
  assert.ok(
    typeof latestLog.possessionPct === 'number' && latestLog.possessionPct >= 30 && latestLog.possessionPct <= 75,
    `Expected realistic possession %, got ${latestLog.possessionPct}`
  );
  assert.ok(typeof latestLog.shotsOnTarget === 'number' && latestLog.shotsOnTarget >= 1);
  assert.ok(typeof latestLog.yellowCards === 'number' && latestLog.yellowCards >= 0);
  assert.ok(typeof latestLog.redCards === 'number' && latestLog.redCards >= 0);
  const hasCupMatch = (club.matchHistory ?? []).some((m) => (m.competitionTh ?? '').includes('Cup') || (m.competitionTh ?? '').includes('ถ้วย'));
  assert.equal(hasCupMatch, true, 'Domestic Cup match must be logged on round 3/6');
  assert.ok(['compliant', 'warning', 'breach'].includes(club.ffpStatus!), 'FFP status must be valid');
});

