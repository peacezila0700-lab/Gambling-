import React, { useEffect, useRef, useState } from 'react';
import { Card, createShoe } from '../../game/deck';
import {
  BaccaratBets,
  BaccaratBetSpot,
  BaccaratHistoryEntry,
  BaccaratRoundResult,
  BaccaratWinner,
  drawLightningCards,
  EMPTY_BACCARAT_BETS,
  LightningCard,
  playBaccaratRound,
  settleBaccaratBets,
} from '../../game/baccarat';
import { isRedSuit, SUIT_SYMBOL } from '../../game/deck';
import { formatChips } from '../../game/storage';
import { soundEngine } from '../../game/sound';
import { ChipTray, ChipValue, formatChipShort } from '../CasinoChip';
import { PlayingCard } from '../PlayingCard';
import { BaccaratRoadmaps } from './BaccaratRoadmaps';

export interface GameTableProps {
  bankroll: number;
  onAdjustBankroll: (delta: number) => void;
  onRecordRound: (netProfit: number) => void;
  onActiveBetChange: (activeBet: number) => void;
  minBet?: number;
  maxBet?: number;
  currencyMode?: 'USD' | 'THB';
}

const WINNER_LABEL: Record<BaccaratWinner, string> = {
  player: 'ฝั่งผู้เล่น (PLAYER) ชนะ!',
  banker: 'ฝั่งเจ้ามือ (BANKER) ชนะ!',
  tie: 'เสมอ (TIE)!',
};

const SEED_HISTORY: BaccaratHistoryEntry[] = [
  { winner: 'banker', playerTotal: 4, bankerTotal: 8, isPlayerPair: false, isBankerPair: false, isNatural: true },
  { winner: 'banker', playerTotal: 5, bankerTotal: 7, isPlayerPair: false, isBankerPair: true, isNatural: false },
  { winner: 'player', playerTotal: 9, bankerTotal: 6, isPlayerPair: false, isBankerPair: false, isNatural: true },
  { winner: 'player', playerTotal: 7, bankerTotal: 4, isPlayerPair: true, isBankerPair: false, isNatural: false },
  { winner: 'tie', playerTotal: 6, bankerTotal: 6, isPlayerPair: false, isBankerPair: false, isNatural: false },
  { winner: 'banker', playerTotal: 3, bankerTotal: 6, isPlayerPair: false, isBankerPair: false, isNatural: false },
  { winner: 'player', playerTotal: 8, bankerTotal: 2, isPlayerPair: false, isBankerPair: false, isNatural: true },
  { winner: 'banker', playerTotal: 5, bankerTotal: 9, isPlayerPair: false, isBankerPair: false, isNatural: true },
  { winner: 'banker', playerTotal: 2, bankerTotal: 7, isPlayerPair: false, isBankerPair: false, isNatural: false },
  { winner: 'banker', playerTotal: 1, bankerTotal: 8, isPlayerPair: false, isBankerPair: false, isNatural: true },
  { winner: 'player', playerTotal: 7, bankerTotal: 5, isPlayerPair: false, isBankerPair: false, isNatural: false },
];

export const BaccaratGame: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
  minBet = 10,
  maxBet,
}) => {
  const effectiveMin = Math.max(10, minBet);
  const effectiveMax = maxBet ?? Number.POSITIVE_INFINITY;
  const [shoe, setShoe] = useState<Card[]>(() => createShoe(8));
  const [selectedChip, setSelectedChip] = useState<ChipValue>(100);
  const [bets, setBets] = useState<BaccaratBets>(EMPTY_BACCARAT_BETS);
  const [lastBets, setLastBets] = useState<BaccaratBets>(EMPTY_BACCARAT_BETS);
  const [noCommission, setNoCommission] = useState<boolean>(false);
  const [lightningMode, setLightningMode] = useState<boolean>(false);
  const [lightningCards, setLightningCards] = useState<LightningCard[]>([]);
  const [squeezeMode, setSqueezeMode] = useState<boolean>(false);
  const [showRoadmaps, setShowRoadmaps] = useState<boolean>(true);
  const [phase, setPhase] = useState<'betting' | 'dealing' | 'squeeze' | 'result'>('betting');
  const [playerCards, setPlayerCards] = useState<Card[]>([]);
  const [bankerCards, setBankerCards] = useState<Card[]>([]);
  const [pendingResult, setPendingResult] = useState<BaccaratRoundResult | null>(null);
  const [roundResult, setRoundResult] = useState<BaccaratRoundResult | null>(null);
  const [lastPayout, setLastPayout] = useState<{
    totalReturn: number;
    netProfit: number;
    winningSpots: BaccaratBetSpot[];
  } | null>(null);
  const [history, setHistory] = useState<BaccaratHistoryEntry[]>(SEED_HISTORY);

  const timersRef = useRef<number[]>([]);
  const betsRef = useRef<BaccaratBets>(bets);
  betsRef.current = bets;
  const activeBetsRef = useRef<BaccaratBets>(EMPTY_BACCARAT_BETS);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const bankrollRef = useRef<number>(bankroll);
  bankrollRef.current = bankroll;
  const roundSettledRef = useRef<boolean>(false);

  const sumAllBets = (b: BaccaratBets) =>
    b.player + b.banker + b.tie + b.playerPair + b.bankerPair + b.eitherPair + b.perfectPair;

  const totalBet = sumAllBets(bets);
  const lightningFee = lightningMode ? Math.round(totalBet * 0.2) : 0;

  useEffect(() => {
    onActiveBetChange(phase === 'dealing' || phase === 'squeeze' ? totalBet : 0);
  }, [totalBet, phase, onActiveBetChange]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
      if (phaseRef.current === 'betting') {
        const refund = sumAllBets(betsRef.current);
        if (refund > 0) onAdjustBankroll(refund);
      }
    };
  }, [onAdjustBankroll]);

  const finalizeRound = (
    result: BaccaratRoundResult,
    activeBets: BaccaratBets,
    activeLightning: LightningCard[]
  ) => {
    if (roundSettledRef.current) return;
    roundSettledRef.current = true;
    const settlement = settleBaccaratBets(
      activeBets,
      result,
      noCommission,
      activeLightning.length > 0 ? activeLightning : undefined
    );
    setRoundResult(result);
    setPendingResult(null);
    setLastPayout({
      totalReturn: settlement.totalReturn,
      netProfit: settlement.netProfit,
      winningSpots: settlement.winningSpots,
    });
    setHistory((prev) => [
      ...prev.slice(-59),
      {
        winner: result.winner,
        playerTotal: result.playerTotal,
        bankerTotal: result.bankerTotal,
        isPlayerPair: result.isPlayerPair,
        isBankerPair: result.isBankerPair,
        isNatural: result.isNatural,
      },
    ]);
    if (settlement.totalReturn > 0) {
      bankrollRef.current += settlement.totalReturn;
      onAdjustBankroll(settlement.totalReturn);
    }
    onRecordRound(settlement.netProfit);
    if (settlement.netProfit > 0) {
      soundEngine.playWin(settlement.netProfit >= 1000);
    } else if (settlement.netProfit < 0) {
      soundEngine.playLose();
    }
    phaseRef.current = 'result';
    setPhase('result');
  };

  const placeBet = (spot: BaccaratBetSpot) => {
    if (phaseRef.current === 'dealing' || phaseRef.current === 'squeeze') return;
    const resetting = phaseRef.current === 'result';
    if (resetting) {
      setPlayerCards([]);
      setBankerCards([]);
      setRoundResult(null);
      setLastPayout(null);
      betsRef.current = EMPTY_BACCARAT_BETS;
      setBets(EMPTY_BACCARAT_BETS);
      phaseRef.current = 'betting';
      setPhase('betting');
    }
    const base = resetting ? EMPTY_BACCARAT_BETS : betsRef.current;
    const room = Math.max(0, effectiveMax - sumAllBets(base));
    const wager = Math.min(selectedChip, bankrollRef.current, room);
    if (wager <= 0) return;
    bankrollRef.current -= wager;
    soundEngine.playChip();
    onAdjustBankroll(-wager);
    const nextBets = { ...base, [spot]: base[spot] + wager };
    betsRef.current = nextBets;
    setBets(nextBets);
  };

  const clearBets = () => {
    const curTotal = sumAllBets(betsRef.current);
    if (phaseRef.current !== 'betting' || curTotal === 0) return;
    bankrollRef.current += curTotal;
    betsRef.current = EMPTY_BACCARAT_BETS;
    soundEngine.playChip();
    onAdjustBankroll(curTotal);
    setBets(EMPTY_BACCARAT_BETS);
  };

  const rebetLast = () => {
    if (phaseRef.current === 'dealing' || phaseRef.current === 'squeeze') return;
    const needed = sumAllBets(lastBets);
    if (needed === 0 || needed > effectiveMax) return;

    const curTotal = phaseRef.current === 'betting' ? sumAllBets(betsRef.current) : 0;
    const available = bankrollRef.current + curTotal;
    if (available < needed) return;

    if (curTotal > 0) {
      bankrollRef.current += curTotal;
      onAdjustBankroll(curTotal);
    }
    bankrollRef.current -= needed;
    soundEngine.playChip();
    onAdjustBankroll(-needed);
    setPlayerCards([]);
    setBankerCards([]);
    setRoundResult(null);
    setLastPayout(null);
    const nextBets = { ...lastBets };
    betsRef.current = nextBets;
    setBets(nextBets);
    phaseRef.current = 'betting';
    setPhase('betting');
  };

  const handleDeal = () => {
    const curTotal = sumAllBets(betsRef.current);
    if (phaseRef.current !== 'betting' || curTotal < effectiveMin || curTotal > effectiveMax) return;
    const fee = lightningMode ? Math.round(curTotal * 0.2) : 0;
    if (fee > 0 && bankrollRef.current < fee) return;
    if (fee > 0) {
      bankrollRef.current -= fee;
      onAdjustBankroll(-fee);
    }

    roundSettledRef.current = false;
    const activeShoe = shoe.length < 18 ? createShoe(8) : shoe;
    const result = playBaccaratRound(activeShoe);
    const activeBets = { ...betsRef.current };
    activeBetsRef.current = activeBets;
    const drawnLightning = lightningMode ? drawLightningCards() : [];
    setLightningCards(drawnLightning);
    setShoe(result.remainingShoe);
    setLastBets(activeBets);
    setRoundResult(null);
    setLastPayout(null);

    if (squeezeMode) {
      phaseRef.current = 'squeeze';
      soundEngine.playCard();
      setPendingResult(result);
      setPlayerCards(result.playerCards.map((c) => ({ ...c, faceDown: true })));
      setBankerCards(result.bankerCards.map((c) => ({ ...c, faceDown: true })));
      setPhase('squeeze');
      return;
    }

    phaseRef.current = 'dealing';
    setPhase('dealing');
    setPlayerCards([]);
    setBankerCards([]);

    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms);
      timersRef.current.push(id);
    };

    schedule(() => {
      soundEngine.playCard();
      setPlayerCards([result.playerCards[0]]);
    }, 80);
    schedule(() => {
      soundEngine.playCard();
      setBankerCards([result.bankerCards[0]]);
    }, 240);
    schedule(() => {
      soundEngine.playCard();
      setPlayerCards([result.playerCards[0], result.playerCards[1]]);
    }, 420);
    schedule(() => {
      soundEngine.playCard();
      setBankerCards([result.bankerCards[0], result.bankerCards[1]]);
    }, 600);

    let finishDelay = 820;
    if (result.playerCards[2]) {
      schedule(() => {
        soundEngine.playCard();
        setPlayerCards([...result.playerCards]);
      }, 860);
      finishDelay = 1120;
    }
    if (result.bankerCards[2]) {
      const b3Delay = result.playerCards[2] ? 1120 : 860;
      schedule(() => {
        soundEngine.playCard();
        setBankerCards([...result.bankerCards]);
      }, b3Delay);
      finishDelay = b3Delay + 280;
    }

    schedule(() => {
      finalizeRound(result, activeBets, drawnLightning);
    }, finishDelay);
  };

  const revealSingleSqueezeCard = (side: 'player' | 'banker', idx: number) => {
    if (phaseRef.current !== 'squeeze' || !pendingResult || roundSettledRef.current) return;
    soundEngine.playCard();

    let nextP = playerCards;
    let nextB = bankerCards;
    if (side === 'player') {
      nextP = playerCards.map((c, i) => (i === idx ? { ...c, faceDown: false } : c));
      setPlayerCards(nextP);
    } else {
      nextB = bankerCards.map((c, i) => (i === idx ? { ...c, faceDown: false } : c));
      setBankerCards(nextB);
    }

    const allRevealed =
      nextP.every((c) => !c.faceDown) && nextB.every((c) => !c.faceDown);
    if (allRevealed) {
      finalizeRound(pendingResult, activeBetsRef.current, lightningCards);
    }
  };

  const revealAllSqueezeCards = () => {
    if (phaseRef.current !== 'squeeze' || !pendingResult || roundSettledRef.current) return;
    soundEngine.playCard();
    setPlayerCards(pendingResult.playerCards.map((c) => ({ ...c, faceDown: false })));
    setBankerCards(pendingResult.bankerCards.map((c) => ({ ...c, faceDown: false })));
    finalizeRound(pendingResult, activeBetsRef.current, lightningCards);
  };

  const resetForNextRound = () => {
    setPlayerCards([]);
    setBankerCards([]);
    setLightningCards([]);
    setRoundResult(null);
    setLastPayout(null);
    setBets(EMPTY_BACCARAT_BETS);
    setPhase('betting');
  };

  const computeVisibleScore = (cards: readonly Card[]) => {
    const faceUp = cards.filter((c) => !c.faceDown);
    if (faceUp.length === 0) return null;
    return (
      faceUp.reduce(
        (sum, c) =>
          sum + (c.rank === 'A' ? 1 : ['10', 'J', 'Q', 'K'].includes(c.rank) ? 0 : Number(c.rank)),
        0
      ) % 10
    );
  };

  const visiblePlayerScore = computeVisibleScore(playerCards);
  const visibleBankerScore = computeVisibleScore(bankerCards);
  const lastTotalBet = sumAllBets(lastBets);

  const spotBtnClass = (spot: BaccaratBetSpot, accent: string) => {
    const isWinner = phase === 'result' && lastPayout?.winningSpots.includes(spot);
    return `relative flex flex-col items-center justify-center rounded-xl border px-2.5 py-2.5 sm:py-3 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D4AF37] ${
      isWinner
        ? 'border-[#D4AF37] bg-[#D4AF37]/20 shadow-[0_0_24px_rgba(212,175,55,0.28)]'
        : `border-[#D4AF37]/25 bg-[#072418]/75 hover:bg-[#0D3826]/85 ${accent}`
    }`;
  };

  return (
    <div className="flex flex-col h-full justify-between gap-2.5 sm:gap-3 max-w-6xl mx-auto w-full px-3 sm:px-6 py-2.5">
      {/* Top Mode Bar (Evolution Control Squeeze, No Commission Super 6, Roadmaps toggle) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/15 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLightningMode((v) => !v)}
            disabled={phase !== 'betting'}
            aria-pressed={lightningMode}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
              lightningMode
                ? 'bg-[#F59E0B] text-[#0B0F13] border-[#FDE68A]'
                : 'bg-[#121920] text-[#E5DEC9] border-[#D4AF37]/30 hover:bg-[#1B242E]'
            }`}
          >
            ⚡ Lightning บาคาร่า (+20% ค่าธรรมเนียม)
          </button>

          <button
            type="button"
            onClick={() => setSqueezeMode((v) => !v)}
            disabled={phase === 'dealing' || phase === 'squeeze'}
            aria-pressed={squeezeMode}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
              squeezeMode
                ? 'bg-[#D4AF37] text-[#0B0F13] border-[#D4AF37]'
                : 'bg-[#121920] text-[#E5DEC9] border-[#D4AF37]/30 hover:bg-[#1B242E]'
            }`}
          >
            โหมดลุ้นไพ่ (Squeeze)
          </button>

          <button
            type="button"
            onClick={() => setNoCommission((v) => !v)}
            disabled={phase !== 'betting' || lightningMode}
            aria-pressed={noCommission}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
              noCommission && !lightningMode
                ? 'bg-[#D4AF37] text-[#0B0F13] border-[#D4AF37]'
                : 'bg-[#121920] text-[#E5DEC9] border-[#D4AF37]/30 hover:bg-[#1B242E]'
            } disabled:opacity-35`}
          >
            {noCommission ? 'ไม่หักคอม (Super 6)' : 'กติกามาตรฐาน (0.95:1)'}
          </button>

          <button
            type="button"
            onClick={() => setShowRoadmaps((v) => !v)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[#D4AF37]/25 bg-[#121920] text-[#C8BEAA] hover:text-[#F5F0E6] whitespace-nowrap cursor-pointer"
          >
            {showRoadmaps ? 'ซ่อนตารางเค้าไพ่' : 'แสดงเค้าไพ่ 4 ตาราง'}
          </button>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-xs text-[#C8BEAA] whitespace-nowrap shrink-0">
          <span>ขอน 8 สำรับ</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num font-semibold text-[#F5F0E6]">{shoe.length} ใบ</span>
        </div>
      </div>

      {/* Authentic 4-Roadmap Macau Scoreboard */}
      {showRoadmaps && <BaccaratRoadmaps history={history} />}

      {/* Lightning Multiplier Cards Strip */}
      {lightningMode && lightningCards.length > 0 && (
        <div
          className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-[#F59E0B]/60 bg-[#271907]/90 px-3 py-1.5"
          data-testid="baccarat-lightning-cards"
        >
          <span className="text-xs font-bold text-[#FDE68A] mr-1">⚡ ไพ่สายฟ้าประจำตา:</span>
          {lightningCards.map((lc, i) => (
            <div
              key={`${lc.rank}-${lc.suit}-${i}`}
              className="flex items-center gap-1.5 rounded-md bg-[#FAF7F0] text-[#17191C] px-2 py-0.5 border border-[#F59E0B] font-mono-num text-xs font-bold"
            >
              <span className={isRedSuit(lc.suit) ? 'text-[#C81E2B]' : 'text-[#17191C]'}>
                {lc.rank}
                {SUIT_SYMBOL[lc.suit]}
              </span>
              <span className="text-[#B45309] font-extrabold">{lc.multiplier}x</span>
            </div>
          ))}
        </div>
      )}

      {/* Card Dealing Stage */}
      <div className="grid grid-cols-2 gap-4 sm:gap-8 items-center my-auto py-1">
        {/* Player Hand */}
        <div className="flex flex-col items-center gap-2.5">
          <div className="flex items-center gap-2.5">
            <span className="text-xs sm:text-base font-semibold tracking-wide text-[#93C5FD]">
              ผู้เล่น (PLAYER)
            </span>
            <span
              className="font-mono-num text-lg sm:text-2xl font-bold text-[#F5F0E6] bg-[#0B1218] border border-[#60A5FA]/40 rounded-lg px-2.5 py-0.5 min-w-[40px] text-center"
              data-testid="baccarat-player-score"
            >
              {visiblePlayerScore !== null ? visiblePlayerScore : '–'}
            </span>
          </div>
          <div className="flex items-center justify-center gap-1.5 sm:gap-2.5 min-h-[106px] sm:min-h-[120px]">
            {playerCards.length === 0 ? (
              <div className="w-[74px] h-[106px] sm:w-[82px] sm:h-[118px] rounded-lg border border-dashed border-[#D4AF37]/25 bg-[#061F15]/40" />
            ) : (
              playerCards.map((card, idx) =>
                card.faceDown && phase === 'squeeze' ? (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => revealSingleSqueezeCard('player', idx)}
                    aria-label={`เปิดไพ่ผู้เล่นใบที่ ${idx + 1}`}
                    className="group relative cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D4AF37] rounded-lg hover:-translate-y-1 transition-transform"
                  >
                    <PlayingCard card={card} />
                    <span className="absolute inset-x-1 bottom-1.5 rounded bg-black/80 text-[10px] font-semibold text-[#FDE68A] py-0.5 text-center">
                      แตะแง้มไพ่
                    </span>
                  </button>
                ) : (
                  <PlayingCard
                    key={card.id}
                    card={card}
                    highlighted={roundResult?.winner === 'player'}
                  />
                )
              )
            )}
          </div>
        </div>

        {/* Banker Hand */}
        <div className="flex flex-col items-center gap-2.5">
          <div className="flex items-center gap-2.5">
            <span
              className="font-mono-num text-lg sm:text-2xl font-bold text-[#F5F0E6] bg-[#0B1218] border border-[#F87171]/40 rounded-lg px-2.5 py-0.5 min-w-[40px] text-center"
              data-testid="baccarat-banker-score"
            >
              {visibleBankerScore !== null ? visibleBankerScore : '–'}
            </span>
            <span className="text-xs sm:text-base font-semibold tracking-wide text-[#FCA5A5]">
              เจ้ามือ (BANKER)
            </span>
          </div>
          <div className="flex items-center justify-center gap-1.5 sm:gap-2.5 min-h-[106px] sm:min-h-[120px]">
            {bankerCards.length === 0 ? (
              <div className="w-[74px] h-[106px] sm:w-[82px] sm:h-[118px] rounded-lg border border-dashed border-[#D4AF37]/25 bg-[#061F15]/40" />
            ) : (
              bankerCards.map((card, idx) =>
                card.faceDown && phase === 'squeeze' ? (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => revealSingleSqueezeCard('banker', idx)}
                    aria-label={`เปิดไพ่เจ้ามือใบที่ ${idx + 1}`}
                    className="group relative cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D4AF37] rounded-lg hover:-translate-y-1 transition-transform"
                  >
                    <PlayingCard card={card} />
                    <span className="absolute inset-x-1 bottom-1.5 rounded bg-black/80 text-[10px] font-semibold text-[#FDE68A] py-0.5 text-center">
                      แตะแง้มไพ่
                    </span>
                  </button>
                ) : (
                  <PlayingCard
                    key={card.id}
                    card={card}
                    highlighted={roundResult?.winner === 'banker'}
                  />
                )
              )
            )}
          </div>
        </div>
      </div>

      {/* Round Result / Squeeze Prompt Strip */}
      <div className="min-h-[36px] flex items-center justify-center">
        {phase === 'squeeze' ? (
          <div className="flex items-center gap-3">
            <span className="text-xs sm:text-sm font-medium text-[#FDE68A]">
              แตะที่ไพ่คว่ำหน้าเพื่อค่อยๆ เปิดลุ้นทีละใบ
            </span>
            <button
              type="button"
              onClick={revealAllSqueezeCards}
              className="px-4 py-1.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-xs font-bold hover:bg-[#E2C258] cursor-pointer whitespace-nowrap"
            >
              เปิดไพ่ทั้งหมด
            </button>
          </div>
        ) : phase === 'result' && roundResult && lastPayout ? (
          <div
            className="flex flex-wrap items-center justify-center gap-3 bg-[#0E141A] border border-[#D4AF37]/45 rounded-lg px-5 py-1.5"
            data-testid="baccarat-result-banner"
          >
            <span className="font-semibold text-sm sm:text-base text-[#F5F0E6]">
              {roundResult.isNatural ? 'ป๊อก! ' : ''}
              {WINNER_LABEL[roundResult.winner]}
            </span>
            <span className="text-[#C8BEAA]" aria-hidden="true">·</span>
            <span
              className={`font-mono-num font-bold text-sm sm:text-base ${
                lastPayout.netProfit > 0
                  ? 'text-[#34D399]'
                  : lastPayout.netProfit < 0
                  ? 'text-[#F87171]'
                  : 'text-[#FDE68A]'
              }`}
            >
              {lastPayout.netProfit > 0
                ? `+${formatChips(lastPayout.netProfit)} ชิป`
                : lastPayout.netProfit < 0
                ? `${formatChips(lastPayout.netProfit)} ชิป`
                : 'คืนทุน (Push)'}
            </span>
          </div>
        ) : (
          <p className="text-xs text-[#C8BEAA]">
            {phase === 'dealing'
              ? 'กำลังแจกไพ่...'
              : 'วางชิปในช่องหลักหรือ Side Bet (ไพ่คู่ / เพอร์เฟกต์แพร์) แล้วกด แจกไพ่'}
          </p>
        )}
      </div>

      {/* Authentic Evolution Betting Grid (Main 3 + 4 Side Bets) */}
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => placeBet('player')}
            disabled={phase === 'dealing' || phase === 'squeeze'}
            className={spotBtnClass('player', 'hover:border-[#60A5FA]/70')}
          >
            <span className="text-sm sm:text-base font-bold text-[#93C5FD]">ผู้เล่น (PLAYER)</span>
            <span className="text-[11px] text-[#C8BEAA] font-mono-num">จ่าย 1 : 1</span>
            {bets.player > 0 && (
              <span className="mt-1 font-mono-num text-xs font-bold text-[#0B0F13] bg-[#E6C767] rounded px-2 py-0.5">
                {formatChips(bets.player)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => placeBet('tie')}
            disabled={phase === 'dealing' || phase === 'squeeze'}
            className={spotBtnClass('tie', 'hover:border-[#34D399]/70')}
          >
            <span className="text-sm sm:text-base font-bold text-[#6EE7B7]">เสมอ (TIE)</span>
            <span className="text-[11px] text-[#C8BEAA] font-mono-num">จ่าย 8 : 1</span>
            {bets.tie > 0 && (
              <span className="mt-1 font-mono-num text-xs font-bold text-[#0B0F13] bg-[#E6C767] rounded px-2 py-0.5">
                {formatChips(bets.tie)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => placeBet('banker')}
            disabled={phase === 'dealing' || phase === 'squeeze'}
            className={spotBtnClass('banker', 'hover:border-[#F87171]/70')}
          >
            <span className="text-sm sm:text-base font-bold text-[#FCA5A5]">เจ้ามือ (BANKER)</span>
            <span className="text-[11px] text-[#C8BEAA] font-mono-num">
              {noCommission ? '1:1 (6 จ่าย 0.5:1)' : 'จ่าย 0.95 : 1'}
            </span>
            {bets.banker > 0 && (
              <span className="mt-1 font-mono-num text-xs font-bold text-[#0B0F13] bg-[#E6C767] rounded px-2 py-0.5">
                {formatChips(bets.banker)}
              </span>
            )}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(
            [
              ['playerPair', 'ไพ่คู่ผู้เล่น (P Pair)', '11:1', 'text-[#93C5FD]'],
              ['eitherPair', 'ออกคู่ฝั่งใดก็ได้', '5:1', 'text-[#E5DEC9]'],
              ['perfectPair', 'เพอร์เฟกต์แพร์', '25:1', 'text-[#FDE68A]'],
              ['bankerPair', 'ไพ่คู่เจ้ามือ (B Pair)', '11:1', 'text-[#FCA5A5]'],
            ] as const
          ).map(([spot, title, odds, color]) => (
            <button
              key={spot}
              type="button"
              onClick={() => placeBet(spot)}
              disabled={phase === 'dealing' || phase === 'squeeze'}
              className={`${spotBtnClass(spot, 'hover:border-[#D4AF37]/60')} py-2!`}
            >
              <div className="flex items-center gap-1.5">
                <span className={`text-xs font-semibold ${color}`}>{title}</span>
                <span className="text-[11px] text-[#A89F8D] font-mono-num">{odds}</span>
              </div>
              {bets[spot] > 0 && (
                <span className="mt-1 font-mono-num text-[11px] font-bold text-[#0B0F13] bg-[#E6C767] rounded px-2 py-0.5">
                  {formatChipShort(bets[spot])}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Action Dock */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#D4AF37]/20">
        <ChipTray
          selectedChip={selectedChip}
          onSelect={setSelectedChip}
          bankroll={bankroll}
          disabled={phase === 'dealing' || phase === 'squeeze'}
        />

        <div className="flex items-center gap-2 sm:gap-2.5 ml-auto">
          <div className="hidden md:flex flex-col items-end mr-1">
            <span className="text-[11px] text-[#C8BEAA]">
              {lightningMode && lightningFee > 0 ? `เดิมพัน (+ค่าสายฟ้า ${formatChips(lightningFee)})` : 'เดิมพันรวม'}
            </span>
            <span className="font-mono-num text-sm font-bold text-[#F5F0E6]">
              {formatChips(totalBet + lightningFee)}
            </span>
          </div>

          <button
            type="button"
            onClick={clearBets}
            disabled={phase !== 'betting' || totalBet === 0}
            className="px-3.5 py-2.5 rounded-lg border border-[#D4AF37]/30 bg-[#121920] text-xs sm:text-sm font-medium text-[#E5DEC9] hover:bg-[#1B242E] disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ล้างเดิมพัน
          </button>

          <button
            type="button"
            onClick={rebetLast}
            disabled={
              phase === 'dealing' ||
              phase === 'squeeze' ||
              lastTotalBet === 0 ||
              bankroll + (phase === 'betting' ? totalBet : 0) < lastTotalBet
            }
            className="px-3.5 py-2.5 rounded-lg border border-[#D4AF37]/30 bg-[#121920] text-xs sm:text-sm font-medium text-[#E5DEC9] hover:bg-[#1B242E] disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer"
          >
            แทงซ้ำ
          </button>

          {phase === 'result' ? (
            <button
              type="button"
              onClick={resetForNextRound}
              className="px-6 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-bold hover:bg-[#E2C258] whitespace-nowrap shrink-0 cursor-pointer"
            >
              ตาถัดไป
            </button>
          ) : (
            <button
              type="button"
              onClick={handleDeal}
              disabled={
                phase !== 'betting' ||
                totalBet < effectiveMin ||
                totalBet > effectiveMax ||
                (lightningMode && bankroll < lightningFee)
              }
              className="px-6 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-bold hover:bg-[#E2C258] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              แจกไพ่
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
