import React, { useEffect, useRef, useState } from 'react';
import { formatChips } from '../../game/storage';
import { soundEngine } from '../../game/sound';

export interface SlotWinCelebrationOverlayProps {
  winAmount: number;
  betAmount: number;
  onDismiss: () => void;
}

export function getSlotCelebrationTier(
  winAmount: number,
  betAmount: number
): 'big' | 'mega' | 'sensational' | null {
  if (betAmount <= 0 || winAmount < betAmount * 8) return null;
  const mult = winAmount / betAmount;
  if (mult >= 50) return 'sensational';
  if (mult >= 20) return 'mega';
  return 'big';
}

export const SlotWinCelebrationOverlay: React.FC<SlotWinCelebrationOverlayProps> = ({
  winAmount,
  betAmount,
  onDismiss,
}) => {
  const tier = getSlotCelebrationTier(winAmount, betAmount);
  const [displayAmount, setDisplayAmount] = useState(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!tier) return;
    soundEngine.playBigWinFanfare(tier);
    const duration = tier === 'sensational' ? 1900 : tier === 'mega' ? 1450 : 1050;
    const start = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayAmount(Math.round(winAmount * eased));
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      }
    };
    rafRef.current = window.requestAnimationFrame(step);

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      window.removeEventListener('keydown', onKey);
    };
  }, [tier, winAmount, onDismiss]);

  if (!tier) return null;

  const mult = betAmount > 0 ? winAmount / betAmount : 0;
  const palette =
    tier === 'sensational'
      ? {
          title: 'SENSATIONAL WIN!',
          ring: 'border-fuchsia-400/80 shadow-[0_0_55px_rgba(232,121,249,0.55)]',
          grad: 'from-fuchsia-300 via-amber-200 to-cyan-300',
          badge: 'bg-fuchsia-500/30 text-fuchsia-200',
        }
      : tier === 'mega'
      ? {
          title: 'MEGA WIN!',
          ring: 'border-amber-400/85 shadow-[0_0_50px_rgba(251,191,36,0.5)]',
          grad: 'from-amber-200 via-yellow-400 to-orange-400',
          badge: 'bg-amber-500/30 text-amber-200',
        }
      : {
          title: 'BIG WIN!',
          ring: 'border-emerald-400/80 shadow-[0_0_40px_rgba(16,185,129,0.45)]',
          grad: 'from-emerald-200 via-amber-200 to-yellow-400',
          badge: 'bg-emerald-500/25 text-emerald-200',
        };

  return (
    <div
      role="dialog"
      aria-label={palette.title}
      onClick={onDismiss}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 cursor-pointer"
    >
      <div
        className={`animate-big-win-pop max-w-sm w-full rounded-3xl bg-[#0e101c] border-2 ${palette.ring} p-6 text-center space-y-3`}
      >
        <div className={`inline-block px-3 py-1 rounded-full text-[11px] font-black tracking-widest uppercase ${palette.badge}`}>
          {mult.toFixed(1)}× BET
        </div>
        <div
          className={`text-3xl font-black tracking-tight bg-gradient-to-r ${palette.grad} bg-clip-text text-transparent`}
        >
          {palette.title}
        </div>
        <div className="text-4xl font-mono-num font-black text-white">
          +{formatChips(displayAmount)}
        </div>
        <div className="text-[11px] text-white/55">
          แตะหน้าจอ หรือกด Spacebar เพื่อดำเนินการต่อ
        </div>
      </div>
    </div>
  );
};

export interface SlotProControlStripProps {
  turbo: boolean;
  onToggleTurbo: () => void;
  autoSpinsLeft: number;
  onStartAutoSpin: (count: number) => void;
  onStopAutoSpin: () => void;
  stopOnBonus: boolean;
  onToggleStopOnBonus: () => void;
  spinning: boolean;
}

const AUTO_PRESETS = [10, 25, 50, 100] as const;

export const SlotProControlStrip: React.FC<SlotProControlStripProps> = ({
  turbo,
  onToggleTurbo,
  autoSpinsLeft,
  onStartAutoSpin,
  onStopAutoSpin,
  stopOnBonus,
  onToggleStopOnBonus,
  spinning,
}) => {
  return (
    <div
      data-testid="slot-pro-control-strip"
      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-black/45 border border-white/10 px-3 py-2 text-[11px]"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          data-testid="slot-btn-turbo"
          onClick={onToggleTurbo}
          className={`px-2.5 py-1 rounded-lg font-extrabold cursor-pointer transition ${
            turbo
              ? 'bg-amber-400 text-[#090d16]'
              : 'bg-white/10 text-white/75 hover:bg-white/15'
          }`}
        >
          ⚡ TURBO {turbo ? 'ON' : 'OFF'}
        </button>

        <button
          type="button"
          onClick={onToggleStopOnBonus}
          className={`px-2 py-1 rounded-lg font-bold cursor-pointer border transition ${
            stopOnBonus
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
              : 'bg-white/5 text-white/45 border-white/10'
          }`}
        >
          หยุดเมื่อเข้าโบนัส
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        {autoSpinsLeft > 0 ? (
          <button
            type="button"
            data-testid="slot-btn-stop-auto"
            onClick={onStopAutoSpin}
            className="px-3 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-black cursor-pointer animate-pulse"
          >
            ■ หยุดออโต้ ({autoSpinsLeft})
          </button>
        ) : (
          <>
            <span className="text-[10px] text-white/50 mr-0.5">Auto:</span>
            {AUTO_PRESETS.map((n) => (
              <button
                key={n}
                type="button"
                disabled={spinning}
                onClick={() => onStartAutoSpin(n)}
                className="px-2 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 disabled:opacity-40 border border-cyan-400/30 text-cyan-200 font-mono-num font-bold cursor-pointer"
              >
                {n}
              </button>
            ))}
          </>
        )}
        <span className="hidden sm:inline-block ml-1 px-1.5 py-0.5 rounded bg-white/5 text-[9.5px] font-mono-num text-white/45">
          [SPACE] สปิน
        </span>
      </div>
    </div>
  );
};
