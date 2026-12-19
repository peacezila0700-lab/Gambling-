import * as THREE from 'three';
import { assetLibrary, normalizeGltfRoot } from './assetLibrary';
import {
  CITY_LANDMARKS,
  CityBoxCollider,
  CityLandmarkDef,
  getTrafficSignalState,
  groundHeightAt,
  VICTORY_ROUNDABOUT,
} from './cityCollisions';
import { ResourceTracker } from './playerController';
import { BTS_CORRIDOR, TOUGE_WAYPOINTS } from './worldLayout';
import {
  BtsTrainSimulation,
  BtsTrainSnapshot,
  buildArticulatedBtsTrain,
} from './btsSkytrain';

export interface CityLandmarksController {
  colliders: CityBoxCollider[];
  setMissionBeacon: (target: { x: number; z: number } | null) => void;
  getBtsStatus: () => [BtsTrainSnapshot, BtsTrainSnapshot];
  boardNearestBts: (playerX: number, playerZ: number) => boolean;
  exitBts: () => { x: number; z: number; stationNameTh: string } | null;
  update: (dt: number, nowSec: number, playerX?: number, playerZ?: number) => void;
}

function getLandmarkById(id: string): CityLandmarkDef {
  return CITY_LANDMARKS.find((l) => l.id === id) ?? CITY_LANDMARKS[0];
}

/**
 * Builds sculpted Bangkok x Miami hero 3D landmarks:
 * - Player Sky Penthouse Condo Tower & Rooftop Helipad with spinning VIP Helicopter
 * - Victory Monument Central Roundabout
 * - Dual Opposing Animated 3-car Bangkok BTS Skytrains on BTS_CORRIDOR (X=70)
 * - Grand Casino Siam, SET Mahanakhon Tower, Pay & Spray Garage, Street Food Night Market,
 *   Supercar Showroom, Roast Neon Cafe, SASOM Boutique, Hospital, Siam University & Beach Club
 */
export function buildCityLandmarks(
  targetGroup: THREE.Group,
  tracker: ResourceTracker
): CityLandmarksController {
  const childStartIdx = targetGroup.children.length;
  const colliders: CityBoxCollider[] = [];
  const yachts: { group: THREE.Group; baseY: number; phase: number }[] = [];
  const dinerEatArms: { arm: THREE.Object3D; phase: number }[] = [];
  const wokSteamPuffs: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];
  let chefFlipArm: THREE.Object3D | null = null;

  // Shared materials
  const darkMarbleMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.28, metalness: 0.35 })
  );
  const goldMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.72, roughness: 0.22, emissive: 0xca8a04, emissiveIntensity: 0.35 })
  );
  const glassCyanMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0e4f73,
      roughness: 0.16,
      metalness: 0.35,
      emissive: 0x082f49,
      emissiveIntensity: 0.45,
    })
  );
  const neonPinkMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 1.9 })
  );
  const neonCyanMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.9 })
  );
  const neonGoldMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xeab308, emissiveIntensity: 1.8 })
  );
  const neonEmeraldMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 1.8 })
  );
  const neonVioletMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x9333ea, emissiveIntensity: 1.8 })
  );
  const whiteTrimMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.2 })
  );
  const greenParkMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 })
  );

  // =========================================================================
  // 0. VICTORY MONUMENT CENTRAL ROUNDABOUT (0, 0)
  // =========================================================================
  {
    const g = new THREE.Group();
    g.position.set(VICTORY_ROUNDABOUT.x, 0, VICTORY_ROUNDABOUT.z);
    // Flush concrete curb cylinder sunk below asphalt (y=-0.25..+0.25) with inset turf lawn (+0.28)
    const curbBase = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(9.2, 9.4, 0.5, 36)), whiteTrimMat);
    curbBase.position.y = 0.0;
    curbBase.receiveShadow = true;
    const island = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(8.7, 8.85, 0.56, 36)), greenParkMat);
    island.position.y = 0.02;
    island.receiveShadow = true;
    const base = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(2.8, 3.8, 2.4, 12)), whiteTrimMat);
    base.position.y = 1.35;
    const obelisk = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.95, 2.0, 16, 8)), whiteTrimMat);
    obelisk.position.y = 10.2;
    const ringGlow = new THREE.Mesh(tracker.trackGeo(new THREE.TorusGeometry(3.2, 0.16, 8, 24)), neonGoldMat);
    ringGlow.rotation.x = Math.PI / 2;
    ringGlow.position.y = 2.6;
    g.add(curbBase, island, base, obelisk, ringGlow);
    targetGroup.add(g);
    // Keep inner island solid so cars sweep cleanly around the roundabout ring!
    colliders.push({ minX: -7.5, maxX: 7.5, minZ: -7.5, maxZ: 7.5 });
  }

  // =========================================================================
  // 1. DUAL OPPOSING ARTICULATED 3-CAR BANGKOK BTS SKYTRAINS (on BTS_CORRIDOR.x = 70)
  // =========================================================================
  const btsSimS = new BtsTrainSimulation({ direction: 1, startZ: -68, seed: 101 });
  const btsSimN = new BtsTrainSimulation({ direction: -1, startZ: 68, seed: 202 });
  const btsRigS = buildArticulatedBtsTrain(tracker, neonCyanMat, whiteTrimMat);
  btsRigS.group.position.set(BTS_CORRIDOR.x - 1.85, BTS_CORRIDOR.deckY + 0.14, btsSimS.z);
  const btsRigN = buildArticulatedBtsTrain(tracker, neonPinkMat, whiteTrimMat);
  btsRigN.group.rotation.y = Math.PI;
  btsRigN.group.position.set(BTS_CORRIDOR.x + 1.85, BTS_CORRIDOR.deckY + 0.14, btsSimN.z);
  targetGroup.add(btsRigS.group, btsRigN.group);

  // =========================================================================
  // 2. PLAYER HOME: SKY PENTHOUSE CONDO TOWER & HELIPAD (x: -48, z: 48 & 66)
  // =========================================================================
  const heliRotor = new THREE.Group();
  {
    const lm = getLandmarkById('player_sky_condo');
    const g = new THREE.Group();
    g.position.set(lm.x, 0, lm.z);

    // Grand Marble Lobby + 58F Glass Tower
    const lobby = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(16, 7.5, 16)), darkMarbleMat);
    lobby.position.y = 3.75;
    const canopy = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(5.5, 0.55, 9.5)), neonGoldMat);
    canopy.position.set(9.4, 4.6, 0);
    const tower = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(13.5, 48, 13.5)), glassCyanMat);
    tower.position.y = 31.5;
    const crownBand = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(14.2, 0.65, 14.2)), neonCyanMat);
    crownBand.position.y = 55.6;
    const skyVilla = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(10.5, 6.2, 10.5)), whiteTrimMat);
    skyVilla.position.y = 58.6;
    g.add(lobby, canopy, tower, crownBand, skyVilla);
    targetGroup.add(g);
    colliders.push({ minX: lm.x - 8.2, maxX: lm.x + 8.2, minZ: lm.z - 8.2, maxZ: lm.z + 8.2 });

    // Adjacent Street-Level VIP Helipad + Parked Helicopter (ready for Heli Transit!)
    const hlm = getLandmarkById('sky_rooftop_helipad');
    const hg = new THREE.Group();
    hg.position.set(hlm.x, 0, hlm.z);
    const pad = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(6.8, 7.2, 0.45, 24)), darkMarbleMat);
    pad.position.y = 0.22;
    const padRing = new THREE.Mesh(tracker.trackGeo(new THREE.TorusGeometry(5.8, 0.22, 8, 28)), neonCyanMat);
    padRing.rotation.x = Math.PI / 2;
    padRing.position.y = 0.46;
    const hBarL = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.65, 0.1, 4.4)), neonGoldMat);
    hBarL.position.set(-1.4, 0.47, 0);
    const hBarR = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.65, 0.1, 4.4)), neonGoldMat);
    hBarR.position.set(1.4, 0.47, 0);
    const hBarC = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.8, 0.1, 0.65)), neonGoldMat);
    hBarC.position.set(0, 0.47, 0);

    // Sculpted VIP Helicopter on pad
    const heliCabin = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.1, 1.5, 4.2)), darkMarbleMat);
    heliCabin.position.set(0, 1.65, 0);
    const heliGlass = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.9, 0.95, 1.8)), glassCyanMat);
    heliGlass.position.set(0, 1.85, 1.45);
    const heliTail = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.45, 0.55, 4.2)), whiteTrimMat);
    heliTail.position.set(0, 1.8, -3.8);
    const skidGeo = tracker.trackGeo(new THREE.BoxGeometry(0.16, 0.16, 3.8));
    const skidL = new THREE.Mesh(skidGeo, whiteTrimMat);
    skidL.position.set(-1.1, 0.62, 0);
    const skidR = new THREE.Mesh(skidGeo, whiteTrimMat);
    skidR.position.set(1.1, 0.62, 0);

    heliRotor.position.set(0, 2.75, 0);
    const blade1 = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(8.4, 0.08, 0.34)), whiteTrimMat);
    const blade2 = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.34, 0.08, 8.4)), whiteTrimMat);
    heliRotor.add(blade1, blade2);

    hg.add(pad, padRing, hBarL, hBarR, hBarC, heliCabin, heliGlass, heliTail, skidL, skidR, heliRotor);
    targetGroup.add(hg);
  }

  // =========================================================================
  // 3. GRAND CASINO SIAM
  // =========================================================================
  {
    const lm = getLandmarkById('grand_casino_siam');
    const g = new THREE.Group();
    g.position.set(lm.x, 0, lm.z);

    const podium = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(17, 11, 17)), darkMarbleMat);
    podium.position.y = 5.5;
    const upper = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(13, 8, 13)), darkMarbleMat);
    upper.position.y = 15;
    const dome = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(5.6, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55)), goldMat);
    dome.position.y = 19;
    const goldBand1 = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(17.4, 0.45, 17.4)), neonGoldMat);
    goldBand1.position.y = 10.9;
    const pinkBand = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(13.4, 0.4, 13.4)), neonPinkMat);
    pinkBand.position.y = 18.8;
    const canopy = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(4.2, 0.6, 8.4)), neonGoldMat);
    canopy.position.set(-9.5, 4.4, 0);
    for (const pz of [-3.4, 3.4]) {
      const col = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 4.4, 10)), goldMat);
      col.position.set(-11.2, 2.2, pz);
      g.add(col);
    }
    g.add(podium, upper, dome, goldBand1, pinkBand, canopy);
    targetGroup.add(g);
    colliders.push({ minX: lm.x - 8.8, maxX: lm.x + 8.8, minZ: lm.z - 8.8, maxZ: lm.z + 8.8 });
  }

  // =========================================================================
  // 4. SET x WALL STREET MAHANAKHON TOWER
  // =========================================================================
  {
    const lm = getLandmarkById('set_wallstreet_tower');
    const g = new THREE.Group();
    g.position.set(lm.x, 0, lm.z);

    const tiers = [
      { w: 15.5, h: 22, d: 15.5, y: 11, ox: 0, oz: 0 },
      { w: 13.2, h: 18, d: 13.2, y: 31, ox: 0.7, oz: -0.5 },
      { w: 11.4, h: 16, d: 11.4, y: 48, ox: -0.6, oz: 0.6 },
      { w: 9.2, h: 12, d: 9.2, y: 62, ox: 0, oz: 0 },
    ];
    for (const t of tiers) {
      const box = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(t.w, t.h, t.d)), glassCyanMat);
      box.position.set(t.ox, t.y, t.oz);
      const frame = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(t.w + 0.35, 0.45, t.d + 0.35)), neonEmeraldMat);
      frame.position.set(t.ox, t.y + t.h / 2, t.oz);
      g.add(box, frame);
    }
    const spire = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.18, 0.55, 12, 8)), neonCyanMat);
    spire.position.y = 74;
    g.add(spire);
    targetGroup.add(g);
    colliders.push({ minX: lm.x - 8.2, maxX: lm.x + 8.2, minZ: lm.z - 8.2, maxZ: lm.z + 8.2 });
  }

  // =========================================================================
  // 5. PAY & SPRAY BANGKOK GARAGE (with Service Drop-Off Bay)
  // =========================================================================
  {
    const lm = getLandmarkById('pay_and_spray_bkk');
    const g = new THREE.Group();
    g.position.set(lm.x, 0, lm.z);

    const shopBack = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(10, 7.2, 15)), darkMarbleMat);
    shopBack.position.set(-2.5, 3.6, 0);
    const roofCanopy = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(16, 0.75, 16)), darkMarbleMat);
    roofCanopy.position.set(0, 7.2, 0);
    const roofTrim = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(16.4, 0.45, 16.4)), neonCyanMat);
    roofTrim.position.set(0, 7.65, 0);
    const roofSign = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.6, 2.2, 9.5)), neonPinkMat);
    roofSign.position.set(7.6, 8.9, 0);
    for (const pz of [-6.8, 0, 6.8]) {
      const p = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 7.0, 10)), whiteTrimMat);
      p.position.set(7.2, 3.5, pz);
      g.add(p);
    }
    g.add(shopBack, roofCanopy, roofTrim, roofSign);
    targetGroup.add(g);
    colliders.push({ minX: lm.x - 7.8, maxX: lm.x + 2.8, minZ: lm.z - 7.8, maxZ: lm.z + 7.8 });
  }

  // =========================================================================
  // 6. BANGKOK STREET FOOD NIGHT MARKET
  // =========================================================================
  {
    const lm = getLandmarkById('bkk_night_market');
    const g = new THREE.Group();
    g.position.set(lm.x, 0, lm.z);

    const tentColors = [0xf97316, 0xec4899, 0x06b6d4, 0xeab308];
    const stallOffsets = [
      [-4.2, -4.2],
      [4.2, -4.2],
      [-4.2, 4.2],
      [4.2, 4.2],
    ];
    const counterGeo = tracker.trackGeo(new THREE.BoxGeometry(4.8, 1.15, 2.4));
    const roofGeo = tracker.trackGeo(new THREE.ConeGeometry(3.8, 1.9, 4));
    const poleGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6));
    const lanternGeo = tracker.trackGeo(new THREE.SphereGeometry(0.28, 8, 8));
    const lanternMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfdba74, emissive: 0xf97316, emissiveIntensity: 2.2 })
    );

    stallOffsets.forEach(([sx, sz], idx) => {
      const tentMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: tentColors[idx], roughness: 0.65 }));
      const counter = new THREE.Mesh(counterGeo, darkMarbleMat);
      counter.position.set(sx, 0.58, sz);
      const roof = new THREE.Mesh(roofGeo, tentMat);
      roof.position.set(sx, 4.1, sz);
      roof.rotation.y = Math.PI / 4;
      const lantern = new THREE.Mesh(lanternGeo, lanternMat);
      lantern.position.set(sx, 3.1, sz);
      g.add(counter, roof, lantern);

      for (const [px, pz] of [
        [-2.1, -2.1],
        [2.1, -2.1],
        [-2.1, 2.1],
        [2.1, 2.1],
      ]) {
        const pole = new THREE.Mesh(poleGeo, whiteTrimMat);
        pole.position.set(sx + px, 1.6, sz + pz);
        g.add(pole);
      }
    });

    const arch = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.5, 1.1, 11)), lanternMat);
    arch.position.set(-7.6, 5.2, 0);
    g.add(arch);

    // Articulated Street-food plastic tables, stools, food bowls, chef wok cart & animated eating diners!
    const tableTopGeo = tracker.trackGeo(new THREE.BoxGeometry(1.25, 0.08, 0.84));
    const stoolGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.18, 0.2, 0.44, 8));
    const dinerTorsoGeo = tracker.trackGeo(new THREE.BoxGeometry(0.36, 0.44, 0.22));
    const dinerHeadGeo = tracker.trackGeo(new THREE.SphereGeometry(0.135, 10, 8));
    const dinerHairGeo = tracker.trackGeo(new THREE.SphereGeometry(0.142, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55));
    const dinerLimbGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.052, 0.045, 0.34, 6));
    const bowlGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.12, 0.07, 0.09, 10));
    const tableMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 }));
    const stoolMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 }));
    const bowlMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.35 }));
    const brothMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x9a3412, emissiveIntensity: 0.25 }));
    const dinerSkinMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xe8be9e, roughness: 0.6 }));
    const dinerPantsMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 }));
    const dinerHairMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 }));
    const dinerShirtMats = [
      tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.65 })),
      tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.65 })),
      tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65 })),
      tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.65 })),
    ];

    [
      [-5.6, -2.5],
      [-5.6, 2.5],
      [0, -5.8],
      [0, 5.8],
    ].forEach(([tx, tz], idx) => {
      const tbl = new THREE.Mesh(tableTopGeo, tableMat);
      tbl.position.set(tx, 0.72, tz);
      const leg = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 0.72, 6)), darkMarbleMat);
      leg.position.set(tx, 0.36, tz);
      g.add(tbl, leg);

      // Noodles / Pad Kra Pao bowls + drink cups on each table
      for (const bSide of [-0.3, 0.3]) {
        const bowl = new THREE.Mesh(bowlGeo, bowlMat);
        bowl.position.set(tx, 0.8, tz + bSide);
        const soup = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 8)), brothMat);
        soup.position.set(tx, 0.84, tz + bSide);
        g.add(bowl, soup);
      }

      for (const side of [-0.74, 0.74]) {
        const stool = new THREE.Mesh(stoolGeo, stoolMat);
        stool.position.set(tx, 0.22, tz + side);
        g.add(stool);

        // Seated articulated human diner facing the table
        const shirtMat = dinerShirtMats[(idx + (side > 0 ? 1 : 0)) % dinerShirtMats.length];
        const diner = new THREE.Group();
        diner.position.set(tx, 0, tz + side);
        diner.rotation.y = side > 0 ? Math.PI : 0; // faces z=0 of table

        const torso = new THREE.Mesh(dinerTorsoGeo, shirtMat);
        torso.position.set(0, 0.72, 0);
        const head = new THREE.Mesh(dinerHeadGeo, dinerSkinMat);
        head.position.set(0, 1.07, 0.02);
        const hair = new THREE.Mesh(dinerHairGeo, dinerHairMat);
        hair.position.set(0, 1.09, 0);
        diner.add(torso, head, hair);

        // Seated thighs (horizontal forward) + shins (vertical down)
        for (const lx of [-0.1, 0.1]) {
          const thigh = new THREE.Mesh(dinerLimbGeo, dinerPantsMat);
          thigh.rotation.x = Math.PI / 2;
          thigh.position.set(lx, 0.48, 0.16);
          const shin = new THREE.Mesh(dinerLimbGeo, dinerPantsMat);
          shin.position.set(lx, 0.25, 0.3);
          diner.add(thigh, shin);
        }

        // Left resting arm + Right animated spoon/fork eating arm
        const lArm = new THREE.Mesh(dinerLimbGeo, shirtMat);
        lArm.rotation.x = -0.65;
        lArm.position.set(-0.22, 0.78, 0.14);
        diner.add(lArm);

        const rArmPivot = new THREE.Group();
        rArmPivot.position.set(0.22, 0.88, 0.04);
        const rArmMesh = new THREE.Mesh(dinerLimbGeo, shirtMat);
        rArmMesh.rotation.x = -0.9;
        rArmMesh.position.set(0, -0.1, 0.14);
        const spoon = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.03, 0.03, 0.16)), whiteTrimMat);
        spoon.position.set(0, -0.16, 0.28);
        rArmPivot.add(rArmMesh, spoon);
        diner.add(rArmPivot);
        dinerEatArms.push({ arm: rArmPivot, phase: idx * 1.4 + (side > 0 ? 0.7 : 0) });

        g.add(diner);
      }
    });

    // Street Food Wok Chef flipping stir-fry with glowing charcoal brazier & rising steam puffs
    {
      const chef = new THREE.Group();
      chef.position.set(-2.6, 0, -2.6);
      chef.rotation.y = Math.PI / 2;
      const apronMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 }));
      const chefTorso = new THREE.Mesh(dinerTorsoGeo, apronMat);
      chefTorso.position.y = 1.12;
      const chefHead = new THREE.Mesh(dinerHeadGeo, dinerSkinMat);
      chefHead.position.y = 1.48;
      const chefHat = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.14, 10)), whiteTrimMat);
      chefHat.position.y = 1.62;
      const chefLegL = new THREE.Mesh(dinerLimbGeo, dinerPantsMat);
      chefLegL.position.set(-0.1, 0.65, 0);
      const chefLegR = new THREE.Mesh(dinerLimbGeo, dinerPantsMat);
      chefLegR.position.set(0.1, 0.65, 0);
      const chefArmPivot = new THREE.Group();
      chefArmPivot.position.set(0.24, 1.26, 0.04);
      const chefArm = new THREE.Mesh(dinerLimbGeo, dinerSkinMat);
      chefArm.rotation.x = -1.1;
      chefArm.position.set(0, -0.06, 0.16);
      const wok = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.24, 0.14, 0.12, 12)), darkMarbleMat);
      wok.position.set(0, -0.14, 0.36);
      chefArmPivot.add(chefArm, wok);
      chefFlipArm = chefArmPivot;
      chef.add(chefTorso, chefHead, chefHat, chefLegL, chefLegR, chefArmPivot);
      g.add(chef);

      const steamMat = tracker.trackMat(
        new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.42, depthWrite: false })
      );
      const steamGeo = tracker.trackGeo(new THREE.SphereGeometry(0.18, 8, 6));
      for (let s = 0; s < 4; s++) {
        const puff = new THREE.Mesh(steamGeo, steamMat);
        puff.position.set(-2.25 + (s % 2) * 0.12, 1.35 + s * 0.25, -2.6);
        g.add(puff);
        wokSteamPuffs.push({ mesh: puff, baseY: 1.32, phase: s * 1.3 });
      }
    }

    targetGroup.add(g);
    colliders.push({ minX: lm.x - 6.8, maxX: lm.x + 6.8, minZ: lm.z - 6.8, maxZ: lm.z + 6.8 });
  }

  // =========================================================================
  // 7. SIAM SUPERCAR SHOWROOM
  // =========================================================================
  const showroomTurntable = new THREE.Group();
  {
    const lm = getLandmarkById('siam_supercar_showroom');
    const g = new THREE.Group();
    g.position.set(lm.x, 0, lm.z);

    const floorPad = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(7.8, 8.2, 0.45, 24)), darkMarbleMat);
    floorPad.position.y = 0.22;
    const glassWall = new THREE.Mesh(
      tracker.trackGeo(new THREE.CylinderGeometry(7.4, 7.4, 6.2, 24, 1, true)),
      glassCyanMat
    );
    glassWall.position.y = 3.4;
    const roofDisk = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(8.2, 8.2, 0.65, 24)), darkMarbleMat);
    roofDisk.position.y = 6.7;
    const roofNeon = new THREE.Mesh(tracker.trackGeo(new THREE.TorusGeometry(8.1, 0.22, 10, 32)), neonVioletMat);
    roofNeon.rotation.x = Math.PI / 2;
    roofNeon.position.y = 6.95;

    showroomTurntable.position.set(0, 0.5, 0);
    const pedestal = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(3.2, 3.5, 0.35, 20)), whiteTrimMat);
    pedestal.position.y = 0.18;
    const displayBody = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.0, 0.56, 4.4)), goldMat);
    displayBody.position.y = 0.72;
    const displayCabin = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.55, 0.44, 1.95)), darkMarbleMat);

    void assetLibrary.cloneModel('car_concept', false).then((loaded) => {
      if (!loaded) return;
      const wrapper = normalizeGltfRoot(loaded.root, 4.4, 'length');
      wrapper.position.y = 0.35;
      wrapper.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      displayBody.visible = false;
      displayCabin.visible = false;
      showroomTurntable.add(wrapper);
    });
    displayCabin.position.set(0, 1.18, -0.15);
    showroomTurntable.add(pedestal, displayBody, displayCabin);

    g.add(floorPad, glassWall, roofDisk, roofNeon, showroomTurntable);
    targetGroup.add(g);
    colliders.push({ minX: lm.x - 8.2, maxX: lm.x + 8.2, minZ: lm.z - 8.2, maxZ: lm.z + 8.2 });
  }

  // =========================================================================
  // 8. LIVELY MIAMI-PATTAYA BEACH CLUB, 14 UMBRELLAS, SUNBEDS, LIFEGUARD TOWER & 4 YACHTS
  // =========================================================================
  {
    const lm = getLandmarkById('miami_pattaya_beach_club');
    const g = new THREE.Group();
    g.position.set(lm.x, 0, lm.z);

    const deck = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(11, 0.36, 18)), whiteTrimMat);
    deck.position.y = 0.18;
    const barRoof = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(6.5, 0.4, 9)), neonPinkMat);
    barRoof.position.set(1.5, 3.9, 0);
    const barCounter = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.2, 1.2, 7.2)), neonCyanMat);
    barCounter.position.set(-0.5, 0.8, 0);
    for (const [px, pz] of [
      [-1.4, -4],
      [4.2, -4],
      [-1.4, 4],
      [4.2, 4],
    ]) {
      const post = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 3.8, 8)), whiteTrimMat);
      post.position.set(px, 1.9, pz);
      g.add(post);
    }
    g.add(deck, barRoof, barCounter);
    targetGroup.add(g);

    // 14 Colorful Beach Umbrellas + Sunbeds grounded cleanly on dry sloping beach sand (x < 148)!
    const umbConeGeo = tracker.trackGeo(new THREE.ConeGeometry(2.3, 0.85, 8));
    const umbPoleGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 2.8, 6));
    const bedGeo = tracker.trackGeo(new THREE.BoxGeometry(1.0, 0.25, 2.2));
    const umbColors = [0xf43f5e, 0x06b6d4, 0xfacc15, 0xa855f7, 0x34d399, 0xf97316];
    for (let u = 0; u < 14; u++) {
      const ux = 133 + (u % 2) * 8;
      const uz = -210 + u * 32;
      const sandY = groundHeightAt(ux, uz);
      const bedY = groundHeightAt(ux + 1.4, uz);
      const uMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: umbColors[u % umbColors.length], roughness: 0.55 }));
      const pole = new THREE.Mesh(umbPoleGeo, whiteTrimMat);
      pole.position.set(ux, sandY + 1.4, uz);
      const top = new THREE.Mesh(umbConeGeo, uMat);
      top.position.set(ux, sandY + 2.8, uz);
      const bed = new THREE.Mesh(bedGeo, whiteTrimMat);
      bed.position.set(ux + 1.4, bedY + 0.14, uz);
      targetGroup.add(pole, top, bed);
    }

    // Miami-style Red & White Lifeguard Watchtower grounded cleanly above high-tide sand
    const lgTower = new THREE.Group();
    const lgSandY = groundHeightAt(140, -42);
    lgTower.position.set(140, lgSandY, -42);
    const lgRedMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.5 }));
    for (const [lx, lz] of [
      [-1.4, -1.4],
      [1.4, -1.4],
      [-1.4, 1.4],
      [1.4, 1.4],
    ]) {
      const leg = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 4.4, 8)), whiteTrimMat);
      leg.position.set(lx, 2.2, lz);
      lgTower.add(leg);
    }
    const lgCabin = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.4, 2.4, 3.4)), lgRedMat);
    lgCabin.position.y = 5.4;
    const lgRoof = new THREE.Mesh(tracker.trackGeo(new THREE.ConeGeometry(2.9, 1.2, 4)), whiteTrimMat);
    lgRoof.rotation.y = Math.PI / 4;
    lgRoof.position.y = 7.2;
    lgTower.add(lgCabin, lgRoof);
    targetGroup.add(lgTower);

    // 4 Luxury Motor Yachts gently bobbing on Miami-Pattaya Bay (waterline at y = -0.35)
    const yachtHullGeo = tracker.trackGeo(new THREE.BoxGeometry(4.4, 1.4, 13.5));
    const yachtDeckGeo = tracker.trackGeo(new THREE.BoxGeometry(3.5, 1.15, 7.4));
    const yachtBridgeGeo = tracker.trackGeo(new THREE.BoxGeometry(2.8, 0.95, 3.6));
    const yachtCoords = [
      { x: 192, z: -96, phase: 0.4 },
      { x: 186, z: -26, phase: 1.5 },
      { x: 198, z: 48, phase: 2.7 },
      { x: 190, z: 132, phase: 3.9 },
    ];
    for (const yc of yachtCoords) {
      const yg = new THREE.Group();
      const hull = new THREE.Mesh(yachtHullGeo, whiteTrimMat);
      hull.position.y = 0.6;
      const deckUpper = new THREE.Mesh(yachtDeckGeo, darkMarbleMat);
      deckUpper.position.set(0, 1.7, -0.8);
      const bridge = new THREE.Mesh(yachtBridgeGeo, glassCyanMat);
      bridge.position.set(0, 2.65, -0.4);
      const trim = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(4.5, 0.16, 13.6)), neonCyanMat);
      trim.position.y = 1.2;
      yg.add(hull, deckUpper, bridge, trim);
      yg.position.set(yc.x, -0.25, yc.z);
      yg.rotation.y = 0.25 - yc.phase * 0.08;
      targetGroup.add(yg);
      yachts.push({ group: yg, baseY: -0.25, phase: yc.phase });
    }
  }

  // =========================================================================
  // 9. BKK-MIA 24H GAS STATION
  // =========================================================================
  {
    const lm = getLandmarkById('ptt_bkk_gas_station');
    const g = new THREE.Group();
    g.position.set(lm.x, 0, lm.z);
    const canopy = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(15, 0.75, 13)), whiteTrimMat);
    canopy.position.set(0, 5.4, 0);
    const canopyNeon = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(15.4, 0.4, 13.4)), neonCyanMat);
    canopyNeon.position.set(0, 5.85, 0);
    const mart = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(6.5, 4.4, 11)), darkMarbleMat);
    mart.position.set(-4.2, 2.2, 0);
    for (const [px, pz] of [
      [3.5, -4.2],
      [3.5, 4.2],
      [3.5, 0],
    ]) {
      const col = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 5.2, 8)), whiteTrimMat);
      col.position.set(px, 2.6, pz);
      const pump = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.95, 1.85, 0.7)), neonCyanMat);
      pump.position.set(px + 1.1, 0.92, pz);
      g.add(col, pump);
    }
    g.add(canopy, canopyNeon, mart);
    targetGroup.add(g);
    colliders.push({ minX: lm.x - 7.6, maxX: lm.x - 0.8, minZ: lm.z - 6.0, maxZ: lm.z + 6.0 });
  }

  // =========================================================================
  // 10. BANGKOK-MIAMI HOSPITAL (with Rooftop Red Cross Beacon)
  // =========================================================================
  {
    const lm = getLandmarkById('bkk_international_hospital');
    const g = new THREE.Group();
    g.position.set(lm.x, 0, lm.z);
    const mainWing = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(16, 17, 15)), whiteTrimMat);
    mainWing.position.set(0, 8.5, 0);
    const glassBand = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(16.2, 8.5, 15.2)), glassCyanMat);
    glassBand.position.set(0, 8.5, 0);
    const redMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 2.4 })
    );
    const crossV = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.5, 4.6, 1.35)), redMat);
    crossV.position.set(-8.2, 13.0, 0);
    const crossH = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.5, 1.35, 4.6)), redMat);
    crossH.position.set(-8.2, 13.0, 0);
    // Rooftop glowing red cross visible from far away
    const roofCross1 = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(6.2, 0.4, 1.8)), redMat);
    roofCross1.position.set(0, 17.2, 0);
    const roofCross2 = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.8, 0.4, 6.2)), redMat);
    roofCross2.position.set(0, 17.2, 0);
    g.add(mainWing, glassBand, crossV, crossH, roofCross1, roofCross2);
    targetGroup.add(g);
    colliders.push({ minX: lm.x - 8.2, maxX: lm.x + 8.2, minZ: lm.z - 7.8, maxZ: lm.z + 7.8 });
  }

  // =========================================================================
  // 11. SIAM INTERNATIONAL UNIVERSITY
  // =========================================================================
  {
    const lm = getLandmarkById('siam_international_university');
    const g = new THREE.Group();
    g.position.set(lm.x, 0, lm.z);
    const campusHall = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(16, 11, 16)), darkMarbleMat);
    campusHall.position.set(0, 5.5, 0);
    const uniTrim = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(16.4, 0.55, 16.4)), neonVioletMat);
    uniTrim.position.set(0, 11.1, 0);
    const clockTower = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(4.4, 10, 4.4)), whiteTrimMat);
    clockTower.position.set(0, 16, 0);
    const clockGlow = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(4.6, 1.8, 4.6)), neonGoldMat);
    clockGlow.position.set(0, 18.8, 0);
    g.add(campusHall, uniTrim, clockTower, clockGlow);
    targetGroup.add(g);
    colliders.push({ minX: lm.x - 8.2, maxX: lm.x + 8.2, minZ: lm.z - 8.2, maxZ: lm.z + 8.2 });
  }

  // =========================================================================
  // 11B. EKAMAI BAY LUXURY MANSIONS & POOL VILLAS (Mansions District)
  // =========================================================================
  {
    const buildMansionVilla = (vx: number, vz: number, scale = 1.0, addCollider = true) => {
      const g = new THREE.Group();
      g.position.set(vx, 0, vz);
      const travertineMat = whiteTrimMat;
      const teakMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.68 }));
      const poolGlowMat = tracker.trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x06b6d4,
          emissive: 0x0891b2,
          emissiveIntensity: 0.72,
          roughness: 0.08,
          clearcoat: 1.0,
        })
      );

      // Ground pavilion + infinity pool terrace + upper cantilevered master wing
      const mainHall = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(16 * scale, 4.8 * scale, 18 * scale)), travertineMat);
      mainHall.position.set(-2 * scale, 2.4 * scale, 0);
      const glassSalon = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(16.2 * scale, 3.6 * scale, 11 * scale)), glassCyanMat);
      glassSalon.position.set(-2 * scale, 2.5 * scale, 0);
      const upperWing = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(18 * scale, 4.2 * scale, 12 * scale)), travertineMat);
      upperWing.position.set(0.5 * scale, 6.8 * scale, -1.5 * scale);
      const teakSoffit = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(18.4 * scale, 0.38 * scale, 12.4 * scale)), teakMat);
      teakSoffit.position.set(0.5 * scale, 4.7 * scale, -1.5 * scale);
      const roofNeon = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(18.5 * scale, 0.28 * scale, 12.5 * scale)), neonGoldMat);
      roofNeon.position.set(0.5 * scale, 9.0 * scale, -1.5 * scale);

      const poolDeck = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(6.8 * scale, 0.35 * scale, 14 * scale)), darkMarbleMat);
      poolDeck.position.set(8.2 * scale, 0.18 * scale, 1.0 * scale);
      const poolWater = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(5.6 * scale, 0.42 * scale, 12.2 * scale)), poolGlowMat);
      poolWater.position.set(8.2 * scale, 0.22 * scale, 1.0 * scale);

      // Entrance gate columns facing avenue
      const gateL = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.1 * scale, 3.6 * scale, 1.1 * scale)), darkMarbleMat);
      gateL.position.set(12.2 * scale, 1.8 * scale, -5.2 * scale);
      const gateR = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.1 * scale, 3.6 * scale, 1.1 * scale)), darkMarbleMat);
      gateR.position.set(12.2 * scale, 1.8 * scale, 5.2 * scale);
      const gateArch = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.9 * scale, 0.55 * scale, 11.4 * scale)), neonGoldMat);
      gateArch.position.set(12.2 * scale, 3.65 * scale, 0);

      g.add(mainHall, glassSalon, upperWing, teakSoffit, roofNeon, poolDeck, poolWater, gateL, gateR, gateArch);
      targetGroup.add(g);
      if (addCollider) {
        colliders.push({
          minX: vx - 10.5 * scale,
          maxX: vx + 6.5 * scale,
          minZ: vz - 9.5 * scale,
          maxZ: vz + 9.5 * scale,
        });
      }
    };

    const mansionLm = getLandmarkById('ekamai_mansion_estate');
    buildMansionVilla(mansionLm.x, mansionLm.z, 0.96, true);
  }

  // =========================================================================
  // 11C. NIGHTLIFE NEON DISTRICT PLAZA (-42, 98) & OLD MARKET SLUMS (-105, -105)
  // =========================================================================
  {
    // Nightlife Neon Club
    const club = new THREE.Group();
    club.position.set(-42, 0, 98);
    const clubBody = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(16, 9.5, 16)), darkMarbleMat);
    clubBody.position.y = 4.75;
    const clubArch1 = new THREE.Mesh(tracker.trackGeo(new THREE.TorusGeometry(6.4, 0.32, 8, 24, Math.PI)), neonPinkMat);
    clubArch1.position.set(0, 4.5, 8.2);
    const clubArch2 = new THREE.Mesh(tracker.trackGeo(new THREE.TorusGeometry(5.1, 0.25, 8, 24, Math.PI)), neonCyanMat);
    clubArch2.position.set(0, 4.5, 8.4);
    const crown = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(16.6, 0.5, 16.6)), neonVioletMat);
    crown.position.y = 9.6;
    club.add(clubBody, clubArch1, clubArch2, crown);
    targetGroup.add(club);
    colliders.push({ minX: -50.2, maxX: -33.8, minZ: 89.8, maxZ: 106.2 });

    // Old Market Alley Shophouses (Slums District — north-west of University, clear of Park & detached homes)
    const oldMarket = new THREE.Group();
    oldMarket.position.set(-118, 0, -50);
    const rustMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 }));
    const oldWallMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.88 }));
    for (let s = -1; s <= 1; s++) {
      const shophouse = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(5.6, 8.5, 11)), oldWallMat);
      shophouse.position.set(s * 6.0, 4.25, 0);
      const awning = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(5.8, 0.25, 3.6)), rustMat);
      awning.position.set(s * 6.0, 3.2, 6.8);
      awning.rotation.x = 0.22;
      const lantern = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.32, 8, 8)), neonGoldMat);
      lantern.position.set(s * 6.0, 2.75, 8.1);
      oldMarket.add(shophouse, awning, lantern);
    }
    targetGroup.add(oldMarket);
    colliders.push({ minX: -127.2, maxX: -108.8, minZ: -55.8, maxZ: -44.2 });
  }

  // =========================================================================
  // 11D. TOUGE MOUNTAIN DRIFT ARCHWAY & SCENIC LOOKOUT DECK
  // =========================================================================
  {
    const wp0 = TOUGE_WAYPOINTS[0];
    const wp1 = TOUGE_WAYPOINTS[1];
    const gateX = (wp0.x + wp1.x) * 0.5;
    const gateZ = (wp0.z + wp1.z) * 0.5;
    const segYaw = Math.atan2(wp1.z - wp0.z, wp1.x - wp0.x);
    const tougeGate = new THREE.Group();
    const gateY = groundHeightAt(gateX, gateZ);
    tougeGate.position.set(gateX, gateY, gateZ);
    tougeGate.rotation.y = -segYaw;
    const pillarGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.45, 0.55, 7.2, 10));
    const pLeft = new THREE.Mesh(pillarGeo, darkMarbleMat);
    pLeft.position.set(0, 3.6, -9.8);
    const pRight = new THREE.Mesh(pillarGeo, darkMarbleMat);
    pRight.position.set(0, 3.6, 9.8);
    const crossBeam = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.1, 1.35, 22.4)), neonEmeraldMat);
    crossBeam.position.set(0, 7.1, 0);
    const topBanner = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.8, 0.9, 14)), neonPinkMat);
    topBanner.position.set(0, 8.2, 0);
    tougeGate.add(pLeft, pRight, crossBeam, topBanner);
    targetGroup.add(tougeGate);

    const pitLm = getLandmarkById('touge_summit_pit');
    const pitY = groundHeightAt(pitLm.x, pitLm.z);
    const pitDeck = new THREE.Group();
    pitDeck.position.set(pitLm.x, pitY, pitLm.z);
    const deckFloor = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(12, 0.5, 10)), darkMarbleMat);
    deckFloor.position.y = 0.25;
    const canopy = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(11, 0.45, 8.5)), neonEmeraldMat);
    canopy.position.y = 4.8;
    for (const [px, pz] of [
      [-4.8, -3.5],
      [4.8, -3.5],
      [-4.8, 3.5],
      [4.8, 3.5],
    ]) {
      const post = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.2, 0.2, 4.6, 8)), whiteTrimMat);
      post.position.set(px, 2.3, pz);
      pitDeck.add(post);
    }
    pitDeck.add(deckFloor, canopy);
    targetGroup.add(pitDeck);
    colliders.push({ minX: pitLm.x - 5.5, maxX: pitLm.x + 5.5, minZ: pitLm.z - 4.5, maxZ: pitLm.z + 4.5 });
  }

  // =========================================================================
  // 11E. 4-WAY BANGKOK TRAFFIC LIGHT GANTRIES (SYNCED WITH AI TRAFFIC SIGNALS)
  // =========================================================================
  const nsRedMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 0 }));
  const nsAmberMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x451a03, emissive: 0xf59e0b, emissiveIntensity: 0 }));
  const nsGreenMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 2.5 }));
  const ewRedMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 2.5 }));
  const ewAmberMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x451a03, emissive: 0xf59e0b, emissiveIntensity: 0 }));
  const ewGreenMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 0 }));

  {
    const poleMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.35 }));
    const postGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 6.2, 8));
    const armGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.09, 0.11, 6.0, 8));
    armGeo.rotateZ(Math.PI / 2);
    const housingGeo = tracker.trackGeo(new THREE.BoxGeometry(0.55, 1.35, 0.42));
    const lampGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.46, 10));
    lampGeo.rotateX(Math.PI / 2);

    const signalIntersections: Array<[number, number]> = [
      [-70, 0],
      [70, 0],
      [0, -70],
      [0, 70],
      [-70, -70],
      [70, -70],
      [-70, 70],
      [70, 70],
      [102, 0],
      [102, 70],
      [0, 140],
      [70, 140],
      [-140, 0],
      [-140, 70],
      [-140, -70],
      [-70, 140],
      [0, -210],
      [-70, -210],
    ];

    for (const [ixRaw, iz] of signalIntersections) {
      const ix = ixRaw === 102 ? 102 + Math.sin(iz * 0.0085) * 14 : ixRaw;
      // Opposite N-S signal gantries visible to both northbound and southbound traffic
      for (const side of [-1, 1] as const) {
        const nsPost = new THREE.Group();
        nsPost.position.set(ix + side * 10.6, 0, iz + side * 10.6);
        if (side > 0) nsPost.rotation.y = Math.PI;
        const nsPole = new THREE.Mesh(postGeo, poleMat);
        nsPole.position.y = 3.1;
        const nsArm = new THREE.Mesh(armGeo, poleMat);
        nsArm.position.set(3.0, 5.85, 0);
        const nsBox = new THREE.Mesh(housingGeo, poleMat);
        nsBox.position.set(4.5, 5.75, 0);
        const nsR = new THREE.Mesh(lampGeo, nsRedMat);
        nsR.position.set(4.5, 6.15, 0);
        const nsY = new THREE.Mesh(lampGeo, nsAmberMat);
        nsY.position.set(4.5, 5.75, 0);
        const nsG = new THREE.Mesh(lampGeo, nsGreenMat);
        nsG.position.set(4.5, 5.35, 0);
        nsPost.add(nsPole, nsArm, nsBox, nsR, nsY, nsG);
        targetGroup.add(nsPost);
      }

      // Opposite E-W signal gantries visible to both eastbound and westbound traffic
      for (const side of [-1, 1] as const) {
        const ewPost = new THREE.Group();
        ewPost.position.set(ix - side * 10.6, 0, iz + side * 10.6);
        ewPost.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        const ewPole = new THREE.Mesh(postGeo, poleMat);
        ewPole.position.y = 3.1;
        const ewArm = new THREE.Mesh(armGeo, poleMat);
        ewArm.position.set(3.0, 5.85, 0);
        const ewBox = new THREE.Mesh(housingGeo, poleMat);
        ewBox.position.set(4.5, 5.75, 0);
        const ewR = new THREE.Mesh(lampGeo, ewRedMat);
        ewR.position.set(4.5, 6.15, 0);
        const ewY = new THREE.Mesh(lampGeo, ewAmberMat);
        ewY.position.set(4.5, 5.75, 0);
        const ewG = new THREE.Mesh(lampGeo, ewGreenMat);
        ewG.position.set(4.5, 5.35, 0);
        ewPost.add(ewPole, ewArm, ewBox, ewR, ewY, ewG);
        targetGroup.add(ewPost);
      }
    }
  }

  // =========================================================================
  // 11F. 24H CONVENIENCE MART (7-24 SIAM), BISTRO CAFE & BUS SHELTERS
  // =========================================================================
  {
    const mart = new THREE.Group();
    mart.position.set(48, 0, 96);
    const martWallMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 }));
    const martGreenMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 1.4 }));
    const martOrangeMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.4 }));
    const warmWindowMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 0.9 }));

    const body = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(11.5, 4.4, 8.5)), martWallMat);
    body.position.y = 2.2;
    const roof = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(12.2, 0.9, 9.2)), darkMarbleMat);
    roof.position.y = 4.85;
    const greenBand = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(12.4, 0.35, 9.4)), martGreenMat);
    greenBand.position.y = 4.55;
    const orangeBand = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(12.4, 0.25, 9.4)), martOrangeMat);
    orangeBand.position.y = 5.15;
    const storefront = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(8.8, 2.7, 0.2)), warmWindowMat);
    storefront.position.set(0, 1.5, -4.3);
    const signBoard = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(5.6, 1.3, 0.4)), neonEmeraldMat);
    signBoard.position.set(0, 5.95, -4.2);
    // ATM kiosk & outdoor bistro seating
    const atm = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.95, 1.9, 0.75)), neonCyanMat);
    atm.position.set(4.8, 0.95, -4.5);
    mart.add(body, roof, greenBand, orangeBand, storefront, signBoard, atm);
    for (const bx of [-3.2, 0, 3.2]) {
      const bTbl = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 12)), whiteTrimMat);
      bTbl.position.set(bx, 0.78, -5.8);
      const bLeg = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.06, 0.14, 0.78, 8)), darkMarbleMat);
      bLeg.position.set(bx, 0.39, -5.8);
      const umbrella = new THREE.Mesh(tracker.trackGeo(new THREE.ConeGeometry(1.15, 0.45, 8)), martOrangeMat);
      umbrella.position.set(bx, 2.15, -5.8);
      const pole = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 2.1, 6)), whiteTrimMat);
      pole.position.set(bx, 1.05, -5.8);
      mart.add(bTbl, bLeg, umbrella, pole);
    }
    targetGroup.add(mart);
    colliders.push({ minX: 42, maxX: 54, minZ: 91.5, maxZ: 100.5 });

    // Urban Glass Bus Shelters with glowing route map along sidewalks
    const shelterGlassMat = tracker.trackMat(new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45, roughness: 0.12 }));
    const shelterCoords: Array<{ x: number; z: number; ry: number }> = [
      { x: -11.4, z: 48, ry: Math.PI / 2 },
      { x: 11.4, z: -48, ry: -Math.PI / 2 },
      { x: 58.6, z: 42, ry: Math.PI / 2 },
      { x: -58.6, z: -42, ry: -Math.PI / 2 },
    ];
    for (const sh of shelterCoords) {
      const sg = new THREE.Group();
      sg.position.set(sh.x, 0, sh.z);
      sg.rotation.y = sh.ry;
      const back = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.8, 2.4, 0.1)), shelterGlassMat);
      back.position.set(0, 1.3, 0.55);
      const canopy = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(4.2, 0.14, 1.65)), darkMarbleMat);
      canopy.position.set(0, 2.55, 0);
      const bench = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.8, 0.12, 0.55)), goldMat);
      bench.position.set(0, 0.52, 0.25);
      const adBox = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.25, 2.1, 1.25)), neonCyanMat);
      adBox.position.set(-1.95, 1.25, 0);
      sg.add(back, canopy, bench, adBox);
      targetGroup.add(sg);
    }
  }

  // =========================================================================
  // 11G. SUBURBAN THAI TOWNHOMES & BUYABLE REAL-ESTATE LAND PARCEL LOTS
  // =========================================================================
  {
    const houseWallMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 }));
    const houseWarmMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.6 }));
    const roofTileMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.58 }));
    const lawnMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.88 }));
    const fenceMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.45, roughness: 0.45 }));
    const gravelMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.92 }));
    const warmLightMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: 1.2 }));

    const homeCoords: Array<{ x: number; z: number; warm: boolean }> = [
      { x: -42, z: 174, warm: false },
      { x: -24, z: 174, warm: true },
      { x: 26, z: 174, warm: false },
      { x: 44, z: 174, warm: true },
    ];
    for (const h of homeCoords) {
      const hg = new THREE.Group();
      hg.position.set(h.x, 0, h.z);
      const lawn = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(15, 0.16, 15)), lawnMat);
      lawn.position.y = 0.08;
      const wall = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(9.5, 5.2, 8.2)), h.warm ? houseWarmMat : houseWallMat);
      wall.position.set(0, 2.7, 0);
      const roof = new THREE.Mesh(tracker.trackGeo(new THREE.ConeGeometry(7.2, 2.8, 4)), roofTileMat);
      roof.position.set(0, 6.6, 0);
      roof.rotation.y = Math.PI / 4;
      const porch = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(4.4, 0.22, 3.4)), darkMarbleMat);
      porch.position.set(-2.2, 2.85, -4.9);
      const win1 = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.2, 1.5, 0.14)), warmLightMat);
      win1.position.set(2.2, 3.6, -4.12);
      const win2 = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.2, 1.5, 0.14)), warmLightMat);
      win2.position.set(-2.2, 3.6, -4.12);
      const fenceF = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(15, 0.85, 0.25)), fenceMat);
      fenceF.position.set(0, 0.5, -7.3);
      hg.add(lawn, wall, roof, porch, win1, win2, fenceF);
      targetGroup.add(hg);
      colliders.push({ minX: h.x - 5.2, maxX: h.x + 5.2, minZ: h.z - 4.6, maxZ: h.z + 4.6 });
    }

    // Fenced Buyable Land Parcels matching real-estate investment lots
    const landCoords: Array<[number, number]> = [
      [-105, 36],
      [42, 105],
    ];
    for (const [lx, lz] of landCoords) {
      const lg = new THREE.Group();
      lg.position.set(lx, 0, lz);
      const lotPad = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(18, 0.18, 18)), gravelMat);
      lotPad.position.y = 0.09;
      const signPost = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 3.6, 8)), fenceMat);
      signPost.position.set(0, 1.8, -8.2);
      const forSaleBoard = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(4.4, 1.9, 0.28)), neonGoldMat);
      forSaleBoard.position.set(0, 3.3, -8.2);
      for (const side of [-8.8, 8.8]) {
        const railX = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(17.8, 0.75, 0.18)), fenceMat);
        railX.position.set(0, 0.52, side);
        const railZ = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.18, 0.75, 17.8)), fenceMat);
        railZ.position.set(side, 0.52, 0);
        lg.add(railX, railZ);
      }
      lg.add(lotPad, signPost, forSaleBoard);
      targetGroup.add(lg);
    }
  }

  // =========================================================================
  // 11B. SCULPTED 5-STAR GRAND SIAM HOTEL & 7-24 SIAM CONVENIENCE STORE
  // =========================================================================
  {
    const hlm = getLandmarkById('siam_grand_hotel');
    const hg = new THREE.Group();
    hg.position.set(hlm.x, 0, hlm.z);
    const hotelLobby = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(20, 9.5, 18)), darkMarbleMat);
    hotelLobby.position.y = 4.75;
    const hotelTower = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(16, 46, 14)), glassCyanMat);
    hotelTower.position.y = 32;
    const goldCrown = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(16.8, 1.4, 14.8)), neonGoldMat);
    goldCrown.position.y = 55.2;
    const porteCochere = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(7.2, 0.55, 10.5)), goldMat);
    porteCochere.position.set(-12.5, 4.5, 0);
    for (const pz of [-4.4, 4.4]) {
      const colP = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 4.5, 10)), whiteTrimMat);
      colP.position.set(-15.5, 2.25, pz);
      hg.add(colP);
    }
    hg.add(hotelLobby, hotelTower, goldCrown, porteCochere);
    targetGroup.add(hg);
    colliders.push({ minX: hlm.x - 10.2, maxX: hlm.x + 10.2, minZ: hlm.z - 9.2, maxZ: hlm.z + 9.2 });

    const mlm = getLandmarkById('siam_724_mart');
    const mg = new THREE.Group();
    mg.position.set(mlm.x, 0, mlm.z);
    const martShell = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(12, 4.6, 11)), whiteTrimMat);
    martShell.position.y = 2.3;
    const bandG = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(12.3, 0.55, 11.3)), neonEmeraldMat);
    bandG.position.y = 4.35;
    const bandO = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(12.35, 0.28, 11.35)), neonGoldMat);
    bandO.position.y = 3.92;
    const martWindow = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.18, 2.6, 8.6)), glassCyanMat);
    martWindow.position.set(6.05, 1.75, 0);
    mg.add(martShell, bandG, bandO, martWindow);
    targetGroup.add(mg);
    colliders.push({ minX: mlm.x - 6.2, maxX: mlm.x + 6.2, minZ: mlm.z - 5.7, maxZ: mlm.z + 5.7 });

    // Roast Neon Specialty Cafe (x: 54, z: 22, facing North toward Z=0)
    const clm = getLandmarkById('roast_neon_cafe');
    const cg = new THREE.Group();
    cg.position.set(clm.x, 0, clm.z);
    const cafeBase = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(12.5, 4.8, 10.5)), darkMarbleMat);
    cafeBase.position.y = 2.4;
    const cafeWoodTrim = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(12.8, 0.55, 10.8)), neonGoldMat);
    cafeWoodTrim.position.y = 4.65;
    const cafeGlass = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(9.2, 2.8, 0.2)), glassCyanMat);
    cafeGlass.position.set(0, 1.85, -5.28);
    const cafeAwning = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(11.4, 0.28, 3.2)), neonGoldMat);
    cafeAwning.position.set(0, 3.45, -6.4);
    cg.add(cafeBase, cafeWoodTrim, cafeGlass, cafeAwning);
    targetGroup.add(cg);
    colliders.push({ minX: clm.x - 6.4, maxX: clm.x + 6.4, minZ: clm.z - 5.4, maxZ: clm.z + 5.4 });

    // SASOM Flagship Streetwear Boutique (x: -54, z: -22, facing South toward Z=0)
    const blm = getLandmarkById('sasom_flagship_boutique');
    const bg = new THREE.Group();
    bg.position.set(blm.x, 0, blm.z);
    const boutShell = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(13, 5.4, 10.5)), darkMarbleMat);
    boutShell.position.y = 2.7;
    const boutBand = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(13.3, 0.5, 10.8)), neonPinkMat);
    boutBand.position.y = 5.15;
    const boutGlass = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(9.6, 3.2, 0.2)), glassCyanMat);
    boutGlass.position.set(0, 2.0, 5.28);
    const boutSign = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(6.8, 0.9, 0.3)), neonVioletMat);
    boutSign.position.set(0, 4.1, 5.4);
    bg.add(boutShell, boutBand, boutGlass, boutSign);
    targetGroup.add(bg);
    colliders.push({ minX: blm.x - 6.6, maxX: blm.x + 6.6, minZ: blm.z - 5.4, maxZ: blm.z + 5.4 });
  }

  // =========================================================================
  // 12. REAL ARCHITECTURAL AUTOMATIC 3D SLIDING GLASS DOORS (REPLACES PULSING RINGS!)
  // Smoothly slide open when the player walks or drives up to any building entrance!
  // =========================================================================
  interface AutoDoorEntry {
    leftLeaf: THREE.Mesh;
    rightLeaf: THREE.Mesh;
    mx: number;
    mz: number;
    faceAxis: 'x' | 'z';
    baseOffset: number;
  }
  const autoDoors: AutoDoorEntry[] = [];
  const autoDoorGlassMat = tracker.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.48,
      roughness: 0.08,
      metalness: 0.15,
    })
  );
  const autoDoorFrameMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.25 })
  );
  const doorLeafGeo = tracker.trackGeo(new THREE.BoxGeometry(1.35, 2.75, 0.1));

  const DOOR_FACADE_HALF_EXTENT: Partial<Record<string, number>> = {
    hotel: 10.1,
    hospital: 8.1,
    convenience_store: 6.08,
    cafe: 5.32,
    boutique: 5.32,
    home: 8.08,
    casino: 8.58,
    trading: 7.82,
    vehicles: 7.45,
    university: 8.08,
  };

  for (const lm of CITY_LANDMARKS) {
    // Only buildings with physical walk-in entrances get automatic glass sliding doors
    const halfExt = DOOR_FACADE_HALF_EXTENT[lm.action];
    if (!halfExt) continue;

    const markerY = groundHeightAt(lm.markerX, lm.markerZ);
    const dx = lm.markerX - lm.x;
    const dz = lm.markerZ - lm.z;
    const faceAxis: 'x' | 'z' = Math.abs(dx) >= Math.abs(dz) ? 'x' : 'z';

    const doorGroup = new THREE.Group();
    const doorX = lm.x + (faceAxis === 'x' ? Math.sign(dx) * halfExt : 0);
    const doorZ = lm.z + (faceAxis === 'z' ? Math.sign(dz) * halfExt : 0);
    doorGroup.position.set(doorX, markerY, doorZ);
    if (faceAxis === 'x') {
      doorGroup.rotation.y = dx > 0 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      doorGroup.rotation.y = dz > 0 ? 0 : Math.PI;
    }

    // Sleek Architectural Vestibule Frame + Accent Header Bar + Outward Welcome Mat
    const headerBar = new THREE.Mesh(
      tracker.trackGeo(new THREE.BoxGeometry(3.4, 0.34, 0.45)),
      tracker.trackMat(
        new THREE.MeshStandardMaterial({
          color: lm.accentHex,
          emissive: lm.accentHex,
          emissiveIntensity: 0.9,
          roughness: 0.3,
        })
      )
    );
    headerBar.position.set(0, 2.96, 0);
    const frameL = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.18, 2.95, 0.36)), autoDoorFrameMat);
    frameL.position.set(-1.62, 1.48, 0);
    const frameR = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.18, 2.95, 0.36)), autoDoorFrameMat);
    frameR.position.set(1.62, 1.48, 0);
    const welcomeMat = new THREE.Mesh(
      tracker.trackGeo(new THREE.PlaneGeometry(3.0, 1.8)),
      tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.95 }))
    );
    welcomeMat.rotation.x = -Math.PI / 2;
    welcomeMat.position.set(0, 0.06, 0.98);

    const leftLeaf = new THREE.Mesh(doorLeafGeo, autoDoorGlassMat);
    leftLeaf.position.set(-0.7, 1.38, 0);
    const rightLeaf = new THREE.Mesh(doorLeafGeo, autoDoorGlassMat);
    rightLeaf.position.set(0.7, 1.38, 0);

    doorGroup.add(headerBar, frameL, frameR, welcomeMat, leftLeaf, rightLeaf);
    targetGroup.add(doorGroup);
    autoDoors.push({ leftLeaf, rightLeaf, mx: lm.markerX, mz: lm.markerZ, faceAxis, baseOffset: 0.7 });
  }

  // =========================================================================
  // 13. DYNAMIC STREET GIG GOLDEN CHECKPOINT BEACON PILLAR
  // =========================================================================
  const missionBeacon = new THREE.Group();
  missionBeacon.visible = false;

  const beaconPillarMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const beaconCoreMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const pillar = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(3.2, 3.6, 56, 20, 1, true)), beaconPillarMat);
  pillar.position.y = 28;
  const targetRing = new THREE.Mesh(tracker.trackGeo(new THREE.RingGeometry(3.2, 4.4, 32)), beaconCoreMat);
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.y = 0.12;
  const targetDiamond = new THREE.Mesh(tracker.trackGeo(new THREE.OctahedronGeometry(1.45, 0)), neonGoldMat);
  targetDiamond.position.y = 4.2;
  missionBeacon.add(pillar, targetRing, targetDiamond);
  targetGroup.add(missionBeacon);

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

  return {
    colliders,
    setMissionBeacon: (target) => {
      if (!target) {
        missionBeacon.visible = false;
      } else {
        missionBeacon.visible = true;
        missionBeacon.position.set(target.x, 0, target.z);
      }
    },
    getBtsStatus: () => [btsSimS.getSnapshot(), btsSimN.getSnapshot()],
    boardNearestBts: (playerX: number, playerZ: number) => {
      if (Math.abs(playerX - BTS_CORRIDOR.x) > 18) return false;
      const distS = Math.abs(playerZ - btsSimS.z);
      const distN = Math.abs(playerZ - btsSimN.z);
      const candidate = distS <= distN ? btsSimS : btsSimN;
      if (Math.abs(playerZ - candidate.z) > 22) return false;
      return candidate.boardPlayer();
    },
    exitBts: () => {
      const exitedS = btsSimS.exitPlayer();
      if (exitedS) {
        return { x: BTS_CORRIDOR.x - 5.2, z: exitedS.z, stationNameTh: exitedS.nameTh };
      }
      const exitedN = btsSimN.exitPlayer();
      if (exitedN) {
        return { x: BTS_CORRIDOR.x + 5.2, z: exitedN.z, stationNameTh: exitedN.nameTh };
      }
      return null;
    },
    update: (dt, nowSec, playerX = 9999, playerZ = 9999) => {
      btsSimS.step(dt);
      btsRigS.group.position.z = btsSimS.z;
      btsRigS.applyDoorOpen(btsSimS.doorOpen);
      btsRigS.setLightsForPhase(btsSimS.phase, 1);
      btsRigS.updatePassengerFlow(btsSimS.doorOpen, nowSec);

      btsSimN.step(dt);
      btsRigN.group.position.z = btsSimN.z;
      btsRigN.applyDoorOpen(btsSimN.doorOpen);
      btsRigN.setLightsForPhase(btsSimN.phase, -1);
      btsRigN.updatePassengerFlow(btsSimN.doorOpen, nowSec);

      showroomTurntable.rotation.y += dt * 0.65;
      heliRotor.rotation.y += dt * 9.5;

      // Sync 4-way intersection traffic lights with shared getTrafficSignalState(nowSec)
      const sig = getTrafficSignalState(nowSec);
      nsRedMat.emissiveIntensity = sig.ns === 'red' ? 3.2 : 0.05;
      nsAmberMat.emissiveIntensity = sig.ns === 'yellow' ? 3.2 : 0.05;
      nsGreenMat.emissiveIntensity = sig.ns === 'green' ? 3.2 : 0.05;
      ewRedMat.emissiveIntensity = sig.ew === 'red' ? 3.2 : 0.05;
      ewAmberMat.emissiveIntensity = sig.ew === 'yellow' ? 3.2 : 0.05;
      ewGreenMat.emissiveIntensity = sig.ew === 'green' ? 3.2 : 0.05;

      // Animate Bangkok Night Market diners spoon-to-mouth eating + chef flipping wok + rising steam!
      for (const da of dinerEatArms) {
        da.arm.rotation.x = -0.35 + Math.sin(nowSec * 3.1 + da.phase) * 0.42;
      }
      if (chefFlipArm) {
        chefFlipArm.rotation.x = -0.25 + Math.sin(nowSec * 6.8) * 0.32;
      }
      for (const sp of wokSteamPuffs) {
        const cycle = ((nowSec * 0.85 + sp.phase) % 1);
        sp.mesh.position.y = sp.baseY + cycle * 1.45;
        const sc = 0.6 + cycle * 0.9;
        sp.mesh.scale.set(sc, sc, sc);
      }

      for (const y of yachts) {
        y.group.position.y = y.baseY + Math.sin(nowSec * 1.4 + y.phase) * 0.22;
        y.group.rotation.z = Math.sin(nowSec * 1.1 + y.phase) * 0.04;
      }

      // Smoothly slide automatic 3D building glass doors open when player approaches!
      for (const ad of autoDoors) {
        const d = Math.hypot(playerX - ad.mx, playerZ - ad.mz);
        const openAmt = d < 12.5 ? 1.18 : 0;
        ad.leftLeaf.position.x = THREE.MathUtils.damp(ad.leftLeaf.position.x, -(ad.baseOffset + openAmt), 7, dt);
        ad.rightLeaf.position.x = THREE.MathUtils.damp(ad.rightLeaf.position.x, ad.baseOffset + openAmt, 7, dt);
      }

      if (missionBeacon.visible) {
        const ms = 0.92 + Math.sin(nowSec * 5.2) * 0.14;
        targetRing.scale.set(ms, ms, 1);
        targetDiamond.rotation.y = nowSec * 2.6;
        targetDiamond.position.y = 4.2 + Math.sin(nowSec * 3.6) * 0.6;
      }
    },
  };
}
