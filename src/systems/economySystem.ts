import { AccountingRecord, CashflowDaySummary, GameState, InstallmentLoanRecord } from '../types/game';
import { FURNITURE_CATALOG, REAL_ESTATE_CATALOG } from '../data/realEstate';
import { estimateVehicleMarketValueThb } from '../sim/exchangeCatalog';
import { ENDINGS_CATALOG, EndingDef } from '../data/endings';
import { computeShopDailyFinancials } from '../data/pcAndShops';
import { saveGameState, transact } from '../state/gameState';
import { generateDailySms } from './socialSystem';
import { processPendingConsequences, rollMorningDramaEvent } from './bitlifeDramaEngine';
import { computeAmortizedLoanTerms, getMacroSnapshotForDay } from './macroEconomy';

export function computeNetWorthThb(state: GameState, extraPortfolioThb = 0): number {
  const propValue = state.realEstates.reduce((sum, p) => {
    if (!p.owned) return sum;
    const def = REAL_ESTATE_CATALOG.find((r) => r.propertyId === p.propertyId);
    return sum + (def?.buyPriceThb ?? 0);
  }, 0);
  const vehValue = state.vehicles.reduce(
    (sum, v) => sum + Math.floor(estimateVehicleMarketValueThb(state, v.instanceId) * 0.78),
    0
  );
  const furnValue = state.furnitureOwned.reduce((sum, fid) => {
    const def = FURNITURE_CATALOG.find((f) => f.furnitureId === fid);
    return sum + Math.floor((def?.priceThb ?? 0) * 0.65);
  }, 0);
  const luxValue = (state.luxuryAssets ?? []).reduce((sum, a) => sum + a.purchasePriceThb, 0);
  const bizValue = (state.businessesOwned ?? []).reduce(
    (sum, b) => sum + Math.max(0, b.dailyRevenueThb - b.dailyUpkeepThb) * 60,
    0
  );
  const inv = state.investments;
  const invValue = inv
    ? inv.privateEquities.reduce((s, h) => s + h.investedThb, 0) +
      inv.landParcels.reduce((s, l) => s + l.currentValueThb, 0) +
      inv.rentalBuildings.reduce((s, r) => s + r.purchasePriceThb, 0)
    : 0;
  const mortgageLiabilities = (state.mortgagedAssets ?? []).reduce((s, m) => s + m.redeemCostThb, 0);
  const installmentLiabilities = (state.installmentLoans ?? []).reduce(
    (s, l) => s + Math.max(0, l.principalRemainingThb),
    0
  );

  return Math.floor(
    state.cashThb +
      (state.bank.checkingThb ?? 0) +
      state.bank.savingsThb +
      (state.casinoWalletThb ?? 0) +
      (state.exchangeWalletThb ?? 0) +
      (state.safeCashThb ?? 0) +
      propValue +
      vehValue +
      furnValue +
      luxValue +
      bizValue +
      invValue +
      Math.max(0, Math.floor(extraPortfolioThb)) -
      state.bank.loanSharkDebtThb -
      state.bank.creditDebtThb -
      mortgageLiabilities -
      installmentLiabilities
  );
}

export function depositOrWithdrawSavings(
  state: GameState,
  amountThb: number,
  mode: 'deposit' | 'withdraw'
): { state: GameState; success: boolean; message: string } {
  const safe = Math.floor(Math.abs(amountThb));
  if (!Number.isFinite(safe) || safe <= 0) {
    return { state, success: false, message: 'จำนวนเงินไม่ถูกต้อง' };
  }
  if (state.bank.accountFrozen) {
    return {
      state,
      success: false,
      message: '❄️ บัญชีธนาคารโดนศาลอายัดชั่วคราว! ชำระหนี้หรือใช้เงินสดในตู้เซฟลับก่อน',
    };
  }

  if (mode === 'deposit') {
    if (state.cashThb < safe) {
      return { state, success: false, message: 'เงินสดไม่พอฝากเข้าบัญชีออมทรัพย์' };
    }
    const next: GameState = {
      ...state,
      cashThb: state.cashThb - safe,
      bank: {
        ...state.bank,
        balanceThb: state.cashThb - safe,
        savingsThb: state.bank.savingsThb + safe,
      },
    };
    saveGameState(next);
    return { state: next, success: true, message: `🏦 ฝากออมทรัพย์ +฿${safe.toLocaleString('th-TH')} (รับดอกเบี้ยรายวัน)` };
  }

  if (state.bank.savingsThb < safe) {
    return { state, success: false, message: 'ยอดเงินออมไม่พอถอน' };
  }
  const next: GameState = {
    ...state,
    cashThb: state.cashThb + safe,
    bank: {
      ...state.bank,
      balanceThb: state.cashThb + safe,
      savingsThb: state.bank.savingsThb - safe,
    },
  };
  saveGameState(next);
  return { state: next, success: true, message: `💵 ถอนเงินออม +฿${safe.toLocaleString('th-TH')} เข้าเงินสดแล้ว` };
}

/**
 * Transfers strictly between physical Cash (cashThb) and PromptPay / Checking Bank account (bank.checkingThb).
 * Does NOT overwrite checkingThb with cashThb.
 */
export function transferCashChecking(
  state: GameState,
  amountThb: number,
  mode: 'deposit' | 'withdraw'
): { state: GameState; success: boolean; message: string } {
  const safe = Math.floor(Math.abs(amountThb));
  if (!Number.isFinite(safe) || safe <= 0) {
    return { state, success: false, message: 'จำนวนเงินไม่ถูกต้อง' };
  }
  if (state.bank.accountFrozen) {
    return {
      state,
      success: false,
      message: '❄️ บัญชีธนาคารโดนศาลอายัดชั่วคราว! ชำระหนี้ก่อนโอนเงิน',
    };
  }
  const curChecking = state.bank.checkingThb ?? 0;
  if (mode === 'deposit') {
    if (state.cashThb < safe) {
      return { state, success: false, message: 'เงินสดไม่พอโอนเข้าบัญชี PromptPay' };
    }
    const next: GameState = {
      ...state,
      cashThb: state.cashThb - safe,
      bank: {
        ...state.bank,
        balanceThb: state.cashThb - safe,
        checkingThb: curChecking + safe,
      },
    };
    saveGameState(next);
    return {
      state: next,
      success: true,
      message: `📲 โอนเข้าบัญชี PromptPay +฿${safe.toLocaleString('th-TH')} (คงเหลือในบัญชี ฿${(curChecking + safe).toLocaleString('th-TH')})`,
    };
  }
  if (curChecking < safe) {
    return { state, success: false, message: 'ยอดในบัญชี PromptPay ไม่พอถอนเป็นเงินสด' };
  }
  const next: GameState = {
    ...state,
    cashThb: state.cashThb + safe,
    bank: {
      ...state.bank,
      balanceThb: state.cashThb + safe,
      checkingThb: curChecking - safe,
    },
  };
  saveGameState(next);
  return {
    state: next,
    success: true,
    message: `💵 ถอนเงินสดจาก PromptPay +฿${safe.toLocaleString('th-TH')} (เหลือในบัญชี ฿${(curChecking - safe).toLocaleString('th-TH')})`,
  };
}

/**
 * Pays overdue rent + late fee using Cash -> Checking -> Savings and restores utilities.
 */
export function payOverdueRent(state: GameState): { state: GameState; success: boolean; message: string } {
  const overdueDays = state.bank.rentOverdueDays ?? 0;
  if (overdueDays <= 0 && !state.bank.utilitiesCut) {
    return { state, success: false, message: 'ไม่มีบิลค่าเช่าค้างชำระ' };
  }
  const propDef = REAL_ESTATE_CATALOG.find((r) => r.propertyId === state.currentPropertyId) ?? REAL_ESTATE_CATALOG[0];
  const utilities = propDef.tier === 'mansion' ? 12000 : propDef.tier === 'villa' ? 6500 : propDef.tier === 'luxury_condo' ? 3500 : 1200;
  const due = propDef.monthlyRentThb + utilities + overdueDays * 500;
  let cash = state.cashThb;
  let checking = state.bank.checkingThb ?? 0;
  let savings = state.bank.savingsThb;
  if (cash + checking + savings < due) {
    return {
      state,
      success: false,
      message: `เงินรวมไม่พอเคลียร์ค่าเช่าค้างชำระ (ต้องการ ฿${due.toLocaleString('th-TH')})`,
    };
  }
  let rem = due;
  const fromCash = Math.min(Math.max(0, cash), rem);
  cash -= fromCash;
  rem -= fromCash;
  const fromChecking = Math.min(Math.max(0, checking), rem);
  checking -= fromChecking;
  rem -= fromChecking;
  const fromSavings = Math.min(Math.max(0, savings), rem);
  savings -= fromSavings;

  const next: GameState = {
    ...state,
    cashThb: cash,
    bank: {
      ...state.bank,
      balanceThb: cash,
      checkingThb: checking,
      savingsThb: savings,
      rentOverdueDays: 0,
      utilitiesCut: false,
    },
    stats: {
      ...state.stats,
      stress: Math.max(0, state.stats.stress - 15),
    },
    lifeTimeline: [
      {
        id: `tl_rent_paid_${state.day}`,
        day: state.day,
        category: 'housing' as const,
        icon: '✅',
        titleTh: 'ชำระค่าเช่าค้างชำระเรียบร้อย',
        detailTh: `จ่าย ฿${due.toLocaleString('th-TH')} เปิดน้ำ-ไฟกลับมาปกติแล้ว`,
      },
      ...(state.lifeTimeline ?? []),
    ].slice(0, 60),
  };
  saveGameState(next);
  return {
    state: next,
    success: true,
    message: `🏠 เคลียร์ค่าเช่าค้างชำระ ฿${due.toLocaleString('th-TH')} แล้ว! เปิดน้ำ-ไฟกลับมาใช้งานปกติ`,
  };
}

export function borrowLoanShark(
  state: GameState,
  amountThb: number
): { state: GameState; success: boolean; message: string } {
  const safe = Math.floor(Math.abs(amountThb));
  if (!Number.isFinite(safe) || safe < 5000) {
    return { state, success: false, message: 'กู้นอกระบบขั้นต่ำ ฿5,000' };
  }
  const loansToday = state.bank.lastLoanDay === state.day ? state.bank.loansTakenToday ?? 0 : 0;
  if (loansToday >= 2) {
    return { state, success: false, message: 'วันนี้กู้ครบโควต้า 2 ครั้งแล้ว กรุณารอวันพรุ่งนี้หรือเคลียร์หนี้เดิมก่อน' };
  }
  const addedDebt = Math.floor(safe * 1.2); // 20% upfront vig
  const maxTotalSharkDebt = 500000;
  if (state.bank.loanSharkDebtThb + addedDebt > maxTotalSharkDebt) {
    const availPrincipal = Math.max(0, Math.floor((maxTotalSharkDebt - state.bank.loanSharkDebtThb) / 1.2));
    return {
      state,
      success: false,
      message: `แก๊งเงินกู้จำกัดเพดานหนี้รวมสูงสุด ฿${maxTotalSharkDebt.toLocaleString('th-TH')} (กู้เพิ่มได้อีกสูงสุด ฿${availPrincipal.toLocaleString('th-TH')})`,
    };
  }

  const nextDebt = state.bank.loanSharkDebtThb + addedDebt;
  const nextCreditScore = Math.max(300, (state.bank.creditScore ?? 680) - 20);
  const next: GameState = {
    ...state,
    cashThb: state.cashThb + safe,
    bank: {
      ...state.bank,
      balanceThb: state.cashThb + safe,
      loanSharkDebtThb: nextDebt,
      creditScore: nextCreditScore,
      loansTakenToday: loansToday + 1,
      lastLoanDay: state.day,
    },
    stats: {
      ...state.stats,
      stress: Math.min(100, state.stats.stress + 12),
    },
  };
  saveGameState(next);
  return {
    state: next,
    success: true,
    message: `🦈 กู้นอกระบบ +฿${safe.toLocaleString('th-TH')} (ยอดหนี้รวมดอกเบี้ย ฿${nextDebt.toLocaleString('th-TH')})`,
  };
}

export function repayLoanShark(
  state: GameState,
  amountThb: number
): { state: GameState; success: boolean; message: string } {
  if (state.bank.loanSharkDebtThb <= 0) {
    return { state, success: false, message: 'คุณไม่มีหนี้นอกระบบแล้ว' };
  }
  const payAmt = Math.min(state.bank.loanSharkDebtThb, Math.floor(Math.abs(amountThb)));
  if (payAmt <= 0 || state.cashThb < payAmt) {
    return { state, success: false, message: 'เงินสดไม่พอชำระหนี้นอกระบบ' };
  }

  const prevDebt = state.bank.loanSharkDebtThb;
  const remaining = prevDebt - payAmt;
  const partialBonus = Math.floor((payAmt / Math.max(1, prevDebt)) * 6);
  const nextCreditScore = Math.min(850, (state.bank.creditScore ?? 680) + (remaining === 0 ? 15 : partialBonus));
  const next: GameState = {
    ...state,
    cashThb: state.cashThb - payAmt,
    bank: {
      ...state.bank,
      balanceThb: state.cashThb - payAmt,
      loanSharkDebtThb: remaining,
      loanSharkDaysOverdue: remaining === 0 ? 0 : state.bank.loanSharkDaysOverdue,
      creditScore: nextCreditScore,
    },
    stats: {
      ...state.stats,
      stress: Math.max(0, state.stats.stress - 10),
    },
  };
  saveGameState(next);
  return {
    state: next,
    success: true,
    message:
      remaining === 0
        ? `✅ ปิดหนี้นอกระบบครบทุกบาทแล้ว! (-฿${payAmt.toLocaleString('th-TH')})`
        : `💸 ชำระหนี้นอกระบบ -฿${payAmt.toLocaleString('th-TH')} (คงเหลือ ฿${remaining.toLocaleString('th-TH')})`,
  };
}

export function rentOrBuyProperty(
  state: GameState,
  propertyId: string,
  mode: 'rent' | 'buy' | 'move_in'
): { state: GameState; success: boolean; message: string } {
  const def = REAL_ESTATE_CATALOG.find((p) => p.propertyId === propertyId);
  if (!def) return { state, success: false, message: 'ไม่พบอสังหาริมทรัพย์นี้' };

  const existing = state.realEstates.find((r) => r.propertyId === propertyId);
  if (mode === 'move_in') {
    if (!existing) return { state, success: false, message: 'คุณยังไม่ได้เช่าหรือซื้อที่พักนี้' };
    const next = { ...state, currentPropertyId: propertyId };
    saveGameState(next);
    return { state: next, success: true, message: `🏠 ย้ายเข้าอยู่ "${def.nameTh}" เรียบร้อย` };
  }

  if (mode === 'buy') {
    if (existing?.owned) {
      return { state, success: false, message: 'คุณเป็นเจ้าของอสังหาริมทรัพย์นี้อยู่แล้ว' };
    }
    const tx = transact(state, -def.buyPriceThb, `ซื้อขาด ${def.nameTh}`);
    if (!tx.success) return tx;

    const updatedEstates = existing
      ? tx.state.realEstates.map((r) => (r.propertyId === propertyId ? { ...r, owned: true } : r))
      : [
          ...tx.state.realEstates,
          {
            propertyId: def.propertyId,
            nameTh: def.nameTh,
            tier: def.tier,
            monthlyRentThb: def.monthlyRentThb,
            owned: true,
          },
        ];

    const next: GameState = {
      ...tx.state,
      realEstates: updatedEstates,
      currentPropertyId: def.propertyId,
      stats: {
        ...tx.state.stats,
        happiness: Math.min(100, tx.state.stats.happiness + 12),
        reputation: Math.min(100, tx.state.stats.reputation + 10),
      },
    };
    saveGameState(next);
    return { state: next, success: true, message: `🔑 ซื้อขาด "${def.nameTh}" สำเร็จ! (ไม่ต้องเสียค่าเช่าอีกต่อไป)` };
  }

  // Rent mode (1 month deposit/rent upfront)
  const tx = transact(state, -def.monthlyRentThb, `เช่าที่พัก ${def.nameTh}`);
  if (!tx.success) return tx;

  const updatedEstates = existing
    ? tx.state.realEstates
    : [
        ...tx.state.realEstates,
        {
          propertyId: def.propertyId,
          nameTh: def.nameTh,
          tier: def.tier,
          monthlyRentThb: def.monthlyRentThb,
          owned: false,
        },
      ];

  const next: GameState = {
    ...tx.state,
    realEstates: updatedEstates,
    currentPropertyId: def.propertyId,
    ledger: {
      ...tx.state.ledger,
      totalRentPaidThb: tx.state.ledger.totalRentPaidThb + def.monthlyRentThb,
    },
  };
  saveGameState(next);
  return { state: next, success: true, message: `🏡 ทำสัญญาเช่า "${def.nameTh}" (-฿${def.monthlyRentThb.toLocaleString('th-TH')}/เดือน)` };
}

export function financePropertyPurchase(
  state: GameState,
  propertyId: string,
  downPaymentPct = 0.2,
  months = 36
): { state: GameState; success: boolean; message: string } {
  const def = REAL_ESTATE_CATALOG.find((p) => p.propertyId === propertyId);
  if (!def || def.buyPriceThb <= 0) {
    return { state, success: false, message: 'อสังหาริมทรัพย์นี้ไม่รองรับการผ่อนดาวน์' };
  }
  const existingProp = state.realEstates.find((r) => r.propertyId === propertyId);
  if (existingProp?.owned) {
    return { state, success: false, message: 'คุณเป็นเจ้าของอสังหาริมทรัพย์นี้อยู่แล้ว' };
  }
  const loans = state.installmentLoans ?? [];
  if (loans.some((l) => l.assetKind === 'property' && l.assetRefId === propertyId)) {
    return { state, success: false, message: 'ทรัพย์สินนี้มีสัญญาสินเชื่อผ่อนชำระอยู่แล้ว' };
  }

  const creditScore = state.bank.creditScore ?? 680;
  if (creditScore < 520) {
    return {
      state,
      success: false,
      message: `คะแนนเครดิตต่ำเกินไป (${creditScore}) ธนาคารไม่อนุมัติสินเชื่อผ่อนบ้าน (ต้อง ≥ 520)`,
    };
  }

  const safeDownPct = Math.max(0.1, Math.min(0.8, downPaymentPct));
  const safeMonths = Math.max(6, Math.round(months));
  const downPaymentThb = Math.round(def.buyPriceThb * safeDownPct);
  const principalThb = Math.max(0, def.buyPriceThb - downPaymentThb);
  const macro = getMacroSnapshotForDay(state.day);
  const scoreAdj = creditScore < 650 ? 2.5 : creditScore >= 750 ? -0.8 : 0;
  const annualAprPct = Number(Math.max(2.5, macro.policyRatePct + macro.loanAprSpreadPct + scoreAdj).toFixed(2));
  const terms = computeAmortizedLoanTerms(principalThb, annualAprPct, safeMonths);

  const tx = transact(state, -downPaymentThb, `เงินดาวน์ผ่อนบ้าน ${def.nameTh}`);
  if (!tx.success) return tx;

  const newLoan: InstallmentLoanRecord = {
    loanId: `loan_prop_${Date.now()}_${Math.floor(Math.random() * 999)}`,
    assetKind: 'property',
    assetRefId: def.propertyId,
    assetNameTh: def.nameTh,
    principalOriginalThb: principalThb,
    principalRemainingThb: principalThb,
    annualAprPct,
    monthlyPaymentThb: terms.monthlyPaymentThb,
    monthsRemaining: safeMonths,
    missedPayments: 0,
    nextDueDay: state.day + 30,
  };

  const updatedEstates = existingProp
    ? tx.state.realEstates.map((r) => (r.propertyId === propertyId ? { ...r, owned: true } : r))
    : [
        ...tx.state.realEstates,
        {
          propertyId: def.propertyId,
          nameTh: def.nameTh,
          tier: def.tier,
          monthlyRentThb: def.monthlyRentThb,
          owned: true,
        },
      ];

  const next: GameState = {
    ...tx.state,
    realEstates: updatedEstates,
    currentPropertyId: def.propertyId,
    installmentLoans: [newLoan, ...loans],
    stats: {
      ...tx.state.stats,
      happiness: Math.min(100, tx.state.stats.happiness + 8),
      reputation: Math.min(100, tx.state.stats.reputation + 6),
    },
    lifeTimeline: [
      {
        id: `tl_loan_open_${state.day}_${def.propertyId}`,
        day: state.day,
        category: 'housing' as const,
        icon: '🏦',
        titleTh: `ทำสัญญาสินเชื่อบ้าน ${def.nameTh}`,
        detailTh: `ดาวน์ ฿${downPaymentThb.toLocaleString('th-TH')} · ผ่อน ฿${terms.monthlyPaymentThb.toLocaleString('th-TH')}/เดือน × ${safeMonths} งวด (APR ${annualAprPct}%)`,
      },
      ...(tx.state.lifeTimeline ?? []),
    ].slice(0, 60),
  };
  saveGameState(next);
  return {
    state: next,
    success: true,
    message: `🏦 อนุมัติผ่อนดาวน์ ${Math.round(safeDownPct * 100)}% "${def.nameTh}"! จ่ายดาวน์ ฿${downPaymentThb.toLocaleString('th-TH')} · งวดละ ฿${terms.monthlyPaymentThb.toLocaleString('th-TH')}/เดือน`,
  };
}

export function prepayInstallmentLoan(
  state: GameState,
  loanId: string,
  amountThb: number
): { state: GameState; success: boolean; message: string } {
  const loans = state.installmentLoans ?? [];
  const target = loans.find((l) => l.loanId === loanId);
  if (!target) {
    return { state, success: false, message: 'ไม่พบสัญญาสินเชื่อผ่อนชำระนี้' };
  }
  const requested = Math.floor(Math.abs(Number(amountThb) || 0));
  const payAmt = Math.min(target.principalRemainingThb, requested);
  if (payAmt <= 0 || state.cashThb < payAmt) {
    return { state, success: false, message: 'เงินสดไม่พอสำหรับโปะ/ปิดยอดสินเชื่อ' };
  }

  const remaining = Math.max(0, target.principalRemainingThb - payAmt);
  const closed = remaining === 0;
  const nextCreditScore = Math.min(850, (state.bank.creditScore ?? 680) + (closed ? 12 : 3));
  const nextLoans = closed
    ? loans.filter((l) => l.loanId !== loanId)
    : loans.map((l) => {
        if (l.loanId !== loanId) return l;
        const ratio = remaining / Math.max(1, l.principalRemainingThb);
        return {
          ...l,
          principalRemainingThb: remaining,
          monthsRemaining: Math.max(1, Math.ceil(l.monthsRemaining * ratio)),
          missedPayments: 0,
        };
      });

  const nextCash = state.cashThb - payAmt;
  const next: GameState = {
    ...state,
    cashThb: nextCash,
    bank: {
      ...state.bank,
      balanceThb: nextCash,
      creditScore: nextCreditScore,
    },
    installmentLoans: nextLoans,
    accountingLog: [
      {
        id: `acc_prepay_${state.day}_${loanId}`,
        day: state.day,
        category: 'loan_interest' as const,
        labelTh: closed
          ? `✅ ปิดยอดสินเชื่อ ${target.assetNameTh} ครบถ้วน`
          : `💸 โปะเงินต้นสินเชื่อ ${target.assetNameTh}`,
        amountThb: -payAmt,
      },
      ...(state.accountingLog ?? []),
    ].slice(0, 40),
  };
  saveGameState(next);
  return {
    state: next,
    success: true,
    message: closed
      ? `🎉 ปิดยอดสินเชื่อ "${target.assetNameTh}" สำเร็จ! (-฿${payAmt.toLocaleString('th-TH')} · Credit Score +12)`
      : `💸 โปะหนี้ "${target.assetNameTh}" -฿${payAmt.toLocaleString('th-TH')} (คงเหลือ ฿${remaining.toLocaleString('th-TH')})`,
  };
}

export function processDueInstallmentLoans(
  state: GameState,
  nextDay: number
): {
  cashDelta: number;
  checkingDelta: number;
  savingsDelta: number;
  creditScoreDelta: number;
  totalPaidThb: number;
  nextLoans: InstallmentLoanRecord[];
  repossessedPropertyIds: string[];
  logs: AccountingRecord[];
  timeline: Array<{ id: string; day: number; category: 'housing' | 'life'; icon: string; titleTh: string; detailTh: string }>;
} {
  let availCash = state.cashThb;
  let availChecking = state.bank.checkingThb ?? 0;
  let availSavings = state.bank.savingsThb;
  let cashDelta = 0;
  let checkingDelta = 0;
  let savingsDelta = 0;
  let creditScoreDelta = 0;
  let totalPaidThb = 0;
  const nextLoans: InstallmentLoanRecord[] = [];
  const repossessedPropertyIds: string[] = [];
  const logs: AccountingRecord[] = [];
  const timeline: Array<{ id: string; day: number; category: 'housing' | 'life'; icon: string; titleTh: string; detailTh: string }> = [];

  for (const loan of state.installmentLoans ?? []) {
    if (nextDay < loan.nextDueDay) {
      nextLoans.push(loan);
      continue;
    }

    const monthlyInterest = Math.round(loan.principalRemainingThb * (loan.annualAprPct / 100 / 12));
    const dueThb = Math.min(loan.principalRemainingThb + monthlyInterest, loan.monthlyPaymentThb);
    const totalLiquid = Math.max(0, availCash) + Math.max(0, availChecking) + Math.max(0, availSavings);

    if (totalLiquid >= dueThb) {
      let rem = dueThb;
      const fromCash = Math.min(Math.max(0, availCash), rem);
      availCash -= fromCash;
      cashDelta -= fromCash;
      rem -= fromCash;

      const fromChecking = Math.min(Math.max(0, availChecking), rem);
      availChecking -= fromChecking;
      checkingDelta -= fromChecking;
      rem -= fromChecking;

      const fromSavings = Math.min(Math.max(0, availSavings), rem);
      availSavings -= fromSavings;
      savingsDelta -= fromSavings;

      totalPaidThb += dueThb;
      const principalPaid = Math.max(1, dueThb - monthlyInterest);
      const nextRemaining = Math.max(0, loan.principalRemainingThb - principalPaid);
      creditScoreDelta += nextRemaining === 0 ? 12 : 2;
      logs.push({
        id: `acc_inst_paid_${nextDay}_${loan.loanId}`,
        day: nextDay,
        category: 'loan_interest',
        labelTh: `🏦 หักค่างวดอัตโนมัติ ${loan.assetNameTh}`,
        amountThb: -dueThb,
      });

      if (nextRemaining > 0) {
        nextLoans.push({
          ...loan,
          principalRemainingThb: nextRemaining,
          monthsRemaining: Math.max(1, loan.monthsRemaining - 1),
          missedPayments: 0,
          nextDueDay: nextDay + 30,
        });
      } else {
        timeline.push({
          id: `tl_loan_paid_off_${nextDay}_${loan.loanId}`,
          day: nextDay,
          category: 'housing',
          icon: '🔑',
          titleTh: `ผ่อนหมดครบทุกงวด! ${loan.assetNameTh}`,
          detailTh: 'เป็นเจ้าของโฉนดเต็มสิทธิ์แล้ว · Credit Score +12',
        });
      }
    } else {
      const missed = loan.missedPayments + 1;
      if (missed >= 3) {
        creditScoreDelta -= 60;
        if (loan.assetKind === 'property') {
          repossessedPropertyIds.push(loan.assetRefId);
        }
        logs.push({
          id: `acc_inst_repo_${nextDay}_${loan.loanId}`,
          day: nextDay,
          category: 'upkeep',
          labelTh: `🏚️ ผิดนัด 3 งวด: ธนาคารยึดทรัพย์ ${loan.assetNameTh}`,
          amountThb: -loan.principalRemainingThb,
        });
        timeline.push({
          id: `tl_loan_repo_${nextDay}_${loan.loanId}`,
          day: nextDay,
          category: 'housing',
          icon: '🚨',
          titleTh: `ถูกยึดทรัพย์สิน ${loan.assetNameTh}!`,
          detailTh: 'ผิดนัดค่างวดผ่อนชำระครบ 3 งวด · Credit Score -60',
        });
      } else {
        creditScoreDelta -= 25;
        timeline.push({
          id: `tl_loan_miss_${nextDay}_${loan.loanId}`,
          day: nextDay,
          category: 'housing',
          icon: '⚠️',
          titleTh: `ผิดนัดค่างวด ${loan.assetNameTh} (${missed}/3)`,
          detailTh: `ยอดค้างชำระ ฿${dueThb.toLocaleString('th-TH')} · ครบ 3 ครั้งจะถูกยึดทรัพย์`,
        });
        nextLoans.push({
          ...loan,
          missedPayments: missed,
          nextDueDay: nextDay + 15,
        });
      }
    }
  }

  return {
    cashDelta,
    checkingDelta,
    savingsDelta,
    creditScoreDelta,
    totalPaidThb,
    nextLoans,
    repossessedPropertyIds,
    logs,
    timeline,
  };
}

export function buyFurnitureItem(
  state: GameState,
  furnitureId: string
): { state: GameState; success: boolean; message: string } {
  const def = FURNITURE_CATALOG.find((f) => f.furnitureId === furnitureId);
  if (!def) return { state, success: false, message: 'ไม่พบเฟอร์นิเจอร์นี้' };
  if (state.furnitureOwned.includes(furnitureId)) {
    return { state, success: false, message: `คุณมี ${def.nameTh} จัดวางในบ้านแล้ว` };
  }

  const tx = transact(state, -def.priceThb, `ซื้อเฟอร์นิเจอร์ ${def.nameTh}`);
  if (!tx.success) return tx;

  const next: GameState = {
    ...tx.state,
    furnitureOwned: [...tx.state.furnitureOwned, furnitureId],
    stats: {
      ...tx.state.stats,
      happiness: Math.min(100, tx.state.stats.happiness + def.happinessBonus),
    },
  };
  saveGameState(next);
  return {
    state: next,
    success: true,
    message: `🛋️ จัดวาง "${def.nameTh}" ใน${def.roomTh} เรียบร้อย!`,
  };
}

/**
 * Sleep to next morning (08:00): restores energy/health/stress based on home tier + furniture,
 * accrues daily savings interest, processes monthly rent every 30 days, and advances age every 365 days.
 * Note: NEVER causes an unfair tilt death!
 */
export function sleepAndAdvanceDay(state: GameState): { state: GameState; summaryTh: string } {
  const nextDay = state.day + 1;
  const activeProp = state.realEstates.find((r) => r.propertyId === state.currentPropertyId);
  const propDef = REAL_ESTATE_CATALOG.find((r) => r.propertyId === state.currentPropertyId) ?? REAL_ESTATE_CATALOG[0];

  const furnEnergyBonus = state.furnitureOwned.reduce((acc, fid) => {
    const f = FURNITURE_CATALOG.find((x) => x.furnitureId === fid);
    return acc + (f?.energyBonus ?? 0);
  }, 0);

  // Dynamic macro-linked daily savings interest
  const macro = getMacroSnapshotForDay(nextDay);
  const dailyInterest = Math.floor(state.bank.savingsThb * (macro.savingsApyPct / 100 / 365));
  let nextSavings = state.bank.savingsThb + dailyInterest;
  let nextChecking = state.bank.checkingThb ?? 0;
  let nextCash = state.cashThb;
  let rentPaidToday = 0;
  let nextRentOverdueDays = state.bank.rentOverdueDays ?? 0;
  let nextUtilitiesCut = Boolean(state.bank.utilitiesCut);
  let nextCreditScore = state.bank.creditScore ?? 680;
  let evictedToday = false;
  const housingTimelineEntries: { id: string; day: number; category: 'housing' | 'life'; icon: string; titleTh: string; detailTh: string }[] = [];

  // Monthly rent & utility bill every 30 days + ongoing overdue escalation
  const isBillingDay = nextDay % 30 === 0;
  const utilitiesFee = propDef.tier === 'mansion' ? 12000 : propDef.tier === 'villa' ? 6500 : propDef.tier === 'luxury_condo' ? 3500 : 1200;
  const baseRentDue = activeProp?.owned ? utilitiesFee : propDef.monthlyRentThb + utilitiesFee;
  if (isBillingDay || nextRentOverdueDays > 0) {
    const lateFee = nextRentOverdueDays * 500;
    const totalRentDue = baseRentDue + lateFee;
    const totalLiquid = Math.max(0, nextCash) + Math.max(0, nextChecking) + Math.max(0, nextSavings);
    if (activeProp?.owned) {
      nextCash -= utilitiesFee;
      rentPaidToday = utilitiesFee;
      nextRentOverdueDays = 0;
      nextUtilitiesCut = false;
    } else if (totalLiquid >= totalRentDue) {
      let rem = totalRentDue;
      const fromCash = Math.min(Math.max(0, nextCash), rem);
      nextCash -= fromCash;
      rem -= fromCash;
      const fromChecking = Math.min(Math.max(0, nextChecking), rem);
      nextChecking -= fromChecking;
      rem -= fromChecking;
      const fromSavings = Math.min(Math.max(0, nextSavings), rem);
      nextSavings -= fromSavings;
      rentPaidToday = totalRentDue;
      if (nextRentOverdueDays > 0) {
        housingTimelineEntries.push({
          id: `tl_rent_auto_${nextDay}`,
          day: nextDay,
          category: 'housing',
          icon: '✅',
          titleTh: 'เคลียร์ค่าเช่าค้างชำระสำเร็จ',
          detailTh: `หักยอดค้าง ฿${totalRentDue.toLocaleString('th-TH')} เปิดน้ำ-ไฟปกติแล้ว`,
        });
      }
      nextRentOverdueDays = 0;
      nextUtilitiesCut = false;
    } else {
      nextRentOverdueDays += 1;
      if (nextRentOverdueDays === 1) {
        housingTimelineEntries.push({
          id: `tl_rent_warn_${nextDay}`,
          day: nextDay,
          category: 'housing',
          icon: '⚠️',
          titleTh: `ค้างชำระค่าเช่า ${propDef.nameTh}`,
          detailTh: `ยอดค้าง ฿${totalRentDue.toLocaleString('th-TH')} + ค่าปรับล่าช้า ฿500/วัน หากค้างต่อจะโดนตัดน้ำ-ไฟ!`,
        });
      } else if (nextRentOverdueDays === 2) {
        nextUtilitiesCut = true;
        housingTimelineEntries.push({
          id: `tl_rent_cut_${nextDay}`,
          day: nextDay,
          category: 'housing',
          icon: '⚡',
          titleTh: 'ถูกตัดน้ำ-ตัดไฟเพราะค้างค่าเช่า!',
          detailTh: 'พลังงานฟื้นตัวได้ไม่เกิน 55% จนกว่าจะเคลียร์ค่าเช่าค้างชำระ',
        });
      } else if (nextRentOverdueDays >= 3) {
        evictedToday = true;
        nextRentOverdueDays = 0;
        nextUtilitiesCut = false;
        nextCreditScore = Math.max(300, nextCreditScore - 45);
        housingTimelineEntries.push({
          id: `tl_evicted_${nextDay}`,
          day: nextDay,
          category: 'housing',
          icon: '🏚️',
          titleTh: 'ถูกไล่ออกจากที่พักเนื่องจากค้างค่าเช่า!',
          detailTh: `ย้ายกลับหอพักเริ่มต้น · Credit Score -45 (${nextCreditScore})`,
        });
      }
    }
  }

  // Daily Player Custom Shops settlement + Luxury Asset upkeep + Corporate Business revenue
  const newLogs: AccountingRecord[] = [];
  let customShopNetTotal = 0;
  for (const shop of state.playerShops ?? []) {
    const fin = computeShopDailyFinancials(shop);
    customShopNetTotal += fin.netProfitThb;
    newLogs.push({
      id: `acc_shop_${nextDay}_${shop.shopId}`,
      day: nextDay,
      category: 'shop_rev',
      labelTh: `${shop.icon} ${shop.customNameTh} (รายรับ ฿${fin.grossRevenueThb.toLocaleString('th-TH')} - ค่าเช่า/พนักงาน ฿${(fin.rentThb + fin.staffPayrollThb + fin.materialCostThb).toLocaleString('th-TH')})`,
      amountThb: fin.netProfitThb,
    });
  }
  const luxUpkeepTotal = (state.luxuryAssets ?? []).reduce((s, a) => s + a.dailyUpkeepThb, 0);
  const ownedBizNetTotal = (state.businessesOwned ?? []).reduce(
    (s, b) => s + (b.dailyRevenueThb - b.dailyUpkeepThb),
    0
  );
  if (luxUpkeepTotal > 0) {
    newLogs.push({
      id: `acc_lux_upkeep_${nextDay}`,
      day: nextDay,
      category: 'upkeep',
      labelTh: '💎 ค่าดูแลทรัพย์สินหรูรายวัน (Luxury Upkeep)',
      amountThb: -luxUpkeepTotal,
    });
  }
  if (ownedBizNetTotal !== 0) {
    newLogs.push({
      id: `acc_biz_net_${nextDay}`,
      day: nextDay,
      category: 'shop_rev',
      labelTh: '🏢 กำไรสุทธิจากธุรกิจร่วมทุนรายวัน',
      amountThb: ownedBizNetTotal,
    });
  }
  const combinedBizAndLuxNet = customShopNetTotal + ownedBizNetTotal - luxUpkeepTotal;
  if (combinedBizAndLuxNet !== 0) {
    nextCash += combinedBizAndLuxNet;
  }

  // Pull from checking then savings if monthly bills or daily upkeep pushed cash negative
  if (nextCash < 0 && nextChecking > 0) {
    const pull = Math.min(nextChecking, Math.abs(nextCash));
    nextCash += pull;
    nextChecking -= pull;
  }
  if (nextCash < 0 && nextSavings > 0) {
    const pull = Math.min(nextSavings, Math.abs(nextCash));
    nextCash += pull;
    nextSavings -= pull;
  }

  // Bank loan daily interest (~0.12%/day)
  let nextCreditDebt = state.bank.creditDebtThb;
  let bankInterestToday = 0;
  if (nextCreditDebt > 0) {
    bankInterestToday = Math.max(10, Math.floor(nextCreditDebt * 0.0012));
    nextCreditDebt += bankInterestToday;
    newLogs.push({
      id: `acc_bank_int_${nextDay}`,
      day: nextDay,
      category: 'loan_interest',
      labelTh: '🏦 ดอกเบี้ยสินเชื่อธนาคารรายวัน',
      amountThb: -bankInterestToday,
    });
  }

  // Loan Shark compounding (5% daily interest + overdue counter)
  let nextLoanDebt = state.bank.loanSharkDebtThb;
  let nextOverdue = state.bank.loanSharkDaysOverdue;
  if (nextLoanDebt > 0) {
    const sharkInterest = Math.floor(nextLoanDebt * 0.05);
    nextLoanDebt += sharkInterest;
    nextOverdue += 1;
    newLogs.push({
      id: `acc_shark_int_${nextDay}`,
      day: nextDay,
      category: 'loan_interest',
      labelTh: '🦈 ดอกเบี้ยเงินกู้นอกระบบ 5%/วัน',
      amountThb: -sharkInterest,
    });
  }

  // Mortgaged assets daily interest (+0.35%/day) & >30-day foreclosure enforcement
  let nextVehicles = state.vehicles;
  let nextActiveVehId = state.activeVehicleInstanceId;
  let nextRealEstates = state.realEstates;
  let nextCurrentPropId = state.currentPropertyId;
  if (evictedToday) {
    const fallbackDorm = REAL_ESTATE_CATALOG[0];
    if (!nextRealEstates.some((p) => p.propertyId === fallbackDorm.propertyId)) {
      nextRealEstates = [
        {
          propertyId: fallbackDorm.propertyId,
          nameTh: fallbackDorm.nameTh,
          tier: fallbackDorm.tier,
          monthlyRentThb: fallbackDorm.monthlyRentThb,
          owned: false,
        },
        ...nextRealEstates,
      ];
    }
    nextCurrentPropId = fallbackDorm.propertyId;
  }
  const foreclosedNames: string[] = [];
  const nextMortgagedAssets = (state.mortgagedAssets ?? []).flatMap((m) => {
    const nextRedeem = Math.round(m.redeemCostThb * 1.0035);
    if (nextDay - m.mortgagedDay > 30) {
      foreclosedNames.push(m.assetNameTh);
      if (m.assetKind === 'vehicle') {
        nextVehicles = nextVehicles.filter((v) => v.instanceId !== m.assetRefId);
        if (nextActiveVehId === m.assetRefId) {
          nextActiveVehId = nextVehicles[0]?.instanceId ?? null;
        }
      } else {
        const remainingProps = nextRealEstates.filter((p) => p.propertyId !== m.assetRefId);
        const fallbackDorm = REAL_ESTATE_CATALOG[0];
        nextRealEstates =
          remainingProps.length > 0
            ? remainingProps
            : [
                {
                  propertyId: fallbackDorm.propertyId,
                  nameTh: fallbackDorm.nameTh,
                  tier: fallbackDorm.tier,
                  monthlyRentThb: fallbackDorm.monthlyRentThb,
                  owned: false,
                },
              ];
        if (nextCurrentPropId === m.assetRefId) {
          nextCurrentPropId = nextRealEstates[0].propertyId;
        }
      }
      newLogs.push({
        id: `acc_foreclose_${nextDay}_${m.mortgageId}`,
        day: nextDay,
        category: 'upkeep',
        labelTh: `🏚️ หลุดจำนองเกิน 30 วัน: ถูกยึด ${m.assetNameTh}`,
        amountThb: -m.principalThb,
      });
      return [];
    }
    return [{ ...m, redeemCostThb: nextRedeem }];
  });

  if (rentPaidToday > 0) {
    newLogs.push({
      id: `acc_rent_${nextDay}`,
      day: nextDay,
      category: 'rent',
      labelTh: `🏠 บิลค่าเช่า/ค่าน้ำไฟ ${propDef.nameTh}`,
      amountThb: -rentPaidToday,
    });
  }

  // Process due installment loans (auto-debit Cash -> Checking -> Savings, 3-miss repossession)
  const instRes = processDueInstallmentLoans(
    {
      ...state,
      cashThb: nextCash,
      bank: { ...state.bank, checkingThb: nextChecking, savingsThb: nextSavings },
    },
    nextDay
  );
  nextCash += instRes.cashDelta;
  nextChecking += instRes.checkingDelta;
  nextSavings += instRes.savingsDelta;
  nextCreditScore = Math.max(300, Math.min(850, nextCreditScore + instRes.creditScoreDelta));
  if (instRes.logs.length > 0) newLogs.push(...instRes.logs);
  if (instRes.timeline.length > 0) housingTimelineEntries.push(...instRes.timeline);
  if (instRes.repossessedPropertyIds.length > 0) {
    const repoSet = new Set(instRes.repossessedPropertyIds);
    const remainingProps = nextRealEstates.filter((p) => !repoSet.has(p.propertyId));
    const fallbackDorm = REAL_ESTATE_CATALOG[0];
    nextRealEstates =
      remainingProps.length > 0
        ? remainingProps
        : [
            {
              propertyId: fallbackDorm.propertyId,
              nameTh: fallbackDorm.nameTh,
              tier: fallbackDorm.tier,
              monthlyRentThb: fallbackDorm.monthlyRentThb,
              owned: false,
            },
          ];
    if (repoSet.has(nextCurrentPropId)) {
      nextCurrentPropId = nextRealEstates[0].propertyId;
    }
  }

  // Age progression every 30 game days (+1 year for lively BitLife pacing)
  const birthday = nextDay % 30 === 0;
  const nextAge = birthday ? state.stats.ageYears + 1 : state.stats.ageYears;
  if (birthday) {
    housingTimelineEntries.push({
      id: `tl_bday_${nextDay}`,
      day: nextDay,
      category: 'life',
      icon: '🎂',
      titleTh: `สุขสันต์วันเกิดอายุ ${nextAge} ปี!`,
      detailTh: `เดินทางถึงวันที่ ${nextDay} ในกรุงเทพฯ`,
    });
  }

  const rawNextEnergy = Math.min(100, Math.max(state.stats.energy, propDef.sleepEnergyRestore + Math.min(20, furnEnergyBonus)));
  const nextEnergy = nextUtilitiesCut ? Math.min(55, rawNextEnergy) : rawNextEnergy;
  const nextHealth = Math.min(100, state.stats.health + (state.stats.hunger > 30 ? 8 : 2));
  const petCount = state.pets.length;
  const petFoodCost = petCount * 120;
  if (petFoodCost > 0) {
    nextCash -= petFoodCost;
    newLogs.push({
      id: `acc_pets_${nextDay}`,
      day: nextDay,
      category: 'upkeep',
      labelTh: `🐾 ค่าอาหาร & ดูแลสัตว์เลี้ยง (${petCount} ตัว)`,
      amountThb: -petFoodCost,
    });
  }

  let nextStress = Math.max(0, state.stats.stress - 18 - (petCount > 0 ? 2 : 0)) + (nextUtilitiesCut ? 12 : 0) + (evictedToday ? 20 : 0);
  nextStress = Math.min(100, nextStress);
  let nextHappiness = Math.min(
    100,
    state.stats.happiness + Math.ceil(propDef.sleepHappinessBonus / 3) + (petCount > 0 ? 2 : 0)
  );
  let nextSocial = Math.min(100, (state.stats.social ?? 75) + (petCount > 0 ? 4 : 0));

  let nextPartner = state.partner;
  if (nextPartner) {
    if (nextPartner.married) {
      nextPartner = { ...nextPartner, affection: Math.min(100, nextPartner.affection + 1) };
      nextSocial = Math.min(100, nextSocial + 6);
      nextHappiness = Math.min(100, nextHappiness + 1);
      nextStress = Math.max(0, nextStress - 2);
    } else {
      nextPartner = { ...nextPartner, affection: Math.max(0, nextPartner.affection - 1) };
    }
  }

  let endedReason = state.endedReason;
  let endingType = state.endingType;
  let bankrupt = state.bankrupt;

  if (nextOverdue >= 14 && nextLoanDebt > 0) {
    endedReason = 'ผิดนัดชำระหนี้นอกระบบเกิน 14 วัน ถูกยึดทรัพย์สินทั้งหมด';
    endingType = 'loan_shark_exec';
    bankrupt = true;
  } else if (nextCash < -Math.max(150000, state.bank.creditLimitThb * 2)) {
    endedReason = 'ยอดหนี้เกินวงเงินล้มละลายทางการเงิน';
    endingType = 'bankrupt';
    bankrupt = true;
  }

  const dayCashflow: CashflowDaySummary = {
    day: nextDay,
    incomeThb:
      Math.max(0, customShopNetTotal) +
      Math.max(0, ownedBizNetTotal) +
      dailyInterest,
    expenseThb:
      rentPaidToday +
      luxUpkeepTotal +
      petFoodCost +
      Math.max(0, -customShopNetTotal) +
      Math.max(0, -ownedBizNetTotal) +
      bankInterestToday,
    tradingNetThb: 0,
    gamblingNetThb: 0,
    loanPaidThb: instRes.totalPaidThb,
    taxPaidThb: 0,
  };
  const nextCashflowHistory = [...(state.cashflowHistory ?? []), dayCashflow].slice(-14);

  const draftNextState: GameState = {
    ...state,
    day: nextDay,
    hour: 8,
    minute: 0,
    cashThb: nextCash,
    vehicles: nextVehicles,
    activeVehicleInstanceId: nextActiveVehId,
    realEstates: nextRealEstates,
    currentPropertyId: nextCurrentPropId,
    mortgagedAssets: nextMortgagedAssets,
    installmentLoans: instRes.nextLoans,
    cashflowHistory: nextCashflowHistory,
    partner: nextPartner,
    bank: {
      ...state.bank,
      balanceThb: nextCash,
      checkingThb: nextChecking,
      savingsThb: nextSavings,
      creditDebtThb: nextCreditDebt,
      creditScore: nextCreditScore,
      loanSharkDebtThb: nextLoanDebt,
      loanSharkDaysOverdue: nextOverdue,
      loansTakenToday: 0,
      lastLoanDay: nextDay,
      rentOverdueDays: nextRentOverdueDays,
      utilitiesCut: nextUtilitiesCut,
    },
    career: state.career ? { ...state.career, workedToday: false } : null,
    accountingLog: [...newLogs, ...(state.accountingLog ?? [])].slice(0, 40),
    lifeTimeline: [...housingTimelineEntries, ...(state.lifeTimeline ?? [])].slice(0, 60),
    stats: {
      ...state.stats,
      energy: nextEnergy,
      health: nextHealth,
      stress: nextStress,
      happiness: nextHappiness,
      social: nextSocial,
      hunger: Math.max(15, state.stats.hunger - 14),
      tilt: Math.max(0, state.stats.tilt - 25), // Sleep calms tilt down
      ageYears: nextAge,
    },
    ledger: {
      ...state.ledger,
      totalEarnedThb:
        state.ledger.totalEarnedThb +
        Math.max(0, customShopNetTotal) +
        Math.max(0, ownedBizNetTotal) +
        dailyInterest,
      totalUpkeepPaidThb: (state.ledger.totalUpkeepPaidThb ?? 0) + luxUpkeepTotal + petFoodCost,
      totalRentPaidThb: state.ledger.totalRentPaidThb + rentPaidToday,
    },
    smsInbox: [generateDailySms(nextDay), ...state.smsInbox].slice(0, 12),
    bankrupt,
    endedReason,
    endingType,
  };

  // Fire any due delayed BitLife consequence chains
  const conseqRes = processPendingConsequences(draftNextState, nextDay);
  // Roll a fresh morning Thai BitLife drama event (if none pending and not jailed/bankrupt)
  const nextDramaEvent =
    !bankrupt && state.inPrisonDays === 0 && !conseqRes.state.pendingDramaEvent
      ? rollMorningDramaEvent(conseqRes.state)
      : conseqRes.state.pendingDramaEvent ?? null;

  const nextState: GameState = {
    ...conseqRes.state,
    pendingDramaEvent: nextDramaEvent,
    ledger: {
      ...conseqRes.state.ledger,
      peakNetWorthThb: Math.max(state.ledger.peakNetWorthThb, computeNetWorthThb(conseqRes.state)),
    },
  };
  saveGameState(nextState);

  const notes: string[] = [`🌅 เช้าวันที่ ${nextDay} พักผ่อนที่ ${propDef.nameTh} (⚡${nextEnergy}%)`];
  if (dailyInterest > 0) notes.push(`ดอกเบี้ยออมทรัพย์ (${macro.savingsApyPct}% APY) +฿${dailyInterest.toLocaleString('th-TH')}`);
  if (instRes.totalPaidThb > 0) notes.push(`🏦 หักค่างวดผ่อน -฿${instRes.totalPaidThb.toLocaleString('th-TH')}`);
  if (instRes.repossessedPropertyIds.length > 0) notes.push(`🚨 ถูกยึดทรัพย์สินที่ค้างชำระครบ 3 งวด!`);
  if (combinedBizAndLuxNet !== 0) {
    notes.push(`🏪 ธุรกิจ/ค่าดูแลสุทธิ ${combinedBizAndLuxNet >= 0 ? '+' : ''}฿${combinedBizAndLuxNet.toLocaleString('th-TH')}`);
  }
  if (petFoodCost > 0) notes.push(`🐾 อาหารสัตว์เลี้ยง -฿${petFoodCost.toLocaleString('th-TH')}`);
  if (rentPaidToday > 0) notes.push(`จ่ายบิลค่าเช่า/ค่าน้ำไฟ -฿${rentPaidToday.toLocaleString('th-TH')}`);
  if (evictedToday) notes.push(`🏚️ ถูกไล่ออกจากที่พักเนื่องจากค้างค่าเช่า! ย้ายกลับหอพักเริ่มต้น`);
  else if (nextUtilitiesCut) notes.push(`⚡ ถูกตัดน้ำ-ตัดไฟ! พลังงานจำกัด 55% รีบเคลียร์ค่าเช่า`);
  else if (nextRentOverdueDays > 0) notes.push(`⚠️ ค้างค่าเช่า ${nextRentOverdueDays}/3 วัน (+ค่าปรับ ฿500/วัน)`);
  if (foreclosedNames.length > 0) notes.push(`🏚️ ยึดทรัพย์หลุดจำนอง: ${foreclosedNames.join(', ')}`);
  if (nextLoanDebt > 0) notes.push(`⚠️ หนี้นอกระบบ ฿${nextLoanDebt.toLocaleString('th-TH')} (ค้าง ${nextOverdue}/14 วัน)`);
  for (const cn of conseqRes.notesTh) notes.push(cn);

  return { state: nextState, summaryTh: notes.join(' · ') };
}

/**
 * Evaluates a satisfying Happy/Legendary Ending when the player chooses to Retire & View Ending!
 */
export function evaluateRetirementEnding(state: GameState, extraPortfolioThb = 0): EndingDef {
  const findEnding = (id: string): EndingDef =>
    ENDINGS_CATALOG.find((e) => e.endingId === id) ?? ENDINGS_CATALOG[0];

  if (state.stats.health <= 0) return findEnding('health_collapse');
  if (state.endingType === 'loan_shark_exec') return findEnding('loan_shark_exec');
  if (state.bankrupt || state.endingType === 'bankrupt') return findEnding('bankrupt');
  if (state.inPrisonDays > 0) return findEnding('prison_sentence');
  if (state.wantedLevel >= 4 || (state.criminalRecord?.totalArrests ?? 0) >= 4) {
    return findEnding('most_wanted_legend');
  }

  const netWorth = computeNetWorthThb(state, extraPortfolioThb);
  const ownsMansion = state.realEstates.some((r) => r.owned && (r.tier === 'mansion' || r.tier === 'villa'));

  if (netWorth >= 1_000_000_000) return findEnding('billionaire');
  if (ownsMansion && netWorth >= 100_000_000) return findEnding('real_estate_mogul');
  if (state.vehicles.length >= 10) return findEnding('supercar_collector');
  if (state.watches.length >= 10) return findEnding('watch_connoisseur');
  if (
    (state.ledger.totalEarnedThb ?? 0) >= 10_000_000 &&
    (state.ledger.totalTaxPaidThb ?? 0) === 0 &&
    (state.dirtyCashThb ?? 0) >= 100_000
  ) {
    return findEnding('tax_audit');
  }
  if (state.stats.stress >= 85) return findEnding('burnout_recovery');
  if (state.career?.careerId === 'job_ceo' || state.career?.careerId === 'job_cto') {
    return findEnding('tech_unicorn');
  }
  if (
    extraPortfolioThb >= 20_000_000 ||
    (state.career?.careerId === 'job_equity_analyst' && netWorth >= 5_000_000)
  ) {
    return findEnding('wallstreet_bkk');
  }
  if (state.career?.careerId === 'job_doctor' || state.career?.careerId === 'job_plastic_surgeon') {
    return findEnding('master_surgeon');
  }
  if (state.career?.careerId === 'job_superstar' || state.career?.careerId === 'job_actor') {
    return findEnding('asia_superstar');
  }
  if (state.career?.careerId === 'job_lawyer' || state.career?.careerId === 'job_judge') {
    return findEnding('legal_titan');
  }
  if (state.career?.careerId === 'job_pilot') return findEnding('aviation_captain');
  if (
    state.career?.careerId === 'job_chef' ||
    state.career?.careerId === 'job_cafe_owner' ||
    (state.playerShops?.length ?? 0) >= 2
  ) {
    return findEnding('culinary_king');
  }
  if (
    state.career?.careerId === 'job_streamer' ||
    state.career?.careerId === 'job_pro_gamer' ||
    (state.pcRig?.followers ?? 0) >= 50000
  ) {
    return findEnding('esports_champion');
  }
  if ((state.ownedOutfits?.length ?? 0) >= 12 && state.stats.looks >= 85) {
    return findEnding('fashion_icon');
  }
  if (state.degrees.length >= 4) return findEnding('scholar_polymath');
  if (
    state.vehicles.length >= 3 &&
    (state.criminalRecord?.totalArrests ?? 0) === 0 &&
    state.stats.reputation >= 50
  ) {
    return findEnding('happy_night_racer');
  }
  if (state.partner?.married && state.stats.happiness >= 70) {
    return findEnding('happy_family_man');
  }
  if (
    (state.origin === 'poor' || state.origin === 'slum_debt' || state.origin === 'rural_migrant') &&
    netWorth >= 2_000_000
  ) {
    return findEnding('happy_self_made');
  }
  if (netWorth >= 15_000_000) return findEnding('happy_retire_wealth');
  if ((state.inventory?.filter((i) => i.category === 'food').length ?? 0) >= 3 && state.stats.happiness >= 75) {
    return findEnding('happy_foodie');
  }
  if (state.zone === 'beach' && state.stats.happiness >= 65) return findEnding('happy_beach_bum');
  if (state.bank.loanSharkDebtThb === 0 && netWorth >= 500_000) {
    return findEnding('happy_middle_class');
  }
  if (state.stats.health < 50 || (state.bank.loanSharkDebtThb > 0 && netWorth < 200_000)) {
    return findEnding('street_survivor');
  }
  return findEnding('happy_minimalist');
}
