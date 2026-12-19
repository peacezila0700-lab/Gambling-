import { PcRigState, PlayerShopOwned } from '../types/game';

export type PcPartKey =
  | 'cpu'
  | 'gpu'
  | 'ram'
  | 'ssd'
  | 'motherboard'
  | 'cooling'
  | 'monitor'
  | 'camera'
  | 'mic'
  | 'chairDesk';

export interface PcPartTierDef {
  level: number;
  nameTh: string;
  priceThb: number;
  powerScore: number;
  psuWatts?: number;
  requiredWatts?: number;
}

export interface PcPartCatalogDef {
  key: PcPartKey;
  labelTh: string;
  icon: string;
  tiers: readonly PcPartTierDef[];
}

export const DEFAULT_PC_RIG: PcRigState = {
  cpu: 0,
  gpu: 0,
  ram: 0,
  ssd: 0,
  motherboard: 0,
  cooling: 0,
  monitor: 0,
  camera: 0,
  mic: 0,
  chairDesk: 0,
  followers: 120,
  totalStreams: 0,
  totalVlogs: 0,
};

export const PC_PART_CATALOG: readonly PcPartCatalogDef[] = [
  {
    key: 'cpu',
    labelTh: 'ซีพียู (CPU)',
    icon: '🧠',
    tiers: [
      { level: 0, nameTh: 'Intel Core i3 มือสอง', priceThb: 0, powerScore: 6, requiredWatts: 95 },
      { level: 1, nameTh: 'Core i5-14600K', priceThb: 12500, powerScore: 18, requiredWatts: 180 },
      { level: 2, nameTh: 'Ryzen 7 9800X3D', priceThb: 22900, powerScore: 34, requiredWatts: 165 },
      { level: 3, nameTh: 'Core i9-14900KS Special', priceThb: 36500, powerScore: 54, requiredWatts: 255 },
      { level: 4, nameTh: 'Ryzen Threadripper PRO 7985WX', priceThb: 185000, powerScore: 80, requiredWatts: 350 },
    ],
  },
  {
    key: 'gpu',
    labelTh: 'การ์ดจอ (GPU)',
    icon: '🎮',
    tiers: [
      { level: 0, nameTh: 'GTX 1650 4GB', priceThb: 0, powerScore: 6, requiredWatts: 75 },
      { level: 1, nameTh: 'RTX 4060 Ti 16GB', priceThb: 18900, powerScore: 22, requiredWatts: 165 },
      { level: 2, nameTh: 'RTX 4080 Super OC', priceThb: 42500, powerScore: 40, requiredWatts: 320 },
      { level: 3, nameTh: 'RTX 5090 Founders 32GB', priceThb: 98000, powerScore: 66, requiredWatts: 575 },
      { level: 4, nameTh: 'Dual RTX 5090 + AI NVLink Rig', priceThb: 245000, powerScore: 95, requiredWatts: 980 },
    ],
  },
  {
    key: 'ram',
    labelTh: 'แรม (RAM DDR5)',
    icon: '⚡',
    tiers: [
      { level: 0, nameTh: '8GB DDR4 Bus 2666', priceThb: 0, powerScore: 3 },
      { level: 1, nameTh: '16GB DDR5 RGB', priceThb: 4200, powerScore: 12 },
      { level: 2, nameTh: '32GB DDR5 6400MHz', priceThb: 7900, powerScore: 22 },
      { level: 3, nameTh: '64GB Dominator Titanium', priceThb: 16500, powerScore: 35 },
      { level: 4, nameTh: '192GB ECC AI Workstation RAM', priceThb: 48000, powerScore: 55 },
    ],
  },
  {
    key: 'ssd',
    labelTh: 'หน่วยความจำ (NVMe SSD)',
    icon: '💾',
    tiers: [
      { level: 0, nameTh: 'SATA SSD 256GB', priceThb: 0, powerScore: 2 },
      { level: 1, nameTh: '1TB NVMe Gen4', priceThb: 3400, powerScore: 9 },
      { level: 2, nameTh: '2TB Samsung 990 PRO', priceThb: 7200, powerScore: 18 },
      { level: 3, nameTh: '4TB PCIe Gen5 14,000MB/s', priceThb: 18500, powerScore: 30 },
      { level: 4, nameTh: '16TB RAID-0 NAS Studio Array', priceThb: 65000, powerScore: 45 },
    ],
  },
  {
    key: 'motherboard',
    labelTh: 'เมนบอร์ด & พาวเวอร์ (MB/PSU)',
    icon: '🔌',
    tiers: [
      { level: 0, nameTh: 'B450 + PSU 550W', priceThb: 0, powerScore: 3, psuWatts: 550 },
      { level: 1, nameTh: 'Z790 Gaming + 750W Gold', priceThb: 11500, powerScore: 10, psuWatts: 750 },
      { level: 2, nameTh: 'ROG Strix + 1000W Platinum', priceThb: 22000, powerScore: 20, psuWatts: 1000 },
      { level: 3, nameTh: 'ROG Maximus Hero + 1300W Titanium', priceThb: 38000, powerScore: 32, psuWatts: 1300 },
      { level: 4, nameTh: 'ProArt Dual-10GbE + 1600W AX1600i', priceThb: 68000, powerScore: 45, psuWatts: 1600 },
    ],
  },
  {
    key: 'cooling',
    labelTh: 'ระบบระบายความร้อน (Cooling)',
    icon: '❄️',
    tiers: [
      { level: 0, nameTh: 'ซิงค์ลมแถมศูนย์', priceThb: 0, powerScore: 2 },
      { level: 1, nameTh: 'Tower Air Cooler RGB', priceThb: 2400, powerScore: 8 },
      { level: 2, nameTh: 'AIO น้ำปิด 360mm LCD', priceThb: 9800, powerScore: 18 },
      { level: 3, nameTh: 'EKWB Custom Waterloop ท่อแข็ง', priceThb: 34000, powerScore: 30 },
      { level: 4, nameTh: 'Dual-Radiator Chiller Silent Studio', priceThb: 72000, powerScore: 45 },
    ],
  },
  {
    key: 'monitor',
    labelTh: 'หน้าจอมอนิเตอร์ (Monitors)',
    icon: '🖥️',
    tiers: [
      { level: 0, nameTh: 'จอ 24" 60Hz ธรรมดา', priceThb: 0, powerScore: 4 },
      { level: 1, nameTh: 'Dual 27" 165Hz IPS', priceThb: 14500, powerScore: 12 },
      { level: 2, nameTh: 'Ultrawide 34" QD-OLED 240Hz', priceThb: 34000, powerScore: 22 },
      { level: 3, nameTh: 'Triple 32" 4K OLED 240Hz', priceThb: 92000, powerScore: 36 },
      { level: 4, nameTh: 'Quad Pro Display XDR + Vertical Chat', priceThb: 220000, powerScore: 52 },
    ],
  },
  {
    key: 'camera',
    labelTh: 'กล้องไลฟ์ & ไฟสตูดิโอ',
    icon: '📸',
    tiers: [
      { level: 0, nameTh: 'Webcam 720p ติดจอ', priceThb: 0, powerScore: 2 },
      { level: 1, nameTh: 'Logitech Brio 4K + Ring Light', priceThb: 7500, powerScore: 10 },
      { level: 2, nameTh: 'Sony ZV-E10 + Elgato Key Light', priceThb: 29500, powerScore: 20 },
      { level: 3, nameTh: 'Sony A7S III + เลนส์ G-Master', priceThb: 138000, powerScore: 34 },
      { level: 4, nameTh: 'RED Komodo 6K + ไฟ Aputure 600D', priceThb: 320000, powerScore: 50 },
    ],
  },
  {
    key: 'mic',
    labelTh: 'ไมค์ & มิกเซอร์เสียง',
    icon: '🎙️',
    tiers: [
      { level: 0, nameTh: 'ไมค์หูฟังติดสาย', priceThb: 0, powerScore: 2 },
      { level: 1, nameTh: 'HyperX QuadCast RGB', priceThb: 5200, powerScore: 8 },
      { level: 2, nameTh: 'Shure MV7 + แขนจับไมค์', priceThb: 13500, powerScore: 16 },
      { level: 3, nameTh: 'Shure SM7B + GoXLR Pro', priceThb: 36000, powerScore: 26 },
      { level: 4, nameTh: 'Neumann U87 + Apollo Twin Studio', priceThb: 145000, powerScore: 40 },
    ],
  },
  {
    key: 'chairDesk',
    labelTh: 'โต๊ะไฟฟ้า เก้าอี้ & ห้องซับเสียง',
    icon: '🪑',
    tiers: [
      { level: 0, nameTh: 'โต๊ะพับ + เก้าอี้พลาสติก', priceThb: 0, powerScore: 1 },
      { level: 1, nameTh: 'โต๊ะเกมมิ่ง RGB + เก้าอี้ Gaming', priceThb: 11000, powerScore: 6 },
      { level: 2, nameTh: 'โต๊ะปรับระดับไฟฟ้า + Secretlab', priceThb: 29000, powerScore: 13 },
      { level: 3, nameTh: 'Herman Miller Embody + แผ่นซับเสียง', priceThb: 78000, powerScore: 22 },
      { level: 4, nameTh: 'ห้องสตรีมเมอร์เก็บเสียง VIP ครบวงจร', priceThb: 195000, powerScore: 30 },
    ],
  },
];

export function getPcPsuCompatibility(rig?: PcRigState): {
  psuWatts: number;
  estimatedDrawWatts: number;
  headroomWatts: number;
  sufficient: boolean;
} {
  const r = rig ?? DEFAULT_PC_RIG;
  const mbCatalog = PC_PART_CATALOG.find((p) => p.key === 'motherboard')!;
  const cpuCatalog = PC_PART_CATALOG.find((p) => p.key === 'cpu')!;
  const gpuCatalog = PC_PART_CATALOG.find((p) => p.key === 'gpu')!;
  const psuWatts = mbCatalog.tiers[Math.max(0, Math.min(4, r.motherboard ?? 0))]?.psuWatts ?? 550;
  const cpuW = cpuCatalog.tiers[Math.max(0, Math.min(4, r.cpu ?? 0))]?.requiredWatts ?? 95;
  const gpuW = gpuCatalog.tiers[Math.max(0, Math.min(4, r.gpu ?? 0))]?.requiredWatts ?? 75;
  const systemBaseW = 90 + (r.ram ?? 0) * 10 + (r.cooling ?? 0) * 15;
  const estimatedDrawWatts = cpuW + gpuW + systemBaseW;
  return {
    psuWatts,
    estimatedDrawWatts,
    headroomWatts: psuWatts - estimatedDrawWatts,
    sufficient: psuWatts >= estimatedDrawWatts,
  };
}

export function computePcPowerScore(rig?: PcRigState): number {
  const r = rig ?? DEFAULT_PC_RIG;
  let total = 0;
  for (const part of PC_PART_CATALOG) {
    const lvl = Math.max(0, Math.min(4, r[part.key] ?? 0));
    total += part.tiers[lvl]?.powerScore ?? 0;
  }
  return total;
}

export function computePcVisualTier(rig?: PcRigState): 0 | 1 | 2 | 3 {
  const score = computePcPowerScore(rig);
  if (score >= 340) return 3;
  if (score >= 180) return 2;
  if (score >= 75) return 1;
  return 0;
}

export interface RentableLocationDef {
  locationId: string;
  nameTh: string;
  districtTh: string;
  dailyRentThb: number;
  depositThb: number;
  trafficMult: number;
  vibeTh: string;
}

export const RENTABLE_LOCATIONS: readonly RentableLocationDef[] = [
  {
    locationId: 'loc_jj_market',
    nameTh: 'ห้องแถวตลาดนัดจตุจักร',
    districtTh: 'จตุจักร',
    dailyRentThb: 1600,
    depositThb: 18000,
    trafficMult: 1.0,
    vibeTh: 'ค่าเช่าถูก คนเดินพลุกพล่าน เหมาะเริ่มต้นเปิดร้านแรก',
  },
  {
    locationId: 'loc_yaowarat',
    nameTh: 'ตึกแถวหัวมุมถนนเยาวราช',
    districtTh: 'เยาวราช',
    dailyRentThb: 3800,
    depositThb: 55000,
    trafficMult: 1.45,
    vibeTh: 'ย่านของกินและนักท่องเที่ยวระดับโลก ขายดีทั้งคืน',
  },
  {
    locationId: 'loc_siam_sq',
    nameTh: 'ล็อกหน้าสยามสแควร์วัน',
    districtTh: 'สยาม CBD',
    dailyRentThb: 7500,
    depositThb: 135000,
    trafficMult: 2.05,
    vibeTh: 'วัยรุ่นและสายแฟชั่นกระเป๋าหนักเดินผ่านตลอดวัน',
  },
  {
    locationId: 'loc_thonglor',
    nameTh: 'คอมมูนิตี้มอลล์ ซอยทองหล่อ 13',
    districtTh: 'ทองหล่อ–เอกมัย',
    dailyRentThb: 12500,
    depositThb: 260000,
    trafficMult: 2.75,
    vibeTh: 'ทำเลไฮโซ ลูกค้ากำลังซื้อสูง เหมาะกับร้านหรูและอู่ซูเปอร์คาร์',
  },
  {
    locationId: 'loc_miami_beach',
    nameTh: 'พาวิลเลียนริมหาด Ocean Drive',
    districtTh: 'ชายหาดไมอามี',
    dailyRentThb: 16800,
    depositThb: 380000,
    trafficMult: 3.3,
    vibeTh: 'วิวทะเลหลักล้าน นักท่องเที่ยวต่างชาติจ่ายทิปหนัก',
  },
  {
    locationId: 'loc_sathorn_tower',
    nameTh: 'ชั้นล่างตึกระฟ้าสาทร CBD',
    districtTh: 'สาทร–สีลม',
    dailyRentThb: 24000,
    depositThb: 580000,
    trafficMult: 4.15,
    vibeTh: 'ทำเลท็อปสุดในประเทศ ลูกค้าผู้บริหารและองค์กรใหญ่',
  },
];

export interface CustomShopTypeDef {
  shopTypeId: string;
  labelTh: string;
  icon: string;
  setupCostThb: number;
  baseDailySalesThb: number;
  dailyMaterialRate: number; // fraction of revenue spent on ingredients/stock
  requiredDegreeId: string | null;
  descTh: string;
}

export const CUSTOM_SHOP_TYPES: readonly CustomShopTypeDef[] = [
  {
    shopTypeId: 'shop_cafe',
    labelTh: 'ร้านกาแฟ Specialty & เบเกอรี',
    icon: '☕',
    setupCostThb: 35000,
    baseDailySalesThb: 5200,
    dailyMaterialRate: 0.26,
    requiredDegreeId: null,
    descTh: 'ลงทุนไม่สูง คืนทุนไว ยิ่งแต่งร้านสวยยิ่งมีคนมาถ่ายรูปลง IG',
  },
  {
    shopTypeId: 'shop_restaurant',
    labelTh: 'ร้านอาหารไทย–Omakase Fine Dining',
    icon: '🍣',
    setupCostThb: 85000,
    baseDailySalesThb: 11200,
    dailyMaterialRate: 0.32,
    requiredDegreeId: null,
    descTh: 'กำไรต่อหัวสูงมาก ยิ่งมีเชฟและครัวดี ลูกค้าจองเต็มทุกวัน',
  },
  {
    shopTypeId: 'shop_streetwear',
    labelTh: 'ร้าน Streetwear & Sneaker Resell',
    icon: '👟',
    setupCostThb: 110000,
    baseDailySalesThb: 13800,
    dailyMaterialRate: 0.35,
    requiredDegreeId: null,
    descTh: 'ขายเสื้อผ้าแบรนด์ดังและรองเท้าลิมิเต็ด กำไรดีในย่านสยาม–ทองหล่อ',
  },
  {
    shopTypeId: 'shop_garage',
    labelTh: 'อู่ซ่อมรถ & สำนักจูน ECU ซิ่ง',
    icon: '🔧',
    setupCostThb: 165000,
    baseDailySalesThb: 18500,
    dailyMaterialRate: 0.28,
    requiredDegreeId: null,
    descTh: 'รับซ่อม จูนกล่อง วางเครื่อง และแต่งรถซิ่ง กำไรต่อคันหลักหมื่น',
  },
  {
    shopTypeId: 'shop_gaming_cafe',
    labelTh: 'Gaming Arena & Streaming Hub',
    icon: '🖥️',
    setupCostThb: 145000,
    baseDailySalesThb: 16200,
    dailyMaterialRate: 0.18,
    requiredDegreeId: null,
    descTh: 'ร้านคอมสเปกเทพ RTX 5090 + ห้องเช่าไลฟ์สตรีม เปิด 24 ชม.',
  },
  {
    shopTypeId: 'shop_clinic',
    labelTh: 'คลินิกการแพทย์ & ความงาม VIP',
    icon: '🩺',
    setupCostThb: 320000,
    baseDailySalesThb: 36000,
    dailyMaterialRate: 0.24,
    requiredDegreeId: 'deg_med',
    descTh: 'ต้องจบปริญญาแพทย์ (MD) — รายได้ระดับเจ้าสัว กำไรสุทธิสูงสุด!',
  },
];

export interface ShopDailyFinancials {
  grossRevenueThb: number;
  materialCostThb: number;
  rentThb: number;
  staffPayrollThb: number;
  netProfitThb: number;
}

export function computeShopDailyFinancials(shop: PlayerShopOwned): ShopDailyFinancials {
  const loc = RENTABLE_LOCATIONS.find((l) => l.locationId === shop.locationId) ?? RENTABLE_LOCATIONS[0];
  const typeDef = CUSTOM_SHOP_TYPES.find((t) => t.shopTypeId === shop.shopTypeId) ?? CUSTOM_SHOP_TYPES[0];

  const decorMult = 1 + (shop.decorLevel - 1) * 0.24;
  const equipMult = 1 + (shop.equipLevel - 1) * 0.26;
  const mktMult = 1 + (shop.marketingLevel - 1) * 0.2;
  const staffMult = 1 + shop.staffCount * 0.28;
  const repMult = 0.8 + (shop.reputation / 100) * 0.55;
  const priceMult = shop.priceTier === 'luxury' ? 1.22 : shop.priceTier === 'budget' ? 0.92 : 1.05;

  const grossRevenueThb = Math.floor(
    typeDef.baseDailySalesThb * loc.trafficMult * decorMult * equipMult * mktMult * staffMult * repMult * priceMult
  );
  const materialCostThb = Math.floor(grossRevenueThb * typeDef.dailyMaterialRate);
  const rentThb = shop.dailyRentThb;
  const staffPayrollThb = shop.staffCount * 1150;
  const netProfitThb = grossRevenueThb - materialCostThb - rentThb - staffPayrollThb;

  return {
    grossRevenueThb,
    materialCostThb,
    rentThb,
    staffPayrollThb,
    netProfitThb,
  };
}

export interface LibraryStudyTopic {
  topicId: string;
  titleTh: string;
  icon: string;
  feeThb: number;
  smartsGain: number;
  classBonus: number;
  energyCost: number;
  descTh: string;
}

export const LIBRARY_STUDY_TOPICS: readonly LibraryStudyTopic[] = [
  {
    topicId: 'lib_finance',
    titleTh: 'อ่านตำราบัญชี & งบการเงิน CPA',
    icon: '📊',
    feeThb: 120,
    smartsGain: 4,
    classBonus: 1,
    energyCost: 14,
    descTh: 'เพิ่มความฉลาด +4 และนับความคืบหน้าเรียนมหาลัย +1 คาบ',
  },
  {
    topicId: 'lib_medical',
    titleTh: 'ติวเข้มกายวิภาค & ข้อสอบใบประกอบโรคศิลป์',
    icon: '🩺',
    feeThb: 250,
    smartsGain: 6,
    classBonus: 1,
    energyCost: 18,
    descTh: 'เพิ่มความฉลาด +6 เร่งเรียนจบแพทย์ไวขึ้น',
  },
  {
    topicId: 'lib_auto_eng',
    titleTh: 'คู่มือวิศวกรรมยานยนต์ & จูนกล่อง ECU / EV',
    icon: '🔧',
    feeThb: 150,
    smartsGain: 4,
    classBonus: 1,
    energyCost: 14,
    descTh: 'เข้าใจระบบเครื่องยนต์ เทอร์โบ และชุดแปลงแบตเตอรี่ EV',
  },
  {
    topicId: 'lib_culinary',
    titleTh: 'ศาสตร์อาหารชั้นสูง & ครัว Omakase',
    icon: '👨‍🍳',
    feeThb: 180,
    smartsGain: 4,
    classBonus: 1,
    energyCost: 14,
    descTh: 'พัฒนาทักษะเชฟและบริหารต้นทุนร้านอาหาร',
  },
  {
    topicId: 'lib_creator',
    titleTh: 'จิตวิทยาอัลกอริทึม สตรีมมิ่ง & Vlog ไวรัล',
    icon: '🎥',
    feeThb: 120,
    smartsGain: 3,
    classBonus: 1,
    energyCost: 12,
    descTh: 'เพิ่มความฉลาด +3 และบวกผู้ติดตามช่องเพิ่ม +85 คน',
  },
];
