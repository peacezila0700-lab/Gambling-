import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../state/gameState';
import {
  advanceDebtEscalation,
  arrestPlayer,
  buyLandParcel,
  buyRentalBuilding,
  createAiAppProject,
  developOrTrainProject,
  expungeCriminalRecord,
  getAutoTunePreset,
  hasActiveCriminalRecord,
  investPrivateCompany,
  launderDirtyCash,
  payBailOrBribe,
  repairRentalBuilding,
  resolveCareerMiniGame,
  sellLandParcel,
  stepPrisonDay,
  stepSimsNeeds,
  tickInvestmentEmpireDay,
} from './deepLifeSystems';
import { getSurfaceAt, getSurfacePhysics } from '../engine/cityCollisions';
import { computePropImpactKnockdown } from '../engine/destructibleProps';

describe('deepLifeSystems — Debt Ladder, Crime/Prison, Investments, AI Studio & Physics helpers', () => {
  it('progresses graduated debt escalation Stage 0 -> 1 -> 2 -> 3 -> 4 -> 5 without instant death', () => {
    let state = createInitialGameState('office_salary');
    state = {
      ...state,
      cashThb: 0,
      realEstates: [
        { propertyId: 'prop_dorm', nameTh: 'ห้องเช่าเล็ก', tier: 'dorm', monthlyRentThb: 4500, owned: false },
        { propertyId: 'prop_condo', nameTh: 'คอนโดหรู', tier: 'condo', monthlyRentThb: 18000, owned: true },
      ],
      currentPropertyId: 'prop_condo',
      bank: { ...state.bank, balanceThb: 0, savingsThb: 0, creditDebtThb: 400000, creditScore: 700 },
    };

    const s1 = advanceDebtEscalation(state);
    assert.equal(s1.stage, 1);
    assert.ok((s1.nextState.bank.creditScore ?? 700) < 700);

    const s2 = advanceDebtEscalation(s1.nextState);
    assert.equal(s2.stage, 2);

    const s3 = advanceDebtEscalation(s2.nextState);
    assert.equal(s3.stage, 3);
    assert.equal(s3.nextState.currentPropertyId, 'prop_dorm');

    const s4 = advanceDebtEscalation(s3.nextState);
    assert.equal(s4.stage, 4);
    assert.equal(s4.nextState.bank.accountFrozen, true);

    const s5 = advanceDebtEscalation(s4.nextState);
    assert.equal(s5.stage, 5);
    assert.equal(s5.nextState.bank.accountFrozen, false);
    assert.equal(s5.nextState.bank.creditDebtThb, 0);
    assert.equal(s5.nextState.bankrupt, false);
    assert.ok(s5.nextState.cashThb >= 3500, 'Bankruptcy discharge leaves survival cash for fresh start');
    assert.equal(s5.nextState.debtStage, 0);
  });

  it('handles arrest, active prison routine, bail/lawyer, and criminal record expungement', () => {
    let state = createInitialGameState('office_salary');
    state = { ...state, cashThb: 250000, dirtyCashThb: 45000 };
    state = arrestPlayer(state, 'ขโมยรถยนต์และขับหนีตำรวจ', 2);

    assert.ok(state.inPrisonDays > 0);
    assert.equal(state.dirtyCashThb, 0, 'Dirty cash is confiscated on arrest');
    assert.equal(hasActiveCriminalRecord(state.criminalRecord), true);

    const day1 = stepPrisonDay(state, 'gym');
    assert.ok((day1.nextState.stats.fitness ?? 0) > (state.stats.fitness ?? 50));
    assert.equal(day1.nextState.inPrisonDays, state.inPrisonDays - 1);

    const bail = payBailOrBribe(day1.nextState, 'bail');
    assert.equal(bail.ok, true);
    assert.equal(bail.nextState.inPrisonDays, 0);
    assert.equal(hasActiveCriminalRecord(bail.nextState.criminalRecord), true);

    const exp = expungeCriminalRecord(bail.nextState);
    assert.equal(exp.ok, true);
    assert.equal(hasActiveCriminalRecord(exp.nextState.criminalRecord), false);
  });

  it('runs Investment Empire (Private Equity, Land Speculation, Rental Buildings, AI/App Studio) and daily tick', () => {
    let state = createInitialGameState('tycoon_heir');
    state = { ...state, cashThb: 8000000 };

    const eq = investPrivateCompany(state, 'co_ev_auto', 500000);
    assert.equal(eq.ok, true);
    state = eq.nextState;

    const land = buyLandParcel(state, 'land_eec');
    assert.equal(land.ok, true);
    state = land.nextState;

    const rent = buyRentalBuilding(state, 'rent_dorm');
    assert.equal(rent.ok, true);
    state = rent.nextState;

    const proj = createAiAppProject(state, 'BKK-GPT', 'ai_model');
    assert.equal(proj.ok, true);
    state = proj.nextState;
    const pid = state.investments!.aiAppProjects[0].projectId;

    // Train until launched
    for (let i = 0; i < 4; i++) {
      state = { ...state, stats: { ...state.stats, energy: 100 } };
      state = developOrTrainProject(state, pid).nextState;
    }
    assert.equal(state.investments!.aiAppProjects[0].launched, true);

    const tick = tickInvestmentEmpireDay(state);
    assert.ok(tick.totalPassiveIncomeThb > 15000, 'Passive empire income accumulates across PE, rent, and AI');
    assert.ok(
      tick.nextState.investments!.landParcels[0].currentValueThb >
        state.investments!.landParcels[0].purchasePriceThb
    );

    const rep = repairRentalBuilding(tick.nextState, tick.nextState.investments!.rentalBuildings[0].buildingId);
    assert.equal(rep.ok, true);
    assert.equal(rep.nextState.investments!.rentalBuildings[0].conditionPct, 100);

    const sold = sellLandParcel(rep.nextState, rep.nextState.investments!.landParcels[0].parcelId);
    assert.equal(sold.ok, true);
    assert.ok(sold.profitThb > 0);
  });

  it('launders dirty cash, applies Auto-Tune presets, settles career shifts, and steps Sims needs', () => {
    let state = createInitialGameState('office_salary');
    state = { ...state, dirtyCashThb: 100000 };
    const launder = launderDirtyCash(state, 50000, 'sme_front');
    assert.equal(launder.ok, true);
    assert.equal(launder.cleanReceivedThb, 43000);
    assert.equal(launder.nextState.dirtyCashThb, 50000);

    const driftPreset = getAutoTunePreset('drift');
    assert.equal(driftPreset.dyno.finalDriveRatio, 4.35);

    const shift = resolveCareerMiniGame(launder.nextState, 'software_ai', 110);
    assert.ok(shift.payoutThb > 14000);

    const nextNeeds = stepSimsNeeds(shift.nextState.stats, 3);
    assert.ok((nextNeeds.bladder ?? 100) < 85);
  });

  it('detects island surfaces (asphalt, sand, shallow_water, deep_water) and prop impact knockdowns', () => {
    assert.equal(getSurfaceAt(0, 0), 'asphalt');
    assert.equal(getSurfaceAt(130, 0), 'sand');
    assert.equal(getSurfaceAt(164, 0), 'shallow_water');
    assert.equal(getSurfaceAt(185, 0), 'deep_water');

    const sandPhys = getSurfacePhysics('sand', false);
    const asphaltPhys = getSurfacePhysics('asphalt', false);
    assert.ok(sandPhys.gripMult < asphaltPhys.gripMult);
    assert.ok(sandPhys.rollingDrag > asphaltPhys.rollingDrag);

    const hit = computePropImpactKnockdown('streetlamp', 20, 0, 1);
    assert.equal(hit.knockedDown, true);
    assert.ok(hit.speedRetention < 1 && hit.vehicleDamage > 0);
    const softTap = computePropImpactKnockdown('streetlamp', 1.2, 0, 1);
    assert.equal(softTap.knockedDown, false);
  });
});
