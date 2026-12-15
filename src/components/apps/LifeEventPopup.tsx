import React from 'react';
import { LifeEventModalData } from '../../sim/types';

interface LifeEventPopupProps {
  event: LifeEventModalData;
  onChoose: (choiceId: string) => void;
}

export const LifeEventPopup: React.FC<LifeEventPopupProps> = ({ event, onChoose }) => {
  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={event.titleTh}>
      <div className="w-full max-w-md rounded-2xl border-2 border-[#d4af37]/60 bg-[#0e1522] p-5 text-[#f5f0e6] shadow-2xl space-y-4">
        <div className="space-y-1">
          <span className="inline-block px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-extrabold uppercase tracking-wider">
            เหตุการณ์สุ่มประจำวัน (BitLife Event)
          </span>
          <h3 className="font-display text-lg font-extrabold text-white">{event.titleTh}</h3>
          <p className="text-xs sm:text-sm text-[#cbd5e1] leading-relaxed">{event.bodyTh}</p>
        </div>

        <div className="flex flex-col gap-2">
          {event.choices.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => onChoose(ch.id)}
              className="w-full text-left rounded-xl border border-white/15 bg-[#152133] hover:border-[#d4af37] hover:bg-[#1c2c44] px-3.5 py-2.5 transition cursor-pointer"
            >
              <div className="text-xs sm:text-sm font-extrabold text-[#fde68a]">{ch.labelTh}</div>
              <div className="text-[11px] text-[#94a3b8] mt-0.5">{ch.hintTh}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
