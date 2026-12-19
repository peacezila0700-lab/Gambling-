import React, { useEffect, useRef, useState } from 'react';
import type { VehicleGear } from '../engine/vehiclePhysics';
import {
  BOTTOM_Y,
  GATE_COLS,
  H_GATE_SLOTS,
  NEUTRAL_Y,
  ShifterKnobPos,
  TOP_Y,
  getGateAnchorForGear,
  snapKnobOnRelease,
  stepShifterKnob,
} from '../engine/hPatternShifter';
import { worldAudio } from '../engine/worldAudio';

interface HPatternShifterProps {
  gear: number;
  onSetGear: (gear: VehicleGear) => void;
  onSwitchToAuto?: () => void;
  /** Compact size tuned for touch tablets/phones next to pedals */
  compact?: boolean;
}

const HPatternShifterInner: React.FC<HPatternShifterProps> = ({
  gear,
  onSetGear,
  onSwitchToAuto,
  compact = false,
}) => {
  const padRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const draggingRef = useRef(false);
  const activeGearRef = useRef<VehicleGear>((gear as VehicleGear) || 0);
  const knobPosRef = useRef<ShifterKnobPos>(getGateAnchorForGear((gear as VehicleGear) || 0));

  const [knobPos, setKnobPos] = useState<ShifterKnobPos>(knobPosRef.current);
  const [dragging, setDragging] = useState(false);

  // Sync knob when gear changes externally (e.g., Neutral button / engine restart)
  useEffect(() => {
    const g = (gear as VehicleGear) || 0;
    if (!draggingRef.current && g !== activeGearRef.current) {
      activeGearRef.current = g;
      const anchor = getGateAnchorForGear(g);
      knobPosRef.current = anchor;
      setKnobPos(anchor);
    }
  }, [gear]);

  const emitGearChange = (nextGear: VehicleGear) => {
    if (nextGear === activeGearRef.current) return;
    activeGearRef.current = nextGear;
    onSetGear(nextGear);
    worldAudio.playShiftClunk(nextGear === -1);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(nextGear === 0 ? 6 : 14);
      } catch {
        // ignore vibration permission errors
      }
    }
  };

  const clientToNorm = (clientX: number, clientY: number): { nx: number; ny: number } | null => {
    const el = padRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      nx: (clientX - rect.left) / rect.width,
      ny: (clientY - rect.top) / rect.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    draggingRef.current = true;
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }
    // Gently engage drag toward pointer using real slotted gate physics
    const norm = clientToNorm(e.clientX, e.clientY);
    if (norm) {
      const step = stepShifterKnob(knobPosRef.current, norm.nx, norm.ny, activeGearRef.current);
      knobPosRef.current = step.pos;
      setKnobPos(step.pos);
      if (step.changed) emitGearChange(step.gear);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current || !draggingRef.current) return;
    e.stopPropagation();
    e.preventDefault();
    const norm = clientToNorm(e.clientX, e.clientY);
    if (!norm) return;
    // Sub-step long finger flicks so knob glides reliably around H-gate corners
    let curPos = knobPosRef.current;
    let curGear = activeGearRef.current;
    const steps = 4;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const sx = curPos.x + (norm.nx - curPos.x) * t;
      const sy = curPos.y + (norm.ny - curPos.y) * t;
      const res = stepShifterKnob(curPos, sx, sy, curGear);
      curPos = res.pos;
      if (res.changed) {
        curGear = res.gear;
        emitGearChange(curGear);
      }
    }
    knobPosRef.current = curPos;
    setKnobPos(curPos);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    pointerIdRef.current = null;
    draggingRef.current = false;
    setDragging(false);
    const snapped = snapKnobOnRelease(knobPosRef.current, activeGearRef.current);
    knobPosRef.current = snapped.pos;
    setKnobPos(snapped.pos);
    if (snapped.changed) emitGearChange(snapped.gear);
  };

  const gearDisplay = gear === -1 ? 'R' : gear === 0 ? 'N' : String(gear);
  const wClass = compact ? 'w-[144px] h-[118px] sm:w-[168px] sm:h-[132px]' : 'w-[168px] h-[132px]';
  const knobSize = compact ? 'w-10 h-10 sm:w-11 sm:h-11' : 'w-11 h-11';

  return (
    <div
      data-testid="h-pattern-shifter"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className="select-none pointer-events-auto rounded-2xl bg-gradient-to-b from-[#171c26]/95 to-[#0b0e14]/95 border border-slate-500/45 shadow-2xl p-1.5 backdrop-blur-sm"
    >
      {/* Header strip */}
      <div className="flex items-center justify-between px-1 pb-1">
        <span className="text-[9px] font-black tracking-wider text-amber-300 uppercase">
          ลากเกียร์กระปุก · {gearDisplay}
        </span>
        {onSwitchToAuto && (
          <button
            type="button"
            data-testid="btn-shifter-to-auto"
            onClick={onSwitchToAuto}
            className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[8px] font-bold text-sky-300 cursor-pointer active:scale-95"
          >
            AT
          </button>
        )}
      </div>

      {/* Slotted brushed-metal H-gate pad */}
      <div
        ref={padRef}
        data-testid="h-pattern-pad"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onContextMenu={(e) => e.preventDefault()}
        style={{ touchAction: 'none', WebkitUserSelect: 'none', userSelect: 'none' }}
        className={`relative ${wClass} rounded-xl bg-gradient-to-br from-[#232936] via-[#131720] to-[#0a0d13] border border-slate-600/50 shadow-inner cursor-grab active:cursor-grabbing overflow-hidden`}
      >
        {/* Machined H-gate groove SVG */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
          {/* Outer groove shadow */}
          <g stroke="#05070a" strokeWidth="7.5" strokeLinecap="round" fill="none">
            <line x1={GATE_COLS[0] * 100} y1={22} x2={GATE_COLS[0] * 100} y2={78} />
            <line x1={GATE_COLS[1] * 100} y1={22} x2={GATE_COLS[1] * 100} y2={78} />
            <line x1={GATE_COLS[2] * 100} y1={22} x2={GATE_COLS[2] * 100} y2={78} />
            <line x1={GATE_COLS[3] * 100} y1={NEUTRAL_Y * 100} x2={GATE_COLS[3] * 100} y2={78} />
            <line x1={GATE_COLS[0] * 100} y1={NEUTRAL_Y * 100} x2={GATE_COLS[3] * 100} y2={NEUTRAL_Y * 100} />
          </g>
          {/* Metallic groove edge */}
          <g stroke="#64748b" strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.65">
            <line x1={GATE_COLS[0] * 100} y1={22} x2={GATE_COLS[0] * 100} y2={78} />
            <line x1={GATE_COLS[1] * 100} y1={22} x2={GATE_COLS[1] * 100} y2={78} />
            <line x1={GATE_COLS[2] * 100} y1={22} x2={GATE_COLS[2] * 100} y2={78} />
            <line x1={GATE_COLS[3] * 100} y1={NEUTRAL_Y * 100} x2={GATE_COLS[3] * 100} y2={78} />
            <line x1={GATE_COLS[0] * 100} y1={NEUTRAL_Y * 100} x2={GATE_COLS[3] * 100} y2={NEUTRAL_Y * 100} />
          </g>
        </svg>

        {/* Gear position labels (crisp top/bottom legend aligned with rails) */}
        {H_GATE_SLOTS.map((slot) => {
          const active = gear === slot.gear;
          const isRev = slot.gear === -1;
          const isTop = slot.y < 0.5;
          return (
            <div
              key={slot.gear}
              style={{
                left: `${slot.x * 100}%`,
                ...(isTop ? { top: '4px' } : { bottom: '4px' }),
                transform: 'translateX(-50%)',
              }}
              className={`absolute pointer-events-none text-[10px] font-black leading-none ${
                active
                  ? isRev
                    ? 'text-rose-400'
                    : 'text-amber-300'
                  : isRev
                  ? 'text-rose-400/80'
                  : 'text-slate-300/85'
              }`}
            >
              {slot.label}
            </div>
          );
        })}

        {/* Neutral center marker */}
        <div
          style={{ left: `${GATE_COLS[1] * 100}%`, top: `${NEUTRAL_Y * 100}%`, transform: 'translate(-50%, -50%)' }}
          className={`absolute pointer-events-none text-[8px] font-black px-1 rounded ${
            gear === 0 ? 'text-sky-300' : 'text-slate-500'
          }`}
        >
          N
        </div>

        {/* Draggable metallic shift knob */}
        <div
          data-testid="h-pattern-knob"
          style={{
            left: `${knobPos.x * 100}%`,
            top: `${(0.24 + ((knobPos.y - TOP_Y) / (BOTTOM_Y - TOP_Y)) * 0.52) * 100}%`,
            transform: 'translate(-50%, -50%)',
          }}
          className={`absolute pointer-events-none ${knobSize} rounded-full flex items-center justify-center shadow-[0_6px_16px_rgba(0,0,0,0.85)] border-2 transition-shadow ${
            dragging
              ? 'transition-none ring-2 ring-amber-300/80 border-amber-300'
              : 'transition-[left,top] duration-100 ease-out border-slate-300/80'
          } ${
            gear === -1
              ? 'bg-[radial-gradient(circle_at_35%_30%,#f43f5e,#881337_70%,#1f040b)]'
              : gear === 0
              ? 'bg-[radial-gradient(circle_at_35%_30%,#e2e8f0,#475569_68%,#0f172a)]'
              : 'bg-[radial-gradient(circle_at_35%_30%,#fef08a,#b45309_70%,#271102)]'
          }`}
        >
          <span
            className={`text-sm font-black drop-shadow ${
              gear === -1 ? 'text-white' : gear === 0 ? 'text-slate-900' : 'text-[#090d16]'
            }`}
          >
            {gearDisplay}
          </span>
        </div>
      </div>
    </div>
  );
};

export const HPatternShifter = React.memo(HPatternShifterInner);
