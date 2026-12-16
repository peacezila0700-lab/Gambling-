import React from 'react';
import { getEngineSwapSpec, TransmissionMode } from '../engine/vehiclePhysics';
import { EngineSwapId } from '../types/game';

interface DrivingTachometerProps {
  rpm: number;
  redlineRpm: number;
  gear: number; // -1=R, 0=N, 1..6
  speedKmH: number;
  engineOn: boolean;
  transmissionMode: TransmissionMode;
  isRevving: boolean;
  isBurnout?: boolean;
  fuel: number;
  health: number;
  roadGrip: number;
  nosCharge: number;
  nosActive: boolean;
  evBoostActive?: boolean;
  evPowerKw?: number;
  boostPsi: number;
  coolantTempC?: number;
  isOverheating?: boolean;
  tireTempC?: number;
  tireWearPct?: number;
  engineSwap: EngineSwapId;
  isElectric: boolean;
  onToggleEngine: () => void;
  onToggleTransmission: () => void;
  onShiftGear: (delta: 1 | -1) => void;
}

export const DrivingTachometer: React.FC<DrivingTachometerProps> = ({
  rpm,
  redlineRpm,
  gear,
  speedKmH,
  engineOn,
  transmissionMode,
  isRevving,
  isBurnout = false,
  fuel,
  health,
  roadGrip,
  nosCharge,
  nosActive,
  evBoostActive = false,
  evPowerKw = 0,
  boostPsi,
  coolantTempC = 88,
  isOverheating = false,
  tireTempC = 52,
  tireWearPct = 100,
  engineSwap,
  isElectric,
  onToggleEngine,
  onToggleTransmission,
  onShiftGear,
}) => {
  const maxDialRpm = Math.max(9000, redlineRpm + 500);
  const ratio = engineOn ? Math.max(0, Math.min(1, rpm / maxDialRpm)) : 0;
  const startAngle = 140;
  const sweep = 260;
  const needleAngle = startAngle + ratio * sweep;
  const isRedline = engineOn && rpm >= redlineRpm * 0.88;
  const gearLabel = !engineOn
    ? 'OFF'
    : isElectric && gear >= 1
    ? 'D'
    : gear === -1
    ? 'R'
    : gear === 0
    ? 'N'
    : String(gear);

  const cx = 64;
  const cy = 64;
  const r = 50;
  const toXY = (deg: number, rad = r) => {
    const rads = ((deg - 90) * Math.PI) / 180;
    return { x: cx + rad * Math.cos(rads), y: cy + rad * Math.sin(rads) };
  };

  const arcPath = (fromDeg: number, toDeg: number) => {
    const p1 = toXY(fromDeg);
    const p2 = toXY(toDeg);
    const largeArc = toDeg - fromDeg > 180 ? 1 : 0;
    return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  };

  const activeEndDeg = startAngle + Math.max(2, ratio * sweep);
  const redStartDeg = startAngle + (redlineRpm / maxDialRpm) * sweep * 0.86;
  const tipOuter = toXY(needleAngle, 53);
  const tipInner = toXY(needleAngle, 39);
  const swapBadge =
    engineSwap === 'stock'
      ? isElectric
        ? 'EV DRIVE'
        : 'STOCK'
      : getEngineSwapSpec(engineSwap).id.toUpperCase().replace('_', ' ');

  const thermalPct = Math.max(0, Math.min(100, ((coolantTempC - 40) / 90) * 100));

  return (
    <div
      data-testid="driving-tachometer"
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-auto select-none bg-[#090d16]/94 border border-cyan-400/25 rounded-2xl p-2 sm:p-2.5 shadow-2xl flex items-center gap-2.5"
    >
      {/* Analog + Digital Automotive RPM Dial */}
      <div className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0">
        <svg viewBox="0 0 128 128" className="w-full h-full">
          <path
            d={arcPath(startAngle, startAngle + sweep)}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d={arcPath(redStartDeg, startAngle + sweep)}
            fill="none"
            stroke={isElectric ? 'rgba(56,189,248,0.45)' : 'rgba(244,63,94,0.45)'}
            strokeWidth="8"
            strokeLinecap="round"
          />
          {engineOn && (
            <path
              d={arcPath(startAngle, activeEndDeg)}
              fill="none"
              stroke={
                isOverheating
                  ? '#ef4444'
                  : (!isElectric && nosActive) || (isElectric && evBoostActive)
                  ? '#38bdf8'
                  : isRedline
                  ? '#f43f5e'
                  : isElectric
                  ? '#22d3ee'
                  : isRevving
                  ? '#facc15'
                  : '#38bdf8'
              }
              strokeWidth="8"
              strokeLinecap="round"
            />
          )}
          <line
            x1={tipInner.x}
            y1={tipInner.y}
            x2={tipOuter.x}
            y2={tipOuter.y}
            stroke={isRedline ? '#fb7185' : '#ffffff'}
            strokeWidth="3.2"
            strokeLinecap="round"
          />

          <text
            x={cx}
            y={cy - 9}
            textAnchor="middle"
            fontSize="21"
            fontWeight="900"
            fill={gear === -1 ? '#f43f5e' : isElectric ? '#22d3ee' : '#facc15'}
            fontFamily="monospace"
          >
            {gearLabel}
          </text>
          <text x={cx} y={cy + 18} textAnchor="middle" fontSize="18" fontWeight="900" fill="#ffffff" fontFamily="monospace">
            {speedKmH}
          </text>
          <text x={cx} y={cy + 31} textAnchor="middle" fontSize="8.5" fill="#94a3b8" fontFamily="sans-serif">
            KM/H
          </text>
        </svg>

        {isOverheating ? (
          <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-black tracking-tight whitespace-nowrap shadow">
            🌡️ หม้อน้ำร้อน!
          </div>
        ) : !isElectric && nosActive ? (
          <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-cyan-400 text-[#090d16] text-[9px] font-black tracking-tight whitespace-nowrap shadow">
            🔥 NOS BOOST
          </div>
        ) : isElectric && evBoostActive ? (
          <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-emerald-400 text-[#090d16] text-[9px] font-black tracking-tight whitespace-nowrap shadow">
            ⚡ LUDICROUS
          </div>
        ) : isBurnout ? (
          <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-amber-400 text-[#090d16] text-[9px] font-black tracking-tight whitespace-nowrap shadow">
            💨 BURNOUT!
          </div>
        ) : isRevving ? (
          <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-amber-400 text-[#090d16] text-[9px] font-black tracking-tight whitespace-nowrap shadow">
            LAUNCH!
          </div>
        ) : null}
      </div>

      {/* Right Automotive Telemetry Cluster */}
      <div className="flex flex-col gap-1 min-w-[134px]">
        <div className="flex items-center justify-between gap-1 text-[9px] font-mono-num">
          <span
            className={`px-1.5 py-0.5 rounded font-black tracking-tight ${
              isElectric
                ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40'
                : 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
            }`}
          >
            {swapBadge}
          </span>
          <span className={isElectric ? (evPowerKw < 0 ? 'text-emerald-300 font-bold' : 'text-cyan-300 font-bold') : 'text-amber-300 font-bold'}>
            {isElectric
              ? evPowerKw < 0
                ? `REGEN ${Math.abs(evPowerKw)}kW`
                : `${Math.max(0, evPowerKw)} kW`
              : `${boostPsi.toFixed(1)} PSI`}
          </span>
        </div>

        <div className="flex items-center justify-between text-[10px] font-mono-num">
          <span className={isRedline ? 'text-rose-400 font-bold' : 'text-sky-300 font-bold'}>
            {engineOn ? `${rpm.toLocaleString('en-US')} RPM` : 'เครื่องดับ'}
          </span>
          <span className="text-white/60">เกาะ {Math.round(roadGrip * 100)}%</span>
        </div>

        <div className="flex gap-1">
          <button
            type="button"
            data-testid="btn-engine-start"
            onClick={onToggleEngine}
            className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-extrabold border cursor-pointer active:scale-95 transition-transform ${
              engineOn
                ? 'bg-emerald-600/90 border-emerald-300/60 text-white'
                : 'bg-rose-600/90 border-rose-300/60 text-white'
            }`}
          >
            {engineOn ? '● ON' : '○ START'}
          </button>
          {!isElectric && (
            <button
              type="button"
              data-testid="btn-transmission-mode"
              onClick={onToggleTransmission}
              className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border cursor-pointer active:scale-95 ${
                transmissionMode === 'manual'
                  ? 'bg-amber-500 text-[#090d16] border-amber-200'
                  : 'bg-slate-800 text-sky-300 border-white/20'
              }`}
            >
              {transmissionMode === 'manual' ? 'MT 1-6' : 'AUTO'}
            </button>
          )}
        </div>

        {!isElectric && transmissionMode === 'manual' && (
          <div className="flex gap-1">
            <button
              type="button"
              data-testid="btn-gear-down"
              onClick={() => onShiftGear(-1)}
              className="flex-1 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/20 text-white text-[11px] font-black cursor-pointer active:scale-95"
            >
              - ลด
            </button>
            <button
              type="button"
              data-testid="btn-gear-up"
              onClick={() => onShiftGear(1)}
              className="flex-1 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 border border-amber-200 text-[#090d16] text-[11px] font-black cursor-pointer active:scale-95"
            >
              + เพิ่ม
            </button>
          </div>
        )}

        {/* Realistic Gauges: ICE NOS or EV Inverter Temp, Coolant °C, Tires, Fuel/SoC, HP */}
        <div className="space-y-0.5">
          {!isElectric && (
            <div className="flex items-center gap-1.5 text-[9px] font-mono-num text-white/85">
              <span className="text-sky-300 font-black w-6">NOS</span>
              <div className="flex-1 h-1.5 bg-white/15 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${nosActive ? 'bg-cyan-300' : nosCharge < 15 ? 'bg-rose-500' : 'bg-sky-400'}`}
                  style={{ width: `${Math.max(0, Math.min(100, nosCharge))}%` }}
                />
              </div>
              <span className="w-7 text-right">{Math.round(nosCharge)}%</span>
            </div>
          )}

          <div className="flex items-center gap-1.5 text-[9px] font-mono-num text-white/85">
            <span className={`w-6 font-bold ${isOverheating ? 'text-rose-400' : 'text-cyan-300'}`}>
              {isElectric ? 'INV' : '🌡️'}
            </span>
            <div className="flex-1 h-1.5 bg-white/15 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  coolantTempC >= 108 ? 'bg-rose-500' : coolantTempC >= 98 ? 'bg-amber-400' : 'bg-cyan-400'
                }`}
                style={{ width: `${thermalPct}%` }}
              />
            </div>
            <span className={`w-7 text-right ${isOverheating ? 'text-rose-400 font-bold' : ''}`}>
              {Math.round(coolantTempC)}°
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-[9px] font-mono-num text-white/80">
            <span className="w-6">🛞</span>
            <div className="flex-1 h-1.5 bg-white/15 rounded-full overflow-hidden">
              <div
                className={`h-full ${
                  tireWearPct < 25 || tireTempC > 120
                    ? 'bg-rose-500'
                    : tireTempC >= 70
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, tireWearPct))}%` }}
              />
            </div>
            <span className="w-7 text-right">{Math.round(tireTempC)}°</span>
          </div>

          <div className="flex items-center gap-1.5 text-[9px] font-mono-num text-white/80">
            <span className="w-6">{isElectric ? '🔋' : '⛽'}</span>
            <div className="flex-1 h-1.5 bg-white/15 rounded-full overflow-hidden">
              <div
                className={`h-full ${fuel < 20 ? 'bg-rose-500' : isElectric ? 'bg-emerald-400' : 'bg-amber-400'}`}
                style={{ width: `${Math.max(0, Math.min(100, fuel))}%` }}
              />
            </div>
            <span className="w-7 text-right">{Math.round(fuel)}%</span>
          </div>

          <div className="flex items-center gap-1.5 text-[9px] font-mono-num text-white/80">
            <span className="w-6">🔧</span>
            <div className="flex-1 h-1.5 bg-white/15 rounded-full overflow-hidden">
              <div
                className={`h-full ${health < 35 ? 'bg-rose-500' : health < 65 ? 'bg-amber-400' : 'bg-emerald-400'}`}
                style={{ width: `${Math.max(0, Math.min(100, health))}%` }}
              />
            </div>
            <span className="w-7 text-right">{Math.round(health)}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};
