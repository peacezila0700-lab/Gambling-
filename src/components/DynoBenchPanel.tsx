import React, { useEffect, useMemo, useRef, useState } from 'react';
import { VehicleDynoTune, VehicleOwned } from '../types/game';
import {
  areDynoTunesEqual,
  DEFAULT_DYNO_TUNE,
  normalizeDynoTune,
} from '../engine/vehiclePhysics';
import { DynoPullResult, simulateDynoPull } from '../engine/dynoEngine';
import {
  getVehicleStockBaseSpecs,
  isMotorcycleModel,
  isVehicleElectricPowertrain,
} from '../data/vehicles';
import { AUTO_TUNE_PRESETS } from '../systems/deepLifeSystems';

export interface DynoApplyResult {
  success: boolean;
  message: string;
}

interface DynoBenchPanelProps {
  vehicle: VehicleOwned;
  draftTune?: VehicleDynoTune;
  onChangeDraftTune?: (next: VehicleDynoTune) => void;
  onApplyDynoTune: (tune: VehicleDynoTune) => DynoApplyResult | void;
  onReplaceTires?: () => void;
}

export const DynoBenchPanel: React.FC<DynoBenchPanelProps> = ({
  vehicle,
  draftTune: controlledDraft,
  onChangeDraftTune,
  onApplyDynoTune,
  onReplaceTires,
}) => {
  const isBike = isMotorcycleModel(vehicle.modelId, vehicle.nameTh);
  const isEv = isVehicleElectricPowertrain(
    vehicle.modelId,
    vehicle.upgrades.engineSwap,
    vehicle.nameTh
  );
  const stockSpecs = useMemo(
    () => getVehicleStockBaseSpecs(vehicle.modelId, vehicle.topSpeed),
    [vehicle.modelId, vehicle.topSpeed]
  );

  const savedTune = useMemo(
    () => normalizeDynoTune(vehicle.upgrades.dynoTune),
    [vehicle.upgrades.dynoTune]
  );

  const [internalDraft, setInternalDraft] = useState<VehicleDynoTune>(savedTune);
  const draftTune = controlledDraft ?? internalDraft;
  const [saveFeedback, setSaveFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const setDraftTune = (
    updater: VehicleDynoTune | ((prev: VehicleDynoTune) => VehicleDynoTune)
  ) => {
    const next = normalizeDynoTune(
      typeof updater === 'function' ? updater(draftTune) : updater
    );
    setSaveFeedback(null);
    if (onChangeDraftTune) {
      onChangeDraftTune(next);
    } else {
      setInternalDraft(next);
    }
  };

  const [baselinePull, setBaselinePull] = useState<DynoPullResult | null>(null);
  const [pullProgress, setPullProgress] = useState<number>(1); // 0..1 sweep animation
  const [isRunningPull, setIsRunningPull] = useState<boolean>(false);
  const rafRef = useRef<number | null>(null);

  const buildTuningPayload = (tune: VehicleDynoTune) => ({
    engineStage: vehicle.upgrades.engine,
    turboStage: vehicle.upgrades.turbo,
    ecuStage: vehicle.upgrades.ecu ?? 0,
    coolingStage: vehicle.upgrades.cooling ?? 0,
    clutchStage: vehicle.upgrades.clutch ?? 0,
    drivetrain: vehicle.upgrades.drivetrain ?? (isEv ? ('awd' as const) : ('rwd' as const)),
    brakesStage: vehicle.upgrades.brakes ?? 0,
    weightStage: vehicle.upgrades.weight ?? 0,
    suspensionStage: vehicle.upgrades.suspension ?? 0,
    diffType: vehicle.upgrades.diffType ?? 'open',
    tireCompound: vehicle.upgrades.tireCompound ?? 'street',
    engineSwap: vehicle.upgrades.engineSwap ?? 'stock',
    isEv,
    isBike,
    forgedInternals: vehicle.upgrades.forgedInternals,
    camStage: vehicle.upgrades.camStage,
    exhaustTune: vehicle.upgrades.exhaustTune,
    titaniumExhaust: vehicle.upgrades.titaniumExhaust,
    carbonDriveshaft: vehicle.upgrades.carbonDriveshaft,
    bigIntercooler: vehicle.upgrades.bigIntercooler,
    sequentialGearbox: vehicle.upgrades.sequentialGearbox,
    carbonAeroKit: vehicle.upgrades.carbonAeroKit,
    fuelSystemStage: vehicle.upgrades.fuelSystemStage,
    evSolidStateBattery: vehicle.upgrades.evSolidStateBattery,
    evCarbonRotor: vehicle.upgrades.evCarbonRotor,
    evTwoSpeedGearbox: vehicle.upgrades.evTwoSpeedGearbox,
    evTorqueVectoring: vehicle.upgrades.evTorqueVectoring,
    evActiveThermalLoop: vehicle.upgrades.evActiveThermalLoop,
    hasSpoiler: Boolean(
      vehicle.upgrades.spoiler || (vehicle.upgrades.spoilerStyle && vehicle.upgrades.spoilerStyle !== 'none')
    ),
    hasWidebodyAero: Boolean(
      vehicle.upgrades.widebody || vehicle.upgrades.frontSplitter || vehicle.upgrades.rearDiffuser
    ),
    baseHorsepower: stockSpecs.baseHorsepower,
    baseMassKg: stockSpecs.baseWeightKg,
    dynoTune: tune,
  });

  const livePull = useMemo(
    () => simulateDynoPull(stockSpecs.baseTopSpeedMs, buildTuningPayload(draftTune)),
    [vehicle, draftTune, isEv, isBike, stockSpecs]
  );

  const hasUnsavedChanges = useMemo(
    () => !areDynoTunesEqual(vehicle.upgrades.dynoTune ?? DEFAULT_DYNO_TUNE, draftTune),
    [vehicle.upgrades.dynoTune, draftTune]
  );

  // Sync baseline pull whenever the active vehicle or saved upgrades/dynoTune changes
  useEffect(() => {
    const freshSaved = normalizeDynoTune(vehicle.upgrades.dynoTune);
    if (!controlledDraft) {
      setInternalDraft(freshSaved);
    }
    setBaselinePull(simulateDynoPull(stockSpecs.baseTopSpeedMs, buildTuningPayload(freshSaved)));
    setPullProgress(1);
    setIsRunningPull(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicle.instanceId, vehicle.upgrades.dynoTune, vehicle.upgrades.engine, vehicle.upgrades.turbo, vehicle.upgrades.ecu, vehicle.upgrades.engineSwap]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const runDynoSweep = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    setIsRunningPull(true);
    setPullProgress(0.02);
    const startTs = performance.now();
    const durationMs = 2100;

    const tick = (now: number) => {
      const p = Math.min(1, (now - startTs) / durationMs);
      // Smooth ease-out like a real 4th-gear dyno drum acceleration
      const eased = 1 - Math.pow(1 - p, 2.2);
      setPullProgress(eased);
      if (p < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setIsRunningPull(false);
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  // Wide SVG Dynojet Graph Geometry (920 x 340 logical viewBox for crisp ultra-wide chart)
  const W = 920;
  const H = 330;
  const padL = 62;
  const padR = 62;
  const padT = 26;
  const padB = 40;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const points = livePull.points;
  const visibleCount = Math.max(2, Math.round(points.length * pullProgress));
  const shownPoints = points.slice(0, visibleCount);

  const minRpm = points[0]?.rpm ?? 1800;
  const maxRpm = points[points.length - 1]?.rpm ?? 8500;
  const maxScaleY = Math.max(
    400,
    Math.ceil(
      Math.max(
        livePull.peakWhp,
        livePull.peakTorqueNm,
        baselinePull?.peakWhp ?? 0,
        baselinePull?.peakTorqueNm ?? 0
      ) / 100
    ) * 100 + 100
  );

  const xOf = (rpm: number) => padL + ((rpm - minRpm) / Math.max(1, maxRpm - minRpm)) * plotW;
  const yOf = (val: number) => padT + plotH - (val / maxScaleY) * plotH;

  const toPolyline = (arr: typeof points, getter: (p: (typeof points)[number]) => number) =>
    arr.map((p) => `${xOf(p.rpm).toFixed(1)},${yOf(getter(p)).toFixed(1)}`).join(' ');

  const currentTip = shownPoints[shownPoints.length - 1] ?? points[points.length - 1];
  const deltaWhp = baselinePull ? livePull.peakWhp - baselinePull.peakWhp : 0;
  const deltaTq = baselinePull ? livePull.peakTorqueNm - baselinePull.peakTorqueNm : 0;
  const deltaVmax = baselinePull ? livePull.topSpeedKmh - baselinePull.topSpeedKmh : 0;
  const delta0to100 = baselinePull ? Number((livePull.zeroTo100Sec - baselinePull.zeroTo100Sec).toFixed(2)) : 0;
  const deltaQuarter = baselinePull ? Number((livePull.quarterMileSec - baselinePull.quarterMileSec).toFixed(2)) : 0;

  return (
    <div data-testid="dyno-bench-panel" className="space-y-4">
      {/* Top KPI Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
        <div className="rounded-xl bg-slate-900/95 border border-cyan-500/30 p-3">
          <div className="text-[10px] text-white/55 font-semibold">กำลังล้อสูงสุด (WHP)</div>
          <div className="text-xl font-black font-mono-num text-cyan-300 leading-tight mt-0.5">
            {livePull.peakWhp.toLocaleString('en-US')} <span className="text-xs font-bold">HP</span>
          </div>
          <div className="text-[10px] font-mono-num text-white/60">
            @{livePull.peakWhpRpm.toLocaleString('en-US')} RPM{' '}
            {deltaWhp !== 0 && (
              <span className={deltaWhp > 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                ({deltaWhp > 0 ? '+' : ''}{deltaWhp})
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-slate-900/95 border border-amber-500/30 p-3">
          <div className="text-[10px] text-white/55 font-semibold">แรงบิดสูงสุด (Torque)</div>
          <div className="text-xl font-black font-mono-num text-amber-300 leading-tight mt-0.5">
            {livePull.peakTorqueNm.toLocaleString('en-US')} <span className="text-xs font-bold">Nm</span>
          </div>
          <div className="text-[10px] font-mono-num text-white/60">
            @{livePull.peakTorqueRpm.toLocaleString('en-US')} RPM{' '}
            {deltaTq !== 0 && (
              <span className={deltaTq > 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                ({deltaTq > 0 ? '+' : ''}{deltaTq})
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-slate-900/95 border border-white/10 p-3">
          <div className="text-[10px] text-white/55 font-semibold">0–100 กม./ชม.</div>
          <div className="text-xl font-black font-mono-num text-emerald-300 leading-tight mt-0.5">
            {livePull.zeroTo100Sec.toFixed(2)} <span className="text-xs font-bold">วิ</span>
          </div>
          <div className="text-[10px] font-mono-num text-white/60">
            0–200: {livePull.zeroTo200Sec.toFixed(1)} วิ{' '}
            {delta0to100 !== 0 && (
              <span className={delta0to100 < 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                ({delta0to100 > 0 ? '+' : ''}{delta0to100.toFixed(2)})
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-slate-900/95 border border-white/10 p-3">
          <div className="text-[10px] text-white/55 font-semibold">Quarter Mile (402ม.)</div>
          <div className="text-xl font-black font-mono-num text-fuchsia-300 leading-tight mt-0.5">
            {livePull.quarterMileSec.toFixed(2)} <span className="text-xs font-bold">วิ</span>
          </div>
          <div className="text-[10px] font-mono-num text-white/60">
            {livePull.quarterMileKmh} KM/H{' '}
            {deltaQuarter !== 0 && (
              <span className={deltaQuarter < 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                ({deltaQuarter > 0 ? '+' : ''}{deltaQuarter.toFixed(2)})
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-slate-900/95 border border-white/10 p-3">
          <div className="text-[10px] text-white/55 font-semibold">ความเร็วสูงสุดจริง (Vmax)</div>
          <div className="text-xl font-black font-mono-num text-white leading-tight mt-0.5">
            {livePull.topSpeedKmh} <span className="text-xs font-bold">KM/H</span>
          </div>
          <div className="text-[10px] font-mono-num text-white/60">
            CdA {livePull.cdA} · {livePull.massKg} กก.{' '}
            {deltaVmax !== 0 && (
              <span className={deltaVmax > 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                ({deltaVmax > 0 ? '+' : ''}{deltaVmax})
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-slate-900/95 border border-white/10 p-3">
          <div className="text-[10px] text-white/55 font-semibold">
            {isEv ? 'โหลดอินเวอร์เตอร์ EV' : 'ความเสี่ยงน็อก (Knock)'}
          </div>
          <div
            className={`text-xl font-black font-mono-num leading-tight mt-0.5 ${
              livePull.knockRiskPct >= 45
                ? 'text-rose-400'
                : livePull.knockRiskPct >= 20
                ? 'text-amber-300'
                : 'text-emerald-400'
            }`}
          >
            {livePull.knockRiskPct}%
          </div>
          <div className="text-[10px] font-mono-num text-white/60">
            {livePull.powerToWeightHpPerTon} HP/ตัน
          </div>
        </div>
      </div>

      {/* Live Aerodynamic Downforce Telemetry Strip */}
      <div className="rounded-xl bg-slate-900/95 border border-sky-500/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
        <div className="font-sans font-extrabold text-sky-300">🪽 แรงกดอากาศ (Real Downforce Telemetry)</div>
        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <span className="text-white/75">
            100 KM/H: <strong className="text-sky-200">{livePull.downforceAt100Kg} kgf</strong>
          </span>
          <span className="text-white/75">
            200 KM/H: <strong className="text-sky-300">{livePull.downforceAt200Kg} kgf</strong>
          </span>
          <span className="text-white/75">
            300 KM/H: <strong className="text-cyan-300">{livePull.downforceAt300Kg} kgf</strong>
          </span>
          <span className="text-white/75">
            สมดุล F/R (@250):{' '}
            <strong className="text-amber-300">
              {livePull.aeroBalanceFrontPct}% / {100 - livePull.aeroBalanceFrontPct}%
            </strong>{' '}
            <span className="text-white/50">
              ({livePull.frontDownforceAt250Kg}/{livePull.rearDownforceAt250Kg} kgf)
            </span>
          </span>
          <span className="text-white/65">
            Drag+: <strong className="text-rose-300">+{livePull.extraDragCdA}</strong>
          </span>
        </div>
      </div>

      {/* WIDE CHASSIS DYNOGRAPH CANVAS */}
      <div className="rounded-2xl bg-[#070b12] border border-cyan-500/30 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-3 flex-wrap">
            <h3 className="text-sm font-extrabold text-white">
              📊 แท่นวัดแรงม้า Chassis Dyno — {vehicle.nameTh}
            </h3>
            <span className="text-[11px] font-mono-num text-cyan-300">━━ WHP (แรงม้าล้อ)</span>
            <span className="text-[11px] font-mono-num text-amber-300">━━ Torque (Nm)</span>
            <span className="text-[11px] font-mono-num text-white/45">- - Baseline เดิม</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="dyno-btn-run-pull"
              onClick={runDynoSweep}
              className="px-3.5 py-1.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[#090d16] font-extrabold text-xs cursor-pointer active:scale-95"
            >
              {isRunningPull ? '⚡ กำลังเร่งวัดรอบ...' : '🏁 กดขึ้น Dyno Pull'}
            </button>
            <button
              type="button"
              onClick={() => setBaselinePull(livePull)}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs cursor-pointer"
            >
              📌 บันทึกเส้นเทียบ
            </button>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full min-w-[620px] h-auto select-none"
            role="img"
            aria-label="Chassis Dynamometer Horsepower and Torque Graph"
          >
            {/* Grid Lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
              const y = padT + plotH * (1 - f);
              const val = Math.round(maxScaleY * f);
              return (
                <g key={f}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={W - padR}
                    y2={y}
                    stroke="rgba(148,163,184,0.16)"
                    strokeDasharray={f === 0 ? undefined : '4 4'}
                  />
                  <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#67e8f9" fontFamily="monospace">
                    {val}
                  </text>
                  <text x={W - padR + 8} y={y + 4} textAnchor="start" fontSize="11" fill="#fcd34d" fontFamily="monospace">
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Vertical RPM Grid */}
            {[0, 0.2, 0.4, 0.6, 0.8, 1].map((f) => {
              const rpmTick = Math.round(minRpm + (maxRpm - minRpm) * f);
              const x = xOf(rpmTick);
              return (
                <g key={f}>
                  <line x1={x} y1={padT} x2={x} y2={padT + plotH} stroke="rgba(148,163,184,0.14)" />
                  <text x={x} y={H - 12} textAnchor="middle" fontSize="11" fill="#94a3b8" fontFamily="monospace">
                    {(rpmTick / 1000).toFixed(1)}k
                  </text>
                </g>
              );
            })}

            {/* Axis Titles */}
            <text x={14} y={padT + plotH / 2} transform={`rotate(-90 14 ${padT + plotH / 2})`} textAnchor="middle" fontSize="11" fill="#22d3ee" fontWeight="bold">
              WHP (แรงม้าล้อ)
            </text>
            <text x={W - 14} y={padT + plotH / 2} transform={`rotate(90 ${W - 14} ${padT + plotH / 2})`} textAnchor="middle" fontSize="11" fill="#fbbf24" fontWeight="bold">
              TORQUE (Nm)
            </text>

            {/* Baseline Ghost Curves */}
            {baselinePull && (
              <>
                <polyline
                  fill="none"
                  stroke="rgba(34,211,238,0.28)"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                  points={toPolyline(baselinePull.points, (p) => p.whp)}
                />
                <polyline
                  fill="none"
                  stroke="rgba(251,191,36,0.28)"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                  points={toPolyline(baselinePull.points, (p) => p.torqueNm)}
                />
              </>
            )}

            {/* Active WHP & Torque Curves */}
            <polyline
              fill="none"
              stroke="#22d3ee"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={toPolyline(shownPoints, (p) => p.whp)}
            />
            <polyline
              fill="none"
              stroke="#fbbf24"
              strokeWidth="3.0"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={toPolyline(shownPoints, (p) => p.torqueNm)}
            />

            {/* Live Sweep Cursor */}
            {currentTip && (
              <g>
                <line
                  x1={xOf(currentTip.rpm)}
                  y1={padT}
                  x2={xOf(currentTip.rpm)}
                  y2={padT + plotH}
                  stroke="rgba(255,255,255,0.35)"
                  strokeDasharray="3 3"
                />
                <circle cx={xOf(currentTip.rpm)} cy={yOf(currentTip.whp)} r="5.5" fill="#22d3ee" stroke="#090d16" strokeWidth="2" />
                <circle cx={xOf(currentTip.rpm)} cy={yOf(currentTip.torqueNm)} r="5.5" fill="#fbbf24" stroke="#090d16" strokeWidth="2" />
              </g>
            )}
          </svg>
        </div>

        {/* Live Telemetry Readout Bar */}
        {currentTip && (
          <div className="mt-2 pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num text-white/80">
            <span>
              RPM: <strong className="text-white">{currentTip.rpm.toLocaleString('en-US')}</strong>
            </span>
            <span>
              WHP: <strong className="text-cyan-300">{currentTip.whp} HP</strong>
            </span>
            <span>
              Torque: <strong className="text-amber-300">{currentTip.torqueNm} Nm</strong>
            </span>
            {isEv ? (
              <span>
                Inverter: <strong className="text-emerald-300">{currentTip.evKw} kW</strong>
              </span>
            ) : (
              <>
                <span>
                  Boost: <strong className="text-fuchsia-300">{currentTip.boostPsi.toFixed(1)} PSI</strong>
                </span>
                <span>
                  AFR: <strong className="text-emerald-300">{currentTip.afr.toFixed(2)}:1</strong>
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* 1-Click Auto-Tune Presets (GTA/Forza Pro Style) */}
      <div className="rounded-2xl bg-slate-900/90 border border-cyan-500/25 p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-cyan-300">⚡ Auto-Tune Presets (กดเลือกสูตรจูนสำเร็จรูป 1 คลิก)</span>
          <span className="text-[10px] text-white/50">ปรับแต่งต่อด้วย Manual Sliders ด้านล่างได้ทันที</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {AUTO_TUNE_PRESETS.map((preset) => {
            const active = draftTune.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`dyno-preset-${preset.id}`}
                onClick={() => {
                  setDraftTune({
                    ...draftTune,
                    ...preset.dyno,
                    gearRatios: draftTune.gearRatios ? ([...draftTune.gearRatios] as [number, number, number, number, number, number]) : undefined,
                  });
                }}
                className={`p-2 rounded-xl border text-left transition-colors cursor-pointer active:scale-95 ${
                  active
                    ? 'bg-cyan-500/25 border-cyan-400 text-white'
                    : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
                }`}
              >
                <div className="text-[11px] font-extrabold truncate">{preset.nameTh.split(' (')[0]}</div>
                <div className="text-[9px] text-white/60 line-clamp-2 mt-0.5">{preset.descTh}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ECU & Drivetrain Tuning Sliders */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-2xl bg-slate-900/90 border border-white/10 p-3.5 space-y-3">
          <div className="text-xs font-extrabold text-cyan-300">⚙️ จูนอัตราทดเกียร์ & กำลังเครื่อง (ECU Map)</div>

          <label className="block space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-white/80">เฟืองท้าย (Final Drive Ratio)</span>
              <span className="font-mono-num font-bold text-amber-300">{draftTune.finalDriveRatio.toFixed(2)} : 1</span>
            </div>
            <input
              type="range"
              min={2.9}
              max={4.6}
              step={0.05}
              value={draftTune.finalDriveRatio}
              onChange={(e) => setDraftTune({ ...draftTune, finalDriveRatio: Number(e.target.value) })}
              className="w-full accent-cyan-400"
            />
            <div className="flex justify-between text-[10px] text-white/50">
              <span>2.90 (ปลายไหล Top Speed สูง)</span>
              <span>4.60 (ออกตัวต้นจัด 0-100 ไว)</span>
            </div>
            <div className="text-[10px] font-bold text-amber-200/85">→ {livePull.finalDriveHintTh}</div>
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-white/80">
                {isEv ? 'กำลังจ่ายอินเวอร์เตอร์ EV (Power Map)' : 'แรงดันบูสต์เทอร์โบ (Target Boost PSI)'}
              </span>
              <span className="font-mono-num font-bold text-fuchsia-300">
                {isEv ? `${Math.round((draftTune.boostPsiTarget / 24) * 100)}%` : `${draftTune.boostPsiTarget.toFixed(0)} PSI`}
              </span>
            </div>
            <input
              type="range"
              min={8}
              max={34}
              step={1}
              value={draftTune.boostPsiTarget}
              onChange={(e) => setDraftTune({ ...draftTune, boostPsiTarget: Number(e.target.value) })}
              className="w-full accent-fuchsia-400"
            />
            <div className="flex justify-between text-[10px] text-white/50">
              <span>8 (เซฟเครื่อง เย็นสบาย)</span>
              <span>34 (บูสต์โหด เสี่ยงความร้อน/น็อก)</span>
            </div>
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-white/80">ขยับตัดรอบ (Rev Limiter Offset)</span>
              <span className="font-mono-num font-bold text-cyan-300">
                {draftTune.revLimitOffset >= 0 ? '+' : ''}{draftTune.revLimitOffset} RPM
              </span>
            </div>
            <input
              type="range"
              min={-400}
              max={1200}
              step={100}
              value={draftTune.revLimitOffset}
              onChange={(e) => setDraftTune({ ...draftTune, revLimitOffset: Number(e.target.value) })}
              className="w-full accent-emerald-400"
            />
          </label>

          {!isEv && (
            <label className="block space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-white/80">🔥 รอบออกตัว 2-Step Launch Control (กดเบรก+คันเร่งเบิ้ล!)</span>
                <span className="font-mono-num font-bold text-amber-300">
                  {(draftTune.launchRpm ?? 4600).toLocaleString('en-US')} RPM
                </span>
              </div>
              <input
                type="range"
                min={3000}
                max={7500}
                step={200}
                value={draftTune.launchRpm ?? 4600}
                onChange={(e) => setDraftTune({ ...draftTune, launchRpm: Number(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </label>
          )}

          {/* Fuel Octane & Throttle Map */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-white/10">
            {!isEv && (
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-emerald-300">⛽ น้ำมันจูน (Fuel Octane)</div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      ['e20', 'E20'],
                      ['95', '95'],
                      ['e85', 'E85'],
                      ['race_102', '102'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setDraftTune({ ...draftTune, fuelOctane: id })}
                      className={`py-1 rounded-lg text-[10px] font-extrabold border cursor-pointer ${
                        (draftTune.fuelOctane ?? '95') === id
                          ? 'bg-emerald-400 text-[#090d16] border-emerald-200'
                          : 'bg-white/5 text-white border-white/15'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="space-y-1">
              <div className="text-[11px] font-bold text-fuchsia-300">⚡ คันเร่ง (Throttle Map)</div>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    ['eco', 'Eco'],
                    ['normal', 'Norm'],
                    ['sport', 'Sport'],
                    ['race', 'Race'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDraftTune({ ...draftTune, throttleMap: id })}
                    className={`py-1 rounded-lg text-[10px] font-extrabold border cursor-pointer ${
                      (draftTune.throttleMap ?? 'sport') === id
                        ? 'bg-fuchsia-400 text-[#090d16] border-fuchsia-200'
                        : 'bg-white/5 text-white border-white/15'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[10.5px]">
                <span className="text-white/80">ล็อกเฟืองท้าย (LSD Lock)</span>
                <span className="font-mono-num font-bold text-amber-300">{draftTune.diffLockPct ?? 55}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={draftTune.diffLockPct ?? 55}
                onChange={(e) => setDraftTune({ ...draftTune, diffLockPct: Number(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </label>
            {!isEv && (
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[10.5px]">
                  <span className="text-white/80">บูสต์ติดไว (Turbo Spool)</span>
                  <span className="font-mono-num font-bold text-cyan-300">{draftTune.turboSpoolPct ?? 60}%</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  step={5}
                  value={draftTune.turboSpoolPct ?? 60}
                  onChange={(e) => setDraftTune({ ...draftTune, turboSpoolPct: Number(e.target.value) })}
                  className="w-full accent-cyan-400"
                />
              </label>
            )}
          </div>

          {!isEv && (
            <div className="pt-2 border-t border-white/10 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-fuchsia-300">
                <span>🔥 จูนองศาไฟ, ส่วนผสมน้ำมัน AFR & ระบบช่วยขับ</span>
                <span className="text-[9.5px] font-mono-num text-emerald-300">{livePull.afrStatusTh}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[10.5px]">
                    <span className="text-white/80">องศาจุดระเบิด (Timing)</span>
                    <span className="font-mono-num font-bold text-amber-300">
                      {(draftTune.ignitionTimingDeg ?? 0) >= 0 ? '+' : ''}
                      {(draftTune.ignitionTimingDeg ?? 0).toFixed(0)}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-6}
                    max={10}
                    step={1}
                    value={draftTune.ignitionTimingDeg ?? 0}
                    onChange={(e) => setDraftTune({ ...draftTune, ignitionTimingDeg: Number(e.target.value) })}
                    className="w-full accent-amber-400"
                  />
                </label>
                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[10.5px]">
                    <span className="text-white/80">Target WOT AFR</span>
                    <span className="font-mono-num font-bold text-emerald-300">
                      {(draftTune.targetAfr ?? 12.2).toFixed(1)}:1
                    </span>
                  </div>
                  <input
                    type="range"
                    min={11.2}
                    max={13.8}
                    step={0.1}
                    value={draftTune.targetAfr ?? 12.2}
                    onChange={(e) => setDraftTune({ ...draftTune, targetAfr: Number(e.target.value) })}
                    className="w-full accent-emerald-400"
                  />
                </label>
                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[10.5px]">
                    <span className="text-white/80">Anti-Lag Hold บูสต์</span>
                    <span className="font-mono-num font-bold text-rose-300">{draftTune.antiLagLevel ?? 35}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={draftTune.antiLagLevel ?? 35}
                    onChange={(e) => setDraftTune({ ...draftTune, antiLagLevel: Number(e.target.value) })}
                    className="w-full accent-rose-400"
                  />
                </label>
                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[10.5px]">
                    <span className="text-white/80">Rev-Match เปลี่ยนเกียร์</span>
                    <span className="font-mono-num font-bold text-cyan-300">{draftTune.revMatchPct ?? 60}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={draftTune.revMatchPct ?? 60}
                    onChange={(e) => setDraftTune({ ...draftTune, revMatchPct: Number(e.target.value) })}
                    className="w-full accent-cyan-400"
                  />
                </label>
              </div>
            </div>
          )}

          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10.5px]">
              <span className="text-white/80">ระบบช่วยคุมสลิปยาง (Traction Assist / ESC)</span>
              <span className="font-mono-num font-bold text-sky-300">{draftTune.tractionAssistPct ?? 45}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={draftTune.tractionAssistPct ?? 45}
              onChange={(e) => setDraftTune({ ...draftTune, tractionAssistPct: Number(e.target.value) })}
              className="w-full accent-sky-400"
            />
          </label>

          {!isEv && (
            <div className="pt-1 border-t border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-cyan-300">
                <span>🔩 อัตราทดเกียร์รายเกียร์ (1st – 6th Gear Ratios)</span>
                <button
                  type="button"
                  onClick={() => setDraftTune({ ...draftTune, gearRatios: [3.58, 2.24, 1.56, 1.18, 0.94, 0.78] })}
                  className="text-[10px] text-white/60 hover:text-white underline cursor-pointer"
                >
                  รีเซ็ตอัตราทดเดิม
                </button>
              </div>
              {/* Live Per-Gear Top Speed Readout Bars */}
              <div className="space-y-1 rounded-xl bg-black/35 border border-white/10 p-2">
                <div className="flex items-center justify-between text-[9.5px] text-white/55 font-mono-num">
                  <span>ความเร็วสูงสุดแต่ละเกียร์ (@{livePull.effectiveRedlineRpm.toLocaleString('en-US')} RPM)</span>
                  <span className="text-cyan-300 font-bold">Vmax {livePull.topSpeedKmh} KM/H</span>
                </div>
                {livePull.gearTopSpeedsKmh.map((spd, idx) => {
                  const pct = Math.max(12, Math.min(100, (spd / Math.max(100, livePull.topSpeedKmh)) * 100));
                  return (
                    <div key={idx} className="flex items-center gap-2 text-[10px] font-mono-num">
                      <span className="w-6 text-white/70 font-bold">G{idx + 1}</span>
                      <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${idx === 5 ? 'bg-emerald-400' : 'bg-cyan-400/85'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-16 text-right text-amber-300 font-bold">{spd} km/h</span>
                    </div>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {([0, 1, 2, 3, 4, 5] as const).map((idx) => {
                  const defaultArr: [number, number, number, number, number, number] = [3.58, 2.24, 1.56, 1.18, 0.94, 0.78];
                  const curArr = draftTune.gearRatios ?? defaultArr;
                  const val = curArr[idx] ?? defaultArr[idx];
                  return (
                    <label key={idx} className="rounded-lg bg-black/30 border border-white/10 px-2 py-1 space-y-0.5">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-white/75">เกียร์ {idx + 1}</span>
                        <span className="font-mono-num font-bold text-amber-300">{val.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={idx === 0 ? 2.4 : idx < 3 ? 1.1 : 0.55}
                        max={idx === 0 ? 4.3 : idx < 3 ? 3.0 : 1.8}
                        step={0.04}
                        value={val}
                        onChange={(e) => {
                          const next: [number, number, number, number, number, number] = [...curArr] as [number, number, number, number, number, number];
                          next[idx] = Number(e.target.value);
                          setDraftTune({ ...draftTune, gearRatios: next });
                        }}
                        className="w-full accent-amber-400"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-slate-900/90 border border-white/10 p-3.5 space-y-3 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="text-xs font-extrabold text-amber-300">🪽 แอโร ช่วงล่าง เบรค & ลมยาง (Forza Pro Setup)</div>

            <label className="block space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-white/80">แรงกดแอโร (Aero Downforce vs Drag)</span>
                <span className="font-mono-num font-bold text-sky-300">{draftTune.aeroDownforce}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={draftTune.aeroDownforce}
                onChange={(e) => setDraftTune({ ...draftTune, aeroDownforce: Number(e.target.value) })}
                className="w-full accent-sky-400"
              />
              <div className="flex justify-between text-[10px] text-white/50">
                <span>0% (ลู่ลมแรงต้านต่ำ ปลายไหล)</span>
                <span>100% (เข้าโค้ง Touge หนึบมาก)</span>
              </div>
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-white/80">ลิ้นหน้า Splitter</span>
                  <span className="font-mono-num font-bold text-sky-300">{draftTune.frontSplitterPct ?? 50}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={draftTune.frontSplitterPct ?? 50}
                  onChange={(e) => setDraftTune({ ...draftTune, frontSplitterPct: Number(e.target.value) })}
                  className="w-full accent-sky-400"
                />
              </label>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-white/80">มุมปีกหลัง GT Wing</span>
                  <span className="font-mono-num font-bold text-cyan-300">{draftTune.rearWingDeg ?? 8}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={18}
                  step={1}
                  value={draftTune.rearWingDeg ?? 8}
                  onChange={(e) => setDraftTune({ ...draftTune, rearWingDeg: Number(e.target.value) })}
                  className="w-full accent-cyan-400"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-white/80">ความสูงช่วงล่าง (Ride Height)</span>
                <span className="font-mono-num font-bold text-amber-300">
                  {(draftTune.rideHeightMm ?? 0) > 0 ? '+' : ''}{draftTune.rideHeightMm ?? 0} mm
                </span>
              </div>
              <input
                type="range"
                min={-40}
                max={50}
                step={5}
                value={draftTune.rideHeightMm ?? 0}
                onChange={(e) => setDraftTune({ ...draftTune, rideHeightMm: Number(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-white/80">ค่าแข็งสปริง (Spring)</span>
                  <span className="font-mono-num font-bold text-cyan-300">{draftTune.springStiffness ?? 55}%</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  step={5}
                  value={draftTune.springStiffness ?? 55}
                  onChange={(e) => setDraftTune({ ...draftTune, springStiffness: Number(e.target.value) })}
                  className="w-full accent-cyan-400"
                />
              </label>

              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-white/80">โช้คอัพ (Damper)</span>
                  <span className="font-mono-num font-bold text-indigo-300">{draftTune.damperStiffness ?? 55}%</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  step={5}
                  value={draftTune.damperStiffness ?? 55}
                  onChange={(e) => setDraftTune({ ...draftTune, damperStiffness: Number(e.target.value) })}
                  className="w-full accent-indigo-400"
                />
              </label>

              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-white/80">บาลานซ์เบรก (หน้า/หลัง)</span>
                  <span className="font-mono-num font-bold text-rose-300">
                    {draftTune.brakeBiasPct ?? 58}% / {100 - (draftTune.brakeBiasPct ?? 58)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={42}
                  max={74}
                  step={2}
                  value={draftTune.brakeBiasPct ?? 58}
                  onChange={(e) => setDraftTune({ ...draftTune, brakeBiasPct: Number(e.target.value) })}
                  className="w-full accent-rose-400"
                />
              </label>

              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-white/80">แรงดันลมยาง (PSI)</span>
                  <span className="font-mono-num font-bold text-emerald-300">{draftTune.tirePsi ?? 32} PSI</span>
                </div>
                <input
                  type="range"
                  min={18}
                  max={44}
                  step={1}
                  value={draftTune.tirePsi ?? 32}
                  onChange={(e) => setDraftTune({ ...draftTune, tirePsi: Number(e.target.value) })}
                  className="w-full accent-emerald-400"
                />
              </label>

              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-white/80">กันโคลง (Sway Bars)</span>
                  <span className="font-mono-num font-bold text-sky-300">{draftTune.swayBarStiffness ?? 55}%</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  step={5}
                  value={draftTune.swayBarStiffness ?? 55}
                  onChange={(e) => setDraftTune({ ...draftTune, swayBarStiffness: Number(e.target.value) })}
                  className="w-full accent-sky-400"
                />
              </label>

              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-white/80">บาลานซ์น้ำหนัก (หน้า/หลัง)</span>
                  <span className="font-mono-num font-bold text-amber-300">
                    {draftTune.weightBiasPct ?? 52}% / {100 - (draftTune.weightBiasPct ?? 52)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={40}
                  max={62}
                  step={1}
                  value={draftTune.weightBiasPct ?? 52}
                  onChange={(e) => setDraftTune({ ...draftTune, weightBiasPct: Number(e.target.value) })}
                  className="w-full accent-amber-400"
                />
              </label>

              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-white/80">แคมเบอร์หน้า (F. Camber)</span>
                  <span className="font-mono-num font-bold text-fuchsia-300">{(draftTune.frontCamberDeg ?? -1.8).toFixed(1)}°</span>
                </div>
                <input
                  type="range"
                  min={-6}
                  max={0}
                  step={0.2}
                  value={draftTune.frontCamberDeg ?? -1.8}
                  onChange={(e) => setDraftTune({ ...draftTune, frontCamberDeg: Number(e.target.value) })}
                  className="w-full accent-fuchsia-400"
                />
              </label>

              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-white/80">แคมเบอร์หลัง (R. Camber)</span>
                  <span className="font-mono-num font-bold text-pink-300">{(draftTune.rearCamberDeg ?? -1.2).toFixed(1)}°</span>
                </div>
                <input
                  type="range"
                  min={-4}
                  max={0}
                  step={0.2}
                  value={draftTune.rearCamberDeg ?? -1.2}
                  onChange={(e) => setDraftTune({ ...draftTune, rearCamberDeg: Number(e.target.value) })}
                  className="w-full accent-pink-400"
                />
              </label>
            </div>

            {isEv && (
              <div className="space-y-2.5 pt-2 border-t border-cyan-400/20">
                <div className="text-[11px] font-extrabold text-cyan-300">
                  ⚡ จูนอินเวอร์เตอร์ 800V & ระบบขับเคลื่อนไฟฟ้า (EV Inverter & AWD Map)
                </div>
                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-white/80">⚡ กระแสจ่ายสูงสุด (Inverter Peak Current)</span>
                    <span className="font-mono-num font-bold text-cyan-300">
                      {draftTune.evInverterAmps ?? 1400} A
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="dyno-slider-ev-amps"
                    min={800}
                    max={2200}
                    step={50}
                    value={draftTune.evInverterAmps ?? 1400}
                    onChange={(e) => setDraftTune({ ...draftTune, evInverterAmps: Number(e.target.value) })}
                    className="w-full accent-cyan-400"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-white/80">🔄 กระจายแรงบิด AWD (หน้า / หลัง)</span>
                    <span className="font-mono-num font-bold text-fuchsia-300">
                      {draftTune.evAwdBiasPct ?? 38}% หน้า · {100 - (draftTune.evAwdBiasPct ?? 38)}% หลัง
                      {(draftTune.evAwdBiasPct ?? 38) <= 30 ? ' (Drift)' : ''}
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="dyno-slider-ev-awd-bias"
                    min={15}
                    max={55}
                    step={1}
                    value={draftTune.evAwdBiasPct ?? 38}
                    onChange={(e) => setDraftTune({ ...draftTune, evAwdBiasPct: Number(e.target.value) })}
                    className="w-full accent-fuchsia-400"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-white/80">🔋 แรงเบรกชาร์จไฟกลับ (EV Regen Braking)</span>
                    <span className="font-mono-num font-bold text-emerald-300">{draftTune.evRegenLevel}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={10}
                    value={draftTune.evRegenLevel}
                    onChange={(e) => setDraftTune({ ...draftTune, evRegenLevel: Number(e.target.value) })}
                    className="w-full accent-emerald-400"
                  />
                </label>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-white/80">⚡ โหมดขับ 1-Pedal Hold (ปล่อยคันเร่งแล้วชะลอหยุดสนิท)</span>
                  <button
                    type="button"
                    onClick={() => setDraftTune({ ...draftTune, onePedalEv: !(draftTune.onePedalEv ?? true) })}
                    className={`px-3 py-1 rounded-lg font-extrabold text-[11px] cursor-pointer ${
                      (draftTune.onePedalEv ?? true)
                        ? 'bg-emerald-400 text-[#090d16]'
                        : 'bg-white/10 text-white/75'
                    }`}
                  >
                    {(draftTune.onePedalEv ?? true) ? '1-Pedal ON ✓' : '1-Pedal OFF'}
                  </button>
                </div>
              </div>
            )}

            {/* Tire Wear & Radiator Health Service Status */}
            <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] font-mono-num">
              <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
                <div className="text-white/60">ดอกยางคงเหลือ</div>
                <div className={`text-sm font-extrabold ${(vehicle.tireWear ?? 100) < 30 ? 'text-rose-400' : 'text-emerald-300'}`}>
                  {Math.round(vehicle.tireWear ?? 100)}%
                </div>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
                <div className="text-white/60">สภาพหม้อน้ำ</div>
                <div className={`text-sm font-extrabold ${(vehicle.radiatorHealth ?? 100) < 55 ? 'text-rose-400' : 'text-cyan-300'}`}>
                  {Math.round(vehicle.radiatorHealth ?? 100)}%
                </div>
              </div>
            </div>
          </div>

          {/* Inline Unsaved Warning & Save Result Feedback */}
          {saveFeedback ? (
            <div
              data-testid="dyno-save-feedback"
              className={`rounded-xl px-3 py-2 text-[11px] font-bold border ${
                saveFeedback.ok
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                  : 'bg-rose-500/20 border-rose-400/50 text-rose-200'
              }`}
            >
              {saveFeedback.ok ? '✅ ' : '❌ '}
              {saveFeedback.text}
            </div>
          ) : hasUnsavedChanges ? (
            <div
              data-testid="dyno-unsaved-banner"
              className="rounded-xl px-3 py-2 text-[11px] font-bold bg-amber-500/15 border border-amber-400/40 text-amber-200 flex items-center justify-between gap-2"
            >
              <span>⚠️ มีค่าจูนที่ปรับไว้แต่ยังไม่บันทึกลงรถ (กดปุ่มสีเขียวด้านล่างเพื่อเซฟ • ค่าจูน ฿8,000)</span>
              <button
                type="button"
                onClick={() => setDraftTune(savedTune)}
                className="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] text-white shrink-0 cursor-pointer"
              >
                ↩️ คืนค่าเดิม
              </button>
            </div>
          ) : (
            <div
              data-testid="dyno-synced-banner"
              className="rounded-xl px-3 py-1.5 text-[10.5px] font-bold bg-emerald-950/40 border border-emerald-500/25 text-emerald-300/90"
            >
              ✓ ไฟล์จูน ECU บนรถตรงกับค่าที่แสดงอยู่ด้านบนแล้ว
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              data-testid="dyno-btn-save-tune"
              onClick={() => {
                const payload = normalizeDynoTune(draftTune);
                const result = onApplyDynoTune(payload);
                if (result && !result.success) {
                  setSaveFeedback({ ok: false, text: result.message });
                  return;
                }
                setSaveFeedback({
                  ok: true,
                  text: result?.message ?? 'บันทึกไฟล์จูน ECU ลงรถจริงเรียบร้อยแล้ว!',
                });
                setBaselinePull(simulateDynoPull(stockSpecs.baseTopSpeedMs, buildTuningPayload(payload)));
                runDynoSweep();
              }}
              className={`flex-1 py-2.5 px-3 rounded-xl font-extrabold text-xs cursor-pointer active:scale-95 transition-colors ${
                hasUnsavedChanges
                  ? 'bg-emerald-400 hover:bg-emerald-300 text-[#090d16] shadow-lg shadow-emerald-900/40'
                  : 'bg-emerald-500/80 hover:bg-emerald-400 text-[#090d16]'
              }`}
            >
              {hasUnsavedChanges
                ? '✅ บันทึกไฟล์จูน ECU ลงรถจริง (฿8,000)'
                : '✅ บันทึกไฟล์จูน ECU ลงรถจริง'}
            </button>
            {onReplaceTires && (
              <button
                type="button"
                onClick={onReplaceTires}
                className="py-2.5 px-3 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 hover:bg-amber-500/30 font-bold text-xs cursor-pointer"
              >
                🛞 เปลี่ยนยางใหม่ (฿12,000)
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
