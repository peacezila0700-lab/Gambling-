import React from 'react';
import { formatChips } from '../game/storage';

interface TitleScreenProps {
  bankroll: number;
  onStart: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({ bankroll, onStart }) => {
  return (
    <main className="relative w-full h-full min-h-screen overflow-hidden bg-[#0B0F13] flex flex-col justify-between">
      {/* Key-Art Backdrop */}
      <img
        src="/src/assets/images/title_bg_1797260090699.jpg"
        alt="โต๊ะคาสิโนหรูหราพร้อมชิป ไพ่ และวงล้อรูเล็ต"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-right opacity-95 select-none pointer-events-none"
      />
      {/* Left negative-space contrast scrim */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(8,11,15,0.96) 0%, rgba(8,11,15,0.88) 38%, rgba(8,11,15,0.28) 68%, rgba(8,11,15,0.18) 100%)',
        }}
      />

      {/* Top safe margin spacer */}
      <div className="relative z-10 h-6" />

      {/* Left-Third Title Emblem & Primary CTA */}
      <div className="relative z-10 max-w-7xl mx-auto w-full px-6 sm:px-12 lg:px-16 my-auto">
        <div className="max-w-md flex flex-col items-start gap-6">
          {/* Bespoke Inline SVG Royal Salon Crest & Wordmark */}
          <div className="flex flex-col items-start gap-4">
            <svg
              width="68"
              height="68"
              viewBox="0 0 72 72"
              aria-hidden="true"
              className="drop-shadow-[0_6px_18px_rgba(0,0,0,0.65)]"
            >
              <polygon
                points="36,4 64,20 64,52 36,68 8,52 8,20"
                fill="#11171E"
                stroke="#D4AF37"
                strokeWidth="2.5"
              />
              <polygon
                points="36,10 58,23 58,49 36,62 14,49 14,23"
                fill="none"
                stroke="#D4AF37"
                strokeWidth="1"
                opacity="0.55"
              />
              {/* Royal Crown & Spade Silhouette */}
              <path
                d="M22 44L20 27L29 34L36 22L43 34L52 27L50 44H22Z"
                fill="#D4AF37"
              />
              <rect x="22" y="46" width="28" height="4" rx="1.5" fill="#F5E6B3" />
            </svg>

            <div>
              <h1
                className="font-display text-4xl sm:text-5xl lg:text-[54px] font-bold tracking-wide text-[#FAF5E8] leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                ROYAL SALON
              </h1>
              <p className="mt-2 text-lg sm:text-xl font-semibold text-[#E6C767]">
                รอยัล ซาลอน · คาสิโนชิปจำลอง
              </p>
            </div>
          </div>

          {/* Unboxed Game Lineup */}
          <p className="text-sm sm:text-base text-[#D6CEBC] leading-relaxed">
            ไก่ข้ามถนน · เป่าลูกโป่ง · หมุนวงล้อดึงปลา · สล็อตทอยเหรียญ · Money Drop · Mines · Plinko · จุดโทษ · เกมเศรษฐี · สล็อต 4 ค่ายดัง
          </p>

          {/* Bankroll Readiness Line */}
          <div className="flex items-center gap-2.5 text-sm text-[#C8BEAA]">
            <span>ชิปเสมือนพร้อมเล่น</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num text-base font-bold text-[#F5F0E6]">
              {formatChips(bankroll)} ชิป
            </span>
          </div>

          {/* Primary Action CTA */}
          <div className="pt-1">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="px-9 py-3.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-base font-bold tracking-wide hover:bg-[#E4C55B] active:scale-[0.98] transition-all duration-150 shadow-[0_10px_28px_rgba(212,175,55,0.28)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FAF5E8] whitespace-nowrap cursor-pointer"
            >
              เข้าสู่โต๊ะเกม
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Safe Margin Control Hint */}
      <div className="relative z-10 w-full px-6 sm:px-12 lg:px-16 pb-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#A89F8D]">
        <span>Enter เข้าสู่ล็อบบี้ 16 เกม · 0 กลับล็อบบี้ · M ปิด/เปิดเสียง · Esc พักเกม</span>
        <span>เล่นด้วยชิปจำลองเพื่อความบันเทิงเท่านั้น ไม่มีเงินจริงเกี่ยวข้อง</span>
      </div>
    </main>
  );
};
