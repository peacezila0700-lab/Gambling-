import { WeatherType, ZoneId } from '../types/game';

export interface CityZoneDef {
  zoneId: ZoneId;
  nameTh: string;
  shortTh: string;
  btsStationTh: string;
  x: number;
  z: number;
  accentHex: string;
}

export const CITY_ZONES: readonly CityZoneDef[] = [
  {
    zoneId: 'cbd',
    nameTh: 'สาทร–สีลม CBD',
    shortTh: 'CBD',
    btsStationTh: 'BTS ช่องนนทรี (CBD)',
    x: 0,
    z: 0,
    accentHex: '#38bdf8',
  },
  {
    zoneId: 'beach',
    nameTh: 'หาดไมอามี่–พัทยา',
    shortTh: 'หาดทราย',
    btsStationTh: 'BTS อ่าวไมอามี่ (ชายหาด)',
    x: 112,
    z: 0,
    accentHex: '#2dd4bf',
  },
  {
    zoneId: 'condos',
    nameTh: 'สุขุมวิท–อโศก คอนโด',
    shortTh: 'คอนโด',
    btsStationTh: 'BTS อโศก (ย่านคอนโด)',
    x: 0,
    z: -70,
    accentHex: '#a78bfa',
  },
  {
    zoneId: 'nightlife',
    nameTh: 'ย่านนีออนราตรี',
    shortTh: 'นีออนไนท์',
    btsStationTh: 'BTS ทองหล่อ (ไนท์ไลฟ์)',
    x: -70,
    z: 70,
    accentHex: '#f43f5e',
  },
  {
    zoneId: 'slums',
    nameTh: 'ซอยตลาดเก่า',
    shortTh: 'ตลาดเก่า',
    btsStationTh: 'BTS วงเวียนใหญ่ (ตลาดเก่า)',
    x: -105,
    z: -70,
    accentHex: '#f59e0b',
  },
  {
    zoneId: 'mansions',
    nameTh: 'วิลล่าหรูริมอ่าว',
    shortTh: 'วิลล่าหรู',
    btsStationTh: 'BTS เอกมัยเบย์ (วิลล่า)',
    x: 70,
    z: -105,
    accentHex: '#fbbf24',
  },
  {
    zoneId: 'touge',
    nameTh: 'เขาดริฟต์ Touge ตะวันตก',
    shortTh: 'เขาดริฟต์',
    btsStationTh: 'จุดชมวิวเขาดริฟต์ Touge',
    x: -310,
    z: 0,
    accentHex: '#34d399',
  },
  {
    zoneId: 'airport',
    nameTh: 'ท่าอากาศยานสุวรรณภูมิ–ไมอามี',
    shortTh: 'สนามบิน',
    btsStationTh: 'Airport Rail Link ท่าอากาศยาน',
    x: -40,
    z: -310,
    accentHex: '#38bdf8',
  },
];

export const WEATHER_LABELS: Record<WeatherType, { labelTh: string; icon: string }> = {
  sunny: { labelTh: 'แดดจ้าเขตร้อน', icon: '☀️' },
  cloudy: { labelTh: 'เมฆครึ้มบางๆ', icon: '⛅' },
  rain: { labelTh: 'ฝนตก (ถนนลื่น)', icon: '🌧️' },
  thunderstorm: { labelTh: 'พายุฝนฟ้าคะนอง', icon: '⛈️' },
  fog: { labelTh: 'หมอกหนาริมอ่าว', icon: '🌫️' },
  wind: { labelTh: 'ลมทะเลพัดแรง', icon: '💨' },
  hail: { labelTh: 'พายุลูกเห็บ (ลื่นมาก)', icon: '🧊' },
  snow: { labelTh: 'หิมะตก (ถนนน้ำแข็ง)', icon: '❄️' },
};

export function detectZoneFromPosition(x: number, z: number): ZoneId {
  if (x < -245) return 'touge';
  if (z < -265 && x > -200 && x < 110) return 'airport';
  if (x > 95) return 'beach';
  let bestZone: ZoneId = 'cbd';
  let bestDistSq = Infinity;
  for (const zone of CITY_ZONES) {
    const dx = x - zone.x;
    const dz = z - zone.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestZone = zone.zoneId;
    }
  }
  return bestZone;
}
