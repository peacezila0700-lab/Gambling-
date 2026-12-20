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
      className="fixed inset-0 z-[70] bg-[#060912]/96 flex items-center justify-center p-3 sm:p-6 overflow-y-auto select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-5xl rounded-2xl bg-[#0b101d] border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Clean Editorial Header */}
        <div className="px-6 py-4 bg-slate-900 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold tracking-[0.2em] text-amber-400 uppercase">
              5-Island Archipelago · 100 × 100 KM Open-World Driving · Living · Real Estate
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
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
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#05120d] font-extrabold text-sm cursor-pointer shadow-lg"
              >
                เล่นต่อจากเซฟเดิม ({savedSummaryTh ?? 'Ready'}) →
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: 9 Thai Origins Selector */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-white">1. เลือกจุดเริ่มต้นชีวิต (9 ภูมิหลังคนไทย)</h2>
              <span className="text-[11px] text-slate-400">แต่ละสายต่างกันทั้งเงิน หนี้ รถ บ้าน และรายจ่ายประจำวัน</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[52vh] overflow-y-auto pr-1">
              {THAI_ORIGINS.map((orig) => {
                const selected = orig.id === selectedOrigin;
                return (
                  <button
                    key={orig.id}
                    type="button"
                    data-testid={`start-origin-${orig.id}`}
                    onClick={() => setSelectedOrigin(orig.id)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      selected
                        ? 'bg-cyan-500/15 border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.18)]'
                        : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-white truncate">{orig.titleTh}</span>
                      <span
                        className="px-2 py-0.5 rounded text-[9px] font-black text-[#090d16] shrink-0"
                        style={{ backgroundColor: orig.accentHex }}
                      >
                        {orig.difficultyTh}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono-num text-cyan-300 mt-1">{orig.subtitleTh}</div>
                    <div className="text-[10px] text-slate-400 mt-1 line-clamp-2">{orig.descriptionTh}</div>
                  </button>
                );
              })}
            </div>
            <div className="text-[10px] text-amber-300/80 text-center font-semibold">
              ↕ เลื่อนลงเพื่อดูครบทั้ง 9 สายอาชีพ (รวมถึงทายาทเจ้าสัว ฿120M+)
            </div>
          </div>

          {/* Right: Character Appearance & Selected Summary */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4 bg-[#101728] border border-white/10 rounded-xl p-4">
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-extrabold text-white mb-2">2. ปรับแต่งตัวละคร 3D เริ่มต้น</h2>
                <div className="space-y-1.5">
                  {OUTFIT_STYLES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      data-testid={`start-style-${st.id}`}
                      onClick={() => setStyleTag(st.id)}
                      className={`w-full p-2.5 rounded-xl border text-left cursor-pointer ${
                        styleTag === st.id
                          ? 'bg-sky-500/20 border-sky-400 text-white'
                          : 'bg-black/25 border-white/10 text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <div className="text-xs font-bold">{st.label}</div>
                      <div className="text-[10px] text-slate-400">{st.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-slate-300 mb-1.5">สีเสื้อ / ชุดหลัก</div>
                <div className="flex flex-wrap gap-2">
                  {SHIRT_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      onClick={() => setShirtHex(sw.hex)}
                      title={sw.label}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                        shirtHex === sw.hex ? 'border-white scale-110' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-slate-300 mb-1.5">สีกางเกง</div>
                <div className="flex flex-wrap gap-2">
                  {PANTS_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      onClick={() => setPantsHex(sw.hex)}
                      title={sw.label}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                        pantsHex === sw.hex ? 'border-white scale-110' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-black/35 border border-white/10 space-y-1 text-[11px]">
                <div className="font-bold text-white">{activeOriginDef.titleTh}</div>
                <div className="text-slate-300">ที่พัก: {activeOriginDef.startingProperty.nameTh}</div>
                <div className="text-slate-300">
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
              className="w-full py-3 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[#071018] font-black text-sm cursor-pointer shadow-lg"
            >
              เข้าสู่เมือง Bangkok Grand Open-World 3D
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
