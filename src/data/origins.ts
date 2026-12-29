import { LifeOrigin, PropertyTier, ThaiOriginId } from '../types/game';

export interface ThaiOriginDef {
  id: ThaiOriginId;
  tierLabelTh: string;
  titleTh: string;
  subtitleTh: string;
  descriptionTh: string;
  difficultyTh: 'โหดมาก' | 'ยาก' | 'กลาง' | 'สบาย' | 'มหาเศรษฐี';
  accentHex: string;
  cashThb: number;
  bankBalanceThb: number;
  savingsThb: number;
  creditLimitThb: number;
  creditDebtThb: number;
  loanSharkDebtThb: number;
  startingProperty: {
    propertyId: string;
    nameTh: string;
    tier: PropertyTier;
    monthlyRentThb: number;
    owned: boolean;
  };
  startingVehicle: {
    modelId: string;
    nameTh: string;
    colorHex: string;
    topSpeed: number;
    engineStage: number;
    turboStage: number;
    rims: string;
  } | null;
  startingOutfitId: string;
  startingDegrees: string[];
  startingCareer: {
    careerId: string;
    titleTh: string;
    category: 'hourly' | 'daily' | 'corporate' | 'business';
    stage: 'intern' | 'full_time';
    level: number;
    monthlySalaryThb: number;
  } | null;
  dailyFixedObligationThb: number; // ค่าใช้จ่ายบังคับต่อวัน (เช่น ส่งบ้าน / ค่าน้ำไฟ / ค่าดูแลคฤหาสน์)
  stats: {
    energy: number;
    hunger: number;
    thirst: number;
    happiness: number;
    smarts: number;
    looks: number;
    reputation: number;
    stress: number;
    heightCm: number;
    ageYears: number;
  };
}

/**
 * 9 ภูมิหลังชีวิตคนไทย 2026 อ้างอิงข้อมูลรายได้-หนี้ครัวเรือนไทยจริง
 * แตกต่างกันชัดทั้งเงินสด หนี้สิน รถ บ้าน อาชีพ วุฒิ และภาระค่าใช้จ่ายรายวัน
 */
export const THAI_ORIGINS: readonly ThaiOriginDef[] = [
  {
    id: 'slum_debt',
    tierLabelTh: 'ระดับ 1 • เริ่มต้นติดลบ',
    titleTh: 'เด็กสลัมติดหนี้นอกระบบ',
    subtitleTh: 'เงินสด ฿650 • หนี้แก๊งทวงหนี้ ฿45,000',
    descriptionTh: 'ไม่มีรถ ไม่มีปริญญา ต้องรับจ้างรายวันหนีเจ้าหนี้ดอกเบี้ยโหด รอดไปวันๆ แล้วพลิกชีวิตให้ได้',
    difficultyTh: 'โหดมาก',
    accentHex: '#ef4444',
    cashThb: 650,
    bankBalanceThb: 200,
    savingsThb: 0,
    creditLimitThb: 8000,
    creditDebtThb: 4500,
    loanSharkDebtThb: 45000,
    startingProperty: {
      propertyId: 'prop_dorm_1',
      nameTh: 'ห้องเช่าพัดลมซอยตัน',
      tier: 'dorm',
      monthlyRentThb: 2800,
      owned: false,
    },
    startingVehicle: null,
    startingOutfitId: 'casual_tee',
    startingDegrees: [],
    startingCareer: null,
    dailyFixedObligationThb: 180,
    stats: { energy: 78, hunger: 62, thirst: 65, happiness: 34, smarts: 36, looks: 32, reputation: 10, stress: 58, heightCm: 169, ageYears: 19 },
  },
  {
    id: 'rural_migrant',
    tierLabelTh: 'ระดับ 2 • สู้ชีวิตต่างจังหวัด',
    titleTh: 'ลูกชาวนาเข้ากรุง (ส่งเงินกลับบ้าน)',
    subtitleTh: 'เงินสด ฿3,200 • มีภาระส่งบ้านทุกวัน',
    descriptionTh: 'หอบกระเป๋าเข้ากรุงเทพฯ พร้อมเวฟมือสองหนึ่งคัน ต้องทำงานส่งเงินให้พ่อแม่ต่างจังหวัดทุกวัน',
    difficultyTh: 'โหดมาก',
    accentHex: '#f97316',
    cashThb: 3200,
    bankBalanceThb: 1800,
    savingsThb: 0,
    creditLimitThb: 12000,
    creditDebtThb: 0,
    loanSharkDebtThb: 0,
    startingProperty: {
      propertyId: 'prop_dorm_1',
      nameTh: 'หอพักชานเมือง',
      tier: 'dorm',
      monthlyRentThb: 3500,
      owned: false,
    },
    startingVehicle: {
      modelId: 'honda_wave',
      nameTh: 'Honda Wave 125i มือสอง',
      colorHex: '#dc2626',
      topSpeed: 31,
      engineStage: 0,
      turboStage: 0,
      rims: 'silver',
    },
    startingOutfitId: 'bkk_market',
    startingDegrees: [],
    startingCareer: {
      careerId: 'job_barista',
      titleTh: 'พนักงานพาร์ทไทม์ร้านกาแฟ/7-11',
      category: 'hourly',
      stage: 'full_time',
      level: 1,
      monthlySalaryThb: 12500,
    },
    dailyFixedObligationThb: 320,
    stats: { energy: 88, hunger: 75, thirst: 78, happiness: 56, smarts: 48, looks: 44, reputation: 22, stress: 32, heightCm: 171, ageYears: 20 },
  },
  {
    id: 'street_biker',
    tierLabelTh: 'ระดับ 3 • สายซิ่งใต้ดิน',
    titleTh: 'เด็กแว้นสายซิ่ง (รถแต่งท่อลั่น)',
    subtitleTh: 'เงินสด ฿6,500 • บิ๊กไบค์แต่งสเตจ 1',
    descriptionTh: 'ขวัญใจถนนวิภาวดี ขับซิ่งหนีตำรวจคล่องมาก แต่ประวัติการเงินติดลบและไม่มีวุฒิปริญญา',
    difficultyTh: 'ยาก',
    accentHex: '#a855f7',
    cashThb: 6500,
    bankBalanceThb: 2500,
    savingsThb: 0,
    creditLimitThb: 15000,
    creditDebtThb: 8000,
    loanSharkDebtThb: 15000,
    startingProperty: {
      propertyId: 'prop_apt_1',
      nameTh: 'อพาร์ตเมนต์ใกล้ตลาดนัดซิ่ง',
      tier: 'apartment',
      monthlyRentThb: 4800,
      owned: false,
    },
    startingVehicle: {
      modelId: 'yamaha_r1m',
      nameTh: 'Yamaha R6 สายซิ่งท่อไทเท',
      colorHex: '#7c3aed',
      topSpeed: 47,
      engineStage: 1,
      turboStage: 1,
      rims: 'gold',
    },
    startingOutfitId: 'stussy_8ball',
    startingDegrees: [],
    startingCareer: null,
    dailyFixedObligationThb: 260,
    stats: { energy: 92, hunger: 80, thirst: 82, happiness: 68, smarts: 42, looks: 62, reputation: 34, stress: 25, heightCm: 173, ageYears: 21 },
  },
  {
    id: 'rider_24h',
    tierLabelTh: 'ระดับ 4 • อิสระแรงงาน',
    titleTh: 'ไรเดอร์วิ่งงาน 24 ชม.',
    subtitleTh: 'เงินสด ฿9,500 • มอเตอร์ไซค์คู่ใจประหยัดน้ำมัน',
    descriptionTh: 'วิ่งส่งอาหารทั่วกรุงเทพฯ-ไมอามี รายได้ตามความขยัน ฝนตกโบนัสคูณ แต่ต้องระวังความเหนื่อยล้า',
    difficultyTh: 'ยาก',
    accentHex: '#10b981',
    cashThb: 9500,
    bankBalanceThb: 6000,
    savingsThb: 3000,
    creditLimitThb: 25000,
    creditDebtThb: 0,
    loanSharkDebtThb: 0,
    startingProperty: {
      propertyId: 'prop_apt_1',
      nameTh: 'ห้องเช่าแอร์ลาดพร้าว',
      tier: 'apartment',
      monthlyRentThb: 5200,
      owned: false,
    },
    startingVehicle: {
      modelId: 'honda_pcx',
      nameTh: 'Honda PCX 160 ไรเดอร์สเปก',
      colorHex: '#10b981',
      topSpeed: 36,
      engineStage: 1,
      turboStage: 0,
      rims: 'black',
    },
    startingOutfitId: 'casual_tee',
    startingDegrees: [],
    startingCareer: {
      careerId: 'job_delivery',
      titleTh: 'ไรเดอร์ส่งด่วน 24 ชม.',
      category: 'daily',
      stage: 'full_time',
      level: 1,
      monthlySalaryThb: 19500,
    },
    dailyFixedObligationThb: 290,
    stats: { energy: 90, hunger: 78, thirst: 74, happiness: 60, smarts: 52, looks: 48, reputation: 30, stress: 28, heightCm: 172, ageYears: 23 },
  },
  {
    id: 'factory_worker',
    tierLabelTh: 'ระดับ 5 • มนุษย์ OT',
    titleTh: 'หนุ่มโรงงานนิคมฯ สู้โอที',
    subtitleTh: 'เงินสด ฿14,000 • โบนัสสิ้นปีแรง',
    descriptionTh: 'รายได้มั่นคงพร้อมโอทีหนัก มีเงินเก็บตั้งตัวและรถกระบะผ่อนอยู่ 1 คัน แต่ความเครียดสะสมง่าย',
    difficultyTh: 'กลาง',
    accentHex: '#0ea5e9',
    cashThb: 14000,
    bankBalanceThb: 28000,
    savingsThb: 15000,
    creditLimitThb: 45000,
    creditDebtThb: 18000,
    loanSharkDebtThb: 0,
    startingProperty: {
      propertyId: 'prop_apt_1',
      nameTh: 'อพาร์ตเมนต์นิคมอุตสาหกรรม',
      tier: 'apartment',
      monthlyRentThb: 5800,
      owned: false,
    },
    startingVehicle: {
      modelId: 'toyota_revo',
      nameTh: 'Toyota Hilux Revo แต่งซิ่ง',
      colorHex: '#334155',
      topSpeed: 40,
      engineStage: 1,
      turboStage: 0,
      rims: 'bronze',
    },
    startingOutfitId: 'casual_tee',
    startingDegrees: [],
    startingCareer: {
      careerId: 'job_mechanic',
      titleTh: 'ช่างเทคนิคโรงงาน + OT',
      category: 'corporate',
      stage: 'full_time',
      level: 2,
      monthlySalaryThb: 24500,
    },
    dailyFixedObligationThb: 380,
    stats: { energy: 82, hunger: 82, thirst: 82, happiness: 58, smarts: 56, looks: 50, reputation: 36, stress: 36, heightCm: 174, ageYears: 25 },
  },
  {
    id: 'office_salary',
    tierLabelTh: 'ระดับ 6 • ชนชั้นกลางเมืองกรุง',
    titleTh: 'พนักงานออฟฟิศเงินเดือนประจำ',
    subtitleTh: 'เงินสด ฿28,000 • ป.ตรี + คอนโดใกล้ BTS',
    descriptionTh: 'ฐานะกลางๆ ทำงานอโศก เงินเดือน ฿32,000 มี Civic ขับและบัตรเครดิตวงเงินดี แต่ค่าครองชีพสูง',
    difficultyTh: 'กลาง',
    accentHex: '#3b82f6',
    cashThb: 28000,
    bankBalanceThb: 65000,
    savingsThb: 35000,
    creditLimitThb: 150000,
    creditDebtThb: 12000,
    loanSharkDebtThb: 0,
    startingProperty: {
      propertyId: 'prop_condo_1',
      nameTh: 'คอนโด 1 ห้องนอน ใกล้อโศก',
      tier: 'condo',
      monthlyRentThb: 13500,
      owned: false,
    },
    startingVehicle: {
      modelId: 'eco_compact',
      nameTh: 'Honda Civic FD มือสอง',
      colorHex: '#1d4ed8',
      topSpeed: 34,
      engineStage: 0,
      turboStage: 0,
      rims: 'silver',
    },
    startingOutfitId: 'essentials_fog',
    startingDegrees: ['deg_business'],
    startingCareer: {
      careerId: 'job_equity_analyst',
      titleTh: 'นักวิเคราะห์การตลาด (อโศก)',
      category: 'corporate',
      stage: 'full_time',
      level: 2,
      monthlySalaryThb: 32000,
    },
    dailyFixedObligationThb: 680,
    stats: { energy: 85, hunger: 85, thirst: 85, happiness: 64, smarts: 74, looks: 64, reputation: 48, stress: 32, heightCm: 175, ageYears: 26 },
  },
  {
    id: 'freelance_grad',
    tierLabelTh: 'ระดับ 7 • เด็กจบใหม่สายครีเอทีฟ',
    titleTh: 'ฟรีแลนซ์ Tech / ดีไซเนอร์ SASOM',
    subtitleTh: 'เงินสด ฿45,000 • ไอทีสูง + แต่งตัวจัดเต็ม',
    descriptionTh: 'หัวไวสายเทคและสตรีทแฟชั่น เริ่มต้นพร้อมชุด Travis Scott และทุนเทรดหุ้น-คริปโตก้อนแรก',
    difficultyTh: 'สบาย',
    accentHex: '#ec4899',
    cashThb: 45000,
    bankBalanceThb: 120000,
    savingsThb: 80000,
    creditLimitThb: 250000,
    creditDebtThb: 0,
    loanSharkDebtThb: 0,
    startingProperty: {
      propertyId: 'prop_condo_1',
      nameTh: 'คอนโดลอฟท์ย่านอารีย์',
      tier: 'condo',
      monthlyRentThb: 18500,
      owned: false,
    },
    startingVehicle: {
      modelId: 'bmw_m4',
      nameTh: 'BMW M4 Competition G82',
      colorHex: '#0ea5e9',
      topSpeed: 54,
      engineStage: 1,
      turboStage: 1,
      rims: 'black',
    },
    startingOutfitId: 'travis_scott_jack',
    startingDegrees: ['deg_cs'],
    startingCareer: {
      careerId: 'job_coder',
      titleTh: 'Senior Full-Stack & AI Freelancer',
      category: 'corporate',
      stage: 'full_time',
      level: 3,
      monthlySalaryThb: 68000,
    },
    dailyFixedObligationThb: 920,
    stats: { energy: 86, hunger: 86, thirst: 86, happiness: 74, smarts: 86, looks: 76, reputation: 58, stress: 22, heightCm: 177, ageYears: 24 },
  },
  {
    id: 'sme_owner',
    tierLabelTh: 'ระดับ 8 • นักธุรกิจรุ่นใหม่',
    titleTh: 'เจ้าของธุรกิจ SME คาเฟ่ & นำเข้า',
    subtitleTh: 'เงินสด ฿380,000 • บัญชี ฿2.4M • ออม ฿1.2M + ปอร์เช่',
    descriptionTh: 'เจ้าของกิจการวัยหนุ่ม มีเงินหมุนเวียนและ Porsche 911 GT3 แต่ต้องแบกรับค่าเช่าร้านและลูกน้องทุกวัน',
    difficultyTh: 'สบาย',
    accentHex: '#f59e0b',
    cashThb: 380000,
    bankBalanceThb: 2400000,
    savingsThb: 1200000,
    creditLimitThb: 1500000,
    creditDebtThb: 0,
    loanSharkDebtThb: 0,
    startingProperty: {
      propertyId: 'prop_lux_2',
      nameTh: 'คอนโดหรูทองหล่อ 2 ห้องนอน',
      tier: 'luxury_condo',
      monthlyRentThb: 0,
      owned: true,
    },
    startingVehicle: {
      modelId: 'porsche_911_gt3',
      nameTh: 'Porsche 911 GT3 RS (992)',
      colorHex: '#f59e0b',
      topSpeed: 64,
      engineStage: 2,
      turboStage: 2,
      rims: 'gold',
    },
    startingOutfitId: 'chrome_hearts_cross',
    startingDegrees: ['deg_business', 'deg_mba'],
    startingCareer: {
      careerId: 'job_cafe_owner',
      titleTh: 'กรรมการผู้จัดการ SME Import',
      category: 'business',
      stage: 'full_time',
      level: 4,
      monthlySalaryThb: 220000,
    },
    dailyFixedObligationThb: 4500,
    stats: { energy: 90, hunger: 90, thirst: 90, happiness: 80, smarts: 84, looks: 82, reputation: 76, stress: 26, heightCm: 178, ageYears: 29 },
  },
  {
    id: 'tycoon_heir',
    tierLabelTh: 'ระดับ 9 • ลูกเจ้าสัวหมื่นล้าน',
    titleTh: 'ทายาทเจ้าสัวระดับร้อยล้าน (฿125M)',
    subtitleTh: 'เงินสด ฿15M • บัญชี ฿85M • ออม ฿25M · ค่าหรูวันละ ฿45,000!',
    descriptionTh: 'เกิดบนกองเงินกองทอง ขับซูเปอร์คาร์ อยู่เพนท์เฮาส์ แต่ค่าส่วนกลาง ประกันรถ บอดี้การ์ด และภาษีหรูไหลออกทุกวันถ้าไม่บริหารให้ดี!',
    difficultyTh: 'มหาเศรษฐี',
    accentHex: '#facc15',
    cashThb: 15000000,
    bankBalanceThb: 85000000,
    savingsThb: 25000000,
    creditLimitThb: 50000000,
    creditDebtThb: 0,
    loanSharkDebtThb: 0,
    startingProperty: {
      propertyId: 'prop_mansion_1',
      nameTh: 'คฤหาสน์เพนท์เฮาส์สุขุมวิท-ไมอามี',
      tier: 'mansion',
      monthlyRentThb: 0,
      owned: true,
    },
    startingVehicle: {
      modelId: 'lambo_revuelto',
      nameTh: 'Lamborghini Revuelto V12',
      colorHex: '#eab308',
      topSpeed: 74,
      engineStage: 3,
      turboStage: 3,
      rims: 'gold',
    },
    startingOutfitId: 'balenciaga_cargo',
    startingDegrees: ['deg_business', 'deg_mba', 'deg_finance'],
    startingCareer: null,
    dailyFixedObligationThb: 45000, // Realistic tycoon lifestyle burn!
    stats: { energy: 98, hunger: 96, thirst: 96, happiness: 88, smarts: 88, looks: 92, reputation: 94, stress: 12, heightCm: 181, ageYears: 24 },
  },
];

export function resolveThaiOrigin(origin: LifeOrigin): ThaiOriginDef {
  if (origin === 'poor') return THAI_ORIGINS[0]; // slum_debt
  if (origin === 'middle') return THAI_ORIGINS[5]; // office_salary
  if (origin === 'rich') return THAI_ORIGINS[8]; // tycoon_heir
  return THAI_ORIGINS.find((o) => o.id === origin) ?? THAI_ORIGINS[5];
}
