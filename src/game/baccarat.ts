import { Card, Rank } from './deck';
import { secureRandom } from './rng';

export type BaccaratBetSpot =
  | 'player'
  | 'banker'
  | 'tie'
  | 'playerPair'
  | 'bankerPair'
  | 'eitherPair'
  | 'perfectPair';

export type BaccaratWinner = 'player' | 'banker' | 'tie';

export type BaccaratBets = Record<BaccaratBetSpot, number>;

export interface BaccaratHistoryEntry {
  winner: BaccaratWinner;
  playerTotal: number;
  bankerTotal: number;
  isPlayerPair: boolean;
  isBankerPair: boolean;
  isNatural: boolean;
}

export interface BaccaratRoundResult {
  playerCards: Card[];
  bankerCards: Card[];
  playerTotal: number;
  bankerTotal: number;
  winner: BaccaratWinner;
  isNatural: boolean;
  isPlayerPair: boolean;
  isBankerPair: boolean;
  isPerfectPair: boolean;
  remainingShoe: Card[];
}

export interface BaccaratSettlement {
  totalBet: number;
  totalReturn: number;
  netProfit: number;
  winningSpots: BaccaratBetSpot[];
}

export interface BigRoadCell {
  winner: 'player' | 'banker';
  ties: number;
  isPlayerPair: boolean;
  isBankerPair: boolean;
  col: number;
  row: number;
}

export type DerivedRoadMark = 'red' | 'blue';

export function baccaratCardValue(rank: Rank): number {
  if (rank === 'A') return 1;
  if (rank === '10' || rank === 'J' || rank === 'Q' || rank === 'K') return 0;
  return Number(rank);
}

export function baccaratHandTotal(cards: readonly Card[]): number {
  const sum = cards.reduce((acc, card) => acc + baccaratCardValue(card.rank), 0);
  return sum % 10;
}

export function shouldBankerDrawThird(bankerTotal: number, playerThirdValue: number | null): boolean {
  if (playerThirdValue === null) {
    return bankerTotal <= 5;
  }
  if (bankerTotal <= 2) return true;
  if (bankerTotal === 3) return playerThirdValue !== 8;
  if (bankerTotal === 4) return playerThirdValue >= 2 && playerThirdValue <= 7;
  if (bankerTotal === 5) return playerThirdValue >= 4 && playerThirdValue <= 7;
  if (bankerTotal === 6) return playerThirdValue === 6 || playerThirdValue === 7;
  return false;
}

export function playBaccaratRound(shoe: readonly Card[]): BaccaratRoundResult {
  if (shoe.length < 6) {
    throw new Error('Shoe must contain at least 6 cards to play a Baccarat round');
  }
  const workingShoe = [...shoe];
  const draw = (): Card => {
    const card = workingShoe.shift();
    if (!card) throw new Error('Shoe exhausted');
    return { ...card, faceDown: false };
  };

  // Authentic dealing order: P1, B1, P2, B2
  const p1 = draw();
  const b1 = draw();
  const p2 = draw();
  const b2 = draw();

  const playerCards: Card[] = [p1, p2];
  const bankerCards: Card[] = [b1, b2];

  const initialPlayer = baccaratHandTotal(playerCards);
  const initialBanker = baccaratHandTotal(bankerCards);
  const isNatural = initialPlayer >= 8 || initialBanker >= 8;

  if (!isNatural) {
    let playerThirdVal: number | null = null;
    if (initialPlayer <= 5) {
      const p3 = draw();
      playerCards.push(p3);
      playerThirdVal = baccaratCardValue(p3.rank);
    }

    if (shouldBankerDrawThird(initialBanker, playerThirdVal)) {
      bankerCards.push(draw());
    }
  }

  const playerTotal = baccaratHandTotal(playerCards);
  const bankerTotal = baccaratHandTotal(bankerCards);
  const winner: BaccaratWinner =
    playerTotal > bankerTotal ? 'player' : bankerTotal > playerTotal ? 'banker' : 'tie';

  const isPlayerPair = p1.rank === p2.rank;
  const isBankerPair = b1.rank === b2.rank;
  const isPerfectPair =
    (p1.rank === p2.rank && p1.suit === p2.suit) ||
    (b1.rank === b2.rank && b1.suit === b2.suit);

  return {
    playerCards,
    bankerCards,
    playerTotal,
    bankerTotal,
    winner,
    isNatural,
    isPlayerPair,
    isBankerPair,
    isPerfectPair,
    remainingShoe: workingShoe,
  };
}

export interface LightningCard {
  rank: Rank;
  suit: Card['suit'];
  multiplier: 2 | 3 | 4 | 5 | 8;
}

const LIGHTNING_MULTIPLIERS: readonly (2 | 3 | 4 | 5 | 8)[] = [2, 3, 4, 5, 8] as const;

export function drawLightningCards(rng: () => number = secureRandom): LightningCard[] {
  const count = 1 + Math.floor(rng() * 5); // 1 to 5 lightning cards
  const ranks: readonly Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const suits: readonly Card['suit'][] = ['spades', 'hearts', 'diamonds', 'clubs'];
  const picked = new Set<string>();
  const cards: LightningCard[] = [];

  let attempts = 0;
  while (cards.length < count && attempts < 60) {
    attempts++;
    const rank = ranks[Math.floor(rng() * ranks.length)];
    const suit = suits[Math.floor(rng() * suits.length)];
    const key = `${rank}-${suit}`;
    if (picked.has(key)) continue;
    picked.add(key);
    const mult = LIGHTNING_MULTIPLIERS[Math.floor(rng() * LIGHTNING_MULTIPLIERS.length)];
    cards.push({ rank, suit, multiplier: mult });
  }
  return cards;
}

export function computeHandLightningMultiplier(
  handCards: readonly Card[],
  lightningCards: readonly LightningCard[]
): number {
  let mult = 1;
  for (const hc of handCards) {
    const match = lightningCards.find((lc) => lc.rank === hc.rank && lc.suit === hc.suit);
    if (match) {
      mult *= match.multiplier;
    }
  }
  return mult;
}

export function settleBaccaratBets(
  bets: BaccaratBets,
  result: Pick<
    BaccaratRoundResult,
    'winner' | 'bankerTotal' | 'isPlayerPair' | 'isBankerPair' | 'isPerfectPair'
  > & { playerCards?: readonly Card[]; bankerCards?: readonly Card[] },
  noCommission = false,
  lightningCards?: readonly LightningCard[]
): BaccaratSettlement {
  const baseBet =
    bets.player +
    bets.banker +
    bets.tie +
    bets.playerPair +
    bets.bankerPair +
    bets.eitherPair +
    bets.perfectPair;

  const isLightning = Boolean(lightningCards && lightningCards.length > 0);
  const lightningFee = isLightning ? Math.round(baseBet * 0.2) : 0;
  const totalBet = baseBet + lightningFee;

  let totalReturn = 0;
  const winningSpots: BaccaratBetSpot[] = [];

  const playerMult =
    isLightning && result.playerCards
      ? computeHandLightningMultiplier(result.playerCards, lightningCards!)
      : 1;
  const bankerMult =
    isLightning && result.bankerCards
      ? computeHandLightningMultiplier(result.bankerCards, lightningCards!)
      : 1;

  if (result.winner === 'player') {
    winningSpots.push('player');
    if (isLightning && playerMult > 1) {
      // Base profit 1:1 multiplied by stacked lightning multiplier (capped 512x) + stake
      const capped = Math.min(512, playerMult);
      totalReturn += bets.player * (1 + capped);
    } else {
      totalReturn += bets.player * 2;
    }
  } else if (result.winner === 'banker') {
    winningSpots.push('banker');
    if (isLightning && bankerMult > 1) {
      const capped = Math.min(512, bankerMult);
      totalReturn += Math.floor(bets.banker * (1 + 0.95 * capped));
    } else if (noCommission) {
      const mult = result.bankerTotal === 6 ? 1.5 : 2;
      totalReturn += Math.round(bets.banker * mult);
    } else {
      totalReturn += Math.floor(bets.banker * 1.95);
    }
  } else {
    winningSpots.push('tie');
    if (isLightning) {
      const tieMult = Math.min(262144, playerMult * bankerMult);
      totalReturn += bets.tie * (1 + 8 * tieMult);
    } else {
      totalReturn += bets.tie * 9;
    }
    totalReturn += bets.player + bets.banker;
  }

  if (result.isPlayerPair) {
    winningSpots.push('playerPair');
    totalReturn += bets.playerPair * 12;
  }
  if (result.isBankerPair) {
    winningSpots.push('bankerPair');
    totalReturn += bets.bankerPair * 12;
  }
  if (result.isPlayerPair || result.isBankerPair) {
    winningSpots.push('eitherPair');
    totalReturn += bets.eitherPair * 6;
  }
  if (result.isPerfectPair) {
    winningSpots.push('perfectPair');
    totalReturn += bets.perfectPair * 26;
  }

  return {
    totalBet,
    totalReturn,
    netProfit: totalReturn - totalBet,
    winningSpots,
  };
}

/**
 * Builds the logical columns of the Big Road (excluding ties as separate columns;
 * ties increment the tie counter on the latest non-tie entry).
 */
export function buildBigRoadColumns(history: readonly BaccaratHistoryEntry[]): BigRoadCell[][] {
  const columns: BigRoadCell[][] = [];
  let pendingInitialTies = 0;

  for (const item of history) {
    if (item.winner === 'tie') {
      if (columns.length === 0) {
        pendingInitialTies++;
      } else {
        const lastCol = columns[columns.length - 1];
        lastCol[lastCol.length - 1].ties += 1;
      }
      continue;
    }

    const lastCol = columns[columns.length - 1];
    if (!lastCol || lastCol[0].winner !== item.winner) {
      columns.push([
        {
          winner: item.winner,
          ties: pendingInitialTies,
          isPlayerPair: item.isPlayerPair,
          isBankerPair: item.isBankerPair,
          col: columns.length,
          row: 0,
        },
      ]);
      pendingInitialTies = 0;
    } else {
      lastCol.push({
        winner: item.winner,
        ties: 0,
        isPlayerPair: item.isPlayerPair,
        isBankerPair: item.isBankerPair,
        col: columns.length - 1,
        row: lastCol.length,
      });
    }
  }

  return columns;
}

/**
 * Computes an authentic Macau / Evolution derived road sequence:
 * offset = 1 -> Big Eye Boy (เค้าไพ่โปร่ง)
 * offset = 2 -> Small Road (เค้าไพ่ทึบ)
 * offset = 3 -> Cockroach Pig (เค้าไพ่ไม้ขีด)
 * Red = repeating/orderly pattern, Blue = choppy/changing pattern.
 */
export function buildDerivedRoad(
  bigRoadCols: readonly (readonly BigRoadCell[])[],
  offset: 1 | 2 | 3
): DerivedRoadMark[] {
  const marks: DerivedRoadMark[] = [];

  for (let c = offset; c < bigRoadCols.length; c++) {
    const col = bigRoadCols[c];
    for (let r = 0; r < col.length; r++) {
      // Derived road starts at column `offset`, row 1 (second entry), or column `offset + 1`, row 0
      if (c === offset && r === 0) continue;

      if (r === 0) {
        // First entry of a new column: compare lengths of (c - 1) and (c - 1 - offset)
        const prevLen = bigRoadCols[c - 1].length;
        const refLen = bigRoadCols[c - 1 - offset].length;
        marks.push(prevLen === refLen ? 'red' : 'blue');
      } else {
        // Subsequent entry down a column: check if reference column (c - offset) has an entry at row `r`
        const refCol = bigRoadCols[c - offset];
        const hasSameRow = r < refCol.length;
        const hasPrevRow = r - 1 < refCol.length;
        // Standard Macau rule: if refCol has entry at row r, OR refCol already ended before row r-1 (dragon/chaos), mark Red; if refCol stopped right at r-1, mark Blue
        marks.push(hasSameRow || !hasPrevRow ? 'red' : 'blue');
      }
    }
  }

  return marks;
}

/** Predicts the next Big Eye / Small / Cockroach mark if `hypothetical` wins next */
export function predictNextDerivedMarks(
  history: readonly BaccaratHistoryEntry[],
  hypothetical: 'player' | 'banker'
): { bigEye: DerivedRoadMark | null; small: DerivedRoadMark | null; cockroach: DerivedRoadMark | null } {
  const extended: BaccaratHistoryEntry[] = [
    ...history,
    {
      winner: hypothetical,
      playerTotal: hypothetical === 'player' ? 8 : 5,
      bankerTotal: hypothetical === 'banker' ? 8 : 5,
      isPlayerPair: false,
      isBankerPair: false,
      isNatural: true,
    },
  ];
  const cols = buildBigRoadColumns(extended);
  const bigEyeList = buildDerivedRoad(cols, 1);
  const smallList = buildDerivedRoad(cols, 2);
  const cockroachList = buildDerivedRoad(cols, 3);
  return {
    bigEye: bigEyeList.length > 0 ? bigEyeList[bigEyeList.length - 1] : null,
    small: smallList.length > 0 ? smallList[smallList.length - 1] : null,
    cockroach: cockroachList.length > 0 ? cockroachList[cockroachList.length - 1] : null,
  };
}

export const EMPTY_BACCARAT_BETS: BaccaratBets = {
  player: 0,
  banker: 0,
  tie: 0,
  playerPair: 0,
  bankerPair: 0,
  eitherPair: 0,
  perfectPair: 0,
};
