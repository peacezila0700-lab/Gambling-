import React, { useEffect, useRef } from 'react';
import { createThreeSceneController, PlayerPose, ThreeSceneController } from '../engine/threeScene';
import type { NearbyTrafficCarInfo, PunchHitResult } from '../engine/cityEntities';
import type { StuntJumpEvent } from '../engine/stuntJumpManager';
import type { RacetrackLapResult } from '../engine/cityMegaLandmarks';
import { GraphicsSettings } from '../engine/rtxPipeline';
import { VehicleVisualTuning } from '../engine/vehicleController';
import { PlayerOutfit, WeatherType } from '../types/game';
import { VehicleBodyStyle } from '../data/vehicles';

interface MainCanvasProps {
  initialHour: number;
  initialMinute: number;
  initialWeather: WeatherType;
  initialVehicleColor: string;
  initialVehicleStyle: VehicleBodyStyle;
  initialVehicleModelId?: string;
  initialVehicleTopSpeed: number;
  initialVehicleTuning?: VehicleVisualTuning;
  initialVehicleHealth?: number;
  initialVehicleFuel?: number;
  initialVehicleNosCharge?: number;
  initialOutfit: PlayerOutfit;
  initialHeightCm?: number;
  initialWantedLevel: number;
  graphicsSettings: GraphicsSettings;
  isOccluded?: boolean;
  isPhoneOpen?: boolean;
  onPoseUpdate: (pose: PlayerPose) => void;
  onToggleVehicleRequest?: (inVehicle: boolean) => void;
  onToggleEngineRequest?: () => void;
  onInteractRequest?: () => void;
  onPhoneRequest?: () => void;
  onTrafficCollision?: (hitPolice: boolean, impactDamage?: number) => void;
  onPoliceRam?: (damage: number) => void;
  onPoliceNear?: (dist: number) => void;
  onPunchNpc?: (result: PunchHitResult) => void;
  onPropImpact?: (damage: number, propLabelTh: string) => void;
  onWaterHydrolock?: () => void;
  onStealVehicleRequest?: (car: NearbyTrafficCarInfo) => void;
  onPedestrianHit?: (info: { fatal: boolean; impactKmH: number; noteTh: string; wantedIncrease: number }) => void;
  onPoliceEvaded?: () => void;
  onPoliceArrested?: () => void;
  onTireShot?: (info: { wheelIndex: 0 | 1 | 2 | 3; blownNow: boolean; blownCount: number }) => void;
  onEngineDamage?: (info: { damage: number; reason: 'money_shift' | 'overheat' | 'rim_fire'; blown: boolean }) => void;
  onStuntJump?: (ev: StuntJumpEvent) => void;
  onRacetrackLap?: (res: RacetrackLapResult) => void;
  onFallDamage?: (damage: number) => void;
  onTollPlazaPassed?: (plazaNameTh: string, feeThb: number) => void;
  onControllerReady?: (controller: ThreeSceneController) => void;
}

export const MainCanvas: React.FC<MainCanvasProps> = ({
  initialHour,
  initialMinute,
  initialWeather,
  initialVehicleColor,
  initialVehicleStyle,
  initialVehicleModelId,
  initialVehicleTopSpeed,
  initialVehicleTuning,
  initialVehicleHealth = 100,
  initialVehicleFuel = 100,
  initialVehicleNosCharge = 100,
  initialOutfit,
  initialHeightCm = 175,
  initialWantedLevel,
  graphicsSettings,
  isOccluded = false,
  isPhoneOpen = false,
  onPoseUpdate,
  onToggleVehicleRequest,
  onToggleEngineRequest,
  onInteractRequest,
  onPhoneRequest,
  onTrafficCollision,
  onPoliceRam,
  onPoliceNear,
  onPunchNpc,
  onPropImpact,
  onWaterHydrolock,
  onStealVehicleRequest,
  onPedestrianHit,
  onPoliceEvaded,
  onPoliceArrested,
  onTireShot,
  onEngineDamage,
  onStuntJump,
  onRacetrackLap,
  onFallDamage,
  onTollPlazaPassed,
  onControllerReady,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const ctrlRef = useRef<ThreeSceneController | null>(null);
  const orbitPointerIdRef = useRef<number | null>(null);
  const lastPointerPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const callbacksRef = useRef({
    onPoseUpdate,
    onToggleVehicleRequest,
    onToggleEngineRequest,
    onInteractRequest,
    onPhoneRequest,
    onTrafficCollision,
    onPoliceRam,
    onPoliceNear,
    onPunchNpc,
    onPropImpact,
    onWaterHydrolock,
    onStealVehicleRequest,
    onPedestrianHit,
    onPoliceEvaded,
    onPoliceArrested,
    onTireShot,
    onEngineDamage,
    onStuntJump,
    onRacetrackLap,
    onFallDamage,
    onTollPlazaPassed,
  });

  useEffect(() => {
    callbacksRef.current = {
      onPoseUpdate,
      onToggleVehicleRequest,
      onToggleEngineRequest,
      onInteractRequest,
      onPhoneRequest,
      onTrafficCollision,
      onPoliceRam,
      onPoliceNear,
      onPunchNpc,
      onPropImpact,
      onWaterHydrolock,
      onStealVehicleRequest,
      onPedestrianHit,
      onPoliceEvaded,
      onPoliceArrested,
      onTireShot,
      onEngineDamage,
      onStuntJump,
      onRacetrackLap,
      onFallDamage,
      onTollPlazaPassed,
    };
  }, [
    onPoseUpdate,
    onToggleVehicleRequest,
    onToggleEngineRequest,
    onInteractRequest,
    onPhoneRequest,
    onTrafficCollision,
    onPoliceRam,
    onPoliceNear,
    onPunchNpc,
    onPropImpact,
    onWaterHydrolock,
    onStealVehicleRequest,
    onPedestrianHit,
    onPoliceEvaded,
    onPoliceArrested,
    onTireShot,
    onEngineDamage,
    onStuntJump,
    onRacetrackLap,
    onFallDamage,
    onTollPlazaPassed,
  ]);

  useEffect(() => {
    if (!containerRef.current) return;
    const ctrl = createThreeSceneController({
      onPoseUpdate: (pose) => callbacksRef.current.onPoseUpdate(pose),
      onToggleVehicleRequest: (inVeh) => callbacksRef.current.onToggleVehicleRequest?.(inVeh),
      onToggleEngineRequest: () => callbacksRef.current.onToggleEngineRequest?.(),
      onInteractRequest: () => callbacksRef.current.onInteractRequest?.(),
      onPhoneRequest: () => callbacksRef.current.onPhoneRequest?.(),
      onTrafficCollision: (hitPolice, impactDamage) =>
        callbacksRef.current.onTrafficCollision?.(hitPolice, impactDamage),
      onPoliceRam: (damage) => callbacksRef.current.onPoliceRam?.(damage),
      onPoliceNear: (dist) => callbacksRef.current.onPoliceNear?.(dist),
      onPunchNpc: (result) => callbacksRef.current.onPunchNpc?.(result),
      onPropImpact: (damage, propLabelTh) => callbacksRef.current.onPropImpact?.(damage, propLabelTh),
      onWaterHydrolock: () => callbacksRef.current.onWaterHydrolock?.(),
      onStealVehicleRequest: (car) => callbacksRef.current.onStealVehicleRequest?.(car),
      onPedestrianHit: (info) => callbacksRef.current.onPedestrianHit?.(info),
      onPoliceEvaded: () => callbacksRef.current.onPoliceEvaded?.(),
      onPoliceArrested: () => callbacksRef.current.onPoliceArrested?.(),
      onTireShot: (info) => callbacksRef.current.onTireShot?.(info),
      onEngineDamage: (info) => callbacksRef.current.onEngineDamage?.(info),
      onStuntJump: (ev) => callbacksRef.current.onStuntJump?.(ev),
      onRacetrackLap: (lap) => callbacksRef.current.onRacetrackLap?.(lap),
      onFallDamage: (dmg) => callbacksRef.current.onFallDamage?.(dmg),
      onTollPlazaPassed: (nameTh, fee) => callbacksRef.current.onTollPlazaPassed?.(nameTh, fee),
    });
    ctrl.mount(containerRef.current);
    ctrl.setTimeOfDay(initialHour, initialMinute);
    ctrl.setWeather(initialWeather);
    ctrl.setVehicleAppearance(
      initialVehicleColor,
      initialVehicleStyle,
      initialVehicleTopSpeed,
      initialVehicleTuning,
      initialVehicleModelId
    );
    ctrl.setVehicleHealth(initialVehicleHealth);
    ctrl.setVehicleFuel(initialVehicleFuel);
    ctrl.setVehicleNosCharge(initialVehicleNosCharge);
    ctrl.setOutfitAppearance(initialOutfit, initialHeightCm);
    ctrl.setWantedLevel(initialWantedLevel);
    ctrl.setGraphicsSettings(graphicsSettings);
    ctrlRef.current = ctrl;

    onControllerReady?.(ctrl);

    return () => {
      ctrl.unmount();
      ctrlRef.current = null;
    };
  }, []);

  useEffect(() => {
    ctrlRef.current?.setGraphicsSettings(graphicsSettings);
  }, [graphicsSettings]);

  useEffect(() => {
    ctrlRef.current?.setRenderPaused(isOccluded);
  }, [isOccluded]);

  useEffect(() => {
    ctrlRef.current?.setPlayerHoldingPhone(isPhoneOpen);
  }, [isPhoneOpen]);

  const handleOrbitDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest?.('[data-touch-control]')) return;
    if (orbitPointerIdRef.current !== null) return;
    orbitPointerIdRef.current = e.pointerId;
    lastPointerPosRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleOrbitMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (orbitPointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - lastPointerPosRef.current.x;
    const dy = e.clientY - lastPointerPosRef.current.y;
    lastPointerPosRef.current = { x: e.clientX, y: e.clientY };
    ctrlRef.current?.orbitCamera(dx * 0.008, dy * 0.005);
  };

  const handleOrbitEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (orbitPointerIdRef.current !== e.pointerId) return;
    orbitPointerIdRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div
      ref={containerRef}
      data-testid="three-canvas-container"
      onPointerDown={handleOrbitDown}
      onPointerMove={handleOrbitMove}
      onPointerUp={handleOrbitEnd}
      onPointerCancel={handleOrbitEnd}
      className="absolute inset-0 w-full h-full overflow-hidden touch-none"
    />
  );
};
