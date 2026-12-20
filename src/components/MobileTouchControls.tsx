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
  onShiftGear,
  onSetGear,
  onToggleVehicle,
  onToggleHome,
  onInteract,
  onPhoneToggle,
}) => {
  const stickRef = useRef<HTMLDivElement>(null);
  const stickTouchIdRef = useRef<number | null>(null);
  const stickMouseActiveRef = useRef<boolean>(false);

  const gasTouchIdRef = useRef<number | null>(null);
  const revTouchIdRef = useRef<number | null>(null);
  const brakeTouchIdRef = useRef<number | null>(null);
  const nosTouchIdRef = useRef<number | null>(null);
  const jumpTouchIdRef = useRef<number | null>(null);

  const gasPressedRef = useRef<boolean>(false);
  const revPressedRef = useRef<boolean>(false);

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [sprintLocked, setSprintLocked] = useState<boolean>(false);
  const [gasActive, setGasActive] = useState<boolean>(false);
  const [revActive, setRevActive] = useState<boolean>(false);
  const [brakeActive, setBrakeActive] = useState<boolean>(false);
  const [nosActive, setNosActive] = useState<boolean>(false);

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

  const syncThrottle = () => {
    if (gasPressedRef.current) {
      callbacksRef.current.onThrottleChange(1);
    } else if (revPressedRef.current) {
      callbacksRef.current.onThrottleChange(-0.82);
    } else {
      callbacksRef.current.onThrottleChange(0);
    }
  };

  const showDrivingMode = !isIndoors && inVehicle;

  useEffect(() => {
    const resetAllInputs = () => {
      stickTouchIdRef.current = null;
      stickMouseActiveRef.current = false;
      gasTouchIdRef.current = null;
      revTouchIdRef.current = null;
      brakeTouchIdRef.current = null;
      nosTouchIdRef.current = null;
      jumpTouchIdRef.current = null;
      gasPressedRef.current = false;
      revPressedRef.current = false;
      setGasActive(false);
      setRevActive(false);
      setBrakeActive(false);
      setNosActive(false);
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
    resetAllInputs();
    window.addEventListener('blur', resetAllInputs);
    return () => {
      window.removeEventListener('blur', resetAllInputs);
      resetAllInputs();
    };
  }, [showDrivingMode]);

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
    stickTouchIdRef.current = null;
    stickMouseActiveRef.current = false;
    setKnobOffset({ x: 0, y: 0 });
    if (!isIndoors && inVehicle) {
      callbacksRef.current.onSteerChange(0);
    } else {
      callbacksRef.current.onOnFootMoveChange(0, 0);
      if (!sprintLocked) callbacksRef.current.onSprintChange(false);
    }
  };

  // Native multi-touch handlers for Left Joystick (Android Chrome / iOS Safari rock-solid!)
  const handleStickTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (stickTouchIdRef.current !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    stickTouchIdRef.current = t.identifier;
    updateJoystickFromEvent(t.clientX, t.clientY);
  };

  const handleStickTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (stickTouchIdRef.current === null) return;
    for (let i = 0; i < e.touches.length; i++) {
      const t = e.touches[i];
      if (t.identifier === stickTouchIdRef.current) {
        updateJoystickFromEvent(t.clientX, t.clientY);
        return;
      }
    }
  };

  const handleStickTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (stickTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === stickTouchIdRef.current) {
        resetJoystick();
        return;
      }
    }
  };

  // Mouse / Pen fallback for Left Joystick (ignored for touch so native touch handles mobile!)
  const handleStickPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    e.preventDefault();
    e.stopPropagation();
    stickMouseActiveRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events
    }
    updateJoystickFromEvent(e.clientX, e.clientY);
  };

  const handleStickPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' || !stickMouseActiveRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    updateJoystickFromEvent(e.clientX, e.clientY);
  };

  const handleStickPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' || !stickMouseActiveRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    resetJoystick();
  };

  // Global mouseup safety release for desktop mouse testing of holdable pedals
  useEffect(() => {
    const releaseMousePedals = () => {
      if (gasTouchIdRef.current === null && gasPressedRef.current) {
        gasPressedRef.current = false;
        setGasActive(false);
        syncThrottle();
      }
      if (revTouchIdRef.current === null && revPressedRef.current) {
        revPressedRef.current = false;
        setRevActive(false);
        syncThrottle();
      }
      if (brakeTouchIdRef.current === null && brakeActive) {
        setBrakeActive(false);
        callbacksRef.current.onBrakeChange(false);
      }
      if (nosTouchIdRef.current === null && nosActive) {
        setNosActive(false);
        callbacksRef.current.onNosChange(false);
      }
    };
    window.addEventListener('mouseup', releaseMousePedals);
    return () => window.removeEventListener('mouseup', releaseMousePedals);
  }, [brakeActive, nosActive]);

  const startGas = () => {
    // Keep brakeActive intact so multi-touch Brake + Gas triggers 2-step Launch Control & Burnout!
    gasPressedRef.current = true;
    setGasActive(true);
    syncThrottle();
  };
  const stopGas = () => {
    gasTouchIdRef.current = null;
    gasPressedRef.current = false;
    setGasActive(false);
    syncThrottle();
  };

  const startRev = () => {
    revPressedRef.current = true;
    setRevActive(true);
    syncThrottle();
  };
  const stopRev = () => {
    revTouchIdRef.current = null;
    revPressedRef.current = false;
    setRevActive(false);
    syncThrottle();
  };

  const startBrake = () => {
    setBrakeActive(true);
    callbacksRef.current.onBrakeChange(true);
  };
  const stopBrake = () => {
    brakeTouchIdRef.current = null;
    setBrakeActive(false);
    callbacksRef.current.onBrakeChange(false);
  };

  const startNos = () => {
    setNosActive(true);
    callbacksRef.current.onNosChange(true);
  };
  const stopNos = () => {
    nosTouchIdRef.current = null;
    setNosActive(false);
    callbacksRef.current.onNosChange(false);
  };

  return (
    <div
      className="fixed inset-0 pointer-events-none select-none z-[36] flex justify-between items-end px-2 sm:px-4 pb-3 sm:pb-6 pt-4 overflow-hidden"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))', ...NO_CALLOUT_STYLE }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Floating Center Interactive Context Prompt above controls */}
      {isIndoors && nearbyInteriorLabelTh && (
        <div className="absolute left-1/2 -translate-x-1/2 bottom-44 sm:bottom-10 z-40 pointer-events-none flex justify-center w-max max-w-[90vw]">
          <button
            type="button"
            data-testid="btn-interior-prompt"
            onClick={onInteract}
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto px-4 py-2.5 rounded-2xl bg-amber-500 text-[#090d16] font-extrabold text-xs shadow-2xl border border-amber-200/80 active:scale-95 transition-transform whitespace-nowrap cursor-pointer"
          >
            ⚡ กดโต้ตอบ: {nearbyInteriorLabelTh}
          </button>
        </div>
      )}

      {/* Left Multi-Touch Control: Simple Left/Right Steer Buttons when driving, 360° Walk Stick on foot */}
      {showDrivingMode ? (
        <div
          className="pointer-events-auto shrink-0 flex items-center gap-1.5 sm:gap-2.5 touch-none"
          style={NO_CALLOUT_STYLE}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
        >
          <button
            type="button"
            data-testid="touch-steer-left"
            aria-label="เลี้ยวซ้าย"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture?.(e.pointerId);
              callbacksRef.current.onSteerChange(-1);
            }}
            onPointerUp={() => callbacksRef.current.onSteerChange(0)}
            onPointerCancel={() => callbacksRef.current.onSteerChange(0)}
            onLostPointerCapture={() => callbacksRef.current.onSteerChange(0)}
            onTouchStart={() => callbacksRef.current.onSteerChange(-1)}
            onTouchEnd={() => callbacksRef.current.onSteerChange(0)}
            onTouchCancel={() => callbacksRef.current.onSteerChange(0)}
            className="w-12 h-12 sm:w-20 sm:h-20 rounded-2xl bg-[#090d16]/82 active:bg-sky-500/80 border border-white/30 text-white text-xl sm:text-3xl font-black shadow-2xl flex items-center justify-center active:scale-95 transition-transform cursor-pointer select-none"
          >
            ◀
          </button>
          <button
            type="button"
            data-testid="touch-steer-right"
            aria-label="เลี้ยวขวา"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture?.(e.pointerId);
              callbacksRef.current.onSteerChange(1);
            }}
            onPointerUp={() => callbacksRef.current.onSteerChange(0)}
            onPointerCancel={() => callbacksRef.current.onSteerChange(0)}
            onLostPointerCapture={() => callbacksRef.current.onSteerChange(0)}
            onTouchStart={() => callbacksRef.current.onSteerChange(1)}
            onTouchEnd={() => callbacksRef.current.onSteerChange(0)}
            onTouchCancel={() => callbacksRef.current.onSteerChange(0)}
            className="w-12 h-12 sm:w-20 sm:h-20 rounded-2xl bg-[#090d16]/82 active:bg-sky-500/80 border border-white/30 text-white text-xl sm:text-3xl font-black shadow-2xl flex items-center justify-center active:scale-95 transition-transform cursor-pointer select-none"
          >
            ▶
          </button>
        </div>
      ) : (
        <div
          ref={stickRef}
          data-testid="touch-joystick"
          style={NO_CALLOUT_STYLE}
          onContextMenu={(e) => e.preventDefault()}
          onTouchStart={handleStickTouchStart}
          onTouchMove={handleStickTouchMove}
          onTouchEnd={handleStickTouchEnd}
          onTouchCancel={handleStickTouchEnd}
          onPointerDown={handleStickPointerDown}
          onPointerMove={handleStickPointerMove}
          onPointerUp={handleStickPointerEnd}
          onPointerCancel={handleStickPointerEnd}
          className="pointer-events-auto shrink-0 w-28 h-28 sm:w-36 sm:h-36 rounded-full bg-[#090d16]/75 border border-white/25 flex items-center justify-center relative touch-none shadow-2xl"
        >
          <div className="absolute inset-3 rounded-full border border-dashed border-white/15 pointer-events-none" />
          <div className="absolute bottom-2 text-white/60 text-[10px] font-semibold tracking-wide pointer-events-none">
            เดิน / ดันสุดวิ่ง
          </div>
          <div
            className="w-11 h-11 sm:w-12 sm:h-12 rounded-full border-2 border-white/75 shadow-lg pointer-events-none bg-gradient-to-b from-emerald-400 to-teal-600"
            style={{
              transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
              transition:
                stickTouchIdRef.current === null && !stickMouseActiveRef.current
                  ? 'transform 140ms cubic-bezier(0.16, 1, 0.3, 1)'
                  : 'none',
            }}
          />
        </div>
      )}

      {/* Right Multi-Touch Action Cluster */}
      <div
        className="pointer-events-auto shrink-0 flex flex-col gap-2 items-end touch-none"
        style={NO_CALLOUT_STYLE}
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="flex gap-1 sm:gap-2">
          {isIndoors ? (
            <button
              type="button"
              data-testid="btn-exit-home"
              onClick={onToggleHome}
              className="min-w-[44px] min-h-[42px] sm:min-w-[54px] sm:min-h-[48px] px-2 sm:px-2.5 rounded-2xl bg-rose-600/90 border border-rose-300/50 text-white font-bold shadow-lg flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
            >
              <span className="text-sm sm:text-base leading-none pointer-events-none">🌆</span>
              <span className="text-[9px] sm:text-[10px] mt-0.5 pointer-events-none">ออกเมือง</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="btn-toggle-vehicle"
              onClick={onToggleVehicle}
              className="min-w-[44px] min-h-[42px] sm:min-w-[54px] sm:min-h-[48px] px-2 sm:px-2.5 rounded-2xl bg-[#090d16]/90 border border-white/25 text-white font-bold shadow-lg flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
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
            data-testid="btn-interact"
            onClick={onInteract}
            className="min-w-[44px] min-h-[42px] sm:min-w-[50px] sm:min-h-[48px] px-2 sm:px-2.5 rounded-2xl bg-amber-500 border border-amber-300/60 text-[#090d16] font-extrabold shadow-lg flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
          >
            <span className="text-sm sm:text-base leading-none pointer-events-none">⚡</span>
            <span className="text-[9px] sm:text-[10px] mt-0.5 pointer-events-none">โต้ตอบ</span>
          </button>

          <button
            type="button"
            data-testid="btn-open-phone"
            onClick={onPhoneToggle}
            className="min-w-[44px] min-h-[42px] sm:min-w-[50px] sm:min-h-[48px] px-2 sm:px-2.5 rounded-2xl bg-gradient-to-tr from-sky-600 to-indigo-600 border border-white/30 text-white font-bold shadow-lg flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
          >
            <span className="text-sm sm:text-base leading-none pointer-events-none">📱</span>
            <span className="text-[9px] sm:text-[10px] mt-0.5 pointer-events-none">มือถือ</span>
          </button>
        </div>

        {showDrivingMode ? (
          <div data-testid="vehicle-pedals" className="flex gap-1 sm:gap-2 items-end">
            {!isElectric && onToggleTransmission && (
              <div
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
                    data-testid="touch-btn-mt-toggle"
                    onClick={onToggleTransmission}
                    className="min-w-[50px] sm:min-w-[66px] px-1.5 sm:px-2 py-1.5 rounded-xl text-[9px] sm:text-[10px] font-black border bg-slate-900/90 border-amber-400/50 text-amber-300 shadow-lg cursor-pointer active:scale-95 whitespace-nowrap"
                  >
                    MT กระปุก
                  </button>
                )}
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              <div
                role="button"
                tabIndex={0}
                aria-label={isElectric ? 'บูสต์ EV' : 'ไนตรัส NOS'}
                data-testid="btn-nos"
                style={NO_CALLOUT_STYLE}
                onContextMenu={(e) => e.preventDefault()}
                onTouchStart={(e) => {
                  e.stopPropagation();
                  const t = e.changedTouches[0];
                  if (t) nosTouchIdRef.current = t.identifier;
                  startNos();
                }}
                onTouchEnd={(e) => {
                  e.stopPropagation();
                  if (nosTouchIdRef.current === null) {
                    stopNos();
                    return;
                  }
                  for (let i = 0; i < e.changedTouches.length; i++) {
                    if (e.changedTouches[i].identifier === nosTouchIdRef.current) {
                      stopNos();
                      return;
                    }
                  }
                }}
                onTouchCancel={(e) => {
                  e.stopPropagation();
                  stopNos();
                }}
                onPointerDown={(e) => {
                  if (e.pointerType === 'touch') return;
                  e.preventDefault();
                  e.stopPropagation();
                  startNos();
                }}
                onPointerUp={(e) => {
                  if (e.pointerType === 'touch') return;
                  stopNos();
                }}
                onPointerCancel={(e) => {
                  if (e.pointerType === 'touch') return;
                  stopNos();
                }}
                className={`w-10 h-8 sm:w-14 sm:h-11 rounded-xl border text-white font-extrabold text-[9px] sm:text-[10px] shadow-lg flex items-center justify-center gap-0.5 transition-transform touch-none cursor-pointer ${
                  nosActive ? 'scale-95 ring-2 ring-white brightness-125' : ''
                } ${
                  isElectric
                    ? 'bg-emerald-600/90 border-emerald-300/60'
                    : 'bg-cyan-600/90 border-cyan-300/50'
                }`}
              >
                <span className="text-[10px] sm:text-xs leading-none pointer-events-none">{isElectric ? '⚡' : '🔥'}</span>
                <span className="pointer-events-none">{isElectric ? 'EV' : 'NOS'}</span>
              </div>

              <div
                role="button"
                tabIndex={0}
                aria-label="เบรกมือ ดริฟต์"
                data-testid="btn-handbrake"
                style={NO_CALLOUT_STYLE}
                onContextMenu={(e) => e.preventDefault()}
                onTouchStart={(e) => {
                  e.stopPropagation();
                  const t = e.changedTouches[0];
                  if (t) brakeTouchIdRef.current = t.identifier;
                  startBrake();
                }}
                onTouchEnd={(e) => {
                  e.stopPropagation();
                  if (brakeTouchIdRef.current === null) {
                    stopBrake();
                    return;
                  }
                  for (let i = 0; i < e.changedTouches.length; i++) {
                    if (e.changedTouches[i].identifier === brakeTouchIdRef.current) {
                      stopBrake();
                      return;
                    }
                  }
                }}
                onTouchCancel={(e) => {
                  e.stopPropagation();
                  stopBrake();
                }}
                onPointerDown={(e) => {
                  if (e.pointerType === 'touch') return;
                  e.preventDefault();
                  e.stopPropagation();
                  startBrake();
                }}
                onPointerUp={(e) => {
                  if (e.pointerType === 'touch') return;
                  stopBrake();
                }}
                onPointerCancel={(e) => {
                  if (e.pointerType === 'touch') return;
                  stopBrake();
                }}
                className={`w-10 h-8 sm:w-14 sm:h-11 rounded-xl bg-amber-600/90 border border-amber-300/50 text-white font-extrabold text-[9px] sm:text-[10px] shadow-xl flex items-center justify-center transition-transform touch-none cursor-pointer ${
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
              data-testid="btn-brake"
              style={NO_CALLOUT_STYLE}
              onContextMenu={(e) => e.preventDefault()}
              onTouchStart={(e) => {
                e.stopPropagation();
                const t = e.changedTouches[0];
                if (t) revTouchIdRef.current = t.identifier;
                startRev();
              }}
              onTouchEnd={(e) => {
                e.stopPropagation();
                if (revTouchIdRef.current === null) {
                  stopRev();
                  return;
                }
                for (let i = 0; i < e.changedTouches.length; i++) {
                  if (e.changedTouches[i].identifier === revTouchIdRef.current) {
                    stopRev();
                    return;
                  }
                }
              }}
              onTouchCancel={(e) => {
                e.stopPropagation();
                stopRev();
              }}
              onPointerDown={(e) => {
                if (e.pointerType === 'touch') return;
                e.preventDefault();
                e.stopPropagation();
                startRev();
              }}
              onPointerUp={(e) => {
                if (e.pointerType === 'touch') return;
                stopRev();
              }}
              onPointerCancel={(e) => {
                if (e.pointerType === 'touch') return;
                stopRev();
              }}
              className={`w-12 h-14 sm:w-16 sm:h-20 rounded-2xl bg-rose-600/90 border border-rose-300/40 text-white font-bold text-[10px] sm:text-xs shadow-xl flex flex-col items-center justify-center transition-transform touch-none cursor-pointer ${
                revActive ? 'scale-95 ring-2 ring-white brightness-125' : ''
              }`}
            >
              <span className="text-xs sm:text-sm leading-none pointer-events-none">▼</span>
              <span className="text-[9px] sm:text-[10px] mt-0.5 pointer-events-none">ถอย (R)</span>
            </div>

            <div
              role="button"
              tabIndex={0}
              aria-label="คันเร่ง"
              data-testid="btn-gas"
              style={NO_CALLOUT_STYLE}
              onContextMenu={(e) => e.preventDefault()}
              onTouchStart={(e) => {
                e.stopPropagation();
                const t = e.changedTouches[0];
                if (t) gasTouchIdRef.current = t.identifier;
                startGas();
              }}
              onTouchEnd={(e) => {
                e.stopPropagation();
                if (gasTouchIdRef.current === null) {
                  stopGas();
                  return;
                }
                for (let i = 0; i < e.changedTouches.length; i++) {
                  if (e.changedTouches[i].identifier === gasTouchIdRef.current) {
                    stopGas();
                    return;
                  }
                }
              }}
              onTouchCancel={(e) => {
                e.stopPropagation();
                stopGas();
              }}
              onPointerDown={(e) => {
                if (e.pointerType === 'touch') return;
                e.preventDefault();
                e.stopPropagation();
                startGas();
              }}
              onPointerUp={(e) => {
                if (e.pointerType === 'touch') return;
                stopGas();
              }}
              onPointerCancel={(e) => {
                if (e.pointerType === 'touch') return;
                stopGas();
              }}
              className={`w-14 h-[68px] sm:w-20 sm:h-24 rounded-3xl bg-emerald-600/95 border-2 border-emerald-300/65 text-white font-extrabold text-[11px] sm:text-sm shadow-2xl flex flex-col items-center justify-center transition-transform touch-none cursor-pointer ${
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
                data-testid="btn-punch"
                style={NO_CALLOUT_STYLE}
                onContextMenu={(e) => e.preventDefault()}
                onTouchStart={(e) => {
                  e.stopPropagation();
                  onPunch();
                }}
                onPointerDown={(e) => {
                  if (e.pointerType === 'touch') return;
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
              data-testid="btn-jump"
              style={NO_CALLOUT_STYLE}
              onContextMenu={(e) => e.preventDefault()}
              onTouchStart={(e) => {
                e.stopPropagation();
                const t = e.changedTouches[0];
                if (t) jumpTouchIdRef.current = t.identifier;
                callbacksRef.current.onJumpChange(true);
              }}
              onTouchEnd={(e) => {
                e.stopPropagation();
                jumpTouchIdRef.current = null;
                callbacksRef.current.onJumpChange(false);
              }}
              onTouchCancel={(e) => {
                e.stopPropagation();
                jumpTouchIdRef.current = null;
                callbacksRef.current.onJumpChange(false);
              }}
              onPointerDown={(e) => {
                if (e.pointerType === 'touch') return;
                e.preventDefault();
                e.stopPropagation();
                callbacksRef.current.onJumpChange(true);
              }}
              onPointerUp={(e) => {
                if (e.pointerType === 'touch') return;
                callbacksRef.current.onJumpChange(false);
              }}
              onPointerCancel={(e) => {
                if (e.pointerType === 'touch') return;
                callbacksRef.current.onJumpChange(false);
              }}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-emerald-500/95 border-2 border-emerald-200/60 text-white font-extrabold text-xs sm:text-sm shadow-2xl flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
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
