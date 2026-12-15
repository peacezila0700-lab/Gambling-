import * as THREE from 'three';
import { ProceduralTextures } from './roomMaterials';

export type HotspotId = 'pc' | 'shelf' | 'phone' | 'sleep';

export interface RoomHandles {
  root: THREE.Group;
  interactables: THREE.Object3D[];
  floorMat: THREE.MeshStandardMaterial;
  wallMat: THREE.MeshStandardMaterial;
  rugMesh: THREE.Mesh;
  windowBackdropMat: THREE.MeshBasicMaterial;
  deskLampBulbMat: THREE.MeshStandardMaterial;
  deskLampLight: THREE.PointLight;
  coveLightMat: THREE.MeshStandardMaterial;
  keyLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  // Dynamic props on shelf / desk
  propCar: THREE.Group;
  propCondoDeed: THREE.Group;
  propPenthouseTrophy: THREE.Group;
  propWatchBox: THREE.Group;
  propGoldBars: THREE.Group;
  propWeaponRack: THREE.Group;
  propWeaponAccentMat: THREE.MeshStandardMaterial;
  propPsaSlabs: THREE.Group[];
  propPsaFaceMats: THREE.MeshStandardMaterial[];
  debtNoticesGroup: THREE.Group;
  chairGroup: THREE.Group;
  phoneGlowRing: THREE.Mesh;
}

function tagHotspot(obj: THREE.Object3D, hotspot: HotspotId, labelTh: string): void {
  obj.userData.hotspot = hotspot;
  obj.userData.labelTh = labelTh;
}

function addContactShadow(
  parent: THREE.Object3D,
  tex: THREE.CanvasTexture,
  w: number,
  d: number,
  y = 0.015
): void {
  const geo = new THREE.PlaneGeometry(w, d);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(geo, mat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = y;
  parent.add(shadow);
}

/** Composite 3-12 part Executive Workstation Desk + Monitors + Keyboard + Desk Lamp + Phone */
function buildWorkstation(
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
  interactables: THREE.Object3D[]
): {
  group: THREE.Group;
  deskLampBulbMat: THREE.MeshStandardMaterial;
  deskLampLight: THREE.PointLight;
  phoneGlowRing: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.position.set(0, 0, -1.65);

  const walnutMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodColor,
    bumpMap: textures.woodBump,
    bumpScale: 0.015,
    roughness: 0.48,
    metalness: 0.05,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x1e242d,
    roughness: 0.34,
    metalness: 0.82,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc9a356,
    roughness: 0.24,
    metalness: 0.92,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x181b20,
    roughness: 0.78,
    metalness: 0.04,
  });

  // 1. Primary Tabletop (grounded at desk height y = 0.76)
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.065, 0.92), walnutMat);
  top.position.set(0, 0.76, 0);
  top.castShadow = !isSoftwareGl;
  top.receiveShadow = !isSoftwareGl;
  group.add(top);

  // Brass front edge trim accent
  const trim = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.014, 0.014), brassMat);
  trim.position.set(0, 0.76, 0.464);
  group.add(trim);

  // Architectural A-frame legs (left & right with foot pads & crossbars)
  [-1.02, 1.02].forEach((lx) => {
    const legFront = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.73, 0.055), darkMetal);
    legFront.position.set(lx, 0.365, 0.34);
    group.add(legFront);

    const legBack = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.73, 0.055), darkMetal);
    legBack.position.set(lx, 0.365, -0.34);
    group.add(legBack);

    const runner = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.035, 0.74), darkMetal);
    runner.position.set(lx, 0.02, 0);
    group.add(runner);
  });

  // Crossbeam & modesty drawer unit on right side
  const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.06, 0.05), darkMetal);
  crossBeam.position.set(0, 0.64, -0.34);
  group.add(crossBeam);

  const drawerUnit = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.62), walnutMat);
  drawerUnit.position.set(0.74, 0.42, -0.04);
  group.add(drawerUnit);
  [0.26, 0.43, 0.59].forEach((dy) => {
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.014, 0.024), brassMat);
    handle.position.set(0.74, dy, 0.28);
    group.add(handle);
  });

  // Leather desk mat (offset y >= 0.02 above tabletop to prevent Z-fighting)
  const matMesh = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.008, 0.48), leatherMat);
  matMesh.position.set(-0.08, 0.8, 0.14);
  group.add(matMesh);

  // Mechanical Keyboard + Wrist Rest + Mouse (composite parts)
  const kbBody = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.022, 0.15), darkMetal);
  kbBody.position.set(-0.14, 0.816, 0.16);
  kbBody.rotation.x = 0.07;
  group.add(kbBody);

  const kbKeys = new THREE.Mesh(
    new THREE.BoxGeometry(0.41, 0.014, 0.125),
    new THREE.MeshStandardMaterial({ color: 0x333c4a, roughness: 0.62, metalness: 0.1 })
  );
  kbKeys.position.set(-0.14, 0.83, 0.158);
  kbKeys.rotation.x = 0.07;
  group.add(kbKeys);

  const mouseBody = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.028, 0.04, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.35, metalness: 0.25 })
  );
  mouseBody.rotation.x = Math.PI / 2;
  mouseBody.scale.set(1.1, 1, 0.62);
  mouseBody.position.set(0.24, 0.818, 0.17);
  group.add(mouseBody);

  // Dual Monitors (Main Ultrawide + Side Vertical Trading Feed)
  const monitorGroup = new THREE.Group();
  monitorGroup.position.set(-0.06, 0.793, -0.2);

  // Main Monitor Stand & Arm
  const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.016, 0.22), darkMetal);
  standBase.position.set(0, 0.008, 0);
  monitorGroup.add(standBase);
  const standNeck = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.26, 0.045), darkMetal);
  standNeck.position.set(0, 0.14, -0.05);
  monitorGroup.add(standNeck);

  // Main Screen Frame + Glowing Display
  const mainBezel = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.56, 0.036), darkMetal);
  mainBezel.position.set(0, 0.42, 0.02);
  monitorGroup.add(mainBezel);
  const mainDisplay = new THREE.Mesh(
    new THREE.PlaneGeometry(0.93, 0.51),
    new THREE.MeshBasicMaterial({ map: textures.monitorMain })
  );
  mainDisplay.position.set(0, 0.42, 0.04);
  monitorGroup.add(mainDisplay);

  // Vertical Side Monitor (angled inward)
  const sidePivot = new THREE.Group();
  sidePivot.position.set(0.68, 0.43, 0.09);
  sidePivot.rotation.y = -0.34;
  const sideBezel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.56, 0.034), darkMetal);
  sidePivot.add(sideBezel);
  const sideDisplay = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.52),
    new THREE.MeshBasicMaterial({ map: textures.monitorSide })
  );
  sideDisplay.position.z = 0.019;
  sidePivot.add(sideDisplay);
  monitorGroup.add(sidePivot);

  group.add(monitorGroup);

  // PC Hotspot Proxy Box (clean simplified collider for crisp raycasting)
  const pcProxy = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, 0.68, 0.35),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  pcProxy.position.set(0.08, 1.21, -0.18);
  tagHotspot(pcProxy, 'pc', 'เปิดหน้าจอคอมพิวเตอร์ (เทรดหุ้น / Polymarket / กาชา / คาสิโน 16 เกม)');
  group.add(pcProxy);
  interactables.push(pcProxy);

  // Architect Desk Lamp (left side of desk: base, lower arm, upper arm, brass shade, warm bulb)
  const lampGroup = new THREE.Group();
  lampGroup.position.set(-0.92, 0.793, -0.14);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.115, 0.028, 18), brassMat);
  lampBase.position.y = 0.014;
  lampGroup.add(lampBase);

  const arm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.34, 10), darkMetal);
  arm1.position.set(-0.04, 0.17, -0.02);
  arm1.rotation.z = 0.24;
  lampGroup.add(arm1);

  const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.32, 10), darkMetal);
  arm2.position.set(0.05, 0.42, 0.02);
  arm2.rotation.z = -0.62;
  lampGroup.add(arm2);

  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.15, 18, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0x1d2530,
      roughness: 0.3,
      metalness: 0.75,
      side: THREE.DoubleSide,
    })
  );
  shade.position.set(0.17, 0.47, 0.04);
  shade.rotation.z = -0.3;
  lampGroup.add(shade);

  const deskLampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d4,
    emissive: 0xffc875,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), deskLampBulbMat);
  bulb.position.set(0.16, 0.43, 0.04);
  lampGroup.add(bulb);

  const deskLampLight = new THREE.PointLight(0xffcb80, 2.8, 4.5, 1.7);
  deskLampLight.position.set(0.18, 0.36, 0.08);
  lampGroup.add(deskLampLight);
  group.add(lampGroup);

  // Smartphone on right side of desk (clickable hotspot 'phone')
  const phoneGroup = new THREE.Group();
  phoneGroup.position.set(-0.78, 0.798, 0.22);
  phoneGroup.rotation.y = 0.26;

  const phoneBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.014, 0.21), darkMetal);
  phoneGroup.add(phoneBody);
  const phoneFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.095, 0.19),
    new THREE.MeshBasicMaterial({ map: textures.phoneScreen })
  );
  phoneFace.rotation.x = -Math.PI / 2;
  phoneFace.position.y = 0.0085;
  phoneGroup.add(phoneFace);

  const phoneGlowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.09, 0.125, 24),
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    })
  );
  phoneGlowRing.rotation.x = -Math.PI / 2;
  phoneGlowRing.position.y = 0.004;
  phoneGroup.add(phoneGlowRing);
  group.add(phoneGroup);

  const phoneProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.14, 0.34),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  phoneProxy.position.set(-0.78, 0.84, 0.22);
  tagHotspot(phoneProxy, 'phone', 'เปิดโทรศัพท์ (แชทเพื่อนยืมเงิน / ธนาคาร / นอกระบบ / งานประจำ)');
  group.add(phoneProxy);
  interactables.push(phoneProxy);

  addContactShadow(group, textures.contactShadow, 2.55, 1.15, 0.015);

  return { group, deskLampBulbMat, deskLampLight, phoneGlowRing };
}

/** Composite Ergonomic Office Chair */
function buildChair(textures: ProceduralTextures): THREE.Group {
  const chair = new THREE.Group();
  chair.position.set(-0.15, 0, -0.78);
  chair.rotation.y = 0.24;

  const leather = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.72, metalness: 0.08 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.22, metalness: 0.9 });

  // 5-star caster base
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.024, 0.32), chrome);
    arm.position.set(Math.sin(a) * 0.14, 0.055, Math.cos(a) * 0.14);
    arm.rotation.y = a;
    chair.add(arm);
  }
  const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.38, 12), chrome);
  piston.position.y = 0.24;
  chair.add(piston);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.5), leather);
  seat.position.y = 0.45;
  chair.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.08), leather);
  back.position.set(0, 0.78, 0.22);
  back.rotation.x = 0.12;
  chair.add(back);

  const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.07), leather);
  headrest.position.set(0, 1.14, 0.25);
  chair.add(headrest);

  [-0.27, 0.27].forEach((ax) => {
    const armVert = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.04), chrome);
    armVert.position.set(ax, 0.56, 0.02);
    chair.add(armVert);
    const armPad = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.028, 0.3), leather);
    armPad.position.set(ax, 0.67, 0.02);
    chair.add(armPad);
  });

  addContactShadow(chair, textures.contactShadow, 0.85, 0.85, 0.015);
  return chair;
}

/** Composite Asset Showcase Shelf + Dynamic Physical Props (Car, Deed, Watch, Gold, CS2 Rifle, PSA Slabs) */
function buildAssetShowcase(
  textures: ProceduralTextures,
  interactables: THREE.Object3D[]
): {
  group: THREE.Group;
  propCar: THREE.Group;
  propCondoDeed: THREE.Group;
  propPenthouseTrophy: THREE.Group;
  propWatchBox: THREE.Group;
  propGoldBars: THREE.Group;
  propWeaponRack: THREE.Group;
  propWeaponAccentMat: THREE.MeshStandardMaterial;
  propPsaSlabs: THREE.Group[];
  propPsaFaceMats: THREE.MeshStandardMaterial[];
} {
  const group = new THREE.Group();
  // Anchored flush against right wall (x = 2.48)
  group.position.set(2.38, 0, -0.35);
  group.rotation.y = -Math.PI / 2;

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodColor,
    bumpMap: textures.woodBump,
    bumpScale: 0.012,
    roughness: 0.52,
    metalness: 0.05,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.22,
    metalness: 0.92,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x1a2029,
    roughness: 0.36,
    metalness: 0.8,
  });

  // Backboard & 4 Horizontal Shelves + 3 Vertical Brass Pillars
  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(2.08, 2.05, 0.04), new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.82 }));
  backPanel.position.set(0, 1.03, -0.2);
  group.add(backPanel);

  const shelfHeights = [0.12, 0.72, 1.32, 1.92];
  shelfHeights.forEach((sy) => {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.045, 0.42), woodMat);
    plank.position.set(0, sy, 0);
    group.add(plank);
  });

  [-0.98, 0, 0.98].forEach((px) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.05, 0.04), brassMat);
    pillar.position.set(px, 1.03, 0.19);
    group.add(pillar);
  });

  // --- PROP 1: Sport Sedan GT Model + Key Fob (on shelf y = 0.745, left bay) ---
  const propCar = new THREE.Group();
  propCar.position.set(-0.5, 0.745, 0.02);
  const carPaint = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.2, metalness: 0.85 });
  const carPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.025, 0.22), darkMetal);
  carPlinth.position.y = 0.0125;
  propCar.add(carPlinth);
  const carBody = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.075, 0.15), carPaint);
  carBody.position.set(0, 0.072, 0);
  propCar.add(carBody);
  const carCabin = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.055, 0.125),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.75 })
  );
  carCabin.position.set(-0.02, 0.132, 0);
  propCar.add(carCabin);
  [
    [-0.11, 0.042, 0.078],
    [0.11, 0.042, 0.078],
    [-0.11, 0.042, -0.078],
    [0.11, 0.042, -0.078],
  ].forEach(([wx, wy, wz]) => {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 12), darkMetal);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(wx, wy, wz);
    propCar.add(wheel);
  });
  group.add(propCar);

  // --- PROP 2: Framed Condo Deed (on shelf y = 1.345, left bay) ---
  const propCondoDeed = new THREE.Group();
  propCondoDeed.position.set(-0.62, 1.345, -0.03);
  propCondoDeed.rotation.x = -0.14;
  const deedFrame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.4, 0.025), brassMat);
  deedFrame.position.y = 0.2;
  propCondoDeed.add(deedFrame);
  const deedPaper = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.34, 0.028),
    new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.85 })
  );
  deedPaper.position.y = 0.2;
  propCondoDeed.add(deedPaper);
  const deedSeal = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.032, 16), brassMat);
  deedSeal.rotation.x = Math.PI / 2;
  deedSeal.position.set(0.06, 0.11, 0.005);
  propCondoDeed.add(deedSeal);
  group.add(propCondoDeed);

  // --- PROP 3: Penthouse Crown Trophy (Tier 4 unlock, top center) ---
  const propPenthouseTrophy = new THREE.Group();
  propPenthouseTrophy.position.set(-0.22, 1.345, 0.02);
  const trophyBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.06, 16), darkMetal);
  trophyBase.position.y = 0.03;
  propPenthouseTrophy.add(trophyBase);
  const trophyTower = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.34, 0.09), brassMat);
  trophyTower.position.y = 0.23;
  propPenthouseTrophy.add(trophyTower);
  const trophySpire = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 4), brassMat);
  trophySpire.position.y = 0.47;
  propPenthouseTrophy.add(trophySpire);
  group.add(propPenthouseTrophy);

  // --- PROP 4: Luxury Swiss Watch Box (y = 0.745, right bay) ---
  const propWatchBox = new THREE.Group();
  propWatchBox.position.set(0.32, 0.745, 0.04);
  const wBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.09, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x3f1d14, roughness: 0.28, metalness: 0.12 })
  );
  wBox.position.y = 0.045;
  propWatchBox.add(wBox);
  const wCushion = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.06, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xefe7d6, roughness: 0.88 })
  );
  wCushion.position.y = 0.095;
  propWatchBox.add(wCushion);
  const wDial = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.024, 18), brassMat);
  wDial.position.y = 0.135;
  wDial.rotation.x = 0.38;
  propWatchBox.add(wDial);
  const wFace = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.026, 18),
    new THREE.MeshStandardMaterial({ color: 0x0b2545, roughness: 0.18, metalness: 0.6 })
  );
  wFace.position.y = 0.137;
  wFace.rotation.x = 0.38;
  propWatchBox.add(wFace);
  group.add(propWatchBox);

  // --- PROP 5: 99.99% Gold Bullion Bars Stack (y = 0.745, far right) ---
  const propGoldBars = new THREE.Group();
  propGoldBars.position.set(0.74, 0.745, 0.04);
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf4c44e, roughness: 0.18, metalness: 0.96 });
  [
    [-0.075, 0.022, 0],
    [0.075, 0.022, 0],
    [0, 0.066, 0],
  ].forEach(([gx, gy, gz]) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.042, 0.24), goldMat);
    bar.position.set(gx, gy, gz);
    propGoldBars.add(bar);
  });
  group.add(propGoldBars);

  // --- PROP 6: CS2 Rare Weapon Skin Rack (y = 1.345, right bay) ---
  const propWeaponRack = new THREE.Group();
  propWeaponRack.position.set(0.48, 1.54, -0.02);
  const propWeaponAccentMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.26,
    metalness: 0.72,
  });
  // Display stand pegs
  [-0.24, 0.24].forEach((sx) => {
    const peg = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.18, 0.05), darkMetal);
    peg.position.set(sx, -0.1, 0);
    propWeaponRack.add(peg);
  });
  // Composite Rifle silhouette (receiver, barrel, stock, curved mag, optic)
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.085, 0.045), propWeaponAccentMat);
  propWeaponRack.add(receiver);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.34, 10), darkMetal);
  barrel.rotation.z = Math.PI / 2;
  barrel.position.set(0.33, 0.015, 0);
  propWeaponRack.add(barrel);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.075, 0.04), darkMetal);
  stock.position.set(-0.28, -0.015, 0);
  stock.rotation.z = 0.09;
  propWeaponRack.add(stock);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.14, 0.036), propWeaponAccentMat);
  mag.position.set(0.05, -0.09, 0);
  mag.rotation.z = 0.22;
  propWeaponRack.add(mag);
  const optic = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 10), brassMat);
  optic.rotation.z = Math.PI / 2;
  optic.position.set(-0.02, 0.072, 0);
  propWeaponRack.add(optic);
  group.add(propWeaponRack);

  // --- PROP 7: Up to 3 Graded PSA 10 Card Slabs (bottom shelf y = 0.145) ---
  const propPsaSlabs: THREE.Group[] = [];
  const propPsaFaceMats: THREE.MeshStandardMaterial[] = [];
  [-0.58, 0.0, 0.58].forEach((cx) => {
    const slab = new THREE.Group();
    slab.position.set(cx, 0.145, 0.02);
    slab.rotation.x = -0.18;

    const acrylicCase = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.36, 0.026),
      new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.65 })
    );
    acrylicCase.position.y = 0.18;
    slab.add(acrylicCase);

    // PSA iconic crimson top header label
    const psaLabel = new THREE.Mesh(
      new THREE.BoxGeometry(0.21, 0.06, 0.028),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 })
    );
    psaLabel.position.y = 0.31;
    slab.add(psaLabel);

    const cardFaceMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0x3b2705,
      roughness: 0.25,
      metalness: 0.7,
    });
    const cardFace = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.23, 0.029), cardFaceMat);
    cardFace.position.y = 0.15;
    slab.add(cardFace);

    propPsaSlabs.push(slab);
    propPsaFaceMats.push(cardFaceMat);
    group.add(slab);
  });

  // Hotspot proxy for entire showcase shelf
  const shelfProxy = new THREE.Mesh(
    new THREE.BoxGeometry(2.15, 2.05, 0.56),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  shelfProxy.position.set(0, 1.03, 0.02);
  tagHotspot(shelfProxy, 'shelf', 'ตรวจสอบชั้นวางทรัพย์สิน (ขาย / โรงรับจำนำ / สกินปืน / การ์ด PSA)');
  group.add(shelfProxy);
  interactables.push(shelfProxy);

  addContactShadow(group, textures.contactShadow, 2.2, 0.6, 0.015);

  return {
    group,
    propCar,
    propCondoDeed,
    propPenthouseTrophy,
    propWatchBox,
    propGoldBars,
    propWeaponRack,
    propWeaponAccentMat,
    propPsaSlabs,
    propPsaFaceMats,
  };
}

/** Composite Bed & Nightstand Corner (clickable hotspot 'sleep') */
function buildBedCorner(
  textures: ProceduralTextures,
  interactables: THREE.Object3D[]
): THREE.Group {
  const bed = new THREE.Group();
  bed.position.set(-2.05, 0, 0.55);

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodColor,
    roughness: 0.58,
  });
  const sheetMat = new THREE.MeshStandardMaterial({ color: 0x263140, roughness: 0.88 });
  const pillowMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.9 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.26, 2.05), frameMat);
  base.position.y = 0.15;
  bed.add(base);

  const headboard = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.92, 0.1), frameMat);
  headboard.position.set(0, 0.56, -0.98);
  bed.add(headboard);

  const mattress = new THREE.Mesh(
    new THREE.BoxGeometry(1.36, 0.22, 1.92),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.92 })
  );
  mattress.position.set(0, 0.38, 0.02);
  bed.add(mattress);

  const duvet = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 1.42), sheetMat);
  duvet.position.set(0, 0.44, 0.28);
  bed.add(duvet);

  [-0.32, 0.32].forEach((px) => {
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.13, 0.34), pillowMat);
    pillow.position.set(px, 0.54, -0.68);
    pillow.rotation.x = 0.18;
    bed.add(pillow);
  });

  const bedProxy = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, 0.95, 2.1),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  bedProxy.position.set(0, 0.5, 0);
  tagHotspot(bedProxy, 'sleep', 'พักผ่อน / นอนข้ามวัน (ฟื้นฟูพลังงานและคำนวณดอกเบี้ย-ปันผลรายวัน)');
  bed.add(bedProxy);
  interactables.push(bedProxy);

  addContactShadow(bed, textures.contactShadow, 1.65, 2.25, 0.015);
  return bed;
}

/** Red overdue debt notices scattered on desk & floor when deeply indebted / Tier 1-2 */
function buildDebtNotices(textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const noticeMat = new THREE.MeshStandardMaterial({
    map: textures.debtNotice,
    roughness: 0.88,
  });

  const placements: [number, number, number, number][] = [
    [0.52, 0.802, -1.36, 0.22],
    [0.64, 0.806, -1.48, -0.35],
    [-0.58, 0.802, -1.28, 0.48],
    [0.45, 0.024, -0.25, 0.6],
    [-0.65, 0.024, 0.15, -0.45],
  ];

  placements.forEach(([x, y, z, rotY]) => {
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.28), noticeMat);
    sheet.rotation.x = -Math.PI / 2;
    sheet.rotation.z = rotY;
    sheet.position.set(x, y, z);
    g.add(sheet);
  });

  g.visible = false;
  return g;
}

export function buildApartmentRoom(
  scene: THREE.Scene,
  textures: ProceduralTextures,
  isSoftwareGl: boolean
): RoomHandles {
  const root = new THREE.Group();
  const interactables: THREE.Object3D[] = [];

  // Floor & Walls
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodColor,
    bumpMap: textures.woodBump,
    bumpScale: 0.018,
    roughness: 0.56,
    metalness: 0.05,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 6.2), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = !isSoftwareGl;
  root.add(floor);

  // Rug offset y = 0.022 so zero Z-fighting
  const rugMesh = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.018, 2.3),
    new THREE.MeshStandardMaterial({ color: 0x1b232e, roughness: 0.95 })
  );
  rugMesh.position.set(0.1, 0.018, -0.65);
  root.add(rugMesh);

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x262c36,
    map: textures.plasterColor,
    bumpMap: textures.plasterBump,
    bumpScale: 0.012,
    roughness: 0.86,
    metalness: 0.02,
  });

  // Back wall split around wide panoramic city window
  const leftBackWall = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.2, 0.16), wallMat);
  leftBackWall.position.set(-2.5, 1.6, -2.35);
  root.add(leftBackWall);

  const rightBackWall = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.2, 0.16), wallMat);
  rightBackWall.position.set(2.5, 1.6, -2.35);
  root.add(rightBackWall);

  const sillWall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.85, 0.16), wallMat);
  sillWall.position.set(0, 0.425, -2.35);
  root.add(sillWall);

  const headerWall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.55, 0.16), wallMat);
  headerWall.position.set(0, 2.925, -2.35);
  root.add(headerWall);

  // Architectural window mullions
  const mullionMat = new THREE.MeshStandardMaterial({ color: 0x14181f, roughness: 0.38, metalness: 0.8 });
  [-1.58, 0, 1.58].forEach((mx) => {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.85, 0.09), mullionMat);
    mullion.position.set(mx, 1.75, -2.33);
    root.add(mullion);
  });

  // City panorama outside window
  const windowBackdropMat = new THREE.MeshBasicMaterial({ map: textures.cityLuxury });
  const cityPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.1), windowBackdropMat);
  cityPlane.position.set(0, 1.75, -3.15);
  root.add(cityPlane);

  // Right wall (holds Asset Showcase Shelf) & Left wall (behind bed)
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.2, 6.2), wallMat);
  rightWall.position.set(2.68, 1.6, 0.4);
  root.add(rightWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.2, 6.2), wallMat);
  leftWall.position.set(-2.95, 1.6, 0.4);
  root.add(leftWall);

  // Architectural baseboard trim + ceiling cove light strip
  const baseboardMat = new THREE.MeshStandardMaterial({ color: 0x151921, roughness: 0.5 });
  const baseRight = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 5.8), baseboardMat);
  baseRight.position.set(2.58, 0.06, 0.3);
  root.add(baseRight);

  const coveLightMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b5,
    emissive: 0xffc978,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const coveStrip = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.04, 0.08), coveLightMat);
  coveStrip.position.set(0, 2.66, -2.24);
  root.add(coveStrip);

  // Assemble Hero Composite Furniture & Props
  const workstation = buildWorkstation(textures, isSoftwareGl, interactables);
  root.add(workstation.group);

  const chairGroup = buildChair(textures);
  root.add(chairGroup);

  const showcase = buildAssetShowcase(textures, interactables);
  root.add(showcase.group);

  const bedGroup = buildBedCorner(textures, interactables);
  root.add(bedGroup);

  const debtNoticesGroup = buildDebtNotices(textures);
  root.add(debtNoticesGroup);

  scene.add(root);

  // Balanced 3-Point Warm/Cool Architectural Lighting Rig
  const hemiLight = new THREE.HemisphereLight(0x88b4e6, 0x2a1f18, 0.95);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffe1b8, 1.65);
  keyLight.position.set(2.6, 4.2, 2.4);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -4;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  // Cool blue city rim light from window
  const windowFill = new THREE.PointLight(0x60a5fa, 1.3, 6.5, 1.6);
  windowFill.position.set(0, 2.1, -2.0);
  scene.add(windowFill);

  // Subtle shelf showcase accent light
  const shelfLight = new THREE.PointLight(0xf6d28b, 1.4, 4.2, 1.8);
  shelfLight.position.set(1.65, 2.15, -0.35);
  scene.add(shelfLight);

  return {
    root,
    interactables,
    floorMat,
    wallMat,
    rugMesh,
    windowBackdropMat,
    deskLampBulbMat: workstation.deskLampBulbMat,
    deskLampLight: workstation.deskLampLight,
    coveLightMat,
    keyLight,
    hemiLight,
    propCar: showcase.propCar,
    propCondoDeed: showcase.propCondoDeed,
    propPenthouseTrophy: showcase.propPenthouseTrophy,
    propWatchBox: showcase.propWatchBox,
    propGoldBars: showcase.propGoldBars,
    propWeaponRack: showcase.propWeaponRack,
    propWeaponAccentMat: showcase.propWeaponAccentMat,
    propPsaSlabs: showcase.propPsaSlabs,
    propPsaFaceMats: showcase.propPsaFaceMats,
    debtNoticesGroup,
    chairGroup,
    phoneGlowRing: workstation.phoneGlowRing,
  };
}
