import React, { useState } from 'react';
import {
  Backpack,
  Bike,
  Building2,
  CandlestickChart,
  ChevronLeft,
  Compass,
  Dices,
  Home,
  MapPin,
  PackageOpen,
  Scale,
  Shirt,
  Smartphone,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { HousingTier, LifeSimState, WorldZoneId } from '../../sim/types';
import {
  buyNewHomeTier,
  buyOrEquipOutfit,
  consumeInventoryItem,
  createGigMission,
  DINER_MENU,
  HOME_TIERS,
  orderDinerDish,
  OUTFIT_CATALOG,
} from '../../sim/worldSimEngine';
import { CITY_LANDMARKS, CityLandmarkId } from '../three/cityBuilders';
import { GpsTarget } from '../three/OpenWorld3D';
import { formatClock, formatUsd } from '../../sim/storage';
import { worldAudio } from '../../game/worldAudio';

type PhoneScreen = 'home' | 'gps' | 'gigs' | 'delivery' | 'bag' | 'wardrobe';

interface SmartphoneOSProps {
  state: LifeSimState;
  currentZone: WorldZoneId;
  onUpdateState: React.Dispatch<React.SetStateAction<LifeSimState>>;
  onClose: () => void;
  onSetGps: (target: GpsTarget | null) => void;
  onEnterZone: (zone: WorldZoneId) => void;
  onOpenMajorApp: (app: 'trading' | 'polymarket' | 'gacha' | 'casino' | 'life' | 'citylife') => void;
  onOpenLandmarkAction: (id: CityLandmarkId) => void;
  onToast: (msg: string) => void;
}

export const SmartphoneOS: React.FC<SmartphoneOSProps> = ({
  state,
  currentZone,
  onUpdateState,
  onClose,
  onSetGps,
  onEnterZone,
  onOpenMajorApp,
  onOpenLandmarkAction,
  onToast,
}) => {
  const [screen, setScreen] = useState<PhoneScreen>('home');

  const handleStartGig = (kind: 'delivery' | 'taxi') => {
    const gig = createGigMission(kind);
    onUpdateState((prev) => ({ ...prev, activeGig: gig }));
    onSetGps({ labelTh: gig.pickupLabelTh, x: gig.pickupX, z: gig.pickupZ });
    worldAudio.playPhoneNotif();
    onToast(`รับงานแล้ว! GPS ปักหมุดไปที่ ${gig.pickupLabelTh}`);
    if (currentZone !== 'city') {
      onEnterZone('city');
    }
    onClose();
  };

  const handleCancelGig = () => {
    onUpdateState((prev) => ({ ...prev, activeGig: null }));
    onSetGps(null);
    onToast('ยกเลิกงานปัจจุบันแล้ว');
  };

  const handleDeliveryOrder = (dishId: string) => {
    const res = orderDinerDish(state, dishId, 6);
    onUpdateState(res.state);
    if (res.dish) worldAudio.playEatBite();
    onToast(res.message);
  };

  const handleConsumeBag = (itemId: string) => {
    const res = consumeInventoryItem(state, itemId);
    onUpdateState(res.state);
    worldAudio.playEatBite();
    onToast(res.message);
  };

  const handleEquipOutfit = (outfitId: string) => {
    const res = buyOrEquipOutfit(state, outfitId);
    onUpdateState(res.state);
    worldAudio.playCashRegister();
    onToast(res.message);
  };

  const handleUpgradeHome = (tier: HousingTier) => {
    const res = buyNewHomeTier(state, tier);
    onUpdateState(res.state);
    worldAudio.playCashRegister();
    onToast(res.message);
  };

  return (
    <div
      data-testid="smartphone-os"
      className="fixed right-2.5 sm:right-5 bottom-20 sm:bottom-22 z-30 w-[310px] sm:w-[335px] max-h-[72vh] flex flex-col rounded-[28px] bg-[#0b1018] border-[3px] border-[#334155] shadow-2xl overflow-hidden text-[#f1f5f9]"
    >
      {/* Phone Status Bar */}
      <div className="shrink-0 bg-[#111927] px-4 py-2 border-b border-white/10 flex items-center justify-between text-[11px]">
        <div className="flex items-center gap-1.5 font-mono-num font-bold text-[#e2e8f0]">
          <Smartphone className="w-3.5 h-3.5 text-[#d4af37]" />
          <span>{formatClock(state.hour)}</span>
          <span className="text-emerald-400">· {formatUsd(state.cash)}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {screen !== 'home' && (
            <button
              type="button"
              onClick={() => setScreen('home')}
              className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-bold flex items-center gap-0.5 cursor-pointer"
            >
              <ChevronLeft className="w-3 h-3" /> หลัก
            </button>
          )}
          <button
            type="button"
            data-testid="btn-close-phone"
            onClick={onClose}
            aria-label="เก็บมือถือ"
            className="w-6 h-6 rounded-full bg-white/10 hover:bg-rose-600 flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Screen Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {screen === 'home' && (
          <>
            <div className="rounded-xl bg-[#131e2e] border border-white/10 p-2.5 flex items-center justify-between text-xs">
              <div>
                <div className="text-[10px] text-[#94a3b8]">ตำแหน่งปัจจุบัน</div>
                <div className="font-bold text-amber-300">
                  {currentZone === 'city'
                    ? 'ถนนเมือง 3D (Open World)'
                    : currentZone === 'home'
                    ? `บ้านระดับ ${state.housingTier}`
                    : currentZone === 'diner'
                    ? 'ร้านอาหาร & คาเฟ่'
                    : currentZone === 'mart'
                    ? 'มินิมาร์ท 24 ชม.'
                    : currentZone === 'office'
                    ? 'ออฟฟิศ Wall St.'
                    : 'โชว์รูมรถ 3D'}
                </div>
              </div>
              <div className="text-right font-mono-num">
                <div className="text-[10px] text-[#94a3b8]">Heat ตำรวจ</div>
                <div className={(state.crime.heatLevel ?? 0) > 40 ? 'font-bold text-rose-400' : 'font-bold text-emerald-400'}>
                  {state.crime.heatLevel ?? 0}%
                </div>
              </div>
            </div>

            {/* World Apps Grid */}
            <div className="text-[10px] font-bold text-[#94a3b8] uppercase tracking-wider px-0.5">
              แอปใช้ชีวิตในเมือง 3D
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                data-testid="phone-app-gps"
                onClick={() => setScreen('gps')}
                className="p-2.5 rounded-2xl bg-[#162234] hover:bg-[#1f314a] border border-white/10 flex flex-col items-center gap-1 cursor-pointer"
              >
                <MapPin className="w-5 h-5 text-sky-400" />
                <span className="text-[11px] font-bold">GPS นำทาง</span>
              </button>
              <button
                type="button"
                data-testid="phone-app-gigs"
                onClick={() => setScreen('gigs')}
                className="p-2.5 rounded-2xl bg-[#162234] hover:bg-[#1f314a] border border-white/10 flex flex-col items-center gap-1 cursor-pointer"
              >
                <Bike className="w-5 h-5 text-amber-400" />
                <span className="text-[11px] font-bold">ไรเดอร์/แท็กซี่</span>
              </button>
              <button
                type="button"
                data-testid="phone-app-delivery"
                onClick={() => setScreen('delivery')}
                className="p-2.5 rounded-2xl bg-[#162234] hover:bg-[#1f314a] border border-white/10 flex flex-col items-center gap-1 cursor-pointer"
              >
                <Utensils className="w-5 h-5 text-orange-400" />
                <span className="text-[11px] font-bold">สั่งอาหาร</span>
              </button>
              <button
                type="button"
                data-testid="phone-app-bag"
                onClick={() => setScreen('bag')}
                className="p-2.5 rounded-2xl bg-[#162234] hover:bg-[#1f314a] border border-white/10 flex flex-col items-center gap-1 cursor-pointer"
              >
                <Backpack className="w-5 h-5 text-emerald-400" />
                <span className="text-[11px] font-bold">
                  กระเป๋า ({state.inventory.reduce((s, i) => s + i.qty, 0)})
                </span>
              </button>
              <button
                type="button"
                data-testid="phone-app-wardrobe"
                onClick={() => setScreen('wardrobe')}
                className="p-2.5 rounded-2xl bg-[#162234] hover:bg-[#1f314a] border border-white/10 flex flex-col items-center gap-1 cursor-pointer"
              >
                <Shirt className="w-5 h-5 text-fuchsia-400" />
                <span className="text-[11px] font-bold">แฟชั่น H&M/บ้าน</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onEnterZone(currentZone === 'home' ? 'city' : 'home');
                  onClose();
                }}
                className="p-2.5 rounded-2xl bg-[#162234] hover:bg-[#1f314a] border border-sky-400/30 flex flex-col items-center gap-1 cursor-pointer"
              >
                {currentZone === 'home' ? (
                  <>
                    <Building2 className="w-5 h-5 text-sky-300" />
                    <span className="text-[11px] font-bold">ออกเมือง 3D</span>
                  </>
                ) : (
                  <>
                    <Home className="w-5 h-5 text-sky-300" />
                    <span className="text-[11px] font-bold">เข้าบ้าน 3D</span>
                  </>
                )}
              </button>
            </div>

            {/* Finance, Casino & BitLife Quick Launchers */}
            <div className="text-[10px] font-bold text-[#94a3b8] uppercase tracking-wider px-0.5 pt-1">
              แอปการเงิน · หุ้น/คริปโต · คาสิโน · BitLife
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                data-testid="phone-open-trading"
                onClick={() => { onOpenMajorApp('trading'); onClose(); }}
                className="p-2.5 rounded-2xl bg-[#122026] hover:bg-[#193038] border border-emerald-500/30 flex flex-col items-center gap-1 cursor-pointer"
              >
                <CandlestickChart className="w-5 h-5 text-emerald-400" />
                <span className="text-[10px] font-bold">หุ้น/คริปโต</span>
              </button>
              <button
                type="button"
                data-testid="phone-open-casino"
                onClick={() => { onOpenMajorApp('casino'); onClose(); }}
                className="p-2.5 rounded-2xl bg-[#272010] hover:bg-[#3a2f16] border border-amber-500/40 flex flex-col items-center gap-1 cursor-pointer"
              >
                <Dices className="w-5 h-5 text-amber-400" />
                <span className="text-[10px] font-bold">คาสิโน 24 เกม</span>
              </button>
              <button
                type="button"
                data-testid="phone-open-polymarket"
                onClick={() => { onOpenMajorApp('polymarket'); onClose(); }}
                className="p-2.5 rounded-2xl bg-[#111e30] hover:bg-[#192d47] border border-sky-500/30 flex flex-col items-center gap-1 cursor-pointer"
              >
                <Scale className="w-5 h-5 text-sky-400" />
                <span className="text-[10px] font-bold">Polymarket</span>
              </button>
              <button
                type="button"
                data-testid="phone-open-gacha"
                onClick={() => { onOpenMajorApp('gacha'); onClose(); }}
                className="p-2.5 rounded-2xl bg-[#241b12] hover:bg-[#352718] border border-orange-500/30 flex flex-col items-center gap-1 cursor-pointer"
              >
                <PackageOpen className="w-5 h-5 text-orange-400" />
                <span className="text-[10px] font-bold">กาชา/PSA</span>
              </button>
              <button
                type="button"
                data-testid="phone-open-citylife"
                onClick={() => { onOpenMajorApp('citylife'); onClose(); }}
                className="p-2.5 rounded-2xl bg-[#22152e] hover:bg-[#321e45] border border-fuchsia-500/30 flex flex-col items-center gap-1 cursor-pointer"
              >
                <Compass className="w-5 h-5 text-fuchsia-400" />
                <span className="text-[10px] font-bold">BitLife/รัก</span>
              </button>
              <button
                type="button"
                data-testid="phone-open-life"
                onClick={() => { onOpenMajorApp('life'); onClose(); }}
                className="p-2.5 rounded-2xl bg-[#26141a] hover:bg-[#381d26] border border-rose-500/30 flex flex-col items-center gap-1 cursor-pointer"
              >
                <Wallet className="w-5 h-5 text-rose-400" />
                <span className="text-[10px] font-bold">กู้/จำนำ/แชท</span>
              </button>
            </div>
          </>
        )}

        {screen === 'gps' && (
          <div className="space-y-2">
            <div className="text-xs font-extrabold text-sky-300">📍 ปักหมุด GPS หรือเดินเข้าสถานที่ 3D</div>
            {CITY_LANDMARKS.map((lm) => (
              <div
                key={lm.id}
                className="p-2 rounded-xl bg-[#131d2c] border border-white/10 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{lm.nameTh}</div>
                  <div className="text-[10px] text-[#94a3b8] truncate">{lm.subtitleTh}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onSetGps({ labelTh: lm.nameTh, x: lm.padX, z: lm.padZ });
                      if (currentZone !== 'city') onEnterZone('city');
                      onToast(`ปักหมุด GPS ไปยัง ${lm.nameTh} แล้ว (เสาแสงสีทอง)`);
                      onClose();
                    }}
                    className="px-2 py-1 rounded-lg bg-[#1d2b40] hover:bg-[#2a3e5c] text-[10px] font-bold text-amber-300 cursor-pointer"
                  >
                    GPS
                  </button>
                  <button
                    type="button"
                    data-testid={`phone-go-${lm.id}`}
                    onClick={() => {
                      if (lm.walkableInterior) {
                        onEnterZone(lm.id as Exclude<WorldZoneId, 'city'>);
                      } else {
                        onOpenLandmarkAction(lm.id);
                      }
                      onClose();
                    }}
                    className="px-2 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-[10px] font-bold text-white cursor-pointer"
                  >
                    เข้าเลย
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {screen === 'gigs' && (
          <div className="space-y-2.5">
            <div className="text-xs font-extrabold text-amber-300">🛵 งานรับจ้างอิสระในเมือง 3D</div>
            {state.activeGig ? (
              <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-400/40 space-y-2">
                <div className="text-xs font-bold text-amber-200">{state.activeGig.titleTh}</div>
                <div className="text-[11px] text-[#cbd5e1]">
                  ขั้นตอนปัจจุบัน:{' '}
                  <strong className="text-white">
                    {state.activeGig.phase === 'pickup'
                      ? `ไปรับที่ ${state.activeGig.pickupLabelTh}`
                      : `ไปส่งที่ ${state.activeGig.dropoffLabelTh}`}
                  </strong>
                </div>
                <div className="text-[11px] text-emerald-300 font-mono-num">
                  ค่าจ้างพื้นฐาน ${state.activeGig.basePay} + ทิปสูงสุด ${state.activeGig.tipBonus}
                </div>
                <button
                  type="button"
                  onClick={handleCancelGig}
                  className="w-full py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-xs font-bold text-white cursor-pointer"
                >
                  ยกเลิกงานนี้
                </button>
              </div>
            ) : (
              <>
                <div className="p-3 rounded-xl bg-[#131d2c] border border-white/10 space-y-1.5">
                  <div className="text-xs font-bold text-white">🛵 ไรเดอร์ส่งอาหารด่วน (Rider Delivery)</div>
                  <p className="text-[11px] text-[#94a3b8]">
                    วิ่งหรือขับรถไปรับอาหารที่ร้าน แล้วส่งถึงจุดหมายตามเสาแสงสีทอง รับเงินสด + ทิปทันที!
                  </p>
                  <button
                    type="button"
                    data-testid="btn-start-delivery-gig"
                    onClick={() => handleStartGig('delivery')}
                    className="w-full py-2 rounded-lg bg-[#d4af37] hover:bg-[#e5c252] text-[#0b0f15] text-xs font-extrabold cursor-pointer"
                  >
                    รับงานไรเดอร์ส่งอาหาร
                  </button>
                </div>

                <div className="p-3 rounded-xl bg-[#131d2c] border border-white/10 space-y-1.5">
                  <div className="text-xs font-bold text-white">🚕 แท็กซี่ VIP (VIP Taxi Driver)</div>
                  <p className="text-[11px] text-[#94a3b8]">
                    รับลูกค้า VIP ไปส่งยังจุดหมายทั่วเมือง ขับนิ่มไม่ชนรับทิปโบนัสสูงกว่า!
                  </p>
                  <button
                    type="button"
                    data-testid="btn-start-taxi-gig"
                    onClick={() => handleStartGig('taxi')}
                    className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold cursor-pointer"
                  >
                    รับงานแท็กซี่ VIP
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {screen === 'delivery' && (
          <div className="space-y-2">
            <div className="text-xs font-extrabold text-orange-300">🍜 สั่งอาหาร Delivery (ค่าส่ง +$6)</div>
            {DINER_MENU.map((dish) => (
              <div
                key={dish.id}
                className="p-2.5 rounded-xl bg-[#131d2c] border border-white/10 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{dish.nameTh}</div>
                  <div className="text-[10px] text-[#94a3b8]">
                    อิ่ม +{dish.hungerRestore}% · ⚡+{dish.energyRestore}%
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeliveryOrder(dish.id)}
                  className="px-2.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-[11px] font-bold text-white shrink-0 cursor-pointer"
                >
                  ${dish.cost + 6}
                </button>
              </div>
            ))}
          </div>
        )}

        {screen === 'bag' && (
          <div className="space-y-2">
            <div className="text-xs font-extrabold text-emerald-300">🎒 กระเป๋าของใช้ (กิน/ดื่มได้ทุกที่)</div>
            {state.inventory.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#131d2c] text-center text-xs text-[#94a3b8]">
                กระเป๋าว่างเปล่า — เดินไปซื้อของที่ร้านสะดวกซื้อ 24 ชม. ได้เลย!
              </div>
            ) : (
              state.inventory.map((item) => (
                <div
                  key={item.itemId}
                  className="p-2.5 rounded-xl bg-[#131d2c] border border-white/10 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      {item.nameTh} <span className="text-amber-300">x{item.qty}</span>
                    </div>
                    <div className="text-[10px] text-[#94a3b8]">
                      อิ่ม +{item.hungerRestore}% · ⚡+{item.energyRestore}%
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleConsumeBag(item.itemId)}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white shrink-0 cursor-pointer"
                  >
                    กิน/ดื่ม
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {screen === 'wardrobe' && (
          <div className="space-y-2.5">
            <div className="text-xs font-extrabold text-fuchsia-300">
              👕 ร้านแฟชั่น H&M · Uniqlo · Streetwear (เปลี่ยนชุดลด Heat -45%)
            </div>
            <div className="space-y-1.5">
              {OUTFIT_CATALOG.map((o) => {
                const owned = state.outfit.ownedOutfitIds.includes(o.id);
                const equipped = state.outfit.id === o.id;
                const accLabel =
                  o.accessory === 'cap_chain'
                    ? 'หมวกแก๊ป+โซ่ทอง'
                    : o.accessory === 'glasses_chain'
                    ? 'แว่น+โซ่ทอง'
                    : o.accessory === 'beanie'
                    ? 'หมวกบีนนี่+คาร์โก้'
                    : o.accessory === 'sunglasses'
                    ? 'แว่นกันแดด'
                    : '';
                return (
                  <div
                    key={o.id}
                    className="p-2 rounded-xl bg-[#131d2c] border border-white/10 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-6 h-6 rounded-full border-2 border-white/30 shrink-0"
                        style={{
                          background: `linear-gradient(135deg, ${o.shirtHex} 55%, ${o.secondaryHex} 55%)`,
                        }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="px-1 py-0.2 rounded bg-fuchsia-950 text-fuchsia-300 text-[9px] font-extrabold shrink-0">
                            {o.brandTh}
                          </span>
                          <span className="text-xs font-bold text-white truncate">{o.nameTh}</span>
                        </div>
                        <div className="text-[10px] text-[#94a3b8] truncate">
                          เสน่ห์ +{o.looksBonus}{accLabel ? ` · ${accLabel}` : ''}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid={`phone-outfit-${o.id}`}
                      disabled={equipped}
                      onClick={() => handleEquipOutfit(o.id)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 cursor-pointer ${
                        equipped
                          ? 'bg-emerald-900/60 text-emerald-300'
                          : 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white'
                      }`}
                    >
                      {equipped ? 'ใส่อยู่' : owned ? 'สวมใส่' : `$${o.price.toLocaleString('en-US')}`}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="text-xs font-extrabold text-amber-300 pt-1">🏠 อัปเกรดบ้าน 3D (5 ระดับ)</div>
            <div className="space-y-1.5">
              {HOME_TIERS.map((h) => {
                const current = state.housingTier === h.tier;
                const unlocked = state.housingTier >= h.tier;
                return (
                  <div
                    key={h.tier}
                    className="p-2 rounded-xl bg-[#131d2c] border border-white/10 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        Lv.{h.tier} {h.nameTh}
                      </div>
                      <div className="text-[10px] text-[#94a3b8] truncate">{h.descTh}</div>
                    </div>
                    <button
                      type="button"
                      disabled={unlocked}
                      onClick={() => handleUpgradeHome(h.tier)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold shrink-0 cursor-pointer ${
                        current
                          ? 'bg-amber-500/25 text-amber-300'
                          : unlocked
                          ? 'bg-white/10 text-[#94a3b8]'
                          : 'bg-amber-500 hover:bg-amber-400 text-[#0b0f15]'
                      }`}
                    >
                      {current ? 'อยู่ตอนนี้' : unlocked ? 'ผ่านแล้ว' : formatUsd(h.price)}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
