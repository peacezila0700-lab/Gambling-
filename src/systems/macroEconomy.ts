export type MacroRegimeId = 'expansion' | 'inflation_hike' | 'slowdown' | 'stimulus_boom';

export interface MacroSnapshot {
  regimeId: MacroRegimeId;
  labelTh: string;
  policyRatePct: number;
  inflationPct: number;
  savingsApyPct: number;
  loanAprSpreadPct: number;
  marketBias: number;
  descTh: string;
}

const MACRO_REGIMES: ReadonlyArray<MacroSnapshot> = [
  {
    regimeId: 'expansion',
    labelTh: 'เศรษฐกิจขยายตัว (Expansion)',
    policyRatePct: 2.5,
    inflationPct: 2.1,
    savingsApyPct: 4.5,
    loanAprSpreadPct: 3.5,
    marketBias: 0.012,
    descTh: 'การลงทุนและบริโภคเติบโตต่อเนื่อง ดอกเบี้ยเงินฝากและสินเชื่ออยู่ในระดับสมดุล',
  },
  {
    regimeId: 'inflation_hike',
    labelTh: 'เงินเฟ้อสูง / ดอกเบี้ยขาขึ้น',
    policyRatePct: 4.25,
    inflationPct: 4.8,
    savingsApyPct: 6.2,
    loanAprSpreadPct: 4.8,
    marketBias: -0.008,
    descTh: 'ธนาคารกลางปรับขึ้นดอกเบี้ยนโยบาย เงินฝากให้ผลตอบแทนสูงแต่ต้นทุนกู้ยืมแพงขึ้น',
  },
  {
    regimeId: 'slowdown',
    labelTh: 'เศรษฐกิจชะลอตัว (Slowdown)',
    policyRatePct: 2.0,
    inflationPct: 1.2,
    savingsApyPct: 3.2,
    loanAprSpreadPct: 4.2,
    marketBias: -0.015,
    descTh: 'กำลังซื้อในตลาดลดลง ธนาคารคุมเข้มสินเชื่อ ระวังสภาพคล่องและหนี้คงค้าง',
  },
  {
    regimeId: 'stimulus_boom',
    labelTh: 'กระตุ้นเศรษฐกิจ / เงินสะพัด',
    policyRatePct: 1.75,
    inflationPct: 2.6,
    savingsApyPct: 3.8,
    loanAprSpreadPct: 2.8,
    marketBias: 0.02,
    descTh: 'ต้นทุนการกู้ผ่อนบ้านต่ำสุดในรอบวัฏจักร เหมาะกับการลงทุนขยายทรัพย์สินระยะยาว',
  },
];

/**
 * Cycles smoothly across 4 realistic macroeconomic regimes every 15 in-game days.
 */
export function getMacroSnapshotForDay(day: number): MacroSnapshot {
  const safeDay = Math.max(1, Math.floor(Number.isFinite(day) ? day : 1));
  const idx = Math.floor((safeDay - 1) / 15) % MACRO_REGIMES.length;
  return MACRO_REGIMES[idx];
}

export interface AmortizedLoanTerms {
  monthlyPaymentThb: number;
  totalPayableThb: number;
  totalInterestThb: number;
}

/**
 * Standard fixed-rate monthly amortization formula:
 * M = P * r * (1+r)^n / ((1+r)^n - 1)
 */
export function computeAmortizedLoanTerms(
  principalThb: number,
  annualAprPct: number,
  months: number
): AmortizedLoanTerms {
  const P = Math.max(0, Number(principalThb) || 0);
  const n = Math.max(1, Math.round(months || 1));
  const r = Math.max(0, Number(annualAprPct) || 0) / 100 / 12;

  if (P <= 0) {
    return { monthlyPaymentThb: 0, totalPayableThb: 0, totalInterestThb: 0 };
  }

  let monthlyPaymentThb: number;
  if (r <= 1e-9) {
    monthlyPaymentThb = Math.ceil(P / n);
  } else {
    const pow = Math.pow(1 + r, n);
    monthlyPaymentThb = Math.ceil((P * r * pow) / (pow - 1));
  }

  const totalPayableThb = Math.max(Math.round(P), monthlyPaymentThb * n);
  const totalInterestThb = Math.max(0, totalPayableThb - Math.round(P));
  return { monthlyPaymentThb, totalPayableThb, totalInterestThb };
}
