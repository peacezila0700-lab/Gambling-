export interface ThaiTaxBracket {
  minThb: number;
  maxThb: number | null;
  rate: number;
  labelTh: string;
}

export const THAI_TAX_BRACKETS: readonly ThaiTaxBracket[] = [
  { minThb: 0, maxThb: 150_000, rate: 0.0, labelTh: '0 – 150,000 บาท (ยกเว้น 0%)' },
  { minThb: 150_000, maxThb: 300_000, rate: 0.05, labelTh: '150,001 – 300,000 บาท (5%)' },
  { minThb: 300_000, maxThb: 500_000, rate: 0.1, labelTh: '300,001 – 500,000 บาท (10%)' },
  { minThb: 500_000, maxThb: 750_000, rate: 0.15, labelTh: '500,001 – 750,000 บาท (15%)' },
  { minThb: 750_000, maxThb: 1_000_000, rate: 0.2, labelTh: '750,001 – 1,000,000 บาท (20%)' },
  { minThb: 1_000_000, maxThb: 2_000_000, rate: 0.25, labelTh: '1,000,001 – 2,000,000 บาท (25%)' },
  { minThb: 2_000_000, maxThb: 5_000_000, rate: 0.3, labelTh: '2,000,001 – 5,000,000 บาท (30%)' },
  { minThb: 5_000_000, maxThb: null, rate: 0.35, labelTh: 'เกิน 5,000,000 บาท (35%)' },
];

export interface TaxDeductionProduct {
  id: string;
  nameTh: string;
  costThb: number;
  deductionBonusThb: number;
  descTh: string;
}

export const TAX_DEDUCTION_PRODUCTS: readonly TaxDeductionProduct[] = [
  {
    id: 'social_security',
    nameTh: 'ประกันสังคม ม.33 / ม.39',
    costThb: 4500,
    deductionBonusThb: 9000,
    descTh: 'ลดหย่อนภาษีได้ทันที ฿9,000 พร้อมสิทธิ์รักษาพยาบาลพื้นฐาน',
  },
  {
    id: 'health_insurance',
    nameTh: 'ประกันสุขภาพเหมาจ่าย VIP',
    costThb: 18000,
    deductionBonusThb: 25000,
    descTh: 'ลดหย่อนภาษีได้ ฿25,000 (ตามเกณฑ์สรรพากร)',
  },
  {
    id: 'rmf_fund',
    nameTh: 'กองทุนรวมเพื่อการเลี้ยงชีพ (RMF)',
    costThb: 50000,
    deductionBonusThb: 100000,
    descTh: 'ลงทุนลดหย่อนภาษีได้ถึง ฿100,000 ต่อรอบยื่นแบบ',
  },
  {
    id: 'thai_esg',
    nameTh: 'กองทุน ThaiESG หุ้นยั่งยืนไทย',
    costThb: 75000,
    deductionBonusThb: 150000,
    descTh: 'สิทธิลดหย่อนพิเศษสูงสุด ฿150,000 ลดฐานภาษีคนรายได้สูง',
  },
];

export interface ThaiTaxBreakdownLine {
  labelTh: string;
  ratePct: number;
  taxableSliceThb: number;
  taxAmountThb: number;
}

export interface ThaiTaxComputation {
  grossIncomeThb: number;
  deductionsThb: number;
  netTaxableIncomeThb: number;
  baseTaxThb: number;
  penaltyThb: number;
  totalDueThb: number;
  effectiveRatePct: number;
  brackets: ThaiTaxBreakdownLine[];
}

/**
 * Pure Thai Personal Income Tax (ภ.ง.ด.90/91) progressive calculator.
 */
export function computeThaiProgressiveTax(
  grossIncomeThb: number,
  deductionsThb = 60_000,
  unpaidPenaltyThb = 0
): ThaiTaxComputation {
  const safeGross = Math.max(0, Math.round(grossIncomeThb));
  const safeDeductions = Math.max(60_000, Math.round(deductionsThb));
  const netTaxableIncomeThb = Math.max(0, safeGross - safeDeductions);

  let baseTax = 0;
  const brackets: ThaiTaxBreakdownLine[] = [];

  for (const b of THAI_TAX_BRACKETS) {
    if (netTaxableIncomeThb <= b.minThb) {
      brackets.push({
        labelTh: b.labelTh,
        ratePct: Math.round(b.rate * 100),
        taxableSliceThb: 0,
        taxAmountThb: 0,
      });
      continue;
    }
    const upper = b.maxThb === null ? netTaxableIncomeThb : Math.min(netTaxableIncomeThb, b.maxThb);
    const slice = Math.max(0, upper - b.minThb);
    const taxAmt = Math.round(slice * b.rate);
    baseTax += taxAmt;
    brackets.push({
      labelTh: b.labelTh,
      ratePct: Math.round(b.rate * 100),
      taxableSliceThb: slice,
      taxAmountThb: taxAmt,
    });
  }

  const penaltyThb = Math.max(0, Math.round(unpaidPenaltyThb));
  const totalDueThb = baseTax + penaltyThb;
  const effectiveRatePct = safeGross > 0 ? Number(((baseTax / safeGross) * 100).toFixed(2)) : 0;

  return {
    grossIncomeThb: safeGross,
    deductionsThb: safeDeductions,
    netTaxableIncomeThb,
    baseTaxThb: baseTax,
    penaltyThb,
    totalDueThb,
    effectiveRatePct,
    brackets,
  };
}
