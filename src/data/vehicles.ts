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
}

const FLAGSHIP_VEHICLES: VehicleDef[] = [
  { modelId: 'honda_wave', brand: 'Honda', nameTh: 'Honda Wave 125i มือสอง', categoryTh: 'มอเตอร์ไซค์ประหยัดน้ำมัน', colorHex: '#dc2626', topSpeed: 31, accelSec: '11.5 วิ', priceThb: 52000, looksBonus: 3, bodyStyle: 'bike' },
  { modelId: 'honda_pcx', brand: 'Honda', nameTh: 'Honda PCX 160 ไรเดอร์สเปก', categoryTh: 'สกู๊ตเตอร์วิ่งงาน', colorHex: '#10b981', topSpeed: 36, accelSec: '9.4 วิ', priceThb: 98000, looksBonus: 6, bodyStyle: 'bike' },
  { modelId: 'eco_compact', brand: 'Honda', nameTh: 'Honda Civic FD มือสอง', categoryTh: 'เก๋งซิตี้คาร์ยอดฮิต', colorHex: '#38bdf8', topSpeed: 34, accelSec: '8.2 วิ', priceThb: 185000, looksBonus: 6, bodyStyle: 'compact' },
  { modelId: 'byd_dolphin', brand: 'BYD', nameTh: 'BYD Dolphin Extended EV', categoryTh: 'รถไฟฟ้าคุ้มค่า', colorHex: '#38bdf8', topSpeed: 33, accelSec: '7.0 วิ', priceThb: 699000, looksBonus: 10, bodyStyle: 'ev_sedan' },
  { modelId: 'yamaha_r1m', brand: 'Yamaha', nameTh: 'Yamaha R6 / R1M สายซิ่งท่อไทเท', categoryTh: 'บิ๊กไบค์สปอร์ต', colorHex: '#7c3aed', topSpeed: 47, accelSec: '3.1 วิ', priceThb: 680000, looksBonus: 15, bodyStyle: 'bike' },
  { modelId: 'street_bike', brand: 'Yamaha', nameTh: 'Yamaha YZF-R1 Superbike', categoryTh: 'บิ๊กไบค์สนาม', colorHex: '#f97316', topSpeed: 48, accelSec: '2.9 วิ', priceThb: 720000, looksBonus: 16, bodyStyle: 'bike' },
  { modelId: 'toyota_revo', brand: 'Toyota', nameTh: 'Toyota Hilux Revo แต่งซิ่ง', categoryTh: 'กระบะซิ่งยอดนิยมไทย', colorHex: '#334155', topSpeed: 40, accelSec: '7.6 วิ', priceThb: 940000, looksBonus: 14, bodyStyle: 'pickup' },
  { modelId: 'raptor_pickup', brand: 'Ford', nameTh: 'Ford Ranger Raptor 4x4', categoryTh: 'กระบะซิ่งออฟโรด', colorHex: '#b45309', topSpeed: 39, accelSec: '6.2 วิ', priceThb: 1919000, looksBonus: 18, bodyStyle: 'pickup' },
  { modelId: 'byd_seal', brand: 'BYD', nameTh: 'BYD Seal Performance AWD', categoryTh: 'สปอร์ต EV 530 แรงม้า', colorHex: '#0ea5e9', topSpeed: 44, accelSec: '3.8 วิ', priceThb: 1499000, looksBonus: 20, bodyStyle: 'ev_sedan' },
  { modelId: 'tesla_model3', brand: 'Tesla', nameTh: 'Tesla Model 3 Performance', categoryTh: 'รถไฟฟ้าไฮเทค', colorHex: '#e2e8f0', topSpeed: 47, accelSec: '3.1 วิ', priceThb: 2149000, looksBonus: 24, bodyStyle: 'ev_sedan' },
  { modelId: 'civic_fl5', brand: 'Honda', nameTh: 'Honda Civic Type R FL5', categoryTh: 'แฮตช์แบ็กสายซิ่ง', colorHex: '#2563eb', topSpeed: 48, accelSec: '4.9 วิ', priceThb: 3990000, looksBonus: 26, bodyStyle: 'compact' },
  { modelId: 'ev_plaid', brand: 'Tesla', nameTh: 'Tesla Model S Plaid EV', categoryTh: 'EV 1,020 แรงม้า', colorHex: '#f8fafc', topSpeed: 54, accelSec: '2.1 วิ', priceThb: 4800000, looksBonus: 29, bodyStyle: 'ev_sedan' },
  { modelId: 'jdm_coupe', brand: 'Nissan', nameTh: 'Nissan GT-R R35 V-Spec', categoryTh: 'ซูเปอร์คาร์ JDM', colorHex: '#2563eb', topSpeed: 52, accelSec: '2.7 วิ', priceThb: 7900000, looksBonus: 34, bodyStyle: 'coupe' },
  { modelId: 'bmw_m4', brand: 'BMW', nameTh: 'BMW M4 Competition G82', categoryTh: 'สปอร์ตคูเป้เยอรมัน', colorHex: '#0ea5e9', topSpeed: 54, accelSec: '3.4 วิ', priceThb: 10900000, looksBonus: 36, bodyStyle: 'coupe' },
  { modelId: 'euro_gt', brand: 'BMW', nameTh: 'BMW M5 Competition Sedan', categoryTh: 'ซีดานหรูเยอรมัน', colorHex: '#1e293b', topSpeed: 50, accelSec: '3.3 วิ', priceThb: 11900000, looksBonus: 36, bodyStyle: 'sedan' },
  { modelId: 'porsche_gt3', brand: 'Porsche', nameTh: 'Porsche 911 GT3 RS', categoryTh: 'สปอร์ตเยอรมันสนามแข่ง', colorHex: '#facc15', topSpeed: 55, accelSec: '3.0 วิ', priceThb: 25900000, looksBonus: 46, bodyStyle: 'coupe' },
  { modelId: 'porsche_911_gt3', brand: 'Porsche', nameTh: 'Porsche 911 GT3 RS (992)', categoryTh: 'ซูเปอร์คาร์สนามถนน', colorHex: '#f59e0b', topSpeed: 64, accelSec: '2.8 วิ', priceThb: 25900000, looksBonus: 48, bodyStyle: 'supercar' },
  { modelId: 'ev_suv_flagship', brand: 'Mercedes-AMG', nameTh: 'Mercedes-Benz G63 AMG', categoryTh: 'SUV พรีเมียมสายโหด', colorHex: '#d4af37', topSpeed: 43, accelSec: '4.5 วิ', priceThb: 18800000, looksBonus: 42, bodyStyle: 'suv' },
  { modelId: 'italian_super', brand: 'Ferrari', nameTh: 'Ferrari F8 Tributo', categoryTh: 'ซูเปอร์คาร์อิตาลี V8', colorHex: '#dc2626', topSpeed: 58, accelSec: '2.4 วิ', priceThb: 26500000, looksBonus: 52, bodyStyle: 'supercar' },
  { modelId: 'lambo_revuelto', brand: 'Lamborghini', nameTh: 'Lamborghini Revuelto V12', categoryTh: 'ไฮเปอร์คาร์ปลั๊กอิน', colorHex: '#84cc16', topSpeed: 62, accelSec: '2.3 วิ', priceThb: 47000000, looksBonus: 65, bodyStyle: 'supercar' },
  { modelId: 'bugatti_chiron', brand: 'Bugatti', nameTh: 'Bugatti Chiron Super Sport', categoryTh: 'ไฮเปอร์คาร์ระดับโลก', colorHex: '#0284c7', topSpeed: 68, accelSec: '2.2 วิ', priceThb: 145000000, looksBonus: 85, bodyStyle: 'supercar' },
];

const MODEL_TEMPLATES: Array<{
  brand: string;
  model: string;
  cat: string;
  style: VehicleBodyStyle;
  basePrice: number;
  baseSpeed: number;
  accel: string;
}> = [
  { brand: 'Toyota', model: 'Yaris Ativ Nightshade', cat: 'อีโคคาร์ประหยัดน้ำมัน', style: 'compact', basePrice: 580000, baseSpeed: 31, accel: '10.1 วิ' },
  { brand: 'Honda', model: 'Civic Type R FL5', cat: 'แฮตช์แบ็กสายซิ่ง', style: 'compact', basePrice: 3990000, baseSpeed: 46, accel: '5.1 วิ' },
  { brand: 'Mazda', model: 'MX-5 Miata RF', cat: 'โรดสเตอร์เปิดประทุน', style: 'coupe', basePrice: 2950000, baseSpeed: 42, accel: '6.2 วิ' },
  { brand: 'Toyota', model: 'GR Supra RZ', cat: 'สปอร์ตคูเป้ JDM', style: 'coupe', basePrice: 5190000, baseSpeed: 49, accel: '3.9 วิ' },
  { brand: 'Isuzu', model: 'D-Max V-Cross 4x4', cat: 'กระบะยอดนิยมไทย', style: 'pickup', basePrice: 1180000, baseSpeed: 35, accel: '8.9 วิ' },
  { brand: 'MG', model: 'Cyberster Roadster EV', cat: 'สปอร์ตไฟฟ้าเปิดประทุน', style: 'ev_sedan', basePrice: 2499000, baseSpeed: 46, accel: '3.2 วิ' },
  { brand: 'Zeekr', model: '001 FR Hyper EV', cat: 'ชูตติ้งเบรก 1,265 แรงม้า', style: 'ev_sedan', basePrice: 4200000, baseSpeed: 55, accel: '2.0 วิ' },
  { brand: 'Xiaomi', model: 'SU7 Ultra EV', cat: 'ซีดาน EV สปอร์ตสุดล้ำ', style: 'ev_sedan', basePrice: 3890000, baseSpeed: 56, accel: '1.98 วิ' },
  { brand: 'Rivian', model: 'R1S Quad-Motor EV', cat: 'SUV ไฟฟ้า 4 มอเตอร์', style: 'ev_suv', basePrice: 4600000, baseSpeed: 44, accel: '3.0 วิ' },
  { brand: 'Porsche', model: 'Taycan Turbo GT', cat: 'สปอร์ต EV เยอรมัน', style: 'ev_sedan', basePrice: 13900000, baseSpeed: 56, accel: '2.2 วิ' },
  { brand: 'BMW', model: 'M4 CSL Coupe', cat: 'คูเป้สนามแข่ง', style: 'coupe', basePrice: 14500000, baseSpeed: 53, accel: '3.5 วิ' },
  { brand: 'Audi', model: 'RS e-tron GT Performance', cat: 'แกรนด์ทัวเรอร์ไฟฟ้า', style: 'ev_sedan', basePrice: 10900000, baseSpeed: 52, accel: '2.5 วิ' },
  { brand: 'Mercedes-AMG', model: 'GT 63 S E-Performance', cat: 'คูเป้ V8 ไฮบริด', style: 'coupe', basePrice: 16900000, baseSpeed: 54, accel: '2.8 วิ' },
  { brand: 'Ducati', model: 'Panigale V4 R', cat: 'ซูเปอร์ไบค์อิตาลี', style: 'bike', basePrice: 2690000, baseSpeed: 52, accel: '2.6 วิ' },
  { brand: 'Kawasaki', model: 'Ninja H2R Carbon', cat: 'ไฮเปอร์ไบค์ซูเปอร์ชาร์จ', style: 'bike', basePrice: 2450000, baseSpeed: 59, accel: '2.4 วิ' },
  { brand: 'Lexus', model: 'LX 600 VIP', cat: 'SUV หรูระดับผู้บริหาร', style: 'suv', basePrice: 15500000, baseSpeed: 40, accel: '6.8 วิ' },
  { brand: 'Range Rover', model: 'Autobiography LWB', cat: 'SUV ผู้ดีอังกฤษ', style: 'suv', basePrice: 16800000, baseSpeed: 41, accel: '5.4 วิ' },
  { brand: 'Aston Martin', model: 'Vantage V8', cat: 'สปอร์ตหรูอังกฤษ', style: 'coupe', basePrice: 17900000, baseSpeed: 54, accel: '3.4 วิ' },
  { brand: 'McLaren', model: '750S Spider', cat: 'ซูเปอร์คาร์น้ำหนักเบา', style: 'supercar', basePrice: 29500000, baseSpeed: 59, accel: '2.7 วิ' },
  { brand: 'Ferrari', model: 'SF90 XX Stradale', cat: 'ซูเปอร์คาร์สนามถนน', style: 'supercar', basePrice: 44500000, baseSpeed: 61, accel: '2.3 วิ' },
  { brand: 'Koenigsegg', model: 'Jesko Absolut', cat: 'เมกะคาร์สวีเดน', style: 'supercar', basePrice: 135000000, baseSpeed: 70, accel: '2.1 วิ' },
  { brand: 'Pagani', model: 'Utopia V12', cat: 'งานศิลป์เครื่อง V12', style: 'supercar', basePrice: 120000000, baseSpeed: 64, accel: '2.6 วิ' },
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
  if (lower.includes('wave') || lower.includes('pcx') || lower.includes('r1') || lower.includes('bike') || lower.includes('มอเตอร์')) {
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

export function isFactoryEvModel(modelId: string): boolean {
  const def = VEHICLE_CATALOG.find((v) => v.modelId === modelId);
  return def ? def.bodyStyle === 'ev_sedan' || def.bodyStyle === 'ev_suv' : false;
}

