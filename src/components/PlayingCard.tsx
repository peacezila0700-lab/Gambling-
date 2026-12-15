import React from 'react';
import { Card, isRedSuit, SUIT_SYMBOL } from '../game/deck';

interface PlayingCardProps {
  card: Card;
  size?: 'sm' | 'md' | 'lg';
  highlighted?: boolean;
  dimmed?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PlayingCardProps['size']>, string> = {
  sm: 'w-14 h-20 rounded-md',
  md: 'w-[74px] h-[106px] sm:w-[82px] sm:h-[118px] rounded-lg',
  lg: 'w-[84px] h-[120px] sm:w-[96px] sm:h-[136px] rounded-lg',
};

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  size = 'md',
  highlighted = false,
  dimmed = false,
  className = '',
}) => {
  const red = isRedSuit(card.suit);
  const symbol = SUIT_SYMBOL[card.suit];

  if (card.faceDown) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} relative select-none overflow-hidden border border-[#D4AF37]/50 bg-[#7A131F] shadow-[0_8px_18px_rgba(0,0,0,0.45)] animate-card-deal ${className}`}
        aria-label="ไพ่คว่ำหน้า"
      >
        <div
          className="absolute inset-1.5 rounded-[4px] border border-[#D4AF37]/60"
          style={{
            backgroundImage:
              'repeating-linear-gradient(45deg, rgba(212,175,55,0.16) 0px, rgba(212,175,55,0.16) 2px, transparent 2px, transparent 7px), repeating-linear-gradient(-45deg, rgba(212,175,55,0.16) 0px, rgba(212,175,55,0.16) 2px, transparent 2px, transparent 7px)',
          }}
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-7 h-7 rounded-full border border-[#D4AF37]/80 bg-[#5C0D16] flex items-center justify-center">
            <span className="font-display text-xs font-bold text-[#E6C767]">R</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${SIZE_CLASSES[size]} relative select-none bg-[#FAF7F0] text-[#17191C] border shadow-[0_10px_22px_rgba(0,0,0,0.45)] animate-card-deal transition-transform duration-150 ${
        highlighted
          ? 'border-[#D4AF37] ring-2 ring-[#D4AF37] -translate-y-1.5'
          : 'border-[#D6CFC0]'
      } ${dimmed ? 'opacity-50' : 'opacity-100'} ${className}`}
      aria-label={`ไพ่ ${card.rank} ${card.suit}`}
    >
      {/* Top-left corner */}
      <div
        className={`absolute top-1.5 left-1.5 flex flex-col items-center leading-none ${
          red ? 'text-[#C81E2B]' : 'text-[#17191C]'
        }`}
      >
        <span className="font-mono-num font-bold text-sm sm:text-base tracking-tighter">
          {card.rank}
        </span>
        <span className="text-xs sm:text-sm -mt-0.5">{symbol}</span>
      </div>

      {/* Center pip / court emblem */}
      <div
        className={`absolute inset-0 flex items-center justify-center pointer-events-none ${
          red ? 'text-[#C81E2B]' : 'text-[#17191C]'
        }`}
      >
        {card.rank === 'J' || card.rank === 'Q' || card.rank === 'K' ? (
          <div className="flex flex-col items-center justify-center border border-[#D4AF37]/45 bg-[#F3ECD9]/70 rounded px-2 py-1">
            <span className="font-display text-lg sm:text-2xl font-bold leading-none">
              {card.rank}
            </span>
            <span className="text-sm sm:text-base leading-none mt-0.5">{symbol}</span>
          </div>
        ) : (
          <span className={size === 'sm' ? 'text-2xl' : 'text-3xl sm:text-4xl'}>
            {symbol}
          </span>
        )}
      </div>

      {/* Bottom-right corner */}
      <div
        className={`absolute bottom-1.5 right-1.5 flex flex-col items-center leading-none rotate-180 ${
          red ? 'text-[#C81E2B]' : 'text-[#17191C]'
        }`}
      >
        <span className="font-mono-num font-bold text-sm sm:text-base tracking-tighter">
          {card.rank}
        </span>
        <span className="text-xs sm:text-sm -mt-0.5">{symbol}</span>
      </div>
    </div>
  );
};
