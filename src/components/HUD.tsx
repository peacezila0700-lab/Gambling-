import React, { useState } from 'react';
import { GameState } from '../types/game';
import { CITY_ZONES, WEATHER_LABELS } from '../data/worldZones';
import { REAL_ESTATE_CATALOG } from '../data/realEstate';
import { StreetGigState } from '../systems/streetMission';
import type { PublicVenueInteriorKind } from '../engine/venueInteriorScene';
import {
  DrawDistanceLevel,
  FpsCapOption,
  getPresetDefaults,
  GraphicsQualityPreset,
  GraphicsSettings,
  ShadowQualityLevel,
  TrafficDensityLevel,
} from '../engine/rtxPipeline';
import { PWAInstallButton } from './PWAInstallButton';

const VENUE_HUD_META: Record<PublicVenueInteriorKind, { icon: string; nameTh: string; statusTh: string }> = {
  hotel_lobby: { icon: '🏨', nameTh: 'Grand Siam Hotel', statusTh: 'ในโรงแรม' },
  hospital_lobby: { icon: '🏥', nameTh: 'โรงพยาบาลกรุงเทพฯ', statusTh: 'ใน รพ.' },
  shop_interior: { icon: '🏪', nameTh: '7-24 Convenience', statusTh: 'ในร้านค้า' },
  cafe_3d: { icon: '☕', nameTh: 'Roast Specialty Café', statusTh: 'ในคาเฟ่' },
  sasom_boutique: { icon: '👟', nameTh: 'Flagship Boutique', statusTh: 'ในร้านแฟชั่น' },
  office_floor: { icon: '💼', nameTh: 'Sathorn CBD Office', statusTh: 'ในออฟฟิศ' },
  restaurant_interior: { icon: '🍽️', nameTh: 'Thonglor Bistro', statusTh: 'ในร้านอาหาร' },
  gym_interior: { icon: '🏋️', nameTh: 'Apex Fitness Club', statusTh: 'ในฟิตเนส' },
  police_station: { icon: '👮', nameTh: 'สถานีตำรวจนครบาล', statusTh: 'ในสถานีตำรวจ' },
  prison_cell: { icon: '⛓️', nameTh: 'เรือนจำกลางบางขวาง', statusTh: 'ในห้องขัง 3D' },
  garage_workshop: { icon: '🔧', nameTh: 'อู่แต่งรถ & Dyno Pro', statusTh: 'ในอู่แต่งรถ' },
  dealership_showroom: { icon: '🏎️', nameTh: 'โชว์รูมรถหรู CBD', statusTh: 'ในโชว์รูม' },
  casino_floor: { icon: '🎰', nameTh: 'Grand Marina Casino', statusTh: 'ในคาสิโน' },
};

interface HUDProps {
  state: GameState;
  speedKmH: number;
  fps?: number;
  isDrifting: boolean;
  inVehicle: boolean;
  isIndoors: boolean;
  activeVenueInterior?: PublicVenueInteriorKind | null;
  districtTh?: string;
  activeGig: StreetGigState | null;
  gigDistanceM: number;
  graphicsSettings?: GraphicsSettings;
  onUpdateGraphicsSettings?: (next: GraphicsSettings) => void;
  onClearWanted?: () => void;
  onCancelGig?: () => void;
  onToggleWeather?: () => void;
  onOpenBackpack?: () => void;
  onOpenTuning?: () => void;
}

const PRESET_LABELS: Record<GraphicsQualityPreset, string> = {
  potato: 'ประหยัด',
  medium: 'กลาง',
  high: 'สูง',
  ultra_rtx: 'อัลตร้า',
};

const HUDInner: React.FC<HUDProps> = ({
  state,
  speedKmH,
  isDrifting,
  inVehicle,
  isIndoors,
  activeVenueInterior = null,
  districtTh,
  activeGig,
  gigDistanceM,
  graphicsSettings = getPresetDefaults('medium'),
  onUpdateGraphicsSettings,
  onClearWanted,
  onCancelGig,
  onToggleWeather,
  onOpenBackpack,
  onOpenTuning,
}) => {
  const [gfxMenuOpen, setGfxMenuOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const prevCashRef = React.useRef(state.cashThb);
  const [cashFlash, setCashFlash] = useState<{ delta: number; id: number } | null>(null);

  React.useEffect(() => {
    const diff = state.cashThb - prevCashRef.current;
    if (diff !== 0) {
      prevCashRef.current = state.cashThb;
      const id = Date.now();
      setCashFlash({ delta: diff, id });
      const timer = window.setTimeout(() => {
        setCashFlash((cur) => (cur && cur.id === id ? null : cur));
      }, 3200);
      return () => window.clearTimeout(timer);
    }
  }, [state.cashThb]);

  const timeStr = `${String(state.hour).padStart(2, '0')}:${String(state.minute).padStart(2, '0')}`;
  const formattedThb = state.cashThb.toLocaleString('th-TH');
  const zoneInfo = CITY_ZONES.find((z) => z.zoneId === state.zone);
  const propInfo =
    state.realEstates.find((p) => p.propertyId === state.currentPropertyId) ??
    REAL_ESTATE_CATALOG.find((p) => p.propertyId === state.currentPropertyId);
  const venueMeta = isIndoors && activeVenueInterior ? VENUE_HUD_META[activeVenueInterior] : null;
  const weatherMeta = WEATHER_LABELS[state.weather] ?? WEATHER_LABELS.sunny;
  const locationLabel = venueMeta
    ? venueMeta.nameTh
    : isIndoors
    ? propInfo?.nameTh ?? 'บ้านพักส่วนตัว 2 ชั้น'
    : districtTh || zoneInfo?.nameTh || 'อนุสาวรีย์–สยาม CBD';

  return (
    <div
      className="absolute top-2.5 left-2.5 sm:top-3.5 sm:left-3.5 z-30 pointer-events-none select-none flex flex-col gap-1.5 max-w-[245px] sm:max-w-[272px]"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      {/* Ultra-minimal GTA-style top-left control row (stats/money hidden by default!) */}
      <div
        className="pointer-events-auto flex items-center gap-1.5"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          data-testid="btn-hud-info-toggle"
          onClick={() => {
            setInfoOpen((prev) => {
              if (prev) setGfxMenuOpen(false);
              return !prev;
            });
          }}
          className="bg-slate-950/75 hover:bg-slate-900 border border-white/15 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-100 flex items-center gap-1.5 shadow-md cursor-pointer"
          aria-label="เปิดหรือซ่อนข้อมูลตัวละครและตั้งค่า"
        >
          <span>{infoOpen ? '✕' : '☰'}</span>
          <span className="truncate max-w-[165px] sm:max-w-[235px]">{infoOpen ? 'ปิด' : locationLabel}</span>
        </button>

        {inVehicle && !isIndoors && (
          <div className="hidden sm:flex bg-slate-950/78 border border-white/15 px-2.5 py-1.5 rounded-lg text-[11px] font-mono-num font-bold text-amber-300 items-center gap-1 shadow-md whitespace-nowrap shrink-0">
            <span data-testid="hud-speed">{speedKmH} กม./ชม.</span>
            {isDrifting && <span className="text-rose-400">DRIFT</span>}
          </div>
        )}

        {isIndoors && venueMeta && (
          <div className="bg-slate-950/78 border border-white/15 px-2.5 py-1.5 rounded-lg text-[10px] font-semibold text-slate-200 shadow-md">
            {venueMeta.icon} {venueMeta.statusTh}
          </div>
        )}
      </div>

      {/* Mobile-only compact quick-action row below location toggle (never collides with top-right minimap) */}
      {!infoOpen && ((onOpenTuning && inVehicle && !isIndoors) || onOpenBackpack) && (
        <div
          className="sm:hidden pointer-events-auto flex items-center gap-1.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {!isIndoors && onOpenTuning && inVehicle && (
            <button
              type="button"
              data-testid="hud-quick-tuning"
              onClick={onOpenTuning}
              title="แต่งรถ & จูนเครื่อง"
              aria-label="แต่งรถและจูนเครื่อง"
              className="bg-slate-950/80 border border-sky-400/40 px-2 py-1 rounded-lg text-[10px] font-bold text-sky-200 shadow-md cursor-pointer flex items-center gap-1"
            >
              <span>🔧</span>
              <span>แต่งรถ</span>
            </button>
          )}

          {onOpenBackpack && (
            <button
              type="button"
              data-testid="hud-quick-backpack"
              onClick={onOpenBackpack}
              title="เปิดกระเป๋าเป้"
              aria-label="เปิดกระเป๋าเป้"
              className="bg-slate-950/80 border border-cyan-400/40 px-2 py-1 rounded-lg text-[10px] font-bold text-cyan-200 shadow-md cursor-pointer flex items-center gap-1"
            >
              <span>🎒</span>
              <span>เป้</span>
            </button>
          )}
        </div>
      )}

      {/* Brief GTA-style transient cash delta flash when balance actually changes */}
      {cashFlash && !infoOpen && (
        <div
          className={`inline-flex self-start px-2.5 py-1 rounded-lg bg-slate-950/80 border border-white/10 font-mono-num font-extrabold text-sm shadow-lg ${
            cashFlash.delta >= 0 ? 'text-emerald-400' : 'text-rose-400'
          }`}
        >
          {cashFlash.delta >= 0 ? '+' : ''}฿{cashFlash.delta.toLocaleString('th-TH')}
        </div>
      )}

      {/* Expandable Full Character / Money / Vitals / Quick Actions Drawer */}
      {infoOpen && (
        <div
          data-testid="hud-info-drawer"
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto bg-slate-950/88 border border-white/15 px-3.5 py-2.5 rounded-xl shadow-2xl space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-slate-300 tracking-wide">
            <span className="truncate">{locationLabel}</span>
            <span className="font-mono-num text-amber-300 shrink-0">
              วัน {state.day} · {timeStr}
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <div
              data-testid="hud-cash-thb"
              className={`text-lg sm:text-xl font-extrabold font-mono-num tracking-tight leading-none ${
                state.cashThb < 0 ? 'text-rose-400' : 'text-emerald-400'
              }`}
            >
              ฿{formattedThb}
            </div>
            <div className="text-[10px] font-mono-num text-slate-300/90 truncate">
              ธนาคาร ฿{(state.bank?.savingsThb ?? 0).toLocaleString('th-TH')}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-[10px] font-mono-num text-slate-200">
            <div>
              <div className="flex justify-between text-[9px] text-slate-400">
                <span>สุขภาพ</span>
                <span>{Math.round(state.stats.health)}%</span>
              </div>
              <div className="h-1 bg-white/15 rounded-full overflow-hidden mt-0.5">
                <div
                  className="h-full bg-emerald-400 rounded-full"
                  style={{ width: `${Math.max(0, Math.min(100, state.stats.health))}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[9px] text-slate-400">
                <span>พลังงาน</span>
                <span>{Math.round(state.stats.energy)}%</span>
              </div>
              <div className="h-1 bg-white/15 rounded-full overflow-hidden mt-0.5">
                <div
                  className="h-full bg-amber-400 rounded-full"
                  style={{ width: `${Math.max(0, Math.min(100, state.stats.energy))}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[9px] text-slate-400">
                <span>ความอิ่ม</span>
                <span>{Math.round(state.stats.hunger)}%</span>
              </div>
              <div className="h-1 bg-white/15 rounded-full overflow-hidden mt-0.5">
                <div
                  className="h-full bg-sky-400 rounded-full"
                  style={{ width: `${Math.max(0, Math.min(100, state.stats.hunger))}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/10">
            <button
              type="button"
              onClick={onToggleWeather}
              title="สลับสภาพอากาศ"
              className="bg-slate-900 hover:bg-slate-800 border border-white/15 px-2.5 py-1 rounded-lg text-[10px] font-semibold text-slate-100 flex items-center gap-1 cursor-pointer"
            >
              <span>{weatherMeta.icon}</span>
              <span>{weatherMeta.labelTh}</span>
            </button>

            {onOpenBackpack && (
              <button
                type="button"
                data-testid="hud-btn-backpack"
                onClick={onOpenBackpack}
                title="เปิดกระเป๋าเป้ (ปุ่ม B)"
                className="bg-slate-900 hover:bg-slate-800 border border-cyan-400/35 px-2.5 py-1 rounded-lg text-[10px] font-bold text-cyan-200 flex items-center gap-1 cursor-pointer"
              >
                <span>🎒</span>
                <span>กระเป๋า</span>
              </button>
            )}

            {onOpenTuning && (
              <button
                type="button"
                data-testid="hud-btn-tuning"
                onClick={onOpenTuning}
                title="แต่งรถ & จูนเครื่อง"
                className="bg-slate-900 hover:bg-slate-800 border border-sky-400/35 px-2.5 py-1 rounded-lg text-[10px] font-bold text-sky-200 flex items-center gap-1 cursor-pointer"
              >
                <span>🔧</span>
                <span>แต่งรถ</span>
              </button>
            )}

            {onUpdateGraphicsSettings && (() => {
              const dbg = typeof window !== 'undefined' ? (window as unknown as { __gameDebug?: () => { perf?: { isSoftwareGl?: boolean } } }).__gameDebug?.() : null;
              const isSoftGl = Boolean(dbg?.perf?.isSoftwareGl);
              return (
                <button
                  type="button"
                  data-testid="btn-graphics-quality"
                  onClick={() => setGfxMenuOpen((prev) => !prev)}
                  className="bg-slate-900 hover:bg-slate-800 border border-white/15 px-2.5 py-1 rounded-lg text-[10px] font-semibold text-slate-200 cursor-pointer"
                  aria-label="ตั้งค่าภาพกราฟิก"
                >
                  {isSoftGl ? 'โหมดประหยัด (Software GL)' : `ภาพ: ${PRESET_LABELS[graphicsSettings.preset]}`}
                </button>
              );
            })()}
          </div>
        </div>
      )}

      {/* Collapsible Graphics Drawer */}
      {gfxMenuOpen && onUpdateGraphicsSettings && (
        <div
          data-testid="graphics-settings-panel"
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto w-64 rounded-xl bg-slate-950/95 border border-white/20 shadow-2xl p-3 space-y-2.5 text-[10px] text-white"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="font-bold text-slate-100">ตั้งค่าการแสดงผล 3D</span>
            <button
              type="button"
              onClick={() => setGfxMenuOpen(false)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              ปิด
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {(['potato', 'medium', 'high', 'ultra_rtx'] as GraphicsQualityPreset[]).map((p) => (
              <button
                key={p}
                type="button"
                data-testid={`gfx-preset-${p}`}
                onClick={() => onUpdateGraphicsSettings(getPresetDefaults(p))}
                className={`py-1.5 rounded-lg font-bold border cursor-pointer ${
                  graphicsSettings.preset === p
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
                }`}
              >
                {PRESET_LABELS[p]}
              </button>
            ))}
          </div>
          <div className="space-y-1.5 text-slate-300">
            <label className="flex items-center justify-between">
              <span>ความละเอียด ({Math.round(graphicsSettings.renderScale * 100)}%)</span>
              <input
                type="range"
                min={50}
                max={100}
                step={5}
                value={Math.round(graphicsSettings.renderScale * 100)}
                onChange={(e) =>
                  onUpdateGraphicsSettings({
                    ...graphicsSettings,
                    renderScale: Number(e.target.value) / 100,
                  })
                }
                className="w-24 accent-amber-400"
              />
            </label>
            <div className="flex items-center justify-between gap-1">
              <span>เงาแสงแดด</span>
              <select
                value={graphicsSettings.shadowQuality}
                onChange={(e) => {
                  const nextShadow = e.target.value as ShadowQualityLevel;
                  onUpdateGraphicsSettings({
                    ...graphicsSettings,
                    shadowQuality: nextShadow,
                    shadows: nextShadow !== 'off',
                  });
                }}
                className="bg-slate-900 border border-white/15 rounded px-1.5 py-0.5 text-white"
              >
                <option value="off">ปิด</option>
                <option value="low">ต่ำ</option>
                <option value="high">สูง</option>
              </select>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span>ระยะมองเห็น</span>
              <select
                value={graphicsSettings.drawDistance}
                onChange={(e) =>
                  onUpdateGraphicsSettings({
                    ...graphicsSettings,
                    drawDistance: e.target.value as DrawDistanceLevel,
                  })
                }
                className="bg-slate-900 border border-white/15 rounded px-1.5 py-0.5 text-white"
              >
                <option value="short">ใกล้</option>
                <option value="medium">กลาง</option>
                <option value="far">ไกล</option>
              </select>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span>ความหนาแน่นรถ</span>
              <select
                value={graphicsSettings.density}
                onChange={(e) =>
                  onUpdateGraphicsSettings({
                    ...graphicsSettings,
                    density: e.target.value as TrafficDensityLevel,
                  })
                }
                className="bg-slate-900 border border-white/15 rounded px-1.5 py-0.5 text-white"
              >
                <option value="off">ปิดรถ (ถนนโล่ง)</option>
                <option value="low">น้อย</option>
                <option value="normal">ปกติ</option>
                <option value="high">หนาแน่น</option>
              </select>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span>จำกัดเฟรม</span>
              <select
                value={graphicsSettings.fpsCap}
                onChange={(e) =>
                  onUpdateGraphicsSettings({
                    ...graphicsSettings,
                    fpsCap: Number(e.target.value) as FpsCapOption,
                  })
                }
                className="bg-slate-900 border border-white/15 rounded px-1.5 py-0.5 text-white"
              >
                <option value={30}>30</option>
                <option value={60}>60</option>
                <option value={0}>ไม่จำกัด</option>
              </select>
            </div>
          </div>
          <div className="pt-1.5 border-t border-white/10">
            <PWAInstallButton compact className="w-full" />
          </div>
        </div>
      )}

      {/* Wanted Level Alert (only shown when > 0) */}
      {state.wantedLevel > 0 && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto bg-rose-950/90 border border-rose-400/50 px-3 py-1.5 rounded-xl flex items-center justify-between gap-2 text-xs font-bold text-rose-100"
        >
          <span>{'★'.repeat(state.wantedLevel)} หมายจับตำรวจ</span>
          {onClearWanted && (
            <button
              type="button"
              onClick={onClearWanted}
              className="px-2 py-0.5 rounded bg-rose-500 text-white text-[10px] cursor-pointer"
            >
              เคลียร์คดี
            </button>
          )}
        </div>
      )}

      {/* Active Mission / Delivery Guidance */}
      {activeGig && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto bg-amber-950/90 border border-amber-400/50 px-3 py-2 rounded-xl text-[11px] text-amber-100 space-y-1"
        >
          <div className="flex items-center justify-between gap-2 font-bold">
            <span className="truncate">{activeGig.titleTh}</span>
            <span className="font-mono-num text-amber-300 shrink-0">
              {gigDistanceM >= 1000 ? `${(gigDistanceM / 1000).toFixed(1)} กม.` : `${gigDistanceM} ม.`}
            </span>
          </div>
          {onCancelGig && (
            <button
              type="button"
              onClick={onCancelGig}
              className="text-[10px] text-amber-300/80 hover:text-white underline cursor-pointer"
            >
              ยกเลิกงานนี้
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export const HUD = React.memo(HUDInner);
