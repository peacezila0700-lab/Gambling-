import React, { useMemo, useState } from 'react';
import {
  DiffType,
  DrivetrainType,
  EvSoundProfile,
  ExhaustStyle,
  GameState,
  HoodStyle,
  LiveryStyle,
  SpoilerStyle,
  TireCompound,
  VehicleDynoTune,
} from '../types/game';
import { FOOD_CATALOG, FOOD_CATEGORIES, FoodCategoryId } from '../data/foods';
import {
  getVehicleStockBaseSpecs,
  isFactoryEvModel,
  isMotorcycleModel,
  isVehicleElectricPowertrain,
  VEHICLE_CATALOG,
  VehicleDef,
} from '../data/vehicles';
import { UNIVERSITY_COURSES } from '../data/careers';
import { getDegreeExamQuestions } from '../systems/careerSystem';
import { LIBRARY_STUDY_TOPICS } from '../data/pcAndShops';
import { areDynoTunesEqual, DEFAULT_DYNO_TUNE, ENGINE_SWAPS, normalizeDynoTune } from '../engine/vehiclePhysics';
import { CAR_PAINT_PALETTE } from '../systems/socialSystem';
import { EV_BATTERY_PACK_PRICE_THB, GarageFullSpecAction } from '../systems/lifeSimulation';
import {
  checkHoodStyleSupport,
  checkRoofScoopSupport,
  checkSpoilerStyleSupport,
} from '../engine/vehicleModelRegistry';
import { DynoApplyResult, DynoBenchPanel } from './DynoBenchPanel';
import { simulateDynoPull } from '../engine/dynoEngine';
import { worldAudio } from '../engine/worldAudio';

export type CityVenueKind =
  | 'tuning'
  | 'gas_station'
  | 'hospital'
  | 'university'
  | 'vehicles'
  | 'food'
  | 'cafe_menu'
  | 'convenience_724'
  | 'hotel_suite';

interface CityVenueModalProps {
  venue: CityVenueKind;
  state: GameState;
  onClose: () => void;
  onGarageAction: (action: GarageFullSpecAction) => DynoApplyResult | void;
  onRepaintVehicle: (colorHex: string, colorNameTh: string, priceThb: number) => void;
  onRefuelVehicle: () => void;
  onEatFood: (foodId: string) => void;
  onHospitalService: (kind: 'heal' | 'therapy') => void;
  onHotelCheckIn?: (tier: 'standard' | 'executive' | 'presidential', priceThb: number) => void;
  onEnrollDegree: (degreeId: string, nameTh: string, tuitionThb: number) => void;
  onAttendClass: () => void;
  onTakeExam: () => void;
  onStudyLibrary: (topicId: string) => void;
  onBuyOrSelectVehicle: (veh: VehicleDef) => void;
}

const RIM_OPTIONS = [
  { id: 'silver', labelTh: 'TE37 Silver', priceThb: 28000, swatch: '#cbd5e1' },
  { id: 'black', labelTh: 'BBS Matte Black', priceThb: 34000, swatch: '#1e293b' },
  { id: 'gold', labelTh: '24K Racing Gold', priceThb: 48000, swatch: '#eab308' },
  { id: 'bronze', labelTh: 'Volk Satin Bronze', priceThb: 42000, swatch: '#b45309' },
  { id: 'neon', labelTh: 'Cyber Cyan Forged', priceThb: 58000, swatch: '#06b6d4' },
];

const UNDERGLOW_OPTIONS: { hex: string | null; labelTh: string; priceThb: number }[] = [
  { hex: '#06b6d4', labelTh: 'Miami Cyan', priceThb: 22000 },
  { hex: '#ec4899', labelTh: 'Neon Magenta', priceThb: 22000 },
  { hex: '#22c55e', labelTh: 'Tokyo Acid Green', priceThb: 22000 },
  { hex: '#facc15', labelTh: 'Gold Pulse', priceThb: 24000 },
  { hex: '#a855f7', labelTh: 'Ultraviolet', priceThb: 24000 },
  { hex: null, labelTh: 'ปิดไฟใต้ท้อง', priceThb: 3000 },
];

const WRAP_OPTIONS: { wrapStyle: 'oem' | 'carbon' | 'matte' | 'chrome' | 'pearl'; labelTh: string; descTh: string; priceThb: number }[] = [
  { wrapStyle: 'oem', labelTh: 'สีเงาโรงงาน OEM', descTh: 'เคลือบแก้วใสเงาเดิม', priceThb: 12000 },
  { wrapStyle: 'pearl', labelTh: 'Pearl Metallic', descTh: 'สีมุกเหลือบแสงแดดหรูหรา', priceThb: 45000 },
  { wrapStyle: 'matte', labelTh: 'Stealth Satin Matte', descTh: 'ฟิล์มด้านพรีเมียมสายดุ', priceThb: 52000 },
  { wrapStyle: 'carbon', labelTh: 'Dry Carbon Fiber', descTh: 'ลายคาร์บอนเคฟลาร์เต็มคัน', priceThb: 85000 },
  { wrapStyle: 'chrome', labelTh: 'Liquid Mirror Chrome', descTh: 'โครเมียมสะท้อนแสงระดับเจ้าสัว', priceThb: 120000 },
];

const SPOILER_STYLES: Array<{ style: SpoilerStyle; labelTh: string; priceThb: number }> = [
  { style: 'none', labelTh: 'ถอดหางหลัง', priceThb: 3000 },
  { style: 'ducktail', labelTh: 'Ducktail Carbon Lip', priceThb: 28000 },
  { style: 'gt_carbon', labelTh: 'GT Carbon Wing', priceThb: 48000 },
  { style: 'swan_neck', labelTh: 'Swan-Neck Time Attack', priceThb: 78000 },
  { style: 'chassis_mount', labelTh: 'Chassis-Mount Big Wing', priceThb: 92000 },
];

const HOOD_STYLES: Array<{ style: HoodStyle; labelTh: string; priceThb: number }> = [
  { style: 'stock', labelTh: 'ฝาเดิมโรงงาน', priceThb: 4000 },
  { style: 'carbon', labelTh: 'ฝาคาร์บอนแท้', priceThb: 42000 },
  { style: 'vented', labelTh: 'ฝาเจาะครีบระบายร้อน', priceThb: 54000 },
  { style: 'twin_scoop', labelTh: 'Twin-Scoop Supercharger', priceThb: 88000 },
];

const EXHAUST_STYLES: Array<{ style: ExhaustStyle; labelTh: string; priceThb: number }> = [
  { style: 'stock', labelTh: 'ท่อเดิมเงียบ', priceThb: 4000 },
  { style: 'dual_titanium', labelTh: 'คู่ไทเทเนียมปลายรุ้ง', priceThb: 36000 },
  { style: 'quad_carbon', labelTh: 'ท่อออก 4 คาร์บอนสนามแข่ง', priceThb: 58000 },
  { style: 'side_exit', labelTh: 'ท่อออกข้าง GT3', priceThb: 72000 },
];

const LIVERY_STYLES: Array<{ style: LiveryStyle; labelTh: string; priceThb: number }> = [
  { style: 'none', labelTh: 'คลีนเรียบหรู', priceThb: 3000 },
  { style: 'racing_stripes', labelTh: 'แถบคู่ GT Racing', priceThb: 24000 },
  { style: 'drift_neon', labelTh: 'Cyber BKK Drift Neon', priceThb: 46000 },
  { style: 'carbon_split', labelTh: 'Two-Tone Carbon Split', priceThb: 55000 },
  { style: 'gold_pinstripe', labelTh: 'Gold Trim เจ้าสัว', priceThb: 75000 },
];

const TIRE_OPTIONS: Array<{ id: TireCompound; labelTh: string; descTh: string; priceThb: number }> = [
  { id: 'street', labelTh: 'Street Touring', descTh: 'นุ่มเงียบขับสบาย', priceThb: 14000 },
  { id: 'sport', labelTh: 'Michelin Pilot Sport', descTh: 'เกาะถนนแห้ง/เปียกดีขึ้น', priceThb: 32000 },
  { id: 'semi_slick', labelTh: 'Semi-Slick AD09', descTh: 'หนึบระดับลงสนามแข่ง', priceThb: 58000 },
  { id: 'rain', labelTh: 'Wet Rain Extreme', descTh: 'รีดน้ำตอนฝนตกไม่ลื่นไถล', priceThb: 42000 },
  { id: 'drift', labelTh: 'Drift Hard Compound', descTh: 'สไลด์ท้ายกวาดดริฟต์ง่ายมาก', priceThb: 36000 },
];

const DIFF_OPTIONS: Array<{ id: DiffType; labelTh: string; priceThb: number }> = [
  { id: 'open', labelTh: 'Open Diff เดิม', priceThb: 8000 },
  { id: 'lsd', labelTh: '2-Way Race LSD', priceThb: 46000 },
  { id: 'drift_welded', labelTh: 'Welded Drift Lock', priceThb: 38000 },
];

const DRIVETRAIN_OPTIONS: Array<{ id: DrivetrainType; labelTh: string; descTh: string; priceThb: number }> = [
  { id: 'rwd', labelTh: 'RWD ขับหลัง', descTh: 'สายดริฟต์ & เบิร์นยางท้ายสะบัด', priceThb: 48000 },
  { id: 'fwd', labelTh: 'FWD ขับหน้า', descTh: 'คุมรถง่าย ทางตรงแม่น', priceThb: 42000 },
  { id: 'awd', labelTh: 'AWD ขับ 4 ล้อ', descTh: 'ออกตัวแรงสุดในทุกสภาพถนน', priceThb: 95000 },
];

const CALIPER_COLORS = [
  { hex: '#ef4444', labelTh: 'Brembo Red', priceThb: 14000 },
  { hex: '#facc15', labelTh: 'Porsche Yellow', priceThb: 16000 },
  { hex: '#06b6d4', labelTh: 'Cyan Electric', priceThb: 16000 },
  { hex: '#22c55e', labelTh: 'Acid Lime', priceThb: 16000 },
  { hex: '#f97316', labelTh: 'McLaren Orange', priceThb: 18000 },
];

const HEADLIGHT_COLORS = [
  { hex: '#fff7d6', labelTh: 'OEM Warm White', priceThb: 6000 },
  { hex: '#e0f2fe', labelTh: 'Ice Xenon 8000K', priceThb: 15000 },
  { hex: '#fde047', labelTh: 'GT3 Racing Yellow', priceThb: 18000 },
  { hex: '#38bdf8', labelTh: 'Laser Blue LED', priceThb: 22000 },
];

const FLAME_COLORS: Array<{ id: 'orange' | 'blue' | 'purple'; labelTh: string; swatch: string; priceThb: number }> = [
  { id: 'orange', labelTh: 'ส้มเรซซิ่ง (Rally)', swatch: '#f97316', priceThb: 8000 },
  { id: 'blue', labelTh: 'ฟ้าไทเทเนียม (JDM)', swatch: '#38bdf8', priceThb: 24000 },
  { id: 'purple', labelTh: 'ม่วงซิ่ง (Hyper)', swatch: '#c084fc', priceThb: 28000 },
];

export const CityVenueModal: React.FC<CityVenueModalProps> = ({
  venue,
  state,
  onClose,
  onGarageAction,
  onRepaintVehicle,
  onRefuelVehicle,
  onEatFood,
  onHospitalService,
  onHotelCheckIn,
  onEnrollDegree,
  onAttendClass,
  onTakeExam,
  onStudyLibrary,
  onBuyOrSelectVehicle,
}) => {
  const [vehFilter, setVehFilter] = useState<'all' | 'ev' | 'supercar' | 'jdm' | 'suv' | 'bike'>('all');
  const [foodCat, setFoodCat] = useState<FoodCategoryId>('street');
  const [garageTab, setGarageTab] = useState<'power' | 'dyno' | 'chassis' | 'aero' | 'paint'>('power');
  const [uniTab, setUniTab] = useState<'courses' | 'library'>('courses');
  const [plateInput, setPlateInput] = useState<string>('BKK 9999');
  const [examOpen, setExamOpen] = useState<boolean>(false);
  const [examAnswers, setExamAnswers] = useState<Record<number, number>>({});
  const [examFeedback, setExamFeedback] = useState<string | null>(null);

  const activeVeh = useMemo(
    () => state.vehicles.find((v) => v.instanceId === state.activeVehicleInstanceId) ?? state.vehicles[0],
    [state.vehicles, state.activeVehicleInstanceId]
  );
  const [customPaintHex, setCustomPaintHex] = useState<string>(activeVeh?.colorHex ?? '#3b82f6');
  const [dynoDraftsByVehId, setDynoDraftsByVehId] = useState<Record<string, VehicleDynoTune>>({});

  const ownedModelIds = useMemo(() => new Set(state.vehicles.map((v) => v.modelId)), [state.vehicles]);
  const filteredVehicles = useMemo(() => {
    if (vehFilter === 'all') return VEHICLE_CATALOG;
    if (vehFilter === 'ev') return VEHICLE_CATALOG.filter((v) => v.bodyStyle === 'ev_sedan' || v.bodyStyle === 'ev_suv');
    if (vehFilter === 'supercar') return VEHICLE_CATALOG.filter((v) => v.bodyStyle === 'supercar');
    if (vehFilter === 'jdm') return VEHICLE_CATALOG.filter((v) => v.bodyStyle === 'coupe' || v.bodyStyle === 'compact' || v.bodyStyle === 'sedan');
    if (vehFilter === 'suv') return VEHICLE_CATALOG.filter((v) => v.bodyStyle === 'suv' || v.bodyStyle === 'pickup' || v.bodyStyle === 'ev_suv');
    return VEHICLE_CATALOG.filter((v) => v.bodyStyle === 'bike');
  }, [vehFilter]);

  const filteredFoods = useMemo(() => FOOD_CATALOG.filter((f) => f.categoryId === foodCat), [foodCat]);

  const titleMeta: Record<CityVenueKind, { title: string; subtitle: string; badge: string }> = {
    tuning: {
      title: '🔧 อู่แต่งซิ่ง Pay & Spray Full Spec',
      subtitle: 'อัปเกรดเครื่อง Stage 4 · โหลดเตี้ย Stance · Widebody · คาร์บอน · ล้างดาวตำรวจ',
      badge: 'GARAGE 3D',
    },
    gas_station: {
      title: '⛽ ปั๊มน้ำมัน & มินิมาร์ท 24 ชม.',
      subtitle: 'เติมเบนซิน 95 เต็มถัง + ซื้อน้ำดื่มคลายกระหายก่อนซิ่งต่อ',
      badge: 'FUEL & DRINKS',
    },
    hospital: {
      title: '🏥 โรงพยาบาลกรุงเทพ–ไมอามี',
      subtitle: 'รักษาอาการบาดเจ็บ ฟื้นฟู HP 100% และบำบัดความเครียดสะสม',
      badge: 'MEDICAL CENTER',
    },
    university: {
      title: '🎓 มหาวิทยาลัยนานาชาติสยาม',
      subtitle: 'ลงทะเบียนปริญญา เข้าเลกเชอร์ ทำเกรด GPA และสอบรับปริญญาจริง',
      badge: 'CAMPUS',
    },
    vehicles: {
      title: '🏎️ Siam Supercar & JDM Showroom',
      subtitle: 'โชว์รูมรถจริง 100 รุ่น เลือกชมและรับรถหน้าโชว์รูมได้ทันที',
      badge: 'SHOWROOM',
    },
    food: {
      title: '🍜 ตลาดโต้รุ่งสตรีทฟู้ด & น้ำดื่ม 24 ชม.',
      subtitle: 'เติมพลัง ความอิ่ม และความชุ่มชื้นสดใหม่หน้าร้าน',
      badge: 'STREET MARKET',
    },
    cafe_menu: {
      title: '☕ Roast Neon Specialty Café',
      subtitle: 'กาแฟสเปเชียลตี้ มัทฉะอูจิ และเมนูคลีนเฮลท์ตี้ในร้านคาเฟ่ 3D',
      badge: 'CAFÉ 3D',
    },
    convenience_724: {
      title: '🏪 7-24 Siam Convenience Store',
      subtitle: 'ของกินอุ่นร้อนและเครื่องดื่มราคาประหยัดเปิด 24 ชั่วโมง',
      badge: '7-24 STORE',
    },
    hotel_suite: {
      title: '🏨 Grand Siam 5-Star Hotel',
      subtitle: 'เลือกแพ็กเกจห้องพักหรู 5 ดาวเพื่อฟื้นฟูพลังชีวิต ความสุข และชื่อเสียง',
      badge: '5-STAR HOTEL',
    },
  };

  const header = titleMeta[venue];

  return (
    <div
      data-testid="city-venue-modal"
      className="fixed inset-0 z-50 bg-black/84 flex items-center justify-center p-3 sm:p-6 select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        className={`w-full ${
          venue === 'tuning' ? 'max-w-6xl' : 'max-w-4xl'
        } max-h-[92vh] bg-[#0a101d] border border-cyan-400/35 rounded-3xl shadow-2xl flex flex-col overflow-hidden`}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 bg-gradient-to-r from-slate-900 via-[#0e172a] to-slate-900 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 text-[10px] font-black tracking-wider">
                {header.badge}
              </span>
              <span className="text-[11px] font-mono-num text-emerald-400 font-bold">
                เงินสด ฿{state.cashThb.toLocaleString('th-TH')}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-white mt-1 truncate">{header.title}</h2>
            <p className="text-[11px] text-white/60 truncate">{header.subtitle}</p>
          </div>
          <button
            type="button"
            data-testid="venue-btn-close"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl bg-rose-500/20 border border-rose-400/45 text-rose-200 font-extrabold text-xs hover:bg-rose-500/35 active:scale-95 shrink-0 cursor-pointer"
          >
            ✕ ออกจากร้าน
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* 1. MEGA GARAGE FULL SPEC (4 TABS + EV BATTERY CONVERSION RULE) */}
          {venue === 'tuning' && activeVeh && (() => {
            const isBike = isMotorcycleModel(activeVeh.modelId, activeVeh.nameTh);
            const activeBodyStyle = VEHICLE_CATALOG.find((v) => v.modelId === activeVeh.modelId)?.bodyStyle ?? (isBike ? 'bike' : 'sedan');
            const roofScoopCheck = checkRoofScoopSupport(activeBodyStyle);
            const hasEvBattery = !isBike && Boolean(activeVeh.hasEvBatteryPack || isFactoryEvModel(activeVeh.modelId));
            const isEvVehicle = isVehicleElectricPowertrain(
              activeVeh.modelId,
              activeVeh.upgrades.engineSwap,
              activeVeh.nameTh
            );
            const stockSpecs = getVehicleStockBaseSpecs(activeVeh.modelId, activeVeh.topSpeed);
            const activeDynoDraft =
              dynoDraftsByVehId[activeVeh.instanceId] ??
              normalizeDynoTune(activeVeh.upgrades.dynoTune);
            const hasUnsavedDynoDraft = !areDynoTunesEqual(
              activeVeh.upgrades.dynoTune ?? DEFAULT_DYNO_TUNE,
              activeDynoDraft
            );
            const baseTuneSpec = {
              engineStage: activeVeh.upgrades.engine,
              turboStage: activeVeh.upgrades.turbo,
              ecuStage: activeVeh.upgrades.ecu ?? 0,
              coolingStage: activeVeh.upgrades.cooling ?? 0,
              clutchStage: activeVeh.upgrades.clutch ?? 0,
              drivetrain: activeVeh.upgrades.drivetrain ?? (isEvVehicle ? ('awd' as const) : ('rwd' as const)),
              brakesStage: activeVeh.upgrades.brakes ?? 0,
              weightStage: activeVeh.upgrades.weight ?? 0,
              suspensionStage: activeVeh.upgrades.suspension ?? 0,
              diffType: activeVeh.upgrades.diffType ?? 'open',
              tireCompound: activeVeh.upgrades.tireCompound ?? 'street',
              engineSwap: activeVeh.upgrades.engineSwap ?? 'stock',
              isEv: isEvVehicle,
              isBike,
              forgedInternals: activeVeh.upgrades.forgedInternals,
              camStage: activeVeh.upgrades.camStage,
              exhaustTune: activeVeh.upgrades.exhaustTune,
              titaniumExhaust: activeVeh.upgrades.titaniumExhaust,
              carbonDriveshaft: activeVeh.upgrades.carbonDriveshaft,
              bigIntercooler: activeVeh.upgrades.bigIntercooler,
              sequentialGearbox: activeVeh.upgrades.sequentialGearbox,
              carbonAeroKit: activeVeh.upgrades.carbonAeroKit,
              fuelSystemStage: activeVeh.upgrades.fuelSystemStage,
              evSolidStateBattery: activeVeh.upgrades.evSolidStateBattery,
              evCarbonRotor: activeVeh.upgrades.evCarbonRotor,
              evTwoSpeedGearbox: activeVeh.upgrades.evTwoSpeedGearbox,
              evTorqueVectoring: activeVeh.upgrades.evTorqueVectoring,
              evActiveThermalLoop: activeVeh.upgrades.evActiveThermalLoop,
              hasSpoiler: Boolean(
                activeVeh.upgrades.spoiler ||
                  (activeVeh.upgrades.spoilerStyle && activeVeh.upgrades.spoilerStyle !== 'none')
              ),
              hasWidebodyAero: Boolean(
                activeVeh.upgrades.widebody ||
                  activeVeh.upgrades.frontSplitter ||
                  activeVeh.upgrades.rearDiffuser
              ),
              baseHorsepower: stockSpecs.baseHorsepower,
              baseMassKg: stockSpecs.baseWeightKg,
              dynoTune: activeVeh.upgrades.dynoTune,
            };
            const curDyn = simulateDynoPull(stockSpecs.baseTopSpeedMs, baseTuneSpec);
            return (
              <div className="space-y-4">
                {/* Active Vehicle Status Banner */}
                <div className="rounded-2xl bg-white/5 border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-white">{activeVeh.nameTh}</span>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${isBike ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35' : isEvVehicle ? 'bg-cyan-500/25 text-cyan-300 border border-cyan-400/40' : hasEvBattery ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/35' : 'bg-amber-500/20 text-amber-200 border border-amber-400/30'}`}>
                        {isBike ? '🏍️ รถมอเตอร์ไซค์ 2 ล้อ' : isEvVehicle ? '⚡ มอเตอร์ไฟฟ้า EV' : hasEvBattery ? '⛽ เครื่องน้ำมัน (มีแบต EV พร้อม)' : '⛽ รถน้ำมัน (ICE)'}
                      </span>
                    </div>
                    <div
                      data-testid="garage-banner-spec"
                      className="text-[11px] text-white/65 font-mono-num mt-0.5"
                    >
                      Top Speed {curDyn.topSpeedKmh} KM/H · {curDyn.peakWhp} WHP ·{' '}
                      {isEvVehicle
                        ? `มอเตอร์ St.${activeVeh.upgrades.engine}/4 · อินเวอร์เตอร์ St.${activeVeh.upgrades.turbo}/4 · BMS St.${activeVeh.upgrades.ecu ?? 0}/3`
                        : `เครื่อง St.${activeVeh.upgrades.engine}/4 · ${isBike ? 'หัวฉีด/แคม' : 'Turbo'} St.${activeVeh.upgrades.turbo}/4 · ECU St.${activeVeh.upgrades.ecu ?? 0}/3`}{' '}
                      · ทะเบียน {activeVeh.upgrades.licensePlateText ?? 'BKK 9999'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      data-testid="garage-btn-rev-preview"
                      onClick={() => {
                        worldAudio.playRevPreview({
                          isEv: isEvVehicle,
                          engineSwap: activeVeh.upgrades.engineSwap ?? 'stock',
                          modelId: activeVeh.modelId,
                          bodyStyle: activeBodyStyle,
                          redlineRpm: curDyn.effectiveRedlineRpm,
                          camStage: activeVeh.upgrades.camStage ?? 0,
                          exhaustTune: activeVeh.upgrades.exhaustTune ?? 'street',
                          evSoundProfile: activeVeh.upgrades.evSoundProfile ?? 'taycan_sport',
                        });
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/45 text-amber-200 font-extrabold text-xs active:scale-95 cursor-pointer"
                    >
                      {isEvVehicle ? '🔊 ทดลองฟังเสียงมอเตอร์' : '🔊 ทดลองเบิ้ลเครื่อง'}
                    </button>
                    <span className={`px-2.5 py-1 rounded-xl text-xs font-mono-num font-bold ${activeVeh.health < 50 ? 'bg-rose-500/25 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
                      HP {Math.round(activeVeh.health)}%
                    </span>
                    <button
                      type="button"
                      data-testid="garage-btn-repair"
                      onClick={() => onGarageAction({ kind: 'repair' })}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-extrabold text-xs active:scale-95 cursor-pointer"
                    >
                      🛠️ ซ่อมเต็ม 100% + ล้างดาว
                    </button>
                  </div>
                </div>

                {/* One-Click Pro Drift Tail-Whip & TCS Quick Bar (Cars Only) */}
                {!isBike && (
                  <div className="rounded-2xl bg-gradient-to-r from-fuchsia-950/55 via-slate-900/90 to-cyan-950/50 border border-fuchsia-400/35 p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-white flex items-center gap-1.5 flex-wrap">
                        <span>🔥 แพ็กเกจ PRO DRIFT รถสะบัดท้ายครบชุด</span>
                        <span className="px-1.5 py-0.5 rounded bg-fuchsia-500/30 text-fuchsia-200 text-[9px] font-black">
                          RWD + Welded Diff + 65° Angle + TCS OFF + Widebody + Anti-Lag
                        </span>
                      </div>
                      <div className="text-[10px] text-white/70 mt-0.5">
                        ติดตั้งครบชุดในคลิกเดียว (จะปรับขับเคลื่อนเป็น RWD + ยาง Drift + หางหลัง Big Wing + แคมเบอร์ -6°)
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="garage-btn-pro-drift"
                      onClick={() => onGarageAction({ kind: 'pro_drift_pkg' })}
                      className="px-3.5 py-2 rounded-xl bg-fuchsia-500 hover:bg-fuchsia-400 text-white font-extrabold text-xs shrink-0 cursor-pointer active:scale-95 shadow-lg shadow-fuchsia-900/40"
                    >
                      🏆 จัดชุด Pro Drift (฿45,000)
                    </button>
                  </div>
                )}

                {/* 5 Mega Garage Category Tabs (with Wide Chassis Dyno Bench!) */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {(
                    [
                      ['power', '⚡ เครื่อง & แบต EV'],
                      ['dyno', hasUnsavedDynoDraft ? '📊 ขึ้น Dyno & จูน ECU •' : '📊 ขึ้น Dyno & จูน ECU'],
                      ['chassis', '🛞 ช่วงล่าง & เบรค'],
                      ['aero', '🏎️ บอดี้ & ท่อ & ไฟ'],
                      ['paint', '🎨 สี & ลายรถ & ป้าย'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      data-testid={`garage-tab-${id}`}
                      onClick={() => setGarageTab(id)}
                      className={`py-2 px-2.5 rounded-xl text-xs font-extrabold cursor-pointer transition whitespace-nowrap ${
                        garageTab === id
                          ? 'bg-cyan-400 text-[#090d16]'
                          : id === 'dyno' && hasUnsavedDynoDraft
                          ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50 hover:bg-amber-500/30'
                          : 'bg-white/5 text-white/75 border border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* TAB 1B: WIDE CHASSIS DYNO BENCH */}
                {garageTab === 'dyno' && (
                  <DynoBenchPanel
                    vehicle={activeVeh}
                    draftTune={activeDynoDraft}
                    onChangeDraftTune={(next) =>
                      setDynoDraftsByVehId((prev) => ({
                        ...prev,
                        [activeVeh.instanceId]: next,
                      }))
                    }
                    onApplyDynoTune={(tune) => {
                      const res = onGarageAction({ kind: 'dyno_tune', tune });
                      if (!res || res.success) {
                        setDynoDraftsByVehId((prev) => ({
                          ...prev,
                          [activeVeh.instanceId]: normalizeDynoTune(tune),
                        }));
                      }
                      return res;
                    }}
                    onReplaceTires={() => onGarageAction({ kind: 'replace_tires' })}
                  />
                )}

                {/* TAB 1: POWER, ENGINE SWAPS & EV BATTERY PACK */}
                {garageTab === 'power' && (
                  <div className="space-y-3.5">
                    {/* EV Battery Pack Conversion Prerequisite Card (4-Wheel Cars Only) */}
                    {!isBike && (
                      <div
                        data-testid="garage-ev-battery-card"
                        className={`rounded-2xl p-3.5 border flex flex-wrap items-center justify-between gap-3 ${
                          hasEvBattery
                            ? 'bg-cyan-950/35 border-cyan-400/45'
                            : 'bg-amber-950/35 border-amber-400/45'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white">
                            🔋 ชุดแปลงแบตเตอรี่ EV Solid-State 120kWh (ปลดล็อกวางมอเตอร์ไฟฟ้า)
                          </div>
                          <div className="text-[10px] text-white/75 mt-0.5">
                            {hasEvBattery
                              ? '✅ รถคันนี้มีชุดแบตเตอรี่ EV แล้ว สามารถวางมอเตอร์ Plaid EV Tri-Motor ได้ทันที!'
                              : '⚠️ กฎสมจริง: รถน้ำมันต้องติดตั้งชุดแบตเตอรี่ EV ก่อนจึงจะวางมอเตอร์ Plaid EV Tri-Motor ได้'}
                          </div>
                        </div>
                        <button
                          type="button"
                          data-testid="garage-btn-ev-battery"
                          disabled={hasEvBattery}
                          onClick={() => onGarageAction({ kind: 'install_ev_battery' })}
                          className="px-3.5 py-2 rounded-xl bg-cyan-400 text-[#090d16] disabled:bg-emerald-500/20 disabled:text-emerald-300 font-extrabold text-xs shrink-0 cursor-pointer active:scale-95"
                        >
                          {hasEvBattery ? 'ติดตั้งแล้ว ✓' : `ติดตั้ง ฿${EV_BATTERY_PACK_PRICE_THB.toLocaleString('th-TH')}`}
                        </button>
                      </div>
                    )}

                    {/* Stage Upgrades */}
                    {(() => {
                      const nextEngDyn = simulateDynoPull(stockSpecs.baseTopSpeedMs, { ...baseTuneSpec, engineStage: Math.min(4, activeVeh.upgrades.engine + 1) });
                      const nextTurboDyn = simulateDynoPull(stockSpecs.baseTopSpeedMs, { ...baseTuneSpec, turboStage: Math.min(4, activeVeh.upgrades.turbo + 1) });
                      const nextEcuDyn = simulateDynoPull(stockSpecs.baseTopSpeedMs, { ...baseTuneSpec, ecuStage: Math.min(3, (activeVeh.upgrades.ecu ?? 0) + 1) });
                      const fmtDelta = (n: number, p: number) =>
                        p > n ? `+${p - n}` : p < n ? `${p - n}` : '+0';
                      return (
                        <>
                          <div
                            data-testid="garage-power-summary"
                            className="rounded-xl bg-cyan-950/35 border border-cyan-500/25 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num"
                          >
                            <span className="text-cyan-200 font-bold">
                              สเปกปัจจุบัน: {curDyn.peakWhp} WHP · {curDyn.peakTorqueNm} Nm · Vmax {curDyn.topSpeedKmh} KM/H
                            </span>
                            <span className="text-emerald-300">
                              0–100: {curDyn.zeroTo100Sec.toFixed(2)} วิ · 1/4 Mile: {curDyn.quarterMileSec.toFixed(2)} วิ
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <button
                              type="button"
                              data-testid="garage-btn-engine"
                              disabled={activeVeh.upgrades.engine >= 4}
                              onClick={() => onGarageAction({ kind: 'engine' })}
                              className="p-3 rounded-2xl bg-slate-900/90 border border-white/12 text-left hover:border-cyan-400/50 disabled:opacity-45 cursor-pointer"
                            >
                              <div className="text-xs font-extrabold text-white">
                                {isEvVehicle
                                  ? `⚡ มอเตอร์ Dual/Tri St.${Math.min(4, activeVeh.upgrades.engine + 1)}`
                                  : `⚙️ เครื่อง St.${Math.min(4, activeVeh.upgrades.engine + 1)}`}
                              </div>
                              <div className="text-[10px] text-white/60">ปัจจุบัน {activeVeh.upgrades.engine}/4</div>
                              {activeVeh.upgrades.engine < 4 && (
                                <div className="text-[9.5px] font-mono-num text-emerald-300 mt-1">
                                  {fmtDelta(curDyn.peakWhp, nextEngDyn.peakWhp)} HP · {fmtDelta(curDyn.topSpeedKmh, nextEngDyn.topSpeedKmh)} KM/H
                                </div>
                              )}
                              <div className="text-xs font-mono-num font-bold text-amber-300 mt-1">
                                {activeVeh.upgrades.engine >= 4 ? 'MAX' : `฿${((activeVeh.upgrades.engine + 1) * 42000).toLocaleString('th-TH')}`}
                              </div>
                            </button>
                            <button
                              type="button"
                              data-testid="garage-btn-turbo"
                              disabled={activeVeh.upgrades.turbo >= 4}
                              onClick={() => onGarageAction({ kind: 'turbo' })}
                              className="p-3 rounded-2xl bg-slate-900/90 border border-white/12 text-left hover:border-cyan-400/50 disabled:opacity-45 cursor-pointer"
                            >
                              <div className="text-xs font-extrabold text-white">
                                {isEvVehicle
                                  ? `🔋 อินเวอร์เตอร์ SiC St.${Math.min(4, activeVeh.upgrades.turbo + 1)}`
                                  : `💨 Turbo St.${Math.min(4, activeVeh.upgrades.turbo + 1)}`}
                              </div>
                              <div className="text-[10px] text-white/60">ปัจจุบัน {activeVeh.upgrades.turbo}/4</div>
                              {activeVeh.upgrades.turbo < 4 && (
                                <div className="text-[9.5px] font-mono-num text-emerald-300 mt-1">
                                  {fmtDelta(curDyn.peakWhp, nextTurboDyn.peakWhp)} HP · {fmtDelta(curDyn.topSpeedKmh, nextTurboDyn.topSpeedKmh)} KM/H
                                </div>
                              )}
                              <div className="text-xs font-mono-num font-bold text-amber-300 mt-1">
                                {activeVeh.upgrades.turbo >= 4 ? 'MAX' : `฿${((activeVeh.upgrades.turbo + 1) * 48000).toLocaleString('th-TH')}`}
                              </div>
                            </button>
                            <button
                              type="button"
                              data-testid="garage-btn-ecu"
                              disabled={(activeVeh.upgrades.ecu ?? 0) >= 3}
                              onClick={() => onGarageAction({ kind: 'ecu' })}
                              className="p-3 rounded-2xl bg-slate-900/90 border border-white/12 text-left hover:border-cyan-400/50 disabled:opacity-45 cursor-pointer"
                            >
                              <div className="text-xs font-extrabold text-white">
                                {isEvVehicle
                                  ? `💻 จูน BMS & แรงบิด St.${Math.min(3, (activeVeh.upgrades.ecu ?? 0) + 1)}`
                                  : `💻 รีแมพ ECU St.${Math.min(3, (activeVeh.upgrades.ecu ?? 0) + 1)}`}
                              </div>
                              <div className="text-[10px] text-white/60">ปัจจุบัน {activeVeh.upgrades.ecu ?? 0}/3</div>
                              {(activeVeh.upgrades.ecu ?? 0) < 3 && (
                                <div className="text-[9.5px] font-mono-num text-emerald-300 mt-1">
                                  {fmtDelta(curDyn.peakWhp, nextEcuDyn.peakWhp)} HP · {fmtDelta(curDyn.topSpeedKmh, nextEcuDyn.topSpeedKmh)} KM/H
                                </div>
                              )}
                              <div className="text-xs font-mono-num font-bold text-amber-300 mt-1">
                                {(activeVeh.upgrades.ecu ?? 0) >= 3 ? 'MAX' : `฿${(((activeVeh.upgrades.ecu ?? 0) + 1) * 36000).toLocaleString('th-TH')}`}
                              </div>
                            </button>
                            {isEvVehicle ? (
                              <button
                                type="button"
                                data-testid="garage-btn-nos"
                                onClick={() => setGarageTab('dyno')}
                                className="p-3 rounded-2xl bg-cyan-950/50 border border-cyan-400/35 text-left hover:border-cyan-300 cursor-pointer"
                              >
                                <div className="text-xs font-extrabold text-cyan-200">⚡ EV Overboost & Regen</div>
                                <div className="text-[10px] text-white/65">รถ EV ไม่ติดถัง NOS — จูนอินเวอร์เตอร์ใน Dyno</div>
                                <div className="text-xs font-mono-num font-bold text-cyan-300 mt-1.5">เปิดแท็บ Dyno →</div>
                              </button>
                            ) : isBike ? (
                              <div className="p-3 rounded-2xl bg-slate-900/60 border border-white/10 text-left opacity-75">
                                <div className="text-xs font-extrabold text-emerald-300">🏍️ จูนกล่องสองล้อ</div>
                                <div className="text-[10px] text-white/60">รถมอเตอร์ไซค์ไม่ติดถังไนตรัส NOS — ใช้เกียร์ 6 สปีดและรอบ 12,000 RPM</div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                data-testid="garage-btn-nos"
                                onClick={() => onGarageAction({ kind: activeVeh.upgrades.nos ? 'nos_refill' : 'nos' })}
                                className="p-3 rounded-2xl bg-slate-900/90 border border-fuchsia-400/30 text-left hover:border-fuchsia-400 cursor-pointer"
                              >
                                <div className="text-xs font-extrabold text-white">🔥 {activeVeh.upgrades.nos ? 'เติมก๊าซ NOS' : 'ติดตั้งถัง NOS'}</div>
                                <div className="text-[10px] text-white/60">
                                  {activeVeh.upgrades.nos ? `คงเหลือ ${Math.round(activeVeh.nosCharge ?? 100)}%` : 'เร่งพลังบูสต์ไฟท่อ'}
                                </div>
                                <div className="text-xs font-mono-num font-bold text-fuchsia-300 mt-1.5">
                                  {activeVeh.upgrades.nos ? '฿3,500' : '฿55,000'}
                                </div>
                              </button>
                            )}
                          </div>

                          {/* Pro Cooling & Gearbox/Regen Upgrades */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <button
                              type="button"
                              data-testid="garage-btn-cooling"
                              disabled={(activeVeh.upgrades.cooling ?? 0) >= 3}
                              onClick={() => onGarageAction({ kind: 'cooling' })}
                              className="p-3 rounded-2xl bg-slate-900/90 border border-cyan-400/25 text-left hover:border-cyan-400/60 disabled:opacity-45 cursor-pointer"
                            >
                              <div className="text-xs font-extrabold text-white">
                                {isEvVehicle
                                  ? `❄️ ระบบหล่อเย็นแบตเตอรี่ Liquid St.${Math.min(3, (activeVeh.upgrades.cooling ?? 0) + 1)}`
                                  : `❄️ อินเตอร์คูลเลอร์ & หม้อน้ำ St.${Math.min(3, (activeVeh.upgrades.cooling ?? 0) + 1)}`}
                              </div>
                              <div className="text-[10px] text-white/60">
                                ปัจจุบัน {activeVeh.upgrades.cooling ?? 0}/3 · {isEvVehicle ? 'คุมอุณหภูมิแบตเตอรี่ & อินเวอร์เตอร์' : 'คุมอุณหภูมิ & ลดน็อก'}
                              </div>
                              <div className="text-xs font-mono-num font-bold text-cyan-300 mt-1.5">
                                {(activeVeh.upgrades.cooling ?? 0) >= 3
                                  ? 'MAX'
                                  : `฿${(((activeVeh.upgrades.cooling ?? 0) + 1) * 32000).toLocaleString('th-TH')}`}
                              </div>
                            </button>

                            <button
                              type="button"
                              data-testid="garage-btn-clutch"
                              disabled={(activeVeh.upgrades.clutch ?? 0) >= 3}
                              onClick={() => onGarageAction({ kind: 'clutch' })}
                              className="p-3 rounded-2xl bg-slate-900/90 border border-amber-400/25 text-left hover:border-amber-400/60 disabled:opacity-45 cursor-pointer"
                            >
                              <div className="text-xs font-extrabold text-white">
                                {isEvVehicle
                                  ? `🧲 เกียร์ทดแรงบิด EV & Regen St.${Math.min(3, (activeVeh.upgrades.clutch ?? 0) + 1)}`
                                  : `⚙️ คลัตช์ซิ่ง & เกียร์ Dog-Box St.${Math.min(3, (activeVeh.upgrades.clutch ?? 0) + 1)}`}
                              </div>
                              <div className="text-[10px] text-white/60">
                                ปัจจุบัน {activeVeh.upgrades.clutch ?? 0}/3 · {isEvVehicle ? 'ส่งกำลังมอเตอร์ตรง & ปั่นไฟเบรก' : 'สับเกียร์ไวไร้รอยต่อ'}
                              </div>
                              <div className="text-xs font-mono-num font-bold text-amber-300 mt-1.5">
                                {(activeVeh.upgrades.clutch ?? 0) >= 3
                                  ? 'MAX'
                                  : `฿${(((activeVeh.upgrades.clutch ?? 0) + 1) * 34000).toLocaleString('th-TH')}`}
                              </div>
                            </button>
                          </div>

                          {/* Anti-Lag Pop & Bang + Exhaust Flame Color */}
                          {!isEvVehicle && (
                            <div className="rounded-2xl bg-slate-900/85 border border-orange-400/30 p-3 flex flex-wrap items-center justify-between gap-3">
                              <div className="min-w-0">
                                <div className="text-xs font-extrabold text-orange-300">
                                  💥 จูน Anti-Lag Pop & Bang (ไฟแลบท่อตอนถอนคันเร่ง / สับเกียร์)
                                </div>
                                <div className="text-[10px] text-white/65 mt-0.5">
                                  เลือกสีเปลวไฟปลายท่อและเปิดระบบยิงท่อ Anti-Lag รอบสูง
                                </div>
                                <div className="flex flex-wrap gap-1.5 mt-2">
                                  {FLAME_COLORS.map((fc) => (
                                    <button
                                      key={fc.id}
                                      type="button"
                                      data-testid={`garage-flame-${fc.id}`}
                                      onClick={() =>
                                        onGarageAction({
                                          kind: 'flame_color',
                                          color: fc.id,
                                          priceThb: fc.priceThb,
                                          labelTh: fc.labelTh,
                                        })
                                      }
                                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border flex items-center gap-1.5 cursor-pointer ${
                                        (activeVeh.upgrades.exhaustFlameColor ?? 'orange') === fc.id
                                          ? 'bg-orange-500/25 border-orange-400 text-orange-100'
                                          : 'bg-white/5 border-white/10 text-white/80'
                                      }`}
                                    >
                                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: fc.swatch }} />
                                      <span>{fc.labelTh}</span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                              <button
                                type="button"
                                data-testid="garage-btn-antilag"
                                disabled={Boolean(activeVeh.upgrades.antiLagPop)}
                                onClick={() => onGarageAction({ kind: 'anti_lag' })}
                                className="px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:bg-emerald-500/20 disabled:text-emerald-300 text-[#090d16] font-extrabold text-xs shrink-0 cursor-pointer active:scale-95"
                              >
                                {activeVeh.upgrades.antiLagPop ? 'Anti-Lag เปิดอยู่ ✓' : 'ติด Anti-Lag ฿39,000'}
                              </button>
                            </div>
                          )}
                        </>
                      );
                    })()}

                    {/* Deep Internal Engine Build (Forged Pistons, Racing Cams, Exhaust Tune) */}
                    {!isEvVehicle && (
                      <div className="rounded-2xl bg-slate-900/90 border border-amber-400/25 p-3 space-y-2.5">
                        <div className="text-xs font-extrabold text-amber-300">
                          🔩 ทำไส้ในเครื่องยนต์ & สูตรท่อไอเสีย (Internal Engine Build)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <button
                            type="button"
                            disabled={Boolean(activeVeh.upgrades.forgedInternals)}
                            onClick={() => onGarageAction({ kind: 'forged_internals' })}
                            className="p-2.5 rounded-xl bg-white/5 border border-white/12 text-left disabled:opacity-55 cursor-pointer hover:border-amber-400/50"
                          >
                            <div className="text-[11px] font-extrabold text-white">🔩 ลูกสูบ+ก้าน Forged Titanium</div>
                            <div className="text-[9.5px] text-white/60">+11% แรงม้า · เรดไลน์ +600 RPM</div>
                            <div className="text-[11px] font-mono-num font-bold text-amber-300 mt-1">
                              {activeVeh.upgrades.forgedInternals ? 'ติดตั้งแล้ว ✓' : '฿92,000'}
                            </div>
                          </button>
                          <button
                            type="button"
                            disabled={(activeVeh.upgrades.camStage ?? 0) >= 3}
                            onClick={() => onGarageAction({ kind: 'cam_stage' })}
                            className="p-2.5 rounded-xl bg-white/5 border border-white/12 text-left disabled:opacity-55 cursor-pointer hover:border-amber-400/50"
                          >
                            <div className="text-[11px] font-extrabold text-white">
                              🏁 แคมซิ่ง High-Lift ({activeVeh.upgrades.camStage ?? 0}/3)
                            </div>
                            <div className="text-[9.5px] text-white/60">รอบกวาดไว + เสียงเดินหอบ</div>
                            <div className="text-[11px] font-mono-num font-bold text-amber-300 mt-1">
                              {(activeVeh.upgrades.camStage ?? 0) >= 3
                                ? 'MAX ✓'
                                : `฿${(((activeVeh.upgrades.camStage ?? 0) + 1) * 38000).toLocaleString('th-TH')}`}
                            </div>
                          </button>
                          <div className="p-2 rounded-xl bg-white/5 border border-white/12 space-y-1.5">
                            <div className="text-[10px] font-extrabold text-orange-300">🔊 สูตรเดินท่อ Exhaust Tune</div>
                            <div className="grid grid-cols-3 gap-1">
                              {(
                                [
                                  ['street', 'Street', 0],
                                  ['straight', 'ท่อตรง', 28000],
                                  ['antilag', 'ยิงสด', 46000],
                                ] as const
                              ).map(([id, lbl, price]) => (
                                <button
                                  key={id}
                                  type="button"
                                  onClick={() =>
                                    onGarageAction({ kind: 'exhaust_tune', tune: id, priceThb: price, labelTh: lbl })
                                  }
                                  className={`py-1 rounded-lg text-[10px] font-extrabold border cursor-pointer ${
                                    (activeVeh.upgrades.exhaustTune ?? 'street') === id
                                      ? 'bg-orange-500 text-[#090d16] border-orange-300'
                                      : 'bg-white/5 text-white border-white/15'
                                  }`}
                                >
                                  {lbl}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1.5 border-t border-white/10">
                          <button
                            type="button"
                            disabled={Boolean(activeVeh.upgrades.titaniumExhaust)}
                            onClick={() => onGarageAction({ kind: 'titanium_exhaust' })}
                            className="p-2 rounded-xl bg-white/5 border border-white/12 text-left disabled:opacity-55 cursor-pointer hover:border-cyan-400/50"
                          >
                            <div className="text-[10.5px] font-extrabold text-white">🔥 ท่อ Full Titanium</div>
                            <div className="text-[9px] text-white/60">-16 กก. · +5.5% HP</div>
                            <div className="text-[10.5px] font-mono-num font-bold text-amber-300 mt-0.5">
                              {activeVeh.upgrades.titaniumExhaust ? 'ติดตั้งแล้ว ✓' : '฿68,000'}
                            </div>
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(activeVeh.upgrades.bigIntercooler)}
                            onClick={() => onGarageAction({ kind: 'big_intercooler' })}
                            className="p-2 rounded-xl bg-white/5 border border-white/12 text-left disabled:opacity-55 cursor-pointer hover:border-cyan-400/50"
                          >
                            <div className="text-[10.5px] font-extrabold text-white">❄️ Big Intercooler</div>
                            <div className="text-[9px] text-white/60">+7.5% HP · กันน็อก</div>
                            <div className="text-[10.5px] font-mono-num font-bold text-amber-300 mt-0.5">
                              {activeVeh.upgrades.bigIntercooler ? 'ติดตั้งแล้ว ✓' : '฿49,000'}
                            </div>
                          </button>
                          <button
                            type="button"
                            disabled={(activeVeh.upgrades.fuelSystemStage ?? 0) >= 3}
                            onClick={() => onGarageAction({ kind: 'fuel_system_stage' })}
                            className="p-2 rounded-xl bg-white/5 border border-white/12 text-left disabled:opacity-55 cursor-pointer hover:border-cyan-400/50"
                          >
                            <div className="text-[10.5px] font-extrabold text-white">
                              ⛽ หัวฉีด+ปั๊ม ({activeVeh.upgrades.fuelSystemStage ?? 0}/3)
                            </div>
                            <div className="text-[9px] text-white/60">+3.8% HP/ขั้น · E85/102</div>
                            <div className="text-[10.5px] font-mono-num font-bold text-amber-300 mt-0.5">
                              {(activeVeh.upgrades.fuelSystemStage ?? 0) >= 3
                                ? 'MAX ✓'
                                : `฿${(((activeVeh.upgrades.fuelSystemStage ?? 0) + 1) * 34000).toLocaleString('th-TH')}`}
                            </div>
                          </button>
                          {!isBike && (
                            <>
                              <button
                                type="button"
                                disabled={Boolean(activeVeh.upgrades.carbonDriveshaft)}
                                onClick={() => onGarageAction({ kind: 'carbon_driveshaft' })}
                                className="p-2 rounded-xl bg-white/5 border border-white/12 text-left disabled:opacity-55 cursor-pointer hover:border-cyan-400/50"
                              >
                                <div className="text-[10.5px] font-extrabold text-white">⚡ เพลา Carbon</div>
                                <div className="text-[9px] text-white/60">+3.8% ส่งกำลังลงล้อ</div>
                                <div className="text-[10.5px] font-mono-num font-bold text-amber-300 mt-0.5">
                                  {activeVeh.upgrades.carbonDriveshaft ? 'ติดตั้งแล้ว ✓' : '฿54,000'}
                                </div>
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(activeVeh.upgrades.sequentialGearbox)}
                                onClick={() => onGarageAction({ kind: 'sequential_gearbox' })}
                                className="p-2 rounded-xl bg-white/5 border border-white/12 text-left disabled:opacity-55 cursor-pointer hover:border-cyan-400/50"
                              >
                                <div className="text-[10.5px] font-extrabold text-white">🏁 เกียร์ Sequential</div>
                                <div className="text-[9px] text-white/60">สับเกียร์ 18ms</div>
                                <div className="text-[10.5px] font-mono-num font-bold text-amber-300 mt-0.5">
                                  {activeVeh.upgrades.sequentialGearbox ? 'ติดตั้งแล้ว ✓' : '฿135,000'}
                                </div>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}

                    {/* High-Voltage EV Lab (800V-900V EV Hardware Upgrades & EV Sound Generator) */}
                    {isEvVehicle && !isBike && (
                      <div
                        data-testid="garage-ev-lab"
                        className="rounded-2xl bg-cyan-950/35 border border-cyan-400/35 p-3.5 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="text-xs font-extrabold text-cyan-300">
                            ⚡ สำนักแต่งรถไฟฟ้า High-Voltage EV Lab (800V–900V)
                          </div>
                          <span className="text-[10px] font-mono-num text-cyan-200/75">
                            อัปเกรดมอเตอร์ แบต Solid-State เกียร์ 2-Speed และเสียง EV
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <button
                            type="button"
                            data-testid="garage-btn-ev-solid-state"
                            disabled={Boolean(activeVeh.upgrades.evSolidStateBattery)}
                            onClick={() => onGarageAction({ kind: 'ev_solid_state' })}
                            className="p-2.5 rounded-xl bg-slate-900/90 border border-white/12 text-left disabled:opacity-60 cursor-pointer hover:border-cyan-400/55"
                          >
                            <div className="text-[11px] font-extrabold text-white">🔋 แบต Solid-State 900V</div>
                            <div className="text-[9.5px] text-white/65">+10% WHP · ลดน้ำหนัก 110 กก. · ประหยัดไฟ</div>
                            <div className="text-[11px] font-mono-num font-bold text-amber-300 mt-1">
                              {activeVeh.upgrades.evSolidStateBattery ? 'ติดตั้งแล้ว ✓' : '฿145,000'}
                            </div>
                          </button>
                          <button
                            type="button"
                            data-testid="garage-btn-ev-carbon-rotor"
                            disabled={Boolean(activeVeh.upgrades.evCarbonRotor)}
                            onClick={() => onGarageAction({ kind: 'ev_carbon_rotor' })}
                            className="p-2.5 rounded-xl bg-slate-900/90 border border-white/12 text-left disabled:opacity-60 cursor-pointer hover:border-cyan-400/55"
                          >
                            <div className="text-[11px] font-extrabold text-white">🧲 โรเตอร์ Carbon-Sleeve 22k RPM</div>
                            <div className="text-[9.5px] text-white/65">+8.5% WHP · ลากรอบมอเตอร์ +2,500 RPM</div>
                            <div className="text-[11px] font-mono-num font-bold text-amber-300 mt-1">
                              {activeVeh.upgrades.evCarbonRotor ? 'ติดตั้งแล้ว ✓' : '฿118,000'}
                            </div>
                          </button>
                          <button
                            type="button"
                            data-testid="garage-btn-ev-two-speed"
                            disabled={Boolean(activeVeh.upgrades.evTwoSpeedGearbox)}
                            onClick={() => onGarageAction({ kind: 'ev_two_speed' })}
                            className="p-2.5 rounded-xl bg-slate-900/90 border border-white/12 text-left disabled:opacity-60 cursor-pointer hover:border-cyan-400/55"
                          >
                            <div className="text-[11px] font-extrabold text-white">⚙️ เกียร์ EV 2-Speed Taycan</div>
                            <div className="text-[9.5px] text-white/65">+6.5% WHP · ปลดล็อกท็อปสปีดปลายไหล</div>
                            <div className="text-[11px] font-mono-num font-bold text-amber-300 mt-1">
                              {activeVeh.upgrades.evTwoSpeedGearbox ? 'ติดตั้งแล้ว ✓' : '฿132,000'}
                            </div>
                          </button>
                          <button
                            type="button"
                            data-testid="garage-btn-ev-torque-vectoring"
                            disabled={Boolean(activeVeh.upgrades.evTorqueVectoring)}
                            onClick={() => onGarageAction({ kind: 'ev_torque_vectoring' })}
                            className="p-2.5 rounded-xl bg-slate-900/90 border border-white/12 text-left disabled:opacity-60 cursor-pointer hover:border-cyan-400/55"
                          >
                            <div className="text-[11px] font-extrabold text-white">🌀 Quad Torque Vectoring</div>
                            <div className="text-[9.5px] text-white/65">+5.5% WHP · คุมแรงบิด 4 ล้อจิกโค้ง +12%</div>
                            <div className="text-[11px] font-mono-num font-bold text-amber-300 mt-1">
                              {activeVeh.upgrades.evTorqueVectoring ? 'ติดตั้งแล้ว ✓' : '฿96,000'}
                            </div>
                          </button>
                          <button
                            type="button"
                            data-testid="garage-btn-ev-thermal-loop"
                            disabled={Boolean(activeVeh.upgrades.evActiveThermalLoop)}
                            onClick={() => onGarageAction({ kind: 'ev_thermal_loop' })}
                            className="p-2.5 rounded-xl bg-slate-900/90 border border-white/12 text-left disabled:opacity-60 cursor-pointer hover:border-cyan-400/55"
                          >
                            <div className="text-[11px] font-extrabold text-white">❄️ Cryo Cell Chiller Loop</div>
                            <div className="text-[9.5px] text-white/65">+5% WHP · กด Overboost ยาวๆ แบตไม่ร้อน</div>
                            <div className="text-[11px] font-mono-num font-bold text-amber-300 mt-1">
                              {activeVeh.upgrades.evActiveThermalLoop ? 'ติดตั้งแล้ว ✓' : '฿74,000'}
                            </div>
                          </button>
                          <div className="p-2.5 rounded-xl bg-slate-900/90 border border-white/12 space-y-1.5">
                            <div className="text-[10.5px] font-extrabold text-cyan-300">
                              🔊 เสียงมอเตอร์ EV Sound Generator
                            </div>
                            <div className="grid grid-cols-2 gap-1">
                              {(
                                [
                                  ['taycan_sport', 'Taycan Sport', 0],
                                  ['rimac_turbine', 'Rimac Jet', 24000],
                                  ['cyber_bass', 'Cyber Bass', 28000],
                                  ['stealth_silent', 'Stealth เงียบ', 12000],
                                ] as Array<[EvSoundProfile, string, number]>
                              ).map(([prof, lbl, price]) => (
                                <button
                                  key={prof}
                                  type="button"
                                  data-testid={`garage-ev-sound-${prof}`}
                                  onClick={() => {
                                    onGarageAction({
                                      kind: 'ev_sound_profile',
                                      profile: prof,
                                      priceThb: price,
                                      labelTh: lbl,
                                    });
                                    worldAudio.playRevPreview({
                                      isEv: true,
                                      engineSwap: activeVeh.upgrades.engineSwap ?? 'stock',
                                      evSoundProfile: prof,
                                    });
                                  }}
                                  className={`py-1 px-1.5 rounded-lg text-[9.5px] font-extrabold border cursor-pointer ${
                                    (activeVeh.upgrades.evSoundProfile ?? 'taycan_sport') === prof
                                      ? 'bg-cyan-400 text-[#090d16] border-cyan-200'
                                      : 'bg-white/5 text-white border-white/15'
                                  }`}
                                >
                                  {lbl}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Engine Swaps (14 realistic engines — ICE + EV Dual/Tri/Quad + Superbike 1000cc I4!) */}
                    <div>
                      <h3 className="text-xs font-extrabold text-cyan-300 mb-2">
                        {isBike
                          ? '🏍️ วางเครื่อง Superbike 2 ล้อ (14,500 RPM)'
                          : '🔥 วางเครื่อง & มอเตอร์ใหม่ (14 บล็อก ICE + EV Dual / Tri / Quad Hyper 1,914 HP!)'}
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {ENGINE_SWAPS.filter((s) =>
                          s.id !== 'stock' && (isBike ? Boolean(s.bikeCompatible) : !s.bikeCompatible)
                        ).map((swap) => {
                          const isEquipped = activeVeh.upgrades.engineSwap === swap.id;
                          const lockedByEv = Boolean(swap.requiresEvBattery && !hasEvBattery);
                          return (
                            <button
                              key={swap.id}
                              type="button"
                              data-testid={`garage-swap-${swap.id}`}
                              onClick={() => onGarageAction({ kind: 'engine_swap', swapId: swap.id })}
                              className={`p-3 rounded-2xl border text-left flex items-center justify-between gap-2 cursor-pointer transition ${
                                isEquipped
                                  ? 'bg-emerald-500/20 border-emerald-400'
                                  : lockedByEv
                                  ? 'bg-rose-950/35 border-rose-500/40'
                                  : 'bg-slate-900/85 border-white/12 hover:border-cyan-400/50'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-extrabold text-white truncate">
                                  {lockedByEv ? '🔒 ' : ''}{swap.nameTh}
                                </div>
                                <div className="text-[10px] text-white/60 truncate">{swap.specTh}</div>
                                {lockedByEv && (
                                  <div className="text-[9px] text-rose-300 font-bold mt-0.5">
                                    ต้องติดชุดแบตเตอรี่ EV 120kWh ก่อน!
                                  </div>
                                )}
                              </div>
                              <span className="text-xs font-mono-num font-extrabold text-amber-300 shrink-0">
                                {isEquipped ? 'ใส่อยู่ ✓' : `฿${swap.priceThb.toLocaleString('th-TH')}`}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Dedicated Motorcycle Custom Parts */}
                    {isBike && (
                      <div className="rounded-2xl bg-emerald-950/30 border border-emerald-400/30 p-3 space-y-2">
                        <div className="text-xs font-extrabold text-emerald-300">🏍️ ของแต่งบิ๊กไบค์เฉพาะทาง (Bike Mods)</div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {(
                            [
                              ['exhaust', '🔊 ท่อ Akrapovic ไทเทเนียม', 24000],
                              ['goldForks', '✨ โช้คหัวกลับ Öhlins ทอง', 32000],
                              ['stuntCage', '🛡️ แครชบาร์ Stunt Cage', 16500],
                              ['smokedScreen', '🕶️ ชิลด์หน้าสโมค Racing', 7500],
                              ['tailTidy', '🏁 ท้ายสั้น CNC Tail Tidy', 5500],
                            ] as const
                          ).map(([modKey, labelTh, priceThb]) => {
                            const owned = Boolean(activeVeh.upgrades.bikeMods?.[modKey]);
                            return (
                              <button
                                key={modKey}
                                type="button"
                                disabled={owned}
                                onClick={() => onGarageAction({ kind: 'bike_mod', modKey, priceThb, labelTh })}
                                className="p-2.5 rounded-xl bg-slate-900/90 border border-white/12 text-left disabled:opacity-55 cursor-pointer hover:border-emerald-400/50"
                              >
                                <div className="text-[11px] font-extrabold text-white">{labelTh}</div>
                                <div className="text-[10px] font-mono-num font-bold text-amber-300 mt-1">
                                  {owned ? 'ติดแล้ว ✓' : `฿${priceThb.toLocaleString('th-TH')}`}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: CHASSIS, BRAKES, ARMOR, STANCE, CAMBER, DIFF & TIRES */}
                {garageTab === 'chassis' && (
                  <div className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        disabled={(activeVeh.upgrades.brakes ?? 0) >= 3}
                        onClick={() => onGarageAction({ kind: 'brakes' })}
                        className="p-3 rounded-2xl bg-slate-900/90 border border-white/12 text-left disabled:opacity-45 cursor-pointer"
                      >
                        <div className="text-xs font-extrabold text-white">🛑 เบรก Brembo GT ({activeVeh.upgrades.brakes ?? 0}/3)</div>
                        <div className="text-[10px] text-white/60">ระยะเบรกสั้นลงคมขึ้น</div>
                        <div className="text-xs font-mono-num text-amber-300 font-bold mt-1">
                          {(activeVeh.upgrades.brakes ?? 0) >= 3 ? 'MAX' : `฿${(((activeVeh.upgrades.brakes ?? 0) + 1) * 28000).toLocaleString('th-TH')}`}
                        </div>
                      </button>
                      <button
                        type="button"
                        disabled={(activeVeh.upgrades.armor ?? 0) >= 3}
                        onClick={() => onGarageAction({ kind: 'armor' })}
                        className="p-3 rounded-2xl bg-slate-900/90 border border-white/12 text-left disabled:opacity-45 cursor-pointer"
                      >
                        <div className="text-xs font-extrabold text-white">🛡️ เกราะตัวถัง Armor ({activeVeh.upgrades.armor ?? 0}/3)</div>
                        <div className="text-[10px] text-white/60">ลดความเสียหายเวลาชน</div>
                        <div className="text-xs font-mono-num text-amber-300 font-bold mt-1">
                          {(activeVeh.upgrades.armor ?? 0) >= 3 ? 'MAX' : `฿${(((activeVeh.upgrades.armor ?? 0) + 1) * 55000).toLocaleString('th-TH')}`}
                        </div>
                      </button>
                      <button
                        type="button"
                        disabled={(activeVeh.upgrades.weight ?? 0) >= 3}
                        onClick={() => onGarageAction({ kind: 'weight' })}
                        className="p-3 rounded-2xl bg-slate-900/90 border border-white/12 text-left disabled:opacity-45 cursor-pointer"
                      >
                        <div className="text-xs font-extrabold text-white">🪶 ลดน้ำหนัก Carbon ({activeVeh.upgrades.weight ?? 0}/3)</div>
                        <div className="text-[10px] text-white/60">ออกตัวไว+พลิกรถคล่อง</div>
                        <div className="text-xs font-mono-num text-amber-300 font-bold mt-1">
                          {(activeVeh.upgrades.weight ?? 0) >= 3 ? 'MAX' : `฿${(((activeVeh.upgrades.weight ?? 0) + 1) * 44000).toLocaleString('th-TH')}`}
                        </div>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="p-3 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2">
                        <div className="text-xs font-bold text-white">⬇️ โหลดเตี้ย Stance (0–3)</div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {[0, 1, 2, 3].map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              data-testid={`garage-stance-${lvl}`}
                              onClick={() => onGarageAction({ kind: 'suspension', level: lvl })}
                              className={`py-2 rounded-xl text-[11px] font-extrabold border cursor-pointer ${
                                (activeVeh.upgrades.suspension ?? 0) === lvl
                                  ? 'bg-cyan-500 text-[#090d16] border-cyan-300'
                                  : 'bg-white/5 text-white border-white/15'
                              }`}
                            >
                              {lvl === 0 ? 'เดิม' : `เตี้ย ${lvl}`}
                            </button>
                          ))}
                        </div>
                        <div className="pt-1.5 border-t border-white/10">
                          <div className="text-[10px] font-bold text-cyan-300 mb-1">💨 ถุงลม Air Suspension & ลายล้อ Forged</div>
                          <div className="grid grid-cols-4 gap-1">
                            {(
                              [
                                ['street', 'Street', 0],
                                ['track', 'Track', 24000],
                                ['bagged', 'Bagged', 42000],
                                ['offroad', 'ยกสูง', 28000],
                              ] as const
                            ).map(([preset, lbl, price]) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() =>
                                  onGarageAction({ kind: 'stance_preset', preset, priceThb: price, labelTh: lbl })
                                }
                                className={`py-1.5 rounded-lg text-[10px] font-extrabold border cursor-pointer ${
                                  (activeVeh.upgrades.stancePreset ?? 'street') === preset
                                    ? 'bg-amber-400 text-[#090d16] border-amber-200'
                                    : 'bg-white/5 text-white border-white/15'
                                }`}
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                          <div className="grid grid-cols-5 gap-1 mt-1.5">
                            {(
                              [
                                ['stock', 'OEM', 0],
                                ['te37', 'TE37', 35000],
                                ['bbs_mesh', 'BBS', 42000],
                                ['deep_dish', 'VIP', 48000],
                                ['aero_ev', 'Aero', 38000],
                              ] as const
                            ).map(([style, lbl, price]) => (
                              <button
                                key={style}
                                type="button"
                                onClick={() =>
                                  onGarageAction({ kind: 'rim_style', style, priceThb: price, labelTh: lbl })
                                }
                                className={`py-1 rounded-lg text-[9.5px] font-extrabold border cursor-pointer ${
                                  (activeVeh.upgrades.rimStyle ?? 'stock') === style
                                    ? 'bg-emerald-400 text-[#090d16] border-emerald-200'
                                    : 'bg-white/5 text-white border-white/15'
                                }`}
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {!isBike && (
                        <div className="p-3 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2">
                          <div className="text-xs font-bold text-white">📐 มุมล้อแบะ Camber (0°–9°)</div>
                          <div className="grid grid-cols-4 gap-1.5">
                            {[0, 3, 6, 9].map((deg) => (
                              <button
                                key={deg}
                                type="button"
                                onClick={() => onGarageAction({ kind: 'camber', camberDeg: deg, priceThb: deg === 0 ? 4000 : 18000 })}
                                className={`py-2 rounded-xl text-[11px] font-extrabold border cursor-pointer ${
                                  (activeVeh.upgrades.camberDeg ?? 0) === deg
                                    ? 'bg-fuchsia-500 text-white border-fuchsia-300'
                                    : 'bg-white/5 text-white border-white/15'
                                }`}
                              >
                                -{deg}°
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Drift Tail-Whip Controls: TCS Mode + Wisefab 65° Angle Kit (4-Wheel Cars Only) */}
                    {!isBike && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="p-3 rounded-2xl bg-slate-900/85 border border-fuchsia-400/30 space-y-2">
                          <div className="text-xs font-extrabold text-fuchsia-300">
                            🔥 ระบบควบคุมการลื่นไถล TCS (ปรับโหมดท้ายสะบัดฟรี!)
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(
                              [
                                ['on', '🛡️ TCS ON', 'เกาะถนนนิ่ง'],
                                ['sport', '⚡ SPORT', 'ท้ายออกเบาๆ'],
                                ['off', '🔥 TCS OFF', 'สะบัดเต็มข้อ'],
                              ] as const
                            ).map(([mode, title, sub]) => (
                              <button
                                key={mode}
                                type="button"
                                data-testid={`garage-tcs-${mode}`}
                                onClick={() => onGarageAction({ kind: 'tcs_mode', mode })}
                                className={`p-2 rounded-xl border text-left cursor-pointer ${
                                  (activeVeh.upgrades.tcsMode ?? 'on') === mode
                                    ? 'bg-fuchsia-500 text-white border-fuchsia-300'
                                    : 'bg-white/5 text-white/85 border-white/15'
                                }`}
                              >
                                <div className="text-[11px] font-extrabold">{title}</div>
                                <div className="text-[9px] opacity-80">{sub}</div>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="p-3 rounded-2xl bg-slate-900/85 border border-cyan-400/30 flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-extrabold text-cyan-300">
                              🌀 Wisefab 65° Drift Angle Kit
                            </div>
                            <div className="text-[10px] text-white/65 mt-0.5">
                              เพิ่มองศาหักเลี้ยวล้อหน้า 65° ให้แก้พวงมาลัยดริฟต์ท้ายสะบัดลึกๆ ได้ไม่หมุน
                            </div>
                          </div>
                          <button
                            type="button"
                            data-testid="garage-btn-angle-kit"
                            disabled={Boolean(activeVeh.upgrades.driftAngleKit)}
                            onClick={() => onGarageAction({ kind: 'drift_angle_kit' })}
                            className="px-3 py-2 rounded-xl bg-cyan-400 text-[#090d16] disabled:bg-emerald-500/20 disabled:text-emerald-300 font-extrabold text-xs shrink-0 cursor-pointer active:scale-95"
                          >
                            {activeVeh.upgrades.driftAngleKit ? 'ติดแล้ว ✓' : '฿48,000'}
                          </button>
                        </div>
                      </div>
                    )}

                    {!isBike && (
                      <div className="p-3 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2">
                        <div className="text-xs font-extrabold text-cyan-300">
                          🔄 ระบบขับเคลื่อน (Drivetrain Conversion)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                          {DRIVETRAIN_OPTIONS.map((dt) => {
                            const defaultDt: DrivetrainType = isEvVehicle ? 'awd' : 'rwd';
                            const currentDt = activeVeh.upgrades.drivetrain ?? defaultDt;
                            return (
                              <button
                                key={dt.id}
                                type="button"
                                data-testid={`garage-drivetrain-${dt.id}`}
                                onClick={() =>
                                  onGarageAction({
                                    kind: 'drivetrain',
                                    drivetrain: dt.id,
                                    priceThb: dt.priceThb,
                                    labelTh: dt.labelTh,
                                  })
                                }
                                className={`p-2 rounded-xl border text-left cursor-pointer ${
                                  currentDt === dt.id
                                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                                    : 'bg-white/5 border-white/10 text-white'
                                }`}
                              >
                                <div className="text-[11px] font-extrabold">{dt.labelTh}</div>
                                <div className="text-[9px] text-white/60">
                                  {dt.descTh} · ฿{(dt.priceThb / 1000).toFixed(0)}k
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="p-3 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2">
                      <div className="text-xs font-extrabold text-cyan-300">⚙️ เฟืองท้าย (Differential) & 🛞 ยางคอมปาวด์</div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {DIFF_OPTIONS.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => onGarageAction({ kind: 'diff', diffType: d.id, priceThb: d.priceThb, labelTh: d.labelTh })}
                            className={`py-2 px-2 rounded-xl text-[11px] font-bold border cursor-pointer ${
                              (activeVeh.upgrades.diffType ?? 'open') === d.id
                                ? 'bg-amber-400 text-[#090d16] border-amber-300'
                                : 'bg-white/5 text-white border-white/10'
                            }`}
                          >
                            {d.labelTh}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-1">
                        {TIRE_OPTIONS.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => onGarageAction({ kind: 'tires', tireCompound: t.id, priceThb: t.priceThb, labelTh: t.labelTh })}
                            className={`p-2 rounded-xl border text-left cursor-pointer ${
                              (activeVeh.upgrades.tireCompound ?? 'street') === t.id
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                                : 'bg-white/5 border-white/10 text-white'
                            }`}
                          >
                            <div className="text-[11px] font-extrabold">{t.labelTh}</div>
                            <div className="text-[9px] text-white/60">{t.descTh} · ฿{(t.priceThb / 1000).toFixed(0)}k</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="p-3 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2.5">
                      <div className="text-xs font-extrabold text-cyan-300">🛞 ล้อแม็กซ์ Forged & ตั้งระยะซุ้มล้อ (Fitment & ขนาดล้อ)</div>
                      <div className="flex flex-wrap gap-1.5">
                        {RIM_OPTIONS.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => onGarageAction({ kind: 'rims', rimId: r.id, priceThb: r.priceThb, labelTh: r.labelTh })}
                            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                              activeVeh.upgrades.rims === r.id
                                ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                                : 'bg-white/5 border-white/10 text-white'
                            }`}
                          >
                            <span className="w-3 h-3 rounded-full border border-white/40" style={{ backgroundColor: r.swatch }} />
                            <span>{r.labelTh}</span>
                          </button>
                        ))}
                      </div>
                      <div className={`grid grid-cols-1 ${isBike ? '' : 'sm:grid-cols-2'} gap-2 pt-1 border-t border-white/10`}>
                        {!isBike && (
                          <div>
                            <div className="text-[11px] font-bold text-white/80 mb-1">
                              ระยะล้อยื่น Offset (ปัจจุบัน {(activeVeh.upgrades.wheelOffsetMm ?? 0) >= 0 ? '+' : ''}{activeVeh.upgrades.wheelOffsetMm ?? 0}mm)
                            </div>
                            <div className="grid grid-cols-4 gap-1">
                              {[-5, 0, 12, 22].map((off) => (
                                <button
                                  key={off}
                                  type="button"
                                  onClick={() =>
                                    onGarageAction({
                                      kind: 'fitment',
                                      wheelOffsetMm: off,
                                      wheelSizeScale: activeVeh.upgrades.wheelSizeScale ?? 1.0,
                                      priceThb: 9000,
                                    })
                                  }
                                  className={`py-1.5 rounded-lg text-[10px] font-bold border cursor-pointer ${
                                    (activeVeh.upgrades.wheelOffsetMm ?? 0) === off
                                      ? 'bg-cyan-500 text-[#090d16] border-cyan-300'
                                      : 'bg-white/5 text-white border-white/10'
                                  }`}
                                >
                                  {off >= 0 ? `+${off}` : off}mm
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                        <div>
                          <div className="text-[11px] font-bold text-white/80 mb-1">
                            ขนาดล้อ & แก้มยาง (ขอบ {Math.round((activeVeh.upgrades.wheelSizeScale ?? 1) * (isBike ? 17 : 19))}")
                          </div>
                          <div className="grid grid-cols-4 gap-1">
                            {(isBike
                              ? [
                                  { s: 0.94, lbl: '16"' },
                                  { s: 1.0, lbl: '17"' },
                                  { s: 1.05, lbl: '18"' },
                                  { s: 1.115, lbl: '19"' },
                                ]
                              : [
                                  { s: 0.91, lbl: '17"' },
                                  { s: 1.0, lbl: '19"' },
                                  { s: 1.06, lbl: '20"' },
                                  { s: 1.158, lbl: '22"' },
                                ]
                            ).map((sz) => (
                              <button
                                key={sz.lbl}
                                type="button"
                                onClick={() =>
                                  onGarageAction({
                                    kind: 'fitment',
                                    wheelOffsetMm: isBike ? 0 : activeVeh.upgrades.wheelOffsetMm ?? 0,
                                    wheelSizeScale: sz.s,
                                    priceThb: 14000,
                                  })
                                }
                                className={`py-1.5 rounded-lg text-[10px] font-bold border cursor-pointer ${
                                  Math.abs((activeVeh.upgrades.wheelSizeScale ?? 1.0) - sz.s) < 0.025
                                    ? 'bg-fuchsia-500 text-white border-fuchsia-300'
                                    : 'bg-white/5 text-white border-white/10'
                                }`}
                              >
                                {sz.lbl}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: AERO, BODY KIT, HOOD, EXHAUST & LIGHTING */}
                {garageTab === 'aero' && (
                  <div className="space-y-3.5">
                    {!isBike && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <button
                          type="button"
                          data-testid="garage-btn-widebody"
                          disabled={Boolean(activeVeh.upgrades.widebody)}
                          onClick={() => onGarageAction({ kind: 'widebody' })}
                          className="p-2.5 rounded-2xl bg-slate-900/85 border border-white/12 text-left disabled:opacity-45 cursor-pointer"
                        >
                          <div className="text-xs font-extrabold text-white">Widebody Kit</div>
                          <div className="text-[10px] text-amber-300 font-mono-num font-bold mt-1">
                            {activeVeh.upgrades.widebody ? 'ติดตั้งแล้ว ✓' : '฿95,000'}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onGarageAction({ kind: 'front_splitter' })}
                          className={`p-2.5 rounded-2xl border text-left cursor-pointer ${
                            activeVeh.upgrades.frontSplitter ? 'bg-cyan-500/20 border-cyan-400' : 'bg-slate-900/85 border-white/12'
                          }`}
                        >
                          <div className="text-xs font-extrabold text-white">ลิ้นหน้า Splitter</div>
                          <div className="text-[10px] text-amber-300 font-mono-num font-bold mt-1">
                            {activeVeh.upgrades.frontSplitter ? 'ใส่อยู่ (กดถอด)' : '฿38,000'}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onGarageAction({ kind: 'rear_diffuser' })}
                          className={`p-2.5 rounded-2xl border text-left cursor-pointer ${
                            activeVeh.upgrades.rearDiffuser ? 'bg-cyan-500/20 border-cyan-400' : 'bg-slate-900/85 border-white/12'
                          }`}
                        >
                          <div className="text-xs font-extrabold text-white">ดิฟฟิวเซอร์ท้าย</div>
                          <div className="text-[10px] text-amber-300 font-mono-num font-bold mt-1">
                            {activeVeh.upgrades.rearDiffuser ? 'ใส่อยู่ (กดถอด)' : '฿42,000'}
                          </div>
                        </button>
                        <button
                          type="button"
                          disabled={!roofScoopCheck.supported}
                          title={roofScoopCheck.reasonTh}
                          onClick={() => roofScoopCheck.supported && onGarageAction({ kind: 'roof_scoop' })}
                          className={`p-2.5 rounded-2xl border text-left ${
                            !roofScoopCheck.supported
                              ? 'bg-slate-900/50 border-white/10 opacity-55 cursor-not-allowed'
                              : activeVeh.upgrades.roofScoop
                              ? 'bg-cyan-500/20 border-cyan-400 cursor-pointer'
                              : 'bg-slate-900/85 border-white/12 cursor-pointer'
                          }`}
                        >
                          <div className="text-xs font-extrabold text-white">ช่องดักลมหลังคา</div>
                          <div className="text-[10px] font-bold mt-1">
                            {!roofScoopCheck.supported ? (
                              <span className="text-rose-300">{roofScoopCheck.reasonTh ?? 'ไม่รองรับรุ่นนี้'}</span>
                            ) : (
                              <span className="text-amber-300 font-mono-num">
                                {activeVeh.upgrades.roofScoop ? 'ใส่อยู่ (กดถอด)' : '฿32,000'}
                              </span>
                            )}
                          </div>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(activeVeh.upgrades.carbonAeroKit)}
                          onClick={() => onGarageAction({ kind: 'carbon_aero_kit' })}
                          className={`p-2.5 rounded-2xl border text-left col-span-2 sm:col-span-4 ${
                            activeVeh.upgrades.carbonAeroKit
                              ? 'bg-emerald-500/20 border-emerald-400 opacity-80'
                              : 'bg-gradient-to-r from-slate-900 to-cyan-950/60 border-cyan-400/35 cursor-pointer hover:border-cyan-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <div className="text-xs font-extrabold text-cyan-200">🪽 Dry Carbon Aero Pack (ลดน้ำหนัก + เพิ่ม Downforce)</div>
                              <div className="text-[10px] text-white/65">รวมลิ้นหน้า+ดิฟฟิวเซอร์ท้าย ลดมวล -22 กก. เพิ่มแรงกดอากาศที่ความเร็วสูง</div>
                            </div>
                            <div className="text-xs font-mono-num font-black text-amber-300 shrink-0">
                              {activeVeh.upgrades.carbonAeroKit ? 'ติดตั้งแล้ว ✓' : '฿115,000'}
                            </div>
                          </div>
                        </button>
                      </div>
                    )}

                    <div className={`grid grid-cols-1 ${isBike ? '' : 'sm:grid-cols-3'} gap-2.5`}>
                      {!isBike && (
                        <>
                          <div className="p-3 rounded-2xl bg-slate-900/80 border border-white/10 space-y-1.5">
                            <div className="text-xs font-extrabold text-fuchsia-300">🪽 สปอยเลอร์หลัง</div>
                            {SPOILER_STYLES.map((sp) => {
                              const spCheck = checkSpoilerStyleSupport(activeBodyStyle, sp.style);
                              return (
                                <button
                                  key={sp.style}
                                  type="button"
                                  disabled={!spCheck.supported}
                                  title={spCheck.reasonTh}
                                  data-testid={sp.style === 'gt_carbon' ? 'garage-btn-spoiler' : undefined}
                                  onClick={() =>
                                    spCheck.supported &&
                                    onGarageAction({ kind: 'spoiler_style', style: sp.style, priceThb: sp.priceThb, labelTh: sp.labelTh })
                                  }
                                  className={`w-full px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex justify-between items-center gap-1 ${
                                    !spCheck.supported
                                      ? 'bg-white/5 text-white/40 cursor-not-allowed'
                                      : (activeVeh.upgrades.spoilerStyle ?? (activeVeh.upgrades.spoiler ? 'gt_carbon' : 'none')) === sp.style
                                      ? 'bg-fuchsia-500 text-white cursor-pointer'
                                      : 'bg-white/5 text-white/80 cursor-pointer'
                                  }`}
                                >
                                  <span>{sp.labelTh}</span>
                                  <span className="font-mono-num text-[10px]">
                                    {spCheck.supported ? `฿${(sp.priceThb / 1000).toFixed(0)}k` : 'ไม่รองรับ'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          <div className="p-3 rounded-2xl bg-slate-900/80 border border-white/10 space-y-1.5">
                            <div className="text-xs font-extrabold text-cyan-300">🏁 ฝากระโปรงหน้า</div>
                            {HOOD_STYLES.map((hd) => {
                              const hdCheck = checkHoodStyleSupport(activeBodyStyle, hd.style);
                              return (
                                <button
                                  key={hd.style}
                                  type="button"
                                  disabled={!hdCheck.supported}
                                  title={hdCheck.reasonTh}
                                  onClick={() =>
                                    hdCheck.supported &&
                                    onGarageAction({ kind: 'hood', style: hd.style, priceThb: hd.priceThb, labelTh: hd.labelTh })
                                  }
                                  className={`w-full px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex justify-between items-center gap-1 ${
                                    !hdCheck.supported
                                      ? 'bg-white/5 text-white/40 cursor-not-allowed'
                                      : (activeVeh.upgrades.hoodStyle ?? 'stock') === hd.style
                                      ? 'bg-cyan-500 text-[#090d16] cursor-pointer'
                                      : 'bg-white/5 text-white/80 cursor-pointer'
                                  }`}
                                >
                                  <span>{hd.labelTh}</span>
                                  <span className="font-mono-num text-[10px]">
                                    {hdCheck.supported ? `฿${(hd.priceThb / 1000).toFixed(0)}k` : 'ไม่รองรับ'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}

                      <div className="p-3 rounded-2xl bg-slate-900/80 border border-white/10 space-y-1.5">
                        <div className="text-xs font-extrabold text-amber-300">🔊 {isBike ? 'ชุดท่อ Akrapovic / ไทเทเนียม' : 'ชุดท่อไอเสีย'}</div>
                        {EXHAUST_STYLES.map((ex) => (
                          <button
                            key={ex.style}
                            type="button"
                            onClick={() => onGarageAction({ kind: 'exhaust', style: ex.style, priceThb: ex.priceThb, labelTh: ex.labelTh })}
                            className={`w-full px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex justify-between cursor-pointer ${
                              (activeVeh.upgrades.exhaustStyle ?? 'stock') === ex.style
                                ? 'bg-amber-400 text-[#090d16]'
                                : 'bg-white/5 text-white/80'
                            }`}
                          >
                            <span>{ex.labelTh}</span>
                            <span className="font-mono-num">฿{(ex.priceThb / 1000).toFixed(0)}k</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="p-3 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2">
                        <div className="text-xs font-extrabold text-pink-300">🌈 ไฟใต้ท้องรถ Neon Underglow</div>
                        <div className="flex flex-wrap gap-1.5">
                          {UNDERGLOW_OPTIONS.map((u) => (
                            <button
                              key={u.labelTh}
                              type="button"
                              onClick={() => onGarageAction({ kind: 'underglow', hex: u.hex, priceThb: u.priceThb, labelTh: u.labelTh })}
                              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                                activeVeh.upgrades.underglowHex === u.hex
                                  ? 'bg-pink-500/25 border-pink-400 text-pink-100'
                                  : 'bg-white/5 border-white/10 text-white'
                              }`}
                            >
                              {u.hex && <span className="w-3 h-3 rounded-full" style={{ backgroundColor: u.hex }} />}
                              <span>{u.labelTh}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-3 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2">
                        <div className="text-xs font-extrabold text-sky-300">💡 ไฟหน้า Xenon & 🕶️ ฟิล์มกระจก</div>
                        <div className="flex flex-wrap gap-1.5">
                          {HEADLIGHT_COLORS.map((h) => (
                            <button
                              key={h.hex}
                              type="button"
                              onClick={() => onGarageAction({ kind: 'headlight', colorHex: h.hex, priceThb: h.priceThb, labelTh: h.labelTh })}
                              className="px-2 py-1 rounded-lg bg-white/8 text-[10px] font-bold text-white border border-white/15 cursor-pointer"
                            >
                              {h.labelTh}
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 pt-1">
                          {[
                            { a: 0.25, label: 'ใส 40%', p: 8000 },
                            { a: 0.55, label: 'มืด 60%', p: 14000 },
                            { a: 0.85, label: 'มืดสนิท VIP 80%', p: 22000 },
                          ].map((f) => (
                            <button
                              key={f.label}
                              type="button"
                              onClick={() => onGarageAction({ kind: 'tint', tintAlpha: f.a, priceThb: f.p, labelTh: f.label })}
                              className="py-1.5 rounded-lg bg-white/8 text-[10px] font-bold text-white border border-white/15 cursor-pointer"
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 4: PAINT, WRAPS, RACING LIVERY, CALIPERS & CUSTOM PLATE */}
                {garageTab === 'paint' && (
                  <div className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2">
                        <div className="text-xs font-extrabold text-amber-300">✨ แร็ปฟิล์มตัวถัง (Body Wrap)</div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {WRAP_OPTIONS.map((w) => (
                            <button
                              key={w.wrapStyle}
                              type="button"
                              onClick={() => onGarageAction({ kind: 'wrap', wrapStyle: w.wrapStyle, priceThb: w.priceThb, labelTh: w.labelTh })}
                              className={`p-2 rounded-xl border text-left cursor-pointer ${
                                (activeVeh.upgrades.wrapStyle ?? 'oem') === w.wrapStyle
                                  ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                                  : 'bg-white/5 border-white/10 text-white'
                              }`}
                            >
                              <div className="text-[11px] font-bold">{w.labelTh}</div>
                              <div className="text-[10px] font-mono-num text-amber-300 font-bold">฿{w.priceThb.toLocaleString('th-TH')}</div>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-3 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2">
                        <div className="text-xs font-extrabold text-emerald-300">🎨 พ่นสีใหม่ (Paint + ล้างดาวตำรวจ)</div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {CAR_PAINT_PALETTE.map((p) => (
                            <button
                              key={p.hex}
                              type="button"
                              onClick={() =>
                                onGarageAction({
                                  kind: 'paint',
                                  colorHex: p.hex,
                                  priceThb: p.priceThb,
                                  labelTh: p.nameTh,
                                })
                              }
                              className="p-1.5 rounded-xl bg-white/5 border border-white/12 hover:border-white/40 flex flex-col items-center gap-1 cursor-pointer"
                            >
                              <span className="w-6 h-6 rounded-full border border-white/40 shadow" style={{ backgroundColor: p.hex }} />
                              <span className="text-[9px] text-white/80 font-mono-num">฿{(p.priceThb / 1000).toFixed(0)}k</span>
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10 text-[11px] font-bold text-white/85">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <span>🖌️ ผสมสี Custom</span>
                            <input
                              type="color"
                              value={customPaintHex}
                              onChange={(e) => setCustomPaintHex(e.target.value)}
                              className="w-8 h-6 rounded bg-transparent border border-white/30 cursor-pointer"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              onGarageAction({
                                kind: 'paint',
                                colorHex: customPaintHex,
                                priceThb: 32000,
                                labelTh: `Custom ${customPaintHex.toUpperCase()}`,
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-extrabold cursor-pointer"
                          >
                            พ่นสี (฿32,000)
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="p-3 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2">
                      <div className="text-xs font-extrabold text-fuchsia-300">🏁 ลายสติ๊กเกอร์รถแข่ง (Racing Livery)</div>
                      <div className="flex flex-wrap gap-1.5">
                        {LIVERY_STYLES.map((lv) => (
                          <button
                            key={lv.style}
                            type="button"
                            onClick={() => onGarageAction({ kind: 'livery', style: lv.style, priceThb: lv.priceThb, labelTh: lv.labelTh })}
                            className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer ${
                              (activeVeh.upgrades.livery ?? 'none') === lv.style
                                ? 'bg-fuchsia-500 text-white border-fuchsia-300'
                                : 'bg-white/5 border-white/10 text-white'
                            }`}
                          >
                            {lv.labelTh} (฿{(lv.priceThb / 1000).toFixed(0)}k)
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2">
                        <div className="text-xs font-extrabold text-rose-300">🔴 สีคาลิเปอร์เบรก</div>
                        <div className="flex flex-wrap gap-1.5">
                          {CALIPER_COLORS.map((c) => (
                            <button
                              key={c.hex}
                              type="button"
                              onClick={() => onGarageAction({ kind: 'caliper', colorHex: c.hex, priceThb: c.priceThb, labelTh: c.labelTh })}
                              className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/15 text-[11px] font-bold text-white flex items-center gap-1.5 cursor-pointer"
                            >
                              <span className="w-3 h-3 rounded-full" style={{ backgroundColor: c.hex }} />
                              <span>{c.labelTh}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-3 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2">
                        <div className="text-xs font-extrabold text-amber-300">🪪 ประมูลป้ายทะเบียนสวย (฿25,000)</div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            maxLength={10}
                            value={plateInput}
                            onChange={(e) => setPlateInput(e.target.value)}
                            placeholder="เช่น BKK 9999"
                            className="flex-1 px-3 py-1.5 rounded-xl bg-black/50 border border-white/20 text-white font-mono-num text-xs font-bold uppercase focus:outline-none focus:border-amber-400"
                          />
                          <button
                            type="button"
                            onClick={() => onGarageAction({ kind: 'plate', text: plateInput, priceThb: 25000 })}
                            className="px-3 py-1.5 rounded-xl bg-amber-400 text-[#090d16] text-xs font-extrabold cursor-pointer"
                          >
                            เปลี่ยนป้าย
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* 2. GAS STATION & EV SUPERCHARGER */}
          {venue === 'gas_station' && activeVeh && (() => {
            const isEvCar = isVehicleElectricPowertrain(
              activeVeh.modelId,
              activeVeh.upgrades.engineSwap,
              activeVeh.nameTh
            );
            return (
            <div className="space-y-4">
              <div className={`rounded-2xl bg-gradient-to-br ${isEvCar ? 'from-cyan-950/65 to-slate-900 border-cyan-400/40' : 'from-amber-950/60 to-slate-900 border-amber-400/35'} border p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4`}>
                <div>
                  <div className="text-base font-extrabold text-white">
                    {isEvCar ? `⚡ EV Supercharger 250kW (${activeVeh.nameTh})` : `⛽ เบนซิน 95 พรีเมียม (${activeVeh.nameTh})`}
                  </div>
                  <div className="text-xs text-white/70 mt-1">
                    {isEvCar ? 'ระดับแบตเตอรี่ (SoC) ปัจจุบัน: ' : 'น้ำมันคงเหลือปัจจุบัน: '}
                    <span className={`font-mono-num font-extrabold ${isEvCar ? 'text-cyan-300' : 'text-amber-300'}`}>{Math.round(activeVeh.fuel)}%</span>
                  </div>
                  <div className="w-56 h-2.5 rounded-full bg-white/10 overflow-hidden mt-2">
                    <div className={`h-full ${isEvCar ? 'bg-cyan-400' : 'bg-amber-400'}`} style={{ width: `${Math.round(activeVeh.fuel)}%` }} />
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="gas-btn-refuel"
                  onClick={onRefuelVehicle}
                  className={`px-5 py-3 rounded-2xl ${isEvCar ? 'bg-cyan-400' : 'bg-amber-500'} text-[#090d16] font-extrabold text-sm active:scale-95 cursor-pointer shadow-lg`}
                >
                  {isEvCar ? '⚡ ชาร์จเต็ม 100%' : '⛽ เติมเต็มถัง 100%'}
                </button>
              </div>

              <div>
                <h3 className="text-xs font-extrabold text-cyan-300 mb-2">🥤 มินิมาร์ทเครื่องดื่ม & ของว่าง 24 ชม.</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {FOOD_CATALOG.filter((f) => f.categoryId === 'cafe' || f.categoryId === 'street')
                    .slice(0, 8)
                    .map((item) => (
                      <button
                        key={item.foodId}
                        type="button"
                        onClick={() => onEatFood(item.foodId)}
                        className="p-3 rounded-2xl bg-white/5 border border-white/10 hover:border-cyan-400/40 flex items-center justify-between text-left cursor-pointer active:scale-[0.99]"
                      >
                        <div>
                          <div className="text-xs font-bold text-white">{item.nameTh}</div>
                          <div className="text-[10px] text-white/60">
                            อิ่ม +{item.hungerRestore} · พลัง +{item.energyRestore} · 💧 คลายหิวน้ำ
                          </div>
                        </div>
                        <span className="text-xs font-mono-num font-extrabold text-emerald-300 shrink-0">
                          ฿{item.priceThb.toLocaleString('th-TH')}
                        </span>
                      </button>
                    ))}
                </div>
              </div>
            </div>
            );
          })()}

          {/* 3. HOSPITAL */}
          {venue === 'hospital' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-2xl bg-white/5 border border-white/10 p-3">
                  <div className="text-[10px] text-white/60">สุขภาพ (HP)</div>
                  <div className="text-lg font-extrabold font-mono-num text-emerald-400">{Math.round(state.stats.health)}%</div>
                </div>
                <div className="rounded-2xl bg-white/5 border border-white/10 p-3">
                  <div className="text-[10px] text-white/60">อาการบาดเจ็บ</div>
                  <div className="text-lg font-extrabold font-mono-num text-rose-400">{Math.round(state.stats.injury ?? 0)}%</div>
                </div>
                <div className="rounded-2xl bg-white/5 border border-white/10 p-3">
                  <div className="text-[10px] text-white/60">ความเครียด / Tilt</div>
                  <div className="text-lg font-extrabold font-mono-num text-amber-300">
                    {Math.round(state.stats.stress)}% / {Math.round(state.stats.tilt)}%
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl bg-emerald-950/35 border border-emerald-400/35 p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="text-sm font-extrabold text-white">🩺 แผนกฉุกเฉิน & รักษาบาดแผล</div>
                    <p className="text-xs text-white/70 mt-1">ฟื้นฟู HP เต็ม 100%, รักษาอาการบาดเจ็บจากการชน/ต่อยเหลือ 0% และเพิ่มพลังงาน</p>
                  </div>
                  <button
                    type="button"
                    data-testid="hospital-btn-heal"
                    onClick={() => onHospitalService('heal')}
                    className="w-full py-2.5 rounded-xl bg-emerald-500 text-[#090d16] font-extrabold text-xs cursor-pointer active:scale-95"
                  >
                    เข้ารับการรักษา · ฿2,800
                  </button>
                </div>

                <div className="rounded-2xl bg-indigo-950/40 border border-indigo-400/35 p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="text-sm font-extrabold text-white">🧠 คลินิกจิตเวช & ล้างอาการหัวร้อน VIP</div>
                    <p className="text-xs text-white/70 mt-1">รีเซ็ตความเครียด (Stress) และอาการหัวร้อนจากตลาด/คาสิโน (Tilt) เหลือ 0% ทันที</p>
                  </div>
                  <button
                    type="button"
                    data-testid="hospital-btn-therapy"
                    onClick={() => onHospitalService('therapy')}
                    className="w-full py-2.5 rounded-xl bg-indigo-500 text-white font-extrabold text-xs cursor-pointer active:scale-95"
                  >
                    เข้าบำบัด VIP · ฿4,200
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 4. UNIVERSITY & CITY LIBRARY */}
          {venue === 'university' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setUniTab('courses')}
                  className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                    uniTab === 'courses' ? 'bg-indigo-500 text-white' : 'bg-white/5 text-white/75 border border-white/10'
                  }`}
                >
                  🎓 หลักสูตร & สอบรับปริญญา
                </button>
                <button
                  type="button"
                  onClick={() => setUniTab('library')}
                  className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                    uniTab === 'library' ? 'bg-cyan-400 text-[#090d16]' : 'bg-white/5 text-white/75 border border-white/10'
                  }`}
                >
                  📚 ห้องสมุดเมือง (อ่านหนังสือเร่งวันเรียน)
                </button>
              </div>

              {uniTab === 'library' ? (
                <div className="space-y-2.5">
                  <div className="text-xs text-cyan-200 bg-cyan-950/40 border border-cyan-400/30 rounded-xl px-3.5 py-2.5">
                    📚 อ่านหนังสือที่ห้องสมุดเมืองเพิ่มความฉลาด (Smarts), เพิ่ม GPA +0.12 และช่วยเร่งระยะเวลาเรียนมหาลัย +1 วันต่อรอบ!
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {LIBRARY_STUDY_TOPICS.map((topic) => (
                      <div
                        key={topic.topicId}
                        className="p-3.5 rounded-2xl bg-white/5 border border-white/10 flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-extrabold text-white">{topic.icon} {topic.titleTh}</div>
                          <div className="text-[10px] text-white/65 mt-0.5">
                            ฉลาด +{topic.smartsGain} · ใช้พลัง -{topic.energyCost} · เร่งวันเรียน +1 วัน
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onStudyLibrary(topic.topicId)}
                          className="w-full py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[#090d16] font-extrabold text-xs cursor-pointer"
                        >
                          {topic.feeThb > 0 ? `เข้าอ่าน · ฿${topic.feeThb.toLocaleString('th-TH')}` : 'เข้าอ่านฟรี!'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {state.uniEnrollment ? (
                    <div className="rounded-2xl bg-gradient-to-br from-indigo-950 to-slate-900 border border-indigo-400/45 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-[11px] text-indigo-300 font-bold">กำลังศึกษาอยู่ในหลักสูตร</div>
                          <div className="text-base font-extrabold text-white">{state.uniEnrollment.nameTh}</div>
                        </div>
                        <div className="text-right font-mono-num">
                          <div className="text-xs text-white/60">เกรดเฉลี่ย GPA</div>
                          <div className="text-lg font-black text-amber-300">{state.uniEnrollment.gpa.toFixed(2)}</div>
                        </div>
                      </div>
                      <div className="text-xs text-white/80 flex flex-wrap gap-3">
                        <span>
                          เข้าเรียนแล้ว <span className="font-mono-num font-bold text-cyan-300">{state.uniEnrollment.classesAttended}/{state.uniEnrollment.classesRequired}</span> คาบ
                        </span>
                        <span>
                          ระยะเวลาเรียน{' '}
                          <span className="font-mono-num font-bold text-emerald-300">
                            {Math.max(0, state.day - (state.uniEnrollment.enrolledDay ?? state.day))}/{state.uniEnrollment.minDaysRequired ?? 2} วัน
                          </span>
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          data-testid="uni-btn-attend"
                          onClick={onAttendClass}
                          className="py-2.5 rounded-xl bg-cyan-500 text-[#090d16] font-extrabold text-xs cursor-pointer active:scale-95"
                        >
                          📚 เข้าเลกเชอร์ (+1 คาบ · +ฉลาด)
                        </button>
                        <button
                          type="button"
                          data-testid="uni-btn-exam"
                          onClick={() => {
                            const enr = state.uniEnrollment;
                            if (!enr) return;
                            const elapsed = enr.enrolledDay != null ? state.day - enr.enrolledDay : enr.minDaysRequired ?? 0;
                            if (enr.classesAttended < enr.classesRequired || elapsed < (enr.minDaysRequired ?? 0)) {
                              onTakeExam();
                              return;
                            }
                            setExamAnswers({});
                            setExamFeedback(null);
                            setExamOpen((prev) => !prev);
                          }}
                          className="py-2.5 rounded-xl bg-amber-400 text-[#090d16] font-extrabold text-xs cursor-pointer active:scale-95"
                        >
                          📝 {examOpen ? 'ซ่อนข้อสอบปลายภาค' : 'สอบปลายภาครับปริญญา (3 ข้อ)'}
                        </button>
                      </div>
                      {examOpen && state.uniEnrollment && (() => {
                        const questions = getDegreeExamQuestions(state.uniEnrollment.degreeId);
                        const answeredAll = questions.every((_, i) => typeof examAnswers[i] === 'number');
                        return (
                          <div
                            data-testid="uni-inline-exam"
                            className="mt-3 p-3.5 rounded-2xl bg-slate-950/90 border border-amber-400/40 space-y-3"
                          >
                            <div className="text-xs font-extrabold text-amber-300">
                              📝 ข้อสอบปลายภาค: {state.uniEnrollment.nameTh} (ตอบถูก ≥ 2/3 ข้อจึงผ่าน)
                            </div>
                            {questions.map((q, qi) => (
                              <div key={q.id} className="space-y-1.5">
                                <div className="text-[11px] font-bold text-white">
                                  {qi + 1}. {q.questionTh}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                  {q.options.map((opt, oi) => (
                                    <button
                                      key={opt}
                                      type="button"
                                      onClick={() => setExamAnswers((prev) => ({ ...prev, [qi]: oi }))}
                                      className={`text-left px-2.5 py-1.5 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                                        examAnswers[qi] === oi
                                          ? 'bg-cyan-500/30 border-cyan-300 text-cyan-100'
                                          : 'bg-white/5 border-white/10 text-white/80 hover:bg-white/10'
                                      }`}
                                    >
                                      {opt}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ))}
                            {examFeedback && (
                              <div className="text-[11px] font-bold text-rose-300 bg-rose-950/50 border border-rose-400/30 px-3 py-2 rounded-xl">
                                {examFeedback}
                              </div>
                            )}
                            <button
                              type="button"
                              disabled={!answeredAll}
                              onClick={() => {
                                const correct = questions.reduce(
                                  (sum, q, i) => sum + (examAnswers[i] === q.correctIndex ? 1 : 0),
                                  0
                                );
                                if (correct >= 2) {
                                  setExamOpen(false);
                                  setExamFeedback(null);
                                  onTakeExam();
                                } else {
                                  setExamFeedback(`ตอบถูก ${correct}/${questions.length} ข้อ — ต้องตอบถูกอย่างน้อย 2 ข้อ ลองทบทวนแล้วส่งใหม่!`);
                                }
                              }}
                              className="w-full py-2.5 rounded-xl bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-400 text-[#090d16] font-extrabold text-xs cursor-pointer"
                            >
                              ส่งข้อสอบปลายภาค
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  ) : (
                    <div className="text-xs text-white/70 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5">
                      เลือกสมัครหลักสูตรปริญญาด้านล่างเพื่อเข้าเรียนเก็บคาบ ทำ GPA และเรียนครบจำนวนวันจริง (อ่านหนังสือห้องสมุดช่วยเร่งวันเรียนได้!)
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {UNIVERSITY_COURSES.map((course) => {
                      const graduated = state.degrees.includes(course.degreeId);
                      return (
                        <div
                          key={course.degreeId}
                          className="p-3.5 rounded-2xl bg-white/5 border border-white/10 flex flex-col justify-between gap-2"
                        >
                          <div>
                            <div className="text-xs font-extrabold text-white">{course.titleTh}</div>
                            <div className="text-[10px] text-white/60 mt-0.5">
                              ฉลาด +{course.smartsGain} · บารมี +{course.reputationGain} · {course.classesRequired} คาบ / {course.minDaysRequired} วัน
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={graduated || Boolean(state.uniEnrollment)}
                            onClick={() => onEnrollDegree(course.degreeId, course.titleTh, course.tuitionThb)}
                            className="w-full py-2 rounded-xl bg-indigo-500/80 hover:bg-indigo-500 disabled:bg-white/10 disabled:text-white/40 text-white font-extrabold text-xs cursor-pointer active:scale-95"
                          >
                            {graduated ? '🎓 เรียนจบแล้ว' : `ลงทะเบียน · ฿${course.tuitionThb.toLocaleString('th-TH')}`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* 5. SUPERCAR SHOWROOM */}
          {venue === 'vehicles' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['all', 'ทั้งหมด'],
                    ['supercar', 'Supercar'],
                    ['jdm', 'JDM / Coupe'],
                    ['ev', 'EV ไฟฟ้า'],
                    ['suv', 'SUV / กระบะ'],
                    ['bike', 'มอเตอร์ไซค์'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setVehFilter(k)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      vehFilter === k ? 'bg-cyan-500 text-[#090d16]' : 'bg-white/5 text-white/75 border border-white/10'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredVehicles.map((v) => {
                  const owned = ownedModelIds.has(v.modelId);
                  return (
                    <div
                      key={v.modelId}
                      className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded-full shrink-0 border border-white/40" style={{ backgroundColor: v.colorHex }} />
                          <span className="text-xs font-extrabold text-white truncate">{v.nameTh}</span>
                        </div>
                        <div className="text-[10px] text-white/60 font-mono-num mt-0.5">
                          {Math.round(v.topSpeed * 3.6)} KM/H · Drip +{v.looksBonus}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onBuyOrSelectVehicle(v)}
                        className={`px-3 py-2 rounded-xl text-[11px] font-extrabold shrink-0 cursor-pointer active:scale-95 ${
                          owned ? 'bg-emerald-500/25 border border-emerald-400 text-emerald-200' : 'bg-amber-400 text-[#090d16]'
                        }`}
                      >
                        {owned ? 'เรียกขับ' : `฿${v.priceThb.toLocaleString('th-TH')}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 6. STREET FOOD MARKET */}
          {venue === 'food' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {FOOD_CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setFoodCat(c.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      foodCat === c.id ? 'bg-amber-400 text-[#090d16]' : 'bg-white/5 text-white/75 border border-white/10'
                    }`}
                  >
                    {c.icon} {c.labelTh}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredFoods.map((item) => (
                  <button
                    key={item.foodId}
                    type="button"
                    onClick={() => onEatFood(item.foodId)}
                    className="p-3 rounded-2xl bg-white/5 border border-white/10 hover:border-amber-400/50 flex items-center justify-between text-left cursor-pointer active:scale-[0.99]"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{item.nameTh}</div>
                      <div className="text-[10px] text-white/60">
                        อิ่ม +{item.hungerRestore} · พลัง +{item.energyRestore} · สุข +{item.happinessDelta}
                      </div>
                    </div>
                    <span className="text-xs font-mono-num font-extrabold text-emerald-300 shrink-0">
                      ฿{item.priceThb.toLocaleString('th-TH')}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 7. SPECIALTY CAFÉ 3D MENU */}
          {venue === 'cafe_menu' && (
            <div className="space-y-3">
              <div className="rounded-xl bg-amber-950/35 border border-amber-400/30 px-3.5 py-2 text-xs text-amber-200">
                ☕ บาริสต้า Roast Neon เสิร์ฟกาแฟสเปเชียลตี้ ชาเขียวอุจิ และเมนูเฮลท์ตี้เติมพลัง+ความชุ่มชื้นทันที
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {FOOD_CATALOG.filter((f) => f.categoryId === 'cafe' || f.categoryId === 'healthy').map((item) => (
                  <button
                    key={item.foodId}
                    type="button"
                    onClick={() => onEatFood(item.foodId)}
                    className="p-3 rounded-2xl bg-white/5 border border-white/10 hover:border-amber-400/50 flex items-center justify-between text-left cursor-pointer active:scale-[0.99]"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{item.nameTh}</div>
                      <div className="text-[10px] text-white/60">
                        อิ่ม +{item.hungerRestore} · พลัง +{item.energyRestore} · สุข +{item.happinessDelta}
                      </div>
                    </div>
                    <span className="text-xs font-mono-num font-extrabold text-amber-300 shrink-0">
                      ฿{item.priceThb.toLocaleString('th-TH')}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 8. 7-24 CONVENIENCE STORE */}
          {venue === 'convenience_724' && (
            <div className="space-y-3">
              <div className="rounded-xl bg-emerald-950/35 border border-emerald-400/30 px-3.5 py-2 text-xs text-emerald-200">
                🏪 เวลคัมทู 7-24 สยาม! เมนูอิ่มเร็วอุ่นร้อน &amp; น้ำดื่มประหยัด ฿20 – ฿120
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {FOOD_CATALOG.filter((f) => f.priceThb <= 120).map((item) => (
                  <button
                    key={item.foodId}
                    type="button"
                    onClick={() => onEatFood(item.foodId)}
                    className="p-3 rounded-2xl bg-white/5 border border-white/10 hover:border-emerald-400/50 flex items-center justify-between text-left cursor-pointer active:scale-[0.99]"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{item.nameTh}</div>
                      <div className="text-[10px] text-white/60">
                        อิ่ม +{item.hungerRestore} · พลัง +{item.energyRestore} · สุข +{item.happinessDelta}
                      </div>
                    </div>
                    <span className="text-xs font-mono-num font-extrabold text-emerald-300 shrink-0">
                      ฿{item.priceThb.toLocaleString('th-TH')}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 9. GRAND SIAM 5-STAR HOTEL SUITES */}
          {venue === 'hotel_suite' && (
            <div className="space-y-3">
              <div className="rounded-xl bg-indigo-950/40 border border-indigo-400/30 px-3.5 py-2 text-xs text-indigo-200">
                🏨 แผนกต้อนรับ Grand Siam 5-Star Hotel — เลือกระดับห้องพักเพื่อฟื้นฟูร่างกายและความหรูหราเหนือระดับ
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  {
                    tier: 'standard' as const,
                    nameTh: 'Deluxe City Room',
                    priceThb: 1500,
                    badge: 'STANDARD 5★',
                    perksTh: 'ฟื้น HP / Energy / Comfort เต็ม 100% + คลายเครียด 0%',
                  },
                  {
                    tier: 'executive' as const,
                    nameTh: 'Executive Sky Suite',
                    priceThb: 4500,
                    badge: 'EXECUTIVE VIP',
                    perksTh: 'ฟื้นครบ 8 ค่า (อิ่ม/น้ำ/สะอาด/ขับถ่าย/สนุก) 100% + ความสุข +20',
                  },
                  {
                    tier: 'presidential' as const,
                    nameTh: 'Presidential Penthouse',
                    priceThb: 12000,
                    badge: 'VVIP ROYAL',
                    perksTh: 'ฟื้นครบ 8 ค่า 100% + ความสุข 100% + ชื่อเสียง +4',
                  },
                ].map((room) => (
                  <div
                    key={room.tier}
                    className="rounded-2xl bg-white/5 border border-amber-400/30 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <span className="inline-block px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[10px] font-black">
                        {room.badge}
                      </span>
                      <div className="text-sm font-black text-white">{room.nameTh}</div>
                      <p className="text-[11px] text-white/70 leading-relaxed">{room.perksTh}</p>
                    </div>
                    <button
                      type="button"
                      data-testid={`hotel-checkin-${room.tier}`}
                      disabled={state.cashThb < room.priceThb || !onHotelCheckIn}
                      onClick={() => onHotelCheckIn?.(room.tier, room.priceThb)}
                      className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-[#090d16] text-xs font-extrabold cursor-pointer active:scale-95"
                    >
                      เช็คอิน ฿{room.priceThb.toLocaleString('th-TH')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
