import React, { useEffect, useState } from 'react';
import { LifeOrigin, ThaiOriginId } from '../types/game';
import { THAI_ORIGINS } from '../data/origins';
import { PWAInstallButton } from './PWAInstallButton';

export interface StartAppearanceChoice {
  styleTag: string;
  shirtHex: string;
  pantsHex: string;
}

interface StartScreenModalProps {
  isOpen: boolean;
  hasSavedGame: boolean;
  savedSummaryTh?: string;
  onContinue: () => void;
  onStartNewGame: (origin: LifeOrigin, appearance: StartAppearanceChoice) => void;
}

const OUTFIT_STYLES = [
  { id: 'Streetwear Hoodie', label: 'ฮู้ดดี้สตรีท', desc: 'ทรงโอเวอร์ไซส์มีฮู้ดและกระเป๋าหน้า' },
  { id: 'Casual Street Tee', label: 'เสื้อยืดลำลอง', desc: 'เสื้อยืดคอกลมแขนสั้นสบายๆ' },
  { id: 'Tailored Business Suit', label: 'สูทนักธุรกิจ', desc: 'เบลเซอร์ปกสูทพร้อมเสื้อเชิ้ตด้านใน' },
] as const;

const SHIRT_SWATCHES = [
  { label: 'Obsidian', hex: '#0f172a' },
  { label: 'Ocean Blue', hex: '#0ea5e9' },
  { label: 'Emerald', hex: '#10b981' },
  { label: 'Sunset Red', hex: '#e11d48' },
  { label: 'Cream Sand', hex: '#e2e8f0' },
  { label: 'Imperial Gold', hex: '#d97706' },
] as const;

const PANTS_SWATCHES = [
  { label: 'Black', hex: '#111827' },
  { label: 'Indigo Denim', hex: '#1e3a8a' },
  { label: 'Charcoal', hex: '#334155' },
  { label: 'Khaki', hex: '#78553a' },
] as const;

export const StartScreenModal: React.FC<StartScreenModalProps> = ({
  isOpen,
  hasSavedGame,
  savedSummaryTh,
  onContinue,
  onStartNewGame,
}) => {
  const [selectedOrigin, setSelectedOrigin] = useState<ThaiOriginId>('office_salary');
  const [styleTag, setStyleTag] = useState<string>('Streetwear Hoodie');
  const [shirtHex, setShirtHex] = useState<string>('#0f172a');
  const [pantsHex, setPantsHex] = useState<string>('#111827');

  const activeOriginDef = THAI_ORIGINS.find((o) => o.id === selectedOrigin) ?? THAI_ORIGINS[5];

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        if (hasSavedGame) {
          onContinue();
        } else {
          onStartNewGame(selectedOrigin, { styleTag, shirtHex, pantsHex });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, hasSavedGame, onContinue, onStartNewGame, selectedOrigin, styleTag, shirtHex, pantsHex]);

  if (!isOpen) return null;

  return (
    <div
      data-testid="start-screen-modal"
      className="fixed inset-0 z-[70] bg-[#060912]/96 flex items-center justify-center p-2 sm:p-4 overflow-y-auto select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-5xl rounded-2xl bg-[#0b101d] border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[96vh]">
        {/* Clean Editorial Header */}
        <div className="px-5 py-2.5 bg-slate-900 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[10px] font-bold tracking-[0.2em] text-amber-400 uppercase leading-tight">
              5-Island Archipelago · 100 × 100 KM Open-World Driving · Living · Real Estate
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white leading-tight">
              BANGKOK <span className="text-amber-400">GRAND</span> OPEN-WORLD
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton compact />
            {hasSavedGame && (
              <button
                type="button"
                data-testid="start-btn-continue"
                onClick={onContinue}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#05120d] font-extrabold text-xs cursor-pointer shadow-lg"
              >
                เล่นต่อจากเซฟเดิม ({savedSummaryTh ?? 'Ready'}) →
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {/* Left: 9 Thai Origins Selector */}
          <div className="lg:col-span-7 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs sm:text-sm font-extrabold text-white">1. เลือกจุดเริ่มต้นชีวิต (9 ภูมิหลังคนไทย)</h2>
              <span className="text-[10px] text-slate-400">แต่ละสายต่างกันทั้งเงิน หนี้ รถ บ้าน และรายจ่ายประจำวัน</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {THAI_ORIGINS.map((orig) => {
                const selected = orig.id === selectedOrigin;
                return (
                  <button
                    key={orig.id}
                    type="button"
                    data-testid={`start-origin-${orig.id}`}
                    onClick={() => setSelectedOrigin(orig.id)}
                    className={`px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                      selected
                        ? 'bg-cyan-500/15 border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.18)]'
                        : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-extrabold text-white truncate">{orig.titleTh}</span>
                      <span
                        className="px-1.5 py-0.5 rounded text-[9px] font-black text-[#090d16] shrink-0"
                        style={{ backgroundColor: orig.accentHex }}
                      >
                        {orig.difficultyTh}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono-num text-cyan-300 mt-0.5 truncate">{orig.subtitleTh}</div>
                    <div className="text-[9.5px] text-slate-400 mt-0.5 line-clamp-1">{orig.descriptionTh}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Character Appearance (with Live SVG Preview) & Selected Summary */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-2.5 bg-[#101728] border border-white/10 rounded-xl p-3">
            <div className="space-y-2.5">
              <div>
                <h2 className="text-xs sm:text-sm font-extrabold text-white mb-1.5">2. ปรับแต่งตัวละคร 3D เริ่มต้น</h2>
                <div className="grid grid-cols-12 gap-2.5 items-center">
                  {/* Live Character Outfit Preview */}
                  <div className="col-span-5 rounded-xl bg-gradient-to-b from-slate-800/80 to-slate-950 border border-white/10 p-1.5 flex flex-col items-center justify-center">
                    <svg viewBox="0 0 100 140" className="w-full max-w-[88px] h-24">
                      {/* Soft studio spotlight */}
                      <ellipse cx="50" cy="128" rx="28" ry="6" fill="rgba(56,189,248,0.22)" />
                      {/* Head & hair */}
                      <circle cx="50" cy="24" r="13" fill="#e5b89b" />
                      <path d="M36 22 Q50 5 64 22 Q62 12 50 12 Q38 12 36 22 Z" fill="#1e1b24" />
                      {/* Eyes */}
                      <circle cx="45" cy="24" r="1.4" fill="#111827" />
                      <circle cx="55" cy="24" r="1.4" fill="#111827" />
                      {/* Neck */}
                      <rect x="46" y="36" width="8" height="7" fill="#d9a687" />
                      {/* Hood silhouette when hoodie selected */}
                      {styleTag === 'Streetwear Hoodie' && (
                        <path d="M34 42 Q50 30 66 42 L68 48 L32 48 Z" fill={shirtHex} stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
                      )}
                      {/* Torso */}
                      <path d="M31 44 L69 44 L67 84 L33 84 Z" rx="6" fill={shirtHex} stroke="rgba(255,255,255,0.18)" strokeWidth="1.2" />
                      {/* Sleeves */}
                      <path
                        d={
                          styleTag === 'Casual Street Tee'
                            ? 'M31 44 L19 60 L27 65 L34 54 Z M69 44 L81 60 L73 65 L66 54 Z'
                            : 'M31 44 L18 76 L26 78 L34 55 Z M69 44 L82 76 L74 78 L66 55 Z'
                        }
                        fill={shirtHex}
                        stroke="rgba(255,255,255,0.15)"
                        strokeWidth="1"
                      />
                      {/* Arms / hands */}
                      {styleTag === 'Casual Street Tee' ? (
                        <>
                          <rect x="20" y="61" width="6" height="19" rx="3" fill="#e5b89b" />
                          <rect x="74" y="61" width="6" height="19" rx="3" fill="#e5b89b" />
                        </>
                      ) : (
                        <>
                          <circle cx="22" cy="79" r="3.5" fill="#e5b89b" />
                          <circle cx="78" cy="79" r="3.5" fill="#e5b89b" />
                        </>
                      )}
                      {/* Style-specific chest details */}
                      {styleTag === 'Streetwear Hoodie' && (
                        <>
                          <line x1="46" y1="45" x2="46" y2="57" stroke="rgba(255,255,255,0.65)" strokeWidth="1.4" />
                          <line x1="54" y1="45" x2="54" y2="57" stroke="rgba(255,255,255,0.65)" strokeWidth="1.4" />
                          <rect x="38" y="68" width="24" height="11" rx="3" fill="rgba(0,0,0,0.22)" />
                        </>
                      )}
                      {styleTag === 'Tailored Business Suit' && (
                        <>
                          <polygon points="44,44 56,44 50,62" fill="#f8fafc" />
                          <polygon points="48.5,44 51.5,44 50,64" fill="#b91c1c" />
                          <line x1="50" y1="62" x2="50" y2="84" stroke="rgba(255,255,255,0.25)" strokeWidth="1.2" />
                        </>
                      )}
                      {/* Pants */}
                      <path d="M33 83 L67 83 L64 123 L52 123 L50 96 L48 123 L36 123 Z" fill={pantsHex} stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
                      {/* Sneakers */}
                      <rect x="34" y="122" width="14" height="6" rx="2.5" fill="#f8fafc" />
                      <rect x="52" y="122" width="14" height="6" rx="2.5" fill="#f8fafc" />
                    </svg>
                    <span className="text-[10px] font-bold text-slate-300 mt-0.5 text-center leading-tight">
                      {OUTFIT_STYLES.find((s) => s.id === styleTag)?.label}
                    </span>
                  </div>

                  {/* Style buttons */}
                  <div className="col-span-7 space-y-1">
                    {OUTFIT_STYLES.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        data-testid={`start-style-${st.id}`}
                        onClick={() => setStyleTag(st.id)}
                        className={`w-full px-2.5 py-1.5 rounded-xl border text-left cursor-pointer ${
                          styleTag === st.id
                            ? 'bg-sky-500/20 border-sky-400 text-white'
                            : 'bg-black/25 border-white/10 text-slate-300 hover:bg-white/5'
                        }`}
                      >
                        <div className="text-[11px] font-bold leading-tight">{st.label}</div>
                        <div className="text-[9.5px] text-slate-400 leading-tight">{st.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-12 gap-2.5">
                <div className="col-span-7">
                  <div className="text-[10.5px] font-bold text-slate-300 mb-1">สีเสื้อ / ชุดหลัก</div>
                  <div className="flex items-center gap-1.5 flex-nowrap">
                    {SHIRT_SWATCHES.map((sw) => (
                      <button
                        key={sw.hex}
                        type="button"
                        onClick={() => setShirtHex(sw.hex)}
                        title={sw.label}
                        className={`w-5 h-5 shrink-0 rounded-full border-2 cursor-pointer ${
                          shirtHex === sw.hex ? 'border-white scale-110' : 'border-white/25'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="col-span-5">
                  <div className="text-[10.5px] font-bold text-slate-300 mb-1">สีกางเกง</div>
                  <div className="flex items-center gap-1.5 flex-nowrap">
                    {PANTS_SWATCHES.map((sw) => (
                      <button
                        key={sw.hex}
                        type="button"
                        onClick={() => setPantsHex(sw.hex)}
                        title={sw.label}
                        className={`w-5 h-5 shrink-0 rounded-full border-2 cursor-pointer ${
                          pantsHex === sw.hex ? 'border-white scale-110' : 'border-white/25'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-2.5 py-2 rounded-xl bg-black/35 border border-white/10 space-y-0.5 text-[10.5px]">
                <div className="font-bold text-white truncate">{activeOriginDef.titleTh}</div>
                <div className="text-slate-300 truncate">ที่พัก: {activeOriginDef.startingProperty.nameTh}</div>
                <div className="text-slate-300 truncate">
                  พาหนะ: {activeOriginDef.startingVehicle ? activeOriginDef.startingVehicle.nameTh : 'มอเตอร์ไซค์มือสองซอยตัน'}
                </div>
                <div className="text-rose-300 font-mono-num">
                  รายจ่ายบังคับรายวัน: -฿{activeOriginDef.dailyFixedObligationThb.toLocaleString('th-TH')}/วัน
                </div>
              </div>
            </div>

            <button
              type="button"
              data-testid="start-btn-new-game"
              onClick={() => onStartNewGame(selectedOrigin, { styleTag, shirtHex, pantsHex })}
              className="w-full py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[#071018] font-black text-sm cursor-pointer shadow-lg"
            >
              เข้าสู่เมือง Bangkok Grand Open-World 3D
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
