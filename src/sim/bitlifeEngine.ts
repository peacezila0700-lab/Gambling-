import { secureRandom } from '../game/rng';
import {
  BitLifeStats,
  CrimeState,
  EducationState,
  FixedIncomeHolding,
  LifeEventModalData,
  LifeOrigin,
  LifeSimState,
  PartnerState,
  RentalProperty,
  VehicleItem,
} from './types';

// ==================== CATALOGS (EDUCATION, JOBS, BONDS/FUNDS, RENTALS, CARS, LIFESTYLE, CRIMES) ====================

export interface EducationCourseDef {
  id: string;
  nameTh: string;
  cost: number;
  days: number;
  smartsGain: number;
  reputationGain: number;
  unlocksHintTh: string;
}

export const EDUCATION_CATALOG: readonly EducationCourseDef[] = [
  { id: 'coding_boot', nameTh: 'คอร์ส Coding & AI Bootcamp', cost: 1200, days: 3, smartsGain: 14, reputationGain: 4, unlocksHintTh: 'ปลดล็อกสายโปรแกรมเมอร์' },
  { id: 'sales_pro', nameTh: 'หลักสูตรการขาย & อสังหาฯ มืออาชีพ', cost: 900, days: 2, smartsGain: 8, reputationGain: 8, unlocksHintTh: 'ปลดล็อกเซลส์อสังหาฯ รายได้สูง' },
  { id: 'bachelor_biz', nameTh: 'ปริญญาตรี บริหารธุรกิจ / วิศวกรรม', cost: 6500, days: 5, smartsGain: 20, reputationGain: 10, unlocksHintTh: 'ปลดล็อกงานระดับหัวหน้า/องค์กรใหญ่' },
  { id: 'mba_quant', nameTh: 'ปริญญาโท MBA การเงิน & Quant', cost: 18000, days: 7, smartsGain: 25, reputationGain: 18, unlocksHintTh: 'ปลดล็อกนักวิเคราะห์กองทุน & CEO' },
  { id: 'law_bar', nameTh: 'เนติบัณฑิต (กฎหมายธุรกิจ & อาญา)', cost: 16000, days: 6, smartsGain: 24, reputationGain: 20, unlocksHintTh: 'ปลดล็อกทนายความหุ้นส่วน (ลดโทษคดีได้)' },
  { id: 'med_md', nameTh: 'แพทยศาสตร์เฉพาะทาง (MD)', cost: 28000, days: 8, smartsGain: 30, reputationGain: 28, unlocksHintTh: 'ปลดล็อกศัลยแพทย์เฉพาะทาง' },
];

export interface JobDef {
  id: string;
  titleTh: string;
  tierLabelTh: string;
  weeklySalary: number;
  minSmarts: number;
  requiredEduId?: string;
  energyPerShift: number;
  reputationGain: number;
}

export const JOB_CATALOG: readonly JobDef[] = [
  { id: 'dishwasher', titleTh: 'พนักงานล้างจานร้านอาหาร', tierLabelTh: 'งานพาร์ทไทม์', weeklySalary: 320, minSmarts: 0, energyPerShift: 26, reputationGain: 0 },
  { id: 'rider', titleTh: 'ไรเดอร์ส่งอาหารเดลิเวอรี', tierLabelTh: 'งานพาร์ทไทม์', weeklySalary: 520, minSmarts: 10, energyPerShift: 28, reputationGain: 1 },
  { id: 'convenience', titleTh: 'พนักงานร้านสะดวกซื้อกะดึก', tierLabelTh: 'งานทั่วไป', weeklySalary: 640, minSmarts: 18, energyPerShift: 26, reputationGain: 1 },
  { id: 'office_clerk', titleTh: 'พนักงานออฟฟิศฝ่ายประสานงาน', tierLabelTh: 'งานประจำ', weeklySalary: 1350, minSmarts: 32, energyPerShift: 22, reputationGain: 2 },
  { id: 'real_estate_agent', titleTh: 'นายหน้าขายคอนโดหรู', tierLabelTh: 'งานคอมมิชชัน', weeklySalary: 2600, minSmarts: 42, requiredEduId: 'sales_pro', energyPerShift: 24, reputationGain: 4 },
  { id: 'junior_dev', titleTh: 'Full-Stack Developer', tierLabelTh: 'สายเทค', weeklySalary: 3600, minSmarts: 52, requiredEduId: 'coding_boot', energyPerShift: 24, reputationGain: 5 },
  { id: 'senior_eng', titleTh: 'Senior Product Engineer', tierLabelTh: 'สายเทคอาวุโส', weeklySalary: 4800, minSmarts: 60, requiredEduId: 'bachelor_biz', energyPerShift: 25, reputationGain: 6 },
  { id: 'quant_analyst', titleTh: 'นักวิเคราะห์กองทุน Quant Hedge Fund', tierLabelTh: 'งานรายได้สูง', weeklySalary: 8200, minSmarts: 75, requiredEduId: 'mba_quant', energyPerShift: 28, reputationGain: 10 },
  { id: 'partner_lawyer', titleTh: 'ทนายความหุ้นส่วนระดับท็อป', tierLabelTh: 'งานรายได้สูง', weeklySalary: 9600, minSmarts: 78, requiredEduId: 'law_bar', energyPerShift: 26, reputationGain: 12 },
  { id: 'surgeon', titleTh: 'ศัลยแพทย์เฉพาะทาง รพ.เอกชน', tierLabelTh: 'งานระดับท็อป', weeklySalary: 13200, minSmarts: 85, requiredEduId: 'med_md', energyPerShift: 30, reputationGain: 16 },
  { id: 'ceo', titleTh: 'CEO บริษัทมหาชน', tierLabelTh: 'ผู้บริหารสูงสุด', weeklySalary: 22000, minSmarts: 88, requiredEduId: 'mba_quant', energyPerShift: 24, reputationGain: 22 },
];

export interface FixedIncomeProductDef {
  id: string;
  nameTh: string;
  subtitleTh: string;
  kind: FixedIncomeHolding['kind'];
  annualYield: number;
  defaultRiskWeekly: number;
  lockDays: number | null;
  minAmount: number;
}

export const FIXED_INCOME_CATALOG: readonly FixedIncomeProductDef[] = [
  {
    id: 'gov_bond_10y',
    nameTh: 'พันธบัตรรัฐบาล 10 ปี (AAA)',
    subtitleTh: 'ปลอดภัย 100% รับดอกเบี้ยคูปองทุกสัปดาห์ ไม่มีความเสี่ยงเบี้ยวหนี้',
    kind: 'gov_bond',
    annualYield: 0.045,
    defaultRiskWeekly: 0,
    lockDays: null,
    minAmount: 500,
  },
  {
    id: 'corp_bond_a',
    nameTh: 'หุ้นกู้บริษัทเอกชนระดับ A+',
    subtitleTh: 'ดอกเบี้ยสูงกว่าพันธบัตรรัฐบาล เสี่ยงผิดนัดต่ำมาก (0.4%/สัปดาห์)',
    kind: 'corp_bond',
    annualYield: 0.085,
    defaultRiskWeekly: 0.004,
    lockDays: null,
    minAmount: 1000,
  },
  {
    id: 'junk_bond_hy',
    nameTh: 'หุ้นกู้ High-Yield Junk Bond',
    subtitleTh: 'ดอกเบี้ยจูงใจ 22%/ปี แต่มีความเสี่ยงเบี้ยวหนี้จริง (4.5%/สัปดาห์)!',
    kind: 'junk_bond',
    annualYield: 0.22,
    defaultRiskWeekly: 0.045,
    lockDays: null,
    minAmount: 1000,
  },
  {
    id: 'mf_money_market',
    nameTh: 'กองทุนรวมตลาดเงิน (Money Market)',
    subtitleTh: 'สภาพคล่องสูงมาก ผลตอบแทนสม่ำเสมอ เสี่ยงต่ำสุด',
    kind: 'mutual_fund',
    annualYield: 0.038,
    defaultRiskWeekly: 0,
    lockDays: null,
    minAmount: 200,
  },
  {
    id: 'mf_ai_tech',
    nameTh: 'กองทุนรวมหุ้นเทคโนโลยี AI โลก',
    subtitleTh: 'ปันผลและเติบโตตามตลาดโลก ผันผวนปานกลางถึงสูง',
    kind: 'mutual_fund',
    annualYield: 0.145,
    defaultRiskWeekly: 0,
    lockDays: null,
    minAmount: 500,
  },
  {
    id: 'mf_gold_hedge',
    nameTh: 'กองทุนรวมทองคำแท่ง (Gold ETF Fund)',
    subtitleTh: 'สินทรัพย์หลบภัย ป้องกันเงินเฟ้อและตลาดหุ้นพัง',
    kind: 'mutual_fund',
    annualYield: 0.072,
    defaultRiskWeekly: 0,
    lockDays: null,
    minAmount: 500,
  },
  {
    id: 'fixed_dep_7d',
    nameTh: 'เงินฝากประจำพิเศษ (ล็อก 7 วัน)',
    subtitleTh: 'ดอกเบี้ยพิเศษ 11%/ปี แต่ถ้าถอนก่อนครบ 7 วันโดนหักค่าปรับ 5%!',
    kind: 'fixed_deposit',
    annualYield: 0.11,
    defaultRiskWeekly: 0,
    lockDays: 7,
    minAmount: 1000,
  },
];

export function createInitialRentals(): RentalProperty[] {
  return [
    { id: 'rent_studio', nameTh: 'ห้องเช่าสตูดิโอใกล้รถไฟฟ้า', subtitleTh: 'ปล่อยเช่ารายสัปดาห์ กระแสเงินสดมั่นคง', price: 65000, weeklyRent: 1150, owned: false },
    { id: 'rent_shophouse', nameTh: 'ตึกแถวพาณิชย์ย่านการค้า', subtitleTh: 'ทำเลเปิดร้านค้า ค่าเช่าดีมาก', price: 185000, weeklyRent: 3400, owned: false },
    { id: 'rent_villa', nameTh: 'พูลวิลล่าตากอากาศริมทะเล', subtitleTh: 'นักท่องเที่ยวเช่าตลอดปี', price: 420000, weeklyRent: 8200, owned: false },
    { id: 'rent_tower', nameTh: 'อพาร์ตเมนต์ให้เช่าทั้งตึก (24 ห้อง)', subtitleTh: 'เสือนอนกินระดับเจ้าสัวอสังหาฯ', price: 1200000, weeklyRent: 26000, owned: false },
  ];
}

export interface VehicleCatalogDef {
  modelId: string;
  nameTh: string;
  colorHex: string;
  topSpeed: number;
  price: number;
  looksBonus: number;
}

export const VEHICLE_CATALOG: readonly VehicleCatalogDef[] = [
  { modelId: 'eco_compact', nameTh: 'Urban EV Dolphin Hatch', colorHex: '#38bdf8', topSpeed: 23, price: 8500, looksBonus: 4 },
  { modelId: 'jdm_coupe', nameTh: 'JDM Skyline / Supra Drift Turbo', colorHex: '#2563eb', topSpeed: 31, price: 25000, looksBonus: 10 },
  { modelId: 'ev_plaid', nameTh: 'Tesla / Xiaomi SU7 EV Fastback', colorHex: '#e2e8f0', topSpeed: 38, price: 44000, looksBonus: 16 },
  { modelId: 'euro_gt', nameTh: 'BMW M5 / AMG Executive GT', colorHex: '#0f172a', topSpeed: 35, price: 54000, looksBonus: 15 },
  { modelId: 'raptor_pickup', nameTh: 'Ford Raptor 4x4 Wildtrak Pickup', colorHex: '#b45309', topSpeed: 30, price: 68000, looksBonus: 14 },
  { modelId: 'italian_super', nameTh: 'Italian V12 Supercar', colorHex: '#dc2626', topSpeed: 44, price: 220000, looksBonus: 32 },
  { modelId: 'luxury_suv', nameTh: 'VIP Armored Luxury SUV', colorHex: '#d4af37', topSpeed: 33, price: 135000, looksBonus: 22 },
];

export interface LifestyleActivityDef {
  id: string;
  category: 'dining' | 'travel' | 'nightlife' | 'selfcare';
  nameTh: string;
  descTh: string;
  cost: number;
  hours: number;
  deltas: Partial<BitLifeStats> & { energy?: number; stress?: number };
}

export const LIFESTYLE_ACTIVITIES: readonly LifestyleActivityDef[] = [
  // Dining
  { id: 'eat_street', category: 'dining', nameTh: 'ข้าวตามสั่ง / ก๋วยเตี๋ยวข้างทาง', descTh: 'อิ่มคุ้มราคาประหยัด', cost: 8, hours: 1, deltas: { hunger: 38, energy: 8, happiness: 3 } },
  { id: 'eat_shabu', category: 'dining', nameTh: 'บุฟเฟต์ชาบู-ปิ้งย่างพรีเมียม', descTh: 'อิ่มจุกๆ คลายเครียดได้ดี', cost: 45, hours: 1.5, deltas: { hunger: 65, energy: 14, happiness: 10, stress: -8 } },
  { id: 'eat_steak', category: 'dining', nameTh: 'สเต็กเฮาส์ดรายเอจ & ไวน์', descTh: 'หรูหรา เติมพลังและภาพลักษณ์', cost: 160, hours: 2, deltas: { hunger: 80, energy: 18, happiness: 16, stress: -14, health: 4, reputation: 2 } },
  { id: 'eat_omakase', category: 'dining', nameTh: 'โอมากาเสะมิชลิน 3 ดาว', descTh: 'ประสบการณ์ระดับมหาเศรษฐี ล้างอาการหัวร้อน', cost: 850, hours: 2.5, deltas: { hunger: 100, energy: 22, happiness: 28, stress: -24, tilt: -35, reputation: 6 } },

  // Travel
  { id: 'trip_mountain', category: 'travel', nameTh: 'กางเต็นท์รับลมหนาวบนดอย', descTh: 'รีเซ็ตสมอง ลดความเครียดและอาการ Tilt', cost: 220, hours: 6, deltas: { stress: -28, tilt: -40, happiness: 18, health: 8, energy: 15 } },
  { id: 'trip_beach', category: 'travel', nameTh: 'พักรีสอร์ตริมทะเลภูเก็ต', descTh: 'ชาร์จแบตชีวิตเต็มพิกัด', cost: 950, hours: 8, deltas: { stress: -42, tilt: -55, happiness: 30, health: 10, looks: 4, energy: 30 } },
  { id: 'trip_japan', category: 'travel', nameTh: 'บินเที่ยวโตเกียว-ฮอกไกโด', descTh: 'ทริปต่างประเทศสุดฟิน เติมไฟชีวิต', cost: 3400, hours: 10, deltas: { stress: -55, tilt: -70, happiness: 42, reputation: 8, energy: 25 } },
  { id: 'trip_vegas', category: 'travel', nameTh: 'ทริป VIP เวกัส / มาเก๊า', descTh: 'แสงสีระดับโลก เพิ่มชื่อเสียงสายไฮโรลเลอร์', cost: 7500, hours: 10, deltas: { stress: -35, happiness: 48, reputation: 18, tilt: 10 } },

  // Nightlife & Clubbing
  { id: 'club_jazz', category: 'nightlife', nameTh: 'จิบค็อกเทลบาร์แจ๊สรูฟท็อป', descTh: 'ผ่อนคลาย มีสไตล์ พบปะคนแวดวงดี', cost: 140, hours: 2, deltas: { stress: -18, happiness: 14, reputation: 4, energy: -8 } },
  { id: 'club_vip', category: 'nightlife', nameTh: 'เปิดโต๊ะ VIP ไนต์คลับ & แชมเปญ', descTh: 'ปาร์ตี้สุดเหวี่ยง เพิ่มเสน่ห์และชื่อเสียง (แฮงก์เล็กน้อย)', cost: 1800, hours: 4, deltas: { stress: -26, happiness: 34, reputation: 15, looks: 3, health: -6, energy: -18, tilt: -20 } },

  // Self-Care
  { id: 'care_gym', category: 'selfcare', nameTh: 'เข้าฟิตเนส / เวทเทรนนิง', descTh: 'ฟิตหุ่น เพิ่มสุขภาพ เสน่ห์ และลดเครียด', cost: 25, hours: 2, deltas: { health: 12, looks: 6, stress: -12, tilt: -15, energy: -16, hunger: -12 } },
  { id: 'care_spa', category: 'selfcare', nameTh: 'นวดอโรม่า & ออนเซ็นสปาหรู', descTh: 'ลดความเครียดและล้างอาการหัวร้อนได้ชะงัด', cost: 180, hours: 2, deltas: { stress: -30, tilt: -40, health: 8, energy: 18, happiness: 14 } },
  { id: 'care_clinic', category: 'selfcare', nameTh: 'คลินิกดูแลผิว & สไตล์ลิสต์', descTh: 'อัปเกรดความดูดี เพิ่มโอกาสจีบติด', cost: 1200, hours: 2, deltas: { looks: 16, happiness: 12, reputation: 4 } },
  { id: 'care_hospital', category: 'selfcare', nameTh: 'ตรวจสุขภาพชุดใหญ่ รพ.เอกชน', descTh: 'ฟื้นฟูสุขภาพเต็มระบบ', cost: 650, hours: 2, deltas: { health: 35, stress: -10 } },
];

export interface DatingCandidateDef {
  id: string;
  nameTh: string;
  occupationTh: string;
  looks: number;
  minLooksReq: number;
  minNetWorthReq: number;
  bioTh: string;
}

export const DATING_CANDIDATES: readonly DatingCandidateDef[] = [
  { id: 'date_ploy', nameTh: 'พลอย (บาริสต้าคาเฟ่)', occupationTh: 'เจ้าของร้านกาแฟอินดี้', looks: 74, minLooksReq: 30, minNetWorthReq: 0, bioTh: 'ชิลๆ คุยง่าย ไม่ติดหรู ชอบคนจริงใจ' },
  { id: 'date_min', nameTh: 'มินท์ (นักออกแบบ UX)', occupationTh: 'Senior Designer', looks: 82, minLooksReq: 45, minNetWorthReq: 15000, bioTh: 'ชอบเที่ยวญี่ปุ่น กินโอมากาเสะ คุยเรื่องการลงทุนรู้เรื่อง' },
  { id: 'date_alice', nameTh: 'อลิซ (นางแบบ & อินฟลูเอนเซอร์)', occupationTh: 'Fashion Model', looks: 94, minLooksReq: 62, minNetWorthReq: 120000, bioTh: 'สายปาร์ตี้ VIP ชอบรถสปอร์ตและทริปหรู' },
  { id: 'date_kate', nameTh: 'คุณเคท (ทายาทอสังหาฯ)', occupationTh: 'Managing Director', looks: 88, minLooksReq: 58, minNetWorthReq: 350000, bioTh: 'ฉลาด มั่นใจ มองหาคู่ชีวิตระดับเดียวกัน' },
];

export interface CrimeActionDef {
  id: string;
  nameTh: string;
  descTh: string;
  energyCost: number;
  baseSuccess: number; // 0..1
  minReward: number;
  maxReward: number;
  wantedGain: number;
  jailDaysIfCaught: number;
  mafiaGain: number;
  givesStolenCar?: boolean;
}

export const CRIME_CATALOG: readonly CrimeActionDef[] = [
  { id: 'pickpocket', nameTh: 'ล้วงกระเป๋าย่านคนพลุกพล่าน', descTh: 'เงินน้อยแต่เสี่ยงต่ำ', energyCost: 14, baseSuccess: 0.72, minReward: 120, maxReward: 480, wantedGain: 1, jailDaysIfCaught: 2, mafiaGain: 4 },
  { id: 'car_theft', nameTh: 'งัดรถต่อสายตรง (Hotwire)', descTh: 'ขโมยรถมาขับในเมือง 3D หรือขายอู่มืดได้ทันที!', energyCost: 22, baseSuccess: 0.56, minReward: 4500, maxReward: 18000, wantedGain: 2, jailDaysIfCaught: 4, mafiaGain: 10, givesStolenCar: true },
  { id: 'burglary', nameTh: 'ย่องเบางัดบ้านเศรษฐี', descTh: 'ลุ้นกวาดของมีค่า แต่มีสัญญาณกันขโมย', energyCost: 26, baseSuccess: 0.48, minReward: 3500, maxReward: 14000, wantedGain: 2, jailDaysIfCaught: 5, mafiaGain: 12 },
  { id: 'gold_shop', nameTh: 'ปล้นร้านทองกลางเมือง', descTh: 'ได้เงินก้อนโต แต่ตำรวจไล่ล่าหนัก!', energyCost: 34, baseSuccess: 0.36, minReward: 18000, maxReward: 52000, wantedGain: 3, jailDaysIfCaught: 8, mafiaGain: 20 },
  { id: 'bank_heist', nameTh: 'ปล้นตู้นิรภัยธนาคารกลาง (Heist)', descTh: 'เดิมพันสูงสุดระดับตำนานอาชญากรรม', energyCost: 45, baseSuccess: 0.24, minReward: 85000, maxReward: 260000, wantedGain: 5, jailDaysIfCaught: 15, mafiaGain: 35 },
];

// ==================== INITIALIZERS ====================

export function createInitialStats(origin: LifeOrigin): BitLifeStats {
  if (origin === 'poor') {
    return { health: 78, smarts: 45, looks: 48, happiness: 52, reputation: 20, hunger: 65, tilt: 0, ageYears: 22 };
  }
  if (origin === 'middle') {
    return { health: 84, smarts: 62, looks: 60, happiness: 68, reputation: 45, hunger: 82, tilt: 0, ageYears: 25 };
  }
  return { health: 90, smarts: 76, looks: 74, happiness: 78, reputation: 68, hunger: 90, tilt: 0, ageYears: 28 };
}

export function createInitialEducation(origin: LifeOrigin): EducationState {
  if (origin === 'rich') {
    return { completedIds: ['bachelor_biz', 'coding_boot'], activeCourseId: null, daysRemaining: 0 };
  }
  if (origin === 'middle') {
    return { completedIds: ['bachelor_biz'], activeCourseId: null, daysRemaining: 0 };
  }
  return { completedIds: [], activeCourseId: null, daysRemaining: 0 };
}

export function createInitialVehicles(origin: LifeOrigin): VehicleItem[] {
  if (origin === 'rich') {
    return [
      { id: 'veh_start_gt', modelId: 'euro_gt', nameTh: 'รถสปอร์ตซีดานยุโรป GT Line', colorHex: '#1e293b', topSpeed: 33, value: 48000, stolen: false },
    ];
  }
  if (origin === 'middle') {
    return [
      { id: 'veh_start_eco', modelId: 'eco_compact', nameTh: 'Eco Hatch 1.2L', colorHex: '#475569', topSpeed: 20, value: 6500, stolen: false },
    ];
  }
  return [];
}

export function createInitialCrimeState(origin: LifeOrigin): CrimeState {
  return {
    wantedLevel: 0,
    inPrisonDays: 0,
    totalCrimesCommitted: 0,
    mafiaRespect: 0,
    creditCardBalance: 0,
    creditCardLimit: origin === 'rich' ? 25000 : origin === 'middle' ? 8000 : 2000,
    taxOwed: 0,
    taxEvadedCount: 0,
  };
}

// ==================== PURE STATE ACTIONS ====================

function clamp100(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

let seqCounter = 1;
function nextId(prefix: string): string {
  seqCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${seqCounter}`;
}

export function enrollEducation(state: LifeSimState, courseId: string): LifeSimState {
  if (state.crime.inPrisonDays > 0) return state;
  const course = EDUCATION_CATALOG.find((c) => c.id === courseId);
  if (!course) return state;
  if (state.education.activeCourseId || state.education.completedIds.includes(courseId)) return state;
  if (state.cash < course.cost) return state;

  return {
    ...state,
    cash: state.cash - course.cost,
    education: {
      ...state.education,
      activeCourseId: course.id,
      daysRemaining: course.days,
    },
  };
}

export function applyForJob(state: LifeSimState, jobId: string): { state: LifeSimState; message: string } {
  if (state.crime.inPrisonDays > 0) return { state, message: 'คุณกำลังติดคุก สมัครงานไม่ได้' };
  const job = JOB_CATALOG.find((j) => j.id === jobId);
  if (!job) return { state, message: 'ไม่พบตำแหน่งงานนี้' };

  if (state.stats.smarts < job.minSmarts) {
    return { state, message: `ต้องมีค่าความฉลาด (Smarts) อย่างน้อย ${job.minSmarts} (ปัจจุบัน ${state.stats.smarts})` };
  }
  if (job.requiredEduId && !state.education.completedIds.includes(job.requiredEduId)) {
    const req = EDUCATION_CATALOG.find((e) => e.id === job.requiredEduId);
    return { state, message: `ต้องเรียนจบ "${req?.nameTh ?? job.requiredEduId}" ก่อนจึงจะสมัครงานนี้ได้` };
  }
  if (state.crime.totalCrimesCommitted >= 3 && job.weeklySalary >= 8000) {
    return { state, message: 'ไม่ผ่านการตรวจประวัติอาชญากรรม! งานระดับสูงไม่รับผู้มีคดีติดตัว' };
  }

  return {
    state: {
      ...state,
      career: {
        jobId: job.id,
        titleTh: job.titleTh,
        level: 1,
        weeklySalary: job.weeklySalary,
        performance: 80,
        employed: true,
        warnings: 0,
        workedToday: false,
      },
      stats: {
        ...state.stats,
        happiness: clamp100(state.stats.happiness + 8),
        reputation: clamp100(state.stats.reputation + Math.min(8, job.reputationGain)),
      },
    },
    message: `ได้งานใหม่แล้ว! ตำแหน่ง ${job.titleTh} เงินเดือน $${job.weeklySalary.toLocaleString('en-US')}/สัปดาห์`,
  };
}

export function buyFixedIncome(state: LifeSimState, productId: string, amount: number): LifeSimState {
  const prod = FIXED_INCOME_CATALOG.find((p) => p.id === productId);
  if (!prod || amount < prod.minAmount || state.cash < amount) return state;

  const holding: FixedIncomeHolding = {
    id: nextId('fi'),
    productId: prod.id,
    nameTh: prod.nameTh,
    kind: prod.kind,
    principal: amount,
    currentValue: amount,
    annualYield: prod.annualYield,
    defaultRiskWeekly: prod.defaultRiskWeekly,
    maturityDay: prod.lockDays ? state.day + prod.lockDays : null,
    defaulted: false,
  };

  return {
    ...state,
    cash: state.cash - amount,
    fixedIncome: [holding, ...state.fixedIncome],
  };
}

export function redeemFixedIncome(state: LifeSimState, holdingId: string): { state: LifeSimState; message: string } {
  const h = state.fixedIncome.find((x) => x.id === holdingId);
  if (!h) return { state, message: 'ไม่พบรายการลงทุนนี้' };
  if (h.defaulted) {
    return {
      state: { ...state, fixedIncome: state.fixedIncome.filter((x) => x.id !== holdingId) },
      message: 'ตัดจำหน่ายหุ้นกู้ที่ผิดนัดชำระหนี้เรียบร้อยแล้ว (ไม่ได้รับเงินคืน)',
    };
  }

  let payout = Math.round(h.currentValue);
  let penaltyNote = '';
  if (h.kind === 'fixed_deposit' && h.maturityDay !== null && state.day < h.maturityDay) {
    const penalty = Math.round(payout * 0.05);
    payout -= penalty;
    penaltyNote = ` (หักค่าปรับถอนก่อนกำหนด 5% = -$${penalty.toLocaleString('en-US')})`;
  }

  return {
    state: {
      ...state,
      cash: state.cash + payout,
      fixedIncome: state.fixedIncome.filter((x) => x.id !== holdingId),
    },
    message: `ขายคืน/ถอน ${h.nameTh} รับเงินสด +$${payout.toLocaleString('en-US')}${penaltyNote}`,
  };
}

export function buyRentalProperty(state: LifeSimState, rentalId: string): LifeSimState {
  const r = state.rentals.find((x) => x.id === rentalId && !x.owned);
  if (!r || state.cash < r.price) return state;

  return {
    ...state,
    cash: state.cash - r.price,
    rentals: state.rentals.map((x) => (x.id === rentalId ? { ...x, owned: true } : x)),
    stats: {
      ...state.stats,
      reputation: clamp100(state.stats.reputation + 8),
      happiness: clamp100(state.stats.happiness + 10),
    },
  };
}

export function buyVehicle(state: LifeSimState, modelId: string): LifeSimState {
  const car = VEHICLE_CATALOG.find((c) => c.modelId === modelId);
  if (!car || state.cash < car.price) return state;

  const newVeh: VehicleItem = {
    id: nextId('veh'),
    modelId: car.modelId,
    nameTh: car.nameTh,
    colorHex: car.colorHex,
    topSpeed: car.topSpeed,
    value: car.price,
    stolen: false,
  };

  return {
    ...state,
    cash: state.cash - car.price,
    vehicles: [newVeh, ...state.vehicles],
    activeVehicleId: newVeh.id,
    stats: {
      ...state.stats,
      looks: clamp100(state.stats.looks + Math.round(car.looksBonus * 0.5)),
      reputation: clamp100(state.stats.reputation + Math.round(car.looksBonus * 0.4)),
      happiness: clamp100(state.stats.happiness + 12),
    },
  };
}

export function sellVehicle(state: LifeSimState, vehicleId: string, chopShop = false): { state: LifeSimState; proceeds: number } {
  const v = state.vehicles.find((x) => x.id === vehicleId);
  if (!v) return { state, proceeds: 0 };
  const ratio = v.stolen || chopShop ? 0.42 : 0.78;
  const proceeds = Math.round(v.value * ratio);
  const remaining = state.vehicles.filter((x) => x.id !== vehicleId);
  return {
    state: {
      ...state,
      cash: state.cash + proceeds,
      vehicles: remaining,
      activeVehicleId: state.activeVehicleId === vehicleId ? (remaining[0]?.id ?? null) : state.activeVehicleId,
    },
    proceeds,
  };
}

export function performLifestyleActivity(
  state: LifeSimState,
  activityId: string
): { state: LifeSimState; message: string } {
  if (state.crime.inPrisonDays > 0) return { state, message: 'อยู่ในคุก ออกไปเที่ยวไม่ได้!' };
  const act = LIFESTYLE_ACTIVITIES.find((a) => a.id === activityId);
  if (!act) return { state, message: 'ไม่พบกิจกรรมนี้' };
  if (state.cash < act.cost) return { state, message: 'เงินสดไม่พอสำหรับกิจกรรมนี้' };

  const d = act.deltas;
  const nextStats: BitLifeStats = {
    ...state.stats,
    health: clamp100(state.stats.health + (d.health ?? 0)),
    smarts: clamp100(state.stats.smarts + (d.smarts ?? 0)),
    looks: clamp100(state.stats.looks + (d.looks ?? 0)),
    happiness: clamp100(state.stats.happiness + (d.happiness ?? 0)),
    reputation: clamp100(state.stats.reputation + (d.reputation ?? 0)),
    hunger: clamp100(state.stats.hunger + (d.hunger ?? 0)),
    tilt: clamp100(state.stats.tilt + (d.tilt ?? 0)),
  };

  return {
    state: {
      ...state,
      cash: state.cash - act.cost,
      hour: Math.min(23.5, state.hour + act.hours),
      energy: clamp100(state.energy + (d.energy ?? 0)),
      stress: clamp100(state.stress + (d.stress ?? 0)),
      stats: nextStats,
    },
    message: `ทำกิจกรรม "${act.nameTh}" เรียบร้อยแล้ว! (-$${act.cost.toLocaleString('en-US')})`,
  };
}

export function adoptPet(state: LifeSimState, petName: string, cost: number): LifeSimState {
  if (state.cash < cost || state.pets.includes(petName)) return state;
  return {
    ...state,
    cash: state.cash - cost,
    pets: [...state.pets, petName],
    stress: clamp100(state.stress - 14),
    stats: {
      ...state.stats,
      happiness: clamp100(state.stats.happiness + 18),
      tilt: clamp100(state.stats.tilt - 15),
    },
  };
}

// ==================== ROMANCE, DATING, MARRIAGE & DIVORCE (TASTEFUL BITLIFE/SIMS STYLE) ====================

export function askOutCandidate(
  state: LifeSimState,
  candidateId: string,
  currentNetWorth: number,
  rng: () => number = secureRandom
): { state: LifeSimState; message: string; accepted: boolean } {
  if (state.crime.inPrisonDays > 0) return { state, message: 'อยู่ในคุก ออกเดทไม่ได้', accepted: false };
  const c = DATING_CANDIDATES.find((x) => x.id === candidateId);
  if (!c) return { state, message: 'ไม่พบโปรไฟล์นี้', accepted: false };
  if (state.cash < 150) return { state, message: 'ต้องมีค่าเดทแรกอย่างน้อย $150', accepted: false };

  const vehicleBonus = state.vehicles.some((v) => v.value >= 45000) ? 14 : state.vehicles.length > 0 ? 5 : 0;
  const housingBonus = state.housingTier * 4;
  const looksGap = state.stats.looks + vehicleBonus + housingBonus - c.minLooksReq;
  const wealthOk = currentNetWorth >= c.minNetWorthReq;
  const chance = Math.max(0.12, Math.min(0.95, 0.45 + looksGap * 0.012 + (wealthOk ? 0.25 : -0.2)));

  const accepted = rng() < chance;
  if (!accepted) {
    return {
      state: {
        ...state,
        cash: state.cash - 150,
        stats: { ...state.stats, happiness: clamp100(state.stats.happiness - 6) },
      },
      message: `${c.nameTh} ปฏิเสธคำชวนเดท ("ไว้โอกาสหน้านะ") — ลองอัปเกรดเสน่ห์ (Looks) รถยนต์ หรือฐานะก่อน!`,
      accepted: false,
    };
  }

  const partner: PartnerState = {
    id: c.id,
    nameTh: c.nameTh,
    occupationTh: c.occupationTh,
    looks: c.looks,
    affection: 58,
    married: false,
    hasPrenup: false,
    metDay: state.day,
  };

  return {
    state: {
      ...state,
      cash: state.cash - 150,
      partner,
      stress: clamp100(state.stress - 12),
      stats: { ...state.stats, happiness: clamp100(state.stats.happiness + 18) },
    },
    message: `จีบติดแล้ว! คุณและ ${c.nameTh} ตกลงคบหาดูใจกัน ❤️`,
    accepted: true,
  };
}

export function interactWithPartner(
  state: LifeSimState,
  action: 'dinner_date' | 'gift' | 'romantic_night' | 'propose' | 'propose_prenup' | 'divorce',
  rng: () => number = secureRandom
): { state: LifeSimState; message: string } {
  const p = state.partner;
  if (!p) return { state, message: 'คุณยังโสดอยู่ ลองไปปัดแอปหาคู่หรือเข้าคลับดูก่อน' };

  if (action === 'dinner_date') {
    if (state.cash < 250) return { state, message: 'เงินสดไม่พอค่าดินเนอร์ ($250)' };
    return {
      state: {
        ...state,
        cash: state.cash - 250,
        stress: clamp100(state.stress - 15),
        partner: { ...p, affection: clamp100(p.affection + 12) },
        stats: { ...state.stats, happiness: clamp100(state.stats.happiness + 14), hunger: clamp100(state.stats.hunger + 45) },
      },
      message: `พา ${p.nameTh} ไปดินเนอร์ใต้แสงเทียน ความรักหวานชื่นขึ้น (+12 ความผูกพัน)`,
    };
  }

  if (action === 'gift') {
    if (state.cash < 1500) return { state, message: 'เงินสดไม่พอซื้อกระเป๋า/เครื่องประดับ ($1,500)' };
    return {
      state: {
        ...state,
        cash: state.cash - 1500,
        partner: { ...p, affection: clamp100(p.affection + 22) },
        stats: { ...state.stats, happiness: clamp100(state.stats.happiness + 10), reputation: clamp100(state.stats.reputation + 3) },
      },
      message: `เปย์ของขวัญแบรนด์เนมให้ ${p.nameTh} เธอปลื้มมาก! (+22 ความผูกพัน)`,
    };
  }

  if (action === 'romantic_night') {
    // Tasteful BitLife/Sims fade-to-black intimate evening
    if (state.energy < 15) return { state, message: 'พลังงานไม่พอ ลองนอนพักหรือกินข้าวก่อน' };
    const bonusDrama = rng() < 0.14;
    const extraMsg = bonusDrama ? ' (คุยกันจนดึก เธอบ่นเล็กน้อยเรื่องที่คุณหมกมุ่นกับการเทรด/พนัน)' : '';
    return {
      state: {
        ...state,
        energy: clamp100(state.energy - 14),
        stress: clamp100(state.stress - 28),
        partner: { ...p, affection: clamp100(p.affection + (bonusDrama ? 6 : 15)) },
        stats: {
          ...state.stats,
          happiness: clamp100(state.stats.happiness + 26),
          tilt: clamp100(state.stats.tilt - 30),
        },
      },
      message: `ใช้เวลาส่วนตัวสุดโรแมนติกสองต่อสองกับ ${p.nameTh} ✨ ความเครียดและอาการหัวร้อนหายเป็นปลิดทิ้ง!${extraMsg}`,
    };
  }

  if (action === 'propose' || action === 'propose_prenup') {
    if (p.married) return { state, message: 'แต่งงานกันแล้ว!' };
    const ringCost = 6500;
    if (state.cash < ringCost) return { state, message: `ต้องมีค่าแหวนเพชรและงานแต่งอย่างน้อย $${ringCost.toLocaleString('en-US')}` };
    const hasPrenup = action === 'propose_prenup';
    const minAff = hasPrenup ? 82 : 70;
    if (p.affection < minAff) {
      return {
        state: { ...state, partner: { ...p, affection: clamp100(p.affection - (hasPrenup ? 10 : 4)) } },
        message: hasPrenup
          ? `${p.nameTh} ยังไม่พร้อมเซ็นสัญญาก่อนสมรส (ต้องมีความผูกพัน ${minAff}+)`
          : `${p.nameTh} บอกว่าเร็วเกินไป (ต้องมีความผูกพัน ${minAff}+)`,
      };
    }
    return {
      state: {
        ...state,
        cash: state.cash - ringCost,
        partner: { ...p, married: true, hasPrenup, affection: 100 },
        stress: clamp100(state.stress - 20),
        stats: { ...state.stats, happiness: 100, reputation: clamp100(state.stats.reputation + 14) },
      },
      message: `ยินดีด้วย! คุณเข้าพิธีวิวาห์กับ ${p.nameTh} เรียบร้อยแล้ว 💍${hasPrenup ? ' (พร้อมสัญญาก่อนสมรสปกป้องทรัพย์สิน)' : ''}`,
    };
  }

  // Divorce / Breakup
  if (p.married && !p.hasPrenup) {
    const splitCash = Math.max(0, Math.round(state.cash * 0.5));
    return {
      state: {
        ...state,
        cash: state.cash - splitCash,
        partner: null,
        stress: clamp100(state.stress + 32),
        stats: { ...state.stats, happiness: clamp100(state.stats.happiness - 28) },
      },
      message: `หย่าร้างกับ ${p.nameTh} — ไม่มีสัญญาก่อนสมรส ถูกแบ่งเงินสดสินสมรสครึ่งหนึ่ง (-$${splitCash.toLocaleString('en-US')})!`,
    };
  }

  return {
    state: {
      ...state,
      partner: null,
      stress: clamp100(state.stress + 14),
      stats: { ...state.stats, happiness: clamp100(state.stats.happiness - 15) },
    },
    message: `ยุติความสัมพันธ์กับ ${p.nameTh} เรียบร้อยแล้ว${p.hasPrenup ? ' (สัญญาก่อนสมรสปกป้องทรัพย์สินของคุณไว้ได้)' : ''}`,
  };
}

// ==================== CRIME, HOTWIRE, POLICE, COURT, PRISON, CREDIT CARD & TAXES ====================

export function commitCrime(
  state: LifeSimState,
  crimeId: string,
  rng: () => number = secureRandom
): { state: LifeSimState; message: string; caught: boolean } {
  if (state.crime.inPrisonDays > 0) return { state, message: 'คุณยังอยู่ในคุก!', caught: false };
  const c = CRIME_CATALOG.find((x) => x.id === crimeId);
  if (!c) return { state, message: 'ไม่พบภารกิจอาชญากรรมนี้', caught: false };
  if (state.energy < c.energyCost) return { state, message: `พลังงานไม่พอ (ต้องการ ${c.energyCost})`, caught: false };

  // Smarts and Mafia Respect subtly improve success chance
  const bonus = (state.stats.smarts - 50) * 0.002 + state.crime.mafiaRespect * 0.002;
  const successProb = Math.max(0.12, Math.min(0.9, c.baseSuccess + bonus));
  const ok = rng() < successProb;

  if (ok) {
    const reward = Math.round(c.minReward + rng() * (c.maxReward - c.minReward));
    let vehicles = state.vehicles;
    let activeVehicleId = state.activeVehicleId;
    let extraNote = '';

    if (c.givesStolenCar) {
      const stolenModel = VEHICLE_CATALOG[Math.min(VEHICLE_CATALOG.length - 1, Math.floor(rng() * 4))];
      const stolenVeh: VehicleItem = {
        id: nextId('stolen_veh'),
        modelId: stolenModel.modelId,
        nameTh: `[รถขโมย] ${stolenModel.nameTh}`,
        colorHex: stolenModel.colorHex,
        topSpeed: stolenModel.topSpeed,
        value: stolenModel.price,
        stolen: true,
      };
      vehicles = [stolenVeh, ...vehicles];
      activeVehicleId = stolenVeh.id;
      extraNote = ` และได้รถ ${stolenModel.nameTh} เข้าโรงรถ (ขับในเมือง 3D หรือขายอู่มืดได้)!`;
    }

    return {
      state: {
        ...state,
        cash: state.cash + (c.givesStolenCar ? Math.round(reward * 0.25) : reward),
        energy: clamp100(state.energy - c.energyCost),
        stress: clamp100(state.stress + 12),
        vehicles,
        activeVehicleId,
        crime: {
          ...state.crime,
          wantedLevel: Math.min(5, state.crime.wantedLevel + c.wantedGain),
          totalCrimesCommitted: state.crime.totalCrimesCommitted + 1,
          mafiaRespect: clamp100(state.crime.mafiaRespect + c.mafiaGain),
        },
        stats: {
          ...state.stats,
          reputation: clamp100(state.stats.reputation - 8),
        },
      },
      message: `ลงมือ "${c.nameTh}" สำเร็จ! ได้เงินสกปรก +$${(c.givesStolenCar ? Math.round(reward * 0.25) : reward).toLocaleString('en-US')}${extraNote} (ดาวตำรวจ ${Math.min(5, state.crime.wantedLevel + c.wantedGain)}⭐)`,
      caught: false,
    };
  }

  // Caught by Police!
  const lawDiscount = state.education.completedIds.includes('law_bar') ? 0.5 : 1;
  const jailDays = Math.max(1, Math.round(c.jailDaysIfCaught * lawDiscount));
  const fine = Math.min(state.cash, Math.round(c.minReward * 0.6));

  return {
    state: {
      ...state,
      cash: Math.max(0, state.cash - fine),
      energy: clamp100(state.energy - c.energyCost),
      stress: clamp100(state.stress + 28),
      crime: {
        ...state.crime,
        wantedLevel: 0,
        inPrisonDays: jailDays,
        totalCrimesCommitted: state.crime.totalCrimesCommitted + 1,
      },
      stats: {
        ...state.stats,
        happiness: clamp100(state.stats.happiness - 22),
        reputation: clamp100(state.stats.reputation - 18),
      },
    },
    message: `ถูกตำรวจจับคาหนังคาเขา! โดนปรับ $${fine.toLocaleString('en-US')} และจำคุก ${jailDays} วัน!`,
    caught: true,
  };
}

export function registerStolenCarFromCity(
  state: LifeSimState,
  modelNameTh: string,
  colorHex: string,
  topSpeed: number,
  estValue: number
): LifeSimState {
  const veh: VehicleItem = {
    id: nextId('city_stolen'),
    modelId: 'city_jacked',
    nameTh: `[ขโมยจากถนน] ${modelNameTh}`,
    colorHex,
    topSpeed,
    value: estValue,
    stolen: true,
  };
  return {
    ...state,
    vehicles: [veh, ...state.vehicles],
    activeVehicleId: veh.id,
    crime: {
      ...state.crime,
      wantedLevel: Math.min(5, state.crime.wantedLevel + 2),
      totalCrimesCommitted: state.crime.totalCrimesCommitted + 1,
      mafiaRespect: clamp100(state.crime.mafiaRespect + 8),
    },
  };
}

export function bustPlayerInCity(state: LifeSimState): LifeSimState {
  const stars = Math.max(1, state.crime.wantedLevel);
  const fine = Math.min(state.cash, stars * 1200);
  const jailDays = stars * 2;
  return {
    ...state,
    cash: Math.max(0, state.cash - fine),
    stress: clamp100(state.stress + 24),
    crime: {
      ...state.crime,
      wantedLevel: 0,
      inPrisonDays: state.crime.inPrisonDays + jailDays,
    },
    stats: {
      ...state.stats,
      reputation: clamp100(state.stats.reputation - 12),
      happiness: clamp100(state.stats.happiness - 18),
    },
  };
}

export function clearWantedPayAndSpray(state: LifeSimState, fee = 600): LifeSimState {
  if (state.crime.wantedLevel <= 0 || state.cash < fee) return state;
  return {
    ...state,
    cash: state.cash - fee,
    crime: { ...state.crime, wantedLevel: 0 },
  };
}

export function hireLawyerForPrison(
  state: LifeSimState,
  tier: 'bail' | 'top_lawyer',
  rng: () => number = secureRandom
): { state: LifeSimState; message: string } {
  if (state.crime.inPrisonDays <= 0) return { state, message: 'คุณไม่ได้อยู่ในคุก' };
  const cost = tier === 'top_lawyer' ? 12000 : 2800;
  if (state.cash < cost) return { state, message: `เงินสดไม่พอจ่ายค่าทนาย ($${cost.toLocaleString('en-US')})` };

  const chance = tier === 'top_lawyer' ? 0.88 : 0.45;
  if (rng() < chance) {
    return {
      state: {
        ...state,
        cash: state.cash - cost,
        crime: { ...state.crime, inPrisonDays: 0, wantedLevel: 0 },
        stress: clamp100(state.stress - 20),
        stats: { ...state.stats, happiness: clamp100(state.stats.happiness + 20) },
      },
      message: 'ทนายยื่นประกันตัวและสู้คดีสำเร็จ! คุณได้รับอิสรภาพทันที!',
    };
  }
  return {
    state: {
      ...state,
      cash: state.cash - cost,
      crime: { ...state.crime, inPrisonDays: Math.max(1, state.crime.inPrisonDays - 2) },
    },
    message: 'ศาลไม่ให้ประกันตัว แต่ทนายช่วยลดโทษลงได้ 2 วัน',
  };
}

export function prisonAction(
  state: LifeSimState,
  action: 'workout' | 'escape',
  rng: () => number = secureRandom
): { state: LifeSimState; message: string } {
  if (state.crime.inPrisonDays <= 0) return { state, message: 'คุณไม่ได้อยู่ในคุก' };
  if (action === 'workout') {
    return {
      state: {
        ...state,
        energy: clamp100(state.energy - 18),
        stats: {
          ...state.stats,
          health: clamp100(state.stats.health + 10),
          looks: clamp100(state.stats.looks + 4),
        },
      },
      message: 'ออกกำลังกายในลานเรือนจำ สุขภาพและกล้ามเนื้อแข็งแรงขึ้น!',
    };
  }
  // Escape attempt
  if (rng() < 0.28) {
    return {
      state: {
        ...state,
        crime: { ...state.crime, inPrisonDays: 0, wantedLevel: 4, mafiaRespect: clamp100(state.crime.mafiaRespect + 20) },
        stats: { ...state.stats, happiness: clamp100(state.stats.happiness + 25) },
      },
      message: 'แหกคุกสำเร็จ!! คุณหลบหนีออกมาได้พร้อมดาวตำรวจ 4⭐ รีบไปพ่นสีลบดาวด่วน!',
    };
  }
  return {
    state: {
      ...state,
      crime: { ...state.crime, inPrisonDays: state.crime.inPrisonDays + 5 },
      stress: clamp100(state.stress + 20),
    },
    message: 'แหกคุกล้มเหลว! โดนผู้คุมจับได้ เพิ่มโทษจำคุกอีก +5 วัน!',
  };
}

export function creditCardCashAdvance(state: LifeSimState, amount: number): LifeSimState {
  const avail = Math.max(0, state.crime.creditCardLimit - state.crime.creditCardBalance);
  const draw = Math.min(amount, avail);
  if (draw <= 0) return state;
  return {
    ...state,
    cash: state.cash + draw,
    creditScore: Math.max(300, state.creditScore - 10),
    crime: { ...state.crime, creditCardBalance: state.crime.creditCardBalance + draw },
  };
}

export function payCreditCard(state: LifeSimState, amount: number): LifeSimState {
  const pay = Math.min(amount, state.crime.creditCardBalance, state.cash);
  if (pay <= 0) return state;
  return {
    ...state,
    cash: state.cash - pay,
    creditScore: Math.min(850, state.creditScore + (pay >= state.crime.creditCardBalance ? 10 : 3)),
    crime: { ...state.crime, creditCardBalance: state.crime.creditCardBalance - pay },
  };
}

export function payTaxOwed(state: LifeSimState): { state: LifeSimState; message: string } {
  if (state.crime.taxOwed <= 0) return { state, message: 'ไม่มียอดภาษีค้างชำระ' };
  if (state.cash < state.crime.taxOwed) return { state, message: 'เงินสดไม่พอจ่ายภาษี!' };
  const paid = state.crime.taxOwed;
  return {
    state: {
      ...state,
      cash: state.cash - paid,
      crime: { ...state.crime, taxOwed: 0 },
      stats: { ...state.stats, reputation: clamp100(state.stats.reputation + 4) },
    },
    message: `ชำระภาษีถูกต้องตามกฎหมายเรียบร้อย (-$${paid.toLocaleString('en-US')})`,
  };
}

// ==================== BITLIFE RANDOM EVENTS ====================

const RANDOM_EVENTS: readonly LifeEventModalData[] = [
  {
    id: 'evt_insider_tip',
    titleTh: 'สายข่าวลับจากวงในตลาดหุ้น',
    bodyTh: 'เพื่อนร่วมวงปาร์ตี้กระซิบว่ากองทุนกำลังจะไล่เก็บหุ้นเทคพรุ่งนี้ แต่เขาทวงค่าข่าว $800',
    category: 'finance',
    choices: [
      { id: 'pay', labelTh: 'จ่ายค่าข่าว $800 ลุ้นอินไซเดอร์', hintTh: 'มีโอกาสได้กำไรก้อนโตหรือโดนหลอก' },
      { id: 'ignore', labelTh: 'ไม่เชื่อ เก็บเงินสดไว้ดีกว่า', hintTh: 'ปลอดภัย +ความฉลาด 2' },
    ],
  },
  {
    id: 'evt_street_race',
    titleTh: 'คำท้าซิ่งรถเดิมพันใต้ทางด่วน',
    bodyTh: 'แก๊งซิ่งกลางคืนท้าดวลความเร็วเดิมพัน $2,500 ถ้ารถคุณแรงพออาจกวาดเงินง่ายๆ!',
    category: 'crime',
    choices: [
      { id: 'race', labelTh: 'รับคำท้าซิ่งเดิมพัน $2,500', hintTh: 'โอกาสชนะขึ้นกับความเร็วรถของคุณ' },
      { id: 'decline', labelTh: 'ปฏิเสธ ไม่อยากมีเรื่องกับตำรวจ', hintTh: 'ปลอดภัย ลดความเครียด' },
    ],
  },
  {
    id: 'evt_medical_check',
    titleTh: 'อาการเจ็บหน้าอกจากความเครียดสะสม',
    bodyTh: 'คุณรู้สึกใจสั่นและเวียนหัวจากการนั่งหน้าจอดึกเกินไป หมอแนะนำให้รักษาด่วน',
    category: 'health',
    choices: [
      { id: 'treat', labelTh: 'เข้าคลินิกด่วน (-$450)', hintTh: 'ฟื้นฟูสุขภาพ +20 ลดเครียด -18' },
      { id: 'tough', labelTh: 'ฝืนทนกินยาพาราไปก่อน (ฟรี)', hintTh: 'ประหยัดเงิน แต่สุขภาพลด -12' },
    ],
  },
  {
    id: 'evt_vip_invite',
    titleTh: 'การ์ดเชิญงานกาล่าการกุศลไฮโซ',
    bodyTh: 'คุณได้รับเชิญร่วมโต๊ะ VIP งานประมูลการกุศล ค่าโต๊ะ $1,500 มีนักลงทุนระดับท็อปมาร่วมงานเพียบ',
    category: 'life',
    choices: [
      { id: 'attend', labelTh: 'แต่งหล่อไปร่วมงาน (-$1,500)', hintTh: 'ชื่อเสียง +14 ความสุข +12 ลุ้นโบนัสธุรกิจ' },
      { id: 'skip', labelTh: 'นอนพักอยู่ห้องดีกว่า', hintTh: 'พลังงาน +15' },
    ],
  },
];

export function rollDailyBitLifeEvent(state: LifeSimState, rng: () => number = secureRandom): LifeEventModalData | null {
  if (state.pendingEvent || state.crime.inPrisonDays > 0 || state.day < 2) return null;
  if (rng() > 0.38) return null;
  return RANDOM_EVENTS[Math.floor(rng() * RANDOM_EVENTS.length)];
}

export function resolveBitLifeEvent(
  state: LifeSimState,
  choiceId: string,
  rng: () => number = secureRandom
): { state: LifeSimState; message: string } {
  const evt = state.pendingEvent;
  if (!evt) return { state, message: '' };

  let next: LifeSimState = { ...state, pendingEvent: null };
  let message = 'ผ่านเหตุการณ์ประจำวันเรียบร้อยแล้ว';

  if (evt.id === 'evt_insider_tip') {
    if (choiceId === 'pay' && next.cash >= 800) {
      next.cash -= 800;
      if (rng() < 0.55) {
        const profit = 3800;
        next.cash += profit;
        message = `ข่าวอินไซเดอร์แม่นเป๊ะ! ทำกำไรสั้นรับ +$${profit.toLocaleString('en-US')}!`;
      } else {
        next.stress = clamp100(next.stress + 10);
        message = 'โดนแก๊งปั่นหุ้นต้มตุ๋น เสียค่าข่าวฟรี -$800!';
      }
    } else {
      next.stats = { ...next.stats, smarts: clamp100(next.stats.smarts + 2) };
      message = 'คุณไม่หลงเชื่อข่าวมั่ว (+ความฉลาด 2)';
    }
  } else if (evt.id === 'evt_street_race') {
    if (choiceId === 'race' && next.cash >= 2500) {
      const topSpeed = next.vehicles.find((v) => v.id === next.activeVehicleId)?.topSpeed ?? 18;
      const winProb = Math.min(0.85, Math.max(0.2, (topSpeed - 15) / 30));
      if (rng() < winProb) {
        next.cash += 2500;
        next.stats = { ...next.stats, reputation: clamp100(next.stats.reputation + 8), happiness: clamp100(next.stats.happiness + 14) };
        next.crime = { ...next.crime, wantedLevel: Math.min(5, next.crime.wantedLevel + 1) };
        message = 'เหยียบมิดไมล์แซงเข้าเส้นชัย! กวาดเงินเดิมพัน +$2,500 (ดาวตำรวจ +1⭐)';
      } else {
        next.cash -= 2500;
        next.stress = clamp100(next.stress + 12);
        message = 'รถแรงไม่พอ โดนทิ้งห่าง เสียเดิมพัน -$2,500!';
      }
    } else {
      next.stress = clamp100(next.stress - 5);
      message = 'คุณเลือกขับกลับบ้านปลอดภัย ไม่เสี่ยงโดนตำรวจไล่';
    }
  } else if (evt.id === 'evt_medical_check') {
    if (choiceId === 'treat' && next.cash >= 450) {
      next.cash -= 450;
      next.stats = { ...next.stats, health: clamp100(next.stats.health + 20) };
      next.stress = clamp100(next.stress - 18);
      message = 'เข้ารับการรักษาทันเวลา สุขภาพดีขึ้น +20 และความเครียดลดลง';
    } else {
      next.stats = { ...next.stats, health: clamp100(next.stats.health - 12) };
      message = 'ฝืนทนทำงานต่อโดยไม่หาหมอ สุขภาพลดลง -12';
    }
  } else if (evt.id === 'evt_vip_invite') {
    if (choiceId === 'attend' && next.cash >= 1500) {
      next.cash -= 1500;
      const bonusDeal = rng() < 0.45 ? 4500 : 0;
      next.cash += bonusDeal;
      next.stats = {
        ...next.stats,
        reputation: clamp100(next.stats.reputation + 14),
        happiness: clamp100(next.stats.happiness + 12),
      };
      message = bonusDeal > 0
        ? `งานกาล่าปังมาก! ได้คอนเนกชันดีลธุรกิจรับโบนัส +$${bonusDeal.toLocaleString('en-US')} (+ชื่อเสียง 14)`
        : 'สร้างคอนเนกชันระดับไฮโซในงานกาล่า (+ชื่อเสียง 14, +ความสุข 12)';
    } else {
      next.energy = clamp100(next.energy + 15);
      message = 'พักผ่อนเต็มอิ่มอยู่ห้อง (+พลังงาน 15)';
    }
  }

  return { state: next, message };
}

export function evaluateEnding(state: LifeSimState, netWorth: number): { endingType: LifeSimState['endingType']; reason: string | null } {
  if (state.bankrupt) {
    return { endingType: 'bankrupt', reason: state.endedReason ?? 'ล้มละลายหมดตัวและจมกองหนี้' };
  }
  if (netWorth >= 5_000_000) {
    return { endingType: 'billionaire', reason: 'ตำนานมหาเศรษฐี! คุณสร้างความมั่งคั่งทะลุ $5,000,000 สำเร็จ' };
  }
  if (state.crime.mafiaRespect >= 95 && netWorth >= 500_000) {
    return { endingType: 'kingpin', reason: 'เจ้าพ่อโลกมืด! คุณครองอำนาจทั้งเมืองด้วยความมั่งคั่งและบารมีแก๊ง' };
  }
  if (state.partner?.married && state.stats.happiness >= 95 && netWorth >= 1_000_000 && state.crime.totalCrimesCommitted === 0) {
    return { endingType: 'happy_family', reason: 'ชีวิตสมบูรณ์แบบ! ครอบครัวอบอุ่น สุขภาพแข็งแรง และมั่งคั่งขาวสะอาดทะลุล้านดอลลาร์' };
  }
  return { endingType: null, reason: null };
}
