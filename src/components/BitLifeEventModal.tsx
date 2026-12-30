import React from 'react';
import { BitLifeDramaEvent } from '../types/game';

interface BitLifeEventModalProps {
  event: BitLifeDramaEvent;
  onChoose: (choiceId: string) => void;
}

const CATEGORY_META: Record<BitLifeDramaEvent['category'], { labelTh: string; colorClass: string }> = {
  career: { labelTh: 'การงาน & ออฟฟิศ', colorClass: 'bg-sky-500/20 text-sky-300 border-sky-400/40' },
  family: { labelTh: 'ครอบครัว & ญาติ', colorClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40' },
  money: { labelTh: 'การเงิน & กับดัก', colorClass: 'bg-amber-500/20 text-amber-300 border-amber-400/40' },
  love: { labelTh: 'ความรัก & โซเชียล', colorClass: 'bg-pink-500/20 text-pink-300 border-pink-400/40' },
  street: { labelTh: 'สายซิ่ง & ตำรวจ', colorClass: 'bg-violet-500/20 text-violet-300 border-violet-400/40' },
  health: { labelTh: 'สุขภาพ & ใจ', colorClass: 'bg-rose-500/20 text-rose-300 border-rose-400/40' },
};

export const BitLifeEventModal: React.FC<BitLifeEventModalProps> = ({ event, onChoose }) => {
  const meta = CATEGORY_META[event.category] ?? CATEGORY_META.career;

  return (
    <div
      data-testid="bitlife-drama-modal"
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 select-none"
    >
      <div className="w-full max-w-md rounded-3xl bg-[#0c1220] border border-white/15 shadow-2xl overflow-hidden">
        {/* Top Accent Header */}
        <div className="px-5 pt-5 pb-3 bg-gradient-to-b from-slate-800/70 to-transparent border-b border-white/10">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${meta.colorClass}`}>
              {meta.labelTh}
            </span>
            <span className="text-[10px] font-mono-num font-bold text-slate-400">
              เช้าวันที่ {event.day}
            </span>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-2xl shrink-0">
              {event.icon}
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white leading-snug">{event.titleTh}</h2>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{event.bodyTh}</p>
            </div>
          </div>
        </div>

        {/* Choices */}
        <div className="p-4 space-y-2.5">
          <div className="text-[10px] font-bold text-slate-400 tracking-wide uppercase px-1">
            คุณจะตัดสินใจอย่างไร?
          </div>
          {event.choices.map((choice, idx) => {
            const upfrontCost =
              (choice.cashDelta && choice.cashDelta < 0 ? Math.abs(choice.cashDelta) : 0) +
              (choice.bankDelta && choice.bankDelta < 0 ? Math.abs(choice.bankDelta) : 0);
            return (
              <button
                key={choice.choiceId}
                type="button"
                data-testid={`drama-choice-${idx}`}
                onClick={() => onChoose(choice.choiceId)}
                className="w-full text-left px-4 py-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.11] active:scale-[0.99] border border-white/10 hover:border-white/30 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-100 group-hover:text-white transition-colors">
                    {choice.labelTh}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {upfrontCost > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-white/8 border border-white/10 text-[10px] font-mono-num text-slate-300">
                        ฿{upfrontCost.toLocaleString('th-TH')}
                      </span>
                    )}
                    <span className="text-slate-500 group-hover:text-slate-200 text-xs">→</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
