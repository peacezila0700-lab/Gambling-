import React, { useState } from 'react';
import {
  adoptPet,
  applyForJob,
  askOutCandidate,
  buyVehicle,
  clearWantedPayAndSpray,
  commitCrime,
  creditCardCashAdvance,
  CRIME_CATALOG,
  DATING_CANDIDATES,
  EDUCATION_CATALOG,
  enrollEducation,
  hireLawyerForPrison,
  interactWithPartner,
  JOB_CATALOG,
  LIFESTYLE_ACTIVITIES,
  payCreditCard,
  payTaxOwed,
  performLifestyleActivity,
  prisonAction,
  sellVehicle,
  VEHICLE_CATALOG,
} from '../../sim/bitlifeEngine';
import { computeNetWorth } from '../../sim/lifeEngine';
import { formatUsd } from '../../sim/storage';
import { LifeSimState } from '../../sim/types';

export type CityTabId = 'lifestyle' | 'romance' | 'career' | 'crime' | 'garage';

interface LifestyleCityAppProps {
  state: LifeSimState;
  initialTab?: CityTabId;
  onUpdateState: (next: LifeSimState) => void;
  onOpenCity3D: () => void;
}

export const LifestyleCityApp: React.FC<LifestyleCityAppProps> = ({
  state,
  initialTab = 'lifestyle',
  onUpdateState,
  onOpenCity3D,
}) => {
  const [tab, setTab] = useState<CityTabId>(initialTab);
  const [feedback, setFeedback] = useState<string>('');
  const netWorth = computeNetWorth(state);

  const runWithFeedback = (res: { state: LifeSimState; message: string }) => {
    onUpdateState(res.state);
    setFeedback(res.message);
  };

  return (
    <div className="flex flex-col gap-4 text-[#f5f0e6]">
      {/* BitLife 6 Core Stats Bar */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {[
          { label: '❤️ สุขภาพ', val: state.stats.health, tone: state.stats.health < 35 ? 'text-rose-400' : 'text-emerald-400' },
          { label: '🧠 ฉลาด', val: state.stats.smarts, tone: 'text-sky-400' },
          { label: '✨ เสน่ห์', val: state.stats.looks, tone: 'text-fuchsia-400' },
          { label: '😊 ความสุข', val: state.stats.happiness, tone: 'text-amber-300' },
          { label: '🏆 ชื่อเสียง', val: state.stats.reputation, tone: 'text-indigo-300' },
          { label: '🍜 อิ่มท้อง', val: state.stats.hunger, tone: state.stats.hunger < 25 ? 'text-rose-400' : 'text-emerald-300' },
        ].map((st) => (
          <div key={st.label} className="rounded-lg border border-white/10 bg-[#101824] px-2.5 py-2">
            <div className="text-[10px] text-[#94a3b8] font-semibold">{st.label}</div>
            <div className={`font-mono-num text-sm font-extrabold ${st.tone}`}>{st.val}%</div>
          </div>
        ))}
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['lifestyle', '🍽️ กิน · เที่ยว · ผับ · สุขภาพ'],
              ['romance', '❤️ ความรัก & หาคู่'],
              ['career', '🎓 เรียน & สมัครงาน'],
              ['crime', '🔫 โลกมืด · คุก · ภาษี · บัตรเครดิต'],
              ['garage', '🚗 โชว์รูมรถ & โรงรถ'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setFeedback('');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === id
                  ? 'bg-[#d4af37] text-[#0b0f15]'
                  : 'bg-[#131d2b] text-[#cbd5e1] border border-white/10 hover:bg-[#1a2739]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onOpenCity3D}
          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
        >
          🏙️ ออกไปขับรถในเมือง 3D →
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-950/40 px-4 py-2.5 text-xs sm:text-sm font-semibold text-amber-100">
          {feedback}
        </div>
      )}

      {/* ==================== TAB 1: LIFESTYLE (DINING, TRAVEL, NIGHTLIFE, SELF-CARE & PETS) ==================== */}
      {tab === 'lifestyle' && (
        <div className="flex flex-col gap-4">
          {(['dining', 'travel', 'nightlife', 'selfcare'] as const).map((cat) => {
            const title =
              cat === 'dining'
                ? '🍽️ ร้านอาหาร & โอมากาเสะ (เติมความอิ่ม & พลังงาน)'
                : cat === 'travel'
                ? '✈️ ท่องเที่ยวพักผ่อน (ล้างความเครียด & อาการหัวร้อน Tilt)'
                : cat === 'nightlife'
                ? '🥂 บาร์ & ไนต์คลับ VIP (ปาร์ตี้ เพิ่มชื่อเสียง)'
                : '💪 ฟิตเนส · สปา · คลินิกความงาม · โรงพยาบาล';
            const items = LIFESTYLE_ACTIVITIES.filter((a) => a.category === cat);
            return (
              <div key={cat} className="space-y-2">
                <h3 className="text-xs font-extrabold text-[#e6c767]">{title}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {items.map((act) => (
                    <div
                      key={act.id}
                      className="rounded-xl border border-white/10 bg-[#111926] p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white">{act.nameTh}</div>
                        <div className="text-[11px] text-[#94a3b8] mt-0.5">{act.descTh}</div>
                      </div>
                      <button
                        type="button"
                        disabled={state.cash < act.cost || state.crime.inPrisonDays > 0}
                        onClick={() => runWithFeedback(performLifestyleActivity(state, act.id))}
                        className="shrink-0 px-3 py-2 rounded-lg bg-[#d4af37] hover:bg-[#e5c14b] text-[#0b0f15] font-mono-num text-xs font-extrabold disabled:opacity-35 cursor-pointer"
                      >
                        {formatUsd(act.cost)}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          {/* Pets */}
          <div className="rounded-xl border border-white/10 bg-[#111926] p-3.5">
            <div className="text-xs font-extrabold text-[#e6c767] mb-2">
              🐾 รับเลี้ยงสัตว์เลี้ยงคลายเหงา (เพิ่มความสุขทุกวัน · ค่าอาหาร $45/สัปดาห์)
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { name: '🐕 น้องคอร์กี้', cost: 450 },
                { name: '🐈 แมวบริติชชอร์ตแฮร์', cost: 650 },
                { name: '🐕‍🦺 น้องชิบะอินุ', cost: 800 },
              ].map((pet) => {
                const owned = state.pets.includes(pet.name);
                return (
                  <button
                    key={pet.name}
                    type="button"
                    disabled={owned || state.cash < pet.cost}
                    onClick={() => {
                      onUpdateState(adoptPet(state, pet.name, pet.cost));
                      setFeedback(`รับเลี้ยง ${pet.name} เข้าห้องพักแล้ว! ความสุขเพิ่มขึ้นทันที`);
                    }}
                    className={`px-3 py-2 rounded-lg text-xs font-bold border cursor-pointer disabled:opacity-45 ${
                      owned
                        ? 'bg-emerald-950 border-emerald-500/50 text-emerald-300'
                        : 'bg-[#172232] border-white/15 text-white hover:border-amber-400'
                    }`}
                  >
                    {owned ? `${pet.name} (เลี้ยงอยู่)` : `รับเลี้ยง ${pet.name} (${formatUsd(pet.cost)})`}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: ROMANCE, DATING & MARRIAGE ==================== */}
      {tab === 'romance' && (
        <div className="flex flex-col gap-4">
          {state.partner ? (
            <div className="rounded-2xl border border-fuchsia-500/40 bg-[#1a1224] p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-base font-extrabold text-white">
                    {state.partner.married ? '💍 คู่สมรส: ' : '❤️ แฟนปัจจุบัน: '}
                    {state.partner.nameTh}
                  </div>
                  <div className="text-xs text-fuchsia-200/80">
                    {state.partner.occupationTh} · เสน่ห์ {state.partner.looks} ·{' '}
                    {state.partner.married
                      ? state.partner.hasPrenup
                        ? 'แต่งงานแล้ว (มีสัญญาก่อนสมรส)'
                        : 'แต่งงานแล้ว (สินสมรส 50/50)'
                      : `คบกันตั้งแต่วันที่ ${state.partner.metDay}`}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-[#cbd5e1]">ระดับความรัก (Affection)</div>
                  <div className="font-mono-num text-xl font-black text-fuchsia-300">
                    {state.partner.affection}%
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => runWithFeedback(interactWithPartner(state, 'dinner_date'))}
                  className="px-3.5 py-2.5 rounded-xl bg-[#271b36] hover:bg-[#342347] border border-fuchsia-400/30 text-xs font-bold text-white cursor-pointer"
                >
                  🍷 พาไปดินเนอร์หรู (-$250)
                </button>
                <button
                  type="button"
                  onClick={() => runWithFeedback(interactWithPartner(state, 'gift'))}
                  className="px-3.5 py-2.5 rounded-xl bg-[#271b36] hover:bg-[#342347] border border-amber-400/30 text-xs font-bold text-amber-200 cursor-pointer"
                >
                  🎁 เปย์กระเป๋าแบรนด์เนม (-$1,500)
                </button>
                <button
                  type="button"
                  onClick={() => runWithFeedback(interactWithPartner(state, 'romantic_night'))}
                  className="px-3.5 py-2.5 rounded-xl bg-fuchsia-700 hover:bg-fuchsia-600 border border-fuchsia-300/50 text-xs font-extrabold text-white cursor-pointer"
                >
                  ✨ ชวนกลับห้อง / ใช้เวลาส่วนตัวโรแมนติก
                </button>
                {!state.partner.married && (
                  <>
                    <button
                      type="button"
                      onClick={() => runWithFeedback(interactWithPartner(state, 'propose'))}
                      className="px-3.5 py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#e5c14b] text-[#0b0f15] text-xs font-extrabold cursor-pointer"
                    >
                      💍 ขอแต่งงาน (-$6,500)
                    </button>
                    <button
                      type="button"
                      onClick={() => runWithFeedback(interactWithPartner(state, 'propose_prenup'))}
                      className="px-3.5 py-2.5 rounded-xl bg-[#182538] hover:bg-[#22344d] border border-sky-400/40 text-sky-200 text-xs font-bold cursor-pointer"
                    >
                      📜 ขอแต่งงาน + สัญญาก่อนสมรส (-$6,500)
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => runWithFeedback(interactWithPartner(state, 'divorce'))}
                  className="px-3.5 py-2.5 rounded-xl bg-rose-950 hover:bg-rose-900 border border-rose-500/40 text-rose-200 text-xs font-bold cursor-pointer"
                >
                  💔 {state.partner.married ? 'ฟ้องหย่า (ระวังแบ่งทรัพย์สิน!)' : 'บอกเลิก'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="text-xs text-[#cbd5e1]">
                คุณยังโสดอยู่ — ลองชวนเดทจากแอปหาคู่ (ค่าเดทแรก $150 · โอกาสจีบติดขึ้นอยู่กับเสน่ห์ รถยนต์ และทรัพย์สินสุทธิของคุณ)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {DATING_CANDIDATES.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-white/10 bg-[#121a27] p-3.5 flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-extrabold text-white">{c.nameTh}</span>
                        <span className="text-xs font-mono-num text-fuchsia-300">✨ {c.looks}</span>
                      </div>
                      <div className="text-[11px] text-[#94a3b8] mt-0.5">{c.occupationTh}</div>
                      <p className="text-xs text-[#cbd5e1] mt-1.5">{c.bioTh}</p>
                      <div className="text-[10px] text-amber-200/80 mt-1">
                        สเปกแนะนำ: เสน่ห์ {c.minLooksReq}+ · ทรัพย์สิน {formatUsd(c.minNetWorthReq)}+
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={state.cash < 150 || state.crime.inPrisonDays > 0}
                      onClick={() => runWithFeedback(askOutCandidate(state, c.id, netWorth))}
                      className="w-full py-2 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-extrabold disabled:opacity-35 cursor-pointer"
                    >
                      💌 ชวนออกเดท ($150)
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: EDUCATION & JOB LADDER ==================== */}
      {tab === 'career' && (
        <div className="flex flex-col gap-4">
          {/* Active Study Banner */}
          <div className="rounded-xl border border-sky-500/30 bg-[#0f1c2e] p-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs text-sky-300 font-bold">
                งานปัจจุบัน: {state.career.employed ? `${state.career.titleTh} (${formatUsd(state.career.weeklySalary)}/สัปดาห์)` : 'ว่างงาน'}
              </div>
              <div className="text-[11px] text-[#94a3b8] mt-0.5">
                วุฒิที่เรียนจบแล้ว: {state.education.completedIds.length > 0 ? state.education.completedIds.length + ' หลักสูตร' : 'ยังไม่มีวุฒิเสริม'}
                {state.education.activeCourseId
                  ? ` · กำลังเรียนอยู่ (เหลือ ${state.education.daysRemaining} วัน)`
                  : ''}
              </div>
            </div>
          </div>

          {/* Education Catalog */}
          <div className="space-y-2">
            <h3 className="text-xs font-extrabold text-[#e6c767]">🎓 เรียนต่อ & คอร์สอัปสกิล (เพิ่ม Smarts และปลดล็อกงานแพง)</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {EDUCATION_CATALOG.map((edu) => {
                const done = state.education.completedIds.includes(edu.id);
                const studying = state.education.activeCourseId === edu.id;
                return (
                  <div
                    key={edu.id}
                    className="rounded-xl border border-white/10 bg-[#111926] p-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs sm:text-sm font-bold text-white">{edu.nameTh}</div>
                      <div className="text-[11px] text-[#94a3b8]">
                        {edu.unlocksHintTh} · ใช้เวลา {edu.days} วัน · ฉลาด +{edu.smartsGain}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={done || Boolean(state.education.activeCourseId) || state.cash < edu.cost || state.crime.inPrisonDays > 0}
                      onClick={() => {
                        onUpdateState(enrollEducation(state, edu.id));
                        setFeedback(`ลงทะเบียนเรียน "${edu.nameTh}" เรียบร้อย! อีก ${edu.days} วันจะเรียนจบ`);
                      }}
                      className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer disabled:opacity-40 ${
                        done
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/40'
                          : studying
                          ? 'bg-sky-900 text-sky-200'
                          : 'bg-[#d4af37] text-[#0b0f15]'
                      }`}
                    >
                      {done ? 'จบแล้ว ✓' : studying ? `เรียน (${state.education.daysRemaining}d)` : formatUsd(edu.cost)}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Job Ladder */}
          <div className="space-y-2">
            <h3 className="text-xs font-extrabold text-[#e6c767]">💼 ตลาดแรงงาน (ตั้งแต่งานราคาถูก ล้างจาน-ไรเดอร์ จนถึง ศัลยแพทย์ & CEO)</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {JOB_CATALOG.map((job) => {
                const isCurrent = state.career.employed && state.career.jobId === job.id;
                return (
                  <div
                    key={job.id}
                    className="rounded-xl border border-white/10 bg-[#111926] p-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs sm:text-sm font-bold text-white">{job.titleTh}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-[#cbd5e1]">{job.tierLabelTh}</span>
                      </div>
                      <div className="text-[11px] text-emerald-300 font-mono-num font-bold mt-0.5">
                        {formatUsd(job.weeklySalary)}/สัปดาห์ · ต้องการ Smarts {job.minSmarts}+
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isCurrent || state.crime.inPrisonDays > 0}
                      onClick={() => runWithFeedback(applyForJob(state, job.id))}
                      className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer disabled:opacity-45 ${
                        isCurrent ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/40' : 'bg-sky-600 hover:bg-sky-500 text-white'
                      }`}
                    >
                      {isCurrent ? 'ทำอยู่ ✓' : 'สมัครงาน'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: UNDERWORLD, CRIME, PRISON, TAX & CREDIT CARD ==================== */}
      {tab === 'crime' && (
        <div className="flex flex-col gap-4">
          {/* Prison Alert Box if Jailed */}
          {state.crime.inPrisonDays > 0 && (
            <div className="rounded-2xl border-2 border-rose-500 bg-rose-950/60 p-4 space-y-3">
              <div className="text-base font-extrabold text-rose-200">
                ⛓️ คุณกำลังถูกจำคุก! เหลือโทษอีก {state.crime.inPrisonDays} วัน
              </div>
              <p className="text-xs text-rose-100/80">
                กดปุ่มนอนข้ามวันเพื่อนับวันพ้นโทษ หรือจ้างทนายความยื่นประกันตัว / แอบแหกคุก!
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => runWithFeedback(hireLawyerForPrison(state, 'bail'))}
                  className="px-3.5 py-2 rounded-lg bg-amber-500 text-black text-xs font-extrabold cursor-pointer"
                >
                  ⚖️ จ้างทนายทั่วไป ($2,800 · โอกาส 45%)
                </button>
                <button
                  type="button"
                  onClick={() => runWithFeedback(hireLawyerForPrison(state, 'top_lawyer'))}
                  className="px-3.5 py-2 rounded-lg bg-[#d4af37] text-black text-xs font-extrabold cursor-pointer"
                >
                  👔 จ้างทนายเบอร์ 1 ($12,000 · โอกาส 88%)
                </button>
                <button
                  type="button"
                  onClick={() => runWithFeedback(prisonAction(state, 'workout'))}
                  className="px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  🏋️ ออกกำลังกายในเรือนจำ (+สุขภาพ)
                </button>
                <button
                  type="button"
                  onClick={() => runWithFeedback(prisonAction(state, 'escape'))}
                  className="px-3.5 py-2 rounded-lg bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  🏃 เสี่ยงแหกคุก! (28% หลุด · พลาดโดน +5 วัน)
                </button>
              </div>
            </div>
          )}

          {/* Status Strip: Wanted Stars, Mafia Respect, Tax & Credit Card */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-rose-500/30 bg-[#1a1116] p-3 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-rose-200">ดาวตำรวจ & บารมีแก๊ง</div>
                <div className="text-sm font-extrabold text-white mt-0.5">
                  {'⭐'.repeat(state.crime.wantedLevel) || 'ใสสะอาด (0⭐)'} · แก๊ง {state.crime.mafiaRespect}
                </div>
              </div>
              {state.crime.wantedLevel > 0 && (
                <button
                  type="button"
                  disabled={state.cash < 600}
                  onClick={() => {
                    onUpdateState(clearWantedPayAndSpray(state, 600));
                    setFeedback('จ่ายเงินติดสินบน/พ่นสีรถ ลบดาวตำรวจเป็น 0⭐ แล้ว!');
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-extrabold disabled:opacity-35 cursor-pointer"
                >
                  ลบดาว $600
                </button>
              )}
            </div>

            <div className="rounded-xl border border-amber-500/30 bg-[#181611] p-3 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-amber-200">ภาษีค้างชำระ (กรมสรรพากร)</div>
                <div className="font-mono-num text-sm font-extrabold text-amber-300 mt-0.5">
                  {formatUsd(state.crime.taxOwed)}
                </div>
              </div>
              <button
                type="button"
                disabled={state.crime.taxOwed <= 0 || state.cash < state.crime.taxOwed}
                onClick={() => runWithFeedback(payTaxOwed(state))}
                className="px-2.5 py-1.5 rounded-lg bg-[#d4af37] text-black text-[11px] font-extrabold disabled:opacity-35 cursor-pointer"
              >
                จ่ายภาษี
              </button>
            </div>

            <div className="rounded-xl border border-sky-500/30 bg-[#101826] p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] text-sky-200">บัตรเครดิตกดเงินสด (3.2%/วัน)</div>
                <div className="font-mono-num text-xs font-extrabold text-white mt-0.5">
                  หนี้ {formatUsd(state.crime.creditCardBalance)} / วงเงิน {formatUsd(state.crime.creditCardLimit)}
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  disabled={state.crime.creditCardBalance >= state.crime.creditCardLimit}
                  onClick={() => {
                    onUpdateState(creditCardCashAdvance(state, 2000));
                    setFeedback('กดเงินสดบัตรเครดิต +$2,000 (ดอกเบี้ย 3.2%/วัน รีบจ่ายคืน!)');
                  }}
                  className="px-2 py-1 rounded bg-sky-600 text-white text-[10px] font-bold disabled:opacity-35 cursor-pointer"
                >
                  กด $2,000
                </button>
                {state.crime.creditCardBalance > 0 && (
                  <button
                    type="button"
                    disabled={state.cash <= 0}
                    onClick={() => {
                      onUpdateState(payCreditCard(state, state.crime.creditCardBalance));
                      setFeedback('ชำระหนี้บัตรเครดิตเรียบร้อย!');
                    }}
                    className="px-2 py-1 rounded bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                  >
                    ปิดยอด
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Crime Missions */}
          <div className="space-y-2">
            <h3 className="text-xs font-extrabold text-rose-300">🔫 ภารกิจโลกมืด & โจรกรรม (หรือออกไปขโมยรถสดๆ ในเมือง 3D!)</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {CRIME_CATALOG.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-rose-500/25 bg-[#151118] p-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold text-white">{c.nameTh}</div>
                    <div className="text-[11px] text-[#94a3b8] mt-0.5">{c.descTh}</div>
                    <div className="text-[10px] text-rose-300 font-mono-num mt-1">
                      รางวัล {formatUsd(c.minReward)}–{formatUsd(c.maxReward)} · สำเร็จ ~{Math.round(c.baseSuccess * 100)}% · โทษคุก {c.jailDaysIfCaught} วัน
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={state.crime.inPrisonDays > 0 || state.energy < c.energyCost}
                    onClick={() => runWithFeedback(commitCrime(state, c.id))}
                    className="shrink-0 px-3.5 py-2 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-xs font-extrabold disabled:opacity-35 cursor-pointer"
                  >
                    ลงมือ! (-{c.energyCost}⚡)
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 5: AUTO SHOWROOM & GARAGE ==================== */}
      {tab === 'garage' && (
        <div className="flex flex-col gap-4">
          <div className="space-y-2">
            <h3 className="text-xs font-extrabold text-[#e6c767]">🚘 โรงรถของคุณ (เลือกคันที่ต้องการขับในเมือง 3D หรือขายอู่มืด)</h3>
            {state.vehicles.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#111926] p-4 text-xs text-[#94a3b8]">
                ยังไม่มีรถในโรงรถ — ซื้อรถจากโชว์รูมด้านล่าง หรือขโมยรถในเมือง 3D มาเก็บได้เลย!
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {state.vehicles.map((v) => {
                  const active = state.activeVehicleId === v.id;
                  return (
                    <div
                      key={v.id}
                      className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${
                        active ? 'border-[#d4af37] bg-[#1b2217]' : 'border-white/10 bg-[#111926]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-5 h-5 rounded-full border border-white/40 shrink-0"
                          style={{ backgroundColor: v.colorHex }}
                        />
                        <div>
                          <div className="text-xs sm:text-sm font-bold text-white">{v.nameTh}</div>
                          <div className="text-[11px] text-[#94a3b8] font-mono-num">
                            Top Speed {Math.round(v.topSpeed * 4.8)} km/h · มูลค่า {formatUsd(v.value)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onUpdateState({ ...state, activeVehicleId: v.id })}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                            active ? 'bg-[#d4af37] text-black' : 'bg-[#1a2636] text-white'
                          }`}
                        >
                          {active ? 'คันหลัก ✓' : 'เลือกขับ'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const sold = sellVehicle(state, v.id, v.stolen);
                            onUpdateState(sold.state);
                            setFeedback(
                              `ขายรถ ${v.nameTh} ${v.stolen ? '(อู่มืด Chop Shop)' : '(เต็นท์รถ)'} รับเงินสด +${formatUsd(sold.proceeds)}`
                            );
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-900 hover:bg-rose-800 text-rose-100 text-[11px] font-bold cursor-pointer"
                        >
                          ขาย {v.stolen ? 'อู่มืด' : ''}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-extrabold text-[#e6c767]">🏎️ โชว์รูมรถหรู (ซื้อป้ายแดง เพิ่มเสน่ห์ & ความเร็วในเมือง 3D)</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {VEHICLE_CATALOG.map((car) => (
                <div
                  key={car.modelId}
                  className="rounded-xl border border-white/10 bg-[#111926] p-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-5 h-5 rounded-full border border-white/40" style={{ backgroundColor: car.colorHex }} />
                    <div>
                      <div className="text-xs sm:text-sm font-bold text-white">{car.nameTh}</div>
                      <div className="text-[11px] text-[#94a3b8] font-mono-num">
                        Top Speed {Math.round(car.topSpeed * 4.8)} km/h · เสน่ห์ +{Math.round(car.looksBonus * 0.5)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={state.cash < car.price}
                    onClick={() => {
                      onUpdateState(buyVehicle(state, car.modelId));
                      setFeedback(`ถอยรถป้ายแดง ${car.nameTh} เข้าโรงรถแล้ว! กดออกไปขับในเมือง 3D ได้เลย`);
                    }}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-[#d4af37] text-[#0b0f15] font-mono-num text-xs font-extrabold disabled:opacity-35 cursor-pointer"
                  >
                    {formatUsd(car.price)}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
