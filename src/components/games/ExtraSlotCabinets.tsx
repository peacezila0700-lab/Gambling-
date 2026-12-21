import React, { useEffect, useRef, useState } from 'react';
import { formatChips } from '../../game/storage';
import { soundEngine } from '../../game/sound';
import { secureRandom } from '../../game/rng';
import { BetControlBar } from '../BetControlBar';
import { GameTableProps } from './BaccaratGame';

interface SlotTileDef {
  id: string;
  glyph: string;
  label: string;
  mult: number;
  weight: number;
  bg: string;
}

function weightedPick(pool: SlotTileDef[]): SlotTileDef {
  const total = pool.reduce((s, x) => s + x.weight, 0);
  let r = secureRandom() * total;
  for (const item of pool) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return pool[0];
}

// ============================================================================
// 1. YAOWARAT GOLD 5x3 (Chinatown Golden Dragon Multiplier Cascade Slot)
// ============================================================================
const YAOWARAT_TILES: SlotTileDef[] = [
  { id: 'dragon', glyph: '🐉', label: 'มังกรทอง', mult: 8.5, weight: 8, bg: 'from-amber-700/60 to-red-900/70 border-amber-400/60' },
  { id: 'ingot', glyph: '🪙', label: 'ตำลึงทอง', mult: 5.0, weight: 12, bg: 'from-yellow-700/50 to-amber-950/70 border-yellow-400/50' },
  { id: 'lantern', glyph: '🏮', label: 'โคมเยาวราช', mult: 3.2, weight: 17, bg: 'from-rose-800/55 to-red-950/70 border-rose-400/45' },
  { id: 'jade', glyph: '🧿', label: 'หยกจักรพรรดิ', mult: 2.2, weight: 21, bg: 'from-emerald-800/55 to-teal-950/70 border-emerald-400/40' },
  { id: 'coin', glyph: '🧧', label: 'อั่งเปา', mult: 1.5, weight: 24, bg: 'from-red-900/45 to-slate-900/80 border-red-400/35' },
  { id: 'wild', glyph: '👑', label: 'WILD x2', mult: 12.0, weight: 6, bg: 'from-amber-500/55 to-yellow-900/80 border-yellow-300' },
  { id: 'scatter', glyph: '✨', label: 'FREE SPIN', mult: 4.0, weight: 6, bg: 'from-fuchsia-700/55 to-amber-900/70 border-amber-300' },
];

export const YaowaratGoldCabinet: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
  minBet = 10,
  maxBet,
  currencyMode = 'THB',
}) => {
  const effectiveMin = Math.max(10, minBet);
  const effectiveMax = maxBet ?? Number.POSITIVE_INFINITY;
  const [bet, setBet] = useState(() => Math.min(Math.max(100, effectiveMin), effectiveMax));
  const [grid, setGrid] = useState<SlotTileDef[][]>(() =>
    Array.from({ length: 3 }, () => Array.from({ length: 5 }, () => weightedPick(YAOWARAT_TILES)))
  );
  const [spinning, setSpinning] = useState(false);
  const [freeSpins, setFreeSpins] = useState(0);
  const [mult, setMult] = useState(1);
  const [winSet, setWinSet] = useState<Set<string>>(new Set());
  const [banner, setBanner] = useState('เยาวราชทองคำ 5×3 · มังกรทอง Wild x2 + โบนัสฟรีสปินตัวคูณสะสมสูงสุด x20!');
  const timerRef = useRef<number | null>(null);
  const fsRef = useRef(0);
  const multRef = useRef(1);
  const bankRef = useRef(bankroll);
  bankRef.current = bankroll;

  useEffect(() => {
    setBet((prev) => Math.min(Math.max(prev, effectiveMin), effectiveMax));
  }, [effectiveMin, effectiveMax]);

  useEffect(() => {
    onActiveBetChange(spinning || freeSpins > 0 ? bet : 0);
  }, [spinning, freeSpins, bet, onActiveBetChange]);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  const spin = (buyBonus = false) => {
    if (spinning) return;
    const isFree = !buyBonus && fsRef.current > 0;
    const cost = buyBonus ? bet * 45 : isFree ? 0 : bet;
    if (bankRef.current < cost) return;

    setSpinning(true);
    setWinSet(new Set());
    soundEngine.playChip();
    if (cost > 0) {
      bankRef.current -= cost;
      onAdjustBankroll(-cost);
    }
    if (buyBonus) {
      fsRef.current = 8;
      multRef.current = 2;
      setFreeSpins(8);
      setMult(2);
    } else if (isFree) {
      fsRef.current = Math.max(0, fsRef.current - 1);
      setFreeSpins(fsRef.current);
    } else {
      multRef.current = 1;
      setMult(1);
    }

    timerRef.current = window.setTimeout(() => {
      const nextGrid = Array.from({ length: 3 }, () =>
        Array.from({ length: 5 }, () => weightedPick(YAOWARAT_TILES))
      );
      if (buyBonus) {
        nextGrid[0][0] = YAOWARAT_TILES[6];
        nextGrid[1][2] = YAOWARAT_TILES[6];
        nextGrid[2][4] = YAOWARAT_TILES[6];
      }

      const wins = new Set<string>();
      let payout = 0;
      let scatters = 0;

      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 5; c++) {
          if (nextGrid[r][c].id === 'scatter') scatters++;
        }
        const first = nextGrid[r][0];
        let streak = 1;
        let wildCount = first.id === 'wild' ? 1 : 0;
        for (let c = 1; c < 5; c++) {
          const cur = nextGrid[r][c];
          if (cur.id === first.id || cur.id === 'wild' || first.id === 'wild') {
            streak++;
            if (cur.id === 'wild') wildCount++;
          } else {
            break;
          }
        }
        if (streak >= 3) {
          for (let c = 0; c < streak; c++) wins.add(`${r}-${c}`);
          const base = first.id === 'wild' ? 12 : first.mult;
          const lineMul = streak === 5 ? 3.5 : streak === 4 ? 1.8 : 0.75;
          payout += Math.round(bet * base * lineMul * (wildCount > 0 ? 1.8 : 1) * multRef.current * 0.36);
        }
      }

      // Bonus cluster of matching top symbols
      const dragonCount = nextGrid.flat().filter((t) => t.id === 'dragon' || t.id === 'wild').length;
      if (dragonCount >= 4) {
        payout += Math.round(bet * dragonCount * 0.9 * multRef.current);
      }

      if (scatters >= 3 && !buyBonus) {
        fsRef.current += 8;
        setFreeSpins(fsRef.current);
        multRef.current = Math.min(20, multRef.current + 1);
        setMult(multRef.current);
      } else if (isFree && payout > 0) {
        multRef.current = Math.min(20, multRef.current + 2);
        setMult(multRef.current);
      }

      setGrid(nextGrid);
      setWinSet(wins);
      setSpinning(false);

      if (payout > 0) {
        bankRef.current += payout;
        onAdjustBankroll(payout);
        soundEngine.playWin(payout >= bet * 6);
        setBanner(`🐉 มังกรทองแจกหนัก! รับ +${formatChips(payout)} (ตัวคูณ x${multRef.current})`);
      } else {
        soundEngine.playLose();
        setBanner(isFree ? `ฟรีสปินเหลือ ${fsRef.current} รอบ · ตัวคูณ x${multRef.current}` : 'ลองหมุนรับอั่งเปาเยาวราชอีกครั้ง!');
      }
      onRecordRound(payout - cost);
    }, 360);
  };

  return (
    <div className="flex flex-col items-center gap-3 w-full max-w-3xl mx-auto">
      <div className="w-full rounded-2xl border-2 border-amber-400/70 bg-gradient-to-b from-[#2c0b0e] via-[#1b080a] to-[#120506] p-4 shadow-[0_18px_45px_rgba(0,0,0,0.65)]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <div className="text-base font-black text-amber-300">🐉 เยาวราชทองคำ (Yaowarat Gold)</div>
            <div className="text-[11px] text-amber-100/70">{banner}</div>
          </div>
          <div className="flex items-center gap-2 font-mono-num text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 font-bold">
              ตัวคูณ x{mult}
            </span>
            {freeSpins > 0 && (
              <span className="px-2.5 py-1 rounded-lg bg-rose-600/80 text-white font-black">
                FREE {freeSpins}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-5 gap-2">
          {grid.flatMap((row, r) =>
            row.map((tile, c) => {
              const hit = winSet.has(`${r}-${c}`);
              return (
                <div
                  key={`${r}-${c}`}
                  className={`h-20 sm:h-24 rounded-xl border bg-gradient-to-b flex flex-col items-center justify-center transition-all ${tile.bg} ${
                    hit ? 'ring-2 ring-yellow-300 scale-[1.03]' : ''
                  } ${spinning ? 'opacity-65 animate-pulse' : ''}`}
                >
                  <span className="text-3xl sm:text-4xl leading-none">{tile.glyph}</span>
                  <span className="text-[9.5px] font-bold text-amber-100/85 mt-1">{tile.label}</span>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="w-full flex flex-wrap items-center justify-between gap-2.5">
        <BetControlBar
          bet={bet}
          bankroll={bankroll}
          minBet={effectiveMin}
          maxBet={maxBet}
          currencyMode={currencyMode}
          disabled={spinning || freeSpins > 0}
          onChangeBet={setBet}
        />
        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            disabled={spinning || freeSpins > 0 || bankroll < bet * 45}
            onClick={() => spin(true)}
            className="px-3.5 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 border border-amber-400/50 text-amber-100 text-xs font-extrabold disabled:opacity-35 cursor-pointer"
          >
            ซื้อฟรีสปิน ({formatChips(bet * 45)})
          </button>
          <button
            type="button"
            disabled={spinning || (freeSpins === 0 && bankroll < bet)}
            onClick={() => spin(false)}
            className="px-7 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1b080a] text-sm font-black disabled:opacity-40 cursor-pointer"
          >
            {spinning ? 'กำลังหมุน...' : freeSpins > 0 ? `หมุนฟรี (${freeSpins})` : 'หมุนมังกรทอง'}
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 2. NITRO DRIFT 777 (High-Volatility Street Racing Slot with Nitro Wilds)
// ============================================================================
const NITRO_TILES: SlotTileDef[] = [
  { id: 'nos', glyph: '🔵', label: 'NITRO x5', mult: 14.0, weight: 7, bg: 'from-cyan-600/60 to-blue-950/80 border-cyan-300' },
  { id: 'gtr', glyph: '🏎️', label: 'SUPERCAR', mult: 7.5, weight: 12, bg: 'from-fuchsia-800/55 to-slate-950/80 border-fuchsia-400/50' },
  { id: 'turbo', glyph: '🌀', label: 'TWIN TURBO', mult: 4.5, weight: 16, bg: 'from-sky-800/55 to-slate-950/80 border-sky-400/45' },
  { id: 'flag', glyph: '🏁', label: 'FINISH', mult: 2.8, weight: 20, bg: 'from-slate-700/65 to-slate-950/85 border-white/30' },
  { id: 'wheel', glyph: '🛞', label: 'SLICK TIRE', mult: 1.8, weight: 25, bg: 'from-zinc-800/65 to-black/85 border-white/15' },
  { id: 'seven', glyph: '7️⃣', label: 'SEVEN 777', mult: 9.5, weight: 9, bg: 'from-rose-700/60 to-indigo-950/80 border-rose-300/65' },
];

export const NitroDriftCabinet: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
  minBet = 10,
  maxBet,
  currencyMode = 'THB',
}) => {
  const effectiveMin = Math.max(10, minBet);
  const effectiveMax = maxBet ?? Number.POSITIVE_INFINITY;
  const [bet, setBet] = useState(() => Math.min(Math.max(100, effectiveMin), effectiveMax));
  const [grid, setGrid] = useState<SlotTileDef[][]>(() =>
    Array.from({ length: 3 }, () => Array.from({ length: 5 }, () => weightedPick(NITRO_TILES)))
  );
  const [spinning, setSpinning] = useState(false);
  const [nitroCharge, setNitroCharge] = useState(0); // 0..100 -> 100 triggers x10 Boost Spin
  const [winSet, setWinSet] = useState<Set<string>>(new Set());
  const [banner, setBanner] = useState('Nitro Drift 777 · เก็บถังไนโตรครบ 100% ปล่อยบูสต์ x10 ทันที!');
  const timerRef = useRef<number | null>(null);
  const bankRef = useRef(bankroll);
  bankRef.current = bankroll;

  useEffect(() => {
    setBet((prev) => Math.min(Math.max(prev, effectiveMin), effectiveMax));
  }, [effectiveMin, effectiveMax]);

  useEffect(() => {
    onActiveBetChange(spinning ? bet : 0);
  }, [spinning, bet, onActiveBetChange]);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  const spin = () => {
    if (spinning || bankRef.current < bet) return;
    setSpinning(true);
    setWinSet(new Set());
    soundEngine.playChip();
    bankRef.current -= bet;
    onAdjustBankroll(-bet);

    const isNitroBoost = nitroCharge >= 100;
    timerRef.current = window.setTimeout(() => {
      const nextGrid = Array.from({ length: 3 }, () =>
        Array.from({ length: 5 }, () => weightedPick(NITRO_TILES))
      );
      if (isNitroBoost) {
        nextGrid[1][1] = NITRO_TILES[0];
        nextGrid[1][2] = NITRO_TILES[0];
      }

      const wins = new Set<string>();
      let payout = 0;
      let nosFound = 0;

      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 5; c++) {
          if (nextGrid[r][c].id === 'nos') nosFound++;
        }
        const first = nextGrid[r][0];
        let streak = 1;
        for (let c = 1; c < 5; c++) {
          if (nextGrid[r][c].id === first.id || nextGrid[r][c].id === 'nos' || first.id === 'nos') streak++;
          else break;
        }
        if (streak >= 3) {
          for (let c = 0; c < streak; c++) wins.add(`${r}-${c}`);
          payout += Math.round(bet * first.mult * (streak === 5 ? 4 : streak === 4 ? 1.8 : 0.7) * 0.34);
        }
      }

      if (isNitroBoost) {
        payout = Math.round(Math.max(payout, bet * 4) * 2.5);
        setNitroCharge(0);
      } else {
        setNitroCharge((n) => Math.min(100, n + 14 + nosFound * 18));
      }

      setGrid(nextGrid);
      setWinSet(wins);
      setSpinning(false);

      if (payout > 0) {
        bankRef.current += payout;
        onAdjustBankroll(payout);
        soundEngine.playWin(payout >= bet * 5);
        setBanner(isNitroBoost ? `🔥 NITRO x10 ระเบิดรางวัล +${formatChips(payout)}!` : `⚡ เข้าเส้นชัย! ชนะ +${formatChips(payout)}`);
      } else {
        soundEngine.playLose();
        setBanner(`เก็บถังไนโตรได้ ${nosFound} ถัง · เร่งบูสต์ต่อได้เลย`);
      }
      onRecordRound(payout - bet);
    }, 320);
  };

  return (
    <div className="flex flex-col items-center gap-3 w-full max-w-3xl mx-auto">
      <div className="w-full rounded-2xl border-2 border-cyan-400/70 bg-gradient-to-b from-[#071321] via-[#060d18] to-[#040811] p-4 shadow-[0_18px_45px_rgba(0,0,0,0.65)]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <div className="text-base font-black text-cyan-300">🏎️ Nitro Drift 777</div>
            <div className="text-[11px] text-cyan-100/70">{banner}</div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono-num text-cyan-200 font-bold">
              NITRO {nitroCharge}%
            </span>
            <div className="w-24 h-2.5 rounded-full bg-white/10 overflow-hidden border border-cyan-400/40">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-fuchsia-500 transition-all"
                style={{ width: `${nitroCharge}%` }}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-5 gap-2">
          {grid.flatMap((row, r) =>
            row.map((tile, c) => {
              const hit = winSet.has(`${r}-${c}`);
              return (
                <div
                  key={`${r}-${c}`}
                  className={`h-20 sm:h-24 rounded-xl border bg-gradient-to-b flex flex-col items-center justify-center transition-all ${tile.bg} ${
                    hit ? 'ring-2 ring-cyan-300 scale-[1.03]' : ''
                  } ${spinning ? 'opacity-65 animate-pulse' : ''}`}
                >
                  <span className="text-3xl sm:text-4xl leading-none">{tile.glyph}</span>
                  <span className="text-[9.5px] font-bold text-white/85 mt-1">{tile.label}</span>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="w-full flex flex-wrap items-center justify-between gap-2.5">
        <BetControlBar
          bet={bet}
          bankroll={bankroll}
          minBet={effectiveMin}
          maxBet={maxBet}
          currencyMode={currencyMode}
          disabled={spinning}
          onChangeBet={setBet}
        />
        <button
          type="button"
          disabled={spinning || bankroll < bet}
          onClick={spin}
          className={`px-7 py-2.5 rounded-xl text-sm font-black disabled:opacity-40 cursor-pointer ml-auto ${
            nitroCharge >= 100
              ? 'bg-gradient-to-r from-cyan-400 to-fuchsia-500 text-white'
              : 'bg-cyan-400 hover:bg-cyan-300 text-[#071321]'
          }`}
        >
          {spinning ? 'กำลังซิ่ง...' : nitroCharge >= 100 ? '🔥 กดปล่อย NITRO x10!' : 'หมุนวงล้อซิ่ง'}
        </button>
      </div>
    </div>
  );
};
