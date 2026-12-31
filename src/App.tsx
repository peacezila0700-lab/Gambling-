import { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from 'react';
import {
  advanceGameMinute,
  buyAndEatFood,
  createInitialGameState,
  fastTravelToZone,
  loadGameState,
  saveGameState,
  saveGameStateAsync,
  setCityWeather,
  STORAGE_KEY,
  transact,
} from './state/gameState';
import { AiAppProject, EquippedHandItem, GameState, HouseDecorThemeId, LifeOrigin, PlacedFurnitureItem, WeatherType, ZoneId } from './types/game';
import { MainCanvas } from './components/MainCanvas';
import { HUD } from './components/HUD';
import { PerfTelemetryOverlay } from './components/PerfTelemetryOverlay';
import { VectorGPS } from './components/VectorGPS';
import { DrivingTachometer } from './components/DrivingTachometer';
import { MobileTouchControls } from './components/MobileTouchControls';
import { HPatternShifter } from './components/HPatternShifter';
import type { PhoneAppTab } from './components/SmartphoneOS';
import type { CityVenueKind } from './components/CityVenueModal';
import type { Phase4Tab } from './components/Phase4HubModal';
import { BuildCatalogItem, InteriorBuildModal } from './components/InteriorBuildModal';
import type { CareerMiniGameMode } from './components/ActiveCareerModal';
import { StartAppearanceChoice, StartScreenModal } from './components/StartScreenModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { getBagItemDef } from './data/bagItems';

function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  retries = 2
) {
  return lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await importer();
      } catch (err) {
        lastError = err;
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
        }
      }
    }
    throw lastError;
  });
}

const SmartphoneOS = lazyWithRetry(() =>
  import('./components/SmartphoneOS').then((m) => ({ default: m.SmartphoneOS }))
);
const CityVenueModal = lazyWithRetry(() =>
  import('./components/CityVenueModal').then((m) => ({ default: m.CityVenueModal }))
);
const LiveActivityModal = lazyWithRetry(() =>
  import('./components/LiveActivityModal').then((m) => ({ default: m.LiveActivityModal }))
);
const Phase4HubModal = lazyWithRetry(() =>
  import('./components/Phase4HubModal').then((m) => ({ default: m.Phase4HubModal }))
);
const PcDesktopOsApp = lazyWithRetry(() =>
  import('./components/apps/PcDesktopOsApp').then((m) => ({ default: m.PcDesktopOsApp }))
);
const ActiveCareerModal = lazyWithRetry(() =>
  import('./components/ActiveCareerModal').then((m) => ({ default: m.ActiveCareerModal }))
);
const PrisonCourtModal = lazyWithRetry(() =>
  import('./components/PrisonCourtModal').then((m) => ({ default: m.PrisonCourtModal }))
);
const BackpackModal = lazyWithRetry(() =>
  import('./components/BackpackModal').then((m) => ({ default: m.BackpackModal }))
);
import { ThreeSceneController, PlayerPose } from './engine/threeScene';
import { DEFAULT_DYNO_TUNE } from './engine/vehiclePhysics';
import { worldAudio } from './engine/worldAudio';
import { assetLibrary } from './engine/assetLibrary';
import {
  detectRecommendedGraphicsSettings,
  GraphicsSettings,
  saveGraphicsSettings,
} from './engine/rtxPipeline';
import { CityLandmarkAction } from './engine/cityCollisions';
import { computeSmartRoadRoute } from './engine/gpsRouting';
import { MEGA_LANDMARKS } from './engine/megaWorldCore';
import type { PunchHitResult } from './engine/cityEntities';
import {
  clampAndValidateFurnitureMove,
  findSafeFurniturePlacement,
} from './engine/interiorPlacement';
import { CITY_ZONES, WEATHER_LABELS, detectZoneFromPosition } from './data/worldZones';
import {
  getVehicleStockBaseSpecs,
  isFactoryEvModel,
  isVehicleElectricPowertrain,
  resolveVehicleBodyStyle,
  VEHICLE_CATALOG,
  VehicleDef,
} from './data/vehicles';
import type { CompanyProductRecord } from './sim/types';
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
import { BitLifeEventModal } from './components/BitLifeEventModal';
import { applyEmotionAction, computePlayerMoodlets } from './systems/moodletsEngine';
import { resolveDramaChoice } from './systems/bitlifeDramaEngine';
import { gainSkillXp, getDrivingPayoutMult } from './systems/skillsSystem';
import {
  advanceExchangeMarketTick,
  computePositionPnlThb,
  evaluateExchangeTriggers,
  findExchangeAsset,
  getExchangeMarketTick,
  getLiveAssetQuote,
  mortgageOwnedProperty,
  mortgageOwnedVehicle,
  redeemMortgagedAsset,
  sellOwnedProperty,
  sellOwnedVehicle,
  transferWebWallet,
} from './sim/exchangeCatalog';
import { applyForCareer, workCareerShift } from './systems/careerSystem';
import {
  computeWorkplaceShiftBonus,
  isPlayerAtWorkplace,
  isWithinShiftHours,
} from './engine/worldIntegration';
import {
  buyFurnitureItem,
  computeNetWorthThb,
  evaluateRetirementEnding,
  financePropertyPurchase,
  payOverdueRent,
  prepayInstallmentLoan,
  rentOrBuyProperty,
  sleepAndAdvanceDay,
  transferCashChecking,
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
  emergencyFuelDelivery,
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
  const [isStartMenuOpen, setIsStartMenuOpen] = useState<boolean>(() => {
    const auto =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('autostart') === '1';
    return !hasSavedOnBoot && !auto;
  });
  const [isEngineExited, setIsEngineExited] = useState<boolean>(false);
  const [isPhoneOpen, setIsPhoneOpen] = useState<boolean>(false);
  const [isBackpackOpen, setIsBackpackOpen] = useState<boolean>(false);
  const [isPcDesktopOpen, setIsPcDesktopOpen] = useState<boolean>(false);
  const [isBuildModeOpen, setIsBuildModeOpen] = useState<boolean>(false);
  const [selectedPlacedId, setSelectedPlacedId] = useState<string | null>(null);
  const [homeDecorTheme, setHomeDecorTheme] = useState<HouseDecorThemeId>('warm_oak');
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
    return (
      window.innerWidth < 768 ||
      window.matchMedia('(pointer: coarse)').matches ||
      window.matchMedia('(any-pointer: coarse)').matches ||
      ('ontouchstart' in window && window.innerWidth < 1100)
    );
  });
  const [toast, setToast] = useState<string | null>(null);
  const [partnerFollows, setPartnerFollows] = useState<boolean>(true);
  const [externalRouteTarget, setExternalRouteTarget] = useState<{
    x: number;
    z: number;
    labelTh: string;
    seq: number;
  } | null>(null);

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
  const savedOutfitBeforeCareerRef = useRef<GameState['outfit'] | null>(null);
  const lastSyncedVehIdRef = useRef<string | null>(null);
  const bgMarketTickRef = useRef(1);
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

  const buildVehicleTuningPayload = useCallback((veh: GameState['vehicles'][number]) => {
    const stockSpecs = getVehicleStockBaseSpecs(veh.modelId, veh.topSpeed);
    return {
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
      engineStage: veh.upgrades.engine,
      turboStage: veh.upgrades.turbo,
      ecuStage: veh.upgrades.ecu,
      coolingStage: veh.upgrades.cooling,
      clutchStage: veh.upgrades.clutch,
      drivetrain: veh.upgrades.drivetrain,
      brakesStage: veh.upgrades.brakes,
      weightStage: veh.upgrades.weight,
      diffType: veh.upgrades.diffType,
      tireCompound: veh.upgrades.tireCompound,
      isEv: isVehicleElectricPowertrain(veh.modelId, veh.upgrades.engineSwap, veh.nameTh),
      hasNosKit: Boolean(veh.upgrades.nos),
      radiatorHealth: veh.radiatorHealth ?? 100,
      dynoTune: veh.upgrades.dynoTune,
      driftAngleKit: Boolean(veh.upgrades.driftAngleKit),
      antiLagPop: Boolean(veh.upgrades.antiLagPop),
      tcsMode: veh.upgrades.tcsMode ?? 'on',
      exhaustFlameColor: veh.upgrades.exhaustFlameColor ?? 'orange',
      forgedInternals: Boolean(veh.upgrades.forgedInternals),
      camStage: veh.upgrades.camStage ?? 0,
      exhaustTune: veh.upgrades.exhaustTune ?? 'street',
      titaniumExhaust: Boolean(veh.upgrades.titaniumExhaust),
      carbonDriveshaft: Boolean(veh.upgrades.carbonDriveshaft),
      bigIntercooler: Boolean(veh.upgrades.bigIntercooler),
      sequentialGearbox: Boolean(veh.upgrades.sequentialGearbox),
      carbonAeroKit: Boolean(veh.upgrades.carbonAeroKit),
      fuelSystemStage: veh.upgrades.fuelSystemStage ?? 0,
      rimStyle: veh.upgrades.rimStyle ?? 'stock',
      stancePreset: veh.upgrades.stancePreset ?? 'street',
      bikeMods: veh.upgrades.bikeMods,
      modelId: veh.modelId,
      evSolidStateBattery: Boolean(veh.upgrades.evSolidStateBattery),
      evCarbonRotor: Boolean(veh.upgrades.evCarbonRotor),
      evTwoSpeedGearbox: Boolean(veh.upgrades.evTwoSpeedGearbox),
      evTorqueVectoring: Boolean(veh.upgrades.evTorqueVectoring),
      evActiveThermalLoop: Boolean(veh.upgrades.evActiveThermalLoop),
      evSoundProfile: veh.upgrades.evSoundProfile ?? 'taycan_sport',
      baseHorsepower: stockSpecs.baseHorsepower,
      baseMassKg: stockSpecs.baseWeightKg,
    };
  }, []);

  const syncVehicleTo3D = useCallback((state: GameState) => {
    const activeVeh =
      state.vehicles.find((v) => v.instanceId === state.activeVehicleInstanceId) ?? state.vehicles[0];
    if (!activeVeh) return;
    const stockSpecs = getVehicleStockBaseSpecs(activeVeh.modelId, activeVeh.topSpeed);
    lastSyncedVehIdRef.current = activeVeh.instanceId;
    threeCtrlRef.current?.setVehicleAppearance(
      activeVeh.colorHex,
      resolveVehicleBodyStyle(activeVeh.modelId, activeVeh.nameTh),
      stockSpecs.baseTopSpeedMs,
      buildVehicleTuningPayload(activeVeh),
      activeVeh.modelId
    );
    threeCtrlRef.current?.setVehicleHealth(activeVeh.health);
    threeCtrlRef.current?.setVehicleFuel(activeVeh.fuel);
    const syncedTireWear = activeVeh.tireWear ?? 100;
    const syncedNos = activeVeh.nosCharge ?? 100;
    threeCtrlRef.current?.setTireWearPct(syncedTireWear);
    threeCtrlRef.current?.setNosCharge(syncedNos);
    poseRef.current = {
      ...poseRef.current,
      tireWearPct: syncedTireWear,
      nosCharge: syncedNos,
    };
    setPose((prev) =>
      prev.tireWearPct === syncedTireWear && prev.nosCharge === syncedNos
        ? prev
        : {
            ...prev,
            tireWearPct: syncedTireWear,
            nosCharge: syncedNos,
          }
    );
  }, [buildVehicleTuningPayload]);

  useEffect(() => {
    document.body.dataset.state = 'playing';
    const handleViewportMode = () => {
      const isNarrowOrTouch =
        window.innerWidth < 768 ||
        window.matchMedia('(pointer: coarse)').matches ||
        window.matchMedia('(any-pointer: coarse)').matches ||
        ('ontouchstart' in window && window.innerWidth < 1100);
      setShowTouchControls(isNarrowOrTouch);
    };
    window.addEventListener('resize', handleViewportMode);
    return () => window.removeEventListener('resize', handleViewportMode);
  }, []);

  // Reactive auto-save throttled to at most once every 4.5s (eliminates 1Hz synchronous localStorage thrashing on mobile!)
  // Explicit transactions and pagehide/visibilitychange/beforeunload flush immediately.
  const lastAutoSaveAtRef = useRef<number>(0);
  useEffect(() => {
    if (document.hidden) return;
    const elapsed = Date.now() - lastAutoSaveAtRef.current;
    const delay = elapsed >= 4500 ? 600 : Math.max(600, 4500 - elapsed);
    const timer = window.setTimeout(() => {
      if (!document.hidden) {
        lastAutoSaveAtRef.current = Date.now();
        saveGameStateAsync(gameStateRef.current);
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [gameState]);

  const lastFlushedSaveMsRef = useRef<number>(0);
  useEffect(() => {
    const flushSave = () => {
      const now = Date.now();
      if (now - lastFlushedSaveMsRef.current < 500) return;
      lastFlushedSaveMsRef.current = now;
      lastAutoSaveAtRef.current = now;
      saveGameState(gameStateRef.current);
    };
    const handleExitOrHide = () => {
      flushSave();
      worldAudio.suspendForBackground();
    };
    const onVisChange = () => {
      if (document.visibilityState === 'hidden') {
        handleExitOrHide();
      } else if (!isRenderPausedRef.current) {
        worldAudio.resumeFromBackground();
      }
    };
    const onPageShow = () => {
      if (document.visibilityState === 'visible' && !isRenderPausedRef.current) {
        worldAudio.resumeFromBackground();
      }
    };
    window.addEventListener('pagehide', handleExitOrHide);
    window.addEventListener('pageshow', onPageShow);
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      flushSave();
      worldAudio.suspendForBackground();
      window.removeEventListener('pagehide', handleExitOrHide);
      window.removeEventListener('pageshow', onPageShow);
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

  const isRenderPausedRef = useRef<boolean>(false);
  useEffect(() => {
    const paused = Boolean(isStartMenuOpen || phase4Tab || cityVenue || isPcDesktopOpen || isBackpackOpen || activeEndingModal);
    isRenderPausedRef.current = paused;
    threeCtrlRef.current?.setRenderPaused(paused);
    // Fully suspend AudioContext on title/ending screens; silence driving loops on other overlays
    // (Garage rev audition can still play explicitly while not hidden/muted).
    worldAudio.setPaused(Boolean(isStartMenuOpen || activeEndingModal));
  }, [isStartMenuOpen, phase4Tab, cityVenue, isPcDesktopOpen, isBackpackOpen, activeEndingModal]);

  const currentPlacedFurniture: PlacedFurnitureItem[] =
    gameState.placedFurniture?.[gameState.currentPropertyId] ?? EMPTY_PLACED_FURNITURE;

  useEffect(() => {
    threeCtrlRef.current?.updateHomeInterior(
      activePropDef.tier,
      gameState.furnitureOwned,
      pcVisualTier,
      currentPlacedFurniture,
      selectedPlacedId,
      activePropDef.propertyId
    );
  }, [activePropDef.tier, activePropDef.propertyId, gameState.furnitureOwned, pcVisualTier, currentPlacedFurniture, selectedPlacedId]);

  useEffect(() => {
    threeCtrlRef.current?.setActiveWalkInHome(activePropDef.propertyId, activePropDef.tier);
  }, [activePropDef.propertyId, activePropDef.tier]);

  useEffect(() => {
    threeCtrlRef.current?.setEquippedHandItem(gameState.equippedHandItem ?? 'none');
  }, [gameState.equippedHandItem]);

  useEffect(() => {
    threeCtrlRef.current?.setOutfitAppearance(
      gameState.outfit,
      gameState.stats.heightCm ?? 175,
      gameState.stats.fitness ?? 50
    );
  }, [gameState.outfit, gameState.stats.heightCm, gameState.stats.fitness]);

  useEffect(() => {
    threeCtrlRef.current?.setWorldCompanions(
      partnerFollows ? gameState.partner?.partnerId ?? null : null,
      gameState.pets ?? [],
      gameState.partner?.affection ?? 50
    );
  }, [partnerFollows, gameState.partner?.partnerId, gameState.partner?.affection, gameState.pets]);

  useEffect(() => {
    threeCtrlRef.current?.setActiveCareerId(gameState.career?.careerId ?? null);
  }, [gameState.career?.careerId]);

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
      if (document.hidden) return;
      const currentPose = poseRef.current;
      setGameState((prev) => {
        let next = advanceGameMinute(prev);
        if (next.minute % 5 === 0) {
          next = coolDownHeat(next, 2);
        }
        if (next.minute % 15 === 0) {
          const stepped = stepSimsNeeds(next.stats, 0.25);
          const nextThirst = next.stats.thirst ?? 85;
          const nextEnergy = Math.max(0, stepped.energy - 0.25);
          let nextHealth = stepped.health;
          if (next.stats.hunger <= 5 || nextThirst <= 5) {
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
              hunger: next.stats.hunger,
              thirst: nextThirst,
              energy: nextEnergy,
              health: nextHealth,
            },
          };
        }
        // Drain fuel / EV battery smoothly while actively driving (skip while 3D loop is paused in modals so
        // fresh tire replacements / repairs in Garage are never overwritten by stale pre-modal pose telemetry!)
        if (!isRenderPausedRef.current && currentPose.inVehicle && currentPose.engineOn) {
          const vehIdx = next.vehicles.findIndex((v) => v.instanceId === next.activeVehicleInstanceId);
          if (vehIdx >= 0) {
            const curVeh = next.vehicles[vehIdx];
            const isEvVeh = isVehicleElectricPowertrain(
              curVeh.modelId,
              curVeh.upgrades.engineSwap,
              curVeh.nameTh
            );
            const rawBurn =
              currentPose.speedKmH > 4
                ? isEvVeh
                  ? Math.max(-0.08, ((Number.isFinite(currentPose.evPowerKw) ? currentPose.evPowerKw : 0) / 750) * 0.16)
                  : 0.06 + (currentPose.speedKmH / 220) * 0.14
                : currentPose.isBurnout
                ? 0.18
                : 0;
            const burn = Number.isFinite(rawBurn) ? rawBurn : 0;
            const safeFuel = Number.isFinite(curVeh.fuel) ? curVeh.fuel : 100;
            const nextFuel = Math.max(0, Math.min(100, safeFuel - burn));
            if (nextFuel !== curVeh.fuel) {
              threeCtrlRef.current?.setVehicleFuel(nextFuel);
            }
            if (nextFuel <= 0 && curVeh.fuel > 0) {
              threeCtrlRef.current?.toggleEngine(false);
              if (!fuelWarnLockRef.current) {
                fuelWarnLockRef.current = true;
                showToast(
                  isEvVeh
                    ? '🔋 แบตเตอรี่ EV หมดเกลี้ยง! กดเรียกรถชาร์จฉุกเฉินด้านบน หรือลงรถ (F) เพื่อเดินไปจุดชาร์จ'
                    : '⛽ น้ำมันหมดถัง! กดเรียกน้ำมันฉุกเฉินด้านบน หรือลงรถ (F) เพื่อเดินไปปั๊มใกล้สุด'
                );
                window.setTimeout(() => {
                  fuelWarnLockRef.current = false;
                }, 5000);
              }
            }
            const isActivelyWearingTires = currentPose.speedKmH > 2 || currentPose.isBurnout;
            const nextTireWear =
              lastSyncedVehIdRef.current === curVeh.instanceId && isActivelyWearingTires
                ? Math.min(curVeh.tireWear ?? 100, Math.round(currentPose.tireWearPct * 10) / 10)
                : (curVeh.tireWear ?? 100);
            const nextVehicles = next.vehicles.map((v, i) =>
              i === vehIdx ? { ...v, fuel: nextFuel, tireWear: nextTireWear } : v
            );
            next = { ...next, vehicles: nextVehicles };
          }
        }
        gameStateRef.current = next;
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
      if (document.hidden) return;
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
          if (arrival.stageAdvanced && arrival.updatedGig) {
            setActiveGig(arrival.updatedGig);
            showToast(arrival.messageTh);
          } else if (arrival.arrived) {
            let finalPaid = arrival.payoutThb;
            setGameState((prev) => {
              const drvMult = getDrivingPayoutMult(prev.skills);
              finalPaid = Math.round(arrival.payoutThb * drvMult);
              const tx = transact(prev, finalPaid, `งานถนน: ${gig.destinationTh}`);
              if (!tx.success) return prev;
              const xpGain = gig.type === 'touge_time_attack' ? 14 : 6;
              return gainSkillXp(tx.state, 'driving', xpGain, 1.0, true).state;
            });
            showToast(`${arrival.messageTh} (รับสุทธิ ฿${finalPaid.toLocaleString('th-TH')} · Driving XP!)`);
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
        const onRoadNow = nextPose.inVehicle ? (nextPose.onRoad ?? false) : false;
        if (nextPose.inVehicle && nextPose.isDrifting && onRoadNow && nextPose.speedKmH >= 32) {
          if (!dtRef.active) {
            dtRef.active = true;
            dtRef.startMs = nowMs;
            dtRef.peakKmH = nextPose.speedKmH;
          } else {
            dtRef.peakKmH = Math.max(dtRef.peakKmH, nextPose.speedKmH);
          }
        } else if (dtRef.active) {
          const durSec = (nowMs - dtRef.startMs) / 1000;
          const validFinish = onRoadNow && nextPose.speedKmH >= 20 && durSec >= 1.0 && dtRef.peakKmH >= 42;
          const rawPayout = validFinish ? Math.min(2500, computeDriftPayout(durSec, dtRef.peakKmH)) : 0;
          dtRef.active = false;
          dtRef.peakKmH = 0;
          if (rawPayout > 0) {
            let finalDrift = rawPayout;
            setGameState((prev) => {
              finalDrift = Math.round(rawPayout * getDrivingPayoutMult(prev.skills));
              const tx = transact(prev, finalDrift, 'โบนัสดริฟต์ซิ่งกลางเมือง');
              if (!tx.success) return prev;
              return gainSkillXp(tx.state, 'driving', 3, 1.0, true).state;
            });
            showToast(`🔥 ดริฟต์บนถนนเนียน (${durSec.toFixed(1)}วิ)! รับเงินสด ฿${finalDrift.toLocaleString('th-TH')} · Driving +3 XP`);
          }
        }
      }
    },
    [showToast]
  );

  const handleUpdateGraphicsSettings = useCallback((next: GraphicsSettings) => {
    setGraphicsSettings(next);
    saveGraphicsSettings(next);
  }, []);

  const handleCleanExitGame = useCallback(() => {
    lastFlushedSaveMsRef.current = Date.now();
    lastAutoSaveAtRef.current = Date.now();
    saveGameState(gameStateRef.current);
    worldAudio.dispose();
    assetLibrary.releaseIdleDecoders();
    threeCtrlRef.current = null;
    setIsEngineExited(true);
  }, []);

  const handleResumeFromExit = useCallback(() => {
    worldAudio.unlock();
    setIsEngineExited(false);
  }, []);

  const handleOpenBackpack = useCallback(() => {
    setIsBackpackOpen(true);
  }, []);

  const handleTeleportLandmark = useCallback(
    (x: number, z: number, labelTh: string, action: CityLandmarkAction, yaw?: number) => {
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
      if (action === 'office') {
        threeCtrlRef.current?.enterVenueInterior('office_floor');
        setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'office_floor' }));
        showToast('💼 เข้าสู่อาคารสำนักงานสาทร–สีลม CBD 3D');
        return;
      }
      if (action === 'restaurant') {
        threeCtrlRef.current?.enterVenueInterior('restaurant_interior');
        setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'restaurant_interior' }));
        showToast('🍽️ เข้าสู่ Thonglor Bistro & Open Kitchen 3D');
        return;
      }
      if (action === 'gym') {
        threeCtrlRef.current?.enterVenueInterior('gym_interior');
        setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'gym_interior' }));
        showToast('🏋️ เข้าสู่ Apex Fitness Club 3D');
        return;
      }
      if (action === 'police') {
        threeCtrlRef.current?.enterVenueInterior('police_station');
        setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'police_station' }));
        showToast('👮 เข้าสู่สถานีตำรวจนครบาลกลางเมือง 3D');
        return;
      }
      if (action === 'tuning') {
        threeCtrlRef.current?.enterVenueInterior('garage_workshop');
        setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'garage_workshop' }));
        showToast('🔧 เข้าสู่อู่แต่งรถ & Dyno Pro 3D — เดินไปที่รถบนแท่นไดโน่หรือโต๊ะช่าง [E]');
        return;
      }
      if (action === 'vehicles') {
        threeCtrlRef.current?.enterVenueInterior('dealership_showroom');
        setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'dealership_showroom' }));
        showToast('🏎️ เข้าสู่โชว์รูมรถหรู 3D — เดินชมรถ 4 คันบนแท่นหมุนแล้วกด [E] ที่เคาน์เตอร์');
        return;
      }
      if (action === 'casino') {
        threeCtrlRef.current?.enterVenueInterior('casino_floor');
        setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'casino_floor' }));
        showToast('🎰 เข้าสู่ Grand Marina VIP Casino 3D — เดินไปโต๊ะเดิมพันหรือแคชเชียร์ [E]');
        return;
      }
      threeCtrlRef.current?.teleportTo(x, z, yaw !== undefined ? yaw : getLandmarkSpawnYaw(action, x));
      const snappedPose = threeCtrlRef.current?.getPose();
      if (snappedPose) {
        poseRef.current = snappedPose;
        setPose(snappedPose);
      } else {
        setPose((p) => ({ ...p, x, z, isIndoors: false, activeVenueInterior: null }));
      }
      showToast(`📍 เดินทางไปยัง ${labelTh} แล้ว`);
    },
    [showToast]
  );

  const hasHelicopter = useMemo(
    () => (gameState.luxuryAssets ?? []).some((a) => a.category === 'jet' || a.assetId.includes('heli')),
    [gameState.luxuryAssets]
  );

  const handleRecoverFlipped = useCallback(() => {
    if (threeCtrlRef.current?.recoverFlippedVehicle()) {
      showToast('🔄 พลิกตั้งล้อกลับมาเรียบร้อยแล้ว!');
    }
  }, [showToast]);

  const handleToggleAudioMute = useCallback(() => {
    setAudioMuted((prev) => {
      const next = !prev;
      worldAudio.setMuted(next);
      return next;
    });
  }, []);

  const handleCycleCamera = useCallback(() => {
    const nextCam = threeCtrlRef.current?.cycleCameraMode();
    if (nextCam) {
      showToast(
        nextCam === 'chase_close'
          ? '🎥 กล้องสปอร์ตใกล้ท้ายรถ (Sport Chase)'
          : nextCam === 'hood'
          ? '🎥 กล้องฝากระโปรงหน้า (Hood Cam)'
          : nextCam === 'cockpit'
          ? '🎥 กล้องห้องโดยสาร + เรือนไมล์ 3D (Cockpit)'
          : nextCam === 'bumper'
          ? '🎥 กล้องกันชนหน้าติดพื้นถนน (Bumper Cam)'
          : '🎥 กล้องติดตามท้ายรถ (Chase Cam)'
      );
    }
  }, [showToast]);

  const handleToggleHeadlights = useCallback(() => {
    const on = threeCtrlRef.current?.toggleHeadlights();
    if (typeof on === 'boolean') {
      showToast(on ? '💡 เปิดไฟหน้าส่องถนนแล้ว' : '💡 ปิดไฟหน้าแล้ว');
    }
  }, [showToast]);

  const handleToggleSignal = useCallback((mode: 'left' | 'right' | 'hazard') => {
    threeCtrlRef.current?.toggleSignal(mode);
  }, []);

  const handleTrafficCollision = useCallback(
    (
      hitPolice: boolean,
      impactDamage?: number,
      fault: 'player' | 'npc' | 'shared' = 'player',
      heatDelta?: number
    ) => {
      setGameState((prev) => {
        const appliedHeat = hitPolice ? 22 : fault === 'player' ? (heatDelta ?? 12) : 0;
        const next = appliedHeat > 0 ? addHeat(prev, appliedHeat) : prev;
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
            : fault === 'npc'
            ? `🚗 รถคันอื่นขับชนคุณ! คุณเป็นฝ่ายถูก (ไม่เพิ่ม Heat) · ตัวถัง -${dmg}%${radCracked ? ' · 🌡️ หม้อน้ำรั่ว!' : ''}`
            : fault === 'shared'
            ? `⚠️ เฉี่ยวชนกันบนถนน (ไม่เพิ่ม Heat) · ตัวถัง -${dmg}%${radCracked ? ' · 🌡️ หม้อน้ำรั่ว!' : ''}`
            : `💥 คุณขับชนรถคันอื่น! ตัวถัง -${dmg}%${radCracked ? ' · 🌡️ หม้อน้ำรั่ว ระวังเครื่องฮีต!' : ` · ค่า Heat +${appliedHeat}`}`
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
          // Hospital ER Respawn on clear CBD Grand Boulevard lane
          const hospitalFee = Math.min(Math.max(0, prev.cashThb), 3500);
          threeCtrlRef.current?.teleportTo(-4.2, 115, Math.PI);
          const cleared = setWantedAndHeat(prev, 0);
          const tx = hospitalFee > 0 ? transact(cleared, -hospitalFee, 'ค่ารักษาฉุกเฉิน ER') : { success: true, state: cleared };
          const settled = tx.success ? tx.state : cleared;
          showToast(`🏥 หมดสติจากอุบัติเหตุ! รถพยาบาลนำส่ง ER โรงพยาบาลกรุงเทพ (-฿${hospitalFee.toLocaleString('th-TH')})`);
          return {
            ...settled,
            vehicles,
            stats: { ...settled.stats, health: 80, injury: 0, energy: 70 },
          };
        }
        if (prev.wantedLevel >= 3 && updatedVeh && updatedVeh.health <= 15) {
          // Busted by Police / SWAT APC -> Warp directly into 3D Prison Cell & open Prison/Bail UI!
          const arrested = arrestPlayer(
            { ...prev, vehicles, stats: { ...prev.stats, injury: nextInjury, health: nextHealth } },
            'ขับรถหลบหนีและปะทะเจ้าหน้าที่ตำรวจ',
            Math.min(5, Math.max(1, prev.wantedLevel)) as 1 | 2 | 3 | 4 | 5
          );
          threeCtrlRef.current?.setWantedLevel(0);
          threeCtrlRef.current?.clearInputs();
          threeCtrlRef.current?.enterVenueInterior('prison_cell');
          const jailedPose = threeCtrlRef.current?.getPose();
          if (jailedPose) {
            poseRef.current = jailedPose;
            setPose(jailedPose);
          } else {
            setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'prison_cell' }));
          }
          setIsCourtModalOpen(true);
          showToast('🚓 ถูกจับกุม! ส่งตัวเข้าห้องขังเรือนจำกลางบางขวาง 3D แล้ว');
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
          threeCtrlRef.current?.teleportTo(-4.2, 115, Math.PI);
          const cleared = setWantedAndHeat(prev, 0);
          const tx = hospitalFee > 0 ? transact(cleared, -hospitalFee, 'ค่ารักษาฉุกเฉิน ER') : { success: true, state: cleared };
          const settled = tx.success ? tx.state : cleared;
          showToast(
            `🏥 ตกจากที่สูงจนหมดสติ! รถพยาบาลนำส่ง ER โรงพยาบาลกรุงเทพ (-฿${hospitalFee.toLocaleString('th-TH')})`
          );
          return {
            ...settled,
            stats: { ...settled.stats, health: 80, injury: 0, energy: 70 },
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
      const isEvVeh = isVehicleElectricPowertrain(
        activeVeh.modelId,
        activeVeh.upgrades.engineSwap,
        activeVeh.nameTh
      );
      showToast(
        isEvVeh
          ? '🔋 แบตเตอรี่ EV หมด! กดเรียกรถชาร์จฉุกเฉินด้านบนจอ หรือนำทางไปจุดชาร์จ EV ก่อนออกตัว'
          : '⛽ น้ำมันหมดถัง! สตาร์ทไม่ติด — กดเรียกน้ำมันฉุกเฉินด้านบนจอ เพื่อเติมสำรองขับต่อ'
      );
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

  const handleSetGear = useCallback((gear: -1 | 0 | 1 | 2 | 3 | 4 | 5 | 6) => {
    threeCtrlRef.current?.setGear(gear);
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

  const handleTransferChecking = (amount: number, mode: 'deposit' | 'withdraw') => {
    setGameState((prev) => {
      const res = transferCashChecking(prev, amount, mode);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handlePayOverdueRent = () => {
    setGameState((prev) => {
      const res = payOverdueRent(prev);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleExecuteEmotionAction = (actionId: string) => {
    setGameState((prev) => {
      const res = applyEmotionAction(prev, actionId);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handleResolveDramaChoice = (choiceId: string) => {
    setGameState((prev) => {
      const res = resolveDramaChoice(prev, choiceId);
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
      if (!res.success || !prev.career) {
        showToast(res.message);
        return res.success ? res.state : prev;
      }
      const pPos = threeCtrlRef.current?.getPose();
      const prox = pPos
        ? isPlayerAtWorkplace(prev.career.careerId, pPos.x, pPos.z)
        : null;
      const inShift = prox ? isWithinShiftHours(prox.workplace, prev.hour) : false;
      const bonus = computeWorkplaceShiftBonus(Boolean(prox?.atWorkplace), inShift);
      if (bonus.payMultiplier > 1 && res.state.career) {
        const extraPay = Math.round(
          (res.state.career.monthlySalaryThb / 22) * (bonus.payMultiplier - 1)
        );
        const tx = transact(res.state, extraPay, bonus.reasonTh);
        const nextState = tx.success
          ? {
              ...tx.state,
              career: {
                ...tx.state.career!,
                performance: Math.min(100, tx.state.career!.performance + bonus.bonusPerf),
              },
            }
          : res.state;
        showToast(`${res.message} · ${bonus.reasonTh} (+฿${extraPay.toLocaleString('th-TH')})`);
        return nextState;
      }
      showToast(res.message);
      return res.state;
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
  const handleGarageAction = (
    action: GarageFullSpecAction
  ): { success: boolean; message: string } => {
    const res = upgradeVehicleFullSpec(gameStateRef.current, action);
    showToast(res.message);
    if (res.success) {
      gameStateRef.current = res.state;
      setGameState(res.state);
      if (action.kind === 'repair' || action.kind === 'emergency_tow') {
        threeCtrlRef.current?.repairVehicleDeformation();
        if (poseRef.current.hydrolocked) {
          threeCtrlRef.current?.teleportTo(-4.2, 115, Math.PI);
        }
      }
      syncVehicleTo3D(res.state);
    }
    return { success: res.success, message: res.message };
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

  const handleRouteNearestGasStation = useCallback(() => {
    const px = poseRef.current.x;
    const pz = poseRef.current.z;
    const stations = MEGA_LANDMARKS.filter((lm) => lm.action === 'gas_station');
    if (stations.length === 0) return;
    let best = stations[0];
    let bestDist = Infinity;
    for (const st of stations) {
      const d = Math.hypot(st.x - px, st.z - pz);
      if (d < bestDist) {
        bestDist = d;
        best = st;
      }
    }
    setExternalRouteTarget({ x: best.x, z: best.z, labelTh: best.nameTh, seq: Date.now() });
    const plan = computeSmartRoadRoute(px, pz, best.x, best.z, poseRef.current.heading);
    threeCtrlRef.current?.setGpsRoute(plan.waypoints);
    showToast(`📍 ปักหมุดนำทางไป ${best.nameTh} (${(plan.totalDistanceM / 1000).toFixed(2)} กม.)`);
  }, [showToast]);

  const handleEmergencyFuelDelivery = useCallback(() => {
    const res = emergencyFuelDelivery(gameStateRef.current);
    showToast(res.message);
    if (res.success) {
      gameStateRef.current = res.state;
      setGameState(res.state);
      const nextVeh =
        res.state.vehicles.find((v) => v.instanceId === res.state.activeVehicleInstanceId) ??
        res.state.vehicles[0];
      if (nextVeh) {
        threeCtrlRef.current?.setVehicleFuel(nextVeh.fuel);
        threeCtrlRef.current?.toggleEngine(true);
      }
      fuelWarnLockRef.current = false;
      handleRouteNearestGasStation();
    }
  }, [handleRouteNearestGasStation, showToast]);

  const handleEatFood = (foodId: string) => {
    setGameState((prev) => {
      const res = buyAndEatFood(prev, foodId);
      showToast(res.message);
      return res.success ? res.state : prev;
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

  const handleFinanceProperty = (propertyId: string) => {
    setGameState((prev) => {
      const res = financePropertyPurchase(prev, propertyId, 0.2, 36);
      showToast(res.message);
      return res.success ? res.state : prev;
    });
  };

  const handlePrepayLoan = (loanId: string, amountThb: number) => {
    setGameState((prev) => {
      const res = prepayInstallmentLoan(prev, loanId, amountThb);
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
    const prevEarned = gameStateRef.current.ledger.totalEarnedThb;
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
      bankrupt: marketRes.game.endingType === 'loan_shark_exec' ? marketRes.game.bankrupt : false,
      pendingOrders,
      ownedOutfits,
      stats: stepSimsNeeds(
        { ...marketRes.game.stats, thirst: Math.max(15, (marketRes.game.stats.thirst ?? 80) - 10) },
        2
      ),
    };
    const empireRes = tickInvestmentEmpireDay(withBase);
    const debtRes =
      withBase.endingType === 'loan_shark_exec'
        ? { nextState: empireRes.nextState, headlineTh: null }
        : advanceDebtEscalation(empireRes.nextState);
    const prevTax = debtRes.nextState.taxState ?? {
      accruedIncomeThb: 0,
      accruedTradingGainThb: 0,
      deductionsThb: 0,
      lastFiledDay: 1,
      unpaidPenaltyThb: 0,
      totalFiledCount: 0,
    };
    const dailyIncomeGain = Math.max(0, debtRes.nextState.ledger.totalEarnedThb - prevEarned);
    const nextAccruedIncome = prevTax.accruedIncomeThb + dailyIncomeGain;
    const overdueDays = debtRes.nextState.day - prevTax.lastFiledDay;
    const nextPenalty =
      overdueDays >= 14 && nextAccruedIncome > 150_000
        ? prevTax.unpaidPenaltyThb + Math.round(nextAccruedIncome * 0.004)
        : prevTax.unpaidPenaltyThb;
    const finalGame: GameState = {
      ...debtRes.nextState,
      taxState: {
        ...prevTax,
        accruedIncomeThb: nextAccruedIncome,
        unpaidPenaltyThb: nextPenalty,
      },
    };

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
      const tx = transact(prev, -item.priceThb, `ซื้อเฟอร์นิเจอร์จัดวาง ${item.nameTh}`);
      if (!tx.success) {
        showToast(tx.message);
        return prev;
      }
      setSelectedPlacedId(newItem.id);
      showToast(`🏠 วาง "${item.nameTh}" ในพื้นที่ว่าง (${spot.x.toFixed(1)}, ${spot.z.toFixed(1)}) แล้ว!`);
      return {
        ...tx.state,
        placedFurniture: {
          ...(tx.state.placedFurniture ?? {}),
          [tx.state.currentPropertyId]: [...existing, newItem],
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
      const tx = transact(prev, refund, `ขายคืนเฟอร์นิเจอร์ ${target.nameTh}`);
      if (!tx.success) return prev;
      if (selectedPlacedId === id) setSelectedPlacedId(null);
      showToast(`ขายคืน ${target.nameTh} รับเงิน +฿${refund.toLocaleString('en-US')}`);
      return {
        ...tx.state,
        placedFurniture: {
          ...(tx.state.placedFurniture ?? {}),
          [tx.state.currentPropertyId]: list.filter((p) => p.id !== id),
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
        const tx = transact(prev, -120, 'ซื้อวัตถุดิบทำอาหารกินเอง');
        if (!tx.success) {
          showToast('เงินสดไม่พอซื้อวัตถุดิบ (฿120)');
          return prev;
        }
        threeCtrlRef.current?.triggerPlayerActionAnim('cook', 2.4);
        showToast('🍳 ทำอาหารกินเองในครัว! อิ่มท้อง +38%');
        return {
          ...tx.state,
          stats: { ...tx.state.stats, hunger: Math.min(100, tx.state.stats.hunger + 38), fun: Math.min(100, (tx.state.stats.fun ?? 75) + 8) },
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
      const tx = transact(prev, -18000, 'ซื้อชุด OBD-II Hotwire Kit');
      if (!tx.success) {
        showToast('เงินสดไม่พอซื้อชุด OBD-II Hotwire Kit (฿18,000)');
        return prev;
      }
      showToast('🔓 ซื้อชุด Hotwire Kit แล้ว! เดินเข้าใกล้รถ NPC บนถนนแล้วกด H เพื่อขโมยรถ');
      return { ...tx.state, hotwireKitOwned: true };
    });
  };
  const handleLaunderCash = (amountThb: number, channel: 'sme_front' | 'crypto_mixer') => {
    setGameState((prev) => {
      const res = launderDirtyCash(prev, amountThb, channel);
      showToast(res.messageTh);
      return res.ok ? res.nextState : prev;
    });
  };

  const restoreOutfitAfterCareer = useCallback(() => {
    const saved = savedOutfitBeforeCareerRef.current;
    if (!saved) return;
    savedOutfitBeforeCareerRef.current = null;
    setGameState((prev) => {
      threeCtrlRef.current?.setOutfitAppearance(saved, prev.stats.heightCm ?? 175, prev.stats.fitness ?? 55);
      return { ...prev, outfit: saved };
    });
  }, []);

  const handleStartActiveCareer = (kind: ActiveCareerKind) => {
    setIsPhoneOpen(false);
    // Save player outfit before equipping career uniform visually on 3D character
    if (!savedOutfitBeforeCareerRef.current) {
      savedOutfitBeforeCareerRef.current = gameState.outfit;
    }
    const uniformStyle =
      kind === 'rider' ? 'Delivery Rider' : kind === 'chef' ? 'Chef Kitchen' : kind === 'ceo' ? 'CEO Suit' : gameState.outfit.styleTag;
    const nextOutfit = { ...gameState.outfit, styleTag: uniformStyle };
    setGameState((prev) => ({ ...prev, outfit: nextOutfit }));
    threeCtrlRef.current?.setOutfitAppearance(nextOutfit, gameState.stats.heightCm ?? 175, gameState.stats.fitness ?? 55);
    setActiveCareerMode(kind);
  };

  const handleCompleteCareerMiniGame = (mode: CareerMiniGameMode, scorePct: number, success: boolean) => {
    setActiveCareerMode(null);
    restoreOutfitAfterCareer();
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
      if (res.ok && res.nextState.inPrisonDays === 0) {
        const ctrl = threeCtrlRef.current;
        ctrl?.exitHomeInterior();
        ctrl?.teleportTo(-4.2, 115, Math.PI);
        const restoredVehicles = res.nextState.vehicles.map((v) =>
          v.instanceId === res.nextState.activeVehicleInstanceId && v.health < 45
            ? { ...v, health: 45 }
            : v
        );
        const activeAfter = restoredVehicles.find((v) => v.instanceId === res.nextState.activeVehicleInstanceId);
        if (activeAfter) ctrl?.setVehicleHealth(activeAfter.health);
        const nextPose = ctrl?.getPose();
        if (nextPose) {
          poseRef.current = nextPose;
          setPose(nextPose);
        } else {
          setPose((p) => ({ ...p, isIndoors: false, activeVenueInterior: null }));
        }
        setIsCourtModalOpen(false);
        return { ...res.nextState, vehicles: restoredVehicles };
      }
      return res.nextState;
    });
  };

  const handlePrisonActivity = (activity: 'work' | 'gym' | 'library' | 'rest') => {
    setGameState((prev) => {
      const res = stepPrisonDay(prev, activity);
      showToast(res.messageTh);
      if (res.released) {
        const ctrl = threeCtrlRef.current;
        ctrl?.exitHomeInterior();
        ctrl?.teleportTo(-4.2, 115, Math.PI);
        const restoredVehicles = res.nextState.vehicles.map((v) =>
          v.instanceId === res.nextState.activeVehicleInstanceId && v.health < 45
            ? { ...v, health: 45 }
            : v
        );
        const activeAfter = restoredVehicles.find((v) => v.instanceId === res.nextState.activeVehicleInstanceId);
        if (activeAfter) ctrl?.setVehicleHealth(activeAfter.health);
        const nextPose = ctrl?.getPose();
        if (nextPose) {
          poseRef.current = nextPose;
          setPose(nextPose);
        } else {
          setPose((p) => ({ ...p, isIndoors: false, activeVenueInterior: null }));
        }
        setIsCourtModalOpen(false);
        return { ...res.nextState, vehicles: restoredVehicles };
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
      stopLossUsd?: number;
      takeProfitUsd?: number;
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
        stopLossUsd: payload.stopLossUsd,
        takeProfitUsd: payload.takeProfitUsd,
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
    (positionId: string, markPriceUsd: number, reason: 'manual' | 'tp' | 'sl' = 'manual') => {
      const prev = gameStateRef.current;
      const pos = (prev.exchangePositions ?? []).find((p) => p.positionId === positionId);
      if (!pos) return;
      const pnlThb = computePositionPnlThb(pos, markPriceUsd);
      const closingNotionalThb = markPriceUsd * pos.lots * pos.contractUnits * 35;
      const closingFeeThb = Math.max(5, Math.round(closingNotionalThb * 0.0004));
      const netPnlThb = pnlThb - closingFeeThb;
      const payoutThb = Math.max(0, pos.marginThb + netPnlThb);
      const nextEx = (prev.exchangeWalletThb ?? 0) + payoutThb;
      const next: GameState = {
        ...prev,
        exchangeWalletThb: nextEx,
        exchangePositions: (prev.exchangePositions ?? []).filter((p) => p.positionId !== positionId),
      };
      gameStateRef.current = next;
      setGameState(next);
      saveGameState(next);
      const prefix =
        reason === 'tp' ? '🎯 Take-Profit' : reason === 'sl' ? '🛡️ Stop-Loss' : '💰 ปิดออเดอร์';
      showToast(
        `${prefix} ${pos.symbol} (${pnlThb >= 0 ? '+' : ''}฿${pnlThb.toLocaleString('th-TH')}) เข้าเว็บ SiamExPro แล้ว`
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
      saveGameState(res.game);
    },
    [showToast]
  );

  const handleTickMarketNow = useCallback(() => {
    const ticked = tickPhase4Markets(gameStateRef.current, financeStateRef.current);
    gameStateRef.current = ticked.game;
    financeStateRef.current = ticked.fin;
    setGameState(ticked.game);
    setFinanceState(ticked.fin);
    saveGameState(ticked.game);
    showToast(ticked.newsNoteTh ?? '📊 ปิดแท่งเทียนรอบใหม่ & อัปเดตราคาตลาดเรียบร้อย');
  }, [showToast]);

  const handleLiveQuoteTick = useCallback(() => {
    const ticked = tickPhase4LiveQuote(gameStateRef.current, financeStateRef.current);
    if (ticked.game !== gameStateRef.current) {
      gameStateRef.current = ticked.game;
      setGameState(ticked.game);
      saveGameState(ticked.game);
    }
    financeStateRef.current = ticked.fin;
    setFinanceState(ticked.fin);
    if (ticked.flashNoteTh) {
      showToast(ticked.flashNoteTh);
    }
  }, [showToast]);

  const handleClaimDesignedCar = useCallback(
    (product: CompanyProductRecord, brandSymbol: string) => {
      if (!product.carBlueprint) return;
      const bp = product.carBlueprint;
      const instanceId = `ceo_car_${product.id}`;
      const bodyToModel: Record<typeof bp.bodyStyle, string> = {
        supercar: 'italian_super',
        coupe: 'porsche_gt3',
        ev_sedan: 'ev_plaid',
        sedan: 'euro_gt',
        suv: 'ev_suv_flagship',
        pickup: 'city_pickup',
        compact: 'civic_fl5',
      };
      const baseModelId = bodyToModel[bp.bodyStyle] ?? 'italian_super';
      const newCar: GameState['vehicles'][number] = {
        instanceId,
        modelId: baseModelId,
        nameTh: `${product.nameTh} (${brandSymbol} CEO Edition)`,
        colorHex: bp.colorHex,
        topSpeed: bp.topSpeed,
        fuel: 100,
        health: 100,
        tireWear: 100,
        radiatorHealth: 100,
        nosCharge: bp.fuelType === 'ev' ? 0 : 100,
        hasEvBatteryPack: bp.fuelType === 'ev',
        stolen: false,
        upgrades: {
          engine: bp.horsepower >= 900 ? 4 : bp.horsepower >= 600 ? 3 : 2,
          turbo: bp.fuelType === 'ev' ? 0 : bp.horsepower >= 800 ? 4 : 2,
          ecu: 3,
          cooling: 3,
          clutch: 3,
          drivetrain: bp.drivetrain,
          brakes: 3,
          armor: 2,
          weight: bp.weightKg <= 1450 ? 3 : 2,
          nos: bp.fuelType !== 'ev',
          rims: 'forged_gold',
          suspension: 3,
          widebody: bp.bodyStyle === 'supercar' || bp.bodyStyle === 'coupe',
          spoiler: bp.downforce >= 60,
          frontSplitter: bp.downforce >= 65,
          rearDiffuser: bp.downforce >= 70,
          tireCompound: bp.downforce >= 70 ? 'semi_slick' : 'sport',
          engineSwap:
            bp.fuelType === 'ev'
              ? 'ev_tri_motor'
              : bp.horsepower >= 1000
              ? 'v12_svj'
              : 'v8_biturbo',
          forgedInternals: bp.horsepower >= 800,
          camStage: bp.horsepower >= 900 ? 3 : 2,
          exhaustTune: bp.fuelType === 'ev' ? 'street' : 'antilag',
        },
      };
      setGameState((prev) => {
        const nextVehicles = [newCar, ...prev.vehicles.filter((v) => v.instanceId !== instanceId)];
        const next: GameState = {
          ...prev,
          vehicles: nextVehicles,
          activeVehicleInstanceId: instanceId,
        };
        gameStateRef.current = next;
        syncVehicleTo3D(next);
        return next;
      });
      showToast(`🏎️ เบิกรถต้นแบบ "${product.nameTh}" (${bp.horsepower} HP) เข้าโรงรถ 3D พร้อมขับแล้ว!`);
    },
    [showToast, syncVehicleTo3D]
  );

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
      const tx = transact(prev, -priceThb, `เช็คอินโรงแรม ${tier}`);
      if (!tx.success) {
        showToast(`🏨 เงินสดไม่พอเช็คอิน (ต้องใช้ ฿${priceThb.toLocaleString('th-TH')})`);
        return prev;
      }
      const baseRestored = {
        ...tx.state.stats,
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
              reputation: Math.min(100, tx.state.stats.reputation + 4),
            }
          : tier === 'executive'
          ? {
              ...baseRestored,
              hunger: 100,
              thirst: 100,
              bladder: 100,
              hygiene: 100,
              fun: 100,
              happiness: Math.min(100, tx.state.stats.happiness + 20),
            }
          : {
              ...baseRestored,
              happiness: Math.min(100, tx.state.stats.happiness + 10),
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
        ...tx.state,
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

  const handleToggleNeutral = useCallback(() => {
    const isNeutral = threeCtrlRef.current?.toggleNeutralGear();
    if (typeof isNeutral === 'boolean') {
      showToast(
        isNeutral
          ? '🔥 เข้าเกียร์ว่าง (N) — กดคันเร่งเบิ้ลเครื่อง/ฟังเสียงท่อได้เลย!'
          : '⚙️ กลับเข้าเกียร์ขับขี่ปกติแล้ว'
      );
    }
  }, [showToast]);

  const handleUseBagItem = useCallback((itemId: string) => {
    const def = getBagItemDef(itemId);
    if (!def) return;
    setGameState((prev) => {
      const existing = (prev.inventory ?? []).find((it) => it.itemId === itemId && it.qty > 0);
      if (!existing) {
        showToast('ไม่พบไอเทมนี้ในกระเป๋า');
        return prev;
      }
      const nextInventory = (prev.inventory ?? [])
        .map((it) => (it.itemId === itemId ? { ...it, qty: it.qty - 1 } : it))
        .filter((it) => it.qty > 0);
      const eff = def.effects ?? {};
      const clamp100 = (v: number) => Math.max(0, Math.min(100, v));
      showToast(`${def.icon} ใช้ ${def.nameTh} เรียบร้อย!`);
      return {
        ...prev,
        inventory: nextInventory,
        stats: {
          ...prev.stats,
          health: clamp100(prev.stats.health + (eff.health ?? 0)),
          energy: clamp100(prev.stats.energy + (eff.energy ?? 0)),
          hunger: clamp100(prev.stats.hunger + (eff.hunger ?? 0)),
          thirst: clamp100((prev.stats.thirst ?? 80) + (eff.thirst ?? 0)),
          stress: clamp100(prev.stats.stress + (eff.stress ?? 0)),
          happiness: clamp100(prev.stats.happiness + (eff.happiness ?? 0)),
          injury: clamp100(prev.stats.injury + (eff.injury ?? 0)),
        },
      };
    });
  }, [showToast]);

  const handleBuyBagItem = useCallback((itemId: string, qty: number) => {
    const def = getBagItemDef(itemId);
    if (!def || qty <= 0) return;
    const totalCost = def.priceThb * qty;
    setGameState((prev) => {
      if (prev.cashThb < totalCost) {
        showToast(`เงินสดไม่พอ (ต้องการ ฿${totalCost.toLocaleString('th-TH')})`);
        return prev;
      }
      const tx = transact(prev, -totalCost, `ซื้อ ${def.nameTh} x${qty} ใส่กระเป๋า`);
      if (!tx.success) {
        showToast(tx.message ?? 'ชำระเงินไม่สำเร็จ');
        return prev;
      }
      const inv = [...(tx.state.inventory ?? [])];
      const idx = inv.findIndex((it) => it.itemId === def.itemId);
      if (idx >= 0) {
        inv[idx] = { ...inv[idx], qty: inv[idx].qty + qty };
      } else {
        inv.push({
          itemId: def.itemId,
          nameTh: def.nameTh,
          category: def.category,
          qty,
          valueThb: def.priceThb,
        });
      }
      showToast(`🎒 เก็บ ${def.icon} ${def.nameTh} x${qty} ลงกระเป๋าแล้ว (-฿${totalCost.toLocaleString('th-TH')})`);
      return { ...tx.state, inventory: inv };
    });
  }, [showToast]);

  const handleEquipHandItem = useCallback((item: EquippedHandItem) => {
    setGameState((prev) => ({ ...prev, equippedHandItem: item }));
    threeCtrlRef.current?.setEquippedHandItem(item);
    const labelMap: Record<EquippedHandItem, string> = {
      none: 'เก็บของลงกระเป๋า (มือเปล่า)',
      tablet: '📟 ถือ SiamPad Pro 13" ในมือ 3D',
      bat: '🏏 ถือไม้เบสบอลในมือขวา 3D',
      taser: '⚡ ถือเครื่องช็อตไฟฟ้าในมือขวา 3D',
      katana: '⚔️ ถือดาบคาตานะในมือขวา 3D',
      pistol: '🔫 ถือปืนพกคอมแพคในมือขวา 3D',
    };
    showToast(labelMap[item]);
  }, [showToast]);

  const handleToggleInstallApp = useCallback((appId: string) => {
    setGameState((prev) => {
      const current = prev.installedApps ?? ['stocks', 'bonds', 'tax', 'sasom', 'social'];
      const has = current.includes(appId);
      const next = has ? current.filter((id) => id !== appId) : [...current, appId];
      showToast(has ? '🗑️ ถอนการติดตั้งแอปออกจากมือถือแล้ว' : '📲 ติดตั้งแอปลงมือถือเรียบร้อย! เปิดจากหน้าจอโฮมได้เลย');
      return { ...prev, installedApps: next };
    });
  }, [showToast]);

  const handleFileTax = useCallback((totalDueThb: number) => {
    setGameState((prev) => {
      if (totalDueThb > 0 && prev.cashThb < totalDueThb) {
        showToast(`เงินสดไม่พอชำระภาษี ฿${totalDueThb.toLocaleString('th-TH')}`);
        return prev;
      }
      const tx = totalDueThb > 0
        ? transact(prev, -totalDueThb, 'ชำระภาษีเงินได้บุคคลธรรมดา (ภ.ง.ด.90/91)')
        : { success: true, state: prev };
      if (!tx.success) {
        showToast('ชำระภาษีไม่สำเร็จ');
        return prev;
      }
      const curTax = tx.state.taxState ?? {
        accruedIncomeThb: 0,
        accruedTradingGainThb: 0,
        deductionsThb: 0,
        lastFiledDay: 1,
        unpaidPenaltyThb: 0,
        totalFiledCount: 0,
      };
      showToast(
        totalDueThb > 0
          ? `🧾 ยื่นแบบ ภ.ง.ด.90 สำเร็จ! ชำระภาษี ฿${totalDueThb.toLocaleString('th-TH')} (เครดิตบูโร +15)`
          : '🧾 ยื่นแบบ ภ.ง.ด.90 สำเร็จ! (รายได้อยู่ในเกณฑ์ยกเว้นภาษี)'
      );
      return {
        ...tx.state,
        bank: {
          ...tx.state.bank,
          creditScore: Math.min(850, (tx.state.bank.creditScore ?? 680) + 15),
        },
        ledger: {
          ...tx.state.ledger,
          totalTaxPaidThb: tx.state.ledger.totalTaxPaidThb + totalDueThb,
        },
        taxState: {
          ...curTax,
          accruedIncomeThb: 0,
          accruedTradingGainThb: 0,
          unpaidPenaltyThb: 0,
          lastFiledDay: tx.state.day,
          totalFiledCount: curTax.totalFiledCount + 1,
        },
      };
    });
  }, [showToast]);

  const handleBuyTaxDeduction = useCallback((_productId: string, costThb: number, deductionBonusThb: number, nameTh: string) => {
    setGameState((prev) => {
      if (prev.cashThb < costThb) {
        showToast(`เงินสดไม่พอซื้อสิทธิลดหย่อน (${nameTh})`);
        return prev;
      }
      const tx = transact(prev, -costThb, `ซื้อสิทธิลดหย่อนภาษี: ${nameTh}`);
      if (!tx.success) return prev;
      const curTax = tx.state.taxState ?? {
        accruedIncomeThb: 0,
        accruedTradingGainThb: 0,
        deductionsThb: 0,
        lastFiledDay: 1,
        unpaidPenaltyThb: 0,
        totalFiledCount: 0,
      };
      showToast(`✅ ซื้อ ${nameTh} สำเร็จ! สิทธิลดหย่อนเพิ่ม +฿${deductionBonusThb.toLocaleString('th-TH')}`);
      return {
        ...tx.state,
        taxState: {
          ...curTax,
          deductionsThb: curTax.deductionsThb + deductionBonusThb,
        },
      };
    });
  }, [showToast]);

  // High-rise units (dorm / apartment / condo / penthouse) ride straight UP into their own elevated 3D interior overlooking Bangkok!
  const isHighRiseProperty = (prop: { propertyId: string; tier: string }) =>
    !prop.propertyId.includes('townhome') &&
    !prop.propertyId.includes('house') &&
    (prop.tier === 'dorm' || prop.tier === 'apartment' || prop.tier === 'condo' || prop.tier === 'luxury_condo');

  const handleToggleHome = useCallback(() => {
    if (gameStateRef.current.inPrisonDays > 0) {
      setIsCourtModalOpen(true);
      showToast(`⛓️ ยังเหลือโทษจำคุก ${gameStateRef.current.inPrisonDays} วัน — ยื่นประกันตัวหรือทำกิจวัตรลดโทษในเมนูเรือนจำ`);
      return;
    }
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
    } else if (isHighRiseProperty(activePropDef)) {
      vehInputRef.current = { steer: 0, throttle: 0, brake: false, nos: false };
      footInputRef.current = { moveX: 0, moveY: 0, sprint: false, jump: false };
      ctrl.clearInputs();
      ctrl.enterHomeInterior(
        activePropDef.tier,
        gameStateRef.current.furnitureOwned,
        pcVisualTier,
        currentPlacedFurniture,
        activePropDef.propertyId
      );
      const nextPose = ctrl.getPose();
      poseRef.current = nextPose;
      setPose(nextPose);
      setIsPhoneOpen(false);
      setCityVenue(null);
      showToast(`🏙️ ขึ้นลิฟต์เข้าสู่ "${activePropDef.nameTh}" แล้ว! (ไม่มีสนามหญ้า/โรงรถหน้าห้อง ชมวิวตึกกรุงเทพฯ จากกระจกห้องจริง)`);
    } else {
      vehInputRef.current = { steer: 0, throttle: 0, brake: false, nos: false };
      footInputRef.current = { moveX: 0, moveY: 0, sprint: false, jump: false };
      ctrl.clearInputs();
      ctrl.teleportToHomeDriveway(activePropDef.propertyId, activePropDef.tier);
      const nextPose = ctrl.getPose();
      poseRef.current = nextPose;
      setPose(nextPose);
      setIsPhoneOpen(false);
      setCityVenue(null);
      showToast(`🏠 มาถึงหน้าบ้าน "${activePropDef.nameTh}" แล้ว! จอดรถหน้าบ้านและเดินทะลุประตูกระจกเข้าบ้านจริงได้เลย`);
    }
  }, [activePropDef, currentPlacedFurniture, pcVisualTier, showToast]);

  const handleEnterHomeFromPhone = () => {
    if (gameStateRef.current.inPrisonDays > 0) {
      setIsPhoneOpen(false);
      setIsCourtModalOpen(true);
      showToast(`⛓️ กำลังรับโทษในเรือนจำ (${gameStateRef.current.inPrisonDays} วัน) ไม่สามารถวาร์ปกลับบ้านได้`);
      return;
    }
    const ctrl = threeCtrlRef.current;
    if (!ctrl) return;
    vehInputRef.current = { steer: 0, throttle: 0, brake: false, nos: false };
    footInputRef.current = { moveX: 0, moveY: 0, sprint: false, jump: false };
    ctrl.clearInputs();
    if (isHighRiseProperty(activePropDef)) {
      ctrl.enterHomeInterior(
        activePropDef.tier,
        gameStateRef.current.furnitureOwned,
        pcVisualTier,
        currentPlacedFurniture,
        activePropDef.propertyId
      );
      showToast(`🏙️ ขึ้นลิฟต์เข้าห้อง: ${activePropDef.nameTh} — ชมวิวเมืองมุมสูงผ่านกระจกจริง!`);
    } else {
      ctrl.teleportToHomeDriveway(activePropDef.propertyId, activePropDef.tier);
      showToast(`🏠 กลับถึงลานจอดหน้าบ้าน: ${activePropDef.nameTh} (เดินเข้าประตูกระจกได้เลย!)`);
    }
    const nextPose = ctrl.getPose();
    poseRef.current = nextPose;
    setPose(nextPose);
    setIsPhoneOpen(false);
  };

  // Fast Travel & Landmark Teleport
  const handleFastTravel = (targetZone: ZoneId, mode: 'taxi' | 'helicopter' = 'taxi') => {
    if (gameStateRef.current.inPrisonDays > 0) {
      setIsCourtModalOpen(true);
      showToast(`⛓️ กำลังติดคุก (${gameStateRef.current.inPrisonDays} วัน) — ไม่สามารถเรียกรถ/วาร์ปออกจากเรือนจำได้`);
      return;
    }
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
      } else if (action === 'bank') {
        setPhoneTab('bank');
        setIsPhoneOpen(true);
      } else if (action === 'casino') {
        threeCtrlRef.current?.enterVenueInterior('casino_floor');
        setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'casino_floor' }));
        showToast('🎰 เข้าสู่ Grand Marina VIP Casino 3D — เดินไปโต๊ะเดิมพันหรือแคชเชียร์ [E]');
      } else if (action === 'trading') {
        setPhase4Tab('stocks');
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
      } else if (action === 'office') {
        threeCtrlRef.current?.enterVenueInterior('office_floor');
        setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'office_floor' }));
        showToast('💼 เข้าสู่ออฟฟิศสาทร CBD — เดินไปที่โต๊ะทำงาน [E] เพื่อเข้ากะ');
      } else if (action === 'restaurant') {
        threeCtrlRef.current?.enterVenueInterior('restaurant_interior');
        setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'restaurant_interior' }));
        showToast('🍽️ เข้าสู่ Thonglor Bistro — เลือกโต๊ะดินเนอร์หรือครัวเปิดได้เลย');
      } else if (action === 'gym') {
        threeCtrlRef.current?.enterVenueInterior('gym_interior');
        setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'gym_interior' }));
        showToast('🏋️ เข้าสู่ Apex Fitness Club — กด [E] เพื่อออกกำลังกาย');
      } else if (action === 'police') {
        threeCtrlRef.current?.enterVenueInterior('police_station');
        setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'police_station' }));
        showToast('👮 เข้าสู่สถานีตำรวจนครบาล — ติดต่อเคาน์เตอร์ร้อยเวร [E]');
      } else if (action === 'airport') {
        threeCtrlRef.current?.teleportTo(-640, -9600, 0);
        showToast('✈️ ท่าอากาศยานนานาชาติ (North Airport) — ลานจอดและรันเวย์ทดสอบ Top Speed!');
      } else if (action === 'stadium') {
        setGameState((prev) => ({
          ...prev,
          stats: { ...prev.stats, happiness: Math.min(100, prev.stats.happiness + 4) },
        }));
        showToast('🏟️ สนามกีฬาราชมังคลานีออนสเตเดียม — บรรยากาศเชียร์บอลสุดมัน! (ความสุข +4)');
      } else if (action === 'racetrack') {
        threeCtrlRef.current?.teleportTo(-640, 9600, 0);
        showToast('🏁 เส้นสตาร์ตสนามแข่ง Grand Circuit — ซิ่งจับเวลา Time Attack ได้เลย!');
      } else if (action === 'food') {
        threeCtrlRef.current?.triggerPlayerActionAnim('sit_eat', 3.4);
        setCityVenue('food');
      } else if (action === 'tuning') {
        threeCtrlRef.current?.enterVenueInterior('garage_workshop');
        setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'garage_workshop' }));
        showToast('🔧 เข้าสู่อู่แต่งรถ & Dyno Pro 3D — เดินไปที่รถบนแท่นไดโน่หรือโต๊ะช่าง [E]');
      } else if (action === 'vehicles') {
        threeCtrlRef.current?.enterVenueInterior('dealership_showroom');
        setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'dealership_showroom' }));
        showToast('🏎️ เข้าสู่โชว์รูมรถหรู 3D — เดินชมรถ 4 คันบนแท่นหมุนแล้วกด [E] ที่เคาน์เตอร์');
      } else if (action === 'gas_station' || action === 'university') {
        setCityVenue(action);
      }
    },
    [gameState.luxuryAssets, activePropDef.tier, handleToggleHome, showToast]
  );

  const handleSetGpsRoute = useCallback(
    (waypoints: ReadonlyArray<{ x: number; z: number }>, _labelTh?: string | null) => {
      threeCtrlRef.current?.setGpsRoute(waypoints);
    },
    []
  );

  const handleTeleportToLandmark = (x: number, z: number, labelTh: string, _action: CityLandmarkAction) => {
    if (gameStateRef.current.inPrisonDays > 0) {
      setIsPhoneOpen(false);
      setIsCourtModalOpen(true);
      showToast(`⛓️ กำลังติดคุก (${gameStateRef.current.inPrisonDays} วัน) — ใช้เมนูเรือนจำเพื่อประกันตัวหรือทำกิจวัตรลดโทษ`);
      return;
    }
    setIsPhoneOpen(false);
    setExternalRouteTarget({ x, z, labelTh, seq: Date.now() });
    const plan = computeSmartRoadRoute(pose.x, pose.z, x, z, pose.heading);
    threeCtrlRef.current?.setGpsRoute(plan.waypoints);
    showToast(`📍 ปักหมุดนำทางไป ${labelTh} (${(plan.totalDistanceM / 1000).toFixed(2)} กม.) — ขับตามลูกศรบนถนน`);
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
    if (pose.nearbyInteriorAction) {
      if (pose.activeVenueInterior === 'prison_cell') {
        if (pose.nearbyInteriorAction === 'door' && gameState.inPrisonDays <= 0) {
          handleToggleHome();
        } else {
          if (pose.nearbyInteriorAction === 'door' && gameState.inPrisonDays > 0) {
            showToast(`⛓️ ยังเหลือโทษจำคุก ${gameState.inPrisonDays} วัน — ไม่สามารถเดินออกจากกรงได้`);
          }
          setIsCourtModalOpen(true);
        }
        return;
      }
      if (pose.nearbyInteriorAction === 'bed') {
        handleSleepDay();
      } else if (pose.nearbyInteriorAction === 'fridge') {
        threeCtrlRef.current?.triggerPlayerActionAnim('sit_eat', 2.2);
        setIsBackpackOpen(true);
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
        if (pose.activeVenueInterior === 'garage_workshop') {
          setCityVenue('tuning');
        } else if (pose.activeVenueInterior === 'dealership_showroom') {
          setCityVenue('vehicles');
        } else if (pose.activeVenueInterior === 'casino_floor') {
          setPhase4Tab('casino');
        } else {
          setCityVenue('hotel_suite');
        }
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
    const zoneInfo = CITY_ZONES.find((z) => z.zoneId === gameState.zone);
    showToast(`⚡ ย่าน ${zoneInfo?.nameTh ?? 'เมือง'}: ขับไปจอดหน้าแลนด์มาร์ค/ร้าน 3D ก่อนกด E หรือเปิดจากมือถือ`);
  }, [
    pose.isIndoors,
    pose.activeVenueInterior,
    pose.nearbyInteriorAction,
    pose.nearbyLandmarkAction,
    gameState.zone,
    gameState.inPrisonDays,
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
    threeCtrlRef.current?.teleportTo(-4.2, 115, Math.PI);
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
    isBackpackOpen ||
    isPcDesktopOpen ||
    Boolean(phase4Tab) ||
    Boolean(cityVenue) ||
    Boolean(activeLiveActivity) ||
    Boolean(activeCareerMode) ||
    Boolean(activeEndingModal) ||
    isCourtModalOpen;

  // Guarantee player is ALWAYS physically warped inside the 3D prison cell whenever inPrisonDays > 0
  // (covers police ram arrest, police surround arrest, and reloading a jailed save — zero softlocks!).
  useEffect(() => {
    if (isStartMenuOpen || gameState.inPrisonDays <= 0) return;
    const ctrl = threeCtrlRef.current;
    if (!ctrl) return;
    if (poseRef.current.activeVenueInterior !== 'prison_cell') {
      vehInputRef.current = { steer: 0, throttle: 0, brake: false, nos: false };
      footInputRef.current = { moveX: 0, moveY: 0, sprint: false, jump: false };
      ctrl.clearInputs();
      ctrl.setWantedLevel(0);
      ctrl.enterVenueInterior('prison_cell');
      const jailedPose = ctrl.getPose();
      poseRef.current = jailedPose;
      setPose(jailedPose);
      setIsPhoneOpen(false);
      setIsBackpackOpen(false);
      setIsPcDesktopOpen(false);
      setPhase4Tab(null);
      setCityVenue(null);
      setActiveLiveActivity(null);
      setActiveCareerMode(null);
      setIsBuildModeOpen(false);
      setIsCourtModalOpen(true);
    }
  }, [gameState.inPrisonDays, isStartMenuOpen]);

  useEffect(() => {
    document.body.dataset.state = isStartMenuOpen ? 'title' : 'playing';
  }, [isStartMenuOpen]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.key === 'Escape') {
        if (isCourtModalOpen) {
          setIsCourtModalOpen(false);
        } else if (activeLiveActivity) {
          setActiveLiveActivity(null);
        } else if (activeCareerMode) {
          setActiveCareerMode(null);
        } else if (isBackpackOpen) {
          setIsBackpackOpen(false);
        } else if (isBuildModeOpen) {
          setIsBuildModeOpen(false);
        } else if (isPhoneOpen) {
          setIsPhoneOpen(false);
        } else if (isPcDesktopOpen) {
          setIsPcDesktopOpen(false);
        } else if (phase4Tab) {
          setPhase4Tab(null);
        } else if (cityVenue) {
          setCityVenue(null);
        }
        return;
      }
      if (!typing && e.code === 'KeyB' && !isStartMenuOpen && !isPcDesktopOpen && !phase4Tab && !cityVenue && !isCourtModalOpen) {
        e.preventDefault();
        setIsBackpackOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [
    isCourtModalOpen,
    activeLiveActivity,
    activeCareerMode,
    isBackpackOpen,
    isBuildModeOpen,
    isPhoneOpen,
    isPcDesktopOpen,
    phase4Tab,
    cityVenue,
    isStartMenuOpen,
  ]);

  useEffect(() => {
    if (!anyOverlayOpen) return;
    vehInputRef.current = { steer: 0, throttle: 0, brake: false, nos: false };
    footInputRef.current = { moveX: 0, moveY: 0, sprint: false, jump: false };
    threeCtrlRef.current?.clearInputs();
  }, [anyOverlayOpen]);

  // Background Exchange Liquidation & Live Market Monitor (uses the SAME shared monotonic tick as SiamExPro!)
  useEffect(() => {
    if (isStartMenuOpen || gameState.bankrupt) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      bgMarketTickRef.current += 1;
      const cur = gameStateRef.current;
      const openPositions = cur.exchangePositions ?? [];
      if (openPositions.length > 0 && phase4Tab !== 'trading') {
        const sharedTick = advanceExchangeMarketTick(1);
        const evalRes = evaluateExchangeTriggers(openPositions, (sym) => {
          const asset = findExchangeAsset(sym);
          return getLiveAssetQuote(asset, sharedTick).priceUsd;
        });
        if (evalRes.liquidated.length > 0) {
          handleLiquidateExchangePositions(evalRes.liquidated.map((p) => p.positionId));
        }
        for (const trig of evalRes.triggeredCloses) {
          handleCloseExchangeLotPosition(trig.position.positionId, trig.markPriceUsd, trig.reason);
        }
      } else if (phase4Tab !== 'trading') {
        // Keep shared exchange clock ticking gently even with no open positions
        getExchangeMarketTick();
      }
      if (!phase4Tab && bgMarketTickRef.current % 3 === 0) {
        const fin = financeStateRef.current;
        if (fin.options.length > 0 || fin.perps.length > 0 || fin.markets.some((m) => !m.resolvedOutcome)) {
          const ticked = tickPhase4LiveQuote(cur, fin);
          if (ticked.game !== cur) {
            gameStateRef.current = ticked.game;
            setGameState(ticked.game);
            saveGameState(ticked.game);
          }
          financeStateRef.current = ticked.fin;
          setFinanceState(ticked.fin);
          if (
            ticked.flashNoteTh &&
            (phase4Tab !== null || ticked.game.cashThb !== cur.cashThb)
          ) {
            showToast(ticked.flashNoteTh);
          }
        }
      }
    }, 6000);
    return () => clearInterval(id);
  }, [isStartMenuOpen, gameState.bankrupt, phase4Tab, handleLiquidateExchangePositions, handleCloseExchangeLotPosition, showToast]);

  return (
    <div className="absolute inset-0 w-full h-full bg-[#090d16] overflow-hidden select-none touch-none">
      {/* 3D WebGL Canvas (900m Bangkok×Miami + Elevated Flyover + Touge + Walkable 3D Home) */}
      {!isEngineExited && (
      <MainCanvas
        initialHour={gameState.hour}
        initialMinute={gameState.minute}
        initialWeather={gameState.weather}
        initialVehicleColor={activeOwnedVeh?.colorHex ?? '#2563eb'}
        initialVehicleStyle={
          activeVehDef?.bodyStyle ??
          (activeOwnedVeh ? resolveVehicleBodyStyle(activeOwnedVeh.modelId, activeOwnedVeh.nameTh) : 'coupe')
        }
        initialVehicleModelId={activeOwnedVeh?.modelId}
        initialVehicleTopSpeed={
          activeOwnedVeh
            ? getVehicleStockBaseSpecs(activeOwnedVeh.modelId, activeOwnedVeh.topSpeed).baseTopSpeedMs
            : 48
        }
        initialVehicleTuning={activeOwnedVeh ? buildVehicleTuningPayload(activeOwnedVeh) : undefined}
        initialVehicleHealth={activeOwnedVeh?.health ?? 100}
        initialVehicleFuel={activeOwnedVeh?.fuel ?? 100}
        initialVehicleNosCharge={activeOwnedVeh?.nosCharge ?? 100}
        initialOutfit={gameState.outfit}
        initialHeightCm={gameState.stats.heightCm ?? 175}
        initialWantedLevel={gameState.wantedLevel}
        graphicsSettings={graphicsSettings}
        isOccluded={anyOverlayOpen}
        isPhoneOpen={isPhoneOpen}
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
        onPoliceArrested={() => {
          setGameState((prev) => {
            if (prev.wantedLevel <= 0 || prev.inPrisonDays > 0) return prev;
            const sev = Math.min(5, Math.max(1, prev.wantedLevel)) as 1 | 2 | 3 | 4 | 5;
            const next = arrestPlayer(prev, 'ถูกจับกุมระหว่างการไล่ล่า', sev);
            threeCtrlRef.current?.setWantedLevel(0);
            return next;
          });
          threeCtrlRef.current?.clearInputs();
          threeCtrlRef.current?.enterVenueInterior('prison_cell');
          const jailedPose = threeCtrlRef.current?.getPose();
          if (jailedPose) {
            poseRef.current = jailedPose;
            setPose(jailedPose);
          } else {
            setPose((p) => ({ ...p, isIndoors: true, inVehicle: false, activeVenueInterior: 'prison_cell' }));
          }
          setIsCourtModalOpen(true);
          showToast('🚨 ถูกตำรวจจับกุม! ถูกส่งเข้าห้องขังเรือนจำ 3D');
        }}
        onTireShot={(info) => {
          const names = ['หน้าซ้าย', 'หน้าขวา', 'หลังซ้าย', 'หลังขวา'];
          if (info.blownNow) {
            showToast(`💥🔥 ยางล้อ${names[info.wheelIndex]}ระเบิดไฟลุก! (แตก ${info.blownCount}/4 ล้อ)`);
          } else {
            showToast(`🔫 ตำรวจยิงโดนล้อ${names[info.wheelIndex]}!`);
          }
        }}
        onEngineDamage={(info) => {
          setGameState((prev) => {
            const curVeh = prev.vehicles.find((v) => v.instanceId === prev.activeVehicleInstanceId);
            if (!curVeh) return prev;
            const nextHealth = info.blown ? 0 : Math.max(0, curVeh.health - info.damage);
            const nextRad =
              info.reason === 'overheat'
                ? Math.max(0, (curVeh.radiatorHealth ?? 100) - Math.round(info.damage * 1.15))
                : curVeh.radiatorHealth ?? 100;
            const vehicles = prev.vehicles.map((v) =>
              v.instanceId === prev.activeVehicleInstanceId
                ? { ...v, health: nextHealth, radiatorHealth: nextRad }
                : v
            );
            threeCtrlRef.current?.setVehicleHealth(nextHealth);
            if (nextHealth <= 0) {
              threeCtrlRef.current?.toggleEngine(false);
            }
            if (nextHealth <= 0) {
              showToast(
                info.reason === 'money_shift'
                  ? '🔥💥 วาล์วขาดลูกสูบทะลุ! เครื่องพังคาเกียร์ (กดเรียกรถยก/ซ่อมด่วน)'
                  : info.reason === 'overheat'
                  ? '🌡️🔥 เครื่องยนต์ฮีทจัดจนพังน็อกสนิท! (กดเรียกรถยก/ซ่อมด่วน)'
                  : '🔥💥 ล้อไหม้/ช่วงล่างพังหนักจนเครื่องดับ! (กดเรียกรถยก/ซ่อมด่วน)'
              );
            } else if (info.reason === 'money_shift') {
              showToast(`💥 สับเกียร์ต่ำเกินรอบ (Money Shift)! เครื่อง -${info.damage}% (เหลือ ${nextHealth}%)`);
            } else if (info.reason === 'overheat') {
              showToast(`🌡️🔥 เครื่องฮีทหนัก กำลังพัง! เครื่อง -${info.damage}% (เหลือ ${nextHealth}%)`);
            } else {
              showToast(`🔥 วิ่งบดล้อไฟลุก! ช่วงล่าง -${info.damage}% (เหลือ ${nextHealth}%)`);
            }
            return { ...prev, vehicles };
          });
        }}
        onStuntJump={(ev) => {
          setGameState((prev) => {
            const tx = transact(prev, ev.rewardThb, `รางวัลเหินฟ้า: ${ev.rampNameTh}`);
            return tx.success ? tx.state : prev;
          });
          showToast(
            `🚀 เหินสำเร็จ! ${ev.rampNameTh} • ${ev.distanceM} ม. (${ev.airTimeSec} วิ) +฿${ev.rewardThb.toLocaleString('th-TH')}`
          );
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
              const tx = transact(prev, totalPrize, 'เงินรางวัล Time Attack สนามแข่งรถ');
              const base = tx.success ? tx.state : prev;
              return {
                ...base,
                stats: {
                  ...base.stats,
                  reputation: Math.min(100, base.stats.reputation + tier.rep),
                  fun: Math.min(100, (base.stats.fun ?? 78) + tier.fun),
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
        onTollPlazaPassed={(plazaNameTh, feeThb) => {
          setGameState((prev) => {
            const tx = transact(prev, -feeThb, `ค่าผ่านทางอัตโนมัติ ${plazaNameTh}`);
            return tx.success ? tx.state : prev;
          });
          showToast(`🛣️ ผ่าน ${plazaNameTh} (Easy Pass -฿${feeThb})`);
        }}
        onControllerReady={(ctrl) => {
          threeCtrlRef.current = ctrl;
          ctrl.setActiveWalkInHome(activePropDef.propertyId, activePropDef.tier);
          ctrl.setEquippedHandItem(gameStateRef.current.equippedHandItem ?? 'none');
          ctrl.setOutfitAppearance(
            gameStateRef.current.outfit,
            gameStateRef.current.stats.heightCm ?? 175,
            gameStateRef.current.stats.fitness ?? 50
          );
          ctrl.setWorldCompanions(
            partnerFollows ? gameStateRef.current.partner?.partnerId ?? null : null,
            gameStateRef.current.pets ?? [],
            gameStateRef.current.partner?.affection ?? 50
          );
          ctrl.setActiveCareerId(gameStateRef.current.career?.careerId ?? null);
          if (gameStateRef.current.inPrisonDays > 0) {
            ctrl.setWantedLevel(0);
            ctrl.enterVenueInterior('prison_cell');
            const jailedPose = ctrl.getPose();
            poseRef.current = jailedPose;
            setPose(jailedPose);
            if (!isStartMenuOpen) setIsCourtModalOpen(true);
          }
        }}
      />
      )}

      {/* Offline PWA Indicator (only visible when network is offline) */}
      <OfflineIndicator />

      {/* Top-Left HUD (hidden during Start Title Screen & Clean Exit) */}
      {!isStartMenuOpen && !isEngineExited && (
      <HUD
        state={gameState}
        speedKmH={pose.speedKmH}
        fps={pose.fps}
        isDrifting={pose.isDrifting}
        inVehicle={pose.inVehicle}
        isIndoors={pose.isIndoors}
        activeVenueInterior={pose.activeVenueInterior}
        districtTh={pose.districtTh}
        activeGig={activeGig}
        gigDistanceM={
          activeGig ? Math.round(Math.hypot(activeGig.targetX - pose.x, activeGig.targetZ - pose.z)) : 0
        }
        graphicsSettings={graphicsSettings}
        onUpdateGraphicsSettings={handleUpdateGraphicsSettings}
        onCleanExitGame={handleCleanExitGame}
        onClearWanted={handleClearWanted}
        onCancelGig={handleCancelStreetGig}
        onToggleWeather={handleToggleWeather}
        onOpenBackpack={handleOpenBackpack}
        onOpenTuning={
          !pose.isIndoors || pose.activeVenueInterior === 'garage_workshop'
            ? () => setCityVenue('tuning')
            : undefined
        }
        onExecuteEmotionAction={handleExecuteEmotionAction}
        onOpenLifeTab={() => {
          setPhoneTab('life');
          setIsPhoneOpen(true);
        }}
      />
      )}

      {!isStartMenuOpen && !isEngineExited && (
        <PerfTelemetryOverlay
          hasExtraTopRow={Boolean((pose.isIndoors && pose.activeVenueInterior) || gameState.bank.utilitiesCut)}
        />
      )}

      {/* Top-Right Vector GPS, Home 3D Toggle, Street Gig & BTS Fast Travel (hidden during Start Title Screen & Clean Exit) */}
      {!isStartMenuOpen && !isEngineExited && (
      <VectorGPS
        zone={gameState.zone}
        playerX={pose.x}
        playerZ={pose.z}
        carX={pose.carX}
        carZ={pose.carZ}
        inVehicle={pose.inVehicle}
        isIndoors={pose.isIndoors}
        activeVenueInterior={pose.activeVenueInterior}
        isJailed={gameState.inPrisonDays > 0}
        wantedLevel={gameState.wantedLevel}
        headingRad={pose.heading}
        hasHelicopter={hasHelicopter}
        activeGig={activeGig}
        onBookTransit={handleFastTravel}
        onToggleHome={handleToggleHome}
        onStartStreetGig={handleStartStreetGig}
        onCancelStreetGig={handleCancelStreetGig}
        onSetGpsRoute={handleSetGpsRoute}
        externalRouteTarget={externalRouteTarget}
      />
      )}

      {/* Top-Center Contextual Action Stack (sits cleanly below top-left pill on mobile, never covers car!) */}
      <div
        className="fixed top-12 sm:top-3 left-1/2 -translate-x-1/2 z-[35] pointer-events-none flex flex-col items-center gap-1.5 max-w-[92vw]"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        {/* Always-Accessible 3D Prison Action Bar when walking inside jail cell */}
        {!isStartMenuOpen && gameState.inPrisonDays > 0 && !isCourtModalOpen && (
          <div
            data-testid="prison-hud-bar"
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-950/95 border border-rose-400/70 shadow-2xl"
          >
            <span className="text-xs font-extrabold text-rose-100">
              ⛓️ ห้องขังเรือนจำ 3D · เหลือ {gameState.inPrisonDays} วัน
            </span>
            <button
              type="button"
              data-testid="btn-open-prison-modal"
              onClick={() => setIsCourtModalOpen(true)}
              className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs cursor-pointer active:scale-95"
            >
              ⚖️ ประกันตัว / ทำกิจวัตร
            </button>
            <button
              type="button"
              data-testid="btn-quick-prison-day"
              onClick={() => handlePrisonActivity('rest')}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs cursor-pointer border border-white/15 active:scale-95"
            >
              🛏️ นอนลดโทษ -1 วัน
            </button>
          </div>
        )}

        {/* Emergency Tow & Repair Action when Vehicle Wrecked (0 HP) or Hydrolocked in Deep Ocean */}
        {pose.inVehicle &&
          !pose.isIndoors &&
          !anyOverlayOpen &&
          activeOwnedVeh &&
          (activeOwnedVeh.health <= 2 || pose.hydrolocked) && (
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

        {/* Roadside Out-of-Fuel / EV Battery Rescue Bar (Zero Soft-Lock!) */}
        {!pose.isIndoors &&
          !anyOverlayOpen &&
          activeOwnedVeh &&
          activeOwnedVeh.fuel <= 1 && (() => {
            const isEvVeh = isVehicleElectricPowertrain(
              activeOwnedVeh.modelId,
              activeOwnedVeh.upgrades.engineSwap,
              activeOwnedVeh.nameTh
            );
            const rescueFee = isEvVeh ? 550 : 650;
            const canAfford = Math.max(0, gameState.cashThb) >= rescueFee || Math.max(0, gameState.bank.savingsThb) >= rescueFee;
            return (
              <div
                data-testid="out-of-fuel-bar"
                onPointerDown={(e) => e.stopPropagation()}
                className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5"
              >
                <button
                  type="button"
                  data-testid="emergency-fuel-btn"
                  onClick={handleEmergencyFuelDelivery}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 border border-amber-200/80 text-slate-950 font-black text-xs shadow-xl cursor-pointer active:scale-95"
                >
                  {isEvVeh
                    ? canAfford
                      ? '🔋 รถชาร์จ EV ฉุกเฉิน +30% (฿550)'
                      : '🤝 ขอแบ่งไฟ EV สำรองฟรี +18%'
                    : canAfford
                    ? '⛽ เดลิเวอรี่น้ำมันฉุกเฉิน +30% (฿650)'
                    : '🤝 ขอแบ่งน้ำมันสำรองฟรี +18%'}
                </button>
                <button
                  type="button"
                  data-testid="btn-route-nearest-gas"
                  onClick={handleRouteNearestGasStation}
                  className="px-3 py-2 rounded-xl bg-slate-900/92 hover:bg-slate-800 border border-rose-400/70 text-rose-200 font-extrabold text-xs shadow-xl cursor-pointer active:scale-95"
                >
                  📍 นำทางไปปั๊มใกล้สุด
                </button>
              </div>
            );
          })()}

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

        {/* Walk-In Home / Indoors Nearby Furniture Prompt */}
        {pose.nearbyInteriorLabelTh && !anyOverlayOpen && (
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
            showTouchControls ? 'bottom-[164px] right-2 scale-90 origin-bottom-right sm:scale-100 sm:bottom-[180px]' : 'bottom-4 right-4'
          }`}
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          {!showTouchControls &&
            pose.transmissionMode === 'manual' &&
            !(
              activeOwnedVeh &&
              isVehicleElectricPowertrain(
                activeOwnedVeh.modelId,
                activeOwnedVeh.upgrades.engineSwap,
                activeOwnedVeh.nameTh
              )
            ) && (
              <div className="mb-2 flex justify-end">
                <HPatternShifter
                  gear={pose.gear}
                  onSetGear={handleSetGear}
                  onSwitchToAuto={handleToggleTransmission}
                />
              </div>
            )}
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
            downforceKg={pose.downforceKg ?? 0}
            aeroBalanceFrontPct={pose.aeroBalanceFrontPct ?? 45}
            airbrakeActive={pose.airbrakeActive ?? false}
            isFlipped={pose.isFlipped ?? false}
            latG={pose.latG ?? 0}
            longG={pose.longG ?? 0}
            brakeTempC={pose.brakeTempC ?? 65}
            brakeFadePct={pose.brakeFadePct ?? 0}
            absActive={pose.absActive ?? false}
            tcsActive={pose.tcsActive ?? false}
            hydroplaning={pose.hydroplaning ?? false}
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
                isVehicleElectricPowertrain(
                  activeOwnedVeh.modelId,
                  activeOwnedVeh.upgrades.engineSwap,
                  activeOwnedVeh.nameTh
                )
            )}
            surfaceLabelTh={pose.surfaceLabelTh}
            alignmentPull={pose.alignmentPull}
            hydrolocked={pose.hydrolocked}
            audioMuted={audioMuted}
            compact={showTouchControls}
            onRecoverFlipped={handleRecoverFlipped}
            onToggleAudioMute={handleToggleAudioMute}
            onToggleEngine={handleToggleEngine}
            onToggleTransmission={handleToggleTransmission}
            onShiftGear={handleShiftGear}
            onSetGear={handleSetGear}
            onToggleNeutral={handleToggleNeutral}
            onCycleCamera={handleCycleCamera}
            onToggleHeadlights={handleToggleHeadlights}
            onToggleSignal={handleToggleSignal}
          />
        </div>
      )}

      {/* Sleek Monochrome Translucent Glass Bottom-Left Action Dock */}
      {!anyOverlayOpen && !showTouchControls && !isBuildModeOpen && (
        <div
          data-testid="desktop-quick-dock"
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed bottom-4 left-4 z-30 pointer-events-auto select-none flex items-center gap-1 bg-[#0b0f17]/78 backdrop-blur-md border border-white/12 rounded-xl px-1.5 py-1 shadow-xl text-[11px] font-semibold text-slate-200"
        >
          <button
            type="button"
            data-testid="btn-open-phone"
            onClick={() => {
              setPhoneTab('home');
              setIsPhoneOpen(true);
            }}
            title="เปิดสมาร์ทโฟน [M / P]"
            className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.08] text-slate-100 cursor-pointer active:scale-95 flex items-center gap-1.5 transition-colors"
          >
            <span className="text-[11px]">📱</span>
            <span>มือถือ</span>
            <kbd className="text-[9px] text-slate-400 font-mono-num">M</kbd>
          </button>

          {pose.isIndoors ? (
            gameState.inPrisonDays > 0 ? (
              <button
                type="button"
                data-testid="btn-dock-prison-menu"
                onClick={() => setIsCourtModalOpen(true)}
                title="เปิดเมนูเรือนจำและศาล"
                className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 cursor-pointer active:scale-95 flex items-center gap-1.5 transition-colors"
              >
                <span>⚖️</span>
                <span>เรือนจำ</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="btn-exit-home"
                onClick={handleToggleHome}
                title="ออกไปเมือง 3D"
                className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.08] text-slate-100 cursor-pointer active:scale-95 flex items-center gap-1.5 transition-colors"
              >
                <span>🚪</span>
                <span>ออกเมือง</span>
              </button>
            )
          ) : (
            <button
              type="button"
              data-testid="btn-toggle-vehicle"
              onClick={handleToggleVehicle}
              title="ขึ้น/ลงรถ [F]"
              className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.08] text-slate-100 cursor-pointer active:scale-95 flex items-center gap-1.5 transition-colors"
            >
              <span>{pose.inVehicle ? 'ลงรถ' : pose.nearVehicle ? 'ขึ้นรถ' : 'เรียกรถ'}</span>
              <kbd className="text-[9px] text-slate-400 font-mono-num">F</kbd>
            </button>
          )}

          {(!pose.isIndoors || pose.activeVenueInterior === 'garage_workshop') && (
            <button
              type="button"
              data-testid="btn-quick-garage"
              onClick={() => {
                if (pose.activeVenueInterior === 'garage_workshop') {
                  setCityVenue('tuning');
                } else {
                  threeCtrlRef.current?.enterVenueInterior('garage_workshop');
                  setPose((p) => ({
                    ...p,
                    isIndoors: true,
                    inVehicle: false,
                    activeVenueInterior: 'garage_workshop',
                  }));
                  showToast('🔧 เข้าสู่อู่แต่งรถ & Dyno Pro 3D — เดินไปที่รถบนแท่นไดโน่หรือโต๊ะช่าง [E]');
                }
              }}
              title="เข้าอู่แต่งรถ & Dyno Pro 3D"
              className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.08] text-slate-100 cursor-pointer active:scale-95 flex items-center gap-1.5 transition-colors"
            >
              <span>{pose.activeVenueInterior === 'garage_workshop' ? 'จูนรถ' : 'เข้าอู่ 3D'}</span>
            </button>
          )}

          <button
            type="button"
            data-testid="btn-open-backpack-dock"
            onClick={() => setIsBackpackOpen(true)}
            title="เปิดกระเป๋าเป้ [B]"
            className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.08] text-slate-100 cursor-pointer active:scale-95 flex items-center gap-1.5 transition-colors"
          >
            <span>กระเป๋า</span>
            <kbd className="text-[9px] text-slate-400 font-mono-num">B</kbd>
          </button>

          <button
            type="button"
            data-testid="btn-interact"
            onClick={handleInteract}
            title="โต้ตอบ [E]"
            className={`px-2.5 py-1 rounded-lg border cursor-pointer active:scale-95 flex items-center gap-1.5 transition-colors ${
              pose.nearbyLandmarkPromptTh || pose.nearbyInteriorLabelTh
                ? 'bg-amber-500/18 hover:bg-amber-500/28 border-amber-400/50 text-amber-200'
                : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/[0.08] text-slate-200'
            }`}
          >
            <span>โต้ตอบ</span>
            <kbd className={`text-[9px] font-mono-num ${pose.nearbyLandmarkPromptTh || pose.nearbyInteriorLabelTh ? 'text-amber-300' : 'text-slate-400'}`}>E</kbd>
          </button>

          <button
            type="button"
            data-testid="btn-toggle-touch-controls"
            onClick={() => setShowTouchControls(true)}
            title="แสดงปุ่มจอยสติ๊กบนจอ"
            className="px-2 py-1 rounded-lg bg-transparent hover:bg-white/[0.1] text-slate-400 hover:text-slate-100 cursor-pointer active:scale-95 transition-colors"
          >
            ⋯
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
                isVehicleElectricPowertrain(
                  activeOwnedVeh.modelId,
                  activeOwnedVeh.upgrades.engineSwap,
                  activeOwnedVeh.nameTh
                )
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
            transmissionMode={pose.transmissionMode}
            gear={pose.gear}
            onToggleTransmission={handleToggleTransmission}
            onShiftGear={handleShiftGear}
            onSetGear={handleSetGear}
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
            partnerFollows={partnerFollows}
            onTogglePartnerFollow={() => {
              setPartnerFollows((prev) => {
                const next = !prev;
                showToast(next ? '🚶 ชวนแฟนออกมาเดินเที่ยวด้วยกันแล้ว' : '🏠 แฟนกลับไปรอที่บ้านแล้ว');
                return next;
              });
            }}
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
            onFinanceProperty={handleFinanceProperty}
            onPrepayLoan={handlePrepayLoan}
            onOpenStartScreen={() => {
              setIsPhoneOpen(false);
              setIsStartMenuOpen(true);
            }}
            onToggleInstallApp={handleToggleInstallApp}
            onOpenBackpack={() => {
              setIsPhoneOpen(false);
              setIsBackpackOpen(true);
            }}
            onTransferChecking={handleTransferChecking}
            onPayOverdueRent={handlePayOverdueRent}
            onStart3dGig={(type) => {
              setIsPhoneOpen(false);
              handleStartStreetGig(type);
            }}
          />
        )}

        {/* Portable Backpack / Inventory / Tablet / 3D Hand Gear Modal */}
        {isBackpackOpen && (
          <BackpackModal
            state={gameState}
            onClose={() => setIsBackpackOpen(false)}
            onUseBagItem={handleUseBagItem}
            onBuyBagItem={handleBuyBagItem}
            onEquipHandItem={handleEquipHandItem}
            onOpenTabletHub={() => {
              setIsBackpackOpen(false);
              setPhase4Tab('stocks');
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

      {/* BitLife Thai Morning Drama Event Modal */}
      {!isStartMenuOpen && gameState.pendingDramaEvent && (
        <BitLifeEventModal
          event={gameState.pendingDramaEvent}
          onChoose={handleResolveDramaChoice}
        />
      )}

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
          interiorTheme={homeDecorTheme}
          onChangeInteriorTheme={(theme) => {
            setHomeDecorTheme(theme);
            threeCtrlRef.current?.setHomeDecorTheme(theme);
          }}
          onSelect={setSelectedPlacedId}
          onBuyPlace={handleBuyPlaceFurniture}
          onMove={handleMovePlacedFurniture}
          onRotate={handleRotatePlacedFurniture}
          onSell={handleSellPlacedFurniture}
          onQuickHomeAction={handleQuickHomeAction}
          onSleepDay={() => {
            setIsBuildModeOpen(false);
            handleSleepDay();
          }}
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
            onClose={() => {
              setActiveCareerMode(null);
              restoreOutfitAfterCareer();
            }}
          />
        )}

        {/* Active Prison Loop, Court Bail/Lawyer/Bribe & Criminal Record Modal */}
        {isCourtModalOpen && (
          <PrisonCourtModal
            isOpen={isCourtModalOpen}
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
            onFileTax={handleFileTax}
            onBuyTaxDeduction={handleBuyTaxDeduction}
            onClaimDesignedCar={handleClaimDesignedCar}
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

      {/* Clean Exit / Memory-Freed Suspend Screen */}
      {isEngineExited && (
        <div
          data-testid="clean-exit-screen"
          className="fixed inset-0 z-50 bg-[#0b0f19] flex items-center justify-center p-6 text-white"
        >
          <div className="w-full max-w-sm rounded-2xl bg-slate-900/95 border border-white/15 p-6 text-center space-y-4 shadow-2xl">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-2xl">
              💾
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-extrabold text-white">บันทึกและพักเกมแล้ว</h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                ระบบได้บันทึกความคืบหน้า คืนหน่วยความจำกราฟิก (WebGL/RAM) และหยุดการทำงานของเสียงกับ Worker เรียบร้อยแล้ว สามารถปัดออกจากหน้านี้ได้โดยไม่ค้าง
              </p>
            </div>
            <button
              type="button"
              data-testid="btn-resume-from-exit"
              onClick={handleResumeFromExit}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-extrabold text-sm cursor-pointer shadow-lg"
            >
              กลับเข้าเกมต่อ
            </button>
          </div>
        </div>
      )}

      {/* Clean Toast Banner (sits cleanly below top-center contextual prompts, zero overlap!) */}
      {toast && (
        <div
          data-testid="toast-banner"
          className={`fixed left-1/2 -translate-x-1/2 z-[60] bg-[#090d16]/94 border border-cyan-400/45 text-white px-4 py-2 rounded-2xl shadow-2xl text-xs font-medium text-center max-w-[90vw] pointer-events-none ${
            anyOverlayOpen ? 'bottom-6' : 'top-[168px] sm:top-14'
          }`}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
