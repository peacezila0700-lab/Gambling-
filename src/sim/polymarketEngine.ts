import { PredictionMarket } from './types';

interface MarketTemplate {
  questionTh: string;
  categoryTh: string;
  initialYes: number;
  durationDays: number;
  newsPool: { textTh: string; delta: number }[];
}

const MARKET_TEMPLATES: readonly MarketTemplate[] = [
  {
    questionTh: 'ธนาคารกลางสหรัฐ (Fed) จะลดดอกเบี้ยในการประชุมรอบนี้หรือไม่?',
    categoryTh: 'เศรษฐกิจมหภาค',
    initialYes: 0.56,
    durationDays: 5,
    newsPool: [
      { textTh: 'ตัวเลขเงินเฟ้อ CPI ออกมาต่ำกว่าคาดเล็กน้อย ตลาดปรับเพิ่มโอกาสลดดอกเบี้ย', delta: 0.14 },
      { textTh: 'ประธาน Fed ส่งสัญญาณเข้มงวด "ยังต้องคุมเงินเฟ้อต่อ" ราคา YES ร่วงทันที', delta: -0.17 },
      { textTh: 'ยอดจ้างงานนอกภาคเกษตรชะลอตัว หนุนแรงซื้อฝั่ง YES', delta: 0.09 },
    ],
  },
  {
    questionTh: 'Bitcoin จะยืนเหนือ $100,000 ก่อนสิ้นสัปดาห์นี้หรือไม่?',
    categoryTh: 'คริปโต',
    initialYes: 0.42,
    durationDays: 4,
    newsPool: [
      { textTh: 'กองทุน Spot ETF มีเงินไหลเข้าสุทธิ $620M ภายในวันเดียว', delta: 0.16 },
      { textTh: 'เจ้ามือโอน BTC จำนวนมากเข้ากระดานเทรด เกิดแรงเทขายฝั่ง YES', delta: -0.15 },
      { textTh: 'ตลาดฟิวเจอร์สเปิด Long หนาแน่น ราคากระชากเข้าใกล้แนวต้าน', delta: 0.1 },
    ],
  },
  {
    questionTh: 'สโมสรฟุตบอลเจ้าบ้านจะคว้าแชมป์ถ้วยยุโรปคืนวันตัดสินหรือไม่?',
    categoryTh: 'กีฬา',
    initialYes: 0.48,
    durationDays: 3,
    newsPool: [
      { textTh: 'กองหน้าตัวหลักหายเจ็บกลับมาซ้อมเต็มรูปแบบ ราคาฝั่ง YES ดีดแรง', delta: 0.13 },
      { textTh: 'ผู้รักษาประตูมือหนึ่งมีอาการตึงกล้ามเนื้อระหว่างวอร์มก่อนแข่ง', delta: -0.16 },
      { textTh: 'สถิติในบ้าน 10 นัดหลังสุดไร้พ่าย นักวิเคราะห์เทใจให้ฝั่งเจ้าบ้าน', delta: 0.08 },
    ],
  },
  {
    questionTh: 'ยักษ์ใหญ่ AI จะเปิดตัวโมเดลเรือธงรุ่นใหม่ภายในสัปดาห์นี้หรือไม่?',
    categoryTh: 'เทคโนโลยี',
    initialYes: 0.63,
    durationDays: 4,
    newsPool: [
      { textTh: 'พบ Endpoint API เวอร์ชันใหม่หลุดบนหน้าเอกสารนักพัฒนา', delta: 0.15 },
      { textTh: 'วงในรายงานทีมวิศวกรขอเลื่อนการปล่อยตัวเพื่อทดสอบความปลอดภัยเพิ่ม', delta: -0.22 },
      { textTh: 'ซีอีโอโพสต์ภาพปริศนาชวนจับตางานแถลงข่าวพรุ่งนี้', delta: 0.1 },
    ],
  },
  {
    questionTh: 'ราคาทองคำโลกจะทำสถิติสูงสุดใหม่ (All-Time High) ภายใน 5 วันหรือไม่?',
    categoryTh: 'สินค้าโภคภัณฑ์',
    initialYes: 0.51,
    durationDays: 5,
    newsPool: [
      { textTh: 'ความตึงเครียดภูมิรัฐศาสตร์ปะทุ เงินทุนไหลเข้าสินทรัพย์ปลอดภัย', delta: 0.15 },
      { textTh: 'ค่าเงินดอลลาร์แข็งค่าสวนทาง กดดันราคาทองคำอ่อนตัว', delta: -0.13 },
    ],
  },
  {
    questionTh: 'ทีมอีสปอร์ตม้ามืดจะล้มแชมป์เก่าในรอบชิง CS2 Major ได้หรือไม่?',
    categoryTh: 'อีสปอร์ต',
    initialYes: 0.31,
    durationDays: 3,
    newsPool: [
      { textTh: 'ทีมม้ามืดโชว์ฟอร์มดุชนะขาด 2-0 ในรอบรองฯ แฟนๆ แห่ซื้อหุ้น YES', delta: 0.17 },
      { textTh: 'แชมป์เก่าเลือกแผนที่ถนัด Mirage/Inferno สถิติชนะ 86%', delta: -0.12 },
    ],
  },
];

let marketSeq = 1;

function clampPrice(p: number): number {
  return Number(Math.max(0.01, Math.min(0.99, p)).toFixed(2));
}

export function createInitialPredictionMarkets(currentDay: number): PredictionMarket[] {
  return MARKET_TEMPLATES.slice(0, 5).map((tpl, idx) => ({
    id: `pm_${idx + 1}`,
    questionTh: tpl.questionTh,
    categoryTh: tpl.categoryTh,
    yesPrice: tpl.initialYes,
    resolveDay: currentDay + tpl.durationDays,
    resolvedOutcome: null,
    yesShares: 0,
    noShares: 0,
    avgYesCost: 0,
    avgNoCost: 0,
    history: [
      clampPrice(tpl.initialYes - 0.04),
      clampPrice(tpl.initialYes - 0.02),
      clampPrice(tpl.initialYes + 0.01),
      tpl.initialYes,
    ],
    lastNewsTh: 'เปิดตลาดซื้อขายหุ้น YES / NO ตามความน่าจะเป็นปัจจุบัน',
  }));
}

export function getNoPrice(yesPrice: number): number {
  return clampPrice(1 - yesPrice);
}

const LMSR_LIQUIDITY_B = 2500;
const POLYMARKET_TAKER_FEE = 0.01;

function clampProb(p: number): number {
  return Math.max(0.01, Math.min(0.99, p));
}

function logit(p: number): number {
  const c = clampProb(p);
  return Math.log(c / (1 - c));
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-Math.max(-8, Math.min(8, x))));
}

/**
 * Closed-form LMSR (Logarithmic Market Scoring Rule) Buy:
 * Cost C(qY + Δ, qN) - C(qY, qN) = b * ln(p * e^(Δ/b) + 1 - p) = netSpend
 * => Δ = b * ln((e^(netSpend/b) - (1 - p)) / p)
 * Guaranteeing dynamic non-linear slippage and zero round-trip arbitrage.
 */
export function buyPredictionShares(
  market: PredictionMarket,
  side: 'YES' | 'NO',
  usdAmount: number
): { updated: PredictionMarket; sharesBought: number; cost: number } {
  if (market.resolvedOutcome || usdAmount <= 0) {
    return { updated: market, sharesBought: 0, cost: 0 };
  }
  const p = clampProb(side === 'YES' ? market.yesPrice : 1 - market.yesPrice);
  const netSpend = usdAmount * (1 - POLYMARKET_TAKER_FEE);
  const expTerm = Math.exp(Math.min(4, netSpend / LMSR_LIQUIDITY_B));
  const num = Math.max(p + 1e-6, expTerm - (1 - p));
  const sharesRaw = LMSR_LIQUIDITY_B * Math.log(num / p);
  const sharesBought = Number(Math.max(0.01, sharesRaw).toFixed(2));
  const postSideProb = 1 - (1 - p) / expTerm;
  const nextYes = clampPrice(side === 'YES' ? postSideProb : 1 - postSideProb);
  const avgExecPrice = usdAmount / Math.max(0.01, sharesBought);

  if (side === 'YES') {
    const totalShares = market.yesShares + sharesBought;
    const avgYesCost =
      totalShares > 0
        ? (market.yesShares * market.avgYesCost + usdAmount) / totalShares
        : avgExecPrice;
    return {
      updated: {
        ...market,
        yesPrice: nextYes,
        yesShares: Number(totalShares.toFixed(2)),
        avgYesCost: Number(avgYesCost.toFixed(3)),
        history: [...market.history, nextYes].slice(-30),
      },
      sharesBought,
      cost: usdAmount,
    };
  }

  const totalShares = market.noShares + sharesBought;
  const avgNoCost =
    totalShares > 0 ? (market.noShares * market.avgNoCost + usdAmount) / totalShares : avgExecPrice;
  return {
    updated: {
      ...market,
      yesPrice: nextYes,
      noShares: Number(totalShares.toFixed(2)),
      avgNoCost: Number(avgNoCost.toFixed(3)),
      history: [...market.history, nextYes].slice(-30),
    },
    sharesBought,
    cost: usdAmount,
  };
}

/**
 * Closed-form LMSR Sell:
 * Proceeds = b * ln(1 / (p * e^(-Δ/b) + 1 - p)) * (1 - fee)
 */
export function sellPredictionShares(
  market: PredictionMarket,
  side: 'YES' | 'NO',
  fraction: number = 1
): { updated: PredictionMarket; proceeds: number } {
  if (market.resolvedOutcome) return { updated: market, proceeds: 0 };
  const clampedFrac = Math.max(0.01, Math.min(1, fraction));
  if (side === 'YES') {
    if (market.yesShares <= 0) return { updated: market, proceeds: 0 };
    const sharesToSell = market.yesShares * clampedFrac;
    const p = clampProb(market.yesPrice);
    const eNeg = Math.exp(-sharesToSell / LMSR_LIQUIDITY_B);
    const denom = Math.max(0.01, p * eNeg + (1 - p));
    const grossProceeds = -LMSR_LIQUIDITY_B * Math.log(denom);
    const proceeds = Number(Math.max(0, grossProceeds * (1 - POLYMARKET_TAKER_FEE)).toFixed(2));
    const postYesProb = (p * eNeg) / denom;
    const nextYes = clampPrice(postYesProb);
    const remaining = Number(Math.max(0, market.yesShares - sharesToSell).toFixed(2));
    return {
      updated: {
        ...market,
        yesPrice: nextYes,
        yesShares: remaining < 0.01 ? 0 : remaining,
        avgYesCost: remaining < 0.01 ? 0 : market.avgYesCost,
        history: [...market.history, nextYes].slice(-30),
      },
      proceeds,
    };
  }

  if (market.noShares <= 0) return { updated: market, proceeds: 0 };
  const sharesToSell = market.noShares * clampedFrac;
  const pNo = clampProb(1 - market.yesPrice);
  const eNeg = Math.exp(-sharesToSell / LMSR_LIQUIDITY_B);
  const denom = Math.max(0.01, pNo * eNeg + (1 - pNo));
  const grossProceeds = -LMSR_LIQUIDITY_B * Math.log(denom);
  const proceeds = Number(Math.max(0, grossProceeds * (1 - POLYMARKET_TAKER_FEE)).toFixed(2));
  const postNoProb = (pNo * eNeg) / denom;
  const nextYes = clampPrice(1 - postNoProb);
  const remaining = Number(Math.max(0, market.noShares - sharesToSell).toFixed(2));
  return {
    updated: {
      ...market,
      yesPrice: nextYes,
      noShares: remaining < 0.01 ? 0 : remaining,
      avgNoCost: remaining < 0.01 ? 0 : market.avgNoCost,
      history: [...market.history, nextYes].slice(-30),
    },
    proceeds,
  };
}

export function tickPredictionMarkets(
  markets: PredictionMarket[],
  currentDay: number,
  rng: () => number = Math.random
): {
  markets: PredictionMarket[];
  resolvedPayout: number;
  resolvedNotes: string[];
  breakingNews: string | null;
} {
  let resolvedPayout = 0;
  const resolvedNotes: string[] = [];
  let breakingNews: string | null = null;

  const updated = markets.map((m) => {
    if (m.resolvedOutcome) return m;

    // Resolve market when resolveDay reached
    if (currentDay >= m.resolveDay) {
      const outcome: 'YES' | 'NO' = rng() < m.yesPrice ? 'YES' : 'NO';
      const payout = outcome === 'YES' ? m.yesShares * 1.0 : m.noShares * 1.0;
      if (payout > 0) {
        resolvedPayout += payout;
      }
      if (m.yesShares > 0 || m.noShares > 0) {
        resolvedNotes.push(
          `ตลาด "${m.questionTh.slice(0, 32)}..." เฉลยผล ${outcome}! รับเงิน $${Math.round(payout).toLocaleString('en-US')}`
        );
      }
      return {
        ...m,
        yesPrice: outcome === 'YES' ? 1.0 : 0.0,
        resolvedOutcome: outcome,
        yesShares: 0,
        noShares: 0,
        lastNewsTh: `ปิดตลาดแล้ว — ผลลัพธ์อย่างเป็นทางการ: ${outcome}`,
      };
    }

    // Logit-space Ornstein-Uhlenbeck diffusion + catalyst jump (smooth, zero hard wall clipping)
    const curLogit = logit(m.yesPrice);
    const tpl = MARKET_TEMPLATES.find((t) => t.questionTh === m.questionTh);
    const anchorLogit = logit(tpl?.initialYes ?? 0.5);
    const gaussianApprox = rng() + rng() - 1; // triangular [-1, 1] symmetric shock
    let newsLogitShock = 0;
    let lastNewsTh = m.lastNewsTh;
    if (rng() < 0.11 && tpl && tpl.newsPool.length > 0) {
      const news = tpl.newsPool[Math.floor(rng() * tpl.newsPool.length)];
      newsLogitShock = news.delta * 4.2;
      lastNewsTh = news.textTh;
      if (!breakingNews) {
        breakingNews = `[Polymarket] ${news.textTh}`;
      }
    }

    const nextLogit = curLogit + 0.045 * (anchorLogit - curLogit) + gaussianApprox * 0.14 + newsLogitShock;
    const nextYes = clampPrice(sigmoid(nextLogit));
    return {
      ...m,
      yesPrice: nextYes,
      lastNewsTh,
      history: [...m.history, nextYes].slice(-30),
    };
  });

  // Replace resolved markets older than 1 day with fresh markets while preserving all surviving active markets
  const finalActive = updated.filter((m) => !m.resolvedOutcome);
  const recentResolved = updated.filter((m) => Boolean(m.resolvedOutcome) && currentDay <= m.resolveDay);
  let guard = 0;
  while (finalActive.length < 5 && guard < 6) {
    const tpl = MARKET_TEMPLATES[(marketSeq + currentDay) % MARKET_TEMPLATES.length];
    marketSeq += 1;
    guard += 1;
    const initYes = clampPrice(tpl.initialYes + (rng() - 0.5) * 0.16);
    finalActive.push({
      id: `pm_dyn_${currentDay}_${marketSeq}`,
      questionTh: tpl.questionTh,
      categoryTh: tpl.categoryTh,
      yesPrice: initYes,
      resolveDay: currentDay + tpl.durationDays,
      resolvedOutcome: null,
      yesShares: 0,
      noShares: 0,
      avgYesCost: 0,
      avgNoCost: 0,
      history: [initYes],
      lastNewsTh: 'ตลาดรอบใหม่เปิดให้ซื้อขายหุ้น YES / NO แล้ว',
    });
  }

  const resolvedSlots = Math.max(0, 6 - finalActive.length);
  const keepResolved = resolvedSlots > 0 ? recentResolved.slice(-resolvedSlots) : [];

  return {
    markets: [...finalActive, ...keepResolved],
    resolvedPayout: Math.round(resolvedPayout),
    resolvedNotes,
    breakingNews,
  };
}
