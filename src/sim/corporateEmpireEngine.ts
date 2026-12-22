import { appendOhlcCandle, formatCompactShares } from './marketEngine';
import { CompanyProductRecord, FootballClubState, StockAsset } from './types';

export type OwnershipTierId = 'retail' | 'major' | 'board' | 'ceo' | 'monopoly';

export interface OwnershipProfile {
  tier: OwnershipTierId;
  titleTh: string;
  ownedPct: number; // 0..100
  totalShares: number;
  publicFloat: number;
  sharesTo51: number;
  sharesTo100: number;
  canAccessOtc: boolean;
  isCeo: boolean;
  isMonopoly: boolean;
}

export function getOwnershipProfile(stock: StockAsset): OwnershipProfile {
  const totalShares = Math.max(1, stock.totalShares ?? 100000);
  const ownedPct = Math.min(100, (stock.sharesOwned / totalShares) * 100);
  const publicFloat = Math.max(0, stock.publicFloat ?? totalShares - stock.sharesOwned);
  const sharesTo51 = Math.max(0, Math.ceil(totalShares * 0.51 - stock.sharesOwned));
  const sharesTo100 = Math.max(0, Math.ceil(totalShares - stock.sharesOwned));

  let tier: OwnershipTierId = 'retail';
  let titleTh = 'นักลงทุนทั่วไป';
  if (ownedPct >= 99.9) {
    tier = 'monopoly';
    titleTh = stock.sector === 'football' ? 'เจ้าของสโมสร 100% (ผูกขาด)' : 'เจ้าของผูกขาด 100%';
  } else if (ownedPct >= 51) {
    tier = 'ceo';
    titleTh = stock.sector === 'football' ? 'ประธานสโมสร (ผู้ถือหุ้นใหญ่)' : 'CEO ผู้มีอำนาจควบคุม';
  } else if (ownedPct >= 25) {
    tier = 'board';
    titleTh = 'กรรมการบอร์ดบริหาร';
  } else if (ownedPct >= 10) {
    tier = 'major';
    titleTh = 'ผู้ถือหุ้นรายใหญ่';
  }

  const formattedOwnedPct =
    ownedPct > 0 && ownedPct < 0.01 ? Number(ownedPct.toFixed(6)) : Number(ownedPct.toFixed(2));

  return {
    tier,
    titleTh,
    ownedPct: formattedOwnedPct,
    totalShares,
    publicFloat: Number(publicFloat.toFixed(2)),
    sharesTo51,
    sharesTo100,
    canAccessOtc: true,
    isCeo: ownedPct >= 51,
    isMonopoly: ownedPct >= 99.9,
  };
}

// ---------------------------------------------------------------------------
// REALISTIC EXECUTIVE BOARDROOM OTC DEAL ENGINE
// ---------------------------------------------------------------------------

export const OTC_ADVISORY_FEE_RATE = 0.005; // 0.50% investment banking & legal advisory fee
export const OTC_DEAL_COOLDOWN_DAYS = 3; // Cooldown between OTC deals per company
export const OTC_BASE_LOCKUP_DAYS = 14; // Standard private placement lock-up
export const OTC_EXTENDED_LOCKUP_DAYS = 30; // Extended lock-up sweetener

export const CEO_DIVIDEND_COOLDOWN_DAYS = 7;
export const CEO_BUYBACK_COOLDOWN_DAYS = 7;
export const CEO_UPGRADE_COOLDOWN_DAYS = 3;
export const CEO_LAUNCH_COOLDOWN_DAYS = 7;

export function getMinOtcBlockShares(stock: StockAsset): { minNotionalUsd: number; minShares: number } {
  const totalShares = Math.max(1, stock.totalShares ?? 100000);
  const mktCap = Math.max(1, stock.price * totalShares);
  const minNotionalUsd = Math.min(500_000, Math.max(50_000, Math.round(mktCap * 0.005)));
  const minShares = Math.max(1, Math.ceil(minNotionalUsd / Math.max(0.01, stock.price)));
  return { minNotionalUsd, minShares };
}

export function getUnlockedOwnedShares(stock: StockAsset, currentDay = 1): number {
  const activeLocked =
    (stock.lockedShares ?? 0) > 0 && (stock.lockupUntilDay ?? 0) > currentDay
      ? stock.lockedShares ?? 0
      : 0;
  return Math.max(0, Number((stock.sharesOwned - activeLocked).toFixed(4)));
}

export type DealKind = 'otc_discount_buy' | 'takeover_close' | 'block_exit_sell';
export type NegotiationTactic =
  | 'all_cash_fast'
  | 'liquidity_pressure'
  | 'strategic_synergy'
  | 'final_ultimatum';

export interface DealCounterparty {
  id: string;
  nameTh: string;
  roleTh: string;
  firmTh: string;
  portraitUrl: string;
  personalityTh: string;
  style: 'tough' | 'pragmatic' | 'prestige';
  /** Base negotiation flexibility (e.g. 0.025 = 2.5% movement from initial ask/bid) */
  walkAwayPct: number;
  /** Starting asking/bid multiplier vs market price */
  initialTargetPriceMultiplier: number;
}

export interface BoardroomMessage {
  sender: 'counterparty' | 'player' | 'system';
  textTh: string;
  offerSummaryTh?: string;
}

export interface DealNegotiationSession {
  symbol: string;
  dealKind: DealKind;
  counterparty: DealCounterparty;
  targetShares: number;
  marketPriceUsd: number;
  /** Counterparty's current asking/bid price per share */
  counterpartyPriceUsd: number;
  patience: number; // 0..100
  trust: number; // 0..100
  round: number;
  maxRounds: number;
  status: 'open' | 'accepted' | 'walked_away';
  finalAgreedPriceUsd: number | null;
  agreedLockupDays?: number;
  messages: BoardroomMessage[];
}

export interface DealOfferInput {
  offerPriceUsd: number;
  tactic: NegotiationTactic;
  sweeteners: {
    allCashUpfront: boolean;
    keepChairmanSeat: boolean;
    lockup30Days: boolean;
  };
}

export function getDealCounterpartyForStock(stock: StockAsset, dealKind: DealKind): DealCounterparty {
  if (stock.sector === 'football') {
    return {
      id: 'football_chairman',
      nameTh: stock.symbol === 'SIAMFC' ? 'คุณเกรียงไกร สยามกีฬา' : 'มาร์โก รอสซี',
      roleTh: 'ประธานสโมสร & ผู้ถือหุ้นเดิม',
      firmTh: stock.nameTh,
      portraitUrl: '/src/assets/images/exec_football_chairman_1797830534401.jpg',
      personalityTh: 'หวงเกียรติยศสโมสร แต่เปิดรับทุนใหญ่ถ้าเห็นแผนปั้นทีมคว้าแชมป์',
      style: 'prestige',
      walkAwayPct: dealKind === 'block_exit_sell' ? 0.035 : dealKind === 'takeover_close' ? 0.045 : 0.025,
      initialTargetPriceMultiplier:
        dealKind === 'otc_discount_buy' ? 0.99 : dealKind === 'takeover_close' ? 1.15 : 0.91,
    };
  }
  if (stock.sector === 'thai' || stock.sector === 'realestate') {
    return {
      id: 'thai_tycoon',
      nameTh: 'เจ้าสัววรพจน์ อัครโภคิน',
      roleTh: 'ประธานกรรมการ & ผู้ถือหุ้นรายใหญ่',
      firmTh: 'Siam Capital Holdings',
      portraitUrl: '/src/assets/images/exec_thai_tycoon_1797830533622.jpg',
      personalityTh: 'เขี้ยวลากดิน ชอบเงินสดพร้อมโอนปิดดีลเร็ว และให้ค่ากับความไว้ใจ',
      style: 'tough',
      walkAwayPct: dealKind === 'block_exit_sell' ? 0.03 : dealKind === 'takeover_close' ? 0.04 : 0.028,
      initialTargetPriceMultiplier:
        dealKind === 'otc_discount_buy' ? 0.985 : dealKind === 'takeover_close' ? 1.14 : 0.90,
    };
  }
  if (stock.sector === 'tech' || stock.sector === 'auto') {
    return {
      id: 'tech_founder',
      nameTh: 'เคนจิ ลิน (Kenji Lin)',
      roleTh: 'ผู้ร่วมก่อตั้ง & Institutional Partner',
      firmTh: 'Silicon Valley Venture Desk',
      portraitUrl: '/src/assets/images/exec_tech_founder_1797830535173.jpg',
      personalityTh: 'มองวิสัยทัศน์ระยะยาว ชอบเงื่อนไข Synergy และ Lock-up ไม่ทุบหุ้น',
      style: 'pragmatic',
      walkAwayPct: dealKind === 'block_exit_sell' ? 0.04 : dealKind === 'takeover_close' ? 0.05 : 0.03,
      initialTargetPriceMultiplier:
        dealKind === 'otc_discount_buy' ? 0.985 : dealKind === 'takeover_close' ? 1.16 : 0.92,
    };
  }
  if (dealKind === 'otc_discount_buy') {
    return {
      id: 'block_broker',
      nameTh: 'อาร์เธอร์ เวนซ์ (Arthur Vance)',
      roleTh: 'Head of Dark Pool & OTC Block Desk',
      firmTh: 'Vance Private Wealth London',
      portraitUrl: '/src/assets/images/exec_block_broker_1797830535867.jpg',
      personalityTh: 'นายหน้าบิ๊กล็อตตัวจริง ให้ส่วนลด Private Placement ตามเงื่อนไข Lock-up และขนาดล็อต',
      style: 'pragmatic',
      walkAwayPct: 0.035,
      initialTargetPriceMultiplier: 0.98,
    };
  }
  return {
    id: 'wallstreet_md',
    nameTh: 'วิกตอเรีย สเตอร์ลิง (Victoria Sterling)',
    roleTh: 'Managing Director · M&A & Hedge Fund',
    firmTh: 'Sterling Partners New York',
    portraitUrl: '/src/assets/images/exec_wallstreet_md_1797830534054.jpg',
    personalityTh: 'เฉียบขาด ตรงไปตรงมา ดูตัวเลขและแรงกดดันสภาพคล่องเป็นหลัก',
    style: 'tough',
    walkAwayPct: dealKind === 'block_exit_sell' ? 0.04 : 0.045,
    initialTargetPriceMultiplier:
      dealKind === 'takeover_close' ? 1.12 : 0.92,
  };
}

export function createDealNegotiationSession(
  stock: StockAsset,
  dealKind: DealKind,
  requestedShares?: number
): DealNegotiationSession {
  const profile = getOwnershipProfile(stock);
  const counterparty = getDealCounterpartyForStock(stock, dealKind);
  const { minShares } = getMinOtcBlockShares(stock);

  let targetShares = requestedShares ?? 0;
  if (targetShares <= 0) {
    if (dealKind === 'otc_discount_buy') {
      const defaultBlock = Math.max(minShares, Math.round(profile.totalShares * 0.05));
      targetShares = Math.max(1, Math.min(profile.publicFloat, defaultBlock));
    } else if (dealKind === 'takeover_close') {
      targetShares = profile.ownedPct < 51 ? profile.sharesTo51 : profile.sharesTo100;
    } else {
      targetShares = Math.max(1, Math.round(stock.sharesOwned * 0.25));
    }
  }

  targetShares = Math.max(1, Math.round(targetShares));
  const initialPrice = Number(
    Math.max(0.01, stock.price * counterparty.initialTargetPriceMultiplier).toFixed(3)
  );

  const sharesFmt = formatCompactShares(targetShares);
  const openingLine =
    dealKind === 'otc_discount_buy'
      ? `ผมมีบิ๊กล็อต Private Placement หุ้น ${stock.symbol} จำนวน ${sharesFmt} หุ้น ราคาตลาด $${stock.price.toFixed(2)} ผมเปิดโต๊ะให้ที่ $${initialPrice.toFixed(2)} ต่อหุ้น (ติดสัญญา Lock-up ขั้นต่ำ ${OTC_BASE_LOCKUP_DAYS} วัน และค่าที่ปรึกษา 0.5%) คุณจะยื่นข้อเสนอเท่าไหร่?`
      : dealKind === 'takeover_close'
      ? `การรวบหุ้น ${stock.symbol} อีก ${sharesFmt} หุ้นเพื่อยึดอำนาจบริหารต้องมีส่วนเพิ่มค่าอำนาจควบคุม (Control Premium) บอร์ดของเราเปิดราคาขายที่ $${initialPrice.toFixed(2)} ต่อหุ้น เสนอเงื่อนไขและราคาของคุณมาได้เลย`
      : `กองทุนของเราพร้อมรับซื้อหุ้น ${stock.symbol} ล็อตใหญ่ ${sharesFmt} หุ้นนอกกระดานเพื่อไม่ให้คุณต้องเททุบตลาดเอง แต่ตามหลักสภาพคล่องต้องมีส่วนลดรับซื้อ เราเปิดบิดที่ $${initialPrice.toFixed(2)} ต่อหุ้น`;

  return {
    symbol: stock.symbol,
    dealKind,
    counterparty,
    targetShares,
    marketPriceUsd: stock.price,
    counterpartyPriceUsd: initialPrice,
    patience: 85,
    trust: 55,
    round: 1,
    maxRounds: 5,
    status: 'open',
    finalAgreedPriceUsd: null,
    agreedLockupDays: dealKind === 'otc_discount_buy' ? OTC_BASE_LOCKUP_DAYS : 0,
    messages: [
      {
        sender: 'counterparty',
        textTh: openingLine,
        offerSummaryTh: `ราคาเปิดโต๊ะ: $${initialPrice.toFixed(2)} / หุ้น (รวม $${Math.round(initialPrice * targetShares).toLocaleString('en-US')})`,
      },
    ],
  };
}

/**
 * Evaluates a player's structured boardroom offer (price + tactic + sweeteners) and produces
 * an authentic counter-offer, acceptance, or walk-out response under realistic M&A / OTC economics.
 */
export function submitDealOffer(
  session: DealNegotiationSession,
  input: DealOfferInput
): DealNegotiationSession {
  if (session.status !== 'open') return session;

  const isBuying = session.dealKind !== 'block_exit_sell';
  const mkt = Math.max(0.01, session.marketPriceUsd);
  const offer = Math.max(0.01, Number(input.offerPriceUsd.toFixed(3)));

  // Sweetener bonus widens counterparty's negotiation flexibility realistically
  let sweetenerEdge = 0;
  let trustDelta = 0;
  if (input.sweeteners.allCashUpfront) {
    sweetenerEdge += 0.012;
    trustDelta += 8;
  }
  if (input.sweeteners.keepChairmanSeat) {
    sweetenerEdge += session.counterparty.style === 'prestige' ? 0.016 : 0.008;
    trustDelta += session.counterparty.style === 'prestige' ? 12 : 5;
  }
  if (input.sweeteners.lockup30Days) {
    sweetenerEdge += session.counterparty.style === 'pragmatic' ? 0.015 : 0.01;
    trustDelta += 7;
  }

  // Tactic modifiers
  let tacticEdge = 0;
  let patiencePenalty = 14;
  let playerPitchText = '';
  switch (input.tactic) {
    case 'all_cash_fast':
      tacticEdge = 0.006;
      patiencePenalty = 12;
      playerPitchText = `ปิดจบด้วยเงินสดวันนี้เลยที่ $${offer.toFixed(2)}/หุ้น ไม่มีเงื่อนไขซับซ้อน`;
      break;
    case 'liquidity_pressure':
      tacticEdge = session.dealKind === 'otc_discount_buy' ? 0.012 : 0.004;
      patiencePenalty = 22;
      trustDelta -= 6;
      playerPitchText = `ตลาดข้างนอกกำลังตึง ถ้าคุณไม่ปล่อยล็อตนี้ให้ผมที่ $${offer.toFixed(2)}/หุ้น โอกาสปิดยอดจะยากกว่านี้`;
      break;
    case 'strategic_synergy':
      tacticEdge = 0.008;
      patiencePenalty = 10;
      trustDelta += 8;
      playerPitchText = `เราไม่ได้มาเก็งกำไรสั้น ผมจะอัดฉีดขยายธุรกิจร่วมกัน ขอปิดดีลที่ $${offer.toFixed(2)}/หุ้น`;
      break;
    case 'final_ultimatum':
      tacticEdge = 0.014;
      patiencePenalty = 36;
      trustDelta -= 10;
      playerPitchText = `นี่คือข้อเสนอสุดท้ายของผม $${offer.toFixed(2)}/หุ้น ตกลงตอนนี้หรือผมเดินออกจากห้อง`;
      break;
  }

  // Compute counterparty's true realistic reservation floor/ceiling by deal type:
  // - otc_discount_buy: Private Placement discount strictly capped at 6% below market (>= 0.94x)
  // - takeover_close:   M&A Control Premium strictly >= +4% above market (>= 1.04x)
  // - block_exit_sell:  Institutional liquidity discount strictly <= -2% below market (<= 0.98x)
  const totalFlex = session.counterparty.walkAwayPct + sweetenerEdge + tacticEdge;
  let reservationPrice: number;
  if (session.dealKind === 'otc_discount_buy') {
    const maxDiscount = Math.min(0.06, totalFlex);
    reservationPrice = Number((mkt * (1 - maxDiscount)).toFixed(3));
  } else if (session.dealKind === 'takeover_close') {
    const basePremium = Math.max(0.08, session.counterparty.initialTargetPriceMultiplier - 1);
    const minPremium = Math.max(0.04, basePremium - totalFlex);
    reservationPrice = Number((mkt * (1 + minPremium)).toFixed(3));
  } else {
    // block_exit_sell: counterparty starts at ~0.90-0.92 and will NEVER bid above 0.98 of market!
    const maxBidMult = Math.min(0.98, session.counterparty.initialTargetPriceMultiplier + totalFlex);
    reservationPrice = Number((mkt * maxBidMult).toFixed(3));
  }

  const nextTrust = Math.max(0, Math.min(100, session.trust + trustDelta));
  const playerMsg: BoardroomMessage = {
    sender: 'player',
    textTh: playerPitchText,
    offerSummaryTh: `ยื่นเสนอ $${offer.toFixed(2)} / หุ้น (${(((offer - mkt) / mkt) * 100).toFixed(1)}% เทียบกระดาน)`,
  };

  // Check if offer is immediately acceptable
  const isAcceptable = isBuying ? offer >= reservationPrice : offer <= reservationPrice;
  if (isAcceptable) {
    const agreedLockupDays =
      session.dealKind === 'otc_discount_buy'
        ? input.sweeteners.lockup30Days
          ? OTC_EXTENDED_LOCKUP_DAYS
          : OTC_BASE_LOCKUP_DAYS
        : 0;
    const lockNote =
      agreedLockupDays > 0 ? ` (ติด Lock-up ${agreedLockupDays} วัน)` : '';
    const signedMsg: BoardroomMessage = {
      sender: 'counterparty',
      textTh: `ตกลงครับ เงื่อนไขของคุณชัดเจนและเป็นมืออาชีพมาก ผมเซ็นอนุมัติสัญญาโอนหุ้น ${session.targetShares.toLocaleString('en-US')} หุ้นที่ราคา $${offer.toFixed(2)} ต่อหุ้นทันที${lockNote}!`,
      offerSummaryTh: `ปิดดีลสำเร็จ · มูลค่ารวม $${Math.round(offer * session.targetShares).toLocaleString('en-US')}`,
    };
    return {
      ...session,
      status: 'accepted',
      finalAgreedPriceUsd: offer,
      agreedLockupDays,
      counterpartyPriceUsd: offer,
      trust: Math.min(100, nextTrust + 12),
      messages: [...session.messages, playerMsg, signedMsg],
    };
  }

  // Insult gap -> harsher patience drain
  const gapFrac = Math.abs(offer - reservationPrice) / mkt;
  const insultExtraDrain = gapFrac > 0.10 ? 28 : gapFrac > 0.05 ? 14 : 0;
  const nextPatience = Math.max(0, session.patience - patiencePenalty - insultExtraDrain);
  const nextRound = session.round + 1;

  if (nextPatience <= 0 || nextRound > session.maxRounds || input.tactic === 'final_ultimatum') {
    const walkMsg: BoardroomMessage = {
      sender: 'counterparty',
      textTh: `เสียเวลาเปล่าครับ ราคา $${offer.toFixed(2)} ห่างจากมูลค่าที่บอร์ดรับได้เกินไป ผมขอปิดการเจรจาเพียงเท่านี้`,
      offerSummaryTh: 'การเจรจาล่ม (Counterparty เดินออกจากห้องประชุม)',
    };
    return {
      ...session,
      round: nextRound,
      patience: 0,
      trust: Math.max(0, nextTrust - 15),
      status: 'walked_away',
      messages: [...session.messages, playerMsg, walkMsg],
    };
  }

  // Realistic counter-offer: move 45% closer to reservation price without giving away the whole floor immediately
  const rawCounter =
    session.counterpartyPriceUsd +
    (reservationPrice - session.counterpartyPriceUsd) * (0.42 + (nextTrust / 100) * 0.18);
  const nextCounterPrice = Number(
    (isBuying ? Math.max(reservationPrice, rawCounter) : Math.min(reservationPrice, rawCounter)).toFixed(3)
  );

  const counterText = isBuying
    ? `ข้อเสนอ $${offer.toFixed(2)} ยังต่ำเกินไปสำหรับล็อตระดับนี้ แต่เห็นแก่ความจริงจังของคุณ ผมยอมถอยลงมาให้สุดๆ ที่ $${nextCounterPrice.toFixed(2)} ต่อหุ้น ถ้ารับได้เราเซ็นสัญญาเลย`
    : `ราคา $${offer.toFixed(2)} แพงเกินกว่าที่คณะกรรมการลงทุนจะอนุมัติได้ ผมปรับข้อเสนอขึ้นให้เป็น $${nextCounterPrice.toFixed(2)} ต่อหุ้น นี่คือตัวเลขที่สมเหตุสมผลที่สุดแล้ว`;

  return {
    ...session,
    round: nextRound,
    patience: nextPatience,
    trust: nextTrust,
    counterpartyPriceUsd: nextCounterPrice,
    messages: [
      ...session.messages,
      playerMsg,
      {
        sender: 'counterparty',
        textTh: counterText,
        offerSummaryTh: `ข้อเสนอสวนกลับ: $${nextCounterPrice.toFixed(2)} / หุ้น (${(((nextCounterPrice - mkt) / mkt) * 100).toFixed(1)}%)`,
      },
    ],
  };
}

/**
 * Settles an accepted Boardroom OTC Deal onto the stock & player cash with real institutional rules:
 * 0.5% advisory fee, 3-day cooldown, minimum block size, and enforced lock-up on discounted placements.
 */
export function settleAcceptedOtcDeal(
  stock: StockAsset,
  session: DealNegotiationSession,
  playerCashUsd: number,
  rng: () => number = Math.random,
  currentDay = 1
): {
  ok: boolean;
  reasonTh?: string;
  updatedStock: StockAsset;
  cashDeltaUsd: number;
  advisoryFeeUsd?: number;
  summaryTh: string;
} {
  if (session.status !== 'accepted' || !session.finalAgreedPriceUsd) {
    return { ok: false, reasonTh: 'ดีลยังไม่ได้รับการเซ็นอนุมัติ', updatedStock: stock, cashDeltaUsd: 0, summaryTh: '' };
  }
  if (
    stock.lastOtcDealDay !== undefined &&
    currentDay - stock.lastOtcDealDay < OTC_DEAL_COOLDOWN_DAYS
  ) {
    const daysLeft = OTC_DEAL_COOLDOWN_DAYS - (currentDay - stock.lastOtcDealDay);
    return {
      ok: false,
      reasonTh: `ดีล OTC ของ ${stock.symbol} ติดคูลดาวน์กฎตลาด (รออีก ${daysLeft} วัน)`,
      updatedStock: stock,
      cashDeltaUsd: 0,
      summaryTh: '',
    };
  }

  const price = session.finalAgreedPriceUsd;
  const qty = session.targetShares;
  const totalShares = Math.max(1, stock.totalShares ?? 100000);

  if (session.dealKind === 'block_exit_sell') {
    const unlockedOwned = getUnlockedOwnedShares(stock, currentDay);
    if (unlockedOwned <= 0) {
      return {
        ok: false,
        reasonTh: `หุ้น ${stock.symbol} ของคุณติดสัญญา Lock-up ห้ามขายจนถึงวันที่ ${stock.lockupUntilDay ?? currentDay}`,
        updatedStock: stock,
        cashDeltaUsd: 0,
        summaryTh: '',
      };
    }
    const actualSell = Math.min(unlockedOwned, qty);
    if (actualSell <= 0) {
      return { ok: false, reasonTh: 'คุณไม่มีหุ้นที่ปลดล็อกเพียงพอสำหรับปิดดีลขาย', updatedStock: stock, cashDeltaUsd: 0, summaryTh: '' };
    }
    const grossProceeds = actualSell * price;
    const advisoryFeeUsd = Math.round(grossProceeds * OTC_ADVISORY_FEE_RATE * 100) / 100;
    const netProceeds = Math.max(0, Math.round((grossProceeds - advisoryFeeUsd) * 100) / 100);
    const nextOwned = Number(Math.max(0, stock.sharesOwned - actualSell).toFixed(4));
    const nextPrice = Number(Math.max(0.01, stock.price * 0.99).toFixed(3));
    const updatedStock: StockAsset = {
      ...stock,
      price: nextPrice,
      sharesOwned: nextOwned < 0.001 ? 0 : nextOwned,
      publicFloat: Number(Math.min(totalShares, totalShares - nextOwned).toFixed(4)),
      lastOtcDealDay: currentDay,
      history: [...stock.history, nextPrice].slice(-120),
      ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.2),
    };
    return {
      ok: true,
      updatedStock,
      cashDeltaUsd: netProceeds,
      advisoryFeeUsd,
      summaryTh: `ปิดดีล OTC ขาย ${stock.symbol} ${actualSell.toLocaleString('en-US')} หุ้น ที่ $${price.toFixed(2)} (หักค่าที่ปรึกษา 0.5%) รับสุทธิ +$${Math.round(netProceeds).toLocaleString('en-US')}`,
    };
  }

  // Buy OTC Block or Takeover Close
  const maxAvail = Math.max(0, stock.publicFloat ?? totalShares - stock.sharesOwned);
  const actualBuy = Math.min(maxAvail, qty);
  if (actualBuy <= 0) {
    return { ok: false, reasonTh: 'ไม่มีหุ้นเหลือในตลาดให้ซื้อเพิ่มแล้ว', updatedStock: stock, cashDeltaUsd: 0, summaryTh: '' };
  }

  // Enforce institutional minimum block size on Private Placement (unless sweeping all remaining float)
  const { minShares, minNotionalUsd } = getMinOtcBlockShares(stock);
  if (session.dealKind === 'otc_discount_buy' && actualBuy < minShares && actualBuy < maxAvail) {
    return {
      ok: false,
      reasonTh: `บิ๊กล็อต OTC ต้องมีมูลค่าขั้นต่ำ $${minNotionalUsd.toLocaleString('en-US')} (${minShares.toLocaleString('en-US')} หุ้น)`,
      updatedStock: stock,
      cashDeltaUsd: 0,
      summaryTh: '',
    };
  }

  const grossCost = actualBuy * price;
  const advisoryFeeUsd = Math.round(grossCost * OTC_ADVISORY_FEE_RATE * 100) / 100;
  const totalCost = Math.round((grossCost + advisoryFeeUsd) * 100) / 100;

  if (playerCashUsd < totalCost) {
    return {
      ok: false,
      reasonTh: `เงินสดไม่พอปิดดีล (ต้องการ $${Math.round(totalCost).toLocaleString('en-US')} รวมค่าที่ปรึกษา 0.5%)`,
      updatedStock: stock,
      cashDeltaUsd: 0,
      summaryTh: '',
    };
  }

  const nextOwned = Number(Math.min(totalShares, stock.sharesOwned + actualBuy).toFixed(4));
  const nextFloat = Number(Math.max(0, totalShares - nextOwned).toFixed(4));
  const isCornered = nextFloat <= Math.max(0.5, totalShares * 0.001);
  const nextAvgCost =
    nextOwned > 0 ? Number(((stock.sharesOwned * stock.avgCost + totalCost) / nextOwned).toFixed(3)) : price;

  // Private Placement discount buys do NOT magically pump market price; only Takeover Close lifts modestly (capped at offer price)
  let nextPrice = stock.price;
  if (session.dealKind === 'takeover_close') {
    const takeoverLift = isCornered ? 1.04 : nextOwned / totalShares >= 0.51 ? 1.025 : 1.01;
    nextPrice = Number(Math.min(price, stock.price * takeoverLift).toFixed(3));
  }

  // Enforce real Lock-Up period on discounted OTC Private Placement shares
  const existingActiveLocked =
    (stock.lockedShares ?? 0) > 0 && (stock.lockupUntilDay ?? 0) > currentDay
      ? stock.lockedShares ?? 0
      : 0;
  const lockDays =
    session.dealKind === 'otc_discount_buy'
      ? Math.max(OTC_BASE_LOCKUP_DAYS, session.agreedLockupDays ?? OTC_BASE_LOCKUP_DAYS)
      : 0;
  const nextLockedShares =
    lockDays > 0 ? Number((existingActiveLocked + actualBuy).toFixed(4)) : existingActiveLocked;
  const nextLockupUntilDay =
    lockDays > 0 ? Math.max(stock.lockupUntilDay ?? 0, currentDay + lockDays) : stock.lockupUntilDay;

  const updatedStock: StockAsset = {
    ...stock,
    price: nextPrice,
    sharesOwned: isCornered ? totalShares : nextOwned,
    publicFloat: isCornered ? 0 : nextFloat,
    avgCost: nextAvgCost,
    lockedShares: nextLockedShares,
    lockupUntilDay: nextLockupUntilDay,
    lastOtcDealDay: currentDay,
    pentUpDemand: isCornered ? Math.min(100, (stock.pentUpDemand ?? 20) + 20) : stock.pentUpDemand,
    history: [...stock.history, nextPrice].slice(-120),
    ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.3),
  };

  const lockInfo = lockDays > 0 ? ` · ติด Lock-up ${lockDays} วัน (ถึงวันที่ ${nextLockupUntilDay})` : '';
  return {
    ok: true,
    updatedStock,
    cashDeltaUsd: -totalCost,
    advisoryFeeUsd,
    summaryTh: `ปิดดีล OTC ซื้อ ${stock.symbol} ${actualBuy.toLocaleString('en-US')} หุ้น ที่ $${price.toFixed(2)} (+ค่าที่ปรึกษา 0.5%)${lockInfo}`,
  };
}

// ---------------------------------------------------------------------------
// CEO COMMAND STUDIO: CARS, REAL ESTATE, TECH/SET PRODUCTS, CORPORATE FINANCE & FOOTBALL CLUBS
// ---------------------------------------------------------------------------

export interface CarDesignInput {
  modelNameTh: string;
  bodyStyle: 'compact' | 'sedan' | 'ev_sedan' | 'coupe' | 'suv' | 'pickup' | 'supercar';
  fuelType: 'gasoline' | 'hybrid' | 'ev';
  drivetrain: 'fwd' | 'rwd' | 'awd';
  horsepower: number; // 180..1800
  weightKg: number; // 1100..2600
  downforce: number; // 20..100
  colorHex: string;
  retailPriceThb: number;
}

export function launchCustomCarModel(
  stock: StockAsset,
  design: CarDesignInput,
  currentDay: number,
  rng: () => number = Math.random
): {
  ok: boolean;
  updatedStock: StockAsset;
  product: CompanyProductRecord | null;
  devCostUsd: number;
  summaryTh: string;
} {
  if (
    stock.lastProductLaunchDay !== undefined &&
    currentDay - stock.lastProductLaunchDay < CEO_LAUNCH_COOLDOWN_DAYS
  ) {
    const left = CEO_LAUNCH_COOLDOWN_DAYS - (currentDay - stock.lastProductLaunchDay);
    return {
      ok: false,
      updatedStock: stock,
      product: null,
      devCostUsd: 0,
      summaryTh: `สายการผลิตกำลังพัฒนาโมเดลล่าสุดอยู่ (รอเปิดตัวรุ่นใหม่ได้ในอีก ${left} วัน)`,
    };
  }

  const rdBonus = (stock.rdLevel ?? 1) * 5;
  const powerToWeight = (design.horsepower / Math.max(900, design.weightKg)) * 100;
  const qualityScore = Math.max(
    45,
    Math.min(99, Math.round(52 + powerToWeight * 0.42 + design.downforce * 0.18 + rdBonus))
  );
  const topSpeed = Math.max(36, Math.min(74, Math.round(32 + design.horsepower * 0.024 + (design.bodyStyle === 'supercar' ? 8 : 0))));
  const torqueNm = Math.round(design.horsepower * (design.fuelType === 'ev' ? 1.45 : 1.15));
  const retailUsd = Math.max(8000, Math.min(2_500_000, Math.round(design.retailPriceThb / 35)));
  const mktCap = stock.price * Math.max(1, stock.totalShares ?? 100000);
  const devCostUsd = Math.round(
    Math.max(150_000 + design.horsepower * 200 + design.downforce * 1000, Math.min(18_000_000, mktCap * 0.0005))
  );
  const projectedQtrRevUsd = Math.round(Math.min(devCostUsd * 4.5, retailUsd * (80 + qualityScore * 2.5)));

  const product: CompanyProductRecord = {
    id: `car_${stock.symbol}_${currentDay}_${Math.floor(rng() * 9999)}`,
    nameTh: design.modelNameTh.trim() || `${stock.symbol} Prototype GT`,
    category: 'car',
    launchedDay: currentDay,
    retailPriceUsd: retailUsd,
    quarterlyRevenueUsd: projectedQtrRevUsd,
    qualityScore,
    specSummaryTh: `${design.horsepower} HP · ${design.weightKg} kg · Downforce ${design.downforce} · ${design.fuelType.toUpperCase()}`,
    carBlueprint: {
      bodyStyle: design.bodyStyle,
      horsepower: design.horsepower,
      torqueNm,
      weightKg: design.weightKg,
      topSpeed,
      downforce: design.downforce,
      fuelType: design.fuelType,
      drivetrain: design.drivetrain,
      colorHex: design.colorHex,
    },
  };

  const profitBoost = Math.round(projectedQtrRevUsd * 0.18);
  const fairLift = 1 + Math.min(0.08, 0.02 + Math.max(0, qualityScore - 55) * 0.0014);
  const nextFair = Number(((stock.fairValue ?? stock.price) * fairLift).toFixed(3));
  const nextPrice = Number((stock.price * (1 + (fairLift - 1) * 0.6)).toFixed(3));

  const updatedStock: StockAsset = {
    ...stock,
    price: nextPrice,
    fairValue: nextFair,
    lastProductLaunchDay: currentDay,
    quarterlyProfitUsd: (stock.quarterlyProfitUsd ?? 500000) + profitBoost,
    customProducts: [product, ...(stock.customProducts ?? [])].slice(0, 12),
    history: [...stock.history, nextPrice].slice(-120),
    ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.5),
  };

  return {
    ok: true,
    updatedStock,
    product,
    devCostUsd,
    summaryTh: `เปิดตัวรถรุ่น "${product.nameTh}" (${design.horsepower} แรงม้า) คะแนนรีวิว ${qualityScore}/100 · หุ้น ${stock.symbol} ตอบรับบวก!`,
  };
}

export interface RealEstateProjectInput {
  projectNameTh: string;
  propertyType: 'townhome' | 'house' | 'condo' | 'villa' | 'mansion';
  districtTh: string;
  units: number;
  luxuryGrade: 1 | 2 | 3; // 1 Standard, 2 Premium, 3 Ultra-Luxury
  unitPriceThb: number;
}

export function launchRealEstateProject(
  stock: StockAsset,
  input: RealEstateProjectInput,
  currentDay: number,
  rng: () => number = Math.random
): {
  ok: boolean;
  updatedStock: StockAsset;
  product: CompanyProductRecord | null;
  devCostUsd: number;
  presaleProfitUsd: number;
  summaryTh: string;
} {
  if (
    stock.lastProductLaunchDay !== undefined &&
    currentDay - stock.lastProductLaunchDay < CEO_LAUNCH_COOLDOWN_DAYS
  ) {
    const left = CEO_LAUNCH_COOLDOWN_DAYS - (currentDay - stock.lastProductLaunchDay);
    return {
      ok: false,
      updatedStock: stock,
      product: null,
      devCostUsd: 0,
      presaleProfitUsd: 0,
      summaryTh: `โครงการอสังหาฯ ล่าสุดยังอยู่ระหว่างก่อสร้าง (รอเปิดโครงการใหม่ได้ในอีก ${left} วัน)`,
    };
  }

  const units = Math.max(1, Math.min(120, Math.round(input.units)));
  const unitPriceThb = Math.max(1_500_000, Math.min(65_000_000, Math.round(input.unitPriceThb)));
  const unitUsd = Math.round(unitPriceThb / 35);

  // Price-elasticity demand model: overpricing above grade benchmark lowers sell-through rate
  const benchmarkThb = input.luxuryGrade === 3 ? 22_000_000 : input.luxuryGrade === 2 ? 10_000_000 : 4_000_000;
  const priceRatio = unitPriceThb / benchmarkThb;
  const sellThrough = Math.max(
    0.3,
    Math.min(0.95, 0.88 - Math.max(0, priceRatio - 1.25) * 0.25 + (stock.marketingLevel ?? 1) * 0.015)
  );
  const benchmarkUnitUsd = Math.round(benchmarkThb / 35);
  // Real upfront land + construction capital (~68% of benchmark build value)
  const devCostUsd = Math.max(
    120_000,
    Math.min(40_000_000, Math.round(benchmarkUnitUsd * units * 0.68))
  );
  const realizedSalesUsd = Math.round(unitUsd * units * sellThrough);
  const netProfitUsd = Math.round(realizedSalesUsd - devCostUsd);
  const presaleProfitUsd = Math.max(0, netProfitUsd);
  const qualityScore = Math.min(98, 58 + input.luxuryGrade * 12 + (stock.rdLevel ?? 1) * 3);

  const product: CompanyProductRecord = {
    id: `re_${stock.symbol}_${currentDay}_${Math.floor(rng() * 9999)}`,
    nameTh: input.projectNameTh.trim() || `โครงการ ${input.districtTh} Residence`,
    category: 'realestate',
    launchedDay: currentDay,
    retailPriceUsd: unitUsd,
    quarterlyRevenueUsd: Math.round(realizedSalesUsd * 0.35),
    qualityScore,
    specSummaryTh: `${input.propertyType.toUpperCase()} · ${units} ยูนิต (จอง ${Math.round(sellThrough * 100)}%) · โซน${input.districtTh}`,
  };

  const fairLift = netProfitUsd > 0 ? 1 + Math.min(0.07, 0.018 + input.luxuryGrade * 0.014) : 0.985;
  const nextFair = Number(((stock.fairValue ?? stock.price) * fairLift).toFixed(3));
  const nextPrice = Number((stock.price * (1 + (fairLift - 1) * 0.55)).toFixed(3));

  const updatedStock: StockAsset = {
    ...stock,
    price: nextPrice,
    fairValue: nextFair,
    lastProductLaunchDay: currentDay,
    quarterlyProfitUsd: Math.max(0, (stock.quarterlyProfitUsd ?? 250000) + presaleProfitUsd),
    customProducts: [product, ...(stock.customProducts ?? [])].slice(0, 12),
    history: [...stock.history, nextPrice].slice(-120),
    ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.4),
  };

  return {
    ok: true,
    updatedStock,
    product,
    devCostUsd,
    presaleProfitUsd,
    summaryTh:
      netProfitUsd >= 0
        ? `ลงทุนสร้าง "${product.nameTh}" งบ -$${devCostUsd.toLocaleString('en-US')} · ยอดจอง ${Math.round(sellThrough * 100)}% ทำกำไรเข้าบริษัท +$${presaleProfitUsd.toLocaleString('en-US')} (รับผ่านปันผล)`
        : `ลงทุนสร้าง "${product.nameTh}" งบ -$${devCostUsd.toLocaleString('en-US')} แต่ตั้งราคาสูงเกินตลาด (จองเพียง ${Math.round(sellThrough * 100)}%)`,
  };
}

export function launchSectorFlagshipProduct(
  stock: StockAsset,
  productNameTh: string,
  budgetTier: 'standard' | 'flagship' | 'moonshot',
  currentDay: number,
  rng: () => number = Math.random
): {
  ok: boolean;
  updatedStock: StockAsset;
  product: CompanyProductRecord | null;
  costUsd: number;
  summaryTh: string;
} {
  if (
    stock.lastProductLaunchDay !== undefined &&
    currentDay - stock.lastProductLaunchDay < CEO_LAUNCH_COOLDOWN_DAYS
  ) {
    const left = CEO_LAUNCH_COOLDOWN_DAYS - (currentDay - stock.lastProductLaunchDay);
    return {
      ok: false,
      updatedStock: stock,
      product: null,
      costUsd: 0,
      summaryTh: `ทีมผลิตภัณฑ์กำลังทำตลาดรุ่นล่าสุด (รอเปิดตัวโปรดักส์ใหม่ได้ในอีก ${left} วัน)`,
    };
  }

  const mktCap = stock.price * (stock.totalShares ?? 100000);
  const costFrac = budgetTier === 'moonshot' ? 0.012 : budgetTier === 'flagship' ? 0.006 : 0.0025;
  const costUsd = Math.max(25_000, Math.min(25_000_000, Math.round(mktCap * costFrac)));
  const successRoll = rng() + (stock.rdLevel ?? 1) * 0.035;
  const isBreakout = budgetTier === 'moonshot' ? successRoll > 0.48 : successRoll > 0.30;
  const qualityScore = isBreakout ? Math.min(99, Math.round(74 + rng() * 22)) : Math.round(46 + rng() * 20);
  const lift = isBreakout
    ? budgetTier === 'moonshot'
      ? 1.11
      : budgetTier === 'flagship'
      ? 1.06
      : 1.03
    : 0.965;

  const categoryMap: Record<string, CompanyProductRecord['category']> = {
    tech: 'chip',
    thai: 'retail',
    volatile: 'pharma',
  };

  const product: CompanyProductRecord = {
    id: `prod_${stock.symbol}_${currentDay}_${Math.floor(rng() * 9999)}`,
    nameTh: productNameTh.trim() || `${stock.symbol} Next-Gen Edition`,
    category: categoryMap[stock.sector] ?? 'device',
    launchedDay: currentDay,
    retailPriceUsd: Math.round(costUsd * 0.08),
    quarterlyRevenueUsd: Math.round(costUsd * (isBreakout ? 2.4 : 0.9)),
    qualityScore,
    specSummaryTh: isBreakout
      ? `ยอดขายโดดเด่น (${budgetTier.toUpperCase()}) · เรตติ้ง ${qualityScore}/100`
      : `เปิดตัวระดับปานกลาง · เรตติ้ง ${qualityScore}/100`,
  };

  const nextFair = Number(((stock.fairValue ?? stock.price) * lift).toFixed(3));
  const nextPrice = Number((stock.price * (1 + (lift - 1) * 0.65)).toFixed(3));

  const updatedStock: StockAsset = {
    ...stock,
    price: nextPrice,
    fairValue: nextFair,
    lastProductLaunchDay: currentDay,
    quarterlyProfitUsd: (stock.quarterlyProfitUsd ?? 400000) + Math.round(product.quarterlyRevenueUsd * 0.22),
    customProducts: [product, ...(stock.customProducts ?? [])].slice(0, 12),
    history: [...stock.history, nextPrice].slice(-120),
    ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.5),
  };

  return {
    ok: true,
    updatedStock,
    product,
    costUsd,
    summaryTh: isBreakout
      ? `🚀 โปรดักส์ "${product.nameTh}" ตอบรับดีเยี่ยม! ดันราคา ${stock.symbol} +${((lift - 1) * 65).toFixed(1)}%`
      : `เปิดตัว "${product.nameTh}" ยอดขายต่ำกว่าคาดเล็กน้อย (${qualityScore}/100)`,
  };
}

export type CorporateFinanceAction = 'special_dividend' | 'share_buyback' | 'upgrade_rd' | 'marketing_blitz' | 'toggle_privatize';

export function executeCorporateFinanceAction(
  stock: StockAsset,
  action: CorporateFinanceAction,
  rng: () => number = Math.random,
  currentDay = 1
): {
  ok: boolean;
  updatedStock: StockAsset;
  cashDeltaUsd: number;
  summaryTh: string;
} {
  const profile = getOwnershipProfile(stock);
  const mktCap = stock.price * profile.totalShares;
  const realProfitPool = Math.max(0, Math.round(stock.quarterlyProfitUsd ?? 0));

  switch (action) {
    case 'special_dividend': {
      if (
        stock.lastDividendDay !== undefined &&
        currentDay - stock.lastDividendDay < CEO_DIVIDEND_COOLDOWN_DAYS
      ) {
        const left = CEO_DIVIDEND_COOLDOWN_DAYS - (currentDay - stock.lastDividendDay);
        return {
          ok: false,
          updatedStock: stock,
          cashDeltaUsd: 0,
          summaryTh: `จ่ายปันผลพิเศษไปแล้ว (รอครบไตรมาสในอีก ${left} วัน)`,
        };
      }
      if (realProfitPool < 10_000) {
        return {
          ok: false,
          updatedStock: stock,
          cashDeltaUsd: 0,
          summaryTh: `กำไรสะสมบริษัท ${stock.symbol} ไม่เพียงพอจ่ายปันผล (ต้องมีอย่างน้อย $10,000)`,
        };
      }
      const totalDividendUsd = Math.round(realProfitPool * 0.40);
      const playerPayoutUsd = Math.round(totalDividendUsd * (profile.ownedPct / 100));
      // Realistic ex-dividend price adjustment (cash leaving company reduces equity value per share)
      const divPerShare = totalDividendUsd / Math.max(1, profile.totalShares);
      const nextPrice = Number(Math.max(0.01, stock.price - divPerShare).toFixed(3));
      const nextFair = Number(Math.max(0.01, (stock.fairValue ?? stock.price) - divPerShare).toFixed(3));
      const updatedStock: StockAsset = {
        ...stock,
        price: nextPrice,
        fairValue: nextFair,
        quarterlyProfitUsd: Math.max(0, realProfitPool - totalDividendUsd),
        lastDividendDay: currentDay,
        history: [...stock.history, nextPrice].slice(-120),
        ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.0),
      };
      return {
        ok: true,
        updatedStock,
        cashDeltaUsd: playerPayoutUsd,
        summaryTh: `อนุมัติปันผลพิเศษ ${stock.symbol} (XD -$${divPerShare.toFixed(2)}/หุ้น) รับเงินสดตามสัดส่วน +$${playerPayoutUsd.toLocaleString('en-US')}`,
      };
    }
    case 'share_buyback': {
      if (
        stock.lastBuybackDay !== undefined &&
        currentDay - stock.lastBuybackDay < CEO_BUYBACK_COOLDOWN_DAYS
      ) {
        const left = CEO_BUYBACK_COOLDOWN_DAYS - (currentDay - stock.lastBuybackDay);
        return {
          ok: false,
          updatedStock: stock,
          cashDeltaUsd: 0,
          summaryTh: `โครงการซื้อหุ้นคืน (Buyback) ติดคูลดาวน์ (รออีก ${left} วัน)`,
        };
      }
      if (profile.publicFloat < 1) {
        return {
          ok: false,
          updatedStock: stock,
          cashDeltaUsd: 0,
          summaryTh: `ไม่มีหุ้นสาธารณะเหลือในตลาดให้ซื้อคืนแล้ว`,
        };
      }
      const buybackBudgetUsd = Math.round(realProfitPool * 0.50);
      const retireShares = Math.min(
        Math.floor(profile.publicFloat),
        Math.floor(buybackBudgetUsd / Math.max(0.01, stock.price))
      );
      if (buybackBudgetUsd < 10_000 || retireShares < 1) {
        return {
          ok: false,
          updatedStock: stock,
          cashDeltaUsd: 0,
          summaryTh: `กำไรสะสมบริษัทไม่พอตั้งงบซื้อหุ้นคืน (งบปัจจุบัน $${buybackBudgetUsd.toLocaleString('en-US')})`,
        };
      }
      const actualSpentUsd = Math.round(retireShares * stock.price);
      const nextTotal = Math.max(stock.sharesOwned, profile.totalShares - retireShares);
      const nextFloat = Math.max(0, nextTotal - stock.sharesOwned);
      const epsAccretion = Math.min(0.06, Math.max(0.005, profile.totalShares / Math.max(1, nextTotal) - 1));
      const nextFair = Number(((stock.fairValue ?? stock.price) * (1 + epsAccretion)).toFixed(3));
      const nextPrice = Number((stock.price * (1 + epsAccretion * 0.85)).toFixed(3));
      return {
        ok: true,
        updatedStock: {
          ...stock,
          totalShares: nextTotal,
          publicFloat: nextFloat,
          quarterlyProfitUsd: Math.max(0, realProfitPool - actualSpentUsd),
          lastBuybackDay: currentDay,
          fairValue: nextFair,
          price: nextPrice,
          pentUpDemand: Math.min(100, (stock.pentUpDemand ?? 0) + 6),
          history: [...stock.history, nextPrice].slice(-120),
          ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.3),
        },
        cashDeltaUsd: 0,
        summaryTh: `บริษัท ${stock.symbol} ใช้กำไรสะสม $${actualSpentUsd.toLocaleString('en-US')} ซื้อหุ้นคืน ${retireShares.toLocaleString('en-US')} หุ้น (+${(epsAccretion * 85).toFixed(2)}%)`,
      };
    }
    case 'upgrade_rd': {
      const currentRd = stock.rdLevel ?? 1;
      if (currentRd >= 10) {
        return {
          ok: false,
          updatedStock: stock,
          cashDeltaUsd: 0,
          summaryTh: `ศูนย์วิจัย R&D ${stock.symbol} อยู่ที่ระดับสูงสุด (Lv.10) แล้ว`,
        };
      }
      if (stock.lastRdDay !== undefined && currentDay - stock.lastRdDay < CEO_UPGRADE_COOLDOWN_DAYS) {
        const left = CEO_UPGRADE_COOLDOWN_DAYS - (currentDay - stock.lastRdDay);
        return {
          ok: false,
          updatedStock: stock,
          cashDeltaUsd: 0,
          summaryTh: `อยู่ระหว่างก่อสร้างศูนย์วิจัย R&D (อัปเกรดรอบถัดไปได้ในอีก ${left} วัน)`,
        };
      }
      const nextRd = Math.min(10, currentRd + 1);
      const costUsd = Math.max(
        Math.round(45_000 * nextRd * nextRd),
        Math.min(25_000_000, Math.round(mktCap * 0.0004))
      );
      const nextFair = Number(((stock.fairValue ?? stock.price) * 1.035).toFixed(3));
      return {
        ok: true,
        updatedStock: {
          ...stock,
          rdLevel: nextRd,
          fairValue: nextFair,
          lastRdDay: currentDay,
        },
        cashDeltaUsd: -costUsd,
        summaryTh: `อัปเกรดศูนย์วิจัย R&D ${stock.symbol} เป็น Lv.${nextRd} (-$${costUsd.toLocaleString('en-US')} · มูลค่าพื้นฐาน +3.5%)`,
      };
    }
    case 'marketing_blitz': {
      const currentMkt = stock.marketingLevel ?? 1;
      if (currentMkt >= 10) {
        return {
          ok: false,
          updatedStock: stock,
          cashDeltaUsd: 0,
          summaryTh: `แบรนด์การตลาด ${stock.symbol} อยู่ที่ระดับสูงสุด (Lv.10) แล้ว`,
        };
      }
      if (
        stock.lastMarketingDay !== undefined &&
        currentDay - stock.lastMarketingDay < CEO_UPGRADE_COOLDOWN_DAYS
      ) {
        const left = CEO_UPGRADE_COOLDOWN_DAYS - (currentDay - stock.lastMarketingDay);
        return {
          ok: false,
          updatedStock: stock,
          cashDeltaUsd: 0,
          summaryTh: `แคมเปญการตลาดกำลังรันอยู่ (เปิดแคมเปญใหม่ได้ในอีก ${left} วัน)`,
        };
      }
      const nextMkt = Math.min(10, currentMkt + 1);
      const costUsd = Math.max(
        Math.round(35_000 * nextMkt * nextMkt),
        Math.min(15_000_000, Math.round(mktCap * 0.0003))
      );
      const fair = Math.max(0.01, stock.fairValue ?? stock.price);
      const priceLift = stock.price < fair * 1.5 ? 1.02 : 1.0;
      const nextPrice = Number((stock.price * priceLift).toFixed(3));
      return {
        ok: true,
        updatedStock: {
          ...stock,
          marketingLevel: nextMkt,
          price: nextPrice,
          lastMarketingDay: currentDay,
          pentUpDemand: Math.min(100, (stock.pentUpDemand ?? 0) + 8),
          history: [...stock.history, nextPrice].slice(-120),
          ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.2),
        },
        cashDeltaUsd: -costUsd,
        summaryTh: `อัดแคมเปญการตลาด ${stock.symbol} เป็น Lv.${nextMkt} (-$${costUsd.toLocaleString('en-US')})`,
      };
    }
    case 'toggle_privatize': {
      const nextPriv = !stock.privatized;
      return {
        ok: true,
        updatedStock: {
          ...stock,
          privatized: nextPriv,
          pentUpDemand: nextPriv ? Math.min(100, (stock.pentUpDemand ?? 0) + 10) : stock.pentUpDemand,
        },
        cashDeltaUsd: 0,
        summaryTh: nextPriv
          ? `ถอด ${stock.symbol} ออกจากกระดาน (Private Company) — ควบคุมเบ็ดเสร็จ 100%`
          : `นำ ${stock.symbol} กลับเข้าตลาดหุ้น (Re-IPO) พร้อมเปิดให้สถาบันแย่งซื้อ!`,
      };
    }
  }
}

// ---------------------------------------------------------------------------
// FOOTBALL CLUB CHAIRMAN ENGINE (BitLife-Inspired Football Ownership)
// ---------------------------------------------------------------------------

export interface FootballTransferTarget {
  id: string;
  nameTh: string;
  position: string;
  ratingBoost: number;
  fanbaseBoostM: number;
  feeUsd: number;
}

export const FOOTBALL_TRANSFER_MARKET: FootballTransferTarget[] = [
  { id: 'wonderkid_thai', nameTh: 'ศุภณัฏฐ์ วันเดอร์คิด (ST 83)', position: 'ST', ratingBoost: 2, fanbaseBoostM: 1.5, feeUsd: 450000 },
  { id: 'brazil_winger', nameTh: 'ลูคัส ซิลวา (LW 87)', position: 'LW', ratingBoost: 3, fanbaseBoostM: 4.2, feeUsd: 2400000 },
  { id: 'world_mid', nameTh: 'เฟเดริโก้ มอเรโน่ (CM 90)', position: 'CM', ratingBoost: 4, fanbaseBoostM: 8.5, feeUsd: 6500000 },
  { id: 'galatico_st', nameTh: 'เออร์ลิง ซูเปอร์สตาร์ (ST 94)', position: 'ST', ratingBoost: 6, fanbaseBoostM: 18.0, feeUsd: 16000000 },
  { id: 'master_coach', nameTh: 'เป๊ป มาสเตอร์คลาส (กุนซือแชมป์ยุโรป)', position: 'MGR', ratingBoost: 5, fanbaseBoostM: 11.0, feeUsd: 9000000 },
];

export function signFootballTransfer(
  stock: StockAsset,
  target: FootballTransferTarget,
  currentDay: number,
  rng: () => number = Math.random
): { updatedStock: StockAsset; summaryTh: string } {
  const club: FootballClubState = stock.footballState ?? {
    leagueTh: 'พรีเมียร์ลีก',
    stadiumNameTh: 'อารีน่า สเตเดียม',
    stadiumCapacity: 40000,
    squadRating: 78,
    fanbaseMillions: 10,
    leaguePosition: 6,
    trophiesWon: 1,
    wins: 10,
    draws: 4,
    losses: 4,
    ticketPriceUsd: 55,
    sponsorAnnualUsd: 20000000,
    starPlayers: [],
    lastMatchSummaryTh: null,
  };

  const nextRating = Math.min(99, club.squadRating + target.ratingBoost);
  const nextFans = Number((club.fanbaseMillions + target.fanbaseBoostM).toFixed(1));
  const nextClub: FootballClubState = {
    ...club,
    squadRating: nextRating,
    fanbaseMillions: nextFans,
    starPlayers: [target.nameTh, ...club.starPlayers.filter((p) => p !== target.nameTh)].slice(0, 6),
    sponsorAnnualUsd: Math.round(club.sponsorAnnualUsd * (1 + target.ratingBoost * 0.04)),
  };

  const lift = 1 + 0.03 + target.ratingBoost * 0.014;
  const nextFair = Number(((stock.fairValue ?? stock.price) * lift).toFixed(3));
  const nextPrice = Number((stock.price * (1 + (lift - 1) * 0.75)).toFixed(3));

  const rec: CompanyProductRecord = {
    id: `fb_sign_${target.id}_${currentDay}`,
    nameTh: `เซ็นสัญญา ${target.nameTh}`,
    category: 'football_transfer',
    launchedDay: currentDay,
    retailPriceUsd: target.feeUsd,
    quarterlyRevenueUsd: Math.round(target.fanbaseBoostM * 180000),
    qualityScore: nextRating,
    specSummaryTh: `OVR +${target.ratingBoost} · แฟนบอล +${target.fanbaseBoostM}M`,
  };

  return {
    updatedStock: {
      ...stock,
      price: nextPrice,
      fairValue: nextFair,
      footballState: nextClub,
      quarterlyProfitUsd: (stock.quarterlyProfitUsd ?? 500000) + Math.round(target.fanbaseBoostM * 150000),
      customProducts: [rec, ...(stock.customProducts ?? [])].slice(0, 12),
      history: [...stock.history, nextPrice].slice(-120),
      ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.9),
    },
    summaryTh: `⚽ ปิดดีลคว้าตัว ${target.nameTh} สู่ ${stock.nameTh}! เรตติ้งทีมพุ่งเป็น ${nextRating} · หุ้นดีด +${((lift - 1) * 75).toFixed(1)}%`,
  };
}

export function upgradeFootballStadium(
  stock: StockAsset,
  rng: () => number = Math.random
): { updatedStock: StockAsset; costUsd: number; summaryTh: string } {
  const club = stock.footballState;
  if (!club) return { updatedStock: stock, costUsd: 0, summaryTh: '' };

  const addedSeats = 8000;
  const costUsd = Math.round(1800000 + club.stadiumCapacity * 32);
  const nextCap = Math.min(125000, club.stadiumCapacity + addedSeats);
  const nextFair = Number(((stock.fairValue ?? stock.price) * 1.07).toFixed(3));
  const nextPrice = Number((stock.price * 1.05).toFixed(3));

  return {
    updatedStock: {
      ...stock,
      price: nextPrice,
      fairValue: nextFair,
      footballState: {
        ...club,
        stadiumCapacity: nextCap,
        ticketPriceUsd: Math.round(club.ticketPriceUsd * 1.08),
      },
      quarterlyProfitUsd: (stock.quarterlyProfitUsd ?? 500000) + Math.round(addedSeats * club.ticketPriceUsd * 8),
      history: [...stock.history, nextPrice].slice(-120),
      ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.5),
    },
    costUsd,
    summaryTh: `🏟️ ขยายสนาม ${club.stadiumNameTh} เป็น ${nextCap.toLocaleString('en-US')} ที่นั่ง + โซน VIP รายได้ตั๋วพุ่ง!`,
  };
}

export function simulateFootballMatchday(
  stock: StockAsset,
  rng: () => number = Math.random
): {
  updatedStock: StockAsset;
  matchRevenueUsd: number;
  wonTrophy: boolean;
  summaryTh: string;
} {
  const club = stock.footballState;
  if (!club) {
    return { updatedStock: stock, matchRevenueUsd: 0, wonTrophy: false, summaryTh: '' };
  }

  const rivals =
    stock.symbol === 'SIAMFC'
      ? ['บุรีรัมย์ ยูไนเต็ด', 'บีจี ปทุม', 'การท่าเรือ เอฟซี', 'เมืองทอง ยูไนเต็ด']
      : ['แมนฯ ซิตี้', 'อาร์เซนอล', 'บาเยิร์น มิวนิค', 'เปแอสเช', 'อินเตอร์ มิลาน', 'เชลซี'];
  const rival = rivals[Math.floor(rng() * rivals.length)] ?? rivals[0];
  const rivalRating = stock.symbol === 'SIAMFC' ? 70 + Math.floor(rng() * 11) : 81 + Math.floor(rng() * 11);

  const edge = (club.squadRating - rivalRating) * 0.04;
  const roll = rng() + edge;
  let ourGoals = 0;
  let theirGoals = 0;
  let outcome: 'win' | 'draw' | 'loss' = 'draw';

  if (roll >= 0.56) {
    outcome = 'win';
    ourGoals = 2 + Math.floor(rng() * 3);
    theirGoals = Math.floor(rng() * Math.max(1, ourGoals));
  } else if (roll >= 0.30) {
    outcome = 'draw';
    ourGoals = Math.floor(rng() * 3);
    theirGoals = ourGoals;
  } else {
    outcome = 'loss';
    theirGoals = 1 + Math.floor(rng() * 3);
    ourGoals = Math.floor(rng() * theirGoals);
  }

  const attendanceRate = outcome === 'win' ? 0.96 : 0.86;
  const ticketRev = Math.round(club.stadiumCapacity * attendanceRate * club.ticketPriceUsd);
  const prizeBonus = outcome === 'win' ? Math.round(club.sponsorAnnualUsd * 0.045) : outcome === 'draw' ? Math.round(club.sponsorAnnualUsd * 0.015) : 0;
  const matchRevenueUsd = ticketRev + prizeBonus;

  const nextWins = club.wins + (outcome === 'win' ? 1 : 0);
  const nextDraws = club.draws + (outcome === 'draw' ? 1 : 0);
  const nextLosses = club.losses + (outcome === 'loss' ? 1 : 0);
  const wonTrophy = outcome === 'win' && nextWins % 5 === 0;
  const nextTrophies = club.trophiesWon + (wonTrophy ? 1 : 0);
  const nextPos =
    outcome === 'win'
      ? Math.max(1, club.leaguePosition - 1)
      : outcome === 'loss'
      ? Math.min(16, club.leaguePosition + 1)
      : club.leaguePosition;

  const matchLabel =
    outcome === 'win'
      ? `ชนะ ${rival} ${ourGoals}-${theirGoals}${wonTrophy ? ' 🏆 คว้าแชมป์ถ้วยใหญ่!' : ''}`
      : outcome === 'draw'
      ? `เสมอ ${rival} ${ourGoals}-${theirGoals}`
      : `แพ้ ${rival} ${ourGoals}-${theirGoals}`;

  const stockMove = wonTrophy ? 1.14 : outcome === 'win' ? 1.042 : outcome === 'draw' ? 1.005 : 0.97;
  const nextFair = Number(((stock.fairValue ?? stock.price) * (wonTrophy ? 1.12 : outcome === 'win' ? 1.025 : 0.99)).toFixed(3));
  const nextPrice = Number((stock.price * stockMove).toFixed(3));

  return {
    updatedStock: {
      ...stock,
      price: nextPrice,
      fairValue: nextFair,
      quarterlyProfitUsd: (stock.quarterlyProfitUsd ?? 500000) + Math.round(matchRevenueUsd * 0.4),
      footballState: {
        ...club,
        wins: nextWins,
        draws: nextDraws,
        losses: nextLosses,
        leaguePosition: nextPos,
        trophiesWon: nextTrophies,
        fanbaseMillions: Number((club.fanbaseMillions + (wonTrophy ? 3.5 : outcome === 'win' ? 0.4 : 0)).toFixed(1)),
        lastMatchSummaryTh: matchLabel,
      },
      history: [...stock.history, nextPrice].slice(-120),
      ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.7),
    },
    matchRevenueUsd,
    wonTrophy,
    summaryTh: `⚽ ${stock.nameTh} ${matchLabel} · รายได้แมตช์เดย์ +$${matchRevenueUsd.toLocaleString('en-US')}`,
  };
}
