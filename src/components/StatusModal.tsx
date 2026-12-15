import React from 'react';
import { formatChips, SalonPersistState } from '../game/storage';

interface StatusModalProps {
  mode: 'paused' | 'gameover';
  stats: SalonPersistState;
  onResume: () => void;
  onRefillChips: () => void;
  onBackToTitle: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  mode,
  stats,
  onResume,
  onRefillChips,
  onBackToTitle,
}) => {
  const isBankrupt = mode === 'gameover';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="salon-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#D4AF37]/45 bg-[#10161D] p-6 sm:p-7 shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
        <div className="text-center">
          <h2
            id="salon-modal-title"
            className="font-display text-2xl font-bold text-[#E6C767] tracking-wide"
          >
            {isBankrupt ? 'ชิปหมดโต๊ะแล้ว' : 'พักโต๊ะเกม'}
          </h2>
          <p className="mt-1.5 text-sm text-[#C8BEAA]">
            {isBankrupt
              ? 'รับชิปจำลองฟรีได้ทันที เพื่อกลับเข้าสู่โต๊ะเกมต่อ'
              : 'สรุปสถิติการเล่นรอบปัจจุบันของคุณ'}
          </p>
        </div>

        {/* 3 Clean Tabular Stat Readouts */}
        <div className="mt-6 grid grid-cols-3 gap-3 border-y border-[#D4AF37]/20 py-4 text-center">
          <div>
            <div className="text-[11px] text-[#A89F8D]">ชิปคงเหลือ</div>
            <div className="mt-1 font-mono-num text-lg font-bold text-[#F5F0E6]">
              {formatChips(stats.bankroll)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#A89F8D]">จำนวนตาที่เล่น</div>
            <div className="mt-1 font-mono-num text-lg font-bold text-[#F5F0E6]">
              {formatChips(stats.roundsPlayed)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#A89F8D]">กำไร/ขาดทุน</div>
            <div
              className={`mt-1 font-mono-num text-lg font-bold ${
                stats.netProfit > 0
                  ? 'text-[#34D399]'
                  : stats.netProfit < 0
                  ? 'text-[#F87171]'
                  : 'text-[#F5F0E6]'
              }`}
            >
              {stats.netProfit > 0
                ? `+${formatChips(stats.netProfit)}`
                : formatChips(stats.netProfit)}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col gap-2.5">
          {isBankrupt ? (
            <button
              type="button"
              data-start="true"
              onClick={onRefillChips}
              className="w-full py-3 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-bold hover:bg-[#E2C258] transition-colors cursor-pointer"
            >
              รับชิปฟรี +10,000 ชิป
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onResume}
                className="w-full py-3 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-bold hover:bg-[#E2C258] transition-colors cursor-pointer"
              >
                เล่นต่อ
              </button>
              <button
                type="button"
                onClick={onRefillChips}
                className="w-full py-2.5 rounded-lg border border-[#D4AF37]/40 bg-[#16202A] text-sm font-semibold text-[#FDE68A] hover:bg-[#1E2B38] transition-colors cursor-pointer"
              >
                เติมชิปฟรี +10,000
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onBackToTitle}
            className="w-full py-2.5 rounded-lg border border-white/10 bg-transparent text-sm font-medium text-[#C8BEAA] hover:text-[#F5F0E6] hover:bg-white/5 transition-colors cursor-pointer"
          >
            กลับหน้าหลัก
          </button>
        </div>
      </div>
    </div>
  );
};
