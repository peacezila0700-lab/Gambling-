import * as THREE from 'three';
import { PropertyTier } from '../types/game';
import { assetLibrary, normalizeGltfRoot } from './assetLibrary';
import { ResourceTracker } from './playerController';

export type InteriorSpotAction = 'bed' | 'fridge' | 'closet' | 'pc' | 'door';

export interface InteriorHotspot {
  action: InteriorSpotAction;
  labelTh: string;
  x: number;
  z: number;
  radius: number;
}

export interface InteriorBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  spawnX: number;
  spawnZ: number;
}

function createWoodOrMarbleFloorTexture(isGrand: boolean, isMedium: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  if (isGrand) {
    // Luxury dark marble tiles with subtle golden veins
    ctx.fillStyle = '#18202c';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.14)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.08)';
    for (let v = 0; v < 18; v++) {
      ctx.beginPath();
      const sx = (v * 97) % 512;
      const sy = (v * 53) % 512;
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + 60, sy + 45, sx + 140, sy + 20);
      ctx.stroke();
    }
  } else {
    // Warm oak / walnut wood floorboards
    ctx.fillStyle = isMedium ? '#4c3829' : '#584130';
    ctx.fillRect(0, 0, 512, 512);
    const plankH = 32;
    for (let row = 0; row < 16; row++) {
      const shade = (row % 3) * 7 - 7;
      ctx.fillStyle = isMedium
        ? `rgb(${78 + shade}, ${56 + shade}, ${40 + shade})`
        : `rgb(${90 + shade}, ${66 + shade}, ${48 + shade})`;
      ctx.fillRect(0, row * plankH, 512, plankH - 1);
      // Staggered vertical joints
      const jointX = ((row * 137) % 440) + 36;
      ctx.fillStyle = 'rgba(20, 12, 6, 0.35)';
      ctx.fillRect(jointX, row * plankH, 2, plankH);
      ctx.fillRect(0, row * plankH + plankH - 1, 512, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(isGrand ? 4 : 3, isGrand ? 4 : 3);
  return tex;
}

function createSkylineWindowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Miami x Bangkok Twilight Sunset Gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.42, '#4c1d95');
  grad.addColorStop(0.72, '#db2777');
  grad.addColorStop(1, '#fb923c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Glowing Sun / Moon orb
  ctx.fillStyle = 'rgba(253, 224, 71, 0.85)';
  ctx.beginPath();
  ctx.arc(360, 145, 34, 0, Math.PI * 2);
  ctx.fill();

  // Distant Bangkok–Miami Neon Skyline Silhouettes
  const towers = [
    [12, 110, 44], [62, 72, 38], [108, 92, 52], [168, 48, 42],
    [218, 86, 48], [274, 58, 40], [322, 102, 54], [386, 66, 46], [440, 88, 56],
  ];
  for (const [x, topY, w] of towers) {
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(x, topY, w, 256 - topY);
    // Warm & cyan lit skyscraper windows
    for (let wy = topY + 10; wy < 245; wy += 12) {
      for (let wx = x + 6; wx < x + w - 8; wx += 10) {
        if ((wx + wy) % 3 !== 0) {
          ctx.fillStyle = (wx * wy) % 5 === 0 ? '#38bdf8' : '#fde68a';
          ctx.fillRect(wx, wy, 5, 6);
        }
      }
    }
  }

  // Sleek Dark Window Frame Mullions
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, 512, 8);
  ctx.fillRect(0, 248, 512, 8);
  ctx.fillRect(168, 0, 6, 256);
  ctx.fillRect(340, 0, 6, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTvScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 256, 128);
  g.addColorStop(0, '#0c1528');
  g.addColorStop(0.5, '#1e3a8a');
  g.addColorStop(1, '#701a75');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);

  // Subtle dashboard / cinema cards on screen
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(14, 16, 120, 60);
  ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.fillRect(144, 16, 98, 26);
  ctx.fillStyle = 'rgba(244, 114, 182, 0.55)';
  ctx.fillRect(144, 50, 98, 26);
  ctx.fillStyle = 'rgba(250, 204, 21, 0.6)';
  ctx.fillRect(14, 88, 228, 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class HomeInteriorBuilder {
  public readonly root = new THREE.Group();
  public bounds: InteriorBounds = { minX: -5, maxX: 5, minZ: -4, maxZ: 4, spawnX: 0, spawnZ: 1.5 };
  public hotspots: InteriorHotspot[] = [];

  private currentSignature = '';
  private ownedTextures: THREE.Texture[] = [];
  private ownedGeometries: THREE.BufferGeometry[] = [];
  private ownedMaterials: THREE.Material[] = [];
  private localTracker: ResourceTracker;

  // Living Animated Interior Elements
  private ceilingFanGroup: THREE.Group | null = null;
  private poolWaterMesh: THREE.Mesh | null = null;
  private rgbStripMat: THREE.MeshStandardMaterial | null = null;
  private warmLightRef: THREE.PointLight | null = null;
  private tvCanvas: HTMLCanvasElement | null = null;
  private tvTexRef: THREE.CanvasTexture | null = null;
  private skylineTexRef: THREE.CanvasTexture | null = null;
  private tvRedrawAccum = 0;
  private buildVersion = 0;

  constructor(_tracker: ResourceTracker) {
    this.localTracker = {
      trackGeo: <T extends THREE.BufferGeometry>(g: T): T => {
        this.ownedGeometries.push(g);
        return g;
      },
      trackMat: <T extends THREE.Material>(m: T): T => {
        this.ownedMaterials.push(m);
        return m;
      },
    };
    this.root.visible = false;
  }

  private trackTex<T extends THREE.Texture>(tex: T): T {
    this.ownedTextures.push(tex);
    return tex;
  }

  public dispose() {
    this.buildVersion += 1;
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.ownedTextures.forEach((tex) => tex.dispose());
    this.ownedTextures = [];
    this.ownedGeometries.forEach((geo) => geo.dispose());
    this.ownedGeometries = [];
    this.ownedMaterials.forEach((mat) => mat.dispose());
    this.ownedMaterials = [];
    this.hotspots = [];
    this.ceilingFanGroup = null;
    this.poolWaterMesh = null;
    this.rgbStripMat = null;
    this.warmLightRef = null;
    this.tvCanvas = null;
    this.tvTexRef = null;
    this.skylineTexRef = null;
    this.currentSignature = '';
  }

  public rebuild(tier: PropertyTier, furnitureOwned: string[], pcTier = 0) {
    const signature = `${tier}|pc:${pcTier}|${[...furnitureOwned].sort().join(',')}`;
    if (signature === this.currentSignature) return;
    this.dispose();
    this.currentSignature = signature;
    const myBuild = ++this.buildVersion;

    const t = this.localTracker;
    const isMansion = tier === 'mansion';
    const isGrand = isMansion || tier === 'villa' || tier === 'luxury_condo';
    const isMedium = tier === 'condo';

    const roomW = isMansion ? 32 : isGrand ? 26 : isMedium ? 18 : 13;
    const roomD = isMansion ? 26 : isGrand ? 22 : isMedium ? 15 : 11;
    const wallH = isMansion ? 5.5 : isGrand ? 4.8 : 3.9;

    // Spawn comfortably inside the center lounge so the whole home is visible & exit prompt doesn't immediately fire
    this.bounds = {
      minX: -roomW / 2 + 1.1,
      maxX: roomW / 2 - 1.1,
      minZ: -roomD / 2 + 1.1,
      maxZ: roomD / 2 - 1.1,
      spawnX: 0.4,
      spawnZ: roomD / 2 - 3.6,
    };

    // Procedural Textured Floor + Poly Haven Oak Wood 1K PBR Set
    const floorTex = this.trackTex(createWoodOrMarbleFloorTexture(isGrand, isMedium));
    const floorMat = t.trackMat(
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: isGrand ? 0.2 : 0.56,
        metalness: isGrand ? 0.2 : 0.06,
        envMapIntensity: isGrand ? 1.35 : 1.0,
      })
    );
    const floor = new THREE.Mesh(t.trackGeo(new THREE.PlaneGeometry(roomW, roomD)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.root.add(floor);

    if (!isGrand) {
      void assetLibrary.loadPbrMaps('wood', 4, 4, 8).then((pbr) => {
        if (!pbr || this.buildVersion !== myBuild) return;
        floorMat.map = pbr.map;
        floorMat.normalMap = pbr.normalMap;
        floorMat.roughnessMap = pbr.roughnessMap;
        floorMat.needsUpdate = true;
      });
    }

    // Warm Architectural Lighting (with crisp room shadows)
    const warmLight = new THREE.PointLight(0xfff1dc, 2.7, roomW * 1.6);
    warmLight.position.set(0, wallH - 0.5, 0.5);
    warmLight.castShadow = true;
    warmLight.shadow.mapSize.set(1024, 1024);
    warmLight.shadow.bias = -0.002;
    this.root.add(warmLight);
    this.warmLightRef = warmLight;

    const fillLight = new THREE.PointLight(0x93c5fd, 1.1, roomW * 1.3);
    fillLight.position.set(0, wallH - 0.8, -roomD / 2 + 2.5);
    this.root.add(fillLight);

    if (isGrand) {
      const poolLight = new THREE.PointLight(0x22d3ee, 2.2, 18);
      poolLight.position.set(roomW / 2 - 4.5, 2.6, 2);
      this.root.add(poolLight);
    }

    // Perimeter Walls + Baseboard Trim + LED Cove Strip
    const wallMat = t.trackMat(
      new THREE.MeshStandardMaterial({
        color: isGrand ? 0x1e293b : 0x283446,
        roughness: 0.78,
      })
    );
    const baseboardMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 }));
    const accentTrimMat = t.trackMat(
      new THREE.MeshStandardMaterial({
        color: isGrand ? 0xfbbf24 : 0x38bdf8,
        emissive: isGrand ? 0xd97706 : 0x0284c7,
        emissiveIntensity: 0.85,
        metalness: 0.5,
        roughness: 0.25,
      })
    );

    const backWall = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(roomW, wallH, 0.35)), wallMat);
    backWall.position.set(0, wallH / 2, -roomD / 2);
    const leftWall = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.35, wallH, roomD)), wallMat);
    leftWall.position.set(-roomW / 2, wallH / 2, 0);
    const rightWall = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.35, wallH, roomD)), wallMat);
    rightWall.position.set(roomW / 2, wallH / 2, 0);

    const trimBar = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(roomW - 0.4, 0.1, 0.12)), accentTrimMat);
    trimBar.position.set(0, wallH - 0.22, -roomD / 2 + 0.22);
    const baseBack = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(roomW, 0.16, 0.42)), baseboardMat);
    baseBack.position.set(0, 0.08, -roomD / 2 + 0.04);
    this.root.add(backWall, leftWall, rightWall, trimBar, baseBack);

    // Panoramic Miami–Bangkok Sunset Window on Back Wall (with subtle animated skyline pan)
    const skylineTex = this.trackTex(createSkylineWindowTexture());
    skylineTex.wrapS = THREE.RepeatWrapping;
    this.skylineTexRef = skylineTex;
    const windowMat = t.trackMat(
      new THREE.MeshStandardMaterial({
        map: skylineTex,
        emissive: 0xffffff,
        emissiveMap: skylineTex,
        emissiveIntensity: 0.9,
        roughness: 0.1,
      })
    );
    const panoramicWindow = new THREE.Mesh(
      t.trackGeo(new THREE.BoxGeometry(roomW * 0.48, wallH * 0.58, 0.12)),
      windowMat
    );
    panoramicWindow.position.set(0, wallH * 0.54, -roomD / 2 + 0.19);
    this.root.add(panoramicWindow);

    // Spinning Luxury 4-Blade Ceiling Fan + Warm Downlight Hub
    const fanGroup = new THREE.Group();
    fanGroup.position.set(0, wallH - 0.35, 0.4);
    const fanHub = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 0.18, 12)), baseboardMat);
    const fanGlow = new THREE.Mesh(
      t.trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 12)),
      t.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 1.5 }))
    );
    fanGlow.position.y = -0.1;
    fanGroup.add(fanHub, fanGlow);
    const bladeGeo = t.trackGeo(new THREE.BoxGeometry(1.55, 0.03, 0.22));
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(bladeGeo, accentTrimMat);
      const ang = (b * Math.PI) / 2;
      blade.position.set(Math.cos(ang) * 0.85, 0, Math.sin(ang) * 0.85);
      blade.rotation.y = -ang;
      fanGroup.add(blade);
    }
    this.root.add(fanGroup);
    this.ceilingFanGroup = fanGroup;

    // Shared Furniture Materials
    const woodMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4631, roughness: 0.55 }));
    const marbleTopMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.1 }));
    const darkMetalMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.65 }));
    const steelMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xdbe4ef, roughness: 0.22, metalness: 0.82 }));
    const sofaColor = furnitureOwned.includes('furn_sofa_lux') ? 0xd97706 : 0x3b4b63;
    const sofaMat = t.trackMat(new THREE.MeshStandardMaterial({ color: sofaColor, roughness: 0.78 }));
    const pillowMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 }));
    const accentPillowMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.8 }));
    const mattressMat = t.trackMat(
      new THREE.MeshStandardMaterial({
        color: furnitureOwned.includes('furn_king_bed') ? 0xffffff : 0xe2e8f0,
        roughness: 0.85,
      })
    );
    const blanketMat = t.trackMat(
      new THREE.MeshStandardMaterial({ color: isGrand ? 0x1d4ed8 : 0x0f766e, roughness: 0.82 })
    );
    const tvTex = this.trackTex(createTvScreenTexture());
    this.tvCanvas = tvTex.image as HTMLCanvasElement;
    this.tvTexRef = tvTex;
    const screenMat = t.trackMat(
      new THREE.MeshStandardMaterial({
        map: tvTex,
        emissive: 0xffffff,
        emissiveMap: tvTex,
        emissiveIntensity: 0.95,
        roughness: 0.14,
      })
    );
    const rugMat = t.trackMat(
      new THREE.MeshStandardMaterial({ color: isGrand ? 0x312e81 : 0x334155, roughness: 0.95 })
    );
    const leafMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65 }));
    const lampGlowMat = t.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfbbf24, emissiveIntensity: 1.1 })
    );

    const glowRingGeo = t.trackGeo(new THREE.RingGeometry(0.52, 0.68, 28));
    glowRingGeo.rotateX(-Math.PI / 2);

    const addSpotMarker = (x: number, z: number, colorHex: number) => {
      const m = new THREE.Mesh(
        glowRingGeo,
        t.trackMat(
          new THREE.MeshBasicMaterial({
            color: colorHex,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.74,
          })
        )
      );
      m.position.set(x, 0.025, z);
      this.root.add(m);
    };

    const addIndoorPlant = (x: number, z: number) => {
      const pot = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.26, 0.2, 0.45, 10)), marbleTopMat);
      pot.position.set(x, 0.225, z);
      const foliage = new THREE.Mesh(t.trackGeo(new THREE.DodecahedronGeometry(0.42, 0)), leafMat);
      foliage.position.set(x, 0.78, z);
      foliage.scale.set(1, 1.35, 1);
      this.root.add(pot, foliage);
    };

    // --- 1. LIVING ROOM ZONE (Plush L-Sofa + Cushions + Coffee Table + Bezel OLED TV) ---
    const livingX = isGrand ? -5.6 : isMedium ? -3.9 : -2.7;
    const livingZ = isGrand ? 1.4 : 0.8;

    const rug = new THREE.Mesh(t.trackGeo(new THREE.PlaneGeometry(5.4, 4.0)), rugMat);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(livingX, 0.014, livingZ);
    this.root.add(rug);

    // Sofa Base + Back + Armrests + Throw Cushions
    const sofaBase = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(3.2, 0.46, 1.05)), sofaMat);
    sofaBase.position.set(livingX, 0.23, livingZ + 1.25);
    const sofaBack = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(3.2, 0.76, 0.24)), sofaMat);
    sofaBack.position.set(livingX, 0.62, livingZ + 1.68);
    const armLeft = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.24, 0.62, 1.05)), sofaMat);
    armLeft.position.set(livingX - 1.52, 0.34, livingZ + 1.25);
    const armRight = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.24, 0.62, 1.05)), sofaMat);
    armRight.position.set(livingX + 1.52, 0.34, livingZ + 1.25);
    const cushion1 = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.45, 0.32, 0.16)), accentPillowMat);
    cushion1.position.set(livingX - 0.95, 0.6, livingZ + 1.45);
    const cushion2 = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.45, 0.32, 0.16)), pillowMat);
    cushion2.position.set(livingX + 0.95, 0.6, livingZ + 1.45);
    this.root.add(sofaBase, sofaBack, armLeft, armRight, cushion1, cushion2);

    if (isMedium || isGrand || furnitureOwned.includes('furn_sofa_lux')) {
      const sofaSide = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.05, 0.46, 2.2)), sofaMat);
      sofaSide.position.set(livingX - 1.15, 0.23, livingZ + 0.15);
      this.root.add(sofaSide);
    }

    // Coffee Table with Marble Top + TV Console & Bezel
    const coffeeTable = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.75, 0.32, 0.92)), woodMat);
    coffeeTable.position.set(livingX + 0.2, 0.16, livingZ - 0.1);
    const coffeeTop = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.8, 0.05, 0.96)), marbleTopMat);
    coffeeTop.position.set(livingX + 0.2, 0.34, livingZ - 0.1);

    const tvStand = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.9, 0.52, 0.56)), darkMetalMat);
    tvStand.position.set(livingX + 0.1, 0.26, livingZ - 1.8);
    const tvW = furnitureOwned.includes('furn_tv_oled') ? 2.65 : 1.75;
    const tvH = furnitureOwned.includes('furn_tv_oled') ? 1.38 : 0.98;
    const tvBezel = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(tvW + 0.12, tvH + 0.12, 0.08)), darkMetalMat);
    tvBezel.position.set(livingX + 0.1, 0.6 + tvH / 2, livingZ - 1.82);
    const tvPanel = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(tvW, tvH, 0.04)), screenMat);
    tvPanel.position.set(livingX + 0.1, 0.6 + tvH / 2, livingZ - 1.76);
    this.root.add(coffeeTable, coffeeTop, tvStand, tvBezel, tvPanel);

    // --- 2. MASTER BEDROOM ZONE (Bed + Pillows + Glowing Bedside Lamp) ---
    const bedX = -roomW / 2 + 2.8;
    const bedZ = -roomD / 2 + 2.6;
    const bedW = isGrand || furnitureOwned.includes('furn_king_bed') ? 2.6 : 1.85;

    const bedFrame = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(bedW, 0.38, 2.5)), woodMat);
    bedFrame.position.set(bedX, 0.19, bedZ);
    const mattress = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(bedW - 0.14, 0.26, 2.34)), mattressMat);
    mattress.position.set(bedX, 0.5, bedZ);
    const blanket = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(bedW - 0.08, 0.28, 1.45)), blanketMat);
    blanket.position.set(bedX, 0.52, bedZ + 0.44);
    const pillowL = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.65, 0.16, 0.42)), pillowMat);
    pillowL.position.set(bedX - bedW * 0.22, 0.69, bedZ - 0.82);
    const pillowR = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.65, 0.16, 0.42)), pillowMat);
    pillowR.position.set(bedX + bedW * 0.22, 0.69, bedZ - 0.82);
    const headboard = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(bedW + 0.25, 1.38, 0.18)), darkMetalMat);
    headboard.position.set(bedX, 0.69, bedZ - 1.25);

    const nightStand = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.62, 0.52, 0.52)), woodMat);
    nightStand.position.set(bedX + bedW / 2 + 0.45, 0.26, bedZ - 0.95);
    const lampShade = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.14, 0.22, 0.28, 12)), lampGlowMat);
    lampShade.position.set(bedX + bedW / 2 + 0.45, 0.78, bedZ - 0.95);
    this.root.add(bedFrame, mattress, blanket, pillowL, pillowR, headboard, nightStand, lampShade);

    addSpotMarker(bedX, bedZ + 1.85, 0x34d399);
    this.hotspots.push({ action: 'bed', labelTh: '🛏️ นอนพักข้ามวัน', x: bedX, z: bedZ + 1.85, radius: 2.3 });

    // --- 3. KITCHEN COUNTERTOP + STOVE + SMART FRIDGE ---
    const kitX = roomW / 2 - 2.7;
    const kitZ = -roomD / 2 + 2.2;

    const counter = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(3.4, 0.88, 0.86)), woodMat);
    counter.position.set(kitX - 0.6, 0.44, kitZ - 0.5);
    const counterTop = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(3.46, 0.08, 0.92)), marbleTopMat);
    counterTop.position.set(kitX - 0.6, 0.92, kitZ - 0.5);
    const stovePlate = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.85, 0.04, 0.55)), darkMetalMat);
    stovePlate.position.set(kitX - 0.1, 0.97, kitZ - 0.5);

    const fridgeW = furnitureOwned.includes('furn_fridge_smart') || isGrand ? 1.25 : 0.85;
    const fridge = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(fridgeW, 2.2, 0.88)), steelMat);
    fridge.position.set(kitX + 1.5, 1.1, kitZ - 0.5);
    const fridgeSeam = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.04, 2.1, 0.04)), darkMetalMat);
    fridgeSeam.position.set(kitX + 1.5, 1.1, kitZ - 0.05);
    const dispenser = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.28, 0.36, 0.05)), darkMetalMat);
    dispenser.position.set(kitX + 1.26, 1.32, kitZ - 0.04);
    this.root.add(counter, counterTop, stovePlate, fridge, fridgeSeam, dispenser);

    if (isGrand || furnitureOwned.includes('furn_espresso')) {
      const espresso = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.55, 0.46, 0.45)), accentTrimMat);
      espresso.position.set(kitX - 1.3, 1.18, kitZ - 0.5);
      this.root.add(espresso);
    }

    addSpotMarker(kitX + 0.8, kitZ + 1.1, 0x38bdf8);
    this.hotspots.push({ action: 'fridge', labelTh: '🍜 ตู้เย็น & สั่งอาหาร', x: kitX + 0.8, z: kitZ + 1.1, radius: 2.3 });

    // --- 4. WALK-IN CLOSET & STREAMING / WORK DESK ---
    const closetX = -roomW / 2 + 1.35;
    const closetZ = roomD / 2 - 3.1;
    const closetFrame = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.85, 2.35, 2.4)), darkMetalMat);
    closetFrame.position.set(closetX, 1.175, closetZ);
    const closetGlass = new THREE.Mesh(
      t.trackGeo(new THREE.BoxGeometry(0.1, 1.95, 2.1)),
      t.trackMat(new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 0.72 }))
    );
    closetGlass.position.set(closetX + 0.44, 1.175, closetZ);
    this.root.add(closetFrame, closetGlass);

    addSpotMarker(closetX + 1.35, closetZ, 0xc084fc);
    this.hotspots.push({ action: 'closet', labelTh: '🛍️ ตู้เสื้อผ้าแบรนด์เนม', x: closetX + 1.35, z: closetZ, radius: 2.2 });

    // Work / Streaming PC Desk + RGB Tower + Multi-Monitors scaling with pcTier (0..3)
    const deskX = 0.6;
    const deskZ = -roomD / 2 + 1.65;
    const desk = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.35, 0.76, 0.94)), woodMat);
    desk.position.set(deskX, 0.38, deskZ);
    const deskTop = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.42, 0.06, 0.98)), darkMetalMat);
    deskTop.position.set(deskX, 0.78, deskZ);
    this.rgbStripMat = t.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.5,
      })
    );
    const rgbBackStrip = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.35, 0.05, 0.05)), this.rgbStripMat);
    rgbBackStrip.position.set(deskX, 0.8, deskZ - 0.46);

    const monitorCount = pcTier >= 2 || furnitureOwned.includes('furn_gaming_pc') ? 3 : pcTier >= 1 ? 2 : 1;
    const mainMonitor = new THREE.Mesh(
      t.trackGeo(new THREE.BoxGeometry(monitorCount >= 2 ? 1.15 : 0.9, 0.56, 0.05)),
      screenMat
    );
    mainMonitor.position.set(deskX, 1.18, deskZ - 0.24);
    this.root.add(desk, deskTop, rgbBackStrip, mainMonitor);

    if (monitorCount >= 2) {
      const sideMonL = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.68, 0.48, 0.05)), screenMat);
      sideMonL.position.set(deskX - 0.88, 1.16, deskZ - 0.14);
      sideMonL.rotation.y = 0.36;
      this.root.add(sideMonL);
    }
    if (monitorCount >= 3) {
      const sideMonR = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.68, 0.48, 0.05)), screenMat);
      sideMonR.position.set(deskX + 0.88, 1.16, deskZ - 0.14);
      sideMonR.rotation.y = -0.36;
      // Glowing Streamer Ring Light & RGB Glass PC Case
      const ringLight = new THREE.Mesh(t.trackGeo(new THREE.TorusGeometry(0.22, 0.024, 8, 18)), lampGlowMat);
      ringLight.position.set(deskX, 1.62, deskZ - 0.28);
      const pcTower = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.32, 0.56, 0.52)), darkMetalMat);
      pcTower.position.set(deskX + 1.0, 1.09, deskZ + 0.1);
      const pcRgbSide = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.03, 0.46, 0.42)), this.rgbStripMat);
      pcRgbSide.position.set(deskX + 0.83, 1.09, deskZ + 0.1);
      this.root.add(sideMonR, ringLight, pcTower, pcRgbSide);
    }

    // Architectural Timber Accent Slats on Left Wall
    for (let s = 0; s < 6; s++) {
      const slat = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.08, wallH - 0.5, 0.14)), woodMat);
      slat.position.set(-roomW / 2 + 0.22, wallH / 2, -2.5 + s * 0.42);
      this.root.add(slat);
    }

    addSpotMarker(deskX, deskZ + 1.25, 0xfbbf24);
    this.hotspots.push({ action: 'pc', labelTh: '💻 คอมสตรีม & โต๊ะทำงาน', x: deskX, z: deskZ + 1.25, radius: 2.2 });

    // Indoor Plants for Life & Warmth
    addIndoorPlant(-roomW / 2 + 0.95, -roomD / 2 + 0.95);
    addIndoorPlant(roomW / 2 - 0.95, roomD / 2 - 1.5);

    // --- 5. GRAND LUXURY INDOOR SWIMMING POOL (Villa / Mansion / Luxury Condo) ---
    if (isGrand) {
      const poolX = roomW / 2 - 4.8;
      const poolZ = 3.2;
      const poolRim = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(6.4, 0.22, 8.6)), marbleTopMat);
      poolRim.position.set(poolX, 0.11, poolZ);
      const poolWater = new THREE.Mesh(
        t.trackGeo(new THREE.BoxGeometry(5.6, 0.25, 7.8)),
        t.trackMat(
          new THREE.MeshPhysicalMaterial({
            color: 0x06b6d4,
            emissive: 0x0891b2,
            emissiveIntensity: 0.65,
            roughness: 0.08,
            clearcoat: 1.0,
          })
        )
      );
      poolWater.position.set(poolX, 0.13, poolZ);
      this.root.add(poolRim, poolWater);
      this.poolWaterMesh = poolWater;

      const divider = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.32, wallH, 6.2)), wallMat);
      divider.position.set(-2.2, wallH / 2, -roomD / 2 + 3.2);
      this.root.add(divider);

      if (isMansion) {
        const colMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.15 }));
        for (const cx of [-4.2, 4.2]) {
          const pillar = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.34, 0.38, wallH, 14)), colMat);
          pillar.position.set(cx, wallH / 2, 4.2);
          this.root.add(pillar);
        }
        const chandelierRing = new THREE.Mesh(
          t.trackGeo(new THREE.TorusGeometry(1.45, 0.08, 10, 28)),
          t.trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xfde047, emissiveIntensity: 1.6 }))
        );
        chandelierRing.rotation.x = Math.PI / 2;
        chandelierRing.position.set(0, wallH - 0.65, -1.2);
        this.root.add(chandelierRing);
      }
    }

    // --- 6. FRONT EXIT DOOR BACK TO 3D CITY ---
    const doorX = 0.4;
    const doorZ = roomD / 2 - 0.55;
    const exitPad = new THREE.Mesh(
      t.trackGeo(new THREE.BoxGeometry(2.2, 0.06, 0.8)),
      t.trackMat(new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.85 }))
    );
    exitPad.position.set(doorX, 0.03, doorZ);
    this.root.add(exitPad);

    addSpotMarker(doorX, doorZ - 0.85, 0xf43f5e);
    this.hotspots.push({ action: 'door', labelTh: '🌆 ออกไปเมือง 3D', x: doorX, z: doorZ - 0.85, radius: 1.9 });

    // Enable receive/cast shadows across interior structural geometry
    this.root.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        const mat = m.material as THREE.Material | undefined;
        if (mat && !mat.transparent) {
          m.castShadow = true;
          m.receiveShadow = true;
        }
      }
    });

    // --- 7. REAL .GLB DESIGNER FURNITURE & STUDIO PROPS ---
    void assetLibrary.cloneModel('sheen_chair', false).then((loaded) => {
      if (!loaded || this.buildVersion !== myBuild) return;
      const deskChair = normalizeGltfRoot(loaded.root, 0.94, 'height');
      deskChair.position.set(deskX, 0, deskZ + 0.86);
      deskChair.rotation.y = Math.PI;
      deskChair.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      this.root.add(deskChair);

      const loungeChair = normalizeGltfRoot(loaded.root.clone(true), 0.92, 'height');
      loungeChair.position.set(livingX + 2.1, 0, livingZ + 0.15);
      loungeChair.rotation.y = -Math.PI * 0.68;
      loungeChair.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      this.root.add(loungeChair);
    });

    void assetLibrary.cloneModel('boombox', false).then((loaded) => {
      if (!loaded || this.buildVersion !== myBuild) return;
      const speaker = normalizeGltfRoot(loaded.root, 0.56, 'length');
      speaker.position.set(livingX + 1.15, 0.52, livingZ - 1.72);
      speaker.rotation.y = -0.2;
      speaker.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      this.root.add(speaker);
    });

    void assetLibrary.cloneModel('barn_lamp', false).then((loaded) => {
      if (!loaded || this.buildVersion !== myBuild) return;
      const lamp = normalizeGltfRoot(loaded.root, 0.46, 'height');
      lamp.position.set(deskX - 0.92, 0.81, deskZ + 0.1);
      lamp.rotation.y = 0.45;
      lamp.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      this.root.add(lamp);
    });
  }

  public update(dt: number, nowSec: number) {
    if (!this.root.visible) return;
    if (this.ceilingFanGroup) {
      this.ceilingFanGroup.rotation.y += dt * 3.1;
    }
    if (this.rgbStripMat) {
      const hue = (nowSec * 0.14) % 1;
      this.rgbStripMat.color.setHSL(hue, 0.9, 0.58);
      this.rgbStripMat.emissive.setHSL(hue, 0.95, 0.52);
    }
    if (this.poolWaterMesh) {
      this.poolWaterMesh.position.y = 0.13 + Math.sin(nowSec * 2.4) * 0.025;
      const mat = this.poolWaterMesh.material as THREE.MeshPhysicalMaterial;
      mat.emissiveIntensity = 0.58 + Math.sin(nowSec * 1.9) * 0.14;
    }
    if (this.warmLightRef) {
      this.warmLightRef.intensity = 2.65 + Math.sin(nowSec * 2.8) * 0.12;
    }
    if (this.skylineTexRef) {
      this.skylineTexRef.offset.x = (nowSec * 0.008) % 1;
    }
    this.tvRedrawAccum += dt;
    if (this.tvRedrawAccum >= 0.28 && this.tvCanvas && this.tvTexRef) {
      this.tvRedrawAccum = 0;
      const ctx = this.tvCanvas.getContext('2d');
      if (ctx) {
        const g = ctx.createLinearGradient(0, 0, 256, 128);
        g.addColorStop(0, '#0c1528');
        g.addColorStop(0.5, '#1e3a8a');
        g.addColorStop(1, '#701a75');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 128);
        // Live animated trading/stream wave bars on OLED TV
        for (let b = 0; b < 14; b++) {
          const h = 18 + Math.abs(Math.sin(nowSec * 2.2 + b * 0.55)) * 56;
          ctx.fillStyle = b % 2 === 0 ? 'rgba(56, 189, 248, 0.78)' : 'rgba(244, 114, 182, 0.75)';
          ctx.fillRect(14 + b * 16.5, 92 - h, 11, h);
        }
        ctx.fillStyle = 'rgba(250, 204, 21, 0.82)';
        const tickerX = (nowSec * 45) % 256;
        ctx.fillRect(0, 102, 256, 16);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(tickerX, 105, 58, 10);
        this.tvTexRef.needsUpdate = true;
      }
    }
  }

  public getNearestHotspot(x: number, z: number): InteriorHotspot | null {
    let best: InteriorHotspot | null = null;
    let bestDist = Infinity;
    for (const spot of this.hotspots) {
      const d = Math.hypot(x - spot.x, z - spot.z);
      if (d <= spot.radius && d < bestDist) {
        best = spot;
        bestDist = d;
      }
    }
    return best;
  }
}
