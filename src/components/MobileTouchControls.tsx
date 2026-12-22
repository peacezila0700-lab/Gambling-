import React, { useEffect, useRef, useState } from 'react';
import { HPatternShifter } from './HPatternShifter';

interface MobileTouchControlsProps {
  inVehicle: boolean;
  nearVehicle: boolean;
  isIndoors: boolean;
  isElectric?: boolean;
  transmissionMode?: 'auto' | 'manual';
  gear?: number;
  nearbyInteriorLabelTh: string | null;
  onOnFootMoveChange: (moveX: number, moveY: number) => void;
  onSprintChange: (sprinting: boolean) => void;
  onJumpChange: (jumping: boolean) => void;
  onPunch: () => void;
  onSteerChange: (steer: number) => void;
  onThrottleChange: (throttle: number) => void;
  onBrakeChange: (braking: boolean) => void;
  onNosChange: (nos: boolean) => void;
  onToggleTransmission?: () => void;
  onShiftGear?: (delta: 1 | -1) => void;
  onSetGear?: (gear: -1 | 0 | 1 | 2 | 3 | 4 | 5 | 6) => void;
  onToggleVehicle: () => void;
  onToggleHome: () => void;
  onInteract: () => void;
  onPhoneToggle: () => void;
}

const NO_CALLOUT_STYLE: React.CSSProperties = {
  WebkitTouchCallout: 'none',
  WebkitUserSelect: 'none',
  userSelect: 'none',
  touchAction: 'none',
};

const MobileTouchControlsInner: React.FC<MobileTouchControlsProps> = ({
  inVehicle,
  nearVehicle,
  isIndoors,
  isElectric = false,
  transmissionMode = 'auto',
  gear = 1,
  nearbyInteriorLabelTh,
  onOnFootMoveChange,
  onSprintChange,
  onJumpChange,
  onPunch,
  onSteerChange,
  onThrottleChange,
  onBrakeChange,
  onNosChange,
  onToggleTransmission,
  onShiftGear: _onShiftGear,
  onSetGear,
  onToggleVehicle,
  onToggleHome,
  onInteract,
  onPhoneToggle,
}) => {
  const stickRef = useRef<HTMLDivElement>(null);
  const steerPadRef = useRef<HTMLDivElement>(null);

  // Per-pointerId multi-touch tracking (zero double-firing, zero dropped presses, supports 5+ simultaneous fingers!)
  const stickPointerIdRef = useRef<number | null>(null);
  const steerPointersRef = useRef<Map<number, -1 | 1>>(new Map());
  const gasPointersRef = useRef<Set<number>>(new Set());
  const revPointersRef = useRef<Set<number>>(new Set());
  const brakePointersRef = useRef<Set<number>>(new Set());
  const nosPointersRef = useRef<Set<number>>(new Set());
  const jumpPointersRef = useRef<Set<number>>(new Set());

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [sprintLocked, setSprintLocked] = useState<boolean>(false);
  const [leftSteerActive, setLeftSteerActive] = useState<boolean>(false);
  const [rightSteerActive, setRightSteerActive] = useState<boolean>(false);
  const [gasActive, setGasActive] = useState<boolean>(false);
  const [revActive, setRevActive] = useState<boolean>(false);
  const [brakeActive, setBrakeActive] = useState<boolean>(false);
  const [nosActive, setNosActive] = useState<boolean>(false);
  const [jumpActive, setJumpActive] = useState<boolean>(false);

  const callbacksRef = useRef({
    onOnFootMoveChange,
    onSprintChange,
    onJumpChange,
    onSteerChange,
    onThrottleChange,
    onBrakeChange,
    onNosChange,
  });
  callbacksRef.current = {
    onOnFootMoveChange,
    onSprintChange,
    onJumpChange,
    onSteerChange,
    onThrottleChange,
    onBrakeChange,
    onNosChange,
  };

  const syncSteer = () => {
    let hasLeft = false;
    let hasRight = false;
    let latestDir: -1 | 0 | 1 = 0;
    steerPointersRef.current.forEach((dir) => {
      if (dir === -1) hasLeft = true;
      if (dir === 1) hasRight = true;
      latestDir = dir;
    });
    setLeftSteerActive(hasLeft);
    setRightSteerActive(hasRight);
    const nextSteer = hasLeft && !hasRight ? -1 : hasRight && !hasLeft ? 1 : latestDir;
    callbacksRef.current.onSteerChange(nextSteer);
  };

  const syncThrottle = () => {
    const gasOn = gasPointersRef.current.size > 0;
    const revOn = revPointersRef.current.size > 0;
    setGasActive(gasOn);
    setRevActive(revOn);
    if (gasOn) {
      callbacksRef.current.onThrottleChange(1);
    } else if (revOn) {
      callbacksRef.current.onThrottleChange(-0.82);
    } else {
      callbacksRef.current.onThrottleChange(0);
    }
  };

  const syncBrake = () => {
    const on = brakePointersRef.current.size > 0;
    setBrakeActive(on);
    callbacksRef.current.onBrakeChange(on);
  };

  const syncNos = () => {
    const on = nosPointersRef.current.size > 0;
    setNosActive(on);
    callbacksRef.current.onNosChange(on);
  };

  const syncJump = () => {
    const on = jumpPointersRef.current.size > 0;
    setJumpActive(on);
    callbacksRef.current.onJumpChange(on);
  };

  const showDrivingMode = !isIndoors && inVehicle;

  useEffect(() => {
    const resetAllInputs = () => {
      stickPointerIdRef.current = null;
      steerPointersRef.current.clear();
      gasPointersRef.current.clear();
      revPointersRef.current.clear();
      brakePointersRef.current.clear();
      nosPointersRef.current.clear();
      jumpPointersRef.current.clear();
      setLeftSteerActive(false);
      setRightSteerActive(false);
      setGasActive(false);
      setRevActive(false);
      setBrakeActive(false);
      setNosActive(false);
      setJumpActive(false);
      setKnobOffset({ x: 0, y: 0 });
      setSprintLocked(false);
      callbacksRef.current.onSteerChange(0);
      callbacksRef.current.onThrottleChange(0);
      callbacksRef.current.onBrakeChange(false);
      callbacksRef.current.onNosChange(false);
      callbacksRef.current.onOnFootMoveChange(0, 0);
      callbacksRef.current.onSprintChange(false);
      callbacksRef.current.onJumpChange(false);
    };
    const handleVisibilityChange = () => {
      if (document.hidden) resetAllInputs();
    };
    resetAllInputs();
    window.addEventListener('blur', resetAllInputs);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('blur', resetAllInputs);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      resetAllInputs();
    };
  }, [showDrivingMode]);

  const resolveSteerDirFromClientX = (clientX: number, fallbackDir: -1 | 1): -1 | 1 => {
    const pad = steerPadRef.current;
    if (!pad) return fallbackDir;
    const rect = pad.getBoundingClientRect();
    if (rect.width <= 0) return fallbackDir;
    return clientX < rect.left + rect.width * 0.5 ? -1 : 1;
  };

  const handleSteerPadDown = (e: React.PointerEvent<HTMLElement>, preferredDir?: -1 | 1) => {
    e.preventDefault();
    e.stopPropagation();
    const dir = preferredDir ?? resolveSteerDirFromClientX(e.clientX, -1);
    steerPointersRef.current.set(e.pointerId, dir);
    try {
      steerPadRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events in automated tests
    }
    syncSteer();
  };

  const handleSteerPadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!steerPointersRef.current.has(e.pointerId)) return;
    e.preventDefault();
    e.stopPropagation();
    const prevDir = steerPointersRef.current.get(e.pointerId) ?? -1;
    const nextDir = resolveSteerDirFromClientX(e.clientX, prevDir);
    if (nextDir !== prevDir) {
      steerPointersRef.current.set(e.pointerId, nextDir);
      syncSteer();
    }
  };

  const handleSteerPadEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!steerPointersRef.current.has(e.pointerId)) return;
    e.preventDefault();
    e.stopPropagation();
    steerPointersRef.current.delete(e.pointerId);
    try {
      if (steerPadRef.current?.hasPointerCapture?.(e.pointerId)) {
        steerPadRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore synthetic events
    }
    syncSteer();
  };

  const updateJoystickFromEvent = (clientX: number, clientY: number) => {
    if (!stickRef.current) return;
    const rect = stickRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.36;

    const rawDx = clientX - cx;
    const rawDy = clientY - cy;
    const dist = Math.hypot(rawDx, rawDy);
    const scale = dist > maxRadius && dist > 0 ? maxRadius / dist : 1;
    const clampedX = rawDx * scale;
    const clampedY = rawDy * scale;

    setKnobOffset({ x: clampedX, y: clampedY });

    const normX = Math.max(-1, Math.min(1, clampedX / maxRadius));
    const normY = Math.max(-1, Math.min(1, clampedY / maxRadius));
    const cleanX = Math.abs(normX) < 0.08 ? 0 : normX;
    const cleanY = Math.abs(normY) < 0.08 ? 0 : normY;

    if (!isIndoors && inVehicle) {
      callbacksRef.current.onSteerChange(cleanX);
    } else {
      callbacksRef.current.onOnFootMoveChange(cleanX, cleanY);
      const mag = Math.hypot(cleanX, cleanY);
      callbacksRef.current.onSprintChange(sprintLocked || mag > 0.88);
    }
  };

  const resetJoystick = () => {
    stickPointerIdRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    if (!isIndoors && inVehicle) {
      callbacksRef.current.onSteerChange(0);
    } else {
      callbacksRef.current.onOnFootMoveChange(0, 0);
      if (!sprintLocked) callbacksRef.current.onSprintChange(false);
    }
  };

  const handleStickPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (stickPointerIdRef.current !== null) return;
    stickPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events
    }
    updateJoystickFromEvent(e.clientX, e.clientY);
  };

  const handleStickPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateJoystickFromEvent(e.clientX, e.clientY);
  };

  const handleStickPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore synthetic events
    }
    resetJoystick();
  };

  const bindHoldPointer = (
    setRef: React.MutableRefObject<Set<number>>,
    syncFn: () => void
  ) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setRef.current.add(e.pointerId);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic events
      }
      syncFn();
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      if (!setRef.current.has(e.pointerId)) return;
      e.preventDefault();
      e.stopPropagation();
      setRef.current.delete(e.pointerId);
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore synthetic events
      }
      syncFn();
    },
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => {
      if (!setRef.current.has(e.pointerId)) return;
      e.stopPropagation();
      setRef.current.delete(e.pointerId);
      syncFn();
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLElement>) => {
      if (!setRef.current.has(e.pointerId)) return;
      setRef.current.delete(e.pointerId);
      syncFn();
    },
  });

  const gasHandlers = bindHoldPointer(gasPointersRef, syncThrottle);
  const revHandlers = bindHoldPointer(revPointersRef, syncThrottle);
  const brakeHandlers = bindHoldPointer(brakePointersRef, syncBrake);
  const nosHandlers = bindHoldPointer(nosPointersRef, syncNos);
  const jumpHandlers = bindHoldPointer(jumpPointersRef, syncJump);

  return (
    <div
      className="fixed inset-0 pointer-events-none select-none z-[36] flex justify-between items-end px-1.5 sm:px-4 pb-3 sm:pb-6 pt-4 overflow-hidden"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))', ...NO_CALLOUT_STYLE }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Floating Center Interactive Context Prompt above controls */}
      {isIndoors && nearbyInteriorLabelTh && (
        <div className="absolute left-1/2 -translate-x-1/2 bottom-44 sm:bottom-10 z-40 pointer-events-none flex justify-center w-max max-w-[90vw]">
          <button
            type="button"
            data-touch-control="true"
            data-testid="btn-interior-prompt"
            onClick={onInteract}
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto px-4 py-2.5 rounded-2xl bg-amber-500 text-[#090d16] font-extrabold text-xs shadow-2xl border border-amber-200/80 active:scale-95 transition-transform whitespace-nowrap cursor-pointer"
          >
            ⚡ กดโต้ตอบ: {nearbyInteriorLabelTh}
          </button>
        </div>
      )}

      {/* Left Multi-Touch Control: Unified Slide-Capable Steer Pad when driving, 360° Walk Stick on foot */}
      {showDrivingMode ? (
        <div
          ref={steerPadRef}
          data-touch-control="true"
          data-testid="touch-steer-pad"
          style={NO_CALLOUT_STYLE}
          onPointerDown={(e) => handleSteerPadDown(e)}
          onPointerMove={handleSteerPadMove}
          onPointerUp={handleSteerPadEnd}
          onPointerCancel={handleSteerPadEnd}
          onLostPointerCapture={handleSteerPadEnd}
          onTouchStart={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
          className="pointer-events-auto shrink-0 flex items-center gap-1 sm:gap-3 p-1 sm:p-1.5 rounded-3xl bg-[#090d16]/45 border border-white/15 touch-none"
        >
          <button
            type="button"
            data-touch-control="true"
            data-testid="touch-steer-left"
            aria-label="เลี้ยวซ้าย"
            style={NO_CALLOUT_STYLE}
            onPointerDown={(e) => handleSteerPadDown(e, -1)}
            className={`w-[54px] h-[58px] sm:w-20 sm:h-20 rounded-2xl border text-white text-xl sm:text-3xl font-black shadow-2xl flex items-center justify-center transition-transform cursor-pointer select-none touch-none ${
              leftSteerActive
                ? 'bg-sky-500/90 border-sky-200 scale-95 ring-4 ring-sky-300/60'
                : 'bg-[#090d16]/85 border-white/30'
            }`}
          >
            <span className="pointer-events-none">◀</span>
          </button>
          <button
            type="button"
            data-touch-control="true"
            data-testid="touch-steer-right"
            aria-label="เลี้ยวขวา"
            style={NO_CALLOUT_STYLE}
            onPointerDown={(e) => handleSteerPadDown(e, 1)}
            className={`w-[54px] h-[58px] sm:w-20 sm:h-20 rounded-2xl border text-white text-xl sm:text-3xl font-black shadow-2xl flex items-center justify-center transition-transform cursor-pointer select-none touch-none ${
              rightSteerActive
                ? 'bg-sky-500/90 border-sky-200 scale-95 ring-4 ring-sky-300/60'
                : 'bg-[#090d16]/85 border-white/30'
            }`}
          >
            <span className="pointer-events-none">▶</span>
          </button>
        </div>
      ) : (
        <div
          ref={stickRef}
          data-touch-control="true"
          data-testid="touch-joystick"
          style={NO_CALLOUT_STYLE}
          onContextMenu={(e) => e.preventDefault()}
          onTouchStart={(e) => e.stopPropagation()}
          onPointerDown={handleStickPointerDown}
          onPointerMove={handleStickPointerMove}
          onPointerUp={handleStickPointerEnd}
          onPointerCancel={handleStickPointerEnd}
          onLostPointerCapture={handleStickPointerEnd}
          className="pointer-events-auto shrink-0 w-32 h-32 sm:w-36 sm:h-36 rounded-full bg-[#090d16]/75 border border-white/25 flex items-center justify-center relative touch-none shadow-2xl"
        >
          <div className="absolute inset-3 rounded-full border border-dashed border-white/15 pointer-events-none" />
          <div className="absolute bottom-2 text-white/60 text-[10px] font-semibold tracking-wide pointer-events-none">
            เดิน / ดันสุดวิ่ง
          </div>
          <div
            className="w-12 h-12 rounded-full border-2 border-white/75 shadow-lg pointer-events-none bg-gradient-to-b from-emerald-400 to-teal-600"
            style={{
              transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
              transition:
                stickPointerIdRef.current === null
                  ? 'transform 140ms cubic-bezier(0.16, 1, 0.3, 1)'
                  : 'none',
            }}
          />
        </div>
      )}

      {/* Right Multi-Touch Action Cluster */}
      <div
        data-touch-control="true"
        className="pointer-events-auto shrink-0 flex flex-col gap-2 items-end touch-none"
        style={NO_CALLOUT_STYLE}
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="flex gap-1.5 sm:gap-2">
          {isIndoors ? (
            <button
              type="button"
              data-touch-control="true"
              data-testid="btn-exit-home"
              onClick={onToggleHome}
              className="min-w-[46px] min-h-[44px] sm:min-w-[54px] sm:min-h-[48px] px-2 sm:px-2.5 rounded-2xl bg-rose-600/90 border border-rose-300/50 text-white font-bold shadow-lg flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
            >
              <span className="text-sm sm:text-base leading-none pointer-events-none">🌆</span>
              <span className="text-[9px] sm:text-[10px] mt-0.5 pointer-events-none">ออกเมือง</span>
            </button>
          ) : (
            <button
              type="button"
              data-touch-control="true"
              data-testid="btn-toggle-vehicle"
              onClick={onToggleVehicle}
              className="min-w-[46px] min-h-[44px] sm:min-w-[54px] sm:min-h-[48px] px-2 sm:px-2.5 rounded-2xl bg-[#090d16]/90 border border-white/25 text-white font-bold shadow-lg flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
            >
              <span className="text-sm sm:text-base leading-none pointer-events-none">
                {inVehicle ? '🚶' : nearVehicle ? '🏎️' : '📲'}
              </span>
              <span className="text-[9px] sm:text-[10px] mt-0.5 pointer-events-none">
                {inVehicle ? 'ลงรถ' : nearVehicle ? 'ขึ้นรถ' : 'เรียกรถ'}
              </span>
            </button>
          )}

          <button
            type="button"
            data-touch-control="true"
            data-testid="btn-interact"
            onClick={onInteract}
            className="min-w-[46px] min-h-[44px] sm:min-w-[50px] sm:min-h-[48px] px-2 sm:px-2.5 rounded-2xl bg-amber-500 border border-amber-300/60 text-[#090d16] font-extrabold shadow-lg flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
          >
            <span className="text-sm sm:text-base leading-none pointer-events-none">⚡</span>
            <span className="text-[9px] sm:text-[10px] mt-0.5 pointer-events-none">โต้ตอบ</span>
          </button>

          <button
            type="button"
            data-touch-control="true"
            data-testid="btn-open-phone"
            onClick={onPhoneToggle}
            className="min-w-[46px] min-h-[44px] sm:min-w-[50px] sm:min-h-[48px] px-2 sm:px-2.5 rounded-2xl bg-gradient-to-tr from-sky-600 to-indigo-600 border border-white/30 text-white font-bold shadow-lg flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
          >
            <span className="text-sm sm:text-base leading-none pointer-events-none">📱</span>
            <span className="text-[9px] sm:text-[10px] mt-0.5 pointer-events-none">มือถือ</span>
          </button>
        </div>

        {showDrivingMode ? (
          <div
            data-touch-control="true"
            data-testid="vehicle-pedals"
            className="flex gap-1 sm:gap-2 items-end p-1 rounded-3xl bg-[#090d16]/35 border border-white/10 touch-none"
            style={NO_CALLOUT_STYLE}
          >
            {!isElectric && onToggleTransmission && (
              <div
                data-touch-control="true"
                data-testid="touch-shifter"
                className="flex flex-col items-end gap-1"
                onTouchStart={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
              >
                {transmissionMode === 'manual' && onSetGear ? (
                  <HPatternShifter
                    gear={gear}
                    onSetGear={onSetGear}
                    onSwitchToAuto={onToggleTransmission}
                    compact
                  />
                ) : (
                  <button
                    type="button"
                    data-touch-control="true"
                    data-testid="touch-btn-mt-toggle"
                    onClick={onToggleTransmission}
                    className="min-w-[38px] sm:min-w-[66px] min-h-[36px] px-1.5 sm:px-2 py-1.5 rounded-xl text-[9px] sm:text-[10px] font-black border bg-slate-900/90 border-amber-400/50 text-amber-300 shadow-lg cursor-pointer active:scale-95 whitespace-nowrap"
                  >
                    <span className="sm:hidden">MT</span>
                    <span className="hidden sm:inline">MT กระปุก</span>
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-col gap-1 sm:gap-1.5">
              <div
                role="button"
                tabIndex={0}
                aria-label={isElectric ? 'บูสต์ EV' : 'ไนตรัส NOS'}
                data-touch-control="true"
                data-testid="btn-nos"
                style={NO_CALLOUT_STYLE}
                onContextMenu={(e) => e.preventDefault()}
                {...nosHandlers}
                className={`w-[44px] h-[36px] sm:w-14 sm:h-11 rounded-xl border text-white font-extrabold text-[9px] sm:text-[10px] shadow-lg flex items-center justify-center gap-0.5 transition-transform touch-none cursor-pointer ${
                  nosActive ? 'scale-95 ring-2 ring-white brightness-125' : ''
                } ${
                  isElectric
                    ? 'bg-emerald-600/92 border-emerald-300/60'
                    : 'bg-cyan-600/92 border-cyan-300/50'
                }`}
              >
                <span className="text-[10px] sm:text-xs leading-none pointer-events-none">{isElectric ? '⚡' : '🔥'}</span>
                <span className="pointer-events-none">{isElectric ? 'EV' : 'NOS'}</span>
              </div>

              <div
                role="button"
                tabIndex={0}
                aria-label="เบรกมือ ดริฟต์"
                data-touch-control="true"
                data-testid="btn-handbrake"
                style={NO_CALLOUT_STYLE}
                onContextMenu={(e) => e.preventDefault()}
                {...brakeHandlers}
                className={`w-[44px] h-[36px] sm:w-14 sm:h-11 rounded-xl bg-amber-600/92 border border-amber-300/50 text-white font-extrabold text-[9px] sm:text-[10px] shadow-xl flex items-center justify-center transition-transform touch-none cursor-pointer ${
                  brakeActive ? 'scale-95 ring-2 ring-white brightness-125' : ''
                }`}
              >
                <span className="pointer-events-none">ดริฟต์</span>
              </div>
            </div>

            <div
              role="button"
              tabIndex={0}
              aria-label="ถอยหลัง"
              data-touch-control="true"
              data-testid="btn-brake"
              style={NO_CALLOUT_STYLE}
              onContextMenu={(e) => e.preventDefault()}
              {...revHandlers}
              className={`w-[46px] h-[64px] sm:w-16 sm:h-20 rounded-2xl bg-rose-600/92 border border-rose-300/45 text-white font-bold text-[9px] sm:text-xs shadow-xl flex flex-col items-center justify-center transition-transform touch-none cursor-pointer ${
                revActive ? 'scale-95 ring-3 ring-white brightness-125' : ''
              }`}
            >
              <span className="text-sm leading-none pointer-events-none">▼</span>
              <span className="text-[9px] sm:text-[10px] mt-0.5 pointer-events-none">
                <span className="sm:hidden">ถอย</span>
                <span className="hidden sm:inline">ถอย (R)</span>
              </span>
            </div>

            <div
              role="button"
              tabIndex={0}
              aria-label="คันเร่ง"
              data-touch-control="true"
              data-testid="btn-gas"
              style={NO_CALLOUT_STYLE}
              onContextMenu={(e) => e.preventDefault()}
              {...gasHandlers}
              className={`w-[58px] h-[78px] sm:w-20 sm:h-24 rounded-3xl bg-emerald-600/95 border-2 border-emerald-300/65 text-white font-extrabold text-[11px] sm:text-sm shadow-2xl flex flex-col items-center justify-center transition-transform touch-none cursor-pointer ${
                gasActive ? 'scale-95 ring-4 ring-white bg-emerald-500 brightness-125' : ''
              }`}
            >
              <span className="text-base sm:text-xl leading-none pointer-events-none">▲</span>
              <span className="mt-0.5 pointer-events-none">คันเร่ง</span>
            </div>
          </div>
        ) : (
          <div data-testid="onfoot-actions" className="flex gap-2.5 sm:gap-3 items-end">
            {!isIndoors && (
              <div
                role="button"
                tabIndex={0}
                aria-label="ต่อย"
                data-touch-control="true"
                data-testid="btn-punch"
                style={NO_CALLOUT_STYLE}
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onPunch();
                }}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-rose-600/95 border-2 border-rose-200/60 text-white font-extrabold text-xs shadow-xl flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
              >
                <span className="text-base leading-none pointer-events-none">🥊</span>
                <span className="mt-0.5 pointer-events-none">ต่อย</span>
              </div>
            )}

            <button
              type="button"
              data-touch-control="true"
              data-testid="btn-sprint"
              onClick={() => {
                const next = !sprintLocked;
                setSprintLocked(next);
                callbacksRef.current.onSprintChange(next);
              }}
              className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full border font-extrabold text-xs shadow-xl flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer ${
                sprintLocked
                  ? 'bg-cyan-400 border-white text-[#090d16]'
                  : 'bg-amber-500/90 border-amber-200/60 text-[#090d16]'
              }`}
            >
              <span className="text-base leading-none pointer-events-none">⚡</span>
              <span className="mt-0.5 pointer-events-none">{sprintLocked ? 'วิ่ง ON' : 'วิ่งไว'}</span>
            </button>

            <div
              role="button"
              tabIndex={0}
              aria-label="กระโดด"
              data-touch-control="true"
              data-testid="btn-jump"
              style={NO_CALLOUT_STYLE}
              onContextMenu={(e) => e.preventDefault()}
              {...jumpHandlers}
              className={`w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-emerald-500/95 border-2 border-emerald-200/60 text-white font-extrabold text-xs sm:text-sm shadow-2xl flex flex-col items-center justify-center transition-transform touch-none cursor-pointer ${
                jumpActive ? 'scale-95 ring-4 ring-white brightness-125' : ''
              }`}
            >
              <span className="text-base sm:text-lg leading-none pointer-events-none">⏫</span>
              <span className="mt-0.5 pointer-events-none">กระโดด</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const MobileTouchControls = React.memo(MobileTouchControlsInner);
