export interface LuxurySinkDef {
  assetId: string;
  category: 'yacht' | 'jet' | 'auction' | 'plate';
  nameTh: string;
  subtitleTh: string;
  purchasePriceThb: number;
  dailyUpkeepThb: number;
  reputationBonus: number;
  icon: string;
}

export interface BusinessSinkDef {
  businessId: string;
  nameTh: string;
  subtitleTh: string;
  purchasePriceThb: number;
  dailyRevenueThb: number;
  dailyUpkeepThb: number;
  icon: string;
}

/**
 * ของหรูหราสำหรับละลายเงินระดับสิบล้าน-พันล้าน พร้อมค่าบำรุงรักษารายวันจริง (Money Sinks)
 */
export const LUXURY_SINK_CATALOG: readonly LuxurySinkDef[] = [
  {
    assetId: 'plate_9999',
    category: 'plate',
    nameTh: 'ป้ายทะเบียนประมูล กท 9999 (ทองคำ)',
    subtitleTh: 'กรมการขนส่งฯ ประมูลเดือด เสริมบารมีบนท้องถนน',
    purchasePriceThb: 18500000,
    dailyUpkeepThb: 1200,
    reputationBonus: 18,
    icon: '🚘',
  },
  {
    assetId: 'amulet_benjapakee',
    category: 'auction',
    nameTh: 'พระสมเด็จวัดระฆังพิมพ์ใหญ่ + เลี่ยมทองฝังเพชร',
    subtitleTh: 'ของสะสมระดับตำนานเซียนพระไทย สายมูและเจ้าสัวแย่งประมูล',
    purchasePriceThb: 38000000,
    dailyUpkeepThb: 3500,
    reputationBonus: 24,
    icon: '🧿',
  },
  {
    assetId: 'art_kaws_bearbrick',
    category: 'auction',
    nameTh: 'คอลเลกชัน KAWS 4FT + Bearbrick 1000% ทองแท้',
    subtitleTh: 'ประมูลจาก Sotheby’s วางโชว์กลางเพนท์เฮาส์',
    purchasePriceThb: 12500000,
    dailyUpkeepThb: 2500,
    reputationBonus: 15,
    icon: '🗿',
  },
  {
    assetId: 'yacht_azimut_72',
    category: 'yacht',
    nameTh: 'เรือยอชต์ Azimut 72 Flybridge (พัทยา–ไมอามี)',
    subtitleTh: 'ค่าจอดมารีน่า + กัปตัน + น้ำมันเรือวันละ ฿42,000',
    purchasePriceThb: 145000000,
    dailyUpkeepThb: 42000,
    reputationBonus: 35,
    icon: '🛥️',
  },
  {
    assetId: 'yacht_benetti_164',
    category: 'yacht',
    nameTh: 'Superyacht Benetti 50m พร้อมลานจอด ฮ.',
    subtitleTh: 'ลูกเรือ 12 คน ค่าดูแลมารีน่าระดับมหาเศรษฐีวันละ ฿165,000',
    purchasePriceThb: 880000000,
    dailyUpkeepThb: 165000,
    reputationBonus: 60,
    icon: '🚢',
  },
  {
    assetId: 'jet_gulfstream_g650',
    category: 'jet',
    nameTh: 'เครื่องบินเจ็ตส่วนตัว Gulfstream G650ER',
    subtitleTh: 'ค่าจอดโรงเก็บดอนเมือง + นักบิน + น้ำมันวันละ ฿240,000',
    purchasePriceThb: 2150000000,
    dailyUpkeepThb: 240000,
    reputationBonus: 85,
    icon: '🛩️',
  },
];

/**
 * ธุรกิจจริงในเมืองที่ซื้อเป็นเจ้าของได้ มีทั้งรายรับและค่าเช่า/เงินเดือนลูกน้องทุกวัน
 */
export const BUSINESS_SINK_CATALOG: readonly BusinessSinkDef[] = [
  {
    businessId: 'biz_street_cafe',
    nameTh: 'ร้านกาแฟ Specialty ย่านอารีย์',
    subtitleTh: 'รายรับ ฿18,000/วัน • ค่าเช่า+พนักงาน ฿9,500/วัน',
    purchasePriceThb: 1850000,
    dailyRevenueThb: 18000,
    dailyUpkeepThb: 9500,
    icon: '☕',
  },
  {
    businessId: 'biz_sasom_resell',
    nameTh: 'ช็อปรีเซลสตรีทแวร์ SASOM Flagship สยาม',
    subtitleTh: 'รายรับ ฿65,000/วัน • ค่าสต็อก+ค่าเช่าสยาม ฿34,000/วัน',
    purchasePriceThb: 8900000,
    dailyRevenueThb: 65000,
    dailyUpkeepThb: 34000,
    icon: '👟',
  },
  {
    businessId: 'biz_supercar_detailing',
    nameTh: 'ศูนย์เคลือบแก้ว & จูนซูเปอร์คาร์ทองหล่อ',
    subtitleTh: 'รายรับ ฿185,000/วัน • ค่าช่าง+อุปกรณ์ ฿98,000/วัน',
    purchasePriceThb: 32000000,
    dailyRevenueThb: 185000,
    dailyUpkeepThb: 98000,
    icon: '🏎️',
  },
  {
    businessId: 'biz_nightclub_thonglor',
    nameTh: 'VIP Club & Rooftop Bar สุขุมวิท-ไมอามี',
    subtitleTh: 'รายรับ ฿540,000/วัน • ค่าดีเจ+สต็อกเหล้า+การ์ด ฿290,000/วัน',
    purchasePriceThb: 125000000,
    dailyRevenueThb: 540000,
    dailyUpkeepThb: 290000,
    icon: '🍾',
  },
  {
    businessId: 'biz_beach_resort',
    nameTh: 'โรงแรม 5 ดาวติดหาด Miami–Pattaya',
    subtitleTh: 'รายรับ ฿1,650,000/วัน • ค่าพนักงาน+บำรุง ฿890,000/วัน',
    purchasePriceThb: 490000000,
    dailyRevenueThb: 1650000,
    dailyUpkeepThb: 890000,
    icon: '🏨',
  },
];
