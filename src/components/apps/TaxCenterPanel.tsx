import React, { useMemo } from 'react';
import { GameState } from '../../types/game';
import { computeThaiProgressiveTax, TAX_DEDUCTION_PRODUCTS } from '../../systems/taxSystem';

interface TaxCenterPanelProps {
  state: GameState;
  onFileTax: (totalDueThb: number) => void;
  onBuyTaxDeduction: (productId: string, costThb: number, deductionBonusThb: number, nameTh: string) => void;
}

export const TaxCenterPanel: React.FC<TaxCenterPanelProps> = ({
  state,
  onFileTax,
  onBuyTaxDeduction,
}) => {
  const taxState = state.taxState ?? {
    accruedIncomeThb: Math.max(0, Math.round((state.ledger?.totalEarnedThb ?? 0) * 0.25)),
    accruedTradingGainThb: 0,
    deductionsThb: 60_000,
    lastFiledDay: 1,
    unpaidPenaltyThb: 0,
    totalFiledCount: 0,
  };

  const grossIncome = Math.max(0, taxState.accruedIncomeThb + taxState.accruedTradingGainThb);
  const calc = useMemo(
    () => computeThaiProgressiveTax(grossIncome, taxState.deductionsThb, taxState.unpaidPenaltyThb),
    [grossIncome, taxState.deductionsThb, taxState.unpaidPenaltyThb]
  );

  const daysSinceFiled = Math.max(0, state.day - taxState.lastFiledDay);
  const isDueSoon = daysSinceFiled >= 7 && calc.totalDueThb > 0;

  return (
    <div data-testid="tax-center-panel" className="space-y-4 text-white">
      {/* Header Summary Card */}
      <div className="rounded-2xl bg-[#0e1628] border border-sky-400/35 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-extrabold text-sky-300 uppercase tracking-wider">
            🧾 กรมสรรพากรอิเล็กทรอนิกส์ · แบบแสดงรายการ ภ.ง.ด.90 / ภ.ง.ด.91
          </div>
          <h3 className="text-lg font-black text-white">
            ระบบคำนวณภาษีเงินได้บุคคลธรรมดา (อัตราก้าวหน้า 0% – 35%)
          </h3>
          <p className="text-xs text-slate-400">
            ยื่นภาษีทุก 7–14 วันเพื่อหลีกเลี่ยงเบี้ยปรับเงินเพิ่ม 1.5%/รอบ · ยื่นแล้วทั้งหมด {taxState.totalFiledCount} ครั้ง · ภาษีที่จ่ายสะสม ฿{(state.ledger?.totalTaxPaidThb ?? 0).toLocaleString('th-TH')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="p-3 rounded-xl bg-black/45 border border-white/10 font-mono text-right">
            <div className="text-[10px] text-slate-400">ยอดภาษีที่ต้องชำระรอบนี้</div>
            <div
              data-testid="tax-total-due"
              className={`text-xl font-black ${calc.totalDueThb > 0 ? 'text-amber-300' : 'text-emerald-400'}`}
            >
              ฿{calc.totalDueThb.toLocaleString('th-TH')}
            </div>
            <div className="text-[10px] text-slate-400">อัตราภาษีแท้จริง {calc.effectiveRatePct}%</div>
          </div>

          <button
            type="button"
            data-testid="tax-btn-file"
            disabled={grossIncome <= 0 || state.cashThb < calc.totalDueThb}
            onClick={() => onFileTax(calc.totalDueThb)}
            className="px-5 py-3.5 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 hover:brightness-110 disabled:opacity-40 text-slate-950 font-black text-xs cursor-pointer shadow-lg"
          >
            {calc.totalDueThb === 0
              ? '✓ ยื่นแบบ ภ.ง.ด. (ยกเว้นภาษี ฿0)'
              : `✅ ยื่นแบบ & ชำระภาษี ฿${calc.totalDueThb.toLocaleString('th-TH')}`}
          </button>
        </div>
      </div>

      {isDueSoon && (
        <div className="rounded-xl bg-amber-950/60 border border-amber-400/45 px-4 py-2.5 text-xs text-amber-200 font-bold">
          ⚠️ ผ่านมา {daysSinceFiled} วันแล้วตั้งแต่ยื่นภาษีล่าสุด! กรุณากดยื่นแบบเพื่อป้องกันเบี้ยปรับสรรพากร
        </div>
      )}

      {/* 4 Key Tax Metric Buckets */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono">
        <div className="p-3.5 rounded-xl bg-[#111827] border border-white/10">
          <div className="text-[10px] text-slate-400">รายได้พึงประเมินสะสม</div>
          <div className="text-base font-extrabold text-white mt-0.5">
            ฿{calc.grossIncomeThb.toLocaleString('th-TH')}
          </div>
          <div className="text-[10px] text-slate-400">เงินเดือน/ธุรกิจ/กำไรลงทุน</div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#111827] border border-emerald-500/25">
          <div className="text-[10px] text-emerald-300">ค่าลดหย่อนรวมทั้งหมด</div>
          <div className="text-base font-extrabold text-emerald-300 mt-0.5">
            -฿{calc.deductionsThb.toLocaleString('th-TH')}
          </div>
          <div className="text-[10px] text-slate-400">ส่วนตัว ฿60,000 + RMF/ประกัน</div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#111827] border border-white/10">
          <div className="text-[10px] text-slate-400">เงินได้สุทธิที่นำมาคำนวณ</div>
          <div className="text-base font-extrabold text-cyan-300 mt-0.5">
            ฿{calc.netTaxableIncomeThb.toLocaleString('th-TH')}
          </div>
          <div className="text-[10px] text-slate-400">รายได้ - ค่าลดหย่อน</div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#111827] border border-rose-500/25">
          <div className="text-[10px] text-rose-300">เบี้ยปรับค้างชำระ</div>
          <div className="text-base font-extrabold text-rose-300 mt-0.5">
            ฿{calc.penaltyThb.toLocaleString('th-TH')}
          </div>
          <div className="text-[10px] text-slate-400">ค้างยื่นเกินรอบกำหนด</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Progressive Bracket Table */}
        <div className="lg:col-span-7 rounded-2xl bg-[#111722] border border-white/10 p-4 space-y-2.5">
          <h4 className="text-sm font-extrabold text-sky-300">
            📊 ตารางคำนวณภาษีเงินได้ขั้นบันได (Progressive Brackets)
          </h4>
          <div className="space-y-1.5 font-mono text-xs">
            {calc.brackets.map((b, i) => (
              <div
                key={i}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border ${
                  b.taxableSliceThb > 0
                    ? 'bg-sky-950/35 border-sky-400/35 text-white'
                    : 'bg-black/30 border-white/5 text-slate-500'
                }`}
              >
                <span className="truncate">{b.labelTh}</span>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-[11px] text-slate-400">
                    ฐาน ฿{b.taxableSliceThb.toLocaleString('th-TH')}
                  </span>
                  <span className={b.taxAmountThb > 0 ? 'text-amber-300 font-bold' : 'text-slate-500'}>
                    ฿{b.taxAmountThb.toLocaleString('th-TH')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Tax Deduction Shop */}
        <div className="lg:col-span-5 rounded-2xl bg-[#111722] border border-white/10 p-4 space-y-3">
          <div>
            <h4 className="text-sm font-extrabold text-emerald-300">
              🛡️ ซื้อสิทธิ์ลดหย่อนภาษี (ถูกกฎหมาย 100%)
            </h4>
            <p className="text-[11px] text-slate-400">
              ลงทุนใน RMF / ThaiESG หรือประกันสุขภาพเพื่อลดฐานภาษีสุทธิทันที
            </p>
          </div>
          <div className="space-y-2.5">
            {TAX_DEDUCTION_PRODUCTS.map((prod) => (
              <div
                key={prod.id}
                className="p-3 rounded-xl bg-black/35 border border-white/10 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-white">{prod.nameTh}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{prod.descTh}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono font-bold shrink-0">
                    ลดหย่อน +฿{prod.deductionBonusThb.toLocaleString('th-TH')}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid={`tax-buy-${prod.id}`}
                  disabled={state.cashThb < prod.costThb}
                  onClick={() => onBuyTaxDeduction(prod.id, prod.costThb, prod.deductionBonusThb, prod.nameTh)}
                  className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-35 text-white font-extrabold text-xs cursor-pointer"
                >
                  ซื้อสิทธิ์ลดหย่อน — ฿{prod.costThb.toLocaleString('th-TH')}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
