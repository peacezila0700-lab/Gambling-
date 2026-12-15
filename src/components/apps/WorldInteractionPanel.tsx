import React, { useState } from 'react';
import {
  Briefcase,
  Car,
  CheckCircle2,
  Fuel,
  Home,
  Paintbrush,
  Shirt,
  ShoppingBag,
  Sparkles,
  Utensils,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { HousingTier, LifeSimState, VehicleItem } from '../../sim/types';
import {
  buyMartItem,
  buyNewHomeTier,
  buyOrEquipOutfit,
  consumeInventoryItem,
  DINER_MENU,
  HOME_TIERS,
  MART_ITEMS,
  orderDinerDish,
  OUTFIT_CATALOG,
  performOfficeShiftWork,
  refuelActiveVehicle,
  repairActiveVehicle,
  SHOWROOM_VEHICLES,
  ShowroomCarDef,
  tuneActiveVehicle,
} from '../../sim/worldSimEngine';
import { formatUsd } from '../../sim/storage';
import { worldAudio } from '../../game/worldAudio';

export type InteractionPanelKind =
  | null
  | { type: 'diner_counter' }
  | { type: 'mart_counter' }
  | { type: 'home_wardrobe' }
  | { type: 'home_fridge' }
  | { type: 'gas_garage' }
  | { type: 'showroom_car'; carIndex: number }
  | { type: 'office_desk' };

interface WorldInteractionPanelProps {
  panel: Exclude<InteractionPanelKind, null>;
  state: LifeSimState;
  activeVehicle: VehicleItem;
  onUpdateState: React.Dispatch<React.SetStateAction<LifeSimState>>;
  onClose: () => void;
  onStartDinerEatAnim: () => void;
  onStartOfficeWorkAnim: () => void;
  onStartTestDrive: (car: ShowroomCarDef) => void;
  onOpenTrading: () => void;
  onToast: (msg: string) => void;
}

const PAINT_SWATCHES = [
  { name: 'น้ำเงินซิ่ง', hex: '#0284c7' },
  { name: 'แดงเฟอร์รารี่', hex: '#dc2626' },
  { name: 'ดำด้าน VIP', hex: '#18181b' },
  { name: 'ทองมหาเศรษฐี', hex: '#d4af37' },
  { name: 'เขียวมรกต', hex: '#10b981' },
  { name: 'ขาวมุก', hex: '#e2e8f0' },
  { name: 'ม่วงนีออน', hex: '#9333ea' },
];

const OFFICE_TASKS = [
  {
    q: 'รายงานงบไตรมาสพบต้นทุนเซิร์ฟเวอร์พุ่ง +35% ควรเลือกข้อไหน?',
    options: [
      { label: 'ย้ายงาน Batch ไปช่วงกลางคืน & ปรับ Auto-scale (ประหยัด 28%)', score: 100 },
      { label: 'ปิดระบบแจ้งเตือนทั้งหมดเพื่อลดโหลด', score: 45 },
      { label: 'ขออนุมัติงบเพิ่มโดยไม่วิเคราะห์สาเหตุ', score: 60 },
    ],
  },
  {
    q: 'ลูกค้ารายใหญ่แจ้งพบความหน่วงในระบบเทรดช่วงตลาดเปิด คุณจะทำอย่างไร?',
    options: [
      { label: 'สลับไปใช้ Cluster สำรอง + แจ้งอัปเดตลูกค้าอย่างโปร่งใส', score: 100 },
      { label: 'รอให้ตลาดปิดก่อนค่อยตรวจสอบ', score: 40 },
    ],
  },
];

export const WorldInteractionPanel: React.FC<WorldInteractionPanelProps> = ({
  panel,
  state,
  activeVehicle,
  onUpdateState,
  onClose,
  onStartDinerEatAnim,
  onStartOfficeWorkAnim,
  onStartTestDrive,
  onOpenTrading,
  onToast,
}) => {
  const [wardrobeTab, setWardrobeTab] = useState<'outfit' | 'home'>('outfit');
  const [selectedPaint, setSelectedPaint] = useState<string>(PAINT_SWATCHES[0].hex);
  const [officeStep, setOfficeStep] = useState<number>(0);
  const [officeScoreSum, setOfficeScoreSum] = useState<number>(0);

  const handleOrderDiner = (dishId: string) => {
    const res = orderDinerDish(state, dishId, 0);
    onUpdateState(res.state);
    onToast(res.message);
    if (res.dish) {
      onStartDinerEatAnim();
      onClose();
    }
  };

  const handleBuyMart = (itemId: string) => {
    const res = buyMartItem(state, itemId);
    onUpdateState(res.state);
    worldAudio.playCashRegister();
    onToast(res.message);
  };

  const handleEatBag = (itemId: string) => {
    const res = consumeInventoryItem(state, itemId);
    onUpdateState(res.state);
    worldAudio.playEatBite();
    onToast(res.message);
  };

  const handleBuyShowroomCar = (car: ShowroomCarDef) => {
    if (state.cash < car.price) {
      onToast(`เงินสดไม่พอซื้อ ${car.nameTh} (ต้องการ ${formatUsd(car.price)})`);
      return;
    }
    const newVeh: VehicleItem = {
      id: `veh_${Date.now().toString(36)}`,
      modelId: car.modelId,
      nameTh: car.nameTh,
      colorHex: car.colorHex,
      topSpeed: car.topSpeed,
      value: car.price,
      stolen: false,
      fuel: 100,
      health: 100,
      hasSpoiler: car.bodyStyle === 'supercar' || car.bodyStyle === 'coupe',
      nitroLevel: 0,
      hotCar: false,
    };
    onUpdateState((prev) => ({
      ...prev,
      cash: prev.cash - car.price,
      vehicles: [...prev.vehicles, newVeh],
      activeVehicleId: newVeh.id,
      stats: {
        ...prev.stats,
        looks: Math.min(100, prev.stats.looks + Math.round(car.looksBonus * 0.4)),
        reputation: Math.min(100, prev.stats.reputation + 6),
        happiness: Math.min(100, prev.stats.happiness + 18),
      },
    }));
    worldAudio.playCashRegister();
    onToast(`ซื้อรถ "${car.nameTh}" เรียบร้อยแล้ว! รถจอดรออยู่หน้าถนนเมือง 3D`);
    onClose();
  };

  const handleAnswerOffice = (score: number) => {
    const nextSum = officeScoreSum + score;
    if (officeStep + 1 < OFFICE_TASKS.length) {
      setOfficeScoreSum(nextSum);
      setOfficeStep(officeStep + 1);
    } else {
      const avg = Math.round(nextSum / OFFICE_TASKS.length);
      const res = performOfficeShiftWork(state, avg);
      onUpdateState(res.state);
      onToast(res.message);
      if (res.pay > 0) {
        worldAudio.playCashRegister();
        onStartOfficeWorkAnim();
      }
      onClose();
    }
  };

  return (
    <div
      data-testid="world-interaction-panel"
      className="fixed inset-0 z-35 flex items-center justify-center bg-[#06090e]/78 p-3 pt-18"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg max-h-[82vh] flex flex-col rounded-2xl bg-[#0e1522] border border-white/15 shadow-2xl overflow-hidden text-[#f1f5f9]">
        {/* Header */}
        <div className="shrink-0 bg-[#141e30] px-4 py-3 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2 font-extrabold text-sm text-[#fde68a]">
            {panel.type === 'diner_counter' && (
              <>
                <Utensils className="w-4 h-4 text-amber-400" />
                <span>เมนูร้านอาหาร & คาเฟ่ (สั่งแล้วนั่งโต๊ะกิน 3D)</span>
              </>
            )}
            {panel.type === 'mart_counter' && (
              <>
                <ShoppingBag className="w-4 h-4 text-emerald-400" />
                <span>ร้านสะดวกซื้อ 24 ชม. (ซื้อเก็บใส่กระเป๋า)</span>
              </>
            )}
            {panel.type === 'home_wardrobe' && (
              <>
                <Shirt className="w-4 h-4 text-fuchsia-400" />
                <span>ตู้เสื้อผ้า (ลดค่า Heat) & อัปเกรดบ้าน 5 ระดับ</span>
              </>
            )}
            {panel.type === 'home_fridge' && (
              <>
                <Utensils className="w-4 h-4 text-sky-400" />
                <span>ตู้เย็น & กระเป๋าอาหารของคุณ</span>
              </>
            )}
            {panel.type === 'gas_garage' && (
              <>
                <Wrench className="w-4 h-4 text-cyan-400" />
                <span>ปั๊มน้ำมัน & อู่แต่งรถ Pay & Spray</span>
              </>
            )}
            {panel.type === 'showroom_car' && (
              <>
                <Car className="w-4 h-4 text-rose-400" />
                <span>โชว์รูมรถ 3D · ข้อมูลรถ & ทดลองขับ</span>
              </>
            )}
            {panel.type === 'office_desk' && (
              <>
                <Briefcase className="w-4 h-4 text-emerald-400" />
                <span>โต๊ะทำงาน Wall St. Tower</span>
              </>
            )}
          </div>
          <button
            type="button"
            data-testid="btn-close-interaction"
            onClick={onClose}
            className="w-7 h-7 rounded-lg bg-white/10 hover:bg-rose-600 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {/* 1. DINER COUNTER */}
          {panel.type === 'diner_counter' && (
            <>
              <p className="text-xs text-[#94a3b8]">
                เลือกเมนูที่ต้องการ — ตัวละครของคุณจะเดินไปนั่งที่โต๊ะอาหารพร้อมจานอาหาร 3D และแอนิเมชันรับประทานจริง!
              </p>
              <div className="space-y-2">
                {DINER_MENU.map((dish) => (
                  <div
                    key={dish.id}
                    className="p-3 rounded-xl bg-[#152033] border border-white/10 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-white">{dish.nameTh}</div>
                      <div className="text-[11px] text-[#94a3b8]">{dish.descTh}</div>
                      <div className="text-[11px] text-emerald-300 mt-0.5 font-mono-num">
                        🍜+{dish.hungerRestore}% · ⚡+{dish.energyRestore}% · 😊+{dish.happinessDelta}%
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid={`diner-order-${dish.id}`}
                      onClick={() => handleOrderDiner(dish.id)}
                      className="px-3 py-2 rounded-xl bg-[#d4af37] hover:bg-[#e5c252] text-[#0b0f15] text-xs font-extrabold shrink-0 cursor-pointer"
                    >
                      สั่ง (${dish.cost})
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* 2. 24H MART */}
          {panel.type === 'mart_counter' && (
            <div className="space-y-2">
              <p className="text-xs text-[#94a3b8]">
                ซื้ออาหารและเครื่องดื่มพกติดกระเป๋า กดกินได้ทันทีจากมือถือหรือที่ตู้เย็นบ้าน
              </p>
              {MART_ITEMS.map((item) => (
                <div
                  key={item.itemId}
                  className="p-3 rounded-xl bg-[#152033] border border-white/10 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold text-white">{item.nameTh}</div>
                    <div className="text-[11px] text-[#94a3b8]">{item.descTh}</div>
                    <div className="text-[11px] text-sky-300 mt-0.5 font-mono-num">
                      🍜+{item.hungerRestore}% · ⚡+{item.energyRestore}%
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleBuyMart(item.itemId)}
                    className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shrink-0 cursor-pointer"
                  >
                    ซื้อ (${item.price})
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* 3. HOME FRIDGE / BAG */}
          {panel.type === 'home_fridge' && (
            <div className="space-y-2">
              {state.inventory.length === 0 ? (
                <div className="p-5 rounded-xl bg-[#152033] text-center text-xs text-[#94a3b8]">
                  ตู้เย็นและกระเป๋าว่างเปล่า — ลองเดินไปซื้อของที่ร้านสะดวกซื้อ 24 ชม. หรือสั่งอาหารผ่านมือถือ!
                </div>
              ) : (
                state.inventory.map((item) => (
                  <div
                    key={item.itemId}
                    className="p-3 rounded-xl bg-[#152033] border border-white/10 flex items-center justify-between"
                  >
                    <div>
                      <div className="text-sm font-bold text-white">
                        {item.nameTh} <span className="text-amber-300">x{item.qty}</span>
                      </div>
                      <div className="text-[11px] text-[#94a3b8]">
                        🍜+{item.hungerRestore}% · ⚡+{item.energyRestore}%
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleEatBag(item.itemId)}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                    >
                      กิน/ดื่ม
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 4. HOME WARDROBE & 5-TIER HOUSING UPGRADES */}
          {panel.type === 'home_wardrobe' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setWardrobeTab('outfit')}
                  className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                    wardrobeTab === 'outfit' ? 'bg-fuchsia-600 text-white' : 'bg-[#152033] text-[#94a3b8]'
                  }`}
                >
                  <Shirt className="w-4 h-4" /> เสื้อผ้า (Heat: {state.crime.heatLevel ?? 0}%)
                </button>
                <button
                  type="button"
                  onClick={() => setWardrobeTab('home')}
                  className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                    wardrobeTab === 'home' ? 'bg-amber-500 text-[#0b0f15]' : 'bg-[#152033] text-[#94a3b8]'
                  }`}
                >
                  <Home className="w-4 h-4" /> ซื้อบ้าน 5 ระดับ (Lv.{state.housingTier})
                </button>
              </div>

              {wardrobeTab === 'outfit' ? (
                <div className="space-y-2">
                  {OUTFIT_CATALOG.map((o) => {
                    const owned = state.outfit.ownedOutfitIds.includes(o.id);
                    const equipped = state.outfit.id === o.id;
                    return (
                      <div
                        key={o.id}
                        className="p-2.5 rounded-xl bg-[#152033] border border-white/10 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-7 h-7 rounded-full border-2 border-white/30 shrink-0"
                            style={{
                              background: `linear-gradient(135deg, ${o.shirtHex} 55%, ${o.secondaryHex} 55%)`,
                            }}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="px-1.5 py-0.5 rounded bg-fuchsia-950 text-fuchsia-300 text-[9px] font-extrabold shrink-0">
                                {o.brandTh}
                              </span>
                              <span className="text-xs font-bold text-white truncate">{o.nameTh}</span>
                            </div>
                            <div className="text-[11px] text-[#94a3b8] truncate">
                              เสน่ห์ +{o.looksBonus} · {o.descTh}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={equipped}
                          onClick={() => {
                            const res = buyOrEquipOutfit(state, o.id);
                            onUpdateState(res.state);
                            worldAudio.playCashRegister();
                            onToast(res.message);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 cursor-pointer ${
                            equipped
                              ? 'bg-emerald-900/60 text-emerald-300'
                              : 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white'
                          }`}
                        >
                          {equipped ? 'กำลังใส่' : owned ? 'สวมชุด' : formatUsd(o.price)}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2">
                  {HOME_TIERS.map((h) => {
                    const current = state.housingTier === h.tier;
                    const unlocked = state.housingTier >= h.tier;
                    return (
                      <div
                        key={h.tier}
                        className="p-3 rounded-xl bg-[#152033] border border-white/10 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-extrabold text-amber-200">
                            ระดับ {h.tier}: {h.nameTh}
                          </div>
                          <div className="text-[11px] text-[#94a3b8]">{h.descTh}</div>
                        </div>
                        <button
                          type="button"
                          disabled={unlocked}
                          onClick={() => {
                            const res = buyNewHomeTier(state, h.tier as HousingTier);
                            onUpdateState(res.state);
                            worldAudio.playCashRegister();
                            onToast(res.message);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-extrabold shrink-0 cursor-pointer ${
                            current
                              ? 'bg-amber-500/20 text-amber-300'
                              : unlocked
                              ? 'bg-white/10 text-[#94a3b8]'
                              : 'bg-amber-500 hover:bg-amber-400 text-[#0b0f15]'
                          }`}
                        >
                          {current ? 'บ้านปัจจุบัน' : unlocked ? 'อัปเกรดแล้ว' : formatUsd(h.price)}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 5. GAS STATION & CUSTOM TUNING GARAGE */}
          {panel.type === 'gas_garage' && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-[#152033] border border-white/10 text-xs flex items-center justify-between">
                <div>
                  <div className="font-extrabold text-white">{activeVehicle.nameTh}</div>
                  <div className="text-[#94a3b8] mt-0.5 font-mono-num">
                    ⛽ น้ำมัน {Math.round(activeVehicle.fuel ?? 100)}% · 🔧 สภาพ{' '}
                    {Math.round(activeVehicle.health ?? 100)}% · ⚡ ไนตรัส Lv.{activeVehicle.nitroLevel ?? 0}
                  </div>
                </div>
                <span
                  className="w-7 h-7 rounded-full border-2 border-white/40"
                  style={{ backgroundColor: activeVehicle.colorHex }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const res = refuelActiveVehicle(state);
                    onUpdateState(res.state);
                    worldAudio.playCashRegister();
                    onToast(res.message);
                  }}
                  className="p-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Fuel className="w-4 h-4" /> เติมน้ำมันเต็มถัง
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const res = repairActiveVehicle(state);
                    onUpdateState(res.state);
                    worldAudio.playCashRegister();
                    onToast(res.message);
                  }}
                  className="p-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Wrench className="w-4 h-4" /> ซ่อมตัวถัง 100%
                </button>
              </div>

              {/* Paint & Clear Wanted/Heat */}
              <div className="p-3 rounded-xl bg-[#152033] border border-white/10 space-y-2">
                <div className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                  <Paintbrush className="w-3.5 h-3.5" /> พ่นสีรถใหม่ & ล้างดาวตำรวจ Pay & Spray ($600)
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {PAINT_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      onClick={() => setSelectedPaint(sw.hex)}
                      title={sw.name}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                        selectedPaint === sw.hex ? 'border-white scale-110' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const res = tuneActiveVehicle(state, 'paint', selectedPaint);
                    onUpdateState(res.state);
                    worldAudio.playCashRegister();
                    onToast(res.message);
                  }}
                  className="w-full py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  พ่นสีใหม่ + ลบดาว & ค่า Heat (-$600)
                </button>
              </div>

              {/* Spoiler & Nitro */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const res = tuneActiveVehicle(state, 'spoiler');
                    onUpdateState(res.state);
                    worldAudio.playCashRegister();
                    onToast(res.message);
                  }}
                  className="p-2.5 rounded-xl bg-[#1b273c] hover:bg-[#253552] border border-white/15 text-xs font-bold text-white flex flex-col items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>สปอยเลอร์คาร์บอน</span>
                  <span className="text-[10px] text-amber-300">$1,400 (+2 ความเร็ว)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const res = tuneActiveVehicle(state, 'nitro');
                    onUpdateState(res.state);
                    worldAudio.playCashRegister();
                    onToast(res.message);
                  }}
                  className="p-2.5 rounded-xl bg-[#1b273c] hover:bg-[#253552] border border-white/15 text-xs font-bold text-white flex flex-col items-center gap-1 cursor-pointer"
                >
                  <Zap className="w-4 h-4 text-sky-400" />
                  <span>อัปเกรดไนตรัส (Shift)</span>
                  <span className="text-[10px] text-sky-300">
                    {(activeVehicle.nitroLevel ?? 0) >= 2
                      ? 'MAX Lv.2'
                      : (activeVehicle.nitroLevel ?? 0) === 0
                      ? '$2,800 (Lv.1)'
                      : '$6,500 (Lv.2)'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* 6. 3D SHOWROOM CAR INSPECT / TEST DRIVE / BUY */}
          {panel.type === 'showroom_car' && (() => {
            const car = SHOWROOM_VEHICLES[panel.carIndex] ?? SHOWROOM_VEHICLES[0];
            return (
              <div className="space-y-3">
                <div className="p-4 rounded-xl bg-[#152033] border border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-base font-extrabold text-white">{car.nameTh}</div>
                      <div className="text-xs text-amber-300">{car.categoryTh}</div>
                    </div>
                    <span
                      className="w-8 h-8 rounded-full border-2 border-white/40"
                      style={{ backgroundColor: car.colorHex }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2 text-center font-mono-num">
                    <div className="p-2 rounded-lg bg-[#0d1522]">
                      <div className="text-[10px] text-[#94a3b8]">Top Speed</div>
                      <div className="text-sm font-bold text-sky-300">{Math.round(car.topSpeed * 4.2)} km/h</div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#0d1522]">
                      <div className="text-[10px] text-[#94a3b8]">0-100</div>
                      <div className="text-sm font-bold text-emerald-300">{car.accelSec}</div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#0d1522]">
                      <div className="text-[10px] text-[#94a3b8]">เสน่ห์</div>
                      <div className="text-sm font-bold text-fuchsia-300">+{car.looksBonus}</div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-testid="btn-showroom-testdrive"
                    onClick={() => {
                      onStartTestDrive(car);
                      onClose();
                    }}
                    className="py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold cursor-pointer"
                  >
                    🏎️ ทดลองขับ 45 วิ (ฟรี!)
                  </button>
                  <button
                    type="button"
                    data-testid="btn-showroom-buy"
                    onClick={() => handleBuyShowroomCar(car)}
                    className="py-3 rounded-xl bg-[#d4af37] hover:bg-[#e5c252] text-[#0b0f15] text-xs font-extrabold cursor-pointer"
                  >
                    ซื้อทันที {formatUsd(car.price)}
                  </button>
                </div>
              </div>
            );
          })()}

          {/* 7. WALL ST. OFFICE INTERACTIVE SHIFT */}
          {panel.type === 'office_desk' && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-[#152033] border border-white/10 text-xs">
                <div className="font-bold text-emerald-300">
                  ตำแหน่งงานปัจจุบัน: {state.career.employed ? state.career.titleTh : 'ยังว่างงาน'}
                </div>
                <div className="text-[#94a3b8] mt-0.5">
                  รายได้ต่อกะ: ~{formatUsd(Math.round(state.career.weeklySalary / 5))} + โบนัสผลงานสูงสุด +45%
                </div>
              </div>

              {state.career.employed && !state.career.workedToday ? (
                <div className="p-3.5 rounded-xl bg-[#121c2c] border border-emerald-500/30 space-y-2.5">
                  <div className="text-xs font-bold text-amber-300">
                    งานประจำวัน ({officeStep + 1}/{OFFICE_TASKS.length})
                  </div>
                  <p className="text-xs text-white leading-relaxed">{OFFICE_TASKS[officeStep].q}</p>
                  <div className="space-y-1.5">
                    {OFFICE_TASKS[officeStep].options.map((opt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleAnswerOffice(opt.score)}
                        className="w-full text-left p-2.5 rounded-lg bg-[#1a283e] hover:bg-emerald-700/60 border border-white/10 text-xs text-[#f1f5f9] flex items-center gap-2 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-[#152033] text-xs text-[#cbd5e1]">
                  {!state.career.employed
                    ? 'คุณยังไม่มีงานประจำ — เปิดเมนู BitLife เพื่อสมัครงาน หรือกดเปิดเทอร์มินัลเทรดหุ้นด้านล่าง!'
                    : 'วันนี้คุณทำงานครบกะเรียบร้อยแล้ว! สามารถเทรดหุ้นหรือรับงานไรเดอร์เสริมได้'}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTrading();
                }}
                className="w-full py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#e5c252] text-[#0b0f15] text-xs font-extrabold cursor-pointer"
              >
                📈 เปิดเทอร์มินัลเทรดหุ้น · 0DTE · พันธบัตร · คริปโต
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
