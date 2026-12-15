import React from 'react';
import { GameState } from '../types/game';
import { CITY_ZONES, WEATHER_LABELS } from '../data/worldZones';
import { REAL_ESTATE_CATALOG } from '../data/realEstate';
import { StreetGigState } from '../systems/streetMission';
import { weatherToRoadGrip } from '../engine/vehiclePhysics';

interface HUDProps {
  state: GameState;
  speedKmH: number;
  isDrifting: boolean;
  inVehicle: boolean;
  isIndoors: boolean;
  activeGig: StreetGigState | null;
  gigDistanceM: number;
  onClearWanted?: () => void;
  onCancelGig?: () => void;
}

export const HUD: React.FC<HUDProps> = ({
  state,
  speedKmH,
  isDrifting,
  inVehicle,
  isIndoors,
  activeGig,
  gigDistanceM,
  onClearWanted,
  onCancelGig,
}) => {
  const timeStr = `${String(state.hour).padStart(2, '0')}:${String(state.minute).padStart(2, '0')}`;
  const formattedThb = state.cashThb.toLocaleString('th-TH');
  const zoneInfo = CITY_ZONES.find((z) => z.zoneId === state.zone);
  const propInfo =
    state.realEstates.find((p) => p.propertyId === state.currentPropertyId) ??
    REAL_ESTATE_CATALOG.find((p) => p.propertyId === state.currentPropertyId);
  const weatherMeta = WEATHER_LABELS[state.weather] ?? WEATHER_LABELS.sunny;
  const gripPct = Math.round(weatherToRoadGrip(state.weather) * 100);
  const thirst = state.stats.thirst ?? 85;
  const injury = state.stats.injury ?? 0;

  return (
    <div
      className="absolute top-3 left-3 z-30 pointer-events-none select-none flex flex-col gap-1.5 max-w-[252px]"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      {/* THB Cash & Current Location Card */}
      <div className="bg-[#090d16]/92 border border-white/20 px-3.5 py-2 rounded-2xl shadow-xl flex items-center gap-2.5">
        <span className="text-lg">{isIndoors ? '🏠' : '💵'}</span>
        <div className="min-w-0">
          <div className="text-[10px] text-white/65 font-medium truncate">
            {isIndoors ? propInfo?.nameTh ?? 'บ้านพัก 3D' : zoneInfo?.nameTh ?? 'สาทร–สีลม CBD'}
          </div>
          <div
            data-testid="hud-cash-thb"
            className={`text-base sm:text-lg font-extrabold font-mono-num leading-tight ${
              state.cashThb < 0 ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            ฿{formattedThb}
          </div>
        </div>
      </div>

      {/* Compact Vitals Bar (HP, Energy, Hunger, Thirst + Injury warning) */}
      <div className="bg-[#090d16]/92 border border-white/20 px-2.5 py-1.5 rounded-xl shadow-lg flex items-center justify-between gap-2 text-[11px] font-mono-num text-white">
        <div className="flex items-center gap-0.5" title="สุขภาพ">
          <span>❤️</span>
          <span className="text-rose-400 font-bold">{Math.round(state.stats.health)}%</span>
        </div>
        <div className="flex items-center gap-0.5" title="พลังงาน">
          <span>⚡</span>
          <span className="text-amber-400 font-bold">{Math.round(state.stats.energy)}%</span>
        </div>
        <div className="flex items-center gap-0.5" title="ความอิ่ม">
          <span>🍜</span>
          <span className="text-orange-300 font-bold">{Math.round(state.stats.hunger)}%</span>
        </div>
        <div className="flex items-center gap-0.5" title="น้ำดื่ม">
          <span>💧</span>
          <span className="text-cyan-300 font-bold">{Math.round(thirst)}%</span>
        </div>
      </div>

      {/* Time, Auto Weather & Road Grip Readout */}
      <div className="bg-[#090d16]/92 border border-white/20 px-3 py-1.5 rounded-xl shadow-lg flex items-center justify-between gap-2 text-[11px] font-mono-num text-white/90">
        <div className="flex items-center gap-1.5 truncate">
          <span>{weatherMeta.icon}</span>
          <span>
            วัน {state.day} · {timeStr}
          </span>
        </div>
        <div
          data-testid="hud-speed"
          className={`font-bold shrink-0 ${gripPct < 75 ? 'text-cyan-300' : 'text-amber-300'}`}
        >
          {isIndoors ? 'ในบ้าน' : inVehicle ? `${speedKmH} กม./ชม.` : `เกาะ ${gripPct}%`}
        </div>
      </div>

      {injury > 0 && (
        <div className="bg-rose-950/92 border border-rose-400/60 px-3 py-1 rounded-xl text-[11px] font-bold text-rose-200 flex items-center justify-between">
          <span>🩹 บาดเจ็บ {injury}%</span>
          <span className="text-[10px] text-rose-300">แวะ รพ. รักษา</span>
        </div>
      )}

      {/* Live Drift Badge */}
      {isDrifting && inVehicle && !isIndoors && (
        <div
          data-testid="hud-drift-badge"
          className="bg-amber-500/95 border border-yellow-200 px-3 py-1 rounded-xl shadow-lg flex items-center justify-between text-[11px] font-extrabold text-[#090d16]"
        >
          <span>🔥 DRIFTING!</span>
          <span className="font-mono-num">+฿ โบนัสดริฟต์</span>
        </div>
      )}

      {/* Active Street Gig Objective Card */}
      {activeGig && !isIndoors && (
        <div
          data-testid="hud-active-gig"
          className="pointer-events-auto bg-[#0f172a]/94 border border-amber-400/60 px-3 py-2 rounded-xl shadow-xl space-y-1"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold text-amber-300 truncate">{activeGig.titleTh}</span>
            {onCancelGig && (
              <button
                type="button"
                onClick={onCancelGig}
                aria-label="ยกเลิกงาน"
                className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 hover:bg-rose-600 text-white font-bold cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>
          <div className="text-[11px] text-white/90 font-semibold truncate">
            📍 {activeGig.destinationTh}
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono-num">
            <span className="text-cyan-300 font-bold">เหลือ {gigDistanceM} ม.</span>
            <span className={activeGig.timeLeftSec <= 10 ? 'text-rose-400 font-bold' : 'text-emerald-300 font-bold'}>
              ⏱ {activeGig.timeLeftSec}วิ · ฿{activeGig.baseRewardThb.toLocaleString('th-TH')}+
            </span>
          </div>
          {activeGig.combo > 0 && (
            <div className="text-[10px] font-mono-num text-amber-200">
              🔥 คอมโบต่อเนื่อง {activeGig.combo} รอบ
            </div>
          )}
        </div>
      )}

      {/* GTA Wanted Stars Banner */}
      {state.wantedLevel > 0 && !isIndoors && (
        <div
          data-testid="hud-wanted-stars"
          className="pointer-events-auto bg-rose-950/90 border border-rose-500/60 px-3 py-1.5 rounded-xl shadow-xl flex items-center justify-between gap-2"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="text-xs font-bold text-amber-300 tracking-wider">
            {'★'.repeat(state.wantedLevel)}
            <span className="text-white/25">{'★'.repeat(5 - state.wantedLevel)}</span>
          </div>
          {onClearWanted && (
            <button
              type="button"
              data-testid="btn-pay-fine"
              onClick={onClearWanted}
              className="px-2 py-0.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold active:scale-95 cursor-pointer"
            >
              เคลียร์ค่าปรับ
            </button>
          )}
        </div>
      )}
    </div>
  );
};
