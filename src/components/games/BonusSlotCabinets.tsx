import React, { useEffect, useRef, useState } from 'react';
import { formatChips } from '../../game/storage';
import { secureRandom } from '../../game/rng';
import { soundEngine } from '../../game/sound';
import { BetControlBar } from '../BetControlBar';
import { GameTableProps } from './BaccaratGame';

// ============================================================================
// 1. MAHJONG WAYS BKK (5x4 Gold-Plated Tile Cascade + Escalating x1->x2->x3->x5)
// ============================================================================
interface MahjongTile {
  id: string;
  emoji: string;
  label: string;
  payout: number;
  isGold: boolean;
  isWild?: boolean;
  isScatter?: boolean;
}

const MAHJONG_POOL: Array<{ id: string; emoji: string; label: string; payout: number; weight: number }> = [
  { id: 'fa', emoji: '🀅', label: '发 มังกรเขียว', payout: 3.2, weight: 8 },
  { id: 'zhong', emoji: '🀄', label: '中 มังกรแดง', payout: 2.5, weight: 10 },
  { id: 'bai', emoji: '🀆', label: '白 ไพ่ขาว', payout: 1.8, weight: 13 },
  { id: 'wan', emoji: '🀇', label: 'หมื่นทอง', payout: 1.2, weight: 18 },
  { id: 'tiao', emoji: '🀐', label: 'ไผ่หยก', payout: 0.9, weight: 21 },
  { id: 'tong', emoji: '🀙', label: 'เหรียญกลม', payout: 0.7, weight: 24 },
  { id: 'scatter', emoji: '🏮', label: 'โคม Scatter', payout: 0, weight: 5 },
];

function rollMahjongTile(col: number): MahjongTile {
  const total = MAHJONG_POOL.reduce((s, p) => s + p.weight, 0);
  let r = secureRandom() * total;
  let picked = MAHJONG_POOL[MAHJONG_POOL.length - 1];
  for (const item of MAHJONG_POOL) {
    r -= item.weight;
    if (r <= 0) {
      picked = item;
      break;
    }
  }
  const isScatter = picked.id === 'scatter';
  const isGold = !isScatter && col >= 1 && col <= 3 && secureRandom() < 0.22;
  return {
    id: picked.id,
    emoji: picked.emoji,
    label: picked.label,
    payout: picked.payout,
    isGold,
    isScatter,
  };
}

function makeMahjongGrid(): MahjongTile[][] {
  return Array.from({ length: 4 }, () =>
    Array.from({ length: 5 }, (_, c) => rollMahjongTile(c))
  );
}

export const MahjongWaysBkkCabinet: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
}) => {
  const [bet, setBet] = useState(100);
  const [grid, setGrid] = useState<MahjongTile[][]>(() => makeMahjongGrid());
  const [spinning, setSpinning] = useState(false);
  const [cascadeStep, setCascadeStep] = useState(0);
  const [freeSpins, setFreeSpins] = useState(0);
  const [winCells, setWinCells] = useState<Set<string>>(new Set());
  const [banner, setBanner] = useState('ไพ่นกกระจอกทองคำ 5×4 · ไพ่กรอบทองแตกแล้วแปลงเป็น WILD + ตัวคูณไต่ระดับ x1→x5');
  const timersRef = useRef<number[]>([]);
  const spinningRef = useRef(false);
  const bankrollRef = useRef(bankroll);
  bankrollRef.current = bankroll;
  const freeSpinsRef = useRef(0);

  useEffect(() => {
    onActiveBetChange(spinning || freeSpins > 0 ? bet : 0);
  }, [spinning, freeSpins, bet, onActiveBetChange]);

  useEffect(() => () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const multSteps = freeSpins > 0 ? [2, 4, 6, 10] : [1, 2, 3, 5];

  const handleSpin = (forceBonus = false) => {
    if (spinningRef.current) return;
    const isFree = !forceBonus && freeSpinsRef.current > 0;
    const cost = forceBonus ? bet * 45 : isFree ? 0 : bet;
    if (bankrollRef.current < cost) return;

    spinningRef.current = true;
    bankrollRef.current -= cost;
    soundEngine.playChip();
    if (cost > 0) onAdjustBankroll(-cost);
    if (isFree) {
      freeSpinsRef.current = Math.max(0, freeSpinsRef.current - 1);
      setFreeSpins(freeSpinsRef.current);
    }

    setSpinning(true);
    setCascadeStep(0);
    setWinCells(new Set());
    setBanner(isFree ? 'กำลังหมุนฟรีสปินไพ่นกกระจอก...' : 'กำลังสับไพ่นกกระจอก...');

    let currentGrid = makeMahjongGrid();
    if (forceBonus) {
      currentGrid[1][1] = { id: 'scatter', emoji: '🏮', label: 'โคม Scatter', payout: 0, isGold: false, isScatter: true };
      currentGrid[2][2] = { id: 'scatter', emoji: '🏮', label: 'โคม Scatter', payout: 0, isGold: false, isScatter: true };
      currentGrid[1][3] = { id: 'scatter', emoji: '🏮', label: 'โคม Scatter', payout: 0, isGold: false, isScatter: true };
    }

    const t0 = window.setTimeout(() => {
      let totalWin = 0;
      let step = 0;
      const runCascade = (g: MahjongTile[][]) => {
        setGrid(g);
        // Ways-to-win left-to-right across reels 0,1,2,(3,4)
        const matched = new Set<string>();
        let stepWin = 0;
        const baseSymbols = new Set<string>();
        for (let r = 0; r < 4; r++) {
          const cell = g[r][0];
          if (!cell.isScatter && !cell.isWild) baseSymbols.add(cell.id);
        }

        baseSymbols.forEach((symId) => {
          const colsMatched: number[][] = [];
          for (let c = 0; c < 5; c++) {
            const rowsInCol: number[] = [];
            for (let r = 0; r < 4; r++) {
              if (g[r][c].id === symId || g[r][c].isWild) rowsInCol.push(r);
            }
            if (rowsInCol.length > 0) {
              colsMatched.push(rowsInCol);
            } else {
              break;
            }
          }
          if (colsMatched.length >= 3) {
            const ways = colsMatched.reduce((acc, rows) => acc * rows.length, 1);
            const symMeta = MAHJONG_POOL.find((p) => p.id === symId);
            const lengthBoost = colsMatched.length === 3 ? 0.32 : colsMatched.length === 4 ? 0.9 : 2.4;
            stepWin += Math.round(bet * (symMeta?.payout ?? 0.6) * lengthBoost * Math.min(ways, 8));
            colsMatched.forEach((rows, cIdx) => {
              rows.forEach((rIdx) => matched.add(`${rIdx}-${cIdx}`));
            });
          }
        });

        const mult = multSteps[Math.min(step, multSteps.length - 1)];
        if (stepWin > 0 && step < 4) {
          const payoutNow = Math.round(stepWin * mult);
          totalWin += payoutNow;
          setCascadeStep(step);
          setWinCells(matched);
          soundEngine.playTick();
          setBanner(`คอมโบ #${step + 1} (x${mult}) แตก +${formatChips(payoutNow)} ชิป!`);

          const nextG = g.map((row) => [...row]);
          for (let c = 0; c < 5; c++) {
            const kept: MahjongTile[] = [];
            for (let r = 3; r >= 0; r--) {
              if (matched.has(`${r}-${c}`)) {
                if (g[r][c].isGold) {
                  kept.unshift({
                    id: 'wild',
                    emoji: '🪙',
                    label: 'WILD ทอง',
                    payout: 0,
                    isGold: false,
                    isWild: true,
                  });
                }
              } else {
                kept.unshift(g[r][c]);
              }
            }
            while (kept.length < 4) {
              kept.unshift(rollMahjongTile(c));
            }
            for (let r = 0; r < 4; r++) nextG[r][c] = kept[r];
          }

          step += 1;
          const tNext = window.setTimeout(() => runCascade(nextG), 460);
          timersRef.current.push(tNext);
        } else {
          // Check scatters
          let scatters = 0;
          for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 5; c++) {
              if (g[r][c].isScatter) scatters += 1;
            }
          }
          let fsMsg = '';
          if (scatters >= 3) {
            const added = 8 + (scatters - 3) * 2;
            freeSpinsRef.current = Math.min(20, freeSpinsRef.current + added);
            setFreeSpins(freeSpinsRef.current);
            fsMsg = ` · 🏮 เข้าฟรีสปิน +${added} รอบ (คูณ x2–x10)!`;
            soundEngine.playWin(true);
          }

          setWinCells(new Set());
          spinningRef.current = false;
          setSpinning(false);
          if (totalWin > 0) {
            bankrollRef.current += totalWin;
            onAdjustBankroll(totalWin);
            soundEngine.playWin(totalWin >= bet * 6);
            setBanner(`ชนะรวม +${formatChips(totalWin)} ชิป${fsMsg}`);
          } else {
            soundEngine.playLose();
            setBanner(fsMsg ? `ได้โบนัสฟรีสปิน${fsMsg}` : 'รอบนี้ยังไม่เข้าแถว ลองหมุนต่อได้เลย');
          }
          onRecordRound(totalWin - cost);
        }
      };
      runCascade(currentGrid);
    }, 340);
    timersRef.current.push(t0);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl border-2 border-emerald-500/45 bg-[#091813] p-3 sm:p-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <span className="text-lg font-extrabold text-amber-300">🀄 Mahjong Ways BKK</span>
            {freeSpins > 0 && (
              <span className="px-2 py-0.5 rounded bg-amber-500 text-black text-xs font-extrabold">
                FREE SPINS: {freeSpins}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {multSteps.map((m, idx) => (
              <span
                key={m}
                className={`px-2 py-0.5 rounded text-xs font-mono-num font-bold ${
                  cascadeStep === idx
                    ? 'bg-amber-400 text-black'
                    : 'bg-[#122a22] text-emerald-200/70 border border-emerald-500/25'
                }`}
              >
                x{m}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {grid.map((row, r) =>
            row.map((tile, c) => {
              const isWin = winCells.has(`${r}-${c}`);
              return (
                <div
                  key={`${r}-${c}`}
                  className={`h-16 sm:h-20 rounded-xl flex flex-col items-center justify-center border-2 transition-all ${
                    isWin
                      ? 'bg-amber-500/35 border-amber-300 scale-105'
                      : tile.isWild
                      ? 'bg-amber-900/50 border-amber-400'
                      : tile.isGold
                      ? 'bg-[#2a230b] border-amber-400/80'
                      : 'bg-[#11241d] border-emerald-500/20'
                  }`}
                >
                  <span className="text-2xl sm:text-3xl leading-none">{tile.emoji}</span>
                  <span className="text-[10px] font-bold text-amber-100/85 mt-0.5">
                    {tile.isWild ? 'WILD' : tile.isGold ? 'ทอง' : tile.label.split(' ')[0]}
                  </span>
                </div>
              );
            })
          )}
        </div>

        <div className="mt-3 text-center text-xs sm:text-sm font-semibold text-amber-200 min-h-[24px]">
          {banner}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
        <BetControlBar bet={bet} bankroll={bankroll} disabled={spinning || freeSpins > 0} onChangeBet={setBet} />
        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            disabled={spinning || freeSpins > 0 || bankroll < bet * 45}
            onClick={() => handleSpin(true)}
            className="px-3 py-2 rounded-lg bg-amber-950 border border-amber-400/50 text-amber-200 text-xs font-bold hover:bg-amber-900 disabled:opacity-40 cursor-pointer"
          >
            ซื้อฟรีสปิน ({formatChips(bet * 45)})
          </button>
          <button
            type="button"
            disabled={spinning || (freeSpins === 0 && bankroll < bet)}
            onClick={() => handleSpin(false)}
            className="px-6 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#04130d] text-sm font-extrabold disabled:opacity-40 cursor-pointer"
          >
            {spinning ? 'กำลังคอมโบ...' : freeSpins > 0 ? `หมุนฟรี (${freeSpins})` : 'หมุน Mahjong'}
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 2. LUCKY NEKO FORTUNE (5x4 Cat Multiplier +2x per Cat + High Volatility)
// ============================================================================
const NEKO_SYMBOLS = [
  { id: 'cat', emoji: '🐱', name: 'เนโกะ +2x', pay: 0, weight: 8 },
  { id: 'drum', emoji: '🥁', name: 'กลองไทโกะ', pay: 3.4, weight: 9 },
  { id: 'lantern', emoji: '🏮', name: 'โคมญี่ปุ่น', pay: 2.4, weight: 12 },
  { id: 'fan', emoji: '🪭', name: 'พัดแดง', pay: 1.7, weight: 15 },
  { id: 'sushi', emoji: '🍣', name: 'ซูชิโอโทโร่', pay: 1.2, weight: 20 },
  { id: 'onigiri', emoji: '🍙', name: 'โอนิกิริ', pay: 0.85, weight: 24 },
  { id: 'wild', emoji: '⛩️', name: 'WILD ศาลเจ้า', pay: 0, weight: 5 },
] as const;

type NekoSym = (typeof NEKO_SYMBOLS)[number];

function rollNeko(): NekoSym {
  const total = NEKO_SYMBOLS.reduce((s, x) => s + x.weight, 0);
  let r = secureRandom() * total;
  for (const s of NEKO_SYMBOLS) {
    r -= s.weight;
    if (r <= 0) return s;
  }
  return NEKO_SYMBOLS[5];
}

export const LuckyNekoCabinet: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
}) => {
  const [bet, setBet] = useState(100);
  const [grid, setGrid] = useState<NekoSym[][]>(() =>
    Array.from({ length: 4 }, () => Array.from({ length: 5 }, () => rollNeko()))
  );
  const [spinning, setSpinning] = useState(false);
  const [catMult, setCatMult] = useState(1);
  const [banner, setBanner] = useState('🐱 แมวกวัก Lucky Neko · เจอแมวทุกตัวบวกตัวคูณ +2x ทันทีในรอบนั้น!');

  const timersRef = useRef<number[]>([]);
  const spinningRef = useRef(false);
  const bankrollRef = useRef(bankroll);
  bankrollRef.current = bankroll;

  useEffect(() => {
    onActiveBetChange(spinning ? bet : 0);
  }, [spinning, bet, onActiveBetChange]);

  useEffect(() => () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const handleSpin = () => {
    if (spinningRef.current || bankrollRef.current < bet) return;
    spinningRef.current = true;
    bankrollRef.current -= bet;
    soundEngine.playChip();
    onAdjustBankroll(-bet);
    setSpinning(true);
    setBanner('กำลังเขย่าแมวกวักนำโชค...');

    const t = window.setTimeout(() => {
      const nextGrid = Array.from({ length: 4 }, () => Array.from({ length: 5 }, () => rollNeko()));
      let cats = 0;
      nextGrid.forEach((row) => row.forEach((cell) => { if (cell.id === 'cat') cats += 1; }));
      const roundMult = 1 + cats * 2;
      setCatMult(roundMult);
      setGrid(nextGrid);

      // Ways win check reels 0..4
      let baseWin = 0;
      const firstColIds = new Set(
        nextGrid.map((r) => r[0].id).filter((id) => id !== 'cat' && id !== 'wild')
      );
      firstColIds.forEach((symId) => {
        let len = 0;
        let ways = 1;
        for (let c = 0; c < 5; c++) {
          let count = 0;
          for (let r = 0; r < 4; r++) {
            if (nextGrid[r][c].id === symId || nextGrid[r][c].id === 'wild') count += 1;
          }
          if (count > 0) {
            len += 1;
            ways *= count;
          } else {
            break;
          }
        }
        if (len >= 3) {
          const meta = NEKO_SYMBOLS.find((x) => x.id === symId);
          const lenFactor = len === 3 ? 0.24 : len === 4 ? 0.72 : 2.1;
          baseWin += Math.round(bet * (meta?.pay ?? 0.5) * lenFactor * Math.min(ways, 6));
        }
      });

      const totalPayout = Math.round(baseWin * roundMult);
      spinningRef.current = false;
      setSpinning(false);
      if (totalPayout > 0) {
        bankrollRef.current += totalPayout;
        onAdjustBankroll(totalPayout);
        soundEngine.playWin(totalPayout >= bet * 6);
        setBanner(
          `🐱 แมวกวัก ${cats} ตัว (ตัวคูณ x${roundMult})! ชนะรางวัล +${formatChips(totalPayout)} ชิป`
        );
      } else {
        soundEngine.playLose();
        setBanner(
          cats > 0
            ? `ได้แมว ${cats} ตัว (x${roundMult}) แต่สัญลักษณ์ไม่เรียง 3 รีล`
            : 'รอบนี้แมวหลับ ยังไม่ถูกรางวัล'
        );
      }
      onRecordRound(totalPayout - bet);
    }, 420);
    timersRef.current.push(t);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl border-2 border-rose-500/50 bg-[#1a0b12] p-3 sm:p-4 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <span className="text-lg font-extrabold text-rose-200">🐱 Lucky Neko Fortune</span>
          <span className="px-3 py-1 rounded-lg bg-amber-400 text-black text-xs font-mono-num font-black">
            ตัวคูณแมวกวัก: x{catMult}
          </span>
        </div>

        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {grid.map((row, r) =>
            row.map((sym, c) => (
              <div
                key={`${r}-${c}`}
                className={`h-16 sm:h-20 rounded-xl flex flex-col items-center justify-center border ${
                  sym.id === 'cat'
                    ? 'bg-amber-500/25 border-amber-400'
                    : sym.id === 'wild'
                    ? 'bg-rose-600/30 border-rose-400'
                    : 'bg-[#26111c] border-rose-400/20'
                }`}
              >
                <span className="text-2xl sm:text-3xl leading-none">{sym.emoji}</span>
                <span className="text-[10px] text-rose-100/80 font-semibold mt-0.5">{sym.name}</span>
              </div>
            ))
          )}
        </div>

        <div className="mt-3 text-center text-xs sm:text-sm font-semibold text-amber-200 min-h-[24px]">
          {banner}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
        <BetControlBar bet={bet} bankroll={bankroll} disabled={spinning} onChangeBet={setBet} />
        <button
          type="button"
          disabled={spinning || bankroll < bet}
          onClick={handleSpin}
          className="px-6 py-2.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-sm font-extrabold disabled:opacity-40 ml-auto cursor-pointer"
        >
          {spinning ? 'กำลังหมุน...' : 'หมุน Lucky Neko'}
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 3. CYBER NEON 777 (Hold & Respin Jackpot Orbs: Mini / Minor / Major / Grand)
// ============================================================================
interface CyberCell {
  kind: 'normal' | 'orb';
  emoji: string;
  label: string;
  orbMult?: number;
  orbTier?: 'cash' | 'MINI' | 'MINOR' | 'MAJOR' | 'GRAND';
}

const CYBER_NORMALS = [
  { emoji: '7️⃣', label: '777', pay: 4.5, w: 8 },
  { emoji: '💎', label: 'เพชร', pay: 3.0, w: 12 },
  { emoji: '⚡', label: 'โวลต์', pay: 2.0, w: 18 },
  { emoji: '🍒', label: 'เชอร์รี่', pay: 1.2, w: 24 },
  { emoji: '🔔', label: 'ระฆัง', pay: 1.0, w: 26 },
];

function rollCyberCell(respinMode = false): CyberCell {
  const orbChance = respinMode ? 0.24 : 0.16;
  if (secureRandom() < orbChance) {
    const r = secureRandom();
    if (r < 0.004) return { kind: 'orb', emoji: '👑', label: 'GRAND 500x', orbMult: 500, orbTier: 'GRAND' };
    if (r < 0.025) return { kind: 'orb', emoji: '🟣', label: 'MAJOR 120x', orbMult: 120, orbTier: 'MAJOR' };
    if (r < 0.09) return { kind: 'orb', emoji: '🔵', label: 'MINOR 40x', orbMult: 40, orbTier: 'MINOR' };
    if (r < 0.22) return { kind: 'orb', emoji: '🟢', label: 'MINI 15x', orbMult: 15, orbTier: 'MINI' };
    const cashMults = [1, 2, 3, 5, 8];
    const m = cashMults[Math.floor(secureRandom() * cashMults.length)];
    return { kind: 'orb', emoji: '⚡', label: `${m}x`, orbMult: m, orbTier: 'cash' };
  }
  const total = CYBER_NORMALS.reduce((s, x) => s + x.w, 0);
  let p = secureRandom() * total;
  for (const item of CYBER_NORMALS) {
    p -= item.w;
    if (p <= 0) return { kind: 'normal', emoji: item.emoji, label: item.label };
  }
  return { kind: 'normal', emoji: '🔔', label: 'ระฆัง' };
}

export const CyberNeon777Cabinet: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
}) => {
  const [bet, setBet] = useState(100);
  const [grid, setGrid] = useState<CyberCell[][]>(() =>
    Array.from({ length: 3 }, () => Array.from({ length: 5 }, () => rollCyberCell(false)))
  );
  const [lockedOrbs, setLockedOrbs] = useState<Record<string, CyberCell>>({});
  const [respinsLeft, setRespinsLeft] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [banner, setBanner] = useState('⚡ Cyber Neon 777 · เก็บลูกแก้วพลังงาน 4 ลูกขึ้นไป เข้าโหมด Hold & Respin ล่า GRAND 500x!');

  const timersRef = useRef<number[]>([]);
  const spinningRef = useRef(false);
  const bankrollRef = useRef(bankroll);
  bankrollRef.current = bankroll;
  const gridRef = useRef(grid);
  gridRef.current = grid;
  const holdRespinRef = useRef(false);
  const respinsLeftRef = useRef(0);
  const lockedOrbsRef = useRef<Record<string, CyberCell>>({});

  const inHoldRespin = respinsLeft > 0;

  useEffect(() => {
    onActiveBetChange(spinning || inHoldRespin ? bet : 0);
  }, [spinning, inHoldRespin, bet, onActiveBetChange]);

  useEffect(() => () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const spinMain = () => {
    if (spinningRef.current) return;
    const isRespin = holdRespinRef.current && respinsLeftRef.current > 0;
    const cost = isRespin ? 0 : bet;
    if (!isRespin && bankrollRef.current < cost) return;

    spinningRef.current = true;
    bankrollRef.current -= cost;
    soundEngine.playChip();
    if (cost > 0) onAdjustBankroll(-cost);
    setSpinning(true);

    const t = window.setTimeout(() => {
      if (isRespin) {
        const nextLocked = { ...lockedOrbsRef.current };
        let gotNewOrb = false;
        const nextGrid = gridRef.current.map((row, r) =>
          row.map((cell, c) => {
            const key = `${r}-${c}`;
            if (nextLocked[key]) return nextLocked[key];
            const rolled = rollCyberCell(true);
            if (rolled.kind === 'orb') {
              nextLocked[key] = rolled;
              gotNewOrb = true;
            }
            return rolled;
          })
        );
        gridRef.current = nextGrid;
        setGrid(nextGrid);
        lockedOrbsRef.current = nextLocked;
        setLockedOrbs(nextLocked);
        const totalOrbs = Object.keys(nextLocked).length;
        const nextRemaining = totalOrbs >= 15 ? 0 : gotNewOrb ? 3 : respinsLeftRef.current - 1;
        respinsLeftRef.current = nextRemaining;
        holdRespinRef.current = nextRemaining > 0;
        setRespinsLeft(nextRemaining);
        spinningRef.current = false;
        setSpinning(false);

        if (nextRemaining <= 0) {
          const sumMult = Object.values(nextLocked).reduce((s, o) => s + (o.orbMult ?? 0), 0);
          const fullBoardBonus = totalOrbs >= 15 ? 500 : 0;
          const payout = Math.round(bet * (sumMult + fullBoardBonus));
          bankrollRef.current += payout;
          onAdjustBankroll(payout);
          onRecordRound(payout);
          soundEngine.playWin(true);
          lockedOrbsRef.current = {};
          setLockedOrbs({});
          setBanner(`🏆 จบ Hold & Respin! รวมลูกแก้ว ${totalOrbs} ลูก (${sumMult + fullBoardBonus}x) รับ +${formatChips(payout)} ชิป!`);
        } else {
          soundEngine.playTick();
          setBanner(
            gotNewOrb
              ? `⚡ ได้ลูกแก้วเพิ่ม! รีเซ็ต Respin เป็น 3 รอบ (ล็อคแล้ว ${totalOrbs}/15 ลูก)`
              : `เหลือ Hold & Respin ${nextRemaining} รอบ (ล็อคแล้ว ${totalOrbs}/15 ลูก)`
          );
        }
        return;
      }

      const nextGrid = Array.from({ length: 3 }, () =>
        Array.from({ length: 5 }, () => rollCyberCell(false))
      );
      gridRef.current = nextGrid;
      setGrid(nextGrid);

      const orbs: Record<string, CyberCell> = {};
      nextGrid.forEach((row, r) =>
        row.forEach((cell, c) => {
          if (cell.kind === 'orb') orbs[`${r}-${c}`] = cell;
        })
      );

      if (Object.keys(orbs).length >= 4) {
        lockedOrbsRef.current = orbs;
        respinsLeftRef.current = 3;
        holdRespinRef.current = true;
        setLockedOrbs(orbs);
        setRespinsLeft(3);
        spinningRef.current = false;
        setSpinning(false);
        soundEngine.playWin(true);
        setBanner(`⚡ เข้าสู่โหมด HOLD & RESPIN! ล็อค ${Object.keys(orbs).length} ลูกแก้ว · กด Respin ฟรี 3 รอบ!`);
        onRecordRound(-cost);
        return;
      }

      // Check 3 horizontal lines
      let lineWin = 0;
      for (let r = 0; r < 3; r++) {
        const first = nextGrid[r][0];
        if (first.kind !== 'normal') continue;
        let streak = 1;
        for (let c = 1; c < 5; c++) {
          if (nextGrid[r][c].kind === 'normal' && nextGrid[r][c].emoji === first.emoji) streak += 1;
          else break;
        }
        if (streak >= 3) {
          const meta = CYBER_NORMALS.find((x) => x.emoji === first.emoji);
          const factor = streak === 3 ? 0.55 : streak === 4 ? 1.8 : 6.0;
          lineWin += Math.round(bet * (meta?.pay ?? 1) * factor);
        }
      }

      spinningRef.current = false;
      setSpinning(false);
      if (lineWin > 0) {
        bankrollRef.current += lineWin;
        onAdjustBankroll(lineWin);
        soundEngine.playWin(lineWin >= bet * 5);
        setBanner(`⚡ ชนะเพย์ไลน์ Cyber Neon +${formatChips(lineWin)} ชิป!`);
      } else {
        soundEngine.playLose();
        setBanner('ยังไม่เข้าไลน์หรือลูกแก้วครบ 4 ลูก ลองกดหมุนอีกครั้ง');
      }
      onRecordRound(lineWin - cost);
    }, 360);
    timersRef.current.push(t);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl border-2 border-cyan-400/50 bg-[#080d1c] p-3 sm:p-4 shadow-xl">
        <div className="grid grid-cols-4 gap-1.5 mb-3 text-center">
          {[
            ['MINI', '15x', 'border-emerald-400/50 text-emerald-300'],
            ['MINOR', '40x', 'border-sky-400/50 text-sky-300'],
            ['MAJOR', '120x', 'border-purple-400/50 text-purple-300'],
            ['GRAND', '500x', 'border-amber-400 text-amber-300'],
          ].map(([tier, val, cls]) => (
            <div key={tier} className={`rounded-lg border bg-black/50 py-1 ${cls}`}>
              <div className="text-[10px] font-bold">{tier}</div>
              <div className="text-xs font-mono-num font-black">{val}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-5 gap-2">
          {grid.map((row, r) =>
            row.map((cell, c) => {
              const isLocked = Boolean(lockedOrbs[`${r}-${c}`]);
              return (
                <div
                  key={`${r}-${c}`}
                  className={`h-20 rounded-xl flex flex-col items-center justify-center border-2 ${
                    isLocked || cell.kind === 'orb'
                      ? 'bg-cyan-500/20 border-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.35)]'
                      : 'bg-[#101830] border-indigo-400/20'
                  }`}
                >
                  <span className="text-2xl sm:text-3xl leading-none">{cell.emoji}</span>
                  <span className="text-[11px] font-mono-num font-bold text-cyan-100 mt-1">
                    {cell.label}
                  </span>
                </div>
              );
            })
          )}
        </div>

        <div className="mt-3 text-center text-xs sm:text-sm font-semibold text-cyan-200 min-h-[24px]">
          {banner}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
        <BetControlBar bet={bet} bankroll={bankroll} disabled={spinning || inHoldRespin} onChangeBet={setBet} />
        <button
          type="button"
          disabled={spinning || (!inHoldRespin && bankroll < bet)}
          onClick={spinMain}
          className="px-6 py-2.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-[#05101d] text-sm font-extrabold disabled:opacity-40 ml-auto cursor-pointer"
        >
          {spinning ? 'กำลังชาร์จ...' : inHoldRespin ? `RESPIN ฟรี (${respinsLeft})` : 'หมุน Cyber 777'}
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 4. SWEET BONANZA SIAM (6x5 Scatter-Pay Thai Fruits + Rainbow Bombs x2–x50)
// ============================================================================
interface SiamFruit {
  id: string;
  emoji: string;
  name: string;
  pay8: number;
  weight: number;
  bombMult?: number;
}

const SIAM_FRUITS: readonly SiamFruit[] = [
  { id: 'durian', emoji: '🍈', name: 'ทุเรียนทอง', pay8: 3.5, weight: 9 },
  { id: 'mango', emoji: '🥭', name: 'มะม่วงสุก', pay8: 2.2, weight: 13 },
  { id: 'coconut', emoji: '🥥', name: 'มะพร้าวน้ำหอม', pay8: 1.5, weight: 16 },
  { id: 'pineapple', emoji: '🍍', name: 'สับปะรด', pay8: 1.1, weight: 19 },
  { id: 'watermelon', emoji: '🍉', name: 'แตงโม', pay8: 0.85, weight: 22 },
  { id: 'banana', emoji: '🍌', name: 'กล้วยหอม', pay8: 0.65, weight: 25 },
  { id: 'bomb', emoji: '💣', name: 'ระเบิดคูณ', pay8: 0, weight: 3.5 },
];

function rollSiamCell(): SiamFruit {
  const total = SIAM_FRUITS.reduce((s, x) => s + x.weight, 0);
  let r = secureRandom() * total;
  for (const f of SIAM_FRUITS) {
    r -= f.weight;
    if (r <= 0) {
      if (f.id === 'bomb') {
        const mults = [2, 3, 5, 8, 12, 25, 50];
        const pick = mults[Math.floor(Math.pow(secureRandom(), 2.2) * mults.length)];
        return { ...f, bombMult: pick, name: `x${pick}` };
      }
      return f;
    }
  }
  return SIAM_FRUITS[5];
}

export const SweetBonanzaSiamCabinet: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
}) => {
  const [bet, setBet] = useState(100);
  const [grid, setGrid] = useState<SiamFruit[][]>(() =>
    Array.from({ length: 5 }, () => Array.from({ length: 6 }, () => rollSiamCell()))
  );
  const [spinning, setSpinning] = useState(false);
  const [winningIds, setWinningIds] = useState<Set<string>>(new Set());
  const [banner, setBanner] = useState('🥭 Sweet Bonanza Siam 6×5 · แตกทุกที่แค่ครบ 8 ชิ้นขึ้นไป + ระเบิดสายรุ้งคูณสูงสุด x50!');

  const timersRef = useRef<number[]>([]);
  const spinningRef = useRef(false);
  const bankrollRef = useRef(bankroll);
  bankrollRef.current = bankroll;

  useEffect(() => {
    onActiveBetChange(spinning ? bet : 0);
  }, [spinning, bet, onActiveBetChange]);

  useEffect(() => () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const handleSpin = () => {
    if (spinningRef.current || bankrollRef.current < bet) return;
    spinningRef.current = true;
    bankrollRef.current -= bet;
    soundEngine.playChip();
    onAdjustBankroll(-bet);
    setSpinning(true);
    setWinningIds(new Set());

    const t = window.setTimeout(() => {
      const nextGrid = Array.from({ length: 5 }, () =>
        Array.from({ length: 6 }, () => rollSiamCell())
      );
      setGrid(nextGrid);

      const counts: Record<string, number> = {};
      let bombSum = 0;
      nextGrid.forEach((row) =>
        row.forEach((cell) => {
          if (cell.id === 'bomb') {
            bombSum += cell.bombMult ?? 2;
          } else {
            counts[cell.id] = (counts[cell.id] ?? 0) + 1;
          }
        })
      );

      let baseWin = 0;
      const winSet = new Set<string>();
      Object.entries(counts).forEach(([id, cnt]) => {
        if (cnt >= 8) {
          winSet.add(id);
          const meta = SIAM_FRUITS.find((f) => f.id === id);
          const extra = cnt >= 12 ? 2.4 : cnt >= 10 ? 1.45 : 0.72;
          baseWin += Math.round(bet * (meta?.pay8 ?? 0.6) * extra);
        }
      });

      const appliedMult = baseWin > 0 && bombSum > 0 ? bombSum : 1;
      const totalPayout = Math.round(baseWin * appliedMult);
      setWinningIds(winSet);
      spinningRef.current = false;
      setSpinning(false);

      if (totalPayout > 0) {
        bankrollRef.current += totalPayout;
        onAdjustBankroll(totalPayout);
        soundEngine.playWin(totalPayout >= bet * 6);
        setBanner(
          bombSum > 0
            ? `💣 ระเบิดคูณรวม x${bombSum}! ผลไม้แตกกระจายรับ +${formatChips(totalPayout)} ชิป!`
            : `🥭 ผลไม้ครบ 8 ชิ้น! รับรางวัล +${formatChips(totalPayout)} ชิป`
        );
      } else {
        soundEngine.playLose();
        setBanner('ยังไม่ครบ 8 ชิ้นในรอบนี้ ลองกดหมุนต่อได้เลย');
      }
      onRecordRound(totalPayout - bet);
    }, 380);
    timersRef.current.push(t);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl border-2 border-pink-400/50 bg-[#220d26] p-3 sm:p-4 shadow-xl">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-lg font-extrabold text-pink-200">🥭 Sweet Bonanza Siam (6×5)</span>
          <span className="text-xs font-bold text-amber-300">Scatter-Pay 8+ ชิ้น + 💣 คูณ x2–x50</span>
        </div>

        <div className="grid grid-cols-6 gap-1.5">
          {grid.map((row, r) =>
            row.map((cell, c) => {
              const isWin = winningIds.has(cell.id);
              return (
                <div
                  key={`${r}-${c}`}
                  className={`h-14 sm:h-16 rounded-xl flex flex-col items-center justify-center border ${
                    cell.id === 'bomb'
                      ? 'bg-amber-500/30 border-amber-300'
                      : isWin
                      ? 'bg-pink-500/35 border-pink-300 scale-105'
                      : 'bg-[#311438] border-pink-400/20'
                  }`}
                >
                  <span className="text-xl sm:text-2xl leading-none">{cell.emoji}</span>
                  {cell.id === 'bomb' && (
                    <span className="text-[10px] font-mono-num font-black text-amber-200">
                      x{cell.bombMult}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="mt-3 text-center text-xs sm:text-sm font-semibold text-pink-100 min-h-[24px]">
          {banner}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
        <BetControlBar bet={bet} bankroll={bankroll} disabled={spinning} onChangeBet={setBet} />
        <button
          type="button"
          disabled={spinning || bankroll < bet}
          onClick={handleSpin}
          className="px-6 py-2.5 rounded-lg bg-pink-500 hover:bg-pink-400 text-white text-sm font-extrabold disabled:opacity-40 ml-auto cursor-pointer"
        >
          {spinning ? 'กำลังโปรยผลไม้...' : 'หมุน Bonanza Siam'}
        </button>
      </div>
    </div>
  );
};
