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
  | 'university';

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
  /** Glowing ground interaction marker coordinate (right beside curb/road) */
  markerX: number;
  markerZ: number;
  triggerRadius: number;
}

export const CITY_ROAD_NS_XS = [-280, -210, -140, -70, 0, 70, 102] as const;
export const CITY_ROAD_EW_ZS = [-280, -210, -140, -70, 0, 70, 140, 210, 280] as const;

export const CITY_LANDMARKS: CityLandmarkDef[] = [
  {
    id: 'grand_casino_siam',
    action: 'casino',
    nameTh: 'Grand Casino Siam',
    promptTh: 'เข้า Grand Casino Siam (27 เกม)',
    shortTh: 'คาสิโน',
    icon: '🎰',
    accentHex: '#facc15',
    x: 24,
    z: -28,
    markerX: 12.5,
    markerZ: -28,
    triggerRadius: 8.5,
  },
  {
    id: 'pay_and_spray_bkk',
    action: 'tuning',
    nameTh: 'Pay & Spray Bangkok Garage',
    promptTh: 'เข้าอู่แต่งซิ่ง Full Spec & พ่นสีหนีตำรวจ',
    shortTh: 'อู่แต่งรถ',
    icon: '🔧',
    accentHex: '#38bdf8',
    x: -24,
    z: 28,
    markerX: -12.5,
    markerZ: 28,
    triggerRadius: 8.5,
  },
  {
    id: 'set_wallstreet_tower',
    action: 'trading',
    nameTh: 'SET × Wall Street Tower',
    promptTh: 'เปิดจอเทรดหุ้น & คริปโต 1,000x',
    shortTh: 'ตลาดหุ้น',
    icon: '📈',
    accentHex: '#34d399',
    x: -24,
    z: -28,
    markerX: -12.5,
    markerZ: -28,
    triggerRadius: 8.5,
  },
  {
    id: 'bkk_night_market',
    action: 'food',
    nameTh: 'ตลาดโต้รุ่งสตรีทฟู้ด & น้ำดื่ม 24 ชม.',
    promptTh: 'แวะซื้อข้าว & น้ำดื่มสตรีทฟู้ด',
    shortTh: 'สตรีทฟู้ด',
    icon: '🍜',
    accentHex: '#fb923c',
    x: 24,
    z: 28,
    markerX: 12.5,
    markerZ: 28,
    triggerRadius: 8.5,
  },
  {
    id: 'siam_supercar_showroom',
    action: 'vehicles',
    nameTh: 'Siam Supercar Showroom',
    promptTh: 'เข้าโชว์รูมรถหรู 100 คัน',
    shortTh: 'โชว์รูม',
    icon: '🏎️',
    accentHex: '#a855f7',
    x: 48,
    z: -24,
    markerX: 48,
    markerZ: -12.5,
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
    promptTh: 'รักษาอาการบาดเจ็บ & บำบัดความเครียด',
    shortTh: 'โรงพยาบาล',
    icon: '🏥',
    accentHex: '#f43f5e',
    x: 24,
    z: 96,
    markerX: 12.5,
    markerZ: 96,
    triggerRadius: 9.0,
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
];

/**
 * Pure deterministic terrain & elevated expressway height function so vehicles and players
 * smoothly climb the East-West Elevated Expressway Flyover Ramps (Z = -140) and the West Mountain Touge Drift Hill (X < -230).
 */
export function groundHeightAt(x: number, z: number): number {
  let y = 0;

  // 1. Drivable Elevated Expressway Flyover along Z = -140 (X from -130 to +70, peak height 7.5m)
  if (Math.abs(z - -140) <= 9.5 && x >= -135 && x <= 75) {
    if (x >= -95 && x <= 35) {
      y = Math.max(y, 7.5);
    } else if (x < -95) {
      const t = Math.max(0, Math.min(1, (x - -135) / 40));
      y = Math.max(y, t * 7.5);
    } else {
      const t = Math.max(0, Math.min(1, (75 - x) / 40));
      y = Math.max(y, t * 7.5);
    }
  }

  // 2. West Mountain Touge Drift Hill (X < -250 rises smoothly to 22m scenic plateau!)
  if (x < -250) {
    const hillDist = Math.min(1, (-250 - x) / 145);
    const smooth = hillDist * hillDist * (3 - 2 * hillDist);
    const ridgeWave = Math.sin(z * 0.024) * 2.2 * smooth;
    y = Math.max(y, smooth * 20 + Math.max(0, ridgeWave));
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
