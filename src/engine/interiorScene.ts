import * as THREE from 'three';
import { PlacedFurnitureItem, PropertyTier } from '../types/game';
import { assetLibrary, normalizeGltfRoot } from './assetLibrary';
import { CityBoxCollider } from './cityCollisions';
import { computeHomeInteriorLayout, rotateLocalOffset } from './interiorPlacement';
import { ResourceTracker } from './playerController';

export { computeHomeInteriorLayout } from './interiorPlacement';

export type InteriorSpotAction =
  | 'bed'
  | 'fridge'
  | 'closet'
  | 'pc'
  | 'door'
  | 'safe'
  | 'gym'
  | 'bath'
  | 'stove'
  | 'sofa'
  | 'tv'
  | 'dining'
  | 'elevator'
  | 'reception'
  | 'nurse_desk'
  | 'cashier'
  | 'boutique_rack';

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
  public furnitureColliders: CityBoxCollider[] = [];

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
  private hasSecondFloor = false;
  private stairBounds: { minX: number; maxX: number; minZ: number; maxZ: number; topY: number } | null = null;
  private upperFloorBounds: { minX: number; maxX: number; minZ: number; maxZ: number; topY: number } | null = null;
  public currentCondoFloor = 28;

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
    this.furnitureColliders = [];
    this.ceilingFanGroup = null;
    this.poolWaterMesh = null;
    this.rgbStripMat = null;
    this.warmLightRef = null;
    this.tvCanvas = null;
    this.tvTexRef = null;
    this.skylineTexRef = null;
    this.hasSecondFloor = false;
    this.stairBounds = null;
    this.upperFloorBounds = null;
    this.currentSignature = '';
  }

  public rebuild(
    tier: PropertyTier,
    furnitureOwned: string[],
    pcTier = 0,
    placedFurniture: PlacedFurnitureItem[] = [],
    selectedPlacedId: string | null = null
  ) {
    const placedSig = placedFurniture
      .map((p) => `${p.id}:${p.kind}:${p.x.toFixed(1)},${p.z.toFixed(1)},${p.rotationDeg}`)
      .join(';');
    const signature = `${tier}|pc:${pcTier}|sel:${selectedPlacedId ?? ''}|${[...furnitureOwned].sort().join(',')}|${placedSig}`;
    if (signature === this.currentSignature) return;
    this.dispose();
    this.currentSignature = signature;
    const myBuild = ++this.buildVersion;

    const t = this.localTracker;
    const layout = computeHomeInteriorLayout(tier);
    const {
      roomW,
      roomD,
      wallH,
      isMansion,
      isGrand,
      isMedium,
      hasSecondFloor,
    } = layout;
    this.hasSecondFloor = hasSecondFloor;
    this.stairBounds = layout.stairBounds
      ? {
          minX: layout.stairBounds.minX,
          maxX: layout.stairBounds.maxX,
          minZ: layout.stairBounds.minZ,
          maxZ: layout.stairBounds.maxZ,
          topY: layout.stairBounds.topY,
        }
      : null;
    this.upperFloorBounds = layout.upperFloorBounds
      ? {
          minX: layout.upperFloorBounds.minX,
          maxX: layout.upperFloorBounds.maxX,
          minZ: layout.upperFloorBounds.minZ,
          maxZ: layout.upperFloorBounds.maxZ,
          topY: layout.upperFloorBounds.topY,
        }
      : null;

    // Spawn inside clear entrance foyer facing the lounge
    this.bounds = {
      minX: -roomW / 2 + 1.1,
      maxX: roomW / 2 - 1.1,
      minZ: -roomD / 2 + 1.1,
      maxZ: roomD / 2 - 1.1,
      spawnX: layout.spawnX,
      spawnZ: layout.spawnZ,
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
        floorMat.roughness = 1.0;
        floorMat.needsUpdate = true;
      });
    }

    // Warm Architectural Candela Lighting under Three.js decay=2 (with crisp room shadows)
    const warmLight = new THREE.PointLight(0xfff1dc, 115, roomW * 2.1, 1.85);
    warmLight.position.set(0, wallH - 0.5, 0.5);
    warmLight.castShadow = true;
    warmLight.shadow.mapSize.set(1024, 1024);
    warmLight.shadow.bias = -0.0014;
    this.root.add(warmLight);
    this.warmLightRef = warmLight;

    const fillLight = new THREE.PointLight(0x93c5fd, 46, roomW * 1.8, 1.85);
    fillLight.position.set(0, wallH - 0.8, -roomD / 2 + 2.5);
    this.root.add(fillLight);

    if (layout.poolBox) {
      const poolLight = new THREE.PointLight(0x22d3ee, 68, 24, 1.85);
      poolLight.position.set(layout.poolBox.cx, 2.6, layout.poolBox.cz);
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

    // 4th Front Wall framing the entrance doorway + full architectural Ceiling slab
    const entryDoorW = 2.8;
    const leftFrontW = Math.max(0.6, layout.doorX - entryDoorW / 2 - -roomW / 2);
    const rightFrontW = Math.max(0.6, roomW / 2 - (layout.doorX + entryDoorW / 2));
    const frontWallL = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(leftFrontW, wallH, 0.35)), wallMat);
    frontWallL.position.set(-roomW / 2 + leftFrontW / 2, wallH / 2, roomD / 2);
    const frontWallR = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(rightFrontW, wallH, 0.35)), wallMat);
    frontWallR.position.set(roomW / 2 - rightFrontW / 2, wallH / 2, roomD / 2);
    const lintelH = Math.max(0.4, wallH - 2.65);
    const frontLintel = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(entryDoorW + 0.1, lintelH, 0.35)), wallMat);
    frontLintel.position.set(layout.doorX, 2.65 + lintelH / 2, roomD / 2);
    const entryFrame = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(entryDoorW + 0.14, 0.14, 0.42)), accentTrimMat);
    entryFrame.position.set(layout.doorX, 2.65, roomD / 2 - 0.02);

    const ceiling = new THREE.Mesh(
      t.trackGeo(new THREE.PlaneGeometry(roomW, roomD)),
      t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1a2232, roughness: 0.88 }))
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = wallH;

    const trimBar = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(roomW - 0.4, 0.1, 0.12)), accentTrimMat);
    trimBar.position.set(0, wallH - 0.22, -roomD / 2 + 0.22);
    const baseBack = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(roomW, 0.16, 0.42)), baseboardMat);
    baseBack.position.set(0, 0.08, -roomD / 2 + 0.04);
    this.root.add(
      backWall,
      leftWall,
      rightWall,
      frontWallL,
      frontWallR,
      frontLintel,
      entryFrame,
      ceiling,
      trimBar,
      baseBack
    );

    // =========================================================================
    // ARCHITECTURAL MULTI-ROOM PARTITIONS (Non-overlapping back-wing partitions)
    // =========================================================================
    const partitionMat = t.trackMat(
      new THREE.MeshStandardMaterial({ color: isGrand ? 0x263245 : 0x334155, roughness: 0.72 })
    );
    const glassPartMat = t.trackMat(
      new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.34, roughness: 0.12 })
    );
    const addSolidPartition = (cx: number, cz: number, w: number, d: number, h = wallH * 0.86, isGlass = false) => {
      const m = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(w, h, d)), isGlass ? glassPartMat : partitionMat);
      m.position.set(cx, h / 2, cz);
      m.castShadow = !isGlass;
      m.receiveShadow = true;
      this.root.add(m);
    };

    if (layout.partWestX !== null) {
      addSolidPartition(layout.partWestX, -roomD / 2 + layout.partWestBackD / 2, 0.26, layout.partWestBackD);
    }
    if (layout.partEastX !== null) {
      addSolidPartition(layout.partEastX, -roomD / 2 + layout.partEastBackD / 2, 0.22, layout.partEastBackD, wallH * 0.82, true);
    }

    // CONDO / LUXURY CONDO: WORKING GLASS ELEVATOR BOOTH (FL 01 LOBBY <-> FL 28 PENTHOUSE)
    if (layout.elevatorX !== null && layout.elevatorZ !== null) {
      const elevCab = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.6, 3.0, 2.2)), glassPartMat);
      elevCab.position.set(layout.elevatorX, 1.5, layout.elevatorZ);
      const elevTrim = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.75, 0.25, 2.35)), accentTrimMat);
      elevTrim.position.set(layout.elevatorX, 3.08, layout.elevatorZ);
      this.root.add(elevCab, elevTrim);
      this.hotspots.push({
        action: 'elevator',
        labelTh: `🛗 ลิฟต์คอนโด (ตอนนี้ชั้น ${this.currentCondoFloor} · กด E ขึ้น/ลงชั้น ล็อบบี้ ↔ เพนท์เฮาส์)`,
        x: layout.elevatorX + 1.7,
        z: layout.elevatorZ,
        radius: 2.3,
      });
    }

    // APARTMENT / VILLA / MANSION: REAL 2-STORY WALKABLE STAIRCASE + 2ND FLOOR MEZZANINE GALLERY!
    if (layout.stairBounds && layout.upperFloorBounds) {
      const sb = layout.stairBounds;
      const ub = layout.upperFloorBounds;
      const steps = 11;
      const stepD = Math.abs(sb.stairStartZ - sb.stairEndZ) / steps;
      const stepMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x78553a, roughness: 0.48 }));
      for (let s = 0; s < steps; s++) {
        const sy = ((s + 1) / steps) * sb.topY;
        const sz = sb.stairStartZ - s * stepD;
        const tread = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.95, 0.16, stepD + 0.06)), stepMat);
        tread.position.set(sb.stairX, sy - 0.08, sz);
        tread.castShadow = true;
        tread.receiveShadow = true;
        this.root.add(tread);
      }
      // 2nd Floor Overlook Mezzanine Deck along NE back wing
      const deck = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(ub.upperW, 0.22, ub.upperD)), stepMat);
      deck.position.set(ub.upperCenterX, ub.topY - 0.11, ub.upperCenterZ);
      deck.receiveShadow = true;
      // Glass safety balustrade along South mezzanine edge leaving clear opening at stair top
      const railW = Math.max(1.2, ub.upperW - 2.3);
      const rail = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(railW, 0.95, 0.08)), glassPartMat);
      rail.position.set(ub.upperCenterX - 1.1, ub.topY + 0.48, ub.upperCenterZ + ub.upperD / 2 - 0.08);
      const upChair = new THREE.Mesh(
        t.trackGeo(new THREE.BoxGeometry(1.35, 0.72, 1.1)),
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.72 }))
      );
      upChair.position.set(ub.upperCenterX - 1.0, ub.topY + 0.36, ub.upperCenterZ);
      this.root.add(deck, rail, upChair);
    }

    // Panoramic Miami–Bangkok Sunset Window on Back Wall + Static 3D Aluminum Frame & Vertical Mullions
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
    const panW = roomW * 0.46;
    const panH = Math.min(2.6, wallH * 0.46);
    const panY = wallH * 0.56;
    const panoramicWindow = new THREE.Mesh(
      t.trackGeo(new THREE.BoxGeometry(panW, panH, 0.12)),
      windowMat
    );
    panoramicWindow.position.set(0, panY, -roomD / 2 + 0.19);
    const mullionFrameMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.32, metalness: 0.72 }));
    const frameH = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(panW + 0.14, 0.08, 0.08)), mullionFrameMat);
    const frameTop = frameH.clone();
    frameTop.position.set(0, panY + panH / 2, -roomD / 2 + 0.27);
    const frameBot = frameH.clone();
    frameBot.position.set(0, panY - panH / 2, -roomD / 2 + 0.27);
    const frameVGeo = t.trackGeo(new THREE.BoxGeometry(0.08, panH + 0.08, 0.08));
    for (const fx of [-panW / 2, -panW / 6, panW / 6, panW / 2]) {
      const mBar = new THREE.Mesh(frameVGeo, mullionFrameMat);
      mBar.position.set(fx, panY, -roomD / 2 + 0.27);
      this.root.add(mBar);
    }
    this.root.add(panoramicWindow, frameTop, frameBot);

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

    const addSpotMarker = (_x: number, _z: number, _colorHex: number) => {
      // Floor neon rings omitted; proximity hotspots handle interactive prompts cleanly.
    };

    const addIndoorPlant = (x: number, z: number) => {
      const pot = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.24, 0.18, 0.44, 10)), marbleTopMat);
      pot.position.set(x, 0.22, z);
      const foliage = new THREE.Mesh(t.trackGeo(new THREE.DodecahedronGeometry(0.38, 0)), leafMat);
      foliage.position.set(x, 0.74, z);
      foliage.scale.set(1, 1.35, 1);
      this.root.add(pot, foliage);
    };

    // --- 1. LIVING ROOM ZONE ---
    const { livingX, livingZ, bedX, bedZ, bedW, kitX, kitZ, kitCounterW, fridgeW, closetX, closetZ, deskX, deskZ, bathX, bathZ } =
      layout;

    const rug = new THREE.Mesh(t.trackGeo(new THREE.PlaneGeometry(5.2, 3.8)), rugMat);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(livingX, 0.014, livingZ);
    this.root.add(rug);

    const sofaBase = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(3.1, 0.46, 1.04)), sofaMat);
    sofaBase.position.set(livingX, 0.23, livingZ + 1.25);
    const sofaBack = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(3.1, 0.76, 0.24)), sofaMat);
    sofaBack.position.set(livingX, 0.62, livingZ + 1.66);
    const armLeft = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.24, 0.62, 1.04)), sofaMat);
    armLeft.position.set(livingX - 1.48, 0.34, livingZ + 1.25);
    const armRight = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.24, 0.62, 1.04)), sofaMat);
    armRight.position.set(livingX + 1.48, 0.34, livingZ + 1.25);
    const cushion1 = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.45, 0.32, 0.16)), accentPillowMat);
    cushion1.position.set(livingX - 0.92, 0.6, livingZ + 1.45);
    const cushion2 = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.45, 0.32, 0.16)), pillowMat);
    cushion2.position.set(livingX + 0.92, 0.6, livingZ + 1.45);
    this.root.add(sofaBase, sofaBack, armLeft, armRight, cushion1, cushion2);

    if (isMedium || isGrand || furnitureOwned.includes('furn_sofa_lux')) {
      const sofaSide = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.95, 0.46, 2.0)), sofaMat);
      sofaSide.position.set(livingX - 1.12, 0.23, livingZ + 0.25);
      this.root.add(sofaSide);
    }

    const coffeeTable = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.7, 0.32, 0.9)), woodMat);
    coffeeTable.position.set(livingX + 0.2, 0.16, livingZ - 0.1);
    const coffeeTop = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.76, 0.05, 0.94)), marbleTopMat);
    coffeeTop.position.set(livingX + 0.2, 0.34, livingZ - 0.1);

    const tvStand = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.8, 0.52, 0.56)), darkMetalMat);
    tvStand.position.set(livingX + 0.1, 0.26, livingZ - 1.8);
    const tvW = furnitureOwned.includes('furn_tv_oled') ? 2.55 : 1.75;
    const tvH = furnitureOwned.includes('furn_tv_oled') ? 1.34 : 0.98;
    const tvBezel = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(tvW + 0.12, tvH + 0.12, 0.08)), darkMetalMat);
    tvBezel.position.set(livingX + 0.1, 0.6 + tvH / 2, livingZ - 1.82);
    const tvPanel = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(tvW, tvH, 0.04)), screenMat);
    tvPanel.position.set(livingX + 0.1, 0.6 + tvH / 2, livingZ - 1.76);
    this.root.add(coffeeTable, coffeeTop, tvStand, tvBezel, tvPanel);

    // --- 2. MASTER BEDROOM ZONE ---
    const bedFrame = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(bedW, 0.38, 2.45)), woodMat);
    bedFrame.position.set(bedX, 0.19, bedZ);
    const mattress = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(bedW - 0.14, 0.26, 2.3)), mattressMat);
    mattress.position.set(bedX, 0.5, bedZ);
    const blanket = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(bedW - 0.08, 0.28, 1.42)), blanketMat);
    blanket.position.set(bedX, 0.52, bedZ + 0.44);
    const pillowL = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.65, 0.16, 0.42)), pillowMat);
    pillowL.position.set(bedX - bedW * 0.22, 0.69, bedZ - 0.82);
    const pillowR = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.65, 0.16, 0.42)), pillowMat);
    pillowR.position.set(bedX + bedW * 0.22, 0.69, bedZ - 0.82);
    const headboard = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(bedW + 0.22, 1.38, 0.18)), darkMetalMat);
    headboard.position.set(bedX, 0.69, bedZ - 1.24);

    const nightStand = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.56, 0.52, 0.52)), woodMat);
    nightStand.position.set(layout.nightstandX, 0.26, layout.nightstandZ);
    const lampShade = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.14, 0.22, 0.28, 12)), lampGlowMat);
    lampShade.position.set(layout.nightstandX, 0.78, layout.nightstandZ);
    this.root.add(bedFrame, mattress, blanket, pillowL, pillowR, headboard, nightStand, lampShade);

    addSpotMarker(bedX, bedZ + 1.85, 0x34d399);
    this.hotspots.push({ action: 'bed', labelTh: '🛏️ นอนพักข้ามวัน', x: bedX, z: bedZ + 1.85, radius: 2.3 });

    // --- 3. KITCHEN COUNTERTOP + STOVE + SMART FRIDGE ---
    const { kitCounterX, fridgeX } = layout;
    const counter = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(kitCounterW, 0.88, 0.86)), woodMat);
    counter.position.set(kitCounterX, 0.44, kitZ);
    const counterTop = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(kitCounterW + 0.06, 0.08, 0.92)), marbleTopMat);
    counterTop.position.set(kitCounterX, 0.92, kitZ);
    const stovePlate = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.85, 0.04, 0.55)), darkMetalMat);
    stovePlate.position.set(kitCounterX + 0.45, 0.97, kitZ);

    const fridge = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(fridgeW, 2.2, 0.88)), steelMat);
    fridge.position.set(fridgeX, 1.1, kitZ);
    const fridgeSeam = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.04, 2.1, 0.04)), darkMetalMat);
    fridgeSeam.position.set(fridgeX, 1.1, kitZ + 0.44);
    const dispenser = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.28, 0.36, 0.05)), darkMetalMat);
    dispenser.position.set(fridgeX - 0.21, 1.32, kitZ + 0.45);
    this.root.add(counter, counterTop, stovePlate, fridge, fridgeSeam, dispenser);

    if (isGrand || furnitureOwned.includes('furn_espresso')) {
      const espresso = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.55, 0.46, 0.45)), accentTrimMat);
      espresso.position.set(kitCounterX - 0.65, 1.18, kitZ);
      this.root.add(espresso);
    }

    addSpotMarker(kitX + 0.65, kitZ + 1.35, 0x38bdf8);
    this.hotspots.push({ action: 'fridge', labelTh: '🍜 ตู้เย็น & สั่งอาหาร', x: kitX + 0.65, z: kitZ + 1.35, radius: 2.3 });

    // --- 4. WALK-IN CLOSET & STREAMING / WORK DESK ---
    const closetFrame = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.85, 2.35, 2.35)), darkMetalMat);
    closetFrame.position.set(closetX, 1.175, closetZ);
    const closetGlass = new THREE.Mesh(
      t.trackGeo(new THREE.BoxGeometry(0.1, 1.95, 2.05)),
      t.trackMat(new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 0.72 }))
    );
    closetGlass.position.set(closetX + 0.44, 1.175, closetZ);
    this.root.add(closetFrame, closetGlass);

    addSpotMarker(closetX + 1.35, closetZ, 0xc084fc);
    this.hotspots.push({ action: 'closet', labelTh: '🛍️ ตู้เสื้อผ้าแบรนด์เนม', x: closetX + 1.35, z: closetZ, radius: 2.2 });

    // Work / Streaming PC Desk + RGB Tower + Multi-Monitors scaling with pcTier (0..3)
    const desk = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.32, 0.76, 0.92)), woodMat);
    desk.position.set(deskX, 0.38, deskZ);
    const deskTop = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.38, 0.06, 0.96)), darkMetalMat);
    deskTop.position.set(deskX, 0.78, deskZ);
    this.rgbStripMat = t.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.5,
      })
    );
    const rgbBackStrip = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.32, 0.05, 0.05)), this.rgbStripMat);
    rgbBackStrip.position.set(deskX, 0.8, deskZ - 0.45);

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

    // Indoor Plants placed cleanly in open corners/foyer (never blocking bathroom!)
    addIndoorPlant(-roomW / 2 + 0.72, -roomD / 2 + 0.72);
    addIndoorPlant(layout.doorX + 1.85, roomD / 2 - 0.9);

    // --- 4B. DEDICATED ARCHITECTURAL BATHROOM SUITE ---
    const ceramicTileMat = t.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.24, metalness: 0.08 })
    );
    const bathPorcelainMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.14, metalness: 0.1 }));
    const showerGlassMat = t.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.34,
        roughness: 0.12,
        metalness: 0.05,
      })
    );
    const mirrorGlowMat = t.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: 0xbae6fd,
        emissiveIntensity: 0.85,
        roughness: 0.05,
        metalness: 0.9,
      })
    );

    const bathFloor = new THREE.Mesh(t.trackGeo(new THREE.PlaneGeometry(3.45, 3.05)), ceramicTileMat);
    bathFloor.rotation.x = -Math.PI / 2;
    bathFloor.position.set(bathX, 0.016, bathZ);
    this.root.add(bathFloor);

    const bathPartH = Math.min(wallH * 0.86, 3.4);
    const bathWallWest = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.18, bathPartH, 1.92)), wallMat);
    bathWallWest.position.set(bathX - 1.72, bathPartH / 2, bathZ + 0.55);
    const bathWallNorth = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.48, bathPartH, 0.16)), wallMat);
    bathWallNorth.position.set(bathX + 0.95, bathPartH / 2, bathZ - 1.52);
    this.root.add(bathWallWest, bathWallNorth);

    const showerTray = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.16, 0.08, 1.16)), bathPorcelainMat);
    showerTray.position.set(bathX + 1.0, 0.04, bathZ + 0.88);
    const showerGlassFront = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.14, 2.25, 0.04)), showerGlassMat);
    showerGlassFront.position.set(bathX + 1.0, 1.16, bathZ + 0.3);
    const showerGlassSide = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.04, 2.25, 1.14)), showerGlassMat);
    showerGlassSide.position.set(bathX + 0.42, 1.16, bathZ + 0.88);
    const showerPipe = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 2.15, 8)), steelMat);
    showerPipe.position.set(bathX + 1.48, 1.1, bathZ + 0.88);
    const showerHead = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 12)), steelMat);
    showerHead.position.set(bathX + 1.18, 2.16, bathZ + 0.88);
    this.root.add(showerTray, showerGlassFront, showerGlassSide, showerPipe, showerHead);

    const toiletBase = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.17, 0.14, 0.36, 12)), bathPorcelainMat);
    toiletBase.position.set(bathX - 0.45, 0.18, bathZ + 1.02);
    const toiletSeat = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.2, 0.17, 0.08, 12)), bathPorcelainMat);
    toiletSeat.position.set(bathX - 0.45, 0.39, bathZ + 0.98);
    const toiletTank = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.4, 0.46, 0.2)), bathPorcelainMat);
    toiletTank.position.set(bathX - 0.45, 0.56, bathZ + 1.24);
    this.root.add(toiletBase, toiletSeat, toiletTank);

    const vanityCab = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.62, 0.78, 1.08)), woodMat);
    vanityCab.position.set(bathX + 1.18, 0.39, bathZ - 0.62);
    const vanityTop = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.66, 0.06, 1.12)), marbleTopMat);
    vanityTop.position.set(bathX + 1.18, 0.81, bathZ - 0.62);
    const sinkBasin = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.24, 0.18, 0.1, 14)), bathPorcelainMat);
    sinkBasin.position.set(bathX + 1.14, 0.86, bathZ - 0.62);
    const faucetStem = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.025, 0.03, 0.22, 8)), steelMat);
    faucetStem.position.set(bathX + 1.38, 0.94, bathZ - 0.62);
    const ledMirror = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.05, 0.92, 0.9)), mirrorGlowMat);
    ledMirror.position.set(bathX + 1.48, 1.56, bathZ - 0.62);
    this.root.add(vanityCab, vanityTop, sinkBasin, faucetStem, ledMirror);

    addSpotMarker(bathX - 0.55, bathZ - 0.35, 0x38bdf8);
    this.hotspots.push({
      action: 'bath',
      labelTh: '🚿 ห้องน้ำ & อาบน้ำสดชื่น',
      x: bathX - 0.55,
      z: bathZ - 0.35,
      radius: 2.1,
    });

    // --- 5. GRAND LUXURY INDOOR SWIMMING POOL (Villa / Mansion / Luxury Condo) ---
    if (layout.poolBox) {
      const pb = layout.poolBox;
      const poolRim = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(pb.w, 0.22, pb.d)), marbleTopMat);
      poolRim.position.set(pb.cx, 0.11, pb.cz);
      const poolWater = new THREE.Mesh(
        t.trackGeo(new THREE.BoxGeometry(pb.w - 0.65, 0.25, pb.d - 0.65)),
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
      poolWater.position.set(pb.cx, 0.13, pb.cz);
      this.root.add(poolRim, poolWater);
      this.poolWaterMesh = poolWater;

      if (isMansion) {
        const colMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.15 }));
        for (const cx of layout.mansionPillarXs) {
          const pillar = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.34, 0.38, wallH, 14)), colMat);
          pillar.position.set(cx, wallH / 2, layout.mansionPillarZ);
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

    // Register static layout AABB colliders directly from single-source-of-truth computeHomeInteriorLayout
    const pushBoxCol = (cx: number, cz: number, hw: number, hd: number) => {
      this.furnitureColliders.push({ minX: cx - hw, maxX: cx + hw, minZ: cz - hd, maxZ: cz + hd });
    };
    for (const sc of layout.staticColliders) {
      this.furnitureColliders.push({ minX: sc.minX, maxX: sc.maxX, minZ: sc.minZ, maxZ: sc.maxZ });
    }

    // --- 5B. SIMS BUILD & BUY USER-PLACED 3D FURNITURE ---
    const safeMetalMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.28, metalness: 0.88 }));
    const gymMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.72 }));
    const ceramicMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.16, metalness: 0.1 }));
    const selectRingMat = t.trackMat(
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
    );

    for (const item of placedFurniture) {
      const fg = new THREE.Group();
      fg.position.set(item.x, 0, item.z);
      fg.rotation.y = (item.rotationDeg * Math.PI) / 180;
      let hw = 0.65;
      let hd = 0.65;

      if (item.kind === 'hidden_safe') {
        const body = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.85, 1.05, 0.72)), safeMetalMat);
        body.position.y = 0.525;
        const dial = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12)), accentTrimMat);
        dial.rotation.x = Math.PI / 2;
        dial.position.set(0, 0.58, 0.37);
        fg.add(body, dial);
        hw = 0.45;
        hd = 0.4;
        const safeOff = rotateLocalOffset(0, 0.9, item.rotationDeg);
        addSpotMarker(item.x + safeOff.x, item.z + safeOff.z, 0xfacc15);
        this.hotspots.push({ action: 'safe', labelTh: '🔐 ตู้เซฟลับเก็บเงินสด', x: item.x + safeOff.x, z: item.z + safeOff.z, radius: 1.9 });
      } else if (item.kind === 'cctv_system') {
        const post = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 2.3, 8)), darkMetalMat);
        post.position.y = 1.15;
        const camBody = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.24, 0.18, 0.36)), steelMat);
        camBody.position.set(0, 2.28, 0.12);
        const led = new THREE.Mesh(
          t.trackGeo(new THREE.SphereGeometry(0.045, 8, 8)),
          t.trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.2 }))
        );
        led.position.set(0.08, 2.3, 0.31);
        fg.add(post, camBody, led);
        hw = 0.25;
        hd = 0.25;
      } else if (item.kind === 'gym_rack') {
        for (const px of [-0.65, 0.65]) {
          const upright = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.1, 2.1, 0.1)), gymMat);
          upright.position.set(px, 1.05, 0);
          fg.add(upright);
        }
        const bar = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 8)), steelMat);
        bar.rotation.z = Math.PI / 2;
        bar.position.y = 1.35;
        const bench = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.45, 0.42, 1.25)), darkMetalMat);
        bench.position.set(0, 0.21, 0.2);
        fg.add(bar, bench);
        hw = 0.78;
        hd = 0.65;
        const gymOff = rotateLocalOffset(0, 1.1, item.rotationDeg);
        addSpotMarker(item.x + gymOff.x, item.z + gymOff.z, 0x34d399);
        this.hotspots.push({ action: 'gym', labelTh: '🏋️ เวทเทรนนิ่งเพิ่มฟิตเนส', x: item.x + gymOff.x, z: item.z + gymOff.z, radius: 1.9 });
      } else if (item.kind === 'bathtub_spa') {
        const tub = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.75, 0.62, 0.95)), ceramicMat);
        tub.position.y = 0.31;
        const water = new THREE.Mesh(
          t.trackGeo(new THREE.PlaneGeometry(1.5, 0.72)),
          t.trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45 }))
        );
        water.rotation.x = -Math.PI / 2;
        water.position.y = 0.63;
        fg.add(tub, water);
        hw = 0.88;
        hd = 0.48;
        const bathOff = rotateLocalOffset(0, 1.0, item.rotationDeg);
        addSpotMarker(item.x + bathOff.x, item.z + bathOff.z, 0x38bdf8);
        this.hotspots.push({ action: 'bath', labelTh: '🛁 แช่อ่างสปา & อาบน้ำ', x: item.x + bathOff.x, z: item.z + bathOff.z, radius: 1.9 });
      } else if (item.kind === 'dining_table') {
        const top = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.65, 0.08, 0.95)), woodMat);
        top.position.y = 0.76;
        const base = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.38, 0.74, 0.38)), darkMetalMat);
        base.position.y = 0.37;
        fg.add(top, base);
        hw = 0.84;
        hd = 0.48;
        const diningOff = rotateLocalOffset(0, 1.0, item.rotationDeg);
        addSpotMarker(item.x + diningOff.x, item.z + diningOff.z, 0xfbbf24);
        this.hotspots.push({ action: 'dining', labelTh: '🍽️ นั่งทานอาหารที่โต๊ะ', x: item.x + diningOff.x, z: item.z + diningOff.z, radius: 1.9 });
      } else if (item.kind === 'stove_pro') {
        const stove = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.1, 0.9, 0.76)), steelMat);
        stove.position.y = 0.45;
        const burner = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.92, 0.05, 0.56)), darkMetalMat);
        burner.position.y = 0.92;
        fg.add(stove, burner);
        hw = 0.56;
        hd = 0.4;
        const stoveOff = rotateLocalOffset(0, 0.95, item.rotationDeg);
        addSpotMarker(item.x + stoveOff.x, item.z + stoveOff.z, 0xf97316);
        this.hotspots.push({ action: 'stove', labelTh: '🍳 เตาทำอาหารเชฟ', x: item.x + stoveOff.x, z: item.z + stoveOff.z, radius: 1.9 });
      } else if (item.kind === 'plant_palm') {
        const pot = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.28, 0.22, 0.48, 10)), marbleTopMat);
        pot.position.y = 0.24;
        const leaves = new THREE.Mesh(t.trackGeo(new THREE.DodecahedronGeometry(0.48, 0)), leafMat);
        leaves.position.y = 0.92;
        leaves.scale.set(1, 1.45, 1);
        fg.add(pot, leaves);
        hw = 0.35;
        hd = 0.35;
      } else if (item.kind === 'sofa_lounge') {
        const sBase = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.1, 0.36, 0.9)), sofaMat);
        sBase.position.y = 0.22;
        const sBack = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.1, 0.55, 0.2)), sofaMat);
        sBack.position.set(0, 0.55, -0.36);
        const sArmL = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.18, 0.48, 0.9)), sofaMat);
        sArmL.position.set(-0.96, 0.34, 0);
        const sArmR = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.18, 0.48, 0.9)), sofaMat);
        sArmR.position.set(0.96, 0.34, 0);
        const csh1 = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.42, 0.26, 0.14)), accentPillowMat);
        csh1.position.set(-0.52, 0.52, -0.22);
        const csh2 = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.42, 0.26, 0.14)), pillowMat);
        csh2.position.set(0.52, 0.52, -0.22);
        fg.add(sBase, sBack, sArmL, sArmR, csh1, csh2);
        hw = 1.08;
        hd = 0.48;
        const sofaOff = rotateLocalOffset(0, 1.05, item.rotationDeg);
        addSpotMarker(item.x + sofaOff.x, item.z + sofaOff.z, 0xa855f7);
        this.hotspots.push({ action: 'sofa', labelTh: '🛋️ นั่งพักโซฟา (+ความสบาย)', x: item.x + sofaOff.x, z: item.z + sofaOff.z, radius: 1.9 });
      } else if (item.kind === 'bed_modern') {
        const bFrame = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.85, 0.28, 2.2)), woodMat);
        bFrame.position.y = 0.14;
        const bHead = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.96, 1.1, 0.16)), darkMetalMat);
        bHead.position.set(0, 0.55, -1.04);
        const bMatt = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.74, 0.22, 2.04)), mattressMat);
        bMatt.position.y = 0.38;
        const bBlanket = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.78, 0.23, 1.25)), blanketMat);
        bBlanket.position.set(0, 0.4, 0.36);
        const p1 = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.55, 0.14, 0.36)), pillowMat);
        p1.position.set(-0.42, 0.54, -0.72);
        const p2 = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.55, 0.14, 0.36)), pillowMat);
        p2.position.set(0.42, 0.54, -0.72);
        fg.add(bFrame, bHead, bMatt, bBlanket, p1, p2);
        hw = 0.96;
        hd = 1.12;
        const bedOff = rotateLocalOffset(0, 1.45, item.rotationDeg);
        addSpotMarker(item.x + bedOff.x, item.z + bedOff.z, 0x34d399);
        this.hotspots.push({ action: 'bed', labelTh: '🛏️ เตียงนอนเสริม (พักผ่อน)', x: item.x + bedOff.x, z: item.z + bedOff.z, radius: 1.9 });
      } else if (item.kind === 'pc_desk') {
        const dTop = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.75, 0.06, 0.85)), darkMetalMat);
        dTop.position.y = 0.76;
        const dLegL = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.08, 0.74, 0.78)), woodMat);
        dLegL.position.set(-0.8, 0.37, 0);
        const dLegR = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.08, 0.74, 0.78)), woodMat);
        dLegR.position.set(0.8, 0.37, 0);
        const monL = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.74, 0.44, 0.04)), screenMat);
        monL.position.set(-0.36, 1.08, -0.18);
        monL.rotation.y = 0.18;
        const monR = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.74, 0.44, 0.04)), screenMat);
        monR.position.set(0.36, 1.08, -0.18);
        monR.rotation.y = -0.18;
        const tower = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.24, 0.48, 0.46)), darkMetalMat);
        tower.position.set(0.68, 1.03, 0.06);
        const rgb = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.03, 0.4, 0.36)), this.rgbStripMat);
        rgb.position.set(0.55, 1.03, 0.06);
        fg.add(dTop, dLegL, dLegR, monL, monR, tower, rgb);
        hw = 0.9;
        hd = 0.45;
        const pcOff = rotateLocalOffset(0, 1.0, item.rotationDeg);
        addSpotMarker(item.x + pcOff.x, item.z + pcOff.z, 0xfbbf24);
        this.hotspots.push({ action: 'pc', labelTh: '💻 โต๊ะคอมเสริม (เปิด BangkokOS)', x: item.x + pcOff.x, z: item.z + pcOff.z, radius: 1.9 });
      } else if (item.kind === 'fridge_smart') {
        const body = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.05, 2.05, 0.84)), steelMat);
        body.position.y = 1.025;
        const seam = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.03, 1.98, 0.04)), darkMetalMat);
        seam.position.set(0, 1.025, 0.42);
        const disp = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.28, 0.42, 0.05)), screenMat);
        disp.position.set(-0.24, 1.32, 0.43);
        const handleL = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.03, 0.65, 0.05)), darkMetalMat);
        handleL.position.set(-0.08, 1.2, 0.45);
        const handleR = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.03, 0.65, 0.05)), darkMetalMat);
        handleR.position.set(0.08, 1.2, 0.45);
        fg.add(body, seam, disp, handleL, handleR);
        hw = 0.56;
        hd = 0.44;
        const fridgeOff = rotateLocalOffset(0, 1.0, item.rotationDeg);
        addSpotMarker(item.x + fridgeOff.x, item.z + fridgeOff.z, 0x38bdf8);
        this.hotspots.push({ action: 'fridge', labelTh: '❄️ ตู้เย็นอัจฉริยะ', x: item.x + fridgeOff.x, z: item.z + fridgeOff.z, radius: 1.9 });
      } else {
        const consoleBox = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.15, 0.42, 0.48)), darkMetalMat);
        consoleBox.position.y = 0.21;
        const soundbar = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.35, 0.09, 0.14)), steelMat);
        soundbar.position.set(0, 0.47, 0.12);
        const bezel = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.05, 1.15, 0.06)), darkMetalMat);
        bezel.position.set(0, 1.12, -0.06);
        const panel = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.94, 1.05, 0.03)), screenMat);
        panel.position.set(0, 1.12, -0.02);
        fg.add(consoleBox, soundbar, bezel, panel);
        hw = 1.08;
        hd = 0.28;
        const tvOff = rotateLocalOffset(0, 1.05, item.rotationDeg);
        addSpotMarker(item.x + tvOff.x, item.z + tvOff.z, 0x38bdf8);
        this.hotspots.push({ action: 'tv', labelTh: '📺 ดูหนัง 4K OLED (+ความสนุก)', x: item.x + tvOff.x, z: item.z + tvOff.z, radius: 1.9 });
      }

      if (selectedPlacedId === item.id) {
        const selRing = new THREE.Mesh(t.trackGeo(new THREE.RingGeometry(0.85, 1.05, 28)), selectRingMat);
        selRing.rotation.x = -Math.PI / 2;
        selRing.position.y = 0.04;
        fg.add(selRing);
      }

      this.root.add(fg);
      const rot90 = item.rotationDeg % 180 !== 0;
      pushBoxCol(item.x, item.z, rot90 ? hd : hw, rot90 ? hw : hd);
    }

    // --- 6. FRONT EXIT DOOR BACK TO 3D CITY ---
    const { doorX, doorZ } = layout;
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

      const roomSpanX = this.bounds.maxX - this.bounds.minX;
      if (roomSpanX > 9.5) {
        const loungeChair = normalizeGltfRoot(loaded.root.clone(true), 0.92, 'height');
        const lcX = THREE.MathUtils.clamp(livingX + 2.1, this.bounds.minX + 0.6, this.bounds.maxX - 0.6);
        const lcZ = THREE.MathUtils.clamp(livingZ + 0.15, this.bounds.minZ + 0.6, this.bounds.maxZ - 0.6);
        loungeChair.position.set(lcX, 0, lcZ);
        loungeChair.rotation.y = -Math.PI * 0.68;
        loungeChair.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        this.root.add(loungeChair);
      }
    });

    // Boombox seated cleanly on coffee table clear of TV bezel
    void assetLibrary.cloneModel('boombox', false).then((loaded) => {
      if (!loaded || this.buildVersion !== myBuild) return;
      const speaker = normalizeGltfRoot(loaded.root, 0.48, 'length');
      const spX = THREE.MathUtils.clamp(livingX + 0.62, this.bounds.minX + 0.5, this.bounds.maxX - 0.5);
      const spZ = THREE.MathUtils.clamp(livingZ - 0.1, this.bounds.minZ + 0.5, this.bounds.maxZ - 0.5);
      speaker.position.set(spX, 0.365, spZ);
      speaker.rotation.y = -0.35;
      speaker.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      this.root.add(speaker);
    });

    // Barn lamp mounted flush as an architectural wall sconce flanking back wall
    void assetLibrary.cloneModel('barn_lamp', false).then((loaded) => {
      if (!loaded || this.buildVersion !== myBuild) return;
      const lamp = normalizeGltfRoot(loaded.root, 0.44, 'height');
      lamp.position.set(deskX - 1.38, 2.05, -roomD / 2 + 0.26);
      lamp.rotation.y = 0;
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
      this.warmLightRef.intensity = 112 + Math.sin(nowSec * 2.8) * 3.5;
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

  public getFloorHeightAt(x: number, z: number, currentY = 0): number {
    if (!this.hasSecondFloor) return 0;
    if (this.stairBounds) {
      const sb = this.stairBounds;
      if (x >= sb.minX && x <= sb.maxX && z >= sb.minZ - 0.3 && z <= sb.maxZ + 0.3) {
        const t = THREE.MathUtils.clamp((sb.maxZ - z) / Math.max(0.5, sb.maxZ - sb.minZ), 0, 1);
        return t * sb.topY;
      }
    }
    if (this.upperFloorBounds && currentY >= 1.35) {
      const ub = this.upperFloorBounds;
      if (x >= ub.minX && x <= ub.maxX && z >= ub.minZ && z <= ub.maxZ) {
        return ub.topY;
      }
    }
    return 0;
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
