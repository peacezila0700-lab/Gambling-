import { Card, isRedSuit, pokerRankValue, Rank } from './deck';

export interface BlackjackHandEval {
  total: number;
  isSoft: boolean;
  isBlackjack: boolean;
  isBust: boolean;
}

export type BlackjackOutcome = 'blackjack' | 'win' | 'lose' | 'push';

export interface SideBetOutcome {
  labelTh: string;
  multiplier: number; // Net win multiplier (e.g. 25 means 25:1 => returns 26x)
  payoutReturn: number;
}

export function blackjackCardPoints(rank: Rank): number {
  if (rank === 'A') return 11;
  if (rank === 'K' || rank === 'Q' || rank === 'J' || rank === '10') return 10;
  return Number(rank);
}

export function evaluateBlackjackHand(
  cards: readonly Card[],
  isSplitHand = false
): BlackjackHandEval {
  let total = 0;
  let acesAsEleven = 0;

  for (const card of cards) {
    if (card.faceDown) continue;
    const pts = blackjackCardPoints(card.rank);
    total += pts;
    if (card.rank === 'A') {
      acesAsEleven += 1;
    }
  }

  while (total > 21 && acesAsEleven > 0) {
    total -= 10;
    acesAsEleven -= 1;
  }

  const visibleCount = cards.filter((c) => !c.faceDown).length;
  const isBlackjack = !isSplitHand && visibleCount === 2 && total === 21;

  return {
    total,
    isSoft: acesAsEleven > 0 && total <= 21,
    isBlackjack,
    isBust: total > 21,
  };
}

export function canSplitBlackjackHand(
  cards: readonly Card[],
  bankroll: number,
  bet: number,
  alreadySplit: boolean
): boolean {
  if (alreadySplit || cards.length !== 2 || bankroll < bet) return false;
  return blackjackCardPoints(cards[0].rank) === blackjackCardPoints(cards[1].rank);
}

export function shouldDealerHit(dealerCards: readonly Card[]): boolean {
  const evalHand = evaluateBlackjackHand(dealerCards);
  return evalHand.total < 17;
}

/** Evolution Gaming Perfect Pairs: Mixed 6:1, Coloured 12:1, Perfect 25:1 */
export function evaluatePerfectPairs(playerCards: readonly Card[], sideBet: number): SideBetOutcome | null {
  if (sideBet <= 0 || playerCards.length < 2) return null;
  const [c1, c2] = playerCards;
  if (c1.rank !== c2.rank) return null;

  if (c1.suit === c2.suit) {
    return { labelTh: 'เพอร์เฟกต์แพร์ (25:1)', multiplier: 25, payoutReturn: sideBet * 26 };
  }
  if (isRedSuit(c1.suit) === isRedSuit(c2.suit)) {
    return { labelTh: 'คู่สีเดียวกัน (12:1)', multiplier: 12, payoutReturn: sideBet * 13 };
  }
  return { labelTh: 'คู่ต่างสี (6:1)', multiplier: 6, payoutReturn: sideBet * 7 };
}

/**
 * Evolution Gaming 21+3 Side Bet (player's first 2 cards + dealer upcard):
 * Suited Trips 100:1 | Straight Flush 40:1 | Three of a Kind 30:1 | Straight 10:1 | Flush 5:1
 */
export function evaluate21Plus3(
  playerCards: readonly Card[],
  dealerUpcard: Card | undefined,
  sideBet: number
): SideBetOutcome | null {
  if (sideBet <= 0 || playerCards.length < 2 || !dealerUpcard) return null;
  const trio = [playerCards[0], playerCards[1], dealerUpcard];

  const sameSuit = trio[0].suit === trio[1].suit && trio[1].suit === trio[2].suit;
  const sameRank = trio[0].rank === trio[1].rank && trio[1].rank === trio[2].rank;

  const vals = trio.map((c) => pokerRankValue(c.rank)).sort((a, b) => a - b);
  const isNormalStraight = vals[0] + 1 === vals[1] && vals[1] + 1 === vals[2];
  const isAceLowStraight = vals[0] === 2 && vals[1] === 3 && vals[2] === 14;
  const isStraight = isNormalStraight || isAceLowStraight;

  if (sameRank && sameSuit) {
    return { labelTh: 'ตองดอกเดียวกัน 21+3 (100:1)', multiplier: 100, payoutReturn: sideBet * 101 };
  }
  if (isStraight && sameSuit) {
    return { labelTh: 'สเตรทฟลัช 21+3 (40:1)', multiplier: 40, payoutReturn: sideBet * 41 };
  }
  if (sameRank) {
    return { labelTh: 'ตอง 21+3 (30:1)', multiplier: 30, payoutReturn: sideBet * 31 };
  }
  if (isStraight) {
    return { labelTh: 'สเตรท 21+3 (10:1)', multiplier: 10, payoutReturn: sideBet * 11 };
  }
  if (sameSuit) {
    return { labelTh: 'ฟลัช 21+3 (5:1)', multiplier: 5, payoutReturn: sideBet * 6 };
  }
  return null;
}

export function settleInsurance(insuranceBet: number, dealerHasBlackjack: boolean): number {
  if (insuranceBet <= 0) return 0;
  return dealerHasBlackjack ? insuranceBet * 3 : 0; // Pays 2:1 + original stake
}

export function settleBlackjackHand(
  playerCards: readonly Card[],
  dealerCards: readonly Card[],
  bet: number,
  isSplitHand = false
): { outcome: BlackjackOutcome; payoutReturn: number } {
  const playerEval = evaluateBlackjackHand(playerCards, isSplitHand);
  const dealerEval = evaluateBlackjackHand(dealerCards, false);

  if (playerEval.isBust) {
    return { outcome: 'lose', payoutReturn: 0 };
  }
  if (playerEval.isBlackjack && !dealerEval.isBlackjack) {
    return { outcome: 'blackjack', payoutReturn: Math.round(bet * 2.5) };
  }
  if (dealerEval.isBlackjack && !playerEval.isBlackjack) {
    return { outcome: 'lose', payoutReturn: 0 };
  }
  if (dealerEval.isBust) {
    return { outcome: 'win', payoutReturn: bet * 2 };
  }
  if (playerEval.total > dealerEval.total) {
    return { outcome: 'win', payoutReturn: bet * 2 };
  }
  if (playerEval.total < dealerEval.total) {
    return { outcome: 'lose', payoutReturn: 0 };
  }
  return { outcome: 'push', payoutReturn: bet };
}
