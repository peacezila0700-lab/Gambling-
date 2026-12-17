import React, { useState } from 'react';
import { GameState } from '../types/game';
import { CITY_ZONES, WEATHER_LABELS } from '../data/worldZones';
import { REAL_ESTATE_CATALOG } from '../data/realEstate';
import { StreetGigState } from '../systems/streetMission';
import { weatherToRoadGrip } from '../engine/vehiclePhysics';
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
import { computePlayerMoodlets } from '../systems/moodletsEngine';

const VENUE_HUD_META: Record<PublicVenueInteriorKind, { icon: string; nameTh: string; statusTh: string }> = {
  hotel_lobby: { icon: '🏨', nameTh: 'Grand Siam 5-Star Hotel', statusTh: 'ในโรงแรม' },
  hospital_lobby: { icon: '🏥', nameTh: 'โรงพยาบาลกรุงเทพ-ไมอามี', statusTh: 'ใน รพ.' },
  shop_interior: { icon: '🏪', nameTh: '7-24 Siam Convenience Store', statusTh: 'ในร้าน 7-24' },
  cafe_3d: { icon: '☕', nameTh: 'Roast Neon Specialty Café', statusTh: 'ในคาเฟ่ 3D' },
  sasom_boutique: { icon: '👟', nameTh: 'SASOM Flagship Boutique', statusTh: 'ในร้าน SASOM' },
};

interface HUDProps {
  state: GameState;
  speedKmH: number;
  fps?: number;
  isDrifting: boolean;
  inVehicle: boolean;
  isIndoors: boolean;
  activeVenueInterior?: PublicVenueInteriorKind | null;
  activeGig: StreetGigState | null;
  gigDistanceM: number;
  graphicsSettings?: GraphicsSettings;
  onUpdateGraphicsSettings?: (next: GraphicsSettings) => void;
  onClearWanted?: () => void;
  onCancelGig?: () => void;
  onToggleWeather?: () => void;
}

const PRESET_LABELS: Record<GraphicsQualityPreset, { icon: string; name: string }> = {
  potato: { icon: '🥔', name: 'กากสุด' },
  medium: { icon: '⚡', name: 'กลาง' },
  high: { icon: '✨', name: 'สูง' },
  ultra_rtx: { icon: '💎', name: 'RTX' },
};

const HUDInner: React.FC<HUDProps> = ({
  state,
  speedKmH,
  fps = 60,
  isDrifting,
  inVehicle,
  isIndoors,
  activeVenueInterior = null,
  activeGig,
  gigDistanceM,
  graphicsSettings = getPresetDefaults('medium'),
  onUpdateGraphicsSettings,
  onClearWanted,
  onCancelGig,
  onToggleWeather,
}) => {
  const [gfxMenuOpen, setGfxMenuOpen] = useState(false);
  const timeStr = `${String(state.hour).padStart(2, '0')}:${String(state.minute).padStart(2, '0')}`;
  const formattedThb = state.cashThb.toLocaleString('th-TH');
  const zoneInfo = CITY_ZONES.find((z) => z.zoneId === state.zone);
  const propInfo =
    state.realEstates.find((p) => p.propertyId === state.currentPropertyId) ??
    REAL_ESTATE_CATALOG.find((p) => p.propertyId === state.currentPropertyId);
  const venueMeta = isIndoors && activeVenueInterior ? VENUE_HUD_META[activeVenueInterior] : null;
  const weatherMeta = WEATHER_LABELS[state.weather] ?? WEATHER_LABELS.sunny;
  const gripPct = Math.round(weatherToRoadGrip(state.weather) * 100);
  const thirst = state.stats.thirst ?? 85;
  const injury = state.stats.injury ?? 0;
  const mood = computePlayerMoodlets(state);
  const topMoodReason = mood.activeMoodlets[0]?.reasonTh ?? 'สภาวะสมดุลพร้อมลุยทุกกิจกรรม';

  return (
    <div
      className="absolute top-3 left-3 z-30 pointer-events-none select-none flex flex-col gap-1.5 max-w-[252px]"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      {/* THB Cash & Current Location Card */}
      <div className="bg-[#090d16]/92 border border-white/20 px-3.5 py-2 rounded-2xl shadow-xl flex items-center gap-2.5">
        <span className="text-lg">{venueMeta ? venueMeta.icon : isIndoors ? '🏠' : '💵'}</span>
        <div className="min-w-0">
          <div className="text-[10px] text-white/65 font-medium truncate">
            {venueMeta ? venueMeta.nameTh : isIndoors ? propInfo?.nameTh ?? 'บ้านพัก 3D' : zoneInfo?.nameTh ?? 'สาทร–สีลม CBD'}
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

      {/* Sims 4 Dominant Emotion Pill */}
      <div
        data-testid="hud-mood-pill"
        title={topMoodReason}
        className={`pointer-events-auto border px-2.5 py-1 rounded-xl shadow-md flex items-center justify-between gap-2 text-[10px] font-extrabold ${mood.badgeClass}`}
      >
        <span className="truncate">
          {mood.icon} {mood.labelTh}
        </span>
        {mood.activeMoodlets.length > 0 && (
          <span className="text-[9px] opacity-85 shrink-0 font-mono-num">
            {mood.activeMoodlets.length} บัฟ
          </span>
        )}
      </div>

      {/* Time, Auto Weather & Road Grip Readout */}
      <div
        onClick={onToggleWeather}
        title="คลิกเพื่อเปลี่ยนสภาพอากาศ (แดดจ้า / ฝน)"
        className="bg-[#090d16]/92 border border-white/20 px-3 py-1.5 rounded-xl shadow-lg flex items-center justify-between gap-2 text-[11px] font-mono-num text-white/90 cursor-pointer hover:border-cyan-400 active:scale-95 transition-colors"
      >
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
          {venueMeta ? venueMeta.statusTh : isIndoors ? 'ในบ้าน' : inVehicle ? `${speedKmH} กม./ชม.` : `เกาะ ${gripPct}%`}
        </div>
      </div>

      {onUpdateGraphicsSettings && (
        <div className="pointer-events-auto flex flex-col items-start gap-1" onPointerDown={(e) => e.stopPropagation()}>
          <button
            type="button"
            data-testid="btn-graphics-quality"
            onClick={() => setGfxMenuOpen((prev) => !prev)}
            className="bg-[#090d16]/92 hover:bg-[#131b2c] border border-cyan-400/40 px-2.5 py-1 rounded-xl shadow-md flex items-center gap-1.5 text-[10px] font-extrabold text-cyan-200 cursor-pointer active:scale-95"
          >
            <span>
              {PRESET_LABELS[graphicsSettings.preset].icon} {PRESET_LABELS[graphicsSettings.preset].name}
            </span>
            <span className="text-white/55 font-mono-num">
              {Math.round(graphicsSettings.renderScale * 100)}%
            </span>
            <span className="text-emerald-300 font-mono-num">{fps} FPS</span>
            <span className="text-white/45">{gfxMenuOpen ? '▲' : '⚙️'}</span>
          </button>

          {gfxMenuOpen && (
            <div
              data-testid="graphics-settings-panel"
              className="w-72 max-h-[75vh] overflow-y-auto rounded-2xl bg-[#090d16]/96 border border-cyan-400/35 shadow-2xl p-3 space-y-2.5 text-[10px] text-white"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                <span className="font-extrabold text-cyan-300">⚙️ ปรับแต่งกราฟิกละเอียด (Pro Graphics)</span>
                <span className="font-mono-num text-emerald-300 font-bold">{fps} FPS</span>
              </div>

              <div>
                <div className="text-white/60 mb-1 font-semibold">ระดับภาพสำเร็จรูป (Presets)</div>
                <div className="grid grid-cols-4 gap-1">
                  {(['potato', 'medium', 'high', 'ultra_rtx'] as GraphicsQualityPreset[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      data-testid={`gfx-preset-${p}`}
                      onClick={() => onUpdateGraphicsSettings(getPresetDefaults(p))}
                      className={`py-1 px-1 rounded-lg font-bold text-center cursor-pointer border ${
                        graphicsSettings.preset === p
                          ? 'bg-cyan-500 text-[#090d16] border-cyan-200'
                          : 'bg-white/5 hover:bg-white/10 text-white border-white/10'
                      }`}
                    >
                      <div>{PRESET_LABELS[p].icon}</div>
                      <div className="text-[9px] leading-tight">{PRESET_LABELS[p].name}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between text-white/60 mb-1 font-semibold">
                  <span>🚀 อัพสเกลความละเอียด (Render Scale)</span>
                  <span className="font-mono-num text-cyan-300 font-bold">
                    {Math.round(graphicsSettings.renderScale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={45}
                  max={100}
                  step={5}
                  value={Math.round(graphicsSettings.renderScale * 100)}
                  onChange={(e) =>
                    onUpdateGraphicsSettings({
                      ...graphicsSettings,
                      renderScale: Number(e.target.value) / 100,
                    })
                  }
                  aria-label="Render Scale"
                  className="w-full accent-cyan-400 cursor-pointer mb-1"
                />
                <div className="grid grid-cols-5 gap-1">
                  {[0.5, 0.65, 0.75, 0.9, 1.0].map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      data-testid={`gfx-scale-${Math.round(sc * 100)}`}
                      onClick={() => onUpdateGraphicsSettings({ ...graphicsSettings, renderScale: sc })}
                      className={`py-0.5 rounded font-mono-num font-bold cursor-pointer border ${
                        Math.abs(graphicsSettings.renderScale - sc) < 0.03
                          ? 'bg-emerald-500 text-[#090d16] border-emerald-200'
                          : 'bg-white/5 hover:bg-white/10 text-white/80 border-white/10'
                      }`}
                    >
                      {Math.round(sc * 100)}%
                    </button>
                  ))}
                </div>
              </div>

              {/* Shadow Quality (Off / 2-Cascade / 4-Cascade RTX) */}
              <div className="flex items-center justify-between gap-1">
                <span className="text-white/60 font-semibold">☀️ คุณภาพเงา CSM:</span>
                <div className="flex gap-1">
                  {(['off', 'low', 'high'] as ShadowQualityLevel[]).map((sq) => (
                    <button
                      key={sq}
                      type="button"
                      data-testid={`gfx-shadow-${sq}`}
                      onClick={() =>
                        onUpdateGraphicsSettings({
                          ...graphicsSettings,
                          shadowQuality: sq,
                          shadows: sq !== 'off',
                        })
                      }
                      className={`px-2 py-0.5 rounded font-bold border cursor-pointer ${
                        graphicsSettings.shadowQuality === sq
                          ? 'bg-amber-400 text-[#090d16] border-amber-200'
                          : 'bg-white/5 text-white/65 border-white/10'
                      }`}
                    >
                      {sq === 'off' ? 'ปิด' : sq === 'low' ? 'กลาง' : 'RTX เต็ม'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Individual Post-FX & Atmospheric Toggles */}
              <div>
                <div className="text-white/60 mb-1 font-semibold">✨ เอฟเฟกต์แสง & เงาสะท้อน</div>
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    data-testid="gfx-toggle-ssr"
                    onClick={() =>
                      onUpdateGraphicsSettings({ ...graphicsSettings, ssr: !graphicsSettings.ssr })
                    }
                    className={`py-1 px-1 rounded-lg font-bold border cursor-pointer ${
                      graphicsSettings.ssr
                        ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-200'
                        : 'bg-white/5 border-white/10 text-white/45'
                    }`}
                  >
                    SSR: {graphicsSettings.ssr ? 'เปิด' : 'ปิด'}
                  </button>
                  <button
                    type="button"
                    data-testid="gfx-toggle-bloom"
                    onClick={() => {
                      const bloom = !graphicsSettings.bloom;
                      onUpdateGraphicsSettings({
                        ...graphicsSettings,
                        bloom,
                        postFx: bloom || graphicsSettings.gtao || graphicsSettings.smaa,
                      });
                    }}
                    className={`py-1 px-1 rounded-lg font-bold border cursor-pointer ${
                      graphicsSettings.bloom
                        ? 'bg-fuchsia-500/25 border-fuchsia-400/60 text-fuchsia-200'
                        : 'bg-white/5 border-white/10 text-white/45'
                    }`}
                  >
                    Bloom: {graphicsSettings.bloom ? 'เปิด' : 'ปิด'}
                  </button>
                  <button
                    type="button"
                    data-testid="gfx-toggle-gtao"
                    onClick={() => {
                      const gtao = !graphicsSettings.gtao;
                      onUpdateGraphicsSettings({
                        ...graphicsSettings,
                        gtao,
                        postFx: graphicsSettings.bloom || gtao || graphicsSettings.smaa,
                      });
                    }}
                    className={`py-1 px-1 rounded-lg font-bold border cursor-pointer ${
                      graphicsSettings.gtao
                        ? 'bg-violet-500/25 border-violet-400/60 text-violet-200'
                        : 'bg-white/5 border-white/10 text-white/45'
                    }`}
                  >
                    GTAO: {graphicsSettings.gtao ? 'เปิด' : 'ปิด'}
                  </button>
                  <button
                    type="button"
                    data-testid="gfx-toggle-smaa"
                    onClick={() => {
                      const smaa = !graphicsSettings.smaa;
                      onUpdateGraphicsSettings({
                        ...graphicsSettings,
                        smaa,
                        postFx: graphicsSettings.bloom || graphicsSettings.gtao || smaa,
                      });
                    }}
                    className={`py-1 px-1 rounded-lg font-bold border cursor-pointer ${
                      graphicsSettings.smaa
                        ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                        : 'bg-white/5 border-white/10 text-white/45'
                    }`}
                  >
                    SMAA: {graphicsSettings.smaa ? 'เปิด' : 'ปิด'}
                  </button>
                  <button
                    type="button"
                    data-testid="gfx-toggle-fog"
                    onClick={() =>
                      onUpdateGraphicsSettings({ ...graphicsSettings, fog: !graphicsSettings.fog })
                    }
                    className={`py-1 px-1 rounded-lg font-bold border cursor-pointer col-span-2 ${
                      graphicsSettings.fog
                        ? 'bg-sky-500/25 border-sky-400/60 text-sky-200'
                        : 'bg-white/5 border-white/10 text-white/45'
                    }`}
                  >
                    หมอกบรรยากาศ: {graphicsSettings.fog ? 'เปิด' : 'ปิด'}
                  </button>
                </div>
              </div>

              {/* Draw Distance */}
              <div className="flex items-center justify-between gap-1">
                <span className="text-white/60 font-semibold">🔭 ระยะมองเห็น:</span>
                <div className="flex gap-1">
                  {(['short', 'medium', 'far'] as DrawDistanceLevel[]).map((dd) => (
                    <button
                      key={dd}
                      type="button"
                      onClick={() => onUpdateGraphicsSettings({ ...graphicsSettings, drawDistance: dd })}
                      className={`px-2 py-0.5 rounded font-bold border cursor-pointer ${
                        graphicsSettings.drawDistance === dd
                          ? 'bg-cyan-500 text-[#090d16] border-cyan-200'
                          : 'bg-white/5 text-white/60 border-white/10'
                      }`}
                    >
                      {dd === 'short' ? 'ใกล้' : dd === 'medium' ? 'กลาง' : 'ไกลสุด'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Traffic & Ped Density */}
              <div className="flex items-center justify-between gap-1">
                <span className="text-white/60 font-semibold">🚗 รถ & คน AI:</span>
                <div className="flex gap-1">
                  {(['low', 'normal', 'high'] as TrafficDensityLevel[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onUpdateGraphicsSettings({ ...graphicsSettings, density: d })}
                      className={`px-2 py-0.5 rounded font-bold border cursor-pointer ${
                        graphicsSettings.density === d
                          ? 'bg-cyan-500 text-[#090d16] border-cyan-200'
                          : 'bg-white/5 text-white/60 border-white/10'
                      }`}
                    >
                      {d === 'low' ? 'น้อย' : d === 'normal' ? 'กลาง' : 'เต็ม'}
                    </button>
                  ))}
                </div>
              </div>

              {/* FPS Cap */}
              <div className="flex items-center justify-between gap-1">
                <span className="text-white/60 font-semibold">⚡ ล็อกเฟรม (FPS):</span>
                <div className="flex gap-1">
                  {([0, 60, 30] as FpsCapOption[]).map((cap) => (
                    <button
                      key={cap}
                      type="button"
                      onClick={() => onUpdateGraphicsSettings({ ...graphicsSettings, fpsCap: cap })}
                      className={`px-2 py-0.5 rounded font-bold border cursor-pointer font-mono-num ${
                        graphicsSettings.fpsCap === cap
                          ? 'bg-emerald-400 text-[#090d16] border-emerald-200'
                          : 'bg-white/5 text-white/60 border-white/10'
                      }`}
                    >
                      {cap === 0 ? 'MAX' : `${cap}`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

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

export const HUD = React.memo(HUDInner);

