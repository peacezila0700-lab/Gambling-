import {
  AiAppProject,
  AutoTunePresetId,
  CriminalOffense,
  CriminalRecordState,
  DebtEscalationStage,
  GameState,
  GameStats,
  InvestmentEmpireState,
  LandParcelOwned,
  PrivateEquityHolding,
  PrivateSectorId,
  RentalBuildingOwned,
  VehicleDynoTune,
} from '../types/game';
import { VEHICLE_CATALOG } from '../data/vehicles';
import { setWantedAndHeat } from './crimeSystem';

export interface AutoTunePresetSpec {
  id: AutoTunePresetId;
  nameTh: string;
  descTh: string;
  dyno: VehicleDynoTune;
}

export const AUTO_TUNE_PRESETS: readonly AutoTunePresetSpec[] = [
  {
    id: 'street',
    nameTh: 'Street Balanced (ถนนทั่วไป)',
    descTh: 'สมดุลอัตราเร่งและท็อปสปีด ขับง่ายในเมือง',
    dyno: { finalDriveRatio: 3.65, boostPsiTarget: 16, revLimitOffset: 0, aeroDownforce: 35, evRegenLevel: 60, rideHeightMm: 0, springStiffness: 55, brakeBiasPct: 56, presetId: 'street' },
  },
  {
    id: 'drift',
    nameTh: 'Drift Pro (สายดริฟต์กวาดท้าย)',
    descTh: 'เกียร์สั้นจัด บูสต์มาไว ลดแรงกดหลังเพื่อให้สไลด์ยาว',
    dyno: { finalDriveRatio: 4.35, boostPsiTarget: 22, revLimitOffset: 500, aeroDownforce: 15, evRegenLevel: 25, rideHeightMm: -25, springStiffness: 78, brakeBiasPct: 44, presetId: 'drift' },
  },
  {
    id: 'drag',
    nameTh: 'Drag Top Speed (ทางตรง 402m)',
    descTh: 'อัตราทดยาว บูสต์เต็มพิกัด ลดแรงต้านลมสูงสุด',
    dyno: { finalDriveRatio: 3.05, boostPsiTarget: 28, revLimitOffset: 700, aeroDownforce: 12, evRegenLevel: 15, rideHeightMm: -15, springStiffness: 68, brakeBiasPct: 62, presetId: 'drag' },
  },
  {
    id: 'track',
    nameTh: 'Track / Touge (ขึ้นเขาเกาะถนน)',
    descTh: 'แรงกดแอโร่สูง ช่วงล่างแน่น เบรกสมดุลเข้าโค้งคม',
    dyno: { finalDriveRatio: 4.05, boostPsiTarget: 20, revLimitOffset: 400, aeroDownforce: 82, evRegenLevel: 70, rideHeightMm: -20, springStiffness: 84, brakeBiasPct: 58, presetId: 'track' },
  },
  {
    id: 'offroad',
    nameTh: 'Off-Road / Beach (ยกสูงลุยทราย)',
    descTh: 'ยกสูง +40mm โช้คนุ่มซับแรงกระแทก ลุยหาดและทางลูกรัง',
    dyno: { finalDriveRatio: 4.15, boostPsiTarget: 18, revLimitOffset: 200, aeroDownforce: 25, evRegenLevel: 50, rideHeightMm: 40, springStiffness: 35, brakeBiasPct: 52, presetId: 'offroad' },
  },
];

export function getAutoTunePreset(id: AutoTunePresetId): AutoTunePresetSpec {
  return AUTO_TUNE_PRESETS.find((p) => p.id === id) ?? AUTO_TUNE_PRESETS[0];
}

// ============================================================================
// INVESTMENT EMPIRE CATALOGS (SMEs, Private Equity, Land Speculation, Rentals)
// ============================================================================

export interface PrivateCompanyDef {
  id: string;
  sector: PrivateSectorId;
  nameTh: string;
  valuationThb: number;
  dailyDividendRate: number; // e.g. 0.0145 = 1.45%/day
  riskLevel: 'low' | 'medium' | 'high';
  descTh: string;
}

export const PRIVATE_COMPANIES: readonly PrivateCompanyDef[] = [
  { id: 'co_ev_auto', sector: 'automotive', nameTh: 'Siam EV Mobility Factory', valuationThb: 4500000, dailyDividendRate: 0.0024, riskLevel: 'medium', descTh: 'โรงงานประกอบรถ EV และแบตเตอรี่ในไทย (~7%/เดือน มีผันผวนตามรอบ)' },
  { id: 'co_sky_build', sector: 'construction', nameTh: 'Mahanakhon Mega Construction', valuationThb: 6000000, dailyDividendRate: 0.0022, riskLevel: 'medium', descTh: 'รับเหมาก่อสร้างรถไฟฟ้าและตึกระฟ้า' },
  { id: 'co_solar_grid', sector: 'energy', nameTh: 'Andaman Clean Energy Grid', valuationThb: 8200000, dailyDividendRate: 0.0019, riskLevel: 'low', descTh: 'โรงไฟฟ้าพลังงานสะอาด ปันผลสม่ำเสมอความเสี่ยงต่ำ' },
  { id: 'co_deep_ai', sector: 'ai_tech', nameTh: 'Krungthep DeepAI Labs', valuationThb: 5200000, dailyDividendRate: 0.0034, riskLevel: 'high', descTh: 'สตาร์ทอัพ AI & หุ่นยนต์ ผลตอบแทนสูงแต่มีวันขาดทุน' },
  { id: 'co_bkk_retail', sector: 'retail_sme', nameTh: 'BKK 24H Café & Franchise SME', valuationThb: 1200000, dailyDividendRate: 0.0028, riskLevel: 'low', descTh: 'แฟรนไชส์ร้านกาแฟ/อาหารจานด่วน ทุนเริ่มต้นสมเหตุสมผล' },
];

export interface LandParcelDef {
  id: string;
  nameTh: string;
  districtTh: string;
  priceThb: number;
  dailyAppreciationRate: number; // e.g. 0.0022
  zonedFor: LandParcelOwned['zonedFor'];
  descTh: string;
}

export const LAND_PARCELS: readonly LandParcelDef[] = [
  { id: 'land_eec', nameTh: 'ที่ดินอุตสาหกรรม EEC ระยอง (2 ไร่)', districtTh: 'EEC Industrial', priceThb: 680000, dailyAppreciationRate: 0.0018, zonedFor: 'industrial', descTh: 'ติดนิคมอุตสาหกรรม EV โตช้าแต่มั่นคง' },
  { id: 'land_touge', nameTh: 'ที่ดินเนินเขา West Touge View (1 ไร่)', districtTh: 'West Mountain', priceThb: 920000, dailyAppreciationRate: 0.0022, zonedFor: 'residential', descTh: 'วิวเมืองและทะเล เหมาะสร้างวิลล่า' },
  { id: 'land_pattaya', nameTh: 'ที่ดินติดหาด Miami-Pattaya (1.5 ไร่)', districtTh: 'Beachfront East', priceThb: 2450000, dailyAppreciationRate: 0.0028, zonedFor: 'beachfront', descTh: 'แปลงหายากติดชายหาด ราคาขยับตามดีมานด์ท่องเที่ยว' },
  { id: 'land_thonglor', nameTh: 'ที่ดินหัวมุมทองหล่อ-สุขุมวิท (200 ตร.ว.)', districtTh: 'Thonglor CBD', priceThb: 5800000, dailyAppreciationRate: 0.0032, zonedFor: 'commercial', descTh: 'ทำเลทอง CBD ใจกลางกรุงเทพ' },
];

export interface RentalBuildingDef {
  id: string;
  nameTh: string;
  units: number;
  priceThb: number;
  monthlyRentPerUnitThb: number;
  descTh: string;
}

export const RENTAL_BUILDINGS: readonly RentalBuildingDef[] = [
  { id: 'rent_dorm', nameTh: 'หอพักนักศึกษาใกล้ ม.สยาม', units: 12, priceThb: 1800000, monthlyRentPerUnitThb: 4800, descTh: '12 ห้อง ผู้เช่าสม่ำเสมอ หักค่าดูแลส่วนกลาง 20%' },
  { id: 'rent_apt', nameTh: 'อพาร์ตเมนต์ 5 ชั้น รัชดา', units: 24, priceThb: 4800000, monthlyRentPerUnitThb: 7500, descTh: '24 ห้อง รายได้ค่าเช่ามั่นคง ต้องคอยบำรุงรักษา' },
  { id: 'rent_condo_block', nameTh: 'ฟลอร์คอนโดหรูปล่อยเช่าต่างชาติ', units: 12, priceThb: 12500000, monthlyRentPerUnitThb: 28000, descTh: '12 ยูนิตพรีเมียม ค่าเช่าระดับผู้บริหาร' },
  { id: 'rent_cbd_tower', nameTh: 'อาคารสำนักงาน Smart Office CBD', units: 16, priceThb: 32000000, monthlyRentPerUnitThb: 65000, descTh: '16 ฟลอร์ ให้บริษัทเทคและธนาคารเช่าระยะยาว' },
];

export function createInitialInvestmentEmpire(): InvestmentEmpireState {
  return {
    privateEquities: [],
    landParcels: [],
    rentalBuildings: [],
    aiAppProjects: [],
  };
}

export function createInitialCriminalRecord(): CriminalRecordState {
  return {
    offenses: [],
    totalArrests: 0,
    paroleDaysLeft: 0,
    prisonGoodBehavior: 50,
    inmateCashThb: 0,
    pendingBailThb: 0,
  };
}

export function hasActiveCriminalRecord(record?: CriminalRecordState): boolean {
  if (!record) return false;
  return record.offenses.some((o) => !o.expunged);
}

// ============================================================================
// 1. GRADUATED DEBT & REPOSSESSION LADDER (NO INSTANT DEATH WHEN BROKE!)
// ============================================================================

export interface DebtEscalationResult {
  nextState: GameState;
  stage: DebtEscalationStage;
  headlineTh: string | null;
  detailTh: string | null;
}

function reduceCombinedDebt(
  bank: GameState['bank'],
  cutThb: number
): Pick<GameState['bank'], 'creditDebtThb' | 'loanSharkDebtThb'> {
  let rem = Math.max(0, Math.round(cutThb));
  const sharkCut = Math.min(bank.loanSharkDebtThb, rem);
  rem -= sharkCut;
  const creditCut = Math.min(bank.creditDebtThb, rem);
  return {
    loanSharkDebtThb: Math.max(0, bank.loanSharkDebtThb - sharkCut),
    creditDebtThb: Math.max(0, bank.creditDebtThb - creditCut),
  };
}

/**
 * Evaluates player liquidity vs debt on day rollover.
 * Progresses cleanly through Stages 0 -> 5 instead of killing the player when cash runs out:
 * 0 = Healthy, 1 = Delinquent Warning, 2 = Vehicle Repo, 3 = Home Eviction,
 * 4 = Account Freeze & Enforcers, 5 = Court Bankruptcy Discharge (fresh start!).
 */
export function advanceDebtEscalation(state: GameState): DebtEscalationResult {
  const totalDebt = Math.max(0, state.bank.creditDebtThb) + Math.max(0, state.bank.loanSharkDebtThb);
  const liquidAssets = state.cashThb + Math.max(0, state.bank.savingsThb);

  if (totalDebt <= 0 || liquidAssets >= totalDebt * 0.12) {
    const recoveredBank = state.bank.accountFrozen
      ? { ...state.bank, accountFrozen: false }
      : state.bank;
    return {
      nextState: {
        ...state,
        bank: recoveredBank,
        debtStage: 0,
        debtNoticeTh: null,
        bankrupt: false,
      },
      stage: 0,
      headlineTh: null,
      detailTh: null,
    };
  }

  const prevStage: DebtEscalationStage = state.debtStage ?? 0;
  const nextStage = Math.min(5, prevStage + 1) as DebtEscalationStage;
  let nextState: GameState = { ...state, debtStage: nextStage, bankrupt: false };

  if (nextStage === 1) {
    const nextScore = Math.max(300, (state.bank.creditScore ?? 680) - 35);
    const notice = '⚠️ ใบแจ้งหนี้ค้างชำระ (ขั้นที่ 1/5): เครดิตบูโรลดลง กรุณาชำระหนี้ก่อนถูกยึดทรัพย์';
    nextState = {
      ...nextState,
      bank: { ...state.bank, creditScore: nextScore },
      debtNoticeTh: notice,
    };
    return { nextState, stage: 1, headlineTh: 'ใบเตือนค้างชำระหนี้ (ขั้นที่ 1)', detailTh: notice };
  }

  if (nextStage === 2) {
    let repoNote = 'เจ้าหนี้ยึดทรัพย์สินมีค่าบางส่วนเพื่อตัดยอดหนี้';
    let vehicles = [...state.vehicles];
    let activeVehicleInstanceId = state.activeVehicleInstanceId;
    let debtCut = 0;

    if (vehicles.length > 1) {
      const target = vehicles[vehicles.length - 1];
      const catDef = VEHICLE_CATALOG.find((c) => c.modelId === target.modelId);
      const estPrice = catDef?.priceThb ?? 180000;
      vehicles = vehicles.filter((v) => v.instanceId !== target.instanceId);
      if (activeVehicleInstanceId === target.instanceId) {
        activeVehicleInstanceId = vehicles[0]?.instanceId ?? null;
      }
      debtCut = Math.min(totalDebt, Math.round(estPrice * 0.65));
      repoNote = `ไฟแนนซ์ยึดรถ ${target.nameTh} ขายทอดตลาด ตัดหนี้ได้ ฿${debtCut.toLocaleString('en-US')}`;
    } else {
      debtCut = Math.min(totalDebt, 35000);
    }

    const debtNext = reduceCombinedDebt(state.bank, debtCut);
    const notice = `🚨 ขั้นที่ 2/5 ถูกยึดรถ: ${repoNote}`;
    nextState = {
      ...nextState,
      vehicles,
      activeVehicleInstanceId,
      bank: {
        ...state.bank,
        ...debtNext,
        creditScore: Math.max(300, (state.bank.creditScore ?? 680) - 45),
      },
      debtNoticeTh: notice,
    };
    return { nextState, stage: 2, headlineTh: 'ไฟแนนซ์บุกยึดรถ! (ขั้นที่ 2)', detailTh: notice };
  }

  if (nextStage === 3) {
    const activeProp = state.realEstates.find((p) => p.propertyId === state.currentPropertyId);
    const isHigherThanDorm = activeProp && activeProp.tier !== 'dorm';
    const dormProp = state.realEstates.find((p) => p.tier === 'dorm') ?? state.realEstates[0];
    const equityCut = isHigherThanDorm ? Math.min(totalDebt, 250000) : 0;
    const debtNext = reduceCombinedDebt(state.bank, equityCut);
    const notice = isHigherThanDorm
      ? `🏚️ ขั้นที่ 3/5 ถูกยึดบ้าน/คอนโด! ย้ายกลับห้องเช่าเล็กชั่วคราว (หักหนี้ ฿${equityCut.toLocaleString('en-US')})`
      : '🏚️ ขั้นที่ 3/5 เจ้าหนี้ยื่นโนติสฟ้องขับไล่ และเพิ่มแรงกดดันทวงหนี้';

    nextState = {
      ...nextState,
      currentPropertyId: isHigherThanDorm && dormProp ? dormProp.propertyId : state.currentPropertyId,
      bank: {
        ...state.bank,
        ...debtNext,
        creditScore: Math.max(300, (state.bank.creditScore ?? 680) - 50),
      },
      stats: { ...state.stats, stress: Math.min(100, state.stats.stress + 18) },
      debtNoticeTh: notice,
    };
    return { nextState, stage: 3, headlineTh: 'หมายศาลยึดบ้าน/ขับไล่! (ขั้นที่ 3)', detailTh: notice };
  }

  if (nextStage === 4) {
    // Freeze clean bank account (hidden safeCashThb remains untouchable!)
    const notice = '❄️ ขั้นที่ 4/5 ศาลสั่งอายัดบัญชีธนาคาร! (เงินในตู้เซฟลับยังปลอดภัย) และแก๊งทวงหนี้เริ่มออกตามตัว';
    nextState = {
      ...nextState,
      bank: {
        ...state.bank,
        accountFrozen: true,
        creditScore: Math.max(300, (state.bank.creditScore ?? 680) - 55),
      },
      stats: { ...state.stats, stress: Math.min(100, state.stats.stress + 20) },
      debtNoticeTh: notice,
    };
    return { nextState, stage: 4, headlineTh: 'บัญชีธนาคารโดนอายัด! (ขั้นที่ 4)', detailTh: notice };
  }

  // Stage 5: Court Bankruptcy Protection & Fresh Start (NEVER kills the player!)
  // Court seizes unhidden digital wallets, trading positions, mortgages & registered investments; physical hidden safeCashThb stays untouched!
  const curInvestments = state.investments ?? createInitialInvestmentEmpire();
  const notice =
    '⚖️ ขั้นที่ 5/5 ศาลพิพากษาล้มละลาย: ยึดทรัพย์สินดิจิทัล/การลงทุนเพื่อชำระเจ้าหนี้ ปลดหนี้คงค้าง + รับเงินยังชีพ ฿3,500 เริ่มต้นใหม่ (ตู้เซฟลับยังปลอดภัย)';
  nextState = {
    ...nextState,
    cashThb: Math.max(state.cashThb, 3500),
    casinoWalletThb: 0,
    exchangeWalletThb: 0,
    exchangePositions: [],
    mortgagedAssets: [],
    investments: {
      ...curInvestments,
      privateEquities: [],
      landParcels: [],
      rentalBuildings: [],
    },
    debtStage: 0,
    bankrupt: false,
    bank: {
      ...state.bank,
      balanceThb: Math.max(state.cashThb, 3500),
      savingsThb: 0,
      creditDebtThb: 0,
      loanSharkDebtThb: 0,
      loanSharkDaysOverdue: 0,
      accountFrozen: false,
      creditScore: 350,
    },
    debtNoticeTh: notice,
  };
  return { nextState, stage: 5, headlineTh: 'ศาลพิพากษาล้มละลาย — ปลดหนี้เริ่มชีวิตใหม่!', detailTh: notice };
}

// ============================================================================
// 2. POLICE ARREST, COURT BAIL/BRIBE, PRISON LOOP & CRIMINAL RECORD
// ============================================================================

export function arrestPlayer(
  state: GameState,
  chargeTh: string,
  severity: 1 | 2 | 3 | 4 | 5
): GameState {
  const rec = state.criminalRecord ?? createInitialCriminalRecord();
  const fineThb = severity * 14000;
  const pendingBailThb = severity * 48000;
  const prisonDays = Math.max(2, severity * 2);
  const offense: CriminalOffense = {
    id: `off_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    day: state.day,
    chargeTh,
    severity,
    fineThb,
    prisonDays,
    expunged: false,
  };

  // Confiscate dirty cash on arrest; hidden safeCashThb stays untouched!
  return {
    ...state,
    wantedLevel: 0,
    heatLevel: 0,
    dirtyCashThb: 0,
    inPrisonDays: prisonDays,
    criminalRecord: {
      ...rec,
      offenses: [offense, ...rec.offenses].slice(0, 30),
      totalArrests: rec.totalArrests + 1,
      pendingBailThb,
    },
  };
}

export function payBailOrBribe(
  state: GameState,
  mode: 'bail' | 'lawyer' | 'bribe',
  rng: () => number = Math.random
): { ok: boolean; nextState: GameState; messageTh: string } {
  const rec = state.criminalRecord ?? createInitialCriminalRecord();
  if (state.inPrisonDays <= 0) return { ok: false, nextState: state, messageTh: 'คุณไม่ได้อยู่ในเรือนจำ' };

  const latestSeverity = rec.offenses[0]?.severity ?? 1;
  if (mode === 'bail' && latestSeverity >= 4 && rec.prisonGoodBehavior < 60) {
    return {
      ok: false,
      nextState: state,
      messageTh: `คดีร้ายแรง (ระดับ ${latestSeverity}) ห้ามประกันตัวทันที — ต้องทำความประพฤติในคุกถึง 60/100 ก่อน (ตอนนี้ ${rec.prisonGoodBehavior})`,
    };
  }

  const baseBail = Math.max(36000, rec.pendingBailThb || state.inPrisonDays * 28000);
  const cost =
    mode === 'bail'
      ? baseBail
      : mode === 'lawyer'
      ? Math.round(baseBail * 1.65)
      : Math.round(baseBail * 0.75);

  if (state.cashThb < cost) {
    return { ok: false, nextState: state, messageTh: `เงินสดไม่พอ (ต้องใช้ ฿${cost.toLocaleString('en-US')})` };
  }

  // Bribe risk scales with prior arrest count instead of cash parity
  if (mode === 'bribe') {
    const failChance = Math.min(0.65, 0.25 + rec.totalArrests * 0.06);
    if (rng() < failChance) {
      return {
        ok: false,
        nextState: {
          ...state,
          cashThb: state.cashThb - cost,
          bank: { ...state.bank, balanceThb: state.cashThb - cost },
          inPrisonDays: state.inPrisonDays + 1,
        },
        messageTh: 'ผู้คุมปฏิเสธสินบน! โดนริบเงินและเพิ่มโทษ +1 วัน',
      };
    }
  }

  const updatedOffenses =
    mode === 'lawyer' && rec.offenses.length > 0
      ? rec.offenses.map((o, idx) => (idx === 0 ? { ...o, expunged: true } : o))
      : rec.offenses;

  const nextCash = state.cashThb - cost;
  return {
    ok: true,
    nextState: {
      ...state,
      cashThb: nextCash,
      bank: { ...state.bank, balanceThb: nextCash },
      inPrisonDays: 0,
      criminalRecord: {
        ...rec,
        offenses: updatedOffenses,
        pendingBailThb: 0,
        paroleDaysLeft: mode === 'bail' ? 3 : 0,
      },
    },
    messageTh:
      mode === 'lawyer'
        ? 'ทนายความระดับท็อปสู้คดีชนะ! ออกจากคุกพร้อมลบประวัติคดีล่าสุด'
        : mode === 'bribe'
        ? 'ยัดเงินใต้โต๊ะสำเร็จ! คุณถูกปล่อยตัวลับๆ ทันที'
        : 'วางเงินประกันตัวเรียบร้อย คุณได้รับอิสรภาพแล้ว (คุมประพฤติ 3 วัน)',
  };
}

export function stepPrisonDay(
  state: GameState,
  activity: 'work' | 'gym' | 'library' | 'rest'
): { nextState: GameState; released: boolean; messageTh: string } {
  const rec = state.criminalRecord ?? createInitialCriminalRecord();
  const nextDays = Math.max(0, state.inPrisonDays - 1);
  const released = nextDays <= 0;

  let cashBonus = 0;
  let fitnessDelta = 0;
  let smartsDelta = 0;
  let energyDelta = 15;
  let goodDelta = 2;
  let note = 'พักผ่อนในเรือนจำ 1 วัน';

  if (activity === 'work') {
    cashBonus = 950;
    energyDelta = -10;
    goodDelta = 6;
    note = 'ทำงานโรงซักรีดเรือนจำ ได้เบี้ยเลี้ยง +฿950';
  } else if (activity === 'gym') {
    fitnessDelta = 8;
    energyDelta = -12;
    note = 'เล่นเวทในลานนักโทษ ความฟิต +8';
  } else if (activity === 'library') {
    smartsDelta = 6;
    energyDelta = -5;
    goodDelta = 4;
    note = 'อ่านหนังสือกฎหมายและการลงทุน ความฉลาด +6';
  }

  const nextCash = state.cashThb + cashBonus;
  const nextCreditDebt =
    state.bank.creditDebtThb > 0
      ? state.bank.creditDebtThb + Math.max(10, Math.floor(state.bank.creditDebtThb * 0.0012))
      : 0;
  const nextLoanDebt =
    state.bank.loanSharkDebtThb > 0
      ? state.bank.loanSharkDebtThb + Math.floor(state.bank.loanSharkDebtThb * 0.05)
      : 0;
  const nextOverdue =
    state.bank.loanSharkDebtThb > 0 ? state.bank.loanSharkDaysOverdue + 1 : state.bank.loanSharkDaysOverdue;
  const nextMortgages = (state.mortgagedAssets ?? []).map((m) => ({
    ...m,
    redeemCostThb: Math.round(m.redeemCostThb * 1.0035),
  }));

  const nextState: GameState = {
    ...state,
    day: state.day + 1,
    cashThb: nextCash,
    mortgagedAssets: state.mortgagedAssets ? nextMortgages : undefined,
    bank: {
      ...state.bank,
      balanceThb: nextCash,
      creditDebtThb: nextCreditDebt,
      loanSharkDebtThb: nextLoanDebt,
      loanSharkDaysOverdue: nextOverdue,
    },
    inPrisonDays: nextDays,
    stats: {
      ...state.stats,
      energy: Math.max(20, Math.min(100, state.stats.energy + energyDelta)),
      fitness: Math.min(100, (state.stats.fitness ?? 50) + fitnessDelta),
      smarts: Math.min(100, state.stats.smarts + smartsDelta),
      stress: Math.max(0, state.stats.stress - (activity === 'rest' ? 12 : 4)),
    },
    criminalRecord: {
      ...rec,
      prisonGoodBehavior: Math.min(100, rec.prisonGoodBehavior + goodDelta),
      inmateCashThb: rec.inmateCashThb + cashBonus,
      pendingBailThb: released ? 0 : Math.max(5000, Math.round(rec.pendingBailThb * 0.85)),
    },
  };

  return {
    nextState,
    released,
    messageTh: released ? `${note} — พ้นโทษได้รับอิสรภาพแล้ว!` : `${note} (เหลือโทษอีก ${nextDays} วัน)`,
  };
}

export function expungeCriminalRecord(
  state: GameState
): { ok: boolean; nextState: GameState; costThb: number; messageTh: string } {
  const rec = state.criminalRecord ?? createInitialCriminalRecord();
  const activeCount = rec.offenses.filter((o) => !o.expunged).length;
  if (activeCount === 0) {
    return { ok: false, nextState: state, costThb: 0, messageTh: 'ประวัติอาชญากรรมของคุณสะอาดอยู่แล้ว' };
  }
  const costThb = activeCount * 65000;
  if (state.cashThb < costThb) {
    return {
      ok: false,
      nextState: state,
      costThb,
      messageTh: `ค่าดำเนินการล้างประวัติ ฿${costThb.toLocaleString('en-US')} (เงินสดไม่พอ)`,
    };
  }
  const nextCash = state.cashThb - costThb;
  return {
    ok: true,
    costThb,
    nextState: {
      ...state,
      cashThb: nextCash,
      bank: { ...state.bank, balanceThb: nextCash },
      criminalRecord: {
        ...rec,
        offenses: rec.offenses.map((o) => ({ ...o, expunged: true })),
      },
    },
    messageTh: 'ดำเนินการล้างประวัติอาชญากรรมเรียบร้อย! กลับมากู้ธนาคารและสมัครงาน CEO ได้ตามปกติ',
  };
}

// ============================================================================
// 3. INVESTMENT EMPIRE: PRIVATE EQUITY, LAND SPECULATION, RENTALS & AI/APP DEV
// ============================================================================

export function investPrivateCompany(
  state: GameState,
  companyId: string,
  amountThb: number
): { ok: boolean; nextState: GameState; messageTh: string } {
  const def = PRIVATE_COMPANIES.find((c) => c.id === companyId);
  if (!def || amountThb < 25000) {
    return { ok: false, nextState: state, messageTh: 'ลงทุนขั้นต่ำ ฿25,000' };
  }
  if (state.cashThb < amountThb) {
    return { ok: false, nextState: state, messageTh: 'เงินสดไม่เพียงพอสำหรับการลงทุน' };
  }
  const emp = state.investments ?? createInitialInvestmentEmpire();
  const existing = emp.privateEquities.find((h) => h.companyId === companyId);
  const equityDeltaPct = Number(((amountThb / def.valuationThb) * 100).toFixed(2));
  let nextEquity: PrivateEquityHolding[];
  if (existing) {
    nextEquity = emp.privateEquities.map((h) =>
      h.companyId === companyId
        ? {
            ...h,
            investedThb: h.investedThb + amountThb,
            equityPct: Math.min(100, Number((h.equityPct + equityDeltaPct).toFixed(2))),
          }
        : h
    );
  } else {
    nextEquity = [
      ...emp.privateEquities,
      {
        companyId: def.id,
        sector: def.sector,
        nameTh: def.nameTh,
        investedThb: amountThb,
        equityPct: Math.min(100, equityDeltaPct),
        dailyDividendRate: def.dailyDividendRate,
        riskLevel: def.riskLevel,
        boughtDay: state.day,
      },
    ];
  }

  const nextCash = state.cashThb - amountThb;
  return {
    ok: true,
    nextState: {
      ...state,
      cashThb: nextCash,
      bank: { ...state.bank, balanceThb: nextCash },
      investments: { ...emp, privateEquities: nextEquity },
    },
    messageTh: `เข้าถือหุ้น ${def.nameTh} มูลค่า ฿${amountThb.toLocaleString('en-US')} (+${equityDeltaPct}%)`,
  };
}

export function buyLandParcel(
  state: GameState,
  parcelDefId: string
): { ok: boolean; nextState: GameState; messageTh: string } {
  const def = LAND_PARCELS.find((l) => l.id === parcelDefId);
  if (!def) return { ok: false, nextState: state, messageTh: 'ไม่พบแปลงที่ดิน' };
  if (state.cashThb < def.priceThb) {
    return { ok: false, nextState: state, messageTh: `เงินสดไม่พอ (ราคา ฿${def.priceThb.toLocaleString('en-US')})` };
  }
  const emp = state.investments ?? createInitialInvestmentEmpire();
  const parcel: LandParcelOwned = {
    parcelId: `${def.id}_${Date.now()}`,
    nameTh: def.nameTh,
    districtTh: def.districtTh,
    purchasePriceThb: def.priceThb,
    currentValueThb: def.priceThb,
    boughtDay: state.day,
    zonedFor: def.zonedFor,
  };
  const nextCash = state.cashThb - def.priceThb;
  return {
    ok: true,
    nextState: {
      ...state,
      cashThb: nextCash,
      bank: { ...state.bank, balanceThb: nextCash },
      investments: { ...emp, landParcels: [...emp.landParcels, parcel] },
    },
    messageTh: `ซื้อโฉนดที่ดิน ${def.nameTh} สำเร็จ! เก็งกำไรโตเฉลี่ย +${(def.dailyAppreciationRate * 100).toFixed(2)}%/วัน`,
  };
}

export function sellLandParcel(
  state: GameState,
  parcelId: string
): { ok: boolean; nextState: GameState; profitThb: number; messageTh: string } {
  const emp = state.investments ?? createInitialInvestmentEmpire();
  const parcel = emp.landParcels.find((p) => p.parcelId === parcelId);
  if (!parcel) return { ok: false, nextState: state, profitThb: 0, messageTh: 'ไม่พบโฉนดที่ดิน' };
  const profitThb = parcel.currentValueThb - parcel.purchasePriceThb;
  const nextCash = state.cashThb + parcel.currentValueThb;
  return {
    ok: true,
    profitThb,
    nextState: {
      ...state,
      cashThb: nextCash,
      bank: { ...state.bank, balanceThb: nextCash },
      investments: {
        ...emp,
        landParcels: emp.landParcels.filter((p) => p.parcelId !== parcelId),
      },
    },
    messageTh: `ขายที่ดิน ${parcel.nameTh} รับเงิน ฿${parcel.currentValueThb.toLocaleString('en-US')} (${profitThb >= 0 ? '+' : ''}฿${profitThb.toLocaleString('en-US')})`,
  };
}

export function buyRentalBuilding(
  state: GameState,
  buildingDefId: string
): { ok: boolean; nextState: GameState; messageTh: string } {
  const def = RENTAL_BUILDINGS.find((b) => b.id === buildingDefId);
  if (!def) return { ok: false, nextState: state, messageTh: 'ไม่พบอาคารให้เช่า' };
  if (state.cashThb < def.priceThb) {
    return { ok: false, nextState: state, messageTh: `เงินสดไม่พอ (ราคา ฿${def.priceThb.toLocaleString('en-US')})` };
  }
  const emp = state.investments ?? createInitialInvestmentEmpire();
  const bld: RentalBuildingOwned = {
    buildingId: `${def.id}_${Date.now()}`,
    nameTh: def.nameTh,
    units: def.units,
    occupancyPct: 92,
    purchasePriceThb: def.priceThb,
    monthlyRentPerUnitThb: def.monthlyRentPerUnitThb,
    conditionPct: 100,
    boughtDay: state.day,
  };
  const dailyEst = Math.round((def.units * def.monthlyRentPerUnitThb) / 30);
  const nextCash = state.cashThb - def.priceThb;
  return {
    ok: true,
    nextState: {
      ...state,
      cashThb: nextCash,
      bank: { ...state.bank, balanceThb: nextCash },
      investments: { ...emp, rentalBuildings: [...emp.rentalBuildings, bld] },
    },
    messageTh: `ซื้ออสังหาปล่อยเช่า ${def.nameTh} สำเร็จ! รับค่าเช่า ~฿${dailyEst.toLocaleString('en-US')}/วัน`,
  };
}

export function repairRentalBuilding(
  state: GameState,
  buildingId: string
): { ok: boolean; nextState: GameState; messageTh: string } {
  const emp = state.investments ?? createInitialInvestmentEmpire();
  const bld = emp.rentalBuildings.find((b) => b.buildingId === buildingId);
  if (!bld) return { ok: false, nextState: state, messageTh: 'ไม่พบอาคาร' };
  const cost = Math.max(5000, Math.round((100 - bld.conditionPct) * 650));
  if (state.cashThb < cost) {
    return { ok: false, nextState: state, messageTh: `ค่าซ่อมบำรุง ฿${cost.toLocaleString('en-US')} (เงินสดไม่พอ)` };
  }
  const nextCash = state.cashThb - cost;
  return {
    ok: true,
    nextState: {
      ...state,
      cashThb: nextCash,
      bank: { ...state.bank, balanceThb: nextCash },
      investments: {
        ...emp,
        rentalBuildings: emp.rentalBuildings.map((b) =>
          b.buildingId === buildingId ? { ...b, conditionPct: 100, occupancyPct: Math.min(98, b.occupancyPct + 12) } : b
        ),
      },
    },
    messageTh: `รีโนเวท ${bld.nameTh} กลับมาสภาพ 100% ผู้เช่าเพิ่มขึ้น!`,
  };
}

// ============================================================================
// 4. AI & MOBILE APP DEV STUDIO (POWERED BY PLAYER'S PC HARDWARE RIG!)
// ============================================================================

export function computePcRigPowerScore(state: GameState): number {
  const rig = state.pcRig;
  if (!rig) return 22;
  const cpuPts = 8 + rig.cpu * 7; // 8..36
  const gpuPts = 8 + rig.gpu * 9; // 8..44
  const ramPts = 4 + rig.ram * 4; // 4..20
  return Math.min(100, cpuPts + gpuPts + ramPts);
}

export const AI_PROJECT_STARTUP_COST: Record<AiAppProject['kind'], number> = {
  mobile_app: 25000,
  indie_game: 45000,
  saas_platform: 65000,
  ai_model: 95000,
};

function computeAiDailyNetThb(
  kind: AiAppProject['kind'],
  activeUsers: number,
  bugsCount: number,
  baseServerCostThb: number
): number {
  const rate =
    kind === 'saas_platform'
      ? 0.95
      : kind === 'ai_model'
      ? 0.85
      : kind === 'indie_game'
      ? 0.65
      : 0.55;
  const bugPenalty = Math.min(0.6, bugsCount * 0.12);
  const grossAfterBugs = Math.round(activeUsers * rate * (1 - bugPenalty));
  const variableServerCost = baseServerCostThb + Math.round(activeUsers * 0.12);
  const netBeforeTax = grossAfterBugs - variableServerCost;
  return Math.max(0, Math.round(netBeforeTax * 0.9)); // 10% platform / tax cut
}

export function createAiAppProject(
  state: GameState,
  nameTh: string,
  kind: AiAppProject['kind']
): { ok: boolean; nextState: GameState; messageTh: string } {
  const cleanName = nameTh.trim() || 'SiamAI Pro';
  const emp = state.investments ?? createInitialInvestmentEmpire();
  if (emp.aiAppProjects.length >= 6) {
    return { ok: false, nextState: state, messageTh: 'เปิดโปรเจกต์ได้สูงสุด 6 โปรเจกต์พร้อมกัน' };
  }
  const startupCost = AI_PROJECT_STARTUP_COST[kind];
  if (state.cashThb < startupCost) {
    return {
      ok: false,
      nextState: state,
      messageTh: `ต้องใช้เงินทุนตั้งต้น ฿${startupCost.toLocaleString('th-TH')} (เงินสดไม่พอ)`,
    };
  }
  const nextCash = state.cashThb - startupCost;
  const project: AiAppProject = {
    projectId: `ai_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    nameTh: cleanName,
    kind,
    version: 0.2,
    qualityScore: 32,
    activeUsers: 0,
    dailyRevenueThb: 0,
    dailyServerCostThb: kind === 'ai_model' ? 420 : 180,
    bugsCount: 4,
    launched: false,
    createdDay: state.day,
  };
  return {
    ok: true,
    nextState: {
      ...state,
      cashThb: nextCash,
      bank: { ...state.bank, balanceThb: nextCash },
      investments: { ...emp, aiAppProjects: [project, ...emp.aiAppProjects] },
    },
    messageTh: `ลงทุนตั้งต้น ฿${startupCost.toLocaleString('th-TH')} สร้างโปรเจกต์ "${cleanName}" แล้ว!`,
  };
}

export function developOrTrainProject(
  state: GameState,
  projectId: string
): { ok: boolean; nextState: GameState; messageTh: string } {
  const emp = state.investments ?? createInitialInvestmentEmpire();
  const proj = emp.aiAppProjects.find((p) => p.projectId === projectId);
  if (!proj) return { ok: false, nextState: state, messageTh: 'ไม่พบโปรเจกต์' };
  if (state.stats.energy < 16) {
    return { ok: false, nextState: state, messageTh: 'พลังงานต่ำเกินไป (ต้องใช้ 16 Energy) พักผ่อนก่อนเขียนโค้ด/เทรน AI' };
  }

  const rigScore = computePcRigPowerScore(state);
  const verGain = Number((0.18 + rigScore * 0.0014 + state.stats.smarts * 0.0008).toFixed(2));
  const qualityGain = Math.round(5 + rigScore * 0.08 + state.stats.smarts * 0.05);
  const nextVer = Number((proj.version + verGain).toFixed(2));
  const nextQual = Math.min(100, proj.qualityScore + qualityGain);
  const nextBugs = Math.max(0, proj.bugsCount - 1);
  const nowLaunched = proj.launched || nextVer >= 1.0;
  const users = nowLaunched
    ? Math.max(proj.activeUsers, Math.round(nextQual * 18))
    : proj.activeUsers;
  const dailyRev = nowLaunched
    ? computeAiDailyNetThb(proj.kind, users, nextBugs, proj.dailyServerCostThb)
    : 0;

  const updated = emp.aiAppProjects.map((p) =>
    p.projectId === projectId
      ? {
          ...p,
          version: nextVer,
          qualityScore: nextQual,
          bugsCount: nextBugs,
          launched: nowLaunched,
          activeUsers: users,
          dailyRevenueThb: dailyRev,
        }
      : p
  );

  return {
    ok: true,
    nextState: {
      ...state,
      stats: {
        ...state.stats,
        energy: Math.max(0, state.stats.energy - 16),
        smarts: Math.min(100, state.stats.smarts + 2),
      },
      investments: { ...emp, aiAppProjects: updated },
    },
    messageTh: nowLaunched
      ? `🚀 "${proj.nameTh}" v${nextVer.toFixed(1)} Launch สู่ตลาดแล้ว! ผู้ใช้ ${users.toLocaleString('en-US')} คน • กำไรสุทธิ ~฿${dailyRev.toLocaleString('en-US')}/วัน`
      : `⚡ เทรน/เขียนโค้ด "${proj.nameTh}" v${nextVer.toFixed(2)} (คุณภาพ ${nextQual}/100 • พลังคอม ${rigScore})`,
  };
}

export function tickInvestmentEmpireDay(state: GameState): {
  nextState: GameState;
  totalPassiveIncomeThb: number;
  summaryTh: string;
} {
  const emp = state.investments ?? createInitialInvestmentEmpire();
  let dividendThb = 0;
  emp.privateEquities.forEach((h, idx) => {
    const cycleMod =
      h.riskLevel === 'high'
        ? ((state.day + idx) % 4 === 0 ? 0.0 : (state.day + idx) % 4 === 1 ? 1.35 : 0.9)
        : h.riskLevel === 'medium'
        ? ((state.day + idx) % 5 === 0 ? 0.55 : 1.0)
        : 1.0;
    const grossDiv = h.investedThb * h.dailyDividendRate * cycleMod;
    dividendThb += Math.round(grossDiv * 0.9); // 10% withholding tax
  });

  const nextLand = emp.landParcels.map((l) => {
    const rate =
      l.zonedFor === 'commercial'
        ? 0.0032
        : l.zonedFor === 'beachfront'
        ? 0.0028
        : l.zonedFor === 'residential'
        ? 0.0022
        : 0.0018;
    return {
      ...l,
      currentValueThb: Math.round(l.currentValueThb * (1 + rate)),
    };
  });

  let rentThb = 0;
  const nextRentals = emp.rentalBuildings.map((b) => {
    const dailyBase = (b.units * b.monthlyRentPerUnitThb) / 30;
    const grossRent = dailyBase * (b.occupancyPct / 100) * (0.5 + b.conditionPct / 200);
    const earned = Math.round(grossRent * 0.8); // 20% common-area & utility upkeep
    rentThb += earned;
    const nextCond = Math.max(25, b.conditionPct - 4);
    const nextOcc = nextCond < 60 ? Math.max(45, b.occupancyPct - 4) : b.occupancyPct;
    return { ...b, conditionPct: nextCond, occupancyPct: nextOcc };
  });

  let aiRevThb = 0;
  const nextProjects = emp.aiAppProjects.map((p) => {
    if (!p.launched) return p;
    const growth =
      p.qualityScore >= 70 && p.bugsCount === 0
        ? 1.025
        : p.qualityScore >= 50
        ? 1.01
        : 0.97;
    const nextUsers = Math.min(45000, Math.round(p.activeUsers * growth));
    const net = computeAiDailyNetThb(p.kind, nextUsers, p.bugsCount, p.dailyServerCostThb);
    aiRevThb += net;
    return { ...p, activeUsers: nextUsers, dailyRevenueThb: net };
  });

  const totalPassiveIncomeThb = dividendThb + rentThb + aiRevThb;
  const nextCash = state.cashThb + totalPassiveIncomeThb;
  const nextState: GameState = {
    ...state,
    cashThb: nextCash,
    bank: { ...state.bank, balanceThb: nextCash },
    investments: {
      privateEquities: emp.privateEquities,
      landParcels: nextLand,
      rentalBuildings: nextRentals,
      aiAppProjects: nextProjects,
    },
  };

  const parts: string[] = [];
  if (dividendThb > 0) parts.push(`ปันผลบริษัท +฿${dividendThb.toLocaleString('en-US')}`);
  if (rentThb > 0) parts.push(`ค่าเช่าตึก +฿${rentThb.toLocaleString('en-US')}`);
  if (aiRevThb > 0) parts.push(`รายได้ AI/App +฿${aiRevThb.toLocaleString('en-US')}`);

  return {
    nextState,
    totalPassiveIncomeThb,
    summaryTh: parts.length > 0 ? parts.join(' • ') : '',
  };
}

// ============================================================================
// 5. DIRTY CASH, AML CHECK & MONEY LAUNDERING
// ============================================================================

export function launderDirtyCash(
  state: GameState,
  amountThb: number,
  channel: 'sme_front' | 'crypto_mixer',
  rng: () => number = Math.random
): { ok: boolean; nextState: GameState; cleanReceivedThb: number; flagged: boolean; messageTh: string } {
  const dirty = state.dirtyCashThb ?? 0;
  const amt = Math.min(dirty, Math.max(0, Math.floor(amountThb)));
  if (amt <= 0) {
    return { ok: false, nextState: state, cleanReceivedThb: 0, flagged: false, messageTh: 'ไม่มีเงินเทาให้ฟอก' };
  }
  const feeRate = channel === 'sme_front' ? 0.14 : 0.22;
  const cleanReceivedThb = Math.round(amt * (1 - feeRate));
  const prevDaily = state.lastLaunderDay === state.day ? (state.dailyLaunderedThb ?? 0) : 0;
  const cumLaundered = prevDaily + amt;
  const baseFlagProb = cumLaundered >= 350_000 ? 0.28 : cumLaundered >= 100_000 ? 0.12 : 0.02;
  const flagProb = channel === 'crypto_mixer' && cumLaundered >= 100_000 ? baseFlagProb * 0.5 : baseFlagProb;
  const flagged = rng() < flagProb;
  const nextCash = state.cashThb + cleanReceivedThb;
  const draftState: GameState = {
    ...state,
    dirtyCashThb: dirty - amt,
    dailyLaunderedThb: cumLaundered,
    lastLaunderDay: state.day,
    cashThb: nextCash,
    bank: { ...state.bank, balanceThb: nextCash },
  };
  return {
    ok: true,
    cleanReceivedThb,
    flagged,
    nextState: flagged ? setWantedAndHeat(draftState, draftState.wantedLevel + 2) : draftState,
    messageTh: flagged
      ? `ฟอกเงินได้ ฿${cleanReceivedThb.toLocaleString('en-US')} แต่ ปปง. จับสัญญาณธุรกรรมผิดปกติ! (+2 ดาวตำรวจ)`
      : `ฟอกเงินผ่าน${channel === 'sme_front' ? 'ธุรกิจบังหน้า SME' : 'Crypto Mixer'} สำเร็จ รับเงินสะอาด ฿${cleanReceivedThb.toLocaleString('en-US')}`,
  };
}

// ============================================================================
// 6. ACTIVE CAREER MINI-GAME SETTLEMENT & SIMS 8 NEEDS HELPERS
// ============================================================================

export type ActiveCareerKind = 'chef' | 'rider' | 'software_ai' | 'ceo';

export function resolveCareerMiniGame(
  state: GameState,
  kind: ActiveCareerKind,
  scorePct: number
): { nextState: GameState; payoutThb: number; messageTh: string } {
  const perf = Math.max(0.25, Math.min(1.5, scorePct / 100));
  const blockedByRecord = kind === 'ceo' && hasActiveCriminalRecord(state.criminalRecord);
  const basePay =
    kind === 'ceo'
      ? blockedByRecord
        ? 4500
        : 38000
      : kind === 'software_ai'
      ? 14500
      : kind === 'chef'
      ? 4800
      : 2800;

  const payoutThb = Math.round(basePay * perf);
  const nextCash = state.cashThb + payoutThb;
  const nextStats: GameStats = {
    ...state.stats,
    energy: Math.max(0, state.stats.energy - 16),
    hunger: Math.max(0, state.stats.hunger - 12),
    hygiene: Math.max(0, (state.stats.hygiene ?? 82) - (kind === 'chef' || kind === 'rider' ? 14 : 6)),
    smarts: Math.min(100, state.stats.smarts + (kind === 'software_ai' || kind === 'ceo' ? 3 : 1)),
    reputation: Math.min(100, state.stats.reputation + (kind === 'ceo' ? 3 : 1)),
  };

  return {
    nextState: {
      ...state,
      cashThb: nextCash,
      bank: { ...state.bank, balanceThb: nextCash },
      stats: nextStats,
    },
    payoutThb,
    messageTh: blockedByRecord
      ? `คุณมีประวัติอาชญากรรม! บอร์ดจำกัดตำแหน่งชั่วคราว รับค่าที่ปรึกษา +฿${payoutThb.toLocaleString('en-US')}`
      : `จบกะงาน ${kind.toUpperCase()} คะแนน ${Math.round(scorePct)}% รับค่าตอบแทน +฿${payoutThb.toLocaleString('en-US')}`,
  };
}

export function stepSimsNeeds(stats: GameStats, hoursElapsed = 2): GameStats {
  const h = Math.max(0.25, hoursElapsed);
  return {
    ...stats,
    hunger: Math.max(0, stats.hunger - h * 3.5),
    bladder: Math.max(0, (stats.bladder ?? 85) - h * 5.2),
    hygiene: Math.max(0, (stats.hygiene ?? 82) - h * 3.1),
    social: Math.max(0, (stats.social ?? 75) - h * 2.2),
    fun: Math.max(0, (stats.fun ?? 78) - h * 2.8),
    comfort: Math.max(0, (stats.comfort ?? 80) - h * 1.8),
    fitness: Math.max(10, (stats.fitness ?? 55) - h * 0.25),
  };
}
