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
  /** Maximum discount (for buy) or max premium (for sell) counterparty will tolerate */
  walkAwayPct: number;
  /** Starting asking adjustment vs market price (-0.06 = 6% discount, +0.08 = 8% premium) */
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
      walkAwayPct: dealKind === 'block_exit_sell' ? 0.16 : 0.19,
      initialTargetPriceMultiplier:
        dealKind === 'otc_discount_buy' ? 0.93 : dealKind === 'takeover_close' ? 1.04 : 0.96,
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
      walkAwayPct: dealKind === 'block_exit_sell' ? 0.14 : 0.22,
      initialTargetPriceMultiplier:
        dealKind === 'otc_discount_buy' ? 0.91 : dealKind === 'takeover_close' ? 1.03 : 0.95,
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
      walkAwayPct: dealKind === 'block_exit_sell' ? 0.18 : 0.20,
      initialTargetPriceMultiplier:
        dealKind === 'otc_discount_buy' ? 0.92 : dealKind === 'takeover_close' ? 1.05 : 0.97,
    };
  }
  if (dealKind === 'otc_discount_buy') {
    return {
      id: 'block_broker',
      nameTh: 'อาร์เธอร์ เวนซ์ (Arthur Vance)',
      roleTh: 'Head of Dark Pool & OTC Block Desk',
      firmTh: 'Vance Private Wealth London',
      portraitUrl: '/src/assets/images/exec_block_broker_1797830535867.jpg',
      personalityTh: 'นายหน้าบิ๊กล็อตตัวจริง กดราคาได้ถ้ากล้าปิดล็อตใหญ่ด้วยเงินสดทันที',
      style: 'pragmatic',
      walkAwayPct: 0.25,
      initialTargetPriceMultiplier: 0.90,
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
    walkAwayPct: 0.21,
    initialTargetPriceMultiplier:
      dealKind === 'takeover_close' ? 1.02 : 0.98,
  };
}

export function createDealNegotiationSession(
  stock: StockAsset,
  dealKind: DealKind,
  requestedShares?: number
): DealNegotiationSession {
  const profile = getOwnershipProfile(stock);
  const counterparty = getDealCounterpartyForStock(stock, dealKind);

  let targetShares = requestedShares ?? 0;
  if (targetShares <= 0) {
    if (dealKind === 'otc_discount_buy') {
      // 10% block of total shares (clamped to remaining float)
      targetShares = Math.max(1, Math.min(profile.publicFloat, Math.round(profile.totalShares * 0.10)));
    } else if (dealKind === 'takeover_close') {
      // If below 51%, close directly to 51%; if already >= 51%, squeeze-out remaining to 100%!
      targetShares = profile.ownedPct < 51 ? profile.sharesTo51 : profile.sharesTo100;
    } else {
      // Block exit: sell 25% of owned stake (or at least 1 share)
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
      ? `ผมมีบิ๊กล็อตหุ้น ${stock.symbol} จำนวน ${sharesFmt} หุ้นจากกองทุนที่ต้องการสภาพคล่องด่วน ราคาตลาดอยู่ที่ $${stock.price.toFixed(2)} แต่ถ้าคุณปิดล็อตนี้ด้วยเงินสด ผมเปิดให้ที่ $${initialPrice.toFixed(2)} ต่อหุ้น คุณจะต่อรองเท่าไหร่?`
      : dealKind === 'takeover_close'
      ? `คุณต้องการรวบหุ้น ${stock.symbol} อีก ${sharesFmt} หุ้นเพื่อปิดดีลยึดอำนาจใช่ไหม? บอร์ดของเราพร้อมพิจารณาขายที่ $${initialPrice.toFixed(2)} ต่อหุ้น เสนอเงื่อนไขและราคาของคุณมาได้เลย`
      : `กองทุนของเราสนใจรับซื้อหุ้น ${stock.symbol} ล็อตใหญ่ ${sharesFmt} หุ้นนอกกระดาน เพื่อไม่ให้คุณต้องเททุบตลาดเอง เราเสนอรับซื้อที่ $${initialPrice.toFixed(2)} ต่อหุ้น คุณต้องการราคาเท่าไหร่?`;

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
 * an authentic counter-offer, acceptance, or walk-out response.
 */
export function submitDealOffer(
  session: DealNegotiationSession,
  input: DealOfferInput
): DealNegotiationSession {
  if (session.status !== 'open') return session;

  const isBuying = session.dealKind !== 'block_exit_sell';
  const mkt = Math.max(0.01, session.marketPriceUsd);
  const offer = Math.max(0.01, Number(input.offerPriceUsd.toFixed(3)));

  // Sweetener bonus widens counterparty's willingness to give you a better price!
  let sweetenerEdge = 0;
  let trustDelta = 0;
  if (input.sweeteners.allCashUpfront) {
    sweetenerEdge += 0.045;
    trustDelta += 8;
  }
  if (input.sweeteners.keepChairmanSeat) {
    sweetenerEdge += session.counterparty.style === 'prestige' ? 0.055 : 0.025;
    trustDelta += session.counterparty.style === 'prestige' ? 12 : 5;
  }
  if (input.sweeteners.lockup30Days) {
    sweetenerEdge += session.counterparty.style === 'pragmatic' ? 0.045 : 0.025;
    trustDelta += 7;
  }

  // Tactic modifiers
  let tacticEdge = 0;
  let patiencePenalty = 14;
  let playerPitchText = '';
  switch (input.tactic) {
    case 'all_cash_fast':
      tacticEdge = 0.025;
      patiencePenalty = 12;
      playerPitchText = `ปิดจบด้วยเงินสดวันนี้เลยที่ $${offer.toFixed(2)}/หุ้น ไม่มีเงื่อนไขซับซ้อน`;
      break;
    case 'liquidity_pressure':
      tacticEdge = session.dealKind === 'otc_discount_buy' ? 0.055 : 0.01;
      patiencePenalty = 22;
      trustDelta -= 6;
      playerPitchText = `ตลาดข้างนอกกำลังตึง ถ้าคุณไม่ปล่อยล็อตนี้ให้ผมที่ $${offer.toFixed(2)}/หุ้น โอกาสปิดยอดจะยากกว่านี้`;
      break;
    case 'strategic_synergy':
      tacticEdge = 0.035;
      patiencePenalty = 10;
      trustDelta += 8;
      playerPitchText = `เราไม่ได้มาเก็งกำไรสั้น ผมจะอัดฉีดขยายธุรกิจร่วมกัน ขอปิดดีลที่ $${offer.toFixed(2)}/หุ้น`;
      break;
    case 'final_ultimatum':
      tacticEdge = 0.06;
      patiencePenalty = 36;
      trustDelta -= 10;
      playerPitchText = `นี่คือข้อเสนอสุดท้ายของผม $${offer.toFixed(2)}/หุ้น ตกลงตอนนี้หรือผมเดินออกจากห้อง`;
      break;
  }

  // Compute counterparty's true reservation floor/ceiling
  const maxConcession = Math.min(0.28, session.counterparty.walkAwayPct + sweetenerEdge + tacticEdge);
  const reservationPrice = isBuying
    ? Number((mkt * (1 - maxConcession)).toFixed(3))
    : Number((mkt * (1 + maxConcession)).toFixed(3));

  const nextTrust = Math.max(0, Math.min(100, session.trust + trustDelta));
  const playerMsg: BoardroomMessage = {
    sender: 'player',
    textTh: playerPitchText,
    offerSummaryTh: `ยื่นเสนอ $${offer.toFixed(2)} / หุ้น (${(((offer - mkt) / mkt) * 100).toFixed(1)}% เทียบกระดาน)`,
  };

  // Check if offer is immediately acceptable!
  const isAcceptable = isBuying ? offer >= reservationPrice : offer <= reservationPrice;
  if (isAcceptable) {
    const signedMsg: BoardroomMessage = {
      sender: 'counterparty',
      textTh: `ตกลงครับ เงื่อนไขของคุณชัดเจนและเป็นมืออาชีพมาก ผมเซ็นอนุมัติสัญญาโอนหุ้น ${session.targetShares.toLocaleString('en-US')} หุ้นที่ราคา $${offer.toFixed(2)} ต่อหุ้นทันที!`,
      offerSummaryTh: `ปิดดีลสำเร็จ · มูลค่ารวม $${Math.round(offer * session.targetShares).toLocaleString('en-US')}`,
    };
    return {
      ...session,
      status: 'accepted',
      finalAgreedPriceUsd: offer,
      counterpartyPriceUsd: offer,
      trust: Math.min(100, nextTrust + 12),
      messages: [...session.messages, playerMsg, signedMsg],
    };
  }

  // Check insult gap -> harsher patience drain
  const gapFrac = Math.abs(offer - reservationPrice) / mkt;
  const insultExtraDrain = gapFrac > 0.14 ? 26 : gapFrac > 0.07 ? 12 : 0;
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
  const nextCounterPrice = Number(
    (
      session.counterpartyPriceUsd +
      (reservationPrice - session.counterpartyPriceUsd) * (0.42 + (nextTrust / 100) * 0.18)
    ).toFixed(3)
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
 * Settles an accepted Boardroom OTC Deal onto the stock & player cash without triggering
 * open-market retail panic/slippage!
 */
export function settleAcceptedOtcDeal(
  stock: StockAsset,
  session: DealNegotiationSession,
  playerCashUsd: number,
  rng: () => number = Math.random
): {
  ok: boolean;
  reasonTh?: string;
  updatedStock: StockAsset;
  cashDeltaUsd: number;
  summaryTh: string;
} {
  if (session.status !== 'accepted' || !session.finalAgreedPriceUsd) {
    return { ok: false, reasonTh: 'ดีลยังไม่ได้รับการเซ็นอนุมัติ', updatedStock: stock, cashDeltaUsd: 0, summaryTh: '' };
  }
  const price = session.finalAgreedPriceUsd;
  const qty = session.targetShares;
  const totalShares = Math.max(1, stock.totalShares ?? 100000);
  const totalUsd = Math.round(price * qty * 100) / 100;

  if (session.dealKind === 'block_exit_sell') {
    const actualSell = Math.min(stock.sharesOwned, qty);
    if (actualSell <= 0) {
      return { ok: false, reasonTh: 'คุณไม่มีหุ้นเพียงพอสำหรับปิดดีลขาย', updatedStock: stock, cashDeltaUsd: 0, summaryTh: '' };
    }
    const proceeds = Math.round(actualSell * price * 100) / 100;
    const nextOwned = Number(Math.max(0, stock.sharesOwned - actualSell).toFixed(4));
    const updatedStock: StockAsset = {
      ...stock,
      sharesOwned: nextOwned < 0.001 ? 0 : nextOwned,
      publicFloat: Number(Math.min(totalShares, totalShares - nextOwned).toFixed(4)),
    };
    return {
      ok: true,
      updatedStock,
      cashDeltaUsd: proceeds,
      summaryTh: `ปิดดีล OTC ขาย ${stock.symbol} ${actualSell.toLocaleString('en-US')} หุ้น ที่ $${price.toFixed(2)} รับเงินสด +$${Math.round(proceeds).toLocaleString('en-US')}`,
    };
  }

  // Buy OTC Block or Takeover Close
  const maxAvail = Math.max(0, stock.publicFloat ?? totalShares - stock.sharesOwned);
  const actualBuy = Math.min(maxAvail, qty);
  const actualCost = Math.round(actualBuy * price * 100) / 100;
  if (actualBuy <= 0) {
    return { ok: false, reasonTh: 'ไม่มีหุ้นเหลือในตลาดให้ซื้อเพิ่มแล้ว', updatedStock: stock, cashDeltaUsd: 0, summaryTh: '' };
  }
  if (playerCashUsd < actualCost) {
    return {
      ok: false,
      reasonTh: `เงินสดไม่พอปิดดีล (ต้องการ $${Math.round(actualCost).toLocaleString('en-US')})`,
      updatedStock: stock,
      cashDeltaUsd: 0,
      summaryTh: '',
    };
  }

  const nextOwned = Number(Math.min(totalShares, stock.sharesOwned + actualBuy).toFixed(4));
  const nextFloat = Number(Math.max(0, totalShares - nextOwned).toFixed(4));
  const isCornered = nextFloat <= Math.max(0.5, totalShares * 0.001);
  const nextAvgCost =
    nextOwned > 0 ? Number(((stock.sharesOwned * stock.avgCost + actualCost) / nextOwned).toFixed(3)) : price;

  // OTC Takeover news gently lifts market sentiment when hitting 51% or 100%!
  const newsLift = isCornered ? 1.12 : nextOwned / totalShares >= 0.51 ? 1.06 : 1.015;
  const nextPrice = Number((stock.price * newsLift).toFixed(3));

  const updatedStock: StockAsset = {
    ...stock,
    price: nextPrice,
    sharesOwned: isCornered ? totalShares : nextOwned,
    publicFloat: isCornered ? 0 : nextFloat,
    avgCost: nextAvgCost,
    pentUpDemand: isCornered ? Math.min(100, (stock.pentUpDemand ?? 20) + 35) : stock.pentUpDemand,
    history: [...stock.history, nextPrice].slice(-120),
    ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.8),
  };

  return {
    ok: true,
    updatedStock,
    cashDeltaUsd: -actualCost,
    summaryTh: `ปิดดีล OTC ซื้อ ${stock.symbol} ${actualBuy.toLocaleString('en-US')} หุ้น ที่ $${price.toFixed(2)} (ประหยัดจากตลาด ${Math.max(0, ((stock.price - price) / stock.price) * 100).toFixed(1)}%)`,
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
  updatedStock: StockAsset;
  product: CompanyProductRecord;
  devCostUsd: number;
  summaryTh: string;
} {
  const rdBonus = (stock.rdLevel ?? 1) * 5;
  const powerToWeight = (design.horsepower / Math.max(900, design.weightKg)) * 100;
  const qualityScore = Math.max(
    45,
    Math.min(99, Math.round(52 + powerToWeight * 0.42 + design.downforce * 0.18 + rdBonus))
  );
  const topSpeed = Math.max(36, Math.min(74, Math.round(32 + design.horsepower * 0.024 + (design.bodyStyle === 'supercar' ? 8 : 0))));
  const torqueNm = Math.round(design.horsepower * (design.fuelType === 'ev' ? 1.45 : 1.15));
  const retailUsd = Math.max(8000, Math.round(design.retailPriceThb / 35));
  const devCostUsd = Math.round(120000 + design.horsepower * 180 + design.downforce * 900);
  const projectedQtrRevUsd = Math.round(retailUsd * (120 + qualityScore * 4.5));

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

  const profitBoost = Math.round(projectedQtrRevUsd * 0.24);
  const fairLift = 1 + Math.min(0.18, 0.04 + (qualityScore - 50) * 0.0025);
  const nextFair = Number(((stock.fairValue ?? stock.price) * fairLift).toFixed(3));
  const nextPrice = Number((stock.price * (1 + (fairLift - 1) * 0.65)).toFixed(3));

  const updatedStock: StockAsset = {
    ...stock,
    price: nextPrice,
    fairValue: nextFair,
    quarterlyProfitUsd: (stock.quarterlyProfitUsd ?? 500000) + profitBoost,
    customProducts: [product, ...(stock.customProducts ?? [])].slice(0, 12),
    history: [...stock.history, nextPrice].slice(-120),
    ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.7),
  };

  return {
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
  updatedStock: StockAsset;
  product: CompanyProductRecord;
  presaleProfitUsd: number;
  summaryTh: string;
} {
  const unitUsd = Math.max(15000, Math.round(input.unitPriceThb / 35));
  const grossRevUsd = unitUsd * Math.max(1, input.units);
  const qualityScore = Math.min(98, 58 + input.luxuryGrade * 12 + (stock.rdLevel ?? 1) * 3);
  const margin = input.luxuryGrade === 3 ? 0.34 : input.luxuryGrade === 2 ? 0.27 : 0.21;
  const presaleProfitUsd = Math.round(grossRevUsd * margin);

  const product: CompanyProductRecord = {
    id: `re_${stock.symbol}_${currentDay}_${Math.floor(rng() * 9999)}`,
    nameTh: input.projectNameTh.trim() || `โครงการ ${input.districtTh} Residence`,
    category: 'realestate',
    launchedDay: currentDay,
    retailPriceUsd: unitUsd,
    quarterlyRevenueUsd: Math.round(grossRevUsd * 0.35),
    qualityScore,
    specSummaryTh: `${input.propertyType.toUpperCase()} · ${input.units} ยูนิต · โซน${input.districtTh} · เกรด ${input.luxuryGrade} ดาว`,
  };

  const fairLift = 1 + Math.min(0.16, 0.045 + input.luxuryGrade * 0.028);
  const nextFair = Number(((stock.fairValue ?? stock.price) * fairLift).toFixed(3));
  const nextPrice = Number((stock.price * (1 + (fairLift - 1) * 0.6)).toFixed(3));

  const updatedStock: StockAsset = {
    ...stock,
    price: nextPrice,
    fairValue: nextFair,
    quarterlyProfitUsd: (stock.quarterlyProfitUsd ?? 250000) + Math.round(presaleProfitUsd * 0.5),
    customProducts: [product, ...(stock.customProducts ?? [])].slice(0, 12),
    history: [...stock.history, nextPrice].slice(-120),
    ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.5),
  };

  return {
    updatedStock,
    product,
    presaleProfitUsd,
    summaryTh: `เปิดขายโครงการ "${product.nameTh}" (${input.units} ยูนิต) กวาดยอดจองกำไร +$${presaleProfitUsd.toLocaleString('en-US')}!`,
  };
}

export function launchSectorFlagshipProduct(
  stock: StockAsset,
  productNameTh: string,
  budgetTier: 'standard' | 'flagship' | 'moonshot',
  currentDay: number,
  rng: () => number = Math.random
): {
  updatedStock: StockAsset;
  product: CompanyProductRecord;
  costUsd: number;
  summaryTh: string;
} {
  const mktCap = stock.price * (stock.totalShares ?? 100000);
  const costFrac = budgetTier === 'moonshot' ? 0.015 : budgetTier === 'flagship' ? 0.008 : 0.003;
  const costUsd = Math.max(15000, Math.min(25000000, Math.round(mktCap * costFrac)));
  const successRoll = rng() + (stock.rdLevel ?? 1) * 0.04;
  const isBreakout = budgetTier === 'moonshot' ? successRoll > 0.42 : successRoll > 0.25;
  const qualityScore = isBreakout ? Math.min(99, Math.round(76 + rng() * 22)) : Math.round(48 + rng() * 20);
  const lift = isBreakout
    ? budgetTier === 'moonshot'
      ? 1.18
      : budgetTier === 'flagship'
      ? 1.09
      : 1.045
    : 0.96;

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
    quarterlyRevenueUsd: Math.round(costUsd * (isBreakout ? 3.2 : 1.1)),
    qualityScore,
    specSummaryTh: isBreakout
      ? `ยอดขายถล่มทลาย (${budgetTier.toUpperCase()}) · เรตติ้ง ${qualityScore}/100`
      : `เปิดตัวระดับปานกลาง · เรตติ้ง ${qualityScore}/100`,
  };

  const nextFair = Number(((stock.fairValue ?? stock.price) * lift).toFixed(3));
  const nextPrice = Number((stock.price * (1 + (lift - 1) * 0.7)).toFixed(3));

  const updatedStock: StockAsset = {
    ...stock,
    price: nextPrice,
    fairValue: nextFair,
    quarterlyProfitUsd: (stock.quarterlyProfitUsd ?? 400000) + Math.round(product.quarterlyRevenueUsd * 0.28),
    customProducts: [product, ...(stock.customProducts ?? [])].slice(0, 12),
    history: [...stock.history, nextPrice].slice(-120),
    ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.8),
  };

  return {
    updatedStock,
    product,
    costUsd,
    summaryTh: isBreakout
      ? `🚀 โปรดักส์ "${product.nameTh}" ฮิตถล่มทลาย! ดันราคา ${stock.symbol} พุ่ง +${((lift - 1) * 70).toFixed(1)}%`
      : `เปิดตัว "${product.nameTh}" ยอดขายต่ำกว่าคาดเล็กน้อย (${qualityScore}/100)`,
  };
}

export type CorporateFinanceAction = 'special_dividend' | 'share_buyback' | 'upgrade_rd' | 'marketing_blitz' | 'toggle_privatize';

export function executeCorporateFinanceAction(
  stock: StockAsset,
  action: CorporateFinanceAction,
  rng: () => number = Math.random
): {
  updatedStock: StockAsset;
  cashDeltaUsd: number;
  summaryTh: string;
} {
  const profile = getOwnershipProfile(stock);
  const profitPool = Math.max(50000, stock.quarterlyProfitUsd ?? Math.round(stock.price * profile.totalShares * 0.015));

  switch (action) {
    case 'special_dividend': {
      // CEO pays out 45% of quarterly profit pool proportionally to player's ownership!
      const playerPayoutUsd = Math.round(profitPool * 0.45 * (profile.ownedPct / 100));
      const updatedStock: StockAsset = {
        ...stock,
        quarterlyProfitUsd: Math.round(profitPool * 0.55),
      };
      return {
        updatedStock,
        cashDeltaUsd: playerPayoutUsd,
        summaryTh: `อนุมัติปันผลพิเศษ ${stock.symbol} รับเงินสดเข้ากระเป๋า +$${playerPayoutUsd.toLocaleString('en-US')}`,
      };
    }
    case 'share_buyback': {
      // Retire 5% of remaining public float -> boosts EPS, fair value, and stock price!
      const retireShares = Math.max(10, Math.round(profile.publicFloat * 0.12));
      const nextTotal = Math.max(stock.sharesOwned, profile.totalShares - retireShares);
      const nextFloat = Math.max(0, nextTotal - stock.sharesOwned);
      const nextFair = Number(((stock.fairValue ?? stock.price) * 1.07).toFixed(3));
      const nextPrice = Number((stock.price * 1.085).toFixed(3));
      return {
        updatedStock: {
          ...stock,
          totalShares: nextTotal,
          publicFloat: nextFloat,
          fairValue: nextFair,
          price: nextPrice,
          pentUpDemand: Math.min(100, (stock.pentUpDemand ?? 0) + 12),
          history: [...stock.history, nextPrice].slice(-120),
          ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.6),
        },
        cashDeltaUsd: 0,
        summaryTh: `บริษัท ${stock.symbol} ซื้อหุ้นคืนลดจำนวนหุ้นในตลาด ดันราคาพุ่ง +8.5% และสัดส่วนถือหุ้นของคุณเพิ่มขึ้น!`,
      };
    }
    case 'upgrade_rd': {
      const nextRd = Math.min(10, (stock.rdLevel ?? 1) + 1);
      const costUsd = Math.round(45000 * nextRd * nextRd);
      const nextFair = Number(((stock.fairValue ?? stock.price) * 1.06).toFixed(3));
      return {
        updatedStock: {
          ...stock,
          rdLevel: nextRd,
          fairValue: nextFair,
        },
        cashDeltaUsd: -costUsd,
        summaryTh: `อัปเกรดศูนย์วิจัย R&D ${stock.symbol} เป็น Lv.${nextRd} (มูลค่าพื้นฐาน +6%)`,
      };
    }
    case 'marketing_blitz': {
      const nextMkt = Math.min(10, (stock.marketingLevel ?? 1) + 1);
      const costUsd = Math.round(35000 * nextMkt);
      const nextPrice = Number((stock.price * 1.045).toFixed(3));
      return {
        updatedStock: {
          ...stock,
          marketingLevel: nextMkt,
          price: nextPrice,
          pentUpDemand: Math.min(100, (stock.pentUpDemand ?? 0) + 16),
          history: [...stock.history, nextPrice].slice(-120),
          ohlc: appendOhlcCandle(stock.ohlc, stock.price, nextPrice, stock.volatility, rng, 1.4),
        },
        cashDeltaUsd: -costUsd,
        summaryTh: `อัดแคมเปญการตลาดระดับโลก ${stock.symbol} (Lv.${nextMkt}) ดึงดีมานด์นักลงทุนเพิ่ม!`,
      };
    }
    case 'toggle_privatize': {
      const nextPriv = !stock.privatized;
      return {
        updatedStock: {
          ...stock,
          privatized: nextPriv,
          pentUpDemand: nextPriv ? Math.min(100, (stock.pentUpDemand ?? 0) + 20) : stock.pentUpDemand,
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
