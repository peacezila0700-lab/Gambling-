import * as THREE from 'three';
import { BTS_CORRIDOR } from './worldLayout';

/**
 * Realistic Articulated Bangkok BTS Skytrain System (Phase C4).
 * Pure simulation state machine (`BtsTrainSimulation`) + detailed 3-car 3D train builder.
 * Supports smooth deceleration, station platform stops, sliding door animations,
 * dwell boarding/alighting counts, and functional passenger boarding/exiting state.
 */

export type BtsPhase =
  | 'cruising'
  | 'decelerating'
  | 'opening_doors'
  | 'boarding'
  | 'closing_doors'
  | 'accelerating';

export interface BtsStationDef {
  id: string;
  nameTh: string;
  z: number;
}

export interface BtsTrainSnapshot {
  direction: 1 | -1;
  z: number;
  speed: number;
  phase: BtsPhase;
  doorOpen: number; // 0 (closed) .. 1 (fully open)
  passengers: number;
  currentStationId: string | null;
  currentStationNameTh: string | null;
  nextStationId: string;
  nextStationNameTh: string;
  playerOnBoard: boolean;
}

export interface BtsSimConfig {
  direction: 1 | -1;
  startZ: number;
  cruiseSpeed?: number;
  accel?: number;
  decel?: number;
  dwellSec?: number;
  doorAnimSec?: number;
  stations?: readonly BtsStationDef[];
  minZ?: number;
  maxZ?: number;
  capacity?: number;
  seed?: number;
}

const DEFAULT_STATIONS: readonly BtsStationDef[] = BTS_CORRIDOR.stations;

export class BtsTrainSimulation {
  public readonly direction: 1 | -1;
  public readonly stations: readonly BtsStationDef[];
  public readonly minZ: number;
  public readonly maxZ: number;
  public readonly cruiseSpeed: number;
  public readonly accel: number;
  public readonly decel: number;
  public readonly dwellSec: number;
  public readonly doorAnimSec: number;
  public readonly capacity: number;

  public z: number;
  public speed: number;
  public phase: BtsPhase = 'cruising';
  public doorOpen = 0;
  public passengers: number;
  public currentStation: BtsStationDef | null = null;
  public playerOnBoard = false;

  private phaseTimer = 0;
  private lastStoppedStationId: string | null = null;
  private targetStopStation: BtsStationDef | null = null;
  private seedState: number;

  constructor(cfg: BtsSimConfig) {
    this.direction = cfg.direction;
    this.stations = cfg.stations ?? DEFAULT_STATIONS;
    this.minZ = cfg.minZ ?? BTS_CORRIDOR.minZ + 20;
    this.maxZ = cfg.maxZ ?? BTS_CORRIDOR.maxZ - 20;
    this.cruiseSpeed = cfg.cruiseSpeed ?? 22.0;
    this.accel = cfg.accel ?? 6.5;
    this.decel = cfg.decel ?? 8.0;
    this.dwellSec = cfg.dwellSec ?? 4.5;
    this.doorAnimSec = cfg.doorAnimSec ?? 0.9;
    this.capacity = cfg.capacity ?? 120;
    this.z = cfg.startZ;
    this.speed = this.cruiseSpeed;
    this.seedState = cfg.seed ?? 1337;
    this.passengers = 24 + (this.nextRandInt(30));
  }

  private nextRandInt(maxExclusive: number): number {
    this.seedState = (this.seedState * 1664525 + 1013904223) >>> 0;
    return this.seedState % Math.max(1, maxExclusive);
  }

  private findNextStationAhead(): BtsStationDef {
    let best: BtsStationDef | null = null;
    let bestDist = Infinity;
    for (const st of this.stations) {
      const dist = (st.z - this.z) * this.direction;
      if (dist >= -1.0 && dist < bestDist) {
        bestDist = dist;
        best = st;
      }
    }
    if (best) return best;
    // Wrap to first station on track
    const ordered = [...this.stations].sort((a, b) => (a.z - b.z) * this.direction);
    return ordered[0];
  }

  public canBoardOrExit(): boolean {
    return (
      this.currentStation !== null &&
      (this.phase === 'boarding' || this.phase === 'opening_doors') &&
      this.doorOpen >= 0.4
    );
  }

  /** Functional passenger boarding — returns true only when doors are open at a station. */
  public boardPlayer(): boolean {
    if (this.playerOnBoard || !this.canBoardOrExit()) return false;
    if (this.passengers >= this.capacity) return false;
    this.playerOnBoard = true;
    this.passengers += 1;
    return true;
  }

  /** Functional passenger exit — returns station info when disembarking is allowed. */
  public exitPlayer(): BtsStationDef | null {
    if (!this.playerOnBoard || !this.canBoardOrExit() || !this.currentStation) return null;
    this.playerOnBoard = false;
    this.passengers = Math.max(0, this.passengers - 1);
    return this.currentStation;
  }

  public step(rawDt: number): void {
    const dt = Math.min(0.1, Math.max(0, rawDt));
    if (dt === 0) return;

    const stoppingDist = (this.speed * this.speed) / (2 * this.decel);

    if (this.phase === 'cruising') {
      this.speed = this.cruiseSpeed;
      this.z += this.speed * this.direction * dt;
      // Check if entering braking envelope of an upcoming station
      for (const st of this.stations) {
        if (st.id === this.lastStoppedStationId) continue;
        const dist = (st.z - this.z) * this.direction;
        if (dist > 0 && dist <= stoppingDist + 4.5) {
          this.targetStopStation = st;
          this.phase = 'decelerating';
          break;
        }
      }
      this.wrapTrackIfNeeded();
    } else if (this.phase === 'decelerating') {
      const target = this.targetStopStation;
      if (!target) {
        this.phase = 'cruising';
        return;
      }
      const dist = (target.z - this.z) * this.direction;
      if (dist <= 0.35 || this.speed <= 0.3) {
        this.z = target.z;
        this.speed = 0;
        this.currentStation = target;
        this.phase = 'opening_doors';
        this.phaseTimer = 0;
        return;
      }
      // Smooth braking curve toward target stop
      const desiredV = Math.min(this.cruiseSpeed, Math.sqrt(Math.max(0, 2 * this.decel * dist)));
      this.speed = Math.max(0.25, Math.min(this.speed - this.decel * 0.45 * dt, desiredV));
      this.z += this.speed * this.direction * dt;
    } else if (this.phase === 'opening_doors') {
      this.speed = 0;
      this.doorOpen = Math.min(1, this.doorOpen + dt / this.doorAnimSec);
      if (this.doorOpen >= 1) {
        this.doorOpen = 1;
        this.phase = 'boarding';
        this.phaseTimer = 0;
        // Simulate realistic station passenger turnover
        const alighting = Math.min(
          Math.max(0, this.passengers - (this.playerOnBoard ? 1 : 0)),
          3 + this.nextRandInt(14)
        );
        const boarding = Math.min(
          this.capacity - (this.passengers - alighting),
          4 + this.nextRandInt(16)
        );
        this.passengers = Math.max(this.playerOnBoard ? 1 : 0, this.passengers - alighting + boarding);
      }
    } else if (this.phase === 'boarding') {
      this.speed = 0;
      this.doorOpen = 1;
      this.phaseTimer += dt;
      if (this.phaseTimer >= this.dwellSec) {
        this.phase = 'closing_doors';
      }
    } else if (this.phase === 'closing_doors') {
      this.speed = 0;
      this.doorOpen = Math.max(0, this.doorOpen - dt / this.doorAnimSec);
      if (this.doorOpen <= 0) {
        this.doorOpen = 0;
        this.lastStoppedStationId = this.currentStation?.id ?? this.lastStoppedStationId;
        this.currentStation = null;
        this.targetStopStation = null;
        this.phase = 'accelerating';
      }
    } else if (this.phase === 'accelerating') {
      this.speed = Math.min(this.cruiseSpeed, this.speed + this.accel * dt);
      this.z += this.speed * this.direction * dt;
      // Clear last stop latch once well past platform
      if (this.lastStoppedStationId) {
        const prev = this.stations.find((s) => s.id === this.lastStoppedStationId);
        if (prev && Math.abs(this.z - prev.z) > 36) {
          this.lastStoppedStationId = null;
        }
      }
      if (this.speed >= this.cruiseSpeed - 0.05) {
        this.speed = this.cruiseSpeed;
        this.phase = 'cruising';
      }
      this.wrapTrackIfNeeded();
    }
  }

  private wrapTrackIfNeeded(): void {
    if (this.direction === 1 && this.z > this.maxZ) {
      this.z = this.minZ;
      this.lastStoppedStationId = null;
    } else if (this.direction === -1 && this.z < this.minZ) {
      this.z = this.maxZ;
      this.lastStoppedStationId = null;
    }
  }

  public getSnapshot(): BtsTrainSnapshot {
    const next = this.findNextStationAhead();
    return {
      direction: this.direction,
      z: this.z,
      speed: this.speed,
      phase: this.phase,
      doorOpen: this.doorOpen,
      passengers: this.passengers,
      currentStationId: this.currentStation?.id ?? null,
      currentStationNameTh: this.currentStation?.nameTh ?? null,
      nextStationId: next.id,
      nextStationNameTh: next.nameTh,
      playerOnBoard: this.playerOnBoard,
    };
  }
}

export interface BtsTrainRig {
  group: THREE.Group;
  applyDoorOpen: (open01: number) => void;
  setLightsForPhase: (phase: BtsPhase, directionSign: 1 | -1) => void;
  updatePassengerFlow: (open01: number, timeSec: number) => void;
}

interface ResourceTracker {
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
}

/**
 * Builds a detailed 3-car articulated Bangkok BTS Sukhumvit EMU Skytrain:
 * - Streamlined aerodynamic nose & tail cabs with recessed tinted windshields
 * - Animated sliding double passenger doors on both sides of every car
 * - Dark rubber accordion inter-car gangway couplers
 * - Dual steel wheel bogies + chassis skirt aligned to elevated track rails
 * - Roof HVAC pods, lightning strips & overhead pantograph frame
 * - LED destination display, dual headlight/taillight housings
 * - Animated silhouette passengers moving out/in during open-door dwell
 */
export function buildArticulatedBtsTrain(
  tracker: ResourceTracker,
  accentMat: THREE.Material,
  whiteBodyMat: THREE.Material
): BtsTrainRig {
  const train = new THREE.Group();

  const darkTrimMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.55 })
  );
  const skirtMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.52, metalness: 0.6 })
  );
  const rubberMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9, metalness: 0.05 })
  );
  const steelMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.85 })
  );
  const glassMat = tracker.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x1e3a5f,
      roughness: 0.12,
      metalness: 0.25,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.42,
    })
  );
  const doorGlassMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
      roughness: 0.18,
    })
  );
  const doorFrameMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.45 })
  );
  const headMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 2.4 })
  );
  const tailMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 2.1 })
  );
  const ledMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.6 })
  );
  const doorIndicatorMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.2 })
  );
  const paxMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72 })
  );

  const carLen = 10.6;
  const carW = 2.86;
  const carH = 2.55;
  const carZs = [-11.8, 0, 11.8];

  const mainBodyGeo = tracker.trackGeo(new THREE.BoxGeometry(carW, carH, carLen));
  const roofCrownGeo = tracker.trackGeo(new THREE.BoxGeometry(carW - 0.32, 0.26, carLen - 0.1));
  const skirtGeo = tracker.trackGeo(new THREE.BoxGeometry(carW + 0.04, 0.42, carLen));
  const stripeLowGeo = tracker.trackGeo(new THREE.BoxGeometry(carW + 0.08, 0.24, carLen + 0.02));
  const stripeTopGeo = tracker.trackGeo(new THREE.BoxGeometry(carW + 0.07, 0.14, carLen + 0.02));
  const windowBandGeo = tracker.trackGeo(new THREE.BoxGeometry(carW + 0.03, 0.86, carLen - 0.9));
  const doorPanelGeo = tracker.trackGeo(new THREE.BoxGeometry(0.06, 1.88, 0.62));
  const doorWinGeo = tracker.trackGeo(new THREE.BoxGeometry(0.08, 0.72, 0.44));
  const hvacGeo = tracker.trackGeo(new THREE.BoxGeometry(1.65, 0.32, 2.25));
  const wheelGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.16, 12));
  wheelGeo.rotateZ(Math.PI / 2);
  const bogieFrameGeo = tracker.trackGeo(new THREE.BoxGeometry(2.1, 0.26, 2.4));
  const gangwayGeo = tracker.trackGeo(new THREE.BoxGeometry(2.38, 2.24, 1.28));
  const ribGeo = tracker.trackGeo(new THREE.BoxGeometry(2.44, 2.28, 0.09));
  const pillarGeo = tracker.trackGeo(new THREE.BoxGeometry(0.07, 1.0, 0.14));

  const slidingDoors: Array<{ mesh: THREE.Group; baseZ: number; dir: -1 | 1 }> = [];
  const paxFigures: Array<{ mesh: THREE.Group; side: -1 | 1; doorZ: number; phaseOffset: number }> = [];

  for (let ci = 0; ci < carZs.length; ci++) {
    const cz = carZs[ci];
    const car = new THREE.Group();
    car.position.set(0, 0, cz);

    // Lower under-chassis skirt + main body + beveled crown roof
    const skirt = new THREE.Mesh(skirtGeo, skirtMat);
    skirt.position.y = 0.74;
    const body = new THREE.Mesh(mainBodyGeo, whiteBodyMat);
    body.position.y = 2.18;
    const roofCrown = new THREE.Mesh(roofCrownGeo, doorFrameMat);
    roofCrown.position.y = 3.55;
    const lowStripe = new THREE.Mesh(stripeLowGeo, accentMat);
    lowStripe.position.y = 1.06;
    const topStripe = new THREE.Mesh(stripeTopGeo, accentMat);
    topStripe.position.y = 3.34;
    const windows = new THREE.Mesh(windowBandGeo, glassMat);
    windows.position.y = 2.38;

    car.add(skirt, body, roofCrown, lowStripe, topStripe, windows);

    // Window mullions / structural side pillars
    for (const pz of [-4.0, -2.0, 0, 2.0, 4.0]) {
      for (const side of [-1, 1] as const) {
        const pillar = new THREE.Mesh(pillarGeo, doorFrameMat);
        pillar.position.set(side * (carW * 0.5 + 0.02), 2.38, pz);
        car.add(pillar);
      }
    }

    // Two sets of animated sliding double doors on both sides of every car
    for (const doorCenterZ of [-2.8, 2.8]) {
      for (const side of [-1, 1] as const) {
        for (const leafDir of [-1, 1] as const) {
          const leaf = new THREE.Group();
          const panel = new THREE.Mesh(doorPanelGeo, doorFrameMat);
          const dWin = new THREE.Mesh(doorWinGeo, doorGlassMat);
          dWin.position.y = 0.36;
          leaf.add(panel, dWin);
          const baseZ = doorCenterZ + leafDir * 0.33;
          leaf.position.set(side * (carW * 0.5 + 0.03), 1.98, baseZ);
          car.add(leaf);
          slidingDoors.push({ mesh: leaf, baseZ, dir: leafDir });
        }

        // Subtle door-open status indicator LED above doorway
        const ind = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.06, 0.08, 0.52)), doorIndicatorMat);
        ind.position.set(side * (carW * 0.5 + 0.05), 3.04, doorCenterZ);
        car.add(ind);

        // Passenger silhouette stepping toward/from platform doorway
        const pax = new THREE.Group();
        const torso = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.18, 0.16, 0.9, 8)), paxMat);
        torso.position.y = 0.95;
        const head = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.16, 8, 8)), paxMat);
        head.position.y = 1.56;
        pax.add(torso, head);
        pax.visible = false;
        pax.position.set(side * (carW * 0.5 + 0.9), 0.72, doorCenterZ);
        car.add(pax);
        paxFigures.push({
          mesh: pax,
          side,
          doorZ: doorCenterZ,
          phaseOffset: (ci * 0.7 + doorCenterZ * 0.15 + side * 0.25),
        });
      }
    }

    // Roof HVAC pods
    for (const hz of [-2.9, 2.9]) {
      const hvac = new THREE.Mesh(hvacGeo, darkTrimMat);
      hvac.position.set(0, 3.8, hz);
      car.add(hvac);
    }

    // Dual steel wheel bogies resting flush near track rail heads
    for (const bz of [-3.6, 3.6]) {
      const bogie = new THREE.Mesh(bogieFrameGeo, rubberMat);
      bogie.position.set(0, 0.44, bz);
      car.add(bogie);
      for (const wz of [-0.78, 0.78]) {
        for (const side of [-1, 1] as const) {
          const wh = new THREE.Mesh(wheelGeo, steelMat);
          wh.position.set(side * 0.98, 0.36, bz + wz);
          car.add(wh);
        }
      }
    }

    train.add(car);

    // Center car roof pantograph frame
    if (ci === 1) {
      const pantoBase = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.4, 0.12, 1.5)), steelMat);
      pantoBase.position.set(0, 3.74, 0);
      const armL = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.08, 0.95, 0.08)), steelMat);
      armL.position.set(-0.4, 4.12, -0.2);
      armL.rotation.x = 0.45;
      const armR = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.08, 0.95, 0.08)), steelMat);
      armR.position.set(0.4, 4.12, -0.2);
      armR.rotation.x = 0.45;
      const collectorBar = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.85, 0.08, 0.14)), darkTrimMat);
      collectorBar.position.set(0, 4.52, -0.42);
      train.add(pantoBase, armL, armR, collectorBar);
    }
  }

  // Accordion flexible gangway couplers between cars
  for (const gz of [-5.9, 5.9]) {
    const core = new THREE.Mesh(gangwayGeo, rubberMat);
    core.position.set(0, 2.1, gz);
    train.add(core);
    for (const rz of [-0.36, -0.12, 0.12, 0.36]) {
      const rib = new THREE.Mesh(ribGeo, darkTrimMat);
      rib.position.set(0, 2.1, gz + rz);
      train.add(rib);
    }
  }

  // Aerodynamic beveled nose & tail cabs
  const buildCabNose = (endSign: 1 | -1) => {
    const cab = new THREE.Group();
    const noseZ = endSign * (11.8 + carLen * 0.5);
    const noseBody = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(carW - 0.14, 2.15, 0.85)), whiteBodyMat);
    noseBody.position.set(0, 1.98, noseZ + endSign * 0.42);
    noseBody.rotation.x = endSign * 0.12;
    const windshield = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(carW - 0.48, 0.92, 0.22)), glassMat);
    windshield.position.set(0, 2.52, noseZ + endSign * 0.78);
    windshield.rotation.x = endSign * 0.18;
    const ledSign = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.55, 0.22, 0.1)), ledMat);
    ledSign.position.set(0, 3.16, noseZ + endSign * 0.68);
    const bumper = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(carW - 0.28, 0.42, 0.48)), skirtMat);
    bumper.position.set(0, 0.72, noseZ + endSign * 0.72);
    cab.add(noseBody, windshield, ledSign, bumper);

    // Dual headlight & taillight pods
    for (const side of [-0.9, 0.9]) {
      const lamp = new THREE.Mesh(
        tracker.trackGeo(new THREE.BoxGeometry(0.46, 0.22, 0.16)),
        endSign === 1 ? headMat : tailMat
      );
      lamp.position.set(side, 1.18, noseZ + endSign * 0.86);
      cab.add(lamp);
    }
    return cab;
  };
  train.add(buildCabNose(1), buildCabNose(-1));

  return {
    group: train,
    applyDoorOpen(open01: number) {
      const k = Math.max(0, Math.min(1, open01));
      const slideDist = k * 0.56;
      for (let i = 0; i < slidingDoors.length; i++) {
        const d = slidingDoors[i];
        d.mesh.position.z = d.baseZ + d.dir * slideDist;
      }
      doorIndicatorMat.emissiveIntensity = k > 0.1 ? 2.4 : 0.18;
      doorIndicatorMat.color.setHex(k > 0.1 ? 0x4ade80 : 0x38bdf8);
      doorIndicatorMat.emissive.setHex(k > 0.1 ? 0x22c55e : 0x38bdf8);
    },
    setLightsForPhase(phase: BtsPhase) {
      if (phase === 'decelerating' || phase === 'boarding' || phase === 'opening_doors' || phase === 'closing_doors') {
        tailMat.emissiveIntensity = 3.2;
      } else {
        tailMat.emissiveIntensity = 1.8;
      }
    },
    updatePassengerFlow(open01: number, timeSec: number) {
      const active = open01 > 0.55;
      for (let i = 0; i < paxFigures.length; i++) {
        const pf = paxFigures[i];
        pf.mesh.visible = active && i % 2 === 0;
        if (pf.mesh.visible) {
          const cycle = (Math.sin(timeSec * 1.9 + pf.phaseOffset) + 1) * 0.5;
          pf.mesh.position.x = pf.side * (carW * 0.5 + 0.35 + cycle * 1.25);
        }
      }
    },
  };
}
