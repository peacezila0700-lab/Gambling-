import * as THREE from 'three';

export type CityLandmarkId =
  | 'home'
  | 'diner'
  | 'mart'
  | 'office'
  | 'showroom'
  | 'gas_garage'
  | 'casino'
  | 'underworld';

export interface CityLandmarkDef {
  id: CityLandmarkId;
  nameTh: string;
  signEn: string;
  subtitleTh: string;
  actionHintTh: string;
  walkableInterior: boolean;
  x: number;
  z: number;
  padX: number;
  padZ: number;
  colorHex: number;
  accentHex: string;
  height: number;
  width: number;
  depth: number;
}

export const CITY_LANDMARKS: readonly CityLandmarkDef[] = [
  {
    id: 'home',
    nameTh: 'คอนโดที่พัก (Home Suite)',
    signEn: 'SKY RESIDENCE',
    subtitleTh: 'เข้าห้องพัก 3D · นอน · เปลี่ยนชุด · อัปเกรดบ้าน',
    actionHintTh: 'เข้าบ้าน 3D',
    walkableInterior: true,
    x: -24,
    z: 24,
    padX: -18,
    padZ: 18,
    colorHex: 0x38bdf8,
    accentHex: '#38bdf8',
    height: 22,
    width: 11,
    depth: 11,
  },
  {
    id: 'diner',
    nameTh: 'ร้านอาหาร & คาเฟ่กลางเมือง',
    signEn: 'METRO DINER',
    subtitleTh: 'เดินเข้าร้านสั่งข้าว · นั่งโต๊ะกินอาหาร 3D',
    actionHintTh: 'เข้าร้านอาหาร',
    walkableInterior: true,
    x: 24,
    z: 24,
    padX: 18,
    padZ: 18,
    colorHex: 0xf59e0b,
    accentHex: '#f59e0b',
    height: 11,
    width: 12,
    depth: 11,
  },
  {
    id: 'office',
    nameTh: 'หอการเงิน Wall St. Tower',
    signEn: 'WALL ST. TOWER',
    subtitleTh: 'เดินเข้าออฟฟิศตอกบัตรทำงาน · เทรดหุ้น 24 ตัว & คริปโต',
    actionHintTh: 'เข้าออฟฟิศ 3D',
    walkableInterior: true,
    x: 24,
    z: -24,
    padX: 18,
    padZ: -18,
    colorHex: 0x10b981,
    accentHex: '#10b981',
    height: 30,
    width: 11,
    depth: 11,
  },
  {
    id: 'casino',
    nameTh: 'รอยัลคาสิโน (Royal Casino)',
    signEn: 'ROYAL CASINO',
    subtitleTh: 'คาสิโนสด CSPRNG 24 เกม · ป๊อกเด้ง · ไฮโล · แทงบอล',
    actionHintTh: 'เข้าคาสิโน 24 เกม',
    walkableInterior: false,
    x: -24,
    z: -24,
    padX: -18,
    padZ: -18,
    colorHex: 0xd4af37,
    accentHex: '#eab308',
    height: 20,
    width: 13,
    depth: 11,
  },
  {
    id: 'showroom',
    nameTh: 'โชว์รูมรถสปอร์ต 3D',
    signEn: 'ROYAL MOTORS',
    subtitleTh: 'เดินชมรถ 6 รุ่นบนแท่นหมุน · ทดลองขับ Test Drive',
    actionHintTh: 'เข้าโชว์รูม 3D',
    walkableInterior: true,
    x: 49,
    z: -22,
    padX: 40,
    padZ: -16,
    colorHex: 0xef4444,
    accentHex: '#ef4444',
    height: 12,
    width: 13,
    depth: 12,
  },
  {
    id: 'mart',
    nameTh: 'ร้านสะดวกซื้อ 24 ชม.',
    signEn: '24H MART',
    subtitleTh: 'เดินซื้อข้าวกล่อง กาแฟ ชูกำลังเก็บใส่กระเป๋า',
    actionHintTh: 'เข้ามินิมาร์ท',
    walkableInterior: true,
    x: -49,
    z: 22,
    padX: -40,
    padZ: 18,
    colorHex: 0x22c55e,
    accentHex: '#22c55e',
    height: 9,
    width: 12,
    depth: 10,
  },
  {
    id: 'gas_garage',
    nameTh: 'ปั๊มน้ำมัน & อู่แต่งรถ (Pay & Spray)',
    signEn: 'PAY & SPRAY',
    subtitleTh: 'เติมน้ำมัน · ซ่อมรถ · พ่นสีล้างดาว · ติดไนตรัส',
    actionHintTh: 'เข้าอู่/ปั๊มน้ำมัน',
    walkableInterior: false,
    x: 49,
    z: 22,
    padX: 40,
    padZ: 18,
    colorHex: 0x06b6d4,
    accentHex: '#06b6d4',
    height: 8.5,
    width: 12,
    depth: 11,
  },
  {
    id: 'underworld',
    nameTh: 'ตรอกมืด · มหาลัย · คลับ VIP',
    signEn: 'NEON DISTRICT',
    subtitleTh: 'เรียนต่อ · เดทความรัก · จำนำ · โลกมืด',
    actionHintTh: 'เข้าย่านเมือง/โลกมืด',
    walkableInterior: false,
    x: -49,
    z: -22,
    padX: -40,
    padZ: -18,
    colorHex: 0xe879f9,
    accentHex: '#e879f9',
    height: 14,
    width: 12,
    depth: 11,
  },
];

export interface BuildingCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type VehicleBodyStyle =
  | 'compact'
  | 'bike'
  | 'coupe'
  | 'sedan'
  | 'ev_sedan'
  | 'suv'
  | 'ev_suv'
  | 'pickup'
  | 'supercar';

export interface BuiltCarRig {
  group: THREE.Group;
  bodyTiltGroup: THREE.Group;
  bodyMat: THREE.MeshPhysicalMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  headlightBeams: THREE.Group;
  frontWheelPivots: THREE.Group[];
  allWheels: THREE.Object3D[];
  spoilerGroup: THREE.Group;
  smokeGroup: THREE.Group;
  redBeacon?: THREE.MeshStandardMaterial;
  blueBeacon?: THREE.MeshStandardMaterial;
}

/** Procedural crisp asphalt & lane texture */
export function createAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1f242c';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1600; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const v = 24 + ((i * 29) % 24);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.fillStyle = '#e5b83b';
  ctx.fillRect(123, 0, 3, 256);
  ctx.fillRect(130, 0, 3, 256);

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(10, 0, 4, 256);
  ctx.fillRect(242, 0, 4, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Procedural glowing building window facade texture */
export function createWindowFacadeTexture(accentHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#2b3b52');
  bg.addColorStop(1, '#1a2436');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 512);

  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 6; col++) {
      const lit = (row * 17 + col * 31) % 7 !== 0;
      ctx.fillStyle = lit ? ((row + col) % 5 === 0 ? accentHex : '#f5e6bb') : '#0b1018';
      ctx.globalAlpha = lit ? 0.84 : 0.92;
      ctx.fillRect(14 + col * 39, 14 + row * 30, 26, 17);
    }
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Crisp Readable Neon Rooftop Billboard Texture */
function createNeonSignTexture(title: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#090e17';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 48px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft radial contact shadow disc texture */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/** Procedural vertical sky gradient dome texture */
function createSkyDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#0c234a');
  grad.addColorStop(0.38, '#2563a8');
  grad.addColorStop(0.62, '#6cb4ee');
  grad.addColorStop(0.78, '#f6b88e');
  grad.addColorStop(1, '#1e3a5f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Sculpted ExtrudeGeometry beveled car hull (side profile extruded along X, rotated so +Z is forward!) */
function createSculptedCarBodyGeometry(style: VehicleBodyStyle, width: number, length: number): THREE.ExtrudeGeometry {
  const hl = length * 0.5;
  const shape = new THREE.Shape();

  if (style === 'supercar') {
    // Low-slung wedge Ferrari/Lamborghini silhouette
    shape.moveTo(-hl, 0.24);
    shape.lineTo(hl, 0.2);
    shape.lineTo(hl + 0.08, 0.42);
    shape.quadraticCurveTo(hl * 0.72, 0.62, hl * 0.35, 0.68);
    shape.lineTo(hl * 0.02, 1.04);
    shape.lineTo(-hl * 0.48, 1.02);
    shape.lineTo(-hl * 0.88, 0.78);
    shape.lineTo(-hl, 0.66);
    shape.closePath();
  } else if (style === 'ev_sedan') {
    // Sleek aero Tesla Model S / Xiaomi SU7 fastback profile
    shape.moveTo(-hl, 0.25);
    shape.lineTo(hl, 0.23);
    shape.lineTo(hl + 0.07, 0.54);
    shape.quadraticCurveTo(hl * 0.68, 0.72, hl * 0.3, 0.76);
    shape.quadraticCurveTo(0, 1.24, -hl * 0.35, 1.22);
    shape.lineTo(-hl * 0.88, 0.84);
    shape.lineTo(-hl, 0.72);
    shape.closePath();
  } else if (style === 'pickup') {
    // Muscular 4x4 Raptor pickup truck with stepped open rear cargo bed
    shape.moveTo(-hl, 0.34);
    shape.lineTo(hl, 0.34);
    shape.lineTo(hl + 0.05, 0.88);
    shape.lineTo(hl * 0.46, 0.94);
    shape.lineTo(hl * 0.24, 1.56);
    shape.lineTo(-hl * 0.22, 1.56);
    shape.lineTo(-hl * 0.28, 0.94);
    shape.lineTo(-hl, 0.94);
    shape.closePath();
  } else if (style === 'ev_suv') {
    // Futuristic sloping EV SUV (Rivian / Macan EV / Cyber SUV)
    shape.moveTo(-hl, 0.3);
    shape.lineTo(hl, 0.3);
    shape.lineTo(hl + 0.06, 0.78);
    shape.quadraticCurveTo(hl * 0.6, 0.88, hl * 0.35, 0.92);
    shape.lineTo(hl * 0.14, 1.5);
    shape.lineTo(-hl * 0.65, 1.48);
    shape.lineTo(-hl, 0.92);
    shape.closePath();
  } else if (style === 'suv') {
    // Tall muscular G-Wagon SUV silhouette
    shape.moveTo(-hl, 0.32);
    shape.lineTo(hl, 0.32);
    shape.lineTo(hl + 0.04, 0.78);
    shape.lineTo(hl * 0.52, 0.86);
    shape.lineTo(hl * 0.25, 1.56);
    shape.lineTo(-hl * 0.82, 1.56);
    shape.lineTo(-hl, 0.84);
    shape.closePath();
  } else if (style === 'compact') {
    // Nimble BYD Dolphin / Urban EV hatchback silhouette
    shape.moveTo(-hl, 0.25);
    shape.lineTo(hl, 0.25);
    shape.lineTo(hl + 0.05, 0.6);
    shape.lineTo(hl * 0.48, 0.74);
    shape.lineTo(hl * 0.16, 1.24);
    shape.lineTo(-hl * 0.66, 1.24);
    shape.lineTo(-hl, 0.72);
    shape.closePath();
  } else {
    // Sleek Coupe / BMW Executive Sedan silhouette
    shape.moveTo(-hl, 0.26);
    shape.lineTo(hl, 0.24);
    shape.lineTo(hl + 0.06, 0.58);
    shape.quadraticCurveTo(hl * 0.65, 0.74, hl * 0.32, 0.76);
    shape.lineTo(hl * 0.05, 1.22);
    shape.lineTo(-hl * 0.45, 1.2);
    shape.lineTo(-hl * 0.78, 0.82);
    shape.lineTo(-hl, 0.72);
    shape.closePath();
  }

  const extrudeDepth = Math.max(1.2, width - 0.18);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.08,
    bevelThickness: 0.09,
  });

  // Center along extrusion depth (Z before rotation), then rotate Y +90° so shape X (+hl nose) maps to +Z!
  geo.translate(0, 0, -extrudeDepth * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * High-Craft Sculpted 3D Vehicle Mesh with Beveled ExtrudeGeometry Hull, Metallic Clearcoat Paint,
 * Headlight Ground Cones, Chrome Grille, Dual Exhausts, Steering Wheels, and Body-Tilt Group.
 */
export function buildCarMesh(
  bodyColorHex: string,
  shadowTex: THREE.CanvasTexture,
  options?: {
    isPolice?: boolean;
    isSupercar?: boolean;
    bodyStyle?: VehicleBodyStyle;
    hasSpoiler?: boolean;
  }
): BuiltCarRig {
  const group = new THREE.Group();
  const bodyTiltGroup = new THREE.Group();
  group.add(bodyTiltGroup);

  const style: VehicleBodyStyle =
    options?.bodyStyle ?? (options?.isSupercar ? 'supercar' : 'sedan');

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(bodyColorHex),
    metalness: 0.22,
    roughness: 0.26,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
  });
  const cabinGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0a1322,
    metalness: 0.25,
    roughness: 0.08,
    transparent: true,
    opacity: 0.86,
    clearcoat: 1.0,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x161b22,
    metalness: 0.3,
    roughness: 0.72,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.92,
    roughness: 0.14,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x101318,
    metalness: 0.08,
    roughness: 0.92,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    metalness: 0.88,
    roughness: 0.18,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffefc2,
    emissiveIntensity: 1.6,
    roughness: 0.18,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff2a44,
    emissive: 0xe11d48,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  const frontWheelPivots: THREE.Group[] = [];
  const allWheels: THREE.Object3D[] = [];
  const spoilerGroup = new THREE.Group();
  const smokeGroup = new THREE.Group();
  const headlightBeams = new THREE.Group();
  smokeGroup.visible = false;

  // Volumetric headlight light-cones (additive soft glow)
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  // Damage hood smoke puffs
  const smokeMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    transparent: true,
    opacity: 0.58,
    roughness: 1,
  });
  for (let i = 0; i < 3; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.24 + i * 0.08, 8, 8), smokeMat);
    puff.position.set((i - 1) * 0.18, 1.15 + i * 0.34, style === 'bike' ? 0.5 : 1.55);
    smokeGroup.add(puff);
  }
  bodyTiltGroup.add(smokeGroup);

  if (style === 'bike') {
    // Sculpted Superbike 1000RR
    const fairing = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.15, 8, 12), bodyMat);
    fairing.rotation.x = Math.PI / 2;
    fairing.position.set(0, 0.74, 0.08);
    fairing.castShadow = true;
    bodyTiltGroup.add(fairing);

    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), cabinGlassMat);
    visor.scale.set(0.95, 0.85, 1.35);
    visor.position.set(0, 0.96, 0.55);
    visor.rotation.x = 0.5;
    bodyTiltGroup.add(visor);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.78), trimMat);
    seat.position.set(0, 0.95, -0.35);
    bodyTiltGroup.add(seat);

    const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.88, 8), chromeMat);
    handleBar.rotation.z = Math.PI / 2;
    handleBar.position.set(0, 1.08, 0.55);
    bodyTiltGroup.add(handleBar);

    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.7, 10), chromeMat);
    exhaust.rotation.x = Math.PI / 2 - 0.18;
    exhaust.position.set(0.26, 0.52, -0.58);
    bodyTiltGroup.add(exhaust);

    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.1), headlightMat);
    hl.position.set(0, 0.88, 0.96);
    bodyTiltGroup.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.08), taillightMat);
    tl.position.set(0, 0.88, -0.92);
    bodyTiltGroup.add(tl);

    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.1, 6.5, 12, 1, true), beamMat);
    beam.rotation.x = -Math.PI / 2 - 0.06;
    beam.position.set(0, 0.65, 4.2);
    headlightBeams.add(beam);
    bodyTiltGroup.add(headlightBeams);

    const bikeWheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.2, 18);
    bikeWheelGeo.rotateZ(Math.PI / 2);
    const bikeRimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.22, 14);
    bikeRimGeo.rotateZ(Math.PI / 2);

    const fPivot = new THREE.Group();
    fPivot.position.set(0, 0.36, 0.92);
    const fSpin = new THREE.Group();
    fSpin.add(new THREE.Mesh(bikeWheelGeo, tireMat), new THREE.Mesh(bikeRimGeo, rimMat));
    fPivot.add(fSpin);
    group.add(fPivot);
    frontWheelPivots.push(fPivot);
    allWheels.push(fSpin);

    const rSpin = new THREE.Group();
    rSpin.position.set(0, 0.36, -0.88);
    rSpin.add(new THREE.Mesh(bikeWheelGeo, tireMat), new THREE.Mesh(bikeRimGeo, rimMat));
    group.add(rSpin);
    allWheels.push(rSpin);

    const shadowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 3.0),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.52, depthWrite: false })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.03;
    group.add(shadowDisc);
    bodyTiltGroup.add(spoilerGroup);

    return {
      group,
      bodyTiltGroup,
      bodyMat,
      headlightMat,
      taillightMat,
      headlightBeams,
      frontWheelPivots,
      allWheels,
      spoilerGroup,
      smokeGroup,
    };
  }

  // 4-Wheeled Sculpted Vehicle dimensions
  const isSuper = style === 'supercar';
  const isSuv = style === 'suv' || style === 'ev_suv';
  const isPickup = style === 'pickup';
  const isEv = style === 'ev_sedan' || style === 'ev_suv' || style === 'compact';
  const isCompact = style === 'compact';

  const bodyW = isSuv || isPickup ? 2.18 : isSuper ? 2.16 : isCompact ? 1.88 : 2.04;
  const bodyL = isCompact ? 3.85 : isPickup ? 4.85 : isSuv ? 4.65 : isSuper ? 4.55 : 4.48;
  const wheelR = isSuv || isPickup ? 0.45 : 0.38;
  const wheelZ = bodyL * 0.31;
  const wheelX = bodyW * 0.49;

  // 1. Sculpted Beveled Main Body Hull (ExtrudeGeometry!)
  const hullGeo = createSculptedCarBodyGeometry(style, bodyW, bodyL);
  const hullMesh = new THREE.Mesh(hullGeo, bodyMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  bodyTiltGroup.add(hullMesh);

  // 2. Sculpted Tinted Glass Greenhouse Overlay (panoramic EV roof, pickup cab, or sports cabin)
  const glassW = bodyW * 0.96;
  const glassH = isSuper ? 0.34 : isSuv || isPickup ? 0.48 : 0.38;
  const glassL = isPickup ? 1.32 : isSuv ? 2.45 : isCompact ? 1.88 : isSuper ? 1.68 : 1.98;
  const glassY = isSuper ? 0.85 : isSuv || isPickup ? 1.24 : 0.98;
  const glassZ = isPickup ? 0.12 : isSuv ? -0.28 : isSuper ? -0.18 : -0.2;

  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.03, glassH, glassL * 0.72), cabinGlassMat);
  sideGlass.position.set(0, glassY, glassZ);
  bodyTiltGroup.add(sideGlass);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(glassW * 0.9, 0.04, 0.78), cabinGlassMat);
  windshield.position.set(0, glassY + 0.02, glassZ + glassL * 0.46);
  windshield.rotation.x = isSuper ? 0.56 : isSuv || isPickup ? 0.92 : 0.68;
  bodyTiltGroup.add(windshield);

  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(glassW * 0.86, 0.04, 0.72), cabinGlassMat);
  rearGlass.position.set(0, glassY + 0.02, glassZ - glassL * 0.46);
  rearGlass.rotation.x = isSuper ? -0.45 : isPickup ? -1.35 : -0.65;
  bodyTiltGroup.add(rearGlass);

  // Panoramic Glass Roof on EVs + Roof Rails on SUV + Rollbar & Cargo Bed on Pickup + Engine Louvers on Supercar
  if (isEv) {
    const panoRoof = new THREE.Mesh(new THREE.BoxGeometry(glassW * 0.84, 0.04, glassL * 0.76), cabinGlassMat);
    panoRoof.position.set(0, glassY + glassH * 0.56, glassZ);
    bodyTiltGroup.add(panoRoof);
  }
  if (isPickup) {
    // Dark recessed cargo bed liner + raised side bed rails + rollbar + spare offroad tire
    const bedLiner = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.84, 0.06, bodyL * 0.36), trimMat);
    bedLiner.position.set(0, 1.03, -bodyL * 0.29);
    const bedRailL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, bodyL * 0.37), bodyMat);
    bedRailL.position.set(-bodyW * 0.44, 1.09, -bodyL * 0.29);
    const bedRailR = bedRailL.clone();
    bedRailR.position.x = bodyW * 0.44;
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.96, 0.14, 0.11), bodyMat);
    tailgate.position.set(0, 1.09, -bodyL * 0.47);
    const rollBarL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.58, 8), trimMat);
    rollBarL.position.set(-bodyW * 0.38, 1.28, -bodyL * 0.14);
    const rollBarR = rollBarL.clone();
    rollBarR.position.x = bodyW * 0.38;
    const rollTop = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, bodyW * 0.78, 8), trimMat);
    rollTop.rotation.z = Math.PI / 2;
    rollTop.position.set(0, 1.56, -bodyL * 0.14);
    const bedTire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 14), tireMat);
    bedTire.rotation.z = Math.PI / 2;
    bedTire.rotation.y = 0.35;
    bedTire.position.set(0.24, 1.16, -bodyL * 0.32);
    bodyTiltGroup.add(bedLiner, bedRailL, bedRailR, tailgate, rollBarL, rollBarR, rollTop, bedTire);
  }
  if (style === 'suv') {
    for (const rx of [-bodyW * 0.34, bodyW * 0.34]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 2.2), chromeMat);
      rail.position.set(rx, 1.64, -0.35);
      bodyTiltGroup.add(rail);
    }
    const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.22, 16), tireMat);
    spareTire.rotation.x = Math.PI / 2;
    spareTire.position.set(0, 0.96, -bodyL * 0.5 - 0.14);
    const spareCover = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 16), bodyMat);
    spareCover.rotation.x = Math.PI / 2;
    spareCover.position.copy(spareTire.position);
    bodyTiltGroup.add(spareTire, spareCover);
  }
  if (isSuper) {
    // Side Air Scoops + V12 Rear Glass Engine Bay
    for (const sx of [-1, 1]) {
      const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.85), trimMat);
      scoop.position.set(sx * (bodyW * 0.52), 0.54, -0.25);
      bodyTiltGroup.add(scoop);
    }
    const engineBayGlass = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.95), cabinGlassMat);
    engineBayGlass.position.set(0, 0.92, -bodyL * 0.28);
    engineBayGlass.rotation.x = -0.22;
    const v12Block = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.18, 0.65),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.72, roughness: 0.24 })
    );
    v12Block.position.set(0, 0.8, -bodyL * 0.28);
    bodyTiltGroup.add(engineBayGlass, v12Block);
  }
  if (style === 'coupe') {
    const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.55), trimMat);
    hoodVent.position.set(0, 0.76, bodyL * 0.24);
    const sideSkirtL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, bodyL * 0.55), trimMat);
    sideSkirtL.position.set(-bodyW * 0.52, 0.26, 0);
    const sideSkirtR = sideSkirtL.clone();
    sideSkirtR.position.x = bodyW * 0.52;
    bodyTiltGroup.add(hoodVent, sideSkirtL, sideSkirtR);
  }

  // 3. Side Mirrors
  for (const sx of [-1, 1]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.15), bodyMat);
    mirror.position.set(sx * (bodyW * 0.53), glassY - 0.14, glassZ + glassL * 0.36);
    bodyTiltGroup.add(mirror);
  }

  // 4. Front Grille / EV Aero Nose, Splitter, Rear Diffuser & Exhausts (ZERO exhausts on Pure EVs!)
  const frontSplitter = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.02, 0.14, 0.24), trimMat);
  frontSplitter.position.set(0, isPickup ? 0.36 : 0.26, bodyL * 0.5 + 0.02);
  bodyTiltGroup.add(frontSplitter);

  if (style === 'sedan') {
    // BMW M-style Twin Kidney Grille
    for (const gx of [-0.24, 0.24]) {
      const kidney = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.09), trimMat);
      kidney.position.set(gx, 0.48, bodyL * 0.5 + 0.06);
      const rimK = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.25, 0.06), chromeMat);
      rimK.position.set(gx, 0.48, bodyL * 0.5 + 0.05);
      bodyTiltGroup.add(rimK, kidney);
    }
  } else if (style === 'ev_sedan' || style === 'ev_suv') {
    // Smooth EV Clean Nose + Cyan-Accent Aero Strip
    const evTrim = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW * 0.65, 0.06, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9 })
    );
    evTrim.position.set(0, 0.42, bodyL * 0.5 + 0.06);
    bodyTiltGroup.add(evTrim);
  } else {
    const grille = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.56, isPickup ? 0.3 : 0.18, 0.08), trimMat);
    grille.position.set(0, isPickup ? 0.62 : 0.44, bodyL * 0.5 + 0.06);
    bodyTiltGroup.add(grille);
  }

  const rearDiffuser = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.94, 0.18, 0.22), trimMat);
  rearDiffuser.position.set(0, 0.3, -bodyL * 0.5 - 0.02);
  bodyTiltGroup.add(rearDiffuser);

  if (!isEv) {
    const exhaustOffsets =
      isSuper || style === 'sedan'
        ? [-bodyW * 0.34, -bodyW * 0.24, bodyW * 0.24, bodyW * 0.34]
        : [-bodyW * 0.28, bodyW * 0.28];
    for (const ex of exhaustOffsets) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.22, 10), chromeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(ex, 0.28, -bodyL * 0.5 - 0.09);
      bodyTiltGroup.add(pipe);
    }
  }

  // 5. Sleek LED Headlights (EV Full-Width Cyber Lightbar vs Dual Sport Headlights) + Ground Cones + Taillight Bar
  const hlY = isSuper ? 0.52 : isSuv || isPickup ? 0.7 : 0.58;
  if (style === 'ev_sedan' || style === 'ev_suv') {
    const evFrontBar = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.88, 0.08, 0.1), headlightMat);
    evFrontBar.position.set(0, hlY + 0.06, bodyL * 0.5 + 0.06);
    bodyTiltGroup.add(evFrontBar);
  }
  const hlGeo = new THREE.BoxGeometry(0.44, 0.12, 0.1);
  for (const sx of [-bodyW * 0.34, bodyW * 0.34]) {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(sx, hlY, bodyL * 0.5 + 0.05);
    bodyTiltGroup.add(hl);

    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.15, 7.2, 12, 1, true), beamMat);
    beam.rotation.x = -Math.PI / 2 - 0.05;
    beam.position.set(sx, hlY - 0.12, bodyL * 0.5 + 3.6);
    headlightBeams.add(beam);
  }
  bodyTiltGroup.add(headlightBeams);

  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.9, 0.11, 0.08), taillightMat);
  tailBar.position.set(0, hlY + 0.08, -bodyL * 0.5 - 0.05);
  bodyTiltGroup.add(tailBar);

  // 6. Toggleable Carbon GT Rear Wing Spoiler
  const wingY = isSuper ? 1.02 : isSuv ? 1.62 : 1.08;
  const wing = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.96, 0.06, 0.34), trimMat);
  wing.position.set(0, wingY + 0.18, -bodyL * 0.44);
  const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.16), trimMat);
  strutL.position.set(-bodyW * 0.3, wingY + 0.05, -bodyL * 0.44);
  const strutR = strutL.clone();
  strutR.position.x = bodyW * 0.3;
  spoilerGroup.add(wing, strutL, strutR);
  spoilerGroup.visible = Boolean(options?.hasSpoiler || isSuper || style === 'coupe');
  bodyTiltGroup.add(spoilerGroup);

  // 7. 4 Multi-Spoke / EV Aero Disc Articulated Wheels (Front pair steers around Y, all 4 spin around X)
  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, isPickup ? 0.34 : 0.28, 20);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.64, wheelR * 0.64, isPickup ? 0.355 : 0.295, 14);
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(isPickup ? 0.37 : 0.31, 0.05, wheelR * 1.15);

  const wheelDefs: Array<{ x: number; z: number; isFront: boolean }> = [
    { x: -wheelX, z: wheelZ, isFront: true },
    { x: wheelX, z: wheelZ, isFront: true },
    { x: -wheelX, z: -wheelZ, isFront: false },
    { x: wheelX, z: -wheelZ, isFront: false },
  ];

  for (const wd of wheelDefs) {
    const spinGroup = new THREE.Group();
    const s1 = new THREE.Mesh(spokeGeo, trimMat);
    const s2 = new THREE.Mesh(spokeGeo, trimMat);
    s2.rotation.x = Math.PI / 3;
    const s3 = new THREE.Mesh(spokeGeo, trimMat);
    s3.rotation.x = (Math.PI * 2) / 3;
    spinGroup.add(new THREE.Mesh(wheelGeo, tireMat), new THREE.Mesh(rimGeo, rimMat), s1, s2, s3);

    if (wd.isFront) {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wd.x, wheelR, wd.z);
      steerPivot.add(spinGroup);
      group.add(steerPivot);
      frontWheelPivots.push(steerPivot);
    } else {
      spinGroup.position.set(wd.x, wheelR, wd.z);
      group.add(spinGroup);
    }
    allWheels.push(spinGroup);
  }

  // 8. Grounded soft radial contact shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(bodyW + 1.2, bodyL + 1.1),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.56, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.03;
  group.add(shadowDisc);

  // 9. Police Lightbar
  let redBeacon: THREE.MeshStandardMaterial | undefined;
  let blueBeacon: THREE.MeshStandardMaterial | undefined;
  if (options?.isPolice) {
    const roofY = isSuv ? 1.62 : 1.28;
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.08, 0.24), trimMat);
    barBase.position.set(0, roofY, -0.18);
    bodyTiltGroup.add(barBase);

    redBeacon = new THREE.MeshStandardMaterial({ color: 0xff2244, emissive: 0xff1133, emissiveIntensity: 2.3 });
    blueBeacon = new THREE.MeshStandardMaterial({ color: 0x2288ff, emissive: 0x1166ff, emissiveIntensity: 2.3 });

    const redMesh = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.22), redBeacon);
    redMesh.position.set(-0.31, roofY + 0.1, -0.18);
    bodyTiltGroup.add(redMesh);

    const blueMesh = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.22), blueBeacon);
    blueMesh.position.set(0.31, roofY + 0.1, -0.18);
    bodyTiltGroup.add(blueMesh);
  }

  return {
    group,
    bodyTiltGroup,
    bodyMat,
    headlightMat,
    taillightMat,
    headlightBeams,
    frontWheelPivots,
    allWheels,
    spoilerGroup,
    smokeGroup,
    redBeacon,
    blueBeacon,
  };
}

/**
 * Composite Multi-Part Landmark Building with Readable Glowing Neon Rooftop Billboard
 */
export function buildLandmarkBuilding(
  def: CityLandmarkDef,
  maxAnisotropy: number
): { group: THREE.Group; collider: BuildingCollider; ringMesh: THREE.Mesh } {
  const group = new THREE.Group();

  const facadeTex = createWindowFacadeTexture(def.accentHex, maxAnisotropy);
  const towerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: facadeTex,
    roughness: 0.38,
    metalness: 0.38,
  });
  const podiumMat = new THREE.MeshStandardMaterial({
    color: 0x1c2534,
    roughness: 0.72,
    metalness: 0.15,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: def.colorHex,
    emissive: def.colorHex,
    emissiveIntensity: 1.35,
    roughness: 0.25,
    metalness: 0.6,
  });

  // 1. Stone / concrete base podium
  const podium = new THREE.Mesh(new THREE.BoxGeometry(def.width + 1.5, 2.5, def.depth + 1.5), podiumMat);
  podium.position.set(def.x, 1.25, def.z);
  podium.receiveShadow = true;
  podium.castShadow = true;
  group.add(podium);

  // 2. Main architectural shaft
  const tower = new THREE.Mesh(new THREE.BoxGeometry(def.width, def.height, def.depth), towerMat);
  tower.position.set(def.x, 2.5 + def.height * 0.5, def.z);
  tower.castShadow = true;
  tower.receiveShadow = true;
  group.add(tower);

  // 3. Glowing roofline neon trim & penthouse cap
  const crown = new THREE.Mesh(new THREE.BoxGeometry(def.width + 0.55, 0.62, def.depth + 0.55), accentMat);
  crown.position.set(def.x, 2.5 + def.height + 0.31, def.z);
  group.add(crown);

  const penthouseCap = new THREE.Mesh(new THREE.BoxGeometry(def.width * 0.56, 2.0, def.depth * 0.56), podiumMat);
  penthouseCap.position.set(def.x, 2.5 + def.height + 1.4, def.z);
  group.add(penthouseCap);

  // 4. Readable Neon Rooftop Sign facing entrance pad!
  const dx = def.padX - def.x;
  const dz = def.padZ - def.z;
  const len = Math.hypot(dx, dz) || 1;
  const nx = dx / len;
  const nz = dz / len;

  const signTex = createNeonSignTexture(def.signEn, def.accentHex);
  const signMat = new THREE.MeshBasicMaterial({ map: signTex });
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(Math.min(10.5, def.width * 0.92), 2.3, 0.35), signMat);
  signBoard.position.set(def.x + nx * (def.width * 0.38), 2.5 + def.height + 2.1, def.z + nz * (def.depth * 0.38));
  signBoard.lookAt(def.padX * 2 - def.x, 2.5 + def.height + 2.1, def.padZ * 2 - def.z);
  group.add(signBoard);

  // Lower entrance canopy awning + glowing marquee
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.34, 3.0), accentMat);
  canopy.position.set(def.x + nx * (def.width * 0.5 + 0.9), 2.8, def.z + nz * (def.depth * 0.5 + 0.9));
  group.add(canopy);

  // 5. Glowing Entrance / Drive-In Zone Ring
  const ringGeo = new THREE.RingGeometry(2.1, 2.85, 28);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: def.colorHex,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.position.set(def.padX, 0.05, def.padZ);
  group.add(ringMesh);

  const collider: BuildingCollider = {
    minX: def.x - def.width * 0.5 - 1.0,
    maxX: def.x + def.width * 0.5 + 1.0,
    minZ: def.z - def.depth * 0.5 - 1.0,
    maxZ: def.z + def.depth * 0.5 + 1.0,
  };

  return { group, collider, ringMesh };
}

/** Realistic curved multi-frond Tropical Palm Tree (Zero ugly cones!) */
function buildPalmTree(heightScale: number, seed: number): THREE.Group {
  const tree = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5a43, roughness: 0.92 });
  const frondMat = new THREE.MeshStandardMaterial({
    color: seed % 2 === 0 ? 0x15803d : 0x166534,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });

  // Curved 4-segment tapered palm trunk
  let curY = 0;
  let curX = 0;
  for (let s = 0; s < 4; s++) {
    const segH = 1.25 * heightScale;
    const rBot = 0.28 - s * 0.045;
    const rTop = 0.23 - s * 0.042;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH, 7), trunkMat);
    const tilt = 0.06 * (s + 1);
    seg.position.set(curX + Math.sin(tilt) * segH * 0.4, curY + segH * 0.5, 0);
    seg.rotation.z = -tilt;
    seg.castShadow = true;
    tree.add(seg);
    curY += segH * 0.96;
    curX += Math.sin(tilt) * segH * 0.85;
  }

  // Crown cluster of 6 arched multi-frond palm leaves
  const crownGroup = new THREE.Group();
  crownGroup.position.set(curX, curY, 0);
  const frondGeo = new THREE.BoxGeometry(0.45, 0.05, 2.35 * heightScale);
  frondGeo.translate(0, 0, 1.15 * heightScale);

  for (let f = 0; f < 6; f++) {
    const angle = (f / 6) * Math.PI * 2 + (seed % 3) * 0.3;
    const leafPivot = new THREE.Group();
    leafPivot.rotation.y = angle;
    const inner = new THREE.Mesh(frondGeo, frondMat);
    inner.rotation.x = -0.32;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 1.35 * heightScale), frondMat);
    tip.position.set(0, 0.55 * heightScale, 2.65 * heightScale);
    tip.rotation.x = 0.45;
    leafPivot.add(inner, tip);
    crownGroup.add(leafPivot);
  }
  tree.add(crownGroup);
  tree.rotation.y = (seed * 1.37) % (Math.PI * 2);
  return tree;
}

/**
 * Full Outdoor 3D City Island: Procedural Gradient Sky Dome, Drifting 3D Clouds,
 * Ocean, Raised Curbs, Zebra Crosswalks, Traffic Lights, Neon Billboards, Multi-Frond Palms, & Streetlamps.
 */
export function buildCityEnvironment(
  parent: THREE.Object3D,
  maxAnisotropy: number
): {
  colliders: BuildingCollider[];
  landmarkRings: THREE.Mesh[];
  streetLampMat: THREE.MeshStandardMaterial;
  cloudsGroup: THREE.Group;
} {
  const colliders: BuildingCollider[] = [];
  const landmarkRings: THREE.Mesh[] = [];

  // 0. Procedural Gradient Sky Dome + Drifting 3D Clouds
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(260, 24, 16),
    new THREE.MeshBasicMaterial({ map: createSkyDomeTexture(), side: THREE.BackSide, fog: false })
  );
  parent.add(skyDome);

  const cloudsGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.95,
    transparent: true,
    opacity: 0.78,
  });
  for (let i = 0; i < 12; i++) {
    const cluster = new THREE.Group();
    const ang = (i / 12) * Math.PI * 2;
    const rad = 65 + (i % 3) * 32;
    cluster.position.set(Math.cos(ang) * rad, 46 + (i % 4) * 7, Math.sin(ang) * rad);
    for (let p = 0; p < 3; p++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(4.5 + p * 1.4, 10, 8), cloudMat);
      puff.scale.set(1.6, 0.65, 1.15);
      puff.position.set((p - 1) * 4.2, (p % 2) * 1.2, (p - 1) * 1.1);
      cluster.add(puff);
    }
    cloudsGroup.add(cluster);
  }
  parent.add(cloudsGroup);

  // 1. Extended Coastal Ocean Plane
  const oceanGeo = new THREE.PlaneGeometry(520, 520);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.MeshStandardMaterial({ color: 0x0b2948, roughness: 0.22, metalness: 0.48 });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.y = -0.65;
  parent.add(ocean);

  // 2. City Island Concrete Base (144m x 144m)
  const island = new THREE.Mesh(
    new THREE.BoxGeometry(144, 0.65, 144),
    new THREE.MeshStandardMaterial({ color: 0x2f3948, roughness: 0.86, metalness: 0.05 })
  );
  island.position.y = -0.325;
  island.receiveShadow = true;
  parent.add(island);

  // 3. Asphalt Boulevard Road Network
  const asphaltTex = createAsphaltTexture(maxAnisotropy);
  const makeRoad = (w: number, l: number, x: number, z: number, rotate90: boolean) => {
    const tex = asphaltTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(1, Math.max(1, Math.round(l / 10)));
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      roughness: 0.82,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, l), mat);
    mesh.rotation.x = -Math.PI / 2;
    if (rotate90) mesh.rotation.z = Math.PI / 2;
    mesh.position.set(x, 0.02, z);
    mesh.receiveShadow = true;
    parent.add(mesh);
  };

  makeRoad(11, 130, 0, 0, false);
  makeRoad(11, 130, 36, 0, false);
  makeRoad(11, 130, -36, 0, false);
  makeRoad(11, 130, 0, 0, true);
  makeRoad(11, 130, 0, -40, true);
  makeRoad(11, 130, 0, 40, true);

  // 3b. Zebra Crosswalks at key intersections
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, polygonOffset: true, polygonOffsetFactor: -2 });
  const stripeGeo = new THREE.PlaneGeometry(0.65, 2.4);
  stripeGeo.rotateX(-Math.PI / 2);
  const intersections: Array<[number, number]> = [
    [0, 0], [36, 0], [-36, 0], [0, 40], [0, -40],
  ];
  for (const [ix, iz] of intersections) {
    for (let s = -3; s <= 3; s++) {
      const m1 = new THREE.Mesh(stripeGeo, stripeMat);
      m1.position.set(ix + s * 1.25, 0.035, iz + 6.8);
      const m2 = new THREE.Mesh(stripeGeo, stripeMat);
      m2.position.set(ix + s * 1.25, 0.035, iz - 6.8);
      parent.add(m1, m2);
    }
  }

  // 3c. Traffic Light Poles at Central Intersection (0,0)
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.35 });
  const greenSig = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 2.0 });
  const redSig = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.0 });
  const tlCorners: Array<[number, number, boolean]> = [
    [-6.6, -6.6, true], [6.6, 6.6, true], [-6.6, 6.6, false], [6.6, -6.6, false],
  ];
  for (const [tx, tz, isGreen] of tlCorners) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.2, 8), poleMat);
    post.position.set(tx, 2.6, tz);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.15, 0.38), poleMat);
    housing.position.set(tx, 4.7, tz);
    const lightDot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), isGreen ? greenSig : redSig);
    lightDot.position.set(tx, isGreen ? 4.4 : 5.0, tz + (tz > 0 ? -0.2 : 0.2));
    parent.add(post, housing, lightDot);
  }

  // Coastal Pier deck extending south over the ocean (grounded on 4 pilings)
  const pierWoodMat = new THREE.MeshStandardMaterial({ color: 0x8b6747, roughness: 0.82 });
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(12, 0.45, 22), pierWoodMat);
  pierDeck.position.set(0, 0.02, 82);
  parent.add(pierDeck);
  for (const px of [-5.2, 5.2]) {
    for (const pz of [74, 82, 90]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 2.2, 8), pierWoodMat);
      piling.position.set(px, -0.75, pz);
      parent.add(piling);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.85, 22), pierWoodMat);
    rail.position.set(px + (px < 0 ? -0.45 : 0.45), 0.62, 82);
    parent.add(rail);
  }

  // 4. Build all 8 Landmark Buildings (with readable neon rooftop billboards!)
  for (const def of CITY_LANDMARKS) {
    const built = buildLandmarkBuilding(def, maxAnisotropy);
    parent.add(built.group);
    colliders.push(built.collider);
    landmarkRings.push(built.ringMesh);
  }

  // 5. Distant Decorative Skyline Towers
  const decoBlocks: Array<[number, number, number, number, number]> = [
    [-56, -50, 12, 24, 12],
    [56, -50, 13, 30, 13],
    [-56, 50, 12, 18, 12],
    [56, 50, 14, 22, 12],
    [-22, -54, 10, 26, 10],
    [22, -54, 11, 21, 10],
  ];
  const decoTex = createWindowFacadeTexture('#93c5fd', maxAnisotropy);
  const decoMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: decoTex, roughness: 0.48, metalness: 0.32 });
  for (const [bx, bz, bw, bh, bd] of decoBlocks) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), decoMat);
    m.position.set(bx, bh * 0.5, bz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    colliders.push({
      minX: bx - bw * 0.5 - 0.8,
      maxX: bx + bw * 0.5 + 0.8,
      minZ: bz - bd * 0.5 - 0.8,
      maxZ: bz + bd * 0.5 + 0.8,
    });
  }

  // 6. Sculpted Multi-Frond Curved Palm Trees (ZERO ugly cones!)
  const treePositions: Array<[number, number]> = [
    [-8, -11], [8, -11], [-8, 11], [8, 11],
    [-28, -8], [28, -8], [-28, 8], [28, 8],
    [-64, -22], [-64, 0], [-64, 22], [64, -22], [64, 0], [64, 22],
    [-20, 56], [20, 56], [-42, -60], [42, -60],
    [-11, -31], [11, -31], [-11, 31], [11, 31],
  ];
  treePositions.forEach(([tx, tz], i) => {
    const sc = 0.88 + ((i * 19) % 28) / 100;
    const palm = buildPalmTree(sc, i + 1);
    palm.position.set(tx, 0, tz);
    parent.add(palm);
  });

  // 7. Street Benches along central sidewalks
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.72 });
  const benchCoords: Array<[number, number, number]> = [
    [-7.4, 15, Math.PI / 2],
    [7.4, 15, -Math.PI / 2],
    [-7.4, -15, Math.PI / 2],
    [7.4, -15, -Math.PI / 2],
  ];
  for (const [bx, bz, rot] of benchCoords) {
    const bg = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.55), benchMat);
    seat.position.y = 0.45;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.45, 0.1), benchMat);
    back.position.set(0, 0.72, -0.24);
    bg.add(seat, back);
    bg.position.set(bx, 0, bz);
    bg.rotation.y = rot;
    parent.add(bg);
  }

  // 8. Instanced Boulevard Streetlamps (auto-glow at night!)
  const lampPositions: Array<[number, number]> = [
    [-7, -20], [7, -20], [-7, 20], [7, 20],
    [-26, -34], [26, -34], [-26, 34], [26, 34],
    [30, -14], [30, 14], [-30, -14], [-30, 14],
  ];
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 5.4, 6);
  poleGeo.translate(0, 2.7, 0);
  const bulbGeo = new THREE.SphereGeometry(0.24, 8, 8);
  bulbGeo.translate(0, 5.45, 0);
  const streetLampMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xfbbf24,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampPositions.length);
  const bulbs = new THREE.InstancedMesh(bulbGeo, streetLampMat, lampPositions.length);
  const dummy = new THREE.Object3D();
  lampPositions.forEach(([lx, lz], i) => {
    dummy.position.set(lx, 0, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);
    bulbs.setMatrixAt(i, dummy.matrix);
  });
  poles.computeBoundingSphere();
  bulbs.computeBoundingSphere();
  parent.add(poles, bulbs);

  return { colliders, landmarkRings, streetLampMat, cloudsGroup };
}
