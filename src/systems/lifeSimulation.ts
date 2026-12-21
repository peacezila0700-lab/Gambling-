import {
  AccountingRecord,
  DiffType,
  DrivetrainType,
  EngineSwapId,
  ExhaustStyle,
  GameState,
  HoodStyle,
  LiveryStyle,
  PendingDeliveryOrder,
  PlayerShopOwned,
  SpoilerStyle,
  TireCompound,
  VehicleDynoTune,
} from '../types/game';
import { OUTFIT_CATALOG } from '../data/fashion';
import { BUSINESS_SINK_CATALOG, LUXURY_SINK_CATALOG } from '../data/luxurySinks';
import { resolveThaiOrigin } from '../data/origins';
import { UNIVERSITY_COURSES } from '../data/careers';
import {
  CUSTOM_SHOP_TYPES,
  DEFAULT_PC_RIG,
  LIBRARY_STUDY_TOPICS,
  PC_PART_CATALOG,
  PcPartKey,
  RENTABLE_LOCATIONS,
  computePcPowerScore,
  computeShopDailyFinancials,
} from '../data/pcAndShops';
import {
  getVehicleStockBaseSpecs,
  isFactoryEvModel,
  isMotorcycleModel,
  isVehicleElectricPowertrain,
} from '../data/vehicles';
import { REAL_ESTATE_CATALOG } from '../data/realEstate';
import { computeNetWorthThb, evaluateRetirementEnding } from './economySystem';
import {
  areDynoTunesEqual,
  computeVehiclePerformanceProfile,
  getEngineSwapSpec,
  normalizeDynoTune,
} from '../engine/vehiclePhysics';
import { saveGameState, transact } from '../state/gameState';

export const EV_BATTERY_PACK_PRICE_THB = 420_000;

export interface SimActionResult {
  state: GameState;
  success: boolean;
  message: string;
}

export interface LoanLimitsSummary {
  creditScore: number;
  bankMaxTotalThb: number;
  bankAvailableThb: number;
  sharkMaxTotalThb: number;
  sharkMaxBorrowPrincipalThb: number;
  loansTakenToday: number;
  maxLoansPerDay: number;
}

/**
 * Computes strict anti-exploit cumulative loan limits tied to Credit Score, Credit Limit, and Salary.
 */
export function computeLoanLimits(state: GameState): LoanLimitsSummary {
  const creditScore = Math.max(300, Math.min(850, Math.round(state.bank.creditScore ?? 680)));
  const salaryBonus = Math.floor((state.career?.monthlySalaryThb ?? 0) * 2.5);
  const scoreMult = creditScore / 650;
  const bankMaxTotalThb = Math.max(
    state.bank.creditLimitThb,
    Math.floor((state.bank.creditLimitThb + salaryBonus) * scoreMult)
  );
  const bankAvailableThb = Math.max(0, bankMaxTotalThb - state.bank.creditDebtThb);

  // Strict cumulative Loan Shark cap — impossible to infinitely borrow!
  const sharkMaxTotalThb = Math.min(2_500_000, Math.max(250_000, Math.floor(bankMaxTotalThb * 1.4)));
  const sharkDebtRoom = Math.max(0, sharkMaxTotalThb - state.bank.loanSharkDebtThb);
  const sharkMaxBorrowPrincipalThb = Math.floor(sharkDebtRoom / 1.2);

  const loansTakenToday = state.bank.lastLoanDay === state.day ? state.bank.loansTakenToday ?? 0 : 0;
  return {
    creditScore,
    bankMaxTotalThb,
    bankAvailableThb,
    sharkMaxTotalThb,
    sharkMaxBorrowPrincipalThb,
    loansTakenToday,
    maxLoansPerDay: 2,
  };
}

export interface DailyAccountingSummary {
  salaryDailyThb: number;
  customShopsRevThb: number;
  customShopsRentThb: number;
  customShopsPayrollThb: number;
  businessesRevThb: number;
  propertyAndLivingUpkeepThb: number;
  loanInterestDailyThb: number;
  estimatedTaxDailyThb: number;
  netDailyProfitThb: number;
}

export function computeDailyAccountingSummary(state: GameState): DailyAccountingSummary {
  const salaryDailyThb = state.career
    ? Math.floor((state.career.monthlySalaryThb / 30) * (state.career.stage === 'intern' ? 0.6 : 1))
    : 0;
  let customShopsRevThb = 0;
  let customShopsRentThb = 0;
  let customShopsPayrollThb = 0;
  for (const shop of state.playerShops ?? []) {
    const fin = computeShopDailyFinancials(shop);
    customShopsRevThb += fin.grossRevenueThb;
    customShopsRentThb += fin.rentThb;
    customShopsPayrollThb += fin.staffPayrollThb + fin.materialCostThb;
  }
  const businessesRevThb = computeDailyBusinessRevenueThb(state);
  const propertyAndLivingUpkeepThb = computeDailyUpkeepThb(state);
  const loanInterestDailyThb =
    Math.floor(state.bank.creditDebtThb * 0.0012) + Math.floor(state.bank.loanSharkDebtThb * 0.05);
  const grossIncome = salaryDailyThb + customShopsRevThb + businessesRevThb;
  const estimatedTaxDailyThb = Math.floor(grossIncome * (grossIncome > 30000 ? 0.15 : grossIncome > 8000 ? 0.08 : 0.03));
  const netDailyProfitThb =
    grossIncome -
    customShopsRentThb -
    customShopsPayrollThb -
    propertyAndLivingUpkeepThb -
    loanInterestDailyThb -
    estimatedTaxDailyThb;
  return {
    salaryDailyThb,
    customShopsRevThb,
    customShopsRentThb,
    customShopsPayrollThb,
    businessesRevThb,
    propertyAndLivingUpkeepThb,
    loanInterestDailyThb,
    estimatedTaxDailyThb,
    netDailyProfitThb,
  };
}

/**
 * Computes total realistic daily expenses (Origin living obligations + Property rent/common fee + Supercar insurance + Luxury Asset & Business upkeep).
 */
export function computeDailyUpkeepThb(state: GameState): number {
  const originDef = resolveThaiOrigin(state.origin);
  const prop = state.realEstates.find((p) => p.propertyId === state.currentPropertyId) ?? state.realEstates[0];
  const dailyRentOrCommon = prop
    ? prop.owned
      ? prop.tier === 'mansion'
        ? 12000
        : prop.tier === 'villa'
        ? 6500
        : prop.tier === 'luxury_condo'
        ? 2200
        : 450
      : Math.floor(prop.monthlyRentThb / 30)
    : 120;

  const vehicleInsurance = state.vehicles.reduce((sum, v) => sum + (v.topSpeed >= 58 ? 2400 : v.topSpeed >= 45 ? 450 : 90), 0);
  const luxuryUpkeep = (state.luxuryAssets ?? []).reduce((sum, a) => sum + a.dailyUpkeepThb, 0);
  const bizUpkeep = (state.businessesOwned ?? []).reduce((sum, b) => sum + b.dailyUpkeepThb, 0);

  return Math.floor(originDef.dailyFixedObligationThb + dailyRentOrCommon + vehicleInsurance + luxuryUpkeep + bizUpkeep);
}

export function computeDailyBusinessRevenueThb(state: GameState): number {
  return (state.businessesOwned ?? []).reduce((sum, b) => sum + b.dailyRevenueThb, 0);
}

/**
 * SASOM Authentic Online Ordering:
 * - Ready-to-Ship items arrive in 1 day (do NOT auto-equip immediately, user receives parcel!).
 * - Pre-Order authentic items take 3-5 days to ship from overseas.
 */
export function orderSasomOutfit(state: GameState, outfitId: string): SimActionResult {
  const item = OUTFIT_CATALOG.find((o) => o.outfitId === outfitId);
  if (!item) return { state, success: false, message: 'ไม่พบสินค้านี้บน SASOM' };

  const owned = state.ownedOutfits ?? ['casual_tee'];
  if (owned.includes(outfitId)) {
    return { state, success: false, message: 'คุณมีชุดนี้ในตู้เสื้อผ้าแล้ว กดสวมใส่ได้เลย!' };
  }
  const alreadyOrdered = (state.pendingOrders ?? []).some((o) => o.outfitId === outfitId && !o.delivered);
  if (alreadyOrdered) {
    return { state, success: false, message: 'ชุดนี้อยู่ระหว่างจัดส่งแล้ว รอรับพัสดุได้เลย' };
  }

  const tx = transact(state, -item.priceThb, `สั่งซื้อ SASOM: ${item.nameTh}`);
  if (!tx.success) return tx;

  const order: PendingDeliveryOrder = {
    orderId: `ord_${state.day}_${Date.now().toString(36)}`,
    outfitId: item.outfitId,
    brandTh: item.brandTh,
    nameTh: item.nameTh,
    priceThb: item.priceThb,
    isPreOrder: item.isPreOrder,
    orderedDay: state.day,
    arrivalDay: state.day + Math.max(1, item.deliveryDays),
    delivered: false,
  };

  const nextState: GameState = {
    ...tx.state,
    pendingOrders: [order, ...(tx.state.pendingOrders ?? [])],
  };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message: item.isPreOrder
      ? `📦 พรีออเดอร์ของแท้ ${item.brandTh} สำเร็จ! รอจัดส่งจาก ตปท. ${item.deliveryDays} วัน (ถึงวันที่ ${order.arrivalDay})`
      : `🚚 สั่งซื้อพร้อมส่ง ${item.brandTh} สำเร็จ! พัสดุจะมาส่งในวันพรุ่งนี้ (วันที่ ${order.arrivalDay})`,
  };
}

/**
 * Equip an outfit ONLY if it is already delivered & owned in the player's closet.
 */
export function equipOwnedOutfit(state: GameState, outfitId: string): SimActionResult {
  const owned = state.ownedOutfits ?? ['casual_tee'];
  if (!owned.includes(outfitId)) {
    return { state, success: false, message: 'ยังไม่ได้รับพัสดุชุดนี้ กรุณาสั่งซื้อและรอของมาส่งก่อน' };
  }
  const item = OUTFIT_CATALOG.find((o) => o.outfitId === outfitId);
  if (!item) return { state, success: false, message: 'ไม่พบชุดในตู้เสื้อผ้า' };

  const nextState: GameState = {
    ...state,
    outfit: {
      outfitId: item.outfitId,
      brandTh: item.brandTh,
      nameTh: item.nameTh,
      styleTag: item.styleTag,
      accessory: item.accessory,
      shirtHex: item.shirtHex,
      pantsHex: item.pantsHex,
      shoeHex: item.shoeHex,
      printKey: item.printKey,
    },
    stats: {
      ...state.stats,
      looks: Math.min(100, Math.max(state.stats.looks, 45 + item.looksBonus)),
    },
  };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message: `👕 เปลี่ยนชุดเป็น ${item.brandTh} — ${item.nameTh} เรียบร้อย!`,
  };
}

/**
 * Batch Work 7 Days or 30 Days:
 * Pays realistic salary + performance bonus + business revenue,
 * deducts daily upkeep/bills/food/water, drains energy & adds real fatigue/stress,
 * and delivers any SASOM orders whose arrival day has passed!
 */
export function batchWorkDays(state: GameState, days: 7 | 30): SimActionResult {
  if (state.bankrupt) {
    return { state, success: false, message: 'คุณล้มละลายแล้ว ไม่สามารถทำงานต่อได้' };
  }
  if (!state.career && (state.businessesOwned ?? []).length === 0 && (state.playerShops ?? []).length === 0) {
    return { state, success: false, message: 'ยังไม่มีงานประจำหรือธุรกิจ กรุณาสมัครงานหรือเปิดร้านก่อนกดทำงานแบบเหมาวัน' };
  }
  if (state.stats.health < 25) {
    return { state, success: false, message: 'สุขภาพย่ำแย่เกินไป กรุณาแวะโรงพยาบาลก่อนทำงานหนัก!' };
  }

  const dailySalary = state.career
    ? Math.floor(
        (state.career.monthlySalaryThb / 30) * (state.career.stage === 'intern' ? 0.6 : 1)
      )
    : 0;
  const grossSalary = dailySalary * days;
  const bonus = days === 30 && state.career ? Math.floor(state.career.monthlySalaryThb * 0.25) : 0;
  const customShopsDailyNet = (state.playerShops ?? []).reduce(
    (sum, s) => sum + computeShopDailyFinancials(s).netProfitThb,
    0
  );
  const bizRevenue = (computeDailyBusinessRevenueThb(state) + customShopsDailyNet) * days;
  const dailyUpkeep = computeDailyUpkeepThb(state);
  const totalUpkeep = dailyUpkeep * days;
  const foodWaterCost = 190 * days;

  const nextDay = state.day + days;

  // Settle any 30-day billing cycles crossed during the batch work window
  const activeProp = state.realEstates.find((r) => r.propertyId === state.currentPropertyId);
  const propDef = REAL_ESTATE_CATALOG.find((r) => r.propertyId === state.currentPropertyId) ?? REAL_ESTATE_CATALOG[0];
  const billingCycles = Math.floor(nextDay / 30) - Math.floor(state.day / 30);
  let rentPaidBatch = 0;
  if (billingCycles > 0) {
    const utilities =
      propDef.tier === 'mansion'
        ? 12000
        : propDef.tier === 'villa'
        ? 6500
        : propDef.tier === 'luxury_condo'
        ? 3500
        : 1200;
    const perCycleDue = activeProp?.owned ? utilities : propDef.monthlyRentThb + utilities;
    rentPaidBatch = perCycleDue * billingCycles;
  }

  // Compound bank debt (0.12%/day) and loan shark debt (5%/day + overdue counter)
  const nextCreditDebt =
    state.bank.creditDebtThb > 0
      ? Math.round(state.bank.creditDebtThb * Math.pow(1.0012, days))
      : 0;
  let nextLoanDebt = state.bank.loanSharkDebtThb;
  let nextOverdue = state.bank.loanSharkDaysOverdue;
  if (nextLoanDebt > 0) {
    nextLoanDebt = Math.round(nextLoanDebt * Math.pow(1.05, days));
    nextOverdue += days;
  }

  const grossIncomeBatch = Math.max(0, grossSalary + bonus + bizRevenue);
  const batchTax = Math.floor(
    grossIncomeBatch * (grossIncomeBatch > 200_000 ? 0.15 : grossIncomeBatch > 60_000 ? 0.08 : 0.03)
  );
  const netDelta = Math.floor(grossSalary + bonus + bizRevenue - totalUpkeep - foodWaterCost - rentPaidBatch - batchTax);

  const pendingOrders = (state.pendingOrders ?? []).map((o) =>
    !o.delivered && nextDay >= o.arrivalDay ? { ...o, delivered: true } : o
  );
  const newlyDelivered = pendingOrders.filter((o) => o.delivered).map((o) => o.outfitId);
  const ownedOutfits = Array.from(new Set([...(state.ownedOutfits ?? ['casual_tee']), ...newlyDelivered]));

  // Realistic health/energy/stress trade-off from grinding 7 or 30 straight days!
  const energyDrain = days === 30 ? 48 : 22;
  const stressGain = days === 30 ? 34 : 14;
  const healthDrain = days === 30 ? 12 : 4;

  // Apply cash change directly (allow dipping into bank savings if upkeep/bills exceed cash!)
  let nextCash = Math.floor(state.cashThb + netDelta);
  let nextSavings = state.bank.savingsThb;
  if (nextCash < 0 && nextSavings > 0) {
    const pull = Math.min(nextSavings, Math.abs(nextCash));
    nextCash += pull;
    nextSavings -= pull;
  }

  let endedReason = state.endedReason;
  let endingType = state.endingType;
  let bankrupt: boolean = state.bankrupt;
  if (nextOverdue >= 14 && nextLoanDebt > 0) {
    endedReason = 'ผิดนัดชำระหนี้นอกระบบเกิน 14 วัน ถูกยึดทรัพย์สินทั้งหมด';
    endingType = 'loan_shark_exec';
    bankrupt = true;
  } else if (nextCash < -Math.max(150000, state.bank.creditLimitThb * 2)) {
    endedReason = 'ยอดหนี้เกินวงเงินล้มละลายทางการเงิน';
    endingType = 'bankrupt';
    bankrupt = true;
  }

  const nextCareer = state.career
    ? {
        ...state.career,
        stage:
          state.career.stage === 'intern' && state.career.shiftsCompleted + days >= 10
            ? ('full_time' as const)
            : state.career.stage ?? ('full_time' as const),
        shiftsCompleted: state.career.shiftsCompleted + days,
        performance: Math.min(100, state.career.performance + (days === 30 ? 12 : 4)),
      }
    : null;

  const batchLog: AccountingRecord = {
    id: `acc_batch_${nextDay}_${Date.now().toString(36)}`,
    day: nextDay,
    category: 'salary',
    labelTh: `💼 สรุปรอบบัญชีทำงาน ${days} วัน (เงินเดือน+ธุรกิจสุทธิ)`,
    amountThb: netDelta,
  };

  const draftNext: GameState = {
    ...state,
    day: nextDay,
    cashThb: nextCash,
    bank: {
      ...state.bank,
      balanceThb: nextCash,
      savingsThb: nextSavings,
      creditDebtThb: nextCreditDebt,
      loanSharkDebtThb: nextLoanDebt,
      loanSharkDaysOverdue: nextOverdue,
      loansTakenToday: 0,
      lastLoanDay: nextDay,
    },
    career: nextCareer,
    accountingLog: [batchLog, ...(state.accountingLog ?? [])].slice(0, 40),
    pendingOrders,
    ownedOutfits,
    stats: {
      ...state.stats,
      energy: Math.max(10, state.stats.energy - energyDrain),
      stress: Math.min(100, state.stats.stress + stressGain),
      health: Math.max(15, state.stats.health - healthDrain),
      hunger: Math.max(25, state.stats.hunger - (days === 30 ? 35 : 15)),
      thirst: Math.max(25, (state.stats.thirst ?? 80) - (days === 30 ? 38 : 16)),
      happiness: Math.max(10, state.stats.happiness - (days === 30 ? 16 : 6)),
      ageYears: state.stats.ageYears + (Math.floor(nextDay / 30) - Math.floor(state.day / 30)),
    },
    ledger: {
      ...state.ledger,
      totalEarnedThb: state.ledger.totalEarnedThb + Math.max(0, grossSalary + bonus + bizRevenue),
      totalTaxPaidThb: (state.ledger.totalTaxPaidThb ?? 0) + batchTax,
      totalUpkeepPaidThb: (state.ledger.totalUpkeepPaidThb ?? 0) + totalUpkeep + foodWaterCost,
      totalRentPaidThb: state.ledger.totalRentPaidThb + rentPaidBatch,
      daysWorked: state.ledger.daysWorked + days,
    },
    bankrupt,
    endedReason,
    endingType,
  };
  const nextState: GameState = {
    ...draftNext,
    ledger: {
      ...draftNext.ledger,
      peakNetWorthThb: Math.max(state.ledger.peakNetWorthThb, computeNetWorthThb(draftNext)),
    },
  };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message: `💼 ลุยทำงานครบ ${days} วัน! รายรับ +฿${(grossSalary + bonus + bizRevenue).toLocaleString('th-TH')} | หักค่าครองชีพ+ค่าดูแล -฿${(totalUpkeep + foodWaterCost + rentPaidBatch).toLocaleString('th-TH')} (สุทธิ ${netDelta >= 0 ? '+' : ''}฿${netDelta.toLocaleString('th-TH')}) — เหนื่อย & เครียดเพิ่ม!`,
  };
}

/**
 * Unlimited-amount Unified THB Bank Transfer (Deposit / Withdraw / Repay / Borrow) with exact integer safety.
 */
export function bankTransferThb(
  state: GameState,
  action: 'deposit' | 'withdraw' | 'borrow_bank' | 'repay_bank' | 'borrow_shark' | 'repay_shark',
  rawAmount: number
): SimActionResult {
  const amount = Math.floor(Number(rawAmount));
  if (!Number.isFinite(amount) || amount <= 0) {
    return { state, success: false, message: 'กรุณาระบุจำนวนเงินมากกว่า 0 บาท' };
  }

  if (state.bank.accountFrozen && (action === 'deposit' || action === 'withdraw' || action === 'borrow_bank')) {
    return {
      state,
      success: false,
      message: '❄️ บัญชีธนาคารโดนศาลอายัดชั่วคราว! ชำระหนี้หรือใช้เงินสดในตู้เซฟลับก่อน',
    };
  }

  if (action === 'deposit') {
    if (amount > state.cashThb) {
      return { state, success: false, message: 'เงินสดติดตัวไม่พอฝาก' };
    }
    const nextState: GameState = {
      ...state,
      cashThb: state.cashThb - amount,
      bank: {
        ...state.bank,
        balanceThb: state.cashThb - amount,
        savingsThb: state.bank.savingsThb + amount,
      },
    };
    saveGameState(nextState);
    return { state: nextState, success: true, message: `🏦 ฝากเข้าบัญชีธนาคาร +฿${amount.toLocaleString('th-TH')} สำเร็จ` };
  }

  if (action === 'withdraw') {
    if (amount > state.bank.savingsThb) {
      return { state, success: false, message: 'ยอดเงินฝากในบัญชีไม่พอถอน' };
    }
    const nextState: GameState = {
      ...state,
      cashThb: state.cashThb + amount,
      bank: {
        ...state.bank,
        balanceThb: state.cashThb + amount,
        savingsThb: state.bank.savingsThb - amount,
      },
    };
    saveGameState(nextState);
    return { state: nextState, success: true, message: `💵 ถอนเงินสดออก +฿${amount.toLocaleString('th-TH')} สำเร็จ` };
  }

  const limits = computeLoanLimits(state);

  if (action === 'borrow_bank') {
    if (limits.loansTakenToday >= limits.maxLoansPerDay) {
      return {
        state,
        success: false,
        message: `วันนี้กู้ครบโควต้า ${limits.maxLoansPerDay} ครั้ง/วันแล้ว กรุณารอวันพรุ่งนี้หรือปิดหนี้เดิมก่อน`,
      };
    }
    if (amount > limits.bankAvailableThb || state.bank.creditDebtThb + amount > limits.bankMaxTotalThb) {
      return {
        state,
        success: false,
        message: `เกินเพดานสินเชื่อธนาคาร! เครดิตสกอร์ ${limits.creditScore} กู้เพิ่มได้สูงสุดอีก ฿${limits.bankAvailableThb.toLocaleString('th-TH')} (เพดานรวม ฿${limits.bankMaxTotalThb.toLocaleString('th-TH')})`,
      };
    }
    const nextState: GameState = {
      ...state,
      cashThb: state.cashThb + amount,
      bank: {
        ...state.bank,
        balanceThb: state.cashThb + amount,
        creditDebtThb: state.bank.creditDebtThb + amount,
        creditScore: Math.max(300, limits.creditScore - 6),
        loansTakenToday: limits.loansTakenToday + 1,
        lastLoanDay: state.day,
      },
    };
    saveGameState(nextState);
    return {
      state: nextState,
      success: true,
      message: `🏦 กู้สินเชื่อธนาคาร +฿${amount.toLocaleString('th-TH')} (หนี้คงค้างรวม ฿${nextState.bank.creditDebtThb.toLocaleString('th-TH')}/${limits.bankMaxTotalThb.toLocaleString('th-TH')})`,
    };
  }

  if (action === 'repay_bank') {
    const prevDebt = state.bank.creditDebtThb;
    const pay = Math.min(amount, prevDebt);
    if (pay <= 0) return { state, success: false, message: 'คุณไม่มีหนี้ธนาคารค้างชำระ' };
    if (pay > state.cashThb) return { state, success: false, message: 'เงินสดไม่พอจ่ายหนี้ธนาคาร' };
    const clearedAll = prevDebt - pay === 0;
    const partialBonus = Math.floor((pay / Math.max(1, prevDebt)) * 6);
    const nextState: GameState = {
      ...state,
      cashThb: state.cashThb - pay,
      bank: {
        ...state.bank,
        balanceThb: state.cashThb - pay,
        creditDebtThb: prevDebt - pay,
        creditScore: Math.min(850, limits.creditScore + (clearedAll ? 14 : partialBonus)),
      },
    };
    saveGameState(nextState);
    return {
      state: nextState,
      success: true,
      message: `✅ ชำระหนี้ธนาคาร -฿${pay.toLocaleString('th-TH')} สำเร็จ! (Credit Score: ${nextState.bank.creditScore})`,
    };
  }

  if (action === 'borrow_shark') {
    if (limits.loansTakenToday >= limits.maxLoansPerDay) {
      return {
        state,
        success: false,
        message: `วันนี้กู้ครบ ${limits.maxLoansPerDay} ครั้งแล้ว เจ้าหนี้ไม่ให้กู้เพิ่มในวันเดียวกัน`,
      };
    }
    const addedDebt = Math.floor(amount * 1.2);
    if (
      amount > limits.sharkMaxBorrowPrincipalThb ||
      state.bank.loanSharkDebtThb + addedDebt > limits.sharkMaxTotalThb
    ) {
      return {
        state,
        success: false,
        message: `ชนเพดานหนี้นอกระบบแล้ว! กู้เพิ่มได้อีกสูงสุด ฿${limits.sharkMaxBorrowPrincipalThb.toLocaleString('th-TH')} (เพดานหนี้รวม ฿${limits.sharkMaxTotalThb.toLocaleString('th-TH')})`,
      };
    }
    const nextState: GameState = {
      ...state,
      cashThb: state.cashThb + amount,
      bank: {
        ...state.bank,
        balanceThb: state.cashThb + amount,
        loanSharkDebtThb: state.bank.loanSharkDebtThb + addedDebt,
        creditScore: Math.max(300, limits.creditScore - 22),
        loansTakenToday: limits.loansTakenToday + 1,
        lastLoanDay: state.day,
      },
      stats: {
        ...state.stats,
        stress: Math.min(100, state.stats.stress + 12),
      },
    };
    saveGameState(nextState);
    return {
      state: nextState,
      success: true,
      message: `🦈 กู้นอกระบบ +฿${amount.toLocaleString('th-TH')} (หนี้รวม ฿${nextState.bank.loanSharkDebtThb.toLocaleString('th-TH')}/${limits.sharkMaxTotalThb.toLocaleString('th-TH')})`,
    };
  }

  // repay_shark
  const prevSharkDebt = state.bank.loanSharkDebtThb;
  const pay = Math.min(amount, prevSharkDebt);
  if (pay <= 0) return { state, success: false, message: 'คุณไม่มีหนี้นอกระบบค้างอยู่' };
  if (pay > state.cashThb) return { state, success: false, message: 'เงินสดไม่พอปิดหนี้นอกระบบ' };
  const remaining = prevSharkDebt - pay;
  const sharkPartialBonus = Math.floor((pay / Math.max(1, prevSharkDebt)) * 8);
  const nextState: GameState = {
    ...state,
    cashThb: state.cashThb - pay,
    bank: {
      ...state.bank,
      balanceThb: state.cashThb - pay,
      loanSharkDebtThb: remaining,
      loanSharkDaysOverdue: remaining === 0 ? 0 : state.bank.loanSharkDaysOverdue,
      creditScore: Math.min(850, limits.creditScore + (remaining === 0 ? 18 : sharkPartialBonus)),
    },
    stats: {
      ...state.stats,
      stress: Math.max(0, state.stats.stress - 10),
    },
  };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message: `🛡️ จ่ายหนี้นอกระบบ -฿${pay.toLocaleString('th-TH')} โล่งอกขึ้นเยอะ!`,
  };
}

export function buyLuxurySinkAsset(state: GameState, assetId: string): SimActionResult {
  const def = LUXURY_SINK_CATALOG.find((a) => a.assetId === assetId);
  if (!def) return { state, success: false, message: 'ไม่พบสินทรัพย์หรูนี้' };
  if ((state.luxuryAssets ?? []).some((a) => a.assetId === assetId)) {
    return { state, success: false, message: 'คุณเป็นเจ้าของสินทรัพย์หรูนี้แล้ว' };
  }
  const tx = transact(state, -def.purchasePriceThb, `ประมูล/ซื้อ ${def.nameTh}`);
  if (!tx.success) return tx;

  const nextState: GameState = {
    ...tx.state,
    luxuryAssets: [
      ...(tx.state.luxuryAssets ?? []),
      {
        assetId: def.assetId,
        nameTh: def.nameTh,
        category: def.category,
        purchasePriceThb: def.purchasePriceThb,
        dailyUpkeepThb: def.dailyUpkeepThb,
        reputationBonus: def.reputationBonus,
      },
    ],
    stats: {
      ...tx.state.stats,
      reputation: Math.min(100, tx.state.stats.reputation + def.reputationBonus),
      happiness: Math.min(100, tx.state.stats.happiness + 18),
    },
  };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message: `${def.icon} เป็นเจ้าของ ${def.nameTh} แล้ว! (ค่าดูแลวันละ ฿${def.dailyUpkeepThb.toLocaleString('th-TH')})`,
  };
}

export function buyBusinessSink(state: GameState, businessId: string): SimActionResult {
  const def = BUSINESS_SINK_CATALOG.find((b) => b.businessId === businessId);
  if (!def) return { state, success: false, message: 'ไม่พบธุรกิจนี้' };
  if ((state.businessesOwned ?? []).some((b) => b.businessId === businessId)) {
    return { state, success: false, message: 'คุณเป็นเจ้าของธุรกิจนี้แล้ว' };
  }
  const tx = transact(state, -def.purchasePriceThb, `ลงทุนเปิด ${def.nameTh}`);
  if (!tx.success) return tx;

  const nextState: GameState = {
    ...tx.state,
    businessesOwned: [
      ...(tx.state.businessesOwned ?? []),
      {
        businessId: def.businessId,
        nameTh: def.nameTh,
        dailyRevenueThb: def.dailyRevenueThb,
        dailyUpkeepThb: def.dailyUpkeepThb,
        level: 1,
      },
    ],
    stats: {
      ...tx.state.stats,
      reputation: Math.min(100, tx.state.stats.reputation + 10),
    },
  };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message: `${def.icon} เปิดกิจการ ${def.nameTh} สำเร็จ! (กำไรสุทธิวันละ ฿${(def.dailyRevenueThb - def.dailyUpkeepThb).toLocaleString('th-TH')})`,
  };
}

export function attendUniversityClass(state: GameState): SimActionResult {
  const enr = state.uniEnrollment;
  if (!enr) return { state, success: false, message: 'ยังไม่ได้ลงทะเบียนเรียนปริญญา' };
  if (state.stats.energy < 15) return { state, success: false, message: 'เหนื่อยเกินไป พักผ่อนหรือกินข้าวก่อนเข้าเรียน' };

  const nextClasses = enr.classesAttended + 1;
  const gpaGain = state.stats.smarts >= 70 ? 0.14 : 0.09;
  const nextGpa = Math.min(4.0, Number((enr.gpa + gpaGain).toFixed(2)));

  const nextState: GameState = {
    ...state,
    uniEnrollment: { ...enr, classesAttended: nextClasses, gpa: nextGpa },
    stats: {
      ...state.stats,
      energy: Math.max(5, state.stats.energy - 14),
      smarts: Math.min(100, state.stats.smarts + 3),
      stress: Math.min(100, state.stats.stress + 5),
    },
  };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message: `🎓 เข้าเลกเชอร์ ${enr.nameTh} (${nextClasses}/${enr.classesRequired} คาบ) • GPA ${nextGpa.toFixed(2)}`,
  };
}

export function takeUniversityExam(state: GameState): SimActionResult {
  const enr = state.uniEnrollment;
  if (!enr) return { state, success: false, message: 'ยังไม่ได้ลงทะเบียนเรียน' };
  if (enr.classesAttended < enr.classesRequired) {
    return {
      state,
      success: false,
      message: `ต้องเข้าเรียนให้ครบ ${enr.classesRequired} คาบก่อนสอบ (ตอนนี้ ${enr.classesAttended}/${enr.classesRequired})`,
    };
  }
  const minDays = enr.minDaysRequired ?? 0;
  const elapsedDays = enr.enrolledDay != null ? state.day - enr.enrolledDay : minDays;
  if (minDays > 0 && elapsedDays < minDays) {
    return {
      state,
      success: false,
      message: `หลักสูตรนี้ต้องใช้เวลาเรียนอย่างน้อย ${minDays} วัน (ผ่านไปแล้ว ${elapsedDays}/${minDays} วัน — นอนพักหรืออ่านหนังสือที่ห้องสมุดเพื่อเร่งเวลาเรียนได้!)`,
    };
  }
  const passed = state.stats.smarts >= 45 || enr.gpa >= 2.5;
  if (!passed) {
    return { state, success: false, message: 'สอบไม่ผ่าน! อ่านหนังสือเพิ่มความฉลาดแล้วลองสอบใหม่อีกครั้ง' };
  }
  const nextState: GameState = {
    ...state,
    degrees: Array.from(new Set([...state.degrees, enr.degreeId])),
    uniEnrollment: null,
    stats: {
      ...state.stats,
      smarts: Math.min(100, state.stats.smarts + 8),
      happiness: Math.min(100, state.stats.happiness + 16),
      reputation: Math.min(100, state.stats.reputation + 10),
    },
  };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message: `🎉 สอบผ่านรับปริญญา ${enr.nameTh} (GPA ${enr.gpa.toFixed(2)}) ปลดล็อกงานเงินเดือนสูงแล้ว!`,
  };
}

export function visitHospitalService(state: GameState, kind: 'heal' | 'therapy'): SimActionResult {
  const cost = kind === 'heal' ? 2800 : 4200;
  const tx = transact(state, -cost, kind === 'heal' ? 'ค่ารักษาโรงพยาบาล' : 'ค่าบำบัดความเครียด VIP');
  if (!tx.success) return tx;

  const nextState: GameState = {
    ...tx.state,
    stats: {
      ...tx.state.stats,
      health: kind === 'heal' ? 100 : Math.min(100, tx.state.stats.health + 15),
      injury: kind === 'heal' ? 0 : tx.state.stats.injury ?? 0,
      stress: kind === 'therapy' ? 0 : Math.max(0, tx.state.stats.stress - 15),
      tilt: kind === 'therapy' ? 0 : tx.state.stats.tilt,
      happiness: Math.min(100, tx.state.stats.happiness + (kind === 'therapy' ? 28 : 10)),
      energy: Math.min(100, tx.state.stats.energy + 20),
    },
  };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message:
      kind === 'heal'
        ? '🏥 รักษาบาดแผลและฟื้นฟูร่างกาย 100% เรียบร้อย!'
        : '🧠 บำบัดความเครียดและล้างหัวร้อน (Tilt) เหลือ 0% สบายใจสุดๆ!',
  };
}

export function refuelActiveVehicle(state: GameState): SimActionResult {
  const idx = state.vehicles.findIndex((v) => v.instanceId === state.activeVehicleInstanceId);
  const veh = idx >= 0 ? state.vehicles[idx] : state.vehicles[0];
  if (!veh) return { state, success: false, message: 'ไม่พบรถที่ใช้งานอยู่' };

  const isEv = isVehicleElectricPowertrain(veh.modelId, veh.upgrades.engineSwap, veh.nameTh);
  const missingFuel = Math.max(0, 100 - Math.round(veh.fuel));
  if (missingFuel <= 1) {
    return {
      state,
      success: false,
      message: isEv ? 'แบตเตอรี่เต็ม 100% อยู่แล้ว!' : 'น้ำมันเต็มถังอยู่แล้ว!',
    };
  }
  const cost = isEv ? Math.max(60, Math.round(missingFuel * 11)) : Math.max(120, Math.round(missingFuel * 38));
  const tx = transact(
    state,
    -cost,
    isEv ? `ชาร์จไฟ EV Supercharger (${veh.nameTh})` : `เติมน้ำมันเบนซิน 95 (${veh.nameTh})`
  );
  if (!tx.success) return tx;

  const vehicles = tx.state.vehicles.map((v) => (v.instanceId === veh.instanceId ? { ...v, fuel: 100 } : v));
  const nextState: GameState = { ...tx.state, vehicles };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message: isEv
      ? `⚡ ชาร์จไฟ EV DC Fast Charge 250kW เต็ม 100% (-฿${cost.toLocaleString('th-TH')}) เงียบกริบพร้อมพุ่ง!`
      : `⛽ เติมเบนซิน 95 เต็มถัง 100% (-฿${cost.toLocaleString('th-TH')}) พร้อมซิ่งต่อ!`,
  };
}

/**
 * Realistic roadside fuel/battery rescue when stranded far from a gas station (zero soft-lock!).
 * - ICE: ฿650 emergency gallon delivery (+30%)
 * - EV: ฿550 mobile EV DC booster (+30%)
 * - Broke fallback at <= 2% fuel: friendly volunteer shares +18% reserve free so player can reach a station.
 */
export function emergencyFuelDelivery(state: GameState): SimActionResult {
  const idx = state.vehicles.findIndex((v) => v.instanceId === state.activeVehicleInstanceId);
  const veh = idx >= 0 ? state.vehicles[idx] : state.vehicles[0];
  if (!veh) return { state, success: false, message: 'ไม่พบรถที่ใช้งานอยู่' };

  const isEv = isVehicleElectricPowertrain(veh.modelId, veh.upgrades.engineSwap, veh.nameTh);
  const curFuel = Number.isFinite(veh.fuel) ? Math.max(0, Math.min(100, veh.fuel)) : 0;
  if (curFuel >= 35) {
    return {
      state,
      success: false,
      message: isEv
        ? 'แบตเตอรี่ยังมีเหลือพอขับไปจุดชาร์จ EV ได้ครับ!'
        : 'น้ำมันยังมีเหลือพอขับไปปั๊มใกล้สุดได้ครับ!',
    };
  }

  const fee = isEv ? 550 : 650;
  const cashAvail = Math.max(0, state.cashThb);
  const bankAvail = Math.max(0, state.bank.savingsThb);
  const canPayCash = cashAvail >= fee;
  const canPayBank = !canPayCash && bankAvail >= fee;

  if (!canPayCash && !canPayBank) {
    if (curFuel > 2) {
      return {
        state,
        success: false,
        message: `เงินสด/บัญชีไม่พอค่าบริการฉุกเฉิน ฿${fee.toLocaleString('th-TH')} — ขับประคองไปปั๊มใกล้สุดหรือกดลงรถ (F)`,
      };
    }
    const donatedFuel = Math.min(100, Math.max(curFuel, 18));
    const vehicles = state.vehicles.map((v) =>
      v.instanceId === veh.instanceId ? { ...v, fuel: donatedFuel } : v
    );
    const nextState: GameState = { ...state, vehicles };
    saveGameState(nextState);
    return {
      state: nextState,
      success: true,
      message: isEv
        ? '🤝 อาสาสมัครแบ่งพาวเวอร์แบงก์ EV ฉุกเฉินให้ฟรี (+18%) รีบขับตาม GPS ไปจุดชาร์จใกล้สุด!'
        : '🤝 พลเมืองดีแบ่งน้ำมันสำรองให้ฟรี (+18%) รีบขับตาม GPS ไปปั๊มใกล้สุด!',
    };
  }

  let paidState: GameState = state;
  if (canPayCash) {
    const tx = transact(
      state,
      -fee,
      isEv ? `รถชาร์จไฟฉุกเฉิน EV (${veh.nameTh})` : `เดลิเวอรี่น้ำมันฉุกเฉิน (${veh.nameTh})`
    );
    if (!tx.success) return tx;
    paidState = tx.state;
  } else {
    paidState = {
      ...state,
      bank: { ...state.bank, savingsThb: bankAvail - fee },
    };
  }

  const addedFuel = Math.min(100, curFuel + 30);
  const vehicles = paidState.vehicles.map((v) =>
    v.instanceId === veh.instanceId ? { ...v, fuel: addedFuel } : v
  );
  const nextState: GameState = { ...paidState, vehicles };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message: isEv
      ? `🔋 รถชาร์จไฟฉุกเฉิน EV เติมให้ +30% (${Math.round(addedFuel)}%) เรียบร้อย (-฿${fee.toLocaleString('th-TH')}${canPayBank ? ' โอนบัญชี' : ''}) ขับต่อตาม GPS ได้เลย!`
      : `⛽ เดลิเวอรี่น้ำมันฉุกเฉินเติมให้ +30% (${Math.round(addedFuel)}%) เรียบร้อย (-฿${fee.toLocaleString('th-TH')}${canPayBank ? ' โอนบัญชี' : ''}) ขับต่อตาม GPS ได้เลย!`,
  };
}

/**
 * Endless Sandbox manual End Life action (NEVER forced automatically!).
 */
export function retireAndEndLifeManually(state: GameState): GameState {
  const netWorth = computeNetWorthThb(state);
  const ending = evaluateRetirementEnding(state);

  const nextState: GameState = {
    ...state,
    endedReason: `คุณเลือกจบชีวิตบทนี้ในวันที่ ${state.day} ด้วยทรัพย์สินสุทธิ ฿${netWorth.toLocaleString('th-TH')}`,
    endingType: ending.endingId,
  };
  saveGameState(nextState);
  return nextState;
}

export function enrollUniversityDegree(
  state: GameState,
  degreeId: string,
  nameTh: string,
  tuitionThb: number
): SimActionResult {
  if (state.degrees.includes(degreeId)) {
    return { state, success: false, message: `คุณเรียนจบ ${nameTh} แล้ว` };
  }
  if (state.uniEnrollment) {
    return { state, success: false, message: `คุณกำลังเรียน ${state.uniEnrollment.nameTh} อยู่ กรุณาสอบจบก่อน` };
  }
  const course = UNIVERSITY_COURSES.find((c) => c.degreeId === degreeId);
  const classesRequired = course?.classesRequired ?? 4;
  const minDaysRequired = course?.minDaysRequired ?? 2;

  const tx = transact(state, -tuitionThb, `ลงทะเบียนเรียน ${nameTh}`);
  if (!tx.success) return tx;

  const nextState: GameState = {
    ...tx.state,
    uniEnrollment: {
      degreeId,
      nameTh,
      tuitionPerTermThb: tuitionThb,
      classesAttended: 0,
      classesRequired,
      gpa: 2.5,
      examPassed: false,
      enrolledDay: state.day,
      minDaysRequired,
    },
  };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message: `🎓 ลงทะเบียน ${nameTh} สำเร็จ! เข้าเรียนครบ ${classesRequired} คาบ & ใช้เวลาเรียน ${minDaysRequired} วัน (อ่านหนังสือห้องสมุดช่วยเร่งวันเรียนได้)`,
  };
}

export type GarageFullSpecAction =
  | { kind: 'engine' }
  | { kind: 'turbo' }
  | { kind: 'ecu' }
  | { kind: 'cooling' }
  | { kind: 'clutch' }
  | { kind: 'drivetrain'; drivetrain: DrivetrainType; priceThb: number; labelTh: string }
  | { kind: 'brakes' }
  | { kind: 'armor' }
  | { kind: 'weight' }
  | { kind: 'nos' }
  | { kind: 'nos_refill' }
  | { kind: 'repair' }
  | { kind: 'emergency_tow' }
  | { kind: 'install_ev_battery' }
  | { kind: 'engine_swap'; swapId: EngineSwapId }
  | { kind: 'diff'; diffType: DiffType; priceThb: number; labelTh: string }
  | { kind: 'tires'; tireCompound: TireCompound; priceThb: number; labelTh: string }
  | { kind: 'camber'; camberDeg: number; priceThb: number }
  | { kind: 'fitment'; wheelOffsetMm: number; wheelSizeScale: number; priceThb: number }
  | { kind: 'suspension'; level: number }
  | { kind: 'widebody' }
  | { kind: 'spoiler' }
  | { kind: 'spoiler_style'; style: SpoilerStyle; priceThb: number; labelTh: string }
  | { kind: 'hood'; style: HoodStyle; priceThb: number; labelTh: string }
  | { kind: 'exhaust'; style: ExhaustStyle; priceThb: number; labelTh: string }
  | { kind: 'roof_scoop' }
  | { kind: 'front_splitter' }
  | { kind: 'rear_diffuser' }
  | { kind: 'livery'; style: LiveryStyle; priceThb: number; labelTh: string }
  | { kind: 'paint'; colorHex: string; priceThb: number; labelTh: string }
  | { kind: 'caliper'; colorHex: string; priceThb: number; labelTh: string }
  | { kind: 'headlight'; colorHex: string; priceThb: number; labelTh: string }
  | { kind: 'tint'; tintAlpha: number; priceThb: number; labelTh: string }
  | { kind: 'plate'; text: string; priceThb: number }
  | { kind: 'rims'; rimId: string; priceThb: number; labelTh: string }
  | { kind: 'underglow'; hex: string | null; priceThb: number; labelTh: string }
  | { kind: 'wrap'; wrapStyle: 'oem' | 'carbon' | 'matte' | 'chrome' | 'pearl'; priceThb: number; labelTh: string }
  | { kind: 'dyno_tune'; tune: VehicleDynoTune }
  | { kind: 'replace_tires' }
  | { kind: 'drift_angle_kit' }
  | { kind: 'anti_lag' }
  | { kind: 'tcs_mode'; mode: 'on' | 'sport' | 'off' }
  | { kind: 'flame_color'; color: 'orange' | 'blue' | 'purple'; priceThb: number; labelTh: string }
  | { kind: 'pro_drift_pkg' }
  | { kind: 'forged_internals' }
  | { kind: 'cam_stage' }
  | { kind: 'exhaust_tune'; tune: 'street' | 'straight' | 'antilag'; priceThb: number; labelTh: string }
  | { kind: 'titanium_exhaust' }
  | { kind: 'carbon_driveshaft' }
  | { kind: 'big_intercooler' }
  | { kind: 'sequential_gearbox' }
  | { kind: 'carbon_aero_kit' }
  | { kind: 'fuel_system_stage' }
  | { kind: 'rim_style'; style: 'stock' | 'te37' | 'bbs_mesh' | 'deep_dish' | 'aero_ev'; priceThb: number; labelTh: string }
  | { kind: 'stance_preset'; preset: 'street' | 'track' | 'bagged' | 'offroad'; priceThb: number; labelTh: string }
  | { kind: 'ev_solid_state' }
  | { kind: 'ev_carbon_rotor' }
  | { kind: 'ev_two_speed' }
  | { kind: 'ev_torque_vectoring' }
  | { kind: 'ev_thermal_loop' }
  | { kind: 'ev_sound_profile'; profile: 'taycan_sport' | 'rimac_turbine' | 'cyber_bass' | 'stealth_silent'; priceThb: number; labelTh: string }
  | { kind: 'bike_mod'; modKey: 'exhaust' | 'stuntCage' | 'smokedScreen' | 'tailTidy' | 'goldForks'; priceThb: number; labelTh: string };

export function upgradeVehicleFullSpec(state: GameState, action: GarageFullSpecAction): SimActionResult {
  const idx = state.vehicles.findIndex((v) => v.instanceId === state.activeVehicleInstanceId);
  const veh = idx >= 0 ? state.vehicles[idx] : state.vehicles[0];
  if (!veh) return { state, success: false, message: 'ยังไม่มีรถในโรงรถ' };

  const stockSpecs = getVehicleStockBaseSpecs(veh.modelId, veh.topSpeed);
  const isBike = isMotorcycleModel(veh.modelId, veh.nameTh);
  const hasEvBattery = !isBike && Boolean(veh.hasEvBatteryPack || isFactoryEvModel(veh.modelId));
  const isEvVehicle = isVehicleElectricPowertrain(veh.modelId, veh.upgrades.engineSwap, veh.nameTh);
  if (isBike) {
    const bikeBanned = new Set<string>([
      'install_ev_battery',
      'drivetrain',
      'nos',
      'nos_refill',
      'widebody',
      'spoiler',
      'spoiler_style',
      'hood',
      'front_splitter',
      'rear_diffuser',
      'roof_scoop',
      'camber',
      'drift_angle_kit',
      'pro_drift_pkg',
      'carbon_driveshaft',
      'carbon_aero_kit',
      'sequential_gearbox',
    ]);
    if (action.kind === 'engine_swap') {
      const swapSpecCheck = getEngineSwapSpec(action.swapId);
      if (!swapSpecCheck.bikeCompatible) {
        return {
          state,
          success: false,
          message: '🏍️ มอเตอร์ไซค์ 2 ล้อวางเครื่องรถยนต์ไม่ได้! เลือกเครื่อง Superbike 1000cc I4 สำหรับมอเตอร์ไซค์แทน',
        };
      }
    } else if (bikeBanned.has(action.kind)) {
      return {
        state,
        success: false,
        message: '🏍️ รถมอเตอร์ไซค์ 2 ล้อไม่รองรับอะไหล่รถยนต์ (ชุดแบต EV / NOS / สปอยเลอร์ / Widebody / ขับสี่)!',
      };
    }
  }
  let cost = 0;
  let msg = '';
  let clearWanted = false;
  let updated = {
    ...veh,
    hasEvBatteryPack: hasEvBattery,
    upgrades: {
      ...veh.upgrades,
    },
  };

  if (action.kind === 'engine') {
    if (veh.upgrades.engine >= 4) {
      return {
        state,
        success: false,
        message: isEvVehicle ? 'ชุดมอเตอร์ไฟฟ้าอัปเกรดสูงสุด Stage 4 แล้ว!' : 'เครื่องยนต์อัปเกรดสูงสุด Stage 4 แล้ว!',
      };
    }
    const nextStage = veh.upgrades.engine + 1;
    cost = nextStage * 42000;
    updated.upgrades.engine = nextStage;
    msg = isEvVehicle
      ? `⚡ อัปเกรดมอเตอร์ EV Stage ${nextStage} สำเร็จ! (Top Speed +6)`
      : `⚙️ อัปเกรดเครื่องยนต์ Stage ${nextStage} สำเร็จ! (Top Speed +6)`;
  } else if (action.kind === 'turbo') {
    if (veh.upgrades.turbo >= 4) {
      return {
        state,
        success: false,
        message: isEvVehicle ? 'อินเวอร์เตอร์ SiC เต็ม Stage 4 แล้ว!' : 'เทอร์โบอัปเกรดสูงสุด Stage 4 แล้ว!',
      };
    }
    const nextStage = veh.upgrades.turbo + 1;
    cost = nextStage * 48000;
    updated.upgrades.turbo = nextStage;
    msg = isEvVehicle
      ? `🔋 อัปเกรดอินเวอร์เตอร์ SiC Stage ${nextStage} จ่ายไฟแรงบิดทะลุพิกัด!`
      : `💨 ติดตั้ง Twin-Turbo Stage ${nextStage} บูสต์หนักกว่าเดิม!`;
  } else if (action.kind === 'ecu') {
    const cur = veh.upgrades.ecu ?? 0;
    if (cur >= 3) return { state, success: false, message: 'รีแมพกล่อง ECU / BMS เต็ม Stage 3 แล้ว!' };
    const nextStage = cur + 1;
    cost = nextStage * 36000;
    updated.upgrades.ecu = nextStage;
    msg = isEvVehicle
      ? `🧠 จูนระบบ Battery Management (BMS) Stage ${nextStage} ปลดล็อกกระแสไฟสูงสุด!`
      : `💻 รีแมพกล่อง ECU Stage ${nextStage} จูนไฟยิงท่อ & แรงบิดพุ่งจัด!`;
  } else if (action.kind === 'cooling') {
    const cur = veh.upgrades.cooling ?? 0;
    if (cur >= 3) {
      return {
        state,
        success: false,
        message: isEvVehicle
          ? 'ระบบหล่อเย็นแบตเตอรี่ Liquid-Cooled เต็ม Stage 3 แล้ว!'
          : 'ชุดระบายความร้อน Intercooler & หม้อน้ำเต็ม Stage 3 แล้ว!',
      };
    }
    const nextStage = cur + 1;
    cost = nextStage * 32000;
    updated.upgrades.cooling = nextStage;
    updated.radiatorHealth = 100;
    msg = isEvVehicle
      ? `❄️ อัปเกรดระบบหล่อเย็นแบตเตอรี่ Liquid-Cooled Stage ${nextStage} ลดความร้อนอินเวอร์เตอร์และป้องกัน Throttling!`
      : `❄️ ติดตั้งอินเตอร์คูลเลอร์ & หม้อน้ำอลูมิเนียม Stage ${nextStage} ระบายความร้อนดีเยี่ยม & ลดเสี่ยงเครื่องน็อก!`;
  } else if (action.kind === 'clutch') {
    const cur = veh.upgrades.clutch ?? 0;
    if (cur >= 3) {
      return {
        state,
        success: false,
        message: isEvVehicle
          ? 'ระบบส่งกำลัง Direct-Drive & Regen เต็ม Stage 3 แล้ว!'
          : 'ชุดคลัตช์ & เกียร์ Dog-Box เต็ม Stage 3 แล้ว!',
      };
    }
    const nextStage = cur + 1;
    cost = nextStage * 34000;
    updated.upgrades.clutch = nextStage;
    msg = isEvVehicle
      ? `⚡ จูนระบบส่งกำลัง Direct-Drive & Regen Stage ${nextStage} ออกตัวฉีกทุกแยก & ปั่นไฟกลับดีขึ้น!`
      : `⚙️ อัปเกรดคลัตช์ซิ่ง & เกียร์ Sequential Stage ${nextStage} สับเกียร์ไวไร้รอยต่อ!`;
  } else if (action.kind === 'drivetrain') {
    const defaultDt: DrivetrainType = isEvVehicle ? 'awd' : 'rwd';
    const curDt = veh.upgrades.drivetrain ?? defaultDt;
    if (curDt === action.drivetrain) {
      return { state, success: false, message: `รถคันนี้ใช้ระบบขับเคลื่อน ${action.drivetrain.toUpperCase()} อยู่แล้ว` };
    }
    cost = action.priceThb;
    updated.upgrades.drivetrain = action.drivetrain;
    msg = `🔄 แปลงระบบขับเคลื่อนเป็น ${action.labelTh} สำเร็จ!`;
  } else if (action.kind === 'brakes') {
    const cur = veh.upgrades.brakes ?? 0;
    if (cur >= 3) return { state, success: false, message: 'ชุดเบรก Carbon-Ceramic เต็มระดับ 3 แล้ว!' };
    const nextStage = cur + 1;
    cost = nextStage * 28000;
    updated.upgrades.brakes = nextStage;
    msg = `🛑 ติดตั้งชุดเบรก Brembo GT ระดับ ${nextStage} เบรกสั่งได้ระยะสั้นลงมาก!`;
  } else if (action.kind === 'armor') {
    const cur = veh.upgrades.armor ?? 0;
    if (cur >= 3) return { state, success: false, message: 'เกราะกันกระแทกตัวถังเต็มระดับ 3 แล้ว!' };
    const nextStage = cur + 1;
    cost = nextStage * 55000;
    updated.upgrades.armor = nextStage;
    msg = `🛡️ เสริมคานนิรภัย & เกราะตัวถังระดับ ${nextStage} ชนแรงแค่ไหนก็ไม่พังง่าย!`;
  } else if (action.kind === 'weight') {
    const cur = veh.upgrades.weight ?? 0;
    if (cur >= 3) return { state, success: false, message: 'ลดน้ำหนัก Carbon Monocoque เต็มระดับ 3 แล้ว!' };
    const nextStage = cur + 1;
    cost = nextStage * 44000;
    updated.upgrades.weight = nextStage;
    msg = `🪶 ลดน้ำหนักตัวถัง Carbon ระดับ ${nextStage} ออกตัวไวและเข้าโค้งคมกว่าเดิม!`;
  } else if (action.kind === 'install_ev_battery') {
    if (hasEvBattery) {
      return { state, success: false, message: 'รถคันนี้ติดตั้งชุดแบตเตอรี่ EV Solid-State 120kWh เรียบร้อยแล้ว!' };
    }
    cost = EV_BATTERY_PACK_PRICE_THB;
    updated.hasEvBatteryPack = true;
    msg = '🔋 ติดตั้งชุดแปลงแบตเตอรี่ EV Solid-State 120kWh สำเร็จ! ตอนนี้วางมอเตอร์ไฟฟ้า Plaid EV Tri-Motor ได้แล้ว!';
  } else if (action.kind === 'engine_swap') {
    const spec = getEngineSwapSpec(action.swapId);
    if ((veh.upgrades.engineSwap ?? 'stock') === action.swapId) {
      return { state, success: false, message: `วางเครื่อง ${spec.nameTh} อยู่ในรถคันนี้แล้ว` };
    }
    // STRICT REALISM RULE: Gas cars CANNOT install EV motor without EV Battery Conversion Pack first!
    if (spec.requiresEvBattery && !hasEvBattery) {
      return {
        state,
        success: false,
        message: `🚫 รถน้ำมันยังวางมอเตอร์ไฟฟ้าไม่ได้! ต้องซื้อ "ชุดแปลงแบตเตอรี่ EV Solid-State 120kWh (฿${EV_BATTERY_PACK_PRICE_THB.toLocaleString('th-TH')})" ก่อน`,
      };
    }
    cost = spec.priceThb;
    updated.upgrades.engineSwap = spec.id;
    msg = `🔥 วางเครื่องใหม่ ${spec.nameTh} สำเร็จ! (${spec.specTh})`;
  } else if (action.kind === 'diff') {
    if ((veh.upgrades.diffType ?? 'open') === action.diffType) {
      return { state, success: false, message: 'ติดตั้งเฟืองท้ายชุดนี้อยู่แล้ว' };
    }
    cost = action.priceThb;
    updated.upgrades.diffType = action.diffType;
    msg = `⚙️ ติดตั้งเฟืองท้าย ${action.labelTh} สำเร็จ!`;
  } else if (action.kind === 'tires') {
    if ((veh.upgrades.tireCompound ?? 'street') === action.tireCompound && (veh.tireWear ?? 100) >= 99) {
      return { state, success: false, message: 'สวมยางคอมปาวด์รุ่นนี้อยู่แล้ว (ดอกยาง 100%)' };
    }
    cost = action.priceThb;
    updated.upgrades.tireCompound = action.tireCompound;
    updated.tireWear = 100;
    msg = `🛞 เปลี่ยนยางคอมปาวด์ ${action.labelTh} ชุดใหม่ (ดอกยาง 100%) เรียบร้อย!`;
  } else if (action.kind === 'camber') {
    const targetCamber = Math.max(0, Math.min(12, action.camberDeg));
    if ((veh.upgrades.camberDeg ?? 0) === targetCamber) {
      return { state, success: false, message: `มุมแคมเบอร์ล้อ -${targetCamber}° ตั้งอยู่แล้ว` };
    }
    cost = action.priceThb;
    updated.upgrades.camberDeg = targetCamber;
    msg = `📐 ตั้งมุมแคมเบอร์ล้อแบะ -${updated.upgrades.camberDeg}° ทรงสายซิ่ง VIP!`;
  } else if (action.kind === 'fitment') {
    const nextOff = isBike ? 0 : Math.max(-10, Math.min(25, action.wheelOffsetMm));
    const nextScale = isBike
      ? Math.max(0.94, Math.min(1.12, action.wheelSizeScale))
      : Math.max(0.9, Math.min(1.16, action.wheelSizeScale));
    if (
      (veh.upgrades.wheelOffsetMm ?? 0) === nextOff &&
      Math.abs((veh.upgrades.wheelSizeScale ?? 1.0) - nextScale) < 0.005
    ) {
      return { state, success: false, message: 'ตั้งค่า Fitment ระยะ Offset และขนาดล้อนี้อยู่แล้ว' };
    }
    cost = action.priceThb;
    updated.upgrades.wheelOffsetMm = nextOff;
    updated.upgrades.wheelSizeScale = nextScale;
    msg = isBike
      ? `🏍️ เปลี่ยนขนาดล้อขอบ ${Math.round(nextScale * 17)}" สำหรับรถ 2 ล้อสำเร็จ!`
      : `🛞 ตั้งค่า Fitment ล้อ: Offset ${nextOff >= 0 ? '+' : ''}${nextOff}mm · ขอบ ${Math.round(nextScale * 19)}" ทรงฟิตพอดีซุ้ม!`;
  } else if (action.kind === 'nos') {
    if (isEvVehicle) {
      return { state, success: false, message: '🚫 รถไฟฟ้า EV ไม่มีระบบจุดระเบิด จึงไม่ติดถังไนตรัส NOS! ใช้โหมด ⚡ EV Overboost และจูนในแท็บ Dyno แทน' };
    }
    if (veh.upgrades.nos) return { state, success: false, message: 'ติดตั้งถังไนตรัส NOS เรียบร้อยแล้ว' };
    cost = 55000;
    updated.upgrades.nos = true;
    updated.nosCharge = 100;
    msg = '🔥 ติดตั้งถัง NOS ไนตรัสออกไซด์เรียบร้อย! กด NOS ซิ่งได้เลย';
  } else if (action.kind === 'nos_refill') {
    if (isEvVehicle) {
      return { state, success: false, message: '🚫 รถไฟฟ้า EV ใช้พลังงานแบตเตอรี่ ไม่เติมก๊าซ NOS' };
    }
    if (!veh.upgrades.nos) return { state, success: false, message: 'ต้องติดตั้งระบบถัง NOS ก่อน' };
    if ((veh.nosCharge ?? 100) >= 99) return { state, success: false, message: 'ถังไนตรัส NOS เต็ม 100% อยู่แล้ว!' };
    cost = 3500;
    updated.nosCharge = 100;
    msg = '💨 เติมก๊าซไนตรัส NOS เต็ม 100% พร้อมยิงไฟ!';
  } else if (action.kind === 'repair') {
    if (veh.health >= 100 && (veh.radiatorHealth ?? 100) >= 100 && state.wantedLevel <= 0 && state.heatLevel <= 0) {
      return { state, success: false, message: 'รถสภาพสมบูรณ์ 100% และไม่มีดาวตำรวจอยู่แล้ว' };
    }
    cost = Math.max(1500, Math.round((100 - veh.health) * 180));
    updated.health = 100;
    updated.radiatorHealth = 100;
    clearWanted = true;
    msg = '🛠️ ซ่อมตัวถัง+หม้อน้ำ+เครื่องยนต์เต็ม 100% และล้างประวัติตำรวจเรียบร้อย!';
  } else if (action.kind === 'replace_tires') {
    if ((veh.tireWear ?? 100) >= 99) {
      return { state, success: false, message: 'ยางรถชุดนี้ดอกยางยังเต็ม 100% อยู่แล้ว!' };
    }
    cost = 12000;
    updated.tireWear = 100;
    msg = '🛞 เปลี่ยนยางใหม่สด 4 เส้น (ดอกยางใหม่ 100%) พร้อมเบิร์นและลงโค้ง!';
  } else if (action.kind === 'dyno_tune') {
    const prevTune = veh.upgrades.dynoTune;
    const nextTune = normalizeDynoTune({ ...(prevTune ?? {}), ...action.tune });
    if (prevTune && areDynoTunesEqual(prevTune, nextTune)) {
      return { state, success: false, message: 'ไฟล์จูน Dyno ECU ค่านี้บันทึกอยู่ในรถแล้ว (ไม่มีค่าเปลี่ยนแปลง)' };
    }
    cost = 8000;
    updated.upgrades.dynoTune = nextTune;
    msg = `📊 บันทึกไฟล์จูน Dyno ECU ลงรถเรียบร้อย! (เฟืองท้าย ${nextTune.finalDriveRatio.toFixed(2)} · บูสต์ ${nextTune.boostPsiTarget.toFixed(0)} PSI · 2-Step ${nextTune.launchRpm ?? 4600} RPM)`;
  } else if (action.kind === 'emergency_tow') {
    cost = 4500;
    updated.health = Math.max(55, veh.health);
    updated.radiatorHealth = Math.max(68, veh.radiatorHealth ?? 55);
    updated.fuel = Math.max(30, veh.fuel);
    msg = '🚨 เรียกรถยกฉุกเฉิน & ซ่อมหม้อน้ำเฉพาะหน้าสำเร็จ! (HP ฟื้น 55% ขับต่อเข้าอู่ได้แล้ว)';
  } else if (action.kind === 'suspension') {
    const lvl = Math.max(0, Math.min(3, Math.floor(action.level)));
    if ((veh.upgrades.suspension ?? 0) === lvl) {
      return { state, success: false, message: 'ช่วงล่างปรับระดับนี้อยู่แล้ว' };
    }
    cost = lvl === 0 ? 4500 : lvl * 18000;
    updated.upgrades.suspension = lvl;
    msg = lvl === 0 ? '🔧 คืนความสูงช่วงล่างเดิมโรงงาน' : `⬇️ โหลดเตี้ย Stance ระดับ ${lvl} ทรงซิ่งจัดเต็ม!`;
  } else if (action.kind === 'widebody') {
    if (veh.upgrades.widebody) return { state, success: false, message: 'ติดตั้งชุดแต่ง Widebody Kit แล้ว' };
    cost = 95000;
    updated.upgrades.widebody = true;
    msg = '🏎️ ติดตั้งชุดโป่ง Widebody Rocket Bunny รอบคันเรียบร้อย!';
  } else if (action.kind === 'spoiler') {
    if (veh.upgrades.spoiler) return { state, success: false, message: 'ติดตั้งสปอยเลอร์ GT Carbon แล้ว' };
    cost = 48000;
    updated.upgrades.spoiler = true;
    updated.upgrades.spoilerStyle = 'gt_carbon';
    msg = '🪽 ติดตั้งหางหลัง GT Carbon Wing เพิ่มแรงกดเรียบร้อย!';
  } else if (action.kind === 'spoiler_style') {
    if ((veh.upgrades.spoilerStyle ?? 'none') === action.style) {
      return { state, success: false, message: 'ติดตั้งหางหลังทรงนี้อยู่แล้ว' };
    }
    cost = action.priceThb;
    updated.upgrades.spoilerStyle = action.style;
    updated.upgrades.spoiler = action.style !== 'none';
    msg = `🪽 เปลี่ยนหางหลังเป็น ${action.labelTh} สำเร็จ!`;
  } else if (action.kind === 'hood') {
    if ((veh.upgrades.hoodStyle ?? 'stock') === action.style) {
      return { state, success: false, message: 'ติดตั้งฝากระโปรงหน้าทรงนี้อยู่แล้ว' };
    }
    cost = action.priceThb;
    updated.upgrades.hoodStyle = action.style;
    msg = `🏁 เปลี่ยนฝากระโปรงหน้า ${action.labelTh} สำเร็จ!`;
  } else if (action.kind === 'exhaust') {
    if ((veh.upgrades.exhaustStyle ?? 'stock') === action.style) {
      return { state, success: false, message: 'ติดตั้งชุดท่อไอเสียรุ่นนี้อยู่แล้ว' };
    }
    cost = action.priceThb;
    updated.upgrades.exhaustStyle = action.style;
    msg = `🔊 เปลี่ยนชุดท่อไอเสีย ${action.labelTh} เสียงทุ้มลั่นซอย!`;
  } else if (action.kind === 'roof_scoop') {
    cost = veh.upgrades.roofScoop ? 4000 : 32000;
    updated.upgrades.roofScoop = !veh.upgrades.roofScoop;
    msg = updated.upgrades.roofScoop ? '🌬️ ติดตั้งช่องดักลมหลังคา Carbon Roof Scoop!' : 'ถอดช่องดักลมหลังคาแล้ว';
  } else if (action.kind === 'front_splitter') {
    cost = veh.upgrades.frontSplitter ? 4000 : 38000;
    updated.upgrades.frontSplitter = !veh.upgrades.frontSplitter;
    msg = updated.upgrades.frontSplitter ? '⚡ ติดตั้งลิ้นหน้า Carbon Front Splitter เพิ่ม Downforce!' : 'ถอดลิ้นหน้าแล้ว';
  } else if (action.kind === 'rear_diffuser') {
    cost = veh.upgrades.rearDiffuser ? 4000 : 42000;
    updated.upgrades.rearDiffuser = !veh.upgrades.rearDiffuser;
    msg = updated.upgrades.rearDiffuser ? '🏁 ติดตั้งดิฟฟิวเซอร์ท้าย GT Carbon Rear Diffuser!' : 'ถอดดิฟฟิวเซอร์ท้ายแล้ว';
  } else if (action.kind === 'livery') {
    if ((veh.upgrades.livery ?? 'none') === action.style) {
      return { state, success: false, message: 'ติดลายสติ๊กเกอร์รถแข่งลายนี้อยู่แล้ว' };
    }
    cost = action.priceThb;
    updated.upgrades.livery = action.style;
    msg = `🎨 ติดสติ๊กเกอร์ลายรถแข่ง ${action.labelTh} เฟี้ยวสุดในกรุงเทพ!`;
  } else if (action.kind === 'paint') {
    if (veh.colorHex.toLowerCase() === action.colorHex.toLowerCase() && state.wantedLevel <= 0 && state.heatLevel <= 0) {
      return { state, success: false, message: 'ตัวถังรถพ่นสีนี้อยู่แล้ว' };
    }
    cost = action.priceThb;
    updated.colorHex = action.colorHex;
    clearWanted = true;
    msg = `🖌️ พ่นสีตัวถังใหม่ ${action.labelTh} (ลบดาวตำรวจแล้ว!)`;
  } else if (action.kind === 'caliper') {
    if (veh.upgrades.caliperHex === action.colorHex) {
      return { state, success: false, message: 'คาลิเปอร์เบรกเป็นสีนี้อยู่แล้ว' };
    }
    cost = action.priceThb;
    updated.upgrades.caliperHex = action.colorHex;
    msg = `🔴 ทำสีคาลิเปอร์เบรก ${action.labelTh} เรียบร้อย!`;
  } else if (action.kind === 'headlight') {
    if (veh.upgrades.headlightHex === action.colorHex) {
      return { state, success: false, message: 'ไฟหน้าเป็นสีนี้อยู่แล้ว' };
    }
    cost = action.priceThb;
    updated.upgrades.headlightHex = action.colorHex;
    msg = `💡 เปลี่ยนไฟหน้า LED Xenon ${action.labelTh} สว่างคม!`;
  } else if (action.kind === 'tint') {
    if (veh.upgrades.windowTint === action.tintAlpha) {
      return { state, success: false, message: 'ฟิล์มกรองแสงกระจกใช้ระดับนี้อยู่แล้ว' };
    }
    cost = action.priceThb;
    updated.upgrades.windowTint = action.tintAlpha;
    msg = `🕶️ ติดฟิล์มกรองแสงกระจก ${action.labelTh} เรียบร้อย!`;
  } else if (action.kind === 'plate') {
    const clean = action.text.trim().slice(0, 10) || 'BKK 9999';
    if (veh.upgrades.licensePlateText === clean) {
      return { state, success: false, message: `ป้ายทะเบียน "${clean}" ติดตั้งอยู่แล้ว` };
    }
    cost = action.priceThb;
    updated.upgrades.licensePlateText = clean;
    msg = `🪪 ประมูลเปลี่ยนป้ายทะเบียนเป็น "${clean}" สำเร็จ!`;
  } else if (action.kind === 'rims') {
    if (veh.upgrades.rims === action.rimId) {
      return { state, success: false, message: 'ใส่ล้อแม็กซ์ลายนี้อยู่แล้ว' };
    }
    cost = action.priceThb;
    updated.upgrades.rims = action.rimId;
    msg = `🛞 เปลี่ยนล้อแม็กซ์เป็น ${action.labelTh} เรียบร้อย!`;
  } else if (action.kind === 'underglow') {
    if ((veh.upgrades.underglowHex ?? null) === action.hex) {
      return { state, success: false, message: 'ไฟใต้ท้องรถตั้งค่าแบบนี้อยู่แล้ว' };
    }
    cost = action.priceThb;
    updated.upgrades.underglowHex = action.hex;
    msg = action.hex ? `🌈 ติดตั้งไฟใต้ท้อง Neon ${action.labelTh} สว่างทะลุถนน!` : '💡 ถอดไฟใต้ท้องรถเรียบร้อย';
  } else if (action.kind === 'wrap') {
    if ((veh.upgrades.wrapStyle ?? 'oem') === action.wrapStyle && state.wantedLevel <= 0 && state.heatLevel <= 0) {
      return { state, success: false, message: 'แร็ปฟิล์มตัวถังสไตล์นี้อยู่แล้ว' };
    }
    cost = action.priceThb;
    updated.upgrades.wrapStyle = action.wrapStyle;
    clearWanted = true;
    msg = `✨ แร็ปฟิล์มตัวถัง ${action.labelTh} สำเร็จ! (ลบดาวตำรวจแล้ว)`;
  } else if (action.kind === 'drift_angle_kit') {
    if (veh.upgrades.driftAngleKit) {
      return { state, success: false, message: 'ติดตั้ง Wisefab 65° Drift Angle Kit แล้ว!' };
    }
    cost = 48000;
    updated.upgrades.driftAngleKit = true;
    msg = '🌀 ติดตั้งชุดเลี้ยว Wisefab 65° Drift Angle Kit สำเร็จ! กวาดท้ายลึกได้โดยไม่หมุนคว้าง';
  } else if (action.kind === 'anti_lag') {
    if (isEvVehicle) {
      return { state, success: false, message: '🚫 รถไฟฟ้า EV ไม่มีท่อไอเสียสำหรับจูน Anti-Lag Pop & Bang' };
    }
    if (veh.upgrades.antiLagPop) {
      return { state, success: false, message: 'จูนกล่อง Anti-Lag Pop & Bang ไว้แล้ว!' };
    }
    cost = 39000;
    updated.upgrades.antiLagPop = true;
    msg = '💥 จูนกล่อง Anti-Lag Pop & Bang สำเร็จ! ถอนคันเร่งรอบสูงแล้วไฟแลบท่อปังๆ!';
  } else if (action.kind === 'tcs_mode') {
    if ((veh.upgrades.tcsMode ?? 'on') === action.mode) {
      return { state, success: false, message: `ระบบควบคุมการลื่นไถล TCS อยู่ในโหมด ${action.mode.toUpperCase()} อยู่แล้ว` };
    }
    cost = 0;
    updated.upgrades.tcsMode = action.mode;
    msg =
      action.mode === 'off'
        ? '🔥 ปิดระบบ TCS OFF! รถพร้อมสะบัดท้ายกวาดโค้งเต็มพิกัด (Oversteer Max)'
        : action.mode === 'sport'
        ? '⚡ ตั้งโหมด TCS Sport! ยอมให้ท้ายออกเล็กน้อยและคุมรถง่าย'
        : '🛡️ เปิดระบบ TCS ON เต็มรูปแบบ เกาะถนนนิ่งปลอดภัย';
  } else if (action.kind === 'flame_color') {
    if ((veh.upgrades.exhaustFlameColor ?? 'orange') === action.color) {
      return { state, success: false, message: `ไฟแลบท่อไอเสียตั้งเป็นสี ${action.labelTh} อยู่แล้ว` };
    }
    cost = action.priceThb;
    updated.upgrades.exhaustFlameColor = action.color;
    msg = `🔥 ปรับหัวฉีดไฟท่อไอเสียเป็นสี ${action.labelTh} เรียบร้อย!`;
  } else if (action.kind === 'pro_drift_pkg') {
    const alreadyProDrift =
      veh.upgrades.drivetrain === 'rwd' &&
      veh.upgrades.diffType === 'drift_welded' &&
      veh.upgrades.tireCompound === 'drift' &&
      Boolean(veh.upgrades.driftAngleKit) &&
      veh.upgrades.tcsMode === 'off' &&
      (veh.upgrades.camberDeg ?? 0) === 6 &&
      (veh.upgrades.suspension ?? 0) >= 2 &&
      Boolean(veh.upgrades.widebody) &&
      veh.upgrades.spoilerStyle === 'chassis_mount' &&
      Boolean(veh.upgrades.frontSplitter) &&
      Boolean(veh.upgrades.rearDiffuser) &&
      (isEvVehicle ||
        (Boolean(veh.upgrades.antiLagPop) &&
          veh.upgrades.exhaustFlameColor === 'blue' &&
          veh.upgrades.exhaustStyle === 'dual_titanium'));
    if (alreadyProDrift) {
      return { state, success: false, message: 'ติดตั้งแพ็กเกจ PRO DRIFT ครบชุดเรียบร้อยแล้ว!' };
    }
    cost = 45000;
    updated.upgrades.drivetrain = 'rwd';
    updated.upgrades.diffType = 'drift_welded';
    updated.upgrades.tireCompound = 'drift';
    updated.tireWear = 100;
    updated.upgrades.driftAngleKit = true;
    updated.upgrades.tcsMode = 'off';
    updated.upgrades.camberDeg = 6;
    updated.upgrades.suspension = Math.max(2, updated.upgrades.suspension ?? 0);
    updated.upgrades.widebody = true;
    updated.upgrades.spoiler = true;
    updated.upgrades.spoilerStyle = 'chassis_mount';
    updated.upgrades.frontSplitter = true;
    updated.upgrades.rearDiffuser = true;
    if (!isEvVehicle) {
      updated.upgrades.antiLagPop = true;
      updated.upgrades.exhaustFlameColor = 'blue';
      updated.upgrades.exhaustStyle = 'dual_titanium';
    }
    msg = '🏆 ติดตั้งแพ็กเกจ PRO DRIFT ท้ายสะบัดครบชุด (RWD + Welded Diff + มุมเลี้ยว 65° + TCS OFF + Widebody + Anti-Lag ไฟฟ้า)!';
  } else if (action.kind === 'forged_internals') {
    if (isEvVehicle) return { state, success: false, message: '🚫 รถไฟฟ้า EV ไม่มีลูกสูบและก้านสูบ' };
    if (veh.upgrades.forgedInternals) return { state, success: false, message: 'ติดตั้งลูกสูบ+ก้านสูบ Forged เรียบร้อยแล้ว' };
    cost = 92000;
    updated.upgrades.forgedInternals = true;
    msg = '🔩 ทำไส้ในลูกสูบ-ก้านสูบ Forged Titanium! (+11% แรงม้า & ขยับเรดไลน์ +600 RPM)';
  } else if (action.kind === 'cam_stage') {
    if (isEvVehicle) return { state, success: false, message: '🚫 รถไฟฟ้า EV ไม่มีเพลาลูกเบี้ยว (Camshaft)' };
    const cur = veh.upgrades.camStage ?? 0;
    if (cur >= 3) return { state, success: false, message: 'เพลาลูกเบี้ยว Racing Cam เต็ม Stage 3 แล้ว!' };
    const next = cur + 1;
    cost = next * 38000;
    updated.upgrades.camStage = next;
    msg = `🏁 ลงแคมซิ่ง High-Lift Stage ${next} รอบกวาดไวขึ้น & เรดไลน์ +${next * 220} RPM!`;
  } else if (action.kind === 'exhaust_tune') {
    if (isEvVehicle) return { state, success: false, message: '🚫 รถไฟฟ้า EV ไม่มีท่อไอเสีย' };
    if ((veh.upgrades.exhaustTune ?? 'street') === action.tune) {
      return { state, success: false, message: `ท่อไอเสียตั้งค่า ${action.labelTh} อยู่แล้ว` };
    }
    cost = action.priceThb;
    updated.upgrades.exhaustTune = action.tune;
    if (action.tune === 'antilag') updated.upgrades.antiLagPop = true;
    msg = `🔊 เดินท่อสูตร ${action.labelTh} ลั่นสนั่นทั้งแยก!`;
  } else if (action.kind === 'rim_style') {
    if ((veh.upgrades.rimStyle ?? 'stock') === action.style) {
      return { state, success: false, message: `ใส่ลายล้อ ${action.labelTh} อยู่แล้ว` };
    }
    cost = action.priceThb;
    updated.upgrades.rimStyle = action.style;
    msg = `🛞 เปลี่ยนลายล้อ Forged ${action.labelTh} เรียบร้อย!`;
  } else if (action.kind === 'stance_preset') {
    if ((veh.upgrades.stancePreset ?? 'street') === action.preset) {
      return { state, success: false, message: `ช่วงล่างถุงลมอยู่ในโหมด ${action.labelTh} อยู่แล้ว` };
    }
    cost = action.priceThb;
    updated.upgrades.stancePreset = action.preset;
    msg = `⬇️ ปรับระบบถุงลม Air Suspension โหมด ${action.labelTh} สำเร็จ!`;
  } else if (action.kind === 'bike_mod') {
    const curMods = veh.upgrades.bikeMods ?? {};
    if (curMods[action.modKey]) {
      return { state, success: false, message: `ติดตั้ง ${action.labelTh} เรียบร้อยแล้ว` };
    }
    cost = action.priceThb;
    updated.upgrades.bikeMods = { ...curMods, [action.modKey]: true };
    msg = `🏍️ แต่งมอเตอร์ไซค์: ติดตั้ง ${action.labelTh} สำเร็จ!`;
  } else if (action.kind === 'titanium_exhaust') {
    if (isEvVehicle) return { state, success: false, message: '🚫 รถไฟฟ้า EV ไม่มีท่อไอเสีย' };
    if (veh.upgrades.titaniumExhaust) return { state, success: false, message: 'ติดตั้งท่อ Full Titanium แล้ว' };
    cost = 68000;
    updated.upgrades.titaniumExhaust = true;
    msg = '🔥 ติดตั้งท่อ Full Titanium (-16 กก., +5.5% แรงม้า)!';
  } else if (action.kind === 'carbon_driveshaft') {
    if (veh.upgrades.carbonDriveshaft) return { state, success: false, message: 'ติดตั้งเพลากลางคาร์บอนแล้ว' };
    cost = 54000;
    updated.upgrades.carbonDriveshaft = true;
    msg = '⚡ ติดตั้งเพลากลาง Carbon Fiber (+3.8% ประสิทธิภาพส่งกำลังลงล้อ)!';
  } else if (action.kind === 'big_intercooler') {
    if (isEvVehicle) return { state, success: false, message: '🚫 รถไฟฟ้า EV ไม่มีอินเตอร์คูลเลอร์' };
    if (veh.upgrades.bigIntercooler) return { state, success: false, message: 'ติดตั้ง Big Intercooler แล้ว' };
    cost = 49000;
    updated.upgrades.bigIntercooler = true;
    msg = '❄️ ติดตั้ง Big Front-Mount Intercooler (+7.5% แรงม้า & ลดโอกาสเครื่องน็อก)!';
  } else if (action.kind === 'sequential_gearbox') {
    if (isEvVehicle) return { state, success: false, message: '🚫 รถไฟฟ้า EV ไม่มีเกียร์ Sequential' };
    if (veh.upgrades.sequentialGearbox) return { state, success: false, message: 'ติดตั้งเกียร์ Sequential Dog-Box แล้ว' };
    cost = 135000;
    updated.upgrades.sequentialGearbox = true;
    msg = '🏁 วางเกียร์ Sequential Dog-Box 6-Speed (สับเกียร์ 18ms แทบไม่ตกบูสต์)!';
  } else if (action.kind === 'carbon_aero_kit') {
    if (veh.upgrades.carbonAeroKit) return { state, success: false, message: 'ติดตั้งชุดพาร์ท Dry Carbon Aero แล้ว' };
    cost = 115000;
    updated.upgrades.carbonAeroKit = true;
    updated.upgrades.frontSplitter = true;
    updated.upgrades.rearDiffuser = true;
    msg = '🪽 ติดตั้งชุด Dry Carbon Aero Pack (-22 กก. พร้อมลิ้นหน้าและดิฟฟิวเซอร์ท้าย)!';
  } else if (action.kind === 'fuel_system_stage') {
    if (isEvVehicle) return { state, success: false, message: '🚫 รถไฟฟ้า EV ไม่มีระบบหัวฉีดน้ำมัน' };
    const cur = veh.upgrades.fuelSystemStage ?? 0;
    if (cur >= 3) return { state, success: false, message: 'ระบบหัวฉีดและปั๊มติ๊กเต็ม Stage 3 แล้ว!' };
    const next = cur + 1;
    cost = next * 34000;
    updated.upgrades.fuelSystemStage = next;
    msg = `⛽ อัปเกรดหัวฉีด & ปั๊มติ๊กแรงดันสูง Stage ${next} (+${(next * 3.8).toFixed(1)}% แรงม้า รองรับ E85 / 102 Race)!`;
  } else if (action.kind === 'ev_solid_state') {
    if (!isEvVehicle) return { state, success: false, message: '🚫 แบต Solid-State สำหรับรถไฟฟ้า EV เท่านั้น' };
    if (veh.upgrades.evSolidStateBattery) return { state, success: false, message: 'ติดตั้งแบตเตอรี่ Solid-State 900V แล้ว' };
    cost = 145000;
    updated.upgrades.evSolidStateBattery = true;
    msg = '🔋 อัปเกรดแบต Solid-State 900V High-Discharge (-140 กก., จ่ายไฟแรงขึ้น +10% & ชาร์จไว)!';
  } else if (action.kind === 'ev_carbon_rotor') {
    if (!isEvVehicle) return { state, success: false, message: '🚫 โรเตอร์คาร์บอนสำหรับมอเตอร์ไฟฟ้า EV เท่านั้น' };
    if (veh.upgrades.evCarbonRotor) return { state, success: false, message: 'ติดตั้ง Carbon-Sleeve Rotor 22,000 RPM แล้ว' };
    cost = 98000;
    updated.upgrades.evCarbonRotor = true;
    msg = '🌀 ใส่โรเตอร์ปลอกคาร์บอน High-RPM (+3,000 RPM เพดานรอบ & ปลายไหลแรงขึ้น)!';
  } else if (action.kind === 'ev_two_speed') {
    if (!isEvVehicle) return { state, success: false, message: '🚫 เกียร์ 2 สปีด EV สำหรับรถไฟฟ้าเท่านั้น' };
    if (veh.upgrades.evTwoSpeedGearbox) return { state, success: false, message: 'ติดตั้งเกียร์ 2 สปีด EV Taycan Spec แล้ว' };
    cost = 125000;
    updated.upgrades.evTwoSpeedGearbox = true;
    msg = '⚙️ ติดตั้งเกียร์ 2 สปีด EV (Taycan Motorsport Spec — ออกตัวพุ่งกว่าเดิม + ปลดล็อกปลาย Vmax)!';
  } else if (action.kind === 'ev_torque_vectoring') {
    if (!isEvVehicle) return { state, success: false, message: '🚫 ระบบ Quad Torque Vectoring สำหรับรถไฟฟ้า EV เท่านั้น' };
    if (veh.upgrades.evTorqueVectoring) return { state, success: false, message: 'ติดตั้งระบบ Quad Torque Vectoring แล้ว' };
    cost = 112000;
    updated.upgrades.evTorqueVectoring = true;
    msg = '🧭 เปิดระบบ Active Quad Torque Vectoring คุมแรงบิดแยก 4 ล้อ เข้าโค้งจิกถนนสุดขีด!';
  } else if (action.kind === 'ev_thermal_loop') {
    if (!isEvVehicle) return { state, success: false, message: '🚫 Cryo Chiller Loop สำหรับรถไฟฟ้า EV เท่านั้น' };
    if (veh.upgrades.evActiveThermalLoop) return { state, success: false, message: 'ติดตั้ง Sub-Zero Cryo Cell Chiller แล้ว' };
    cost = 76000;
    updated.upgrades.evActiveThermalLoop = true;
    msg = '🧊 ติดตั้งชุดหล่อเย็น Cryo Cell & Inverter Chiller (กด Overboost แช่ยาวได้ไม่ตัดกำลัง)!';
  } else if (action.kind === 'ev_sound_profile') {
    if (!isEvVehicle) return { state, success: false, message: '🚫 เสียงสังเคราะห์ EV Sound Generator สำหรับรถไฟฟ้าเท่านั้น' };
    if ((veh.upgrades.evSoundProfile ?? 'taycan_sport') === action.profile) {
      return { state, success: false, message: `ใช้งานเสียง EV โหมด ${action.labelTh} อยู่แล้ว` };
    }
    cost = action.priceThb;
    updated.upgrades.evSoundProfile = action.profile;
    msg = `🔊 เปลี่ยนโปรไฟล์เสียง EV Acoustic เป็น "${action.labelTh}" เรียบร้อย!`;
  }

  const nextIsEv = isVehicleElectricPowertrain(updated.modelId, updated.upgrades.engineSwap, updated.nameTh);
  const perfProfile = computeVehiclePerformanceProfile(stockSpecs.baseTopSpeedMs, {
    engineStage: updated.upgrades.engine,
    turboStage: updated.upgrades.turbo,
    ecuStage: updated.upgrades.ecu ?? 0,
    coolingStage: updated.upgrades.cooling ?? 0,
    clutchStage: updated.upgrades.clutch ?? 0,
    drivetrain: updated.upgrades.drivetrain ?? (nextIsEv ? 'awd' : 'rwd'),
    brakesStage: updated.upgrades.brakes ?? 0,
    weightStage: updated.upgrades.weight ?? 0,
    suspensionStage: updated.upgrades.suspension ?? 0,
    diffType: updated.upgrades.diffType ?? 'open',
    tireCompound: updated.upgrades.tireCompound ?? 'street',
    engineSwap: updated.upgrades.engineSwap ?? 'stock',
    isEv: nextIsEv,
    isBike,
    forgedInternals: updated.upgrades.forgedInternals,
    camStage: updated.upgrades.camStage,
    exhaustTune: updated.upgrades.exhaustTune,
    titaniumExhaust: updated.upgrades.titaniumExhaust,
    carbonDriveshaft: updated.upgrades.carbonDriveshaft,
    bigIntercooler: updated.upgrades.bigIntercooler,
    sequentialGearbox: updated.upgrades.sequentialGearbox,
    carbonAeroKit: updated.upgrades.carbonAeroKit,
    fuelSystemStage: updated.upgrades.fuelSystemStage,
    evSolidStateBattery: updated.upgrades.evSolidStateBattery,
    evCarbonRotor: updated.upgrades.evCarbonRotor,
    evTwoSpeedGearbox: updated.upgrades.evTwoSpeedGearbox,
    evTorqueVectoring: updated.upgrades.evTorqueVectoring,
    evActiveThermalLoop: updated.upgrades.evActiveThermalLoop,
    hasSpoiler: Boolean(
      updated.upgrades.spoiler || (updated.upgrades.spoilerStyle && updated.upgrades.spoilerStyle !== 'none')
    ),
    hasWidebodyAero: Boolean(
      updated.upgrades.widebody || updated.upgrades.frontSplitter || updated.upgrades.rearDiffuser
    ),
    dynoTune: updated.upgrades.dynoTune,
    baseHorsepower: stockSpecs.baseHorsepower,
    baseMassKg: stockSpecs.baseWeightKg,
  });
  updated.topSpeed = Number(perfProfile.ratedTopSpeedMs.toFixed(2));

  const tx = transact(state, -cost, `อู่แต่งรถ: ${msg}`);
  if (!tx.success) return tx;

  const vehicles = tx.state.vehicles.map((v) => (v.instanceId === veh.instanceId ? updated : v));
  const nextState: GameState = {
    ...tx.state,
    vehicles,
    wantedLevel: clearWanted ? 0 : tx.state.wantedLevel,
    heatLevel: clearWanted ? 0 : tx.state.heatLevel,
    stats: {
      ...tx.state.stats,
      looks: Math.min(100, tx.state.stats.looks + 2),
      reputation: Math.min(100, tx.state.stats.reputation + 2),
    },
  };
  saveGameState(nextState);
  return { state: nextState, success: true, message: msg };
}

// ==========================================
// PC STUDIO UPGRADES (10-Part Custom PC Rig)
// ==========================================
export function upgradePcPart(state: GameState, partKey: PcPartKey): SimActionResult {
  const partDef = PC_PART_CATALOG.find((p) => p.key === partKey);
  if (!partDef) return { state, success: false, message: 'ไม่พบชิ้นส่วนคอมพิวเตอร์นี้' };

  const curRig = { ...DEFAULT_PC_RIG, ...(state.pcRig ?? {}) };
  const curLv = curRig[partKey] ?? 0;
  if (curLv >= 4) {
    return { state, success: false, message: `${partDef.labelTh} อัปเกรดถึงระดับสูงสุด Lv.4 แล้ว!` };
  }
  const nextTier = partDef.tiers[curLv + 1];
  const tx = transact(state, -nextTier.priceThb, `อัปเกรดคอม: ${nextTier.nameTh}`);
  if (!tx.success) return tx;

  const nextRig = { ...curRig, [partKey]: curLv + 1 };
  const power = computePcPowerScore(nextRig);
  const nextState: GameState = {
    ...tx.state,
    pcRig: nextRig,
    stats: {
      ...tx.state.stats,
      happiness: Math.min(100, tx.state.stats.happiness + 4),
      reputation: Math.min(100, tx.state.stats.reputation + 2),
    },
  };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message: `${partDef.icon} ติดตั้ง ${nextTier.nameTh} สำเร็จ! (พลังเครื่อง & สตูดิโอ ${power}/100)`,
  };
}

// ==========================================
// LIVE INTERACTIVE STREAM / VLOG / WORKPAYOUT
// ==========================================
export type LiveActivityKind = 'stream' | 'vlog' | 'chef' | 'mechanic' | 'doctor' | 'office';

export function completeLiveActivity(
  state: GameState,
  payload: {
    kind: LiveActivityKind;
    qualityScore: number; // 0..100 from interactive session
    titleTh: string;
  }
): SimActionResult {
  if (state.stats.energy < 12) {
    return { state, success: false, message: 'พลังงานหมด! กินข้าวหรือพักผ่อนก่อนเริ่มรอบใหม่' };
  }
  const rig = { ...DEFAULT_PC_RIG, ...(state.pcRig ?? {}) };
  const pcPower = computePcPowerScore(rig);
  const qualityMult = 0.65 + (Math.max(0, Math.min(100, payload.qualityScore)) / 100) * 0.95;

  let payoutThb = 0;
  let followersGained = 0;
  let smartsDelta = 1;
  let repDelta = 2;

  if (payload.kind === 'stream' || payload.kind === 'vlog') {
    const baseAudience = Math.max(40, Math.floor(rig.followers * 0.08 + pcPower * 12));
    const sponsorBonus = rig.followers >= 50000 ? 18000 : rig.followers >= 10000 ? 6500 : 1200;
    payoutThb = Math.floor((baseAudience * 14 + sponsorBonus + pcPower * 85) * qualityMult);
    followersGained = Math.floor((120 + pcPower * 18 + Math.sqrt(Math.max(100, rig.followers)) * 6) * qualityMult);
    repDelta = 4;
  } else {
    const careerBase = state.career ? Math.floor(state.career.monthlySalaryThb / 24) : 1800;
    const roleBonus =
      payload.kind === 'doctor'
        ? 4500
        : payload.kind === 'chef'
        ? 2400
        : payload.kind === 'mechanic'
        ? 2800
        : 2100;
    payoutThb = Math.floor((careerBase + roleBonus) * qualityMult);
    smartsDelta = 2;
  }

  const tx = transact(state, payoutThb, payload.titleTh);
  if (!tx.success) return tx;

  const logEntry: AccountingRecord = {
    id: `acc_act_${state.day}_${Date.now().toString(36)}`,
    day: state.day,
    category: payload.kind === 'stream' || payload.kind === 'vlog' ? 'stream' : 'salary',
    labelTh: payload.titleTh,
    amountThb: payoutThb,
  };

  const nextRig = {
    ...rig,
    followers: rig.followers + followersGained,
    totalStreams: rig.totalStreams + (payload.kind === 'stream' ? 1 : 0),
    totalVlogs: rig.totalVlogs + (payload.kind === 'vlog' ? 1 : 0),
  };

  const nextState: GameState = {
    ...tx.state,
    pcRig: nextRig,
    accountingLog: [logEntry, ...(tx.state.accountingLog ?? [])].slice(0, 40),
    career: tx.state.career
      ? {
          ...tx.state.career,
          performance: Math.min(100, tx.state.career.performance + 5),
          shiftsCompleted: tx.state.career.shiftsCompleted + 1,
        }
      : null,
    stats: {
      ...tx.state.stats,
      energy: Math.max(5, tx.state.stats.energy - 14),
      stress: Math.min(100, tx.state.stats.stress + 6),
      smarts: Math.min(100, tx.state.stats.smarts + smartsDelta),
      reputation: Math.min(100, tx.state.stats.reputation + repDelta),
      happiness: Math.min(100, tx.state.stats.happiness + 5),
    },
  };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message:
      followersGained > 0
        ? `🎥 จบ ${payload.titleTh}! รับโดเนท & สปอนเซอร์ +฿${payoutThb.toLocaleString('th-TH')} • ผู้ติดตามใหม่ +${followersGained.toLocaleString('th-TH')} คน!`
        : `✅ ปิดจ๊อบ ${payload.titleTh}! รับค่าตอบแทน +฿${payoutThb.toLocaleString('th-TH')} (ผลงาน ${Math.round(payload.qualityScore)}%)`,
  };
}

// ==========================================
// CITY LIBRARY STUDY (Boosts Smarts & Speeds Uni Study Days)
// ==========================================
export function studyAtLibrary(state: GameState, topicId: string): SimActionResult {
  const topic = LIBRARY_STUDY_TOPICS.find((t) => t.topicId === topicId);
  if (!topic) return { state, success: false, message: 'ไม่พบหมวดหนังสือนี้ในห้องสมุด' };
  if (state.stats.energy < topic.energyCost) {
    return { state, success: false, message: 'พลังงานไม่พออ่านหนังสือ กรุณาพักผ่อนหรือกินข้าวก่อน' };
  }
  const tx = transact(state, -topic.feeThb, `ห้องสมุดเมือง: ${topic.titleTh}`);
  if (!tx.success) return tx;

  // Reading at City Library also counts as +1 study day & +0.12 GPA toward active university degree!
  const nextUni = tx.state.uniEnrollment
    ? {
        ...tx.state.uniEnrollment,
        gpa: Math.min(4.0, Number((tx.state.uniEnrollment.gpa + 0.12).toFixed(2))),
        enrolledDay:
          tx.state.uniEnrollment.enrolledDay != null
            ? Math.max(0, tx.state.uniEnrollment.enrolledDay - 1)
            : tx.state.day - 1,
      }
    : null;

  const nextState: GameState = {
    ...tx.state,
    librarySessionsDone: (tx.state.librarySessionsDone ?? 0) + 1,
    uniEnrollment: nextUni,
    stats: {
      ...tx.state.stats,
      energy: Math.max(5, tx.state.stats.energy - topic.energyCost),
      smarts: Math.min(100, tx.state.stats.smarts + topic.smartsGain),
      stress: Math.max(0, tx.state.stats.stress - 4),
    },
  };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message: nextUni
      ? `📚 อ่าน "${topic.titleTh}" สำเร็จ! Smarts +${topic.smartsGain} • เร่งเวลาเรียนมหาลัย +1 วัน (GPA ${nextUni.gpa.toFixed(2)})`
      : `📚 อ่าน "${topic.titleTh}" ที่ห้องสมุดเมืองสำเร็จ! Smarts +${topic.smartsGain}`,
  };
}

// ==========================================
// RENT SPACE & OPEN CUSTOM UPGRADEABLE SHOPS
// ==========================================
export function rentAndOpenCustomShop(
  state: GameState,
  locationId: string,
  shopTypeId: string,
  customNameTh?: string
): SimActionResult {
  const loc = RENTABLE_LOCATIONS.find((l) => l.locationId === locationId);
  const typeDef = CUSTOM_SHOP_TYPES.find((t) => t.shopTypeId === shopTypeId);
  if (!loc || !typeDef) {
    return { state, success: false, message: 'ไม่พบทำเลหรือประเภทร้านค้าที่เลือก' };
  }
  const existingShops = state.playerShops ?? [];
  if (existingShops.length >= 6) {
    return { state, success: false, message: 'คุณบริหารร้านค้าส่วนตัวครบ 6 สาขาแล้ว (สูงสุด)' };
  }
  const totalUpfront = loc.depositThb + typeDef.setupCostThb;
  const shopName = (customNameTh?.trim() || `${typeDef.labelTh} สาขา${loc.nameTh.split(' ')[0]}`).slice(0, 36);

  const tx = transact(state, -totalUpfront, `เช่าพื้นที่ & เปิดร้าน ${shopName}`);
  if (!tx.success) return tx;

  const newShop: PlayerShopOwned = {
    shopId: `shop_${state.day}_${Date.now().toString(36)}`,
    customNameTh: shopName,
    locationId: loc.locationId,
    locationNameTh: loc.nameTh,
    shopTypeId: typeDef.shopTypeId,
    shopTypeLabelTh: typeDef.labelTh,
    icon: typeDef.icon,
    dailyRentThb: loc.dailyRentThb,
    decorLevel: 1,
    equipLevel: 1,
    marketingLevel: 1,
    staffCount: 1,
    priceTier: 'balanced',
    reputation: 55,
    openedDay: state.day,
  };
  const fin = computeShopDailyFinancials(newShop);
  const logEntry: AccountingRecord = {
    id: `acc_open_${newShop.shopId}`,
    day: state.day,
    category: 'rent',
    labelTh: `🏪 มัดจำทำเล+ตกแต่งเปิดร้าน ${shopName}`,
    amountThb: -totalUpfront,
  };

  const nextState: GameState = {
    ...tx.state,
    playerShops: [newShop, ...existingShops],
    accountingLog: [logEntry, ...(tx.state.accountingLog ?? [])].slice(0, 40),
    stats: {
      ...tx.state.stats,
      reputation: Math.min(100, tx.state.stats.reputation + 8),
      happiness: Math.min(100, tx.state.stats.happiness + 10),
    },
  };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message: `${typeDef.icon} เปิดร้าน "${shopName}" ที่ ${loc.nameTh} สำเร็จ! คาดการณ์กำไรสุทธิ ~฿${fin.netProfitThb.toLocaleString('th-TH')}/วัน`,
  };
}

export function upgradePlayerShop(
  state: GameState,
  shopId: string,
  kind: 'decor' | 'equip' | 'marketing' | 'hire_staff' | 'fire_staff'
): SimActionResult {
  const shops = state.playerShops ?? [];
  const shop = shops.find((s) => s.shopId === shopId);
  if (!shop) return { state, success: false, message: 'ไม่พบร้านค้านี้' };

  let cost = 0;
  let updated = { ...shop };
  let msg = '';

  if (kind === 'decor') {
    if (shop.decorLevel >= 5) return { state, success: false, message: 'ตกแต่งร้านเต็ม Lv.5 แล้ว' };
    cost = shop.decorLevel * 65000;
    updated.decorLevel += 1;
    updated.reputation = Math.min(100, updated.reputation + 6);
    msg = `✨ อัปเกรดตกแต่งร้าน ${shop.customNameTh} เป็น Lv.${updated.decorLevel}`;
  } else if (kind === 'equip') {
    if (shop.equipLevel >= 5) return { state, success: false, message: 'อุปกรณ์และเครื่องมือเต็ม Lv.5 แล้ว' };
    cost = shop.equipLevel * 80000;
    updated.equipLevel += 1;
    msg = `⚙️ อัปเกรดอุปกรณ์/ครัว/เครื่องจักร ${shop.customNameTh} เป็น Lv.${updated.equipLevel}`;
  } else if (kind === 'marketing') {
    if (shop.marketingLevel >= 5) return { state, success: false, message: 'การตลาด & ยิงแอดเต็ม Lv.5 แล้ว' };
    cost = shop.marketingLevel * 45000;
    updated.marketingLevel += 1;
    updated.reputation = Math.min(100, updated.reputation + 5);
    msg = `📣 อัปเกรดการตลาด & ยิงแอด ${shop.customNameTh} เป็น Lv.${updated.marketingLevel}`;
  } else if (kind === 'hire_staff') {
    if (shop.staffCount >= 6) return { state, success: false, message: 'จ้างพนักงานเต็ม 6 คนแล้ว' };
    cost = 12000;
    updated.staffCount += 1;
    msg = `👥 รับสมัครพนักงานเพิ่ม (${updated.staffCount}/6 คน) บริการไวขึ้นลูกค้าเข้ารัวๆ!`;
  } else {
    if (shop.staffCount <= 0) return { state, success: false, message: 'ไม่มีพนักงานให้ลดแล้ว' };
    cost = 0;
    updated.staffCount -= 1;
    msg = `📉 ลดจำนวนพนักงานเหลือ ${updated.staffCount}/6 คน ลดต้นทุนรายวัน`;
  }

  let nextStateBase = state;
  if (cost > 0) {
    const tx = transact(state, -cost, msg);
    if (!tx.success) return tx;
    nextStateBase = tx.state;
  }

  const nextState: GameState = {
    ...nextStateBase,
    playerShops: (nextStateBase.playerShops ?? []).map((s) => (s.shopId === shopId ? updated : s)),
  };
  saveGameState(nextState);
  return { state: nextState, success: true, message: msg };
}

export function setPlayerShopPriceTier(
  state: GameState,
  shopId: string,
  priceTier: 'budget' | 'balanced' | 'luxury'
): SimActionResult {
  const shops = state.playerShops ?? [];
  if (!shops.some((s) => s.shopId === shopId)) return { state, success: false, message: 'ไม่พบร้านค้านี้' };
  const nextState: GameState = {
    ...state,
    playerShops: shops.map((s) => (s.shopId === shopId ? { ...s, priceTier } : s)),
  };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message: `🏷️ ปรับระดับราคาขายเป็น "${priceTier === 'budget' ? 'ประหยัดเน้นจำนวน' : priceTier === 'luxury' ? 'พรีเมียม Hi-End' : 'สมดุลมาตรฐาน'}" แล้ว`,
  };
}

export function closePlayerShop(state: GameState, shopId: string): SimActionResult {
  const shops = state.playerShops ?? [];
  const target = shops.find((s) => s.shopId === shopId);
  if (!target) return { state, success: false, message: 'ไม่พบร้านค้านี้' };
  const salvageRefund = Math.floor(target.dailyRentThb * 4 + (target.decorLevel + target.equipLevel) * 18000);
  const tx = transact(state, salvageRefund, `เซ้งกิจการ ${target.customNameTh}`);
  if (!tx.success) return tx;
  const nextState: GameState = {
    ...tx.state,
    playerShops: (tx.state.playerShops ?? []).filter((s) => s.shopId !== shopId),
  };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message: `🔑 เซ้งกิจการ "${target.customNameTh}" คืนเงินทุน +฿${salvageRefund.toLocaleString('th-TH')}`,
  };
}


