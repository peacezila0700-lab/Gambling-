import * as THREE from 'three';
import { CityBoxCollider } from './cityCollisions';
import { ResourceTracker } from './playerController';
import { MAJOR_ZONES, MEGA_LANDMARK_APPROACHES, RACETRACK_CURVE_POINTS } from './worldLayout';

export interface RacetrackLapResult {
  finishedLap: boolean;
  startedTimer?: boolean;
  lapTimeSec?: number;
  bestLapSec?: number;
}

export interface CityMegaLandmarksController {
  colliders: CityBoxCollider[];
  update: (dt: number, nowSec: number) => void;
  checkRacetrackLap: (x: number, z: number, nowSec: number) => RacetrackLapResult;
}

/**
 * Builds Bangkok x Miami's 3 Mega-Landmarks on reserved worldLayout.ts plots:
 * 1. Bangkok-Miami International Airport (North): 240m Runway, Glass Terminal, 32m ATC Tower & Flying Jetliner
 * 2. Rajamangala Neon Stadium (South-East): Tiered Oval Arena, Floodlights & Striped Pitch
 * 3. Bangkok International Circuit (South-West): Drivable Asphalt Track, Red/White Apex Curbs, Pit Garages & Lap Timer
 */
export function buildCityMegaLandmarks(
  targetGroup: THREE.Group,
  tracker: ResourceTracker
): CityMegaLandmarksController {
  const childStartIdx = targetGroup.children.length;
  const colliders: CityBoxCollider[] = [];

  const asphaltMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e2533, roughness: 0.56, metalness: 0.12 }));
  const trackTarmacMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.48, metalness: 0.16 }));
  const concreteMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.82 }));
  const lightConcreteMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72 }));
  const darkSteelMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.75 }));
  const whitePaintMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }));
  const glassCyanMat = tracker.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      roughness: 0.14,
      metalness: 0.4,
      emissive: 0x082f49,
      emissiveIntensity: 0.45,
    })
  );
  const neonCyanMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.7 })
  );
  const neonAmberMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 1.8 })
  );
  const neonEmeraldMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 1.6 })
  );
  const curbRedMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.5 }));
  const curbWhiteMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
  const pitchGreenMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.86 }));
  const pitchLightMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.86 }));

  // Helper: Draw a paved road segment between 2 points (pre-rotated in XZ so rotation.y aligns exact yaw)
  const addFlatRibbon = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    width: number,
    yPos: number,
    mat: THREE.Material
  ) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const yaw = Math.atan2(x2 - x1, z2 - z1);
    const geo = tracker.trackGeo(new THREE.PlaneGeometry(width, len));
    geo.rotateX(-Math.PI / 2);
    const strip = new THREE.Mesh(geo, mat);
    strip.rotation.y = yaw;
    strip.position.set((x1 + x2) / 2, yPos, (z1 + z2) / 2);
    strip.receiveShadow = true;
    targetGroup.add(strip);
  };

  // Paved connector avenues from urban perimeter roads into all 3 Mega-Landmarks
  for (const app of MEGA_LANDMARK_APPROACHES) {
    addFlatRibbon(app.x1, app.z1, app.x2, app.z2, app.width, 0.03, asphaltMat);
    addFlatRibbon(app.x1, app.z1, app.x2, app.z2, 0.3, 0.038, neonAmberMat);
  }

  // =========================================================================
  // 1. BANGKOK-MIAMI INTERNATIONAL AIRPORT (North: X in [-180..96], Z in [-400..-275])
  // =========================================================================
  const { AIRPORT_ZONE } = MAJOR_ZONES;
  const rw = AIRPORT_ZONE.runway;
  let atcRadar: THREE.Object3D | null = null;
  let flyingPlane: THREE.Group | null = null;

  {
    const apGroup = new THREE.Group();
    const tarmacPad = new THREE.Mesh(tracker.trackGeo(new THREE.PlaneGeometry(274, 124)), concreteMat);
    tarmacPad.rotation.x = -Math.PI / 2;
    tarmacPad.position.set(-42, 0.015, -338);
    tarmacPad.receiveShadow = true;
    apGroup.add(tarmacPad);

    // 240m East-West Runway + Taxiway Apron
    const rwLen = rw.x2 - rw.x1;
    const runwayDeck = new THREE.Mesh(tracker.trackGeo(new THREE.PlaneGeometry(rwLen, rw.width)), trackTarmacMat);
    runwayDeck.rotation.x = -Math.PI / 2;
    runwayDeck.position.set((rw.x1 + rw.x2) / 2, 0.04, rw.z);
    runwayDeck.receiveShadow = true;
    apGroup.add(runwayDeck);

    const apron = new THREE.Mesh(tracker.trackGeo(new THREE.PlaneGeometry(124, 38)), trackTarmacMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(-30, 0.036, -340);
    apron.receiveShadow = true;
    apGroup.add(apron);

    // Piano Keys Thresholds + Centerline Dashes + Runway Edge Lights
    const pianoGeo = tracker.trackGeo(new THREE.PlaneGeometry(4.5, 1.4));
    for (const endX of [rw.x1 + 7, rw.x2 - 7]) {
      for (let k = -3; k <= 3; k++) {
        if (k === 0) continue;
        const stripe = new THREE.Mesh(pianoGeo, whitePaintMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(endX, 0.055, rw.z + k * 2.8);
        apGroup.add(stripe);
      }
    }
    const dashGeo = tracker.trackGeo(new THREE.PlaneGeometry(8.5, 0.65));
    for (let dx = rw.x1 + 22; dx <= rw.x2 - 22; dx += 18) {
      const dash = new THREE.Mesh(dashGeo, whitePaintMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(dx, 0.055, rw.z);
      apGroup.add(dash);
    }
    const edgeLightGeo = tracker.trackGeo(new THREE.SphereGeometry(0.28, 6, 5));
    for (let lx = rw.x1 + 6; lx <= rw.x2 - 6; lx += 16) {
      for (const lz of [rw.z - rw.width / 2 - 0.5, rw.z + rw.width / 2 + 0.5]) {
        const bulb = new THREE.Mesh(edgeLightGeo, lx > rw.x2 - 48 || lx < rw.x1 + 48 ? neonAmberMat : neonCyanMat);
        bulb.position.set(lx, 0.16, lz);
        apGroup.add(bulb);
      }
    }

    // Modern Curved-Wing Passenger Terminal Building (center -40, -310)
    const tx = AIRPORT_ZONE.terminal.x;
    const tz = AIRPORT_ZONE.terminal.z;
    const termHall = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(62, 10.5, 20)), darkSteelMat);
    termHall.position.set(tx, 5.25, tz);
    const glassCurtain = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(62.4, 7.6, 20.4)), glassCyanMat);
    glassCurtain.position.set(tx, 4.4, tz);
    const roofCanopy = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(68, 1.1, 26)), lightConcreteMat);
    roofCanopy.position.set(tx, 10.8, tz);
    const bkkSign = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(24, 1.4, 0.4)), neonCyanMat);
    bkkSign.position.set(tx, 12.1, tz + 12.8);
    apGroup.add(termHall, glassCurtain, roofCanopy, bkkSign);

    // 3 Glass Boarding Jetbridges extending South -> Runway Gates (Wait: terminal is at z=-310, runway at z=-362 -> North is -Z!)
    const jetwayGeo = tracker.trackGeo(new THREE.BoxGeometry(2.8, 2.6, 14));
    for (const jx of [tx - 18, tx, tx + 18]) {
      const jet = new THREE.Mesh(jetwayGeo, lightConcreteMat);
      jet.position.set(jx, 4.2, tz - 15);
      apGroup.add(jet);
    }
    colliders.push({ minX: tx - 32, maxX: tx + 32, minZ: tz - 11, maxZ: tz + 11 });

    // 32m Air Traffic Control (ATC) Tower + Spinning Roof Radar (48, -318)
    const ax = AIRPORT_ZONE.atc.x;
    const az = AIRPORT_ZONE.atc.z;
    const towerBase = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(8, 3.5, 8)), concreteMat);
    towerBase.position.set(ax, 1.75, az);
    const towerShaft = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(2.2, 3.1, 24, 12)), lightConcreteMat);
    towerShaft.position.set(ax, 15.5, az);
    const cab = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(5.6, 3.6, 4.2, 10)), glassCyanMat);
    cab.position.set(ax, 28.5, az);
    const cabRoof = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(6.2, 5.8, 0.8, 10)), darkSteelMat);
    cabRoof.position.set(ax, 31.0, az);
    const radarGroup = new THREE.Group();
    radarGroup.position.set(ax, 32.2, az);
    const radarBar = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(5.2, 0.75, 0.45)), neonAmberMat);
    radarGroup.add(radarBar);
    atcRadar = radarGroup;
    apGroup.add(towerBase, towerShaft, cab, cabRoof, radarGroup);
    colliders.push({ minX: ax - 4.5, maxX: ax + 4.5, minZ: az - 4.5, maxZ: az + 4.5 });

    // Helper: Build Sculpted Jetliner (Swept Wings, Winglets, Windows, Turbofans & Nose/Main Landing Gear)
    const buildJetliner = (accentMat: THREE.Material, gearDeployed = true) => {
      const plane = new THREE.Group();
      const fuselage = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(1.7, 1.65, 22, 14)), whitePaintMat);
      fuselage.rotation.z = Math.PI / 2;
      fuselage.position.y = 3.2;
      const tailCone = new THREE.Mesh(tracker.trackGeo(new THREE.ConeGeometry(1.65, 3.8, 12)), whitePaintMat);
      tailCone.rotation.z = Math.PI / 2;
      tailCone.position.set(-12.8, 3.35, 0);
      const nose = new THREE.Mesh(tracker.trackGeo(new THREE.ConeGeometry(1.65, 4.4, 14)), whitePaintMat);
      nose.rotation.z = -Math.PI / 2;
      nose.position.set(13.2, 3.18, 0);
      const cockpitGlass = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.85, 0.58, 2.2)), glassCyanMat);
      cockpitGlass.position.set(11.6, 3.78, 0);
      cockpitGlass.rotation.z = -0.28;
      const cabinWinStrip = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(17.8, 0.42, 3.44)), glassCyanMat);
      cabinWinStrip.position.set(-0.2, 3.5, 0);
      const liveryStripe = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(19.2, 0.24, 3.46)), accentMat);
      liveryStripe.position.set(-0.4, 2.96, 0);

      // Center wingbox + swept left/right wings + upturned winglets
      const wingBox = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(5.2, 0.46, 5.0)), lightConcreteMat);
      wingBox.position.set(1.2, 2.35, 0);
      const halfWingGeo = tracker.trackGeo(new THREE.BoxGeometry(3.8, 0.26, 11.4));
      const wingletGeo = tracker.trackGeo(new THREE.BoxGeometry(1.55, 1.38, 0.18));
      const engGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.68, 0.58, 2.8, 12));
      const intakeGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.56, 0.56, 0.22, 12));

      for (const side of [-1, 1] as const) {
        const halfWing = new THREE.Mesh(halfWingGeo, lightConcreteMat);
        halfWing.position.set(0.2, 2.48, side * 7.4);
        halfWing.rotation.y = side * 0.34;
        halfWing.rotation.x = -side * 0.045;
        const winglet = new THREE.Mesh(wingletGeo, accentMat);
        winglet.position.set(-1.95, 3.3, side * 12.6);
        winglet.rotation.x = side * 0.22;

        const eng = new THREE.Mesh(engGeo, darkSteelMat);
        eng.rotation.z = Math.PI / 2;
        eng.position.set(1.9, 1.72, side * 4.9);
        const intake = new THREE.Mesh(intakeGeo, neonCyanMat);
        intake.rotation.z = Math.PI / 2;
        intake.position.set(3.25, 1.72, side * 4.9);
        plane.add(halfWing, winglet, eng, intake);
      }

      const tailFin = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(4.0, 4.9, 0.36)), accentMat);
      tailFin.position.set(-9.9, 5.7, 0);
      tailFin.rotation.z = 0.24;
      for (const side of [-1, 1] as const) {
        const hStab = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.1, 0.24, 4.6)), lightConcreteMat);
        hStab.position.set(-10.1, 3.65, side * 2.35);
        hStab.rotation.y = side * 0.32;
        plane.add(hStab);
      }

      // Deployed Nose Gear + Twin 4-Wheel Main Landing Gear Bogies resting cleanly at y=0
      if (gearDeployed) {
        const tireGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.46, 0.46, 0.28, 12));
        tireGeo.rotateX(Math.PI / 2);
        const noseTireGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 10));
        noseTireGeo.rotateX(Math.PI / 2);

        const noseStrut = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.11, 0.12, 1.65, 8)), lightConcreteMat);
        noseStrut.position.set(10.2, 1.18, 0);
        plane.add(noseStrut);
        for (const nz of [-0.22, 0.22]) {
          const nw = new THREE.Mesh(noseTireGeo, trackTarmacMat);
          nw.position.set(10.2, 0.36, nz);
          plane.add(nw);
        }

        const mainStrutGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 1.95, 8));
        const bogieBeamGeo = tracker.trackGeo(new THREE.BoxGeometry(1.5, 0.16, 0.24));
        for (const gz of [-2.85, 2.85]) {
          const mStrut = new THREE.Mesh(mainStrutGeo, lightConcreteMat);
          mStrut.position.set(0.35, 1.45, gz);
          const beam = new THREE.Mesh(bogieBeamGeo, darkSteelMat);
          beam.position.set(0.35, 0.48, gz);
          plane.add(mStrut, beam);
          for (const bx of [-0.52, 0.52]) {
            for (const bz of [-0.28, 0.28]) {
              const wheel = new THREE.Mesh(tireGeo, trackTarmacMat);
              wheel.position.set(0.35 + bx, 0.46, gz + bz);
              plane.add(wheel);
            }
          }
        }
      }

      plane.add(fuselage, tailCone, nose, cockpitGlass, cabinWinStrip, liveryStripe, wingBox, tailFin);
      return plane;
    };

    const p1 = buildJetliner(neonCyanMat, true);
    p1.position.set(tx - 18, 0, tz - 29);
    p1.rotation.y = Math.PI / 2;
    const p2 = buildJetliner(neonAmberMat, true);
    p2.position.set(tx + 18, 0, tz - 29);
    p2.rotation.y = Math.PI / 2;
    apGroup.add(p1, p2);
    colliders.push(
      { minX: tx - 26, maxX: tx - 10, minZ: tz - 35, maxZ: tz - 23 },
      { minX: tx + 10, maxX: tx + 26, minZ: tz - 35, maxZ: tz - 23 }
    );

    flyingPlane = buildJetliner(neonEmeraldMat, false);
    flyingPlane.scale.setScalar(1.05);
    flyingPlane.position.set(168, 54, -395);
    apGroup.add(flyingPlane);

    targetGroup.add(apGroup);
  }

  // =========================================================================
  // 2. RAJAMANGALA NEON STADIUM (South-East: cx=30, cz=336)
  // =========================================================================
  {
    const { STADIUM_ZONE } = MAJOR_ZONES;
    const stGroup = new THREE.Group();
    stGroup.position.set(STADIUM_ZONE.cx, 0, STADIUM_ZONE.cz);

    const outerApron = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(114, 0.24, 96)), concreteMat);
    outerApron.position.y = 0.12;
    stGroup.add(outerApron);

    // Striped Lush Emerald Football Pitch (64m x 42m)
    const stripeW = 8;
    const stripeGeo = tracker.trackGeo(new THREE.PlaneGeometry(stripeW, 42));
    for (let s = 0; s < 8; s++) {
      const strip = new THREE.Mesh(stripeGeo, s % 2 === 0 ? pitchGreenMat : pitchLightMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(-28 + s * stripeW, 0.28, 0);
      stGroup.add(strip);
    }

    // Crisp White Pitch Lines + Center Circle + Goals
    const sideLineGeo = tracker.trackGeo(new THREE.PlaneGeometry(64, 0.45));
    const endLineGeo = tracker.trackGeo(new THREE.PlaneGeometry(0.45, 42));
    const lineN = new THREE.Mesh(sideLineGeo, whitePaintMat);
    lineN.rotation.x = -Math.PI / 2;
    lineN.position.set(0, 0.31, -21);
    const lineS = new THREE.Mesh(sideLineGeo, whitePaintMat);
    lineS.rotation.x = -Math.PI / 2;
    lineS.position.set(0, 0.31, 21);
    const lineW = new THREE.Mesh(endLineGeo, whitePaintMat);
    lineW.rotation.x = -Math.PI / 2;
    lineW.position.set(-32, 0.31, 0);
    const lineE = new THREE.Mesh(endLineGeo, whitePaintMat);
    lineE.rotation.x = -Math.PI / 2;
    lineE.position.set(32, 0.31, 0);
    const midLine = new THREE.Mesh(endLineGeo, whitePaintMat);
    midLine.rotation.x = -Math.PI / 2;
    midLine.position.set(0, 0.31, 0);
    const midCircle = new THREE.Mesh(tracker.trackGeo(new THREE.RingGeometry(5.8, 6.25, 32)), whitePaintMat);
    midCircle.rotation.x = -Math.PI / 2;
    midCircle.position.set(0, 0.31, 0);
    stGroup.add(lineN, lineS, lineW, lineE, midLine, midCircle);

    for (const gx of [-32.2, 32.2]) {
      const crossbar = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.3, 0.25, 7.6)), whitePaintMat);
      crossbar.position.set(gx, 2.7, 0);
      const postA = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.3, 2.7, 0.25)), whitePaintMat);
      postA.position.set(gx, 1.35, -3.7);
      const postB = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.3, 2.7, 0.25)), whitePaintMat);
      postB.position.set(gx, 1.35, 3.7);
      stGroup.add(crossbar, postA, postB);
    }

    // Tiered Grandstands (West, East, South + Open North Gate Plaza at Z = -28..280)
    const buildStand = (w: number, h: number, d: number, px: number, pz: number, rotY = 0) => {
      const lower = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(w, h * 0.52, d)), lightConcreteMat);
      lower.position.set(px, h * 0.26, pz);
      lower.rotation.y = rotY;
      const upper = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(w * 0.96, h * 0.45, d * 0.72)), concreteMat);
      upper.position.set(px, h * 0.72, pz);
      upper.rotation.y = rotY;
      const roof = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(w + 2, 0.9, d + 4)), darkSteelMat);
      roof.position.set(px, h + 1.5, pz);
      roof.rotation.y = rotY;
      const rimIsEW = w >= d;
      const rim = new THREE.Mesh(
        tracker.trackGeo(new THREE.BoxGeometry(rimIsEW ? w + 2.2 : 0.5, 0.55, rimIsEW ? 0.5 : d + 4.2)),
        neonEmeraldMat
      );
      rim.position.set(
        px + (rimIsEW ? 0 : px >= 0 ? -(w * 0.5 + 1.1) : w * 0.5 + 1.1),
        h + 1.5,
        pz + (rimIsEW ? (pz >= 0 ? -(d * 0.5 + 2.1) : d * 0.5 + 2.1) : 0)
      );
      rim.rotation.y = rotY;
      stGroup.add(lower, upper, roof, rim);
    };
    buildStand(76, 13, 12, 0, 29, 0); // South Stand
    buildStand(32, 13, 12, -23, -29, 0); // North-West Stand (leaves center gate Z = -29 clear for walk-in marker!)
    buildStand(32, 13, 12, 23, -29, 0); // North-East Stand
    buildStand(13, 13, 42, -41, 0, 0); // West Stand
    buildStand(13, 13, 42, 41, 0, 0); // East Stand

    // 4 Towering Floodlight Masts
    const mastGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.65, 1.0, 28, 8));
    const headGeo = tracker.trackGeo(new THREE.BoxGeometry(6.8, 3.2, 0.9));
    for (const [fx, fz] of [
      [-45, -31],
      [45, -31],
      [-45, 31],
      [45, 31],
    ] as const) {
      const mast = new THREE.Mesh(mastGeo, darkSteelMat);
      mast.position.set(fx, 14, fz);
      const bank = new THREE.Mesh(headGeo, neonAmberMat);
      bank.position.set(fx, 28.4, fz);
      bank.lookAt(0, 0, 0);
      stGroup.add(mast, bank);
    }

    targetGroup.add(stGroup);
    colliders.push(
      { minX: STADIUM_ZONE.cx - 48, maxX: STADIUM_ZONE.cx - 34, minZ: STADIUM_ZONE.cz - 21.5, maxZ: STADIUM_ZONE.cz + 21.5 },
      { minX: STADIUM_ZONE.cx + 34, maxX: STADIUM_ZONE.cx + 48, minZ: STADIUM_ZONE.cz - 21.5, maxZ: STADIUM_ZONE.cz + 21.5 },
      { minX: STADIUM_ZONE.cx - 40, maxX: STADIUM_ZONE.cx + 40, minZ: STADIUM_ZONE.cz + 22, maxZ: STADIUM_ZONE.cz + 36 },
      { minX: STADIUM_ZONE.cx - 40, maxX: STADIUM_ZONE.cx - 6, minZ: STADIUM_ZONE.cz - 36, maxZ: STADIUM_ZONE.cz - 22 },
      { minX: STADIUM_ZONE.cx + 6, maxX: STADIUM_ZONE.cx + 40, minZ: STADIUM_ZONE.cz - 36, maxZ: STADIUM_ZONE.cz - 22 }
    );
  }

  // =========================================================================
  // 3. BANGKOK INTERNATIONAL RACETRACK CIRCUIT (South-West: X in [-255..-75], Z in [292..408])
  // =========================================================================
  const { RACETRACK_ZONE } = MAJOR_ZONES;
  {
    const rtGroup = new THREE.Group();
    const infieldBase = new THREE.Mesh(tracker.trackGeo(new THREE.PlaneGeometry(188, 122)), pitchGreenMat);
    infieldBase.rotation.x = -Math.PI / 2;
    infieldBase.position.set(-162, 0.015, 348);
    infieldBase.receiveShadow = true;
    rtGroup.add(infieldBase);

    // Smooth Closed Catmull-Rom Circuit Tarmac Ribbon + Continuous White Track Limits + FIA Apex Kerbs
    {
      const pts = RACETRACK_CURVE_POINTS;
      const nPts = pts.length;
      const halfW = RACETRACK_ZONE.width * 0.5;
      const cols = 4;
      const tangents: Array<{ tx: number; tz: number; rx: number; rz: number; curv: number }> = [];
      for (let i = 0; i < nPts; i++) {
        const prev = pts[(i - 1 + nPts) % nPts];
        const curr = pts[i];
        const next = pts[(i + 1) % nPts];
        let tx = next.x - prev.x;
        let tz = next.z - prev.z;
        const len = Math.hypot(tx, tz) || 1;
        tx /= len;
        tz /= len;
        const ax = curr.x - prev.x;
        const az = curr.z - prev.z;
        const bx = next.x - curr.x;
        const bz = next.z - curr.z;
        const cross = ax * bz - az * bx;
        const curv = cross / ((Math.hypot(ax, az) * Math.hypot(bx, bz)) || 1);
        tangents.push({ tx, tz, rx: -tz, rz: tx, curv });
      }

      const positions = new Float32Array((nPts + 1) * cols * 3);
      const uvs = new Float32Array((nPts + 1) * cols * 2);
      const indices: number[] = [];
      for (let i = 0; i <= nPts; i++) {
        const p = pts[i % nPts];
        const t = tangents[i % nPts];
        const bank = THREE.MathUtils.clamp(t.curv * 0.22, -0.025, 0.025);
        for (let c = 0; c < cols; c++) {
          const frac = c / (cols - 1);
          const lat = (frac - 0.5) * 2 * halfW;
          const vi = i * cols + c;
          positions[vi * 3] = p.x + t.rx * lat;
          positions[vi * 3 + 1] = 0.055 + Math.abs(lat) * Math.abs(bank);
          positions[vi * 3 + 2] = p.z + t.rz * lat;
          uvs[vi * 2] = frac;
          uvs[vi * 2 + 1] = i * 0.25;
        }
        if (i < nPts) {
          for (let c = 0; c < cols - 1; c++) {
            const a = i * cols + c;
            const b = a + 1;
            const d = (i + 1) * cols + c;
            const e = d + 1;
            indices.push(a, d, b, b, d, e);
          }
        }
      }
      const trackGeo = tracker.trackGeo(new THREE.BufferGeometry());
      trackGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      trackGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      trackGeo.setIndex(indices);
      trackGeo.computeVertexNormals();
      const trackMesh = new THREE.Mesh(trackGeo, trackTarmacMat);
      trackMesh.receiveShadow = true;
      rtGroup.add(trackMesh);

      // Continuous FIA White Track Limit Stripes & Red/White Apex Kerbs on Corners
      const kerbGeo = tracker.trackGeo(new THREE.BoxGeometry(1.4, 0.14, 2.8));
      const stripeGeo = tracker.trackGeo(new THREE.BoxGeometry(0.28, 0.02, 2.8));
      for (let i = 0; i < nPts; i++) {
        const p = pts[i];
        const t = tangents[i];
        const yaw = Math.atan2(t.tx, t.tz);
        for (const side of [-1, 1] as const) {
          const sx = p.x + t.rx * side * (halfW - 0.35);
          const sz = p.z + t.rz * side * (halfW - 0.35);
          const st = new THREE.Mesh(stripeGeo, whitePaintMat);
          st.position.set(sx, 0.06, sz);
          st.rotation.y = yaw;
          rtGroup.add(st);
        }
        if (Math.abs(t.curv) > 0.045) {
          const kerbSide = t.curv > 0 ? -1 : 1;
          for (const side of [kerbSide, -kerbSide] as const) {
            const kx = p.x + t.rx * side * (halfW + 0.72);
            const kz = p.z + t.rz * side * (halfW + 0.72);
            const kerb = new THREE.Mesh(kerbGeo, i % 2 === 0 ? curbRedMat : curbWhiteMat);
            kerb.position.set(kx, 0.075, kz);
            kerb.rotation.y = yaw;
            rtGroup.add(kerb);
          }
        }
      }
    }

    // Start/Finish Timing Gantry + Checkered Line at (-155, 296)
    const sl = RACETRACK_ZONE.startLine;
    const postGeo = tracker.trackGeo(new THREE.BoxGeometry(0.9, 7.6, 0.9));
    const postN = new THREE.Mesh(postGeo, darkSteelMat);
    postN.position.set(sl.x, 3.8, sl.z - 8.6);
    const postS = new THREE.Mesh(postGeo, darkSteelMat);
    postS.position.set(sl.x, 3.8, sl.z + 8.6);
    const gantryBeam = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.4, 1.5, 18.2)), neonCyanMat);
    gantryBeam.position.set(sl.x, 7.4, sl.z);
    const checkGeo = tracker.trackGeo(new THREE.PlaneGeometry(1.2, 1.2));
    for (let cz = -6.6; cz <= 6.6; cz += 1.2) {
      for (let row = 0; row < 2; row++) {
        const sq = new THREE.Mesh(
          checkGeo,
          (Math.round(cz / 1.2) + row) % 2 === 0 ? whitePaintMat : darkSteelMat
        );
        sq.rotation.x = -Math.PI / 2;
        sq.position.set(sl.x - 0.6 + row * 1.2, 0.055, sl.z + cz);
        rtGroup.add(sq);
      }
    }
    rtGroup.add(postN, postS, gantryBeam);

    // Pit Lane Garages Building (Infield center at -155, 322, well clear of Z=296 & Z=366 track!)
    const pitBldg = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(44, 5.2, 11)), lightConcreteMat);
    pitBldg.position.set(-155, 2.6, 322);
    const pitRoof = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(46, 0.7, 13)), darkSteelMat);
    pitRoof.position.set(-155, 5.5, 322);
    const pitNeon = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(45, 0.55, 0.35)), curbRedMat);
    pitNeon.position.set(-155, 4.9, 316.4);
    rtGroup.add(pitBldg, pitRoof, pitNeon);
    colliders.push({ minX: -178, maxX: -132, minZ: 316, maxZ: 328 });

    // Main Straight Spectator Grandstand + Steel Support Pillars (ZERO floating roof!)
    const gsDeck = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(48, 6.2, 8)), concreteMat);
    gsDeck.position.set(-185, 3.1, 276);
    const gsRoof = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(50, 0.6, 11)), darkSteelMat);
    gsRoof.position.set(-185, 7.6, 277);
    rtGroup.add(gsDeck, gsRoof);
    const gsColGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.28, 0.32, 7.4, 8));
    for (const gx of [-208, -196.5, -185, -173.5, -162] as const) {
      const col = new THREE.Mesh(gsColGeo, darkSteelMat);
      col.position.set(gx, 3.7, 272.5);
      rtGroup.add(col);
    }
    colliders.push({ minX: -210, maxX: -160, minZ: 271.5, maxZ: 280.5 });

    targetGroup.add(rtGroup);
  }

  for (let idx = childStartIdx; idx < targetGroup.children.length; idx++) {
    targetGroup.children[idx].traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        const mat = m.material as THREE.Material | undefined;
        if (mat && !mat.transparent) {
          m.castShadow = !(m.geometry instanceof THREE.PlaneGeometry);
          m.receiveShadow = true;
        }
      }
    });
  }

  // Live Circuit Time-Attack State (Strict Sequential 3-Sector Validation: S1 -> S2 -> S3 -> Start/Finish)
  let lapStartSec: number | null = null;
  let bestLapSec: number | undefined;
  let sectorProgress = 0; // 0 = awaiting S1, 1 = S1 passed, 2 = S2 passed, 3 = S3 passed (ready to finish)
  let wasAtStartLine = false;

  return {
    colliders,
    update: (dt, nowSec) => {
      if (atcRadar) {
        atcRadar.rotation.y += dt * 1.45;
      }
      if (flyingPlane) {
        const flightAngle = nowSec * 0.24;
        const px = -42 + Math.cos(flightAngle) * 210;
        const pz = -395 + Math.sin(flightAngle) * 46;
        const py = 54 + Math.sin(flightAngle * 2) * 14;
        const vx = -Math.sin(flightAngle) * 210;
        const vz = Math.cos(flightAngle) * 46;
        flyingPlane.position.set(px, py, pz);
        flyingPlane.rotation.order = 'YXZ';
        flyingPlane.rotation.y = Math.atan2(-vz, vx);
        flyingPlane.rotation.x = -(0.12 + 0.22 * Math.pow(Math.cos(flightAngle), 2));
        flyingPlane.rotation.z = Math.cos(flightAngle * 2) * 0.1;
      }
    },
    checkRacetrackLap: (x, z, nowSec): RacetrackLapResult => {
      if (x < RACETRACK_ZONE.minX - 10 || x > RACETRACK_ZONE.maxX + 10 || z < RACETRACK_ZONE.minZ - 10 || z > RACETRACK_ZONE.maxZ + 10) {
        return { finishedLap: false };
      }

      // Sequential sector gates support both CCW (West -> South -> East) and CW (East -> South -> West) laps
      if (lapStartSec !== null) {
        const inWest = x < -215 && z > 325;
        const inSouth = x > -195 && x < -120 && z > 368;
        const inEast = x > -105 && z < 365;
        if (sectorProgress === 0 && (inWest || inEast)) {
          sectorProgress = inWest ? 1 : -1;
        } else if ((sectorProgress === 1 || sectorProgress === -1) && inSouth) {
          sectorProgress = sectorProgress === 1 ? 2 : -2;
        } else if (sectorProgress === 2 && inEast) {
          sectorProgress = 3;
        } else if (sectorProgress === -2 && inWest) {
          sectorProgress = 3;
        }
      }

      const sl = RACETRACK_ZONE.startLine;
      const atStartLine = Math.abs(x - sl.x) <= 7.5 && Math.abs(z - sl.z) <= 10.5;
      if (atStartLine && !wasAtStartLine) {
        wasAtStartLine = true;
        const elapsed = lapStartSec !== null ? nowSec - lapStartSec : 0;
        if (lapStartSec !== null && sectorProgress === 3 && elapsed >= 6.0) {
          const lapTimeSec = Number(elapsed.toFixed(2));
          bestLapSec = bestLapSec !== undefined ? Math.min(bestLapSec, lapTimeSec) : lapTimeSec;
          lapStartSec = nowSec;
          sectorProgress = 0;
          return { finishedLap: true, lapTimeSec, bestLapSec };
        }
        lapStartSec = nowSec;
        sectorProgress = 0;
        return { finishedLap: false, startedTimer: true };
      }
      if (!atStartLine) {
        wasAtStartLine = false;
      }
      return { finishedLap: false };
    },
  };
}
