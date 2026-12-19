import React, { useEffect, useRef, useState } from 'react';
import { Card, createShoe } from '../../game/deck';
import {
  BlackjackOutcome,
  canSplitBlackjackHand,
  evaluate21Plus3,
  evaluateBlackjackHand,
  evaluatePerfectPairs,
  settleBlackjackHand,
  settleInsurance,
  shouldDealerHit,
} from '../../game/blackjack';
import { formatChips } from '../../game/storage';
import { soundEngine } from '../../game/sound';
import { ChipTray, ChipValue } from '../CasinoChip';
import { PlayingCard } from '../PlayingCard';
import { GameTableProps } from './BaccaratGame';

interface PlayerHandState {
  cards: Card[];
  bet: number;
  isSplitHand: boolean;
  isSplitAce?: boolean;
  surrendered?: boolean;
  outcome?: BlackjackOutcome;
  payoutReturn?: number;
}

const OUTCOME_LABEL: Record<BlackjackOutcome, string> = {
  blackjack: 'แบล็คแจ็ค! (3:2)',
  win: 'ชนะ!',
  lose: 'แพ้',
  push: 'เสมอ (Push)',
};

export const BlackjackGame: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
  minBet = 10,
  maxBet,
}) => {
  const [shoe, setShoe] = useState<Card[]>(() => createShoe(8));
  const [selectedChip, setSelectedChip] = useState<ChipValue>(100);
  const [stagedBet, setStagedBet] = useState<number>(0);
  const [perfectPairBet, setPerfectPairBet] = useState<number>(0);
  const [side21Bet, setSide21Bet] = useState<number>(0);
  const [lastBet, setLastBet] = useState<number>(0);
  const [phase, setPhase] = useState<'betting' | 'insurance' | 'playing' | 'dealer' | 'result'>('betting');
  const [evenMoneyOffer, setEvenMoneyOffer] = useState<boolean>(false);
  const [dealerCards, setDealerCards] = useState<Card[]>([]);
  const [hands, setHands] = useState<PlayerHandState[]>([]);
  const [activeHandIdx, setActiveHandIdx] = useState<number>(0);
  const [sideBetMessage, setSideBetMessage] = useState<string>('');
  const [insuranceBet, setInsuranceBet] = useState<number>(0);
  const [roundNetProfit, setRoundNetProfit] = useState<number>(0);

  const timersRef = useRef<number[]>([]);
  const stagedRef = useRef({ main: stagedBet, pp: perfectPairBet, s21: side21Bet });
  stagedRef.current = { main: stagedBet, pp: perfectPairBet, s21: side21Bet };
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const bankrollRef = useRef<number>(bankroll);
  bankrollRef.current = bankroll;
  const actionLockRef = useRef<boolean>(false);

  const totalStaged = stagedBet + perfectPairBet + side21Bet;
  const activeTableBet =
    phase === 'betting' || phase === 'result'
      ? 0
      : hands.reduce((sum, h) => sum + (h.surrendered ? 0 : h.bet), 0) + insuranceBet;

  useEffect(() => {
    onActiveBetChange(activeTableBet);
  }, [activeTableBet, onActiveBetChange]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
      if (phaseRef.current === 'betting') {
        const s = stagedRef.current;
        const refund = s.main + s.pp + s.s21;
        if (refund > 0) onAdjustBankroll(refund);
      }
    };
  }, [onAdjustBankroll]);

  const addMainBet = (amount?: number) => {
    if (phaseRef.current !== 'betting' || actionLockRef.current) return;
    const roomMax = maxBet ? Math.max(0, maxBet - stagedRef.current.main) : Number.POSITIVE_INFINITY;
    const wager = Math.min(amount ?? selectedChip, bankrollRef.current, roomMax);
    if (wager <= 0) return;
    bankrollRef.current -= wager;
    stagedRef.current = { ...stagedRef.current, main: stagedRef.current.main + wager };
    soundEngine.playChip();
    onAdjustBankroll(-wager);
    setStagedBet(stagedRef.current.main);
  };

  const addSideBet = (kind: 'pp' | 's21') => {
    if (phaseRef.current !== 'betting' || actionLockRef.current) return;
    const wager = Math.min(selectedChip, bankrollRef.current);
    if (wager <= 0) return;
    bankrollRef.current -= wager;
    soundEngine.playChip();
    onAdjustBankroll(-wager);
    if (kind === 'pp') {
      stagedRef.current = { ...stagedRef.current, pp: stagedRef.current.pp + wager };
      setPerfectPairBet(stagedRef.current.pp);
    } else {
      stagedRef.current = { ...stagedRef.current, s21: stagedRef.current.s21 + wager };
      setSide21Bet(stagedRef.current.s21);
    }
  };

  const clearBet = () => {
    const s = stagedRef.current;
    const curTotal = s.main + s.pp + s.s21;
    if (phaseRef.current !== 'betting' || actionLockRef.current || curTotal === 0) return;
    bankrollRef.current += curTotal;
    stagedRef.current = { main: 0, pp: 0, s21: 0 };
    soundEngine.playChip();
    onAdjustBankroll(curTotal);
    setStagedBet(0);
    setPerfectPairBet(0);
    setSide21Bet(0);
  };

  const runDealerTurn = (
    finalHands: PlayerHandState[],
    currentDealer: Card[],
    currentShoe: Card[],
    currentInsurance = insuranceBet
  ) => {
    actionLockRef.current = true;
    phaseRef.current = 'dealer';
    setPhase('dealer');
    const workingShoe = [...currentShoe];
    const revealedDealer: Card[] = currentDealer.map((c) => ({ ...c, faceDown: false }));
    setDealerCards(revealedDealer);

    const anyLive = finalHands.some((h) => !evaluateBlackjackHand(h.cards, h.isSplitHand).isBust);
    const dealerSequence: Card[] = [...revealedDealer];

    if (anyLive) {
      while (shouldDealerHit(dealerSequence)) {
        const next = workingShoe.shift();
        if (!next) break;
        dealerSequence.push({ ...next, faceDown: false });
      }
    }

    setShoe(workingShoe);

    const extraCards = dealerSequence.slice(revealedDealer.length);
    extraCards.forEach((_, idx) => {
      const id = window.setTimeout(() => {
        soundEngine.playCard();
        setDealerCards(dealerSequence.slice(0, revealedDealer.length + idx + 1));
      }, 360 * (idx + 1));
      timersRef.current.push(id);
    });

    const settleDelay = 360 * extraCards.length + 320;
    const settleId = window.setTimeout(() => {
      let totalReturn = 0;
      let totalStaked = currentInsurance;
      const dealerInitialBJ = evaluateBlackjackHand(revealedDealer, false).isBlackjack;
      const insReturn = settleInsurance(currentInsurance, dealerInitialBJ);
      totalReturn += insReturn;

      const settledHands = finalHands.map((h) => {
        const res = settleBlackjackHand(h.cards, dealerSequence, h.bet, h.isSplitHand);
        totalReturn += res.payoutReturn;
        totalStaked += h.bet;
        return { ...h, outcome: res.outcome, payoutReturn: res.payoutReturn };
      });
      const net = totalReturn - totalStaked;
      setHands(settledHands);
      setRoundNetProfit(net);
      phaseRef.current = 'result';
      actionLockRef.current = false;
      setPhase('result');
      if (totalReturn > 0) {
        bankrollRef.current += totalReturn;
        onAdjustBankroll(totalReturn);
      }
      onRecordRound(net);
      if (net > 0) {
        soundEngine.playWin(settledHands.some((h) => h.outcome === 'blackjack'));
      } else if (net < 0) {
        soundEngine.playLose();
      }
    }, settleDelay);
    timersRef.current.push(settleId);
  };

  const dealHand = (overrideMainBet?: number) => {
    if (actionLockRef.current) return;
    if (overrideMainBet === undefined && phaseRef.current !== 'betting') return;
    const betToUse = overrideMainBet ?? stagedRef.current.main;
    if (betToUse <= 0) return;
    actionLockRef.current = true;

    const activeShoe = shoe.length < 36 ? createShoe(8) : [...shoe];
    const p1 = { ...activeShoe.shift()!, faceDown: false };
    const d1 = { ...activeShoe.shift()!, faceDown: false };
    const p2 = { ...activeShoe.shift()!, faceDown: false };
    const d2 = { ...activeShoe.shift()!, faceDown: true };

    soundEngine.playCard();
    setShoe(activeShoe);
    setLastBet(betToUse);
    setStagedBet(0);
    setInsuranceBet(0);
    setRoundNetProfit(0);

    // Immediately settle Evolution Side Bets (Perfect Pairs + 21+3) on initial deal
    const ppAmt = stagedRef.current.pp;
    const s21Amt = stagedRef.current.s21;
    stagedRef.current = { main: 0, pp: 0, s21: 0 };
    const ppHit = evaluatePerfectPairs([p1, p2], ppAmt);
    const s21Hit = evaluate21Plus3([p1, p2], d1, s21Amt);
    const sideStaked = ppAmt + s21Amt;
    const sideReturn = (ppHit?.payoutReturn ?? 0) + (s21Hit?.payoutReturn ?? 0);
    setPerfectPairBet(0);
    setSide21Bet(0);

    if (sideStaked > 0) {
      if (sideReturn > 0) {
        bankrollRef.current += sideReturn;
        onAdjustBankroll(sideReturn);
        soundEngine.playWin(sideReturn >= sideStaked * 10);
        const labels = [ppHit?.labelTh, s21Hit?.labelTh].filter(Boolean).join(' + ');
        setSideBetMessage(`ชนะ Side Bet! ${labels} (+${formatChips(sideReturn)} ชิป)`);
      } else {
        setSideBetMessage('Side Bet ไม่เข้าในตานี้');
      }
    } else {
      setSideBetMessage('');
    }

    const initialHand: PlayerHandState = {
      cards: [p1, p2],
      bet: betToUse,
      isSplitHand: false,
    };
    const initialDealer = [d1, d2];
    setHands([initialHand]);
    setActiveHandIdx(0);
    setDealerCards(initialDealer);

    const pEval = evaluateBlackjackHand(initialHand.cards, false);
    const dealerNatural = evaluateBlackjackHand([d1, { ...d2, faceDown: false }], false).isBlackjack;

    // Dealer shows Ace -> offer Even Money (if player has BJ) or Insurance 2:1
    if (d1.rank === 'A') {
      if (pEval.isBlackjack) {
        setEvenMoneyOffer(true);
        phaseRef.current = 'insurance';
        actionLockRef.current = false;
        setPhase('insurance');
        return;
      }
      if (bankrollRef.current >= Math.floor(betToUse / 2)) {
        setEvenMoneyOffer(false);
        phaseRef.current = 'insurance';
        actionLockRef.current = false;
        setPhase('insurance');
        return;
      }
    }

    // Dealer Peek on Ace (without insurance) or 10/J/Q/K
    if (pEval.isBlackjack || dealerNatural) {
      runDealerTurn([initialHand], initialDealer, activeShoe, 0);
    } else {
      phaseRef.current = 'playing';
      actionLockRef.current = false;
      setPhase('playing');
    }
  };

  const handleInsuranceChoice = (buy: boolean) => {
    if (phaseRef.current !== 'insurance' || actionLockRef.current || hands.length === 0) return;
    actionLockRef.current = true;

    if (evenMoneyOffer) {
      setEvenMoneyOffer(false);
      if (buy) {
        const hand = hands[0];
        const payoutReturn = hand.bet * 2;
        const net = hand.bet;
        const revealedDealer = dealerCards.map((c) => ({ ...c, faceDown: false }));
        setDealerCards(revealedDealer);
        setHands([{ ...hand, outcome: 'win', payoutReturn }]);
        setRoundNetProfit(net);
        bankrollRef.current += payoutReturn;
        onAdjustBankroll(payoutReturn);
        onRecordRound(net);
        soundEngine.playWin(false);
        setSideBetMessage('รับ Even Money 1:1 เรียบร้อย');
        phaseRef.current = 'result';
        actionLockRef.current = false;
        setPhase('result');
        return;
      }
      runDealerTurn(hands, dealerCards, shoe, 0);
      return;
    }

    const insCost = buy ? Math.floor(hands[0].bet / 2) : 0;
    if (buy && bankrollRef.current >= insCost && insCost > 0) {
      bankrollRef.current -= insCost;
      soundEngine.playChip();
      onAdjustBankroll(-insCost);
      setInsuranceBet(insCost);
    }

    const revealedDealer = dealerCards.map((c) => ({ ...c, faceDown: false }));
    const dealerBJ = evaluateBlackjackHand(revealedDealer, false).isBlackjack;
    if (dealerBJ) {
      runDealerTurn(hands, dealerCards, shoe, insCost);
    } else {
      if (buy) setSideBetMessage('เจ้ามือไม่ติดแบล็คแจ็ค — เล่นต่อตามปกติ');
      phaseRef.current = 'playing';
      actionLockRef.current = false;
      setPhase('playing');
    }
  };

  const advanceOrResolve = (updatedHands: PlayerHandState[], updatedShoe: Card[]) => {
    if (activeHandIdx + 1 < updatedHands.length) {
      setActiveHandIdx(activeHandIdx + 1);
      setHands(updatedHands);
      setShoe(updatedShoe);
      actionLockRef.current = false;
    } else {
      setHands(updatedHands);
      runDealerTurn(updatedHands, dealerCards, updatedShoe);
    }
  };

  const handleHit = () => {
    if (phaseRef.current !== 'playing' || actionLockRef.current) return;
    actionLockRef.current = true;
    const workingShoe = [...shoe];
    const nextCard = { ...workingShoe.shift()!, faceDown: false };
    soundEngine.playCard();

    const updatedHands = hands.map((h, idx) =>
      idx === activeHandIdx ? { ...h, cards: [...h.cards, nextCard] } : h
    );
    const currentEval = evaluateBlackjackHand(
      updatedHands[activeHandIdx].cards,
      updatedHands[activeHandIdx].isSplitHand
    );

    if (currentEval.isBust || currentEval.total === 21) {
      advanceOrResolve(updatedHands, workingShoe);
    } else {
      setHands(updatedHands);
      setShoe(workingShoe);
      actionLockRef.current = false;
    }
  };

  const handleStand = () => {
    if (phaseRef.current !== 'playing' || actionLockRef.current) return;
    actionLockRef.current = true;
    advanceOrResolve(hands, shoe);
  };

  const handleDouble = () => {
    if (phaseRef.current !== 'playing' || actionLockRef.current) return;
    const active = hands[activeHandIdx];
    if (!active || active.cards.length !== 2 || active.isSplitAce || bankrollRef.current < active.bet) return;
    actionLockRef.current = true;
    bankrollRef.current -= active.bet;
    soundEngine.playChip();
    onAdjustBankroll(-active.bet);

    const workingShoe = [...shoe];
    const nextCard = { ...workingShoe.shift()!, faceDown: false };
    soundEngine.playCard();

    const updatedHands = hands.map((h, idx) =>
      idx === activeHandIdx
        ? { ...h, bet: h.bet * 2, cards: [...h.cards, nextCard] }
        : h
    );
    advanceOrResolve(updatedHands, workingShoe);
  };

  const handleSplit = () => {
    if (phaseRef.current !== 'playing' || actionLockRef.current || hands.length >= 4) return;
    const active = hands[activeHandIdx];
    if (!active || active.isSplitAce) return;
    if (!canSplitBlackjackHand(active.cards, bankrollRef.current, active.bet, false)) return;
    actionLockRef.current = true;
    bankrollRef.current -= active.bet;

    soundEngine.playChip();
    onAdjustBankroll(-active.bet);
    const workingShoe = [...shoe];
    const c1 = { ...workingShoe.shift()!, faceDown: false };
    const c2 = { ...workingShoe.shift()!, faceDown: false };
    soundEngine.playCard();

    const splittingAces = active.cards[0].rank === 'A';
    const split1: PlayerHandState = {
      cards: [active.cards[0], c1],
      bet: active.bet,
      isSplitHand: true,
      isSplitAce: splittingAces,
    };
    const split2: PlayerHandState = {
      cards: [active.cards[1], c2],
      bet: active.bet,
      isSplitHand: true,
      isSplitAce: splittingAces,
    };
    const nextHands = [
      ...hands.slice(0, activeHandIdx),
      split1,
      split2,
      ...hands.slice(activeHandIdx + 1),
    ];
    setHands(nextHands);
    setShoe(workingShoe);

    // Split Aces receive one card per Ace then auto-advance past both Ace hands
    if (splittingAces) {
      const nextPlayable = nextHands.findIndex((h, idx) => idx > activeHandIdx + 1 && !h.isSplitAce);
      if (nextPlayable >= 0) {
        setActiveHandIdx(nextPlayable);
        actionLockRef.current = false;
      } else {
        runDealerTurn(nextHands, dealerCards, workingShoe);
      }
    } else {
      actionLockRef.current = false;
    }
  };

  const handleSurrender = () => {
    if (phaseRef.current !== 'playing' || actionLockRef.current || hands.length !== 1) return;
    const active = hands[0];
    if (!active || active.cards.length !== 2) return;
    actionLockRef.current = true;
    const halfReturn = Math.floor(active.bet / 2);
    const net = halfReturn - active.bet;
    const revealedDealer = dealerCards.map((c) => ({ ...c, faceDown: false }));
    setDealerCards(revealedDealer);
    setHands([{ ...active, surrendered: true, outcome: 'lose', payoutReturn: halfReturn }]);
    setRoundNetProfit(net);
    setSideBetMessage(`ยอมแพ้ (Surrender) คืนชิป 50% (+${formatChips(halfReturn)})`);
    if (halfReturn > 0) {
      bankrollRef.current += halfReturn;
      onAdjustBankroll(halfReturn);
    }
    soundEngine.playLose();
    onRecordRound(net);
    phaseRef.current = 'result';
    actionLockRef.current = false;
    setPhase('result');
  };

  const startNewBetting = () => {
    if (phaseRef.current !== 'result' && phaseRef.current !== 'betting') return;
    actionLockRef.current = false;
    setHands([]);
    setDealerCards([]);
    setEvenMoneyOffer(false);
    stagedRef.current = { main: 0, pp: 0, s21: 0 };
    setStagedBet(0);
    setPerfectPairBet(0);
    setSide21Bet(0);
    setSideBetMessage('');
    setInsuranceBet(0);
    setRoundNetProfit(0);
    phaseRef.current = 'betting';
    setPhase('betting');
  };

  const rebetAndDeal = () => {
    if (actionLockRef.current || (phaseRef.current !== 'result' && phaseRef.current !== 'betting')) return;
    if (lastBet <= 0 || bankrollRef.current < lastBet) return;
    bankrollRef.current -= lastBet;
    soundEngine.playChip();
    onAdjustBankroll(-lastBet);
    dealHand(lastBet);
  };

  const dealerEval = evaluateBlackjackHand(dealerCards, false);
  const activeHand = hands[activeHandIdx];
  const canDouble =
    phase === 'playing' &&
    activeHand &&
    activeHand.cards.length === 2 &&
    !activeHand.isSplitAce &&
    bankroll >= activeHand.bet;
  const canSplit =
    phase === 'playing' &&
    hands.length < 4 &&
    activeHand &&
    !activeHand.isSplitAce &&
    canSplitBlackjackHand(activeHand.cards, bankroll, activeHand.bet, false);
  const canSurrender =
    phase === 'playing' &&
    hands.length === 1 &&
    Boolean(activeHand && activeHand.cards.length === 2);
  const effectiveMinDeal = Math.min(minBet, Math.max(10, bankroll + stagedBet));

  return (
    <div className="flex flex-col h-full justify-between gap-2.5 sm:gap-3 max-w-5xl mx-auto w-full px-3 sm:px-6 py-3">
      {/* Table Rule Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/15 pb-2">
        <span className="font-display text-sm sm:text-base font-bold text-[#E6C767] tracking-wide">
          BLACKJACK 21 · 8-DECK SHOE
        </span>
        <span className="text-xs text-[#C8BEAA]">
          แบล็คแจ็ค 3:2 · ประกันไพ่ 2:1 · Perfect Pairs 25:1 · 21+3 สูงสุด 100:1 · เหลือ {shoe.length} ใบ
        </span>
      </div>

      {/* Main Felt Arena */}
      <div className="my-auto flex flex-col items-center justify-between gap-4 sm:gap-5 py-1">
        {/* Dealer Zone */}
        <div className="flex flex-col items-center gap-2">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold text-[#E5DEC9]">เจ้ามือ (DEALER)</span>
            <span
              className="font-mono-num text-lg font-bold text-[#F5F0E6] bg-[#0B1218] border border-[#D4AF37]/35 rounded-lg px-3 py-0.5 min-w-[44px] text-center"
              data-testid="blackjack-dealer-score"
            >
              {dealerCards.length > 0 ? dealerEval.total : '–'}
            </span>
          </div>
          <div className="flex items-center justify-center gap-2.5 min-h-[108px] sm:min-h-[120px]">
            {dealerCards.length === 0 ? (
              <div className="w-[74px] h-[106px] sm:w-[82px] sm:h-[118px] rounded-lg border border-dashed border-[#D4AF37]/25 bg-[#061F15]/40" />
            ) : (
              dealerCards.map((card) => <PlayingCard key={card.id} card={card} />)
            )}
          </div>
        </div>

        {/* Center Betting Circles (Perfect Pairs + Main Bet + 21+3) or Status */}
        {phase === 'betting' ? (
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-5">
            <button
              type="button"
              onClick={() => addSideBet('pp')}
              disabled={bankroll === 0}
              className="w-28 h-28 rounded-full border border-dashed border-[#D4AF37]/50 bg-[#072418]/75 hover:bg-[#0D3826]/85 flex flex-col items-center justify-center gap-0.5 text-center px-2 cursor-pointer transition-colors"
            >
              <span className="text-[11px] font-semibold text-[#93C5FD]">Perfect Pairs</span>
              <span className="text-[10px] text-[#A89F8D]">สูงสุด 25:1</span>
              <span className="font-mono-num text-sm font-bold text-[#E6C767] mt-0.5">
                {formatChips(perfectPairBet)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => addMainBet()}
              disabled={bankroll === 0}
              className="w-32 h-32 rounded-full border-2 border-dashed border-[#D4AF37]/75 bg-[#092E1F]/80 hover:bg-[#0F422D]/90 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer"
            >
              <span className="text-[11px] text-[#C8BEAA]">เดิมพันหลัก</span>
              <span
                className="font-mono-num text-xl font-bold text-[#E6C767]"
                data-testid="blackjack-staged-bet"
              >
                {formatChips(stagedBet)}
              </span>
              <span className="text-[10px] text-[#E5DEC9]">แตะเพิ่ม +{formatChips(selectedChip)}</span>
            </button>

            <button
              type="button"
              onClick={() => addSideBet('s21')}
              disabled={bankroll === 0}
              className="w-28 h-28 rounded-full border border-dashed border-[#D4AF37]/50 bg-[#072418]/75 hover:bg-[#0D3826]/85 flex flex-col items-center justify-center gap-0.5 text-center px-2 cursor-pointer transition-colors"
            >
              <span className="text-[11px] font-semibold text-[#FDE68A]">21 + 3</span>
              <span className="text-[10px] text-[#A89F8D]">สูงสุด 100:1</span>
              <span className="font-mono-num text-sm font-bold text-[#E6C767] mt-0.5">
                {formatChips(side21Bet)}
              </span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1.5 min-h-[42px]">
            {sideBetMessage && (
              <div className="text-xs font-semibold text-[#FDE68A]">{sideBetMessage}</div>
            )}
            {phase === 'insurance' ? (
              <div className="flex flex-wrap items-center justify-center gap-2.5 bg-[#0E141A] border border-[#D4AF37]/60 rounded-xl px-4 py-2">
                <span className="text-xs sm:text-sm font-semibold text-[#FAF5E8]">
                  {evenMoneyOffer
                    ? 'คุณได้แบล็คแจ็คและเจ้ามือเปิด Ace — รับ Even Money (1:1) ทันทีหรือไม่?'
                    : 'เจ้ามือเปิดไพ่ Ace — ต้องการซื้อประกัน (จ่าย 2:1) หรือไม่?'}
                </span>
                <button
                  type="button"
                  onClick={() => handleInsuranceChoice(true)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-xs font-bold hover:bg-[#E2C258] cursor-pointer whitespace-nowrap"
                >
                  {evenMoneyOffer
                    ? `รับ Even Money (+${formatChips(hands[0]?.bet ?? 0)})`
                    : `ซื้อประกัน (${formatChips(Math.floor((hands[0]?.bet ?? 0) / 2))})`}
                </button>
                <button
                  type="button"
                  onClick={() => handleInsuranceChoice(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-white/20 bg-[#18212B] text-xs font-medium text-[#E5DEC9] hover:bg-[#23303E] cursor-pointer whitespace-nowrap"
                >
                  {evenMoneyOffer ? 'ไม่รับ (ลุ้น 3:2)' : 'ไม่ซื้อประกัน'}
                </button>
              </div>
            ) : phase === 'result' ? (
              <div
                className="flex flex-wrap items-center justify-center gap-3 bg-[#0E141A] border border-[#D4AF37]/50 rounded-lg px-5 py-1.5"
                data-testid="blackjack-result-banner"
              >
                <span className="font-semibold text-sm sm:text-base text-[#F5F0E6]">
                  {hands.map((h) => (h.outcome ? OUTCOME_LABEL[h.outcome] : '')).join(' / ')}
                </span>
                <span className="text-[#C8BEAA]" aria-hidden="true">·</span>
                <span
                  className={`font-mono-num font-bold text-sm sm:text-base ${
                    roundNetProfit > 0
                      ? 'text-[#34D399]'
                      : roundNetProfit < 0
                      ? 'text-[#F87171]'
                      : 'text-[#FDE68A]'
                  }`}
                >
                  {roundNetProfit > 0
                    ? `+${formatChips(roundNetProfit)} ชิป`
                    : roundNetProfit < 0
                    ? `${formatChips(roundNetProfit)} ชิป`
                    : 'คืนทุน (Push)'}
                </span>
              </div>
            ) : (
              <span className="text-xs sm:text-sm text-[#E5DEC9]">
                {phase === 'dealer' ? 'เจ้ามือกำลังเปิดไพ่...' : 'เลือกจั่วไพ่ (Hit) หรืออยู่ (Stand)'}
              </span>
            )}
          </div>
        )}

        {/* Player Hand(s) */}
        {hands.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-10">
            {hands.map((hand, idx) => {
              const ev = evaluateBlackjackHand(hand.cards, hand.isSplitHand);
              const isCurrent = phase === 'playing' && idx === activeHandIdx;
              return (
                <div
                  key={idx}
                  className={`flex flex-col items-center gap-2 px-4 py-2 rounded-xl border transition-colors ${
                    isCurrent
                      ? 'border-[#D4AF37] bg-[#D4AF37]/10'
                      : 'border-transparent bg-transparent'
                  }`}
                >
                  <div className="flex items-center justify-center gap-2">
                    {hand.cards.map((card) => (
                      <PlayingCard
                        key={card.id}
                        card={card}
                        highlighted={hand.outcome === 'blackjack' || hand.outcome === 'win'}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs sm:text-sm font-semibold text-[#F5F0E6]">
                      {hands.length > 1 ? `มือที่ ${idx + 1}` : 'ผู้เล่น (PLAYER)'}
                    </span>
                    <span
                      className={`font-mono-num text-base sm:text-lg font-bold rounded-lg px-2.5 py-0.5 border ${
                        ev.isBust
                          ? 'bg-[#3B1217] border-[#F87171]/60 text-[#FCA5A5]'
                          : 'bg-[#0B1218] border-[#D4AF37]/40 text-[#E6C767]'
                      }`}
                      data-testid={`blackjack-player-score-${idx}`}
                    >
                      {ev.isSoft && ev.total < 21 ? `${ev.total - 10}/${ev.total}` : ev.total}
                    </span>
                    <span className="font-mono-num text-xs text-[#C8BEAA]">
                      เดิมพัน {formatChips(hand.bet)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Control Dock */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#D4AF37]/20">
        {phase === 'betting' ? (
          <>
            <ChipTray
              selectedChip={selectedChip}
              onSelect={setSelectedChip}
              bankroll={bankroll}
            />
            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={clearBet}
                disabled={totalStaged === 0}
                className="px-3.5 py-2.5 rounded-lg border border-[#D4AF37]/30 bg-[#121920] text-xs sm:text-sm font-medium text-[#E5DEC9] hover:bg-[#1B242E] disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer"
              >
                ล้างเดิมพัน
              </button>
              <button
                type="button"
                onClick={rebetAndDeal}
                disabled={lastBet === 0 || bankroll < lastBet || totalStaged > 0}
                className="px-3.5 py-2.5 rounded-lg border border-[#D4AF37]/30 bg-[#121920] text-xs sm:text-sm font-medium text-[#E5DEC9] hover:bg-[#1B242E] disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer"
              >
                แทงซ้ำ {lastBet > 0 ? formatChips(lastBet) : ''}
              </button>
              <button
                type="button"
                onClick={() => dealHand()}
                disabled={stagedBet < effectiveMinDeal}
                className="px-7 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-bold hover:bg-[#E2C258] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {stagedBet > 0 && stagedBet < effectiveMinDeal ? `ขั้นต่ำ ${formatChips(effectiveMinDeal)}` : 'แจกไพ่'}
              </button>
            </div>
          </>
        ) : phase === 'playing' ? (
          <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
            <button
              type="button"
              onClick={handleHit}
              className="px-6 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-bold hover:bg-[#E2C258] whitespace-nowrap shrink-0 cursor-pointer"
            >
              จั่วไพ่ (Hit)
            </button>
            <button
              type="button"
              onClick={handleStand}
              className="px-6 py-2.5 rounded-lg border border-[#D4AF37]/50 bg-[#141E28] text-sm font-semibold text-[#F5F0E6] hover:bg-[#1E2B38] whitespace-nowrap shrink-0 cursor-pointer"
            >
              อยู่ (Stand)
            </button>
            <button
              type="button"
              onClick={handleDouble}
              disabled={!canDouble}
              className="px-5 py-2.5 rounded-lg border border-[#D4AF37]/30 bg-[#121920] text-sm font-medium text-[#FDE68A] hover:bg-[#1B242E] disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer"
            >
              เบิ้ล 2 เท่า (Double)
            </button>
            <button
              type="button"
              onClick={handleSplit}
              disabled={!canSplit}
              className="px-5 py-2.5 rounded-lg border border-[#D4AF37]/30 bg-[#121920] text-sm font-medium text-[#E5DEC9] hover:bg-[#1B242E] disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer"
            >
              แยกไพ่ (Split {hands.length}/4)
            </button>
            <button
              type="button"
              onClick={handleSurrender}
              disabled={!canSurrender}
              className="px-4 py-2.5 rounded-lg border border-rose-500/35 bg-[#2A1215] text-sm font-medium text-rose-200 hover:bg-[#3A191D] disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer"
            >
              ยอมแพ้ 50%
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-end gap-2.5 w-full">
            {phase === 'result' && (
              <>
                <button
                  type="button"
                  onClick={startNewBetting}
                  className="px-5 py-2.5 rounded-lg border border-[#D4AF37]/30 bg-[#121920] text-sm font-medium text-[#E5DEC9] hover:bg-[#1B242E] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  เปลี่ยนเดิมพัน
                </button>
                <button
                  type="button"
                  onClick={rebetAndDeal}
                  disabled={lastBet === 0 || bankroll < lastBet}
                  className="px-7 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-bold hover:bg-[#E2C258] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  เล่นซ้ำ ({formatChips(lastBet)})
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
