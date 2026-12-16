import { PropertyTier } from '../types/game';

export interface RealEstateDef {
  propertyId: string;
  nameTh: string;
  districtTh: string;
  tier: PropertyTier;
  roomsCount: number;
  areaSqm: number;
  monthlyRentThb: number;
  buyPriceThb: number;
  sleepEnergyRestore: number;
  sleepHappinessBonus: number;
  highlightsTh: string;
}

export interface FurnitureDef {
  furnitureId: string;
  nameTh: string;
  roomTh: string;
  priceThb: number;
  happinessBonus: number;
  energyBonus: number;
}

export const REAL_ESTATE_CATALOG: readonly RealEstateDef[] = [
  {
    propertyId: 'prop_dorm_1',
    nameTh: 'หอพักพัดลมซอยสุขุมวิท',
    districtTh: 'ซอยตลาดเก่า',
    tier: 'dorm',
    roomsCount: 1,
    areaSqm: 22,
    monthlyRentThb: 3500,
    buyPriceThb: 480000,
    sleepEnergyRestore: 70,
    sleepHappinessBonus: 2,
    highlightsTh: 'ห้องเดี่ยวกะทัดรัด เตียงเดี่ยว + โต๊ะทำงาน',
  },
  {
    propertyId: 'prop_apt_1',
    nameTh: 'อพาร์ตเมนต์แอร์ลาดพร้าว-รัชดา',
    districtTh: 'สุขุมวิท–อโศก',
    tier: 'apartment',
    roomsCount: 2,
    areaSqm: 34,
    monthlyRentThb: 7500,
    buyPriceThb: 1250000,
    sleepEnergyRestore: 78,
    sleepHappinessBonus: 5,
    highlightsTh: 'แยกมุมรับแขก ระเบียงกว้าง ใกล้รถไฟฟ้า',
  },
  {
    propertyId: 'prop_condo_1',
    nameTh: 'คอนโดติดรถไฟฟ้า BTS อโศก (1 ห้องนอน)',
    districtTh: 'สุขุมวิท–อโศก',
    tier: 'condo',
    roomsCount: 3,
    areaSqm: 48,
    monthlyRentThb: 18500,
    buyPriceThb: 4200000,
    sleepEnergyRestore: 86,
    sleepHappinessBonus: 9,
    highlightsTh: 'ห้องนั่งเล่น + ห้องครัวบิลต์อิน + ห้องนอนกระจกวิวเมือง',
  },
  {
    propertyId: 'prop_condo_2',
    nameTh: 'คอนโดไฮไรส์สาทร–สีลม วิวตึกมหานคร',
    districtTh: 'สาทร–สีลม CBD',
    tier: 'condo',
    roomsCount: 4,
    areaSqm: 72,
    monthlyRentThb: 36000,
    buyPriceThb: 8900000,
    sleepEnergyRestore: 90,
    sleepHappinessBonus: 12,
    highlightsTh: '2 ห้องนอน โซฟาเลานจ์ ตู้เย็นไซด์บายไซด์',
  },
  {
    propertyId: 'prop_lux_1',
    nameTh: 'เพนต์เฮาส์หรูวิวแม่น้ำเจ้าพระยา',
    districtTh: 'สาทร–สีลม CBD',
    tier: 'luxury_condo',
    roomsCount: 5,
    areaSqm: 145,
    monthlyRentThb: 95000,
    buyPriceThb: 32000000,
    sleepEnergyRestore: 95,
    sleepHappinessBonus: 16,
    highlightsTh: 'ห้องนั่งเล่นเพดานสูง ตู้เสื้อผ้าแบรนด์เนม ครัวหินอ่อน',
  },
  {
    propertyId: 'prop_lux_2',
    nameTh: 'ดูเพล็กซ์เพนต์เฮาส์ทองหล่อ Private Lift',
    districtTh: 'ย่านนีออนราตรี',
    tier: 'luxury_condo',
    roomsCount: 6,
    areaSqm: 210,
    monthlyRentThb: 165000,
    buyPriceThb: 58000000,
    sleepEnergyRestore: 98,
    sleepHappinessBonus: 19,
    highlightsTh: 'ลิฟต์ส่วนตัว บาร์ไวน์ ห้องโฮมเธียเตอร์',
  },
  {
    propertyId: 'prop_villa_1',
    nameTh: 'พูลวิลล่าโมเดิร์นริมหาดไมอามี่เบย์',
    districtTh: 'หาดไมอามี่–พัทยา',
    tier: 'villa',
    roomsCount: 7,
    areaSqm: 380,
    monthlyRentThb: 240000,
    buyPriceThb: 88000000,
    sleepEnergyRestore: 100,
    sleepHappinessBonus: 24,
    highlightsTh: 'สระว่ายน้ำส่วนตัวในร่ม ห้องนั่งเล่นโอเพ่นแอร์ มาสเตอร์สวีท',
  },
  {
    propertyId: 'prop_townhome_suburb',
    nameTh: 'ทาวน์โฮม 2 ชั้น หมู่บ้านสุขุมวิทเหนือ',
    districtTh: 'สุขุมวิท–อโศก',
    tier: 'apartment',
    roomsCount: 4,
    areaSqm: 148,
    monthlyRentThb: 22000,
    buyPriceThb: 4950000,
    sleepEnergyRestore: 88,
    sleepHappinessBonus: 11,
    highlightsTh: 'บ้าน 2 ชั้นมีบันไดเดินขึ้นชั้นลอย ที่จอดรถส่วนตัว สวนหน้าบ้าน',
  },
  {
    propertyId: 'prop_house_suburb',
    nameTh: 'บ้านเดี่ยว 2 ชั้น แกรนด์บางกอกวิลเลจ',
    districtTh: 'วิลล่าหรูริมอ่าว',
    tier: 'villa',
    roomsCount: 6,
    areaSqm: 310,
    monthlyRentThb: 75000,
    buyPriceThb: 18500000,
    sleepEnergyRestore: 96,
    sleepHappinessBonus: 20,
    highlightsTh: 'บ้านเดี่ยว 2 ชั้นมีบันได+สระส่วนตัว สวนรอบบ้านครบ 4 ด้าน',
  },
  {
    propertyId: 'prop_mansion_1',
    nameTh: 'คฤหาสน์หรูเอกมัย–ทองหล่อ (6 ห้องกว้าง)',
    districtTh: 'วิลล่าหรูริมอ่าว',
    tier: 'mansion',
    roomsCount: 8,
    areaSqm: 650,
    monthlyRentThb: 420000,
    buyPriceThb: 165000000,
    sleepEnergyRestore: 100,
    sleepHappinessBonus: 28,
    highlightsTh: 'โถงรับแขกแกรนด์ สระว่ายน้ำในบ้าน Walk-in Closet & ครัวเชฟ',
  },
  {
    propertyId: 'prop_mansion_2',
    nameTh: 'เมกะรีสอร์ตแมนชั่นอ่าวไมอามี่ (Mega Estate)',
    districtTh: 'วิลล่าหรูริมอ่าว',
    tier: 'mansion',
    roomsCount: 10,
    areaSqm: 1200,
    monthlyRentThb: 850000,
    buyPriceThb: 350000000,
    sleepEnergyRestore: 100,
    sleepHappinessBonus: 35,
    highlightsTh: 'คฤหาสน์ระดับมหาเศรษฐี สระว่ายน้ำอินฟินิตี้ โชว์รูมรถ และห้องบันเทิงครบ',
  },
];

export const FURNITURE_CATALOG: readonly FurnitureDef[] = [
  { furnitureId: 'furn_sofa_lux', nameTh: 'โซฟาหนังอิตาลี L-Shape (Minotti)', roomTh: 'ห้องนั่งเล่น', priceThb: 65000, happinessBonus: 6, energyBonus: 4 },
  { furnitureId: 'furn_tv_oled', nameTh: 'ทีวี OLED 85 นิ้ว 8K + ชุดโฮมเธียเตอร์', roomTh: 'ห้องนั่งเล่น', priceThb: 89000, happinessBonus: 8, energyBonus: 3 },
  { furnitureId: 'furn_fridge_smart', nameTh: 'ตู้เย็น Smart Side-by-Side สแตนเลส', roomTh: 'ห้องครัว', priceThb: 54000, happinessBonus: 5, energyBonus: 5 },
  { furnitureId: 'furn_espresso', nameTh: 'เครื่องชงกาแฟ La Marzocco ประจำบ้าน', roomTh: 'ห้องครัว', priceThb: 145000, happinessBonus: 7, energyBonus: 10 },
  { furnitureId: 'furn_king_bed', nameTh: 'เตียง King Size โรงแรม 6 ดาว', roomTh: 'ห้องนอนมาสเตอร์', priceThb: 78000, happinessBonus: 6, energyBonus: 12 },
  { furnitureId: 'furn_gaming_pc', nameTh: 'โต๊ะคอมสตรีมเมอร์ RTX 5090 3 จอ', roomTh: 'ห้องทำงาน', priceThb: 168000, happinessBonus: 10, energyBonus: 0 },
  { furnitureId: 'furn_closet_glass', nameTh: 'ตู้กระจกโชว์นาฬิกาหรู & กระเป๋าแบรนด์เนม', roomTh: 'Walk-in Closet', priceThb: 120000, happinessBonus: 12, energyBonus: 0 },
  { furnitureId: 'furn_pool_bar', nameTh: 'บาร์ริมสระ & เก้าอี้เลานจ์ไมอามี่', roomTh: 'โซนสระว่ายน้ำ', priceThb: 195000, happinessBonus: 14, energyBonus: 6 },
];
