import React, { useState } from 'react';
import {
  buyFixedIncome,
  buyRentalProperty,
  FIXED_INCOME_CATALOG,
  redeemFixedIncome,
} from '../../sim/bitlifeEngine';
import { formatUsd } from '../../sim/storage';
import { LifeSimState } from '../../sim/types';

interface FixedIncomePanelProps {
  state: LifeSimState;
  onUpdateState: (updater: (prev: LifeSimState) => LifeSimState) => void;
}

const WhatIfTimelineChart: React.FC<{ actual: number[]; whatIf: number[] }> = ({ actual, whatIf }) => {
  const len = Math.max(2, actual.length, whatIf.length);
  const aPts = actual.length >= 2 ? actual : [actual[0] ?? 0, actual[0] ?? 0];
  const wPts = whatIf.length >= 2 ? whatIf : [whatIf[0] ?? 0, whatIf[0] ?? 0];
  const all = [...aPts, ...wPts];
  const min = Math.min(...all) * 0.95;
  const max = Math.max(...all, min + 1000) * 1.05;
  const span = Math.max(1, max - min);
  const w = 520;
  const h = 150;

  const toPoly = (arr: number[]) =>
    arr
      .map((v, i) => {
        const x = (i / Math.max(1, arr.length - 1)) * w;
        const y = h - 14 - ((v - min) / span) * (h - 28);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const latestActual = aPts[aPts.length - 1];
  const latestWhatIf = wPts[wPts.length - 1];
  const diff = latestActual - latestWhatIf;

  return (
    <div className="rounded-xl border border-white/10 bg-[#0d141f] p-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-extrabold text-[#e6c767]">
            📉 กราฟ What-If: ชีวิตจริงของคุณ vs &ldquo;ถ้าไม่เล่นพนัน ทำงาน+ซื้อ ETF/พันธบัตรเฉยๆ&rdquo;
          </h4>
          <p className="text-[11px] text-[#94a3b8]">
            เส้นทอง = ทรัพย์สินสุทธิจริงของคุณ ({formatUsd(latestActual)}) · เส้นเขียวประ = เส้นทางชีวิตคนขยัน ({formatUsd(latestWhatIf)})
          </p>
        </div>
        <div
          className={`font-mono-num text-xs font-extrabold px-2.5 py-1 rounded-lg border ${
            diff >= 0
              ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-950/60 border-rose-500/40 text-rose-300'
          }`}
        >
          ส่วนต่าง {formatUsd(diff, true)}
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-36 bg-[#080d14] rounded-lg border border-white/10">
        <line x1="0" y1={h * 0.25} x2={w} y2={h * 0.25} stroke="rgba(255,255,255,0.06)" />
        <line x1="0" y1={h * 0.5} x2={w} y2={h * 0.5} stroke="rgba(255,255,255,0.06)" />
        <line x1="0" y1={h * 0.75} x2={w} y2={h * 0.75} stroke="rgba(255,255,255,0.06)" />
        <polyline fill="none" stroke="#34d399" strokeWidth="2.2" strokeDasharray="6 4" points={toPoly(wPts)} />
        <polyline fill="none" stroke="#f59e0b" strokeWidth="2.8" points={toPoly(aPts)} />
      </svg>
      <div className="text-[10px] text-[#64748b] flex justify-between">
        <span>วันที่ 1</span>
        <span>ช่วง {len} วันล่าสุด</span>
      </div>
    </div>
  );
};

export const FixedIncomePanel: React.FC<FixedIncomePanelProps> = ({ state, onUpdateState }) => {
  const [investAmount, setInvestAmount] = useState<number>(2000);
  const [note, setNote] = useState<string>('');

  return (
    <div className="flex flex-col gap-4">
      <WhatIfTimelineChart actual={state.netWorthHistory} whatIf={state.whatIfHistory} />

      {note && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-950/40 px-3.5 py-2 text-xs font-bold text-amber-100">
          {note}
        </div>
      )}

      {/* Amount Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#111722] p-3">
        <div className="text-xs font-bold text-[#cbd5e1]">ยอดเงินลงทุนต่อครั้ง (พันธบัตร / กองทุนรวม / เงินฝากประจำ):</div>
        <div className="flex flex-wrap items-center gap-1.5">
          {[500, 2000, 5000, 15000, 50000].map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => setInvestAmount(amt)}
              className={`px-2.5 py-1 rounded-lg font-mono-num text-xs font-bold cursor-pointer ${
                investAmount === amt ? 'bg-[#d4af37] text-[#0b0f15]' : 'bg-[#0b0f15] text-[#94a3b8] border border-white/10'
              }`}
            >
              {formatUsd(amt)}
            </button>
          ))}
          <button
            type="button"
            disabled={state.cash < 500}
            onClick={() => setInvestAmount(Math.floor(state.cash))}
            className="px-2.5 py-1 rounded-lg bg-rose-900 text-rose-100 text-xs font-extrabold cursor-pointer disabled:opacity-35"
          >
            ALL-IN
          </button>
        </div>
      </div>

      {/* Fixed Income & Mutual Funds Catalog */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {FIXED_INCOME_CATALOG.map((prod) => (
          <div
            key={prod.id}
            className="rounded-xl border border-white/10 bg-[#111722] p-3.5 flex flex-col justify-between gap-2.5"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-white">{prod.nameTh}</span>
                <span className="font-mono-num text-xs font-extrabold px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-500/30">
                  {(prod.annualYield * 100).toFixed(1)}%/ปี
                </span>
              </div>
              <p className="text-[11px] text-[#94a3b8] mt-1">{prod.subtitleTh}</p>
            </div>
            <button
              type="button"
              disabled={state.cash < Math.max(prod.minAmount, Math.min(investAmount, state.cash))}
              onClick={() => {
                const amt = Math.min(investAmount, Math.floor(state.cash));
                if (amt < prod.minAmount) return;
                onUpdateState((prev) => buyFixedIncome(prev, prod.id, amt));
                setNote(`ลงทุนใน "${prod.nameTh}" จำนวน ${formatUsd(amt)} เรียบร้อยแล้ว!`);
              }}
              className="w-full py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-35 text-white text-xs font-extrabold cursor-pointer"
            >
              ลงทุน {formatUsd(Math.min(investAmount, Math.floor(state.cash)))} (ขั้นต่ำ {formatUsd(prod.minAmount)})
            </button>
          </div>
        ))}
      </div>

      {/* Active Fixed Income Holdings */}
      {state.fixedIncome.length > 0 && (
        <div className="rounded-xl border border-white/10 bg-[#111722] p-4 space-y-2.5">
          <h4 className="text-sm font-extrabold text-[#e6c767]">
            📜 พอร์ตพันธบัตร · กองทุนรวม · เงินฝากประจำที่คุณถือ ({state.fixedIncome.length} รายการ)
          </h4>
          <div className="space-y-2">
            {state.fixedIncome.map((h) => (
              <div
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#0b0f15] border border-white/10 px-3 py-2 text-xs"
              >
                <div>
                  <div className="font-bold text-white">
                    {h.nameTh}{' '}
                    {h.defaulted && <span className="text-rose-400 font-extrabold">(DEFAULT เบี้ยวหนี้!)</span>}
                  </div>
                  <div className="text-[11px] text-[#94a3b8] font-mono-num">
                    เงินต้น {formatUsd(h.principal)} · ดอกเบี้ย {(h.annualYield * 100).toFixed(1)}%/ปี
                    {h.maturityDay ? ` · ครบกำหนดวันที่ ${h.maturityDay}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono-num font-extrabold text-emerald-300">{formatUsd(h.currentValue)}</span>
                  <button
                    type="button"
                    onClick={() => {
                      let outMsg = '';
                      onUpdateState((prev) => {
                        const res = redeemFixedIncome(prev, h.id);
                        outMsg = res.message;
                        return res.state;
                      });
                      setNote(outMsg);
                    }}
                    className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
                  >
                    {h.defaulted ? 'ล้างรายการ' : 'ขายคืน / ถอน'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Rental Real Estate Passive Cashflow */}
      <div className="rounded-xl border border-white/10 bg-[#111722] p-4 space-y-3">
        <h4 className="text-sm font-extrabold text-[#e6c767]">
          🏘️ อสังหาริมทรัพย์ปล่อยเช่า (ซื้อขาด เก็บค่าเช่า Passive Income ทุกสัปดาห์!)
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {state.rentals.map((r) => (
            <div
              key={r.id}
              className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                r.owned ? 'border-emerald-500/40 bg-emerald-950/25' : 'border-white/10 bg-[#0b0f15]'
              }`}
            >
              <div>
                <div className="text-xs sm:text-sm font-bold text-white">{r.nameTh}</div>
                <div className="text-[11px] text-[#94a3b8]">{r.subtitleTh}</div>
                <div className="text-[11px] font-mono-num font-bold text-emerald-300 mt-0.5">
                  ค่าเช่า +{formatUsd(r.weeklyRent)}/สัปดาห์
                </div>
              </div>
              <button
                type="button"
                disabled={r.owned || state.cash < r.price}
                onClick={() => {
                  onUpdateState((prev) => buyRentalProperty(prev, r.id));
                  setNote(`ซื้อ "${r.nameTh}" เรียบร้อย! รอรับค่าเช่า +${formatUsd(r.weeklyRent)} ทุกวันอาทิตย์`);
                }}
                className={`shrink-0 px-3 py-2 rounded-lg font-mono-num text-xs font-extrabold cursor-pointer disabled:opacity-40 ${
                  r.owned ? 'bg-emerald-900 text-emerald-200' : 'bg-[#d4af37] text-[#0b0f15]'
                }`}
              >
                {r.owned ? 'ปล่อยเช่าอยู่ ✓' : formatUsd(r.price)}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
