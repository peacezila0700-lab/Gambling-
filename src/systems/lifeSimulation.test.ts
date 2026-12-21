import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../state/gameState';
import {
  bankTransferThb,
  batchWorkDays,
  buyBusinessSink,
  buyLuxurySinkAsset,
  completeLiveActivity,
  computeDailyAccountingSummary,
  computeDailyUpkeepThb,
  computeLoanLimits,
  equipOwnedOutfit,
  orderSasomOutfit,
  emergencyFuelDelivery,
  refuelActiveVehicle,
  rentAndOpenCustomShop,
  retireAndEndLifeManually,
  studyAtLibrary,
  upgradePcPart,
  upgradePlayerShop,
  upgradeVehicleFullSpec,
} from './lifeSimulation';
import { repayLoanShark } from './economySystem';
import { resolveSmsMessage } from './socialSystem';
import { DEFAULT_DYNO_TUNE } from '../engine/vehiclePhysics';
import { isVehicleElectricPowertrain } from '../data/vehicles';

test('9 Thai origins produce sharply distinct starting cash, debts, and daily upkeep', () => {
  const slum = createInitialGameState('slum_debt');
  const office = createInitialGameState('office_salary');
  const tycoon = createInitialGameState('tycoon_heir');

  assert.equal(slum.cashThb, 650);
  assert.equal(slum.bank.loanSharkDebtThb, 45000);
  assert.equal(office.cashThb, 28000);
  assert.equal(tycoon.cashThb, 15000000);
  assert.ok(computeDailyUpkeepThb(tycoon) > 40000, 'Tycoon heir must pay heavy realistic daily luxury upkeep');
  assert.ok(computeDailyUpkeepThb(slum) < 1000, 'Slum origin has much lower daily upkeep');
});

test('SASOM Pre-Order requires waiting for arrival days before equipping', () => {
  const s0 = createInitialGameState('tycoon_heir');
  const ord = orderSasomOutfit(s0, 'chrome_hearts_cross');
  assert.equal(ord.success, true);
  assert.equal(ord.state.pendingOrders?.length, 1);
  assert.equal(ord.state.pendingOrders?.[0].isPreOrder, true);

  // Cannot equip immediately before delivery arrives!
  const earlyEquip = equipOwnedOutfit(ord.state, 'chrome_hearts_cross');
  assert.equal(earlyEquip.success, false);

  // Batch work 7 days advances past arrivalDay and delivers parcel automatically!
  const withJob = {
    ...ord.state,
    career: {
      careerId: 'sme_director',
      titleTh: 'ผู้บริหาร',
      level: 3,
      monthlySalaryThb: 180000,
      performance: 70,
      workedToday: false,
      shiftsCompleted: 0,
    },
  };
  const after7 = batchWorkDays(withJob, 7);
  assert.equal(after7.success, true);
  const equipOk = equipOwnedOutfit(after7.state, 'chrome_hearts_cross');
  assert.equal(equipOk.success, true);
  assert.equal(equipOk.state.outfit.outfitId, 'chrome_hearts_cross');
});

test('batchWorkDays 30 days pays salary + bonus, deducts upkeep, and drains energy/raises stress', () => {
  const s0 = createInitialGameState('office_salary');
  const res = batchWorkDays(s0, 30);
  assert.equal(res.success, true);
  assert.equal(res.state.day, s0.day + 30);
  assert.ok(res.state.stats.energy < s0.stats.energy, '30 days of work must drain energy');
  assert.ok(res.state.stats.stress > s0.stats.stress, '30 days of work must increase stress');
});

test('unlimited THB bank slider deposit/withdraw works for multi-million amounts', () => {
  const s0 = createInitialGameState('tycoon_heir');
  const wd = bankTransferThb(s0, 'withdraw', 25000000);
  assert.equal(wd.success, true);
  assert.equal(wd.state.cashThb, s0.cashThb + 25000000);
  assert.equal(wd.state.bank.savingsThb, s0.bank.savingsThb - 25000000);

  const dep = bankTransferThb(wd.state, 'deposit', 10000000);
  assert.equal(dep.success, true);
  assert.equal(dep.state.cashThb, wd.state.cashThb - 10000000);
});

test('luxury money sinks, businesses, gas refuel, and manual sandbox retirement work cleanly', () => {
  const s0 = createInitialGameState('tycoon_heir');
  const sCash = bankTransferThb(s0, 'withdraw', 60000000).state;
  const plate = buyLuxurySinkAsset(sCash, 'plate_9999');
  assert.equal(plate.success, true);
  const biz = buyBusinessSink(plate.state, 'biz_street_cafe');
  assert.equal(biz.success, true);

  const lowFuel = {
    ...biz.state,
    vehicles: biz.state.vehicles.map((v) => ({ ...v, fuel: 25 })),
  };
  const refueled = refuelActiveVehicle(lowFuel);
  assert.equal(refueled.success, true);
  assert.equal(refueled.state.vehicles[0].fuel, 100);

  // Never auto-ended, only when player clicks retire manually
  assert.equal(refueled.state.endedReason, null);
  const retired = retireAndEndLifeManually(refueled.state);
  assert.ok(retired.endedReason && retired.endingType);
});

test('strict loan caps prevent infinite borrowing from both bank and loan shark', () => {
  let state = createInitialGameState('office_salary');
  const limits = computeLoanLimits(state);
  assert.ok(limits.bankAvailableThb > 0);
  assert.ok(limits.sharkMaxBorrowPrincipalThb > 0);

  // Exceeding cumulative shark cap is immediately blocked
  const overShark = bankTransferThb(state, 'borrow_shark', limits.sharkMaxBorrowPrincipalThb + 50000);
  assert.equal(overShark.success, false);

  // Max 2 loans per day enforced strictly
  const l1 = bankTransferThb(state, 'borrow_bank', 10000);
  assert.equal(l1.success, true);
  const l2 = bankTransferThb(l1.state, 'borrow_shark', 10000);
  assert.equal(l2.success, true);
  const l3 = bankTransferThb(l2.state, 'borrow_shark', 10000);
  assert.equal(l3.success, false, 'Third loan in same day must be rejected');
});

test('gas car CANNOT swap to EV Tri-Motor until EV Battery Pack is installed first', () => {
  const richGas = createInitialGameState('rich'); // Starts with Nissan GT-R R35 (ICE)
  const sWithCash = bankTransferThb(richGas, 'withdraw', 1500000).state;
  assert.equal(sWithCash.vehicles[0].hasEvBatteryPack, false);

  // Attempt EV motor swap BEFORE EV battery pack -> MUST FAIL
  const blocked = upgradeVehicleFullSpec(sWithCash, { kind: 'engine_swap', swapId: 'ev_tri_motor' });
  assert.equal(blocked.success, false);

  // Install EV Battery Pack first -> succeeds
  const installed = upgradeVehicleFullSpec(sWithCash, { kind: 'install_ev_battery' });
  assert.equal(installed.success, true);
  assert.equal(installed.state.vehicles[0].hasEvBatteryPack, true);

  // Now EV Tri-Motor swap succeeds!
  const swapped = upgradeVehicleFullSpec(installed.state, { kind: 'engine_swap', swapId: 'ev_tri_motor' });
  assert.equal(swapped.success, true);
  assert.equal(swapped.state.vehicles[0].upgrades.engineSwap, 'ev_tri_motor');
});

test('PC rig upgrades, live stream rewards, City Library study, custom shop & P&L accounting work', () => {
  let state = createInitialGameState('tycoon_heir');
  const gpuUp = upgradePcPart(state, 'gpu');
  assert.equal(gpuUp.success, true);
  state = gpuUp.state;
  assert.equal(state.pcRig?.gpu, 3);

  const streamRes = completeLiveActivity(state, { kind: 'stream', qualityScore: 92, titleTh: 'ไลฟ์เกมจัดเต็ม' });
  assert.equal(streamRes.success, true);
  state = streamRes.state;
  assert.ok((state.pcRig?.followers ?? 0) > 100);

  const libRes = studyAtLibrary(state, 'lib_finance');
  assert.equal(libRes.success, true);
  state = libRes.state;

  const shopRes = rentAndOpenCustomShop(state, 'loc_siam_sq', 'shop_cafe', 'Kafae Siam Signature');
  assert.equal(shopRes.success, true);
  state = shopRes.state;
  assert.equal(state.playerShops?.length, 1);

  const upShop = upgradePlayerShop(state, state.playerShops![0].shopId, 'decor');
  assert.equal(upShop.success, true);
  state = upShop.state;
  assert.equal(state.playerShops![0].decorLevel, 2);

  const acc = computeDailyAccountingSummary(state);
  assert.ok(acc.customShopsRevThb > 0);
});

test('partial ฿1 debt repayment adds +0 creditScore and negative-cash SMS scam does not increase cashThb', () => {
  const baseOffice = createInitialGameState('office_salary');
  const withBankDebt = bankTransferThb(baseOffice, 'borrow_bank', 20000);
  assert.equal(withBankDebt.success, true);
  const scoreBeforeBank = withBankDebt.state.bank.creditScore ?? 680;
  const partialBank = bankTransferThb(withBankDebt.state, 'repay_bank', 1);
  assert.equal(partialBank.success, true);
  assert.equal(partialBank.state.bank.creditDebtThb, withBankDebt.state.bank.creditDebtThb - 1);
  assert.equal(partialBank.state.bank.creditScore, scoreBeforeBank);

  const slum = createInitialGameState('slum_debt');
  const scoreBeforeShark = slum.bank.creditScore ?? 680;
  const partialShark = repayLoanShark(slum, 1);
  assert.equal(partialShark.success, true);
  assert.equal(partialShark.state.bank.loanSharkDebtThb, slum.bank.loanSharkDebtThb - 1);
  assert.equal(partialShark.state.bank.creditScore, scoreBeforeShark);

  const overdraftState = {
    ...baseOffice,
    cashThb: -5000,
    bank: { ...baseOffice.bank, balanceThb: -5000 },
  };
  const scamRes = resolveSmsMessage(overdraftState, 'sms_init_1', 'accept');
  assert.equal(scamRes.success, true);
  assert.equal(scamRes.state.cashThb, -5000);
  assert.equal(scamRes.state.smsInbox.find((m) => m.smsId === 'sms_init_1')?.resolved, true);
});

test('garage cooling, clutch, and drivetrain conversion upgrades persist and update vehicle specs', () => {
  const s0 = createInitialGameState('tycoon_heir');
  const sCash = bankTransferThb(s0, 'withdraw', 1000000).state;
  const baseTop = sCash.vehicles[0].topSpeed;

  const coolRes = upgradeVehicleFullSpec(sCash, { kind: 'cooling' });
  assert.equal(coolRes.success, true);
  assert.equal(coolRes.state.vehicles[0].upgrades.cooling, 1);

  const clutchRes = upgradeVehicleFullSpec(coolRes.state, { kind: 'clutch' });
  assert.equal(clutchRes.success, true);
  assert.equal(clutchRes.state.vehicles[0].upgrades.clutch, 1);
  assert.ok(clutchRes.state.vehicles[0].topSpeed > baseTop);

  const dtRes = upgradeVehicleFullSpec(clutchRes.state, {
    kind: 'drivetrain',
    drivetrain: 'awd',
    priceThb: 95000,
    labelTh: 'AWD ขับ 4 ล้อ',
  });
  assert.equal(dtRes.success, true);
  assert.equal(dtRes.state.vehicles[0].upgrades.drivetrain, 'awd');

  // Re-applying same drivetrain fails gracefully
  const dupDt = upgradeVehicleFullSpec(dtRes.state, {
    kind: 'drivetrain',
    drivetrain: 'awd',
    priceThb: 95000,
    labelTh: 'AWD ขับ 4 ล้อ',
  });
  assert.equal(dupDt.success, false);
});

test('accountFrozen blocks deposit/withdraw/borrow_bank but permits debt repayment', async () => {
  const { depositOrWithdrawSavings } = await import('./economySystem');
  const base = createInitialGameState('office_salary');
  const frozen = {
    ...base,
    cashThb: 50_000,
    bank: {
      ...base.bank,
      balanceThb: 50_000,
      savingsThb: 40_000,
      creditDebtThb: 12_000,
      loanSharkDebtThb: 8_000,
      accountFrozen: true,
    },
  };

  assert.equal(bankTransferThb(frozen, 'deposit', 5_000).success, false);
  assert.equal(bankTransferThb(frozen, 'withdraw', 5_000).success, false);
  assert.equal(bankTransferThb(frozen, 'borrow_bank', 5_000).success, false);
  assert.equal(depositOrWithdrawSavings(frozen, 5_000, 'deposit').success, false);
  assert.equal(depositOrWithdrawSavings(frozen, 5_000, 'withdraw').success, false);

  const repayBank = bankTransferThb(frozen, 'repay_bank', 4_000);
  assert.equal(repayBank.success, true);
  assert.equal(repayBank.state.bank.creditDebtThb, 8_000);

  const repayShark = bankTransferThb(frozen, 'repay_shark', 3_000);
  assert.equal(repayShark.success, true);
  assert.equal(repayShark.state.bank.loanSharkDebtThb, 5_000);
});

test('Stage 5 bankruptcy seizes web wallets and investments while keeping hidden safeCashThb', async () => {
  const { advanceDebtEscalation } = await import('./deepLifeSystems');
  const base = createInitialGameState('slum_debt');
  const stage4State = {
    ...base,
    cashThb: 0,
    safeCashThb: 42_000,
    casinoWalletThb: 180_000,
    exchangeWalletThb: 250_000,
    exchangePositions: [
      {
        positionId: 'pos_1',
        symbol: 'BTC/USDT',
        name: 'Bitcoin',
        side: 'long' as const,
        lots: 0.1,
        contractUnits: 1,
        leverage: 10,
        entryPrice: 95_000,
        marginThb: 33_250,
        openedDay: 1,
      },
    ],
    investments: {
      privateEquities: [],
      landParcels: [
        {
          parcelId: 'land_1',
          nameTh: 'ที่ดินเอกมัยแปลงสวย',
          districtTh: 'เอกมัย',
          boughtDay: 1,
          purchasePriceThb: 500_000,
          currentValueThb: 520_000,
          zonedFor: 'commercial' as const,
        },
      ],
      rentalBuildings: [],
      aiAppProjects: [
        {
          projectId: 'app_1',
          nameTh: 'PromptBKK',
          kind: 'saas_platform' as const,
          version: 2,
          qualityScore: 60,
          activeUsers: 450,
          dailyRevenueThb: 1_200,
          dailyServerCostThb: 300,
          bugsCount: 1,
          launched: true,
          createdDay: 1,
        },
      ],
    },
    debtStage: 4 as const,
    bank: {
      ...base.bank,
      balanceThb: 0,
      savingsThb: 0,
      creditDebtThb: 300_000,
      loanSharkDebtThb: 200_000,
      accountFrozen: true,
    },
  };

  const res = advanceDebtEscalation(stage4State);
  assert.equal(res.stage, 5);
  assert.equal(res.nextState.bankrupt, false);
  assert.ok(res.nextState.cashThb >= 3500);
  assert.equal(res.nextState.casinoWalletThb, 0);
  assert.equal(res.nextState.exchangeWalletThb, 0);
  assert.equal(res.nextState.exchangePositions?.length, 0);
  assert.equal(res.nextState.investments?.landParcels.length, 0);
  assert.equal(res.nextState.investments?.aiAppProjects.length, 1);
  assert.equal(res.nextState.safeCashThb, 42_000);
});

test('mortgages accrue +0.35%/day interest, foreclose past 30 days, and computeNetWorthThb accounts for wallets & liabilities', async () => {
  const { computeNetWorthThb, sleepAndAdvanceDay } = await import('./economySystem');
  const { mortgageOwnedVehicle } = await import('../sim/exchangeCatalog');

  const tycoon = createInitialGameState('tycoon_heir');
  const targetVeh = tycoon.vehicles[0];
  const mortRes = mortgageOwnedVehicle(tycoon, targetVeh.instanceId);
  assert.equal(mortRes.ok, true);
  const mort = mortRes.state.mortgagedAssets?.[0];
  assert.ok(mort);

  // Verify net worth includes web wallets, safeCashThb, investments & subtracts mortgage liabilities
  const netBefore = computeNetWorthThb(mortRes.state);
  const withExtras = {
    ...mortRes.state,
    casinoWalletThb: 50_000,
    exchangeWalletThb: 75_000,
    safeCashThb: 25_000,
  };
  assert.equal(computeNetWorthThb(withExtras), netBefore + 150_000);

  // Next day accrues +0.35% interest
  const day2 = sleepAndAdvanceDay(mortRes.state);
  const nextRedeem = day2.state.mortgagedAssets?.[0]?.redeemCostThb ?? 0;
  assert.equal(nextRedeem, Math.round(mort.redeemCostThb * 1.0035));

  // Past 30 days triggers foreclosure & removes the mortgaged vehicle
  const overdueState = {
    ...mortRes.state,
    day: mort.mortgagedDay + 30,
  };
  const foreclosed = sleepAndAdvanceDay(overdueState);
  assert.equal(foreclosed.state.mortgagedAssets?.length, 0);
  assert.equal(
    foreclosed.state.vehicles.some((v) => v.instanceId === targetVeh.instanceId),
    false
  );
});

test('playWithPet boosts fun/social/happiness/stress and sleepAndAdvanceDay simulates pet upkeep & partner affection', async () => {
  const { adoptPet, playWithPet, proposeMarriage, startDatingPartner } = await import('./socialSystem');
  const { sleepAndAdvanceDay } = await import('./economySystem');

  const rich = bankTransferThb(createInitialGameState('tycoon_heir'), 'withdraw', 500_000).state;

  // Reject unowned pet play
  const notOwned = playWithPet(rich, 'pet_corgi');
  assert.equal(notOwned.success, false);

  // Adopt pet & play with treats
  const adopted = adoptPet(rich, 'pet_corgi');
  assert.equal(adopted.success, true);
  const stressed = {
    ...adopted.state,
    stats: { ...adopted.state.stats, stress: 50, fun: 40, social: 45, happiness: 50 },
  };
  const played = playWithPet(stressed, 'pet_corgi');
  assert.equal(played.success, true);
  assert.equal(played.state.cashThb, stressed.cashThb - 150);
  assert.ok((played.state.stats.fun ?? 0) > 40);
  assert.ok((played.state.stats.social ?? 0) > 45);
  assert.ok(played.state.stats.stress < 50);

  // Dating + Marriage daily affection & social updates
  const dating = startDatingPartner(played.state, 'cand_tan');
  assert.equal(dating.success, true);
  const datedAff = dating.state.partner!.affection;
  const sleptDating = sleepAndAdvanceDay(dating.state);
  assert.equal(sleptDating.state.partner!.affection, Math.max(0, datedAff - 1));

  // Boost affection and marry -> +1 affection & +social daily
  const readyForMarriage = {
    ...dating.state,
    partner: { ...dating.state.partner!, affection: 90 },
  };
  const married = proposeMarriage(readyForMarriage, true);
  assert.equal(married.success, true);
  const marriedSocialBefore = married.state.stats.social ?? 75;
  const sleptMarried = sleepAndAdvanceDay(married.state);
  assert.ok((sleptMarried.state.stats.social ?? 0) >= Math.min(100, marriedSocialBefore + 4));
  assert.equal(sleptMarried.state.partner!.affection, Math.min(100, married.state.partner!.affection + 1));
});

test('unchanged fitment or dyno_tune settings fail cleanly without charging repeat fees', () => {
  const s0 = bankTransferThb(createInitialGameState('tycoon_heir'), 'withdraw', 500_000).state;

  // Apply custom fitment once -> succeeds and deducts ฿12,000
  const fit1 = upgradeVehicleFullSpec(s0, {
    kind: 'fitment',
    wheelOffsetMm: 18,
    wheelSizeScale: 1.08,
    priceThb: 12_000,
  });
  assert.equal(fit1.success, true);
  assert.equal(fit1.state.cashThb, s0.cashThb - 12_000);

  // Re-applying identical fitment -> rejected with zero fee charged
  const fitDup = upgradeVehicleFullSpec(fit1.state, {
    kind: 'fitment',
    wheelOffsetMm: 18,
    wheelSizeScale: 1.08,
    priceThb: 12_000,
  });
  assert.equal(fitDup.success, false);
  assert.equal(fitDup.state.cashThb, fit1.state.cashThb);

  // Apply custom dyno tune once -> succeeds and deducts ฿8,000
  const dynoSpec = {
    finalDriveRatio: 4.1,
    boostPsiTarget: 22,
    revLimitOffset: 600,
    aeroDownforce: 68,
    evRegenLevel: 40,
    rideHeightMm: -20,
    springStiffness: 72,
    brakeBiasPct: 60,
  };
  const dyno1 = upgradeVehicleFullSpec(fit1.state, { kind: 'dyno_tune', tune: dynoSpec });
  assert.equal(dyno1.success, true);
  assert.equal(dyno1.state.cashThb, fit1.state.cashThb - 8_000);

  // Re-applying identical dyno spec -> rejected with zero fee charged
  const dynoDup = upgradeVehicleFullSpec(dyno1.state, { kind: 'dyno_tune', tune: dynoSpec });
  assert.equal(dynoDup.success, false);
  assert.equal(dynoDup.state.cashThb, dyno1.state.cashThb);
});

test('incremental Dyno saves across octane, throttle, timing, AFR, gear ratios, and aero persist cleanly across subsequent upgrades', () => {
  let state = createInitialGameState('tycoon_heir');

  // Step 1: initial save (e.g. boost + final drive)
  const step1 = upgradeVehicleFullSpec(state, {
    kind: 'dyno_tune',
    tune: { ...DEFAULT_DYNO_TUNE, finalDriveRatio: 3.15, boostPsiTarget: 26 },
  });
  assert.equal(step1.success, true);
  state = step1.state;

  // Step 2: change ONLY fuelOctane & throttleMap (previously ignored!)
  const step2 = upgradeVehicleFullSpec(state, {
    kind: 'dyno_tune',
    tune: {
      ...state.vehicles[0].upgrades.dynoTune!,
      fuelOctane: 'race_102',
      throttleMap: 'race',
    },
  });
  assert.equal(step2.success, true, 'Changing fuelOctane & throttleMap must save cleanly');
  state = step2.state;
  assert.equal(state.vehicles[0].upgrades.dynoTune?.fuelOctane, 'race_102');
  assert.equal(state.vehicles[0].upgrades.dynoTune?.throttleMap, 'race');
  assert.equal(state.vehicles[0].upgrades.dynoTune?.finalDriveRatio, 3.15);

  // Step 3: change ONLY ignitionTimingDeg, targetAfr, rearWingDeg, and 6th gear ratio
  const step3 = upgradeVehicleFullSpec(state, {
    kind: 'dyno_tune',
    tune: {
      ...state.vehicles[0].upgrades.dynoTune!,
      ignitionTimingDeg: 6,
      targetAfr: 12.8,
      rearWingDeg: 14,
      gearRatios: [3.2, 2.05, 1.48, 1.12, 0.88, 0.64],
    },
  });
  assert.equal(step3.success, true, 'Changing timing, AFR, rearWingDeg, and gearRatios must save cleanly');
  state = step3.state;

  // Step 4: buy a hardware upgrade afterwards and verify every single Dyno field stayed intact
  const engUp = upgradeVehicleFullSpec(state, { kind: 'engine' });
  assert.equal(engUp.success, true);
  const savedDyno = engUp.state.vehicles[0].upgrades.dynoTune;
  assert.equal(savedDyno?.finalDriveRatio, 3.15);
  assert.equal(savedDyno?.boostPsiTarget, 26);
  assert.equal(savedDyno?.fuelOctane, 'race_102');
  assert.equal(savedDyno?.throttleMap, 'race');
  assert.equal(savedDyno?.ignitionTimingDeg, 6);
  assert.equal(savedDyno?.targetAfr, 12.8);
  assert.equal(savedDyno?.rearWingDeg, 14);
  assert.deepEqual(savedDyno?.gearRatios, [3.2, 2.05, 1.48, 1.12, 0.88, 0.64]);
});

test('swapping a gas engine into a factory EV unlocks ICE upgrades and pro_drift_pkg blocks duplicate charges', () => {
  const base = createInitialGameState('tycoon_heir');
  const evState = {
    ...base,
    vehicles: [
      {
        ...base.vehicles[0],
        modelId: 'tesla_model3',
        nameTh: 'Tesla Model 3 Performance',
        hasEvBatteryPack: true,
        upgrades: { ...base.vehicles[0].upgrades, engineSwap: 'stock' as const, nos: false },
      },
    ],
  };

  assert.equal(isVehicleElectricPowertrain('tesla_model3', 'stock'), true);
  const swapped = upgradeVehicleFullSpec(evState, { kind: 'engine_swap', swapId: 'v12_svj' });
  assert.equal(swapped.success, true);
  assert.equal(
    isVehicleElectricPowertrain(
      swapped.state.vehicles[0].modelId,
      swapped.state.vehicles[0].upgrades.engineSwap
    ),
    false,
    'Swapping V12 into a factory EV must convert powertrain to ICE'
  );

  const nosInstall = upgradeVehicleFullSpec(swapped.state, { kind: 'nos' });
  assert.equal(nosInstall.success, true, 'ICE-swapped factory EV must allow NOS installation');

  const forged = upgradeVehicleFullSpec(nosInstall.state, { kind: 'forged_internals' });
  assert.equal(forged.success, true, 'ICE-swapped factory EV must allow forged internals');

  const drift1 = upgradeVehicleFullSpec(forged.state, { kind: 'pro_drift_pkg' });
  assert.equal(drift1.success, true);
  const driftDup = upgradeVehicleFullSpec(drift1.state, { kind: 'pro_drift_pkg' });
  assert.equal(driftDup.success, false, 'Clicking Pro Drift package again must not double-charge');
  assert.equal(driftDup.state.cashThb, drift1.state.cashThb);
});

test('emergencyFuelDelivery rescues empty ICE/EV vehicles with paid delivery or free reserve when broke', () => {
  const base = createInitialGameState('office_salary');
  const emptyIce = {
    ...base,
    cashThb: 5000,
    bank: { ...base.bank, savingsThb: 0 },
    vehicles: base.vehicles.map((v, i) => (i === 0 ? { ...v, fuel: 0 } : v)),
  };
  const paidIce = emergencyFuelDelivery(emptyIce);
  assert.equal(paidIce.success, true);
  assert.equal(paidIce.state.vehicles[0].fuel, 30);
  assert.equal(paidIce.state.cashThb, 5000 - 650);

  // Refuses when tank already has >= 35%
  const plenty = {
    ...paidIce.state,
    vehicles: paidIce.state.vehicles.map((v, i) => (i === 0 ? { ...v, fuel: 45 } : v)),
  };
  assert.equal(emergencyFuelDelivery(plenty).success, false);

  // EV mobile DC booster fee is ฿550
  const emptyEv = {
    ...base,
    cashThb: 5000,
    bank: { ...base.bank, savingsThb: 0 },
    vehicles: base.vehicles.map((v, i) =>
      i === 0 ? { ...v, modelId: 'tesla_model3', nameTh: 'Tesla Model 3', fuel: 0 } : v
    ),
  };
  const paidEv = emergencyFuelDelivery(emptyEv);
  assert.equal(paidEv.success, true);
  assert.equal(paidEv.state.vehicles[0].fuel, 30);
  assert.equal(paidEv.state.cashThb, 5000 - 550);

  // Broke player at 0% fuel receives free +18% volunteer rescue (never soft-locked!)
  const brokeEmpty = {
    ...base,
    cashThb: 100,
    bank: { ...base.bank, savingsThb: 0 },
    vehicles: base.vehicles.map((v, i) => (i === 0 ? { ...v, fuel: 0 } : v)),
  };
  const volunteer = emergencyFuelDelivery(brokeEmpty);
  assert.equal(volunteer.success, true);
  assert.equal(volunteer.state.vehicles[0].fuel, 18);
  assert.equal(volunteer.state.cashThb, 100);
});






