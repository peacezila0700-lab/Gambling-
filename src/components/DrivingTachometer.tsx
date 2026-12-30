import React, { useState } from 'react';
import { getEngineSwapSpec, TransmissionMode, VehicleGear } from '../engine/vehiclePhysics';
import { CameraMode } from '../engine/threeScene';
import { TurnSignalMode } from '../engine/vehicleController';
import { DrivetrainType, EngineSwapId } from '../types/game';

interface DrivingTachometerProps {
  rpm: number;
  redlineRpm: number;
  gear: number; // -1=R, 0=N, 1..6
  speedKmH: number;
  engineOn: boolean;
  transmissionMode: TransmissionMode;
  isRevving: boolean;
  isBurnout?: boolean;
  wheelSlipRatio?: number;
  drivetrain?: DrivetrainType;
  cameraMode?: CameraMode;
  headlightsOn?: boolean;
  signalMode?: TurnSignalMode;
  fuel: number;
  health: number;
  roadGrip: number;
  nosCharge: number;
  nosActive: boolean;
  evBoostActive?: boolean;
  evPowerKw?: number;
  boostPsi: number;
  downforceKg?: number;
  aeroBalanceFrontPct?: number;
  airbrakeActive?: boolean;
  isFlipped?: boolean;
  latG?: number;
  longG?: number;
  brakeTempC?: number;
  brakeFadePct?: number;
  absActive?: boolean;
  tcsActive?: boolean;
  hydroplaning?: boolean;
  coolantTempC?: number;
  isOverheating?: boolean;
  tireTempC?: number;
  tireWearPct?: number;
  engineSwap: EngineSwapId;
  isElectric: boolean;
  surfaceLabelTh?: string;
  alignmentPull?: number;
  hydrolocked?: boolean;
  audioMuted?: boolean;
  compact?: boolean;
  onRecoverFlipped?: () => void;
  onToggleAudioMute?: () => void;
  onToggleEngine: () => void;
  onToggleTransmission: () => void;
  onShiftGear: (delta: 1 | -1) => void;
  onSetGear?: (gear: VehicleGear) => void;
  onToggleNeutral?: () => void;
  onCycleCamera?: () => void;
  onToggleHeadlights?: () => void;
  onToggleSignal?: (mode: 'left' | 'right' | 'hazard') => void;
}

const DrivingTachometerInner: React.FC<DrivingTachometerProps> = ({
  rpm,
  redlineRpm,
  gear,
  speedKmH,
  engineOn,
  transmissionMode,
  isRevving,
  isBurnout = false,
  wheelSlipRatio = 0,
  drivetrain = 'rwd',
  cameraMode = 'chase',
  headlightsOn = true,
  signalMode = 'off',
  fuel,
  health,
  roadGrip,
  nosCharge,
  nosActive,
  evBoostActive = false,
  evPowerKw = 0,
  boostPsi,
  downforceKg = 0,
  aeroBalanceFrontPct = 45,
  airbrakeActive = false,
  isFlipped = false,
  latG = 0,
  longG = 0,
  brakeTempC = 65,
  brakeFadePct = 0,
  absActive = false,
  tcsActive = false,
  hydroplaning = false,
  coolantTempC = 88,
  isOverheating = false,
  tireTempC = 52,
  tireWearPct = 100,
  engineSwap,
  isElectric,
  surfaceLabelTh,
  alignmentPull = 0,
  hydrolocked = false,
  audioMuted = false,
  compact = false,
  onRecoverFlipped,
  onToggleAudioMute,
  onToggleEngine,
  onToggleTransmission,
  onShiftGear,
  onSetGear,
  onToggleNeutral,
  onCycleCamera,
  onToggleHeadlights,
  onToggleSignal,
}) => {
  const [showDetails, setShowDetails] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);

  const showEvSpin = !isElectric || speedKmH > 0 || isRevving || isBurnout || wheelSlipRatio >= 0.08;
  const effectiveRpm = !showEvSpin ? 0 : rpm;
  const maxDialRpm = Math.max(9000, redlineRpm + 500);
  const ratio = engineOn ? Math.max(0, Math.min(1, effectiveRpm / maxDialRpm)) : 0;

  // Forza Horizon 5 inspired open-bottom 270-deg corner tachometer arc (7:30 -> 4:30)
  const startAngle = 225;
  const sweep = 270;
  const needleAngle = startAngle + ratio * sweep;
  const isRedline = engineOn && effectiveRpm >= redlineRpm * 0.88;
  const gearLabel = !engineOn
    ? 'OFF'
    : isElectric && gear >= 1
    ? 'D'
    : gear === -1
    ? 'R'
    : gear === 0
    ? 'N'
    : String(gear);

  const cx = 74;
  const cy = 72;
  const r = 56;
  const toXY = (deg: number, rad = r) => {
    const rads = ((deg - 90) * Math.PI) / 180;
    return { x: cx + rad * Math.cos(rads), y: cy + rad * Math.sin(rads) };
  };

  const arcPath = (fromDeg: number, toDeg: number, rad = r) => {
    const p1 = toXY(fromDeg, rad);
    const p2 = toXY(toDeg, rad);
    const largeArc = toDeg - fromDeg > 180 ? 1 : 0;
    return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} A ${rad} ${rad} 0 ${largeArc} 1 ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  };

  const activeEndDeg = startAngle + Math.max(1.8, ratio * sweep);
  const redStartDeg = startAngle + (redlineRpm / maxDialRpm) * sweep * 0.86;
  const tipOuter = toXY(needleAngle, 61);
  const tipInner = toXY(needleAngle, 48);

  const swapBadge =
    engineSwap === 'stock'
      ? isElectric
        ? 'EV'
        : 'STOCK'
      : getEngineSwapSpec(engineSwap).id.toUpperCase().replace('_', ' ');

  const slipPct = Math.round(Math.max(0, Math.min(1, wheelSlipRatio)) * 100);
  const camLabel =
    cameraMode === 'chase_close'
      ? 'Sport'
      : cameraMode === 'hood'
      ? 'Hood'
      : cameraMode === 'cockpit'
      ? 'Cockpit'
      : cameraMode === 'bumper'
      ? 'Bumper'
      : 'Chase';

  const arcColor = isOverheating
    ? '#ef4444'
    : (!isElectric && nosActive) || (isElectric && evBoostActive)
    ? '#38bdf8'
    : isRedline
    ? '#f43f5e'
    : isElectric
    ? '#22d3ee'
    : isBurnout || isRevving
    ? '#facc15'
    : '#f8fafc';

  const statusTag = isFlipped
    ? { text: '🔄 รถพลิกคว่ำ!', cls: 'bg-rose-600 text-white animate-pulse' }
    : hydrolocked
    ? { text: '🌊 HYDROLOCK', cls: 'bg-rose-600 text-white' }
    : hydroplaning
    ? { text: '🌧️ เหินน้ำ (HYDROPLANE)', cls: 'bg-sky-500 text-[#090d16]' }
    : airbrakeActive
    ? { text: '🪽 AIRBRAKE', cls: 'bg-amber-400 text-[#090d16]' }
    : isOverheating
    ? { text: '🌡️ เครื่องร้อนจัด', cls: 'bg-rose-600 text-white' }
    : !isElectric && nosActive
    ? { text: '🔥 NOS BOOST', cls: 'bg-cyan-400 text-[#090d16]' }
    : isElectric && evBoostActive
    ? { text: '⚡ OVERBOOST', cls: 'bg-emerald-400 text-[#090d16]' }
    : isBurnout
    ? { text: '💨 BURNOUT', cls: 'bg-amber-400 text-[#090d16]' }
    : isRevving
    ? { text: 'LAUNCH', cls: 'bg-amber-400 text-[#090d16]' }
    : null;

  const gMag = Math.hypot(latG, longG);
  const gDotX = 20 + Math.max(-15, Math.min(15, latG * 8.5));
  const gDotY = 20 + Math.max(-15, Math.min(15, longG * 8.5));

  if (compact) {
    return (
      <div
        data-testid="driving-tachometer"
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto select-none flex flex-col items-end gap-1"
      >
        {isFlipped && onRecoverFlipped && (
          <button
            type="button"
            data-testid="btn-recover-flipped"
            onClick={onRecoverFlipped}
            className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#090d16] text-[10px] font-black shadow-lg cursor-pointer active:scale-95"
          >
            🔄 พลิกตั้งล้อ [R]
          </button>
        )}
        {statusTag && !isFlipped && (
          <div className={`px-2 py-0.5 rounded text-[9px] font-black tracking-wide shadow ${statusTag.cls}`}>
            {statusTag.text}
          </div>
        )}
        <div className="bg-[#090d16]/88 border border-white/15 rounded-xl px-2.5 py-1.5 shadow-xl flex items-center gap-2 text-white">
          <div className="flex items-baseline gap-1 font-mono-num">
            <span className="text-xl font-black leading-none">{speedKmH}</span>
            <span className="text-[8px] font-bold text-slate-400">KM/H</span>
          </div>
          <span
            className={`px-1.5 py-0.5 rounded font-mono-num text-[11px] font-black border ${
              gear === -1
                ? 'border-rose-400/70 text-rose-300 bg-rose-950/60'
                : isElectric
                ? 'border-cyan-400/70 text-cyan-300 bg-cyan-950/60'
                : 'border-amber-400/70 text-amber-300 bg-amber-950/50'
            }`}
          >
            {gearLabel}
          </span>
          <div className="w-12 flex flex-col gap-0.5">
            <div className="h-1.5 w-full bg-white/15 rounded-full overflow-hidden">
              <div
                className="h-full transition-all"
                style={{ width: `${Math.round(ratio * 100)}%`, backgroundColor: arcColor }}
              />
            </div>
            <div className="flex justify-between text-[8px] font-mono-num text-white/70">
              <span>{isElectric ? '🔋' : '⛽'}{Math.round(fuel)}%</span>
              <span>🔧{Math.round(health)}%</span>
            </div>
          </div>
          <button
            type="button"
            data-testid="btn-engine-start"
            onClick={onToggleEngine}
            className={`px-1.5 py-0.5 rounded-md text-[9px] font-black cursor-pointer active:scale-95 ${
              engineOn ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
            }`}
          >
            {engineOn ? 'ON' : 'START'}
          </button>
          {!isElectric && (
            <button
              type="button"
              data-testid="btn-transmission-mode"
              onClick={onToggleTransmission}
              className={`px-1.5 py-0.5 rounded-md text-[9px] font-black cursor-pointer active:scale-95 ${
                transmissionMode === 'manual' ? 'bg-amber-400 text-[#090d16]' : 'bg-white/12 text-sky-300'
              }`}
            >
              {transmissionMode === 'manual' ? 'MT กระปุก' : 'AT'}
            </button>
          )}
          {!isElectric && onToggleNeutral && (
            <button
              type="button"
              data-testid="btn-neutral-rev"
              onClick={onToggleNeutral}
              title="เกียร์ว่าง N สำหรับเบิ้ลเครื่อง [N]"
              className={`px-1.5 py-0.5 rounded-md text-[9px] font-black cursor-pointer active:scale-95 ${
                gear === 0 ? 'bg-amber-400 text-[#090d16] ring-1 ring-white' : 'bg-white/12 text-amber-300'
              }`}
            >
              N
            </button>
          )}
          {!isElectric && transmissionMode === 'manual' && (
            <>
              <button
                type="button"
                data-testid="btn-gear-down"
                onClick={() => onShiftGear(-1)}
                aria-label="ลดเกียร์"
                className="px-1.5 py-0.5 rounded bg-white/15 text-white text-[10px] font-black"
              >
                -
              </button>
              <button
                type="button"
                data-testid="btn-gear-up"
                onClick={() => onShiftGear(1)}
                aria-label="เพิ่มเกียร์"
                className="px-1.5 py-0.5 rounded bg-amber-400 text-[#090d16] text-[10px] font-black"
              >
                +
              </button>
            </>
          )}
          {onCycleCamera && (
            <button
              type="button"
              data-testid="btn-camera-mode"
              onClick={onCycleCamera}
              aria-label="เปลี่ยนมุมกล้อง"
              className="px-1.5 py-0.5 rounded-md bg-white/12 text-cyan-200 text-[9px] font-bold cursor-pointer active:scale-95"
            >
              🎥
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="driving-tachometer"
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-auto select-none flex flex-col items-end gap-1.5"
    >
      {/* Flipped Recovery Button (instant upright recovery via click or R key) */}
      {isFlipped && onRecoverFlipped && (
        <button
          type="button"
          data-testid="btn-recover-flipped"
          onClick={onRecoverFlipped}
          className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#090d16] text-xs font-black tracking-wide shadow-xl cursor-pointer active:scale-95"
        >
          🔄 รถพลิกคว่ำ! กด R เพื่อพลิกตั้งล้อ
        </button>
      )}

      {/* Dynamic Status Alert (only appears during active event) */}
      {statusTag && !isFlipped && (
        <div
          className={`px-2.5 py-0.5 rounded-md text-[10px] font-black tracking-wide shadow-lg ${statusTag.cls}`}
        >
          {statusTag.text}
        </div>
      )}

      {/* Main Corner Open-Arc Speedometer + Telemetry Strip (no bulky box!) */}
      <div className="flex items-end gap-2">
        {/* Compact 2D G-Force Meter + Live Downforce / Brake Temp Strip */}
        <div
          data-testid="driving-gforce-card"
          className="bg-[#090d16]/76 border border-white/12 rounded-xl px-2 py-1.5 shadow-lg flex flex-col items-center gap-1 min-w-[66px]"
        >
          <svg viewBox="0 0 40 40" className="w-10 h-10">
            <circle cx="20" cy="20" r="17" fill="rgba(15,23,42,0.85)" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
            <circle cx="20" cy="20" r="8.5" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="0.8" />
            <line x1="20" y1="3" x2="20" y2="37" stroke="rgba(255,255,255,0.12)" strokeWidth="0.7" />
            <line x1="3" y1="20" x2="37" y2="20" stroke="rgba(255,255,255,0.12)" strokeWidth="0.7" />
            <circle
              cx={gDotX}
              cy={gDotY}
              r="3.2"
              fill={gMag >= 1.2 ? '#fb7185' : gMag >= 0.65 ? '#facc15' : '#38bdf8'}
            />
          </svg>
          <div className="text-[9px] font-mono-num font-bold text-slate-200 leading-none" data-testid="tach-gforce">
            {gMag.toFixed(2)}G
          </div>
          <div
            className={`text-[8.5px] font-mono-num font-bold leading-none ${
              downforceKg >= 120 ? 'text-cyan-300' : 'text-sky-200/80'
            }`}
            title={`แรงกดแอโร่ ${Math.round(downforceKg)} kgf (หน้า ${aeroBalanceFrontPct}% / หลัง ${100 - aeroBalanceFrontPct}%)`}
            data-testid="tach-downforce-live"
          >
            DF {Math.round(downforceKg)}kg
          </div>
          <div
            className={`text-[8.5px] font-mono-num leading-none ${
              brakeFadePct > 0
                ? 'text-rose-400 font-black'
                : brakeTempC >= 360
                ? 'text-amber-300 font-bold'
                : 'text-slate-400'
            }`}
            title={`อุณหภูมิจานเบรก ${Math.round(brakeTempC)}°C${brakeFadePct > 0 ? ` (เบรกเฟด -${brakeFadePct}%)` : ''}`}
            data-testid="tach-brake-temp"
          >
            BRK {Math.round(brakeTempC)}°
          </div>
          {(absActive || tcsActive || airbrakeActive) && (
            <div className="flex items-center gap-0.5 text-[7.5px] font-black tracking-tight">
              {absActive && <span className="px-1 py-0.2 rounded bg-amber-400 text-[#090d16]">ABS</span>}
              {tcsActive && <span className="px-1 py-0.2 rounded bg-cyan-400 text-[#090d16]">TCS</span>}
              {airbrakeActive && <span className="px-1 py-0.2 rounded bg-rose-500 text-white">AB</span>}
            </div>
          )}
        </div>

        {/* Sleek Inline Telemetry Column */}
        <div className="bg-[#090d16]/76 border border-white/12 rounded-xl px-2.5 py-1.5 shadow-lg flex flex-col gap-1 min-w-[116px]">
          <div className="flex items-center justify-between gap-1.5 text-[9.5px] font-mono-num">
            <span className="font-black text-white/80 tracking-tight truncate max-w-[68px]">{swapBadge}</span>
            <span
              data-testid="hud-drivetrain-badge"
              className="font-black uppercase text-cyan-300"
            >
              {drivetrain}
            </span>
          </div>

          {/* 2x2 Ultra-Compact Vital Indicators */}
          <div className="grid grid-cols-2 gap-x-2.5 gap-y-1 text-[10px] font-mono-num">
            <div className="flex items-center justify-between gap-1" title={isElectric ? 'แบตเตอรี่ EV & ระยะวิ่ง WLTP' : 'น้ำมันเชื้อเพลิง'}>
              <span className="text-white/55">{isElectric ? '🔋' : '⛽'}</span>
              <span className={fuel < 20 ? 'text-rose-400 font-bold' : 'text-white/90 font-semibold'}>
                {isElectric ? `${Math.round(fuel)}%·${Math.round(fuel * 5.2)}km` : `${Math.round(fuel)}%`}
              </span>
            </div>
            <div className="flex items-center justify-between gap-1" title="อุณหภูมิเครื่องยนต์ / อินเวอร์เตอร์">
              <span className="text-white/55">{isElectric ? 'INV' : '🌡️'}</span>
              <span
                className={
                  isOverheating
                    ? 'text-rose-400 font-black'
                    : coolantTempC >= 100
                    ? 'text-amber-300 font-bold'
                    : 'text-cyan-300 font-semibold'
                }
              >
                {Math.round(coolantTempC)}°
              </span>
            </div>
            <div className="flex items-center justify-between gap-1" title="สภาพตัวรถ">
              <span className="text-white/55">🔧</span>
              <span
                className={
                  health < 35 ? 'text-rose-400 font-bold' : health < 65 ? 'text-amber-300 font-semibold' : 'text-emerald-300 font-semibold'
                }
              >
                {Math.round(health)}%
              </span>
            </div>
            <div className="flex items-center justify-between gap-1" title={isElectric ? 'กำลังมอเตอร์ / Regen kW' : 'ถัง NOS / บูสต์'}>
              <span className="text-white/55">{isElectric ? '⚡' : '🔥'}</span>
              <span
                className={
                  isElectric
                    ? evPowerKw < -4
                      ? 'text-emerald-300 font-black'
                      : 'text-cyan-300 font-semibold'
                    : nosCharge < 15
                    ? 'text-rose-400 font-bold'
                    : 'text-sky-300 font-semibold'
                }
              >
                {isElectric
                  ? evPowerKw < -4
                    ? `R-${Math.abs(evPowerKw)}kW`
                    : `+${Math.max(0, evPowerKw)}kW`
                  : `${Math.round(nosCharge)}%`}
              </span>
            </div>
          </div>

          {/* Slim NOS / Fuel Bar + Optional Slip indicator */}
          <div className="h-[3px] w-full bg-white/12 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all ${
                isElectric
                  ? fuel < 20
                    ? 'bg-rose-500'
                    : 'bg-emerald-400'
                  : nosActive
                  ? 'bg-cyan-300'
                  : 'bg-sky-400'
              }`}
              style={{ width: `${Math.max(0, Math.min(100, isElectric ? fuel : nosCharge))}%` }}
            />
          </div>

          {/* Expandable Deep Telemetry Drawer (off by default to keep HUD crisp!) */}
          {showDetails && (
            <div className="pt-1 mt-0.5 border-t border-white/10 space-y-0.5 text-[9.5px] font-mono-num text-white/80">
              <div className="flex justify-between">
                <span className="text-white/50">ยาง / อุณหภูมิ</span>
                <span>
                  {Math.round(tireWearPct)}% · {Math.round(tireTempC)}°
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">เกาะถนน / สลิป</span>
                <span className={slipPct >= 30 ? 'text-amber-300 font-bold' : ''}>
                  {Math.round(roadGrip * 100)}% · {slipPct}%
                </span>
              </div>
              {!isElectric && (
                <div className="flex justify-between">
                  <span className="text-white/50">เทอร์โบ</span>
                  <span className="text-amber-300">{boostPsi.toFixed(1)} PSI</span>
                </div>
              )}
              <div className="flex justify-between" data-testid="tach-downforce">
                <span className="text-white/50">แรงกด (DF)</span>
                <span className={downforceKg >= 120 ? 'text-cyan-300 font-bold' : 'text-sky-200'}>
                  {Math.round(downforceKg)} kg ({aeroBalanceFrontPct}/{100 - aeroBalanceFrontPct})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">จานเบรก</span>
                <span className={brakeFadePct > 0 ? 'text-rose-400 font-bold' : brakeTempC >= 360 ? 'text-amber-300' : ''}>
                  {Math.round(brakeTempC)}°C{brakeFadePct > 0 ? ` (-${brakeFadePct}%)` : ''}
                </span>
              </div>
              {surfaceLabelTh && (
                <div className="text-[9px] text-slate-300 truncate">{surfaceLabelTh}</div>
              )}
              {Math.abs(alignmentPull) >= 0.06 && (
                <div className="text-[9px] text-amber-300 font-bold">⚠️ ศูนย์ล้อเบี้ยว</div>
              )}
            </div>
          )}
        </div>

        {/* Corner Open-Arc SVG Speedometer / Tachometer + 10-LED GT3 Shift-Light Strip */}
        <div className="relative w-[134px] shrink-0 flex flex-col items-center">
          {!isElectric && (
            <div
              data-testid="tach-shift-lights"
              className="flex items-center gap-[3px] mb-0.5 px-1.5 py-0.5 rounded-full bg-[#070b14]/75 border border-white/10"
              aria-label="Shift lights"
            >
              {Array.from({ length: 10 }, (_, idx) => {
                const threshold = 0.56 + idx * 0.036;
                const lit = engineOn && ratio >= threshold;
                const ledColor =
                  idx < 4
                    ? lit
                      ? '#22c55e'
                      : 'rgba(255,255,255,0.12)'
                    : idx < 7
                    ? lit
                      ? '#facc15'
                      : 'rgba(255,255,255,0.12)'
                    : lit
                    ? '#ef4444'
                    : 'rgba(255,255,255,0.12)';
                return (
                  <span
                    key={idx}
                    className={`w-[7px] h-[5px] rounded-full transition-colors duration-75 ${
                      lit && isRedline ? 'animate-pulse' : ''
                    }`}
                    style={{
                      backgroundColor: ledColor,
                      boxShadow: lit ? `0 0 6px ${ledColor}` : 'none',
                    }}
                  />
                );
              })}
            </div>
          )}
          <div className="relative w-[134px] h-[122px]">
          <svg viewBox="0 0 148 134" className="w-full h-full drop-shadow-[0_4px_14px_rgba(0,0,0,0.75)]">
            <defs>
              <radialGradient id="cornerDialScrim" cx="50%" cy="54%" r="52%">
                <stop offset="0%" stopColor="#070b14" stopOpacity="0.72" />
                <stop offset="78%" stopColor="#070b14" stopOpacity="0.42" />
                <stop offset="100%" stopColor="#070b14" stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle cx={cx} cy={cy} r="64" fill="url(#cornerDialScrim)" />

            {/* Outer Track */}
            <path
              d={arcPath(startAngle, startAngle + sweep)}
              fill="none"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="6.5"
              strokeLinecap="round"
            />
            {/* Redline Zone */}
            <path
              d={arcPath(redStartDeg, startAngle + sweep)}
              fill="none"
              stroke={isElectric ? 'rgba(34,211,238,0.48)' : 'rgba(244,63,94,0.52)'}
              strokeWidth="6.5"
              strokeLinecap="round"
            />
            {/* Active RPM Sweep */}
            {engineOn && (
              <path
                d={arcPath(startAngle, activeEndDeg)}
                fill="none"
                stroke={arcColor}
                strokeWidth="7"
                strokeLinecap="round"
              />
            )}
            {/* Precision Needle Tip */}
            {engineOn && (
              <line
                x1={tipInner.x}
                y1={tipInner.y}
                x2={tipOuter.x}
                y2={tipOuter.y}
                stroke={isRedline ? '#fb7185' : '#ffffff'}
                strokeWidth="3"
                strokeLinecap="round"
              />
            )}

            {/* Giant Crisp Speed Digital Readout */}
            <text
              x={cx}
              y={cy + 6}
              textAnchor="middle"
              fontSize="34"
              fontWeight="900"
              fill="#ffffff"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              {speedKmH}
            </text>
            <text
              x={cx}
              y={cy + 22}
              textAnchor="middle"
              fontSize="9"
              fontWeight="700"
              letterSpacing="1.4"
              fill="#94a3b8"
              fontFamily="sans-serif"
            >
              KM/H
            </text>

            {/* Nested Gear Badge at Top Inside Arc */}
            <rect
              x={cx - 17}
              y={cy - 40}
              width="34"
              height="20"
              rx="6"
              fill="rgba(9,13,22,0.85)"
              stroke={gear === -1 ? '#f43f5e' : isElectric ? '#22d3ee' : '#facc15'}
              strokeWidth="1.2"
            />
            <text
              x={cx}
              y={cy - 26}
              textAnchor="middle"
              fontSize="12.5"
              fontWeight="900"
              fill={gear === -1 ? '#fb7185' : isElectric ? '#22d3ee' : '#facc15'}
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              {gearLabel}
            </text>

            {/* Bottom Micro RPM Readout */}
            <text
              x={cx}
              y={cy + 46}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill={isRedline ? '#fb7185' : isElectric ? '#67e8f9' : '#cbd5e1'}
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              {!engineOn
                ? hydrolocked
                  ? 'HYDROLOCK'
                  : 'ENGINE OFF'
                : isElectric
                ? !showEvSpin
                  ? 'EV READY'
                  : `${effectiveRpm.toLocaleString('en-US')} RPM`
                : `${effectiveRpm.toLocaleString('en-US')} RPM`}
            </text>
          </svg>
          </div>
        </div>
      </div>

      {/* Minimalist 4-Button Driving Strip with Clean Overflow Popover */}
      <div className="relative">
        {controlsOpen && (
          <div className="absolute right-full mr-2 bottom-0 z-50 bg-[#0b0f17]/92 border border-white/15 rounded-xl p-1.5 shadow-2xl flex items-center gap-1 text-[10px] font-semibold">
            <button
              type="button"
              data-testid="btn-engine-start"
              onClick={onToggleEngine}
              title="สตาร์ท/ดับเครื่องยนต์ [I]"
              className={`px-2 py-1 rounded-lg border cursor-pointer active:scale-95 whitespace-nowrap ${
                engineOn
                  ? 'bg-white/10 border-white/15 text-slate-100'
                  : 'bg-rose-500/20 border-rose-400/40 text-rose-200'
              }`}
            >
              {engineOn ? 'Engine ON' : 'START'}
            </button>
            {!isElectric && onToggleNeutral && (
              <button
                type="button"
                data-testid="btn-neutral-rev"
                onClick={onToggleNeutral}
                title="เข้าเกียร์ว่าง (N) [N]"
                className={`px-2 py-1 rounded-lg border cursor-pointer active:scale-95 whitespace-nowrap ${
                  gear === 0
                    ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                    : 'bg-white/6 border-white/10 text-slate-300'
                }`}
              >
                N
              </button>
            )}
            {onToggleSignal && (
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  data-testid="btn-signal-left"
                  onClick={() => onToggleSignal('left')}
                  aria-label="ไฟเลี้ยวซ้าย"
                  className={`px-1.5 py-1 rounded-lg cursor-pointer ${
                    signalMode === 'left' || signalMode === 'hazard' ? 'bg-amber-400/25 text-amber-200' : 'bg-white/6 text-slate-400'
                  }`}
                >
                  ◀
                </button>
                <button
                  type="button"
                  data-testid="btn-signal-hazard"
                  onClick={() => onToggleSignal('hazard')}
                  aria-label="ไฟฉุกเฉิน"
                  className={`px-1.5 py-1 rounded-lg cursor-pointer ${
                    signalMode === 'hazard' ? 'bg-rose-500/25 text-rose-200' : 'bg-white/6 text-slate-400'
                  }`}
                >
                  ⚠
                </button>
                <button
                  type="button"
                  data-testid="btn-signal-right"
                  onClick={() => onToggleSignal('right')}
                  aria-label="ไฟเลี้ยวขวา"
                  className={`px-1.5 py-1 rounded-lg cursor-pointer ${
                    signalMode === 'right' || signalMode === 'hazard' ? 'bg-amber-400/25 text-amber-200' : 'bg-white/6 text-slate-400'
                  }`}
                >
                  ▶
                </button>
              </div>
            )}
            {onToggleAudioMute && (
              <button
                type="button"
                data-testid="btn-audio-mute"
                onClick={onToggleAudioMute}
                aria-label={audioMuted ? 'เปิดเสียง' : 'ปิดเสียง'}
                className="px-2 py-1 rounded-lg bg-white/6 hover:bg-white/14 text-slate-200 cursor-pointer"
              >
                {audioMuted ? '🔇' : '🔊'}
              </button>
            )}
            <button
              type="button"
              data-testid="btn-telemetry-details"
              onClick={() => setShowDetails((prev) => !prev)}
              aria-label="รายละเอียดเทเลเมทรี"
              className={`px-2 py-1 rounded-lg cursor-pointer ${
                showDetails ? 'bg-white/18 text-white' : 'bg-white/6 text-slate-400 hover:text-white'
              }`}
            >
              i
            </button>
          </div>
        )}

        <div className="bg-[#0b0f17]/78 backdrop-blur-md border border-white/12 rounded-xl px-1.5 py-1 shadow-xl flex items-center gap-1 text-[10px] font-semibold">
          {!isElectric && (
            <button
              type="button"
              data-testid="btn-transmission-mode"
              onClick={onToggleTransmission}
              title="สลับเกียร์ออโต้ / กระปุก"
              className={`px-2 py-0.5 rounded-lg border cursor-pointer active:scale-95 ${
                transmissionMode === 'manual'
                  ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                  : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/[0.08] text-slate-200'
              }`}
            >
              {transmissionMode === 'manual' ? `MT ${gear === -1 ? 'R' : gear === 0 ? 'N' : gear}` : 'AT'}
            </button>
          )}

          {onCycleCamera && (
            <button
              type="button"
              data-testid="btn-camera-mode"
              onClick={onCycleCamera}
              title="เปลี่ยนมุมกล้อง [C]"
              className="px-2 py-0.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.08] text-slate-200 cursor-pointer active:scale-95 whitespace-nowrap"
            >
              {camLabel}
            </button>
          )}

          {onToggleHeadlights && (
            <button
              type="button"
              data-testid="btn-headlights"
              onClick={onToggleHeadlights}
              aria-label="ไฟหน้า"
              title="เปิด/ปิดไฟหน้า [L]"
              className={`px-1.5 py-0.5 rounded-lg border cursor-pointer active:scale-95 ${
                headlightsOn
                  ? 'bg-white/14 border-white/20 text-amber-200'
                  : 'bg-white/[0.04] border-white/[0.06] text-slate-500'
              }`}
            >
              💡
            </button>
          )}

          <button
            type="button"
            data-testid="btn-vehicle-more"
            onClick={() => setControlsOpen((prev) => !prev)}
            aria-label="เมนูควบคุมรถเพิ่มเติม"
            title="ควบคุมรถเพิ่มเติม (Engine / ไฟเลี้ยว / เสียง / Telemetry)"
            className={`px-1.5 py-0.5 rounded-lg border cursor-pointer active:scale-95 ${
              controlsOpen
                ? 'bg-white/18 border-white/25 text-white'
                : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/[0.08] text-slate-300'
            }`}
          >
            ⋯
          </button>
        </div>
      </div>
    </div>
  );
};

export const DrivingTachometer = React.memo(DrivingTachometerInner);

