import type { BuildingArchetype } from './modularArchitecture';

export type CityDistrictId =
  | 'siam_victory_core'
  | 'yaowarat_chinatown'
  | 'thonglor_luxury'
  | 'chao_phraya_waterfront'
  | 'touge_vinewood_hills'
  | 'miami_marina_bay'
  | 'industrial_port_yard'
  | 'general_cbd';

export type DistrictGroundStyle = 'slate' | 'terracotta' | 'park' | 'sandstone' | 'industrial';
export type DistrictCurbStyle = 'red_white' | 'gold_red' | 'violet_neon' | 'coastal_cyan' | 'stone';

export interface CityDistrictProfile {
  id: CityDistrictId;
  nameTh: string;
  shortMapLabel: string;
  accentHex: string;
  allowedArchetypes: readonly BuildingArchetype[];
  minHeightM: number;
  maxHeightM: number;
  groundStyle: DistrictGroundStyle;
  curbStyle: DistrictCurbStyle;
}

export interface MapDistrictLabel {
  id: CityDistrictId;
  labelEn: string;
  labelTh: string;
  x: number;
  z: number;
  accentHex: string;
}

const DISTRICT_PROFILES: Record<CityDistrictId, CityDistrictProfile> = {
  siam_victory_core: {
    id: 'siam_victory_core',
    nameTh: 'สยาม–อนุสาวรีย์ฯ CBD',
    shortMapLabel: 'SIAM CBD',
    accentHex: '#38bdf8',
    allowedArchetypes: ['office', 'office', 'hotel', 'apartment', 'shopping_center', 'public_infrastructure', 'commercial'],
    minHeightM: 42,
    maxHeightM: 95,
    groundStyle: 'slate',
    curbStyle: 'red_white',
  },
  yaowarat_chinatown: {
    id: 'yaowarat_chinatown',
    nameTh: 'เยาวราช Night Street',
    shortMapLabel: 'YAOWARAT',
    accentHex: '#ef4444',
    allowedArchetypes: ['commercial', 'commercial', 'restaurant', 'convenience_store'],
    minHeightM: 10,
    maxHeightM: 19,
    groundStyle: 'terracotta',
    curbStyle: 'gold_red',
  },
  thonglor_luxury: {
    id: 'thonglor_luxury',
    nameTh: 'ทองหล่อ–เอกมัย Luxury Strip',
    shortMapLabel: 'THONGLOR',
    accentHex: '#a855f7',
    allowedArchetypes: ['hotel', 'apartment', 'restaurant', 'shopping_center', 'commercial'],
    minHeightM: 18,
    maxHeightM: 54,
    groundStyle: 'slate',
    curbStyle: 'violet_neon',
  },
  chao_phraya_waterfront: {
    id: 'chao_phraya_waterfront',
    nameTh: 'ริมน้ำเจ้าพระยา & เอเชียทีค',
    shortMapLabel: 'RIVERSIDE',
    accentHex: '#06b6d4',
    allowedArchetypes: ['restaurant', 'commercial', 'public_infrastructure', 'convenience_store'],
    minHeightM: 8,
    maxHeightM: 18,
    groundStyle: 'park',
    curbStyle: 'coastal_cyan',
  },
  touge_vinewood_hills: {
    id: 'touge_vinewood_hills',
    nameTh: 'เขาใหญ่–Vinewood Touge Hills',
    shortMapLabel: 'TOUGE HILLS',
    accentHex: '#f59e0b',
    allowedArchetypes: ['residential_house'],
    minHeightM: 7,
    maxHeightM: 14,
    groundStyle: 'park',
    curbStyle: 'stone',
  },
  miami_marina_bay: {
    id: 'miami_marina_bay',
    nameTh: 'หาดไมอามี่เบย์–มารีน่า',
    shortMapLabel: 'MIAMI BAY',
    accentHex: '#f472b6',
    allowedArchetypes: ['hotel', 'restaurant', 'apartment', 'shopping_center', 'convenience_store'],
    minHeightM: 14,
    maxHeightM: 42,
    groundStyle: 'sandstone',
    curbStyle: 'coastal_cyan',
  },
  industrial_port_yard: {
    id: 'industrial_port_yard',
    nameTh: 'ท่าเรือคลองเตย Industrial Port',
    shortMapLabel: 'KHLONG TOEI PORT',
    accentHex: '#fb923c',
    allowedArchetypes: ['industrial'],
    minHeightM: 9,
    maxHeightM: 18,
    groundStyle: 'industrial',
    curbStyle: 'stone',
  },
  general_cbd: {
    id: 'general_cbd',
    nameTh: 'ย่านธุรกิจรอบในกรุงเทพฯ',
    shortMapLabel: 'CENTRAL BKK',
    accentHex: '#94a3b8',
    allowedArchetypes: ['office', 'apartment', 'commercial', 'shopping_center', 'convenience_store', 'restaurant', 'hotel'],
    minHeightM: 16,
    maxHeightM: 52,
    groundStyle: 'slate',
    curbStyle: 'stone',
  },
};

export function getCityDistrictProfile(id: CityDistrictId): CityDistrictProfile {
  return DISTRICT_PROFILES[id];
}

export function getCityDistrictAt(x: number, z: number): CityDistrictProfile {
  // 1. Khao Yai / Vinewood Touge Hills (NW sculpted mountain ridge)
  if (x >= -1620 && x <= -830 && z >= -1620 && z <= -830) {
    return DISTRICT_PROFILES.touge_vinewood_hills;
  }
  // 2. Miami Bay / Marina Waterfront & Casino Key Island
  if ((x >= 150 && x <= 1300 && z >= 620 && z <= 1350) || Math.hypot(x - 1900, z - 1200) <= 620) {
    return DISTRICT_PROFILES.miami_marina_bay;
  }
  // 3. Khlong Toei Industrial Port Yard (SW cargo docks)
  if (x >= -1550 && x <= -680 && z >= 420 && z <= 1220) {
    return DISTRICT_PROFILES.industrial_port_yard;
  }
  // 4. Chao Phraya Waterfront Promenade (east bank along riverside S-curve)
  if (x >= -440 && x <= -240 && z >= -440 && z <= 440) {
    return DISTRICT_PROFILES.chao_phraya_waterfront;
  }
  // 5. Yaowarat Chinatown Neon Quarter
  if (x >= 150 && x <= 560 && z >= -390 && z <= -30) {
    return DISTRICT_PROFILES.yaowarat_chinatown;
  }
  // 6. Thonglor–Ekkamai Luxury Nightlife Strip
  if (x >= 150 && x <= 850 && z >= 30 && z <= 620) {
    return DISTRICT_PROFILES.thonglor_luxury;
  }
  // 7. Siam–Victory Monument Central Core
  if (x >= -280 && x <= 150 && z >= -360 && z <= 360) {
    return DISTRICT_PROFILES.siam_victory_core;
  }
  return DISTRICT_PROFILES.general_cbd;
}

export const ALL_CITY_DISTRICT_PROFILES: readonly CityDistrictProfile[] = [
  DISTRICT_PROFILES.siam_victory_core,
  DISTRICT_PROFILES.yaowarat_chinatown,
  DISTRICT_PROFILES.thonglor_luxury,
  DISTRICT_PROFILES.chao_phraya_waterfront,
  DISTRICT_PROFILES.touge_vinewood_hills,
  DISTRICT_PROFILES.miami_marina_bay,
  DISTRICT_PROFILES.industrial_port_yard,
  DISTRICT_PROFILES.general_cbd,
];

export const MAP_DISTRICT_LABELS: readonly MapDistrictLabel[] = [
  { id: 'siam_victory_core', labelEn: 'SIAM CORE', labelTh: 'สยาม–อนุสาวรีย์ฯ', x: 0, z: -120, accentHex: '#38bdf8' },
  { id: 'yaowarat_chinatown', labelEn: 'YAOWARAT', labelTh: 'เยาวราช', x: 430, z: -270, accentHex: '#ef4444' },
  { id: 'thonglor_luxury', labelEn: 'THONGLOR', labelTh: 'ทองหล่อ–เอกมัย', x: 520, z: 340, accentHex: '#a855f7' },
  { id: 'chao_phraya_waterfront', labelEn: 'RIVERSIDE', labelTh: 'ริมเจ้าพระยา', x: -370, z: 250, accentHex: '#06b6d4' },
  { id: 'touge_vinewood_hills', labelEn: 'TOUGE HILLS', labelTh: 'เขาใหญ่–Touge', x: -1220, z: -1200, accentHex: '#f59e0b' },
  { id: 'miami_marina_bay', labelEn: 'MIAMI BAY', labelTh: 'หาดไมอามี่เบย์', x: 640, z: 1020, accentHex: '#f472b6' },
  { id: 'industrial_port_yard', labelEn: 'PORT YARD', labelTh: 'ท่าเรือคลองเตย', x: -1120, z: 820, accentHex: '#fb923c' },
];
