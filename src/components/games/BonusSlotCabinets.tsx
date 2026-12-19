import React, { useEffect, useRef, useState } from 'react';
import {
  CyberCell,
  MahjongTile,
  makeMahjongGrid,
  NEKO_SYMBOLS,
  NekoSym,
  settleCyberHoldRespin,
  SiamFruit,
  spinCyberBase,
  spinLuckyNeko,
  spinMahjongWaysBkk,
  spinSweetBonanzaSiam,
  stepCyberRespin,
} from '../../game/bonusSlots';
import { formatChips } from '../../game/storage';
import { soundEngine } from '../../game/sound';
import { BetControlBar } from '../BetControlBar';
import { GameTableProps } from './BaccaratGame';

// ============================================================================
// 1. MAHJONG WAYS BKK (5x4 Gold-Plated Tile Cascade + Escalating Multipliers)
// ============================================================================
export const MahjongWaysBkkCabinet: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
  minBet = 10,
  maxBet,
  currencyMode = 'THB',
}) => {
  const effectiveMin = Math.max(1, Math.min(minBet, Math.max(1, Math.floor(bankroll))));
  const effectiveMax = Math.max(
    effectiveMin,
    Math.min(maxBet ?? Number.POSITIVE_INFINITY, Math.max(effectiveMin, Math.floor(bankroll)))
  );
  const [bet, setBet] = useState(() => Math.max(effectiveMin, Math.min(effectiveMax, 100)));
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
    setBet((prev) => Math.max(effectiveMin, Math.min(effectiveMax, prev)));
  }, [effectiveMin, effectiveMax]);

  useEffect(() => {
    onActiveBetChange(spinning || freeSpins > 0 ? bet : 0);
  }, [spinning, freeSpins, bet, onActiveBetChange]);

  useEffect(() => () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const multSteps = freeSpins > 0 ? [6, 10, 16, 25] : [1, 2, 3, 5];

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

    const res = spinMahjongWaysBkk(bet, { inFreeSpins: isFree, forceBonus });

    const tStart = window.setTimeout(() => {
      const steps = res.steps;
      steps.forEach((step, idx) => {
        const tStep = window.setTimeout(() => {
          setGrid(step.grid);
          setCascadeStep(Math.min(idx, 3));
          setWinCells(step.matched);
          if (step.stepPayout > 0) {
            soundEngine.playTick();
            setBanner(`คอมโบ #${idx + 1} (x${step.mult}) แตก +${formatChips(step.stepPayout)} ชิป!`);
          }

          if (idx === steps.length - 1) {
            const finishDelay = step.stepPayout > 0 ? 380 : 80;
            const tFinish = window.setTimeout(() => {
              setGrid(res.finalGrid);
              setWinCells(new Set());
              let fsMsg = '';
              if (res.freeSpinsAwarded > 0) {
                freeSpinsRef.current = Math.min(20, freeSpinsRef.current + res.freeSpinsAwarded);
                setFreeSpins(freeSpinsRef.current);
                fsMsg = ` · 🏮 เข้าฟรีสปิน +${res.freeSpinsAwarded} รอบ (คูณ x6–x25)!`;
                soundEngine.playWin(true);
              }

              spinningRef.current = false;
              setSpinning(false);
              if (res.totalPayout > 0) {
                bankrollRef.current += res.totalPayout;
                onAdjustBankroll(res.totalPayout);
                soundEngine.playWin(res.totalPayout >= bet * 6);
                setBanner(`ชนะรวม +${formatChips(res.totalPayout)} ชิป${fsMsg}`);
              } else {
                soundEngine.playLose();
                setBanner(fsMsg ? `ได้โบนัสฟรีสปิน${fsMsg}` : 'รอบนี้ยังไม่เข้าแถว ลองหมุนต่อได้เลย');
              }
              onRecordRound(res.totalPayout - cost);
            }, finishDelay);
            timersRef.current.push(tFinish);
          }
        }, idx * 430);
        timersRef.current.push(tStep);
      });
    }, 260);
    timersRef.current.push(tStart);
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
        <BetControlBar
          bet={bet}
          bankroll={bankroll}
          minBet={minBet}
          maxBet={maxBet}
          currencyMode={currencyMode}
          disabled={spinning || freeSpins > 0}
          onChangeBet={setBet}
        />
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
// 2. LUCKY NEKO FORTUNE (5x4 Cat Multiplier +2x per Cat)
// ============================================================================
export const LuckyNekoCabinet: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
  minBet = 10,
  maxBet,
  currencyMode = 'THB',
}) => {
  const effectiveMin = Math.max(1, Math.min(minBet, Math.max(1, Math.floor(bankroll))));
  const effectiveMax = Math.max(
    effectiveMin,
    Math.min(maxBet ?? Number.POSITIVE_INFINITY, Math.max(effectiveMin, Math.floor(bankroll)))
  );
  const [bet, setBet] = useState(() => Math.max(effectiveMin, Math.min(effectiveMax, 100)));
  const [grid, setGrid] = useState<NekoSym[][]>(() => spinLuckyNeko(100).grid);
  const [spinning, setSpinning] = useState(false);
  const [catMult, setCatMult] = useState(1);
  const [banner, setBanner] = useState('🐱 แมวกวัก Lucky Neko · เจอแมวทุกตัวบวกตัวคูณ +2x ทันทีในรอบนั้น!');

  const timersRef = useRef<number[]>([]);
  const spinningRef = useRef(false);
  const bankrollRef = useRef(bankroll);
  bankrollRef.current = bankroll;

  useEffect(() => {
    setBet((prev) => Math.max(effectiveMin, Math.min(effectiveMax, prev)));
  }, [effectiveMin, effectiveMax]);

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
      const res = spinLuckyNeko(bet);
      setCatMult(res.roundMult);
      setGrid(res.grid);
      spinningRef.current = false;
      setSpinning(false);

      if (res.totalPayout > 0) {
        bankrollRef.current += res.totalPayout;
        onAdjustBankroll(res.totalPayout);
        soundEngine.playWin(res.totalPayout >= bet * 6);
        setBanner(
          `🐱 แมวกวัก ${res.cats} ตัว (ตัวคูณ x${res.roundMult})! ชนะรางวัล +${formatChips(res.totalPayout)} ชิป`
        );
      } else {
        soundEngine.playLose();
        setBanner(
          res.cats > 0
            ? `ได้แมว ${res.cats} ตัว (x${res.roundMult}) แต่สัญลักษณ์ไม่เรียง 3 รีล`
            : 'รอบนี้แมวหลับ ยังไม่ถูกรางวัล'
        );
      }
      onRecordRound(res.totalPayout - bet);
    }, 380);
    timersRef.current.push(t);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl border-2 border-rose-500/50 bg-[#1a0b12] p-3 sm:p-4 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <span className="text-lg font-extrabold text-rose-200">🐱 Lucky Neko Fortune ({NEKO_SYMBOLS.length} สัญลักษณ์)</span>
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
        <BetControlBar
          bet={bet}
          bankroll={bankroll}
          minBet={minBet}
          maxBet={maxBet}
          currencyMode={currencyMode}
          disabled={spinning}
          onChangeBet={setBet}
        />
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
export const CyberNeon777Cabinet: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
  minBet = 10,
  maxBet,
  currencyMode = 'THB',
}) => {
  const effectiveMin = Math.max(1, Math.min(minBet, Math.max(1, Math.floor(bankroll))));
  const effectiveMax = Math.max(
    effectiveMin,
    Math.min(maxBet ?? Number.POSITIVE_INFINITY, Math.max(effectiveMin, Math.floor(bankroll)))
  );
  const [bet, setBet] = useState(() => Math.max(effectiveMin, Math.min(effectiveMax, 100)));
  const [grid, setGrid] = useState<CyberCell[][]>(() => spinCyberBase(100).grid);
  const [lockedOrbs, setLockedOrbs] = useState<Record<string, CyberCell>>({});
  const [respinsLeft, setRespinsLeft] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [banner, setBanner] = useState('⚡ Cyber Neon 777 · เก็บลูกแก้วพลังงาน 4 ลูกขึ้นไป เข้าโหมด Hold & Respin ล่า GRAND 250x!');

  const timersRef = useRef<number[]>([]);
  const spinningRef = useRef(false);
  const bankrollRef = useRef(bankroll);
  bankrollRef.current = bankroll;
  const gridRef = useRef(grid);
  gridRef.current = grid;
  const holdRespinRef = useRef(false);
  const respinsLeftRef = useRef(0);
  const lockedOrbsRef = useRef<Record<string, CyberCell>>({});
  const holdBetRef = useRef(100);
  const holdCostRef = useRef(100);

  const inHoldRespin = respinsLeft > 0;

  useEffect(() => {
    setBet((prev) => Math.max(effectiveMin, Math.min(effectiveMax, prev)));
  }, [effectiveMin, effectiveMax]);

  useEffect(() => {
    onActiveBetChange(spinning || inHoldRespin ? (inHoldRespin ? holdBetRef.current : bet) : 0);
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
        const res = stepCyberRespin(gridRef.current, lockedOrbsRef.current, respinsLeftRef.current);
        gridRef.current = res.nextGrid;
        setGrid(res.nextGrid);
        lockedOrbsRef.current = res.nextLocked;
        setLockedOrbs(res.nextLocked);
        const totalOrbs = Object.keys(res.nextLocked).length;
        respinsLeftRef.current = res.nextRemaining;
        holdRespinRef.current = res.nextRemaining > 0;
        setRespinsLeft(res.nextRemaining);
        spinningRef.current = false;
        setSpinning(false);

        if (res.nextRemaining <= 0) {
          const payout = settleCyberHoldRespin(holdBetRef.current, res.nextLocked);
          const sumMult = Object.values(res.nextLocked).reduce((s, o) => s + (o.orbMult ?? 0), 0);
          const fullBoardBonus = totalOrbs >= 15 ? 100 : 0;
          bankrollRef.current += payout;
          onAdjustBankroll(payout);
          onRecordRound(payout - holdCostRef.current);
          soundEngine.playWin(true);
          lockedOrbsRef.current = {};
          setLockedOrbs({});
          setBanner(
            `🏆 จบ Hold & Respin! รวมลูกแก้ว ${totalOrbs} ลูก (${sumMult + fullBoardBonus}x) รับ +${formatChips(payout)} ชิป!`
          );
        } else {
          soundEngine.playTick();
          setBanner(
            res.gotNewOrb
              ? `⚡ ได้ลูกแก้วเพิ่ม! รีเซ็ต Respin เป็น 3 รอบ (ล็อคแล้ว ${totalOrbs}/15 ลูก)`
              : `เหลือ Hold & Respin ${res.nextRemaining} รอบ (ล็อคแล้ว ${totalOrbs}/15 ลูก)`
          );
        }
        return;
      }

      const base = spinCyberBase(bet);
      gridRef.current = base.grid;
      setGrid(base.grid);

      if (base.triggeredHoldRespin) {
        holdBetRef.current = bet;
        holdCostRef.current = cost;
        lockedOrbsRef.current = base.orbs;
        respinsLeftRef.current = 3;
        holdRespinRef.current = true;
        setLockedOrbs(base.orbs);
        setRespinsLeft(3);
        spinningRef.current = false;
        setSpinning(false);
        soundEngine.playWin(true);
        setBanner(`⚡ เข้าสู่โหมด HOLD & RESPIN! ล็อค ${Object.keys(base.orbs).length} ลูกแก้ว · กด Respin ฟรี 3 รอบ!`);
        return;
      }

      spinningRef.current = false;
      setSpinning(false);
      if (base.linePayout > 0) {
        bankrollRef.current += base.linePayout;
        onAdjustBankroll(base.linePayout);
        soundEngine.playWin(base.linePayout >= bet * 5);
        setBanner(`⚡ ชนะเพย์ไลน์ Cyber Neon +${formatChips(base.linePayout)} ชิป!`);
      } else {
        soundEngine.playLose();
        setBanner('ยังไม่เข้าไลน์หรือลูกแก้วครบ 4 ลูก ลองกดหมุนอีกครั้ง');
      }
      onRecordRound(base.linePayout - cost);
    }, 340);
    timersRef.current.push(t);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl border-2 border-cyan-400/50 bg-[#080d1c] p-3 sm:p-4 shadow-xl">
        <div className="grid grid-cols-4 gap-1.5 mb-3 text-center">
          {[
            ['MINI', '8x', 'border-emerald-400/50 text-emerald-300'],
            ['MINOR', '20x', 'border-sky-400/50 text-sky-300'],
            ['MAJOR', '60x', 'border-purple-400/50 text-purple-300'],
            ['GRAND', '250x', 'border-amber-400 text-amber-300'],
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
        <BetControlBar
          bet={bet}
          bankroll={bankroll}
          minBet={minBet}
          maxBet={maxBet}
          currencyMode={currencyMode}
          disabled={spinning || inHoldRespin}
          onChangeBet={setBet}
        />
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
export const SweetBonanzaSiamCabinet: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
  minBet = 10,
  maxBet,
  currencyMode = 'THB',
}) => {
  const effectiveMin = Math.max(1, Math.min(minBet, Math.max(1, Math.floor(bankroll))));
  const effectiveMax = Math.max(
    effectiveMin,
    Math.min(maxBet ?? Number.POSITIVE_INFINITY, Math.max(effectiveMin, Math.floor(bankroll)))
  );
  const [bet, setBet] = useState(() => Math.max(effectiveMin, Math.min(effectiveMax, 100)));
  const [grid, setGrid] = useState<SiamFruit[][]>(() => spinSweetBonanzaSiam(100).grid);
  const [spinning, setSpinning] = useState(false);
  const [winningIds, setWinningIds] = useState<Set<string>>(new Set());
  const [banner, setBanner] = useState('🥭 Sweet Bonanza Siam 6×5 · แตกทุกที่แค่ครบ 8 ชิ้นขึ้นไป + ระเบิดสายรุ้งคูณสูงสุด x50!');

  const timersRef = useRef<number[]>([]);
  const spinningRef = useRef(false);
  const bankrollRef = useRef(bankroll);
  bankrollRef.current = bankroll;

  useEffect(() => {
    setBet((prev) => Math.max(effectiveMin, Math.min(effectiveMax, prev)));
  }, [effectiveMin, effectiveMax]);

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
      const res = spinSweetBonanzaSiam(bet);
      setGrid(res.grid);
      setWinningIds(res.winSet);
      spinningRef.current = false;
      setSpinning(false);

      if (res.totalPayout > 0) {
        bankrollRef.current += res.totalPayout;
        onAdjustBankroll(res.totalPayout);
        soundEngine.playWin(res.totalPayout >= bet * 6);
        setBanner(
          res.bombSum > 0
            ? `💣 ระเบิดคูณรวม x${res.bombSum}! ผลไม้แตกกระจายรับ +${formatChips(res.totalPayout)} ชิป!`
            : `🥭 ผลไม้ครบ 8 ชิ้น! รับรางวัล +${formatChips(res.totalPayout)} ชิป`
        );
      } else {
        soundEngine.playLose();
        setBanner('ยังไม่ครบ 8 ชิ้นในรอบนี้ ลองกดหมุนต่อได้เลย');
      }
      onRecordRound(res.totalPayout - bet);
    }, 360);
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
        <BetControlBar
          bet={bet}
          bankroll={bankroll}
          minBet={minBet}
          maxBet={maxBet}
          currencyMode={currencyMode}
          disabled={spinning}
          onChangeBet={setBet}
        />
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
