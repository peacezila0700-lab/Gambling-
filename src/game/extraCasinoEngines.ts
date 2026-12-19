import { secureRandom } from './rng';

export type Suit = '♠' | '♥' | '♦' | '♣';
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

export interface SimpleCard {
  rank: Rank;
  suit: Suit;
  numVal: number; // A=1 .. K=13
  pokVal: number; // A=1, 2..9=val, 10/J/Q/K=0
}

const SUITS: readonly Suit[] = ['♠', '♥', '♦', '♣'];
const RANKS: readonly Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function createShuffledDeck(rng: () => number): SimpleCard[] {
  const deck: SimpleCard[] = [];
  for (const suit of SUITS) {
    RANKS.forEach((rank, idx) => {
      const numVal = idx + 1;
      const pokVal = numVal >= 10 ? 0 : numVal;
      deck.push({ rank, suit, numVal, pokVal });
    });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

/* ===========================
 * 1. ป๊อกเด้ง (POK DENG)
 * =========================== */
export interface PokDengHandEval {
  cards: SimpleCard[];
  points: number;
  isPok: boolean;
  handNameTh: string;
  rankScore: number; // higher wins
  dengMultiplier: number; // 1, 2, 3, or 5
}

export interface PokDengResult {
  player: PokDengHandEval;
  banker: PokDengHandEval;
  outcome: 'win' | 'lose' | 'tie';
  netPayoutRatio: number; // e.g. +2 means win 2x bet, -1 means lose 1x bet, 0 means tie
}

export function evaluatePokDengHand(cards: SimpleCard[]): PokDengHandEval {
  const pts = cards.reduce((s, c) => s + c.pokVal, 0) % 10;
  const allSameSuit = cards.every((c) => c.suit === cards[0].suit);
  const allSameRank = cards.every((c) => c.rank === cards[0].rank);

  if (cards.length === 2 && (pts === 8 || pts === 9)) {
    const deng = allSameSuit || allSameRank ? 2 : 1;
    return {
      cards,
      points: pts,
      isPok: true,
      handNameTh: `ป๊อก ${pts}${deng === 2 ? ' สองเด้ง!' : ''}`,
      rankScore: 100 + pts,
      dengMultiplier: deng,
    };
  }

  if (cards.length === 3) {
    if (allSameRank) {
      return {
        cards,
        points: pts,
        isPok: false,
        handNameTh: `ตอง ${cards[0].rank} (x5!)`,
        rankScore: 90 + cards[0].numVal,
        dengMultiplier: 5,
      };
    }
    const sorted = [...cards].sort((a, b) => a.numVal - b.numVal);
    const isStraight =
      sorted[1].numVal === sorted[0].numVal + 1 && sorted[2].numVal === sorted[1].numVal + 1;
    const isAllFace = cards.every((c) => c.rank === 'J' || c.rank === 'Q' || c.rank === 'K');
    if (isStraight && allSameSuit) {
      return {
        cards,
        points: pts,
        isPok: false,
        handNameTh: 'สเตรทฟลัช (x5!)',
        rankScore: 85 + sorted[2].numVal,
        dengMultiplier: 5,
      };
    }
    if (isStraight) {
      return {
        cards,
        points: pts,
        isPok: false,
        handNameTh: 'ไพ่เรียง (x3)',
        rankScore: 70 + sorted[2].numVal,
        dengMultiplier: 3,
      };
    }
    if (isAllFace) {
      return {
        cards,
        points: pts,
        isPok: false,
        handNameTh: 'ไพ่เซียน (x3)',
        rankScore: 65,
        dengMultiplier: 3,
      };
    }
    const deng = allSameSuit ? 3 : 1;
    return {
      cards,
      points: pts,
      isPok: false,
      handNameTh: `${pts} แต้ม${deng === 3 ? ' สามเด้ง!' : ''}`,
      rankScore: pts,
      dengMultiplier: deng,
    };
  }

  const deng = allSameSuit || allSameRank ? 2 : 1;
  return {
    cards,
    points: pts,
    isPok: false,
    handNameTh: `${pts} แต้ม${deng === 2 ? ' สองเด้ง!' : ''}`,
    rankScore: pts,
    dengMultiplier: deng,
  };
}

export interface PokDengInitialDeal {
  playerCards: SimpleCard[];
  bankerCards: SimpleCard[];
  deckRest: SimpleCard[];
  playerInit: PokDengHandEval;
  bankerInit: PokDengHandEval;
  autoSettledResult: PokDengResult | null;
}

export function resolvePokDengHands(
  pCards: SimpleCard[],
  bCards: SimpleCard[],
  deckRest: SimpleCard[],
  playerDrawThird: boolean
): PokDengResult {
  const pInit = evaluatePokDengHand(pCards);
  const bInit = evaluatePokDengHand(bCards);
  const finalP = [...pCards];
  const finalB = [...bCards];

  let idx = 0;
  if (!pInit.isPok && !bInit.isPok) {
    if (playerDrawThird && idx < deckRest.length) {
      finalP.push(deckRest[idx++]);
    }
    const bankerMustHit = bInit.points <= 4 || (bInit.points === 5 && finalP.length === 3);
    if (bankerMustHit && idx < deckRest.length) {
      finalB.push(deckRest[idx++]);
    }
  }

  const player = evaluatePokDengHand(finalP);
  const banker = evaluatePokDengHand(finalB);

  if (player.rankScore > banker.rankScore) {
    return { player, banker, outcome: 'win', netPayoutRatio: Number((Math.min(4, player.dengMultiplier) * 0.96).toFixed(2)) };
  }
  if (player.rankScore < banker.rankScore) {
    return { player, banker, outcome: 'lose', netPayoutRatio: -Math.min(4, banker.dengMultiplier) };
  }
  return { player, banker, outcome: 'tie', netPayoutRatio: 0 };
}

export function dealPokDengInitial(rng: () => number = secureRandom): PokDengInitialDeal {
  const deck = createShuffledDeck(rng);
  const playerCards = [deck[0], deck[2]];
  const bankerCards = [deck[1], deck[3]];
  const deckRest = deck.slice(4);
  const playerInit = evaluatePokDengHand(playerCards);
  const bankerInit = evaluatePokDengHand(bankerCards);
  const autoSettledResult =
    playerInit.isPok || bankerInit.isPok
      ? resolvePokDengHands(playerCards, bankerCards, deckRest, false)
      : null;

  return {
    playerCards,
    bankerCards,
    deckRest,
    playerInit,
    bankerInit,
    autoSettledResult,
  };
}

export function playPokDeng(
  playerDrawThird: boolean,
  rng: () => number = secureRandom
): PokDengResult {
  const deck = createShuffledDeck(rng);
  return resolvePokDengHands([deck[0], deck[2]], [deck[1], deck[3]], deck.slice(4), playerDrawThird);
}

/* ===========================
 * 2. เสือมังกร (DRAGON TIGER)
 * =========================== */
export type DragonTigerSide = 'dragon' | 'tiger' | 'tie' | 'suited_tie';

export interface DragonTigerResult {
  dragonCard: SimpleCard;
  tigerCard: SimpleCard;
  winner: 'dragon' | 'tiger' | 'tie';
  suitedTie: boolean;
  totalReturn: number; // gross return including stake
}

export function playDragonTiger(
  betSide: DragonTigerSide,
  betAmount: number,
  rng: () => number = secureRandom
): DragonTigerResult {
  const deck = createShuffledDeck(rng);
  const dragonCard = deck[0];
  const tigerCard = deck[1];
  const winner: 'dragon' | 'tiger' | 'tie' =
    dragonCard.numVal > tigerCard.numVal
      ? 'dragon'
      : tigerCard.numVal > dragonCard.numVal
      ? 'tiger'
      : 'tie';
  const suitedTie = winner === 'tie' && dragonCard.suit === tigerCard.suit;

  let totalReturn = 0;
  if (betSide === 'dragon') {
    if (winner === 'dragon') totalReturn = betAmount * 2;
    else if (winner === 'tie') totalReturn = Math.floor(betAmount * 0.5);
  } else if (betSide === 'tiger') {
    if (winner === 'tiger') totalReturn = betAmount * 2;
    else if (winner === 'tie') totalReturn = Math.floor(betAmount * 0.5);
  } else if (betSide === 'tie') {
    if (winner === 'tie') totalReturn = betAmount * 9;
  } else if (betSide === 'suited_tie') {
    if (suitedTie) totalReturn = betAmount * 51;
  }

  return { dragonCard, tigerCard, winner, suitedTie, totalReturn };
}

/* ===========================
 * 3. ไฮโลไทยเขย่าฝา (THAI HI-LO)
 * =========================== */
export type ThaiHiLoBetKey =
  | 'low'
  | 'high'
  | 'hilo11'
  | 'triple'
  | 'n1'
  | 'n2'
  | 'n3'
  | 'n4'
  | 'n5'
  | 'n6';

export interface ThaiHiLoResult {
  dice: [number, number, number];
  sum: number;
  isTriple: boolean;
  totalBet: number;
  totalReturn: number;
  winningLabels: string[];
}

export function playThaiHiLo(
  bets: Partial<Record<ThaiHiLoBetKey, number>>,
  rng: () => number = secureRandom
): ThaiHiLoResult {
  const d1 = Math.floor(rng() * 6) + 1;
  const d2 = Math.floor(rng() * 6) + 1;
  const d3 = Math.floor(rng() * 6) + 1;
  const dice: [number, number, number] = [d1, d2, d3];
  const sum = d1 + d2 + d3;
  const isTriple = d1 === d2 && d2 === d3;

  let totalBet = 0;
  let totalReturn = 0;
  const winningLabels: string[] = [];

  for (const [k, rawAmt] of Object.entries(bets)) {
    const amt = Math.max(0, Math.floor(rawAmt ?? 0));
    if (amt <= 0) continue;
    totalBet += amt;
    const key = k as ThaiHiLoBetKey;

    if (key === 'low' && sum >= 3 && sum <= 10 && !isTriple) {
      totalReturn += amt * 2;
      winningLabels.push('ต่ำ (1:1)');
    } else if (key === 'high' && sum >= 12 && sum <= 18 && !isTriple) {
      totalReturn += amt * 2;
      winningLabels.push('สูง (1:1)');
    } else if (key === 'hilo11' && sum === 11) {
      totalReturn += Math.round(amt * 7.75);
      winningLabels.push('11 ไฮโล (6.75:1!)');
    } else if (key === 'triple' && isTriple) {
      totalReturn += amt * 35;
      winningLabels.push(`ตอง ${d1} (34:1!!)`);
    } else if (key.startsWith('n')) {
      const target = Number(key.slice(1));
      const hits = dice.filter((x) => x === target).length;
      if (hits > 0) {
        totalReturn += amt * (1 + hits);
        winningLabels.push(`เต็ง ${target} (${hits} ลูก)`);
      }
    }
  }

  return { dice, sum, isTriple, totalBet, totalReturn, winningLabels };
}

/* ===========================
 * 4. พนันบอลสด & สเต็ป (LIVE SPORTSBOOK)
 * =========================== */
export interface SportsMatch {
  id: string;
  leagueTh: string;
  homeTh: string;
  awayTh: string;
  oddsHome: number;
  oddsDraw: number;
  oddsAway: number;
  homeStrength: number; // 0..100
  awayStrength: number; // 0..100
}

export type SportsPickSide = 'home' | 'draw' | 'away';

export interface SportsLeg {
  matchId: string;
  side: SportsPickSide;
}

export interface SimulatedMatchOutcome {
  matchId: string;
  homeGoals: number;
  awayGoals: number;
  result: SportsPickSide;
}

const MATCH_POOL: readonly Omit<SportsMatch, 'id' | 'oddsHome' | 'oddsDraw' | 'oddsAway'>[] = [
  { leagueTh: 'พรีเมียร์ลีก', homeTh: 'อาร์เซนอล', awayTh: 'ลิเวอร์พูล', homeStrength: 86, awayStrength: 85 },
  { leagueTh: 'พรีเมียร์ลีก', homeTh: 'แมนฯ ซิตี้', awayTh: 'เชลซี', homeStrength: 90, awayStrength: 79 },
  { leagueTh: 'พรีเมียร์ลีก', homeTh: 'แมนฯ ยูไนเต็ด', awayTh: 'สเปอร์ส', homeStrength: 77, awayStrength: 78 },
  { leagueTh: 'ยูฟ่า แชมเปียนส์ลีก', homeTh: 'เรอัล มาดริด', awayTh: 'บาเยิร์น', homeStrength: 89, awayStrength: 85 },
  { leagueTh: 'ยูฟ่า แชมเปียนส์ลีก', homeTh: 'บาร์เซโลนา', awayTh: 'เปแอสเช', homeStrength: 84, awayStrength: 83 },
  { leagueTh: 'ไทยลีก 1', homeTh: 'บุรีรัมย์ ยูไนเต็ด', awayTh: 'แบงค็อก ยูไนเต็ด', homeStrength: 84, awayStrength: 78 },
  { leagueTh: 'ไทยลีก 1', homeTh: 'บีจี ปทุม', awayTh: 'การท่าเรือ เอฟซี', homeStrength: 78, awayStrength: 76 },
  { leagueTh: 'ลาลีกา', homeTh: 'แอตฯ มาดริด', awayTh: 'เซบีย่า', homeStrength: 82, awayStrength: 71 },
];

export function generateSportsMatches(rng: () => number = secureRandom): SportsMatch[] {
  const shuffled = [...MATCH_POOL].sort(() => rng() - 0.5).slice(0, 5);
  return shuffled.map((m, idx) => {
    const diff = m.homeStrength + 4 - m.awayStrength; // slight home advantage
    const pHome = Math.max(0.18, Math.min(0.68, 0.39 + diff * 0.015));
    const pDraw = Math.max(0.18, Math.min(0.32, 0.28 - Math.abs(diff) * 0.005));
    const pAway = Math.max(0.14, 1 - pHome - pDraw);
    const margin = 1.03; // ~3% authentic Pinnacle-grade sportsbook vig (~97.1% RTP)
    return {
      ...m,
      id: `match_${idx}_${Math.floor(rng() * 9999)}`,
      oddsHome: Number(Math.max(1.18, 1 / (pHome * margin)).toFixed(2)),
      oddsDraw: Number(Math.max(2.6, 1 / (pDraw * margin)).toFixed(2)),
      oddsAway: Number(Math.max(1.22, 1 / (pAway * margin)).toFixed(2)),
    };
  });
}

export function simulateSportsSlip(
  matches: SportsMatch[],
  legs: SportsLeg[],
  stake: number,
  rng: () => number = secureRandom
): {
  outcomes: SimulatedMatchOutcome[];
  combinedOdds: number;
  wonAll: boolean;
  totalReturn: number;
} {
  let combinedOdds = 1;
  for (const leg of legs) {
    const m = matches.find((x) => x.id === leg.matchId);
    if (!m) continue;
    combinedOdds *= leg.side === 'home' ? m.oddsHome : leg.side === 'draw' ? m.oddsDraw : m.oddsAway;
  }
  combinedOdds = Number(combinedOdds.toFixed(2));

  const outcomes: SimulatedMatchOutcome[] = matches.map((m) => {
    const diff = (m.homeStrength + 4 - m.awayStrength) / 25;
    const lamHome = Math.max(0.45, 1.35 + diff * 0.45);
    const lamAway = Math.max(0.45, 1.15 - diff * 0.45);
    const poisson = (lam: number) => {
      const L = Math.exp(-lam);
      let k = 0;
      let p = 1;
      do {
        k++;
        p *= Math.max(1e-7, rng());
      } while (p > L && k < 8);
      return k - 1;
    };
    const homeGoals = poisson(lamHome);
    const awayGoals = poisson(lamAway);
    const result: SportsPickSide =
      homeGoals > awayGoals ? 'home' : awayGoals > homeGoals ? 'away' : 'draw';
    return { matchId: m.id, homeGoals, awayGoals, result };
  });

  const wonAll =
    legs.length > 0 &&
    legs.every((leg) => {
      const res = outcomes.find((o) => o.matchId === leg.matchId);
      return res?.result === leg.side;
    });

  return {
    outcomes,
    combinedOdds,
    wonAll,
    totalReturn: wonAll ? Math.round(stake * combinedOdds) : 0,
  };
}

/* ===========================
 * 5. LIMBO (UP TO 1,000,000x)
 * =========================== */
export interface LimboResult {
  rolledMultiplier: number;
  targetMultiplier: number;
  win: boolean;
  totalReturn: number;
}

export function playLimbo(
  targetMultiplier: number,
  betAmount: number,
  rng: () => number = secureRandom
): LimboResult {
  const target = Math.max(1.01, Math.min(1000000, Number(targetMultiplier.toFixed(2))));
  const u = Math.max(0.00000099, rng());
  const raw = 0.99 / u; // 99% RTP exact Limbo distribution
  const rolledMultiplier = Math.max(1.0, Math.min(1000000, Math.floor(raw * 100) / 100));
  const win = rolledMultiplier >= target;
  return {
    rolledMultiplier,
    targetMultiplier: target,
    win,
    totalReturn: win ? Math.round(betAmount * target) : 0,
  };
}

/* ===========================
 * 6. CUSTOM DICE (2%–95% SLIDER)
 * =========================== */
export interface CustomDiceResult {
  roll: number; // 0.00 .. 99.99
  threshold: number;
  mode: 'over' | 'under';
  winChancePct: number;
  multiplier: number;
  win: boolean;
  totalReturn: number;
}

export function playCustomDice(
  winChancePct: number,
  mode: 'over' | 'under',
  betAmount: number,
  rng: () => number = secureRandom
): CustomDiceResult {
  const chance = Math.max(2, Math.min(95, Math.round(winChancePct)));
  const multiplier = Number((99 / chance).toFixed(4));
  const threshold = mode === 'under' ? chance : Number((100 - chance).toFixed(2));
  const roll = Number((Math.floor(rng() * 10000) / 100).toFixed(2));
  const win = mode === 'under' ? roll < threshold : roll >= threshold;
  return {
    roll,
    threshold,
    mode,
    winChancePct: chance,
    multiplier,
    win,
    totalReturn: win ? Math.round(betAmount * multiplier) : 0,
  };
}

/* ===========================
 * 7. KENO 80 เลข
 * =========================== */
export type KenoRisk = 'classic' | 'low' | 'medium' | 'high';

const KENO_PAYOUT_TABLES: Record<KenoRisk, Record<number, Record<number, number>>> = {
  classic: {
    1: { 1: 3.88 },
    2: { 1: 1, 2: 9.8 },
    3: { 2: 2.5, 3: 45 },
    4: { 2: 1.5, 3: 8, 4: 100 },
    5: { 2: 1, 3: 3.5, 4: 20, 5: 255 },
    6: { 3: 2.5, 4: 10, 5: 75, 6: 1000 },
    7: { 3: 1.5, 4: 6, 5: 30, 6: 150, 7: 1100 },
    8: { 4: 4, 5: 16, 6: 80, 7: 750, 8: 10000 },
    9: { 4: 2.5, 5: 9, 6: 42, 7: 200, 8: 600, 9: 15000 },
    10: { 4: 2, 5: 4.5, 6: 20, 7: 90, 8: 350, 9: 2000, 10: 25000 },
  },
  low: {
    1: { 1: 3.88 },
    2: { 1: 1.85, 2: 4.4 },
    3: { 1: 0.72, 2: 2.15, 3: 26 },
    4: { 1: 0.5, 2: 1.6, 3: 5.5, 4: 55 },
    5: { 1: 0.5, 2: 1.15, 3: 3, 4: 12.2, 5: 90 },
    6: { 2: 1, 3: 2.2, 4: 7.5, 5: 35, 6: 400 },
    7: { 2: 0.65, 3: 1.6, 4: 4.8, 5: 17, 6: 90, 7: 480 },
    8: { 2: 0.45, 3: 1.15, 4: 3.05, 5: 10, 6: 42, 7: 210, 8: 1400 },
    9: { 3: 1.03, 4: 2.45, 5: 6.8, 6: 24.5, 7: 105, 8: 380, 9: 2800 },
    10: { 3: 0.8, 4: 1.8, 5: 4.3, 6: 13.2, 7: 50, 8: 185, 9: 720, 10: 4200 },
  },
  medium: {
    1: { 1: 3.88 },
    2: { 1: 1, 2: 9.8 },
    3: { 2: 2.5, 3: 45 },
    4: { 2: 1.5, 3: 8, 4: 100 },
    5: { 2: 1, 3: 3.5, 4: 20, 5: 255 },
    6: { 3: 2.5, 4: 10, 5: 75, 6: 1000 },
    7: { 3: 1.5, 4: 6, 5: 30, 6: 150, 7: 1100 },
    8: { 4: 4, 5: 16, 6: 80, 7: 750, 8: 10000 },
    9: { 4: 2.5, 5: 9, 6: 42, 7: 200, 8: 600, 9: 15000 },
    10: { 4: 2, 5: 4.5, 6: 20, 7: 90, 8: 350, 9: 2000, 10: 25000 },
  },
  high: {
    1: { 1: 3.88 },
    2: { 2: 16.1 },
    3: { 3: 69.8 },
    4: { 3: 10, 4: 175 },
    5: { 3: 4, 4: 30, 5: 420 },
    6: { 4: 15, 5: 120, 6: 1320 },
    7: { 4: 8, 5: 40, 6: 220, 7: 1600 },
    8: { 5: 22, 6: 120, 7: 1100, 8: 25000 },
    9: { 5: 11.5, 6: 62, 7: 300, 8: 1100, 9: 28000 },
    10: { 5: 6.4, 6: 29, 7: 125, 8: 540, 9: 3600, 10: 45000 },
  },
};

export interface KenoResult {
  drawn: number[]; // 20 unique balls 1..80
  hits: number[];
  multiplier: number;
  totalReturn: number;
}

export function playKeno(
  picked: number[],
  betAmount: number,
  rng: () => number = secureRandom,
  risk: KenoRisk = 'classic'
): KenoResult {
  const uniquePicks = Array.from(new Set(picked.filter((n) => n >= 1 && n <= 80))).slice(0, 10);
  const pool = Array.from({ length: 80 }, (_, i) => i + 1);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  const drawn = pool.slice(0, 20).sort((a, b) => a - b);
  const drawnSet = new Set(drawn);
  const hits = uniquePicks.filter((n) => drawnSet.has(n));
  const table = (KENO_PAYOUT_TABLES[risk] ?? KENO_PAYOUT_TABLES.classic)[uniquePicks.length] ?? {};
  const multiplier = table[hits.length] ?? 0;
  return {
    drawn,
    hits,
    multiplier,
    totalReturn: Math.round(betAmount * multiplier),
  };
}

/* ===========================
 * 8. บัตรขูดรางวัลใหญ่ (SCRATCH CARDS)
 * =========================== */
export interface ScratchSymbol {
  emoji: string;
  labelTh: string;
  mult: number;
}

export const SCRATCH_SYMBOLS: readonly ScratchSymbol[] = [
  { emoji: '🍒', labelTh: 'เชอร์รี่', mult: 1.5 },
  { emoji: '🍋', labelTh: 'เลมอน', mult: 2 },
  { emoji: '🍀', labelTh: 'ใบโคลเวอร์', mult: 4 },
  { emoji: '💎', labelTh: 'เพชรน้ำเอก', mult: 12 },
  { emoji: '👑', labelTh: 'แจ็คพอตมงกุฎ', mult: 50 },
];

export interface ScratchCardResult {
  cells: ScratchSymbol[]; // 9 cells (3x3)
  winningSymbol: ScratchSymbol | null;
  multiplier: number;
  totalReturn: number;
}

export function playScratchCard(
  ticketCost: number,
  rng: () => number = secureRandom
): ScratchCardResult {
  const r = rng();
  let winSym: ScratchSymbol | null = null;
  if (r < 0.004) winSym = SCRATCH_SYMBOLS[4]; // 50x (0.200)
  else if (r < 0.022) winSym = SCRATCH_SYMBOLS[3]; // 12x (0.216)
  else if (r < 0.082) winSym = SCRATCH_SYMBOLS[2]; // 4x (0.240)
  else if (r < 0.172) winSym = SCRATCH_SYMBOLS[1]; // 2x (0.180)
  else if (r < 0.258) winSym = SCRATCH_SYMBOLS[0]; // 1.5x (0.129) -> Exact 96.50% RTP

  const cells: ScratchSymbol[] = [];
  const shuffle = <T,>(arr: T[]) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  };

  if (winSym) {
    cells.push(winSym, winSym, winSym);
    const others = SCRATCH_SYMBOLS.filter((s) => s.emoji !== winSym!.emoji);
    const fillerPool = shuffle([...others, ...others]); // max 2 of any other symbol
    cells.push(...fillerPool.slice(0, 6));
  } else {
    // Guaranteed no 3-of-a-kind: bag has exactly 2 of each of 5 symbols (10 total) -> take 9
    const safePool = shuffle([...SCRATCH_SYMBOLS, ...SCRATCH_SYMBOLS]);
    cells.push(...safePool.slice(0, 9));
  }

  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = cells[i];
    cells[i] = cells[j];
    cells[j] = tmp;
  }

  const multiplier = winSym ? winSym.mult : 0;
  return {
    cells,
    winningSymbol: winSym,
    multiplier,
    totalReturn: Math.round(ticketCost * multiplier),
  };
}
