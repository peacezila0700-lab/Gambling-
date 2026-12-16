import { useState, useEffect, useRef, useCallback } from 'react';
import {
  advanceGameMinute,
  buyAndEatFood,
  createInitialGameState,
  fastTravelToZone,
  loadGameState,
  saveGameState,
  setCityWeather,
  transact,
} from './state/gameState';
import { GameState, LifeOrigin, WeatherType, ZoneId } from './types/game';
import { MainCanvas } from './components/MainCanvas';
import { HUD } from './components/HUD';
import { VectorGPS } from './components/VectorGPS';
import { DrivingTachometer } from './components/DrivingTachometer';
import { MobileTouchControls } from './components/MobileTouchControls';
import { PhoneAppTab, SmartphoneOS } from './components/SmartphoneOS';
import { CityVenueKind, CityVenueModal } from './components/CityVenueModal';
import { LiveActivityModal } from './components/LiveActivityModal';
import { Phase4HubModal, Phase4Tab } from './components/Phase4HubModal';
import { PcDesktopOsApp } from './components/apps/PcDesktopOsApp';
import { ThreeSceneController, PlayerPose } from './engine/threeScene';
import {
  detectRecommendedGraphicsSettings,
  GraphicsSettings,
  saveGraphicsSettings,
} from './engine/rtxPipeline';
import { CityLandmarkAction } from './engine/cityCollisions';
import type { PunchHitResult } from './engine/cityEntities';
import { CITY_ZONES, WEATHER_LABELS, detectZoneFromPosition } from './data/worldZones';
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
    nosCharge: 100,
    nosActive: false,
    boostPsi: 0,
    coolantTempC: 88,
    isOverheating: false,
    tireTempC: 42,
    tireWearPct: 100,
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
  });
  const [isPhoneOpen, setIsPhoneOpen] = useState<boolean>(false);
  const [isPcDesktopOpen, setIsPcDesktopOpen] = useState<boolean>(false);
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
  const [toast, setToast] = useState<string | null>(null);

  const threeCtrlRef = useRef<ThreeSceneController | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const footInputRef = useRef({ moveX: 0, moveY: 0, sprint: false, jump: false });
  const vehInputRef = useRef({ steer: 0, throttle: 0, brake: false, nos: false });
  const policeAlertLockRef = useRef(false);
  const fuelWarnLockRef = useRef(false);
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
    caliperHex: veh.upgrades.caliperHex,
    headlightHex: veh.upgrades.headlightHex,
    windowTint: veh.upgrades.windowTint,
    underglowHex: veh.upgrades.underglowHex,
    wrapStyle: veh.upgrades.wrapStyle,
    rims: veh.upgrades.rims,
    engineSwap: veh.upgrades.engineSwap,
    ecu: veh.upgrades.ecu,
    brakes: veh.upgrades.brakes,
    weight: veh.upgrades.weight,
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
    const def = VEHICLE_CATALOG.find((c) => c.modelId === activeVeh.modelId);
    threeCtrlRef.current?.setVehicleAppearance(
      activeVeh.colorHex,
      def?.bodyStyle ?? 'coupe',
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
  }, []);

  // Only show Ending Modal when Bankrupt or when Player explicitly clicks "จบชีวิตนี้" (NO forced win screen!)
  useEffect(() => {
    saveGameState(gameState);
    if (gameState.bankrupt && !activeEndingModal) {
      const found = ENDINGS_CATALOG.find((e) => e.endingId === 'bankrupt_debt') ?? ENDINGS_CATALOG[0];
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

  // Game clock tick (1 real sec = 1 game min) + heat cooldown + realistic fuel burn while driving
  useEffect(() => {
    const timer = window.setInterval(() => {
      const currentPose = poseRef.current;
      setGameState((prev) => {
        let next = advanceGameMinute(prev);
        if (next.minute % 5 === 0) {
          next = coolDownHeat(next, 2);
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
  }, [showToast]);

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
          // Hospital ER Respawn when HP hits 0!
          const hospitalFee = Math.min(Math.max(0, prev.cashThb), 3500);
          threeCtrlRef.current?.teleportTo(10, -82);
          showToast(`🏥 หมดสติจากอุบัติเหตุ! รถพยาบาลนำส่ง ER โรงพยาบาลกรุงเทพ (-฿${hospitalFee.toLocaleString('th-TH')})`);
          return {
            ...prev,
            cashThb: prev.cashThb - hospitalFee,
            wantedLevel: 0,
            heat: 0,
            vehicles,
            stats: { ...prev.stats, health: 80, injury: 0, energy: 70 },
          };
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

  const handlePunchNpc = useCallback(
    (result: PunchHitResult) => {
      setGameState((prev) => {
        if (result.hitPolice) {
          const heatGain = result.knockedOut ? 28 : 16;
          const next = addHeat(prev, heatGain);
          if (result.knockedOut) {
            const reward = 1200;
            showToast(
              `🥊 ตำรวจล้ม KO! (+฿${reward.toLocaleString('th-TH')} · ระวังกำลังเสริม ${next.wantedLevel} ดาว)`
            );
            return {
              ...next,
              cashThb: next.cashThb + reward,
              bank: { ...next.bank, balanceThb: next.bank.balanceThb + reward },
            };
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
        hasEvBatteryPack: isFactoryEvModel(veh.modelId),
        nosCharge: 100,
        upgrades: {
          engine: 0,
          turbo: 0,
          nos: veh.bodyStyle === 'supercar',
          rims: 'silver',
          suspension: 0,
          widebody: false,
          spoiler: veh.bodyStyle === 'supercar',
          underglowHex: null,
          wrapStyle: 'oem' as const,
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
    saveGameState(next);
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

  // Fast Travel & Landmark Teleport
  const handleFastTravel = (targetZone: ZoneId, mode: 'taxi' | 'helicopter' = 'taxi') => {
    const zoneDef = CITY_ZONES.find((z) => z.zoneId === targetZone);
    if (!zoneDef) return;
    if (mode === 'helicopter') {
      threeCtrlRef.current?.teleportTo(zoneDef.x, zoneDef.z);
      setPose((p) => ({ ...p, isIndoors: false }));
      setGameState((prev) => ({ ...prev, zone: targetZone }));
      showToast(`🚁 บินเฮลิคอปเตอร์ส่วนตัวลงจอดที่ ${zoneDef.shortTh} แล้ว!`);
      return;
    }
    setGameState((prev) => {
      const res = fastTravelToZone(prev, targetZone);
      if (res.success) {
        threeCtrlRef.current?.teleportTo(zoneDef.x, zoneDef.z);
        setPose((p) => ({ ...p, isIndoors: false }));
        showToast(`🚕 GrabCar พาคุณมาถึง ${zoneDef.shortTh} แล้ว (-฿120)`);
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
    [gameState.luxuryAssets, activePropDef.tier, handleToggleHome, showToast]
  );

  const handleTeleportToLandmark = (x: number, z: number, labelTh: string, action: CityLandmarkAction) => {
    setIsPhoneOpen(false);
    threeCtrlRef.current?.exitHomeInterior();
    threeCtrlRef.current?.teleportTo(x, z);
    setPose((p) => ({ ...p, isIndoors: false }));
    const isScenicArrival =
      action === 'estate' || action === 'home' || action === 'helicopter' || x < -200;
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
        setCityVenue('food');
      } else if (pose.nearbyInteriorAction === 'closet') {
        setPhoneTab('sasom');
        setIsPhoneOpen(true);
      } else if (pose.nearbyInteriorAction === 'pc') {
        setIsPhoneOpen(false);
        setIsPcDesktopOpen(true);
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
    isPhoneOpen ||
    isPcDesktopOpen ||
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
          className={`fixed left-1/2 -translate-x-1/2 z-30 max-w-[90vw] px-3 sm:px-4 py-2 sm:py-2.5 rounded-2xl bg-[#090d16]/95 border border-amber-400/70 text-amber-200 font-extrabold text-[11px] sm:text-xs shadow-2xl flex items-center gap-2 cursor-pointer active:scale-95 ${
            pose.inVehicle ? 'bottom-[218px] sm:bottom-[190px]' : 'bottom-[156px] sm:bottom-[175px]'
          }`}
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
            coolantTempC={pose.coolantTempC}
            isOverheating={pose.isOverheating}
            tireTempC={pose.tireTempC}
            tireWearPct={pose.tireWearPct}
            isBurnout={pose.isBurnout}
            evBoostActive={pose.evBoostActive}
            evPowerKw={pose.evPowerKw}
            engineSwap={activeOwnedVeh?.upgrades.engineSwap ?? 'stock'}
            isElectric={Boolean(
              activeOwnedVeh &&
                (activeOwnedVeh.upgrades.engineSwap === 'ev_tri_motor' ||
                  isFactoryEvModel(activeOwnedVeh.modelId))
            )}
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
          isElectric={Boolean(
            activeOwnedVeh &&
              (activeOwnedVeh.upgrades.engineSwap === 'ev_tri_motor' ||
                isFactoryEvModel(activeOwnedVeh.modelId))
          )}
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
          onOpenPcDesktop={() => {
            setIsPhoneOpen(false);
            setIsPcDesktopOpen(true);
          }}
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

      {/* Interactive PC Desktop OS (Steam, HWMonitor Thermals, OBS Studio, JIB 10-Part Store) */}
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
            anyOverlayOpen ? 'bottom-6' : 'top-[246px] sm:top-6'
          }`}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
