import React from 'react';
import type { OutfitDef } from '../../data/fashion';

type GarmentPreviewProps = {
  item: Pick<
    OutfitDef,
    'outfitId' | 'brandTh' | 'nameTh' | 'styleTag' | 'accessory' | 'shirtHex' | 'pantsHex' | 'shoeHex'
  >;
  size?: number;
  className?: string;
};

export const GarmentPreviewSvg: React.FC<GarmentPreviewProps> = ({ item, size = 44, className = '' }) => {
  const styleLower = String(item.styleTag ?? '').toLowerCase();
  const idLower = `${item.outfitId} ${item.nameTh} ${item.brandTh}`.toLowerCase();
  const isSuit = styleLower.includes('suit') || idLower.includes('ceo') || idLower.includes('สูท');
  const isHoodie = !isSuit && (styleLower.includes('hoodie') || idLower.includes('hoodie') || idLower.includes('ฮู้ด'));
  const isBeach = !isSuit && !isHoodie && (styleLower.includes('beach') || idLower.includes('ฮาวาย'));
  const isLongSleeve = isHoodie || isSuit || styleLower.includes('streetwear') || styleLower.includes('sport');

  const uid = React.useId().replace(/:/g, '');

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`rounded-xl shrink-0 border border-white/20 shadow-inner ${className}`}
      aria-label={item.nameTh}
    >
      <defs>
        <linearGradient id={`bg-${uid}`} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#1e1b4b" />
        </linearGradient>
        <linearGradient id={`shirt-${uid}`} x1="16" y1="12" x2="48" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={item.shirtHex} stopOpacity="1" />
          <stop offset="100%" stopColor={item.shirtHex} stopOpacity="0.82" />
        </linearGradient>
      </defs>

      {/* Stylized Boutique Spotlight Tile */}
      <rect width="64" height="64" rx="12" fill={`url(#bg-${uid})`} />
      <ellipse cx="32" cy="56" rx="17" ry="4" fill="#000000" fillOpacity="0.45" />

      {/* Footwear (Left & Right Sneakers / Dress Shoes) */}
      <rect x="20" y="50" width="9.5" height="5.5" rx="2.5" fill={item.shoeHex} stroke="#0f172a" strokeWidth="1" />
      <rect x="34.5" y="50" width="9.5" height="5.5" rx="2.5" fill={item.shoeHex} stroke="#0f172a" strokeWidth="1" />
      <rect x="20" y="53.5" width="9.5" height="2" rx="1" fill="#f8fafc" fillOpacity="0.85" />
      <rect x="34.5" y="53.5" width="9.5" height="2" rx="1" fill="#f8fafc" fillOpacity="0.85" />

      {/* Trousers / Cargos */}
      <path
        d="M22 35 L42 35 L43.5 51 L34 51 L32 41 L30 51 L20.5 51 Z"
        fill={item.pantsHex}
        stroke="#0f172a"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <rect x="22" y="34.2" width="20" height="2.4" rx="1" fill="#0f172a" fillOpacity="0.55" />

      {/* Upper Garment Silhouette */}
      {isHoodie && (
        <path
          d="M24 10 C27 7, 37 7, 40 10 L43 14 L21 14 Z"
          fill={item.shirtHex}
          stroke="#0f172a"
          strokeWidth="1.1"
        />
      )}

      <path
        d={
          isLongSleeve
            ? 'M22 14 L42 14 L52 24 L47 28 L42 23 L42 35.5 L22 35.5 L22 23 L17 28 L12 24 Z'
            : 'M22 14 L42 14 L50 22 L45 25.5 L42 22.5 L42 35.5 L22 35.5 L22 22.5 L19 25.5 L14 22 Z'
        }
        fill={`url(#shirt-${uid})`}
        stroke="#0f172a"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />

      {/* Garment Details by Style */}
      {isSuit && (
        <>
          <path d="M27 14 L32 27 L37 14 Z" fill="#f8fafc" />
          <path d="M31 15 L33 15 L33.5 23 L32 25.5 L30.5 23 Z" fill="#dc2626" />
          <path d="M25 14 L27 25 L31 27" stroke="#0f172a" strokeOpacity="0.45" strokeWidth="1" />
          <path d="M39 14 L37 25 L33 27" stroke="#0f172a" strokeOpacity="0.45" strokeWidth="1" />
        </>
      )}

      {isHoodie && (
        <>
          <line x1="29.5" y1="14" x2="29" y2="21.5" stroke="#f8fafc" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="34.5" y1="14" x2="35" y2="21.5" stroke="#f8fafc" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M25 27 H39 L40 33 H24 Z" fill="#000000" fillOpacity="0.18" />
        </>
      )}

      {isBeach && (
        <>
          <path d="M28 14 L32 21 L36 14" stroke="#f8fafc" strokeOpacity="0.8" strokeWidth="1.2" fill="none" />
          <circle cx="32" cy="24" r="1" fill="#f8fafc" fillOpacity="0.85" />
          <circle cx="32" cy="29" r="1" fill="#f8fafc" fillOpacity="0.85" />
        </>
      )}

      {!isSuit && !isHoodie && !isBeach && (
        <>
          <path d="M27 14 Q32 18 37 14" stroke="#0f172a" strokeOpacity="0.5" strokeWidth="1.4" fill="none" />
          <rect x="26" y="21" width="12" height="3" rx="1" fill="#ffffff" fillOpacity="0.24" />
        </>
      )}

      {/* Accessory Badge */}
      {item.accessory === 'chain' && (
        <path d="M27 15.5 Q32 20 37 15.5" stroke="#facc15" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      )}
      {item.accessory === 'sunglasses' && (
        <g>
          <rect x="44" y="6" width="6" height="4" rx="1" fill="#020617" stroke="#38bdf8" strokeWidth="0.9" />
          <rect x="51" y="6" width="6" height="4" rx="1" fill="#020617" stroke="#38bdf8" strokeWidth="0.9" />
          <line x1="50" y1="7.5" x2="51" y2="7.5" stroke="#38bdf8" strokeWidth="0.9" />
        </g>
      )}
      {(item.accessory === 'cap' || item.accessory === 'beanie') && (
        <path d="M46 10 C46 6.5, 55 6.5, 55 10 H58" stroke="#f8fafc" strokeWidth="1.4" fill="#334155" strokeLinecap="round" />
      )}
    </svg>
  );
};
