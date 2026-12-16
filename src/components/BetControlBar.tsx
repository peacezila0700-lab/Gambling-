import React from 'react';
import { formatChips } from '../game/storage';

interface BetControlBarProps {
  bet: number;
  bankroll: number;
  disabled?: boolean;
  presets?: readonly number[];
  onChangeBet: (nextBet: number) => void;
  minBet?: number;
  compact?: boolean;
}

const DEFAULT_PRESETS = [50, 100, 250, 500, 1000] as const;

export const BetControlBar: React.FC<BetControlBarProps> = ({
  bet,
  bankroll,
  disabled = false,
  presets = DEFAULT_PRESETS,
  onChangeBet,
  minBet = 10,
  compact = false,
}) => {
  const maxAllIn = Math.max(minBet, Math.floor(bankroll));
  const isAllIn = bankroll >= minBet && bet >= Math.floor(bankroll);

  const handleInputChange = (raw: string) => {
    const parsed = parseInt(raw.replace(/[^0-9]/g, ''), 10);
    if (Number.isNaN(parsed)) {
      onChangeBet(minBet);
      return;
    }
    onChangeBet(Math.max(1, Math.min(Math.max(minBet, Math.floor(bankroll)), parsed)));
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {presets.map((amt) => (
        <button
          key={amt}
          type="button"
          disabled={disabled}
          onClick={() => onChangeBet(amt)}
          className={`${compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'} rounded-lg font-mono-num font-bold cursor-pointer disabled:opacity-40 ${
            bet === amt
              ? 'bg-[#D4AF37] text-[#0B0F13]'
              : 'bg-[#121920] border border-white/15 text-[#E5DEC9] hover:border-[#D4AF37]/50'
          }`}
        >
          {formatChips(amt)}
        </button>
      ))}

      <div className="flex items-center rounded-lg border border-white/15 bg-[#0d141c] overflow-hidden">
        <span className="px-2 text-[11px] font-bold text-[#94a3b8]">฿</span>
        <input
          type="number"
          min={1}
          max={Math.max(1000000, Math.floor(bankroll))}
          value={bet}
          disabled={disabled}
          onChange={(e) => handleInputChange(e.target.value)}
          aria-label="กำหนดเงินเดิมพันเอง"
          className="w-20 sm:w-24 bg-transparent py-1 pr-2 font-mono-num text-xs font-bold text-[#FAF5E8] focus:outline-none disabled:opacity-50"
        />
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={() => onChangeBet(Math.max(minBet, Math.floor(bet / 2)))}
        className="px-2 py-1.5 rounded-lg bg-[#121920] border border-white/15 text-[11px] font-bold text-[#cbd5e1] hover:border-white/35 disabled:opacity-40 cursor-pointer"
        aria-label="ลดเดิมพันครึ่งหนึ่ง"
      >
        ½
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChangeBet(Math.min(maxAllIn, Math.max(minBet, bet * 2)))}
        className="px-2 py-1.5 rounded-lg bg-[#121920] border border-white/15 text-[11px] font-bold text-[#cbd5e1] hover:border-white/35 disabled:opacity-40 cursor-pointer"
        aria-label="เพิ่มเดิมพันสองเท่า"
      >
        2x
      </button>

      <button
        type="button"
        disabled={disabled || bankroll < minBet}
        onClick={() => onChangeBet(Math.floor(bankroll))}
        className={`px-3 py-1.5 rounded-lg text-xs font-extrabold tracking-wide border transition cursor-pointer disabled:opacity-35 ${
          isAllIn
            ? 'bg-rose-600 text-white border-rose-300 shadow-[0_0_12px_rgba(225,29,72,0.5)]'
            : 'bg-rose-950/90 text-rose-200 border-rose-500/70 hover:bg-rose-700 hover:text-white'
        }`}
      >
        ALL-IN
      </button>
    </div>
  );
};
