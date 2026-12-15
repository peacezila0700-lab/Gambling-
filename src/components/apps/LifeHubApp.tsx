import React, { useState } from 'react';
import {
  borrowFromFriend,
  buyTangibleAsset,
  pawnTangibleAsset,
  performWorkShift,
  redeemTangibleAsset,
  repayFriend,
  repayLoan,
  sellTangibleAsset,
  takeLoan,
} from '../../sim/lifeEngine';
import { formatClock, formatUsd } from '../../sim/storage';
import { LifeSimState } from '../../sim/types';
import { soundEngine } from '../../game/sound';

interface LifeHubAppProps {
  state: LifeSimState;
  initialTab?: 'assets' | 'career' | 'friends' | 'loans';
  onUpdateState: (updater: (prev: LifeSimState) => LifeSimState) => void;
  onSleepNextDay: () => void;
}

const HOUSING_LABELS: Record<number, string> = {
  5: 'ระดับ 5 — คฤหาสน์ริมทะเล (Billionaire Mansion)',
  4: 'ระดับ 4 — เพนต์เฮาส์หรู (Luxury Penthouse)',
  3: 'ระดับ 3 — คอนโดมาตรฐานกลางเมือง',
  2: 'ระดับ 2 — อพาร์ตเมนต์เช่ารายเดือน',
  1: 'ระดับ 1 — ห้องเช่าโทรม (วิกฤตการเงิน)',
};

export const LifeHubApp: React.FC<LifeHubAppProps> = ({
  state,
  initialTab = 'assets',
  onUpdateState,
  onSleepNextDay,
}) => {
  const [tab, setTab] = useState<'assets' | 'career' | 'friends' | 'loans'>(initialTab);

  const runAction = (fn: (prev: LifeSimState) => LifeSimState) => {
    soundEngine.playChip();
    onUpdateState(fn);
  };

  return (
    <div className="flex flex-col gap-4 text-[#f5f0e6]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'assets' as const, label: 'ทรัพย์สิน & โรงรับจำนำ' },
            { id: 'career' as const, label: 'งานประจำ & ชีวิต' },
            { id: 'friends' as const, label: 'เพื่อน & ครอบครัว' },
            { id: 'loans' as const, label: 'ธนาคาร · นอกระบบ · ข้อความ' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer ${
                tab === item.id
                  ? 'bg-[#d4af37] text-[#0b0f15]'
                  : 'bg-[#151c27] text-[#cbd5e1] hover:bg-[#1e293b]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="text-xs text-[#94a3b8]">
          ที่อยู่อาศัยปัจจุบัน: <span className="text-[#e6c767] font-semibold">{HOUSING_LABELS[state.housingTier]}</span>
        </div>
      </div>

      {/* TAB 1: TANGIBLE ASSETS & PAWN SHOP */}
      {tab === 'assets' && (
        <div className="flex flex-col gap-3">
          <p className="text-xs text-[#94a3b8]">
            ทรัพย์สินที่คุณถือครองจะปรากฏเป็นโมเดล 3D บนชั้นวางในห้องจริง — สามารถจำนำเพื่อรับเงินสดด่วน 65% (ต้องไถ่ถอนใน 10 วัน) หรือขายขาด (รับ 92%) หากขายคอนโดสภาพห้อง 3D จะถูกลดระดับทันที
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {state.assets.map((a) => (
              <div
                key={a.id}
                className="bg-[#111722] border border-white/10 rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-bold text-sm">{a.nameTh}</h4>
                    <span className="font-mono-num font-bold text-sm text-[#e6c767]">
                      {formatUsd(a.marketValue)}
                    </span>
                  </div>
                  <p className="text-xs text-[#94a3b8] mt-1">{a.subtitleTh}</p>
                  <div className="mt-2 text-xs font-mono-num">
                    {a.status === 'owned' && (
                      <span className="text-emerald-400 font-semibold">
                        สถานะ: ถือครองอยู่บนชั้นวาง 3D
                        {a.weeklyUpkeep > 0 ? ` · ค่าดูแล ${formatUsd(a.weeklyUpkeep)}/สัปดาห์` : ''}
                      </span>
                    )}
                    {a.status === 'pawned' && (
                      <span className="text-amber-400 font-semibold">
                        จำนำอยู่ · ยอดไถ่ถอน {formatUsd(a.pawnPrincipal)} · ครบกำหนดวันที่ {a.pawnDueDay}
                      </span>
                    )}
                    {a.status === 'sold' && (
                      <span className="text-[#94a3b8]">สถานะ: ยังไม่ได้ถือครอง (ซื้อเพิ่มได้)</span>
                    )}
                    {a.status === 'seized' && (
                      <span className="text-rose-400 font-semibold">
                        สถานะ: หลุดจำนำ / ถูกยึดไปแล้ว (ซื้อคืนใหม่ได้เต็มราคา)
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                  {a.status === 'owned' && (
                    <>
                      <button
                        type="button"
                        onClick={() => runAction((prev) => pawnTangibleAsset(prev, a.id))}
                        className="px-3 py-1.5 rounded-lg bg-amber-600/90 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer"
                      >
                        จำนำรับ {formatUsd(Math.round(a.marketValue * 0.65))}
                      </button>
                      <button
                        type="button"
                        onClick={() => runAction((prev) => sellTangibleAsset(prev, a.id))}
                        className="px-3 py-1.5 rounded-lg bg-rose-700/80 hover:bg-rose-600 text-white text-xs font-bold cursor-pointer"
                      >
                        ขายขาด {formatUsd(Math.round(a.marketValue * 0.92))}
                      </button>
                    </>
                  )}

                  {a.status === 'pawned' && (
                    <button
                      type="button"
                      onClick={() => runAction((prev) => redeemTangibleAsset(prev, a.id))}
                      disabled={state.cash < a.pawnPrincipal}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                    >
                      ไถ่ถอนคืน ({formatUsd(a.pawnPrincipal)})
                    </button>
                  )}

                  {(a.status === 'sold' || a.status === 'seized') && (
                    <button
                      type="button"
                      onClick={() => runAction((prev) => buyTangibleAsset(prev, a.id))}
                      disabled={state.cash < a.marketValue}
                      className="px-3.5 py-1.5 rounded-lg bg-[#d4af37] hover:bg-[#e5c252] disabled:opacity-40 text-[#0b0f15] text-xs font-bold cursor-pointer"
                    >
                      ซื้อเป็นเจ้าของ ({formatUsd(a.marketValue)})
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: CAREER & LIFE */}
      {tab === 'career' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[#111722] border border-white/10 rounded-xl p-4 flex flex-col gap-3">
            <div>
              <div className="text-xs text-[#94a3b8]">อาชีพการงานปัจจุบัน</div>
              <h4 className="text-lg font-bold mt-0.5">
                {state.career.employed ? state.career.titleTh : 'ว่างงาน (ถูกเลิกจ้าง)'}
              </h4>
              <div className="font-mono-num text-sm text-emerald-400 font-bold mt-1">
                เงินเดือนประจำ: {state.career.employed ? `${formatUsd(state.career.weeklySalary)} / สัปดาห์` : '$0'}
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-[#94a3b8]">ประสิทธิภาพการทำงาน (Performance)</span>
                  <span className="font-mono-num font-bold">{state.career.performance}%</span>
                </div>
                <div className="h-2 bg-[#0b0f15] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-sky-500"
                    style={{ width: `${state.career.performance}%` }}
                  />
                </div>
              </div>
              <div className="flex justify-between text-[#94a3b8]">
                <span>ใบเตือนจาก HR</span>
                <span className="font-mono-num font-bold text-rose-400">{state.career.warnings} / 2</span>
              </div>
              <div className="flex justify-between text-[#94a3b8]">
                <span>เงินเดือนสะสมทั้งหมด</span>
                <span className="font-mono-num text-emerald-400">{formatUsd(state.totalSalaryEarned)}</span>
              </div>
              <div className="flex justify-between text-[#94a3b8]">
                <span>รายได้ปันผล Passive สะสม</span>
                <span className="font-mono-num text-[#e6c767]">{formatUsd(state.totalPassiveEarned)}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => runAction((prev) => performWorkShift(prev))}
                disabled={!state.career.employed || state.career.workedToday || state.energy < 22}
                className="flex-1 py-2.5 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
              >
                {state.career.workedToday
                  ? 'ทำงานวันนี้ครบแล้ว'
                  : `ทำงานรับค่าจ้างวันนี้ (+$${Math.max(45, Math.round((state.career.weeklySalary / 5) * 1.1)).toLocaleString('en-US')} +8% ผลงาน)`}
              </button>
              <button
                type="button"
                onClick={onSleepNextDay}
                className="py-2.5 px-4 rounded-lg bg-[#d4af37] hover:bg-[#e5c252] text-[#0b0f15] text-xs font-bold cursor-pointer"
              >
                นอนข้ามวัน
              </button>
            </div>
          </div>

          <div className="bg-[#111722] border border-white/10 rounded-xl p-4 flex flex-col gap-3">
            <h4 className="text-sm font-bold">สุขภาพจิต & เครดิตทางการเงิน</h4>
            <div className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-[#94a3b8]">พลังงาน (Energy)</span>
                  <span className="font-mono-num font-bold text-emerald-400">{state.energy}%</span>
                </div>
                <div className="h-2 bg-[#0b0f15] rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-500" style={{ width: `${state.energy}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-[#94a3b8]">ความเครียดสะสม (Stress)</span>
                  <span className="font-mono-num font-bold text-rose-400">{state.stress}%</span>
                </div>
                <div className="h-2 bg-[#0b0f15] rounded-full overflow-hidden">
                  <div className="h-full bg-rose-500" style={{ width: `${state.stress}%` }} />
                </div>
              </div>
              <div className="flex justify-between pt-2 border-t border-white/10">
                <span className="text-[#94a3b8]">เครดิตสกอร์ธนาคาร (Credit Score)</span>
                <span className="font-mono-num font-bold text-[#e6c767]">{state.creditScore} / 850</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94a3b8]">มูลค่าสุทธิสูงสุดที่เคยทำได้ (Peak NW)</span>
                <span className="font-mono-num font-bold">{formatUsd(state.peakNetWorth)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94a3b8]">กำไร/ขาดทุนสะสมจากคาสิโน 24 เกม</span>
                <span
                  className={`font-mono-num font-bold ${
                    state.casinoStats.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatUsd(state.casinoStats.netProfit, true)} ({state.casinoStats.roundsPlayed} รอบ)
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: FRIENDS & FAMILY TRUST METER */}
      {tab === 'friends' && (
        <div className="flex flex-col gap-3">
          <p className="text-xs text-[#94a3b8]">
            สามารถโทรยืมเงินเพื่อนและครอบครัวได้แบบดอกเบี้ย 0% แต่ทุกครั้งที่ยืมค่าความเชื่อใจจะลดลง และหากเบี้ยวหนี้เกินกำหนด พวกเขาจะค่อยๆ ตัดขาดจากคุณ
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {state.friends.map((f) => {
              const avail = Math.max(
                0,
                Math.round((f.maxBorrow * f.trust) / 100) - f.loanOutstanding
              );
              return (
                <div
                  key={f.id}
                  className="bg-[#111722] border border-white/10 rounded-xl p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-bold text-sm">{f.nameTh}</h4>
                      <span
                        className={`text-[11px] font-bold ${
                          f.status === 'good'
                            ? 'text-emerald-400'
                            : f.status === 'strained'
                              ? 'text-amber-400'
                              : 'text-rose-400'
                        }`}
                      >
                        {f.status === 'good' ? 'ไว้ใจดี' : f.status === 'strained' ? 'เริ่มระแวง' : 'ตัดขาด'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#94a3b8] mt-1">{f.relationTh}</p>

                    <div className="mt-3">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-[#94a3b8]">ความเชื่อใจ (Trust)</span>
                        <span className="font-mono-num font-bold">{f.trust}%</span>
                      </div>
                      <div className="h-1.5 bg-[#0b0f15] rounded-full overflow-hidden">
                        <div
                          className={`h-full ${
                            f.trust > 50 ? 'bg-emerald-500' : f.trust > 20 ? 'bg-amber-500' : 'bg-rose-500'
                          }`}
                          style={{ width: `${f.trust}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-3 text-xs font-mono-num space-y-1">
                      <div className="flex justify-between">
                        <span className="text-[#94a3b8]">ค้างคืนอยู่</span>
                        <span className={f.loanOutstanding > 0 ? 'text-rose-400 font-bold' : 'text-[#cbd5e1]'}>
                          {formatUsd(f.loanOutstanding)}
                        </span>
                      </div>
                      {f.dueDay && (
                        <div className="flex justify-between">
                          <span className="text-[#94a3b8]">กำหนดคืน</span>
                          <span className="text-amber-400">วันที่ {f.dueDay}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-[#94a3b8]">วงเงินที่ยอมให้ยืมเพิ่ม</span>
                        <span className="text-[#e6c767]">{formatUsd(avail)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      disabled={f.status === 'cut_off' || avail < 500}
                      onClick={() => runAction((prev) => borrowFromFriend(prev, f.id, Math.min(2500, avail)))}
                      className="flex-1 py-1.5 px-2 rounded-lg bg-[#1d293b] hover:bg-[#2a3b55] disabled:opacity-35 text-xs font-bold cursor-pointer"
                    >
                      ยืม {formatUsd(Math.min(2500, avail))}
                    </button>
                    {f.loanOutstanding > 0 && (
                      <button
                        type="button"
                        disabled={state.cash <= 0}
                        onClick={() => runAction((prev) => repayFriend(prev, f.id, f.loanOutstanding))}
                        className="flex-1 py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-35 text-xs font-bold text-white cursor-pointer"
                      >
                        คืนเงินทั้งหมด
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: BANK LOANS, LOAN SHARKS & PHONE INBOX */}
      {tab === 'loans' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 flex flex-col gap-3">
            {/* Borrow Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-[#111722] border border-white/10 rounded-xl p-4 flex flex-col justify-between gap-3">
                <div>
                  <h4 className="font-bold text-sm text-sky-300">สินเชื่อธนาคารเมโทร</h4>
                  <p className="text-[11px] text-[#94a3b8] mt-1">
                    ดอกเบี้ย 0.8%/วัน · กำหนดชำระ 14 วัน · ต้องมีงานประจำและเครดิตสกอร์ ≥ 580 (ปัจจุบัน {state.creditScore})
                  </p>
                </div>
                <div className="flex gap-2">
                  {[10000, 25000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      disabled={state.creditScore < 580 || !state.career.employed}
                      onClick={() => runAction((prev) => takeLoan(prev, 'bank', amt))}
                      className="flex-1 py-2 rounded-lg bg-sky-700/80 hover:bg-sky-600 disabled:opacity-35 text-white text-xs font-bold cursor-pointer font-mono-num"
                    >
                      กู้ {formatUsd(amt)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-[#1a1114] border border-rose-500/35 rounded-xl p-4 flex flex-col justify-between gap-3">
                <div>
                  <h4 className="font-bold text-sm text-rose-400">เสี่ยหมี เงินด่วนนอกระบบ</h4>
                  <p className="text-[11px] text-[#cbd5e1] mt-1">
                    อนุมัติทันทีไม่เช็กเครดิต · ดอกเบี้ยโหดทบต้น 8.5%/วัน · ค้างเกิน 2 วันบุกยึดทรัพย์สินในห้อง 3D!
                  </p>
                </div>
                <div className="flex gap-2">
                  {[5000, 15000, 30000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => runAction((prev) => takeLoan(prev, 'shark', amt))}
                      className="flex-1 py-2 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-xs font-bold cursor-pointer font-mono-num"
                    >
                      +{formatUsd(amt)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Active Loans */}
            <div className="bg-[#111722] border border-white/10 rounded-xl p-4">
              <h4 className="text-sm font-bold mb-2.5">สัญญาหนี้สินคงค้าง ({state.loans.length})</h4>
              {state.loans.length === 0 ? (
                <p className="text-xs text-emerald-400">ยอดเยี่ยม! คุณยังไม่มีภาระหนี้ธนาคารหรือหนี้นอกระบบ</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {state.loans.map((l) => (
                    <div
                      key={l.id}
                      className="bg-[#0b0f15] border border-white/10 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className={`font-bold ${l.lenderType === 'shark' ? 'text-rose-400' : 'text-sky-300'}`}>
                          {l.lenderNameTh}
                        </div>
                        <div className="text-[11px] text-[#94a3b8] font-mono-num mt-0.5">
                          ยอดรวมดอก {formatUsd(l.balance)} · ครบกำหนดวันที่ {l.dueDay}
                          {l.missedDays > 0 ? ` (ค้างแล้ว ${l.missedDays} วัน!)` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={state.cash <= 0}
                          onClick={() => runAction((prev) => repayLoan(prev, l.id, Math.round(l.balance * 0.5)))}
                          className="px-2.5 py-1.5 rounded bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-semibold cursor-pointer"
                        >
                          จ่าย 50%
                        </button>
                        <button
                          type="button"
                          disabled={state.cash <= 0}
                          onClick={() => runAction((prev) => repayLoan(prev, l.id, l.balance))}
                          className="px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-35 text-white text-xs font-bold cursor-pointer"
                        >
                          ปิดหนี้
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Phone Messages Log */}
          <div className="lg:col-span-5 bg-[#111722] border border-white/10 rounded-xl p-4 flex flex-col">
            <h4 className="text-sm font-bold mb-2.5">กล่องข้อความโทรศัพท์ & ข่าวสาร</h4>
            <div className="flex flex-col gap-2 max-h-80 overflow-y-auto pr-1">
              {state.messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-lg p-2.5 border text-xs ${
                    m.urgent
                      ? 'bg-[#221216] border-rose-500/40'
                      : 'bg-[#0b0f15] border-white/10'
                  }`}
                >
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className={`font-bold ${m.urgent ? 'text-rose-300' : 'text-[#e6c767]'}`}>
                      {m.senderTh}
                    </span>
                    <span className="font-mono-num text-[#64748b]">
                      วันที่ {m.day} · {formatClock(m.hour)}
                    </span>
                  </div>
                  <p className="text-[#cbd5e1] leading-relaxed">{m.bodyTh}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
