import React from 'react';

export const CHIP_VALUES = [50, 100, 500, 1000, 5000] as const;
export type ChipValue = number;

interface ChipPalette {
  outer: string;
  stripe: string;
  inner: string;
  text: string;
}

const CHIP_PALETTES: Record<number, ChipPalette> = {
  50: { outer: '#B91C1C', stripe: '#FAF7F0', inner: '#991B1B', text: '#FAF7F0' },
  100: { outer: '#1E293B', stripe: '#D4AF37', inner: '#0F172A', text: '#F8FAFC' },
  500: { outer: '#5B21B6', stripe: '#F5E6B3', inner: '#4C1D95', text: '#FAF7F0' },
  1000: { outer: '#B45309', stripe: '#FEF3C7', inner: '#92400E', text: '#FFFBEB' },
  5000: { outer: '#047857', stripe: '#FDE68A', inner: '#065F46', text: '#ECFDF5' },
};

const ALLIN_PALETTE: ChipPalette = {
  outer: '#E11D48',
  stripe: '#FDE047',
  inner: '#881337',
  text: '#FFFFFF',
};

export function formatChipShort(val: number): string {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1000) return `${Math.round(val / 100) / 10}K`;
  return String(val);
}

interface CasinoChipProps {
  value: ChipValue;
  labelOverride?: string;
  selected?: boolean;
  disabled?: boolean;
  size?: 'sm' | 'md';
  onClick?: () => void;
}

export const CasinoChip: React.FC<CasinoChipProps> = ({
  value,
  labelOverride,
  selected = false,
  disabled = false,
  size = 'md',
  onClick,
}) => {
  const palette = CHIP_PALETTES[value] ?? ALLIN_PALETTE;
  const dims = size === 'sm' ? 'w-10 h-10' : 'w-12 h-12 sm:w-13 sm:h-13';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={labelOverride ? `เลือกชิป ${labelOverride}` : `เลือกชิป ${value.toLocaleString('en-US')}`}
      aria-pressed={selected}
      className={`${dims} relative rounded-full transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37] ${
        selected
          ? '-translate-y-1.5 scale-105 shadow-[0_8px_18px_rgba(212,175,55,0.45)]'
          : 'hover:-translate-y-0.5 shadow-[0_4px_10px_rgba(0,0,0,0.45)]'
      } ${disabled ? 'opacity-35 cursor-not-allowed' : 'cursor-pointer'}`}
    >
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <circle cx="32" cy="32" r="30" fill={palette.outer} stroke="#0B0F13" strokeWidth="2" />
        {[0, 60, 120, 180, 240, 300].map((deg) => (
          <rect
            key={deg}
            x="29"
            y="2.5"
            width="6"
            height="7"
            rx="1.5"
            fill={palette.stripe}
            transform={`rotate(${deg} 32 32)`}
          />
        ))}
        <circle
          cx="32"
          cy="32"
          r="21"
          fill={palette.inner}
          stroke={selected ? '#FDE68A' : 'rgba(255,255,255,0.4)'}
          strokeWidth={selected ? '2.5' : '1.5'}
          strokeDasharray="4 2.5"
        />
        <text
          x="32"
          y="36.5"
          textAnchor="middle"
          fill={palette.text}
          fontSize={labelOverride ? '10.5' : '13'}
          fontWeight="800"
          fontFamily="JetBrains Mono, monospace"
        >
          {labelOverride ?? formatChipShort(value)}
        </text>
      </svg>
    </button>
  );
};

interface ChipTrayProps {
  selectedChip: ChipValue;
  onSelect: (chip: ChipValue) => void;
  bankroll: number;
  disabled?: boolean;
}

export const ChipTray: React.FC<ChipTrayProps> = ({
  selectedChip,
  onSelect,
  bankroll,
  disabled = false,
}) => {
  const allInAmount = Math.max(0, Math.floor(bankroll));
  const isAllInSelected = allInAmount > 0 && selectedChip === allInAmount && !CHIP_VALUES.includes(selectedChip as 50 | 100 | 500 | 1000 | 5000);

  return (
    <div className="flex flex-wrap items-center gap-2 sm:gap-2.5" role="group" aria-label="เลือกมูลค่าชิป">
      {CHIP_VALUES.map((val) => (
        <CasinoChip
          key={val}
          value={val}
          selected={selectedChip === val}
          disabled={disabled || bankroll < val}
          onClick={() => onSelect(val)}
        />
      ))}
      <CasinoChip
        value={allInAmount || 1}
        labelOverride="ALL-IN"
        selected={isAllInSelected}
        disabled={disabled || allInAmount < 10}
        onClick={() => onSelect(allInAmount)}
      />
    </div>
  );
};
