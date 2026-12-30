import * as THREE from 'three';
import { assetLibrary } from './assetLibrary';
import { loadInteriorGlbInstances, loadSharedPropInstances } from './propAssetCache';
import type { CityBoxCollider } from './cityCollisions';
import type { HouseDecorThemeId, PlacedFurnitureItem, WeatherType } from '../types/game';

/**
 * Truly Realistic Multi-Wing 2-Story Architectural House Builder.
 * Replaces the old single-box divider layout with genuine asymmetric L-shaped multi-wing
 * architecture: outdoor front yard, driveway & carport, animated hinged front/bedroom/bathroom
 * doors, double-height living room with real transparent glass windows looking out onto a 3D
 * neighborhood garden, recessed kitchen wing, tiled walk-in shower bathroom, real 16-step oak
 * staircase to a full walled 2nd floor, home office, and outdoor 2nd-floor balcony!
 */

export interface HouseInteractiveZone {
  id: string;
  labelTh: string;
  action: 'sleep' | 'computer' | 'cook' | 'shower' | 'tv_relax' | 'exit_home';
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface AnimatedHingedDoor {
  pivot: THREE.Group;
  x: number;
  y: number;
  z: number;
  maxAngle: number;
  currentAngle: number;
}

export type HouseArchetype =
  | 'dorm_studio'
  | 'apt_1br'
  | 'condo'
  | 'condo_sathorn'
  | 'penthouse_sky'
  | 'penthouse_duplex'
  | 'townhome_2f'
  | 'suburban_house'
  | 'pool_villa'
  | 'hillside_mansion'
  | 'mega_estate';

export class RealisticArchitecturalHouse {
  public readonly root = new THREE.Group();
  public colliders: CityBoxCollider[] = [];
  private baseColliders: CityBoxCollider[] = [];
  private furnitureColliders: CityBoxCollider[] = [];
  public interactiveZones: HouseInteractiveZone[] = [];
  public bounds = { minX: -12, maxX: 12, minZ: -11, maxZ: 15 };
  public readonly secondFloorY = 3.6;
  public hasSecondFloor = true;
  public isHighRise = false;
  public floorLabelTh = 'ชั้น 1–2';
  public spawnPoint = { x: -1.45, y: 0, z: 4.35, heading: Math.PI };
  private activeArchetype: HouseArchetype = 'suburban_house';

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];
  private doors: AnimatedHingedDoor[] = [];
  private ceilingFan: THREE.Group | null = null;
  private skyBackdropMat: THREE.MeshBasicMaterial | null = null;
  private poolWaterMesh: THREE.Mesh | null = null;
  private themeWallMat: THREE.MeshStandardMaterial | null = null;
  private themeAccentMat: THREE.MeshStandardMaterial | null = null;
  private themeFloorMat: THREE.MeshStandardMaterial | null = null;
  private currentThemeId: HouseDecorThemeId = 'warm_oak';
  private furnitureGroup = new THREE.Group();
  private buildSeq = 0;

  constructor() {
    this.root.visible = false;
    this.root.add(this.furnitureGroup);
  }

  public applyTheme(themeId: HouseDecorThemeId) {
    this.currentThemeId = themeId;
    const palette: Record<
      HouseDecorThemeId,
      { wall: number; wallRough: number; accent: number; accentRough: number; floorTint: number; floorRough: number }
    > = {
      warm_oak: { wall: 0xf4f0e8, wallRough: 0.85, accent: 0x3b444f, accentRough: 0.72, floorTint: 0xffffff, floorRough: 0.56 },
      dark_marble: { wall: 0x1f2937, wallRough: 0.38, accent: 0xb45309, accentRough: 0.34, floorTint: 0x64748b, floorRough: 0.24 },
      cyber_neon: { wall: 0x0f172a, wallRough: 0.52, accent: 0x0284c7, accentRough: 0.3, floorTint: 0x334155, floorRough: 0.32 },
      muji_minimal: { wall: 0xfbf8f1, wallRough: 0.92, accent: 0xc8b292, accentRough: 0.84, floorTint: 0xf3e8d6, floorRough: 0.68 },
    };
    const p = palette[themeId];
    if (this.themeWallMat) {
      this.themeWallMat.color.setHex(p.wall);
      this.themeWallMat.roughness = p.wallRough;
      this.themeWallMat.needsUpdate = true;
    }
    if (this.themeAccentMat) {
      this.themeAccentMat.color.setHex(p.accent);
      this.themeAccentMat.roughness = p.accentRough;
      this.themeAccentMat.needsUpdate = true;
    }
    if (this.themeFloorMat) {
      this.themeFloorMat.color.setHex(p.floorTint);
      this.themeFloorMat.roughness = p.floorRough;
      this.themeFloorMat.needsUpdate = true;
    }
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private makeWoodPlankTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#c49a6c';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? '#b88b5a' : '#cc9f70';
      ctx.fillRect(0, y, 512, 30);
      ctx.fillStyle = '#8b633c';
      ctx.fillRect(0, y + 30, 512, 2);
      const jointX = ((y * 7) % 380) + 60;
      ctx.fillRect(jointX, y, 2, 32);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    this.textures.push(tex);
    return tex;
  }

  private makeCeramicTileTexture(baseHex: string, groutHex: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = groutHex;
    ctx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    this.textures.push(tex);
    return tex;
  }

  public rebuild(
    propertyTier: HouseArchetype,
    placedFurniture: PlacedFurnitureItem[] = []
  ) {
    // Clean previous house meshes
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.geometries = [];
    this.materials = [];
    this.textures = [];
    this.colliders = [];
    this.baseColliders = [];
    this.furnitureColliders = [];
    this.interactiveZones = [];
    this.doors = [];
    this.ceilingFan = null;
    this.poolWaterMesh = null;
    this.themeWallMat = null;
    this.themeAccentMat = null;
    this.themeFloorMat = null;
    this.furnitureGroup = new THREE.Group();
    this.root.add(this.furnitureGroup);

    const buildSeq = ++this.buildSeq;
    this.activeArchetype = propertyTier;
    const isHighRiseUnit =
      propertyTier === 'dorm_studio' ||
      propertyTier === 'apt_1br' ||
      propertyTier === 'condo' ||
      propertyTier === 'condo_sathorn' ||
      propertyTier === 'penthouse_sky' ||
      propertyTier === 'penthouse_duplex';
    this.isHighRise = isHighRiseUnit;
    const hasSecondFloor = !isHighRiseUnit || propertyTier === 'penthouse_duplex';
    this.hasSecondFloor = hasSecondFloor;
    const hasPool =
      propertyTier === 'pool_villa' ||
      propertyTier === 'hillside_mansion' ||
      propertyTier === 'mega_estate' ||
      propertyTier === 'penthouse_sky' ||
      propertyTier === 'penthouse_duplex';
    this.spawnPoint = { x: -1.45, y: 0, z: 4.35, heading: Math.PI };
    this.floorLabelTh =
      propertyTier === 'dorm_studio'
        ? 'ชั้น 4 · สตูดิโอ'
        : propertyTier === 'apt_1br'
        ? 'ชั้น 10 · 1 ห้องนอน'
        : propertyTier === 'condo'
        ? 'ชั้น 24 · วิวอโศก'
        : propertyTier === 'condo_sathorn'
        ? 'ชั้น 34 · วิวสาทร–มหานคร'
        : propertyTier === 'penthouse_sky'
        ? 'ชั้น 48 · เพนต์เฮาส์แม่น้ำ'
        : propertyTier === 'penthouse_duplex'
        ? 'ชั้น 58–59 · ดูเพล็กซ์เพนต์เฮาส์'
        : propertyTier === 'townhome_2f'
        ? 'ทาวน์โฮม 2 ชั้น'
        : propertyTier === 'suburban_house'
        ? 'บ้านเดี่ยว 2 ชั้น'
        : propertyTier === 'pool_villa'
        ? 'พูลวิลล่า 2 ชั้น'
        : propertyTier === 'mega_estate'
        ? 'เมกะคฤหาสน์'
        : 'คฤหาสน์ 2 ชั้น';

    const woodTex = this.makeWoodPlankTexture();
    const tileTex = this.makeCeramicTileTexture('#e8e4dc', '#b8b2a7');
    const bathTileTex = this.makeCeramicTileTexture('#dbe7eb', '#94a3b8');

    const oakFloorMat = this.trackMat(new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.56, metalness: 0.04 }));
    const kitchenTileMat = this.trackMat(new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.48, metalness: 0.06 }));
    const bathTileMat = this.trackMat(new THREE.MeshStandardMaterial({ map: bathTileTex, roughness: 0.35, metalness: 0.08 }));
    const plasterWallMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.85 }));
    const accentWallMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b444f, roughness: 0.72 }));
    this.themeWallMat = plasterWallMat;
    this.themeAccentMat = accentWallMat;
    this.themeFloorMat = oakFloorMat;
    this.applyTheme(this.currentThemeId);
    const exteriorWallMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.82 }));
    const walnutMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.58 }));
    const quartzMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.05 }));
    const chromeMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.18, metalness: 0.9 }));
    const darkMetalMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.42, metalness: 0.72 }));
    const grassMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x4f7f42, roughness: 0.92 }));
    const concreteMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xbcb8b0, roughness: 0.86 }));
    void Promise.all([
      assetLibrary.loadPbrMaps('wood', 4, 4, 8),
      assetLibrary.loadPbrMaps('concrete', 3, 3, 8),
    ]).then(([woodPbr, concPbr]) => {
      if (this.buildSeq !== buildSeq) return;
      if (woodPbr) {
        oakFloorMat.map = woodPbr.map;
        oakFloorMat.normalMap = woodPbr.normalMap;
        oakFloorMat.roughnessMap = woodPbr.roughnessMap;
        oakFloorMat.needsUpdate = true;
      }
      if (concPbr) {
        concreteMat.map = concPbr.map;
        concreteMat.normalMap = concPbr.normalMap;
        concreteMat.roughnessMap = concPbr.roughnessMap;
        concreteMat.needsUpdate = true;
      }
    });
    const roofTileMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x5b3a29, roughness: 0.72 }));
    const fabricSofaMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.88 }));
    const beddingMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85 }));
    const duvetMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82 }));
    const clearGlassMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xdff2fe,
        transparent: true,
        opacity: 0.28,
        roughness: 0.06,
        metalness: 0.08,
        depthWrite: false,
      })
    );
    const curtainMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xe7e1d6, roughness: 0.9 }));

    // =========================================================================
    // 1. REALISTIC EXTERIOR BY ARCHETYPE (NO fake garage/driveway glued onto a high-rise condo!)
    // =========================================================================
    const isCondo = isHighRiseUnit;
    this.skyBackdropMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color:
          propertyTier === 'penthouse_sky' || propertyTier === 'penthouse_duplex'
            ? 0x0f1c34
            : propertyTier === 'condo' || propertyTier === 'condo_sathorn'
            ? 0x1e3a5f
            : propertyTier === 'apt_1br'
            ? 0x568cb8
            : 0x7cc0ed,
        side: THREE.BackSide,
      })
    );
    const skyShell = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(95, 24, 14)), this.skyBackdropMat);
    this.root.add(skyShell);

    if (isCondo) {
      // Unique elevated exterior context per high-rise floor tier (NO lawn, NO driveway, NO carport!)
      const isDorm = propertyTier === 'dorm_studio';
      const isApt = propertyTier === 'apt_1br';
      const isSathorn = propertyTier === 'condo_sathorn';
      const isPent = propertyTier === 'penthouse_sky' || propertyTier === 'penthouse_duplex';

      const terraceW = isDorm ? 6.8 : isApt ? 10.6 : isPent ? 20.4 : isSathorn ? 16.4 : 14.4;
      const terraceD = isDorm ? 1.5 : isApt ? 2.1 : isPent ? 3.8 : 2.8;
      const terraceZ = isDorm ? -3.8 : isApt ? -5.0 : isPent ? -8.0 : -6.3;

      const deckMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: isPent ? 0xe5e7eb : isSathorn ? 0x334155 : isDorm ? 0x9ca3af : 0xd6cfc2,
          roughness: isPent ? 0.25 : 0.68,
          metalness: isPent ? 0.12 : 0.04,
        })
      );
      const terraceDeck = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(terraceW, 0.22, terraceD)), deckMat);
      terraceDeck.position.set(0, -0.11, terraceZ);
      terraceDeck.receiveShadow = true;
      this.root.add(terraceDeck);

      const railZ = terraceZ - terraceD * 0.5 + 0.06;
      if (isDorm) {
        // Thai dorm concrete/painted iron balcony railing + wall AC condenser unit
        const railBars = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(terraceW, 0.95, 0.12)), darkMetalMat);
        railBars.position.set(0, 0.48, railZ);
        const acBox = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.95, 0.68, 0.42)), concreteMat);
        acBox.position.set(terraceW * 0.35, 0.42, terraceZ + 0.2);
        this.root.add(railBars, acBox);
      } else {
        const railGlass = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(terraceW, 1.15, 0.08)), clearGlassMat);
        railGlass.position.set(0, 0.58, railZ);
        const railCap = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(terraceW + 0.1, 0.06, 0.12)),
          isPent ? this.trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.85 })) : darkMetalMat
        );
        railCap.position.set(0, 1.16, railZ);
        this.root.add(railGlass, railCap);
      }

      // Penthouse Sky Infinity Plunge Pool right on the wrap-around sky terrace overlooking the skyline!
      if (isPent) {
        const plungeMat = this.trackMat(
          new THREE.MeshPhysicalMaterial({
            color: 0x06b6d4,
            emissive: 0x0284c7,
            emissiveIntensity: 0.6,
            roughness: 0.08,
            clearcoat: 1,
          })
        );
        this.poolWaterMesh = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(7.2, 0.18, 2.2)), plungeMat);
        this.poolWaterMesh.position.set(4.8, 0.04, terraceZ - 0.15);
        const poolRim = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(7.6, 0.14, 2.6)), quartzMat);
        poolRim.position.set(4.8, -0.02, terraceZ - 0.15);
        this.root.add(poolRim, this.poolWaterMesh);
      }

      // Interior elevator corridor floor outside front unit door (zero suburban front yard!)
      const corridorW = isDorm ? 8.2 : isApt ? 12.0 : 20.0;
      const corridorZ = isDorm ? 4.3 : isApt ? 5.2 : isPent ? 7.6 : 6.4;
      const foyerFloor = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(corridorW, 0.2, 3.0)), deckMat);
      foyerFloor.position.set(0, -0.1, corridorZ);
      this.root.add(foyerFloor);

      // Floor-calibrated Bangkok skyline silhouettes visible outside the panoramic windows!
      const skylineMatA = this.trackMat(new THREE.MeshStandardMaterial({ color: isDorm ? 0x64748b : 0x1e293b, roughness: 0.45, metalness: 0.35 }));
      const skylineMatB = this.trackMat(new THREE.MeshStandardMaterial({ color: isDorm ? 0x94a3b8 : 0x334155, roughness: 0.38, metalness: 0.48 }));
      const litStripMat = this.trackMat(new THREE.MeshBasicMaterial({ color: isPent ? 0xfde68a : 0xfef08a }));
      const cyanStripMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));

      // Shift distant towers lower as floor rises (Floor 4 looks across roofs; Floor 58 looks down over the city!)
      const dropY = isDorm ? -6 : isApt ? -14 : isSathorn ? -28 : isPent ? -38 : -22;
      const towers: Array<[number, number, number, number, number]> = isDorm
        ? [
            [-14, -18, 9, 14, 8],
            [-3, -20, 10, 17, 8],
            [9, -18, 8, 12, 8],
            [19, -22, 11, 20, 9],
          ]
        : [
            [-34, -30, 9, 44, 9],
            [-18, -36, 11, 56, 10],
            [-2, -32, 10, isSathorn ? 62 : 48, 10],
            [14, -34, 12, isPent ? 46 : 60, 10],
            [30, -28, 10, 42, 9],
            [44, -36, 11, 50, 9],
          ];
      for (let ti = 0; ti < towers.length; ti++) {
        const [tx, tz, tw, th, td] = towers[ti];
        const bld = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(tw, th, td)),
          ti % 2 === 0 ? skylineMatA : skylineMatB
        );
        bld.position.set(tx, th * 0.5 + dropY, tz);
        this.root.add(bld);
        // Scattered warm apartment / office window bands
        for (let f = dropY + 6; f < dropY + th - 3; f += 5.2) {
          const band = new THREE.Mesh(
            this.trackGeo(new THREE.BoxGeometry(tw * 0.72, 0.48, 0.14)),
            isSathorn && ti === 2 ? cyanStripMat : litStripMat
          );
          band.position.set(tx, f, tz + td * 0.5 + 0.08);
          this.root.add(band);
        }
      }
      // Subtle Chao Phraya river shimmer far below penthouses!
      if (isPent) {
        const riverRibbon = new THREE.Mesh(
          this.trackGeo(new THREE.PlaneGeometry(140, 18)),
          this.trackMat(new THREE.MeshBasicMaterial({ color: 0x0369a1 }))
        );
        riverRibbon.rotation.x = -Math.PI / 2;
        riverRibbon.position.set(0, -34, -48);
        this.root.add(riverRibbon);
      }
    } else {
      const yardLawn = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(58, 58)), grassMat);
      yardLawn.rotation.x = -Math.PI / 2;
      yardLawn.position.y = -0.18;
      yardLawn.receiveShadow = true;
      this.root.add(yardLawn);

      // Concrete Driveway + Covered Timber Carport ONLY for ground-level houses / villas / mansions
      const driveway = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(5.6, 0.16, 13.5)), concreteMat);
      driveway.position.set(-9.2, -0.08, 7.2);
      driveway.receiveShadow = true;
      this.root.add(driveway);

      // Carport roof & steel columns
      const carportRoof = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(5.8, 0.22, 6.8)), darkMetalMat);
      carportRoof.position.set(-9.2, 3.1, 4.4);
      this.root.add(carportRoof);
      for (const [px, pz] of [[-11.8, 1.4], [-11.8, 7.4], [-6.6, 7.4]]) {
        const col = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.11, 0.12, 3.1, 8)), darkMetalMat);
        col.position.set(px, 1.55, pz);
        this.root.add(col);
      }

      // Front Porch & Stone Walkway leading to the street
      const porch = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(4.4, 0.22, 2.8)), concreteMat);
      porch.position.set(-1.5, -0.02, 7.4);
      this.root.add(porch);
      for (let s = 0; s < 5; s++) {
        const stone = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.7, 0.08, 0.9)), concreteMat);
        stone.position.set(-1.5, -0.14, 9.4 + s * 1.15);
        this.root.add(stone);
      }

      // Neighborhood Perimeter Trees & Distant Skyline Houses visible through real glass windows!
      const treeTrunkGeo = this.trackGeo(new THREE.CylinderGeometry(0.2, 0.3, 3.2, 7));
      const treeCrownGeo = this.trackGeo(new THREE.IcosahedronGeometry(1.9, 1));
      const foliageMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x356e3b, roughness: 0.85 }));
      for (const [tx, tz] of [[-14, -10], [-6, -13], [5, -13], [14, -8], [14, 6], [-13, 12], [9, 13]]) {
        const tr = new THREE.Mesh(treeTrunkGeo, walnutMat);
        tr.position.set(tx, 1.4, tz);
        const cr = new THREE.Mesh(treeCrownGeo, foliageMat);
        cr.position.set(tx, 3.9, tz);
        this.root.add(tr, cr);
      }
      for (let nh = -2; nh <= 2; nh++) {
        if (nh === 0) continue;
        const nb = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(9, 6.5, 8)), exteriorWallMat);
        nb.position.set(nh * 14, 3.0, -24);
        const nr = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(7.2, 2.6, 4)), roofTileMat);
        nr.rotation.y = Math.PI / 4;
        nr.position.set(nh * 14, 7.5, -24);
        this.root.add(nb, nr);
      }
    }

    // Optional Backyard Swimming Pool Deck (Villa / Mansion)
    if (hasPool) {
      const deck = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(11, 0.22, 6.5)), oakFloorMat);
      deck.position.set(2, -0.04, -10.5);
      this.root.add(deck);
      const poolMat = this.trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x0ea5e9,
          emissive: 0x0369a1,
          emissiveIntensity: 0.35,
          roughness: 0.12,
          metalness: 0.1,
          clearcoat: 1,
        })
      );
      this.poolWaterMesh = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(7.6, 0.16, 4.0)), poolMat);
      this.poolWaterMesh.position.set(2, 0.04, -10.6);
      this.root.add(this.poolWaterMesh);
    }

    // =========================================================================
    // 2. MULTI-WING ASYMMETRIC GROUND FLOOR ARCHITECTURE (NOT A SINGLE BOX!)
    //    - Living Wing & Foyer: X in [-7.5 .. +1.5], Z in [-5.5 .. +6.0]
    //    - Recessed Kitchen & Dining Wing: X in [+1.5 .. +8.0], Z in [-6.5 .. +2.5]
    //    - Enclosed Tiled Bathroom Wing: X in [+1.5 .. +7.0], Z in [+2.5 .. +6.0]
    // =========================================================================
    const addFloorSlab = (x1: number, z1: number, x2: number, z2: number, y: number, mat: THREE.Material) => {
      const mesh = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(x2 - x1, 0.18, z2 - z1)), mat);
      mesh.position.set((x1 + x2) * 0.5, y - 0.09, (z1 + z2) * 0.5);
      mesh.receiveShadow = true;
      this.root.add(mesh);
    };

    const addWall = (
      x1: number,
      z1: number,
      x2: number,
      z2: number,
      yBase: number,
      height: number,
      mat: THREE.Material,
      addCollider = true
    ) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const thickness = 0.24;
      const geo = this.trackGeo(new THREE.BoxGeometry(Math.abs(dx) > Math.abs(dz) ? len : thickness, height, Math.abs(dz) > Math.abs(dx) ? len : thickness));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set((x1 + x2) * 0.5, yBase + height * 0.5, (z1 + z2) * 0.5);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.root.add(mesh);

      if (addCollider && yBase < 1.5) {
        const halfT = thickness * 0.5 + 0.12;
        this.baseColliders.push({
          minX: Math.min(x1, x2) - (Math.abs(dx) < 0.5 ? halfT : 0),
          maxX: Math.max(x1, x2) + (Math.abs(dx) < 0.5 ? halfT : 0),
          minZ: Math.min(z1, z2) - (Math.abs(dz) < 0.5 ? halfT : 0),
          maxZ: Math.max(z1, z2) + (Math.abs(dz) < 0.5 ? halfT : 0),
        });
      }
    };

    const addFloorCollider = (minX: number, maxX: number, minZ: number, maxZ: number) => {
      this.baseColliders.push({ minX, maxX, minZ, maxZ });
    };

    const addWindowWall = (x1: number, z1: number, x2: number, z2: number, yBase: number, height: number) => {
      const isHoriz = Math.abs(x2 - x1) > Math.abs(z2 - z1);
      const len = Math.hypot(x2 - x1, z2 - z1);
      // Low sill + upper lintel + real transparent glass + bronze mullions + side curtains
      addWall(x1, z1, x2, z2, yBase, 0.72, plasterWallMat, true);
      addWall(x1, z1, x2, z2, yBase + height - 0.55, 0.55, plasterWallMat, false);

      const glassH = height - 1.27;
      const glassGeo = this.trackGeo(new THREE.BoxGeometry(isHoriz ? len : 0.05, glassH, isHoriz ? 0.05 : len));
      const glass = new THREE.Mesh(glassGeo, clearGlassMat);
      glass.position.set((x1 + x2) * 0.5, yBase + 0.72 + glassH * 0.5, (z1 + z2) * 0.5);
      this.root.add(glass);

      // Mullion dividers
      const mullions = Math.max(2, Math.round(len / 1.8));
      for (let m = 0; m <= mullions; m++) {
        const t = m / mullions;
        const mul = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.08, glassH + 0.08, 0.08)), darkMetalMat);
        mul.position.set(x1 + (x2 - x1) * t, yBase + 0.72 + glassH * 0.5, z1 + (z2 - z1) * t);
        this.root.add(mul);
      }

      // Draped side curtains
      for (const endT of [0.06, 0.94]) {
        const curt = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(isHoriz ? 0.55 : 0.14, glassH + 0.35, isHoriz ? 0.14 : 0.55)),
          curtainMat
        );
        curt.position.set(
          x1 + (x2 - x1) * endT,
          yBase + 0.65 + glassH * 0.5,
          z1 + (z2 - z1) * endT + (isHoriz ? (z1 < 0 ? 0.16 : -0.16) : 0)
        );
        this.root.add(curt);
      }
    };

    const addAnimatedDoor = (hingeX: number, yBase: number, hingeZ: number, width: number, axis: 'x' | 'z', swingSign: 1 | -1) => {
      const doorH = 2.38;
      // Architectural doorframe casing (jambs + header trim) to seal light/sky gaps
      const frameThick = 0.28;
      const jambW = 0.08;
      const jambGeo = this.trackGeo(
        axis === 'x'
          ? new THREE.BoxGeometry(jambW, doorH, frameThick)
          : new THREE.BoxGeometry(frameThick, doorH, jambW)
      );
      const headerGeo = this.trackGeo(
        axis === 'x'
          ? new THREE.BoxGeometry(width + jambW * 2, 0.09, frameThick)
          : new THREE.BoxGeometry(frameThick, 0.09, width + jambW * 2)
      );
      const jambA = new THREE.Mesh(jambGeo, darkMetalMat);
      const jambB = new THREE.Mesh(jambGeo, darkMetalMat);
      const header = new THREE.Mesh(headerGeo, darkMetalMat);
      if (axis === 'x') {
        jambA.position.set(hingeX + jambW * 0.3, yBase + doorH * 0.5, hingeZ);
        jambB.position.set(hingeX + width - jambW * 0.3, yBase + doorH * 0.5, hingeZ);
        header.position.set(hingeX + width * 0.5, yBase + doorH + 0.02, hingeZ);
      } else {
        jambA.position.set(hingeX, yBase + doorH * 0.5, hingeZ + jambW * 0.3);
        jambB.position.set(hingeX, yBase + doorH * 0.5, hingeZ + width - jambW * 0.3);
        header.position.set(hingeX, yBase + doorH + 0.02, hingeZ + width * 0.5);
      }
      this.root.add(jambA, jambB, header);

      const pivot = new THREE.Group();
      pivot.position.set(hingeX, yBase, hingeZ);
      const panelGeo = this.trackGeo(
        axis === 'x' ? new THREE.BoxGeometry(width, doorH, 0.09) : new THREE.BoxGeometry(0.09, doorH, width)
      );
      if (axis === 'x') panelGeo.translate(width * 0.5, doorH * 0.5, 0);
      else panelGeo.translate(0, doorH * 0.5, width * 0.5);
      const panel = new THREE.Mesh(panelGeo, walnutMat);
      panel.castShadow = true;

      const knob = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.05, 8, 8)), chromeMat);
      if (axis === 'x') knob.position.set(width - 0.16, 1.05, 0.07);
      else knob.position.set(0.07, 1.05, width - 0.16);
      pivot.add(panel, knob);
      this.root.add(pivot);

      this.doors.push({
        pivot,
        x: hingeX + (axis === 'x' ? width * 0.5 : 0),
        y: yBase,
        z: hingeZ + (axis === 'z' ? width * 0.5 : 0),
        maxAngle: swingSign * 1.48,
        currentAngle: 0,
      });
    };

    const groundH = isHighRiseUnit
      ? propertyTier === 'dorm_studio'
        ? 2.85
        : propertyTier === 'penthouse_duplex'
        ? 4.0
        : propertyTier === 'penthouse_sky'
        ? 3.85
        : 3.35
      : 3.5;

    if (!isHighRiseUnit) {
      // Ground Floor Slabs (Distinct floor materials per wing!)
      const houseScale =
        propertyTier === 'townhome_2f'
          ? 0.86
          : propertyTier === 'pool_villa'
          ? 1.06
          : propertyTier === 'mega_estate'
          ? 1.18
          : propertyTier === 'hillside_mansion'
          ? 1.12
          : 1.0;
      const livFloorMat =
        propertyTier === 'mega_estate' || propertyTier === 'hillside_mansion'
          ? quartzMat
          : propertyTier === 'pool_villa'
          ? this.trackMat(new THREE.MeshStandardMaterial({ color: 0xc8a97e, roughness: 0.45 }))
          : oakFloorMat;
      addFloorSlab(-7.5 * houseScale, -5.5, 1.5, 6.0, 0, livFloorMat); // Living & Foyer
      addFloorSlab(1.5, -6.5, 8.0 * houseScale, 2.5, 0, kitchenTileMat); // Recessed Kitchen & Dining Wing
      addFloorSlab(1.5, 2.5, 7.0 * houseScale, 6.0, 0, bathTileMat); // Enclosed Bathroom Wing

      const wallColorMat =
        propertyTier === 'townhome_2f'
          ? this.trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.82 }))
          : propertyTier === 'pool_villa'
          ? this.trackMat(new THREE.MeshStandardMaterial({ color: 0xfdf8ef, roughness: 0.78 }))
          : propertyTier === 'mega_estate'
          ? this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf5f0e6, roughness: 0.65 }))
          : plasterWallMat;

      // Exterior Perimeter Walls of Asymmetric Multi-Wing Ground Floor
      addWall(-7.5 * houseScale, -5.5, -7.5 * houseScale, 6.0, 0, groundH, wallColorMat); // West Living Wall
      addWindowWall(-7.5 * houseScale, -5.5, 1.5, -5.5, 0, groundH); // Back Living Panoramic Window to Backyard
      addWall(1.5, -5.5, 1.5, -6.5, 0, groundH, wallColorMat); // Step-out into Kitchen Wing
      addWindowWall(1.5, -6.5, 8.0 * houseScale, -6.5, 0, groundH); // Kitchen Back Garden Window
      addWall(8.0 * houseScale, -6.5, 8.0 * houseScale, 2.5, 0, groundH, wallColorMat); // East Kitchen Wall
      addWall(7.0 * houseScale, 2.5, 8.0 * houseScale, 2.5, 0, groundH, wallColorMat); // Step-in to Bathroom Wing
      addWall(7.0 * houseScale, 2.5, 7.0 * houseScale, 6.0, 0, groundH, wallColorMat); // East Bathroom Wall
      addWall(1.5, 6.0, 7.0 * houseScale, 6.0, 0, groundH, wallColorMat); // Front Bathroom Wall
      // Front Living Wall with Front Entrance Doorway gap at X in [-2.3 .. -0.7]
      addWall(-7.5 * houseScale, 6.0, -2.3, 6.0, 0, groundH, wallColorMat);
      addWall(-0.7, 6.0, 1.5, 6.0, 0, groundH, wallColorMat);
      addWall(-2.3, 6.0, -0.7, 6.0, 2.38, groundH - 2.38, wallColorMat, false); // Door lintel
      addAnimatedDoor(-2.3, 0, 6.0, 1.55, 'x', -1); // Animated Hinged Front Entrance Door!

      // Interior Bathroom Partition Wall with Animated Hinged Doorway (Z in [3.2 .. 4.5])
      addWall(1.5, 2.5, 7.0 * houseScale, 2.5, 0, groundH, wallColorMat); // Kitchen-to-Bath wall
      addWall(1.5, 2.5, 1.5, 3.2, 0, groundH, wallColorMat);
      addWall(1.5, 4.5, 1.5, 6.0, 0, groundH, wallColorMat);
      addWall(1.5, 3.2, 1.5, 4.5, 2.38, groundH - 2.38, wallColorMat, false);
      addAnimatedDoor(1.5, 0, 3.2, 1.25, 'z', 1); // Animated Bathroom Door!
    }

    const cushionAccentMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85 }));
    const cushionTealMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.85 }));
    const cushionCreamMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.88 }));
    const brassMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.82 }));
    const tvCanvas = document.createElement('canvas');
    tvCanvas.width = 512;
    tvCanvas.height = 288;
    const tvCtx = tvCanvas.getContext('2d');
    if (tvCtx) {
      const grad = tvCtx.createLinearGradient(0, 0, 0, 288);
      grad.addColorStop(0, '#091529');
      grad.addColorStop(0.55, '#1e3a5f');
      grad.addColorStop(0.8, '#d97706');
      grad.addColorStop(1, '#0b0f19');
      tvCtx.fillStyle = grad;
      tvCtx.fillRect(0, 0, 512, 288);
      tvCtx.fillStyle = 'rgba(255, 224, 150, 0.85)';
      tvCtx.beginPath();
      tvCtx.arc(380, 178, 34, 0, Math.PI * 2);
      tvCtx.fill();
      tvCtx.fillStyle = '#070b14';
      for (let i = 0; i < 22; i++) {
        const bw = 14 + (i % 4) * 10;
        const bh = 28 + ((i * 37) % 72);
        tvCtx.fillRect(i * 24, 288 - bh, bw, bh);
        tvCtx.fillStyle = 'rgba(251, 191, 36, 0.45)';
        for (let wy = 288 - bh + 8; wy < 280; wy += 12) {
          if ((i + wy) % 3 === 0) tvCtx.fillRect(i * 24 + 4, wy, 4, 4);
        }
        tvCtx.fillStyle = '#070b14';
      }
      tvCtx.fillStyle = 'rgba(255,255,255,0.65)';
      tvCtx.font = 'bold 14px sans-serif';
      tvCtx.fillText('BANGKOK NIGHT · 4K HDR', 20, 32);
    }
    const tvTex = new THREE.CanvasTexture(tvCanvas);
    tvTex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(tvTex);
    const screenGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tvTex,
        emissive: 0xffffff,
        emissiveMap: tvTex,
        emissiveIntensity: 0.65,
        roughness: 0.14,
        metalness: 0.25,
      })
    );
    const screenCyanMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x091322, emissive: 0x38bdf8, emissiveIntensity: 0.72, roughness: 0.12 })
    );
    const rgbLedMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.4, roughness: 0.2 })
    );
    const leafMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 0.72 }));
    const terracottaMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xa8553a, roughness: 0.78 }));
    const warmLampMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfbbf24, emissiveIntensity: 0.95, roughness: 0.45 })
    );

    const addPart = (
      parent: THREE.Object3D,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      px: number,
      py: number,
      pz: number,
      rx = 0,
      ry = 0,
      rz = 0
    ) => {
      const m = new THREE.Mesh(this.trackGeo(geo), mat);
      m.position.set(px, py, pz);
      if (rx || ry || rz) m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    const buildSculptedLShapedSofa = () => {
      const g = new THREE.Group();
      // Walnut base plinth & tapered legs
      addPart(g, new THREE.BoxGeometry(3.2, 0.08, 0.98), walnutMat, 0, 0.14, 0);
      addPart(g, new THREE.BoxGeometry(1.04, 0.08, 1.0), walnutMat, 1.08, 0.14, -0.96);
      for (const [lx, lz] of [
        [-1.52, -0.42],
        [-1.52, 0.42],
        [1.52, -0.42],
        [1.52, 0.42],
        [0.62, -1.38],
        [1.52, -1.38],
      ]) {
        addPart(g, new THREE.CylinderGeometry(0.032, 0.02, 0.12, 8), walnutMat, lx, 0.06, lz);
      }
      // 3 plush seat cushions + 1 deep chaise cushion
      for (let i = 0; i < 3; i++) {
        addPart(g, new THREE.BoxGeometry(0.98, 0.2, 0.88), fabricSofaMat, -1.02 + i * 1.02, 0.28, -0.02);
      }
      addPart(g, new THREE.BoxGeometry(0.98, 0.2, 1.02), fabricSofaMat, 1.02, 0.28, -0.94);
      // Angled backrest frame & 3 tufted back cushions
      addPart(g, new THREE.BoxGeometry(3.22, 0.56, 0.18), fabricSofaMat, 0, 0.48, 0.42);
      for (let i = 0; i < 3; i++) {
        addPart(g, new THREE.BoxGeometry(0.96, 0.42, 0.22), fabricSofaMat, -1.02 + i * 1.02, 0.52, 0.26, -0.14, 0, 0);
      }
      // Wide padded armrests
      addPart(g, new THREE.BoxGeometry(0.22, 0.48, 0.98), fabricSofaMat, -1.56, 0.42, 0.02);
      addPart(g, new THREE.BoxGeometry(0.22, 0.48, 1.92), fabricSofaMat, 1.56, 0.42, -0.45);
      // Colorful angled throw pillows resting cleanly clear of backrest and armrests
      addPart(g, new THREE.BoxGeometry(0.36, 0.34, 0.12), cushionAccentMat, -1.14, 0.55, 0.03, -0.24, 0.28, 0.08);
      addPart(g, new THREE.BoxGeometry(0.36, 0.33, 0.12), cushionTealMat, 0.04, 0.54, 0.03, -0.22, -0.14, -0.05);
      addPart(g, new THREE.BoxGeometry(0.36, 0.34, 0.12), cushionCreamMat, 1.14, 0.55, 0.03, -0.24, -0.3, -0.08);
      return g;
    };

    const buildSculptedCoffeeTable = () => {
      const g = new THREE.Group();
      addPart(g, new THREE.BoxGeometry(1.48, 0.06, 0.84), walnutMat, 0, 0.38, 0);
      addPart(g, new THREE.BoxGeometry(1.24, 0.035, 0.64), clearGlassMat, 0, 0.425, 0);
      addPart(g, new THREE.BoxGeometry(1.36, 0.04, 0.72), darkMetalMat, 0, 0.14, 0);
      for (const [lx, lz] of [[-0.64, -0.34], [0.64, -0.34], [-0.64, 0.34], [0.64, 0.34]]) {
        addPart(g, new THREE.CylinderGeometry(0.025, 0.02, 0.36, 8), darkMetalMat, lx, 0.18, lz);
      }
      // Ceramic tray + art book + coffee mugs
      addPart(g, new THREE.BoxGeometry(0.46, 0.025, 0.32), quartzMat, -0.24, 0.455, 0.02);
      addPart(g, new THREE.CylinderGeometry(0.045, 0.038, 0.09, 10), cushionTealMat, -0.32, 0.51, 0.04);
      addPart(g, new THREE.CylinderGeometry(0.045, 0.038, 0.09, 10), cushionAccentMat, -0.16, 0.51, -0.02);
      addPart(g, new THREE.BoxGeometry(0.28, 0.04, 0.22), accentWallMat, 0.34, 0.46, -0.04, 0, 0.2, 0);
      return g;
    };

    const buildSculptedMediaWall = () => {
      const g = new THREE.Group();
      // Slatted oak feature panel behind TV
      addPart(g, new THREE.BoxGeometry(3.4, 2.5, 0.05), accentWallMat, 0, 1.35, -0.28);
      for (let sx = -1.56; sx <= 1.56; sx += 0.18) {
        addPart(g, new THREE.BoxGeometry(0.06, 2.46, 0.04), walnutMat, sx, 1.35, -0.24);
      }
      // Low walnut credenza with drawers, handles & steel legs
      addPart(g, new THREE.BoxGeometry(2.85, 0.38, 0.5), walnutMat, 0, 0.31, 0);
      for (const dx of [-0.92, 0, 0.92]) {
        addPart(g, new THREE.BoxGeometry(0.86, 0.3, 0.03), accentWallMat, dx, 0.31, 0.26);
        addPart(g, new THREE.BoxGeometry(0.22, 0.02, 0.03), brassMat, dx, 0.36, 0.285);
      }
      for (const lx of [-1.28, -0.4, 0.4, 1.28]) {
        addPart(g, new THREE.CylinderGeometry(0.024, 0.018, 0.12, 8), darkMetalMat, lx, 0.06, 0.18);
        addPart(g, new THREE.CylinderGeometry(0.024, 0.018, 0.12, 8), darkMetalMat, lx, 0.06, -0.18);
      }
      // Framed 75" 4K OLED TV + soundbar + subwoofer + tower speakers
      addPart(g, new THREE.BoxGeometry(2.24, 1.28, 0.05), darkMetalMat, 0, 1.38, -0.14);
      addPart(g, new THREE.BoxGeometry(2.14, 1.18, 0.02), screenGlowMat, 0, 1.38, -0.11);
      addPart(g, new THREE.BoxGeometry(1.18, 0.08, 0.11), darkMetalMat, 0, 0.56, 0.08);
      addPart(g, new THREE.BoxGeometry(1.06, 0.02, 0.02), rgbLedMat, 0, 0.56, 0.14);
      for (const spx of [-1.72, 1.72]) {
        addPart(g, new THREE.BoxGeometry(0.28, 1.15, 0.32), darkMetalMat, spx, 0.58, -0.02);
        addPart(g, new THREE.CylinderGeometry(0.085, 0.085, 0.03, 14), brassMat, spx, 0.86, 0.14, Math.PI / 2);
        addPart(g, new THREE.CylinderGeometry(0.095, 0.095, 0.03, 14), brassMat, spx, 0.54, 0.14, Math.PI / 2);
      }
      return g;
    };

    const buildSculptedBed = (width: number, length: number) => {
      const g = new THREE.Group();
      // Upholstered platform frame + recessed walnut legs
      addPart(g, new THREE.BoxGeometry(width + 0.14, 0.24, length + 0.14), walnutMat, 0, 0.22, 0);
      for (const [lx, lz] of [
        [-width * 0.46, -length * 0.46],
        [width * 0.46, -length * 0.46],
        [-width * 0.46, length * 0.46],
        [width * 0.46, length * 0.46],
      ]) {
        addPart(g, new THREE.CylinderGeometry(0.04, 0.03, 0.1, 8), darkMetalMat, lx, 0.05, lz);
      }
      // Tufted tall headboard + wooden trim
      addPart(g, new THREE.BoxGeometry(width + 0.26, 1.24, 0.14), accentWallMat, 0, 0.76, -length * 0.5 - 0.02);
      addPart(g, new THREE.BoxGeometry(width + 0.32, 0.06, 0.18), walnutMat, 0, 1.4, -length * 0.5 - 0.02);
      // Mattress + folded layered duvet + accent throw runner
      addPart(g, new THREE.BoxGeometry(width, 0.24, length), beddingMat, 0, 0.46, 0);
      addPart(g, new THREE.BoxGeometry(width + 0.06, 0.2, length * 0.64), duvetMat, 0, 0.51, length * 0.18);
      addPart(g, new THREE.BoxGeometry(width + 0.08, 0.07, 0.46), cushionAccentMat, 0, 0.6, length * 0.34);
      // 4 angled sleeping pillows + 2 decorative bolsters
      for (const px of [-width * 0.24, width * 0.24]) {
        addPart(g, new THREE.BoxGeometry(width * 0.38, 0.14, 0.42), beddingMat, px, 0.64, -length * 0.36, 0.24, 0, 0);
        addPart(g, new THREE.BoxGeometry(width * 0.32, 0.13, 0.32), cushionCreamMat, px, 0.69, -length * 0.24, 0.36, 0, 0);
      }
      return g;
    };

    const buildSculptedNightstandAndLamp = () => {
      const g = new THREE.Group();
      addPart(g, new THREE.BoxGeometry(0.54, 0.46, 0.46), walnutMat, 0, 0.31, 0);
      addPart(g, new THREE.BoxGeometry(0.48, 0.18, 0.03), accentWallMat, 0, 0.4, 0.235);
      addPart(g, new THREE.BoxGeometry(0.14, 0.02, 0.03), brassMat, 0, 0.4, 0.255);
      for (const [lx, lz] of [[-0.22, -0.18], [0.22, -0.18], [-0.22, 0.18], [0.22, 0.18]]) {
        addPart(g, new THREE.CylinderGeometry(0.02, 0.015, 0.08, 8), darkMetalMat, lx, 0.04, lz);
      }
      // Table lamp base + glowing linen drum shade
      addPart(g, new THREE.CylinderGeometry(0.09, 0.11, 0.06, 12), brassMat, 0, 0.57, -0.02);
      addPart(g, new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), darkMetalMat, 0, 0.7, -0.02);
      addPart(g, new THREE.CylinderGeometry(0.14, 0.17, 0.22, 14), warmLampMat, 0, 0.88, -0.02);
      return g;
    };

    const buildSculptedPcDesk = () => {
      const g = new THREE.Group();
      // Walnut desktop + dual matte steel frame legs + cable tray
      addPart(g, new THREE.BoxGeometry(2.05, 0.06, 0.88), walnutMat, 0, 0.76, 0);
      for (const lx of [-0.94, 0.94]) {
        addPart(g, new THREE.BoxGeometry(0.06, 0.73, 0.78), darkMetalMat, lx, 0.365, 0);
      }
      addPart(g, new THREE.BoxGeometry(1.82, 0.14, 0.05), darkMetalMat, 0, 0.62, -0.34);
      // Curved Ultrawide Monitor + Secondary Vertical Monitor + Arm Stands
      addPart(g, new THREE.BoxGeometry(0.32, 0.025, 0.22), darkMetalMat, -0.12, 0.8, -0.26);
      addPart(g, new THREE.CylinderGeometry(0.03, 0.035, 0.3, 8), darkMetalMat, -0.12, 0.95, -0.3);
      addPart(g, new THREE.BoxGeometry(1.16, 0.52, 0.045), darkMetalMat, -0.12, 1.16, -0.26);
      addPart(g, new THREE.BoxGeometry(1.1, 0.46, 0.02), screenCyanMat, -0.12, 1.16, -0.232);
      // RGB Glass Gaming PC Tower on right side
      addPart(g, new THREE.BoxGeometry(0.24, 0.48, 0.46), darkMetalMat, 0.74, 1.03, -0.12);
      addPart(g, new THREE.BoxGeometry(0.02, 0.42, 0.38), clearGlassMat, 0.62, 1.03, -0.12);
      addPart(g, new THREE.BoxGeometry(0.18, 0.03, 0.34), rgbLedMat, 0.73, 1.06, -0.12);
      // Desk mat + backlit mechanical keyboard + wireless mouse + studio desk chair
      addPart(g, new THREE.BoxGeometry(0.88, 0.012, 0.38), accentWallMat, -0.1, 0.796, 0.16);
      addPart(g, new THREE.BoxGeometry(0.42, 0.024, 0.15), darkMetalMat, -0.18, 0.812, 0.16);
      addPart(g, new THREE.BoxGeometry(0.38, 0.01, 0.12), rgbLedMat, -0.18, 0.822, 0.16);
      addPart(g, new THREE.BoxGeometry(0.075, 0.028, 0.115), quartzMat, 0.18, 0.812, 0.17);
      // Ergonomic studio office chair tucked neatly in front
      addPart(g, new THREE.CylinderGeometry(0.035, 0.04, 0.38, 8), chromeMat, -0.08, 0.24, 0.74);
      addPart(g, new THREE.CylinderGeometry(0.32, 0.32, 0.04, 5), darkMetalMat, -0.08, 0.05, 0.74);
      addPart(g, new THREE.BoxGeometry(0.54, 0.09, 0.52), accentWallMat, -0.08, 0.46, 0.74);
      addPart(g, new THREE.BoxGeometry(0.5, 0.64, 0.09), accentWallMat, -0.08, 0.8, 0.98, 0.1, 0, 0);
      return g;
    };

    const buildSculptedSmartFridge = () => {
      const g = new THREE.Group();
      addPart(g, new THREE.BoxGeometry(0.96, 2.12, 0.82), darkMetalMat, 0, 1.06, -0.03);
      // French double upper doors + bottom freezer drawer
      addPart(g, new THREE.BoxGeometry(0.455, 1.32, 0.06), chromeMat, -0.24, 1.44, 0.41);
      addPart(g, new THREE.BoxGeometry(0.455, 1.32, 0.06), chromeMat, 0.24, 1.44, 0.41);
      addPart(g, new THREE.BoxGeometry(0.93, 0.68, 0.06), chromeMat, 0, 0.38, 0.41);
      // Brushed vertical door handles + water/ice dispenser + digital touchscreen
      addPart(g, new THREE.BoxGeometry(0.025, 0.64, 0.04), darkMetalMat, -0.05, 1.36, 0.46);
      addPart(g, new THREE.BoxGeometry(0.025, 0.64, 0.04), darkMetalMat, 0.05, 1.36, 0.46);
      addPart(g, new THREE.BoxGeometry(0.62, 0.025, 0.04), darkMetalMat, 0, 0.64, 0.46);
      addPart(g, new THREE.BoxGeometry(0.22, 0.36, 0.04), darkMetalMat, -0.25, 1.36, 0.43);
      addPart(g, new THREE.BoxGeometry(0.24, 0.42, 0.02), screenCyanMat, 0.24, 1.5, 0.445);
      return g;
    };

    const buildSculptedDiningSet = () => {
      const g = new THREE.Group();
      addPart(g, new THREE.BoxGeometry(1.96, 0.07, 1.06), walnutMat, 0, 0.74, 0);
      for (const [lx, lz] of [[-0.86, -0.44], [0.86, -0.44], [-0.86, 0.44], [0.86, 0.44]]) {
        addPart(g, new THREE.BoxGeometry(0.08, 0.72, 0.08), darkMetalMat, lx, 0.36, lz);
      }
      // 4 plates + centerpiece bowl
      addPart(g, new THREE.CylinderGeometry(0.18, 0.12, 0.07, 12), terracottaMat, 0, 0.81, 0);
      for (const [px, pz] of [[-0.52, -0.32], [0.52, -0.32], [-0.52, 0.32], [0.52, 0.32]]) {
        addPart(g, new THREE.CylinderGeometry(0.14, 0.13, 0.02, 14), quartzMat, px, 0.785, pz);
      }
      // 4 upholstered dining chairs tucked around the table
      for (const [cx, cz, ry] of [
        [-0.52, -0.78, 0],
        [0.52, -0.78, 0],
        [-0.52, 0.78, Math.PI],
        [0.52, 0.78, Math.PI],
      ]) {
        const ch = new THREE.Group();
        ch.position.set(cx, 0, cz);
        ch.rotation.y = ry;
        addPart(ch, new THREE.BoxGeometry(0.46, 0.07, 0.46), cushionCreamMat, 0, 0.45, 0);
        addPart(ch, new THREE.BoxGeometry(0.44, 0.46, 0.06), cushionCreamMat, 0, 0.7, -0.2);
        for (const [lx, lz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) {
          addPart(ch, new THREE.CylinderGeometry(0.018, 0.015, 0.44, 6), darkMetalMat, lx, 0.22, lz);
        }
        g.add(ch);
      }
      return g;
    };

    const buildSculptedPlant = () => {
      const g = new THREE.Group();
      addPart(g, new THREE.CylinderGeometry(0.24, 0.17, 0.42, 12), terracottaMat, 0, 0.21, 0);
      addPart(g, new THREE.CylinderGeometry(0.21, 0.21, 0.04, 12), walnutMat, 0, 0.41, 0);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        addPart(g, new THREE.CylinderGeometry(0.02, 0.025, 0.75, 6), leafMat, Math.cos(ang) * 0.08, 0.72, Math.sin(ang) * 0.08, Math.sin(ang) * 0.35, ang, Math.cos(ang) * 0.35);
        addPart(g, new THREE.ConeGeometry(0.18, 0.48, 5), leafMat, Math.cos(ang) * 0.24, 1.06, Math.sin(ang) * 0.24, 0.5, ang, 0);
      }
      return g;
    };

    const buildSculptedFurnitureByKind = (kind: PlacedFurnitureItem['kind']): THREE.Group => {
      switch (kind) {
        case 'sofa_lounge':
          return buildSculptedLShapedSofa();
        case 'tv_oled':
          return buildSculptedMediaWall();
        case 'bed_single':
          return buildSculptedBed(1.32, 2.2);
        case 'bed_king':
          return buildSculptedBed(2.3, 2.48);
        case 'bed_modern':
          return buildSculptedBed(2.15, 2.35);
        case 'wardrobe_lux': {
          const g = new THREE.Group();
          addPart(g, new THREE.BoxGeometry(0.68, 2.45, 2.5), walnutMat, 0, 1.225, 0);
          for (const wz of [-0.6, 0.6]) {
            addPart(g, new THREE.BoxGeometry(0.03, 2.3, 1.15), clearGlassMat, -0.35, 1.225, wz);
            addPart(g, new THREE.BoxGeometry(0.03, 0.42, 0.03), brassMat, -0.37, 1.25, wz + (wz < 0 ? 0.42 : -0.42));
          }
          return g;
        }
        case 'pc_desk':
          return buildSculptedPcDesk();
        case 'dining_table':
          return buildSculptedDiningSet();
        case 'fridge_smart':
          return buildSculptedSmartFridge();
        case 'stove_pro': {
          const g = new THREE.Group();
          addPart(g, new THREE.BoxGeometry(1.15, 0.88, 0.72), darkMetalMat, 0, 0.44, 0);
          addPart(g, new THREE.BoxGeometry(1.18, 0.05, 0.74), chromeMat, 0, 0.9, 0);
          addPart(g, new THREE.BoxGeometry(0.95, 0.02, 0.56), accentWallMat, 0, 0.93, 0);
          for (const [bx, bz] of [[-0.25, -0.14], [0.25, -0.14], [-0.25, 0.14], [0.25, 0.14]]) {
            addPart(g, new THREE.CylinderGeometry(0.11, 0.11, 0.025, 12), brassMat, bx, 0.945, bz);
          }
          addPart(g, new THREE.BoxGeometry(0.92, 0.44, 0.04), clearGlassMat, 0, 0.44, 0.37);
          addPart(g, new THREE.BoxGeometry(0.76, 0.03, 0.04), chromeMat, 0, 0.68, 0.39);
          return g;
        }
        case 'bathtub_spa': {
          const g = new THREE.Group();
          addPart(g, new THREE.BoxGeometry(1.75, 0.56, 0.92), quartzMat, 0, 0.28, 0);
          addPart(g, new THREE.BoxGeometry(1.5, 0.12, 0.7), screenCyanMat, 0, 0.52, 0);
          addPart(g, new THREE.CylinderGeometry(0.03, 0.03, 0.26, 8), chromeMat, 0.76, 0.68, 0);
          addPart(g, new THREE.BoxGeometry(0.18, 0.04, 0.05), chromeMat, 0.68, 0.81, 0);
          return g;
        }
        case 'gym_rack': {
          const g = new THREE.Group();
          addPart(g, new THREE.BoxGeometry(1.55, 0.04, 1.4), accentWallMat, 0, 0.02, 0);
          for (const [px, pz] of [[-0.62, -0.46], [0.62, -0.46], [-0.62, 0.46], [0.62, 0.46]]) {
            addPart(g, new THREE.BoxGeometry(0.07, 2.15, 0.07), darkMetalMat, px, 1.08, pz);
          }
          addPart(g, new THREE.CylinderGeometry(0.022, 0.022, 1.32, 8), chromeMat, 0, 2.08, 0.46, 0, 0, Math.PI / 2);
          addPart(g, new THREE.CylinderGeometry(0.02, 0.02, 1.85, 8), chromeMat, 0, 1.24, 0, 0, 0, Math.PI / 2);
          for (const wx of [-0.78, 0.78]) {
            addPart(g, new THREE.CylinderGeometry(0.22, 0.22, 0.06, 14), cushionAccentMat, wx, 1.24, 0, 0, 0, Math.PI / 2);
          }
          return g;
        }
        case 'hidden_safe': {
          const g = new THREE.Group();
          addPart(g, new THREE.BoxGeometry(0.86, 1.08, 0.74), darkMetalMat, 0, 0.54, 0);
          addPart(g, new THREE.BoxGeometry(0.74, 0.96, 0.04), accentWallMat, 0, 0.54, 0.37);
          addPart(g, new THREE.CylinderGeometry(0.11, 0.11, 0.05, 14), brassMat, 0.12, 0.58, 0.4, Math.PI / 2);
          addPart(g, new THREE.BoxGeometry(0.18, 0.12, 0.03), screenCyanMat, -0.14, 0.74, 0.395);
          return g;
        }
        case 'cctv_system': {
          const g = new THREE.Group();
          addPart(g, new THREE.BoxGeometry(1.1, 0.85, 0.55), darkMetalMat, 0, 0.425, 0);
          for (const mx of [-0.28, 0.28]) {
            addPart(g, new THREE.BoxGeometry(0.46, 0.34, 0.04), accentWallMat, mx, 1.05, -0.12);
            addPart(g, new THREE.BoxGeometry(0.42, 0.28, 0.02), screenCyanMat, mx, 1.05, -0.095);
          }
          addPart(g, new THREE.BoxGeometry(0.54, 0.05, 0.18), rgbLedMat, 0, 0.87, 0.12);
          return g;
        }
        case 'plant_palm':
          return buildSculptedPlant();
        case 'wall_partition': {
          const g = new THREE.Group();
          addPart(g, new THREE.BoxGeometry(2.6, 2.85, 0.18), plasterWallMat, 0, 1.425, 0);
          addPart(g, new THREE.BoxGeometry(2.64, 0.12, 0.21), walnutMat, 0, 0.06, 0);
          addPart(g, new THREE.BoxGeometry(2.64, 0.08, 0.21), walnutMat, 0, 2.82, 0);
          return g;
        }
        case 'door_partition': {
          const g = new THREE.Group();
          addPart(g, new THREE.BoxGeometry(0.62, 2.85, 0.18), plasterWallMat, -0.99, 1.425, 0);
          addPart(g, new THREE.BoxGeometry(0.62, 2.85, 0.18), plasterWallMat, 0.99, 1.425, 0);
          addPart(g, new THREE.BoxGeometry(1.36, 0.5, 0.18), plasterWallMat, 0, 2.6, 0);
          addPart(g, new THREE.BoxGeometry(1.24, 2.32, 0.08), walnutMat, -0.15, 1.16, 0.32, 0, -0.58, 0);
          addPart(g, new THREE.SphereGeometry(0.045, 8, 8), brassMat, 0.3, 1.05, 0.55);
          return g;
        }
        case 'arcade_cabinet': {
          const g = new THREE.Group();
          addPart(g, new THREE.BoxGeometry(0.76, 1.82, 0.72), darkMetalMat, 0, 0.91, 0);
          addPart(g, new THREE.BoxGeometry(0.64, 0.44, 0.04), screenCyanMat, 0, 1.32, 0.365, -0.14, 0, 0);
          addPart(g, new THREE.BoxGeometry(0.68, 0.22, 0.05), rgbLedMat, 0, 1.72, 0.34);
          addPart(g, new THREE.BoxGeometry(0.72, 0.12, 0.34), accentWallMat, 0, 0.98, 0.42);
          addPart(g, new THREE.SphereGeometry(0.032, 8, 8), cushionAccentMat, -0.18, 1.08, 0.46);
          addPart(g, new THREE.CylinderGeometry(0.025, 0.025, 0.03, 8), brassMat, 0.14, 1.05, 0.46);
          return g;
        }
        case 'pool_table': {
          const g = new THREE.Group();
          const feltMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x047857, roughness: 0.78 }));
          addPart(g, new THREE.BoxGeometry(2.5, 0.16, 1.38), walnutMat, 0, 0.78, 0);
          addPart(g, new THREE.BoxGeometry(2.26, 0.04, 1.14), feltMat, 0, 0.87, 0);
          for (const [lx, lz] of [[-1.02, -0.5], [1.02, -0.5], [-1.02, 0.5], [1.02, 0.5]]) {
            addPart(g, new THREE.BoxGeometry(0.14, 0.72, 0.14), walnutMat, lx, 0.36, lz);
          }
          addPart(g, new THREE.SphereGeometry(0.042, 10, 10), quartzMat, -0.45, 0.92, 0.08);
          addPart(g, new THREE.SphereGeometry(0.042, 10, 10), brassMat, 0.32, 0.92, -0.12);
          addPart(g, new THREE.SphereGeometry(0.042, 10, 10), cushionAccentMat, 0.45, 0.92, 0.04);
          return g;
        }
        case 'mini_bar': {
          const g = new THREE.Group();
          addPart(g, new THREE.BoxGeometry(2.1, 1.05, 0.68), walnutMat, 0, 0.525, 0);
          addPart(g, new THREE.BoxGeometry(2.18, 0.06, 0.78), quartzMat, 0, 1.07, 0);
          addPart(g, new THREE.BoxGeometry(1.9, 0.06, 0.08), warmLampMat, 0, 0.96, 0.36);
          for (const bx of [-0.62, -0.22, 0.2, 0.6]) {
            addPart(g, new THREE.CylinderGeometry(0.045, 0.048, 0.28, 10), bx < 0 ? screenCyanMat : brassMat, bx, 1.24, -0.12);
          }
          return g;
        }
        case 'aquarium_wall': {
          const g = new THREE.Group();
          const waterMat = this.trackMat(new THREE.MeshPhysicalMaterial({ color: 0x0284c7, roughness: 0.1, transmission: 0.45, transparent: true, opacity: 0.8 }));
          addPart(g, new THREE.BoxGeometry(2.4, 0.85, 0.56), walnutMat, 0, 0.425, 0);
          addPart(g, new THREE.BoxGeometry(2.3, 1.05, 0.46), waterMat, 0, 1.38, 0);
          addPart(g, new THREE.BoxGeometry(2.42, 0.1, 0.52), darkMetalMat, 0, 1.94, 0);
          addPart(g, new THREE.BoxGeometry(2.18, 0.04, 0.14), screenCyanMat, 0, 1.88, 0);
          addPart(g, new THREE.SphereGeometry(0.06, 8, 8), cushionAccentMat, -0.5, 1.4, 0.06);
          addPart(g, new THREE.SphereGeometry(0.05, 8, 8), brassMat, 0.42, 1.52, -0.05);
          return g;
        }
        case 'bookshelf_lux': {
          const g = new THREE.Group();
          addPart(g, new THREE.BoxGeometry(1.75, 2.35, 0.42), walnutMat, 0, 1.175, 0);
          for (const sy of [0.5, 1.0, 1.5, 2.0]) {
            addPart(g, new THREE.BoxGeometry(1.62, 0.04, 0.36), darkMetalMat, 0, sy, 0.03);
            for (const bx of [-0.55, -0.22, 0.12, 0.46]) {
              addPart(g, new THREE.BoxGeometry(0.14, 0.28, 0.24), bx < 0 ? accentWallMat : brassMat, bx, sy + 0.16, 0.04);
            }
          }
          return g;
        }
        case 'floor_lamp_arc': {
          const g = new THREE.Group();
          addPart(g, new THREE.CylinderGeometry(0.24, 0.28, 0.08, 16), quartzMat, 0, 0.04, 0);
          addPart(g, new THREE.CylinderGeometry(0.024, 0.032, 1.85, 8), brassMat, 0, 0.96, 0);
          addPart(g, new THREE.BoxGeometry(0.75, 0.035, 0.035), brassMat, 0.36, 1.88, 0);
          addPart(g, new THREE.SphereGeometry(0.18, 12, 10), warmLampMat, 0.72, 1.78, 0);
          return g;
        }
        case 'rug_persian': {
          const g = new THREE.Group();
          const rugMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.94, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
          const borderMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.88 }));
          addPart(g, new THREE.BoxGeometry(3.4, 0.024, 2.4), rugMat, 0, 0.012, 0);
          addPart(g, new THREE.BoxGeometry(3.0, 0.028, 2.0), borderMat, 0, 0.014, 0);
          addPart(g, new THREE.BoxGeometry(2.7, 0.032, 1.7), rugMat, 0, 0.016, 0);
          return g;
        }
        case 'car_sim_rig': {
          const g = new THREE.Group();
          addPart(g, new THREE.BoxGeometry(0.95, 0.08, 1.72), darkMetalMat, 0, 0.04, 0);
          addPart(g, new THREE.BoxGeometry(0.56, 0.14, 0.62), cushionAccentMat, 0, 0.28, 0.38);
          addPart(g, new THREE.BoxGeometry(0.54, 0.82, 0.12), cushionAccentMat, 0, 0.68, 0.68, 0.2, 0, 0);
          addPart(g, new THREE.CylinderGeometry(0.17, 0.17, 0.05, 14), chromeMat, 0, 0.72, -0.05, Math.PI / 2, 0, 0);
          addPart(g, new THREE.BoxGeometry(0.68, 0.42, 0.04), screenCyanMat, 0, 1.02, -0.58);
          addPart(g, new THREE.BoxGeometry(0.58, 0.4, 0.04), screenCyanMat, -0.62, 1.02, -0.4, 0, 0.42, 0);
          addPart(g, new THREE.BoxGeometry(0.58, 0.4, 0.04), screenCyanMat, 0.62, 1.02, -0.4, 0, -0.42, 0);
          return g;
        }
      }
    };

    if (isHighRiseUnit) {
      // =====================================================================
      // BESPOKE HIGH-RISE UNIT INTERIORS (Zero copy-paste ground-floor house!)
      // =====================================================================
      const isDorm = propertyTier === 'dorm_studio';
      const isApt = propertyTier === 'apt_1br';
      const isSathorn = propertyTier === 'condo_sathorn';
      const isPent = propertyTier === 'penthouse_sky' || propertyTier === 'penthouse_duplex';
      const isDuplex = propertyTier === 'penthouse_duplex';

      const halfW = isDorm ? 3.4 : isApt ? 5.3 : isPent ? 9.3 : isSathorn ? 8.2 : 7.2;
      const halfD = isDorm ? 2.9 : isApt ? 3.9 : isPent ? 6.0 : isSathorn ? 5.3 : 4.8;
      this.bounds = { minX: -halfW - 1, maxX: halfW + 1, minZ: -halfD - 3, maxZ: halfD + 2 };

      const unitFloorMat = isDorm
        ? kitchenTileMat
        : isApt
        ? oakFloorMat
        : isSathorn
        ? this.trackMat(new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.34, metalness: 0.14 }))
        : isPent
        ? this.trackMat(new THREE.MeshStandardMaterial({ color: 0x26211e, roughness: 0.22, metalness: 0.16, envMapIntensity: 1.2 }))
        : oakFloorMat;
      const unitWallMat = isDorm
        ? this.trackMat(new THREE.MeshStandardMaterial({ color: 0xd8cfc2, roughness: 0.9 }))
        : isApt
        ? this.trackMat(new THREE.MeshStandardMaterial({ color: 0xc5cbd1, roughness: 0.85 }))
        : isSathorn
        ? this.trackMat(new THREE.MeshStandardMaterial({ color: 0x242b36, roughness: 0.72 }))
        : isPent
        ? this.trackMat(new THREE.MeshStandardMaterial({ color: 0x2f2d2b, roughness: 0.62, metalness: 0.06 }))
        : plasterWallMat;
      const trimMat = isPent ? brassMat : darkMetalMat;

      // Unit floor slab + recessed bath corner slab
      addFloorSlab(-halfW, -halfD, halfW, halfD, 0, unitFloorMat);
      addFloorSlab(halfW - (isDorm ? 2.0 : 3.2), halfD - (isDorm ? 2.0 : 3.0), halfW, halfD, 0.01, bathTileMat);

      // Panoramic back wall overlooking the Bangkok skyline at the exact floor altitude!
      addWindowWall(-halfW, -halfD, halfW, -halfD, 0, groundH);
      // Corner glass on Sathorn condo & Penthouses for sweeping wrap-around skyline view
      if (isSathorn || isPent) {
        addWindowWall(-halfW, -halfD, -halfW, halfD * 0.25, 0, groundH);
        addWall(-halfW, halfD * 0.25, -halfW, halfD, 0, groundH, unitWallMat);
      } else {
        addWall(-halfW, -halfD, -halfW, halfD, 0, groundH, unitWallMat);
      }
      addWall(halfW, -halfD, halfW, halfD, 0, groundH, unitWallMat);

      // Front corridor wall with private elevator foyer door!
      const doorX = isDorm ? -0.7 : -1.5;
      addWall(-halfW, halfD, doorX, halfD, 0, groundH, unitWallMat);
      addWall(doorX + 1.45, halfD, halfW, halfD, 0, groundH, unitWallMat);
      addWall(doorX, halfD, doorX + 1.45, halfD, 2.38, groundH - 2.38, unitWallMat, false);
      addAnimatedDoor(doorX, 0, halfD, 1.45, 'x', -1);

      // Gold/steel elevator portal frame right outside the door so you feel inside a real high-rise tower
      addPart(this.root, new THREE.BoxGeometry(2.1, 2.55, 0.14), trimMat, doorX + 0.72, 1.28, halfD + 2.45);
      addPart(this.root, new THREE.BoxGeometry(1.72, 2.28, 0.16), chromeMat, doorX + 0.72, 1.15, halfD + 2.46);
      addPart(this.root, new THREE.BoxGeometry(0.45, 0.14, 0.08), rgbLedMat, doorX + 0.72, 2.42, halfD + 2.52);

      // Flat ceiling slab (open stairwell void if Duplex Penthouse!)
      if (!isDuplex) {
        addFloorSlab(-halfW - 0.1, -halfD - 0.1, halfW + 0.1, halfD + 0.1, groundH, unitWallMat);
      }

      // Inner room partition tailored to each archetype
      if (isDorm) {
        // Thai Dorm Studio (Floor 4): Single bed, study desk, mini kitchenette, tiled corner bath
        addWall(halfW - 2.0, halfD - 2.0, halfW, halfD - 2.0, 0, groundH, unitWallMat);
        const sBed = buildSculptedBed(1.25, 2.0);
        sBed.position.set(-2.2, 0, -1.35);
        const sDesk = buildSculptedPcDesk();
        sDesk.scale.set(0.76, 0.9, 0.85);
        sDesk.position.set(-1.9, 0, 1.5);
        sDesk.rotation.y = Math.PI / 2;
        const sFridge = buildSculptedSmartFridge();
        sFridge.scale.set(0.72, 0.82, 0.72);
        sFridge.position.set(1.1, 0, -2.3);
        const sSink = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.4, 0.86, 0.62)), walnutMat);
        sSink.position.set(2.3, 0.43, -2.4);
        const sSinkTop = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.44, 0.05, 0.66)), quartzMat);
        sSinkTop.position.set(2.3, 0.89, -2.4);
        const sShower = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 10)), chromeMat);
        sShower.position.set(halfW - 0.75, 2.25, halfD - 0.75);
        this.root.add(sBed, sDesk, sFridge, sSink, sSinkTop, sShower);
        addFloorCollider(-2.9, -1.5, -2.4, -0.3);
        addFloorCollider(1.5, 3.1, -2.8, -2.0);

        this.spawnPoint = { x: 0.0, y: 0, z: 1.5, heading: Math.PI };
        this.interactiveZones.push(
          { id: 'home_exit', labelTh: 'ออกจากหอพักชั้น 4 (ลงลิฟต์สู่เมือง)', action: 'exit_home', x: 0.0, y: 0, z: halfD - 0.1, radius: 1.9 },
          { id: 'home_sleep', labelTh: 'นอนพักผ่อน (เตียงเดี่ยว)', action: 'sleep', x: -1.4, y: 0, z: -1.2, radius: 2.0 },
          { id: 'home_pc', labelTh: 'เปิดคอมพิวเตอร์ / โต๊ะทำงาน', action: 'computer', x: -1.1, y: 0, z: 1.4, radius: 1.9 },
          { id: 'home_cook', labelTh: 'ทำมาม่า / หยิบของจากตู้เย็น', action: 'cook', x: 1.8, y: 0, z: -1.7, radius: 1.8 },
          { id: 'home_shower', labelTh: 'อาบน้ำ (ห้องน้ำหอพัก)', action: 'shower', x: halfW - 1.1, y: 0, z: halfD - 1.1, radius: 1.7 }
        );
      } else {
        // 1-BR Apartment / High-Rise Condo / Sathorn Corner / Chao Phraya Sky Penthouse / Duplex!
        // Bath glass enclosure in front-right corner
        addWall(halfW - 3.2, halfD - 3.0, halfW, halfD - 3.0, 0, groundH, unitWallMat);
        addWall(halfW - 3.2, halfD - 3.0, halfW - 3.2, halfD - 1.6, 0, groundH, unitWallMat);
        addWall(halfW - 3.2, halfD - 0.3, halfW - 3.2, halfD, 0, groundH, unitWallMat);
        addWall(halfW - 3.2, halfD - 1.6, halfW - 3.2, halfD - 0.3, 2.38, groundH - 2.38, unitWallMat, false);
        addAnimatedDoor(halfW - 3.2, 0, halfD - 1.6, 1.3, 'z', 1);
        addPart(this.root, new THREE.BoxGeometry(0.06, 2.25, 1.65), clearGlassMat, halfW - 1.5, 1.13, halfD - 1.1);
        addPart(this.root, new THREE.CylinderGeometry(0.16, 0.16, 0.04, 12), chromeMat, halfW - 0.65, 2.35, halfD - 1.1);
        addPart(this.root, new THREE.BoxGeometry(1.4, 0.62, 0.52), walnutMat, halfW - 2.35, 0.5, halfD - 0.4);
        addPart(this.root, new THREE.BoxGeometry(1.46, 0.05, 0.56), quartzMat, halfW - 2.35, 0.84, halfD - 0.4);

        // Separate Bedroom Partition Wall (privacy for Apt & Condos!)
        if (!isDuplex) {
          addWall(-halfW + (isApt ? 4.4 : 5.4), -halfD + 0.2, -halfW + (isApt ? 4.4 : 5.4), 0.6, 0, groundH, unitWallMat);
        }

        // Living Lounge Facing Panoramic Skyline Windows
        const uRug = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(isPent ? 6.2 : 4.2, 0.03, isPent ? 3.8 : 2.9)),
          this.trackMat(new THREE.MeshStandardMaterial({ color: isSathorn ? 0x334155 : isPent ? 0xe5e7eb : 0xd6cfc2, roughness: 0.92 }))
        );
        uRug.position.set(isApt ? 0.6 : 0.4, 0.015, 0.4);
        const uSofa = buildSculptedLShapedSofa();
        uSofa.position.set(isApt ? 0.6 : 0.4, 0, 1.35);
        if (isApt) uSofa.scale.set(0.82, 0.92, 0.86);
        const uCoffee = buildSculptedCoffeeTable();
        uCoffee.position.set(isApt ? 0.6 : 0.4, 0, -0.25);
        const uMedia = buildSculptedMediaWall();
        uMedia.position.set(isApt ? 0.6 : 0.4, 0, -halfD + 0.55);
        if (isApt) uMedia.scale.set(0.82, 0.9, 0.85);
        const uPlant = buildSculptedPlant();
        uPlant.position.set(halfW - 0.9, 0, -halfD + 0.9);
        this.root.add(uRug, uSofa, uCoffee, uMedia, uPlant);
        addFloorCollider(-1.2, 2.0, 0.85, 1.9);
        addFloorCollider(-0.35, 1.15, -0.65, 0.15);

        // Chef's Galley / Marble Island Kitchen on East Wing
        const kitX = halfW - (isApt ? 1.7 : 2.6);
        const kitZ = -halfD + 1.8;
        addPart(this.root, new THREE.BoxGeometry(isPent ? 3.8 : 2.6, 0.88, 0.82), isPent ? quartzMat : walnutMat, kitX, 0.44, -halfD + 0.72);
        addPart(this.root, new THREE.BoxGeometry(isPent ? 3.86 : 2.66, 0.05, 0.86), quartzMat, kitX, 0.9, -halfD + 0.72);
        if (isPent || !isApt) {
          addPart(this.root, new THREE.BoxGeometry(isPent ? 3.4 : 2.2, 0.88, 0.95), isSathorn ? darkMetalMat : accentWallMat, kitX - 0.3, 0.44, kitZ + 1.15);
          addPart(this.root, new THREE.BoxGeometry(isPent ? 3.55 : 2.35, 0.06, 1.08), quartzMat, kitX - 0.3, 0.9, kitZ + 1.15);
        }
        const uFridge = buildSculptedSmartFridge();
        uFridge.position.set(halfW - 0.65, 0, -halfD + 2.4);
        uFridge.rotation.y = -Math.PI / 2;
        this.root.add(uFridge);

        // Penthouse Wine Bar Wall with Glowing Backlit Shelves
        if (isPent) {
          addPart(this.root, new THREE.BoxGeometry(0.65, 2.7, 3.6), walnutMat, halfW - 0.45, 1.35, 0.6);
          addPart(this.root, new THREE.BoxGeometry(0.08, 2.1, 3.2), warmLampMat, halfW - 0.72, 1.45, 0.6);
          const uDining = buildSculptedDiningSet();
          uDining.position.set(3.4, 0, 1.2);
          this.root.add(uDining);
        }

        // Panoramic PC Trading Studio (clear of floating staircase in duplex penthouse!)
        const uDesk = buildSculptedPcDesk();
        if (isDuplex) {
          uDesk.position.set(-3.3, 0, -4.45);
          uDesk.rotation.y = 0;
          addFloorCollider(-4.35, -2.25, -4.95, -3.55);
        } else {
          uDesk.position.set(-halfW + 1.85, 0, 2.1);
          uDesk.rotation.y = Math.PI / 2;
          addFloorCollider(-halfW + 1.2, -halfW + 2.5, 1.0, 3.2);
        }
        this.root.add(uDesk);

        if (isDuplex) {
          // Real Floating Steel & Oak Staircase climbing to the 59th-Floor Glass Mezzanine Loft!
          const numSteps = 16;
          const zStart = 2.8;
          const zEnd = -3.6;
          const stepDepth = (zStart - zEnd) / numSteps;
          const stepRise = this.secondFloorY / numSteps;
          for (let s = 0; s < numSteps; s++) {
            const tread = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.9, 0.12, stepDepth + 0.04)), walnutMat);
            tread.position.set(-6.25, (s + 0.5) * stepRise, zStart - (s + 0.5) * stepDepth);
            this.root.add(tread);
          }
          // Grounded steel center spine stringer & glass inner handrail
          const stairRunLen = Math.hypot(zStart - zEnd, this.secondFloorY);
          const stairAngle = Math.atan2(this.secondFloorY, zStart - zEnd);
          const stairStringer = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.24, 0.22, stairRunLen)), darkMetalMat);
          stairStringer.position.set(-6.25, this.secondFloorY * 0.5 - 0.14, (zStart + zEnd) * 0.5);
          stairStringer.rotation.x = stairAngle;
          const stairRail = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.06, 0.92, stairRunLen)), clearGlassMat);
          stairRail.position.set(-5.3, this.secondFloorY * 0.5 + 0.5, (zStart + zEnd) * 0.5);
          stairRail.rotation.x = stairAngle;
          this.root.add(stairStringer, stairRail);

          const y2 = this.secondFloorY;
          addFloorSlab(-halfW, -halfD, halfW, -3.6, y2, unitFloorMat);
          addFloorSlab(-5.1, -3.6, halfW, 3.6, y2, unitFloorMat);
          const mezRail = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(halfW + 5.1, 1.05, 0.08)), clearGlassMat);
          mezRail.position.set((halfW - 5.1) * 0.5, y2 + 0.52, 3.55);
          this.root.add(mezRail);
          addFloorSlab(-halfW, -halfD, halfW, halfD, y2 + 3.4, unitWallMat); // Penthouse skylight roof

          const dupBed = buildSculptedBed(2.4, 2.55);
          dupBed.position.set(1.2, y2, -1.6);
          const dupL1 = buildSculptedNightstandAndLamp();
          dupL1.position.set(-0.45, y2, -2.55);
          const dupL2 = buildSculptedNightstandAndLamp();
          dupL2.position.set(2.85, y2, -2.55);
          this.root.add(dupBed, dupL1, dupL2);

          const upperLight = new THREE.PointLight(0xfff4de, 36, 24, 1.5);
          upperLight.position.set(0.5, y2 + 2.8, -0.5);
          this.root.add(upperLight);

          this.interactiveZones.push(
            { id: 'home_sleep', labelTh: 'นอนพักผ่อน (มาสเตอร์สวีทชั้นลอย 59)', action: 'sleep', x: 1.2, y: y2, z: -1.6, radius: 2.8 }
          );
        } else {
          const uBed = buildSculptedBed(isPent ? 2.4 : isApt ? 1.75 : 2.15, isPent ? 2.5 : 2.3);
          uBed.position.set(-halfW + (isApt ? 2.1 : 2.6), 0, -halfD + 2.0);
          const uLamp = buildSculptedNightstandAndLamp();
          uLamp.position.set(-halfW + (isApt ? 3.45 : 4.2), 0, -halfD + 1.0);
          this.root.add(uBed, uLamp);
          addFloorCollider(-halfW + 0.8, -halfW + 3.8, -halfD + 0.6, -halfD + 3.3);
          this.interactiveZones.push(
            { id: 'home_sleep', labelTh: `นอนพักผ่อน (${this.floorLabelTh})`, action: 'sleep', x: -halfW + (isApt ? 2.1 : 2.6), y: 0, z: -halfD + 2.8, radius: 2.5 }
          );
        }

        this.spawnPoint = { x: doorX + 0.72, y: 0, z: halfD - 1.5, heading: Math.PI };
        this.interactiveZones.push(
          { id: 'home_exit', labelTh: `ออกจาก ${this.floorLabelTh} (ลงลิฟต์สู่เมือง)`, action: 'exit_home', x: doorX + 0.72, y: 0, z: halfD - 0.1, radius: 2.2 },
          { id: 'home_pc', labelTh: 'เปิดคอมพิวเตอร์ & ตลาดหุ้น', action: 'computer', x: isDuplex ? -3.3 : -halfW + 2.2, y: 0, z: isDuplex ? -3.3 : 2.1, radius: 2.3 },
          { id: 'home_cook', labelTh: isPent ? 'ทำอาหาร & ชิมไวน์ (ครัวหินอ่อน)' : 'ทำอาหารในครัวคอนโด', action: 'cook', x: kitX, y: 0, z: kitZ + 1.4, radius: 2.3 },
          { id: 'home_shower', labelTh: 'อาบน้ำ Rain Shower', action: 'shower', x: halfW - 1.4, y: 0, z: halfD - 1.4, radius: 2.2 },
          { id: 'home_tv', labelTh: 'พักผ่อนชมวิวกรุงเทพฯ & ดูทีวี', action: 'tv_relax', x: isApt ? 0.6 : 0.4, y: 0, z: 0.9, radius: 2.5 }
        );
      }

      // Warm Architectural Lighting tailored to floor mood
      const livLight = new THREE.PointLight(isPent ? 0xffd8a8 : isDorm ? 0xffe8cc : 0xffe2be, isPent ? 30 : 22, isPent ? 26 : 18, 1.65);
      livLight.position.set(0.2, groundH - 0.4, 0.2);
      const backRim = new THREE.PointLight(isSathorn || isPent ? 0x93c5fd : 0xfef3c7, 22, 18, 1.5);
      backRim.position.set(-halfW * 0.45, groundH - 0.5, -halfD + 1.2);
      this.root.add(livLight, backRim);

      this.placedFurnitureBuilder = buildSculptedFurnitureByKind;
      this.syncPlacedFurniture(placedFurniture);
      return;
    }

    // Living Room: Woven Textured Area Rug + Sculpted L-Sofa + Glass Coffee Table + Media Wall + Indoor Palms
    const rug = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(4.6, 0.036, 3.4)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xd6cfc2,
          roughness: 0.95,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      )
    );
    rug.position.set(-2.4, 0.024, 0.7);
    rug.receiveShadow = true;
    this.root.add(rug);

    // Architectural Polish: Walnut Baseboard Molding, Framed Abstract Wall Art & Ceiling Cove Glow
    const baseboardMat = walnutMat;
    addPart(this.root, new THREE.BoxGeometry(15.2, 0.14, 0.08), baseboardMat, 0.2, 0.07, -6.22);
    addPart(this.root, new THREE.BoxGeometry(0.08, 0.14, 12.2), baseboardMat, -7.22, 0.07, 0);
    const makeAbstractArtTex = (palette: [string, string, string, string]): THREE.CanvasTexture => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 192;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = palette[0];
      ctx.fillRect(0, 0, 256, 192);
      ctx.fillStyle = palette[1];
      ctx.beginPath();
      ctx.arc(82, 92, 68, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = palette[2];
      ctx.fillRect(118, 42, 96, 118);
      ctx.fillStyle = palette[3];
      ctx.beginPath();
      ctx.moveTo(28, 165);
      ctx.lineTo(148, 86);
      ctx.lineTo(222, 168);
      ctx.closePath();
      ctx.fill();
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      this.textures.push(tx);
      return tx;
    };
    const art1Tex = makeAbstractArtTex(['#f5efe6', '#d97706', '#1e293b', '#e2e8f0']);
    const art2Tex = makeAbstractArtTex(['#0f172a', '#0284c7', '#f59e0b', '#e2e8f0']);
    const art1Frame = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.06, 1.32, 1.92)), darkMetalMat);
    art1Frame.position.set(-7.18, 1.95, 0.6);
    const art1Canvas = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(1.78, 1.18)),
      this.trackMat(new THREE.MeshBasicMaterial({ map: art1Tex }))
    );
    art1Canvas.rotation.y = Math.PI / 2;
    art1Canvas.position.set(-7.14, 1.95, 0.6);
    const art2Frame = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.86, 1.26, 0.06)), brassMat);
    art2Frame.position.set(1.25, 2.02, -6.18);
    const art2Canvas = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(1.72, 1.12)),
      this.trackMat(new THREE.MeshBasicMaterial({ map: art2Tex }))
    );
    art2Canvas.position.set(1.25, 2.02, -6.14);
    const coveMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xffe4b5 }));
    addPart(this.root, new THREE.BoxGeometry(6.8, 0.05, 0.14), coveMat, -2.5, 3.44, -4.6);
    addPart(this.root, new THREE.BoxGeometry(6.8, 0.05, 0.14), coveMat, -2.5, 3.44, 3.1);
    this.root.add(art1Frame, art1Canvas, art2Frame, art2Canvas);

    const sofa = buildSculptedLShapedSofa();
    sofa.position.set(-2.5, 0, 2.15);
    const coffeeTbl = buildSculptedCoffeeTable();
    coffeeTbl.position.set(-2.5, 0, 0.55);
    const mediaWall = buildSculptedMediaWall();
    mediaWall.position.set(-2.5, 0, -5.02);
    const livingPlant = buildSculptedPlant();
    livingPlant.position.set(-6.75, 0, -4.65);
    this.root.add(sofa, coffeeTbl, mediaWall, livingPlant);

    // Tight ground-floor furniture colliders so player never clips through living-room pieces
    addFloorCollider(-4.16, -0.84, 1.65, 2.68); // L-sofa main section
    addFloorCollider(-1.98, -0.84, 0.72, 1.68); // L-sofa chaise section
    addFloorCollider(-3.26, -1.74, 0.12, 0.98); // Glass coffee table
    addFloorCollider(-4.35, -0.65, -5.36, -4.72); // Media wall credenza + speakers

    // Spinning Architectural Ceiling Fan
    const fan = new THREE.Group();
    fan.position.set(-2.2, 3.25, 0.5);
    const fanHub = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.22, 12)), darkMetalMat);
    fan.add(fanHub);
    const bladeGeo = this.trackGeo(new THREE.BoxGeometry(1.45, 0.04, 0.18));
    for (let b = 0; b < 4; b++) {
      const bl = new THREE.Mesh(bladeGeo, walnutMat);
      bl.rotation.y = (b / 4) * Math.PI * 2;
      bl.position.set(Math.cos(bl.rotation.y) * 0.72, -0.02, -Math.sin(bl.rotation.y) * 0.72);
      fan.add(bl);
    }
    this.ceilingFan = fan;
    this.root.add(fan);

    // Kitchen Wing: Sculpted Cabinets, Recessed Stainless Sink & Faucet, Induction Cooktop, Range Hood, Bar Stools, Smart Fridge, Dining Set
    const kitchenGroup = new THREE.Group();
    addPart(kitchenGroup, new THREE.BoxGeometry(4.4, 0.88, 0.7), walnutMat, 5.4, 0.44, -5.9);
    addPart(kitchenGroup, new THREE.BoxGeometry(4.46, 0.05, 0.75), quartzMat, 5.4, 0.905, -5.9);
    addPart(kitchenGroup, new THREE.BoxGeometry(0.7, 0.88, 4.6), walnutMat, 7.4, 0.44, -3.5);
    addPart(kitchenGroup, new THREE.BoxGeometry(0.75, 0.05, 4.66), quartzMat, 7.4, 0.905, -3.5);
    // Cabinet drawer seams & brushed handles
    for (let kx = 3.6; kx <= 7.0; kx += 0.85) {
      addPart(kitchenGroup, new THREE.BoxGeometry(0.76, 0.72, 0.025), quartzMat, kx, 0.46, -5.54);
      addPart(kitchenGroup, new THREE.BoxGeometry(0.2, 0.02, 0.025), chromeMat, kx, 0.72, -5.51);
    }
    // Recessed Sink + Chrome Gooseneck Faucet (on back counter)
    addPart(kitchenGroup, new THREE.BoxGeometry(0.86, 0.03, 0.48), darkMetalMat, 4.35, 0.935, -5.88);
    addPart(kitchenGroup, new THREE.CylinderGeometry(0.02, 0.025, 0.34, 8), chromeMat, 4.35, 1.1, -6.12);
    addPart(kitchenGroup, new THREE.BoxGeometry(0.03, 0.03, 0.2), chromeMat, 4.35, 1.26, -6.02);
    // Induction Cooktop + 4 Burners + Overhead Stainless Range Hood
    addPart(kitchenGroup, new THREE.BoxGeometry(0.92, 0.025, 0.52), darkMetalMat, 6.2, 0.935, -5.88);
    for (const [bx, bz] of [[6.0, -5.98], [6.4, -5.98], [6.0, -5.78], [6.4, -5.78]]) {
      addPart(kitchenGroup, new THREE.CylinderGeometry(0.09, 0.09, 0.015, 12), brassMat, bx, 0.95, bz);
    }
    addPart(kitchenGroup, new THREE.BoxGeometry(1.05, 0.22, 0.68), chromeMat, 6.2, 2.38, -5.88);
    addPart(kitchenGroup, new THREE.BoxGeometry(0.32, 0.95, 0.3), chromeMat, 6.2, 2.95, -5.95);
    // Espresso Machine on East Counter
    addPart(kitchenGroup, new THREE.BoxGeometry(0.34, 0.38, 0.32), darkMetalMat, 7.36, 1.12, -2.5);
    addPart(kitchenGroup, new THREE.BoxGeometry(0.24, 0.14, 0.03), chromeMat, 7.18, 1.18, -2.5);
    // Marble Kitchen Island + 3 Chrome Bar Stools
    const islandPlaceholder = new THREE.Group();
    addPart(islandPlaceholder, new THREE.BoxGeometry(2.35, 0.88, 0.92), accentWallMat, 4.6, 0.44, -3.1);
    addPart(islandPlaceholder, new THREE.BoxGeometry(2.46, 0.055, 1.06), quartzMat, 4.6, 0.905, -3.1);
    kitchenGroup.add(islandPlaceholder);
    for (const sx of [3.8, 4.6, 5.4]) {
      addPart(kitchenGroup, new THREE.CylinderGeometry(0.025, 0.03, 0.62, 8), chromeMat, sx, 0.32, -2.35);
      addPart(kitchenGroup, new THREE.CylinderGeometry(0.2, 0.2, 0.04, 12), chromeMat, sx, 0.02, -2.35);
      addPart(kitchenGroup, new THREE.CylinderGeometry(0.19, 0.18, 0.07, 12), walnutMat, sx, 0.65, -2.35);
    }
    this.root.add(kitchenGroup);

    const fridge = buildSculptedSmartFridge();
    fridge.position.set(2.45, 0, -5.88);
    const diningSet = buildSculptedDiningSet();
    diningSet.position.set(4.8, 0, 0.4);
    this.root.add(fridge, diningSet);

    // Tight ground-floor kitchen & dining colliders
    addFloorCollider(3.2, 7.75, -6.32, -5.52); // Back kitchen counter
    addFloorCollider(7.04, 7.8, -5.8, -1.2); // East kitchen counter
    addFloorCollider(3.35, 5.85, -3.65, -2.55); // Marble island
    addFloorCollider(1.95, 2.95, -6.32, -5.42); // Smart fridge
    addFloorCollider(3.8, 5.8, -0.45, 1.25); // Dining table + tucked chairs

    // Tiled Bathroom Wing: Glass Walk-In Rain Shower + Illuminated Vanity Mirror + Vessel Basin + Sculpted Porcelain Toilet
    const bathGroup = new THREE.Group();
    addPart(bathGroup, new THREE.BoxGeometry(0.06, 2.25, 1.72), clearGlassMat, 4.8, 1.125, 4.95);
    addPart(bathGroup, new THREE.BoxGeometry(0.08, 2.25, 0.06), darkMetalMat, 4.8, 1.125, 4.1);
    addPart(bathGroup, new THREE.BoxGeometry(0.08, 2.25, 0.06), darkMetalMat, 4.8, 1.125, 5.8);
    addPart(bathGroup, new THREE.CylinderGeometry(0.16, 0.16, 0.04, 12), chromeMat, 6.0, 2.38, 4.95);
    addPart(bathGroup, new THREE.CylinderGeometry(0.02, 0.02, 0.88, 8), chromeMat, 6.44, 1.98, 4.95);
    // Floating Walnut & Quartz Vanity + Vessel Sink + Backlit Mirror
    addPart(bathGroup, new THREE.BoxGeometry(1.56, 0.64, 0.56), walnutMat, 3.2, 0.52, 5.5);
    addPart(bathGroup, new THREE.BoxGeometry(1.6, 0.05, 0.6), quartzMat, 3.2, 0.865, 5.5);
    addPart(bathGroup, new THREE.CylinderGeometry(0.24, 0.19, 0.14, 14), quartzMat, 3.2, 0.96, 5.48);
    addPart(bathGroup, new THREE.CylinderGeometry(0.018, 0.02, 0.2, 8), chromeMat, 3.2, 0.98, 5.68);
    addPart(bathGroup, new THREE.BoxGeometry(1.36, 0.98, 0.04), screenCyanMat, 3.2, 1.66, 5.83);
    addPart(bathGroup, new THREE.BoxGeometry(1.26, 0.88, 0.025), chromeMat, 3.2, 1.66, 5.815);
    // Sculpted Porcelain Toilet (Pedestal + Bowl Rim + Lid + Cistern Tank)
    addPart(bathGroup, new THREE.CylinderGeometry(0.16, 0.19, 0.34, 12), quartzMat, 6.1, 0.17, 3.32);
    addPart(bathGroup, new THREE.CylinderGeometry(0.24, 0.2, 0.14, 14), quartzMat, 6.1, 0.39, 3.36);
    addPart(bathGroup, new THREE.BoxGeometry(0.42, 0.44, 0.2), quartzMat, 6.1, 0.62, 3.08);
    addPart(bathGroup, new THREE.CylinderGeometry(0.03, 0.03, 0.03, 8), chromeMat, 6.1, 0.85, 3.08);
    this.root.add(bathGroup);

    addFloorCollider(2.4, 4.0, 5.18, 5.82); // Bathroom vanity
    addFloorCollider(4.74, 4.86, 4.08, 5.84); // Walk-in shower glass divider
    addFloorCollider(5.82, 6.38, 2.95, 3.65); // Bathroom toilet

    // =========================================================================
    // 4. REAL 16-STEP OAK STAIRCASE + FULL WALLED 2ND FLOOR + OUTDOOR BALCONY!
    // =========================================================================
    const bedPlaceholders: THREE.Object3D[] = [];
    let deskPlaceholder: THREE.Object3D | null = null;
    let wardrobePlaceholder: THREE.Object3D | null = null;

    if (hasSecondFloor) {
      // Staircase climbs along X in [-7.2 .. -5.2] from Z = +2.8 (y=0) to Z = -3.6 (y=3.6)
      const numSteps = 16;
      const zStart = 2.8;
      const zEnd = -3.6;
      const stepDepth = (zStart - zEnd) / numSteps;
      const stepRise = this.secondFloorY / numSteps;
      for (let s = 0; s < numSteps; s++) {
        const tread = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.9, 0.14, stepDepth + 0.05)), walnutMat);
        tread.position.set(-6.25, (s + 0.5) * stepRise, zStart - (s + 0.5) * stepDepth);
        tread.castShadow = true;
        tread.receiveShadow = true;
        this.root.add(tread);
      }
      // Glass stair handrail along inner stair edge (X = -5.28)
      const railLen = Math.hypot(zStart - zEnd, this.secondFloorY);
      const stairRail = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.06, 0.95, railLen)), clearGlassMat);
      stairRail.position.set(-5.28, this.secondFloorY * 0.5 + 0.55, (zStart + zEnd) * 0.5);
      stairRail.rotation.x = Math.atan2(this.secondFloorY, zStart - zEnd);
      this.root.add(stairRail);

      // Full-Walled 2nd Floor Slab (leaving clean open stairwell cutout at X < -5.1, Z > -3.6)
      const y2 = this.secondFloorY;
      addFloorSlab(-7.5, -5.5, 8.0, -3.6, y2, oakFloorMat); // Upper back corridor & landing
      addFloorSlab(-5.1, -3.6, 8.0, 5.5, y2, oakFloorMat); // Full 2nd floor rooms
      // Outdoor 2nd-Floor Balcony Deck projecting forward (X in [-4.5 .. +4.5], Z in [5.5 .. 8.2])
      addFloorSlab(-4.5, 5.5, 4.5, 8.2, y2, oakFloorMat);

      // Glass Balcony Railing
      const balcFront = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(9.0, 1.05, 0.08)), clearGlassMat);
      balcFront.position.set(0, y2 + 0.52, 8.16);
      const balcLeft = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.08, 1.05, 2.7)), clearGlassMat);
      balcLeft.position.set(-4.46, y2 + 0.52, 6.85);
      const balcRight = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.08, 1.05, 2.7)), clearGlassMat);
      balcRight.position.set(4.46, y2 + 0.52, 6.85);
      this.root.add(balcFront, balcLeft, balcRight);

      // 2nd Floor Exterior Walls + Panoramic Windows + Master Bedroom Enclosure
      const h2 = 3.2;
      addWall(-7.5, -5.5, -7.5, 5.5, y2, h2, plasterWallMat, false);
      addWindowWall(-7.5, -5.5, 8.0, -5.5, y2, h2);
      addWall(8.0, -5.5, 8.0, 5.5, y2, h2, plasterWallMat, false);
      // Front 2nd-floor wall with framed balcony doorway at X in [-1.4 .. 0.0] + fixed glass sidelight [0.0 .. +1.4]
      addWall(-7.5, 5.5, -1.4, 5.5, y2, h2, plasterWallMat, false);
      addWall(1.4, 5.5, 8.0, 5.5, y2, h2, plasterWallMat, false);
      addWall(-1.4, 5.5, 1.4, 5.5, y2 + 2.38, h2 - 2.38, plasterWallMat, false);
      const balcSidelight = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.4, 2.38, 0.06)), clearGlassMat);
      balcSidelight.position.set(0.7, y2 + 1.19, 5.5);
      this.root.add(balcSidelight);
      addAnimatedDoor(-1.4, y2, 5.5, 1.4, 'x', 1); // Balcony Door!

      // Master Bedroom Partition Wall on 2nd Floor (X = 1.5, with doorway at Z in [-3.4 .. -2.0])
      addWall(1.5, -5.5, 1.5, -3.4, y2, h2, accentWallMat, false);
      addWall(1.5, -2.0, 1.5, 5.5, y2, h2, accentWallMat, false);
      addWall(1.5, -3.4, 1.5, -2.0, y2 + 2.38, h2 - 2.38, accentWallMat, false);
      addAnimatedDoor(1.5, y2, -3.4, 1.35, 'z', 1); // Master Bedroom Door!

      // Master Bedroom Suite (Sculpted King Bed + Flanking Nightstands + Glowing Lamps + Glass-Door Wardrobe)
      const masterBed = buildSculptedBed(2.3, 2.48);
      masterBed.position.set(-1.6, y2, 1.2);
      const nsLeft = buildSculptedNightstandAndLamp();
      nsLeft.position.set(-3.18, y2, 0.22);
      const nsRight = buildSculptedNightstandAndLamp();
      nsRight.position.set(-0.02, y2, 0.22);
      const wardrobeGroup = new THREE.Group();
      wardrobeGroup.position.set(1.02, y2, 1.8);
      addPart(wardrobeGroup, new THREE.BoxGeometry(0.68, 2.45, 2.6), walnutMat, 0, 1.225, 0);
      for (const wz of [-0.62, 0.62]) {
        addPart(wardrobeGroup, new THREE.BoxGeometry(0.03, 2.3, 1.18), clearGlassMat, -0.35, 1.225, wz);
        addPart(wardrobeGroup, new THREE.BoxGeometry(0.03, 0.42, 0.03), brassMat, -0.37, 1.25, wz + (wz < 0 ? 0.45 : -0.45));
      }
      this.root.add(masterBed, nsLeft, nsRight, wardrobeGroup);

      // 2nd Floor Home Office & Panoramic PC Studio (East Wing)
      const studioDesk = buildSculptedPcDesk();
      studioDesk.position.set(5.2, y2, -3.4);
      const studioPlant = buildSculptedPlant();
      studioPlant.position.set(7.2, y2, -4.6);
      this.root.add(studioDesk, studioPlant);

      bedPlaceholders.push(masterBed, nsLeft, nsRight);
      deskPlaceholder = studioDesk;
      wardrobePlaceholder = wardrobeGroup;

      // Modern Architectural Cantilevered Flat Slab Roof + Warm Timber Fascia Soffit + Rooftop Parapet
      const roofY = y2 + h2;
      const roofSlab = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(17.8, 0.42, 15.2)), exteriorWallMat);
      roofSlab.position.set(0.2, roofY + 0.21, 0);
      const soffitTrim = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(18.1, 0.14, 15.5)), walnutMat);
      soffitTrim.position.set(0.2, roofY - 0.04, 0);
      const parapetN = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(17.8, 0.56, 0.28)), darkMetalMat);
      parapetN.position.set(0.2, roofY + 0.68, -7.46);
      const parapetS = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(17.8, 0.56, 0.28)), darkMetalMat);
      parapetS.position.set(0.2, roofY + 0.68, 7.46);
      const parapetW = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.28, 0.56, 15.2)), darkMetalMat);
      parapetW.position.set(-8.56, roofY + 0.68, 0);
      const parapetE = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.28, 0.56, 15.2)), darkMetalMat);
      parapetE.position.set(8.96, roofY + 0.68, 0);
      this.root.add(roofSlab, soffitTrim, parapetN, parapetS, parapetW, parapetE);

      this.interactiveZones.push(
        { id: 'home_sleep', labelTh: 'นอนพักผ่อนเต็มอิ่ม (เตียงชั้น 2)', action: 'sleep', x: -1.6, y: y2, z: 1.2, radius: 2.6 },
        { id: 'home_pc', labelTh: 'เปิดคอมพิวเตอร์ & เทรดหุ้น (ห้องทำงานชั้น 2)', action: 'computer', x: 5.2, y: y2, z: -2.4, radius: 2.4 }
      );
    } else {
      // Single-level Luxury Condo ceiling + Sculpted Bedroom Alcove & Trading Studio
      addFloorSlab(-7.5, -6.5, 8.0, 6.0, 3.55, plasterWallMat);
      const condoBed = buildSculptedBed(2.05, 2.3);
      condoBed.position.set(-5.6, 0, -3.2);
      const condoLamp = buildSculptedNightstandAndLamp();
      condoLamp.position.set(-4.2, 0, -4.1);
      const condoDesk = buildSculptedPcDesk();
      condoDesk.position.set(-5.8, 0, 1.6);
      condoDesk.rotation.y = Math.PI / 2;
      this.root.add(condoBed, condoLamp, condoDesk);

      bedPlaceholders.push(condoBed, condoLamp);
      deskPlaceholder = condoDesk;

      addFloorCollider(-6.7, -4.5, -4.42, -1.98); // Condo bed
      addFloorCollider(-6.28, -5.32, 0.55, 2.65); // Condo PC desk

      this.interactiveZones.push(
        { id: 'home_sleep', labelTh: 'นอนพักผ่อนเต็มอิ่ม', action: 'sleep', x: -5.6, y: 0, z: -2.6, radius: 2.8 },
        { id: 'home_pc', labelTh: 'เปิดคอมพิวเตอร์ & ตลาดหุ้น', action: 'computer', x: -5.4, y: 0, z: 1.6, radius: 2.4 }
      );
    }

    // Shared Real GLB Living & Dining Furniture (hides procedural fallback meshes on load so zero clipping/overlap!)
    void Promise.all([
      loadSharedPropInstances('sheen_chair', [
        { x: -4.95, y: 0, z: 0.35, rotY: Math.PI * 0.35, targetSize: 0.88 },
      ]),
      loadSharedPropInstances('boombox', [
        { x: -2.5, y: 0.52, z: -4.96, targetSize: 0.52 },
      ]),
      loadSharedPropInstances('barn_lamp', [
        { x: -6.95, y: 2.25, z: 1.5, rotY: Math.PI / 2, targetSize: 0.44 },
        { x: 7.55, y: 2.25, z: -2.4, rotY: -Math.PI / 2, targetSize: 0.44 },
      ]),
      loadInteriorGlbInstances('prop_sofa', [
        { x: -2.5, y: 0, z: 2.15, rotY: Math.PI, targetSize: 2.6 },
      ]),
      loadInteriorGlbInstances('prop_coffee_table', [
        { x: -2.5, y: 0, z: 0.55, targetSize: 1.05 },
      ]),
      loadInteriorGlbInstances('prop_potted_plant', [
        { x: -6.75, y: 0, z: -4.65, rotY: 0.4, targetSize: 1.1 },
        { x: 6.45, y: 0, z: -4.3, rotY: -0.9, targetSize: 0.96 },
      ]),
      loadInteriorGlbInstances('prop_dining_table', [
        { x: 4.8, y: 0, z: 0.4, rotY: Math.PI / 2, targetSize: 1.85 },
      ]),
      loadInteriorGlbInstances('int_kitchen_island', [
        { x: 4.6, y: 0, z: -3.1, targetSize: 2.65 },
      ]),
      loadInteriorGlbInstances('int_tv_console', [
        { x: -2.5, y: 0, z: -5.02, targetSize: 2.55 },
      ]),
      loadInteriorGlbInstances(
        'int_bed_luxury',
        hasSecondFloor
          ? [{ x: -1.6, y: this.secondFloorY, z: 1.2, targetSize: 2.75 }]
          : [{ x: -5.6, y: 0, z: -3.2, targetSize: 2.45 }]
      ),
      loadInteriorGlbInstances(
        'int_gaming_desk',
        hasSecondFloor
          ? [{ x: 5.2, y: this.secondFloorY, z: -3.4, targetSize: 2.0 }]
          : [{ x: -5.8, y: 0, z: 1.6, rotY: Math.PI / 2, targetSize: 1.9 }]
      ),
      loadInteriorGlbInstances(
        'int_wardrobe',
        hasSecondFloor ? [{ x: 1.02, y: this.secondFloorY, z: 1.8, rotY: -Math.PI / 2, targetSize: 2.35 }] : []
      ),
    ]).then(([chairs, boomboxes, lamps, sofas, coffeeTables, plants, diningTables, islands, tvConsoles, beds, desks, wardrobes]) => {
      if (this.buildSeq !== buildSeq) return;
      if (sofas.length > 0) sofa.visible = false;
      if (coffeeTables.length > 0) coffeeTbl.visible = false;
      if (plants.length > 0) livingPlant.visible = false;
      if (diningTables.length > 0) diningSet.visible = false;
      if (islands.length > 0) islandPlaceholder.visible = false;
      if (tvConsoles.length > 0) mediaWall.visible = false;
      if (beds.length > 0) {
        for (const bp of bedPlaceholders) bp.visible = false;
      }
      if (desks.length > 0 && deskPlaceholder) deskPlaceholder.visible = false;
      if (wardrobes.length > 0 && wardrobePlaceholder) wardrobePlaceholder.visible = false;
      for (const node of [
        ...chairs,
        ...boomboxes,
        ...lamps,
        ...sofas,
        ...coffeeTables,
        ...plants,
        ...diningTables,
        ...islands,
        ...tvConsoles,
        ...beds,
        ...desks,
        ...wardrobes,
      ]) {
        this.root.add(node);
      }
    });

    // Shared Ground Floor Interactive Zones (Exit Door, Kitchen, Bathroom, Living TV)
    this.interactiveZones.push(
      { id: 'home_exit', labelTh: 'ออกไปเมือง 3D (หน้าบ้าน & โรงจอดรถ)', action: 'exit_home', x: -1.5, y: 0, z: 6.2, radius: 2.3 },
      { id: 'home_cook', labelTh: 'ทำอาหารในครัว (เพิ่มอิ่ม & พลังงาน)', action: 'cook', x: 4.6, y: 0, z: -2.2, radius: 2.4 },
      { id: 'home_shower', labelTh: 'อาบน้ำฝักบัว (สดชื่นลดเครียด)', action: 'shower', x: 5.2, y: 0, z: 4.6, radius: 2.2 },
      { id: 'home_tv', labelTh: 'นั่งพักผ่อนดูทีวีห้องรับแขก', action: 'tv_relax', x: -2.5, y: 0, z: 1.6, radius: 2.65 }
    );

    // Warm Architectural Interior Lighting
    const livingLight = new THREE.PointLight(0xfff1d6, 38, 22, 1.5);
    livingLight.position.set(-2.0, 3.1, 0.5);
    const kitchenLight = new THREE.PointLight(0xffffff, 28, 18, 1.5);
    kitchenLight.position.set(4.8, 3.1, -2.5);
    this.root.add(livingLight, kitchenLight);
    if (hasSecondFloor) {
      const upperLight = new THREE.PointLight(0xfff4de, 32, 20, 1.5);
      upperLight.position.set(0.5, this.secondFloorY + 2.8, 0.5);
      this.root.add(upperLight);
    }

    this.placedFurnitureBuilder = buildSculptedFurnitureByKind;
    this.syncPlacedFurniture(placedFurniture);
  }

  private placedFurnitureBuilder: ((kind: PlacedFurnitureItem['kind']) => THREE.Group) | null = null;

  public syncPlacedFurniture(items: PlacedFurnitureItem[]) {
    while (this.furnitureGroup.children.length > 0) {
      this.furnitureGroup.remove(this.furnitureGroup.children[0]);
    }
    this.furnitureColliders = [];
    if (!this.placedFurnitureBuilder) {
      this.colliders = [...this.baseColliders];
      return;
    }
    const footprintOf = (kind: PlacedFurnitureItem['kind']): [number, number] | null => {
      switch (kind) {
        case 'sofa_lounge':
          return [1.65, 0.55];
        case 'tv_oled':
          return [1.45, 0.28];
        case 'bed_single':
          return [0.72, 1.15];
        case 'bed_king':
        case 'bed_modern':
          return [1.15, 1.25];
        case 'wardrobe_lux':
          return [0.38, 1.28];
        case 'pc_desk':
          return [1.05, 0.48];
        case 'dining_table':
          return [1.0, 0.72];
        case 'fridge_smart':
          return [0.5, 0.45];
        case 'stove_pro':
          return [0.6, 0.38];
        case 'bathtub_spa':
          return [0.9, 0.48];
        case 'gym_rack':
          return [0.8, 0.7];
        case 'hidden_safe':
          return [0.45, 0.4];
        case 'cctv_system':
          return [0.58, 0.3];
        case 'wall_partition':
          return [1.32, 0.14];
        case 'arcade_cabinet':
          return [0.42, 0.4];
        case 'pool_table':
          return [1.28, 0.72];
        case 'mini_bar':
          return [1.1, 0.42];
        case 'aquarium_wall':
          return [1.22, 0.34];
        case 'bookshelf_lux':
          return [0.9, 0.25];
        case 'floor_lamp_arc':
          return [0.3, 0.3];
        case 'car_sim_rig':
          return [0.75, 0.88];
        case 'rug_persian':
        case 'door_partition':
        case 'plant_palm':
        default:
          return null;
      }
    };
    for (const item of items) {
      const group = this.placedFurnitureBuilder(item.kind);
      group.position.set(item.x, 0, item.z);
      const rad = ((item.rotationDeg ?? 0) * Math.PI) / 180;
      group.rotation.y = rad;
      this.furnitureGroup.add(group);

      const fp = footprintOf(item.kind);
      if (fp) {
        const c = Math.abs(Math.cos(rad));
        const s = Math.abs(Math.sin(rad));
        const hx = fp[0] * c + fp[1] * s;
        const hz = fp[0] * s + fp[1] * c;
        this.furnitureColliders.push({
          minX: item.x - hx,
          maxX: item.x + hx,
          minZ: item.z - hz,
          maxZ: item.z + hz,
        });
      }
    }
    this.colliders = [...this.baseColliders, ...this.furnitureColliders];
  }

  /** Computes exact walkable floor height including smooth 16-step staircase climb and 2nd floor! */
  public getFloorHeightAt(x: number, z: number, currentY: number, hasSecondFloor: boolean): number {
    if (!hasSecondFloor) return 0;

    // Stairwell ramp along X in [-7.4 .. -5.0], Z from +2.8 (y=0) to -3.6 (y=secondFloorY)
    if (x >= -7.4 && x <= -5.0 && z <= 3.0 && z >= -3.8) {
      const t = Math.max(0, Math.min(1, (2.8 - z) / (2.8 - -3.6)));
      return t * this.secondFloorY;
    }

    // If player is already elevated on 2nd floor (or upper balcony / duplex mezzanine), stay cleanly on upper slab!
    if (currentY >= this.secondFloorY - 0.9) {
      if (this.activeArchetype === 'penthouse_duplex') {
        const onDuplexMez =
          x >= -9.3 && x <= 9.3 && z >= -6.0 && z <= 3.6 && !(x < -5.1 && z > -3.6);
        if (onDuplexMez) return this.secondFloorY;
      } else {
        const onUpperFloor =
          (x >= -7.5 && x <= 8.0 && z >= -5.5 && z <= 5.5 && !(x < -5.1 && z > -3.6)) ||
          (x >= -4.5 && x <= 4.5 && z >= 5.5 && z <= 8.2);
        if (onUpperFloor) return this.secondFloorY;
      }
    }

    return 0;
  }

  public update(
    dt: number,
    nowSec: number,
    hourFloat: number,
    weather: WeatherType,
    playerX: number,
    playerY: number,
    playerZ: number
  ) {
    if (!this.root.visible) return;
    if (this.ceilingFan) {
      this.ceilingFan.rotation.y += dt * 2.8;
    }
    if (this.poolWaterMesh) {
      this.poolWaterMesh.position.y = 0.04 + Math.sin(nowSec * 2.2) * 0.015;
    }
    if (this.skyBackdropMat) {
      const isNight = hourFloat < 5.5 || hourFloat > 19.2;
      const isGolden = (hourFloat >= 5.5 && hourFloat <= 7.4) || (hourFloat >= 16.5 && hourFloat <= 19.2);
      const isRain = weather === 'rain' || weather === 'thunderstorm';
      this.skyBackdropMat.color.setHex(
        isRain ? 0x475569 : isNight ? 0x0b1224 : isGolden ? 0xf59e56 : this.isHighRise ? 0x3b82b8 : 0x7cc0ed
      );
    }
    // Smoothly swing every hinged door open when player walks within 2.3m on the same floor!
    for (const d of this.doors) {
      const dist = Math.hypot(playerX - d.x, playerZ - d.z);
      const sameFloor = Math.abs(playerY - d.y) < 1.6;
      const target = dist < 2.35 && sameFloor ? d.maxAngle : 0;
      d.currentAngle = THREE.MathUtils.damp(d.currentAngle, target, 7.5, dt);
      d.pivot.rotation.y = d.currentAngle;
    }
  }

  public dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
  }
}
