import type { DrivetrainType } from '../types/game';

export type VehicleBodyStyle =
  | 'compact'
  | 'bike'
  | 'coupe'
  | 'sedan'
  | 'ev_sedan'
  | 'suv'
  | 'ev_suv'
  | 'pickup'
  | 'supercar';

export interface VehicleDef {
  modelId: string;
  brand: string;
  nameTh: string;
  categoryTh: string;
  colorHex: string;
  topSpeed: number; // world units/s (x3.6 = km/h display)
  accelSec: string;
  priceThb: number;
  looksBonus: number;
  bodyStyle: VehicleBodyStyle;
  weightKg?: number;
  horsepower?: number;
  torqueNm?: number;
  drivetrain?: DrivetrainType;
  gears?: number;
  fuelType?: 'gasoline' | 'ev' | 'hybrid';
}

const FLAGSHIP_VEHICLES: VehicleDef[] = [
  { modelId: 'honda_wave', brand: 'Honda', nameTh: 'Honda Wave 125i มือสอง', categoryTh: 'มอเตอร์ไซค์ประหยัดน้ำมัน', colorHex: '#dc2626', topSpeed: 31, accelSec: '11.5 วิ', priceThb: 52000, looksBonus: 3, bodyStyle: 'bike', weightKg: 107, horsepower: 10, torqueNm: 10, drivetrain: 'rwd', gears: 4, fuelType: 'gasoline' },
  { modelId: 'honda_pcx', brand: 'Honda', nameTh: 'Honda PCX 160 ไรเดอร์สเปก', categoryTh: 'สกู๊ตเตอร์วิ่งงาน', colorHex: '#10b981', topSpeed: 36, accelSec: '9.4 วิ', priceThb: 98000, looksBonus: 6, bodyStyle: 'bike', weightKg: 132, horsepower: 16, torqueNm: 15, drivetrain: 'rwd', gears: 1, fuelType: 'gasoline' },
  { modelId: 'bkk_tuktuk', brand: 'BKK Customs', nameTh: 'ตุ๊กตุ๊กเทอร์โบเยาวราช', categoryTh: 'ตำนาน 3 ล้อไทยซิ่ง', colorHex: '#0284c7', topSpeed: 34, accelSec: '7.8 วิ', priceThb: 145000, looksBonus: 12, bodyStyle: 'compact', weightKg: 420, horsepower: 65, torqueNm: 82, drivetrain: 'rwd', gears: 4, fuelType: 'gasoline' },
  { modelId: 'bkk_taxi', brand: 'Toyota', nameTh: 'แท็กซี่มิเตอร์ซิ่ง กรุงเทพฯ', categoryTh: 'เก๋งเขียว-เหลืองในตำนาน', colorHex: '#16a34a', topSpeed: 42, accelSec: '6.9 วิ', priceThb: 420000, looksBonus: 9, bodyStyle: 'sedan', weightKg: 1320, horsepower: 185, torqueNm: 220, drivetrain: 'fwd', gears: 6, fuelType: 'gasoline' },
  { modelId: 'bkk_interceptor', brand: 'Police Spec', nameTh: 'รถสายตรวจ Interceptor V8', categoryTh: 'รถตรวจการณ์สมรรถนะสูง', colorHex: '#0f172a', topSpeed: 54, accelSec: '3.6 วิ', priceThb: 3200000, looksBonus: 28, bodyStyle: 'sedan', weightKg: 1920, horsepower: 485, torqueNm: 620, drivetrain: 'awd', gears: 8, fuelType: 'gasoline' },
  { modelId: 'eco_compact', brand: 'Honda', nameTh: 'Honda Civic FD มือสอง', categoryTh: 'เก๋งซิตี้คาร์ยอดฮิต', colorHex: '#1d4ed8', topSpeed: 34, accelSec: '8.2 วิ', priceThb: 185000, looksBonus: 6, bodyStyle: 'compact', weightKg: 1245, horsepower: 155, torqueNm: 188, drivetrain: 'fwd', gears: 5, fuelType: 'gasoline' },
  { modelId: 'byd_dolphin', brand: 'BYD', nameTh: 'BYD Dolphin Extended EV', categoryTh: 'รถไฟฟ้าคุ้มค่า', colorHex: '#0284c7', topSpeed: 33, accelSec: '7.0 วิ', priceThb: 699000, looksBonus: 10, bodyStyle: 'ev_sedan', weightKg: 1658, horsepower: 204, torqueNm: 310, drivetrain: 'fwd', gears: 1, fuelType: 'ev' },
  { modelId: 'yamaha_r1m', brand: 'Yamaha', nameTh: 'Yamaha YZF-R6 Race Spec', categoryTh: 'บิ๊กไบค์สปอร์ต 600cc', colorHex: '#7c3aed', topSpeed: 47, accelSec: '3.1 วิ', priceThb: 680000, looksBonus: 15, bodyStyle: 'bike', weightKg: 190, horsepower: 118, torqueNm: 62, drivetrain: 'rwd', gears: 6, fuelType: 'gasoline' },
  { modelId: 'street_bike', brand: 'Yamaha', nameTh: 'Yamaha YZF-R1M Superbike', categoryTh: 'บิ๊กไบค์สนาม 1000cc', colorHex: '#f97316', topSpeed: 49, accelSec: '2.8 วิ', priceThb: 920000, looksBonus: 17, bodyStyle: 'bike', weightKg: 202, horsepower: 200, torqueNm: 113, drivetrain: 'rwd', gears: 6, fuelType: 'gasoline' },
  { modelId: 'toyota_revo', brand: 'Toyota', nameTh: 'Toyota Hilux Revo แต่งซิ่ง', categoryTh: 'กระบะซิ่งยอดนิยมไทย', colorHex: '#334155', topSpeed: 40, accelSec: '7.6 วิ', priceThb: 940000, looksBonus: 14, bodyStyle: 'pickup', weightKg: 1980, horsepower: 204, torqueNm: 500, drivetrain: 'rwd', gears: 6, fuelType: 'gasoline' },
  { modelId: 'raptor_pickup', brand: 'Ford', nameTh: 'Ford Ranger Raptor 4x4', categoryTh: 'กระบะซิ่งออฟโรด', colorHex: '#b45309', topSpeed: 41, accelSec: '5.8 วิ', priceThb: 1919000, looksBonus: 18, bodyStyle: 'pickup', weightKg: 2430, horsepower: 397, torqueNm: 583, drivetrain: 'awd', gears: 10, fuelType: 'gasoline' },
  { modelId: 'byd_seal', brand: 'BYD', nameTh: 'BYD Seal Performance AWD', categoryTh: 'สปอร์ต EV 530 แรงม้า', colorHex: '#0ea5e9', topSpeed: 44, accelSec: '3.8 วิ', priceThb: 1499000, looksBonus: 20, bodyStyle: 'ev_sedan', weightKg: 2185, horsepower: 530, torqueNm: 670, drivetrain: 'awd', gears: 1, fuelType: 'ev' },
  { modelId: 'tesla_model3', brand: 'Tesla', nameTh: 'Tesla Model 3 Performance', categoryTh: 'รถไฟฟ้าไฮเทค', colorHex: '#e2e8f0', topSpeed: 47, accelSec: '3.1 วิ', priceThb: 2149000, looksBonus: 24, bodyStyle: 'ev_sedan', weightKg: 1854, horsepower: 510, torqueNm: 741, drivetrain: 'awd', gears: 1, fuelType: 'ev' },
  { modelId: 'civic_fl5', brand: 'Honda', nameTh: 'Honda Civic Type R FL5', categoryTh: 'แฮตช์แบ็กสายซิ่ง', colorHex: '#2563eb', topSpeed: 48, accelSec: '4.9 วิ', priceThb: 3990000, looksBonus: 26, bodyStyle: 'compact', weightKg: 1429, horsepower: 320, torqueNm: 420, drivetrain: 'fwd', gears: 6, fuelType: 'gasoline' },
  { modelId: 'ev_plaid', brand: 'Tesla', nameTh: 'Tesla Model S Plaid EV', categoryTh: 'EV 1,020 แรงม้า', colorHex: '#f8fafc', topSpeed: 54, accelSec: '2.1 วิ', priceThb: 4800000, looksBonus: 29, bodyStyle: 'ev_sedan', weightKg: 2162, horsepower: 1020, torqueNm: 1420, drivetrain: 'awd', gears: 1, fuelType: 'ev' },
  { modelId: 'jdm_coupe', brand: 'Nissan', nameTh: 'Nissan GT-R R35 V-Spec', categoryTh: 'ซูเปอร์คาร์ JDM', colorHex: '#2563eb', topSpeed: 52, accelSec: '2.7 วิ', priceThb: 7900000, looksBonus: 34, bodyStyle: 'coupe', weightKg: 1752, horsepower: 600, torqueNm: 652, drivetrain: 'awd', gears: 6, fuelType: 'gasoline' },
  { modelId: 'bmw_m4', brand: 'BMW', nameTh: 'BMW M4 Competition G82', categoryTh: 'สปอร์ตคูเป้เยอรมัน', colorHex: '#0ea5e9', topSpeed: 54, accelSec: '3.4 วิ', priceThb: 10900000, looksBonus: 36, bodyStyle: 'coupe', weightKg: 1775, horsepower: 530, torqueNm: 650, drivetrain: 'awd', gears: 8, fuelType: 'gasoline' },
  { modelId: 'euro_gt', brand: 'BMW', nameTh: 'BMW M5 Competition Sedan', categoryTh: 'ซีดานหรูเยอรมัน', colorHex: '#1e293b', topSpeed: 50, accelSec: '3.3 วิ', priceThb: 11900000, looksBonus: 36, bodyStyle: 'sedan', weightKg: 1895, horsepower: 625, torqueNm: 750, drivetrain: 'awd', gears: 8, fuelType: 'gasoline' },
  { modelId: 'porsche_gt3', brand: 'Porsche', nameTh: 'Porsche 718 Cayman GT4 RS', categoryTh: 'สปอร์ตเยอรมันเครื่องกลาง', colorHex: '#facc15', topSpeed: 55, accelSec: '3.2 วิ', priceThb: 16900000, looksBonus: 44, bodyStyle: 'coupe', weightKg: 1415, horsepower: 500, torqueNm: 450, drivetrain: 'rwd', gears: 7, fuelType: 'gasoline' },
  { modelId: 'porsche_911_gt3', brand: 'Porsche', nameTh: 'Porsche 911 GT3 RS (992)', categoryTh: 'ซูเปอร์คาร์สนามถนน', colorHex: '#f59e0b', topSpeed: 64, accelSec: '2.8 วิ', priceThb: 25900000, looksBonus: 48, bodyStyle: 'supercar', weightKg: 1450, horsepower: 525, torqueNm: 465, drivetrain: 'rwd', gears: 7, fuelType: 'gasoline' },
  { modelId: 'ev_suv_flagship', brand: 'Mercedes-AMG', nameTh: 'Mercedes-Benz G63 AMG', categoryTh: 'SUV พรีเมียมสายโหด', colorHex: '#d4af37', topSpeed: 43, accelSec: '4.5 วิ', priceThb: 18800000, looksBonus: 42, bodyStyle: 'suv', weightKg: 2560, horsepower: 585, torqueNm: 850, drivetrain: 'awd', gears: 9, fuelType: 'gasoline' },
  { modelId: 'italian_super', brand: 'Ferrari', nameTh: 'Ferrari F8 Tributo', categoryTh: 'ซูเปอร์คาร์อิตาลี V8', colorHex: '#dc2626', topSpeed: 58, accelSec: '2.4 วิ', priceThb: 26500000, looksBonus: 52, bodyStyle: 'supercar', weightKg: 1435, horsepower: 720, torqueNm: 770, drivetrain: 'rwd', gears: 7, fuelType: 'gasoline' },
  { modelId: 'lambo_revuelto', brand: 'Lamborghini', nameTh: 'Lamborghini Revuelto V12', categoryTh: 'ไฮเปอร์คาร์ปลั๊กอิน', colorHex: '#84cc16', topSpeed: 62, accelSec: '2.3 วิ', priceThb: 47000000, looksBonus: 65, bodyStyle: 'supercar', weightKg: 1772, horsepower: 1015, torqueNm: 1062, drivetrain: 'awd', gears: 8, fuelType: 'hybrid' },
  { modelId: 'bugatti_chiron', brand: 'Bugatti', nameTh: 'Bugatti Chiron Super Sport', categoryTh: 'ไฮเปอร์คาร์ระดับโลก', colorHex: '#0284c7', topSpeed: 68, accelSec: '2.2 วิ', priceThb: 145000000, looksBonus: 85, bodyStyle: 'supercar', weightKg: 1978, horsepower: 1600, torqueNm: 1600, drivetrain: 'awd', gears: 7, fuelType: 'gasoline' },
];

const MODEL_TEMPLATES: Array<{
  brand: string;
  model: string;
  cat: string;
  style: VehicleBodyStyle;
  basePrice: number;
  baseSpeed: number;
  accel: string;
  weightKg: number;
  hp: number;
  drivetrain: DrivetrainType;
}> = [
  { brand: 'Toyota', model: 'Yaris Ativ Nightshade', cat: 'อีโคคาร์ประหยัดน้ำมัน', style: 'compact', basePrice: 580000, baseSpeed: 31, accel: '10.1 วิ', weightKg: 1070, hp: 94, drivetrain: 'fwd' },
  { brand: 'Toyota', model: 'GR Corolla Morizo', cat: 'แฮตช์แบ็ก AWD สายซิ่ง', style: 'compact', basePrice: 3890000, baseSpeed: 46, accel: '4.9 วิ', weightKg: 1445, hp: 300, drivetrain: 'awd' },
  { brand: 'Mazda', model: 'MX-5 Miata RF', cat: 'โรดสเตอร์เปิดประทุน', style: 'coupe', basePrice: 2950000, baseSpeed: 42, accel: '6.2 วิ', weightKg: 1135, hp: 184, drivetrain: 'rwd' },
  { brand: 'Toyota', model: 'GR Supra RZ', cat: 'สปอร์ตคูเป้ JDM', style: 'coupe', basePrice: 5190000, baseSpeed: 49, accel: '3.9 วิ', weightKg: 1520, hp: 387, drivetrain: 'rwd' },
  { brand: 'Isuzu', model: 'D-Max V-Cross 4x4', cat: 'กระบะยอดนิยมไทย', style: 'pickup', basePrice: 1180000, baseSpeed: 35, accel: '8.9 วิ', weightKg: 2010, hp: 190, drivetrain: 'awd' },
  { brand: 'MG', model: 'Cyberster Roadster EV', cat: 'สปอร์ตไฟฟ้าเปิดประทุน', style: 'ev_sedan', basePrice: 2499000, baseSpeed: 46, accel: '3.2 วิ', weightKg: 1985, hp: 544, drivetrain: 'awd' },
  { brand: 'Zeekr', model: '001 FR Hyper EV', cat: 'ชูตติ้งเบรก 1,265 แรงม้า', style: 'ev_sedan', basePrice: 4200000, baseSpeed: 55, accel: '2.0 วิ', weightKg: 2480, hp: 1265, drivetrain: 'awd' },
  { brand: 'Xiaomi', model: 'SU7 Ultra EV', cat: 'ซีดาน EV สปอร์ตสุดล้ำ', style: 'ev_sedan', basePrice: 3890000, baseSpeed: 56, accel: '1.98 วิ', weightKg: 2360, hp: 1548, drivetrain: 'awd' },
  { brand: 'Rivian', model: 'R1S Quad-Motor EV', cat: 'SUV ไฟฟ้า 4 มอเตอร์', style: 'ev_suv', basePrice: 4600000, baseSpeed: 44, accel: '3.0 วิ', weightKg: 3175, hp: 835, drivetrain: 'awd' },
  { brand: 'Porsche', model: 'Taycan Turbo GT', cat: 'สปอร์ต EV เยอรมัน', style: 'ev_sedan', basePrice: 13900000, baseSpeed: 56, accel: '2.2 วิ', weightKg: 2290, hp: 1034, drivetrain: 'awd' },
  { brand: 'BMW', model: 'M4 CSL Coupe', cat: 'คูเป้สนามแข่ง', style: 'coupe', basePrice: 14500000, baseSpeed: 53, accel: '3.5 วิ', weightKg: 1625, hp: 550, drivetrain: 'rwd' },
  { brand: 'Audi', model: 'RS e-tron GT Performance', cat: 'แกรนด์ทัวเรอร์ไฟฟ้า', style: 'ev_sedan', basePrice: 10900000, baseSpeed: 52, accel: '2.5 วิ', weightKg: 2320, hp: 925, drivetrain: 'awd' },
  { brand: 'Mercedes-AMG', model: 'GT 63 S E-Performance', cat: 'คูเป้ V8 ไฮบริด', style: 'coupe', basePrice: 16900000, baseSpeed: 54, accel: '2.8 วิ', weightKg: 2195, hp: 816, drivetrain: 'awd' },
  { brand: 'Ducati', model: 'Panigale V4 R', cat: 'ซูเปอร์ไบค์อิตาลี', style: 'bike', basePrice: 2690000, baseSpeed: 52, accel: '2.6 วิ', weightKg: 193, hp: 218, drivetrain: 'rwd' },
  { brand: 'Kawasaki', model: 'Ninja H2R Carbon', cat: 'ไฮเปอร์ไบค์ซูเปอร์ชาร์จ', style: 'bike', basePrice: 2450000, baseSpeed: 59, accel: '2.4 วิ', weightKg: 216, hp: 310, drivetrain: 'rwd' },
  { brand: 'Lexus', model: 'LX 600 VIP', cat: 'SUV หรูระดับผู้บริหาร', style: 'suv', basePrice: 15500000, baseSpeed: 40, accel: '6.8 วิ', weightKg: 2665, hp: 415, drivetrain: 'awd' },
  { brand: 'Range Rover', model: 'Autobiography LWB', cat: 'SUV ผู้ดีอังกฤษ', style: 'suv', basePrice: 16800000, baseSpeed: 41, accel: '5.4 วิ', weightKg: 2680, hp: 530, drivetrain: 'awd' },
  { brand: 'Aston Martin', model: 'Vantage V8', cat: 'สปอร์ตหรูอังกฤษ', style: 'coupe', basePrice: 17900000, baseSpeed: 54, accel: '3.4 วิ', weightKg: 1605, hp: 665, drivetrain: 'rwd' },
  { brand: 'McLaren', model: '750S Spider', cat: 'ซูเปอร์คาร์น้ำหนักเบา', style: 'supercar', basePrice: 29500000, baseSpeed: 59, accel: '2.7 วิ', weightKg: 1326, hp: 750, drivetrain: 'rwd' },
  { brand: 'Ferrari', model: 'SF90 XX Stradale', cat: 'ซูเปอร์คาร์สนามถนน', style: 'supercar', basePrice: 44500000, baseSpeed: 61, accel: '2.3 วิ', weightKg: 1560, hp: 1030, drivetrain: 'awd' },
  { brand: 'Koenigsegg', model: 'Jesko Absolut', cat: 'เมกะคาร์สวีเดน', style: 'supercar', basePrice: 135000000, baseSpeed: 70, accel: '2.1 วิ', weightKg: 1390, hp: 1600, drivetrain: 'rwd' },
  { brand: 'Pagani', model: 'Utopia V12', cat: 'งานศิลป์เครื่อง V12', style: 'supercar', basePrice: 120000000, baseSpeed: 64, accel: '2.6 วิ', weightKg: 1280, hp: 864, drivetrain: 'rwd' },
];

const CAR_COLORS = [
  '#2563eb', '#dc2626', '#f8fafc', '#18181b', '#facc15', '#10b981', '#8b5cf6', '#f97316', '#06b6d4', '#be185d',
];
const SPEC_EDITIONS = ['Standard', 'Sport Pack', 'Carbon Black', 'Bangkok Spec', 'Track Edition'];

function build100Vehicles(): VehicleDef[] {
  const list: VehicleDef[] = [...FLAGSHIP_VEHICLES];
  let idx = 0;
  while (list.length < 100) {
    const tpl = MODEL_TEMPLATES[idx % MODEL_TEMPLATES.length];
    const editionIdx = Math.floor(idx / MODEL_TEMPLATES.length);
    const edition = SPEC_EDITIONS[editionIdx % SPEC_EDITIONS.length];
    const priceScale = 1 + editionIdx * 0.14;
    const speedBonus = editionIdx * 1;
    const isEv = tpl.style === 'ev_sedan' || tpl.style === 'ev_suv';

    list.push({
      modelId: `veh_cat_${list.length + 1}`,
      brand: tpl.brand,
      nameTh: `${tpl.brand} ${tpl.model} (${edition})`,
      categoryTh: tpl.cat,
      colorHex: CAR_COLORS[(idx * 3 + editionIdx) % CAR_COLORS.length],
      topSpeed: Math.min(75, tpl.baseSpeed + speedBonus),
      accelSec: tpl.accel,
      priceThb: Math.floor(tpl.basePrice * priceScale),
      looksBonus: Math.min(90, Math.round(tpl.baseSpeed * 0.8 + editionIdx * 3)),
      bodyStyle: tpl.style,
      weightKg: Math.max(160, Math.round(tpl.weightKg * (1 - editionIdx * 0.015))),
      horsepower: Math.round(tpl.hp * (1 + editionIdx * 0.05)),
      torqueNm: Math.round(tpl.hp * 1.12 * (1 + editionIdx * 0.04)),
      drivetrain: tpl.drivetrain,
      gears: isEv ? 1 : tpl.style === 'bike' ? 6 : 7,
      fuelType: isEv ? 'ev' : 'gasoline',
    });
    idx++;
  }
  return list;
}

export const VEHICLE_CATALOG: readonly VehicleDef[] = build100Vehicles();

const ORIGIN_STYLE_MAP: Record<string, VehicleBodyStyle> = {
  honda_wave: 'bike',
  yamaha_r1m: 'bike',
  honda_pcx: 'bike',
  toyota_revo: 'pickup',
  civic_fl5: 'compact',
  bmw_m4: 'coupe',
  porsche_911_gt3: 'supercar',
  lambo_revuelto: 'supercar',
};

export function resolveVehicleBodyStyle(modelId: string, nameHint = ''): VehicleBodyStyle {
  const exact = VEHICLE_CATALOG.find((v) => v.modelId === modelId);
  if (exact) return exact.bodyStyle;
  if (ORIGIN_STYLE_MAP[modelId]) return ORIGIN_STYLE_MAP[modelId];
  const lower = `${modelId} ${nameHint}`.toLowerCase();
  if (
    lower.includes('wave') ||
    lower.includes('pcx') ||
    lower.includes('r1') ||
    lower.includes('yzf') ||
    lower.includes('ducati') ||
    lower.includes('panigale') ||
    lower.includes('kawasaki') ||
    lower.includes('ninja') ||
    lower.includes('h2r') ||
    lower.includes('cbr') ||
    lower.includes('vespa') ||
    lower.includes('scooter') ||
    lower.includes('superbike') ||
    lower.includes('bike') ||
    lower.includes('มอเตอร์') ||
    lower.includes('บิ๊กไบค์')
  ) {
    return 'bike';
  }
  if (lower.includes('revo') || lower.includes('hilux') || lower.includes('d-max') || lower.includes('raptor') || lower.includes('pickup') || lower.includes('กระบะ')) {
    return 'pickup';
  }
  if (lower.includes('fortuner') || lower.includes('alphard') || lower.includes('g63') || lower.includes('suv')) {
    return 'suv';
  }
  if (lower.includes('ev') || lower.includes('byd') || lower.includes('tesla')) {
    return 'ev_sedan';
  }
  if (lower.includes('civic') || lower.includes('yaris') || lower.includes('city')) {
    return 'compact';
  }
  return 'coupe';
}

export function isMotorcycleModel(modelId: string, nameHint = ''): boolean {
  return resolveVehicleBodyStyle(modelId, nameHint) === 'bike';
}

export function isFactoryEvModel(modelId: string): boolean {
  const def = VEHICLE_CATALOG.find((v) => v.modelId === modelId);
  return def ? def.bodyStyle === 'ev_sedan' || def.bodyStyle === 'ev_suv' : false;
}

export function isEvSwapId(engineSwap?: string): boolean {
  return (
    engineSwap === 'ev_dual_performance' ||
    engineSwap === 'ev_tri_motor' ||
    engineSwap === 'ev_quad_hyper'
  );
}

/**
 * Resolves whether a vehicle is currently running an electric powertrain.
 * Swapping a gas engine (e.g. 2JZ, V8, V12) into a factory EV switches it to ICE,
 * while swapping an EV motor pack into a gas car switches it to EV. Bikes are always ICE.
 */
export function isVehicleElectricPowertrain(
  modelId: string,
  engineSwap?: string,
  nameHint = ''
): boolean {
  if (isMotorcycleModel(modelId, nameHint)) return false;
  if (engineSwap && engineSwap !== 'stock') {
    return isEvSwapId(engineSwap);
  }
  return isFactoryEvModel(modelId);
}

/**
 * Returns the factory stock baseline specs for a modelId so physics/Dyno never double-count upgrades.
 */
export function getVehicleStockBaseSpecs(
  modelId: string,
  fallbackTopSpeedMs = 46
): {
  baseTopSpeedMs: number;
  baseWeightKg?: number;
  baseHorsepower?: number;
} {
  const def = VEHICLE_CATALOG.find((v) => v.modelId === modelId);
  if (def) {
    return {
      baseTopSpeedMs: def.topSpeed,
      baseWeightKg: def.weightKg,
      baseHorsepower: def.horsepower,
    };
  }
  return {
    baseTopSpeedMs:
      typeof fallbackTopSpeedMs === 'number' && Number.isFinite(fallbackTopSpeedMs) && fallbackTopSpeedMs > 0
        ? Math.min(75, fallbackTopSpeedMs)
        : 46,
  };
}


