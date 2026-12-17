import { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import {
  advanceGameMinute,
  buyAndEatFood,
  createInitialGameState,
  fastTravelToZone,
  loadGameState,
  saveGameState,
  setCityWeather,
  STORAGE_KEY,
  transact,
} from './state/gameState';
import { AiAppProject, GameState, LifeOrigin, PlacedFurnitureItem, WeatherType, ZoneId } from './types/game';
import { MainCanvas } from './components/MainCanvas';
import { HUD } from './components/HUD';
import { VectorGPS } from './components/VectorGPS';
import { DrivingTachometer } from './components/DrivingTachometer';
import { MobileTouchControls } from './components/MobileTouchControls';
import type { PhoneAppTab } from './components/SmartphoneOS';
import type { CityVenueKind } from './components/CityVenueModal';
import type { Phase4Tab } from './components/Phase4HubModal';
import { BuildCatalogItem, InteriorBuildModal } from './components/InteriorBuildModal';
import type { CareerMiniGameMode } from './components/ActiveCareerModal';
import { StartAppearanceChoice, StartScreenModal } from './components/StartScreenModal';

const SmartphoneOS = lazy(() =>
  import('./components/SmartphoneOS').then((m) => ({ default: m.SmartphoneOS }))
);
const CityVenueModal = lazy(() =>
  import('./components/CityVenueModal').then((m) => ({ default: m.CityVenueModal }))
);
const LiveActivityModal = lazy(() =>
  import('./components/LiveActivityModal').then((m) => ({ default: m.LiveActivityModal }))
);
const Phase4HubModal = lazy(() =>
  import('./components/Phase4HubModal').then((m) => ({ default: m.Phase4HubModal }))
);
const PcDesktopOsApp = lazy(() =>
  import('./components/apps/PcDesktopOsApp').then((m) => ({ default: m.PcDesktopOsApp }))
);
const ActiveCareerModal = lazy(() =>
  import('./components/ActiveCareerModal').then((m) => ({ default: m.ActiveCareerModal }))
);
const PrisonCourtModal = lazy(() =>
  import('./components/PrisonCourtModal').then((m) => ({ default: m.PrisonCourtModal }))
);
import { ThreeSceneController, PlayerPose } from './engine/threeScene';
import { DEFAULT_DYNO_TUNE } from './engine/vehiclePhysics';
import { worldAudio } from './engine/worldAudio';
import {
  detectRecommendedGraphicsSettings,
  GraphicsSettings,
  saveGraphicsSettings,
} from './engine/rtxPipeline';
import { CityLandmarkAction } from './engine/cityCollisions';
import type { PunchHitResult } from './engine/cityEntities';
import {
  clampAndValidateFurnitureMove,
  findSafeFurniturePlacement,
} from './engine/interiorPlacement';
import { CITY_ZONES, WEATHER_LABELS, detectZoneFromPosition } from './data/worldZones';
import { isFactoryEvModel, resolveVehicleBodyStyle, VEHICLE_CATALOG, VehicleDef } from './data/vehicles';
import {
  computePcPowerScore,
  computePcVisualTier,
  DEFAULT_PC_RIG,
  PcPartKey,
} from './data/pcAndShops';
import { REAL_ESTATE_CATALOG } from './data/realEstate';
import { resolveThaiOrigin } from './data/origins';
import { ENDINGS_CATALOG, EndingDef } from './data/endings';
import { addHeat, coolDownHeat, payPoliceFineOrBribe, setWantedAndHeat } from './systems/crimeSystem';
import { computePlayerMoodlets } from './systems/moodletsEngine';
import {
  computePositionPnlThb,
  mortgageOwnedProperty,
  mortgageOwnedVehicle,
  redeemMortgagedAsset,
  sellOwnedProperty,
  sellOwnedVehicle,
  transferWebWallet,
} from './sim/exchangeCatalog';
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
  playWithPet,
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
import {
  ActiveCareerKind,
  advanceDebtEscalation,
  arrestPlayer,
  buyLandParcel,
  buyRentalBuilding,
  createAiAppProject,
  createInitialCriminalRecord,
  developOrTrainProject,
  expungeCriminalRecord,
  investPrivateCompany,
  launderDirtyCash,
  payBailOrBribe,
  repairRentalBuilding,
  resolveCareerMiniGame,
  sellLandParcel,
  stepPrisonDay,
  stepSimsNeeds,
  tickInvestmentEmpireDay,
} from './systems/deepLifeSystems';

const EMPTY_PLACED_FURNITURE: PlacedFurnitureItem[] = [];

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
    nosCharge: 100,
    nosActive: false,
    boostPsi: 0,
    coolantTempC: 88,
    isOverheating: false,
    tireTempC: 42,
    tireWearPct: 100,
    wheelSlipRatio: 0,
    drivetrain: 'rwd',
    cameraMode: 'chase',
    headlightsOn: true,
    signalMode: 'off',
    isBurnout: false,
    evBoostActive: false,
    evPowerKw: 0,
    fuelBurnDelta: 0,
    fps: 60,
    isDrifting: false,
    inVehicle: true,
    nearVehicle: true,
    isIndoors: false,
    nearbyInteriorAction: null,
    nearbyInteriorLabelTh: null,
    nearbyLandmarkId: null,
    nearbyLandmarkAction: null,
    nearbyLandmarkPromptTh: null,
    surfaceType: 'asphalt',
    surfaceLabelTh: 'ถนนลาดยาง',
    alignmentPull: 0,
    hydrolocked: false,
    nearTrafficCar: null,
  });
  const [hasSavedOnBoot, setHasSavedOnBoot] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && Boolean(window.localStorage.getItem(STORAGE_KEY));
    } catch {
      return false;
    }
  });
  const [isStartMenuOpen, setIsStartMenuOpen] = useState<boolean>(() => !hasSavedOnBoot);
  const [isPhoneOpen, setIsPhoneOpen] = useState<boolean>(false);
  const [isPcDesktopOpen, setIsPcDesktopOpen] = useState<boolean>(false);
  const [isBuildModeOpen, setIsBuildModeOpen] = useState<boolean>(false);
  const [selectedPlacedId, setSelectedPlacedId] = useState<string | null>(null);
  const [activeCareerMode, setActiveCareerMode] = useState<CareerMiniGameMode | null>(null);
  const [isCourtModalOpen, setIsCourtModalOpen] = useState<boolean>(false);
  const [audioMuted, setAudioMuted] = useState<boolean>(() => worldAudio.isMuted());
  const [phoneTab, setPhoneTab] = useState<PhoneAppTab>('home');
  const [phase4Tab, setPhase4Tab] = useState<Phase4Tab | null>(null);
  const [cityVenue, setCityVenue] = useState<CityVenueKind | null>(null);
  const [activeLiveActivity, setActiveLiveActivity] = useState<LiveActivityKind | null>(null);
  const [financeState, setFinanceState] = useState<Phase4FinanceState>(() => loadPhase4State('middle', 1));
  const [activeEndingModal, setActiveEndingModal] = useState<EndingDef | null>(null);
  const [activeGig, setActiveGig] = useState<StreetGigState | null>(null);
  const [graphicsSettings, setGraphicsSettings] = useState<GraphicsSettings>(() =>
    detectRecommendedGraphicsSettings()
  );
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768 || window.matchMedia('(pointer: coarse)').matches;
  });
  const [toast, setToast] = useState<string | null>(null);

  const threeCtrlRef = useRef<ThreeSceneController | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const footInputRef = useRef({ moveX: 0, moveY: 0, sprint: false, jump: false });
  const vehInputRef = useRef({ steer: 0, throttle: 0, brake: false, nos: false });
  const policeAlertLockRef = useRef(false);
  const fuelWarnLockRef = useRef(false);
  const needsWarnLockRef = useRef(false);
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
  const ownedCurrentProp = gameState.realEstates.find((p) => p.propertyId === gameState.currentPropertyId);
  const catalogMatch =
    REAL_ESTATE_CATALOG.find((p) => p.propertyId === gameState.currentPropertyId) ??
    REAL_ESTATE_CATALOG.find((p) => ownedCurrentProp && p.tier === ownedCurrentProp.tier);
  const activePropDef = ownedCurrentProp
    ? {
        ...(catalogMatch ?? REAL_ESTATE_CATALOG[0]),
        propertyId: ownedCurrentProp.propertyId,
        nameTh: ownedCurrentProp.nameTh,
        tier: ownedCurrentProp.tier,
      }
    : catalogMatch ?? REAL_ESTATE_CATALOG[0];

  const getLandmarkSpawnYaw = (action: CityLandmarkAction, x: number): number => {
    if (action === 'stadium' || action === 'racetrack') return 0;
    if (action === 'airport') return Math.PI;
    if (x < -245) return -Math.PI / 2;
    return Math.PI;
  };

  const pcRigState = { ...DEFAULT_PC_RIG, ...(gameState.pcRig ?? {}) };
  const pcVisualTier = computePcVisualTier(pcRigState);
  const pcPowerScore = computePcPowerScore(pcRigState);

  const buildVehicleTuningPayload = useCallback((veh: GameState['vehicles'][number]) => ({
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
    wheelOffsetMm: veh.upgrades.wheelOffsetMm,
    wheelSizeScale: veh.upgrades.wheelSizeScale,
    caliperHex: veh.upgrades.caliperHex,
    headlightHex: veh.upgrades.headlightHex,
    windowTint: veh.upgrades.windowTint,
    underglowHex: veh.upgrades.underglowHex,
    wrapStyle: veh.upgrades.wrapStyle,
    rims: veh.upgrades.rims,
    engineSwap: veh.upgrades.engineSwap,
    ecuStage: veh.upgrades.ecu,
    coolingStage: veh.upgrades.cooling,
    clutchStage: veh.upgrades.clutch,
    drivetrain: veh.upgrades.drivetrain,
    brakesStage: veh.upgrades.brakes,
    weightStage: veh.upgrades.weight,
    diffType: veh.upgrades.diffType,
    tireCompound: veh.upgrades.tireCompound,
    isEv: veh.upgrades.engineSwap === 'ev_tri_motor' || isFactoryEvModel(veh.modelId),
    hasNosKit: Boolean(veh.upgrades.nos),
    radiatorHealth: veh.radiatorHealth ?? 100,
    dynoTune: veh.upgrades.dynoTune,
  }), []);

  const syncVehicleTo3D = useCallback((state: GameState) => {
    const activeVeh =
      state.vehicles.find((v) => v.instanceId === state.activeVehicleInstanceId) ?? state.vehicles[0];
    if (!activeVeh) return;
    threeCtrlRef.current?.setVehicleAppearance(
      activeVeh.colorHex,
      resolveVehicleBodyStyle(activeVeh.modelId, activeVeh.nameTh),
      activeVeh.topSpeed,
      buildVehicleTuningPayload(activeVeh)
    );
    threeCtrlRef.current?.setVehicleHealth(activeVeh.health);
    threeCtrlRef.current?.setVehicleFuel(activeVeh.fuel);
    threeCtrlRef.current?.setTireWearPct(activeVeh.tireWear ?? 100);
    threeCtrlRef.current?.setNosCharge(activeVeh.nosCharge ?? 100);
  }, [buildVehicleTuningPayload]);

  useEffect(() => {
    document.body.dataset.state = 'playing';
    const handleViewportMode = () => {
      const isNarrowOrTouch =
        window.innerWidth < 768 || window.matchMedia('(pointer: coarse)').matches;
      setShowTouchControls(isNarrowOrTouch);
    };
    window.addEventListener('resize', handleViewportMode);
    return () => window.removeEventListener('resize', handleViewportMode);
  }, []);

  // Only show Ending Modal when Bankrupt or when Player explicitly clicks "จบชีวิตนี้" (NO forced win screen!)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveGameState(gameState);
    }, 800);
    return () => clearTimeout(timer);
  }, [gameState]);

  useEffect(() => {
    const flushSave = () => {
      saveGameState(gameStateRef.current);
    };
    const onVisChange = () => {
      if (document.visibilityState === 'hidden') flushSave();
    };
    window.addEventListener('beforeunload', flushSave);
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      flushSave();
      window.removeEventListener('beforeunload', flushSave);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, []);

  useEffect(() => {
    if (gameState.bankrupt && !activeEndingModal) {
      const found = ENDINGS_CATALOG.find((e) => e.endingId === 'bankrupt') ?? ENDINGS_CATALOG[0];
      if (found) setActiveEndingModal(found);
    }
  }, [gameState.bankrupt, activeEndingModal]);

  useEffect(() => {
    threeCtrlRef.current?.setTimeOfDay(gameState.hour, gameState.minute);
  }, [gameState.hour, gameState.minute]);

  useEffect(() => {
    threeCtrlRef.current?.setWeather(gameState.weather);
  }, [gameState.weather]);

  useEffect(() => {
    threeCtrlRef.current?.setWantedLevel(gameState.wantedLevel);
  }, [gameState.wantedLevel]);

  const currentPlacedFurniture: PlacedFurnitureItem[] =
    gameState.placedFurniture?.[gameState.currentPropertyId] ?? EMPTY_PLACED_FURNITURE;

  useEffect(() => {
    threeCtrlRef.current?.updateHomeInterior(
      activePropDef.tier,
      gameState.furnitureOwned,
      pcVisualTier,
      currentPlacedFurniture,
      selectedPlacedId
    );
  }, [activePropDef.tier, gameState.furnitureOwned, pcVisualTier, currentPlacedFurniture, selectedPlacedId]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  // Game clock tick (1 real sec = 1 game min) + heat cooldown + realistic fuel burn while driving
  useEffect(() => {
    if (isStartMenuOpen) return;
    const timer = window.setInterval(() => {
      const currentPose = poseRef.current;
      setGameState((prev) => {
        let next = advanceGameMinute(prev);
        if (next.minute % 5 === 0) {
          next = coolDownHeat(next, 2);
        }
        if (next.minute % 15 === 0) {
          const stepped = stepSimsNeeds(next.stats, 0.25);
          const nextThirst = Math.max(0, (stepped.thirst ?? 85) - 0.5);
          const nextEnergy = Math.max(0, stepped.energy - 0.25);
          let nextHealth = stepped.health;
          if (stepped.hunger <= 5 || nextThirst <= 5) {
            nextHealth = Math.max(10, stepped.health - 2);
            if (!needsWarnLockRef.current) {
              needsWarnLockRef.current = true;
              showToast('⚠️ หิวจัด/ขาดน้ำ! สุขภาพกำลังลดลง แวะกินข้าวหรือดื่มน้ำด่วน');
              window.setTimeout(() => {
                needsWarnLockRef.current = false;
              }, 8000);
            }
          }
          next = {
            ...next,
            stats: {
              ...stepped,
              thirst: nextThirst,
              energy: nextEnergy,
              health: nextHealth,
            },
          };
        }
        // Drain fuel / EV battery smoothly while driving (with EV regen charging + tire wear persistence)
        if (currentPose.inVehicle && currentPose.engineOn) {
          const vehIdx = next.vehicles.findIndex((v) => v.instanceId === next.activeVehicleInstanceId);
          if (vehIdx >= 0) {
            const curVeh = next.vehicles[vehIdx];
            const isEvVeh =
              curVeh.upgrades.engineSwap === 'ev_tri_motor' || isFactoryEvModel(curVeh.modelId);
            const burn =
              currentPose.speedKmH > 4
                ? isEvVeh
                  ? Math.max(-0.08, (currentPose.evPowerKw / 750) * 0.16)
                  : 0.06 + (currentPose.speedKmH / 220) * 0.14
                : currentPose.isBurnout
                ? 0.18
                : 0;
            const nextFuel = Math.max(0, Math.min(100, curVeh.fuel - burn));
            if (nextFuel !== curVeh.fuel) {
              threeCtrlRef.current?.setVehicleFuel(nextFuel);
            }
            if (nextFuel <= 0 && curVeh.fuel > 0) {
              threeCtrlRef.current?.toggleEngine(false);
              if (!fuelWarnLockRef.current) {
                fuelWarnLockRef.current = true;
                showToast(
                  isEvVeh
                    ? '🔋 แบตเตอรี่ EV หมดเกลี้ยง! แวะ EV Supercharger 250kW หรือวาร์ปไปชาร์จ'
                    : '⛽ น้ำมันหมดถัง! เครื่องยนต์ดับ — แวะปั๊มน้ำมัน 24 ชม. หรือวาร์ปจากมือถือ'
                );
                window.setTimeout(() => {
                  fuelWarnLockRef.current = false;
                }, 5000);
              }
            }
            const nextTireWear = Math.min(curVeh.tireWear ?? 100, Math.round(currentPose.tireWearPct * 10) / 10);
            const nextVehicles = next.vehicles.map((v, i) =>
              i === vehIdx ? { ...v, fuel: nextFuel, tireWear: nextTireWear } : v
            );
            next = { ...next, vehicles: nextVehicles };
          }
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isStartMenuOpen, showToast]);

  const pushFootInputs = useCallback(() => {
    const f = footInputRef.current;
    threeCtrlRef.current?.setOnFootInputs(f.moveX, f.moveY, f.sprint, f.jump);
  }, []);

  const pushVehInputs = useCallback(() => {
    const v = vehInputRef.current;
    threeCtrlRef.current?.setVehicleInputs(v.steer, v.throttle, v.brake, v.nos);
  }, []);

  const handleOnFootMoveChange = useCallback(
    (mx: number, my: number) => {
      footInputRef.current.moveX = mx;
      footInputRef.current.moveY = my;
      pushFootInputs();
    },
    [pushFootInputs]
  );

  const handleSprintChange = useCallback(
    (sprint: boolean) => {
      footInputRef.current.sprint = sprint;
      pushFootInputs();
    },
    [pushFootInputs]
  );

  const handleJumpChange = useCallback(
    (jump: boolean) => {
      footInputRef.current.jump = jump;
      pushFootInputs();
    },
    [pushFootInputs]
  );

  const handleSteerChange = useCallback(
    (steer: number) => {
      vehInputRef.current.steer = steer;
      pushVehInputs();
    },
    [pushVehInputs]
  );

  const handleThrottleChange = useCallback(
    (throttle: number) => {
      vehInputRef.current.throttle = throttle;
      pushVehInputs();
    },
    [pushVehInputs]
  );

  const handleBrakeChange = useCallback(
    (brake: boolean) => {
      vehInputRef.current.brake = brake;
      pushVehInputs();
    },
    [pushVehInputs]
  );

  const handleNosChange = useCallback(
    (nos: boolean) => {
      vehInputRef.current.nos = nos;
      pushVehInputs();
    },
    [pushVehInputs]
  );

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
      const nextGig = startStreetGig(type, pose.x, pose.z, 0, 0);
      setActiveGig(nextGig);
      showToast(`${nextGig.titleTh} → มุ่งหน้า ${nextGig.destinationTh} (${nextGig.distanceStartM} ม.)`);
    },
    [pose.x, pose.z, showToast]
  );

  const handleCancelStreetGig = useCallback(() => {
    setActiveGig(null);
    showToast('ยกเลิกงานวิ่งถนนแล้ว');
  }, [showToast]);

  const handlePoseUpdate = useCallback(
    (nextPose: PlayerPose) => {
      setPose(nextPose);
      if (!nextPose.isIndoors) {
        const detected = detectZoneFromPosition(nextPose.x, nextPose.z);
        setGameState((prev) => (prev.zone === detected ? prev : { ...prev, zone: detected }));

        const gig = activeGigRef.current;
        if (gig) {
          const arrival = checkStreetGigArrival(gig, nextPose.x, nextPose.z);
          if (arrival.arrived) {
            setGameState((prev) => {
              const tx = transact(prev, arrival.payoutThb, `งานถนน: ${gig.destinationTh}`);
              return tx.success ? tx.state : prev;
            });
            showToast(arrival.messageTh);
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
          const durSec = (nowMs - dtRef.startMs) / 1000;
          const payout = computeDriftPayout(durSec, dtRef.peakKmH);
          dtRef.active = false;
          dtRef.peakKmH = 0;
          if (payout > 0) {
            setGameState((prev) => {
              const tx = transact(prev, payout, 'โบนัสดริฟต์ซิ่งกลางเมือง');
              return tx.success ? tx.state : prev;
            });
            showToast(`🔥 ดริฟต์สุดเท่ (${durSec.toFixed(1)}วิ)! รับเงินสด ฿${payout.toLocaleString('th-TH')}`);
          }
        }
      }
    },
    [showToast]
  );

  const handleTrafficCollision = useCallback(
    (hitPolice: boolean, impactDamage?: number) => {
      setGameState((prev) => {
        const next = addHeat(prev, hitPolice ? 22 : 12);
        const curVeh = next.vehicles.find((v) => v.instanceId === next.activeVehicleInstanceId);
        const armorLvl = curVeh?.upgrades.armor ?? 0;
        const rawDmg = impactDamage != null ? impactDamage : hitPolice ? 12 : 7;
        const dmg = Math.max(3, Math.round(rawDmg * (1 - armorLvl * 0.2)));
        const radDmg = Math.round(dmg * 1.15);
        const vehicles = next.vehicles.map((v) =>
          v.instanceId === next.activeVehicleInstanceId
            ? {
                ...v,
                health: Math.max(0, v.health - dmg),
                radiatorHealth: Math.max(0, (v.radiatorHealth ?? 100) - radDmg),
              }
            : v
        );
        const updatedVeh = vehicles.find((v) => v.instanceId === next.activeVehicleInstanceId);
        if (updatedVeh) {
          threeCtrlRef.current?.setVehicleHealth(updatedVeh.health);
          syncVehicleTo3D({ ...next, vehicles });
        }
        const wrecked = updatedVeh && updatedVeh.health <= 0;
        const radCracked = updatedVeh && (updatedVeh.radiatorHealth ?? 100) < 55;
        showToast(
          wrecked
            ? '🔥💥 รถชนพังยับเครื่องดับสนิท! กดปุ่ม "เรียกรถยกฉุกเฉิน ฿4,500" ด้านล่างเพื่อซ่อมขับต่อ'
            : hitPolice
            ? `🚨 ชนรถตำรวจ! ดาวจับกุมเพิ่มเป็น ${next.wantedLevel} ดาว (รถ -${dmg}%${radCracked ? ' · 🌡️ หม้อน้ำรั่ว!' : ''})`
            : `💥 อุบัติเหตุรถชนกลางถนน! ตัวถัง -${dmg}%${radCracked ? ' · 🌡️ หม้อน้ำรั่ว ระวังเครื่องฮีต!' : ' · ค่า Heat +12'}`
        );
        return { ...next, vehicles };
      });
    },
    [showToast, syncVehicleTo3D]
  );

  const handlePoliceRam = useCallback(
    (damage: number) => {
      setGameState((prev) => {
        const curVeh = prev.vehicles.find((v) => v.instanceId === prev.activeVehicleInstanceId);
        const armorLvl = curVeh?.upgrades.armor ?? 0;
        const vehDmg = Math.max(4, Math.round(damage * (1 - armorLvl * 0.2)));
        const vehicles = prev.vehicles.map((v) =>
          v.instanceId === prev.activeVehicleInstanceId
            ? {
                ...v,
                health: Math.max(0, v.health - vehDmg),
                radiatorHealth: Math.max(0, (v.radiatorHealth ?? 100) - Math.round(vehDmg * 0.9)),
              }
            : v
        );
        const updatedVeh = vehicles.find((v) => v.instanceId === prev.activeVehicleInstanceId);
        if (updatedVeh) threeCtrlRef.current?.setVehicleHealth(updatedVeh.health);
        const nextInjury = Math.min(100, (prev.stats.injury ?? 0) + Math.round(vehDmg * 0.55));
        const nextHealth = Math.max(0, prev.stats.health - Math.round(vehDmg * 0.35));
        if (nextHealth <= 0) {
          // Hospital ER Respawn at exact Bangkok Hospital landmark (24, 96)
          const hospitalFee = Math.min(Math.max(0, prev.cashThb), 3500);
          threeCtrlRef.current?.teleportTo(24, 96);
          const nextCash = prev.cashThb - hospitalFee;
          showToast(`🏥 หมดสติจากอุบัติเหตุ! รถพยาบาลนำส่ง ER โรงพยาบาลกรุงเทพ (-฿${hospitalFee.toLocaleString('th-TH')})`);
          return {
            ...setWantedAndHeat(prev, 0),
            cashThb: nextCash,
            bank: { ...prev.bank, balanceThb: nextCash },
            vehicles,
            stats: { ...prev.stats, health: 80, injury: 0, energy: 70 },
          };
        }
        if (prev.wantedLevel >= 3 && updatedVeh && updatedVeh.health <= 15) {
          // Busted by Police / SWAT APC -> Active Prison Loop!
          const arrested = arrestPlayer(
            { ...prev, vehicles, stats: { ...prev.stats, injury: nextInjury, health: nextHealth } },
            'ขับรถหลบหนีและปะทะเจ้าหน้าที่ตำรวจ',
            Math.min(5, Math.max(1, prev.wantedLevel)) as 1 | 2 | 3 | 4 | 5
          );
          threeCtrlRef.current?.setWantedLevel(0);
          showToast('🚓 ถูกจับกุม! ส่งตัวเข้าสู่ศาลและเรือนจำกลางบางขวาง (ยื่นประกันตัวหรือทำกิจวัตรในคุก)');
          return arrested;
        }
        showToast(`🚓💥 ตำรวจพุ่งชนสกัด! ตัวถังรถ -${vehDmg}% · บาดเจ็บ +${Math.round(vehDmg * 0.55)}%`);
        return {
          ...prev,
          vehicles,
          stats: { ...prev.stats, injury: nextInjury, health: nextHealth },
        };
      });
    },
    [showToast]
  );

  const handleFallDamage = useCallback(
    (damage: number) => {
      if (damage <= 0) return;
      setGameState((prev) => {
        const dmg = Math.max(1, Math.round(damage));
        const nextHealth = Math.max(0, prev.stats.health - dmg);
        const nextInjury = Math.min(100, (prev.stats.injury ?? 0) + Math.round(dmg * 0.7));
        if (nextHealth <= 0) {
          const hospitalFee = Math.min(Math.max(0, prev.cashThb), 3500);
          threeCtrlRef.current?.teleportTo(24, 96);
          const nextCash = prev.cashThb - hospitalFee;
          showToast(
            `🏥 ตกจากที่สูงจนหมดสติ! รถพยาบาลนำส่ง ER โรงพยาบาลกรุงเทพ (-฿${hospitalFee.toLocaleString('th-TH')})`
          );
          return {
            ...setWantedAndHeat(prev, 0),
            cashThb: nextCash,
            bank: { ...prev.bank, balanceThb: nextCash },
            stats: { ...prev.stats, health: 80, injury: 0, energy: 70 },
          };
        }
        showToast(`🦴💥 ตกจากที่สูง! พลังชีวิต -${dmg}% · บาดเจ็บ +${Math.round(dmg * 0.7)}%`);
        return {
          ...prev,
          stats: { ...prev.stats, health: nextHealth, injury: nextInjury },
        };
      });
    },
    [showToast]
  );

  const handlePunchNpc = useCallback(
    (result: PunchHitResult) => {
      setGameState((prev) => {
        if (result.hitPolice) {
          const heatGain = result.knockedOut ? 28 : 16;
          const next = addHeat(prev, heatGain);
          if (result.knockedOut) {
            const reward = 1200;
            const tx = transact(next, reward, 'ปลดอาวุธตำรวจ KO');
            showToast(
              `🥊 ตำรวจล้ม KO! (+฿${reward.toLocaleString('th-TH')} · ระวังกำลังเสริม ${next.wantedLevel} ดาว)`
            );
            return tx.success ? tx.state : next;
          }
          showToast(`🥊 ต่อยตำรวจ! HP ตำรวจเหลือ ${result.remainingHp}/100 (${next.wantedLevel} ดาว)`);
          return next;
        }
        const next = addHeat(prev, result.knockedOut ? 20 : 12);
        showToast(
          result.knockedOut
            ? `🥊 ต่อยคนในเมืองล้ม KO! ตำรวจเริ่มไล่ล่า (${next.wantedLevel} ดาว)`
            : `🥊 ต่อยโดนคนในเมือง! HP เหลือ ${result.remainingHp}/60 (${next.wantedLevel} ดาว)`
        );
        return next;
      });
    },
    [showToast]
  );

  const handlePropImpact = useCallback(
    (damage: number, propLabelTh: string) => {
      setGameState((prev) => {
        const dmg = Math.max(1, Math.round(damage));
        const vehicles = prev.vehicles.map((v) =>
          v.instanceId === prev.activeVehicleInstanceId
            ? { ...v, health: Math.max(0, v.health - dmg) }
            : v
        );
        const updatedVeh = vehicles.find((v) => v.instanceId === prev.activeVehicleInstanceId);
        if (updatedVeh) threeCtrlRef.current?.setVehicleHealth(updatedVeh.health);
        const withHeat = propLabelTh === 'streetlamp' || propLabelTh === 'hydrant' ? addHeat(prev, 6) : prev;
        return { ...withHeat, vehicles };
      });
    },
    []
  );

  const handleWaterHydrolock = useCallback(() => {
    showToast('🌊 น้ำทะเลเข้าเครื่องยนต์ (HYDROLOCK)! กดปุ่มเรียกรถยกฉุกเฉินเพื่อลากกลับขึ้นฝั่ง');
  }, [showToast]);

  const handleStealVehicleRequest = useCallback(() => {
    if (poseRef.current.isIndoors || poseRef.current.inVehicle) return;
    setActiveCareerMode('hotwire');
  }, []);

  const handlePoliceNear = useCallback(() => {
    if (policeAlertLockRef.current) return;
    policeAlertLockRef.current = true;
    showToast('🚓 ตำรวจไล่จี้เตรียมพุ่งชน! รีบซิ่งหนี เข้าอู่พ่นสี หรือกดจ่ายค่าปรับ');
    window.setTimeout(() => {
      policeAlertLockRef.current = false;
    }, 4500);
  }, [showToast]);

  const handleClearWanted = () => {
    setGameState((prev) => {
      const res = payPoliceFineOrBribe(prev, 'fine');
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleToggleWeather = () => {
    const cycle: WeatherType[] = ['sunny', 'cloudy', 'rain', 'thunderstorm', 'fog'];
    const idx = cycle.indexOf(gameState.weather);
    const nextWeather = cycle[(idx + 1) % cycle.length];
    setGameState((prev) => setCityWeather(prev, nextWeather));
    threeCtrlRef.current?.setWeather(nextWeather);
    showToast(`🌤️ สลับสภาพอากาศเป็น: ${WEATHER_LABELS[nextWeather].labelTh}`);
  };

  // Engine, Transmission & Manual Gear Shifting Controls
  const handleToggleEngine = useCallback(() => {
    const activeVeh =
      gameStateRef.current.vehicles.find((v) => v.instanceId === gameStateRef.current.activeVehicleInstanceId) ??
      gameStateRef.current.vehicles[0];
    if (activeVeh && activeVeh.fuel <= 0.5 && !poseRef.current.engineOn) {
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

  // Unified THB Bank Transfer
  const handleBankTransfer = (
    action: 'deposit' | 'withdraw' | 'borrow_bank' | 'repay_bank' | 'borrow_shark' | 'repay_shark',
    amount: number
  ) => {
    setGameState((prev) => {
      const res = bankTransferThb(prev, action, amount);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  // SASOM Pre-Order & Closet Equip
  const handleOrderSasomOutfit = (outfitId: string) => {
    setGameState((prev) => {
      const res = orderSasomOutfit(prev, outfitId);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleEquipOwnedOutfit = (outfitId: string) => {
    setGameState((prev) => {
      const res = equipOwnedOutfit(prev, outfitId);
      showToast(res.message);
      if (res.success) {
        threeCtrlRef.current?.setOutfitAppearance(res.state.outfit, res.state.stats.heightCm ?? 175);
      }
      return res.success ? res.state : prev;
    });
  };

  const handleBuyWatch = (watchId: string, nameTh: string, priceThb: number, looksBonus: number) => {
    setGameState((prev) => {
      if (prev.watches.includes(watchId)) return prev;
      const tx = transact(prev, -priceThb, `ซื้อนาฬิกา ${nameTh}`);
      if (!tx.success) {
        showToast(tx.message);
        return prev;
      }
      const next: GameState = {
        ...tx.state,
        watches: [...tx.state.watches, watchId],
        stats: {
          ...tx.state.stats,
          looks: Math.min(100, tx.state.stats.looks + Math.ceil(looksBonus / 3)),
        },
      };
      showToast(`⌚ ซื้อ ${nameTh} เข้าคอลเลกชันเรียบร้อย!`);
      return next;
    });
  };

  // Careers + 7/30-Day Batch Work
  const handleApplyCareer = (careerId: string) => {
    setGameState((prev) => {
      const res = applyForCareer(prev, careerId);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleWorkShift = () => {
    setGameState((prev) => {
      const res = workCareerShift(prev);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleBatchWork = (days: 7 | 30) => {
    setGameState((prev) => {
      const res = batchWorkDays(prev, days);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  // Luxury Money Sinks & Ownable Businesses
  const handleBuyLuxuryAsset = (assetId: string) => {
    setGameState((prev) => {
      const res = buyLuxurySinkAsset(prev, assetId);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleBuyBusiness = (businessId: string) => {
    setGameState((prev) => {
      const res = buyBusinessSink(prev, businessId);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  // Physical Storefront Actions (Garage, Gas Station, Hospital, University, Food, Showroom)
  const handleGarageAction = (action: GarageFullSpecAction) => {
    setGameState((prev) => {
      const res = upgradeVehicleFullSpec(prev, action);
      showToast(res.message);
      if (res.success) {
        if (action.kind === 'repair' || action.kind === 'emergency_tow') {
          threeCtrlRef.current?.repairVehicleDeformation();
          if (poseRef.current.hydrolocked) {
            threeCtrlRef.current?.teleportTo(96, 12);
          }
        }
        syncVehicleTo3D(res.state);
      }
      return res.success ? res.state : prev;
    });
  };

  const handleRepaintVehicle = (colorHex: string, colorNameTh: string, priceThb: number) => {
    setGameState((prev) => {
      const res = repaintActiveVehicle(prev, colorHex, colorNameTh, priceThb);
      showToast(res.message);
      if (res.success) {
        syncVehicleTo3D(res.state);
      }
      return res.success ? res.state : prev;
    });
  };

  const handleRefuelVehicle = () => {
    setGameState((prev) => {
      const res = refuelActiveVehicle(prev);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleEatFood = (foodId: string) => {
    setGameState((prev) => {
      const res = buyAndEatFood(prev, foodId);
      if (res.success) {
        const next: GameState = {
          ...res.state,
          stats: { ...res.state.stats, thirst: Math.min(100, (res.state.stats.thirst ?? 80) + 28) },
        };
        showToast(`${res.message} · 💧 คลายหิวน้ำ`);
        return next;
      }
      showToast(res.message);
      return prev;
    });
  };

  const handleHospitalService = (kind: 'heal' | 'therapy') => {
    setGameState((prev) => {
      const res = visitHospitalService(prev, kind);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleEnrollDegree = (degreeId: string, nameTh: string, tuitionThb: number) => {
    setGameState((prev) => {
      const res = enrollUniversityDegree(prev, degreeId, nameTh, tuitionThb);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleAttendClass = () => {
    setGameState((prev) => {
      const res = attendUniversityClass(prev);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleTakeExam = () => {
    setGameState((prev) => {
      const res = takeUniversityExam(prev);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleStudyLibrary = (topicId: string) => {
    setGameState((prev) => {
      const res = studyAtLibrary(prev, topicId);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleUpgradePcPart = (partKey: PcPartKey) => {
    setGameState((prev) => {
      const res = upgradePcPart(prev, partKey);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleCompleteLiveActivity = (payload: {
    kind: LiveActivityKind;
    qualityScore: number;
    titleTh: string;
  }) => {
    setGameState((prev) => {
      const res = completeLiveActivity(prev, payload);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
    setActiveLiveActivity(null);
  };

  const handlePlayPcGame = (
    gameTitle: string,
    stressRelief: number,
    energyCost: number,
    estimatedFps: number
  ) => {
    setGameState((prev) => {
      if (prev.stats.energy < energyCost + 4) {
        showToast('⚡ พลังงานเหลือน้อยเกินไป แนะนำไปนอนหรือกินข้าวก่อนเล่นเกม');
        return prev;
      }
      const next: GameState = {
        ...prev,
        stats: {
          ...prev.stats,
          energy: Math.max(5, prev.stats.energy - energyCost),
          stress: Math.max(0, prev.stats.stress - stressRelief),
          happiness: Math.min(100, prev.stats.happiness + 4),
        },
      };
      showToast(`🎮 เล่น ${gameTitle} (${estimatedFps} FPS) · คลายเครียด -${stressRelief}%`);
      return next;
    });
  };

  const handleOpenCustomShop = (locationId: string, shopTypeId: string, customNameTh: string) => {
    setGameState((prev) => {
      const res = rentAndOpenCustomShop(prev, locationId, shopTypeId, customNameTh);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleUpgradeCustomShop = (
    shopId: string,
    kind: 'decor' | 'equip' | 'marketing' | 'hire_staff' | 'fire_staff'
  ) => {
    setGameState((prev) => {
      const res = upgradePlayerShop(prev, shopId, kind);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleSetShopPriceTier = (shopId: string, tier: 'budget' | 'balanced' | 'luxury') => {
    setGameState((prev) => {
      const res = setPlayerShopPriceTier(prev, shopId, tier);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleCloseCustomShop = (shopId: string) => {
    setGameState((prev) => {
      const res = closePlayerShop(prev, shopId);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleBuyOrSelectVehicle = (veh: VehicleDef) => {
    setGameState((prev) => {
      const existing = prev.vehicles.find((v) => v.modelId === veh.modelId);
      if (existing) {
        const next = { ...prev, activeVehicleInstanceId: existing.instanceId };
        syncVehicleTo3D(next);
        showToast(`🏎️ เรียก ${existing.nameTh} ออกมาขับเรียบร้อย!`);
        return next;
      }
      const tx = transact(prev, -veh.priceThb, `ซื้อรถ ${veh.nameTh}`);
      if (!tx.success) {
        showToast(tx.message);
        return prev;
      }
      const instanceId = `veh_${veh.modelId}_${Date.now()}`;
      const nextVeh = {
        instanceId,
        modelId: veh.modelId,
        nameTh: veh.nameTh,
        colorHex: veh.colorHex,
        topSpeed: veh.topSpeed,
        fuel: 100,
        health: 100,
        tireWear: 100,
        radiatorHealth: 100,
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
          widebody: false,
          spoiler: veh.bodyStyle === 'supercar',
          diffType: 'open' as const,
          tireCompound: 'street' as const,
          engineSwap: (isFactoryEvModel(veh.modelId) ? 'ev_tri_motor' : 'stock') as GameState['vehicles'][number]['upgrades']['engineSwap'],
          underglowHex: null,
          wrapStyle: 'oem' as const,
          dynoTune: { ...DEFAULT_DYNO_TUNE },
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
      syncVehicleTo3D(next);
      showToast(`🎉 ซื้อ ${veh.nameTh} (-฿${veh.priceThb.toLocaleString('th-TH')}) สำเร็จ!`);
      return next;
    });
  };

  // Real Estate & Sleep
  const handleRentOrBuyProperty = (propertyId: string, mode: 'rent' | 'buy' | 'move_in') => {
    setGameState((prev) => {
      const res = rentOrBuyProperty(prev, propertyId, mode);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleBuyFurniture = (furnitureId: string) => {
    setGameState((prev) => {
      const res = buyFurnitureItem(prev, furnitureId);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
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
    const withBase: GameState = {
      ...marketRes.game,
      bankrupt: false,
      pendingOrders,
      ownedOutfits,
      stats: stepSimsNeeds({ ...marketRes.game.stats, thirst: 95 }, 2),
    };
    const empireRes = tickInvestmentEmpireDay(withBase);
    const debtRes = advanceDebtEscalation(empireRes.nextState);
    const finalGame: GameState = debtRes.nextState;

    gameStateRef.current = finalGame;
    financeStateRef.current = marketRes.fin;
    setGameState(finalGame);
    setFinanceState(marketRes.fin);
    threeCtrlRef.current?.setTimeOfDay(finalGame.hour, finalGame.minute);
    threeCtrlRef.current?.setWeather(finalGame.weather);
    const parcelNote = arrivedIds.length > 0 ? ` · 📦 พัสดุ SASOM ส่งถึง ${arrivedIds.length} ชิ้น!` : '';
    const empNote = empireRes.summaryTh ? ` · 🏛️ ${empireRes.summaryTh}` : '';
    const debtNote = debtRes.headlineTh ? ` · ${debtRes.headlineTh}` : '';
    showToast(
      `${sleepRes.summaryTh}${empNote}${debtNote}${marketRes.newsNoteTh ? ` · ${marketRes.newsNoteTh}` : ''}${parcelNote}`
    );
  }, [showToast]);

  // Sims Build & Buy + Home Quick Actions
  const handleBuyPlaceFurniture = (item: BuildCatalogItem) => {
    setGameState((prev) => {
      if (prev.cashThb < item.priceThb) {
        showToast('เงินสดไม่พอซื้อเฟอร์นิเจอร์ชิ้นนี้');
        return prev;
      }
      const propDef =
        prev.realEstates.find((p) => p.propertyId === prev.currentPropertyId) ??
        REAL_ESTATE_CATALOG.find((p) => p.propertyId === prev.currentPropertyId);
      const tier = propDef?.tier ?? 'dorm';
      const existing = prev.placedFurniture?.[prev.currentPropertyId] ?? [];
      const spot = findSafeFurniturePlacement(tier, existing, item.kind, 0);
      if (!spot.found) {
        showToast('พื้นที่ว่างในห้องไม่พอวางชิ้นนี้ (ลองขยับของเดิมหรือย้ายเข้าคอนโด/บ้านที่ใหญ่ขึ้น)');
        return prev;
      }
      const newItem: PlacedFurnitureItem = {
        id: `pf_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        kind: item.kind,
        nameTh: item.nameTh,
        x: spot.x,
        z: spot.z,
        rotationDeg: 0,
        costThb: item.priceThb,
      };
      const nextCash = prev.cashThb - item.priceThb;
      setSelectedPlacedId(newItem.id);
      showToast(`🏠 วาง "${item.nameTh}" ในพื้นที่ว่าง (${spot.x.toFixed(1)}, ${spot.z.toFixed(1)}) แล้ว!`);
      return {
        ...prev,
        cashThb: nextCash,
        bank: { ...prev.bank, balanceThb: nextCash },
        placedFurniture: {
          ...(prev.placedFurniture ?? {}),
          [prev.currentPropertyId]: [...existing, newItem],
        },
      };
    });
  };

  const handleMovePlacedFurniture = (id: string, dx: number, dz: number) => {
    setGameState((prev) => {
      const propDef =
        prev.realEstates.find((p) => p.propertyId === prev.currentPropertyId) ??
        REAL_ESTATE_CATALOG.find((p) => p.propertyId === prev.currentPropertyId);
      const tier = propDef?.tier ?? 'dorm';
      const list = prev.placedFurniture?.[prev.currentPropertyId] ?? [];
      const target = list.find((p) => p.id === id);
      if (!target) return prev;
      const check = clampAndValidateFurnitureMove(tier, list, id, target.x + dx, target.z + dz);
      if (!check.valid) {
        showToast('ไม่สามารถขยับไปตรงนี้ได้ (ชนผนังหรือเฟอร์นิเจอร์ชิ้นอื่น)');
        return prev;
      }
      const updated = list.map((p) =>
        p.id === id ? { ...p, x: check.x, z: check.z } : p
      );
      return { ...prev, placedFurniture: { ...(prev.placedFurniture ?? {}), [prev.currentPropertyId]: updated } };
    });
  };

  const handleRotatePlacedFurniture = (id: string) => {
    setGameState((prev) => {
      const list = prev.placedFurniture?.[prev.currentPropertyId] ?? [];
      const updated = list.map((p) => (p.id === id ? { ...p, rotationDeg: (p.rotationDeg + 90) % 360 } : p));
      return { ...prev, placedFurniture: { ...(prev.placedFurniture ?? {}), [prev.currentPropertyId]: updated } };
    });
  };

  const handleSellPlacedFurniture = (id: string) => {
    setGameState((prev) => {
      const list = prev.placedFurniture?.[prev.currentPropertyId] ?? [];
      const target = list.find((p) => p.id === id);
      if (!target) return prev;
      const refund = Math.round(target.costThb * 0.7);
      const nextCash = prev.cashThb + refund;
      if (selectedPlacedId === id) setSelectedPlacedId(null);
      showToast(`ขายคืน ${target.nameTh} รับเงิน +฿${refund.toLocaleString('en-US')}`);
      return {
        ...prev,
        cashThb: nextCash,
        bank: { ...prev.bank, balanceThb: nextCash },
        placedFurniture: {
          ...(prev.placedFurniture ?? {}),
          [prev.currentPropertyId]: list.filter((p) => p.id !== id),
        },
      };
    });
  };

  const handleQuickHomeAction = (action: 'shower' | 'cook' | 'workout' | 'nap' | 'stash_safe' | 'withdraw_safe') => {
    setGameState((prev) => {
      if (action === 'shower') {
        threeCtrlRef.current?.triggerPlayerActionAnim('bath', 2.4);
        showToast('🚿 อาบน้ำและเข้าห้องน้ำสดชื่นเต็ม 100%!');
        return {
          ...prev,
          stats: { ...prev.stats, hygiene: 100, bladder: 100, comfort: Math.min(100, (prev.stats.comfort ?? 80) + 18) },
        };
      }
      if (action === 'cook') {
        if (prev.cashThb < 120) {
          showToast('เงินสดไม่พอซื้อวัตถุดิบ (฿120)');
          return prev;
        }
        threeCtrlRef.current?.triggerPlayerActionAnim('cook', 2.4);
        const nextCash = prev.cashThb - 120;
        showToast('🍳 ทำอาหารกินเองในครัว! อิ่มท้อง +38%');
        return {
          ...prev,
          cashThb: nextCash,
          bank: { ...prev.bank, balanceThb: nextCash },
          stats: { ...prev.stats, hunger: Math.min(100, prev.stats.hunger + 38), fun: Math.min(100, (prev.stats.fun ?? 75) + 8) },
        };
      }
      if (action === 'workout') {
        const nextFit = Math.min(100, (prev.stats.fitness ?? 55) + 9);
        threeCtrlRef.current?.setOutfitAppearance(prev.outfit, prev.stats.heightCm ?? 175, nextFit);
        threeCtrlRef.current?.triggerPlayerActionAnim('gym', 2.6);
        showToast(`🏋️ ออกกำลังกายที่บ้าน! ความฟิต ${nextFit}% (รูปร่าง 3D แข็งแรงขึ้น)`);
        return {
          ...prev,
          stats: {
            ...prev.stats,
            fitness: nextFit,
            energy: Math.max(10, prev.stats.energy - 12),
            hygiene: Math.max(0, (prev.stats.hygiene ?? 82) - 12),
          },
        };
      }
      if (action === 'nap') {
        threeCtrlRef.current?.triggerPlayerActionAnim('sleep', 2.4);
        showToast('😴 งีบพักในบ้าน ฟื้นพลัง +35%');
        return {
          ...prev,
          stats: { ...prev.stats, energy: Math.min(100, prev.stats.energy + 35), stress: Math.max(0, prev.stats.stress - 14) },
        };
      }
      if (action === 'stash_safe') {
        const amt = Math.min(50000, prev.cashThb);
        if (amt <= 0) {
          showToast('ไม่มีเงินสดพอเก็บเข้าตู้เซฟ');
          return prev;
        }
        const nextCash = prev.cashThb - amt;
        showToast(`🔐 ซ่อนเงิน ฿${amt.toLocaleString('en-US')} เข้าตู้เซฟลับเรียบร้อย!`);
        return {
          ...prev,
          cashThb: nextCash,
          bank: { ...prev.bank, balanceThb: nextCash },
          safeCashThb: (prev.safeCashThb ?? 0) + amt,
        };
      }
      const avail = prev.safeCashThb ?? 0;
      if (avail <= 0) {
        showToast('ตู้เซฟลับยังว่างอยู่');
        return prev;
      }
      const take = Math.min(50000, avail);
      const nextCash = prev.cashThb + take;
      showToast(`🔓 ถอนเงินจากตู้เซฟลับ +฿${take.toLocaleString('en-US')}`);
      return {
        ...prev,
        cashThb: nextCash,
        bank: { ...prev.bank, balanceThb: nextCash },
        safeCashThb: avail - take,
      };
    });
  };

  // Investment Empire, DevForge AI Studio, Laundering, Active Careers & Court/Prison Handlers
  const handleInvestCompany = (companyId: string, amountThb: number) => {
    setGameState((prev) => {
      const res = investPrivateCompany(prev, companyId, amountThb);
      showToast(res.messageTh);
      return res.ok ? res.nextState : prev;
    });
  };
  const handleBuyLandParcel = (parcelDefId: string) => {
    setGameState((prev) => {
      const res = buyLandParcel(prev, parcelDefId);
      showToast(res.messageTh);
      return res.ok ? res.nextState : prev;
    });
  };
  const handleSellLandParcel = (parcelId: string) => {
    setGameState((prev) => {
      const res = sellLandParcel(prev, parcelId);
      showToast(res.messageTh);
      return res.ok ? res.nextState : prev;
    });
  };
  const handleBuyRentalBuilding = (buildingDefId: string) => {
    setGameState((prev) => {
      const res = buyRentalBuilding(prev, buildingDefId);
      showToast(res.messageTh);
      return res.ok ? res.nextState : prev;
    });
  };
  const handleRepairRentalBuilding = (buildingId: string) => {
    setGameState((prev) => {
      const res = repairRentalBuilding(prev, buildingId);
      showToast(res.messageTh);
      return res.ok ? res.nextState : prev;
    });
  };
  const handleCreateAiProject = (nameTh: string, kind: AiAppProject['kind']) => {
    setGameState((prev) => {
      const res = createAiAppProject(prev, nameTh, kind);
      showToast(res.messageTh);
      return res.ok ? res.nextState : prev;
    });
  };
  const handleTrainAiProject = (projectId: string) => {
    setGameState((prev) => {
      const res = developOrTrainProject(prev, projectId);
      showToast(res.messageTh);
      return res.ok ? res.nextState : prev;
    });
  };
  const handleBuyHotwireKit = () => {
    setGameState((prev) => {
      if (prev.hotwireKitOwned) return prev;
      if (prev.cashThb < 18000) {
        showToast('เงินสดไม่พอซื้อชุด OBD-II Hotwire Kit (฿18,000)');
        return prev;
      }
      const nextCash = prev.cashThb - 18000;
      showToast('🔓 ซื้อชุด Hotwire Kit แล้ว! เดินเข้าใกล้รถ NPC บนถนนแล้วกด H เพื่อขโมยรถ');
      return { ...prev, cashThb: nextCash, bank: { ...prev.bank, balanceThb: nextCash }, hotwireKitOwned: true };
    });
  };
  const handleLaunderCash = (amountThb: number, channel: 'sme_front' | 'crypto_mixer') => {
    setGameState((prev) => {
      const res = launderDirtyCash(prev, amountThb, channel);
      showToast(res.messageTh);
      return res.ok ? res.nextState : prev;
    });
  };

  const handleStartActiveCareer = (kind: ActiveCareerKind) => {
    setIsPhoneOpen(false);
    // Equip sculpted career uniform visually on 3D character!
    const uniformStyle =
      kind === 'rider' ? 'Delivery Rider' : kind === 'chef' ? 'Chef Kitchen' : kind === 'ceo' ? 'CEO Suit' : gameState.outfit.styleTag;
    const nextOutfit = { ...gameState.outfit, styleTag: uniformStyle };
    setGameState((prev) => ({ ...prev, outfit: nextOutfit }));
    threeCtrlRef.current?.setOutfitAppearance(nextOutfit, gameState.stats.heightCm ?? 175, gameState.stats.fitness ?? 55);
    setActiveCareerMode(kind);
  };

  const handleCompleteCareerMiniGame = (mode: CareerMiniGameMode, scorePct: number, success: boolean) => {
    setActiveCareerMode(null);
    if (mode === 'hotwire') {
      if (success) {
        const targetIdx = poseRef.current.nearTrafficCar?.index ?? 0;
        const stolen = threeCtrlRef.current?.claimNearbyTrafficCar(targetIdx);
        setGameState((prev) => {
          const withHeat = addHeat(prev, 26);
          const dirtyGain = 24000;
          return { ...withHeat, dirtyCashThb: (withHeat.dirtyCashThb ?? 0) + dirtyGain };
        });
        showToast(
          stolen
            ? '🚗💥 Hotwire สำเร็จ! ขโมยรถ NPC ขับหนีได้เลย (+฿24,000 เงินเทา • +2 ดาวตำรวจ)'
            : '🚗💥 สตาร์ทตรงสำเร็จ! (+฿24,000 เงินเทา • +2 ดาวตำรวจ)'
        );
      } else {
        setGameState((prev) => addHeat(prev, 20));
        showToast('🚨 สัญญาณกันขโมยดังลั่น! Hotwire พลาด ตำรวจกำลังมา!');
      }
      return;
    }
    setGameState((prev) => {
      const res = resolveCareerMiniGame(prev, mode, scorePct);
      showToast(res.messageTh);
      return res.nextState;
    });
  };

  const handleBailOrBribe = (mode: 'bail' | 'lawyer' | 'bribe') => {
    setGameState((prev) => {
      const res = payBailOrBribe(prev, mode);
      showToast(res.messageTh);
      return res.nextState;
    });
  };

  const handlePrisonActivity = (activity: 'work' | 'gym' | 'library' | 'rest') => {
    setGameState((prev) => {
      const res = stepPrisonDay(prev, activity);
      showToast(res.messageTh);
      if (res.released) {
        threeCtrlRef.current?.teleportTo(0, 12);
      }
      return res.nextState;
    });
  };

  const handleExpungeRecord = () => {
    setGameState((prev) => {
      const res = expungeCriminalRecord(prev);
      showToast(res.messageTh);
      return res.ok ? res.nextState : prev;
    });
  };

  // Standalone SiamBet888.com Web Wallet — bets debit/credit casinoWalletThb ONLY!
  const handleCasinoAdjustCash = useCallback((deltaThb: number) => {
    const rounded = Math.round(deltaThb);
    if (rounded === 0) return;
    const prev = gameStateRef.current;
    const curCasino = prev.casinoWalletThb ?? 0;
    if (rounded < 0 && curCasino + rounded < 0) return;
    const nextCasino = Math.max(0, curCasino + rounded);
    const next: GameState = {
      ...prev,
      casinoWalletThb: nextCasino,
      ledger: {
        ...prev.ledger,
        peakNetWorthThb: Math.max(
          prev.ledger.peakNetWorthThb,
          prev.cashThb +
            nextCasino +
            (prev.exchangeWalletThb ?? 0) +
            prev.bank.savingsThb +
            computePhase4PortfolioThb(financeStateRef.current)
        ),
      },
    };
    gameStateRef.current = next;
    setGameState(next);
    saveGameState(next);
  }, []);

  const handleTransferWebWallet = useCallback(
    (site: 'casino' | 'exchange', direction: 'deposit' | 'withdraw', amountThb: number) => {
      const res = transferWebWallet(gameStateRef.current, site, direction, amountThb);
      if (res.ok) {
        gameStateRef.current = res.state;
        setGameState(res.state);
        saveGameState(res.state);
      }
      showToast(res.messageTh);
    },
    [showToast]
  );

  const handleOpenExchangeLotPosition = useCallback(
    (payload: {
      symbol: string;
      name: string;
      side: 'long' | 'short';
      lots: number;
      contractUnits: number;
      leverage: number;
      entryPrice: number;
      marginThb: number;
      totalDebitThb: number;
      liquidationPriceUsd?: number;
    }) => {
      const prev = gameStateRef.current;
      const curEx = prev.exchangeWalletThb ?? 0;
      if (curEx < payload.totalDebitThb) {
        showToast('เงินในกระเป๋าเว็บ SiamExPro.io ไม่พอ กรุณาฝากเงินเข้าเว็บก่อน');
        return;
      }
      const nextPos = {
        positionId: `ex_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
        symbol: payload.symbol,
        name: payload.name,
        side: payload.side,
        lots: payload.lots,
        contractUnits: payload.contractUnits,
        leverage: payload.leverage,
        entryPrice: payload.entryPrice,
        marginThb: payload.marginThb,
        openedDay: prev.day,
        liquidationPriceUsd: payload.liquidationPriceUsd,
      };
      const next: GameState = {
        ...prev,
        exchangeWalletThb: curEx - payload.totalDebitThb,
        exchangePositions: [nextPos, ...(prev.exchangePositions ?? [])],
      };
      gameStateRef.current = next;
      setGameState(next);
      saveGameState(next);
      showToast(`📈 เปิดออเดอร์ ${payload.side.toUpperCase()} ${payload.symbol} (${payload.lots} Lot · ${payload.leverage}x)`);
    },
    [showToast]
  );

  const handleCloseExchangeLotPosition = useCallback(
    (positionId: string, markPriceUsd: number) => {
      const prev = gameStateRef.current;
      const pos = (prev.exchangePositions ?? []).find((p) => p.positionId === positionId);
      if (!pos) return;
      const pnlThb = computePositionPnlThb(pos, markPriceUsd);
      const payoutThb = Math.max(0, pos.marginThb + pnlThb);
      const nextEx = (prev.exchangeWalletThb ?? 0) + payoutThb;
      const next: GameState = {
        ...prev,
        exchangeWalletThb: nextEx,
        exchangePositions: (prev.exchangePositions ?? []).filter((p) => p.positionId !== positionId),
      };
      gameStateRef.current = next;
      setGameState(next);
      saveGameState(next);
      showToast(
        `💰 ปิดออเดอร์ ${pos.symbol} (${pnlThb >= 0 ? '+' : ''}฿${pnlThb.toLocaleString('th-TH')}) เข้าเว็บ SiamExPro แล้ว`
      );
    },
    [showToast]
  );

  const handleLiquidateExchangePositions = useCallback(
    (liquidatedIds: string[]) => {
      if (liquidatedIds.length === 0) return;
      const prev = gameStateRef.current;
      const idSet = new Set(liquidatedIds);
      const currentPositions = prev.exchangePositions ?? [];
      const liquidatedPositions = currentPositions.filter((p) => idSet.has(p.positionId));
      if (liquidatedPositions.length === 0) return;
      const forfeitedMarginThb = liquidatedPositions.reduce((sum, p) => sum + p.marginThb, 0);
      const symbolsLabel = liquidatedPositions.map((p) => p.symbol).join(', ');
      const ledgerEntries = liquidatedPositions.map((p) => ({
        id: `wl_liq_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
        day: prev.day,
        site: 'siamexpro' as const,
        type: 'withdraw' as const,
        amountThb: p.marginThb,
        noteTh: `💥 บังคับปิดพอร์ตแตก (Liquidation) ${p.symbol} ${p.side.toUpperCase()} (${p.leverage}x) ยึดมาร์จิน ฿${p.marginThb.toLocaleString('th-TH')}`,
      }));
      const next: GameState = {
        ...prev,
        exchangePositions: currentPositions.filter((p) => !idSet.has(p.positionId)),
        webWalletLedger: [...ledgerEntries, ...(prev.webWalletLedger ?? [])].slice(0, 40),
      };
      gameStateRef.current = next;
      setGameState(next);
      saveGameState(next);
      showToast(
        `💥 พอร์ตแตกอัตโนมัติ (Liquidation) ${symbolsLabel} ยึดมาร์จินรวม ฿${forfeitedMarginThb.toLocaleString('th-TH')}`
      );
    },
    [showToast]
  );

  const handleMortgageVehicle = useCallback(
    (instanceId: string) => {
      const res = mortgageOwnedVehicle(gameStateRef.current, instanceId);
      if (res.ok) {
        gameStateRef.current = res.state;
        setGameState(res.state);
        saveGameState(res.state);
      }
      showToast(res.messageTh);
    },
    [showToast]
  );

  const handleSellVehicle = useCallback(
    (instanceId: string) => {
      const res = sellOwnedVehicle(gameStateRef.current, instanceId);
      if (res.ok) {
        gameStateRef.current = res.state;
        setGameState(res.state);
        saveGameState(res.state);
        syncVehicleTo3D(res.state);
      }
      showToast(res.messageTh);
    },
    [showToast, syncVehicleTo3D]
  );

  const handleMortgageProperty = useCallback(
    (propertyId: string) => {
      const res = mortgageOwnedProperty(gameStateRef.current, propertyId);
      if (res.ok) {
        gameStateRef.current = res.state;
        setGameState(res.state);
        saveGameState(res.state);
      }
      showToast(res.messageTh);
    },
    [showToast]
  );

  const handleSellProperty = useCallback(
    (propertyId: string) => {
      const res = sellOwnedProperty(gameStateRef.current, propertyId);
      if (res.ok) {
        gameStateRef.current = res.state;
        setGameState(res.state);
        saveGameState(res.state);
      }
      showToast(res.messageTh);
    },
    [showToast]
  );

  const handleRedeemMortgage = useCallback(
    (mortgageId: string) => {
      const res = redeemMortgagedAsset(gameStateRef.current, mortgageId);
      if (res.ok) {
        gameStateRef.current = res.state;
        setGameState(res.state);
        saveGameState(res.state);
      }
      showToast(res.messageTh);
    },
    [showToast]
  );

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
    saveGameState(next);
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
    setGameState((prev) => {
      const res = startDatingPartner(prev, candidateId);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleGoOnDate = (tier: 'street' | 'rooftop' | 'yacht') => {
    setGameState((prev) => {
      const res = goOnPartnerDate(prev, tier);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleProposeMarriage = (withPrenup: boolean) => {
    setGameState((prev) => {
      const res = proposeMarriage(prev, withPrenup);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleAdoptPet = (petId: string) => {
    setGameState((prev) => {
      const res = adoptPet(prev, petId);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handlePlayWithPet = (petId: string) => {
    setGameState((prev) => {
      const res = playWithPet(prev, petId);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleHotelCheckIn = (tier: 'standard' | 'executive' | 'presidential', priceThb: number) => {
    setGameState((prev) => {
      if (prev.cashThb < priceThb) {
        showToast(`🏨 เงินสดไม่พอเช็คอิน (ต้องใช้ ฿${priceThb.toLocaleString('th-TH')})`);
        return prev;
      }
      const nextCash = prev.cashThb - priceThb;
      const baseRestored = {
        ...prev.stats,
        health: 100,
        energy: 100,
        comfort: 100,
        stress: 0,
      };
      const nextStats =
        tier === 'presidential'
          ? {
              ...baseRestored,
              hunger: 100,
              thirst: 100,
              bladder: 100,
              hygiene: 100,
              social: 100,
              fun: 100,
              happiness: 100,
              reputation: Math.min(100, prev.stats.reputation + 4),
            }
          : tier === 'executive'
          ? {
              ...baseRestored,
              hunger: 100,
              thirst: 100,
              bladder: 100,
              hygiene: 100,
              fun: 100,
              happiness: Math.min(100, prev.stats.happiness + 20),
            }
          : {
              ...baseRestored,
              happiness: Math.min(100, prev.stats.happiness + 10),
            };
      threeCtrlRef.current?.triggerPlayerActionAnim('sleep', 2.2);
      setCityVenue(null);
      const roomLabel =
        tier === 'presidential'
          ? 'Presidential Penthouse (ชื่อเสียง +4)'
          : tier === 'executive'
          ? 'Executive Sky Suite'
          : 'Deluxe City Room';
      showToast(`🏨 เช็คอิน ${roomLabel} (-฿${priceThb.toLocaleString('th-TH')}) พลังงานและความสุขพุ่งเต็ม!`);
      return {
        ...prev,
        cashThb: nextCash,
        bank: { ...prev.bank, balanceThb: nextCash },
        stats: nextStats,
      };
    });
  };

  const handleResolveSms = (smsId: string, action: 'accept' | 'decline') => {
    setGameState((prev) => {
      const res = resolveSmsMessage(prev, smsId, action);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleBuyOrEquipPhone = (phoneId: string) => {
    setGameState((prev) => {
      const res = buyOrEquipSmartphone(prev, phoneId);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  // Home 3D Toggle
  const handleToggleHome = useCallback(() => {
    const ctrl = threeCtrlRef.current;
    if (!ctrl) return;
    if (poseRef.current.isIndoors) {
      vehInputRef.current = { steer: 0, throttle: 0, brake: false, nos: false };
      footInputRef.current = { moveX: 0, moveY: 0, sprint: false, jump: false };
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
      ctrl.enterHomeInterior(
        activePropDef.tier,
        gameStateRef.current.furnitureOwned,
        pcVisualTier,
        gameStateRef.current.placedFurniture?.[gameStateRef.current.currentPropertyId] ?? []
      );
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
    ctrl.enterHomeInterior(
      activePropDef.tier,
      gameStateRef.current.furnitureOwned,
      pcVisualTier,
      gameStateRef.current.placedFurniture?.[gameStateRef.current.currentPropertyId] ?? []
    );
    const nextPose = ctrl.getPose();
    poseRef.current = nextPose;
    setPose(nextPose);
    setIsPhoneOpen(false);
    showToast(`🏠 เข้าสู่บ้าน 3D: ${activePropDef.nameTh}`);
  };

  // Fast Travel & Landmark Teleport
  const handleFastTravel = (targetZone: ZoneId, mode: 'taxi' | 'helicopter' = 'taxi') => {
    const zoneDef = CITY_ZONES.find((z) => z.zoneId === targetZone);
    if (!zoneDef) return;
    if (mode === 'helicopter') {
      threeCtrlRef.current?.teleportTo(zoneDef.x, zoneDef.z);
      setPose((p) => ({ ...p, isIndoors: false, activeVenueInterior: null }));
      setGameState((prev) => ({ ...prev, zone: targetZone }));
      showToast(`🚁 บินเฮลิคอปเตอร์ส่วนตัวลงจอดที่ ${zoneDef.shortTh} แล้ว!`);
      return;
    }
    setGameState((prev) => {
      const res = fastTravelToZone(prev, targetZone);
      if (res.success) {
        threeCtrlRef.current?.teleportTo(zoneDef.x, zoneDef.z);
        setPose((p) => ({ ...p, isIndoors: false, activeVenueInterior: null }));
        showToast(res.message);
        return res.state;
      }
      showToast(res.message);
      return prev;
    });
  };

  const openActionDestination = useCallback(
    (action: CityLandmarkAction) => {
      if (action === 'home') {
        handleToggleHome();
      } else if (action === 'estate') {
        if (activePropDef.tier === 'mansion' || activePropDef.tier === 'villa') {
          handleToggleHome();
        } else {
          setPhoneTab('estate');
          setIsPhoneOpen(true);
          showToast('🏰 ย่านคฤหาสน์เอกมัยเบย์ — เลือกซื้อ/ย้ายเข้าวิลล่าหรือคฤหาสน์หรูได้เลย');
        }
      } else if (action === 'helicopter') {
        const hasHeli = (gameState.luxuryAssets ?? []).some(
          (a) => a.category === 'jet' || a.assetId.includes('heli')
        );
        if (hasHeli) {
          showToast('🚁 เฮลิคอปเตอร์ Airbus พร้อมบิน! กด "เรียกแท็กซี่ / ฮ." ที่แผนที่มุมขวาบนได้เลย');
        } else {
          showToast('🚁 ลานจอดฮ. VIP Sky Tower (ซื้อ Airbus H145 ได้ในมือถือ > หรูหรา)');
        }
      } else if (action === 'casino') {
        setPhase4Tab('casino');
      } else if (action === 'trading') {
        setPhase4Tab('trading');
      } else if (action === 'love') {
        setPhoneTab('social');
        setIsPhoneOpen(true);
      } else if (action === 'hotel') {
        threeCtrlRef.current?.enterVenueInterior('hotel_lobby');
        setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'hotel_lobby' }));
        showToast('🏨 ยินดีต้อนรับสู่ Grand Siam 5-Star Hotel Lobby — เดินไปที่ฟรอนท์เช็คอินได้เลย');
      } else if (action === 'hospital') {
        threeCtrlRef.current?.enterVenueInterior('hospital_lobby');
        setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'hospital_lobby' }));
        showToast('🏥 เข้าสู่โถงต้อนรับโรงพยาบาลกรุงเทพฯ — เดินไปติดต่อเคาน์เตอร์พยาบาล [E]');
      } else if (action === 'convenience_store') {
        threeCtrlRef.current?.enterVenueInterior('shop_interior');
        setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'shop_interior' }));
        showToast('🏪 ประตูอัตโนมัติเปิดออก! เดินเลือกซื้อของกินในร้าน 7-24 Siam ได้เลย');
      } else if (action === 'cafe') {
        threeCtrlRef.current?.enterVenueInterior('cafe_3d');
        setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'cafe_3d' }));
        showToast('☕ ยินดีต้อนรับสู่ Roast Neon Specialty Café 3D!');
      } else if (action === 'boutique') {
        threeCtrlRef.current?.enterVenueInterior('sasom_boutique');
        setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'sasom_boutique' }));
        showToast('👟 เข้าสู่ช็อป SASOM Flagship Streetwear 3D!');
      } else if (action === 'airport') {
        threeCtrlRef.current?.teleportTo(-65, -362, Math.PI / 2);
        showToast('✈️ รันเวย์สนามบินนานาชาติ BKK × MIA — ลองซิ่งทดสอบ Top Speed บนรันเวย์ 240 ม.!');
      } else if (action === 'stadium') {
        setGameState((prev) => ({
          ...prev,
          stats: { ...prev.stats, happiness: Math.min(100, prev.stats.happiness + 4) },
        }));
        showToast('🏟️ สนามกีฬาราชมังคลานีออนสเตเดียม — บรรยากาศเชียร์บอลสุดมัน! (ความสุข +4)');
      } else if (action === 'racetrack') {
        threeCtrlRef.current?.teleportTo(-155, 296, 0);
        showToast('🏁 เส้นสตาร์ต Bangkok Int\'l Circuit — ขับวนจับเวลา Time Attack ได้เลย!');
      } else if (action === 'food') {
        threeCtrlRef.current?.triggerPlayerActionAnim('sit_eat', 3.4);
        setCityVenue('food');
      } else if (
        action === 'tuning' ||
        action === 'gas_station' ||
        action === 'university' ||
        action === 'vehicles'
      ) {
        setCityVenue(action);
      }
    },
    [gameState.luxuryAssets, activePropDef.tier, handleToggleHome, showToast]
  );

  const handleTeleportToLandmark = (x: number, z: number, labelTh: string, action: CityLandmarkAction) => {
    setIsPhoneOpen(false);
    threeCtrlRef.current?.exitHomeInterior();
    threeCtrlRef.current?.teleportTo(x, z, getLandmarkSpawnYaw(action, x));
    setPose((p) => ({ ...p, isIndoors: false }));
    const isScenicArrival =
      action === 'estate' ||
      action === 'home' ||
      action === 'helicopter' ||
      action === 'airport' ||
      action === 'stadium' ||
      action === 'racetrack' ||
      x < -200;
    if (!isScenicArrival) {
      openActionDestination(action);
    }
    showToast(`📍 เดินทางถึง ${labelTh} แล้ว${isScenicArrival ? ' (กด E เพื่อโต้ตอบ)' : ''}`);
  };

  const handleToggleVehicle = useCallback(() => {
    const ctrl = threeCtrlRef.current;
    if (!ctrl || pose.isIndoors) return;
    if (pose.inVehicle) {
      ctrl.exitVehicle();
      vehInputRef.current = { steer: 0, throttle: 0, brake: false, nos: false };
      pushVehInputs();
      setPose(ctrl.getPose());
      showToast('🚶 ลงจากรถ (โหมดเดินอิสระ + ต่อยมือเปล่าได้)');
    } else {
      const res = ctrl.enterOrSummonVehicle();
      footInputRef.current = { moveX: 0, moveY: 0, sprint: false, jump: false };
      pushFootInputs();
      setPose(ctrl.getPose());
      showToast(res.summoned ? '📲 เรียกรถ Valet มาจอดพร้อมขับแล้ว!' : '🏎️ ขึ้นรถเรียบร้อย');
    }
  }, [pose.inVehicle, pose.isIndoors, showToast]);

  const handleInteract = useCallback(() => {
    if (pose.isIndoors && pose.nearbyInteriorAction) {
      if (pose.nearbyInteriorAction === 'bed') {
        handleSleepDay();
      } else if (pose.nearbyInteriorAction === 'fridge') {
        threeCtrlRef.current?.triggerPlayerActionAnim('sit_eat', 2.2);
        setCityVenue('food');
      } else if (pose.nearbyInteriorAction === 'closet') {
        setPhoneTab('sasom');
        setIsPhoneOpen(true);
      } else if (pose.nearbyInteriorAction === 'pc') {
        threeCtrlRef.current?.triggerPlayerActionAnim('sit_pc', 2.2);
        setIsPhoneOpen(false);
        setIsPcDesktopOpen(true);
      } else if (pose.nearbyInteriorAction === 'bath') {
        handleQuickHomeAction('shower');
      } else if (pose.nearbyInteriorAction === 'gym') {
        handleQuickHomeAction('workout');
      } else if (pose.nearbyInteriorAction === 'safe') {
        setIsBuildModeOpen(true);
      } else if (pose.nearbyInteriorAction === 'stove') {
        handleQuickHomeAction('cook');
      } else if (pose.nearbyInteriorAction === 'sofa') {
        threeCtrlRef.current?.triggerPlayerActionAnim('sit_eat', 2.0);
        setGameState((prev) => ({
          ...prev,
          stats: {
            ...prev.stats,
            comfort: Math.min(100, (prev.stats.comfort ?? 80) + 22),
            energy: Math.min(100, prev.stats.energy + 10),
            stress: Math.max(0, prev.stats.stress - 12),
          },
        }));
        showToast('🛋️ นั่งพักผ่อนบนโซฟา สบายตัวขึ้นเยอะ!');
      } else if (pose.nearbyInteriorAction === 'tv') {
        threeCtrlRef.current?.triggerPlayerActionAnim('sit_eat', 2.0);
        setGameState((prev) => ({
          ...prev,
          stats: {
            ...prev.stats,
            fun: Math.min(100, (prev.stats.fun ?? 78) + 28),
            stress: Math.max(0, prev.stats.stress - 15),
            comfort: Math.min(100, (prev.stats.comfort ?? 80) + 10),
          },
        }));
        showToast('📺 ดูหนัง Netflix 4K สนุกสุดๆ (+ความสนุก)');
      } else if (pose.nearbyInteriorAction === 'dining') {
        threeCtrlRef.current?.triggerPlayerActionAnim('sit_eat', 2.2);
        setCityVenue('food');
      } else if (pose.nearbyInteriorAction === 'elevator') {
        const nextFloor = threeCtrlRef.current?.toggleCondoElevator() ?? 1;
        if (nextFloor === 1) {
          setPose((p) => ({ ...p, isIndoors: false }));
          showToast('🛗 ลงลิฟต์คอนโดถึงชั้น G (Lobby) ออกสู่ถนน 3D เรียบร้อย');
        } else {
          showToast(`🛗 ลิฟต์คอนโดขึ้นถึงชั้น ${nextFloor} เรียบร้อย`);
        }
      } else if (pose.nearbyInteriorAction === 'reception') {
        setCityVenue('hotel_suite');
      } else if (pose.nearbyInteriorAction === 'nurse_desk') {
        setCityVenue('hospital');
      } else if (pose.nearbyInteriorAction === 'cashier') {
        threeCtrlRef.current?.triggerPlayerActionAnim('sit_eat', 2.4);
        setCityVenue(pose.activeVenueInterior === 'cafe_3d' ? 'cafe_menu' : 'convenience_724');
      } else if (pose.nearbyInteriorAction === 'boutique_rack') {
        setPhoneTab('sasom');
        setIsPhoneOpen(true);
      } else if (pose.nearbyInteriorAction === 'door') {
        handleToggleHome();
      }
      return;
    }
    if (!pose.isIndoors && pose.nearbyLandmarkAction) {
      openActionDestination(pose.nearbyLandmarkAction);
      return;
    }
    if (gameState.zone === 'nightlife') {
      setPhase4Tab('casino');
      return;
    }
    if (gameState.zone === 'cbd') {
      setPhase4Tab('trading');
      return;
    }
    if (gameState.zone === 'mall') {
      setPhase4Tab('gacha');
      return;
    }
    const zoneInfo = CITY_ZONES.find((z) => z.zoneId === gameState.zone);
    showToast(`⚡ ย่าน ${zoneInfo?.nameTh ?? 'เมือง'}: ขับไปจอดหน้าร้าน 3D (อู่/ปั๊ม/รพ./มหาลัย) หรือกดเปิดมือถือได้เลย`);
  }, [
    pose.isIndoors,
    pose.activeVenueInterior,
    pose.nearbyInteriorAction,
    pose.nearbyLandmarkAction,
    gameState.zone,
    handleSleepDay,
    handleToggleHome,
    openActionDestination,
    showToast,
  ]);

  // Manual Endless Sandbox Ending
  const handleRetireManually = () => {
    const retiredState = retireAndEndLifeManually(gameStateRef.current);
    gameStateRef.current = retiredState;
    setGameState(retiredState);
    const ending = evaluateRetirementEnding(retiredState, computePhase4PortfolioThb(financeStateRef.current));
    setIsPhoneOpen(false);
    setIsPcDesktopOpen(false);
    setPhase4Tab(null);
    setCityVenue(null);
    setActiveLiveActivity(null);
    setActiveEndingModal(ending);
  };

  // Start New Life with any of the 9 Thai Origins & optional appearance
  const handleResetOrigin = (origin: LifeOrigin, appearance?: StartAppearanceChoice) => {
    const def = resolveThaiOrigin(origin);
    const baseFresh = createInitialGameState(origin);
    const fresh: GameState = appearance
      ? {
          ...baseFresh,
          outfit: {
            ...baseFresh.outfit,
            styleTag: appearance.styleTag,
            shirtHex: appearance.shirtHex,
            pantsHex: appearance.pantsHex,
          },
        }
      : baseFresh;
    const freshFin = createInitialPhase4State(origin, fresh.day);
    saveGameState(fresh);
    savePhase4State(freshFin);
    gameStateRef.current = fresh;
    financeStateRef.current = freshFin;
    setGameState(fresh);
    setFinanceState(freshFin);
    setHasSavedOnBoot(true);
    setIsStartMenuOpen(false);
    setActiveEndingModal(null);
    setPhase4Tab(null);
    setCityVenue(null);
    setIsPhoneOpen(false);
    setIsPcDesktopOpen(false);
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
    isStartMenuOpen ||
    isPhoneOpen ||
    isPcDesktopOpen ||
    Boolean(phase4Tab) ||
    Boolean(cityVenue) ||
    Boolean(activeLiveActivity) ||
    Boolean(activeCareerMode) ||
    Boolean(activeEndingModal) ||
    isCourtModalOpen ||
    gameState.inPrisonDays > 0;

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
        initialVehicleStyle={
          activeVehDef?.bodyStyle ??
          (activeOwnedVeh ? resolveVehicleBodyStyle(activeOwnedVeh.modelId, activeOwnedVeh.nameTh) : 'coupe')
        }
        initialVehicleTopSpeed={activeOwnedVeh?.topSpeed ?? 48}
        initialVehicleTuning={activeOwnedVeh ? buildVehicleTuningPayload(activeOwnedVeh) : undefined}
        initialVehicleHealth={activeOwnedVeh?.health ?? 100}
        initialVehicleFuel={activeOwnedVeh?.fuel ?? 100}
        initialVehicleNosCharge={activeOwnedVeh?.nosCharge ?? 100}
        initialOutfit={gameState.outfit}
        initialHeightCm={gameState.stats.heightCm ?? 175}
        initialWantedLevel={gameState.wantedLevel}
        graphicsSettings={graphicsSettings}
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
        onPropImpact={handlePropImpact}
        onWaterHydrolock={handleWaterHydrolock}
        onStealVehicleRequest={handleStealVehicleRequest}
        onPedestrianHit={(info) => {
          setGameState((prev) => {
            const nextWanted = Math.min(5, prev.wantedLevel + info.wantedIncrease);
            const explicitHeat = Math.min(100, prev.heatLevel + (info.fatal ? 35 : 18));
            const next = setWantedAndHeat(prev, nextWanted, explicitHeat);
            threeCtrlRef.current?.setWantedLevel(next.wantedLevel);
            return next;
          });
          showToast(`${info.noteTh} (+${info.wantedIncrease}★ ตำรวจกำลังไล่ล่า!)`);
        }}
        onPoliceEvaded={() => {
          setGameState((prev) => {
            if (prev.wantedLevel <= 0) return prev;
            const next = setWantedAndHeat(prev, prev.wantedLevel - 1);
            threeCtrlRef.current?.setWantedLevel(next.wantedLevel);
            return next;
          });
          showToast('🕶️ สลัดรถตำรวจหลุดแล้ว! ดาวแจ้งจับลดลง -1★');
        }}
        onRacetrackLap={(lap) => {
          if (lap.finishedLap && lap.lapTimeSec !== undefined) {
            const tSec = lap.lapTimeSec;
            const tier =
              tSec < 35
                ? { icon: '🥇', nameTh: 'Gold Trophy', prizeThb: 15_000, rep: 3, fun: 20 }
                : tSec < 48
                ? { icon: '🥈', nameTh: 'Silver Trophy', prizeThb: 8_000, rep: 2, fun: 15 }
                : { icon: '🥉', nameTh: 'Bronze Finish', prizeThb: 3_500, rep: 1, fun: 10 };
            const isBestLap = lap.bestLapSec !== undefined && tSec <= lap.bestLapSec + 0.01;
            const totalPrize = tier.prizeThb + (isBestLap ? 5_000 : 0);
            setGameState((prev) => {
              const nextCash = prev.cashThb + totalPrize;
              return {
                ...prev,
                cashThb: nextCash,
                bank: { ...prev.bank, balanceThb: nextCash },
                ledger: {
                  ...prev.ledger,
                  totalEarnedThb: prev.ledger.totalEarnedThb + totalPrize,
                },
                stats: {
                  ...prev.stats,
                  reputation: Math.min(100, prev.stats.reputation + tier.rep),
                  fun: Math.min(100, (prev.stats.fun ?? 78) + tier.fun),
                },
              };
            });
            showToast(
              `🏁 ${tier.icon} ${tier.nameTh}! เวลา ${tSec.toFixed(2)} วิ${
                isBestLap ? ' (NEW BEST LAP!)' : ''
              } รับเงินรางวัล +฿${totalPrize.toLocaleString('th-TH')} · ชื่อเสียง +${tier.rep}`
            );
          } else if (lap.startedTimer) {
            showToast('⏱️ เริ่มจับเวลา Time Attack สนามแข่งรถ! ขับวนครบรอบเพื่อทำสถิติและชิงเงินรางวัล');
          }
        }}
        onFallDamage={handleFallDamage}
        onControllerReady={(ctrl) => {
          threeCtrlRef.current = ctrl;
        }}
      />

      {/* Top-Left HUD */}
      <HUD
        state={gameState}
        speedKmH={pose.speedKmH}
        fps={pose.fps}
        isDrifting={pose.isDrifting}
        inVehicle={pose.inVehicle}
        isIndoors={pose.isIndoors}
        activeVenueInterior={pose.activeVenueInterior}
        activeGig={activeGig}
        gigDistanceM={
          activeGig ? Math.round(Math.hypot(activeGig.targetX - pose.x, activeGig.targetZ - pose.z)) : 0
        }
        graphicsSettings={graphicsSettings}
        onUpdateGraphicsSettings={(next) => {
          setGraphicsSettings(next);
          saveGraphicsSettings(next);
        }}
        onClearWanted={handleClearWanted}
        onCancelGig={handleCancelStreetGig}
        onToggleWeather={handleToggleWeather}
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
        hasHelicopter={(gameState.luxuryAssets ?? []).some(
          (a) => a.category === 'jet' || a.assetId.includes('heli')
        )}
        activeGig={activeGig}
        onBookTransit={(targetZone, mode) => handleFastTravel(targetZone, mode)}
        onToggleHome={handleToggleHome}
        onStartStreetGig={handleStartStreetGig}
        onCancelStreetGig={handleCancelStreetGig}
        onTeleportLandmark={(x, z, labelTh, action) => {
          if (action === 'hotel') {
            threeCtrlRef.current?.enterVenueInterior('hotel_lobby');
            setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'hotel_lobby' }));
            showToast('🏨 เข้าสู่ล็อบบี้โรงแรม 5 ดาว Grand Siam 3D');
            return;
          }
          if (action === 'hospital') {
            threeCtrlRef.current?.enterVenueInterior('hospital_lobby');
            setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'hospital_lobby' }));
            showToast('🏥 เข้าสู่โถงต้อนรับโรงพยาบาลกรุงเทพฯ 3D');
            return;
          }
          if (action === 'convenience_store') {
            threeCtrlRef.current?.enterVenueInterior('shop_interior');
            setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'shop_interior' }));
            showToast('🏪 เข้าสู่ร้านสะดวกซื้อ 7-24 Mart 3D');
            return;
          }
          if (action === 'cafe') {
            threeCtrlRef.current?.enterVenueInterior('cafe_3d');
            setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'cafe_3d' }));
            showToast('☕ เข้าสู่ Roast Neon Specialty Café 3D');
            return;
          }
          if (action === 'boutique') {
            threeCtrlRef.current?.enterVenueInterior('sasom_boutique');
            setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'sasom_boutique' }));
            showToast('👟 เข้าสู่ร้าน SASOM Flagship Boutique 3D');
            return;
          }
          threeCtrlRef.current?.teleportTo(x, z, getLandmarkSpawnYaw(action, x));
          setPose((p) => ({ ...p, isIndoors: false, activeVenueInterior: null }));
          showToast(`📍 เดินทางไปยัง ${labelTh} แล้ว`);
        }}
      />

      {/* Top-Center Contextual Action Stack (never covers center car or bottom HUD!) */}
      <div
        className="fixed top-3 left-1/2 -translate-x-1/2 z-[35] pointer-events-none flex flex-col items-center gap-1.5 max-w-[92vw]"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        {/* Emergency Tow & Repair Action when Vehicle Wrecked (0 HP) or Hydrolocked in Deep Ocean */}
        {pose.inVehicle &&
          !pose.isIndoors &&
          !anyOverlayOpen &&
          activeOwnedVeh &&
          (activeOwnedVeh.health <= 0 || pose.hydrolocked) && (
            <button
              type="button"
              data-testid="emergency-tow-btn"
              onClick={() => handleGarageAction({ kind: 'emergency_tow' })}
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto px-3.5 py-2 rounded-xl bg-rose-600/95 hover:bg-rose-500 border border-amber-300/80 text-white font-extrabold text-xs shadow-xl flex items-center gap-2 cursor-pointer active:scale-95"
            >
              <span>
                {pose.hydrolocked
                  ? '🌊 รถจมน้ำ (HYDROLOCK) เรียกรถยก ฿4,500'
                  : '🚨 รถชนพัง! เรียกรถยกซ่อมฉุกเฉิน ฿4,500'}
              </span>
            </button>
          )}

        {/* Indoors Sims Build & Buy Toggle Button (Player Homes ONLY — hidden in public venues!) */}
        {pose.isIndoors && !pose.activeVenueInterior && !anyOverlayOpen && !isBuildModeOpen && (
          <button
            type="button"
            data-testid="open-build-mode-btn"
            onClick={() => setIsBuildModeOpen(true)}
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto px-3.5 py-2 rounded-xl bg-[#090d16]/88 border border-cyan-400/60 text-cyan-200 font-extrabold text-xs shadow-xl flex items-center gap-2 cursor-pointer active:scale-95"
          >
            <span>📐 จัดห้อง 3D &amp; ชีวิตในบ้าน</span>
          </button>
        )}

        {/* Indoors Nearby Furniture Prompt on Desktop */}
        {pose.isIndoors && !showTouchControls && pose.nearbyInteriorLabelTh && !anyOverlayOpen && (
          <button
            type="button"
            data-testid="btn-interior-prompt"
            onClick={handleInteract}
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto px-3.5 py-1.5 rounded-xl bg-amber-400 text-[#090d16] font-extrabold text-xs shadow-xl cursor-pointer active:scale-95 whitespace-nowrap"
          >
            ⚡ กด E โต้ตอบ: {pose.nearbyInteriorLabelTh}
          </button>
        )}

        {/* Steal NPC Car Hotwire Prompt */}
        {!pose.inVehicle && !pose.isIndoors && pose.nearTrafficCar && !anyOverlayOpen && (
          <button
            type="button"
            data-testid="steal-car-prompt-btn"
            onClick={handleStealVehicleRequest}
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto px-3.5 py-1.5 rounded-xl bg-fuchsia-950/92 border border-fuchsia-400/65 text-fuchsia-200 font-extrabold text-xs shadow-xl cursor-pointer active:scale-95"
          >
            🔓 กด H / แตะ Hotwire รถคันนี้
          </button>
        )}

        {/* Contextual 3D Storefront Interaction Prompt */}
        {!pose.isIndoors && pose.nearbyLandmarkPromptTh && !anyOverlayOpen && (
          <button
            type="button"
            data-testid="landmark-prompt-btn"
            onClick={handleInteract}
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto px-3.5 py-1.5 rounded-xl bg-[#090d16]/86 border border-amber-400/60 text-amber-200 font-extrabold text-xs shadow-xl flex items-center gap-2 cursor-pointer active:scale-95"
          >
            <span className="truncate max-w-[260px] sm:max-w-[380px]">{pose.nearbyLandmarkPromptTh}</span>
            <span className="px-1.5 py-0.5 rounded bg-amber-400 text-[#090d16] text-[10px] font-black shrink-0">
              E
            </span>
          </button>
        )}
      </div>

      {/* Bottom-Right Corner Forza-Style Speedometer & Telemetry (Center Viewport 100% Clear!) */}
      {pose.inVehicle && !pose.isIndoors && !anyOverlayOpen && (
        <div
          className={`fixed z-30 pointer-events-none ${
            showTouchControls ? 'bottom-[168px] right-3' : 'bottom-4 right-4'
          }`}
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
            coolantTempC={pose.coolantTempC}
            isOverheating={pose.isOverheating}
            tireTempC={pose.tireTempC}
            tireWearPct={pose.tireWearPct}
            wheelSlipRatio={pose.wheelSlipRatio}
            drivetrain={pose.drivetrain}
            cameraMode={pose.cameraMode}
            headlightsOn={pose.headlightsOn}
            signalMode={pose.signalMode}
            isBurnout={pose.isBurnout}
            evBoostActive={pose.evBoostActive}
            evPowerKw={pose.evPowerKw}
            engineSwap={activeOwnedVeh?.upgrades.engineSwap ?? 'stock'}
            isElectric={Boolean(
              activeOwnedVeh &&
                (activeOwnedVeh.upgrades.engineSwap === 'ev_tri_motor' ||
                  isFactoryEvModel(activeOwnedVeh.modelId))
            )}
            surfaceLabelTh={pose.surfaceLabelTh}
            alignmentPull={pose.alignmentPull}
            hydrolocked={pose.hydrolocked}
            audioMuted={audioMuted}
            compact={showTouchControls}
            onToggleAudioMute={() => {
              const next = !audioMuted;
              worldAudio.setMuted(next);
              setAudioMuted(next);
            }}
            onToggleEngine={handleToggleEngine}
            onToggleTransmission={handleToggleTransmission}
            onShiftGear={handleShiftGear}
            onCycleCamera={() => {
              const nextCam = threeCtrlRef.current?.cycleCameraMode();
              if (nextCam) {
                showToast(
                  nextCam === 'hood'
                    ? '🎥 กล้องฝากระโปรงหน้า (Hood Cam)'
                    : nextCam === 'cockpit'
                    ? '🎥 กล้องห้องโดยสาร (Cockpit View)'
                    : '🎥 กล้องติดตามท้ายรถ (Chase Cam)'
                );
              }
            }}
            onToggleHeadlights={() => {
              const on = threeCtrlRef.current?.toggleHeadlights();
              if (typeof on === 'boolean') {
                showToast(on ? '💡 เปิดไฟหน้าส่องถนนแล้ว' : '💡 ปิดไฟหน้าแล้ว');
              }
            }}
            onToggleSignal={(mode) => {
              threeCtrlRef.current?.toggleSignal(mode);
            }}
          />
        </div>
      )}

      {/* Slim Bottom-Left Desktop Quick-Dock when On-Screen Touch Pedals are Hidden */}
      {!anyOverlayOpen && !showTouchControls && (
        <div
          data-testid="desktop-quick-dock"
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed bottom-4 left-4 z-30 pointer-events-auto select-none flex items-center gap-1.5 bg-[#090d16]/76 border border-white/12 rounded-xl px-2 py-1.5 shadow-lg text-[11px] font-bold text-white"
        >
          <button
            type="button"
            data-testid="btn-open-phone"
            onClick={() => {
              setPhoneTab('home');
              setIsPhoneOpen(true);
            }}
            title="เปิดสมาร์ทโฟน [M]"
            className="px-2.5 py-1 rounded-lg bg-sky-600/85 hover:bg-sky-500 text-white cursor-pointer active:scale-95 flex items-center gap-1"
          >
            <span>📱</span>
            <span>มือถือ</span>
            <span className="text-[9px] text-sky-200/80 font-mono-num">M</span>
          </button>

          {pose.isIndoors ? (
            <button
              type="button"
              data-testid="btn-exit-home"
              onClick={handleToggleHome}
              title="ออกไปเมือง 3D"
              className="px-2.5 py-1 rounded-lg bg-rose-600/85 hover:bg-rose-500 text-white cursor-pointer active:scale-95 flex items-center gap-1"
            >
              <span>🌆</span>
              <span>ออกเมือง</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="btn-toggle-vehicle"
              onClick={handleToggleVehicle}
              title="ขึ้น/ลงรถ [F]"
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/18 text-white cursor-pointer active:scale-95 flex items-center gap-1"
            >
              <span>{pose.inVehicle ? '🚶' : pose.nearVehicle ? '🏎️' : '📲'}</span>
              <span>{pose.inVehicle ? 'ลงรถ' : pose.nearVehicle ? 'ขึ้นรถ' : 'เรียกรถ'}</span>
              <span className="text-[9px] text-white/55 font-mono-num">F</span>
            </button>
          )}

          <button
            type="button"
            data-testid="btn-interact"
            onClick={handleInteract}
            title="โต้ตอบ [E]"
            className="px-2.5 py-1 rounded-lg bg-amber-500/90 hover:bg-amber-400 text-[#090d16] font-extrabold cursor-pointer active:scale-95 flex items-center gap-1"
          >
            <span>⚡</span>
            <span>โต้ตอบ</span>
            <span className="text-[9px] text-[#090d16]/70 font-mono-num">E</span>
          </button>

          <button
            type="button"
            data-testid="btn-toggle-touch-controls"
            onClick={() => setShowTouchControls(true)}
            title="แสดงปุ่มจอยสติ๊กและคันเร่งบนจอ"
            className="px-2 py-1 rounded-lg bg-white/8 hover:bg-white/16 text-white/70 hover:text-white cursor-pointer active:scale-95"
          >
            🎮 ปุ่มจอ
          </button>
        </div>
      )}

      {/* Separated Mobile Multi-Touch Virtual Controls (Auto on Mobile / Toggleable on Desktop) */}
      {!anyOverlayOpen && showTouchControls && (
        <>
          <button
            type="button"
            data-testid="btn-hide-touch-controls"
            onClick={() => setShowTouchControls(false)}
            onPointerDown={(e) => e.stopPropagation()}
            title="ซ่อนปุ่มบนจอเพื่อให้มุมมองโล่งขึ้น"
            className="hidden sm:flex fixed bottom-[168px] left-4 z-30 px-2.5 py-1 rounded-lg bg-[#090d16]/80 border border-white/15 text-[10px] font-bold text-white/75 hover:text-white cursor-pointer active:scale-95"
          >
            🎮 ซ่อนปุ่มจอ
          </button>
          <MobileTouchControls
            inVehicle={pose.inVehicle}
            nearVehicle={pose.nearVehicle}
            isIndoors={pose.isIndoors}
            isElectric={Boolean(
              activeOwnedVeh &&
                (activeOwnedVeh.upgrades.engineSwap === 'ev_tri_motor' ||
                  isFactoryEvModel(activeOwnedVeh.modelId))
            )}
            nearbyInteriorLabelTh={pose.nearbyInteriorLabelTh}
            onOnFootMoveChange={handleOnFootMoveChange}
            onSprintChange={handleSprintChange}
            onJumpChange={handleJumpChange}
            onPunch={handlePunchAction}
            onSteerChange={handleSteerChange}
            onThrottleChange={handleThrottleChange}
            onBrakeChange={handleBrakeChange}
            onNosChange={handleNosChange}
            onToggleVehicle={handleToggleVehicle}
            onToggleHome={handleToggleHome}
            onInteract={handleInteract}
            onPhoneToggle={() => {
              setPhoneTab('home');
              setIsPhoneOpen(true);
            }}
          />
        </>
      )}

      <Suspense fallback={null}>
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
            onPlayWithPet={handlePlayWithPet}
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
            onInvestCompany={handleInvestCompany}
            onBuyLandParcel={handleBuyLandParcel}
            onSellLandParcel={handleSellLandParcel}
            onBuyRentalBuilding={handleBuyRentalBuilding}
            onRepairRentalBuilding={handleRepairRentalBuilding}
            onLaunderCash={handleLaunderCash}
            onStartActiveCareer={handleStartActiveCareer}
            onOpenCourtModal={() => {
              setIsPhoneOpen(false);
              setIsCourtModalOpen(true);
            }}
            onMortgageVehicle={handleMortgageVehicle}
            onSellVehicle={handleSellVehicle}
            onMortgageProperty={handleMortgageProperty}
            onSellProperty={handleSellProperty}
            onRedeemMortgage={handleRedeemMortgage}
            onOpenStartScreen={() => {
              setIsPhoneOpen(false);
              setIsStartMenuOpen(true);
            }}
          />
        )}

        {/* Interactive PC Desktop OS (Steam, SiamNet Browser / DevForge AI Studio, HWMonitor, OBS, JIB Store) */}
        {isPcDesktopOpen && (
          <PcDesktopOsApp
            state={gameState}
            onClose={() => setIsPcDesktopOpen(false)}
            onUpgradePcPart={handleUpgradePcPart}
            onLaunchLiveActivity={(kind) => {
              setIsPcDesktopOpen(false);
              setActiveLiveActivity(kind);
            }}
            onPlayPcGame={handlePlayPcGame}
            onOpenPhase4={(tab) => {
              setIsPcDesktopOpen(false);
              setPhase4Tab(tab);
            }}
            onCreateAiProject={handleCreateAiProject}
            onTrainAiProject={handleTrainAiProject}
            onBuyHotwireKit={handleBuyHotwireKit}
            onLaunderCash={handleLaunderCash}
            onBuyLandParcel={handleBuyLandParcel}
            onSellLandParcel={handleSellLandParcel}
          />
        )}
      </Suspense>

      {/* Start Screen & 3D Character Creator */}
      <StartScreenModal
        isOpen={isStartMenuOpen}
        hasSavedGame={hasSavedOnBoot}
        savedSummaryTh={`Day ${gameState.day} · ฿${Math.round(gameState.cashThb).toLocaleString('th-TH')}`}
        onContinue={() => setIsStartMenuOpen(false)}
        onStartNewGame={handleResetOrigin}
      />

      {/* The Sims 3D Home Build & Buy + 8 Needs Dock */}
      {pose.isIndoors && isBuildModeOpen && !anyOverlayOpen && (
        <InteriorBuildModal
          isOpen={isBuildModeOpen}
          cashThb={gameState.cashThb}
          safeCashThb={gameState.safeCashThb ?? 0}
          stats={gameState.stats}
          moodSummary={computePlayerMoodlets(gameState)}
          placedFurniture={currentPlacedFurniture}
          selectedId={selectedPlacedId}
          onSelect={setSelectedPlacedId}
          onBuyPlace={handleBuyPlaceFurniture}
          onMove={handleMovePlacedFurniture}
          onRotate={handleRotatePlacedFurniture}
          onSell={handleSellPlacedFurniture}
          onQuickHomeAction={handleQuickHomeAction}
          onClose={() => {
            setIsBuildModeOpen(false);
            setSelectedPlacedId(null);
          }}
        />
      )}

      <Suspense fallback={null}>
        {/* Interactive Active Career Mini-Game / Car Hotwire Modal */}
        {activeCareerMode && (
          <ActiveCareerModal
            mode={activeCareerMode}
            onComplete={handleCompleteCareerMiniGame}
            onClose={() => setActiveCareerMode(null)}
          />
        )}

        {/* Active Prison Loop, Court Bail/Lawyer/Bribe & Criminal Record Modal */}
        {(gameState.inPrisonDays > 0 || isCourtModalOpen) && (
          <PrisonCourtModal
            isOpen={gameState.inPrisonDays > 0 || isCourtModalOpen}
            cashThb={gameState.cashThb}
            inPrisonDays={gameState.inPrisonDays}
            criminalRecord={gameState.criminalRecord ?? createInitialCriminalRecord()}
            onBailOrBribe={handleBailOrBribe}
            onPrisonActivity={handlePrisonActivity}
            onExpunge={handleExpungeRecord}
            onClose={() => setIsCourtModalOpen(false)}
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
            onHotelCheckIn={handleHotelCheckIn}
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
            onTransferWebWallet={handleTransferWebWallet}
            onOpenExchangeLotPosition={handleOpenExchangeLotPosition}
            onCloseExchangeLotPosition={handleCloseExchangeLotPosition}
            onLiquidateExchangeLotPositions={handleLiquidateExchangePositions}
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
      </Suspense>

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

      {/* Clean Toast Banner (sits cleanly below top-center contextual prompts, zero overlap!) */}
      {toast && (
        <div
          data-testid="toast-banner"
          className={`fixed left-1/2 -translate-x-1/2 z-[60] bg-[#090d16]/94 border border-cyan-400/45 text-white px-4 py-2 rounded-2xl shadow-2xl text-xs font-medium text-center max-w-[90vw] pointer-events-none ${
            anyOverlayOpen ? 'bottom-6' : 'top-[246px] sm:top-14'
          }`}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
