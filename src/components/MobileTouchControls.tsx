import React, { useEffect, useRef, useState } from 'react';

interface MobileTouchControlsProps {
  inVehicle: boolean;
  nearVehicle: boolean;
  isIndoors: boolean;
  isElectric?: boolean;
  nearbyInteriorLabelTh: string | null;
  onOnFootMoveChange: (moveX: number, moveY: number) => void;
  onSprintChange: (sprinting: boolean) => void;
  onJumpChange: (jumping: boolean) => void;
  onPunch: () => void;
  onSteerChange: (steer: number) => void;
  onThrottleChange: (throttle: number) => void;
  onBrakeChange: (braking: boolean) => void;
  onNosChange: (nos: boolean) => void;
  onToggleVehicle: () => void;
  onToggleHome: () => void;
  onInteract: () => void;
  onPhoneToggle: () => void;
}

const MobileTouchControlsInner: React.FC<MobileTouchControlsProps> = ({
  inVehicle,
  nearVehicle,
  isIndoors,
  isElectric = false,
  nearbyInteriorLabelTh,
  onOnFootMoveChange,
  onSprintChange,
  onJumpChange,
  onPunch,
  onSteerChange,
  onThrottleChange,
  onBrakeChange,
  onNosChange,
  onToggleVehicle,
  onToggleHome,
  onInteract,
  onPhoneToggle,
}) => {
  const stickRef = useRef<HTMLDivElement>(null);
  const stickPointerIdRef = useRef<number | null>(null);
  const gasPressedRef = useRef<boolean>(false);
  const revPressedRef = useRef<boolean>(false);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [sprintLocked, setSprintLocked] = useState<boolean>(false);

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
      stickPointerIdRef.current = null;
      gasPressedRef.current = false;
      revPressedRef.current = false;
      setKnobOffset({ x: 0, y: 0 });
      callbacksRef.current.onSteerChange(0);
      callbacksRef.current.onThrottleChange(0);
      callbacksRef.current.onBrakeChange(false);
      callbacksRef.current.onNosChange(false);
      callbacksRef.current.onOnFootMoveChange(0, 0);
      callbacksRef.current.onSprintChange(false);
      callbacksRef.current.onJumpChange(false);
    };
    resetAllInputs();
    return resetAllInputs;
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
      // Auto-sprint smoothly when pushing joystick past 88% so right thumb stays free for Jump/Punch!
      const mag = Math.hypot(cleanX, cleanY);
      callbacksRef.current.onSprintChange(sprintLocked || mag > 0.88);
    }
  };

  const handleStickPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerIdRef.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    stickPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer events without active capture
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
    stickPointerIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore if capture was already released
    }
    setKnobOffset({ x: 0, y: 0 });
    if (!isIndoors && inVehicle) {
      callbacksRef.current.onSteerChange(0);
    } else {
      callbacksRef.current.onOnFootMoveChange(0, 0);
      if (!sprintLocked) callbacksRef.current.onSprintChange(false);
    }
  };

  return (
    <div
      className="absolute inset-0 pointer-events-none select-none z-30 flex justify-between items-end px-3 sm:px-4 pb-6 pt-4"
      style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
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

      {/* Left Multi-Touch Virtual Stick */}
      <div
        ref={stickRef}
        data-testid="touch-joystick"
        onPointerDown={handleStickPointerDown}
        onPointerMove={handleStickPointerMove}
        onPointerUp={handleStickPointerEnd}
        onPointerCancel={handleStickPointerEnd}
        className="pointer-events-auto shrink-0 w-28 h-28 sm:w-36 sm:h-36 rounded-full bg-[#090d16]/75 border border-white/25 flex items-center justify-center relative touch-none shadow-2xl"
      >
        <div className="absolute inset-3 rounded-full border border-dashed border-white/15 pointer-events-none" />
        <div className="absolute bottom-2 text-white/60 text-[10px] font-semibold tracking-wide pointer-events-none">
          {showDrivingMode ? 'พวงมาลัย' : 'เดิน/ดันสุดวิ่ง'}
        </div>
        <div
          className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full border-2 border-white/75 shadow-lg pointer-events-none ${
            showDrivingMode
              ? 'bg-gradient-to-b from-sky-400 to-blue-600'
              : 'bg-gradient-to-b from-emerald-400 to-teal-600'
          }`}
          style={{
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
            transition: stickPointerIdRef.current === null ? 'transform 140ms cubic-bezier(0.16, 1, 0.3, 1)' : 'none',
          }}
        />
      </div>

      {/* Right Multi-Touch Action Cluster */}
      <div
        className="pointer-events-auto shrink-0 flex flex-col gap-2 items-end touch-none"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex gap-1.5 sm:gap-2">
          {isIndoors ? (
            <button
              type="button"
              data-testid="btn-exit-home"
              onClick={onToggleHome}
              className="min-w-[54px] min-h-[48px] px-2.5 rounded-2xl bg-rose-600/90 border border-rose-300/50 text-white font-bold shadow-lg flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
            >
              <span className="text-base leading-none">🌆</span>
              <span className="text-[10px] mt-0.5">ออกเมือง</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="btn-toggle-vehicle"
              onClick={onToggleVehicle}
              className="min-w-[54px] min-h-[48px] px-2.5 rounded-2xl bg-[#090d16]/90 border border-white/25 text-white font-bold shadow-lg flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
            >
              <span className="text-base leading-none">{inVehicle ? '🚶' : nearVehicle ? '🏎️' : '📲'}</span>
              <span className="text-[10px] mt-0.5">
                {inVehicle ? 'ลงรถ' : nearVehicle ? 'ขึ้นรถ' : 'เรียกรถ'}
              </span>
            </button>
          )}

          <button
            type="button"
            data-testid="btn-interact"
            onClick={onInteract}
            className="min-w-[50px] min-h-[48px] px-2.5 rounded-2xl bg-amber-500 border border-amber-300/60 text-[#090d16] font-extrabold shadow-lg flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
          >
            <span className="text-base leading-none">⚡</span>
            <span className="text-[10px] mt-0.5">โต้ตอบ</span>
          </button>

          <button
            type="button"
            data-testid="btn-open-phone"
            onClick={onPhoneToggle}
            className="min-w-[50px] min-h-[48px] px-2.5 rounded-2xl bg-gradient-to-tr from-sky-600 to-indigo-600 border border-white/30 text-white font-bold shadow-lg flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
          >
            <span className="text-base leading-none">📱</span>
            <span className="text-[10px] mt-0.5">มือถือ</span>
          </button>
        </div>

        {showDrivingMode ? (
          <div data-testid="vehicle-pedals" className="flex gap-1.5 sm:gap-2 items-end">
            <button
              type="button"
              data-testid="btn-nos"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore synthetic pointers
                }
                callbacksRef.current.onNosChange(true);
              }}
              onPointerUp={() => callbacksRef.current.onNosChange(false)}
              onPointerCancel={() => callbacksRef.current.onNosChange(false)}
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border text-white font-extrabold text-[10px] shadow-lg flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer ${
                isElectric
                  ? 'bg-emerald-600/90 border-emerald-300/60'
                  : 'bg-cyan-600/90 border-cyan-300/50'
              }`}
            >
              <span className="text-sm leading-none">{isElectric ? '⚡' : '🔥'}</span>
              <span className="mt-0.5">{isElectric ? 'BOOST' : 'NOS'}</span>
            </button>

            <button
              type="button"
              data-testid="btn-handbrake"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore synthetic pointers
                }
                callbacksRef.current.onBrakeChange(true);
              }}
              onPointerUp={() => callbacksRef.current.onBrakeChange(false)}
              onPointerCancel={() => callbacksRef.current.onBrakeChange(false)}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-amber-600/90 border border-amber-300/50 text-white font-extrabold text-[10px] shadow-xl flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
            >
              <span>เบรก</span>
              <span className="text-[9px] text-amber-100">เบิร์น/ดริฟต์</span>
            </button>

            <button
              type="button"
              data-testid="btn-brake"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore synthetic pointers
                }
                callbacksRef.current.onBrakeChange(false);
                revPressedRef.current = true;
                syncThrottle();
              }}
              onPointerUp={() => {
                revPressedRef.current = false;
                syncThrottle();
              }}
              onPointerCancel={() => {
                revPressedRef.current = false;
                syncThrottle();
              }}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-rose-600/90 border border-rose-300/40 text-white font-bold text-xs shadow-xl flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
            >
              <span className="text-sm leading-none">▼</span>
              <span className="text-[10px] mt-0.5">ถอย (R)</span>
            </button>

            <button
              type="button"
              data-testid="btn-gas"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore synthetic pointers
                }
                gasPressedRef.current = true;
                syncThrottle();
              }}
              onPointerUp={() => {
                gasPressedRef.current = false;
                syncThrottle();
              }}
              onPointerCancel={() => {
                gasPressedRef.current = false;
                syncThrottle();
              }}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-emerald-600/95 border border-emerald-300/50 text-white font-extrabold text-xs sm:text-sm shadow-2xl flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
            >
              <span className="text-base sm:text-lg leading-none">▲</span>
              <span className="mt-0.5">คันเร่ง</span>
            </button>
          </div>
        ) : (
          <div data-testid="onfoot-actions" className="flex gap-2.5 sm:gap-3 items-end">
            {!isIndoors && (
              <button
                type="button"
                data-testid="btn-punch"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onPunch();
                }}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-rose-600/95 border-2 border-rose-200/60 text-white font-extrabold text-xs shadow-xl flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
              >
                <span className="text-base leading-none">🥊</span>
                <span className="mt-0.5">ต่อย</span>
              </button>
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
              <span className="text-base leading-none">⚡</span>
              <span className="mt-0.5">{sprintLocked ? 'วิ่ง ON' : 'วิ่งไว'}</span>
            </button>

            <button
              type="button"
              data-testid="btn-jump"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore synthetic pointers
                }
                callbacksRef.current.onJumpChange(true);
              }}
              onPointerUp={() => callbacksRef.current.onJumpChange(false)}
              onPointerCancel={() => callbacksRef.current.onJumpChange(false)}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-emerald-500/95 border-2 border-emerald-200/60 text-white font-extrabold text-xs sm:text-sm shadow-2xl flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
            >
              <span className="text-base sm:text-lg leading-none">⏫</span>
              <span className="mt-0.5">กระโดด</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export const MobileTouchControls = React.memo(MobileTouchControlsInner);

