import { Card, pokerRankValue } from './deck';
import { secureRandom } from './rng';

export enum PokerHandCategory {
  HighCard = 0,
  OnePair = 1,
  TwoPair = 2,
  ThreeOfAKind = 3,
  Straight = 4,
  Flush = 5,
  FullHouse = 6,
  FourOfAKind = 7,
  StraightFlush = 8,
  RoyalFlush = 9,
}

export const HAND_CATEGORY_THAI: Record<PokerHandCategory, string> = {
  [PokerHandCategory.HighCard]: 'ไพ่สูง (High Card)',
  [PokerHandCategory.OnePair]: 'หนึ่งคู่ (One Pair)',
  [PokerHandCategory.TwoPair]: 'สองคู่ (Two Pair)',
  [PokerHandCategory.ThreeOfAKind]: 'ตอง (Three of a Kind)',
  [PokerHandCategory.Straight]: 'สเตรท (Straight)',
  [PokerHandCategory.Flush]: 'ฟลัช (Flush)',
  [PokerHandCategory.FullHouse]: 'ฟูลเฮาส์ (Full House)',
  [PokerHandCategory.FourOfAKind]: 'โฟร์การ์ด (Four of a Kind)',
  [PokerHandCategory.StraightFlush]: 'สเตรทฟลัช (Straight Flush)',
  [PokerHandCategory.RoyalFlush]: 'รอยัลฟลัช (Royal Flush)',
};

export interface EvaluatedPokerHand {
  category: PokerHandCategory;
  nameTh: string;
  /** Lexicographical tiebreaker score array starting with category */
  score: number[];
  bestCardIds: string[];
}

export function compareHandScores(a: readonly number[], b: readonly number[]): -1 | 0 | 1 {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function evaluateFiveCardHand(cards: readonly Card[]): EvaluatedPokerHand {
  if (cards.length !== 5) {
    throw new Error('evaluateFiveCardHand requires exactly 5 cards');
  }

  const values = cards.map((c) => pokerRankValue(c.rank)).sort((a, b) => b - a);
  const isFlush = cards.every((c) => c.suit === cards[0].suit);

  // Check straight (including wheel A-2-3-4-5)
  const uniqueDesc = Array.from(new Set(values));
  let isStraight = false;
  let straightHigh = 0;
  if (uniqueDesc.length === 5) {
    if (uniqueDesc[0] - uniqueDesc[4] === 4) {
      isStraight = true;
      straightHigh = uniqueDesc[0];
    } else if (
      uniqueDesc[0] === 14 &&
      uniqueDesc[1] === 5 &&
      uniqueDesc[2] === 4 &&
      uniqueDesc[3] === 3 &&
      uniqueDesc[4] === 2
    ) {
      isStraight = true;
      straightHigh = 5;
    }
  }

  // Count rank multiplicities
  const counts = new Map<number, number>();
  for (const v of values) {
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }

  const groups = Array.from(counts.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return b[0] - a[0];
  });

  let category = PokerHandCategory.HighCard;
  let score: number[] = [];

  if (isFlush && isStraight) {
    category =
      straightHigh === 14 ? PokerHandCategory.RoyalFlush : PokerHandCategory.StraightFlush;
    score = [category, straightHigh];
  } else if (groups[0][1] === 4) {
    category = PokerHandCategory.FourOfAKind;
    score = [category, groups[0][0], groups[1][0]];
  } else if (groups[0][1] === 3 && groups[1][1] === 2) {
    category = PokerHandCategory.FullHouse;
    score = [category, groups[0][0], groups[1][0]];
  } else if (isFlush) {
    category = PokerHandCategory.Flush;
    score = [category, ...values];
  } else if (isStraight) {
    category = PokerHandCategory.Straight;
    score = [category, straightHigh];
  } else if (groups[0][1] === 3) {
    category = PokerHandCategory.ThreeOfAKind;
    score = [category, groups[0][0], groups[1][0], groups[2][0]];
  } else if (groups[0][1] === 2 && groups[1][1] === 2) {
    category = PokerHandCategory.TwoPair;
    score = [category, groups[0][0], groups[1][0], groups[2][0]];
  } else if (groups[0][1] === 2) {
    category = PokerHandCategory.OnePair;
    score = [category, groups[0][0], groups[1][0], groups[2][0], groups[3][0]];
  } else {
    category = PokerHandCategory.HighCard;
    score = [category, ...values];
  }

  return {
    category,
    nameTh: HAND_CATEGORY_THAI[category],
    score,
    bestCardIds: cards.map((c) => c.id),
  };
}

export function evaluateBestPokerHand(cards: readonly Card[]): EvaluatedPokerHand {
  if (cards.length < 5) {
    throw new Error('evaluateBestPokerHand requires at least 5 cards');
  }
  let best: EvaluatedPokerHand | null = null;
  const n = cards.length;
  for (let a = 0; a < n - 4; a++) {
    for (let b = a + 1; b < n - 3; b++) {
      for (let c = b + 1; c < n - 2; c++) {
        for (let d = c + 1; d < n - 1; d++) {
          for (let e = d + 1; e < n; e++) {
            const eval5 = evaluateFiveCardHand([
              cards[a],
              cards[b],
              cards[c],
              cards[d],
              cards[e],
            ]);
            if (!best || compareHandScores(eval5.score, best.score) > 0) {
              best = eval5;
            }
          }
        }
      }
    }
  }
  return best!;
}

export type PokerAiDecision =
  | { type: 'fold' }
  | { type: 'check' }
  | { type: 'call' }
  | { type: 'raise'; amount: number };

export function decidePokerAiAction(params: {
  aiHole: readonly Card[];
  community: readonly Card[];
  toCall: number;
  pot: number;
  minRaise: number;
  maxRaise: number;
  rng?: () => number;
}): PokerAiDecision {
  const { aiHole, community, toCall, pot, minRaise, maxRaise, rng = secureRandom } = params;
  const roll = rng();

  // Compute heuristic hand strength 0..1
  let strength = 0.35;
  if (community.length < 3) {
    const v1 = pokerRankValue(aiHole[0].rank);
    const v2 = pokerRankValue(aiHole[1].rank);
    const paired = v1 === v2;
    const suited = aiHole[0].suit === aiHole[1].suit;
    const high = Math.max(v1, v2);
    const gap = Math.abs(v1 - v2);
    strength = (high / 14) * 0.45 + (paired ? 0.35 : 0) + (suited ? 0.08 : 0) + (gap <= 2 ? 0.07 : 0);
  } else {
    const evalHand = evaluateBestPokerHand([...aiHole, ...community]);
    const catMap: Record<PokerHandCategory, number> = {
      [PokerHandCategory.HighCard]: 0.28,
      [PokerHandCategory.OnePair]: 0.54,
      [PokerHandCategory.TwoPair]: 0.72,
      [PokerHandCategory.ThreeOfAKind]: 0.82,
      [PokerHandCategory.Straight]: 0.88,
      [PokerHandCategory.Flush]: 0.91,
      [PokerHandCategory.FullHouse]: 0.95,
      [PokerHandCategory.FourOfAKind]: 0.98,
      [PokerHandCategory.StraightFlush]: 0.99,
      [PokerHandCategory.RoyalFlush]: 1.0,
    };
    strength = catMap[evalHand.category];
  }

  // Slight variance for natural play
  const perceived = Math.min(1, Math.max(0, strength + (roll - 0.5) * 0.16));

  if (toCall <= 0) {
    if (perceived >= 0.72 && maxRaise >= minRaise) {
      const targetRaise = Math.min(maxRaise, Math.max(minRaise, Math.round(pot * 0.5 / 50) * 50));
      return { type: 'raise', amount: targetRaise };
    }
    return { type: 'check' };
  }

  const potOdds = toCall / Math.max(1, pot + toCall);
  if (perceived < potOdds - 0.06 && perceived < 0.42) {
    return { type: 'fold' };
  }
  if (perceived >= 0.8 && maxRaise >= minRaise && roll > 0.45) {
    const targetRaise = Math.min(maxRaise, Math.max(minRaise, Math.round((toCall + pot * 0.4) / 50) * 50));
    return { type: 'raise', amount: targetRaise };
  }
  return { type: 'call' };
}

export function calculatePotOddsPercent(toCall: number, pot: number): number {
  if (toCall <= 0) return 0;
  return Math.round((toCall / (pot + toCall)) * 100);
}

export interface PokerBetPreset {
  label: string;
  amount: number;
}

/** PokerStars / GGPoker style quick bet sizing presets (BB multiples pre-flop, Pot fractions post-flop) */
export function computePokerBetPresets(params: {
  isPreFlop: boolean;
  pot: number;
  bigBlind: number;
  minRaise: number;
  maxRaise: number;
}): PokerBetPreset[] {
  const { isPreFlop, pot, bigBlind, minRaise, maxRaise } = params;
  if (maxRaise < minRaise || maxRaise <= 0) return [];

  const clampStep = (raw: number) => {
    const stepped = Math.max(minRaise, Math.round(raw / 50) * 50);
    return Math.min(maxRaise, stepped);
  };

  const candidates: PokerBetPreset[] = isPreFlop
    ? [
        { label: '2.5x BB', amount: clampStep(bigBlind * 2.5) },
        { label: '3x BB', amount: clampStep(bigBlind * 3) },
        { label: '4x BB', amount: clampStep(bigBlind * 4) },
      ]
    : [
        { label: '1/3 Pot', amount: clampStep(pot * 0.33) },
        { label: '1/2 Pot', amount: clampStep(pot * 0.5) },
        { label: '3/4 Pot', amount: clampStep(pot * 0.75) },
        { label: 'Pot', amount: clampStep(pot) },
      ];

  // Deduplicate identical amounts while keeping clearest label
  const seen = new Set<number>();
  return candidates.filter((p) => {
    if (seen.has(p.amount)) return false;
    seen.add(p.amount);
    return true;
  });
}

