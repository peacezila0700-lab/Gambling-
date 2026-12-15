import React, { useMemo, useState } from 'react';
import { formatChips } from '../../game/storage';
import { secureRandom } from '../../game/rng';
import { soundEngine } from '../../game/sound';
import { BetControlBar } from '../BetControlBar';

export type VipNewGameId = 'tower' | 'hilo' | 'wheelvip';

interface VipNewGamesProps {
  gameId: VipNewGameId;
  bankroll: number;
  onAdjustBankroll: (delta: number) => void;
  onRecordRound: (netProfit: number) => void;
}

// ============================================================================
// 1. TOWER LEGEND (Climb 8 Floors with Easy / Medium / Hard multipliers)
// ============================================================================
type TowerDiff = 'easy' | 'medium' | 'hard';
const TOWER_CONFIG: Record<TowerDiff, { label: string; cols: number; bombs: number; mults: number[] }> = {
  easy: { label: 'ง่าย (3 ช่อง / 1 กับดัก)', cols: 3, bombs: 1, mults: [1.4, 2.0, 2.9, 4.2, 6.1, 9.0, 13.5, 20.0] },
  medium: { label: 'กลาง (3 ช่อง / 2 กับดัก)', cols: 3, bombs: 2, mults: [2.7, 7.6, 21.5, 60, 165, 450, 1200, 3200] },
  hard: { label: 'โหด (4 ช่อง / 2 กับดัก)', cols: 4, bombs: 2, mults: [1.9, 3.7, 7.2, 14.2, 28, 55, 110, 220] },
};

const TowerLegendGame: React.FC<Omit<VipNewGamesProps, 'gameId'>> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
}) => {
  const [bet, setBet] = useState(200);
  const [diff, setDiff] = useState<TowerDiff>('easy');
  const [playing, setPlaying] = useState(false);
  const [floor, setFloor] = useState(0); // 0..7
  const [history, setHistory] = useState<Array<{ picked: number; bombs: number[] }>>([]);
  const [status, setStatus] = useState('เลือกความยากแล้วกดเริ่มปีนหอคอย ถอนเงินได้ทุกชั้น!');

  const cfg = TOWER_CONFIG[diff];
  const currentMult = floor > 0 ? cfg.mults[floor - 1] : 1;
  const cashoutAmount = Math.round(bet * currentMult);

  const startRun = () => {
    if (playing || bankroll < bet) return;
    soundEngine.playChip();
    onAdjustBankroll(-bet);
    setPlaying(true);
    setFloor(0);
    setHistory([]);
    setStatus('เลือกช่องปลอดภัยที่ชั้น 1 เพื่อไต่ขึ้นไป!');
  };

  const pickTile = (col: number) => {
    if (!playing || floor >= 8) return;
    const indices = Array.from({ length: cfg.cols }, (_, i) => i);
    const bombs: number[] = [];
    for (let b = 0; b < cfg.bombs; b++) {
      const idx = Math.floor(secureRandom() * indices.length);
      bombs.push(indices.splice(idx, 1)[0]);
    }
    const nextHist = [...history, { picked: col, bombs }];
    setHistory(nextHist);

    if (bombs.includes(col)) {
      soundEngine.playLose();
      setPlaying(false);
      onRecordRound(-bet);
      setStatus(`💥 เหยียบกับดักที่ชั้น ${floor + 1}! เสียเดิมพัน ${formatChips(bet)} ชิป`);
    } else {
      const nextFloor = floor + 1;
      setFloor(nextFloor);
      soundEngine.playWin(nextFloor >= 5);
      if (nextFloor >= 8) {
        const payout = Math.round(bet * cfg.mults[7]);
        onAdjustBankroll(payout);
        onRecordRound(payout - bet);
        setPlaying(false);
        setStatus(`🏆 พิชิตยอดหอคอยชั้น 8! รับรางวัลสูงสุด +${formatChips(payout)} ชิป!`);
      } else {
        setStatus(`✅ ผ่านชั้น ${nextFloor}! ตัวคูณตอนนี้ x${cfg.mults[nextFloor - 1]} (ถอนได้ ${formatChips(Math.round(bet * cfg.mults[nextFloor - 1]))})`);
      }
    }
  };

  const handleCashout = () => {
    if (!playing || floor <= 0) return;
    onAdjustBankroll(cashoutAmount);
    onRecordRound(cashoutAmount - bet);
    soundEngine.playWin(true);
    setPlaying(false);
    setStatus(`💰 ถอนสำเร็จที่ชั้น ${floor} (x${currentMult}) รับ +${formatChips(cashoutAmount)} ชิป!`);
  };

  return (
    <div className="max-w-3xl mx-auto p-3 sm:p-5 flex flex-col gap-3">
      <div className="rounded-2xl border border-amber-400/35 bg-[#0e1522] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-base sm:text-lg font-extrabold text-amber-300">🏰 หอคอยมหาสมบัติ (Tower Legend)</h3>
          <div className="flex gap-1.5">
            {(['easy', 'medium', 'hard'] as const).map((d) => (
              <button
                key={d}
                type="button"
                disabled={playing}
                onClick={() => setDiff(d)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                  diff === d ? 'bg-amber-400 text-black' : 'bg-white/10 text-slate-300'
                }`}
              >
                {d === 'easy' ? 'ง่าย' : d === 'medium' ? 'กลาง' : 'โหด'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col-reverse gap-1.5">
          {cfg.mults.map((m, fIdx) => {
            const isCurrent = playing && floor === fIdx;
            const rec = history[fIdx];
            return (
              <div
                key={fIdx}
                className={`flex items-center gap-2 p-1.5 rounded-xl border ${
                  isCurrent ? 'border-amber-400 bg-amber-500/15' : 'border-white/10 bg-[#141e2f]'
                }`}
              >
                <div className="w-20 text-xs font-mono-num font-bold text-amber-200 px-1.5">
                  ชั้น {fIdx + 1} · x{m}
                </div>
                <div className={`flex-1 grid gap-1.5 ${cfg.cols === 4 ? 'grid-cols-4' : 'grid-cols-3'}`}>
                  {Array.from({ length: cfg.cols }, (_, c) => {
                    const isPicked = rec?.picked === c;
                    const isBomb = rec?.bombs.includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        disabled={!isCurrent}
                        onClick={() => pickTile(c)}
                        className={`h-9 rounded-lg text-xs font-bold transition cursor-pointer ${
                          rec
                            ? isBomb
                              ? isPicked
                                ? 'bg-rose-600 text-white border border-rose-300'
                                : 'bg-rose-950/70 text-rose-300 border border-rose-500/30'
                              : isPicked
                              ? 'bg-emerald-500 text-black font-extrabold'
                              : 'bg-white/5 text-slate-500'
                            : isCurrent
                            ? 'bg-amber-500/25 hover:bg-amber-400/45 border border-amber-400/60 text-amber-100'
                            : 'bg-[#0c131f] text-slate-600'
                        }`}
                      >
                        {rec ? (isBomb ? '💣' : isPicked ? '💎' : '·') : isCurrent ? 'เลือก' : '🔒'}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-3 text-center text-xs sm:text-sm font-semibold text-amber-200">{status}</div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <BetControlBar bet={bet} bankroll={bankroll} disabled={playing} onChangeBet={setBet} />
        <div className="flex gap-2 ml-auto">
          {playing && floor > 0 && (
            <button
              type="button"
              onClick={handleCashout}
              className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-sm font-extrabold cursor-pointer"
            >
              ถอนเงิน {formatChips(cashoutAmount)}
            </button>
          )}
          <button
            type="button"
            disabled={playing || bankroll < bet}
            onClick={startRun}
            className="px-6 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-black text-sm font-extrabold disabled:opacity-40 cursor-pointer"
          >
            {playing ? `กำลังปีนชั้น ${floor + 1}` : 'เริ่มปีนหอคอย'}
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 2. HI-LO CARD STREAK (Predict Higher / Lower on Real 1-13 Deck)
// ============================================================================
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;
const SUITS = ['♠', '♥', '♦', '♣'] as const;

interface CardItem {
  value: number; // 1..13
  rank: string;
  suit: string;
  isRed: boolean;
}

function drawCard(): CardItem {
  const value = Math.floor(secureRandom() * 13) + 1;
  const suit = SUITS[Math.floor(secureRandom() * 4)];
  return {
    value,
    rank: RANKS[value - 1],
    suit,
    isRed: suit === '♥' || suit === '♦',
  };
}

const HiLoStreakGame: React.FC<Omit<VipNewGamesProps, 'gameId'>> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
}) => {
  const [bet, setBet] = useState(200);
  const [playing, setPlaying] = useState(false);
  const [currentCard, setCurrentCard] = useState<CardItem>(() => drawCard());
  const [trail, setTrail] = useState<CardItem[]>([]);
  const [multiplier, setMultiplier] = useState(1);
  const [status, setStatus] = useState('ทายไพ่ใบถัดไปว่าจะ "สูงกว่า" หรือ "ต่ำกว่า" สะสมสตรีคคูณทบต้น!');

  const odds = useMemo(() => {
    const higherCount = Math.max(1, 13 - currentCard.value);
    const lowerCount = Math.max(1, currentCard.value - 1);
    const hiMult = Number(((13 / higherCount) * 0.96).toFixed(2));
    const loMult = Number(((13 / lowerCount) * 0.96).toFixed(2));
    return { hiMult: Math.max(1.08, hiMult), loMult: Math.max(1.08, loMult) };
  }, [currentCard]);

  const startRound = () => {
    if (playing || bankroll < bet) return;
    soundEngine.playChip();
    onAdjustBankroll(-bet);
    const c = drawCard();
    setCurrentCard(c);
    setTrail([c]);
    setMultiplier(1);
    setPlaying(true);
    setStatus('เลือก สูงกว่า หรือ ต่ำกว่า (ไพ่เท่ากันถือว่าเสมอและได้เล่นต่อ!)');
  };

  const guess = (dir: 'hi' | 'lo') => {
    if (!playing) return;
    const next = drawCard();
    setTrail((prev) => [...prev.slice(-6), next]);

    if (next.value === currentCard.value) {
      setCurrentCard(next);
      soundEngine.playTick();
      setStatus(`⚖️ ไพ่ชนกัน (${next.rank}${next.suit})! เสมอรอดตัว ลุยใบต่อไปได้เลย`);
      return;
    }

    const won = dir === 'hi' ? next.value > currentCard.value : next.value < currentCard.value;
    setCurrentCard(next);
    if (won) {
      const stepMult = dir === 'hi' ? odds.hiMult : odds.loMult;
      const nextMult = Number((multiplier * stepMult).toFixed(2));
      setMultiplier(nextMult);
      soundEngine.playWin(nextMult >= 4);
      setStatus(`🔥 ทายถูก! ไพ่คือ ${next.rank}${next.suit} · ตัวคูณสะสม x${nextMult}`);
    } else {
      soundEngine.playLose();
      setPlaying(false);
      onRecordRound(-bet);
      setStatus(`❌ พลาด! ไพ่เปิดได้ ${next.rank}${next.suit} · เสียเดิมพัน ${formatChips(bet)}`);
    }
  };

  const cashout = () => {
    if (!playing || multiplier <= 1) return;
    const payout = Math.round(bet * multiplier);
    onAdjustBankroll(payout);
    onRecordRound(payout - bet);
    soundEngine.playWin(true);
    setPlaying(false);
    setStatus(`💰 ถอนสตรีค Hi-Lo x${multiplier} รับ +${formatChips(payout)} ชิป!`);
  };

  return (
    <div className="max-w-3xl mx-auto p-3 sm:p-5 flex flex-col gap-3">
      <div className="rounded-2xl border border-sky-400/35 bg-[#0c1624] p-5 flex flex-col items-center gap-4">
        <div className="w-full flex items-center justify-between">
          <h3 className="text-lg font-extrabold text-sky-200">🃏 ไพ่สูง-ต่ำสตรีค (Hi-Lo Streak)</h3>
          <span className="px-3 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-mono-num text-xs font-extrabold">
            ตัวคูณปัจจุบัน: x{multiplier.toFixed(2)}
          </span>
        </div>

        <div className="w-28 h-40 rounded-2xl bg-[#f8fafc] border-4 border-amber-400 shadow-2xl flex flex-col items-center justify-center">
          <span className={`text-4xl font-black ${currentCard.isRed ? 'text-rose-600' : 'text-slate-900'}`}>
            {currentCard.rank}
          </span>
          <span className={`text-3xl ${currentCard.isRed ? 'text-rose-600' : 'text-slate-900'}`}>
            {currentCard.suit}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap justify-center">
          {trail.map((c, idx) => (
            <span
              key={idx}
              className={`px-2 py-0.5 rounded bg-white text-xs font-extrabold ${
                c.isRed ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {c.rank}{c.suit}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 w-full max-w-md">
          <button
            type="button"
            disabled={!playing || currentCard.value === 13}
            onClick={() => guess('hi')}
            className="py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm disabled:opacity-35 cursor-pointer"
          >
            ⬆️ สูงกว่า (x{odds.hiMult})
          </button>
          <button
            type="button"
            disabled={!playing || currentCard.value === 1}
            onClick={() => guess('lo')}
            className="py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-sm disabled:opacity-35 cursor-pointer"
          >
            ⬇️ ต่ำกว่า (x{odds.loMult})
          </button>
        </div>

        <div className="text-xs sm:text-sm text-amber-200 font-semibold text-center">{status}</div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <BetControlBar bet={bet} bankroll={bankroll} disabled={playing} onChangeBet={setBet} />
        <div className="flex gap-2 ml-auto">
          {playing && multiplier > 1 && (
            <button
              type="button"
              onClick={cashout}
              className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-sm font-extrabold cursor-pointer"
            >
              ถอนเงิน {formatChips(Math.round(bet * multiplier))}
            </button>
          )}
          <button
            type="button"
            disabled={playing || bankroll < bet}
            onClick={startRound}
            className="px-6 py-2.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-black text-sm font-extrabold disabled:opacity-40 cursor-pointer"
          >
            {playing ? 'กำลังทายไพ่...' : 'แจกไพ่เริ่มรอบ'}
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 3. WHEEL OF FORTUNE VIP (16-Segment Animated Luxury Multiplier Wheel)
// ============================================================================
const WHEEL_MODES = {
  classic: [
    { label: '0x', mult: 0, color: '#1e293b' },
    { label: '1.5x', mult: 1.5, color: '#0ea5e9' },
    { label: '0x', mult: 0, color: '#1e293b' },
    { label: '2x', mult: 2, color: '#10b981' },
    { label: '0.5x', mult: 0.5, color: '#475569' },
    { label: '3x', mult: 3, color: '#8b5cf6' },
    { label: '0x', mult: 0, color: '#1e293b' },
    { label: '1.5x', mult: 1.5, color: '#0ea5e9' },
    { label: '0x', mult: 0, color: '#1e293b' },
    { label: '5x', mult: 5, color: '#f59e0b' },
    { label: '0x', mult: 0, color: '#1e293b' },
    { label: '1.5x', mult: 1.5, color: '#0ea5e9' },
    { label: '0.5x', mult: 0.5, color: '#475569' },
    { label: '2x', mult: 2, color: '#10b981' },
    { label: '0x', mult: 0, color: '#1e293b' },
    { label: '15x', mult: 15, color: '#ef4444' },
  ],
  vip: [
    { label: '0x', mult: 0, color: '#18181b' },
    { label: '0x', mult: 0, color: '#27272a' },
    { label: '3x', mult: 3, color: '#0ea5e9' },
    { label: '0x', mult: 0, color: '#18181b' },
    { label: '0x', mult: 0, color: '#27272a' },
    { label: '5x', mult: 5, color: '#8b5cf6' },
    { label: '0x', mult: 0, color: '#18181b' },
    { label: '0x', mult: 0, color: '#27272a' },
    { label: '10x', mult: 10, color: '#f59e0b' },
    { label: '0x', mult: 0, color: '#18181b' },
    { label: '0x', mult: 0, color: '#27272a' },
    { label: '3x', mult: 3, color: '#0ea5e9' },
    { label: '0x', mult: 0, color: '#18181b' },
    { label: '0x', mult: 0, color: '#27272a' },
    { label: '20x', mult: 20, color: '#ec4899' },
    { label: '50x', mult: 50, color: '#eab308' },
  ],
} as const;

const WheelOfFortuneVipGame: React.FC<Omit<VipNewGamesProps, 'gameId'>> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
}) => {
  const [bet, setBet] = useState(250);
  const [mode, setMode] = useState<'classic' | 'vip'>('classic');
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [banner, setBanner] = useState('🎡 วงล้อเศรษฐี VIP · เลือกโหมดปกติ (สูงสุด 15x) หรือ High Roller (สูงสุด 50x)');

  const segments = WHEEL_MODES[mode];

  const spinWheel = () => {
    if (spinning || bankroll < bet) return;
    soundEngine.playChip();
    onAdjustBankroll(-bet);
    setSpinning(true);
    setBanner('กำลังหมุนวงล้อ VIP...');

    const winIndex = Math.floor(secureRandom() * segments.length);
    const segAngle = 360 / segments.length;
    // Align winIndex center to top pointer (0 deg)
    const targetAngle = 360 - (winIndex * segAngle + segAngle / 2);
    const nextRot = rotation - (rotation % 360) + 360 * 5 + targetAngle;
    setRotation(nextRot);

    window.setTimeout(() => {
      const seg = segments[winIndex];
      const payout = Math.round(bet * seg.mult);
      setSpinning(false);
      if (payout > 0) {
        onAdjustBankroll(payout);
        soundEngine.playWin(seg.mult >= 5);
        setBanner(`🎉 วงล้อหยุดที่ ${seg.label}! รับรางวัล +${formatChips(payout)} ชิป`);
      } else {
        soundEngine.playLose();
        setBanner('วงล้อหยุดที่ 0x ลองหมุนเสี่ยงโชคอีกครั้ง!');
      }
      onRecordRound(payout - bet);
    }, 2400);
  };

  return (
    <div className="max-w-3xl mx-auto p-3 sm:p-5 flex flex-col gap-3">
      <div className="rounded-2xl border border-amber-400/40 bg-[#0f1320] p-4 flex flex-col items-center gap-3">
        <div className="w-full flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-lg font-extrabold text-amber-300">🎡 วงล้อเศรษฐี VIP (Wheel of Fortune)</h3>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={spinning}
              onClick={() => setMode('classic')}
              className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                mode === 'classic' ? 'bg-amber-400 text-black' : 'bg-white/10 text-slate-300'
              }`}
            >
              โหมด Classic (15x)
            </button>
            <button
              type="button"
              disabled={spinning}
              onClick={() => setMode('vip')}
              className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                mode === 'vip' ? 'bg-rose-500 text-white' : 'bg-white/10 text-slate-300'
              }`}
            >
              โหมด VIP High Roller (50x)
            </button>
          </div>
        </div>

        <div className="relative flex flex-col items-center my-1">
          <div className="text-2xl text-amber-300 -mb-2 z-10">▼</div>
          <svg
            viewBox="0 0 240 240"
            className="w-60 h-60 sm:w-64 sm:h-64 drop-shadow-2xl"
            style={{
              transform: `rotate(${rotation}deg)`,
              transition: spinning ? 'transform 2.35s cubic-bezier(0.15, 0.85, 0.2, 1)' : 'none',
            }}
          >
            {segments.map((seg, i) => {
              const step = (Math.PI * 2) / segments.length;
              const startA = i * step - Math.PI / 2;
              const endA = startA + step;
              const x1 = 120 + 112 * Math.cos(startA);
              const y1 = 120 + 112 * Math.sin(startA);
              const x2 = 120 + 112 * Math.cos(endA);
              const y2 = 120 + 112 * Math.sin(endA);
              const midA = (startA + endA) / 2;
              const tx = 120 + 78 * Math.cos(midA);
              const ty = 120 + 78 * Math.sin(midA);
              return (
                <g key={i}>
                  <path
                    d={`M120,120 L${x1},${y1} A112,112 0 0,1 ${x2},${y2} Z`}
                    fill={seg.color}
                    stroke="#d4af37"
                    strokeWidth="1.2"
                  />
                  <text
                    x={tx}
                    y={ty}
                    fill="#ffffff"
                    fontSize="10"
                    fontWeight="800"
                    textAnchor="middle"
                    dominantBaseline="middle"
                  >
                    {seg.label}
                  </text>
                </g>
              );
            })}
            <circle cx="120" cy="120" r="22" fill="#0b0f17" stroke="#d4af37" strokeWidth="3" />
            <text x="120" y="123" fill="#fde68a" fontSize="10" fontWeight="900" textAnchor="middle">
              VIP
            </text>
          </svg>
        </div>

        <div className="text-xs sm:text-sm font-semibold text-amber-200 text-center">{banner}</div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <BetControlBar bet={bet} bankroll={bankroll} disabled={spinning} onChangeBet={setBet} />
        <button
          type="button"
          disabled={spinning || bankroll < bet}
          onClick={spinWheel}
          className="px-7 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-black text-sm font-extrabold disabled:opacity-40 ml-auto cursor-pointer"
        >
          {spinning ? 'กำลังหมุนวงล้อ...' : 'หมุนวงล้อ VIP'}
        </button>
      </div>
    </div>
  );
};

export const VipNewGames: React.FC<VipNewGamesProps> = (props) => {
  if (props.gameId === 'tower') return <TowerLegendGame {...props} />;
  if (props.gameId === 'hilo') return <HiLoStreakGame {...props} />;
  return <WheelOfFortuneVipGame {...props} />;
};
