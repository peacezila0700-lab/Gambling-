import { useState, useEffect, useRef, useCallback } from 'react';
import {
  advanceGameMinute,
  buyAndEatFood,
  createInitialGameState,
  fastTravelToZone,
  loadGameState,
  saveGameState,
  transact,
} from './state/gameState';
import { GameState, LifeOrigin, ZoneId } from './types/game';
import { MainCanvas } from './components/MainCanvas';
import { HUD } from './components/HUD';
import { VectorGPS } from './components/VectorGPS';
import { DrivingTachometer } from './components/DrivingTachometer';
import { MobileTouchControls } from './components/MobileTouchControls';
import { PhoneAppTab, SmartphoneOS } from './components/SmartphoneOS';
import { CityVenueKind, CityVenueModal } from './components/CityVenueModal';
import { LiveActivityModal } from './components/LiveActivityModal';
import { Phase4HubModal, Phase4Tab } from './components/Phase4HubModal';
import { ThreeSceneController, PlayerPose } from './engine/threeScene';
import { CityLandmarkAction } from './engine/cityCollisions';
import { CITY_ZONES, detectZoneFromPosition } from './data/worldZones';
import { isFactoryEvModel, VEHICLE_CATALOG, VehicleDef } from './data/vehicles';
import {
  computePcPowerScore,
  computePcVisualTier,
  DEFAULT_PC_RIG,
  PcPartKey,
} from './data/pcAndShops';
import { REAL_ESTATE_CATALOG } from './data/realEstate';
import { resolveThaiOrigin } from './data/origins';
import { ENDINGS_CATALOG, EndingDef } from './data/endings';
import { addHeat, coolDownHeat, payPoliceFineOrBribe } from './systems/crimeSystem';
import { applyForCareer, workCareerShift } from './systems/careerSystem';
import {
  buyFurnitureItem,
  computeNetWorthThb,
  evaluateRetirementEnding,
  rentOrBuyProperty,
  sleepAndAdvanceDay,
} from './systems/economySystem';
import {
  attendUniversityClass,
  bankTransferThb,
  batchWorkDays,
  buyBusinessSink,
  buyLuxurySinkAsset,
  closePlayerShop,
  completeLiveActivity,
  enrollUniversityDegree,
  equipOwnedOutfit,
  GarageFullSpecAction,
  LiveActivityKind,
  orderSasomOutfit,
  refuelActiveVehicle,
  rentAndOpenCustomShop,
  retireAndEndLifeManually,
  setPlayerShopPriceTier,
  studyAtLibrary,
  takeUniversityExam,
  upgradePcPart,
  upgradePlayerShop,
  upgradeVehicleFullSpec,
  visitHospitalService,
} from './systems/lifeSimulation';
import {
  applyBridgeUpdate,
  computePhase4PortfolioThb,
  createInitialPhase4State,
  loadPhase4State,
  Phase4FinanceState,
  savePhase4State,
  tickPhase4LiveQuote,
  tickPhase4Markets,
} from './systems/phase4Finance';
import {
  adoptPet,
  buyOrEquipSmartphone,
  goOnPartnerDate,
  proposeMarriage,
  repaintActiveVehicle,
  resolveSmsMessage,
  startDatingPartner,
} from './systems/socialSystem';
import {
  checkStreetGigArrival,
  computeDriftPayout,
  startStreetGig,
  StreetGigState,
  StreetGigType,
} from './systems/streetMission';
import { LifeSimState } from './sim/types';

export default function App() {
  const [gameState, setGameState] = useState<GameState>(loadGameState);
  const [pose, setPose] = useState<PlayerPose>({
    x: 0,
    z: 12,
    carX: 0,
    carZ: 12,
    heading: Math.PI,
    speedKmH: 0,
    rpm: 850,
    redlineRpm: 8000,
    gear: 1,
    engineOn: true,
    transmissionMode: 'auto',
    isRevving: false,
    roadGrip: 1,
    isDrifting: false,
    nosCharge: 100,
    nosActive: false,
    boostPsi: 0,
    fuelBurnDelta: 0,
    inVehicle: true,
    nearVehicle: true,
    isIndoors: false,
    nearbyInteriorAction: null,
    nearbyInteriorLabelTh: null,
    nearbyLandmarkId: null,
    nearbyLandmarkAction: null,
    nearbyLandmarkPromptTh: null,
  });
  const [isPhoneOpen, setIsPhoneOpen] = useState<boolean>(false);
  const [phoneTab, setPhoneTab] = useState<PhoneAppTab>('home');
  const [phase4Tab, setPhase4Tab] = useState<Phase4Tab | null>(null);
  const [cityVenue, setCityVenue] = useState<CityVenueKind | null>(null);
  const [activeLiveActivity, setActiveLiveActivity] = useState<LiveActivityKind | null>(null);
  const [financeState, setFinanceState] = useState<Phase4FinanceState>(() =>
    loadPhase4State(gameState.origin, gameState.day)
  );
  const [activeEndingModal, setActiveEndingModal] = useState<EndingDef | null>(null);
  const [activeGig, setActiveGig] = useState<StreetGigState | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const threeCtrlRef = useRef<ThreeSceneController | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const footInputRef = useRef({ moveX: 0, moveY: 0, sprint: false, jump: false });
  const vehInputRef = useRef({ steer: 0, throttle: 0, brake: false, nos: false });
  const policeAlertLockRef = useRef(false);
  const fuelWarnLockRef = useRef(false);
  const lastSavedAtRef = useRef(0);
  const gameStateRef = useRef(gameState);
  const financeStateRef = useRef(financeState);
  const activeGigRef = useRef<StreetGigState | null>(null);
  const poseRef = useRef<PlayerPose>(pose);
  const driftTrackerRef = useRef({ active: false, startMs: 0, peakKmH: 0 });
  gameStateRef.current = gameState;
  financeStateRef.current = financeState;
  activeGigRef.current = activeGig;
  poseRef.current = pose;

  const phase4PortfolioThb = computePhase4PortfolioThb(financeState);
  const activePropDef =
    REAL_ESTATE_CATALOG.find((p) => p.propertyId === gameState.currentPropertyId) ?? REAL_ESTATE_CATALOG[0];

  const pcRigState = { ...DEFAULT_PC_RIG, ...(gameState.pcRig ?? {}) };
  const pcVisualTier = computePcVisualTier(pcRigState);
  const pcPowerScore = computePcPowerScore(pcRigState);

  const buildVehicleTuningPayload = useCallback((veh: GameState['vehicles'][number]) => {
    const isEv = veh.upgrades.engineSwap === 'ev_tri_motor' || isFactoryEvModel(veh.modelId);
    return {
      engineStage: veh.upgrades.engine,
      turboStage: veh.upgrades.turbo,
      ecuStage: veh.upgrades.ecu ?? 0,
      brakesStage: veh.upgrades.brakes ?? 0,
      weightStage: veh.upgrades.weight ?? 0,
      suspension: veh.upgrades.suspension,
      widebody: veh.upgrades.widebody,
      spoiler: veh.upgrades.spoiler,
      spoilerStyle: veh.upgrades.spoilerStyle,
      hoodStyle: veh.upgrades.hoodStyle,
      exhaustStyle: veh.upgrades.exhaustStyle,
      roofScoop: veh.upgrades.roofScoop,
      frontSplitter: veh.upgrades.frontSplitter,
      rearDiffuser: veh.upgrades.rearDiffuser,
      livery: veh.upgrades.livery,
      camberDeg: veh.upgrades.camberDeg,
      caliperHex: veh.upgrades.caliperHex,
      headlightHex: veh.upgrades.headlightHex,
      windowTint: veh.upgrades.windowTint,
      licensePlateText: veh.upgrades.licensePlateText,
      underglowHex: veh.upgrades.underglowHex,
      wrapStyle: veh.upgrades.wrapStyle,
      rims: veh.upgrades.rims,
      engineSwap: veh.upgrades.engineSwap,
      hasNosKit: Boolean(veh.upgrades.nos),
      diffType: veh.upgrades.diffType,
      tireCompound: veh.upgrades.tireCompound,
      isElectric: isEv,
      isEv,
    };
  }, []);

  const syncVehicleTo3D = useCallback((state: GameState) => {
    const activeVeh =
      state.vehicles.find((v) => v.instanceId === state.activeVehicleInstanceId) ?? state.vehicles[0];
    if (!activeVeh) return;
    const def = VEHICLE_CATALOG.find((c) => c.modelId === activeVeh.modelId);
    threeCtrlRef.current?.setVehicleAppearance(
      activeVeh.colorHex,
      def?.bodyStyle ?? 'coupe',
      activeVeh.topSpeed,
      buildVehicleTuningPayload(activeVeh)
    );
    threeCtrlRef.current?.setVehicleHealth(activeVeh.health);
    threeCtrlRef.current?.setVehicleFuel(activeVeh.fuel);
    threeCtrlRef.current?.setVehicleNosCharge(activeVeh.nosCharge ?? 100);
  }, [buildVehicleTuningPayload]);

  useEffect(() => {
    document.body.dataset.state = 'playing';
    const onBeforeUnload = () => {
      saveGameState(gameStateRef.current);
      savePhase4State(financeStateRef.current);
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  // Only show Ending Modal when Bankrupt or when Player explicitly clicks "จบชีวิตนี้" (NO forced win screen!)
  useEffect(() => {
    const now = Date.now();
    if (gameState.bankrupt || now - lastSavedAtRef.current >= 5000) {
      lastSavedAtRef.current = now;
      saveGameState(gameState);
    }
    if (gameState.bankrupt && !activeEndingModal) {
      const found =
        ENDINGS_CATALOG.find((e) => e.endingId === gameState.endingType) ??
        ENDINGS_CATALOG.find((e) => e.endingId === 'bankrupt') ??
        ENDINGS_CATALOG[ENDINGS_CATALOG.length - 3];
      if (found) setActiveEndingModal(found);
    }
  }, [gameState, activeEndingModal]);

  useEffect(() => {
    threeCtrlRef.current?.setTimeOfDay(gameState.hour, gameState.minute);
  }, [gameState.hour, gameState.minute]);

  useEffect(() => {
    threeCtrlRef.current?.setWeather(gameState.weather);
  }, [gameState.weather]);

  useEffect(() => {
    threeCtrlRef.current?.setWantedLevel(gameState.wantedLevel);
  }, [gameState.wantedLevel]);

  useEffect(() => {
    threeCtrlRef.current?.updateHomeInterior(activePropDef.tier, gameState.furnitureOwned, pcVisualTier);
  }, [activePropDef.tier, gameState.furnitureOwned, pcVisualTier]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  // Game clock tick (1 real sec = 1 game min) + heat cooldown
  useEffect(() => {
    const timer = window.setInterval(() => {
      setGameState((prev) => {
        let next = advanceGameMinute(prev);
        if (next.minute % 5 === 0) {
          next = coolDownHeat(next, 2);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const pushFootInputs = () => {
    const f = footInputRef.current;
    threeCtrlRef.current?.setOnFootInputs(f.moveX, f.moveY, f.sprint, f.jump);
  };

  const pushVehInputs = () => {
    const v = vehInputRef.current;
    threeCtrlRef.current?.setVehicleInputs(v.steer, v.throttle, v.brake, v.nos);
  };

  useEffect(() => {
    threeCtrlRef.current?.setMissionBeacon(
      activeGig ? { x: activeGig.targetX, z: activeGig.targetZ } : null
    );
  }, [activeGig]);

  useEffect(() => {
    if (!activeGig) return;
    const id = window.setInterval(() => {
      setActiveGig((prev) => {
        if (!prev) return null;
        if (prev.timeLeftSec <= 1) {
          showToast('⏰ หมดเวลางานขับส่งรอบนี้ — กด "รับงานขับส่ง ฿" เพื่อเริ่มรอบใหม่ได้ทันที');
          return null;
        }
        return { ...prev, timeLeftSec: prev.timeLeftSec - 1 };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [activeGig?.id, showToast]);

  const handleStartStreetGig = useCallback(
    (type: StreetGigType) => {
      const curPose = poseRef.current;
      const nextGig = startStreetGig(type, curPose.x, curPose.z, 0, 0);
      setActiveGig(nextGig);
      showToast(`${nextGig.titleTh} → มุ่งหน้า ${nextGig.destinationTh} (${nextGig.distanceStartM} ม.)`);
    },
    [showToast]
  );

  const handleCancelStreetGig = useCallback(() => {
    setActiveGig(null);
    showToast('ยกเลิกงานวิ่งถนนแล้ว');
  }, [showToast]);

  const handlePoseUpdate = useCallback(
    (nextPose: PlayerPose) => {
      setPose(nextPose);
      if (nextPose.isIndoors) return;

      const curState = gameStateRef.current;
      const detected = detectZoneFromPosition(nextPose.x, nextPose.z);
      const curVeh =
        curState.vehicles.find((v) => v.instanceId === curState.activeVehicleInstanceId) ?? curState.vehicles[0];
      const isEv = curVeh
        ? curVeh.upgrades.engineSwap === 'ev_tri_motor' || isFactoryEvModel(curVeh.modelId)
        : false;
      const fuelDelta = !isEv && nextPose.fuelBurnDelta > 0 ? nextPose.fuelBurnDelta : 0;
      const nosChanged = Boolean(curVeh && Math.abs((curVeh.nosCharge ?? 100) - nextPose.nosCharge) >= 1);

      if (fuelDelta > 0 && curVeh && curVeh.fuel > 0 && curVeh.fuel - fuelDelta <= 0) {
        threeCtrlRef.current?.setVehicleFuel(0);
        if (!fuelWarnLockRef.current) {
          fuelWarnLockRef.current = true;
          showToast('⛽ น้ำมันหมดถัง! เครื่องยนต์ดับ — แวะปั๊มน้ำมัน 24 ชม. หรือเรียกรถ/แท็กซี่');
          window.setTimeout(() => {
            fuelWarnLockRef.current = false;
          }, 5000);
        }
      }

      let streetArrivalToast: string | null = null;
      const gig = activeGigRef.current;
      let arrivedPayout = 0;
      let arrivedDest = '';
      if (gig) {
        const arrival = checkStreetGigArrival(gig, nextPose.x, nextPose.z);
        if (arrival.arrived) {
          arrivedPayout = arrival.payoutThb;
          arrivedDest = gig.destinationTh;
          streetArrivalToast = arrival.messageTh;
          const chained = startStreetGig(
            gig.type,
            nextPose.x,
            nextPose.z,
            arrival.nextCombo,
            gig.completedCount + 1
          );
          setActiveGig(chained);
        }
      }

      let driftPayout = 0;
      let driftDur = 0;
      const nowMs = performance.now();
      const dtRef = driftTrackerRef.current;
      if (nextPose.inVehicle && nextPose.isDrifting) {
        if (!dtRef.active) {
          dtRef.active = true;
          dtRef.startMs = nowMs;
          dtRef.peakKmH = nextPose.speedKmH;
        } else {
          dtRef.peakKmH = Math.max(dtRef.peakKmH, nextPose.speedKmH);
        }
      } else if (dtRef.active) {
        driftDur = (nowMs - dtRef.startMs) / 1000;
        driftPayout = computeDriftPayout(driftDur, dtRef.peakKmH);
        dtRef.active = false;
        dtRef.peakKmH = 0;
      }

      if (streetArrivalToast) showToast(streetArrivalToast);
      if (driftPayout > 0) {
        showToast(`🔥 ดริฟต์สุดเท่ (${driftDur.toFixed(1)}วิ)! รับเงินสด ฿${driftPayout.toLocaleString('th-TH')}`);
      }

      if (
        curState.zone !== detected ||
        fuelDelta > 0 ||
        nosChanged ||
        arrivedPayout > 0 ||
        driftPayout > 0
      ) {
        setGameState((prev) => {
          let next = prev.zone === detected ? prev : { ...prev, zone: detected };
          if (fuelDelta > 0 || nosChanged) {
            const vehicles = next.vehicles.map((v) =>
              v.instanceId === next.activeVehicleInstanceId
                ? {
                    ...v,
                    fuel: fuelDelta > 0 ? Math.max(0, v.fuel - fuelDelta) : v.fuel,
                    nosCharge: nextPose.nosCharge,
                  }
                : v
            );
            next = { ...next, vehicles };
          }
          if (arrivedPayout > 0) {
            const tx = transact(next, arrivedPayout, `งานถนน: ${arrivedDest}`);
            if (tx.success) next = tx.state;
          }
          if (driftPayout > 0) {
            const tx = transact(next, driftPayout, 'โบนัสดริฟต์ซิ่งกลางเมือง');
            if (tx.success) next = tx.state;
          }
          return next;
        });
      }
    },
    [showToast]
  );

  const handleTrafficCollision = useCallback(
    (hitPolice: boolean, impactDamage?: number) => {
      const prev = gameStateRef.current;
      let next = addHeat(prev, hitPolice ? 22 : 12);
      const curVeh = next.vehicles.find((v) => v.instanceId === next.activeVehicleInstanceId);
      const armorLvl = curVeh?.upgrades.armor ?? 0;
      const rawDmg = impactDamage != null ? impactDamage : hitPolice ? 12 : 7;
      const dmg = curVeh && curVeh.health > 0 ? Math.max(3, Math.round(rawDmg * (1 - armorLvl * 0.2))) : 0;
      const nextHealth = curVeh ? Math.max(0, curVeh.health - dmg) : 100;
      if (dmg > 0) {
        const vehicles = next.vehicles.map((v) =>
          v.instanceId === next.activeVehicleInstanceId ? { ...v, health: nextHealth } : v
        );
        next = { ...next, vehicles };
      }
      threeCtrlRef.current?.setVehicleHealth(nextHealth);
      gameStateRef.current = next;
      setGameState(next);

      const wrecked = nextHealth <= 0;
      showToast(
        wrecked
          ? '🔥💥 รถชนพังยับเครื่องดับสนิท! กดปุ่ม "เรียกรถยกฉุกเฉิน ฿4,500" ด้านล่างเพื่อซ่อมขับต่อ'
          : hitPolice
          ? `🚨 ชนรถตำรวจ! ดาวจับกุมเพิ่มเป็น ${next.wantedLevel} ดาว (รถเสียหาย -${dmg}%)`
          : `💥 อุบัติเหตุรถชนกลางถนน! รถเสียหาย -${dmg}% · ค่า Heat +12`
      );
    },
    [showToast]
  );

  const handlePoliceRam = useCallback(
    (damage: number) => {
      const prev = gameStateRef.current;
      const inVeh = poseRef.current.inVehicle;
      if (!inVeh) {
        const injuryGain = Math.round(damage * 0.65);
        const nextInjury = Math.min(100, (prev.stats.injury ?? 0) + injuryGain);
        const nextHealth = Math.max(15, prev.stats.health - Math.round(damage * 0.45));
        const next: GameState = {
          ...prev,
          stats: { ...prev.stats, injury: nextInjury, health: nextHealth },
        };
        gameStateRef.current = next;
        setGameState(next);
        showToast(`👮💥 โดนตำรวจวิ่งไล่รวบตัว! บาดเจ็บ +${injuryGain}%`);
        return;
      }

      const curVeh = prev.vehicles.find((v) => v.instanceId === prev.activeVehicleInstanceId);
      const armorLvl = curVeh?.upgrades.armor ?? 0;
      const vehDmg = curVeh && curVeh.health > 0 ? Math.max(4, Math.round(damage * (1 - armorLvl * 0.2))) : 0;
      const nextVehHealth = curVeh ? Math.max(0, curVeh.health - vehDmg) : 100;
      const vehicles =
        vehDmg > 0
          ? prev.vehicles.map((v) =>
              v.instanceId === prev.activeVehicleInstanceId ? { ...v, health: nextVehHealth } : v
            )
          : prev.vehicles;
      threeCtrlRef.current?.setVehicleHealth(nextVehHealth);
      const nextInjury = Math.min(100, (prev.stats.injury ?? 0) + Math.round(Math.max(4, damage) * 0.55));
      const nextHealth = Math.max(15, prev.stats.health - Math.round(Math.max(4, damage) * 0.35));
      const next: GameState = {
        ...prev,
        vehicles,
        stats: { ...prev.stats, injury: nextInjury, health: nextHealth },
      };
      gameStateRef.current = next;
      setGameState(next);
      showToast(`🚓💥 ตำรวจพุ่งชนสกัด! ตัวถังรถ -${vehDmg}% · บาดเจ็บ +${Math.round(Math.max(4, damage) * 0.55)}%`);
    },
    [showToast]
  );

  const handlePunchNpc = useCallback(() => {
    const next = addHeat(gameStateRef.current, 18);
    gameStateRef.current = next;
    setGameState(next);
    showToast(`🥊 ต่อยคนในเมืองล้มกลิ้ง! ตำรวจเริ่มไล่ล่า (${next.wantedLevel} ดาว)`);
  }, [showToast]);

  const handlePoliceNear = useCallback(() => {
    if (policeAlertLockRef.current) return;
    policeAlertLockRef.current = true;
    showToast('🚓 ตำรวจไล่จี้เตรียมพุ่งชน! รีบซิ่งหนี เข้าอู่พ่นสี หรือกดจ่ายค่าปรับ');
    window.setTimeout(() => {
      policeAlertLockRef.current = false;
    }, 4500);
  }, [showToast]);

  const handleClearWanted = () => {
    const res = payPoliceFineOrBribe(gameStateRef.current, 'fine');
    showToast(res.message);
    if (res.success) {
      gameStateRef.current = res.state;
      setGameState(res.state);
    }
  };

  // Engine, Transmission & Manual Gear Shifting Controls
  const handleToggleEngine = useCallback(() => {
    const activeVeh =
      gameStateRef.current.vehicles.find((v) => v.instanceId === gameStateRef.current.activeVehicleInstanceId) ??
      gameStateRef.current.vehicles[0];
    if (!activeVeh) return;
    if (activeVeh.health <= 0) {
      showToast('🔥 รถชนพังเครื่องดับ! กรุณาเรียกรถยกฉุกเฉินก่อน');
      return;
    }
    const isEv = activeVeh.upgrades.engineSwap === 'ev_tri_motor' || isFactoryEvModel(activeVeh.modelId);
    if (!isEv && activeVeh.fuel <= 0.1 && !poseRef.current.engineOn) {
      showToast('⛽ น้ำมันหมดถัง! สตาร์ทไม่ติด กรุณาเติมน้ำมันที่ปั๊มก่อน');
      return;
    }
    const nextOn = threeCtrlRef.current?.toggleEngine() ?? false;
    showToast(nextOn ? '🔑 สตาร์ทเครื่องยนต์เรียบร้อย! (พร้อมซิ่ง)' : '🛑 ดับเครื่องยนต์แล้ว');
  }, [showToast]);

  const handleToggleTransmission = useCallback(() => {
    const nextMode = poseRef.current.transmissionMode === 'auto' ? 'manual' : 'auto';
    threeCtrlRef.current?.setTransmissionMode(nextMode);
    showToast(nextMode === 'manual' ? '⚙️ เปลี่ยนเป็นเกียร์กระปุก Manual (1–6) กด +/- เปลี่ยนเกียร์เอง!' : '⚙️ เปลี่ยนเป็นเกียร์ออโต้ (AUTO)');
  }, [showToast]);

  const handleShiftGear = useCallback((delta: 1 | -1) => {
    threeCtrlRef.current?.shiftGear(delta);
  }, []);

  const handlePunchAction = useCallback(() => {
    threeCtrlRef.current?.triggerPunch();
  }, []);

  const applyGameResult = useCallback(
    (res: { state: GameState; success: boolean; message: string }, onSuccess?: (state: GameState) => void) => {
      showToast(res.message);
      if (res.success) {
        gameStateRef.current = res.state;
        setGameState(res.state);
        onSuccess?.(res.state);
      }
    },
    [showToast]
  );

  // Unified THB Bank Transfer
  const handleBankTransfer = (
    action: 'deposit' | 'withdraw' | 'borrow_bank' | 'repay_bank' | 'borrow_shark' | 'repay_shark',
    amount: number
  ) => {
    applyGameResult(bankTransferThb(gameStateRef.current, action, amount));
  };

  // SASOM Pre-Order & Closet Equip
  const handleOrderSasomOutfit = (outfitId: string) => {
    applyGameResult(orderSasomOutfit(gameStateRef.current, outfitId));
  };

  const handleEquipOwnedOutfit = (outfitId: string) => {
    applyGameResult(equipOwnedOutfit(gameStateRef.current, outfitId), (next) => {
      threeCtrlRef.current?.setOutfitAppearance(next.outfit, next.stats.heightCm ?? 175);
    });
  };

  const handleBuyWatch = (watchId: string, nameTh: string, priceThb: number, looksBonus: number) => {
    const prev = gameStateRef.current;
    if (prev.watches.includes(watchId)) return;
    const tx = transact(prev, -priceThb, `ซื้อนาฬิกา ${nameTh}`);
    if (!tx.success) {
      showToast(tx.message);
      return;
    }
    const next: GameState = {
      ...tx.state,
      watches: [...tx.state.watches, watchId],
      stats: {
        ...tx.state.stats,
        looks: Math.min(100, tx.state.stats.looks + Math.ceil(looksBonus / 3)),
      },
    };
    gameStateRef.current = next;
    setGameState(next);
    showToast(`⌚ ซื้อ ${nameTh} เข้าคอลเลกชันเรียบร้อย!`);
  };

  // Careers + 7/30-Day Batch Work
  const handleApplyCareer = (careerId: string) => {
    applyGameResult(applyForCareer(gameStateRef.current, careerId));
  };

  const handleWorkShift = () => {
    applyGameResult(workCareerShift(gameStateRef.current));
  };

  const handleBatchWork = (days: 7 | 30) => {
    applyGameResult(batchWorkDays(gameStateRef.current, days));
  };

  // Luxury Money Sinks & Ownable Businesses
  const handleBuyLuxuryAsset = (assetId: string) => {
    applyGameResult(buyLuxurySinkAsset(gameStateRef.current, assetId));
  };

  const handleBuyBusiness = (businessId: string) => {
    applyGameResult(buyBusinessSink(gameStateRef.current, businessId));
  };

  // Physical Storefront Actions (Garage, Gas Station, Hospital, University, Food, Showroom)
  const handleGarageAction = (action: GarageFullSpecAction) => {
    applyGameResult(upgradeVehicleFullSpec(gameStateRef.current, action), (next) => {
      syncVehicleTo3D(next);
    });
  };

  const handleRepaintVehicle = (colorHex: string, colorNameTh: string, priceThb: number) => {
    applyGameResult(repaintActiveVehicle(gameStateRef.current, colorHex, colorNameTh, priceThb), (next) => {
      syncVehicleTo3D(next);
    });
  };

  const handleRefuelVehicle = () => {
    applyGameResult(refuelActiveVehicle(gameStateRef.current), (next) => {
      syncVehicleTo3D(next);
    });
  };

  const handleEatFood = (foodId: string) => {
    const res = buyAndEatFood(gameStateRef.current, foodId);
    if (res.success) {
      const next: GameState = {
        ...res.state,
        stats: { ...res.state.stats, thirst: Math.min(100, (res.state.stats.thirst ?? 80) + 28) },
      };
      gameStateRef.current = next;
      setGameState(next);
      showToast(`${res.message} · 💧 คลายหิวน้ำ`);
    } else {
      showToast(res.message);
    }
  };

  const handleHospitalService = (kind: 'heal' | 'therapy') => {
    applyGameResult(visitHospitalService(gameStateRef.current, kind));
  };

  const handleEnrollDegree = (degreeId: string, nameTh: string, tuitionThb: number) => {
    applyGameResult(enrollUniversityDegree(gameStateRef.current, degreeId, nameTh, tuitionThb));
  };

  const handleAttendClass = () => {
    applyGameResult(attendUniversityClass(gameStateRef.current));
  };

  const handleTakeExam = () => {
    applyGameResult(takeUniversityExam(gameStateRef.current));
  };

  const handleStudyLibrary = (topicId: string) => {
    applyGameResult(studyAtLibrary(gameStateRef.current, topicId));
  };

  const handleUpgradePcPart = (partKey: PcPartKey) => {
    applyGameResult(upgradePcPart(gameStateRef.current, partKey));
  };

  const handleCompleteLiveActivity = (payload: {
    kind: LiveActivityKind;
    qualityScore: number;
    titleTh: string;
  }) => {
    applyGameResult(completeLiveActivity(gameStateRef.current, payload));
    setActiveLiveActivity(null);
  };

  const handleOpenCustomShop = (locationId: string, shopTypeId: string, customNameTh: string) => {
    applyGameResult(rentAndOpenCustomShop(gameStateRef.current, locationId, shopTypeId, customNameTh));
  };

  const handleUpgradeCustomShop = (
    shopId: string,
    kind: 'decor' | 'equip' | 'marketing' | 'hire_staff' | 'fire_staff'
  ) => {
    applyGameResult(upgradePlayerShop(gameStateRef.current, shopId, kind));
  };

  const handleSetShopPriceTier = (shopId: string, tier: 'budget' | 'balanced' | 'luxury') => {
    applyGameResult(setPlayerShopPriceTier(gameStateRef.current, shopId, tier));
  };

  const handleCloseCustomShop = (shopId: string) => {
    applyGameResult(closePlayerShop(gameStateRef.current, shopId));
  };

  const handleBuyOrSelectVehicle = (veh: VehicleDef) => {
    const prev = gameStateRef.current;
    const existing = prev.vehicles.find((v) => v.modelId === veh.modelId);
    if (existing) {
      const next = { ...prev, activeVehicleInstanceId: existing.instanceId };
      gameStateRef.current = next;
      setGameState(next);
      syncVehicleTo3D(next);
      showToast(`🏎️ เรียก ${existing.nameTh} ออกมาขับเรียบร้อย!`);
      return;
    }
    const tx = transact(prev, -veh.priceThb, `ซื้อรถ ${veh.nameTh}`);
    if (!tx.success) {
      showToast(tx.message);
      return;
    }
    const instanceId = `veh_${veh.modelId}_${Date.now()}`;
    const nextVeh: GameState['vehicles'][number] = {
      instanceId,
      modelId: veh.modelId,
      nameTh: veh.nameTh,
      colorHex: veh.colorHex,
      topSpeed: veh.topSpeed,
      fuel: 100,
      health: 100,
      hasEvBatteryPack: isFactoryEvModel(veh.modelId),
      nosCharge: 100,
      upgrades: {
        engine: 0,
        turbo: 0,
        ecu: 0,
        brakes: 0,
        armor: 0,
        weight: 0,
        nos: veh.bodyStyle === 'supercar',
        rims: 'silver',
        suspension: 0,
        camberDeg: 0,
        widebody: false,
        spoiler: veh.bodyStyle === 'supercar',
        spoilerStyle: veh.bodyStyle === 'supercar' ? 'gt_carbon' : 'none',
        hoodStyle: 'stock',
        exhaustStyle: 'stock',
        roofScoop: false,
        frontSplitter: false,
        rearDiffuser: false,
        diffType: 'open',
        tireCompound: 'street',
        engineSwap: 'stock',
        livery: 'none',
        caliperHex: '#ef4444',
        headlightHex: '#ffffff',
        windowTint: 0.65,
        licensePlateText: 'BKK 9999',
        underglowHex: null,
        wrapStyle: 'oem',
      },
    };
    const next: GameState = {
      ...tx.state,
      vehicles: [...tx.state.vehicles, nextVeh],
      activeVehicleInstanceId: instanceId,
      stats: {
        ...tx.state.stats,
        looks: Math.min(100, tx.state.stats.looks + Math.ceil(veh.looksBonus / 4)),
      },
    };
    gameStateRef.current = next;
    setGameState(next);
    syncVehicleTo3D(next);
    showToast(`🎉 ซื้อ ${veh.nameTh} (-฿${veh.priceThb.toLocaleString('th-TH')}) สำเร็จ!`);
  };

  // Real Estate & Sleep
  const handleRentOrBuyProperty = (propertyId: string, mode: 'rent' | 'buy' | 'move_in') => {
    applyGameResult(rentOrBuyProperty(gameStateRef.current, propertyId, mode));
  };

  const handleBuyFurniture = (furnitureId: string) => {
    applyGameResult(buyFurnitureItem(gameStateRef.current, furnitureId));
  };

  const handleSleepDay = useCallback(() => {
    const sleepRes = sleepAndAdvanceDay(gameStateRef.current);
    const marketRes = tickPhase4Markets(sleepRes.state, financeStateRef.current);
    // Deliver SASOM parcels whose arrivalDay has arrived
    const arrivedIds: string[] = [];
    const pendingOrders = (marketRes.game.pendingOrders ?? []).map((o) => {
      if (!o.delivered && marketRes.game.day >= o.arrivalDay) {
        arrivedIds.push(o.outfitId);
        return { ...o, delivered: true };
      }
      return o;
    });
    const ownedOutfits = Array.from(new Set([...(marketRes.game.ownedOutfits ?? ['casual_tee']), ...arrivedIds]));
    const finalGame: GameState = {
      ...marketRes.game,
      pendingOrders,
      ownedOutfits,
      stats: { ...marketRes.game.stats, thirst: 95 },
    };
    gameStateRef.current = finalGame;
    financeStateRef.current = marketRes.fin;
    setGameState(finalGame);
    setFinanceState(marketRes.fin);
    threeCtrlRef.current?.setTimeOfDay(finalGame.hour, finalGame.minute);
    threeCtrlRef.current?.setWeather(finalGame.weather);
    const parcelNote = arrivedIds.length > 0 ? ` · 📦 พัสดุ SASOM ส่งถึง ${arrivedIds.length} ชิ้นแล้ว!` : '';
    showToast(
      `${sleepRes.summaryTh}${marketRes.newsNoteTh ? ` · ${marketRes.newsNoteTh}` : ''}${parcelNote}`
    );
  }, [showToast]);

  // Phase 4 Casino / Trading / Gacha
  const handleCasinoAdjustCash = useCallback((deltaThb: number) => {
    const rounded = Math.round(deltaThb);
    if (rounded === 0) return;
    const prev = gameStateRef.current;
    if (rounded < 0 && prev.cashThb + rounded < 0) return;
    const nextCash = Math.max(0, prev.cashThb + rounded);
    const next: GameState = {
      ...prev,
      cashThb: nextCash,
      bank: { ...prev.bank, balanceThb: nextCash },
      ledger: {
        ...prev.ledger,
        peakNetWorthThb: Math.max(
          prev.ledger.peakNetWorthThb,
          nextCash + prev.bank.savingsThb + computePhase4PortfolioThb(financeStateRef.current)
        ),
      },
    };
    gameStateRef.current = next;
    setGameState(next);
  }, []);

  const handleCasinoRecordRound = useCallback((netProfitThb: number) => {
    const prevFin = financeStateRef.current;
    const nextFin: Phase4FinanceState = {
      ...prevFin,
      casinoStats: {
        roundsPlayed: prevFin.casinoStats.roundsPlayed + 1,
        netProfit: prevFin.casinoStats.netProfit + Math.round(netProfitThb),
      },
    };
    financeStateRef.current = nextFin;
    setFinanceState(nextFin);
    savePhase4State(nextFin);

    const prev = gameStateRef.current;
    const tiltDelta = netProfitThb < 0 ? 7 : -6;
    const stressDelta = netProfitThb < 0 ? 4 : -4;
    const next: GameState = {
      ...prev,
      stats: {
        ...prev.stats,
        tilt: Math.max(0, Math.min(100, prev.stats.tilt + tiltDelta)),
        stress: Math.max(0, Math.min(100, prev.stats.stress + stressDelta)),
      },
    };
    gameStateRef.current = next;
    setGameState(next);
  }, []);

  const handleBridgeUpdate = useCallback(
    (updater: (prevSim: LifeSimState) => LifeSimState) => {
      const res = applyBridgeUpdate(gameStateRef.current, financeStateRef.current, updater);
      if (res.rejected) {
        showToast('เงินสด ฿ ไม่เพียงพอสำหรับคำสั่งนี้');
        return;
      }
      gameStateRef.current = res.game;
      financeStateRef.current = res.fin;
      setGameState(res.game);
      setFinanceState(res.fin);
    },
    [showToast]
  );

  const handleTickMarketNow = useCallback(() => {
    const ticked = tickPhase4Markets(gameStateRef.current, financeStateRef.current);
    gameStateRef.current = ticked.game;
    financeStateRef.current = ticked.fin;
    setGameState(ticked.game);
    setFinanceState(ticked.fin);
    showToast(ticked.newsNoteTh ?? '📊 ปิดแท่งเทียนรอบใหม่ & อัปเดตราคาตลาดเรียบร้อย');
  }, [showToast]);

  const handleLiveQuoteTick = useCallback(() => {
    const ticked = tickPhase4LiveQuote(gameStateRef.current, financeStateRef.current);
    if (ticked.game !== gameStateRef.current) {
      gameStateRef.current = ticked.game;
      setGameState(ticked.game);
    }
    financeStateRef.current = ticked.fin;
    setFinanceState(ticked.fin);
    if (ticked.flashNoteTh) {
      showToast(ticked.flashNoteTh);
    }
  }, [showToast]);

  // Social
  const handleStartDating = (candidateId: string) => {
    applyGameResult(startDatingPartner(gameStateRef.current, candidateId));
  };

  const handleGoOnDate = (tier: 'street' | 'rooftop' | 'yacht') => {
    applyGameResult(goOnPartnerDate(gameStateRef.current, tier));
  };

  const handleProposeMarriage = (withPrenup: boolean) => {
    applyGameResult(proposeMarriage(gameStateRef.current, withPrenup));
  };

  const handleAdoptPet = (petId: string) => {
    applyGameResult(adoptPet(gameStateRef.current, petId));
  };

  const handleResolveSms = (smsId: string, action: 'accept' | 'decline') => {
    applyGameResult(resolveSmsMessage(gameStateRef.current, smsId, action));
  };

  const handleBuyOrEquipPhone = (phoneId: string) => {
    applyGameResult(buyOrEquipSmartphone(gameStateRef.current, phoneId));
  };

  // Home 3D Toggle
  const handleToggleHome = useCallback(() => {
    const ctrl = threeCtrlRef.current;
    if (!ctrl) return;
    if (poseRef.current.isIndoors) {
      ctrl.clearInputs();
      ctrl.exitHomeInterior();
      const nextPose = ctrl.getPose();
      poseRef.current = nextPose;
      setPose(nextPose);
      showToast('🌆 ออกมาสู่เมือง 3D เรียบร้อย');
    } else {
      vehInputRef.current = { steer: 0, throttle: 0, brake: false, nos: false };
      footInputRef.current = { moveX: 0, moveY: 0, sprint: false, jump: false };
      ctrl.clearInputs();
      ctrl.enterHomeInterior(activePropDef.tier, gameStateRef.current.furnitureOwned, pcVisualTier);
      const nextPose = ctrl.getPose();
      poseRef.current = nextPose;
      setPose(nextPose);
      setIsPhoneOpen(false);
      setCityVenue(null);
      showToast(`🏠 ยินดีต้อนรับกลับ "${activePropDef.nameTh}" (${activePropDef.roomsCount} ห้อง)`);
    }
  }, [activePropDef, pcVisualTier, showToast]);

  const handleEnterHomeFromPhone = () => {
    const ctrl = threeCtrlRef.current;
    if (!ctrl) return;
    vehInputRef.current = { steer: 0, throttle: 0, brake: false, nos: false };
    footInputRef.current = { moveX: 0, moveY: 0, sprint: false, jump: false };
    ctrl.clearInputs();
    ctrl.enterHomeInterior(activePropDef.tier, gameStateRef.current.furnitureOwned, pcVisualTier);
    const nextPose = ctrl.getPose();
    poseRef.current = nextPose;
    setPose(nextPose);
    setIsPhoneOpen(false);
    showToast(`🏠 เข้าสู่บ้าน 3D: ${activePropDef.nameTh}`);
  };

  const hasHelicopter =
    (gameState.luxuryAssets ?? []).some(
      (a) => a.assetId === 'jet_gulfstream_g650' || a.assetId === 'yacht_benetti_164'
    ) || activePropDef.tier === 'mansion';

  // Fast Travel (Taxi / Helicopter) & Landmark Teleport
  const handleBookTransit = useCallback(
    (targetZone: ZoneId, mode: 'taxi' | 'helicopter') => {
      const zoneDef = CITY_ZONES.find((z) => z.zoneId === targetZone);
      if (!zoneDef) return;
      if (mode === 'helicopter') {
        const hasHeliAccess =
          (gameStateRef.current.luxuryAssets ?? []).some(
            (a) => a.assetId === 'jet_gulfstream_g650' || a.assetId === 'yacht_benetti_164'
          ) || activePropDef.tier === 'mansion';
        if (!hasHeliAccess) {
          showToast('🚁 ต้องมีคฤหาสน์หรู หรือ Jet / Yacht ก่อนจึงจะเรียกเฮลิคอปเตอร์ส่วนตัวได้');
          return;
        }
        const nextGame = advanceGameMinute({ ...gameStateRef.current, zone: targetZone });
        gameStateRef.current = nextGame;
        setGameState(nextGame);
        threeCtrlRef.current?.clearInputs();
        threeCtrlRef.current?.exitHomeInterior();
        threeCtrlRef.current?.teleportTo(zoneDef.x, zoneDef.z);
        const nextPose = threeCtrlRef.current?.getPose();
        if (nextPose) {
          poseRef.current = nextPose;
          setPose(nextPose);
        } else {
          setPose((p) => ({ ...p, isIndoors: false }));
        }
        showToast(`🚁 บินเฮลิคอปเตอร์ส่วนตัวลงจอดที่ ${zoneDef.nameTh} แล้ว`);
        return;
      }

      const res = fastTravelToZone(gameStateRef.current, targetZone);
      if (res.success) {
        gameStateRef.current = res.state;
        setGameState(res.state);
        threeCtrlRef.current?.clearInputs();
        threeCtrlRef.current?.exitHomeInterior();
        threeCtrlRef.current?.teleportTo(zoneDef.x, zoneDef.z);
        const nextPose = threeCtrlRef.current?.getPose();
        if (nextPose) {
          poseRef.current = nextPose;
          setPose(nextPose);
        } else {
          setPose((p) => ({ ...p, isIndoors: false }));
        }
        showToast(`🚕 นั่งแท็กซี่ VIP / BTS ถึง ${zoneDef.btsStationTh} แล้ว`);
      } else {
        showToast(res.message);
      }
    },
    [activePropDef.tier, showToast]
  );

  const openActionDestination = useCallback(
    (action: CityLandmarkAction) => {
      if (action === 'casino') {
        setPhase4Tab('casino');
      } else if (action === 'trading') {
        setPhase4Tab('trading');
      } else if (action === 'love') {
        setPhoneTab('social');
        setIsPhoneOpen(true);
      } else if (action === 'home') {
        if (!poseRef.current.isIndoors) {
          handleToggleHome();
        }
      } else if (action === 'helipad') {
        showToast('🚁 ลานจอดเฮลิคอปเตอร์ Sky Helipad: เลือกปลายทางในแผนที่ GPS มุมขวาบนเพื่อบินตรงได้เลย');
      } else if (
        action === 'tuning' ||
        action === 'gas_station' ||
        action === 'hospital' ||
        action === 'university' ||
        action === 'vehicles' ||
        action === 'food'
      ) {
        setCityVenue(action);
      }
    },
    [handleToggleHome, showToast]
  );

  const handleTeleportToLandmark = (x: number, z: number, labelTh: string, action: CityLandmarkAction) => {
    setIsPhoneOpen(false);
    threeCtrlRef.current?.clearInputs();
    threeCtrlRef.current?.exitHomeInterior();
    threeCtrlRef.current?.teleportTo(x, z);
    const nextPose = threeCtrlRef.current?.getPose();
    if (nextPose) {
      poseRef.current = nextPose;
      setPose(nextPose);
    } else {
      setPose((p) => ({ ...p, isIndoors: false }));
    }
    openActionDestination(action);
    showToast(`📍 เดินทางถึงหน้าร้าน ${labelTh} แล้ว`);
  };

  const handleToggleVehicle = useCallback(() => {
    const ctrl = threeCtrlRef.current;
    if (!ctrl || poseRef.current.isIndoors) return;
    if (poseRef.current.inVehicle) {
      ctrl.exitVehicle();
      vehInputRef.current = { steer: 0, throttle: 0, brake: false, nos: false };
      pushVehInputs();
      const nextPose = ctrl.getPose();
      poseRef.current = nextPose;
      setPose(nextPose);
      showToast('🚶 ลงจากรถ (โหมดเดินอิสระ + ต่อยมือเปล่าได้)');
    } else {
      const res = ctrl.enterOrSummonVehicle();
      footInputRef.current = { moveX: 0, moveY: 0, sprint: false, jump: false };
      pushFootInputs();
      const nextPose = ctrl.getPose();
      poseRef.current = nextPose;
      setPose(nextPose);
      showToast(res.summoned ? '📲 เรียกรถ Valet มาจอดพร้อมขับแล้ว!' : '🏎️ ขึ้นรถเรียบร้อย');
    }
  }, [pushFootInputs, pushVehInputs, showToast]);

  const handleInteract = useCallback(() => {
    const currentPose = poseRef.current;
    if (currentPose.isIndoors && currentPose.nearbyInteriorAction) {
      if (currentPose.nearbyInteriorAction === 'bed') {
        handleSleepDay();
      } else if (currentPose.nearbyInteriorAction === 'fridge') {
        setCityVenue('food');
      } else if (currentPose.nearbyInteriorAction === 'closet') {
        setPhoneTab('sasom');
        setIsPhoneOpen(true);
      } else if (currentPose.nearbyInteriorAction === 'pc') {
        setPhoneTab('pc_studio');
        setIsPhoneOpen(true);
      } else if (currentPose.nearbyInteriorAction === 'door') {
        handleToggleHome();
      }
      return;
    }
    if (!currentPose.isIndoors && currentPose.nearbyLandmarkAction) {
      openActionDestination(currentPose.nearbyLandmarkAction);
      return;
    }
    const zone = gameStateRef.current.zone;
    if (zone === 'nightlife') {
      setPhase4Tab('casino');
      return;
    }
    if (zone === 'cbd') {
      setPhase4Tab('trading');
      return;
    }
    if (zone === 'mall') {
      setPhase4Tab('gacha');
      return;
    }
    const zoneInfo = CITY_ZONES.find((z) => z.zoneId === zone);
    showToast(`⚡ ย่าน ${zoneInfo?.nameTh ?? 'เมือง'}: ขับไปจอดหน้าร้าน 3D (อู่/ปั๊ม/รพ./มหาลัย) หรือกดเปิดมือถือได้เลย`);
  }, [handleSleepDay, handleToggleHome, openActionDestination, showToast]);

  // Manual Endless Sandbox Ending
  const handleRetireManually = () => {
    const retiredState = retireAndEndLifeManually(gameStateRef.current);
    gameStateRef.current = retiredState;
    setGameState(retiredState);
    const portfolioThb = computePhase4PortfolioThb(financeStateRef.current);
    const ending = evaluateRetirementEnding(retiredState, portfolioThb);
    setIsPhoneOpen(false);
    setPhase4Tab(null);
    setCityVenue(null);
    setActiveEndingModal(ending);
  };

  // Start New Life with any of the 9 Thai Origins
  const handleResetOrigin = (origin: LifeOrigin) => {
    const def = resolveThaiOrigin(origin);
    const fresh = createInitialGameState(origin);
    const freshFin = createInitialPhase4State(origin, fresh.day);
    saveGameState(fresh);
    savePhase4State(freshFin);
    gameStateRef.current = fresh;
    financeStateRef.current = freshFin;
    setGameState(fresh);
    setFinanceState(freshFin);
    setActiveEndingModal(null);
    setPhase4Tab(null);
    setCityVenue(null);
    setIsPhoneOpen(false);
    setActiveGig(null);
    setActiveLiveActivity(null);
    driftTrackerRef.current = { active: false, startMs: 0, peakKmH: 0 };
    policeAlertLockRef.current = false;
    fuelWarnLockRef.current = false;

    vehInputRef.current = { steer: 0, throttle: 0, brake: false, nos: false };
    footInputRef.current = { moveX: 0, moveY: 0, sprint: false, jump: false };
    threeCtrlRef.current?.clearInputs();
    threeCtrlRef.current?.setWantedLevel(0);
    threeCtrlRef.current?.exitHomeInterior();
    threeCtrlRef.current?.teleportTo(0, 12);
    threeCtrlRef.current?.setTimeOfDay(fresh.hour, fresh.minute);
    threeCtrlRef.current?.setWeather(fresh.weather);
    threeCtrlRef.current?.setOutfitAppearance(fresh.outfit, fresh.stats.heightCm ?? 175);
    syncVehicleTo3D(fresh);
    const nextPose = threeCtrlRef.current?.getPose();
    if (nextPose) {
      poseRef.current = nextPose;
      setPose(nextPose);
    }
    showToast(`✨ เริ่มต้นชีวิตใหม่: ${def.titleTh} (เงินสด ฿${fresh.cashThb.toLocaleString('th-TH')})`);
  };

  const activeOwnedVeh =
    gameState.vehicles.find((v) => v.instanceId === gameState.activeVehicleInstanceId) ?? gameState.vehicles[0];
  const activeVehDef = VEHICLE_CATALOG.find((v) => v.modelId === activeOwnedVeh?.modelId);
  const anyOverlayOpen =
    isPhoneOpen ||
    Boolean(phase4Tab) ||
    Boolean(cityVenue) ||
    Boolean(activeLiveActivity) ||
    Boolean(activeEndingModal);

  useEffect(() => {
    if (!anyOverlayOpen) return;
    vehInputRef.current = { steer: 0, throttle: 0, brake: false, nos: false };
    footInputRef.current = { moveX: 0, moveY: 0, sprint: false, jump: false };
    threeCtrlRef.current?.clearInputs();
  }, [anyOverlayOpen]);

  return (
    <div className="absolute inset-0 w-full h-full bg-[#090d16] overflow-hidden select-none touch-none">
      {/* 3D WebGL Canvas (900m Bangkok×Miami + Elevated Flyover + Touge + Walkable 3D Home) */}
      <MainCanvas
        initialHour={gameState.hour}
        initialMinute={gameState.minute}
        initialWeather={gameState.weather}
        initialVehicleColor={activeOwnedVeh?.colorHex ?? '#2563eb'}
        initialVehicleStyle={activeVehDef?.bodyStyle ?? 'coupe'}
        initialVehicleTopSpeed={activeOwnedVeh?.topSpeed ?? 48}
        initialVehicleTuning={activeOwnedVeh ? buildVehicleTuningPayload(activeOwnedVeh) : undefined}
        initialVehicleHealth={activeOwnedVeh?.health ?? 100}
        initialOutfit={gameState.outfit}
        initialHeightCm={gameState.stats.heightCm ?? 175}
        initialWantedLevel={gameState.wantedLevel}
        onPoseUpdate={handlePoseUpdate}
        onToggleVehicleRequest={(inVeh) => {
          setPose((p) => ({ ...p, inVehicle: inVeh }));
          showToast(inVeh ? '🏎️ ขึ้นรถเรียบร้อย' : '🚶 ลงจากรถ (โหมดเดินอิสระ 360°)');
        }}
        onToggleEngineRequest={handleToggleEngine}
        onInteractRequest={handleInteract}
        onPhoneRequest={() => {
          setPhoneTab('home');
          setIsPhoneOpen((prev) => !prev);
        }}
        onTrafficCollision={handleTrafficCollision}
        onPoliceRam={handlePoliceRam}
        onPoliceNear={handlePoliceNear}
        onPunchNpc={handlePunchNpc}
        onControllerReady={(ctrl) => {
          threeCtrlRef.current = ctrl;
        }}
      />

      {/* Top-Left HUD */}
      <HUD
        state={gameState}
        speedKmH={pose.speedKmH}
        isDrifting={pose.isDrifting}
        inVehicle={pose.inVehicle}
        isIndoors={pose.isIndoors}
        activeGig={activeGig}
        gigDistanceM={
          activeGig ? Math.round(Math.hypot(activeGig.targetX - pose.x, activeGig.targetZ - pose.z)) : 0
        }
        onClearWanted={handleClearWanted}
        onCancelGig={handleCancelStreetGig}
      />

      {/* Top-Right Vector GPS, Home 3D Toggle, Street Gig & BTS Fast Travel */}
      <VectorGPS
        zone={gameState.zone}
        playerX={pose.x}
        playerZ={pose.z}
        carX={pose.carX}
        carZ={pose.carZ}
        inVehicle={pose.inVehicle}
        isIndoors={pose.isIndoors}
        headingRad={pose.heading}
        activeGig={activeGig}
        hasHelicopter={hasHelicopter}
        onBookTransit={handleBookTransit}
        onToggleHome={handleToggleHome}
        onStartStreetGig={handleStartStreetGig}
        onCancelStreetGig={handleCancelStreetGig}
      />

      {/* Emergency Tow & Repair Action when Vehicle Wrecked (0 HP) */}
      {pose.inVehicle && !pose.isIndoors && !anyOverlayOpen && activeOwnedVeh && activeOwnedVeh.health <= 0 && (
        <button
          type="button"
          data-testid="emergency-tow-btn"
          onClick={() => handleGarageAction({ kind: 'emergency_tow' })}
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed bottom-[260px] sm:bottom-[235px] left-1/2 -translate-x-1/2 z-30 px-4 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-500 border border-amber-300 text-white font-extrabold text-xs shadow-2xl flex items-center gap-2 cursor-pointer active:scale-95"
        >
          <span>🚨 รถชนพังเครื่องดับ! เรียกรถยกซ่อมฉุกเฉิน ฿4,500</span>
        </button>
      )}

      {/* Contextual 3D Storefront Interaction Prompt */}
      {!pose.isIndoors && pose.nearbyLandmarkPromptTh && !anyOverlayOpen && (
        <button
          type="button"
          data-testid="landmark-prompt-btn"
          onClick={handleInteract}
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed bottom-[210px] sm:bottom-[190px] left-1/2 -translate-x-1/2 z-30 px-4 py-2.5 rounded-2xl bg-[#090d16]/95 border border-amber-400/70 text-amber-200 font-extrabold text-xs shadow-2xl flex items-center gap-2 cursor-pointer active:scale-95"
        >
          <span>{pose.nearbyLandmarkPromptTh}</span>
          <span className="px-1.5 py-0.5 rounded bg-amber-400 text-[#090d16] text-[10px] font-black">
            E / กดเข้า
          </span>
        </button>
      )}

      {/* Analog/Digital RPM Tachometer + Gear (R/N/1-6) + START/STOP + AUTO/MT */}
      {pose.inVehicle && !pose.isIndoors && !anyOverlayOpen && (
        <div
          className="fixed bottom-[152px] sm:bottom-5 left-1/2 -translate-x-1/2 z-30 pointer-events-auto scale-[0.88] sm:scale-100 origin-bottom"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          <DrivingTachometer
            rpm={pose.rpm}
            redlineRpm={pose.redlineRpm}
            gear={pose.gear}
            speedKmH={pose.speedKmH}
            engineOn={pose.engineOn}
            transmissionMode={pose.transmissionMode}
            isRevving={pose.isRevving}
            fuel={activeOwnedVeh?.fuel ?? 100}
            health={activeOwnedVeh?.health ?? 100}
            roadGrip={pose.roadGrip}
            nosCharge={pose.nosCharge}
            nosActive={pose.nosActive}
            boostPsi={pose.boostPsi}
            engineSwap={activeOwnedVeh?.upgrades.engineSwap ?? 'stock'}
            isElectric={
              activeOwnedVeh
                ? activeOwnedVeh.upgrades.engineSwap === 'ev_tri_motor' ||
                  isFactoryEvModel(activeOwnedVeh.modelId)
                : false
            }
            onToggleEngine={handleToggleEngine}
            onToggleTransmission={handleToggleTransmission}
            onShiftGear={handleShiftGear}
          />
        </div>
      )}

      {/* Separated Mobile Multi-Touch Virtual Controls (with Reverse fix + Melee Punch) */}
      {!anyOverlayOpen && (
        <MobileTouchControls
          inVehicle={pose.inVehicle}
          nearVehicle={pose.nearVehicle}
          isIndoors={pose.isIndoors}
          nearbyInteriorLabelTh={pose.nearbyInteriorLabelTh}
          onOnFootMoveChange={(mx, my) => {
            footInputRef.current.moveX = mx;
            footInputRef.current.moveY = my;
            pushFootInputs();
          }}
          onSprintChange={(sprint) => {
            footInputRef.current.sprint = sprint;
            pushFootInputs();
          }}
          onJumpChange={(jump) => {
            footInputRef.current.jump = jump;
            pushFootInputs();
          }}
          onPunch={handlePunchAction}
          onSteerChange={(steer) => {
            vehInputRef.current.steer = steer;
            pushVehInputs();
          }}
          onThrottleChange={(throttle) => {
            vehInputRef.current.throttle = throttle;
            pushVehInputs();
          }}
          onBrakeChange={(brake) => {
            vehInputRef.current.brake = brake;
            pushVehInputs();
          }}
          onNosChange={(nos) => {
            vehInputRef.current.nos = nos;
            pushVehInputs();
          }}
          onToggleVehicle={handleToggleVehicle}
          onToggleHome={handleToggleHome}
          onInteract={handleInteract}
          onPhoneToggle={() => {
            setPhoneTab('home');
            setIsPhoneOpen(true);
          }}
        />
      )}

      {/* Standalone Smartphone OS (1 App at a Time) */}
      {isPhoneOpen && (
        <SmartphoneOS
          state={gameState}
          extraPortfolioThb={phase4PortfolioThb}
          initialTab={phoneTab}
          onClose={() => setIsPhoneOpen(false)}
          onOpenPhase4={(tab) => {
            setIsPhoneOpen(false);
            setPhase4Tab(tab);
          }}
          onBankTransfer={handleBankTransfer}
          onOrderSasomOutfit={handleOrderSasomOutfit}
          onEquipOwnedOutfit={handleEquipOwnedOutfit}
          onBuyWatch={handleBuyWatch}
          onApplyCareer={handleApplyCareer}
          onWorkShift={handleWorkShift}
          onBatchWork={handleBatchWork}
          onBuyLuxuryAsset={handleBuyLuxuryAsset}
          onBuyBusiness={handleBuyBusiness}
          onRentOrBuyProperty={handleRentOrBuyProperty}
          onBuyFurniture={handleBuyFurniture}
          onEnterHome={handleEnterHomeFromPhone}
          onSleepDay={handleSleepDay}
          onStartDating={handleStartDating}
          onGoOnDate={handleGoOnDate}
          onProposeMarriage={handleProposeMarriage}
          onAdoptPet={handleAdoptPet}
          onResolveSms={handleResolveSms}
          onBuyOrEquipPhone={handleBuyOrEquipPhone}
          onTeleportToLandmark={handleTeleportToLandmark}
          onUpgradePcPart={handleUpgradePcPart}
          onLaunchLiveActivity={(kind) => {
            setIsPhoneOpen(false);
            setActiveLiveActivity(kind);
          }}
          onStudyLibrary={handleStudyLibrary}
          onOpenCustomShop={handleOpenCustomShop}
          onUpgradeCustomShop={handleUpgradeCustomShop}
          onSetShopPriceTier={handleSetShopPriceTier}
          onCloseCustomShop={handleCloseCustomShop}
          onRetireManually={handleRetireManually}
          onResetOrigin={handleResetOrigin}
        />
      )}

      {/* Interactive Live Stream / Vlog / Workplace Studio Modal */}
      {activeLiveActivity && (
        <LiveActivityModal
          kind={activeLiveActivity}
          pcPowerScore={pcPowerScore}
          followers={pcRigState.followers}
          onComplete={handleCompleteLiveActivity}
          onClose={() => setActiveLiveActivity(null)}
        />
      )}

      {/* Physical 3D City Storefronts Modal (Garage Full-Spec, Gas Station, Hospital, University, Showroom, Street Food) */}
      {cityVenue && (
        <CityVenueModal
          venue={cityVenue}
          state={gameState}
          onClose={() => setCityVenue(null)}
          onGarageAction={handleGarageAction}
          onRepaintVehicle={handleRepaintVehicle}
          onRefuelVehicle={handleRefuelVehicle}
          onEatFood={handleEatFood}
          onHospitalService={handleHospitalService}
          onEnrollDegree={handleEnrollDegree}
          onAttendClass={handleAttendClass}
          onTakeExam={handleTakeExam}
          onStudyLibrary={handleStudyLibrary}
          onBuyOrSelectVehicle={handleBuyOrSelectVehicle}
        />
      )}

      {/* Phase 4 Full-Screen Hub: 24 Casino Games, 1,000x Leverage Trading, Polymarket, CS2/TCG Gacha */}
      {phase4Tab && (
        <Phase4HubModal
          activeTab={phase4Tab}
          gameState={gameState}
          financeState={financeState}
          onSelectTab={setPhase4Tab}
          onClose={() => setPhase4Tab(null)}
          onCasinoAdjustCash={handleCasinoAdjustCash}
          onCasinoRecordRound={handleCasinoRecordRound}
          onOpenBankLoan={() => {
            setPhase4Tab(null);
            setPhoneTab('bank');
            setIsPhoneOpen(true);
          }}
          onBridgeUpdate={handleBridgeUpdate}
          onTickMarketNow={handleTickMarketNow}
          onLiveQuoteTick={handleLiveQuoteTick}
        />
      )}

      {/* Endless Sandbox Manual Ending / Bankrupt Modal */}
      {activeEndingModal && (
        <div
          data-testid="ending-modal"
          className="fixed inset-0 z-[70] bg-black/85 flex items-center justify-center p-4 select-none"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="w-full max-w-md rounded-3xl bg-[#0b101d] border border-amber-400/40 p-6 shadow-2xl space-y-4 text-center">
            <div className="text-xs font-extrabold tracking-widest uppercase text-amber-400">
              {activeEndingModal.badgeTh} · {activeEndingModal.categoryTh}
            </div>
            <h2 className={`text-2xl font-extrabold ${activeEndingModal.colorClass}`}>
              {activeEndingModal.titleTh}
            </h2>
            <p className="text-xs text-white/80 leading-relaxed">{activeEndingModal.descTh}</p>

            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-2 text-xs text-left font-mono-num">
              <div className="flex justify-between">
                <span className="text-white/60">ระยะเวลาชีวิต</span>
                <span className="text-white font-bold">
                  {gameState.day} วัน (อายุ {gameState.stats.ageYears.toFixed(1)} ปี)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/60">สินทรัพย์สุทธิ (Net Worth)</span>
                <span className="text-emerald-400 font-bold">
                  ฿{computeNetWorthThb(gameState, phase4PortfolioThb).toLocaleString('th-TH')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/60">รถ · ของหรูประมูล · ธุรกิจ</span>
                <span className="text-cyan-300 font-bold">
                  {gameState.vehicles.length} คัน · {(gameState.luxuryAssets ?? []).length} ชิ้น · {(gameState.businessesOwned ?? []).length} แห่ง
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              {!gameState.bankrupt && (
                <button
                  type="button"
                  data-testid="ending-btn-continue"
                  onClick={() => setActiveEndingModal(null)}
                  className="flex-1 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs active:scale-95 cursor-pointer"
                >
                  เล่นชีวิตนี้ต่อ
                </button>
              )}
              <button
                type="button"
                data-testid="ending-btn-new-life"
                onClick={() => {
                  setActiveEndingModal(null);
                  setPhoneTab('life');
                  setIsPhoneOpen(true);
                }}
                className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-500 text-[#090d16] font-extrabold text-xs active:scale-95 cursor-pointer"
              >
                เลือก 9 ภูมิหลังเริ่มชีวิตใหม่
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clean Toast Banner */}
      {toast && (
        <div
          data-testid="toast-banner"
          className={`fixed left-1/2 -translate-x-1/2 z-[60] bg-[#090d16]/95 border border-cyan-400/45 text-white px-4 py-2 rounded-2xl shadow-2xl text-xs font-medium text-center max-w-[90vw] pointer-events-none ${
            anyOverlayOpen ? 'bottom-6' : 'top-[225px] sm:top-6'
          }`}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
