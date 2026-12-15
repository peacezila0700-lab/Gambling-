import React from 'react';
import { SlotSymbolId } from '../game/slots';

interface SlotSymbolArtProps {
  symbol: SlotSymbolId;
  size?: number;
}

export const SlotSymbolArt: React.FC<SlotSymbolArtProps> = ({ symbol, size = 48 }) => {
  switch (symbol) {
    case 'wild':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <polygon
            points="32,6 39,22 57,24 43,36 47,54 32,45 17,54 21,36 7,24 25,22"
            fill="#F59E0B"
            stroke="#451A03"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <polygon
            points="32,12 37,24 49,25 40,34 42,46 32,40 22,46 24,34 15,25 27,24"
            fill="#FDE68A"
          />
          <text
            x="32"
            y="35"
            textAnchor="middle"
            fill="#78350F"
            fontSize="10"
            fontWeight="800"
            fontFamily="JetBrains Mono, monospace"
          >
            WILD
          </text>
          <text
            x="32"
            y="45"
            textAnchor="middle"
            fill="#991B1B"
            fontSize="8.5"
            fontWeight="800"
            fontFamily="JetBrains Mono, monospace"
          >
            x2
          </text>
        </svg>
      );
    case 'scatter':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="25" fill="#7C2D12" stroke="#F59E0B" strokeWidth="3" />
          <circle cx="32" cy="32" r="19" fill="#B45309" stroke="#FDE68A" strokeWidth="1.5" />
          <polygon points="32,14 37,25 49,26 40,34 42,46 32,40 22,46 24,34 15,26 27,25" fill="#FEF08A" />
          <text
            x="32"
            y="55"
            textAnchor="middle"
            fill="#FEF3C7"
            fontSize="8"
            fontWeight="800"
            fontFamily="JetBrains Mono, monospace"
          >
            FREE
          </text>
        </svg>
      );
    case 'crown':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <path
            d="M10 46L8 20L22 31L32 14L42 31L56 20L54 46H10Z"
            fill="#EAB308"
            stroke="#422006"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <rect x="10" y="46" width="44" height="7" rx="2" fill="#CA8A04" stroke="#422006" strokeWidth="2.5" />
          <circle cx="32" cy="36" r="4" fill="#DC2626" />
          <circle cx="20" cy="38" r="3" fill="#0EA5E9" />
          <circle cx="44" cy="38" r="3" fill="#10B981" />
        </svg>
      );
    case 'seven':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <path
            d="M16 12H50V21L30 54H18L37 22H16V12Z"
            fill="#DC2626"
            stroke="#450A0A"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <path d="M20 16H46V19H20V16Z" fill="#FCA5A5" />
        </svg>
      );
    case 'diamond':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <polygon
            points="20,12 44,12 56,26 32,54 8,26"
            fill="#38BDF8"
            stroke="#0C4A6E"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <polygon points="20,12 44,12 32,26" fill="#E0F2FE" />
          <polygon points="20,26 44,26 32,54" fill="#0284C7" opacity="0.7" />
          <line x1="8" y1="26" x2="56" y2="26" stroke="#0C4A6E" strokeWidth="2" />
        </svg>
      );
    case 'bell':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <path
            d="M32 10C21 10 16 19 16 32L11 45H53L48 32C48 19 43 10 32 10Z"
            fill="#FBBF24"
            stroke="#451A03"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="50" r="5" fill="#B45309" stroke="#451A03" strokeWidth="2.5" />
          <path d="M24 19C21 24 21 31 21 37" stroke="#FEF3C7" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'bar':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <rect
            x="7"
            y="18"
            width="50"
            height="28"
            rx="5"
            fill="#D4AF37"
            stroke="#3B2B08"
            strokeWidth="3"
          />
          <rect x="12" y="23" width="40" height="18" rx="3" fill="#1C1917" />
          <text
            x="32"
            y="36.5"
            textAnchor="middle"
            fill="#FDE68A"
            fontSize="14"
            fontWeight="800"
            fontFamily="JetBrains Mono, monospace"
          >
            BAR
          </text>
        </svg>
      );
    case 'spade':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <path
            d="M32 9C32 9 11 26 11 37C11 44 17 48 23 47C26 46.5 29 44.5 30 42L26 54H38L34 42C35 44.5 38 46.5 41 47C47 48 53 44 53 37C53 26 32 9 32 9Z"
            fill="#1E293B"
            stroke="#D4AF37"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'cherry':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <path
            d="M22 36C24 22 32 14 40 12C38 20 40 28 42 36"
            fill="none"
            stroke="#15803D"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path d="M40 12C48 11 53 16 50 22C45 23 40 18 40 12Z" fill="#22C55E" stroke="#14532D" strokeWidth="2" />
          <circle cx="21" cy="43" r="10.5" fill="#DC2626" stroke="#450A0A" strokeWidth="2.5" />
          <circle cx="42" cy="44" r="10.5" fill="#B91C1C" stroke="#450A0A" strokeWidth="2.5" />
          <circle cx="17.5" cy="39.5" r="2.5" fill="#FCA5A5" />
          <circle cx="38.5" cy="40.5" r="2.5" fill="#FCA5A5" />
        </svg>
      );
  }
};
