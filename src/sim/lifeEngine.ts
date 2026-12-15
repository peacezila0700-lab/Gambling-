import {
  calculatePerpUnrealizedPnl,
  createInitialCryptos,
  createInitialStocks,
  OPTION_CONTRACT_MULTIPLIER,
  tickCryptosAndPerps,
  tickStocksAndOptions,
} from './marketEngine';
import { createInitialPredictionMarkets, getNoPrice, tickPredictionMarkets } from './polymarketEngine';
import { resolvePsaGrade } from './gachaEngine';
import {
  createInitialCrimeState,
  createInitialEducation,
  createInitialRentals,
  createInitialStats,
  createInitialVehicles,
  EDUCATION_CATALOG,
  evaluateEnding,
  rollDailyBitLifeEvent,
} from './bitlifeEngine';
import { autoEatWhenHungry, createInitialInventory, createInitialOutfit } from './worldSimEngine';
import {
  FriendContact,
  HousingTier,
  LifeOrigin,
  LifeSimState,
  LoanRecord,
  PhoneMessage,
  TangibleAsset,
} from './types';

let msgSeq = 1;
let loanSeq = 1;

export function makeMessage(
  day: number,
  hour: number,
  senderTh: string,
  category: PhoneMessage['category'],
  bodyTh: string,
  urgent = false
): PhoneMessage {
  msgSeq += 1;
  return {
    id: `msg_${day}_${msgSeq}`,
    day,
    hour: Math.floor(hour),
    senderTh,
    category,
    bodyTh,
    urgent,
    read: false,
  };
}

export function createInitialAssets(origin: LifeOrigin = 'rich'): TangibleAsset[] {
  const isRich = origin === 'rich';
  const isMid = origin === 'middle';
  return [
    {
      id: 'asset_condo',
      nameTh: 'คอนโดมิเนียมกลางเมือง (2 ห้องนอน)',
      subtitleTh: 'โฉนดชื่อคุณเอง · พื้นฐานชีวิตระดับกลาง-สูง',
      propType: 'condo',
      marketValue: 240000,
      status: isRich ? 'owned' : 'sold',
      pawnPrincipal: 0,
      pawnDailyRate: 0.012,
      pawnDueDay: null,
      weeklyUpkeep: 420,
    },
    {
      id: 'asset_car',
      nameTh: 'รถสปอร์ตซีดานยุโรป (GT Line)',
      subtitleTh: 'กุญแจรถวางอยู่บนชั้นวาง · จำนำได้สูงสุด 65% ของมูลค่า',
      propType: 'car',
      marketValue: 48000,
      status: isRich ? 'owned' : 'sold',
      pawnPrincipal: 0,
      pawnDailyRate: 0.015,
      pawnDueDay: null,
      weeklyUpkeep: 180,
    },
    {
      id: 'asset_watch',
      nameTh: 'นาฬิกาสวิส Submariner Steel-Gold',
      subtitleTh: 'กล่องนาฬิกาหรูบนโต๊ะทำงาน · สภาพคล่องสูง',
      propType: 'watch',
      marketValue: 14500,
      status: isRich || isMid ? (isRich ? 'owned' : 'sold') : 'sold',
      pawnPrincipal: 0,
      pawnDailyRate: 0.018,
      pawnDueDay: null,
      weeklyUpkeep: 0,
    },
    {
      id: 'asset_gold',
      nameTh: 'ทองคำแท่ง 99.99% (ชุด 5 บาท)',
      subtitleTh: 'สินทรัพย์ปลอดภัยที่ซื้อเก็บเพิ่มได้',
      propType: 'gold',
      marketValue: 22000,
      status: 'sold',
      pawnPrincipal: 0,
      pawnDailyRate: 0.012,
      pawnDueDay: null,
      weeklyUpkeep: 0,
    },
    {
      id: 'asset_penthouse',
      nameTh: 'เพนต์เฮาส์ชั้น 58 วิวแม่น้ำ',
      subtitleTh: 'อัปเกรดห้องพัก 3D เป็นระดับสูงสุด (Luxury Penthouse)',
      propType: 'penthouse',
      marketValue: 680000,
      status: 'sold',
      pawnPrincipal: 0,
      pawnDailyRate: 0.01,
      pawnDueDay: null,
      weeklyUpkeep: 1200,
    },
  ];
}

export function createInitialFriends(): FriendContact[] {
  return [
    {
      id: 'friend_ton',
      nameTh: 'ต้น (เพื่อนสนิทมหาลัย)',
      relationTh: 'เพื่อนสนิท · ดอกเบี้ย 0% (คืนภายใน 7 วัน)',
      trust: 88,
      loanOutstanding: 0,
      maxBorrow: 8000,
      dueDay: null,
      status: 'good',
    },
    {
      id: 'friend_pim',
      nameTh: 'พี่พิม (พี่สาว)',
      relationTh: 'ครอบครัว · ดอกเบี้ย 0% (คืนภายใน 10 วัน)',
      trust: 92,
      loanOutstanding: 0,
      maxBorrow: 18000,
      dueDay: null,
      status: 'good',
    },
    {
      id: 'friend_boss',
      nameTh: 'พี่เอก (รุ่นพี่ที่ออฟฟิศ)',
      relationTh: 'เพื่อนร่วมงาน · ยืมฉุกเฉินระยะสั้น (คืนภายใน 5 วัน)',
      trust: 76,
      loanOutstanding: 0,
      maxBorrow: 5000,
      dueDay: null,
      status: 'good',
    },
  ];
}

export function computeHousingTier(
  state: Pick<LifeSimState, 'assets' | 'loans' | 'cash'> & { netWorth?: number }
): HousingTier {
  const ownsMansion = state.assets.some((a) => a.propType === 'mansion' && a.status === 'owned');
  const ownsPenthouse = state.assets.some((a) => a.propType === 'penthouse' && a.status === 'owned');
  const ownsCondo = state.assets.some((a) => a.propType === 'condo' && a.status === 'owned');
  const totalDebt = state.loans.reduce((sum, l) => sum + l.balance, 0);
  const nw = state.netWorth ?? state.cash - totalDebt;

  if (ownsMansion || (ownsPenthouse && nw >= 2200000)) return 5;
  if (ownsPenthouse || (ownsCondo && nw >= 650000)) return 4;
  if (ownsCondo) return 3;
  if (nw >= 9000 && totalDebt < 40000) return 2;
  return 1;
}

export function computeNetWorth(state: LifeSimState): number {
  const assetsVal = state.assets.reduce((acc, a) => {
    if (a.status === 'owned') return acc + a.marketValue;
    if (a.status === 'pawned') return acc + Math.max(0, a.marketValue - a.pawnPrincipal);
    return acc;
  }, 0);

  const stocksVal = state.stocks.reduce((acc, s) => {
    const longVal = s.sharesOwned * s.price;
    const shortQty = s.shortShares ?? 0;
    const shortAvg = s.shortAvgCost ?? 0;
    // Short collateral posted = shortQty * shortAvg; equity = collateral + unrealized PnL = shortQty * (2 * shortAvg - price)
    const shortEquity = shortQty > 0 ? Math.max(0, shortQty * (2 * shortAvg - s.price)) : 0;
    return acc + longVal + shortEquity;
  }, 0);
  const optionsVal = state.options.reduce(
    (acc, o) => acc + o.currentPremium * o.contracts * OPTION_CONTRACT_MULTIPLIER,
    0
  );
  const cryptoSpotVal = state.cryptos.reduce((acc, c) => acc + c.spotOwned * c.price, 0);
  const perpsEquity = state.perps.reduce((acc, p) => {
    const c = state.cryptos.find((x) => x.symbol === p.symbol);
    if (!c) return acc;
    return acc + Math.max(0, p.margin + calculatePerpUnrealizedPnl(p, c.price));
  }, 0);

  const polymarketVal = state.markets.reduce((acc, m) => {
    if (m.resolvedOutcome) return acc;
    return acc + m.yesShares * m.yesPrice + m.noShares * getNoPrice(m.yesPrice);
  }, 0);

  const skinsVal = state.skins.reduce((acc, s) => acc + s.marketValue, 0);
  const cardsVal = state.cards.reduce(
    (acc, c) => acc + (c.gradingStatus === 'graded' ? c.gradedValue : c.rawValue),
    0
  );

  const fixedIncomeVal = (state.fixedIncome ?? []).reduce(
    (acc, h) => acc + (h.defaulted ? 0 : h.currentValue),
    0
  );
  const rentalsVal = (state.rentals ?? []).reduce((acc, r) => acc + (r.owned ? r.price : 0), 0);
  const extraVehVal = (state.vehicles ?? [])
    .filter((v) => !v.stolen && v.id !== 'veh_start_gt') // don't double-count GT tangible asset
    .reduce((acc, v) => acc + Math.round(v.value * 0.8), 0);

  const loansDebt = state.loans.reduce((acc, l) => acc + l.balance, 0);
  const friendsDebt = state.friends.reduce((acc, f) => acc + f.loanOutstanding, 0);
  const cardTaxDebt = (state.crime?.creditCardBalance ?? 0) + (state.crime?.taxOwed ?? 0);

  return Math.round(
    state.cash +
      assetsVal +
      stocksVal +
      optionsVal +
      cryptoSpotVal +
      perpsEquity +
      polymarketVal +
      skinsVal +
      cardsVal +
      fixedIncomeVal +
      rentalsVal +
      extraVehVal -
      loansDebt -
      friendsDebt -
      cardTaxDebt
  );
}

export function computeTotalDebt(state: LifeSimState): number {
  const loansDebt = state.loans.reduce((acc, l) => acc + l.balance, 0);
  const friendsDebt = state.friends.reduce((acc, f) => acc + f.loanOutstanding, 0);
  const pawnDebt = state.assets.reduce(
    (acc, a) => acc + (a.status === 'pawned' ? a.pawnPrincipal : 0),
    0
  );
  const cardTax = (state.crime?.creditCardBalance ?? 0) + (state.crime?.taxOwed ?? 0);
  return Math.round(loansDebt + friendsDebt + pawnDebt + cardTax);
}

export function createInitialLifeState(origin: LifeOrigin = 'rich'): LifeSimState {
  const stocks = createInitialStocks().map((s) => {
    if (origin === 'poor') return { ...s, sharesOwned: 0, avgCost: 0 };
    if (origin === 'middle' && s.symbol === 'VOOX') return { ...s, sharesOwned: 12, avgCost: 500 };
    return s;
  });

  const vehicles = createInitialVehicles(origin);
  const startingCash = origin === 'rich' ? 25000 : origin === 'middle' ? 5500 : 650;
  const startingCredit = origin === 'rich' ? 765 : origin === 'middle' ? 675 : 540;
  const career =
    origin === 'rich'
      ? {
          jobId: 'senior_eng',
          titleTh: 'Senior Product Engineer',
          level: 1,
          weeklySalary: 4800,
          performance: 84,
          employed: true,
          warnings: 0,
          workedToday: false,
        }
      : origin === 'middle'
      ? {
          jobId: 'office_clerk',
          titleTh: 'พนักงานออฟฟิศฝ่ายประสานงาน',
          level: 1,
          weeklySalary: 1350,
          performance: 80,
          employed: true,
          warnings: 0,
          workedToday: false,
        }
      : {
          jobId: 'dishwasher',
          titleTh: 'พนักงานล้างจานร้านอาหาร',
          level: 1,
          weeklySalary: 320,
          performance: 75,
          employed: true,
          warnings: 0,
          workedToday: false,
        };

  const welcomeBody =
    origin === 'rich'
      ? 'คุณเริ่มต้นชีวิตในฐานะชนชั้นสูง มีคอนโด รถ GT นาฬิกาหรู เงินสด $25,000 และพอร์ต ETF — จะปั้นเป็นมหาเศรษฐีหรือติดพนันจนหมดตัว อยู่ที่คุณเลือก!'
      : origin === 'middle'
      ? 'คุณเริ่มต้นชีวิตพนักงานออฟฟิศชนชั้นกลาง เงินสด $5,500 และรถคู่ใจ 1 คัน — เรียนเพิ่ม อัปเกรดงาน ลงทุนพันธบัตร หรือเสี่ยงดวงพลิกชีวิต!'
      : 'คุณเกิดในครอบครัวฐานะยากจน เริ่มต้นในห้องเช่าโทรมๆ กับเงินติดตัว $650 และงานล้างจาน — ดิ้นรนสู้ชีวิต เรียนเพิ่ม ทำงาน หรือเข้าสู่โลกมืด!';

  const base: LifeSimState = {
    origin,
    day: 1,
    hour: 9,
    cash: startingCash,
    energy: 92,
    stress: origin === 'poor' ? 28 : 12,
    creditScore: startingCredit,
    housingTier: origin === 'rich' ? 3 : origin === 'middle' ? 2 : 1,
    stats: createInitialStats(origin),
    education: createInitialEducation(origin),
    career,
    assets: createInitialAssets(origin),
    fixedIncome: [],
    rentals: createInitialRentals(),
    vehicles: vehicles.map((v) => ({ ...v, fuel: v.fuel ?? 100, health: v.health ?? 100 })),
    activeVehicleId: vehicles[0]?.id ?? null,
    inventory: createInitialInventory(origin),
    outfit: createInitialOutfit(origin),
    activeGig: null,
    weather: 'clear',
    partner: null,
    pets: [],
    crime: { ...createInitialCrimeState(origin), heatLevel: 0 },
    pendingEvent: null,
    friends: createInitialFriends(),
    loans: [],
    stocks,
    options: [],
    cryptos: createInitialCryptos(),
    perps: [],
    markets: createInitialPredictionMarkets(1),
    skins: [],
    cards: [],
    messages: [
      makeMessage(1, 9, 'บันทึกชีวิตใหม่', 'system', welcomeBody),
      makeMessage(
        1,
        9,
        'ฝ่ายบุคคล (HR)',
        'work',
        `ตำแหน่งปัจจุบัน: ${career.titleTh} · เงินเดือน $${career.weeklySalary.toLocaleString('en-US')}/สัปดาห์ โอนทุกวันอาทิตย์อัตโนมัติ`
      ),
    ],
    casinoStats: {
      roundsPlayed: 0,
      netProfit: 0,
    },
    netWorthHistory: [0],
    whatIfHistory: [0],
    peakNetWorth: 0,
    totalPassiveEarned: 0,
    totalSalaryEarned: 0,
    endingType: null,
    bankrupt: false,
    endedReason: null,
  };

  const nw = computeNetWorth(base);
  base.netWorthHistory = [nw];
  base.whatIfHistory = [nw];
  base.peakNetWorth = nw;
  base.housingTier = computeHousingTier({ ...base, netWorth: nw });
  return base;
}

/** End-of-day rollover (runs whenever clock crosses 24:00 or player clicks Sleep) */
function runEndOfDay(state: LifeSimState, rng: () => number): LifeSimState {
  const nextDay = state.day + 1;
  let cash = state.cash;
  let stress = state.stress;
  let creditScore = state.creditScore;
  let totalPassiveEarned = state.totalPassiveEarned;
  let totalSalaryEarned = state.totalSalaryEarned;
  const newMsgs: PhoneMessage[] = [];

  // BitLife stats daily tick
  let inventory = state.inventory;
  let energy = state.energy;
  const stats = { ...state.stats };
  stats.hunger = Math.max(0, stats.hunger - 18);
  stats.tilt = Math.max(0, stats.tilt - 14);
  if (nextDay % 30 === 0) stats.ageYears += 1;

  if (stats.hunger <= 25) {
    const autoRes = autoEatWhenHungry({
      ...state,
      inventory,
      energy,
      stress,
      stats,
    });
    if (autoRes.consumedName) {
      inventory = autoRes.state.inventory;
      energy = autoRes.state.energy;
      stress = autoRes.state.stress;
      stats.hunger = autoRes.state.stats.hunger;
      stats.tilt = autoRes.state.stats.tilt;
      newMsgs.push(
        makeMessage(
          nextDay,
          8,
          'กระเป๋าสัมภาระ',
          'system',
          `คุณหิวจัด! ระบบหยิบ "${autoRes.consumedName}" จากกระเป๋ามากินอัตโนมัติ (อิ่ม ${stats.hunger}%)`
        )
      );
    }
  }

  // Starvation is non-lethal (health bottoms out at 15%, never kills)
  if (stats.hunger === 0) {
    stats.health = Math.max(15, stats.health - 6);
    stats.happiness = Math.max(0, stats.happiness - 5);
    newMsgs.push(
      makeMessage(
        nextDay,
        8,
        'เตือนภัยหิวโซ',
        'system',
        'คุณหิวโซจนหน้ามืด แต่ระบบช่วยประคองชีวิตไว้! รีบไปกินข้าวหรือสั่งอาหารด่วน',
        true
      )
    );
  } else if (stats.hunger <= 25) {
    stats.happiness = Math.max(0, stats.happiness - 3);
    newMsgs.push(
      makeMessage(
        nextDay,
        8,
        'แจ้งเตือนความหิว',
        'system',
        `ความอิ่มเหลือ ${stats.hunger}% แล้ว! รีบไปกินข้าวหรือซื้อข้าวติดกระเป๋าไว้นะ`,
        true
      )
    );
  } else if (stats.hunger >= 45 && stats.health < 100) {
    stats.health = Math.min(100, stats.health + 4);
  }

  if (state.pets.length > 0) {
    stats.happiness = Math.min(100, stats.happiness + 3);
  }

  // Education progress
  const education = { ...state.education };
  if (education.activeCourseId) {
    education.daysRemaining = Math.max(0, education.daysRemaining - 1);
    if (education.daysRemaining === 0) {
      const course = EDUCATION_CATALOG.find((c) => c.id === education.activeCourseId);
      education.completedIds = [...education.completedIds, education.activeCourseId];
      education.activeCourseId = null;
      if (course) {
        stats.smarts = Math.min(100, stats.smarts + course.smartsGain);
        stats.reputation = Math.min(100, stats.reputation + course.reputationGain);
        stats.happiness = Math.min(100, stats.happiness + 12);
        newMsgs.push(
          makeMessage(
            nextDay,
            9,
            'สถาบันการศึกษา',
            'work',
            `ยินดีด้วย! คุณเรียนจบ "${course.nameTh}" แล้ว (+ความฉลาด ${course.smartsGain}, +ชื่อเสียง ${course.reputationGain})`
          )
        );
      }
    }
  }

  // Crime / Prison / Credit Card / Taxes
  const crime = { ...state.crime };
  if (crime.inPrisonDays > 0) {
    crime.inPrisonDays -= 1;
    stats.happiness = Math.max(0, stats.happiness - 4);
    if (crime.inPrisonDays === 0) {
      newMsgs.push(
        makeMessage(nextDay, 8, 'เรือนจำกลาง', 'crime', 'คุณพ้นโทษและได้รับอิสรภาพแล้ว! ลองเริ่มต้นชีวิตใหม่หรือกลับเข้าวงการก็ได้')
      );
    }
  }

  if (crime.creditCardBalance > 0) {
    crime.creditCardBalance = Math.round(crime.creditCardBalance * 1.032); // 3.2%/day brutal cash advance
  }

  // 1. Career daily performance & weekly salary (every 7 days, paused if in prison)
  let career = { ...state.career, workedToday: false };
  if (career.employed && crime.inPrisonDays === 0) {
    if (!state.career.workedToday && state.day > 1) {
      career.performance = Math.max(10, career.performance - 6);
    } else {
      career.performance = Math.min(100, career.performance + 2);
    }

    if (stress > 80) {
      career.performance = Math.max(5, career.performance - 7);
    }

    if (nextDay % 7 === 0) {
      const salary = career.weeklySalary;
      cash += salary;
      totalSalaryEarned += salary;
      newMsgs.push(
        makeMessage(
          nextDay,
          8,
          'ฝ่ายบุคคล (HR)',
          'work',
          `โอนเงินเดือนประจำสัปดาห์ +$${salary.toLocaleString('en-US')} เข้าบัญชีเรียบร้อยแล้ว`
        )
      );

      if (career.performance >= 92 && stress < 45 && career.level < 4) {
        career.level += 1;
        career.weeklySalary = Math.round(career.weeklySalary * 1.2);
        newMsgs.push(
          makeMessage(
            nextDay,
            9,
            'ฝ่ายบุคคล (HR)',
            'work',
            `เลื่อนขั้น Level ${career.level}! เงินเดือนใหม่ $${career.weeklySalary.toLocaleString('en-US')}/สัปดาห์`
          )
        );
      } else if (career.performance < 35) {
        career.warnings += 1;
        if (career.warnings >= 2) {
          career.employed = false;
          stress = Math.min(100, stress + 22);
          newMsgs.push(
            makeMessage(
              nextDay,
              9,
              'ฝ่ายบุคคล (HR)',
              'work',
              'บริษัทขอเลิกจ้างคุณทันทีเนื่องจากขาดงานและประสิทธิภาพต่ำกว่าเกณฑ์ต่อเนื่อง',
              true
            )
          );
        } else {
          newMsgs.push(
            makeMessage(
              nextDay,
              9,
              'ฝ่ายบุคคล (HR)',
              'work',
              'ใบเตือนครั้งที่ 1: ผลงานของคุณตกลงมากเพราะความเครียดและการไม่เข้างาน หากไม่ปรับปรุงจะถูกเลิกจ้าง',
              true
            )
          );
        }
      }
    }
  }

  // 2. Weekly Stock Dividends + Fixed Income Coupons + Mutual Fund Growth + Rental Rent + Upkeep + Taxes
  let fixedIncome = [...(state.fixedIncome ?? [])];
  if (nextDay % 7 === 0) {
    let dividendTotal = 0;
    for (const s of state.stocks) {
      if (s.sharesOwned > 0 && s.dividendYieldAnnual > 0) {
        dividendTotal += (s.sharesOwned * s.price * s.dividendYieldAnnual) / 14;
      }
    }
    dividendTotal = Math.round(dividendTotal);
    if (dividendTotal > 0) {
      cash += dividendTotal;
      totalPassiveEarned += dividendTotal;
      newMsgs.push(
        makeMessage(
          nextDay,
          8,
          'พอร์ตกองทุน & หุ้นปันผล',
          'market',
          `รับเงินปันผลหุ้น/ETF อัตโนมัติ +$${dividendTotal.toLocaleString('en-US')}`
        )
      );
    }

    // Fixed income coupons & junk bond default checks
    let couponSum = 0;
    fixedIncome = fixedIncome.map((h) => {
      if (h.defaulted) return h;
      if (h.defaultRiskWeekly > 0 && rng() < h.defaultRiskWeekly) {
        newMsgs.push(
          makeMessage(
            nextDay,
            9,
            'ตลาดตราสารหนี้',
            'market',
            `เบี้ยวหนี้!! ${h.nameTh} ผิดนัดชำระหนี้ (Default) สูญเงินต้น $${h.principal.toLocaleString('en-US')}!`,
            true
          )
        );
        stress = Math.min(100, stress + 14);
        return { ...h, currentValue: 0, defaulted: true };
      }
      const weeklyRate = h.annualYield / 14; // Accelerated sim yield
      if (h.kind === 'mutual_fund') {
        const marketJitter = (rng() - 0.42) * (h.productId === 'mf_ai_tech' ? 0.08 : 0.025);
        const nextVal = Math.max(Math.round(h.principal * 0.4), Math.round(h.currentValue * (1 + weeklyRate + marketJitter)));
        return { ...h, currentValue: nextVal };
      }
      const coupon = Math.round(h.principal * weeklyRate);
      couponSum += coupon;
      return h;
    });
    if (couponSum > 0) {
      cash += couponSum;
      totalPassiveEarned += couponSum;
      newMsgs.push(
        makeMessage(nextDay, 8, 'พันธบัตร & เงินฝากประจำ', 'market', `รับดอกเบี้ยคูปองประจำสัปดาห์ +$${couponSum.toLocaleString('en-US')}`)
      );
    }

    // Rental Real Estate weekly passive rent
    const rentTotal = (state.rentals ?? []).reduce((sum, r) => sum + (r.owned ? r.weeklyRent : 0), 0);
    if (rentTotal > 0) {
      cash += rentTotal;
      totalPassiveEarned += rentTotal;
      newMsgs.push(
        makeMessage(nextDay, 8, 'ผู้จัดการอสังหาฯ ให้เช่า', 'market', `เก็บค่าเช่าอสังหาริมทรัพย์ประจำสัปดาห์ +$${rentTotal.toLocaleString('en-US')}`)
      );
    }

    // Pet upkeep + Property upkeep
    const petCost = state.pets.length * 45;
    const upkeep =
      state.assets.reduce((acc, a) => acc + (a.status === 'owned' ? a.weeklyUpkeep : 0), 0) + petCost;
    if (upkeep > 0) {
      cash -= upkeep;
      newMsgs.push(
        makeMessage(
          nextDay,
          8,
          'นิติบุคคล & ค่าบำรุงรักษา',
          'system',
          `หักค่าส่วนกลาง/ดูแลทรัพย์สินและสัตว์เลี้ยงประจำสัปดาห์ -$${upkeep.toLocaleString('en-US')}`
        )
      );
    }

    // Weekly Tax assessment
    if (crime.taxOwed > 0) {
      crime.taxEvadedCount += 1;
      crime.wantedLevel = Math.min(5, crime.wantedLevel + 1);
      crime.taxOwed = Math.round(crime.taxOwed * 1.15);
      newMsgs.push(
        makeMessage(
          nextDay,
          10,
          'กรมสรรพากร',
          'crime',
          `ค้างชำระภาษี! โดนเบี้ยปรับรวม $${crime.taxOwed.toLocaleString('en-US')} และออกหมายเรียก (+1⭐ ตำรวจ)`,
          true
        )
      );
    }
    const weeklyIncomeBase = (career.employed ? career.weeklySalary : 0) + dividendTotal + couponSum + rentTotal;
    const newTax = Math.round(weeklyIncomeBase * 0.08);
    if (newTax >= 120) {
      crime.taxOwed += newTax;
    }
  }

  // 3. Pawn Shop daily interest & forfeiture check
  let assets = state.assets.map((a) => {
    if (a.status !== 'pawned') return a;
    const nextPrincipal = Math.round(a.pawnPrincipal * (1 + a.pawnDailyRate));
    if (a.pawnDueDay !== null && nextDay > a.pawnDueDay) {
      newMsgs.push(
        makeMessage(
          nextDay,
          9,
          'โรงรับจำนำทรัพย์ทองคำ',
          'bank',
          `หลุดจำนำ! "${a.nameTh}" เกินกำหนดไถ่ถอนและถูกยึดขายทอดตลาดแล้ว`,
          true
        )
      );
      stress = Math.min(100, stress + 14);
      return { ...a, status: 'seized' as const, pawnPrincipal: 0, pawnDueDay: null };
    }
    return { ...a, pawnPrincipal: nextPrincipal };
  });

  // 4. Friends trust & overdue reminders
  const friends = state.friends.map((f) => {
    if (f.loanOutstanding <= 0) return f;
    if (f.dueDay !== null && nextDay > f.dueDay) {
      const nextTrust = Math.max(0, f.trust - 14);
      const nextStatus = nextTrust <= 15 ? 'cut_off' : nextTrust <= 50 ? 'strained' : 'good';
      newMsgs.push(
        makeMessage(
          nextDay,
          10,
          f.nameTh,
          'friend',
          nextStatus === 'cut_off'
            ? `เกินไปแล้วนะ เงิน $${f.loanOutstanding.toLocaleString('en-US')} ยังไม่คืนอีก เราคงคุยกันไม่เหมือนเดิมแล้ว`
            : `เฮ้ย ครบกำหนดคืนเงิน $${f.loanOutstanding.toLocaleString('en-US')} แล้วนะ อย่าหายเงียบแบบนี้สิ`,
          true
        )
      );
      stress = Math.min(100, stress + 8);
      return { ...f, trust: nextTrust, status: nextStatus as FriendContact['status'] };
    }
    return f;
  });

  // 5. Bank & Loan Shark compounding daily interest + asset seizure escalation
  let seizureTriggered = false;
  const loans: LoanRecord[] = state.loans.map((l) => {
    const accruedBalance = Math.round(l.balance * (1 + l.dailyRate));
    const overdue = nextDay > l.dueDay;
    const missedDays = overdue ? l.missedDays + 1 : l.missedDays;

    if (overdue) {
      creditScore = Math.max(300, creditScore - (l.lenderType === 'bank' ? 22 : 10));
      stress = Math.min(100, stress + (l.lenderType === 'shark' ? 14 : 7));

      if (l.lenderType === 'shark') {
        newMsgs.push(
          makeMessage(
            nextDay,
            9,
            l.lenderNameTh,
            'shark',
            missedDays >= 2
              ? `ค้างหนี้ ${missedDays} วันแล้ว! ยอดพุ่งเป็น $${accruedBalance.toLocaleString('en-US')} — คนของเราจะเข้าไปยึดของในห้องคุณวันนี้!`
              : `เตือนครั้งที่ 1: เลยกำหนดจ่ายหนี้นอกระบบแล้ว ยอดดอกทบต้นเป็น $${accruedBalance.toLocaleString('en-US')} รีบหามาคืน`,
            true
          )
        );
        if (missedDays >= 2) seizureTriggered = true;
      } else {
        newMsgs.push(
          makeMessage(
            nextDay,
            9,
            l.lenderNameTh,
            'bank',
            `แจ้งเตือนค้างชำระสินเชื่อธนาคาร ยอดคงค้าง $${accruedBalance.toLocaleString('en-US')} เครดิตสกอร์ถูกปรับลดเหลือ ${creditScore}`,
            true
          )
        );
        if (missedDays >= 4) seizureTriggered = true;
      }
    }

    return { ...l, balance: accruedBalance, missedDays };
  });

  if (seizureTriggered) {
    const order: TangibleAsset['propType'][] = ['watch', 'gold', 'car', 'condo', 'penthouse'];
    for (const pType of order) {
      const idx = assets.findIndex((a) => a.propType === pType && a.status === 'owned');
      if (idx !== -1) {
        const seized = assets[idx];
        assets = assets.map((a, i) =>
          i === idx ? { ...a, status: 'seized', pawnPrincipal: 0, pawnDueDay: null } : a
        );
        const liquidationCredit = Math.round(seized.marketValue * 0.75);
        const worstLoan = loans.find((l) => l.missedDays >= 2);
        if (worstLoan) {
          worstLoan.balance = Math.max(0, worstLoan.balance - liquidationCredit);
          worstLoan.missedDays = 0;
          worstLoan.dueDay = nextDay + 5;
        }
        newMsgs.push(
          makeMessage(
            nextDay,
            11,
            'ฝ่ายบังคับคดี / ทวงหนี้',
            'shark',
            `ทรัพย์สิน "${seized.nameTh}" ถูกยึดบังคับขายทอดตลาดหักหนี้ $${liquidationCredit.toLocaleString('en-US')}!`,
            true
          )
        );
        break;
      }
    }
  }

  const activeLoans = loans.filter((l) => l.balance > 0);

  // 6. Pending PSA Grading Resolution
  const cards = state.cards.map((c) => {
    if (c.gradingStatus === 'pending' && c.readyDay !== null && nextDay >= c.readyDay) {
      const graded = resolvePsaGrade(c, rng);
      newMsgs.push(
        makeMessage(
          nextDay,
          10,
          'ศูนย์ประเมินเกรด PSA Vault',
          'system',
          `ผลเกรดการ์ด "${graded.cardName}" ออกแล้ว! ได้เกรด PSA ${graded.grade} มูลค่าประเมิน $${graded.gradedValue.toLocaleString('en-US')}`,
          graded.grade === 10
        )
      );
      return graded;
    }
    return c;
  });

  // Partner gentle decay if ignored
  const partner = state.partner
    ? { ...state.partner, affection: Math.max(10, state.partner.affection - 2) }
    : null;

  const stocks = state.stocks.map((s) => ({ ...s, prevClose: s.price }));

  const draft: LifeSimState = {
    ...state,
    day: nextDay,
    hour: 8,
    cash: Math.round(cash),
    energy,
    inventory,
    stress: Math.max(0, Math.min(100, Math.round(stress))),
    creditScore,
    stats,
    education,
    crime,
    partner,
    career,
    assets,
    fixedIncome,
    friends,
    loans: activeLoans,
    stocks,
    cards,
    totalPassiveEarned,
    totalSalaryEarned,
    messages: [...newMsgs, ...state.messages].slice(0, 40),
  };

  const nw = computeNetWorth(draft);
  const housingTier = computeHousingTier({ ...draft, netWorth: nw });
  const totalDebt = computeTotalDebt(draft);
  const hasOwnedAssets = draft.assets.some((a) => a.status === 'owned');
  const bankrupt = nw < -25000 && draft.cash < 50 && !hasOwnedAssets && totalDebt > 25000;

  // What-If Baseline: grows steadily via salary saving + 0.12% daily ETF/bond compounding
  const prevWhatIf = draft.whatIfHistory[draft.whatIfHistory.length - 1] ?? nw;
  const dailyWhatIfSave = Math.round((draft.career.weeklySalary * 0.65) / 7);
  const nextWhatIf = Math.round(prevWhatIf * 1.0014 + dailyWhatIfSave);

  const pendingEvent = rollDailyBitLifeEvent(draft, rng);
  const nextDraft: LifeSimState = {
    ...draft,
    housingTier,
    pendingEvent: draft.pendingEvent ?? pendingEvent,
    netWorthHistory: [...draft.netWorthHistory, nw].slice(-30),
    whatIfHistory: [...draft.whatIfHistory, nextWhatIf].slice(-30),
    peakNetWorth: Math.max(draft.peakNetWorth, nw),
    bankrupt,
    endedReason: bankrupt
      ? 'คุณสูญเสียทรัพย์สินทั้งหมดและจมอยู่กับหนี้สินเกินกว่าจะฟื้นตัวได้ (ล้มละลาย)'
      : draft.endedReason,
  };

  const endingEval = evaluateEnding(nextDraft, nw);
  return {
    ...nextDraft,
    endingType: endingEval.endingType,
    endedReason: endingEval.reason ?? nextDraft.endedReason,
  };
}

export function tickSimulation(
  state: LifeSimState,
  hoursDelta: number,
  rng: () => number = Math.random
): LifeSimState {
  if (state.bankrupt || state.endingType) return state;

  const prevHour = state.hour;
  const rawNextHour = prevHour + hoursDelta;
  const crossedMidnight = rawNextHour >= 24;
  const nextHour = crossedMidnight ? rawNextHour - 24 : rawNextHour;
  const crossedFunding = Math.floor(prevHour / 8) !== Math.floor(rawNextHour / 8);

  const stockTick = tickStocksAndOptions(
    state.stocks,
    state.options,
    state.day,
    crossedMidnight ? 23.9 : nextHour,
    rng
  );
  const cryptoTick = tickCryptosAndPerps(state.cryptos, state.perps, crossedFunding, rng);
  const pmTick = tickPredictionMarkets(state.markets, state.day, rng);

  const cash = state.cash + stockTick.expiredPayout + pmTick.resolvedPayout - cryptoTick.fundingFeeTotal;
  let stress = state.stress;
  const energy = Math.max(0, state.energy - hoursDelta * 1.4);
  const alerts: PhoneMessage[] = [];

  if (stockTick.headline) {
    alerts.push(makeMessage(state.day, nextHour, 'Bloomberg Desk', 'market', stockTick.headline));
  }
  if (cryptoTick.rugNote) {
    stress = Math.min(100, stress + 5);
    alerts.push(makeMessage(state.day, nextHour, 'On-Chain Alert', 'market', cryptoTick.rugNote, true));
  }
  for (const liq of cryptoTick.liquidatedNotes) {
    stress = Math.min(100, stress + 6);
    alerts.push(makeMessage(state.day, nextHour, 'Perp Margin Engine', 'market', liq, true));
  }
  if (pmTick.breakingNews) {
    alerts.push(makeMessage(state.day, nextHour, 'Polymarket Wire', 'market', pmTick.breakingNews));
  }
  for (const note of pmTick.resolvedNotes) {
    alerts.push(makeMessage(state.day, nextHour, 'Polymarket Settlement', 'market', note));
  }

  const hasHighLev = cryptoTick.perps.some((p) => p.leverage >= 25);
  if (hasHighLev) stress = Math.min(100, stress + hoursDelta * 0.45);
  if (energy < 15) stress = Math.min(100, stress + hoursDelta * 0.45);

  let nextState: LifeSimState = {
    ...state,
    hour: Number(nextHour.toFixed(2)),
    cash: Math.round(cash),
    energy: Math.round(energy),
    stress: Math.round(stress),
    stocks: stockTick.stocks,
    options: stockTick.options,
    cryptos: cryptoTick.cryptos,
    perps: cryptoTick.perps,
    markets: pmTick.markets,
    messages: alerts.length > 0 ? [...alerts, ...state.messages].slice(0, 40) : state.messages,
  };

  if (nextState.stats.hunger <= 25) {
    const autoRes = autoEatWhenHungry(nextState);
    if (autoRes.consumedName) {
      nextState = {
        ...autoRes.state,
        messages: [
          makeMessage(
            state.day,
            nextHour,
            'กระเป๋าสัมภาระ',
            'system',
            `หิวจัด! หยิบ "${autoRes.consumedName}" จากกระเป๋ามากินอัตโนมัติ (อิ่ม ${autoRes.state.stats.hunger}%)`
          ),
          ...nextState.messages,
        ].slice(0, 40),
      };
    }
  }

  if (crossedMidnight) {
    nextState = runEndOfDay(nextState, rng);
  } else {
    const nw = computeNetWorth(nextState);
    nextState.housingTier = computeHousingTier({ ...nextState, netWorth: nw });
    nextState.peakNetWorth = Math.max(nextState.peakNetWorth, nw);
  }

  return nextState;
}

export function sleepToNextDay(state: LifeSimState, rng: () => number = Math.random): LifeSimState {
  if (state.bankrupt || state.endingType) return state;
  const hoursToMidnight = Math.max(0.5, 24 - state.hour);
  const settled = tickSimulation(state, hoursToMidnight, rng);
  return {
    ...settled,
    hour: 8,
    energy: Math.min(100, Math.max(82, settled.energy + 65)),
    stress: Math.max(0, settled.stress - 14),
  };
}

export function performWorkShift(state: LifeSimState): LifeSimState {
  if (state.crime.inPrisonDays > 0 || !state.career.employed || state.career.workedToday || state.energy < 22) {
    return state;
  }
  const dailyPay = Math.max(45, Math.round((state.career.weeklySalary / 5) * 1.1));
  return {
    ...state,
    hour: Math.min(23, state.hour + 3),
    energy: Math.max(0, state.energy - 22),
    stress: Math.min(100, state.stress + 4),
    cash: state.cash + dailyPay,
    totalSalaryEarned: state.totalSalaryEarned + dailyPay,
    stats: {
      ...state.stats,
      hunger: Math.max(0, state.stats.hunger - 10),
      smarts: Math.min(100, state.stats.smarts + 1),
    },
    career: {
      ...state.career,
      workedToday: true,
      performance: Math.min(100, state.career.performance + 8),
    },
    messages: [
      makeMessage(
        state.day,
        state.hour,
        'ฝ่ายบุคคล (HR)',
        'work',
        `เข้างานวันนี้สำเร็จ! รับค่าจ้างรายวันทันที +$${dailyPay.toLocaleString('en-US')} (+ผลงาน 8%)`
      ),
      ...state.messages,
    ].slice(0, 40),
  };
}

export function sellTangibleAsset(state: LifeSimState, assetId: string): LifeSimState {
  const target = state.assets.find((a) => a.id === assetId && a.status === 'owned');
  if (!target) return state;
  const proceeds = Math.round(target.marketValue * 0.92);
  const assets = state.assets.map((a) =>
    a.id === assetId ? { ...a, status: 'sold' as const } : a
  );
  const next: LifeSimState = {
    ...state,
    cash: state.cash + proceeds,
    assets,
    stress: Math.min(100, state.stress + (target.propType === 'condo' ? 16 : 6)),
  };
  const nw = computeNetWorth(next);
  next.housingTier = computeHousingTier({ ...next, netWorth: nw });
  return next;
}

export function buyTangibleAsset(state: LifeSimState, assetId: string): LifeSimState {
  const target = state.assets.find(
    (a) => a.id === assetId && (a.status === 'sold' || a.status === 'seized')
  );
  if (!target || state.cash < target.marketValue) return state;
  const assets = state.assets.map((a) =>
    a.id === assetId ? { ...a, status: 'owned' as const, pawnPrincipal: 0, pawnDueDay: null } : a
  );
  const next: LifeSimState = {
    ...state,
    cash: state.cash - target.marketValue,
    assets,
    stress: Math.max(0, state.stress - 10),
  };
  const nw = computeNetWorth(next);
  next.housingTier = computeHousingTier({ ...next, netWorth: nw });
  return next;
}

export function pawnTangibleAsset(state: LifeSimState, assetId: string): LifeSimState {
  const target = state.assets.find((a) => a.id === assetId && a.status === 'owned');
  if (!target) return state;
  const advance = Math.round(target.marketValue * 0.65);
  const assets = state.assets.map((a) =>
    a.id === assetId
      ? {
          ...a,
          status: 'pawned' as const,
          pawnPrincipal: advance,
          pawnDueDay: state.day + 10,
        }
      : a
  );
  const next: LifeSimState = {
    ...state,
    cash: state.cash + advance,
    assets,
    stress: Math.min(100, state.stress + 8),
  };
  const nw = computeNetWorth(next);
  next.housingTier = computeHousingTier({ ...next, netWorth: nw });
  return next;
}

export function redeemTangibleAsset(state: LifeSimState, assetId: string): LifeSimState {
  const target = state.assets.find((a) => a.id === assetId && a.status === 'pawned');
  if (!target || state.cash < target.pawnPrincipal) return state;
  const assets = state.assets.map((a) =>
    a.id === assetId
      ? { ...a, status: 'owned' as const, pawnPrincipal: 0, pawnDueDay: null }
      : a
  );
  const next: LifeSimState = {
    ...state,
    cash: state.cash - target.pawnPrincipal,
    assets,
    stress: Math.max(0, state.stress - 6),
  };
  const nw = computeNetWorth(next);
  next.housingTier = computeHousingTier({ ...next, netWorth: nw });
  return next;
}

export function borrowFromFriend(
  state: LifeSimState,
  friendId: string,
  amount: number
): LifeSimState {
  const f = state.friends.find((x) => x.id === friendId);
  if (!f || f.status === 'cut_off' || amount <= 0) return state;
  const remainingCap = Math.max(0, Math.round((f.maxBorrow * f.trust) / 100) - f.loanOutstanding);
  const approved = Math.min(amount, remainingCap);
  if (approved <= 0) return state;

  const trustHit = Math.min(20, Math.max(5, Math.round((approved / f.maxBorrow) * 18)));
  const friends = state.friends.map((x) => {
    if (x.id !== friendId) return x;
    const nextTrust = Math.max(0, x.trust - trustHit);
    return {
      ...x,
      loanOutstanding: x.loanOutstanding + approved,
      trust: nextTrust,
      dueDay: x.dueDay ?? state.day + 7,
      status: (nextTrust <= 15 ? 'cut_off' : nextTrust <= 50 ? 'strained' : 'good') as FriendContact['status'],
    };
  });

  return {
    ...state,
    cash: state.cash + approved,
    friends,
    stress: Math.min(100, state.stress + 5),
    messages: [
      makeMessage(
        state.day,
        state.hour,
        f.nameTh,
        'friend',
        `โอนให้แล้วนะ $${approved.toLocaleString('en-US')} รีบเอามาคืนภายในวันที่ ${state.day + 7} ด้วยล่ะ`
      ),
      ...state.messages,
    ].slice(0, 40),
  };
}

export function repayFriend(state: LifeSimState, friendId: string, amount: number): LifeSimState {
  const f = state.friends.find((x) => x.id === friendId);
  if (!f || f.loanOutstanding <= 0 || amount <= 0) return state;
  const pay = Math.min(amount, f.loanOutstanding, state.cash);
  if (pay <= 0) return state;

  const friends = state.friends.map((x) => {
    if (x.id !== friendId) return x;
    const nextBal = x.loanOutstanding - pay;
    const nextTrust = Math.min(100, x.trust + (nextBal === 0 ? 14 : 4));
    return {
      ...x,
      loanOutstanding: nextBal,
      trust: nextTrust,
      dueDay: nextBal === 0 ? null : x.dueDay,
      status: (nextTrust <= 15 ? 'cut_off' : nextTrust <= 50 ? 'strained' : 'good') as FriendContact['status'],
    };
  });

  return {
    ...state,
    cash: state.cash - pay,
    friends,
    stress: Math.max(0, state.stress - 5),
  };
}

export function takeLoan(
  state: LifeSimState,
  lenderType: 'bank' | 'shark',
  amount: number
): LifeSimState {
  if (amount <= 0) return state;
  if (lenderType === 'bank') {
    if (state.creditScore < 580 || !state.career.employed) return state;
    const existingBank = state.loans
      .filter((l) => l.lenderType === 'bank')
      .reduce((s, l) => s + l.balance, 0);
    const maxBank = Math.round((state.creditScore - 500) * 220);
    const approved = Math.min(amount, Math.max(0, maxBank - existingBank));
    if (approved <= 0) return state;

    loanSeq += 1;
    const rec: LoanRecord = {
      id: `loan_bank_${state.day}_${loanSeq}`,
      lenderType: 'bank',
      lenderNameTh: 'สินเชื่อส่วนบุคคล ธนาคารเมโทร',
      principal: approved,
      balance: approved,
      dailyRate: 0.008,
      openedDay: state.day,
      dueDay: state.day + 14,
      missedDays: 0,
    };
    return {
      ...state,
      cash: state.cash + approved,
      creditScore: Math.max(300, state.creditScore - 18),
      loans: [...state.loans, rec],
      stress: Math.min(100, state.stress + 7),
    };
  }

  const capped = Math.min(amount, 45000);
  loanSeq += 1;
  const rec: LoanRecord = {
    id: `loan_shark_${state.day}_${loanSeq}`,
    lenderType: 'shark',
    lenderNameTh: 'เสี่ยหมี เงินด่วนนอกระบบ (8.5%/วัน)',
    principal: capped,
    balance: capped,
    dailyRate: 0.085,
    openedDay: state.day,
    dueDay: state.day + 5,
    missedDays: 0,
  };
  return {
    ...state,
    cash: state.cash + capped,
    loans: [...state.loans, rec],
    stress: Math.min(100, state.stress + 16),
    messages: [
      makeMessage(
        state.day,
        state.hour,
        rec.lenderNameTh,
        'shark',
        `โอนให้ $${capped.toLocaleString('en-US')} แล้ว ดอกเบี้ยทบต้นวันละ 8.5% ครบกำหนดวันที่ ${rec.dueDay} อย่าเบี้ยวล่ะ`,
        true
      ),
      ...state.messages,
    ].slice(0, 40),
  };
}

export function repayLoan(state: LifeSimState, loanId: string, amount: number): LifeSimState {
  const loan = state.loans.find((l) => l.id === loanId);
  if (!loan || amount <= 0 || state.cash <= 0) return state;
  const pay = Math.min(amount, loan.balance, state.cash);
  const nextLoans = state.loans
    .map((l) => (l.id === loanId ? { ...l, balance: l.balance - pay } : l))
    .filter((l) => l.balance > 0);

  return {
    ...state,
    cash: state.cash - pay,
    loans: nextLoans,
    creditScore: Math.min(850, state.creditScore + (pay >= loan.balance ? 16 : 4)),
    stress: Math.max(0, state.stress - (loan.lenderType === 'shark' ? 12 : 6)),
  };
}
