import {
  CANAL_BRIDGE_XS,
  CANAL_Z,
  computeExpresswayRampY,
  EXPRESSWAY_EW,
  EXPRESSWAY_INTERCHANGE_ARC,
  EXPRESSWAY_NS_WEST,
  MAJOR_ZONES,
  TOUGE_SUMMIT_CENTER,
  URBAN_EW_ROADS,
  URBAN_NS_ROADS,
  URBAN_ROAD_BOUNDS,
  isOnAirportRunway,
  isOnDiagonalRoad,
  isOnMegaApproachRoad,
  isOnRacetrackRoad,
  isOnTougeRoad,
} from './worldLayout';

export interface CityBoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type CityLandmarkAction =
  | 'casino'
  | 'tuning'
  | 'trading'
  | 'food'
  | 'vehicles'
  | 'love'
  | 'gas_station'
  | 'hospital'
  | 'university'
  | 'home'
  | 'estate'
  | 'helicopter'
  | 'hotel'
  | 'convenience_store'
  | 'airport'
  | 'stadium'
  | 'racetrack'
  | 'cafe'
  | 'boutique'
  | 'office'
  | 'restaurant'
  | 'gym'
  | 'police'
  | 'bank';

export interface CityLandmarkDef {
  id: string;
  action: CityLandmarkAction;
  nameTh: string;
  promptTh: string;
  shortTh: string;
  icon: string;
  accentHex: string;
  /** Building/landmark center coordinate */
  x: number;
  z: number;
  /** Entrance door interaction coordinate (right beside curb/road) */
  markerX: number;
  markerZ: number;
  triggerRadius: number;
}

export const CITY_ROAD_NS_XS = URBAN_NS_ROADS;
export const CITY_ROAD_EW_ZS = URBAN_EW_ROADS;
export const VICTORY_ROUNDABOUT = { x: 0, z: 0, innerRadius: 10.5, outerRadius: 26.5 } as const;
export const LHT_LANE_OFFSET = 4.2;

/**
 * Thailand Left-Hand Traffic (LHT) lane centerline offset:
 * - Facing South (+Z, dir=1): driver's left is +X (roadCenter + offset)
 * - Facing North (-Z, dir=-1): driver's left is -X (roadCenter - offset)
 * - Facing East (+X, dir=1): driver's left is -Z (roadCenter - offset)
 * - Facing West (-X, dir=-1): driver's left is +Z (roadCenter + offset)
 */
export function getLhtLaneCoord(
  axis: 'x' | 'z',
  roadCenter: number,
  dir: 1 | -1,
  offset = LHT_LANE_OFFSET
): number {
  return axis === 'z' ? roadCenter + dir * offset : roadCenter - dir * offset;
}

export type TrafficSignalColor = 'green' | 'yellow' | 'red';

export interface IntersectionSignalState {
  ns: TrafficSignalColor;
  ew: TrafficSignalColor;
  pedCrossNs: boolean;
  pedCrossEw: boolean;
}

/** Deterministic 4-way Bangkok traffic signal cycle shared by 3D gantries, AI cars, and crosswalk pedestrians. */
export function getTrafficSignalState(timeSec: number, cycleDurationSec = 18): IntersectionSignalState {
  const t = ((timeSec % cycleDurationSec) + cycleDurationSec) % cycleDurationSec;
  if (t < 7.0) {
    return { ns: 'green', ew: 'red', pedCrossNs: false, pedCrossEw: true };
  }
  if (t < 8.5) {
    return { ns: 'yellow', ew: 'red', pedCrossNs: false, pedCrossEw: false };
  }
  if (t < 9.5) {
    return { ns: 'red', ew: 'red', pedCrossNs: false, pedCrossEw: false };
  }
  if (t < 16.5) {
    return { ns: 'red', ew: 'green', pedCrossNs: true, pedCrossEw: false };
  }
  if (t < 17.8) {
    return { ns: 'red', ew: 'yellow', pedCrossNs: false, pedCrossEw: false };
  }
  return { ns: 'red', ew: 'red', pedCrossNs: false, pedCrossEw: false };
}

export function coastalHighwayX(z: number): number {
  return 102 + Math.sin(z * 0.0085) * 14;
}

export const CITY_LANDMARKS: CityLandmarkDef[] = [
  {
    id: 'grand_casino_siam',
    action: 'casino',
    nameTh: 'Grand Casino Siam',
    promptTh: 'เดินเข้า Grand Casino Siam (สล็อต/โต๊ะ VIP)',
    shortTh: 'คาสิโน',
    icon: '🎰',
    accentHex: '#facc15',
    x: 34,
    z: -36,
    markerX: 20,
    markerZ: -36,
    triggerRadius: 9.0,
  },
  {
    id: 'pay_and_spray_bkk',
    action: 'tuning',
    nameTh: 'Pay & Spray Bangkok Garage',
    promptTh: 'เข้าอู่แต่งซิ่ง Full Spec · ซ่อมรถ & พ่นสีหนีตำรวจ',
    shortTh: 'อู่แต่งรถ',
    icon: '🔧',
    accentHex: '#38bdf8',
    x: -34,
    z: 36,
    markerX: -20,
    markerZ: 36,
    triggerRadius: 9.0,
  },
  {
    id: 'set_wallstreet_tower',
    action: 'trading',
    nameTh: 'SET × SiamExPro Tower',
    promptTh: 'เข้าตึกตลาดหลักทรัพย์ & SiamExPro 1,000 เหรียญ',
    shortTh: 'ตลาดหุ้น',
    icon: '📈',
    accentHex: '#34d399',
    x: -34,
    z: -36,
    markerX: -20,
    markerZ: -36,
    triggerRadius: 9.0,
  },
  {
    id: 'bkk_night_market',
    action: 'food',
    nameTh: 'ตลาดโต้รุ่งสตรีทฟู้ด & ที่นั่งกินข้าว 24 ชม.',
    promptTh: 'นั่งเก้าอี้กินข้าว & สั่งอาหารสตรีทฟู้ด',
    shortTh: 'สตรีทฟู้ด',
    icon: '🍜',
    accentHex: '#fb923c',
    x: 34,
    z: 36,
    markerX: 20,
    markerZ: 36,
    triggerRadius: 9.0,
  },
  {
    id: 'siam_grand_hotel',
    action: 'hotel',
    nameTh: 'Grand Siam 5-Star Hotel & Lobby',
    promptTh: 'เปิดประตูกระจกเข้าล็อบบี้โรงแรม 5 ดาว (3D)',
    shortTh: 'โรงแรม 5 ดาว',
    icon: '🏨',
    accentHex: '#f59e0b',
    x: 36,
    z: -98,
    markerX: 20,
    markerZ: -98,
    triggerRadius: 9.5,
  },
  {
    id: 'siam_724_mart',
    action: 'convenience_store',
    nameTh: '7-24 Siam Convenience Store',
    promptTh: 'เดินเข้าประตูอัตโนมัติร้านสะดวกซื้อ 7-24 (3D)',
    shortTh: 'ร้านสะดวกซื้อ',
    icon: '🏪',
    accentHex: '#22c55e',
    x: -24,
    z: 66,
    markerX: -12.5,
    markerZ: 66,
    triggerRadius: 9.0,
  },
  {
    id: 'siam_supercar_showroom',
    action: 'vehicles',
    nameTh: 'Siam Supercar Showroom',
    promptTh: 'เข้าโชว์รูมรถหรู 100 คัน',
    shortTh: 'โชว์รูม',
    icon: '🏎️',
    accentHex: '#a855f7',
    x: 53,
    z: -20,
    markerX: 53,
    markerZ: -11.5,
    triggerRadius: 8.5,
  },
  {
    id: 'miami_pattaya_beach_club',
    action: 'love',
    nameTh: 'Miami–Pattaya Beach Club',
    promptTh: 'ปาร์ตี้ริมหาด & นัดเดต VIP',
    shortTh: 'บีชคลับ',
    icon: '🏖️',
    accentHex: '#ec4899',
    x: 124,
    z: 14,
    markerX: 112.5,
    markerZ: 14,
    triggerRadius: 9.5,
  },
  {
    id: 'ptt_bkk_gas_station',
    action: 'gas_station',
    nameTh: 'ปั๊มน้ำมัน BKK-MIA 24 ชม.',
    promptTh: 'เติมน้ำมันเต็มถัง & ซื้อน้ำดื่ม',
    shortTh: 'ปั๊มน้ำมัน',
    icon: '⛽',
    accentHex: '#22d3ee',
    x: -24,
    z: 96,
    markerX: -12.5,
    markerZ: 96,
    triggerRadius: 9.0,
  },
  {
    id: 'bkk_international_hospital',
    action: 'hospital',
    nameTh: 'โรงพยาบาลกรุงเทพ-ไมอามี',
    promptTh: 'เปิดประตูเข้าล็อบบี้โรงพยาบาล 3D & รักษาตัว',
    shortTh: 'โรงพยาบาล',
    icon: '🏥',
    accentHex: '#f43f5e',
    x: 24,
    z: 96,
    markerX: 12.5,
    markerZ: 96,
    triggerRadius: 9.5,
  },
  {
    id: 'siam_international_university',
    action: 'university',
    nameTh: 'มหาวิทยาลัยนานาชาติสยาม',
    promptTh: 'เข้าเรียน เก็บหน่วยกิต & สอบรับปริญญา',
    shortTh: 'มหาวิทยาลัย',
    icon: '🎓',
    accentHex: '#818cf8',
    x: -96,
    z: -24,
    markerX: -84,
    markerZ: -24,
    triggerRadius: 9.5,
  },
  {
    id: 'player_sky_condo',
    action: 'home',
    nameTh: 'คอนโดและเพนท์เฮาส์ส่วนตัว',
    promptTh: 'เปิดประตูเข้าบ้าน / คอนโด 3D ส่วนตัว',
    shortTh: 'บ้านพัก',
    icon: '🏠',
    accentHex: '#10b981',
    x: -52,
    z: 50,
    markerX: -42.5,
    markerZ: 50,
    triggerRadius: 9.0,
  },
  {
    id: 'sky_rooftop_helipad',
    action: 'helicopter',
    nameTh: 'ลานจอดเฮลิคอปเตอร์ VIP',
    promptTh: 'ใช้บริการลานจอดเฮลิคอปเตอร์ VIP',
    shortTh: 'ลาน ฮ.',
    icon: '🚁',
    accentHex: '#38bdf8',
    x: -52,
    z: 20,
    markerX: -43,
    markerZ: 20,
    triggerRadius: 8.5,
  },
  {
    id: 'ekamai_mansion_estate',
    action: 'estate',
    nameTh: 'คฤหาสน์เอกมัยเบย์ & พูลวิลล่า',
    promptTh: 'เข้าคฤหาสน์หรู / ซื้อวิลล่าริมอ่าว',
    shortTh: 'คฤหาสน์',
    icon: '🏰',
    accentHex: '#fbbf24',
    x: 34,
    z: -176,
    markerX: 48,
    markerZ: -176,
    triggerRadius: 9.5,
  },
  {
    id: 'touge_summit_pit',
    action: 'tuning',
    nameTh: 'จุดพักรถเขาดริฟต์ Touge Summit',
    promptTh: 'ตั้งค่าช่วงล่าง & จูน Dyno บนยอดเขา Touge',
    shortTh: 'ยอดเขา Touge',
    icon: '⛰️',
    accentHex: '#34d399',
    x: TOUGE_SUMMIT_CENTER.x,
    z: -16,
    markerX: TOUGE_SUMMIT_CENTER.x,
    markerZ: TOUGE_SUMMIT_CENTER.z,
    triggerRadius: 10.0,
  },
  {
    id: 'bkk_international_airport',
    action: 'airport',
    nameTh: 'ท่าอากาศยานนานาชาติกรุงเทพ–ไมอามี',
    promptTh: 'ชมรันเวย์สนามบิน & บินเช่าเหมาลำ VIP',
    shortTh: 'สนามบิน',
    icon: '✈️',
    accentHex: '#38bdf8',
    x: -40,
    z: -310,
    markerX: -40,
    markerZ: -290,
    triggerRadius: 11.0,
  },
  {
    id: 'rajamangala_neon_stadium',
    action: 'stadium',
    nameTh: 'สนามกีฬาราชมังคลานีออนสเตเดียม',
    promptTh: 'เชียร์ฟุตบอลบิ๊กแมตช์ & ชมสนามสเตเดียม',
    shortTh: 'สนามบอล',
    icon: '🏟️',
    accentHex: '#10b981',
    x: 30,
    z: 336,
    markerX: 30,
    markerZ: 286,
    triggerRadius: 11.0,
  },
  {
    id: 'bkk_international_circuit',
    action: 'racetrack',
    nameTh: 'สนามแข่งรถ Bangkok International Circuit',
    promptTh: 'ลงสนามแข่งจับเวลา Time Attack 3 มิติ!',
    shortTh: 'สนามแข่งรถ',
    icon: '🏁',
    accentHex: '#f43f5e',
    x: -155,
    z: 348,
    markerX: -140,
    markerZ: 294,
    triggerRadius: 11.0,
  },
  {
    id: 'roast_neon_cafe',
    action: 'cafe',
    nameTh: 'Roast Neon Specialty Café',
    promptTh: 'เปิดประตูกระจกเข้าคาเฟ่ Specialty 3D',
    shortTh: 'คาเฟ่ 3D',
    icon: '☕',
    accentHex: '#d97706',
    x: 54,
    z: 22,
    markerX: 54,
    markerZ: 12.5,
    triggerRadius: 8.5,
  },
  {
    id: 'sasom_flagship_boutique',
    action: 'boutique',
    nameTh: 'SASOM Flagship Streetwear Boutique',
    promptTh: 'เข้าช็อปเสื้อผ้า & สนีกเกอร์ไฮป์แบรนด์ 3D',
    shortTh: 'ร้านเสื้อ SASOM',
    icon: '👟',
    accentHex: '#e879f9',
    x: -54,
    z: -22,
    markerX: -54,
    markerZ: -12.5,
    triggerRadius: 8.5,
  },
  {
    id: 'sathorn_cbd_office',
    action: 'office',
    nameTh: 'อาคารสำนักงานสาทร–สีลม CBD',
    promptTh: 'เข้าออฟฟิศทำงาน & ห้องประชุมผู้บริหาร 3D',
    shortTh: 'ออฟฟิศ CBD',
    icon: '💼',
    accentHex: '#38bdf8',
    x: -186,
    z: 40,
    markerX: -186,
    markerZ: 35.5,
    triggerRadius: 10,
  },
  {
    id: 'thonglor_bistro_restaurant',
    action: 'restaurant',
    nameTh: 'Thonglor Bistro & Open Kitchen',
    promptTh: 'เข้าร้านอาหารทองหล่อ 3D (กินข้าว/เข้ากะเชฟ/เดต)',
    shortTh: 'ร้านอาหาร 3D',
    icon: '🍽️',
    accentHex: '#f59e0b',
    x: 186,
    z: 80,
    markerX: 186,
    markerZ: 70,
    triggerRadius: 10,
  },
  {
    id: 'apex_fitness_gym',
    action: 'gym',
    nameTh: 'Apex Fitness Club 3D',
    promptTh: 'เข้าฟิตเนสออกกำลังกาย & เพิ่มความแข็งแรง',
    shortTh: 'ฟิตเนส 3D',
    icon: '🏋️',
    accentHex: '#22d3ee',
    x: -42,
    z: 68,
    markerX: -42,
    markerZ: 58,
    triggerRadius: 9.5,
  },
  {
    id: 'metro_police_station',
    action: 'police',
    nameTh: 'สถานีตำรวจนครบาลกลางเมือง',
    promptTh: 'เข้าสถานีตำรวจ 3D (ติดต่อร้อยเวร/ชำระค่าปรับ)',
    shortTh: 'สถานีตำรวจ',
    icon: '👮',
    accentHex: '#2563eb',
    x: -105,
    z: -105,
    markerX: -105,
    markerZ: -95,
    triggerRadius: 10,
  },
];

export type SurfaceType =
  | 'asphalt'
  | 'sidewalk'
  | 'concrete'
  | 'laterite'
  | 'grass'
  | 'dirt'
  | 'sand'
  | 'shallow_water'
  | 'deep_water'
  | 'mountain_road';

export interface SurfacePhysics {
  surface: SurfaceType;
  labelTh: string;
  gripMult: number; // 0.35..1.05
  rollingDrag: number; // extra drag
  isWater: boolean;
  isDeepWater: boolean;
}

export const BEACH_START_X = 117;
export const WATERLINE_X = 148;
export const DEEP_WATER_X = 166;

/**
 * Determines exact physical ground surface at (x, z) synced 1:1 with worldLayout.ts
 * so tires react accurately on urban avenues, diagonals, Touge S-curves, Racetrack & Airport runway!
 */
export function getSurfaceAt(x: number, z: number): SurfaceType {
  if (x >= DEEP_WATER_X) return 'deep_water';
  if (x >= WATERLINE_X) return 'shallow_water';
  if (x >= BEACH_START_X) return 'sand';

  if (isOnAirportRunway(x, z) || isOnRacetrackRoad(x, z) || isOnMegaApproachRoad(x, z)) {
    return 'asphalt';
  }

  // South Urban Canal channel (bridged over at all 6 NS avenues)
  if (x >= -219 && x <= 112 && Math.abs(z - CANAL_Z) <= 5.5) {
    const onCanalBridge = CANAL_BRIDGE_XS.some((bx) => Math.abs(x - bx) <= 9.6);
    if (!onCanalBridge) {
      return 'shallow_water';
    }
    return 'asphalt';
  }

  // Contoured winding S-curve mountain Touge road connecting Suburbs -> Summit -> Highland Village
  if (x < -215 && isOnTougeRoad(x, z)) {
    return 'mountain_road';
  }
  // Mountain terrain off-road dirt (strictly bounded north/south clear of Airport and Racetrack!)
  if (x < -235 && x >= MAJOR_ZONES.HIGHLAND_VILLAGE_ZONE.minX - 35 && Math.abs(z) <= 275) {
    return 'dirt';
  }

  const rVictory = Math.hypot(x - VICTORY_ROUNDABOUT.x, z - VICTORY_ROUNDABOUT.z);
  if (rVictory >= VICTORY_ROUNDABOUT.innerRadius - 0.3 && rVictory <= VICTORY_ROUNDABOUT.outerRadius + 1.0) {
    return 'asphalt';
  }
  if (isOnDiagonalRoad(x, z)) {
    return 'asphalt';
  }
  const onNsRoad =
    z >= URBAN_ROAD_BOUNDS.minZ &&
    z <= URBAN_ROAD_BOUNDS.maxZ &&
    (CITY_ROAD_NS_XS.some((rx) => Math.abs(x - rx) <= 9.5) || Math.abs(x - coastalHighwayX(z)) <= 9.5);
  const onEwRoad =
    x >= URBAN_ROAD_BOUNDS.minX &&
    x <= URBAN_ROAD_BOUNDS.maxX &&
    CITY_ROAD_EW_ZS.some((rz) => Math.abs(z - rz) <= 9.5);
  if (onNsRoad || onEwRoad) return 'asphalt';
  return 'sidewalk';
}

export function getSurfacePhysics(surface: SurfaceType, isWetWeather = false): SurfacePhysics {
  const wetMod = isWetWeather ? 0.78 : 1.0;
  switch (surface) {
    case 'asphalt':
      return { surface, labelTh: isWetWeather ? 'ถนนเปียก' : 'ถนนลาดยาง', gripMult: 1.0 * wetMod, rollingDrag: 0, isWater: false, isDeepWater: false };
    case 'mountain_road':
      return { surface, labelTh: 'ทางเขา Touge', gripMult: 0.96 * wetMod, rollingDrag: 0.04, isWater: false, isDeepWater: false };
    case 'sidewalk':
      return { surface, labelTh: 'ทางเท้า / ฟุตบาท', gripMult: 0.92 * wetMod, rollingDrag: 0.06, isWater: false, isDeepWater: false };
    case 'concrete':
      return { surface, labelTh: 'ลานคอนกรีต CBD', gripMult: 0.94 * wetMod, rollingDrag: 0.02, isWater: false, isDeepWater: false };
    case 'laterite':
      return { surface, labelTh: 'ถนนลูกรัง / กรวดอัดแน่น', gripMult: 0.76 * wetMod, rollingDrag: 0.14, isWater: false, isDeepWater: false };
    case 'grass':
      return { surface, labelTh: 'พื้นดิน / สนามหญ้า', gripMult: 0.82 * wetMod, rollingDrag: 0.16, isWater: false, isDeepWater: false };
    case 'dirt':
      return { surface, labelTh: 'ทางลูกรัง/ดินภูเขา', gripMult: 0.68 * wetMod, rollingDrag: 0.32, isWater: false, isDeepWater: false };
    case 'sand':
      return { surface, labelTh: 'ทรายชายหาด', gripMult: 0.56, rollingDrag: 0.55, isWater: false, isDeepWater: false };
    case 'shallow_water':
      return { surface, labelTh: 'น้ำทะเลตื้น', gripMult: 0.42, rollingDrag: 1.45, isWater: true, isDeepWater: false };
    case 'deep_water':
      return { surface, labelTh: 'ทะเลลึก (น้ำเข้าเครื่อง!)', gripMult: 0.25, rollingDrag: 3.4, isWater: true, isDeepWater: true };
  }
}

/**
 * Pure deterministic terrain & elevated expressway height function so vehicles and players
 * smoothly climb both Elevated Expressways (EW Z=-140 & NS West X=-210),
 * the bounded West Mountain Touge S-Curve Drift Hill + Highland Tea Village plateau,
 * and descend smoothly down the coastal beach into the ocean.
 */
export function groundHeightAt(x: number, z: number, currentY = 0): number {
  let y = 0;

  // 0. Coastal beach slope down into ocean seabed (X > 132 -> waterline y=-0.35 at X=148)
  if (x > 132) {
    if (x <= WATERLINE_X) {
      return -((x - 132) / (WATERLINE_X - 132)) * 0.35;
    }
    const seaT = Math.min(1, (x - WATERLINE_X) / 48);
    return -0.35 - seaT * 2.05;
  }

  // 0B. South Urban Canal bed depression (clear of the 6 avenue bridge decks)
  if (x >= -219 && x <= 112 && Math.abs(z - CANAL_Z) <= 5.5) {
    const onCanalBridge = CANAL_BRIDGE_XS.some((bx) => Math.abs(x - bx) <= 9.6);
    if (!onCanalBridge) {
      return -0.45;
    }
  }

  // 1A. Drivable EW Elevated Expressway along Z = -140 (joins NS West at X=-210, flat deck -210..0, smooth 105m East ramp 0..105)
  if (Math.abs(z - EXPRESSWAY_EW.z) <= 9.5 && x >= EXPRESSWAY_EW.minX && x <= EXPRESSWAY_EW.maxX) {
    if (x >= EXPRESSWAY_EW.deckMinX && x <= EXPRESSWAY_EW.deckMaxX) {
      if (currentY >= 2.2) {
        y = Math.max(y, EXPRESSWAY_EW.deckY);
      }
    } else if (x > EXPRESSWAY_EW.deckMaxX) {
      const rampLen = Math.max(1, EXPRESSWAY_EW.maxX - EXPRESSWAY_EW.deckMaxX);
      const t = Math.max(0, Math.min(1, (EXPRESSWAY_EW.maxX - x) / rampLen));
      const rampY = computeExpresswayRampY(t, EXPRESSWAY_EW.deckY);
      if (rampY <= 2.4 || currentY >= rampY - 2.6) {
        y = Math.max(y, rampY);
      }
    }
  }

  // 1B. Drivable NS West Elevated Outer Ring Expressway along X = -210 (110m smooth North & South ramps)
  if (Math.abs(x - EXPRESSWAY_NS_WEST.x) <= 9.5 && z >= EXPRESSWAY_NS_WEST.minZ && z <= EXPRESSWAY_NS_WEST.maxZ) {
    if (z >= EXPRESSWAY_NS_WEST.deckMinZ && z <= EXPRESSWAY_NS_WEST.deckMaxZ) {
      if (currentY >= 2.2) {
        y = Math.max(y, EXPRESSWAY_NS_WEST.deckY);
      }
    } else if (z < EXPRESSWAY_NS_WEST.deckMinZ) {
      const rampLen = Math.max(1, EXPRESSWAY_NS_WEST.deckMinZ - EXPRESSWAY_NS_WEST.minZ);
      const t = Math.max(0, Math.min(1, (z - EXPRESSWAY_NS_WEST.minZ) / rampLen));
      const rampY = computeExpresswayRampY(t, EXPRESSWAY_NS_WEST.deckY);
      if (rampY <= 2.4 || currentY >= rampY - 2.6) {
        y = Math.max(y, rampY);
      }
    } else {
      const rampLen = Math.max(1, EXPRESSWAY_NS_WEST.maxZ - EXPRESSWAY_NS_WEST.deckMaxZ);
      const t = Math.max(0, Math.min(1, (EXPRESSWAY_NS_WEST.maxZ - z) / rampLen));
      const rampY = computeExpresswayRampY(t, EXPRESSWAY_NS_WEST.deckY);
      if (rampY <= 2.4 || currentY >= rampY - 2.6) {
        y = Math.max(y, rampY);
      }
    }
  }

  // 1C. Sweeping Quarter-Circle Elevated Interchange Slip-Ramp connecting NS West (-210, -108) <-> EW (-178, -140)
  if (currentY >= 2.2) {
    const ic = EXPRESSWAY_INTERCHANGE_ARC;
    const dx = x - ic.cx;
    const dz = z - ic.cz;
    if (dx <= 1.5 && dz <= 1.5) {
      const dist = Math.hypot(dx, dz);
      if (Math.abs(dist - ic.radius) <= ic.width * 0.5 + 1.2) {
        y = Math.max(y, ic.deckY);
      }
    }
  }

  // 2. West Mountain Touge Ridge (peaking ~20m at summit X=-392) tapering cleanly to 1.6m Highland Village plateau
  //    Strictly bounded |Z| < 275 so northern Airport and southern Racetrack remain 100% level (y=0)!
  if (x < -230 && x > -560 && Math.abs(z) < 275) {
    const eastRise = Math.min(1, (-230 - x) / 145);
    const smoothRise = eastRise * eastRise * (3 - 2 * eastRise);
    const westTaper = x >= -448 ? Math.min(1, (x - -448) / 60) : 0;
    const smoothWest = westTaper * westTaper * (3 - 2 * westTaper);
    const plateauEnv = x <= -392 ? Math.min(1, Math.max(0, (x - -560) / 30)) : 0;
    const zFade = Math.min(1, (275 - Math.abs(z)) / 65);
    const smoothZ = zFade * zFade * (3 - 2 * zFade);
    const ridgeEnv = smoothRise * smoothWest * smoothZ;
    const ridgeWave = Math.sin(z * 0.026) * 1.6 * ridgeEnv;
    const summitHeight = ridgeEnv * 19.8 + Math.max(0, ridgeWave);
    const highlandPlateau = plateauEnv * smoothZ * 1.6;
    y = Math.max(y, summitHeight, highlandPlateau);
  }

  return y;
}

export function findNearestLandmark(x: number, z: number): CityLandmarkDef | null {
  let best: CityLandmarkDef | null = null;
  let bestDist = Infinity;
  for (const lm of CITY_LANDMARKS) {
    const d = Math.hypot(x - lm.markerX, z - lm.markerZ);
    if (d <= lm.triggerRadius && d < bestDist) {
      bestDist = d;
      best = lm;
    }
  }
  return best;
}

export interface CollisionResolution {
  x: number;
  z: number;
  collided: boolean;
  normalX: number;
  normalZ: number;
}

/**
 * Pure circle-vs-AABB collision resolver so vehicles and pedestrians slide smoothly
 * along skyscraper walls instead of ghosting through buildings.
 */
export function resolveCircleBuildingCollisions(
  x: number,
  z: number,
  radius: number,
  colliders: readonly CityBoxCollider[]
): CollisionResolution {
  let cx = x;
  let cz = z;
  let collided = false;
  let nx = 0;
  let nz = 0;

  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (cx + radius <= b.minX || cx - radius >= b.maxX || cz + radius <= b.minZ || cz - radius >= b.maxZ) {
      continue;
    }

    const closestX = Math.max(b.minX, Math.min(cx, b.maxX));
    const closestZ = Math.max(b.minZ, Math.min(cz, b.maxZ));
    const dx = cx - closestX;
    const dz = cz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq >= radius * radius) continue;

    collided = true;
    if (distSq > 0.00001) {
      const dist = Math.sqrt(distSq);
      const push = radius - dist;
      const ux = dx / dist;
      const uz = dz / dist;
      cx += ux * push;
      cz += uz * push;
      nx = ux;
      nz = uz;
    } else {
      const penLeft = Math.abs(cx - b.minX);
      const penRight = Math.abs(b.maxX - cx);
      const penTop = Math.abs(cz - b.minZ);
      const penBottom = Math.abs(b.maxZ - cz);
      const minPen = Math.min(penLeft, penRight, penTop, penBottom);
      if (minPen === penLeft) {
        cx = b.minX - radius;
        nx = -1;
        nz = 0;
      } else if (minPen === penRight) {
        cx = b.maxX + radius;
        nx = 1;
        nz = 0;
      } else if (minPen === penTop) {
        cz = b.minZ - radius;
        nx = 0;
        nz = -1;
      } else {
        cz = b.maxZ + radius;
        nx = 0;
        nz = 1;
      }
    }
  }

  return { x: cx, z: cz, collided, normalX: nx, normalZ: nz };
}

export interface CameraWallCollisionResult {
  x: number;
  z: number;
  clipped: boolean;
  hitFraction: number;
}

/**
 * Pure 2D ray-AABB slab intersection from camera focus point to ideal chase camera position.
 * Pulls the camera smoothly forward in front of blocking building walls so it never clips indoors.
 */
export function resolveCameraWallCollision(
  focusX: number,
  focusZ: number,
  idealX: number,
  idealZ: number,
  colliders: readonly CityBoxCollider[],
  margin = 0.65
): CameraWallCollisionResult {
  const dx = idealX - focusX;
  const dz = idealZ - focusZ;
  const segLen = Math.hypot(dx, dz);
  if (segLen < 0.05 || colliders.length === 0) {
    return { x: idealX, z: idealZ, clipped: false, hitFraction: 1 };
  }

  let bestT = 1;
  let clipped = false;

  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    const minX = b.minX - margin;
    const maxX = b.maxX + margin;
    const minZ = b.minZ - margin;
    const maxZ = b.maxZ + margin;

    // Ignore collider if focus point is already inside its padded margin
    if (focusX >= minX && focusX <= maxX && focusZ >= minZ && focusZ <= maxZ) {
      continue;
    }

    let tMin = 0;
    let tMax = bestT;

    if (Math.abs(dx) < 1e-6) {
      if (focusX < minX || focusX > maxX) continue;
    } else {
      const invDx = 1 / dx;
      let t1 = (minX - focusX) * invDx;
      let t2 = (maxX - focusX) * invDx;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    if (Math.abs(dz) < 1e-6) {
      if (focusZ < minZ || focusZ > maxZ) continue;
    } else {
      const invDz = 1 / dz;
      let t1 = (minZ - focusZ) * invDz;
      let t2 = (maxZ - focusZ) * invDz;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    if (tMin >= 0 && tMin < bestT) {
      bestT = tMin;
      clipped = true;
    }
  }

  if (!clipped) {
    return { x: idealX, z: idealZ, clipped: false, hitFraction: 1 };
  }

  const safeT = Math.max(0.22, bestT);
  return {
    x: focusX + dx * safeT,
    z: focusZ + dz * safeT,
    clipped: true,
    hitFraction: safeT,
  };
}

