import * as THREE from 'three';
import { HousingTier, WorldZoneId } from '../../sim/types';
import { SHOWROOM_VEHICLES } from '../../sim/worldSimEngine';
import { buildCarMesh, BuildingCollider } from './cityBuilders';
import { ArticulatedCharacterRig, buildCharacterRig } from './characterRig';

export type InteriorActionId =
  | 'exit_to_city'
  | 'home_bed'
  | 'home_pc'
  | 'home_wardrobe'
  | 'home_fridge'
  | 'diner_counter'
  | 'mart_counter'
  | 'office_desk'
  | `showroom_car_${number}`;

export interface InteriorInteractSpot {
  id: InteriorActionId;
  labelTh: string;
  hintTh: string;
  x: number;
  z: number;
  radius: number;
  ringMesh?: THREE.Mesh;
}

export interface BuiltInteriorZone {
  zoneId: Exclude<WorldZoneId, 'city'>;
  originX: number;
  originZ: number;
  spawnX: number;
  spawnZ: number;
  spawnYaw: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  colliders: BuildingCollider[];
  spots: InteriorInteractSpot[];
  group: THREE.Group;
  npcRigs: Array<{ rig: ArticulatedCharacterRig; anim: 'idle' | 'work_type' }>;
  turntables: THREE.Group[];
  dinerSeatPos?: { x: number; z: number; yaw: number };
  dinerPlateGroup?: THREE.Group;
  officeSeatPos?: { x: number; z: number; yaw: number };
}

export const INTERIOR_OFFSETS: Record<Exclude<WorldZoneId, 'city'>, { x: number; z: number }> = {
  home: { x: 220, z: 0 },
  diner: { x: 290, z: 0 },
  mart: { x: 360, z: 0 },
  office: { x: 430, z: 0 },
  showroom: { x: 510, z: 0 },
};

function createTileTexture(c1: string, c2: string, maxAnisotropy: number, repeat = 6): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = c1;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = c2;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillRect(64, 64, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createWoodPlankTexture(baseHex: string, grainHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = grainHex;
  for (let y = 0; y < 256; y += 32) {
    ctx.fillRect(0, y, 256, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Crisp Candlestick Monitor Screen Canvas Texture */
function createTradingScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#070b12';
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  for (let y = 25; y < 140; y += 28) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  let yCur = 95;
  for (let i = 0; i < 18; i++) {
    const up = (i * 7 + 3) % 3 !== 0;
    const h = 10 + ((i * 13) % 24);
    ctx.fillStyle = up ? '#22c55e' : '#ef4444';
    const x = 14 + i * 13;
    ctx.fillRect(x + 3, yCur - h - 5, 2, h + 10);
    ctx.fillRect(x, up ? yCur - h : yCur, 8, h);
    yCur = Math.max(38, Math.min(126, yCur + (up ? -7 : 8)));
  }
  ctx.fillStyle = '#e6c767';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('NVDAX +4.8%  BTC $92,400', 10, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Readable Thai Diner Menu Board Canvas Texture */
function createDinerMenuTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#18130f';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 176);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('METRO DINER & CAFE · เมนูอาหารสด', 256, 46);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('• กะเพราหมูกรอบไข่ดาว ..... $18', 28, 92);
  ctx.fillText('• ราเมนทงคัตสึสูตรเข้มข้น ... $32', 28, 126);
  ctx.fillText('• เอสเปรสโซ่เย็นคั่วกลาง .... $14', 28, 160);
  ctx.fillText('• สเต็กวากิว A5 VIP ........ $180', 278, 92);
  ctx.fillText('• โอมากาเสะพรีเมียม ........ $350', 278, 126);
  ctx.fillText('• ค็อกเทลพิเศษ ............. $45', 278, 160);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Crisp Showroom Banner Texture */
function createBannerTexture(title: string, sub: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0c111b';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 58);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(sub, 256, 98);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addSpotRing(group: THREE.Group, lx: number, lz: number, colorHex: number): THREE.Mesh {
  const geo = new THREE.RingGeometry(0.55, 0.8, 22);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(lx, 0.04, lz);
  group.add(mesh);
  return mesh;
}

function addPottedPlant(group: THREE.Group, lx: number, lz: number): void {
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.18, 0.42, 10),
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.7 })
  );
  pot.position.set(lx, 0.21, lz);
  const leaves = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.38, 1),
    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.7 })
  );
  leaves.scale.set(1, 1.35, 1);
  leaves.position.set(lx, 0.72, lz);
  group.add(pot, leaves);
}

function buildRoomShell(
  group: THREE.Group,
  w: number,
  d: number,
  h: number,
  floorMat: THREE.Material,
  wallMat: THREE.Material,
  accentHex: number,
  doorLabelColor = 0x38bdf8
): void {
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d), floorMat);
  floor.position.set(0, -0.1, 0);
  floor.receiveShadow = true;
  group.add(floor);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.25), wallMat);
  backWall.position.set(0, h * 0.5, -d * 0.5);
  group.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, h, d), wallMat);
  leftWall.position.set(-w * 0.5, h * 0.5, 0);
  group.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, h, d), wallMat);
  rightWall.position.set(w * 0.5, h * 0.5, 0);
  group.add(rightWall);

  // Grounded exit threshold doormat + low bollards (Zero camera occlusion!)
  const doorFrameMat = new THREE.MeshStandardMaterial({
    color: doorLabelColor,
    emissive: doorLabelColor,
    emissiveIntensity: 0.9,
  });
  const exitThreshold = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.04, 0.65), doorFrameMat);
  exitThreshold.position.set(0, 0.02, d * 0.5 - 0.35);
  group.add(exitThreshold);

  for (const bx of [-1.35, 1.35]) {
    const bollard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.85, 0.18), doorFrameMat);
    bollard.position.set(bx, 0.425, d * 0.5 - 0.12);
    group.add(bollard);
  }

  const accentStrip = new THREE.Mesh(
    new THREE.BoxGeometry(w - 0.8, 0.14, 0.14),
    new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 1.4 })
  );
  accentStrip.position.set(0, h - 0.25, -d * 0.5 + 0.18);
  group.add(accentStrip);

  const roomLight = new THREE.PointLight(0xfff4e0, 2.25, Math.max(w, d) * 2.6, 1.1);
  roomLight.position.set(0, h - 0.5, 0);
  group.add(roomLight);
}

/**
 * 1. WALKABLE 5-TIER HOME INTERIOR WITH SCULPTED FURNITURE, LIVE CHART MONITORS & 3D PSA/SKIN DISPLAY CASE
 */
export function buildHomeInterior(
  tier: HousingTier,
  maxAnisotropy: number
): BuiltInteriorZone {
  const { x: ox, z: oz } = INTERIOR_OFFSETS.home;
  const group = new THREE.Group();
  group.position.set(ox, 0, oz);

  const dims =
    tier === 1
      ? { w: 8, d: 7.5, h: 3.4, accent: 0x94a3b8 }
      : tier === 2
      ? { w: 10, d: 9, h: 3.7, accent: 0x38bdf8 }
      : tier === 3
      ? { w: 12, d: 10.5, h: 4.1, accent: 0x10b981 }
      : tier === 4
      ? { w: 14.5, d: 12, h: 4.5, accent: 0xd4af37 }
      : { w: 17.5, d: 14, h: 5.0, accent: 0xf59e0b };

  const floorTex =
    tier === 1
      ? createTileTexture('#333842', '#2d323b', maxAnisotropy, 5)
      : tier <= 3
      ? createWoodPlankTexture(tier === 2 ? '#6d4c35' : '#593924', '#3d2516', maxAnisotropy)
      : createTileTexture(tier === 5 ? '#f1ede4' : '#e2e8f0', tier === 5 ? '#ddd4c1' : '#cbd5e1', maxAnisotropy, 7);

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: tier >= 4 ? 0.24 : 0.72,
    metalness: tier >= 4 ? 0.16 : 0.05,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: tier === 1 ? 0x4b5563 : tier === 2 ? 0x3b495e : tier === 3 ? 0x2c3c54 : tier === 4 ? 0x242f44 : 0x3d3632,
    roughness: 0.72,
  });

  buildRoomShell(group, dims.w, dims.d, dims.h, floorMat, wallMat, dims.accent, 0x38bdf8);

  const colliders: BuildingCollider[] = [];
  const addFurnitureBox = (
    lx: number,
    ly: number,
    lz: number,
    bw: number,
    bh: number,
    bd: number,
    mat: THREE.Material,
    collide = true
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
    m.position.set(lx, ly, lz);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    if (collide) {
      colliders.push({
        minX: ox + lx - bw * 0.5 - 0.25,
        maxX: ox + lx + bw * 0.5 + 0.25,
        minZ: oz + lz - bd * 0.5 - 0.25,
        maxZ: oz + lz + bd * 0.5 + 0.25,
      });
    }
    return m;
  };

  const woodMat = new THREE.MeshStandardMaterial({ color: tier >= 4 ? 0x1f242d : 0x5c3d28, roughness: 0.55 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.85, roughness: 0.2 });
  const fabricMat = new THREE.MeshStandardMaterial({
    color: tier === 1 ? 0x475569 : tier >= 4 ? 0x7f1d1d : 0x1d4ed8,
    roughness: 0.88,
  });
  const duvetMat = new THREE.MeshStandardMaterial({
    color: tier >= 4 ? 0xf5f0e6 : 0xe2e8f0,
    roughness: 0.85,
  });
  const screenTex = createTradingScreenTexture();
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissive: 0x0f2922,
    emissiveMap: screenTex,
    emissiveIntensity: 0.85,
    roughness: 0.18,
  });

  // Woven area rug in room center
  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(dims.w * 0.42, 0.03, dims.d * 0.34),
    new THREE.MeshStandardMaterial({ color: tier >= 4 ? 0x7c2d12 : 0x1e3a5f, roughness: 0.95 })
  );
  rug.position.set(0, 0.015, 0.4);
  group.add(rug);

  // 1. SCULPTED BED + HEADBOARD + FOLDED DUVET + BEDSIDE LAMP (Back-Left)
  const bedX = -dims.w * 0.5 + 2.0;
  const bedZ = -dims.d * 0.5 + 1.85;
  const bedW = tier >= 4 ? 2.5 : tier === 1 ? 1.5 : 2.05;
  const bedH = tier === 1 ? 0.24 : 0.56;
  addFurnitureBox(bedX, bedH * 0.5, bedZ, bedW, bedH, 2.3, woodMat, true);
  // Mattress + folded duvet
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(bedW - 0.1, 0.22, 2.2), duvetMat);
  mattress.position.set(bedX, bedH + 0.08, bedZ);
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(bedW - 0.04, 0.24, 1.45), fabricMat);
  blanket.position.set(bedX, bedH + 0.09, bedZ + 0.35);
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(bedW + 0.12, 1.15, 0.16), tier >= 4 ? goldMat : woodMat);
  headboard.position.set(bedX, bedH + 0.35, bedZ - 1.18);
  const pillowL = new THREE.Mesh(new THREE.BoxGeometry(bedW * 0.38, 0.16, 0.42), duvetMat);
  pillowL.position.set(bedX - bedW * 0.22, bedH + 0.26, bedZ - 0.78);
  const pillowR = pillowL.clone();
  pillowR.position.x = bedX + bedW * 0.22;
  group.add(mattress, blanket, headboard, pillowL, pillowR);

  // Warm glowing bedside lamp
  const lampShade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.22, 0.28, 12),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfbbf24, emissiveIntensity: 1.4 })
  );
  lampShade.position.set(bedX + bedW * 0.5 + 0.35, 0.85, bedZ - 0.85);
  const lampStand = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.58, 0.45), woodMat);
  lampStand.position.set(bedX + bedW * 0.5 + 0.35, 0.29, bedZ - 0.85);
  group.add(lampStand, lampShade);

  // 2. TRADING / CASINO PC DESK + LIVE CHART MONITORS + ERGONOMIC CHAIR (Back-Center)
  const deskX = 0.5;
  const deskZ = -dims.d * 0.5 + 1.1;
  const deskW = tier >= 3 ? 2.7 : 1.9;
  addFurnitureBox(deskX, 0.42, deskZ, deskW, 0.84, 1.0, woodMat, true);

  const monCount = tier >= 4 ? 3 : tier >= 3 ? 2 : 1;
  for (let i = 0; i < monCount; i++) {
    const offset = (i - (monCount - 1) * 0.5) * 0.78;
    const mon = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.46, 0.06), screenMat);
    mon.position.set(deskX + offset, 1.18, deskZ - 0.15);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.12, 0.16, 8), woodMat);
    stand.position.set(deskX + offset, 0.9, deskZ - 0.15);
    group.add(mon, stand);
  }
  const keyboard = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.03, 0.2),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x38bdf8, emissiveIntensity: 0.4 })
  );
  keyboard.position.set(deskX, 0.86, deskZ + 0.2);
  group.add(keyboard);

  // 3. 3D TROPHY / CS2 SKIN / PSA 10 GLASS DISPLAY CABINET (Left Wall!)
  const cabX = -dims.w * 0.5 + 0.65;
  const cabZ = 1.1;
  addFurnitureBox(cabX, 0.45, cabZ, 0.75, 0.9, 1.9, woodMat, true);
  const glassCase = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 1.25, 1.8),
    new THREE.MeshPhysicalMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.24, roughness: 0.08, clearcoat: 1 })
  );
  glassCase.position.set(cabX, 1.52, cabZ);
  // Glowing Golden PSA 10 Slab + Trophy inside display case!
  const psaSlab = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.36, 0.26),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd4af37, emissiveIntensity: 0.9, metalness: 0.7 })
  );
  psaSlab.position.set(cabX, 1.32, cabZ - 0.42);
  const trophyCup = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.08, 0.34, 12), goldMat);
  trophyCup.position.set(cabX, 1.32, cabZ + 0.36);
  group.add(glassCase, psaSlab, trophyCup);

  // 4. WARDROBE / CLOSET (Right Wall)
  const wardX = dims.w * 0.5 - 0.85;
  const wardZ = -dims.d * 0.5 + 2.2;
  addFurnitureBox(wardX, 1.15, wardZ, 1.0, 2.3, 2.2, tier >= 4 ? goldMat : woodMat, true);

  // 5. FRIDGE / BAR COUNTER (Right Front)
  const fridgeX = dims.w * 0.5 - 0.85;
  const fridgeZ = 1.6;
  addFurnitureBox(
    fridgeX,
    0.95,
    fridgeZ,
    0.95,
    1.9,
    1.0,
    new THREE.MeshStandardMaterial({ color: tier >= 4 ? 0x1e293b : 0xdbeafe, metalness: 0.45, roughness: 0.28 }),
    true
  );

  // Potted indoor plants
  addPottedPlant(group, -dims.w * 0.5 + 0.8, dims.d * 0.5 - 1.0);
  addPottedPlant(group, dims.w * 0.5 - 0.8, dims.d * 0.5 - 1.0);

  if (tier >= 4) {
    for (const px of [-dims.w * 0.32, dims.w * 0.32]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, dims.h, 12), goldMat);
      col.position.set(px, dims.h * 0.5, -dims.d * 0.5 + 0.5);
      group.add(col);
    }
  }
  if (tier === 5) {
    const poolWater = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 3.4),
      new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x0891b2,
        emissiveIntensity: 0.75,
        roughness: 0.1,
        metalness: 0.3,
      })
    );
    poolWater.rotation.x = -Math.PI / 2;
    poolWater.position.set(-dims.w * 0.22, 0.035, 2.5);
    group.add(poolWater);
  }

  const exitZ = dims.d * 0.5 - 1.1;
  const spots: InteriorInteractSpot[] = [
    {
      id: 'home_bed',
      labelTh: 'เตียงนอน (นอนข้ามวัน + ฟื้นพลังงาน)',
      hintTh: 'นอนข้ามวัน',
      x: ox + bedX + 1.4,
      z: oz + bedZ + 1.0,
      radius: 1.8,
      ringMesh: addSpotRing(group, bedX + 1.4, bedZ + 1.0, 0x818cf8),
    },
    {
      id: 'home_pc',
      labelTh: 'โต๊ะคอมเทรดหุ้น 24 ตัว · คาสิโน 24 เกม · PSA ยกชุด',
      hintTh: 'เปิดคอมพิวเตอร์',
      x: ox + deskX,
      z: oz + deskZ + 1.25,
      radius: 1.8,
      ringMesh: addSpotRing(group, deskX, deskZ + 1.25, 0x10b981),
    },
    {
      id: 'home_wardrobe',
      labelTh: 'ตู้เสื้อผ้า (เปลี่ยนชุดลด Heat) & อัปเกรดบ้าน 5 ระดับ',
      hintTh: 'เปลี่ยนชุด / ซื้อบ้าน',
      x: ox + wardX - 1.3,
      z: oz + wardZ,
      radius: 1.8,
      ringMesh: addSpotRing(group, wardX - 1.3, wardZ, 0xf59e0b),
    },
    {
      id: 'home_fridge',
      labelTh: 'ตู้เย็น & กระเป๋าอาหาร (กินข้าว/ดื่มกาแฟ)',
      hintTh: 'เปิดกระเป๋าของกิน',
      x: ox + fridgeX - 1.25,
      z: oz + fridgeZ,
      radius: 1.7,
      ringMesh: addSpotRing(group, fridgeX - 1.25, fridgeZ, 0x38bdf8),
    },
    {
      id: 'exit_to_city',
      labelTh: 'ประตูหน้าบ้าน — ก้าวออกสู่เมือง 3D',
      hintTh: 'ออกสู่เมือง 3D',
      x: ox,
      z: oz + exitZ,
      radius: 1.9,
      ringMesh: addSpotRing(group, 0, exitZ, 0x38bdf8),
    },
  ];

  return {
    zoneId: 'home',
    originX: ox,
    originZ: oz,
    spawnX: ox,
    spawnZ: oz + exitZ - 1.5,
    spawnYaw: Math.PI,
    bounds: {
      minX: ox - dims.w * 0.5 + 0.65,
      maxX: ox + dims.w * 0.5 - 0.65,
      minZ: oz - dims.d * 0.5 + 0.65,
      maxZ: oz + dims.d * 0.5 - 0.65,
    },
    colliders,
    spots,
    group,
    npcRigs: [],
    turntables: [],
  };
}

/**
 * 2. WALKABLE DINER & CAFE INTERIOR (Pendant Lamps, Readable Thai Menu Board, Espresso Machine & Booths)
 */
export function buildDinerInterior(
  _shadowTex: THREE.CanvasTexture,
  maxAnisotropy: number
): BuiltInteriorZone {
  const { x: ox, z: oz } = INTERIOR_OFFSETS.diner;
  const group = new THREE.Group();
  group.position.set(ox, 0, oz);
  const w = 13;
  const d = 11;
  const h = 4.0;

  const floorMat = new THREE.MeshStandardMaterial({
    map: createTileTexture('#2b211b', '#3a2c24', maxAnisotropy, 6),
    roughness: 0.45,
  });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x3b2218, roughness: 0.78 });
  buildRoomShell(group, w, d, h, floorMat, wallMat, 0xf59e0b, 0xf59e0b);

  const colliders: BuildingCollider[] = [];
  const counterMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.2 });
  const counterTopMat = new THREE.MeshStandardMaterial({ color: 0xf5deb3, roughness: 0.35 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.18 });

  // Kitchen Counter + Espresso Machine
  const counter = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.05, 1.15), counterMat);
  counter.position.set(0, 0.525, -3.4);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.1, 1.28), counterTopMat);
  counterTop.position.set(0, 1.08, -3.4);
  const espresso = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.56, 0.55), chromeMat);
  espresso.position.set(-2.3, 1.4, -3.45);
  group.add(counter, counterTop, espresso);
  colliders.push({ minX: ox - 3.9, maxX: ox + 3.9, minZ: oz - 4.2, maxZ: oz - 2.6 });

  // Readable Thai Menu Board
  const menuTex = createDinerMenuTexture();
  const menuBoard = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 1.85, 0.14),
    new THREE.MeshStandardMaterial({ map: menuTex, emissive: 0x3b2506, emissiveMap: menuTex, emissiveIntensity: 0.55 })
  );
  menuBoard.position.set(0, 2.7, -5.25);
  group.add(menuBoard);

  // Hanging Warm Pendant Lamps above counter
  const lampGlowMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.8 });
  for (const lx of [-2.2, 0, 2.2]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 6), counterMat);
    cord.position.set(lx, 3.45, -3.3);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.28, 12), lampGlowMat);
    shade.position.set(lx, 2.85, -3.3);
    group.add(cord, shade);
  }

  // NPC Chef behind counter (sculpted chef uniform + hat!)
  const chefRig = buildCharacterRig({
    shirtHex: '#f8fafc',
    secondaryHex: '#0f172a',
    pantsHex: '#1e293b',
    hairHex: '#18181b',
    skinHex: '#e6b89c',
    styleTag: 'tee',
    npcRole: 'chef',
  });
  chefRig.root.position.set(0, 0, -4.45);
  group.add(chefRig.root);

  // 4 Sculpted Dining Booths + Tables
  const tableMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.45 });
  const chairMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.65 });
  const tableCoords: Array<[number, number]> = [
    [-3.6, 0.4],
    [3.6, 0.4],
    [-3.6, 2.8],
    [3.6, 2.8],
  ];
  tableCoords.forEach(([tx, tz]) => {
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 1.15), tableMat);
    top.position.set(tx, 0.78, tz);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.76, 10), chromeMat);
    leg.position.set(tx, 0.38, tz);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.44, 0.56), chairMat);
    seat.position.set(tx, 0.22, tz + 0.92);
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.14), chairMat);
    backrest.position.set(tx, 0.66, tz + 1.16);
    group.add(top, leg, seat, backrest);
    colliders.push({ minX: ox + tx - 0.9, maxX: ox + tx + 0.9, minZ: oz + tz - 0.7, maxZ: oz + tz + 0.7 });
  });

  // 3D Food Plate Anchor on table [3.6, 0.4]
  const dinerPlateGroup = new THREE.Group();
  dinerPlateGroup.position.set(3.6, 0.86, 0.4);
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.22, 0.05, 16),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 })
  );
  const foodMound = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.65 })
  );
  foodMound.scale.set(1.1, 0.55, 1.1);
  foodMound.position.y = 0.06;
  const drinkGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.05, 0.2, 10),
    new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.25 })
  );
  drinkGlass.position.set(0.32, 0.1, -0.1);
  dinerPlateGroup.add(plate, foodMound, drinkGlass);
  dinerPlateGroup.visible = false;
  group.add(dinerPlateGroup);

  const spots: InteriorInteractSpot[] = [
    {
      id: 'diner_counter',
      labelTh: 'เคาน์เตอร์สั่งอาหาร & คาเฟ่ (สั่งแล้วนั่งโต๊ะกิน 3D)',
      hintTh: 'สั่งอาหาร',
      x: ox,
      z: oz - 2.0,
      radius: 2.1,
      ringMesh: addSpotRing(group, 0, -2.0, 0xf59e0b),
    },
    {
      id: 'exit_to_city',
      labelTh: 'ประตูร้าน — ออกสู่ถนนเมือง 3D',
      hintTh: 'ออกนอกร้าน',
      x: ox,
      z: oz + 4.3,
      radius: 1.9,
      ringMesh: addSpotRing(group, 0, 4.3, 0x38bdf8),
    },
  ];

  return {
    zoneId: 'diner',
    originX: ox,
    originZ: oz,
    spawnX: ox,
    spawnZ: oz + 3.0,
    spawnYaw: Math.PI,
    bounds: { minX: ox - 5.8, maxX: ox + 5.8, minZ: oz - 4.8, maxZ: oz + 4.8 },
    colliders,
    spots,
    group,
    npcRigs: [{ rig: chefRig, anim: 'idle' }],
    turntables: [],
    dinerSeatPos: { x: ox + 3.6, z: oz + 1.32, yaw: Math.PI },
    dinerPlateGroup,
  };
}

/**
 * 3. WALKABLE 24H CONVENIENCE MART
 */
export function buildMartInterior(
  _shadowTex: THREE.CanvasTexture,
  maxAnisotropy: number
): BuiltInteriorZone {
  const { x: ox, z: oz } = INTERIOR_OFFSETS.mart;
  const group = new THREE.Group();
  group.position.set(ox, 0, oz);
  const w = 12;
  const d = 10;
  const h = 3.8;

  const floorMat = new THREE.MeshStandardMaterial({
    map: createTileTexture('#e2e8f0', '#cbd5e1', maxAnisotropy, 6),
    roughness: 0.4,
  });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  buildRoomShell(group, w, d, h, floorMat, wallMat, 0x22c55e, 0x22c55e);

  const colliders: BuildingCollider[] = [];
  const shelfMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 });
  const snackColors = [0xef4444, 0xf59e0b, 0x3b82f6, 0x10b981];

  for (const sx of [-3.4, 3.4]) {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.9, 4.4), shelfMat);
    rack.position.set(sx, 0.95, 0.2);
    group.add(rack);
    for (let k = 0; k < 4; k++) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1.12, 0.34, 0.72),
        new THREE.MeshStandardMaterial({ color: snackColors[k], roughness: 0.55 })
      );
      box.position.set(sx, 1.35, -1.3 + k * 0.95);
      group.add(box);
    }
    colliders.push({ minX: ox + sx - 0.75, maxX: ox + sx + 0.75, minZ: oz - 2.2, maxZ: oz + 2.6 });
  }

  const cooler = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 2.3, 0.7),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.55, roughness: 0.2 })
  );
  cooler.position.set(0, 1.15, -4.5);
  group.add(cooler);

  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.0, 0.9), shelfMat);
  counter.position.set(-1.6, 0.5, -2.6);
  group.add(counter);
  colliders.push({ minX: ox - 3.3, maxX: ox + 0.1, minZ: oz - 3.2, maxZ: oz - 2.0 });

  const clerkRig = buildCharacterRig({
    shirtHex: '#16a34a',
    secondaryHex: '#fde047',
    pantsHex: '#0f172a',
    hairHex: '#1c1917',
    skinHex: '#e6b89c',
    styleTag: 'tee',
    npcRole: 'mart',
  });
  clerkRig.root.position.set(-1.6, 0, -3.45);
  group.add(clerkRig.root);

  const spots: InteriorInteractSpot[] = [
    {
      id: 'mart_counter',
      labelTh: 'เคาน์เตอร์มินิมาร์ท 24 ชม. (ซื้อของกิน/กาแฟใส่กระเป๋า)',
      hintTh: 'ซื้อของใส่กระเป๋า',
      x: ox - 1.6,
      z: oz - 1.4,
      radius: 2.0,
      ringMesh: addSpotRing(group, -1.6, -1.4, 0x22c55e),
    },
    {
      id: 'exit_to_city',
      labelTh: 'ประตูร้านสะดวกซื้อ — ออกสู่เมือง 3D',
      hintTh: 'ออกนอกร้าน',
      x: ox,
      z: oz + 3.9,
      radius: 1.9,
      ringMesh: addSpotRing(group, 0, 3.9, 0x38bdf8),
    },
  ];

  return {
    zoneId: 'mart',
    originX: ox,
    originZ: oz,
    spawnX: ox,
    spawnZ: oz + 2.6,
    spawnYaw: Math.PI,
    bounds: { minX: ox - 5.3, maxX: ox + 5.3, minZ: oz - 4.3, maxZ: oz + 4.3 },
    colliders,
    spots,
    group,
    npcRigs: [{ rig: clerkRig, anim: 'idle' }],
    turntables: [],
  };
}

/**
 * 4. WALKABLE WALL ST. OFFICE FLOOR WITH LIVE CHART SCREENS
 */
export function buildOfficeInterior(
  _shadowTex: THREE.CanvasTexture,
  maxAnisotropy: number
): BuiltInteriorZone {
  const { x: ox, z: oz } = INTERIOR_OFFSETS.office;
  const group = new THREE.Group();
  group.position.set(ox, 0, oz);
  const w = 15;
  const d = 12;
  const h = 4.2;

  const floorMat = new THREE.MeshStandardMaterial({
    map: createTileTexture('#1e293b', '#172030', maxAnisotropy, 7),
    roughness: 0.82,
  });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
  buildRoomShell(group, w, d, h, floorMat, wallMat, 0x10b981, 0x10b981);

  const bannerTex = createBannerTexture('WALL ST. TRADING FLOOR', '24 GLOBAL & THAI SET STOCKS · 14 CRYPTOS', '#10b981');
  const banner = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.4, 0.12), new THREE.MeshBasicMaterial({ map: bannerTex }));
  banner.position.set(0, 3.0, -5.8);
  group.add(banner);

  const colliders: BuildingCollider[] = [];
  const npcRigs: Array<{ rig: ArticulatedCharacterRig; anim: 'idle' | 'work_type' }> = [];
  const deskMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45 });
  const goldDeskMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.7, roughness: 0.3 });
  const screenTex = createTradingScreenTexture();
  const monMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissive: 0x10b981,
    emissiveMap: screenTex,
    emissiveIntensity: 0.75,
  });

  const deskCoords: Array<{ x: number; z: number; isPlayer: boolean }> = [
    { x: -4.0, z: -2.4, isPlayer: false },
    { x: 4.0, z: -2.4, isPlayer: false },
    { x: -4.0, z: 1.4, isPlayer: false },
    { x: 0, z: -2.8, isPlayer: true },
  ];

  deskCoords.forEach((dc, idx) => {
    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.82, 1.1),
      dc.isPlayer ? goldDeskMat : deskMat
    );
    desk.position.set(dc.x, 0.41, dc.z);
    group.add(desk);

    const monL = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.46, 0.08), monMat);
    monL.position.set(dc.x - 0.45, 1.14, dc.z - 0.15);
    const monR = monL.clone();
    monR.position.x = dc.x + 0.45;
    group.add(monL, monR);

    colliders.push({
      minX: ox + dc.x - 1.35,
      maxX: ox + dc.x + 1.35,
      minZ: oz + dc.z - 0.7,
      maxZ: oz + dc.z + 0.7,
    });

    if (!dc.isPlayer) {
      const npc = buildCharacterRig({
        shirtHex: idx === 0 ? '#1e40af' : idx === 1 ? '#0f766e' : '#334155',
        secondaryHex: '#f8fafc',
        pantsHex: '#0f172a',
        hairHex: '#18181b',
        skinHex: '#e6b89c',
        styleTag: 'blazer',
        accessory: idx === 0 ? 'sunglasses' : 'none',
      });
      npc.root.position.set(dc.x, 0, dc.z + 0.85);
      npc.root.rotation.y = Math.PI;
      group.add(npc.root);
      npcRigs.push({ rig: npc, anim: 'work_type' });
    }
  });

  const spots: InteriorInteractSpot[] = [
    {
      id: 'office_desk',
      labelTh: 'โต๊ะทำงาน Wall St. (ตอกบัตรทำงานประจำ / เทรด)',
      hintTh: 'เริ่มทำงานประจำ',
      x: ox,
      z: oz - 1.45,
      radius: 2.0,
      ringMesh: addSpotRing(group, 0, -1.45, 0x10b981),
    },
    {
      id: 'exit_to_city',
      labelTh: 'ลิฟต์ลงชั้นล่าง — ออกสู่เมือง 3D',
      hintTh: 'ออกนอกตึก',
      x: ox,
      z: oz + 4.8,
      radius: 1.9,
      ringMesh: addSpotRing(group, 0, 4.8, 0x38bdf8),
    },
  ];

  return {
    zoneId: 'office',
    originX: ox,
    originZ: oz,
    spawnX: ox,
    spawnZ: oz + 3.4,
    spawnYaw: Math.PI,
    bounds: { minX: ox - 6.8, maxX: ox + 6.8, minZ: oz - 5.3, maxZ: oz + 5.3 },
    colliders,
    spots,
    group,
    npcRigs,
    turntables: [],
    officeSeatPos: { x: ox, z: oz - 1.75, yaw: Math.PI },
  };
}

/**
 * 5. WALKABLE 3D CAR SHOWROOM (8 Multi-Brand Sculpted EV / Pickup / Sedan / Bike / Supercar Models!)
 */
export function buildShowroomInterior(
  shadowTex: THREE.CanvasTexture,
  maxAnisotropy: number
): BuiltInteriorZone {
  const { x: ox, z: oz } = INTERIOR_OFFSETS.showroom;
  const group = new THREE.Group();
  group.position.set(ox, 0, oz);
  const w = 32;
  const d = 17;
  const h = 4.9;

  const floorMat = new THREE.MeshStandardMaterial({
    map: createTileTexture('#141a24', '#1b2433', maxAnisotropy, 9),
    roughness: 0.2,
    metalness: 0.38,
  });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 });
  buildRoomShell(group, w, d, h, floorMat, wallMat, 0xef4444, 0xef4444);

  const bannerTex = createBannerTexture('ROYAL MOTORS SHOWROOM', '12 MULTI-BRAND SUPERCAR · EV · HYPERCAR · LIMO', '#ef4444');
  const banner = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.7, 0.16), new THREE.MeshBasicMaterial({ map: bannerTex }));
  banner.position.set(0, 2.85, -8.3);
  group.add(banner);

  const colliders: BuildingCollider[] = [];
  const spots: InteriorInteractSpot[] = [];
  const turntables: THREE.Group[] = [];

  const pedMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.25 });
  const pedRimMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    emissive: 0xd4af37,
    emissiveIntensity: 0.9,
  });

  const positions: Array<[number, number]> = [
    [-11.5, -4.5],
    [-7.0, -4.5],
    [-2.3, -4.5],
    [2.3, -4.5],
    [7.0, -4.5],
    [11.5, -4.5],
    [-11.5, 3.0],
    [-7.0, 3.0],
    [-2.3, 3.0],
    [2.3, 3.0],
    [7.0, 3.0],
    [11.5, 3.0],
  ];

  SHOWROOM_VEHICLES.forEach((carDef, i) => {
    const [px, pz] = positions[i] ?? [0, 0];
    const turntable = new THREE.Group();
    turntable.position.set(px, 0, pz);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.4, 0.18, 24), pedMat);
    base.position.y = 0.09;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.32, 0.05, 8, 28), pedRimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.18;

    const carRig = buildCarMesh(carDef.colorHex, shadowTex, {
      bodyStyle: carDef.bodyStyle,
      isSupercar: carDef.bodyStyle === 'supercar',
      hasSpoiler: carDef.bodyStyle === 'coupe' || carDef.bodyStyle === 'supercar',
    });
    carRig.headlightBeams.visible = false;
    carRig.group.position.y = 0.18;
    carRig.group.scale.setScalar(0.84);

    turntable.add(base, rim, carRig.group);
    group.add(turntable);
    turntables.push(turntable);

    colliders.push({
      minX: ox + px - 2.05,
      maxX: ox + px + 2.05,
      minZ: oz + pz - 2.05,
      maxZ: oz + pz + 2.05,
    });

    spots.push({
      id: `showroom_car_${i}` as InteriorActionId,
      labelTh: `${carDef.nameTh} ($${carDef.price.toLocaleString('en-US')})`,
      hintTh: 'ดูสเปค / Test Drive / ซื้อรถ',
      x: ox + px,
      z: oz + pz + 2.65,
      radius: 1.85,
      ringMesh: addSpotRing(group, px, pz + 2.65, 0xef4444),
    });
  });

  spots.push({
    id: 'exit_to_city',
    labelTh: 'ประตูโชว์รูม — ออกสู่เมือง 3D',
    hintTh: 'ออกนอกโชว์รูม',
    x: ox,
    z: oz + 7.4,
    radius: 2.0,
    ringMesh: addSpotRing(group, 0, 7.4, 0x38bdf8),
  });

  return {
    zoneId: 'showroom',
    originX: ox,
    originZ: oz,
    spawnX: ox,
    spawnZ: oz + 6.1,
    spawnYaw: Math.PI,
    bounds: { minX: ox - 13.2, maxX: ox + 13.2, minZ: oz - 7.8, maxZ: oz + 7.8 },
    colliders,
    spots,
    group,
    npcRigs: [],
    turntables,
  };
}
