import * as THREE from 'three';
import { assetLibrary, normalizeGltfRoot } from './assetLibrary';
import { CITY_LANDMARKS, CityBoxCollider, CityLandmarkDef, groundHeightAt, VICTORY_ROUNDABOUT } from './cityCollisions';
import { ResourceTracker } from './playerController';

export interface CityLandmarksController {
  colliders: CityBoxCollider[];
  setMissionBeacon: (target: { x: number; z: number } | null) => void;
  update: (dt: number, nowSec: number) => void;
}

function getLandmarkById(id: string): CityLandmarkDef {
  return CITY_LANDMARKS.find((l) => l.id === id) ?? CITY_LANDMARKS[0];
}

/**
 * Builds sculpted Bangkok x Miami hero 3D landmarks:
 * - Player Sky Penthouse Condo Tower & Rooftop Helipad with spinning VIP Helicopter
 * - Victory Monument Central Roundabout
 * - Animated 3-car Bangkok BTS Skytrain
 * - Grand Casino Siam, SET Mahanakhon Tower, Pay & Spray Garage, Street Food Night Market,
 *   Supercar Showroom, Gas Station, Hospital w/ Red Cross Beacon, Siam University
 * - Lively Miami-Pattaya Beachfront with 14 umbrellas, sunbeds, lifeguard tower & 4 bobbing yachts
 */
export function buildCityLandmarks(
  targetGroup: THREE.Group,
  tracker: ResourceTracker
): CityLandmarksController {
  const colliders: CityBoxCollider[] = [];
  const pulsingRings: THREE.Mesh[] = [];
  const floatingMarkers: THREE.Mesh[] = [];
  const yachts: { group: THREE.Group; baseY: number; phase: number }[] = [];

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
    const island = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(8.5, 9.2, 0.5, 28)), greenParkMat);
    island.position.y = 0.25;
    const curb = new THREE.Mesh(tracker.trackGeo(new THREE.TorusGeometry(8.9, 0.24, 8, 32)), whiteTrimMat);
    curb.rotation.x = Math.PI / 2;
    curb.position.y = 0.48;
    const base = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(2.8, 3.6, 2.2, 12)), whiteTrimMat);
    base.position.y = 1.4;
    const obelisk = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.95, 2.0, 16, 8)), whiteTrimMat);
    obelisk.position.y = 10.2;
    const ringGlow = new THREE.Mesh(tracker.trackGeo(new THREE.TorusGeometry(3.2, 0.16, 8, 24)), neonGoldMat);
    ringGlow.rotation.x = Math.PI / 2;
    ringGlow.position.y = 2.6;
    g.add(island, curb, base, obelisk, ringGlow);
    targetGroup.add(g);
    // Keep inner island solid so cars sweep cleanly around the roundabout ring!
    colliders.push({ minX: -7.5, maxX: 7.5, minZ: -7.5, maxZ: 7.5 });
  }

  // =========================================================================
  // 1. ANIMATED 3-CAR BANGKOK BTS SKYTRAIN (Gliding along X=0 Viaduct, y=10.65)
  // =========================================================================
  const btsTrain = new THREE.Group();
  const carGeo = tracker.trackGeo(new THREE.BoxGeometry(2.85, 2.35, 11.2));
  const stripeGeo = tracker.trackGeo(new THREE.BoxGeometry(2.92, 0.28, 11.24));
  const winGeo = tracker.trackGeo(new THREE.BoxGeometry(2.91, 0.78, 9.6));
  const trainWinMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 1.25, roughness: 0.2 })
  );
  const trainHeadMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 2.5 })
  );
  const trainTailMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 2.2 })
  );
  for (const cz of [-11.8, 0, 11.8]) {
    const body = new THREE.Mesh(carGeo, whiteTrimMat);
    body.position.set(0, 1.35, cz);
    const stripe = new THREE.Mesh(stripeGeo, neonCyanMat);
    stripe.position.set(0, 0.75, cz);
    const windows = new THREE.Mesh(winGeo, trainWinMat);
    windows.position.set(0, 1.62, cz);
    btsTrain.add(body, stripe, windows);
  }
  const headLight = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.0, 0.26, 0.14)), trainHeadMat);
  headLight.position.set(0, 0.95, 17.46);
  const tailLight = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.0, 0.26, 0.14)), trainTailMat);
  tailLight.position.set(0, 0.95, -17.46);
  btsTrain.add(headLight, tailLight);
  btsTrain.position.set(-1.65, 10.1, -60);
  targetGroup.add(btsTrain);
  let btsZ = -60;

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
    targetGroup.add(g);

    // 14 Colorful Beach Umbrellas + Sunbeds stretching along the whole beachfront!
    const umbConeGeo = tracker.trackGeo(new THREE.ConeGeometry(2.3, 0.85, 8));
    const umbPoleGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 2.8, 6));
    const bedGeo = tracker.trackGeo(new THREE.BoxGeometry(1.0, 0.25, 2.2));
    const umbColors = [0xf43f5e, 0x06b6d4, 0xfacc15, 0xa855f7, 0x34d399, 0xf97316];
    for (let u = 0; u < 14; u++) {
      const ux = 148 + (u % 2) * 9;
      const uz = -210 + u * 32;
      const uMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: umbColors[u % umbColors.length], roughness: 0.55 }));
      const pole = new THREE.Mesh(umbPoleGeo, whiteTrimMat);
      pole.position.set(ux, 1.4, uz);
      const top = new THREE.Mesh(umbConeGeo, uMat);
      top.position.set(ux, 2.8, uz);
      const bed = new THREE.Mesh(bedGeo, whiteTrimMat);
      bed.position.set(ux + 1.4, 0.14, uz);
      targetGroup.add(pole, top, bed);
    }

    // Miami-style Red & White Lifeguard Watchtower
    const lgTower = new THREE.Group();
    lgTower.position.set(162, 0, -42);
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

    // 4 Luxury Motor Yachts gently bobbing on Miami-Pattaya Bay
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
      yg.position.set(yc.x, 0.05, yc.z);
      yg.rotation.y = 0.25 - yc.phase * 0.08;
      targetGroup.add(yg);
      yachts.push({ group: yg, baseY: 0.05, phase: yc.phase });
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
    buildMansionVilla(mansionLm.x, mansionLm.z, 1.05, true);
    buildMansionVilla(42, -172, 0.92, true);
    buildMansionVilla(86, -105, 0.58, true);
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

    // Old Market Alley Shophouses (Slums District)
    const oldMarket = new THREE.Group();
    oldMarket.position.set(-105, 0, -105);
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
    colliders.push({ minX: -114.2, maxX: -95.8, minZ: -110.8, maxZ: -99.2 });
  }

  // =========================================================================
  // 11D. TOUGE MOUNTAIN DRIFT ARCHWAY & SCENIC LOOKOUT DECK (-330, 0)
  // =========================================================================
  {
    const tougeGate = new THREE.Group();
    const gateY = groundHeightAt(-312, 0);
    tougeGate.position.set(-312, gateY, 0);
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
  // 12. GLOWING GTA GROUND INTERACTION BEACONS FOR ALL LANDMARKS
  // =========================================================================
  const ringGeo = tracker.trackGeo(new THREE.RingGeometry(2.2, 2.85, 28));
  ringGeo.rotateX(-Math.PI / 2);
  const chevronGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.68, 0));

  for (const lm of CITY_LANDMARKS) {
    const markerY = groundHeightAt(lm.markerX, lm.markerZ);
    const mat = tracker.trackMat(
      new THREE.MeshBasicMaterial({
        color: lm.accentHex,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const ring = new THREE.Mesh(ringGeo, mat);
    ring.position.set(lm.markerX, markerY + 0.09, lm.markerZ);
    targetGroup.add(ring);
    pulsingRings.push(ring);

    const marker = new THREE.Mesh(chevronGeo, mat);
    marker.position.set(lm.markerX, markerY + 2.35, lm.markerZ);
    targetGroup.add(marker);
    floatingMarkers.push(marker);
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

  targetGroup.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      const mat = m.material as THREE.Material | undefined;
      if (mat && !mat.transparent) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    }
  });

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
    update: (dt, nowSec) => {
      btsZ += dt * 19.5;
      if (btsZ > 260) btsZ = -260;
      btsTrain.position.z = btsZ;

      showroomTurntable.rotation.y += dt * 0.65;
      heliRotor.rotation.y += dt * 9.5;

      for (const y of yachts) {
        y.group.position.y = y.baseY + Math.sin(nowSec * 1.4 + y.phase) * 0.22;
        y.group.rotation.z = Math.sin(nowSec * 1.1 + y.phase) * 0.04;
      }

      for (let i = 0; i < pulsingRings.length; i++) {
        const s = 0.94 + Math.sin(nowSec * 3.4 + i) * 0.1;
        pulsingRings[i].scale.set(s, s, 1);
        const baseY = pulsingRings[i].position.y;
        floatingMarkers[i].position.y = baseY + 2.2 + Math.sin(nowSec * 2.8 + i) * 0.35;
        floatingMarkers[i].rotation.y = nowSec * 1.8 + i;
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
