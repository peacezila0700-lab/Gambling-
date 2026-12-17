import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DragonTigerResult,
  DragonTigerSide,
  generateSportsMatches,
  KenoResult,
  LimboResult,
  playCustomDice,
  playDragonTiger,
  playKeno,
  playLimbo,
  playPokDeng,
  playScratchCard,
  playThaiHiLo,
  PokDengResult,
  ScratchCardResult,
  SimpleCard,
  simulateSportsSlip,
  SportsLeg,
  SportsMatch,
  SportsPickSide,
  ThaiHiLoBetKey,
  ThaiHiLoResult,
  CustomDiceResult,
} from '../../game/extraCasinoEngines';
import { soundEngine } from '../../game/sound';
import { secureRandom } from '../../game/rng';

export type ExtraCasinoGameId =
  | 'pokdeng'
  | 'dragontiger'
  | 'thaihilo'
  | 'sportsbook'
  | 'limbo'
  | 'dice'
  | 'keno'
  | 'scratch';

function formatMoney(amount: number, currencyMode: 'USD' | 'THB' = 'USD'): string {
  const rounded = Math.round(amount);
  return currencyMode === 'THB' ? `฿${rounded.toLocaleString('th-TH')}` : `$${rounded.toLocaleString('en-US')}`;
}

interface ExtraCasinoGamesProps {
  gameId: ExtraCasinoGameId;
  bankroll: number;
  currencyMode?: 'USD' | 'THB';
  onAdjustBankroll: (delta: number) => void;
  onRecordRound: (netProfit: number) => void;
}

const CardFace: React.FC<{ card: SimpleCard; reveal?: boolean }> = ({ card, reveal = true }) => {
  const isRed = card.suit === '♥' || card.suit === '♦';
  if (!reveal) {
    return (
      <div className="w-16 h-24 sm:w-20 sm:h-28 rounded-xl bg-gradient-to-br from-[#1b2e4a] to-[#0d1828] border-2 border-[#d4af37]/60 flex items-center justify-center shadow-lg">
        <span className="text-xl text-[#d4af37]">✦</span>
      </div>
    );
  }
  return (
    <div className="w-16 h-24 sm:w-20 sm:h-28 rounded-xl bg-[#faf7ef] border-2 border-[#d4af37] p-2 flex flex-col justify-between shadow-xl transition-transform duration-300 hover:-translate-y-1">
      <div className={`text-sm font-black leading-none ${isRed ? 'text-rose-600' : 'text-slate-900'}`}>
        {card.rank}
        <span className="ml-0.5">{card.suit}</span>
      </div>
      <div className={`text-2xl sm:text-3xl text-center leading-none ${isRed ? 'text-rose-600' : 'text-slate-900'}`}>
        {card.suit}
      </div>
      <div className={`text-sm font-black leading-none text-right ${isRed ? 'text-rose-600' : 'text-slate-900'}`}>
        {card.rank}
      </div>
    </div>
  );
};

const BetBar: React.FC<{
  bet: number;
  bankroll: number;
  currencyMode?: 'USD' | 'THB';
  onChange: (next: number) => void;
  disabled?: boolean;
}> = ({ bet, bankroll, currencyMode = 'USD', onChange, disabled }) => (
  <div className="flex flex-wrap items-center gap-1.5">
    {[25, 100, 500, 2000, 5000].map((v) => (
      <button
        key={v}
        type="button"
        disabled={disabled}
        onClick={() => {
          soundEngine.playChip();
          onChange(Math.min(bankroll, v));
        }}
        className={`px-2.5 py-1.5 rounded-lg text-xs font-mono-num font-bold cursor-pointer ${
          bet === v
            ? 'bg-[#d4af37] text-[#0b0f15]'
            : 'bg-[#101824] text-[#cbd5e1] border border-white/15 hover:border-[#d4af37]/50'
        }`}
      >
        {currencyMode === 'THB' ? '฿' : '$'}
        {v >= 1000 ? `${v / 1000}k` : v}
      </button>
    ))}
    <button
      type="button"
      disabled={disabled || bankroll <= 0}
      onClick={() => {
        soundEngine.playChip();
        onChange(Math.max(10, Math.floor(bankroll * 0.5)));
      }}
      className="px-2.5 py-1.5 rounded-lg text-xs font-mono-num font-bold bg-sky-900/60 text-sky-200 border border-sky-400/30 cursor-pointer"
    >
      50%
    </button>
    <button
      type="button"
      disabled={disabled || bankroll <= 0}
      onClick={() => {
        soundEngine.playChip();
        onChange(Math.max(10, bankroll));
      }}
      className="px-3 py-1.5 rounded-lg text-xs font-mono-num font-black bg-amber-500/25 text-amber-300 border border-amber-400/60 hover:bg-amber-500/35 cursor-pointer"
    >
      ALL-IN ({formatMoney(bankroll, currencyMode)})
    </button>
  </div>
);

export const ExtraCasinoGames: React.FC<ExtraCasinoGamesProps> = ({
  gameId,
  bankroll,
  currencyMode = 'USD',
  onAdjustBankroll,
  onRecordRound,
}) => {
  const [bet, setBet] = useState<number>(Math.min(200, Math.max(25, bankroll)));
  const [busy, setBusy] = useState<boolean>(false);
  const timersRef = useRef<number[]>([]);
  const busyRef = useRef<boolean>(false);
  const bankrollRef = useRef<number>(bankroll);
  bankrollRef.current = bankroll;

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  // 1. Pok Deng state
  const [pokResult, setPokResult] = useState<PokDengResult | null>(null);
  const [pokDraw3, setPokDraw3] = useState<boolean>(true);

  // 2. Dragon Tiger state
  const [dtSide, setDtSide] = useState<DragonTigerSide>('dragon');
  const [dtResult, setDtResult] = useState<DragonTigerResult | null>(null);

  // 3. Thai Hi-Lo state
  const [hiloBets, setHiloBets] = useState<Partial<Record<ThaiHiLoBetKey, number>>>({ high: 100 });
  const [hiloShaking, setHiloShaking] = useState<boolean>(false);
  const [hiloResult, setHiloResult] = useState<ThaiHiLoResult | null>(null);

  // 4. Sportsbook state
  const [matches, setMatches] = useState<SportsMatch[]>(() => generateSportsMatches());
  const [legs, setLegs] = useState<SportsLeg[]>([]);
  const [sportsSim, setSportsSim] = useState<ReturnType<typeof simulateSportsSlip> | null>(null);
  const [matchMinute, setMatchMinute] = useState<number>(0);

  // 5. Limbo state
  const [limboTarget, setLimboTarget] = useState<number>(2.5);
  const [limboRes, setLimboRes] = useState<LimboResult | null>(null);

  // 6. Custom Dice state
  const [diceChance, setDiceChance] = useState<number>(48);
  const [diceMode, setDiceMode] = useState<'over' | 'under'>('over');
  const [diceRes, setDiceRes] = useState<CustomDiceResult | null>(null);

  // 7. Keno state
  const [kenoPicks, setKenoPicks] = useState<number[]>([7, 14, 21, 33, 55, 77]);
  const [kenoRes, setKenoRes] = useState<KenoResult | null>(null);

  // 8. Scratch Card state
  const [scratchCost, setScratchCost] = useState<number>(100);
  const [scratchRes, setScratchRes] = useState<ScratchCardResult | null>(null);
  const [scratchedIdx, setScratchedIdx] = useState<number[]>([]);
  const scratchStakeRef = useRef<number>(100);
  const scratchSettledRef = useRef<boolean>(false);

  const effectiveBet = Math.min(bet, bankroll);

  // --- Handlers ---
  const handlePlayPokDeng = () => {
    const stake = Math.min(bet, bankrollRef.current);
    if (busyRef.current || stake < 10) return;
    busyRef.current = true;
    bankrollRef.current -= stake;
    setBusy(true);
    soundEngine.playChip();
    onAdjustBankroll(-stake);

    const tid = window.setTimeout(() => {
      const res = playPokDeng(pokDraw3);
      setPokResult(res);
      let grossReturn = 0;
      if (res.outcome === 'win') {
        grossReturn = stake * (1 + res.netPayoutRatio);
        soundEngine.playWin(res.netPayoutRatio >= 2);
      } else if (res.outcome === 'tie') {
        grossReturn = stake;
      } else {
        soundEngine.playLose();
      }
      if (grossReturn > 0) {
        bankrollRef.current += grossReturn;
        onAdjustBankroll(grossReturn);
      }
      onRecordRound(grossReturn - stake);
      busyRef.current = false;
      setBusy(false);
    }, 450);
    timersRef.current.push(tid);
  };

  const handlePlayDragonTiger = () => {
    const stake = Math.min(bet, bankrollRef.current);
    if (busyRef.current || stake < 10) return;
    busyRef.current = true;
    bankrollRef.current -= stake;
    setBusy(true);
    soundEngine.playChip();
    onAdjustBankroll(-stake);

    const tid = window.setTimeout(() => {
      const res = playDragonTiger(dtSide, stake);
      setDtResult(res);
      if (res.totalReturn > stake) soundEngine.playWin(res.totalReturn >= stake * 5);
      else if (res.totalReturn === 0) soundEngine.playLose();
      if (res.totalReturn > 0) {
        bankrollRef.current += res.totalReturn;
        onAdjustBankroll(res.totalReturn);
      }
      onRecordRound(res.totalReturn - stake);
      busyRef.current = false;
      setBusy(false);
    }, 420);
    timersRef.current.push(tid);
  };

  const totalHiloStake = useMemo(
    () => Object.values(hiloBets).reduce((s, v) => s + (v ?? 0), 0),
    [hiloBets]
  );

  const addHiloBet = (key: ThaiHiLoBetKey, amt: number) => {
    if (busyRef.current) return;
    soundEngine.playChip();
    setHiloBets((prev) => ({ ...prev, [key]: (prev[key] ?? 0) + amt }));
  };

  const handleRollThaiHiLo = () => {
    const stake = totalHiloStake;
    if (busyRef.current || stake <= 0 || stake > bankrollRef.current) return;
    busyRef.current = true;
    bankrollRef.current -= stake;
    setBusy(true);
    setHiloShaking(true);
    soundEngine.playChip();
    onAdjustBankroll(-stake);
    const betsSnapshot = { ...hiloBets };

    const tid = window.setTimeout(() => {
      const res = playThaiHiLo(betsSnapshot);
      setHiloShaking(false);
      setHiloResult(res);
      if (res.totalReturn > stake) soundEngine.playWin(res.totalReturn >= stake * 5);
      else soundEngine.playLose();
      if (res.totalReturn > 0) {
        bankrollRef.current += res.totalReturn;
        onAdjustBankroll(res.totalReturn);
      }
      onRecordRound(res.totalReturn - stake);
      busyRef.current = false;
      setBusy(false);
    }, 680);
    timersRef.current.push(tid);
  };

  const toggleSportsLeg = (matchId: string, side: SportsPickSide) => {
    soundEngine.playChip();
    setLegs((prev) => {
      const existing = prev.find((l) => l.matchId === matchId);
      if (existing && existing.side === side) return prev.filter((l) => l.matchId !== matchId);
      return [...prev.filter((l) => l.matchId !== matchId), { matchId, side }];
    });
  };

  const slipCombinedOdds = useMemo(() => {
    if (legs.length === 0) return 0;
    return Number(
      legs
        .reduce((acc, l) => {
          const m = matches.find((x) => x.id === l.matchId);
          if (!m) return acc;
          return acc * (l.side === 'home' ? m.oddsHome : l.side === 'draw' ? m.oddsDraw : m.oddsAway);
        }, 1)
        .toFixed(2)
    );
  }, [legs, matches]);

  const handlePlaceSportsSlip = () => {
    const stake = Math.min(bet, bankrollRef.current);
    if (busyRef.current || legs.length === 0 || stake < 10) return;
    busyRef.current = true;
    bankrollRef.current -= stake;
    setBusy(true);
    setSportsSim(null);
    setMatchMinute(15);
    onAdjustBankroll(-stake);
    soundEngine.playChip();
    const matchesSnap = [...matches];
    const legsSnap = [...legs];

    const t1 = window.setTimeout(() => setMatchMinute(45), 250);
    const t2 = window.setTimeout(() => setMatchMinute(78), 520);
    const t3 = window.setTimeout(() => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      setMatchMinute(90);
      const sim = simulateSportsSlip(matchesSnap, legsSnap, stake);
      setSportsSim(sim);
      if (sim.wonAll) soundEngine.playWin(sim.combinedOdds >= 4);
      else soundEngine.playLose();
      if (sim.totalReturn > 0) {
        bankrollRef.current += sim.totalReturn;
        onAdjustBankroll(sim.totalReturn);
      }
      onRecordRound(sim.totalReturn - stake);
      busyRef.current = false;
      setBusy(false);
    }, 820);
    timersRef.current.push(t1, t2, t3);
  };

  const handlePlayLimbo = () => {
    const stake = Math.min(bet, bankrollRef.current);
    if (busyRef.current || stake < 10) return;
    busyRef.current = true;
    bankrollRef.current -= stake;
    setBusy(true);
    onAdjustBankroll(-stake);
    soundEngine.playChip();

    const tid = window.setTimeout(() => {
      const res = playLimbo(limboTarget, stake);
      setLimboRes(res);
      if (res.win) soundEngine.playWin(res.targetMultiplier >= 5);
      else soundEngine.playLose();
      if (res.totalReturn > 0) {
        bankrollRef.current += res.totalReturn;
        onAdjustBankroll(res.totalReturn);
      }
      onRecordRound(res.totalReturn - stake);
      busyRef.current = false;
      setBusy(false);
    }, 280);
    timersRef.current.push(tid);
  };

  const handlePlayDice = () => {
    const stake = Math.min(bet, bankrollRef.current);
    if (busyRef.current || stake < 10) return;
    bankrollRef.current -= stake;
    onAdjustBankroll(-stake);
    const res = playCustomDice(diceChance, diceMode, stake);
    setDiceRes(res);
    if (res.win) soundEngine.playWin(res.multiplier >= 4);
    else soundEngine.playLose();
    if (res.totalReturn > 0) {
      bankrollRef.current += res.totalReturn;
      onAdjustBankroll(res.totalReturn);
    }
    onRecordRound(res.totalReturn - stake);
  };

  const toggleKenoNum = (n: number) => {
    soundEngine.playChip();
    setKenoPicks((prev) => {
      if (prev.includes(n)) return prev.filter((x) => x !== n);
      if (prev.length >= 10) return prev;
      return [...prev, n].sort((a, b) => a - b);
    });
  };

  const handlePlayKeno = () => {
    const stake = Math.min(bet, bankrollRef.current);
    if (busyRef.current || kenoPicks.length === 0 || stake < 10) return;
    busyRef.current = true;
    bankrollRef.current -= stake;
    setBusy(true);
    onAdjustBankroll(-stake);
    soundEngine.playChip();
    const picksSnap = [...kenoPicks];
    const tid = window.setTimeout(() => {
      const res = playKeno(picksSnap, stake);
      setKenoRes(res);
      if (res.totalReturn > stake) soundEngine.playWin(res.multiplier >= 10);
      else soundEngine.playLose();
      if (res.totalReturn > 0) {
        bankrollRef.current += res.totalReturn;
        onAdjustBankroll(res.totalReturn);
      }
      onRecordRound(res.totalReturn - stake);
      busyRef.current = false;
      setBusy(false);
    }, 450);
    timersRef.current.push(tid);
  };

  const handleBuyScratch = () => {
    if (busyRef.current || bankrollRef.current < scratchCost || scratchCost <= 0) return;
    if (scratchRes && !scratchSettledRef.current) return;
    bankrollRef.current -= scratchCost;
    scratchStakeRef.current = scratchCost;
    scratchSettledRef.current = false;
    soundEngine.playChip();
    onAdjustBankroll(-scratchCost);
    const card = playScratchCard(scratchCost);
    setScratchRes(card);
    setScratchedIdx([]);
  };

  const settleScratchCard = (card: ScratchCardResult) => {
    if (scratchSettledRef.current) return;
    scratchSettledRef.current = true;
    if (card.totalReturn > 0) {
      soundEngine.playWin(card.multiplier >= 10);
      bankrollRef.current += card.totalReturn;
      onAdjustBankroll(card.totalReturn);
    } else {
      soundEngine.playLose();
    }
    onRecordRound(card.totalReturn - scratchStakeRef.current);
  };

  const revealScratchCell = (idx: number) => {
    if (!scratchRes || scratchSettledRef.current || scratchedIdx.includes(idx)) return;
    soundEngine.playChip();
    const next = [...scratchedIdx, idx];
    setScratchedIdx(next);
    if (next.length === 9) {
      settleScratchCard(scratchRes);
    }
  };

  const revealAllScratch = () => {
    if (!scratchRes || scratchSettledRef.current || scratchedIdx.length === 9) return;
    setScratchedIdx([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    settleScratchCard(scratchRes);
  };

  return (
    <div className="max-w-5xl mx-auto p-3 sm:p-5 text-[#f5f0e6] flex flex-col gap-4">
      {/* 1. POK DENG */}
      {gameId === 'pokdeng' && (
        <div className="bg-[#0d1920]/95 border border-[#d4af37]/40 rounded-2xl p-4 sm:p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#e6c767]">🃏 ป๊อกเด้งไทย VIP (Pok Deng)</h2>
              <p className="text-xs text-[#94a3b8]">ป๊อก 8/9 · สองเด้ง x2 · สามเด้ง/เรียง/เซียน x3 · ตอง x5</p>
            </div>
            <label className="flex items-center gap-2 text-xs bg-[#111d29] px-3 py-1.5 rounded-lg border border-white/10 cursor-pointer">
              <input
                type="checkbox"
                checked={pokDraw3}
                onChange={(e) => setPokDraw3(e.target.checked)}
                className="accent-[#d4af37]"
              />
              จั่วใบที่ 3 อัตโนมัติ (เมื่อไม่ป๊อก)
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#081016] border border-white/10 rounded-xl p-4 flex flex-col items-center gap-3">
              <div className="text-xs font-bold text-rose-300 uppercase">เจ้ามือ (Banker)</div>
              <div className="flex items-center gap-2 min-h-[112px]">
                {pokResult ? (
                  pokResult.banker.cards.map((c, i) => <CardFace key={i} card={c} />)
                ) : (
                  <span className="text-xs text-[#64748b]">รอแจกไพ่...</span>
                )}
              </div>
              {pokResult && (
                <div className="text-sm font-bold text-[#f5f0e6]">{pokResult.banker.handNameTh}</div>
              )}
            </div>

            <div className="bg-[#081016] border border-[#d4af37]/30 rounded-xl p-4 flex flex-col items-center gap-3">
              <div className="text-xs font-bold text-emerald-300 uppercase">ฝั่งคุณ (Player)</div>
              <div className="flex items-center gap-2 min-h-[112px]">
                {pokResult ? (
                  pokResult.player.cards.map((c, i) => <CardFace key={i} card={c} />)
                ) : (
                  <span className="text-xs text-[#64748b]">กด "แจกไพ่ป๊อกเด้ง" เพื่อเริ่มตา</span>
                )}
              </div>
              {pokResult && (
                <div className="text-sm font-bold text-[#e6c767]">{pokResult.player.handNameTh}</div>
              )}
            </div>
          </div>

          {pokResult && (
            <div
              className={`rounded-xl px-4 py-2.5 text-center font-bold text-sm border ${
                pokResult.outcome === 'win'
                  ? 'bg-emerald-950/70 border-emerald-400/50 text-emerald-300'
                  : pokResult.outcome === 'tie'
                  ? 'bg-amber-950/60 border-amber-400/50 text-amber-200'
                  : 'bg-rose-950/70 border-rose-500/50 text-rose-300'
              }`}
            >
              {pokResult.outcome === 'win'
                ? `ชนะเจ้ามือ! รับเต็ม ${pokResult.netPayoutRatio} เด้ง (+${formatMoney(effectiveBet * pokResult.netPayoutRatio, currencyMode)})`
                : pokResult.outcome === 'tie'
                ? 'เสมอกัน! คืนเงินเดิมพันเต็มจำนวน'
                : 'เจ้ามือแต้มเหนือกว่า เสียเดิมพันรอบนี้'}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            <BetBar bet={bet} bankroll={bankroll} currencyMode={currencyMode} onChange={setBet} disabled={busy} />
            <button
              type="button"
              onClick={handlePlayPokDeng}
              disabled={busy || effectiveBet < 10}
              className="px-6 py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#e5c252] disabled:opacity-40 text-[#0b0f15] font-black text-sm cursor-pointer"
            >
              {busy ? 'กำลังเปิดไพ่...' : `แจกไพ่ป๊อกเด้ง (${formatMoney(effectiveBet, currencyMode)})`}
            </button>
          </div>
        </div>
      )}

      {/* 2. DRAGON TIGER */}
      {gameId === 'dragontiger' && (
        <div className="bg-[#0d1920]/95 border border-[#d4af37]/40 rounded-2xl p-4 sm:p-6 flex flex-col gap-5">
          <div className="border-b border-white/10 pb-3">
            <h2 className="font-display text-lg font-bold text-[#e6c767]">🐉 เสือมังกรสายฟ้า (Dragon Tiger)</h2>
            <p className="text-xs text-[#94a3b8]">วัดใจไพ่ใบเดียว A ต่ำสุด – K สูงสุด · เสมอจ่าย 8:1 · เสมอดอกเดียวกันจ่าย 50:1</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-rose-950/30 border border-rose-500/40 rounded-xl p-4 flex flex-col items-center gap-3">
              <div className="text-sm font-black text-rose-400">🐉 มังกร (DRAGON)</div>
              {dtResult ? <CardFace card={dtResult.dragonCard} /> : <div className="h-28 flex items-center text-xs text-[#64748b]">รอเปิดไพ่</div>}
            </div>
            <div className="bg-amber-950/30 border border-amber-500/40 rounded-xl p-4 flex flex-col items-center gap-3">
              <div className="text-sm font-black text-amber-300">🐯 เสือ (TIGER)</div>
              {dtResult ? <CardFace card={dtResult.tigerCard} /> : <div className="h-28 flex items-center text-xs text-[#64748b]">รอเปิดไพ่</div>}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { id: 'dragon' as const, label: '🐉 มังกร (1:1)', cls: 'border-rose-500/50 bg-rose-950/50' },
              { id: 'tiger' as const, label: '🐯 เสือ (1:1)', cls: 'border-amber-500/50 bg-amber-950/50' },
              { id: 'tie' as const, label: '⚖️ เสมอ (8:1)', cls: 'border-emerald-500/50 bg-emerald-950/50' },
              { id: 'suited_tie' as const, label: '💎 เสมอดอกเดียว (50:1)', cls: 'border-purple-500/50 bg-purple-950/50' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDtSide(opt.id)}
                className={`py-3 rounded-xl border text-xs sm:text-sm font-bold cursor-pointer ${
                  dtSide === opt.id ? `${opt.cls} ring-2 ring-[#d4af37]` : 'bg-[#0b121a] border-white/10 text-[#cbd5e1]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {dtResult && (
            <div className="text-center text-sm font-bold bg-[#0a1017] rounded-lg py-2 border border-white/10">
              ผลออก: <span className="text-[#e6c767] uppercase">{dtResult.winner}</span> ·{' '}
              {dtResult.totalReturn > 0 ? (
                <span className="text-emerald-400">รับเงินกลับ {formatMoney(dtResult.totalReturn, currencyMode)}</span>
              ) : (
                <span className="text-rose-400">เสียเดิมพันรอบนี้</span>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            <BetBar bet={bet} bankroll={bankroll} currencyMode={currencyMode} onChange={setBet} disabled={busy} />
            <button
              type="button"
              onClick={handlePlayDragonTiger}
              disabled={busy || effectiveBet < 10}
              className="px-6 py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#e5c252] disabled:opacity-40 text-[#0b0f15] font-black text-sm cursor-pointer"
            >
              {busy ? 'กำลังจั่ว...' : `เปิดไพ่วัดใจ (${formatMoney(effectiveBet, currencyMode)})`}
            </button>
          </div>
        </div>
      )}

      {/* 3. THAI HI-LO */}
      {gameId === 'thaihilo' && (
        <div className="bg-[#0d1920]/95 border border-[#d4af37]/40 rounded-2xl p-4 sm:p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#e6c767]">🎲 ไฮโลไทยเขย่าฝา (Thai Hi-Lo)</h2>
              <p className="text-xs text-[#94a3b8]">วางชิปหลายช่องพร้อมกันได้ · 11 ไฮโลจ่าย 7:1 · ตองจ่าย 30:1</p>
            </div>
            <button
              type="button"
              onClick={() => setHiloBets({})}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
            >
              ล้างกระดาน
            </button>
          </div>

          {/* Bamboo Shaker Bowl */}
          <div className="bg-[#081016] border border-[#d4af37]/30 rounded-xl p-5 flex flex-col items-center justify-center gap-3">
            <div className={`flex items-center gap-3 ${hiloShaking ? 'animate-bounce' : ''}`}>
              {(hiloResult?.dice ?? [6, 5, 4]).map((d, i) => (
                <div
                  key={i}
                  className="w-14 h-14 rounded-xl bg-[#faf7ef] text-slate-900 font-black text-2xl flex items-center justify-center border-2 border-[#d4af37] shadow-lg"
                >
                  {hiloShaking ? '?' : d}
                </div>
              ))}
            </div>
            <div className="text-xs font-mono-num text-[#cbd5e1]">
              {hiloShaking
                ? 'กำลังเขย่าฝาไฮโล...'
                : hiloResult
                ? `แต้มรวม ${hiloResult.sum} (${hiloResult.sum === 11 ? '11 ไฮโล!' : hiloResult.sum >= 12 ? 'สูง' : 'ต่ำ'}) · ${
                    hiloResult.totalReturn > 0
                      ? `รับกลับ ${formatMoney(hiloResult.totalReturn, currencyMode)} (${hiloResult.winningLabels.join(', ')})`
                      : 'รอบนี้ยังไม่เข้าเป้า'
                  }`
                : 'คลิกที่ช่องด้านล่างเพื่อวางชิป แล้วกดเขย่าฝา!'}
            </div>
          </div>

          {/* Board Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(
              [
                { k: 'low', label: 'ต่ำ (3–10) · 1:1' },
                { k: 'hilo11', label: '11 ไฮโล · 7:1' },
                { k: 'high', label: 'สูง (12–18) · 1:1' },
                { k: 'triple', label: 'ตองรวม · 30:1' },
              ] as const
            ).map((cell) => (
              <button
                key={cell.k}
                type="button"
                onClick={() => addHiloBet(cell.k, Math.max(25, Math.min(effectiveBet || 100, bankroll)))}
                className="p-3 rounded-xl bg-[#11202b] hover:bg-[#182d3d] border border-[#d4af37]/30 text-center cursor-pointer"
              >
                <div className="text-xs font-bold text-[#f5f0e6]">{cell.label}</div>
                <div className="text-xs font-mono-num text-[#e6c767] mt-1 font-bold">
                  {hiloBets[cell.k] ? formatMoney(hiloBets[cell.k]!, currencyMode) : '+ วางชิป'}
                </div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {([1, 2, 3, 4, 5, 6] as const).map((num) => {
              const key = `n${num}` as ThaiHiLoBetKey;
              return (
                <button
                  key={num}
                  type="button"
                  onClick={() => addHiloBet(key, Math.max(25, Math.min(effectiveBet || 100, bankroll)))}
                  className="p-2.5 rounded-xl bg-[#0b141c] hover:bg-[#132230] border border-white/15 text-center cursor-pointer"
                >
                  <div className="text-base font-black text-white">เต็ง {num}</div>
                  <div className="text-[11px] font-mono-num text-emerald-300">
                    {hiloBets[key] ? formatMoney(hiloBets[key]!, currencyMode) : '1–3x'}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            <BetBar bet={bet} bankroll={bankroll} currencyMode={currencyMode} onChange={setBet} disabled={busy} />
            <button
              type="button"
              onClick={handleRollThaiHiLo}
              disabled={busy || totalHiloStake <= 0 || totalHiloStake > bankroll}
              className="px-6 py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#e5c252] disabled:opacity-40 text-[#0b0f15] font-black text-sm cursor-pointer"
            >
              {busy ? 'กำลังเขย่า...' : `เขย่าฝาเปิดถ้วย (รวม ${formatMoney(totalHiloStake, currencyMode)})`}
            </button>
          </div>
        </div>
      )}

      {/* 4. LIVE SPORTSBOOK */}
      {gameId === 'sportsbook' && (
        <div className="bg-[#0d1920]/95 border border-[#d4af37]/40 rounded-2xl p-4 sm:p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#e6c767]">⚽ พนันบอลสด & สเต็ป (Live Sportsbook)</h2>
              <p className="text-xs text-[#94a3b8]">เลือก 1 คู่เป็นบอลเดี่ยว หรือกดหลายคู่เป็นบอลสเต็ป (คูณราคาน้ำสะสม!)</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setMatches(generateSportsMatches());
                setLegs([]);
                setSportsSim(null);
                setMatchMinute(0);
              }}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
            >
              รีเฟรชโปรแกรมบอลใหม่
            </button>
          </div>

          <div className="flex flex-col gap-2">
            {matches.map((m) => {
              const sel = legs.find((l) => l.matchId === m.id);
              const out = sportsSim?.outcomes.find((o) => o.matchId === m.id);
              return (
                <div key={m.id} className="bg-[#091118] border border-white/10 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <div className="text-[10px] font-bold text-sky-400">{m.leagueTh}</div>
                    <div className="text-sm font-bold text-white mt-0.5">
                      {m.homeTh}{' '}
                      <span className="text-[#e6c767] font-mono-num mx-1">
                        {out ? `${out.homeGoals} - ${out.awayGoals}` : busy ? `${matchMinute}'` : 'VS'}
                      </span>{' '}
                      {m.awayTh}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 shrink-0">
                    {(
                      [
                        { side: 'home' as const, label: 'เจ้าบ้าน', odds: m.oddsHome },
                        { side: 'draw' as const, label: 'เสมอ', odds: m.oddsDraw },
                        { side: 'away' as const, label: 'ทีมเยือน', odds: m.oddsAway },
                      ] as const
                    ).map((o) => (
                      <button
                        key={o.side}
                        type="button"
                        onClick={() => toggleSportsLeg(m.id, o.side)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono-num cursor-pointer border ${
                          sel?.side === o.side
                            ? 'bg-[#d4af37] text-[#0b0f15] font-black border-[#d4af37]'
                            : 'bg-[#121d2a] text-[#cbd5e1] border-white/10 hover:border-white/30'
                        }`}
                      >
                        <div className="text-[10px]">{o.label}</div>
                        <div className="font-bold">{o.odds.toFixed(2)}</div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {sportsSim && (
            <div
              className={`rounded-xl px-4 py-3 text-center text-sm font-bold border ${
                sportsSim.wonAll
                  ? 'bg-emerald-950/70 border-emerald-400/50 text-emerald-300'
                  : 'bg-rose-950/70 border-rose-500/50 text-rose-300'
              }`}
            >
              {sportsSim.wonAll
                ? `บิลแตก!! ถูกครบทุกคู่ (คูณ ${sportsSim.combinedOdds}x) รับเงิน ${formatMoney(sportsSim.totalReturn, currencyMode)}`
                : 'บิลตาย! มีคู่ที่ทายพลาด ลองจัดสเต็ปใหม่รอบหน้า'}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            <BetBar bet={bet} bankroll={bankroll} currencyMode={currencyMode} onChange={setBet} disabled={busy} />
            <button
              type="button"
              onClick={handlePlaceSportsSlip}
              disabled={busy || legs.length === 0 || effectiveBet < 10}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-black text-sm cursor-pointer font-mono-num"
            >
              {busy
                ? `กำลังแข่งสด (${matchMinute}')...`
                : `แทงบิล ${legs.length} คู่ (${slipCombinedOdds}x · ลุ้น ${formatMoney(Math.round(effectiveBet * slipCombinedOdds), currencyMode)})`}
            </button>
          </div>
        </div>
      )}

      {/* 5. LIMBO */}
      {gameId === 'limbo' && (
        <div className="bg-[#0d1920]/95 border border-[#d4af37]/40 rounded-2xl p-5 flex flex-col gap-5">
          <div className="border-b border-white/10 pb-3">
            <h2 className="font-display text-lg font-bold text-[#e6c767]">⚡ ลิมโบ้ (Limbo 1,000,000x)</h2>
            <p className="text-xs text-[#94a3b8]">ตั้งเป้าหมายตัวคูณเองได้อิสระ ถ้ารอบนั้นพุ่งถึงเป้า รับรางวัลทันที (RTP 99%)</p>
          </div>

          <div className="bg-[#081016] border border-white/10 rounded-2xl py-10 text-center">
            <div
              className={`font-mono-num text-5xl sm:text-6xl font-black tracking-tight ${
                !limboRes
                  ? 'text-[#e6c767]'
                  : limboRes.win
                  ? 'text-emerald-400'
                  : 'text-rose-500'
              }`}
            >
              {limboRes ? `${limboRes.rolledMultiplier.toFixed(2)}x` : `${limboTarget.toFixed(2)}x`}
            </div>
            <div className="text-xs text-[#94a3b8] mt-2 font-mono-num">
              โอกาสชนะโดยประมาณ: {(99 / Math.max(1.01, limboTarget)).toFixed(2)}%
              {limboRes && (
                <span className="ml-2">
                  · {limboRes.win ? `ชนะรับ ${formatMoney(limboRes.totalReturn, currencyMode)}` : 'ไม่ถึงเป้า!'}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#94a3b8]">ตัวคูณเป้าหมาย:</span>
            {[1.5, 2, 5, 10, 50, 100, 1000].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setLimboTarget(m)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono-num font-bold cursor-pointer ${
                  limboTarget === m ? 'bg-[#d4af37] text-[#0b0f15]' : 'bg-[#101824] text-white border border-white/10'
                }`}
              >
                {m}x
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            <BetBar bet={bet} bankroll={bankroll} currencyMode={currencyMode} onChange={setBet} disabled={busy} />
            <button
              type="button"
              onClick={handlePlayLimbo}
              disabled={busy || effectiveBet < 10}
              className="px-6 py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#e5c252] disabled:opacity-40 text-[#0b0f15] font-black text-sm cursor-pointer"
            >
              ยิงตัวคูณ Limbo ({formatMoney(effectiveBet, currencyMode)})
            </button>
          </div>
        </div>
      )}

      {/* 6. CUSTOM DICE */}
      {gameId === 'dice' && (
        <div className="bg-[#0d1920]/95 border border-[#d4af37]/40 rounded-2xl p-5 flex flex-col gap-5">
          <div className="border-b border-white/10 pb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-[#e6c767]">🎯 ทอยเต๋าปรับโอกาส (Custom Dice)</h2>
              <p className="text-xs text-[#94a3b8]">ลากปรับโอกาสชนะ 2%–95% ได้เอง · ตัวคูณคำนวณแบบเรียลไทม์ (RTP 99%)</p>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setDiceMode('over')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  diceMode === 'over' ? 'bg-emerald-600 text-white' : 'bg-[#101824] text-[#94a3b8]'
                }`}
              >
                ทอยมากกว่า (Roll Over)
              </button>
              <button
                type="button"
                onClick={() => setDiceMode('under')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  diceMode === 'under' ? 'bg-sky-600 text-white' : 'bg-[#101824] text-[#94a3b8]'
                }`}
              >
                ทอยน้อยกว่า (Roll Under)
              </button>
            </div>
          </div>

          <div className="bg-[#081016] border border-white/10 rounded-xl p-5 flex flex-col gap-4">
            <div className="grid grid-cols-3 gap-2 text-center font-mono-num">
              <div className="bg-[#101824] rounded-lg p-2.5">
                <div className="text-[10px] text-[#94a3b8]">โอกาสชนะ</div>
                <div className="text-lg font-black text-emerald-400">{diceChance}%</div>
              </div>
              <div className="bg-[#101824] rounded-lg p-2.5">
                <div className="text-[10px] text-[#94a3b8]">ตัวคูณรางวัล</div>
                <div className="text-lg font-black text-[#e6c767]">{(99 / diceChance).toFixed(2)}x</div>
              </div>
              <div className="bg-[#101824] rounded-lg p-2.5">
                <div className="text-[10px] text-[#94a3b8]">ผลทอยล่าสุด</div>
                <div className={`text-lg font-black ${!diceRes ? 'text-white' : diceRes.win ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {diceRes ? diceRes.roll.toFixed(2) : '—'}
                </div>
              </div>
            </div>

            <input
              type="range"
              min={2}
              max={95}
              value={diceChance}
              onChange={(e) => setDiceChance(Number(e.target.value))}
              className="w-full accent-[#d4af37] cursor-pointer"
            />
            <div className="flex justify-between text-[11px] font-mono-num text-[#94a3b8]">
              <span>0.00</span>
              <span>
                เป้าหมาย: {diceMode === 'over' ? `> ${(100 - diceChance).toFixed(2)}` : `< ${diceChance.toFixed(2)}`}
              </span>
              <span>99.99</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            <BetBar bet={bet} bankroll={bankroll} currencyMode={currencyMode} onChange={setBet} />
            <button
              type="button"
              onClick={handlePlayDice}
              disabled={effectiveBet < 10}
              className="px-6 py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#e5c252] disabled:opacity-40 text-[#0b0f15] font-black text-sm cursor-pointer"
            >
              ทอยเต๋า ({formatMoney(effectiveBet, currencyMode)})
            </button>
          </div>
        </div>
      )}

      {/* 7. KENO 80 */}
      {gameId === 'keno' && (
        <div className="bg-[#0d1920]/95 border border-[#d4af37]/40 rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#e6c767]">🎱 คีโน 80 เลข (Keno Jackpot 10,000x)</h2>
              <p className="text-xs text-[#94a3b8]">เลือก 1–10 เลข แล้วสุ่มจับ 20 ลูกบอล · ยิ่งเข้าหลายเลขยิ่งคูณมหาศาล</p>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const pool = Array.from({ length: 80 }, (_, i) => i + 1);
                  for (let i = pool.length - 1; i > 0; i--) {
                    const j = Math.floor(secureRandom() * (i + 1));
                    [pool[i], pool[j]] = [pool[j], pool[i]];
                  }
                  setKenoPicks(pool.slice(0, 6).sort((a, b) => a - b));
                  setKenoRes(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-sky-700/70 hover:bg-sky-600 text-xs font-bold cursor-pointer"
              >
                สุ่มเลขด่วน (6 เลข)
              </button>
              <button
                type="button"
                onClick={() => {
                  setKenoPicks([]);
                  setKenoRes(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-white/10 text-xs font-semibold cursor-pointer"
              >
                ล้างเลข
              </button>
            </div>
          </div>

          <div className="grid grid-cols-10 gap-1 sm:gap-1.5">
            {Array.from({ length: 80 }, (_, i) => i + 1).map((n) => {
              const picked = kenoPicks.includes(n);
              const drawn = kenoRes?.drawn.includes(n) ?? false;
              const hit = picked && drawn;
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => toggleKenoNum(n)}
                  className={`h-8 sm:h-9 rounded-lg text-xs font-mono-num font-bold cursor-pointer transition-colors ${
                    hit
                      ? 'bg-emerald-500 text-[#07110d] ring-2 ring-[#fde68a]'
                      : picked
                      ? 'bg-[#d4af37] text-[#0b0f15]'
                      : drawn
                      ? 'bg-sky-700/70 text-white'
                      : 'bg-[#0b131c] text-[#94a3b8] hover:bg-[#152434]'
                  }`}
                >
                  {n}
                </button>
              );
            })}
          </div>

          {kenoRes && (
            <div className="text-center text-sm font-bold bg-[#081016] rounded-lg py-2 border border-white/10 font-mono-num">
              ถูก {kenoRes.hits.length}/{kenoPicks.length} เลข · ตัวคูณ {kenoRes.multiplier}x ·{' '}
              <span className={kenoRes.totalReturn > 0 ? 'text-emerald-400' : 'text-rose-400'}>
                รับกลับ {formatMoney(kenoRes.totalReturn, currencyMode)}
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            <BetBar bet={bet} bankroll={bankroll} currencyMode={currencyMode} onChange={setBet} disabled={busy} />
            <button
              type="button"
              onClick={handlePlayKeno}
              disabled={busy || kenoPicks.length === 0 || effectiveBet < 10}
              className="px-6 py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#e5c252] disabled:opacity-40 text-[#0b0f15] font-black text-sm cursor-pointer"
            >
              จับลูกบอล 20 ลูก ({formatMoney(effectiveBet, currencyMode)})
            </button>
          </div>
        </div>
      )}

      {/* 8. SCRATCH CARDS */}
      {gameId === 'scratch' && (
        <div className="bg-[#0d1920]/95 border border-[#d4af37]/40 rounded-2xl p-4 sm:p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#e6c767]">🎫 บัตรขูดรางวัลใหญ่ (Golden Scratch 50x)</h2>
              <p className="text-xs text-[#94a3b8]">ขูดเจอสัญลักษณ์เหมือนกัน 3 ช่อง รับรางวัลทันทีสูงสุด 50 เท่า!</p>
            </div>
            <div className="flex items-center gap-1.5">
              {[25, 100, 500, 2000].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setScratchCost(c)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono-num font-bold cursor-pointer ${
                    scratchCost === c ? 'bg-[#d4af37] text-[#0b0f15]' : 'bg-[#101824] text-white border border-white/10'
                  }`}
                >
                  ใบละ {formatMoney(c, currencyMode)}
                </button>
              ))}
            </div>
          </div>

          {!scratchRes ? (
            <div className="bg-[#081016] border border-white/10 rounded-xl py-12 text-center flex flex-col items-center gap-3">
              <div className="text-4xl">🎫✨</div>
              <p className="text-xs text-[#94a3b8]">ซื้อบัตรขูดทองคำแล้วคลิกขูดทีละช่อง หรือกดเปิดทั้งหมด</p>
              <button
                type="button"
                onClick={handleBuyScratch}
                disabled={bankroll < scratchCost}
                className="px-6 py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#e5c252] disabled:opacity-40 text-[#0b0f15] font-black text-sm cursor-pointer"
              >
                ซื้อบัตรขูด ({formatMoney(scratchCost, currencyMode)})
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4">
              <div className="grid grid-cols-3 gap-2.5 max-w-sm w-full">
                {scratchRes.cells.map((sym, idx) => {
                  const open = scratchedIdx.includes(idx);
                  const isWinCell = open && scratchRes.winningSymbol?.emoji === sym.emoji;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => revealScratchCell(idx)}
                      className={`h-24 rounded-xl border-2 flex flex-col items-center justify-center cursor-pointer transition-all ${
                        open
                          ? isWinCell
                            ? 'bg-emerald-950/70 border-[#d4af37] scale-105'
                            : 'bg-[#121c29] border-white/20'
                          : 'bg-gradient-to-br from-[#d4af37] via-[#b8891e] to-[#7c580f] border-[#fde68a] hover:brightness-110'
                      }`}
                    >
                      {open ? (
                        <>
                          <span className="text-3xl">{sym.emoji}</span>
                          <span className="text-[10px] font-bold text-[#cbd5e1] mt-1">{sym.mult}x</span>
                        </>
                      ) : (
                        <span className="text-xs font-black text-[#0b0f15]">ขูดตรงนี้</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {scratchedIdx.length === 9 ? (
                <div className="flex flex-col items-center gap-2">
                  <div
                    className={`text-sm font-bold ${
                      scratchRes.totalReturn > 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {scratchRes.totalReturn > 0
                      ? `ยินดีด้วย! จับคู่ ${scratchRes.winningSymbol?.labelTh} 3 ช่อง (${scratchRes.multiplier}x) รับ ${formatMoney(scratchRes.totalReturn, currencyMode)}`
                      : 'เสียดาย! บัตรใบนี้ไม่ถูกรางวัล ลองซื้อใบใหม่'}
                  </div>
                  <button
                    type="button"
                    onClick={handleBuyScratch}
                    disabled={bankroll < scratchCost}
                    className="px-6 py-2 rounded-xl bg-[#d4af37] hover:bg-[#e5c252] text-[#0b0f15] font-black text-sm cursor-pointer"
                  >
                    ซื้อใบใหม่ ({formatMoney(scratchCost, currencyMode)})
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={revealAllScratch}
                  className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer"
                >
                  ขูดเปิดทั้งหมดในคลิกเดียว
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
