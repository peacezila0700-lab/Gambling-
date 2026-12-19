import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Card, createShoe } from '../../game/deck';
import {
  calculatePotOddsPercent,
  compareHandScores,
  computePokerBetPresets,
  decidePokerAiAction,
  evaluateBestPokerHand,
  EvaluatedPokerHand,
} from '../../game/poker';
import { formatChips } from '../../game/storage';
import { soundEngine } from '../../game/sound';
import { PlayingCard } from '../PlayingCard';
import { GameTableProps } from './BaccaratGame';

type PokerStage = 'idle' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';

const BLIND_LEVELS = [
  { sb: 50, bb: 100, label: '50 / 100' },
  { sb: 100, bb: 200, label: '100 / 200' },
  { sb: 250, bb: 500, label: '250 / 500' },
  { sb: 500, bb: 1000, label: '500 / 1,000' },
] as const;

const STAGE_LABEL_TH: Record<PokerStage, string> = {
  idle: 'พร้อมแจกไพ่',
  preflop: 'พรีฟล็อป (Pre-Flop)',
  flop: 'ฟล็อป (Flop)',
  turn: 'เทิร์น (Turn)',
  river: 'ริเวอร์ (River)',
  showdown: 'เปิดไพ่ตัดสิน (Showdown)',
};

export const PokerGame: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
}) => {
  const [blindIdx, setBlindIdx] = useState<number>(1); // 100 / 200 default
  const [playerIsButton, setPlayerIsButton] = useState<boolean>(true);
  const [stage, setStage] = useState<PokerStage>('idle');
  const [deck, setDeck] = useState<Card[]>([]);
  const [playerHole, setPlayerHole] = useState<Card[]>([]);
  const [aiHole, setAiHole] = useState<Card[]>([]);
  const [community, setCommunity] = useState<Card[]>([]);
  const [pot, setPot] = useState<number>(0);
  const [playerInvested, setPlayerInvested] = useState<number>(0);
  const [toCall, setToCall] = useState<number>(0);
  const [raiseSlider, setRaiseSlider] = useState<number>(400);
  const [turn, setTurn] = useState<'player' | 'ai' | 'done'>('done');
  const [statusMessage, setStatusMessage] = useState<string>(
    'เลือกระดับบลายด์ (SB/BB) แล้วกด แจกไพ่เริ่มตา เพื่อดวล Texas Hold’em แบบมืออาชีพ'
  );
  const [aiActionText, setAiActionText] = useState<string>('');
  const [winnerSummary, setWinnerSummary] = useState<{
    title: string;
    detail: string;
    netProfit: number;
    winningCardIds: string[];
  } | null>(null);

  const [aiStack, setAiStack] = useState<number>(10000);
  const aiTimerRef = useRef<number | null>(null);
  const bankrollRef = useRef<number>(bankroll);
  bankrollRef.current = bankroll;
  const blind = BLIND_LEVELS[blindIdx];

  useEffect(() => {
    onActiveBetChange(stage === 'idle' || stage === 'showdown' ? 0 : playerInvested);
  }, [stage, playerInvested, onActiveBetChange]);

  useEffect(() => {
    return () => {
      if (aiTimerRef.current !== null) window.clearTimeout(aiTimerRef.current);
    };
  }, []);

  const livePlayerHand: EvaluatedPokerHand | null = useMemo(() => {
    if (playerHole.length === 2 && community.length >= 3) {
      return evaluateBestPokerHand([...playerHole, ...community]);
    }
    return null;
  }, [playerHole, community]);

  const maxAdditionalRaise = Math.max(0, bankroll - toCall);
  const minRaiseStep = blind.bb;

  const betPresets = useMemo(
    () =>
      computePokerBetPresets({
        isPreFlop: stage === 'preflop',
        pot,
        bigBlind: blind.bb,
        minRaise: minRaiseStep,
        maxRaise: maxAdditionalRaise,
      }),
    [stage, pot, blind.bb, minRaiseStep, maxAdditionalRaise]
  );

  // Keep raiseSlider clamped within valid range
  useEffect(() => {
    if (maxAdditionalRaise >= minRaiseStep) {
      setRaiseSlider((prev) =>
        Math.min(maxAdditionalRaise, Math.max(minRaiseStep, prev))
      );
    }
  }, [maxAdditionalRaise, minRaiseStep]);

  const finishShowdown = (
    finalCommunity: Card[],
    finalPot: number,
    invested: number,
    pHole: Card[],
    dHole: Card[]
  ) => {
    const revealedAi = dHole.map((c) => ({ ...c, faceDown: false }));
    setAiHole(revealedAi);
    setCommunity(finalCommunity);
    setStage('showdown');
    setTurn('done');

    const pEval = evaluateBestPokerHand([...pHole, ...finalCommunity]);
    const aiEval = evaluateBestPokerHand([...revealedAi, ...finalCommunity]);
    const cmp = compareHandScores(pEval.score, aiEval.score);

    if (cmp > 0) {
      onAdjustBankroll(finalPot);
      const net = finalPot - invested;
      onRecordRound(net);
      soundEngine.playWin(net >= 1000);
      setWinnerSummary({
        title: `คุณชนะ! รับกองกลาง ${formatChips(finalPot)} ชิป`,
        detail: `คุณ: ${pEval.nameTh} ชนะ ดีลเลอร์: ${aiEval.nameTh}`,
        netProfit: net,
        winningCardIds: pEval.bestCardIds,
      });
      setStatusMessage(`คุณชนะด้วย ${pEval.nameTh}`);
    } else if (cmp < 0) {
      const net = -invested;
      onRecordRound(net);
      soundEngine.playLose();
      setWinnerSummary({
        title: 'ดีลเลอร์ AI ชนะตานี้',
        detail: `ดีลเลอร์: ${aiEval.nameTh} ชนะ คุณ: ${pEval.nameTh}`,
        netProfit: net,
        winningCardIds: aiEval.bestCardIds,
      });
      setStatusMessage(`ดีลเลอร์ชนะด้วย ${aiEval.nameTh}`);
    } else {
      const half = Math.floor(finalPot / 2);
      onAdjustBankroll(half);
      const net = half - invested;
      onRecordRound(net);
      setWinnerSummary({
        title: `เสมอกัน! แบ่งกองกลางคนละ ${formatChips(half)} ชิป`,
        detail: `ทั้งคู่ได้ ${pEval.nameTh}`,
        netProfit: net,
        winningCardIds: pEval.bestCardIds,
      });
      setStatusMessage('เสมอกัน แบ่งชิปกองกลาง');
    }
  };

  const advanceStreet = (
    currentStage: PokerStage,
    currentDeck: Card[],
    currentCommunity: Card[],
    currentPot: number,
    invested: number,
    pHole: Card[],
    dHole: Card[],
    pIsBtn: boolean,
    aiRemStack: number
  ) => {
    soundEngine.playCard();
    let nextStage: PokerStage = currentStage;
    let nextDeck = currentDeck;
    let nextComm = currentCommunity;
    let stageBanner = '';

    if (currentStage === 'preflop') {
      nextComm = [...currentCommunity, currentDeck[0], currentDeck[1], currentDeck[2]];
      nextDeck = currentDeck.slice(3);
      nextStage = 'flop';
      stageBanner = 'เปิดไพ่กองกลาง 3 ใบ (Flop)';
    } else if (currentStage === 'flop') {
      nextComm = [...currentCommunity, currentDeck[0]];
      nextDeck = currentDeck.slice(1);
      nextStage = 'turn';
      stageBanner = 'เปิดไพ่ใบที่ 4 (Turn)';
    } else if (currentStage === 'turn') {
      nextComm = [...currentCommunity, currentDeck[0]];
      nextDeck = currentDeck.slice(1);
      nextStage = 'river';
      stageBanner = 'เปิดไพ่ใบสุดท้าย (River)';
    } else if (currentStage === 'river') {
      finishShowdown(currentCommunity, currentPot, invested, pHole, dHole);
      return;
    }

    setDeck(nextDeck);
    setCommunity(nextComm);
    setStage(nextStage);
    setToCall(0);

    // Authentic Heads-Up post-flop order: Big Blind acts first
    if (!pIsBtn) {
      setTurn('player');
      setStatusMessage(`${stageBanner} — คุณเป็น Big Blind เปิดแอ็กชันก่อน`);
    } else {
      triggerAiTurn(
        'postflop_open',
        0,
        currentPot,
        invested,
        nextStage,
        nextDeck,
        nextComm,
        pHole,
        dHole,
        pIsBtn,
        aiRemStack
      );
    }
  };

  const triggerAiTurn = (
    playerAction: 'check' | 'call' | 'raise' | 'postflop_open',
    raiseAmt: number,
    nextPot: number,
    nextInvested: number,
    curStage: PokerStage,
    curDeck: Card[],
    curCommunity: Card[],
    pHole: Card[],
    dHole: Card[],
    pIsBtn: boolean,
    curAiStack: number
  ) => {
    setTurn('ai');
    setStatusMessage('ดีลเลอร์ AI กำลังตัดสินใจ...');

    aiTimerRef.current = window.setTimeout(() => {
      const aiFacing = playerAction === 'raise' ? raiseAmt : 0;
      const decision = decidePokerAiAction({
        aiHole: dHole.map((c) => ({ ...c, faceDown: false })),
        community: curCommunity,
        toCall: aiFacing,
        pot: nextPot,
        minRaise: blind.bb,
        maxRaise: Math.max(blind.bb, Math.min(bankrollRef.current, curAiStack, blind.bb * 3)),
      });

      if (decision.type === 'fold' && aiFacing > 0) {
        setAiActionText('หมอบ (Fold)');
        setStage('showdown');
        setTurn('done');
        onAdjustBankroll(nextPot);
        const net = nextPot - nextInvested;
        onRecordRound(net);
        soundEngine.playWin(net >= 1000);
        setWinnerSummary({
          title: `ดีลเลอร์หมอบ! คุณรับกองกลาง ${formatChips(nextPot)} ชิป`,
          detail: 'ดีลเลอร์ยอมแพ้ในรอบเดิมพันนี้',
          netProfit: net,
          winningCardIds: [],
        });
        setStatusMessage('ดีลเลอร์หมอบ คุณชนะทันที!');
        return;
      }

      if (decision.type === 'call' && aiFacing > 0) {
        const aiPut = Math.min(aiFacing, curAiStack);
        const uncalled = Math.max(0, aiFacing - aiPut);
        let adjustedInvested = nextInvested;
        let updatedPot = nextPot + aiPut;
        if (uncalled > 0) {
          onAdjustBankroll(uncalled);
          updatedPot -= uncalled;
          adjustedInvested -= uncalled;
          setPlayerInvested(adjustedInvested);
        }
        const nextAiStack = curAiStack - aiPut;
        setAiStack(nextAiStack);
        setPot(updatedPot);
        setAiActionText(`ตาม ${formatChips(aiPut)}`);
        soundEngine.playChip();
        advanceStreet(curStage, curDeck, curCommunity, updatedPot, adjustedInvested, pHole, dHole, pIsBtn, nextAiStack);
        return;
      }

      if (
        decision.type === 'raise' &&
        bankrollRef.current >= decision.amount &&
        curAiStack >= aiFacing + decision.amount &&
        playerAction !== 'call'
      ) {
        const aiPut = aiFacing + decision.amount;
        const updatedPot = nextPot + aiPut;
        const nextAiStack = curAiStack - aiPut;
        setAiStack(nextAiStack);
        setPot(updatedPot);
        setToCall(decision.amount);
        setAiActionText(playerAction === 'postflop_open' ? `เดิมพัน ${formatChips(decision.amount)}` : `เกเพิ่ม ${formatChips(decision.amount)}`);
        soundEngine.playChip();
        setTurn('player');
        setStatusMessage(
          `ดีลเลอร์เดิมพัน ${formatChips(decision.amount)} ชิป — เลือกตาม (Call) หรือหมอบ (Fold)`
        );
        return;
      }

      const aiCall = Math.min(aiFacing, curAiStack);
      const updatedPot = nextPot + aiCall;
      const nextAiStack = curAiStack - aiCall;
      setAiStack(nextAiStack);
      setPot(updatedPot);
      setAiActionText(aiCall > 0 ? `ตาม ${formatChips(aiCall)}` : 'ผ่าน (Check)');

      // If AI (BB) opened post-flop with Check, Player (Button) now gets to Check or Bet
      if (playerAction === 'postflop_open') {
        setToCall(0);
        setTurn('player');
        setStatusMessage('ดีลเลอร์ผ่าน (Check) — ตาของคุณ');
        return;
      }

      advanceStreet(curStage, curDeck, curCommunity, updatedPot, nextInvested, pHole, dHole, pIsBtn, nextAiStack);
    }, 520);
  };

  const startHand = () => {
    if (bankroll < blind.bb) return;
    if (aiTimerRef.current !== null) window.clearTimeout(aiTimerRef.current);

    const nextPlayerIsBtn = stage === 'idle' ? playerIsButton : !playerIsButton;
    setPlayerIsButton(nextPlayerIsBtn);

    const freshDeck = createShoe(1);
    const pHole = [freshDeck[0], freshDeck[1]];
    const dHole = [
      { ...freshDeck[2], faceDown: true },
      { ...freshDeck[3], faceDown: true },
    ];
    const remaining = freshDeck.slice(4);

    // Authentic Heads-Up blinds: Dealer posts SB, Opponent posts BB
    const playerBlind = nextPlayerIsBtn ? blind.sb : blind.bb;
    const aiBlind = nextPlayerIsBtn ? blind.bb : blind.sb;
    const startingAiStack = Math.max(blind.bb * 40, Math.min(bankroll + playerBlind, blind.bb * 80));
    const aiRemAfterBlind = Math.max(0, startingAiStack - aiBlind);
    const initialPot = blind.sb + blind.bb;
    const playerGap = nextPlayerIsBtn ? blind.bb - blind.sb : 0;

    soundEngine.playCard();
    onAdjustBankroll(-playerBlind);
    setDeck(remaining);
    setPlayerHole(pHole);
    setAiHole(dHole);
    setCommunity([]);
    setPot(initialPot);
    setPlayerInvested(playerBlind);
    setAiStack(aiRemAfterBlind);
    setStage('preflop');
    setWinnerSummary(null);
    setRaiseSlider(Math.min(Math.max(blind.bb, bankroll - playerBlind), blind.bb * 2));

    if (nextPlayerIsBtn) {
      // Player is Dealer (SB) -> acts first pre-flop facing half-blind call
      setToCall(playerGap);
      setAiActionText(`ลง Big Blind ${formatChips(blind.bb)}`);
      setTurn('player');
      setStatusMessage(`คุณอยู่ปุ่ม Dealer (SB) — เลือกตาม ${formatChips(playerGap)}, เกเพิ่ม หรือหมอบ`);
    } else {
      // AI is Dealer (SB) -> completes SB or raises pre-flop first
      setToCall(0);
      setAiActionText(`ลง Small Blind ${formatChips(blind.sb)}`);
      setTurn('ai');
      setStatusMessage('ดีลเลอร์ AI (SB) กำลังเปิดแอ็กชันพรีฟล็อป...');
      aiTimerRef.current = window.setTimeout(() => {
        const decision = decidePokerAiAction({
          aiHole: dHole.map((c) => ({ ...c, faceDown: false })),
          community: [],
          toCall: blind.bb - blind.sb,
          pot: initialPot,
          minRaise: blind.bb,
          maxRaise: Math.max(blind.bb, Math.min(bankrollRef.current, aiRemAfterBlind, blind.bb * 3)),
        });
        const aiComplete = blind.bb - blind.sb;
        if (decision.type === 'raise' && bankrollRef.current >= decision.amount && aiRemAfterBlind >= aiComplete + decision.amount) {
          const added = aiComplete + decision.amount;
          setAiStack(aiRemAfterBlind - added);
          setPot(initialPot + added);
          setToCall(decision.amount);
          setAiActionText(`เกเพิ่ม ${formatChips(decision.amount)}`);
          soundEngine.playChip();
          setTurn('player');
          setStatusMessage(`ดีลเลอร์เกเพิ่ม ${formatChips(decision.amount)} ชิป — ตาของคุณ`);
        } else {
          setAiStack(aiRemAfterBlind - aiComplete);
          setPot(initialPot + aiComplete);
          setToCall(0);
          setAiActionText(`ตาม Blind (+${formatChips(aiComplete)})`);
          soundEngine.playChip();
          setTurn('player');
          setStatusMessage('ดีลเลอร์ตาม Blind — คุณสามารถผ่าน (Check) หรือเกเพิ่ม (Raise)');
        }
      }, 520);
    }
  };

  const handleFold = () => {
    if (turn !== 'player' || stage === 'idle' || stage === 'showdown') return;
    soundEngine.playLose();
    setStage('showdown');
    setTurn('done');
    setAiHole((prev) => prev.map((c) => ({ ...c, faceDown: false })));
    onRecordRound(-playerInvested);
    setWinnerSummary({
      title: 'คุณหมอบ — ดีลเลอร์รับกองกลาง',
      detail: `เสียเดิมพันรอบนี้ ${formatChips(playerInvested)} ชิป`,
      netProfit: -playerInvested,
      winningCardIds: [],
    });
    setStatusMessage('คุณเลือกหมอบ สามารถเริ่มตาใหม่ได้ทันที');
  };

  const handleCheckOrCall = () => {
    if (turn !== 'player') return;
    if (toCall > 0) {
      const paid = Math.min(toCall, bankroll);
      soundEngine.playChip();
      onAdjustBankroll(-paid);
      const nextPot = pot + paid;
      const nextInvested = playerInvested + paid;
      setPot(nextPot);
      setPlayerInvested(nextInvested);
      setToCall(0);
      // If pre-flop SB limp (playerIsButton and playerInvested was SB), give AI BB option to check/raise
      if (stage === 'preflop' && playerIsButton && playerInvested === blind.sb) {
        triggerAiTurn('check', 0, nextPot, nextInvested, stage, deck, community, playerHole, aiHole, playerIsButton, aiStack);
      } else {
        advanceStreet(stage, deck, community, nextPot, nextInvested, playerHole, aiHole, playerIsButton, aiStack);
      }
    } else if (!playerIsButton) {
      // Player is BB post-flop and checks first -> AI (Button) now acts
      triggerAiTurn('check', 0, pot, playerInvested, stage, deck, community, playerHole, aiHole, playerIsButton, aiStack);
    } else if (stage === 'preflop') {
      // Player is BB pre-flop and checks option -> advance to Flop
      advanceStreet(stage, deck, community, pot, playerInvested, playerHole, aiHole, playerIsButton, aiStack);
    } else {
      // Player is Button post-flop checking back after AI checked -> advance street
      advanceStreet(stage, deck, community, pot, playerInvested, playerHole, aiHole, playerIsButton, aiStack);
    }
  };

  const handleRaise = (amount: number) => {
    if (turn !== 'player') return;
    const totalNeeded = toCall + amount;
    if (bankroll < totalNeeded || amount <= 0) return;
    soundEngine.playChip();
    onAdjustBankroll(-totalNeeded);
    const nextPot = pot + totalNeeded;
    const nextInvested = playerInvested + totalNeeded;
    setPot(nextPot);
    setPlayerInvested(nextInvested);
    setToCall(0);
    triggerAiTurn('raise', amount, nextPot, nextInvested, stage, deck, community, playerHole, aiHole, playerIsButton, aiStack);
  };

  const handleAllIn = () => {
    if (turn !== 'player' || bankroll <= 0) return;
    const allInAmt = bankroll;
    soundEngine.playChip();
    onAdjustBankroll(-allInAmt);
    const aiFacing = Math.max(0, allInAmt - toCall);
    const effectiveAiCall = Math.min(aiStack, aiFacing);
    const decision =
      aiFacing > 0
        ? decidePokerAiAction({
            aiHole: aiHole.map((c) => ({ ...c, faceDown: false })),
            community,
            toCall: effectiveAiCall,
            pot: pot + toCall + effectiveAiCall,
            minRaise: blind.bb,
            maxRaise: blind.bb,
          })
        : { type: 'call' as const, amount: 0 };

    if (aiFacing > 0 && decision.type === 'fold') {
      // Return player's uncalled all-in raise; player wins current pot + toCall
      onAdjustBankroll(allInAmt - toCall);
      const settledPot = pot + toCall;
      const settledInvested = playerInvested + toCall;
      setPot(settledPot);
      setPlayerInvested(settledInvested);
      setToCall(0);
      setAiActionText('หมอบต่อ All-In (Fold)');
      setStage('showdown');
      setTurn('done');
      onAdjustBankroll(settledPot);
      const net = settledPot - settledInvested;
      onRecordRound(net);
      soundEngine.playWin(net >= 1000);
      setWinnerSummary({
        title: `ดีลเลอร์หมอบ! คุณรับกองกลาง ${formatChips(settledPot)} ชิป`,
        detail: 'คืนชิปส่วนเกินที่ไม่ได้ถูกเกตามให้เรียบร้อย',
        netProfit: net,
        winningCardIds: [],
      });
      setStatusMessage('ดีลเลอร์หมอบต่อ All-In ของคุณ');
      return;
    }

    const aiPut = aiFacing > 0 ? effectiveAiCall : 0;
    const uncalledExcess = Math.max(0, allInAmt - (toCall + aiPut));
    if (uncalledExcess > 0) {
      onAdjustBankroll(uncalledExcess);
    }
    const matchedPut = allInAmt - uncalledExcess;
    const finalPot = pot + matchedPut + aiPut;
    const nextInvested = playerInvested + matchedPut;
    setAiStack((s) => Math.max(0, s - aiPut));
    setPot(finalPot);
    setPlayerInvested(nextInvested);
    setToCall(0);
    setAiActionText(aiPut > 0 ? `ตาม All-In (${formatChips(aiPut)})!` : 'รับ All-In!');

    const need = 5 - community.length;
    const finalComm = [...community, ...deck.slice(0, need)];
    finishShowdown(finalComm, finalPot, nextInvested, playerHole, aiHole);
  };

  const potOddsPct = calculatePotOddsPercent(toCall, pot);

  return (
    <div className="flex flex-col h-full justify-between gap-2.5 sm:gap-3 max-w-5xl mx-auto w-full px-3 sm:px-6 py-3">
      {/* Top Info */}
      <div className="flex items-center justify-between gap-4 border-b border-[#D4AF37]/15 pb-2">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-base sm:text-lg font-bold text-[#E6C767]">
            TEXAS HOLD&apos;EM
          </h2>
          <span className="text-xs text-[#C8BEAA]">
            {STAGE_LABEL_TH[stage]} · Blinds {blind.label}
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs text-[#C8BEAA]">
          <span>กองกลาง (POT)</span>
          <span
            className="font-mono-num text-base sm:text-lg font-bold text-[#E6C767]"
            data-testid="poker-pot"
          >
            {formatChips(pot)}
          </span>
        </div>
      </div>

      {/* Main Oval Table Flow */}
      <div className="my-auto flex flex-col items-center gap-3.5 sm:gap-4">
        {/* AI Dealer Zone */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-2 text-xs sm:text-sm">
            {!playerIsButton && (
              <span
                className="w-5 h-5 rounded-full bg-[#FAF7F0] text-[#0B0F13] font-mono-num text-[11px] font-extrabold flex items-center justify-center border border-[#D4AF37]"
                title="ปุ่ม Dealer (Small Blind)"
              >
                D
              </span>
            )}
            <span className="font-semibold text-[#E5DEC9]">
              ดีลเลอร์ AI ({!playerIsButton ? 'SB' : 'BB'})
            </span>
            {aiActionText && (
              <>
                <span className="text-[#C8BEAA]" aria-hidden="true">·</span>
                <span className="text-[#FDE68A] font-medium">{aiActionText}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2.5 min-h-[106px] sm:min-h-[118px]">
            {aiHole.length === 0 ? (
              <>
                <div className="w-[74px] h-[106px] sm:w-[82px] sm:h-[118px] rounded-lg border border-dashed border-[#D4AF37]/25 bg-[#061F15]/40" />
                <div className="w-[74px] h-[106px] sm:w-[82px] sm:h-[118px] rounded-lg border border-dashed border-[#D4AF37]/25 bg-[#061F15]/40" />
              </>
            ) : (
              aiHole.map((card) => (
                <PlayingCard
                  key={card.id}
                  card={card}
                  highlighted={winnerSummary?.winningCardIds.includes(card.id)}
                />
              ))
            )}
          </div>
        </div>

        {/* Community Cards Row */}
        <div className="flex flex-col items-center gap-2 px-4 sm:px-8 py-3.5 rounded-2xl border border-[#D4AF37]/25 bg-[#062216]/55">
          <div className="flex items-center gap-2 text-xs text-[#C8BEAA]">
            <span>ไพ่กองกลาง</span>
            <span aria-hidden="true">·</span>
            <span>กองกลาง</span>
            <span className="font-mono-num font-bold text-[#E6C767]">
              {formatChips(pot)} ชิป
            </span>
            {toCall > 0 && turn === 'player' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num text-[#93C5FD]">
                  Pot Odds {potOddsPct}%
                </span>
              </>
            )}
          </div>
          <div className="flex items-center justify-center gap-1.5 sm:gap-2.5">
            {[0, 1, 2, 3, 4].map((slot) => {
              const card = community[slot];
              return card ? (
                <PlayingCard
                  key={card.id}
                  card={card}
                  highlighted={winnerSummary?.winningCardIds.includes(card.id)}
                />
              ) : (
                <div
                  key={slot}
                  className="w-[56px] h-[82px] sm:w-[82px] sm:h-[118px] rounded-lg border border-dashed border-[#D4AF37]/25 bg-[#061F15]/35"
                />
              );
            })}
          </div>

          <div className="min-h-[30px] flex items-center justify-center mt-0.5">
            {winnerSummary ? (
              <div
                className="flex flex-wrap items-center justify-center gap-2 bg-[#0E141A] border border-[#D4AF37]/50 rounded-lg px-4 py-1.5 text-center"
                data-testid="poker-result-banner"
              >
                <span
                  className={`font-bold text-sm ${
                    winnerSummary.netProfit > 0
                      ? 'text-[#34D399]'
                      : winnerSummary.netProfit < 0
                      ? 'text-[#F87171]'
                      : 'text-[#FDE68A]'
                  }`}
                >
                  {winnerSummary.title}
                </span>
                <span className="text-[#C8BEAA]" aria-hidden="true">·</span>
                <span className="text-xs text-[#E5DEC9]">{winnerSummary.detail}</span>
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-[#E5DEC9] text-center">{statusMessage}</p>
            )}
          </div>
        </div>

        {/* Player Zone */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-2.5 min-h-[106px] sm:min-h-[118px]">
            {playerHole.length === 0 ? (
              <>
                <div className="w-[74px] h-[106px] sm:w-[82px] sm:h-[118px] rounded-lg border border-dashed border-[#D4AF37]/25 bg-[#061F15]/40" />
                <div className="w-[74px] h-[106px] sm:w-[82px] sm:h-[118px] rounded-lg border border-dashed border-[#D4AF37]/25 bg-[#061F15]/40" />
              </>
            ) : (
              playerHole.map((card) => (
                <PlayingCard
                  key={card.id}
                  card={card}
                  highlighted={winnerSummary?.winningCardIds.includes(card.id)}
                />
              ))
            )}
          </div>
          <div className="flex items-center gap-2 text-xs sm:text-sm">
            {playerIsButton && (
              <span
                className="w-5 h-5 rounded-full bg-[#FAF7F0] text-[#0B0F13] font-mono-num text-[11px] font-extrabold flex items-center justify-center border border-[#D4AF37]"
                title="ปุ่ม Dealer (Small Blind)"
              >
                D
              </span>
            )}
            <span className="font-semibold text-[#F5F0E6]">
              ไพ่ของคุณ ({playerIsButton ? 'SB' : 'BB'})
            </span>
            {livePlayerHand && (
              <>
                <span className="text-[#C8BEAA]" aria-hidden="true">·</span>
                <span className="text-[#E6C767] font-semibold">{livePlayerHand.nameTh}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Action Dock with GGPoker/PokerStars Bet Sizing Presets + Slider */}
      <div className="flex flex-col gap-2 pt-2 border-t border-[#D4AF37]/20">
        {stage === 'idle' || stage === 'showdown' ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-[#C8BEAA] mr-1">บลายด์ (SB/BB)</span>
              {BLIND_LEVELS.map((lvl, idx) => (
                <button
                  key={lvl.label}
                  type="button"
                  onClick={() => setBlindIdx(idx)}
                  disabled={bankroll < lvl.bb}
                  className={`px-3 py-2 rounded-lg font-mono-num text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    blindIdx === idx
                      ? 'bg-[#D4AF37] text-[#0B0F13]'
                      : 'bg-[#121920] border border-[#D4AF37]/25 text-[#E5DEC9] hover:bg-[#1B242E]'
                  } disabled:opacity-35`}
                >
                  {lvl.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={startHand}
              disabled={bankroll < blind.bb}
              className="px-7 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-bold hover:bg-[#E2C258] disabled:opacity-40 whitespace-nowrap shrink-0 ml-auto cursor-pointer"
            >
              แจกไพ่เริ่มตา
            </button>
          </div>
        ) : (
          <>
            {/* Quick Bet Presets + Raise Slider */}
            {turn === 'player' && maxAdditionalRaise >= minRaiseStep && (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0D141B]/85 border border-[#D4AF37]/20 rounded-lg px-3 py-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[#C8BEAA] mr-1">คีย์ลัดเกเพิ่ม</span>
                  {betPresets.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setRaiseSlider(preset.amount)}
                      className={`px-2.5 py-1 rounded text-[11px] font-mono-num font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                        raiseSlider === preset.amount
                          ? 'bg-[#D4AF37] text-[#0B0F13] border-[#D4AF37]'
                          : 'bg-[#151E28] text-[#E5DEC9] border-[#D4AF37]/25 hover:bg-[#1E2B38]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 ml-auto">
                  <input
                    type="range"
                    aria-label="ปรับจำนวนชิปที่จะเกเพิ่ม"
                    min={minRaiseStep}
                    max={maxAdditionalRaise}
                    step={50}
                    value={raiseSlider}
                    onChange={(e) => setRaiseSlider(Number(e.target.value))}
                    className="w-28 sm:w-36 accent-[#D4AF37] cursor-pointer"
                  />
                  <span className="font-mono-num text-xs font-bold text-[#FDE68A] min-w-[60px] text-right">
                    {formatChips(raiseSlider)}
                  </span>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between w-full gap-2">
              <span className="text-xs text-[#C8BEAA]">
                ลงไปแล้ว{' '}
                <strong className="font-mono-num text-[#F5F0E6]">
                  {formatChips(playerInvested)}
                </strong>{' '}
                ชิป
              </span>
              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={handleFold}
                  disabled={turn !== 'player'}
                  className="px-4 py-2.5 rounded-lg border border-[#F87171]/40 bg-[#2A1215] text-xs sm:text-sm font-semibold text-[#FCA5A5] hover:bg-[#3A191D] disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  หมอบ (Fold)
                </button>
                <button
                  type="button"
                  onClick={handleCheckOrCall}
                  disabled={turn !== 'player'}
                  className="px-5 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-xs sm:text-sm font-bold hover:bg-[#E2C258] disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {toCall > 0
                    ? `ตาม ${formatChips(Math.min(toCall, bankroll))} (Call)`
                    : 'ผ่าน (Check)'}
                </button>
                <button
                  type="button"
                  onClick={() => handleRaise(raiseSlider)}
                  disabled={
                    turn !== 'player' ||
                    maxAdditionalRaise < minRaiseStep ||
                    bankroll < toCall + raiseSlider
                  }
                  className="px-4 py-2.5 rounded-lg border border-[#D4AF37]/50 bg-[#18222C] text-xs sm:text-sm font-semibold text-[#FDE68A] hover:bg-[#22303D] disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  เกเพิ่ม +{formatChips(Math.min(maxAdditionalRaise, raiseSlider))}
                </button>
                <button
                  type="button"
                  onClick={handleAllIn}
                  disabled={turn !== 'player' || bankroll <= 0}
                  className="px-4 py-2.5 rounded-lg border border-[#F59E0B]/50 bg-[#3B1F0B] text-xs sm:text-sm font-semibold text-[#FDE68A] hover:bg-[#4F2A0F] disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  All-In
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
