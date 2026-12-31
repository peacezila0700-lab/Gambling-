import * as THREE from 'three';
import { CityBoxCollider } from './cityCollisions';
import { findHomePlotByPropertyId, HomeNeighborhoodPlot, queryMegaRoadField } from './megaWorldCore';
import { PropertyTier } from '../types/game';
import { batchGroupMeshesByMaterial } from './meshBatchUtils';

export type WalkInHotspotAction = 'sleep' | 'pc' | 'closet' | 'kitchen';

export interface WalkInHotspot {
  action: WalkInHotspotAction;
  labelTh: string;
  worldX: number;
  worldZ: number;
}

export type HouseArchetype =
  | 'thai_soi_dorm'
  | 'urban_shophouse_apt'
  | 'bts_condo_tower'
  | 'thai_modern_detached'
  | 'beachfront_pool_villa'
  | 'hillside_grand_mansion';

export type RoofStyle =
  | 'corrugated_awning'
  | 'monopitch_clerestory'
  | 'tower_crown'
  | 'thai_hip_dual'
  | 'cantilever_teak'
  | 'estate_twin_dome';

export type ParkingStyle =
  | 'motorbike_soi'
  | 'side_pergola_right'
  | 'porte_cochere'
  | 'detached_carport_right'
  | 'resort_driveway'
  | 'estate_motor_court';

export interface StyleSpec {
  archetype: HouseArchetype;
  width: number;
  depth: number;
  wallH: number;
  stories: 1 | 2;
  roofStyle: RoofStyle;
  parkingStyle: ParkingStyle;
  wallHex: number;
  accentHex: number;
  floorHex: number;
  roofHex: number;
  upperWallHex: number;
  hasPool: boolean;
  hasColumns: boolean;
  hasBalcony: boolean;
  hasWing: 'none' | 'left_l' | 'u_wings';
  glassWide: boolean;
  towerHeightM: number;
}

export function getPropertyStyleSpec(propertyId: string, tier: PropertyTier): StyleSpec {
  // 6. Hillside Grand Estate Mansion (Vinewood / Beverly Hills U-shaped colonnade estate)
  if (propertyId.includes('mansion') || tier === 'mansion') {
    const isMega = propertyId.includes('mansion_2');
    return {
      archetype: 'hillside_grand_mansion',
      width: isMega ? 19.2 : 17.6,
      depth: isMega ? 14.4 : 13.4,
      wallH: 4.6,
      stories: 2,
      roofStyle: 'estate_twin_dome',
      parkingStyle: 'estate_motor_court',
      wallHex: isMega ? 0xebe6dd : 0x3b4048,
      upperWallHex: isMega ? 0xdfd8cc : 0x2c323b,
      accentHex: 0xd97706,
      floorHex: 0x3b2f26,
      roofHex: 0x1e293b,
      hasPool: true,
      hasColumns: true,
      hasBalcony: true,
      hasWing: 'u_wings',
      glassWide: true,
      towerHeightM: 0,
    };
  }
  // 4. Grand Thai Modern Detached House (2-story L-shaped hip-roof villa; checked before tier==='villa' because realEstate uses tier:'villa')
  if (propertyId.includes('house_suburb') || (propertyId.includes('house') && !propertyId.includes('townhome'))) {
    return {
      archetype: 'thai_modern_detached',
      width: 13.6,
      depth: 10.8,
      wallH: 3.8,
      stories: 2,
      roofStyle: 'thai_hip_dual',
      parkingStyle: 'detached_carport_right',
      wallHex: 0xf5f0e6,
      upperWallHex: 0xe7dfd2,
      accentHex: 0x7c4a26,
      floorHex: 0xc29b6c,
      roofHex: 0x334155,
      hasPool: false,
      hasColumns: true,
      hasBalcony: true,
      hasWing: 'left_l',
      glassWide: true,
      towerHeightM: 0,
    };
  }
  // 5. Beachfront Cantilevered Infinity-Pool Villa (Miami / Phuket resort villa)
  if (propertyId.includes('villa') || tier === 'villa') {
    return {
      archetype: 'beachfront_pool_villa',
      width: 15.6,
      depth: 11.8,
      wallH: 4.1,
      stories: 2,
      roofStyle: 'cantilever_teak',
      parkingStyle: 'resort_driveway',
      wallHex: 0xf8fafc,
      upperWallHex: 0xf1f5f9,
      accentHex: 0x06b6d4,
      floorHex: 0xd6b88e,
      roofHex: 0x5b3a29,
      hasPool: true,
      hasColumns: false,
      hasBalcony: true,
      hasWing: 'none',
      glassWide: true,
      towerHeightM: 0,
    };
  }
  // 3. BTS High-Rise Condo & Luxury Penthouse Towers (porte-cochère + sky-garden terrace + crown spire)
  if (
    tier === 'luxury_condo' ||
    tier === 'condo' ||
    propertyId.includes('condo') ||
    propertyId.includes('lux_') ||
    propertyId.includes('loft') ||
    propertyId.includes('sathorn')
  ) {
    const isLux = tier === 'luxury_condo' || propertyId.includes('lux_');
    return {
      archetype: 'bts_condo_tower',
      width: isLux ? 14.0 : 12.6,
      depth: isLux ? 11.4 : 10.2,
      wallH: isLux ? 4.3 : 3.9,
      stories: 2,
      roofStyle: 'tower_crown',
      parkingStyle: 'porte_cochere',
      wallHex: isLux ? 0x1e293b : 0xe2e8f0,
      upperWallHex: isLux ? 0x334155 : 0xcbd5e1,
      accentHex: isLux ? 0xf59e0b : 0x38bdf8,
      floorHex: isLux ? 0x78716c : 0xb6956c,
      roofHex: 0x0f172a,
      hasPool: false,
      hasColumns: false,
      hasBalcony: true,
      hasWing: 'none',
      glassWide: true,
      towerHeightM: isLux ? 56 : 38,
    };
  }
  // 2. Urban Shophouse Apartment & Modern Thai Townhome (brick/terracotta pilasters + Juliet balcony)
  if (propertyId.includes('townhome') || propertyId.includes('apt') || tier === 'apartment') {
    const isTownhome = propertyId.includes('townhome');
    return {
      archetype: 'urban_shophouse_apt',
      width: isTownhome ? 11.2 : 10.4,
      depth: isTownhome ? 9.8 : 9.2,
      wallH: 3.6,
      stories: 2,
      roofStyle: 'monopitch_clerestory',
      parkingStyle: isTownhome ? 'side_pergola_right' : 'motorbike_soi',
      wallHex: 0xede6dc,
      upperWallHex: 0xdfd4c6,
      accentHex: isTownhome ? 0x9a3412 : 0xb45309,
      floorHex: 0xb68d65,
      roofHex: 0x292524,
      hasPool: false,
      hasColumns: false,
      hasBalcony: true,
      hasWing: 'none',
      glassWide: false,
      towerHeightM: 0,
    };
  }
  // 1. Thai Soi Starter Dorm (compact weathered 1-story Bangkok room, rust corrugated awning, shutters, AC box)
  return {
    archetype: 'thai_soi_dorm',
    width: 8.4,
    depth: 7.4,
    wallH: 3.2,
    stories: 1,
    roofStyle: 'corrugated_awning',
    parkingStyle: 'motorbike_soi',
    wallHex: 0xdfd5be,
    upperWallHex: 0xcfc4ac,
    accentHex: 0x9a3412,
    floorHex: 0x94a3b8,
    roofHex: 0x57534e,
    hasPool: false,
    hasColumns: false,
    hasBalcony: false,
    hasWing: 'none',
    glassWide: false,
    towerHeightM: 0,
  };
}

/**
 * Real-World Seamless Walk-In Home Manager.
 * Renders the player's currently owned/active home directly inside the live 3D open world
 * with a paved front driveway parking bay, auto-sliding glass entrance door, clear windows
 * overlooking your parked car & city traffic, and full walkable furnished interior!
 */
export class WalkInHouseManager {
  public readonly root = new THREE.Group();
  private readonly interiorGroup = new THREE.Group();
  private ownedGeos: THREE.BufferGeometry[] = [];
  private ownedMats: THREE.Material[] = [];
  private ownedTextures: THREE.Texture[] = [];
  private currentPlot: HomeNeighborhoodPlot;
  private currentPropertyId = '';
  private currentTier: PropertyTier = 'dorm';
  private baseGroundY = 0;
  private doorLeftMesh: THREE.Mesh | null = null;
  private doorRightMesh: THREE.Mesh | null = null;
  private doorOpenProgress = 0;
  private hotspots: WalkInHotspot[] = [];
  private houseHalfW = 5;
  private houseHalfD = 4;
  private currentParkingSide: 'left' | 'right' = 'right';
  private wallColliders: CityBoxCollider[] = [];
  private vehicleColliders: CityBoxCollider[] = [];

  constructor(parent: THREE.Group) {
    parent.add(this.root);
    this.currentPlot = findHomePlotByPropertyId('dorm_slum');
    this.rebuild('dorm_slum', 'dorm');
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.ownedGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.ownedMats.push(m);
    return m;
  }

  private trackTex<T extends THREE.Texture>(t: T): T {
    this.ownedTextures.push(t);
    return t;
  }

  public getActivePlot(): HomeNeighborhoodPlot {
    return this.currentPlot;
  }

  /** Solid wall colliders for on-foot walking (leaves front sliding door open). */
  public getWallColliders(): CityBoxCollider[] {
    return this.wallColliders;
  }

  /** Solid building footprint collider so NO vehicle can ever drive into or through the house. */
  public getVehicleColliders(): CityBoxCollider[] {
    return this.vehicleColliders;
  }

  public getDrivewaySpot(): { x: number; z: number; heading: number; walkInDoorX: number; walkInDoorZ: number } {
    const plot = this.currentPlot;
    const bayX = this.currentParkingSide === 'left' ? plot.x - 3.6 : plot.x + 3.4;
    return {
      x: bayX,
      z: plot.z + this.houseHalfD + 5.2,
      heading: Math.PI / 2,
      walkInDoorX: plot.x,
      walkInDoorZ: plot.z + this.houseHalfD + 2.8,
    };
  }

  public isPlayerInside(worldX: number, worldZ: number): boolean {
    const dx = Math.abs(worldX - this.currentPlot.x);
    const dz = Math.abs(worldZ - this.currentPlot.z);
    return dx < this.houseHalfW - 0.35 && dz < this.houseHalfD - 0.35;
  }

  public findNearbyHotspot(worldX: number, worldZ: number, radius = 2.35): WalkInHotspot | null {
    let best: WalkInHotspot | null = null;
    let bestD = radius;
    for (const h of this.hotspots) {
      const d = Math.hypot(worldX - h.worldX, worldZ - h.worldZ);
      if (d < bestD) {
        bestD = d;
        best = h;
      }
    }
    return best;
  }

  private createPlankFloorTextures(baseHex: number): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    const b = document.createElement('canvas');
    c.width = b.width = 256;
    c.height = b.height = 256;
    const ctx = c.getContext('2d');
    const btx = b.getContext('2d');
    if (!ctx || !btx) return null;

    const col = new THREE.Color(baseHex);
    const r0 = Math.round(col.r * 255);
    const g0 = Math.round(col.g * 255);
    const b0 = Math.round(col.b * 255);

    ctx.fillStyle = `rgb(${r0},${g0},${b0})`;
    ctx.fillRect(0, 0, 256, 256);
    btx.fillStyle = 'rgb(145,145,145)';
    btx.fillRect(0, 0, 256, 256);

    const plankH = 32;
    for (let row = 0; row < 8; row++) {
      const delta = ((row * 37) % 19) - 9;
      const rr = Math.max(0, Math.min(255, r0 + delta));
      const gg = Math.max(0, Math.min(255, g0 + delta));
      const bb = Math.max(0, Math.min(255, b0 + delta));
      ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
      ctx.fillRect(0, row * plankH, 256, plankH - 1);

      // Subtle grain streaks
      ctx.fillStyle = 'rgba(24,14,6,0.08)';
      btx.fillStyle = 'rgba(110,110,110,0.45)';
      for (let g = 0; g < 6; g++) {
        const gy = row * plankH + 4 + ((g * 5 + row * 3) % (plankH - 6));
        ctx.fillRect(0, gy, 256, 1);
        btx.fillRect(0, gy, 256, 1);
      }
      // Plank seams
      const seamX = ((row * 89 + 41) % 210) + 20;
      ctx.fillStyle = 'rgba(15,15,20,0.32)';
      ctx.fillRect(0, row * plankH + plankH - 1, 256, 1);
      ctx.fillRect(seamX, row * plankH, 1, plankH);
      btx.fillStyle = 'rgb(65,65,65)';
      btx.fillRect(0, row * plankH + plankH - 1, 256, 1);
      btx.fillRect(seamX, row * plankH, 1, plankH);
    }

    const map = this.trackTex(new THREE.CanvasTexture(c));
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(4, 4);

    const bumpMap = this.trackTex(new THREE.CanvasTexture(b));
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(4, 4);
    return { map, bumpMap };
  }

  private createWovenRugTexture(accentHex: number): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 192;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    const acc = new THREE.Color(accentHex);
    const accCss = `rgb(${Math.round(acc.r * 255)},${Math.round(acc.g * 255)},${Math.round(acc.b * 255)})`;
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, 256, 192);
    ctx.strokeStyle = accCss;
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, 228, 164);
    ctx.strokeStyle = 'rgba(248,250,252,0.22)';
    ctx.lineWidth = 2;
    for (let x = 28; x <= 228; x += 20) {
      ctx.beginPath();
      ctx.moveTo(x, 26);
      ctx.lineTo(x, 166);
      ctx.stroke();
    }
    for (let y = 28; y <= 164; y += 16) {
      ctx.beginPath();
      ctx.moveTo(26, y);
      ctx.lineTo(230, y);
      ctx.stroke();
    }
    const tex = this.trackTex(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public rebuild(propertyId: string, tier: PropertyTier): void {
    if (this.currentPropertyId === propertyId && this.currentTier === tier && this.root.children.length > 0) {
      return;
    }
    this.currentPropertyId = propertyId;
    this.currentTier = tier;
    this.currentPlot = findHomePlotByPropertyId(propertyId);

    while (this.interiorGroup.children.length > 0) {
      this.interiorGroup.remove(this.interiorGroup.children[0]);
    }
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.ownedGeos.forEach((g) => g.dispose());
    this.ownedGeos = [];
    this.ownedMats.forEach((m) => m.dispose());
    this.ownedMats = [];
    this.ownedTextures.forEach((t) => t.dispose());
    this.ownedTextures = [];
    this.hotspots = [];
    this.doorLeftMesh = null;
    this.doorRightMesh = null;

    const plot = this.currentPlot;
    const rq = queryMegaRoadField(plot.x, plot.z, 0);
    this.baseGroundY = Math.max(0, rq.groundY);

    const spec = getPropertyStyleSpec(propertyId, tier);
    const W = spec.width;
    const D = spec.depth;
    const H = spec.wallH;
    this.houseHalfW = W / 2;
    this.houseHalfD = D / 2;
    this.currentParkingSide =
      spec.parkingStyle === 'resort_driveway' || spec.parkingStyle === 'estate_motor_court' ? 'left' : 'right';

    // Build real world-space colliders so vehicles NEVER clip into/through the house!
    const wt = 0.35;
    const doorGapHalf = 1.65;
    this.wallColliders = [
      // Back wall
      {
        minX: plot.x - W / 2,
        maxX: plot.x + W / 2,
        minZ: plot.z - D / 2 - 0.15,
        maxZ: plot.z - D / 2 + wt,
      },
      // Left wall
      {
        minX: plot.x - W / 2 - 0.15,
        maxX: plot.x - W / 2 + wt,
        minZ: plot.z - D / 2,
        maxZ: plot.z + D / 2,
      },
      // Right wall
      {
        minX: plot.x + W / 2 - wt,
        maxX: plot.x + W / 2 + 0.15,
        minZ: plot.z - D / 2,
        maxZ: plot.z + D / 2,
      },
      // Front-left wall (leaves doorway open)
      {
        minX: plot.x - W / 2,
        maxX: plot.x - doorGapHalf,
        minZ: plot.z + D / 2 - wt,
        maxZ: plot.z + D / 2 + 0.15,
      },
      // Front-right wall (leaves doorway open)
      {
        minX: plot.x + doorGapHalf,
        maxX: plot.x + W / 2,
        minZ: plot.z + D / 2 - wt,
        maxZ: plot.z + D / 2 + 0.15,
      },
    ];
    // Vehicles see the entire house building as a solid block (zero driving inside!)
    this.vehicleColliders = [
      {
        minX: plot.x - W / 2 - 0.25,
        maxX: plot.x + W / 2 + 0.25,
        minZ: plot.z - D / 2 - 0.25,
        maxZ: plot.z + D / 2 + 0.35,
      },
    ];

    const floorTex = this.createPlankFloorTextures(spec.floorHex);
    const rugTex = this.createWovenRugTexture(spec.accentHex);

    const wallMat = this.trackMat(new THREE.MeshStandardMaterial({ color: spec.wallHex, roughness: 0.72 }));
    const accentMat = this.trackMat(new THREE.MeshStandardMaterial({ color: spec.accentHex, roughness: 0.45, metalness: 0.25 }));
    const floorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: floorTex ? 0xffffff : spec.floorHex,
        map: floorTex?.map ?? null,
        bumpMap: floorTex?.bumpMap ?? null,
        bumpScale: 0.03,
        roughness: 0.62,
      })
    );
    const rugMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: rugTex ? 0xffffff : 0x334155,
        map: rugTex ?? null,
        roughness: 0.94,
      })
    );
    const roofMat = this.trackMat(new THREE.MeshStandardMaterial({ color: spec.roofHex, roughness: 0.6 }));
    const lawnMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x4d7c41, roughness: 0.92 }));
    const hedgeMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x2f5d32, roughness: 0.88 }));
    const glassMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.24,
        roughness: 0.08,
        metalness: 0.15,
        depthWrite: false,
      })
    );
    const smokedGlassMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.48,
        roughness: 0.08,
        metalness: 0.25,
      })
    );
    const drivewayMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 }));
    const lineMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xfacc15, emissiveIntensity: 0.45 })
    );
    const woodMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.64 }));
    const walnutMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x4a2c18, roughness: 0.52 }));
    const quartzMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.22, metalness: 0.08 }));
    const darkMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.42 }));
    const chromeMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xdbe4ef, roughness: 0.22, metalness: 0.84 }));
    const brassMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.78 }));
    const fabricMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.86 }));
    const beddingMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.84 }));
    const pillowMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.82 }));
    const leafMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.64 }));
    const screenMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x38bdf8, emissiveIntensity: 1.35, roughness: 0.15 })
    );
    const rgbMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0xc084fc, emissiveIntensity: 1.8 })
    );
    const warmLightMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 2.2 })
    );

    const isHighRiseTower = spec.archetype === 'bts_condo_tower';
    const isDorm = spec.archetype === 'thai_soi_dorm';
    const isShophouse = spec.archetype === 'urban_shophouse_apt';
    const isDetached = spec.archetype === 'thai_modern_detached';
    const isVilla = spec.archetype === 'beachfront_pool_villa';
    const isMansion = spec.archetype === 'hillside_grand_mansion';

    const waterMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x0284c7,
        emissiveIntensity: 0.45,
        roughness: 0.12,
      })
    );
    const trunkMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: 0.9 }));
    const brickMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.82 }));
    const addYardPalm = (px: number, pz: number, hScale = 1.0) => {
      const trunkH = 4.6 * hScale;
      const trunk = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.11, 0.19, trunkH, 7)), trunkMat);
      trunk.position.set(px, trunkH * 0.5, pz);
      this.root.add(trunk);
      const frondGeo = this.trackGeo(new THREE.BoxGeometry(0.32, 0.08, 2.35 * hScale));
      for (let fi = 0; fi < 6; fi++) {
        const ang = (fi / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(frondGeo, leafMat);
        frond.position.set(px + Math.sin(ang) * 0.95 * hScale, trunkH, pz + Math.cos(ang) * 0.95 * hScale);
        frond.rotation.y = ang;
        frond.rotation.x = 0.28;
        this.root.add(frond);
      }
    };

    // 0. Archetype-Distinct Ground Lot / Yard Compound / Tower Granite Plaza
    const yardW = isMansion ? W + 16 : isVilla ? W + 15 : W + 12;
    const yardD = isMansion ? D + 18 : isVilla ? D + 15 : D + 14;
    if (isHighRiseTower || isDorm || (isShophouse && spec.parkingStyle === 'motorbike_soi')) {
      const plazaMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: isDorm ? 0x64625d : isShophouse ? 0x57534e : 0x475569,
          roughness: 0.78,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      const graniteApron = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(W + (isDorm ? 3.8 : 6.0), 0.025, D + (isDorm ? 6.5 : 10.5))),
        plazaMat
      );
      graniteApron.position.set(0, 0.0125, isDorm ? 1.0 : 1.5);
      graniteApron.receiveShadow = true;
      this.root.add(graniteApron);
    } else {
      const yardLawn = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(yardW, 0.02, yardD)), lawnMat);
      yardLawn.position.set(0, 0.01, 2.2);
      yardLawn.receiveShadow = true;
      this.root.add(yardLawn);

      if (isDetached || isMansion) {
        // Perimeter stucco wall + teak slats + front driveway gateposts
        const wallH = isMansion ? 1.75 : 1.35;
        const fenceBack = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(yardW, wallH, 0.28)), wallMat);
        fenceBack.position.set(0, wallH * 0.5, 2.2 - yardD * 0.5 + 0.14);
        this.root.add(fenceBack);
        for (const sx of [-yardW * 0.5 + 0.14, yardW * 0.5 - 0.14]) {
          const fenceSide = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.28, wallH, yardD)), wallMat);
          fenceSide.position.set(sx, wallH * 0.5, 2.2);
          this.root.add(fenceSide);
          if (isDetached) {
            const slat = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.32, 0.28, yardD - 0.6)), woodMat);
            slat.position.set(sx, wallH + 0.16, 2.2);
            this.root.add(slat);
          }
        }
        // Front entrance gate pillars with warm lantern globes
        const gateZ = 2.2 + yardD * 0.5 - 0.3;
        for (const gx of [-yardW * 0.28, yardW * 0.28]) {
          const post = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.75, wallH + 0.55, 0.75)), isMansion ? quartzMat : brickMat);
          post.position.set(gx, (wallH + 0.55) * 0.5, gateZ);
          const globe = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.19, 8, 6)), warmLightMat);
          globe.position.set(gx, wallH + 0.72, gateZ);
          this.root.add(post, globe);
        }
      } else {
        // Decorative tropical garden hedges framing villa yard
        const hedgeSideGeo = this.trackGeo(new THREE.BoxGeometry(0.65, 0.9, yardD - 1.2));
        for (const sx of [-yardW / 2 + 0.4, yardW / 2 - 0.4]) {
          const hedge = new THREE.Mesh(hedgeSideGeo, hedgeMat);
          hedge.position.set(sx, 0.46, 2.2);
          this.root.add(hedge);
        }
      }
    }

    // 1. Concrete Foundation & Interior Textured Hardwood/Marble Floor (flush with feet, polygonOffset prevents Z-fighting)
    floorMat.polygonOffset = true;
    floorMat.polygonOffsetFactor = -1;
    drivewayMat.polygonOffset = true;
    drivewayMat.polygonOffsetFactor = -1;
    const floorY = 0.04;
    const floor = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(W, 0.04, D)), floorMat);
    floor.position.set(0, 0.02, 0);
    floor.receiveShadow = true;
    this.root.add(floor);

    // 2. Archetype-Distinct Driveway / Entry / Carport / Porte-Cochère / Motor Court
    const driveD = spec.parkingStyle === 'motorbike_soi' ? 4.4 : isMansion ? 9.8 : 8.6;
    const driveW =
      spec.parkingStyle === 'motorbike_soi'
        ? W + 1.0
        : spec.parkingStyle === 'estate_motor_court'
        ? W + 7.2
        : W + 2.8;
    const drive = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(driveW, 0.025, driveD)), drivewayMat);
    drive.position.set(0, 0.0125, D / 2 + driveD / 2 - 0.1);
    drive.receiveShadow = true;
    this.root.add(drive);

    const bayX = this.currentParkingSide === 'left' ? -3.6 : 3.4;
    const bayZ = D / 2 + 5.2;

    if (spec.parkingStyle === 'side_pergola_right' || spec.parkingStyle === 'detached_carport_right') {
      const spanX = spec.parkingStyle === 'detached_carport_right' ? 5.2 : 4.1;
      const beamGeo = this.trackGeo(new THREE.BoxGeometry(0.16, 0.24, 5.8));
      for (const px of [bayX - spanX * 0.46, bayX + spanX * 0.46]) {
        const beam = new THREE.Mesh(beamGeo, walnutMat);
        beam.position.set(px, 2.88, bayZ);
        this.root.add(beam);
      }
      const slatGeo = this.trackGeo(new THREE.BoxGeometry(spanX, 0.08, 0.16));
      for (let sz = -2.4; sz <= 2.4; sz += 0.56) {
        const slat = new THREE.Mesh(slatGeo, woodMat);
        slat.position.set(bayX, 3.02, bayZ + sz);
        this.root.add(slat);
      }
      const postGeo = this.trackGeo(new THREE.BoxGeometry(0.2, 2.88, 0.2));
      for (const px of [bayX - spanX * 0.45, bayX + spanX * 0.45]) {
        for (const pz of [bayZ - 2.5, bayZ + 2.5]) {
          const post = new THREE.Mesh(postGeo, wallMat);
          post.position.set(px, 1.44, pz);
          this.root.add(post);
        }
      }
    } else if (spec.parkingStyle === 'resort_driveway') {
      const curbGeo = this.trackGeo(new THREE.BoxGeometry(0.35, 0.28, 5.4));
      for (const cx of [bayX - 1.75, bayX + 1.75]) {
        const curb = new THREE.Mesh(curbGeo, quartzMat);
        curb.position.set(cx, 0.14, bayZ);
        this.root.add(curb);
      }
      const bollardGeo = this.trackGeo(new THREE.CylinderGeometry(0.08, 0.1, 0.62, 8));
      const b1 = new THREE.Mesh(bollardGeo, darkMat);
      const b2 = new THREE.Mesh(bollardGeo, darkMat);
      b1.position.set(bayX - 1.75, 0.31, bayZ + 2.6);
      b2.position.set(bayX + 1.75, 0.31, bayZ + 2.6);
      this.root.add(b1, b2);
    } else if (spec.parkingStyle === 'porte_cochere') {
      // Grand high-rise BTS condo drop-off porte-cochère arch + illuminated granite entry steps
      for (const sx of [-4.2, 4.2] as const) {
        const p = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.55, 3.8, 0.55)), darkMat);
        p.position.set(sx, 1.9, D / 2 + 4.4);
        this.root.add(p);
      }
      const archDeck = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(9.6, 0.42, 4.8)), darkMat);
      archDeck.position.set(0, 3.9, D / 2 + 2.6);
      const archTrim = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(9.8, 0.14, 0.2)), accentMat);
      archTrim.position.set(0, 3.72, D / 2 + 5.0);
      this.root.add(archDeck, archTrim);
    } else if (spec.parkingStyle === 'estate_motor_court') {
      // Grand mansion circular roundabout motor court with tiered marble fountain centerpiece
      const ringCurb = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(3.2, 0.22, 8, 24)), quartzMat);
      ringCurb.rotation.x = Math.PI / 2;
      ringCurb.position.set(2.2, 0.14, D / 2 + 5.2);
      const fountainBase = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(2.1, 2.35, 0.5, 18)), quartzMat);
      fountainBase.position.set(2.2, 0.28, D / 2 + 5.2);
      const fountainWater = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(1.85, 1.85, 0.16, 18)), waterMat);
      fountainWater.position.set(2.2, 0.46, D / 2 + 5.2);
      const tier2 = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.95, 0.45, 0.72, 14)), quartzMat);
      tier2.position.set(2.2, 0.92, D / 2 + 5.2);
      const fountainSpire = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.24, 1.35, 10)), quartzMat);
      fountainSpire.position.set(2.2, 1.68, D / 2 + 5.2);
      this.root.add(ringCurb, fountainBase, fountainWater, tier2, fountainSpire);
    } else if (spec.parkingStyle === 'motorbike_soi') {
      // Thai soi concrete stepping tiles + small motorbike pad
      const stepMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.88 }));
      for (let i = 0; i < 3; i++) {
        const tile = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.2, 0.03, 0.68)), stepMat);
        tile.position.set(0, 0.025, D / 2 + 0.9 + i * 1.0);
        this.root.add(tile);
      }
      const padEdge = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.0, 0.06, 2.4)), lineMat);
      padEdge.position.set(W * 0.34, 0.03, D / 2 + 2.0);
      this.root.add(padEdge);
    }
    if (spec.parkingStyle !== 'motorbike_soi' && spec.parkingStyle !== 'porte_cochere') {
      const stopBar = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.6, 0.1, 0.18)), lineMat);
      stopBar.position.set(bayX, 0.07, bayZ - 2.6);
      this.root.add(stopBar);
    }

    // 3. Back Wall & Side Walls with Archetype-Distinct Glazing & Facade Character
    const t = 0.24;
    const backWall = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(W, H, t)), wallMat);
    backWall.position.set(0, H / 2 + 0.05, -D / 2 + t / 2);
    this.root.add(backWall);

    for (const side of [-1, 1]) {
      const sx = side * (W / 2 - t / 2);
      const lower = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(t, isDorm ? 1.3 : 0.95, D)), wallMat);
      lower.position.set(sx, isDorm ? 0.68 : 0.52, 0);
      const upper = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(t, 0.75, D)), wallMat);
      upper.position.set(sx, H - 0.32, 0);
      const winH = isDorm ? H - 2.05 : H - 1.7;
      const win = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.08, Math.max(0.7, winH), D - (isDorm ? 3.0 : 1.4))),
        glassMat
      );
      win.position.set(sx, (isDorm ? 1.3 : 0.98) + Math.max(0.7, winH) / 2, 0);
      this.root.add(lower, upper, win);

      if (isDorm) {
        // Authentic Bangkok soi wooden shutter slats & exterior split AC condenser box
        const shutter = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.14, 1.15, 1.35)), woodMat);
        shutter.position.set(sx + side * 0.14, 1.88, -0.5);
        this.root.add(shutter);
        if (side === 1) {
          const acBox = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.38, 0.56, 0.86)), quartzMat);
          acBox.position.set(sx + 0.32, 2.1, 1.6);
          const acFan = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 10)), darkMat);
          acFan.rotation.z = Math.PI / 2;
          acFan.position.set(sx + 0.52, 2.1, 1.6);
          this.root.add(acBox, acFan);
        }
      } else if (isShophouse) {
        // Warm brick/terracotta corner pilasters on urban shophouse apartment
        for (const pz of [-D / 2 + 0.35, D / 2 - 0.35]) {
          const pilaster = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.45, H, 0.65)), brickMat);
          pilaster.position.set(sx + side * 0.08, H / 2, pz);
          this.root.add(pilaster);
        }
      }
    }

    // 4. Front Wall with Wide 3.2m Framed Walk-In Doorway + Mullioned Panoramic Front Windows
    const doorHalf = 1.6;
    const sideWallW = Math.max(1.2, (W - doorHalf * 2) / 2);
    for (const side of [-1, 1]) {
      const cx = side * (doorHalf + sideWallW / 2);
      const lowFront = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(sideWallW, 0.95, t)), wallMat);
      lowFront.position.set(cx, 0.52, D / 2 - t / 2);
      const topFront = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(sideWallW, 0.7, t)), wallMat);
      topFront.position.set(cx, H - 0.3, D / 2 - t / 2);
      const glassFront = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(sideWallW - 0.3, H - 1.65, 0.08)),
        glassMat
      );
      glassFront.position.set(cx, 0.95 + (H - 1.65) / 2, D / 2 - t / 2);
      const outerPier = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.32, H, t + 0.08)),
        isShophouse ? brickMat : wallMat
      );
      outerPier.position.set(side * (W / 2 - 0.16), H / 2 + 0.02, D / 2 - t / 2);
      const doorJamb = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.16, H - 0.7, t + 0.06)), darkMat);
      doorJamb.position.set(side * (doorHalf + 0.04), (H - 0.7) / 2 + 0.05, D / 2 - t / 2);
      const centerMullion = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.08, H - 1.65, 0.12)), darkMat);
      centerMullion.position.set(cx, 0.95 + (H - 1.65) / 2, D / 2 - t / 2);
      this.root.add(lowFront, topFront, glassFront, outerPier, doorJamb, centerMullion);
    }
    const lintel = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(doorHalf * 2 + 0.4, 0.75, t + 0.14)), accentMat);
    lintel.position.set(0, H - 0.32, D / 2 - t / 2);
    const porchLamp = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.6, 0.09, 0.14)), warmLightMat);
    porchLamp.position.set(0, H - 0.72, D / 2 + 0.12);
    this.root.add(lintel, porchLamp);

    // Auto-sliding glass entrance doors
    const doorGeo = this.trackGeo(new THREE.BoxGeometry(doorHalf, H - 0.82, 0.07));
    this.doorLeftMesh = new THREE.Mesh(doorGeo, smokedGlassMat);
    this.doorLeftMesh.position.set(-doorHalf / 2, (H - 0.82) / 2 + 0.05, D / 2 - t / 2);
    this.doorLeftMesh.userData.dynamic = true;
    this.doorRightMesh = new THREE.Mesh(doorGeo, smokedGlassMat);
    this.doorRightMesh.position.set(doorHalf / 2, (H - 0.82) / 2 + 0.05, D / 2 - t / 2);
    this.doorRightMesh.userData.dynamic = true;
    this.root.add(this.doorLeftMesh, this.doorRightMesh);

    // 5. Distinct Superstructure, Wings, Roofs, Towers & Compounds per Archetype!
    const upperWallMat = this.trackMat(new THREE.MeshStandardMaterial({ color: spec.upperWallHex, roughness: 0.72 }));
    const glowWinMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfbbf24, emissiveIntensity: 0.55, roughness: 0.18 })
    );

    const floorSepSlab = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(W + 0.65, 0.28, D + 0.65)), roofMat);
    floorSepSlab.position.set(0, H + 0.16, 0);
    floorSepSlab.castShadow = true;
    this.root.add(floorSepSlab);

    let topY = H + 0.3;

    if (isHighRiseTower) {
      // BTS Condo / Luxury Penthouse Tower: vertical fins + recessed mid-tower sky-garden terrace + crown spire!
      const towerH = spec.towerHeightM || 38;
      const towerMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: tier === 'luxury_condo' ? 0x1e293b : 0x334155,
          roughness: 0.26,
          metalness: 0.54,
        })
      );
      const lowerShaftH = towerH * 0.54;
      const upperShaftH = towerH * 0.38;
      const lowerShaft = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(W + 0.2, lowerShaftH, D + 0.2)), towerMat);
      lowerShaft.position.set(0, topY + lowerShaftH * 0.5, 0);
      lowerShaft.castShadow = true;
      this.root.add(lowerShaft);

      // Mid-tower recessed sky-garden terrace with lush green planter band
      const gardenY = topY + lowerShaftH + 1.5;
      const gardenCore = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(W * 0.76, 3.0, D * 0.76)), darkMat);
      gardenCore.position.set(0, gardenY, 0);
      const gardenDeck = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(W + 0.6, 0.35, D + 0.6)), accentMat);
      gardenDeck.position.set(0, topY + lowerShaftH + 0.18, 0);
      const gardenFoliage = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(W - 0.6, 0.9, 0.85)), leafMat);
      gardenFoliage.position.set(0, topY + lowerShaftH + 0.8, (D + 0.2) * 0.5 - 0.2);
      this.root.add(gardenCore, gardenDeck, gardenFoliage);

      const upperShaft = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(W * 0.92, upperShaftH, D * 0.92)), towerMat);
      upperShaft.position.set(0, topY + lowerShaftH + 3.0 + upperShaftH * 0.5, 0);
      upperShaft.castShadow = true;
      this.root.add(upperShaft);

      // Vertical brushed brass / cyan architectural facade fins
      const finGeo = this.trackGeo(new THREE.BoxGeometry(0.24, towerH, 0.55));
      for (const fx of [-W * 0.44, -W * 0.18, W * 0.18, W * 0.44]) {
        const fin = new THREE.Mesh(finGeo, accentMat);
        fin.position.set(fx, topY + towerH * 0.48, (D + 0.2) * 0.5 + 0.2);
        this.root.add(fin);
      }

      // Floor-band window ribbons along front facade
      const bandGeo = this.trackGeo(new THREE.BoxGeometry(W - 1.4, 1.35, 0.12));
      for (let fy = topY + 2.0; fy < topY + towerH - 2.0; fy += 3.4) {
        if (Math.abs(fy - gardenY) < 2.2) continue;
        const lit = Math.round(fy) % 3 !== 0;
        const pane = new THREE.Mesh(bandGeo, lit ? smokedGlassMat : glowWinMat);
        pane.position.set(0, fy, (D + 0.2) * 0.5 + 0.06);
        this.root.add(pane);
      }

      // Illuminated rooftop crown & spire
      const crownBaseY = topY + lowerShaftH + 3.0 + upperShaftH;
      const crown = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(W + 0.8, 1.2, D + 0.8)), accentMat);
      crown.position.set(0, crownBaseY + 0.6, 0);
      const spire = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.55, 9.5, 6)), accentMat);
      spire.position.set(0, crownBaseY + 5.8, 0);
      this.root.add(crown, spire);
    } else if (spec.stories === 2) {
      const H2 = isMansion ? 4.2 : isVilla ? 3.5 : 3.45;
      const w2 = isVilla ? W * 0.82 : isDetached ? W * 0.94 : W * 0.96;
      const d2 = isVilla ? D * 0.8 : D * 0.9;
      const offX2 = isVilla ? 1.1 : 0;

      const upperBox = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(w2, H2, d2)), upperWallMat);
      upperBox.position.set(offX2, topY + H2 / 2, -0.2);
      upperBox.castShadow = true;
      upperBox.receiveShadow = true;
      this.root.add(upperBox);

      // Distinct architectural wings (Left L-wing for Thai Modern Detached; Symmetrical U-wings for Grand Mansion!)
      if (spec.hasWing === 'left_l') {
        const wingW = 4.4;
        const wingD = 3.8;
        const wingH = H + H2 - 0.6;
        const lWing = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(wingW, wingH, wingD)), wallMat);
        lWing.position.set(-W * 0.5 + wingW * 0.42, wingH * 0.5, D * 0.5 + wingD * 0.38);
        const lRoof = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(wingW * 0.82, 2.2, 4)), roofMat);
        lRoof.rotation.y = Math.PI / 4;
        lRoof.position.set(-W * 0.5 + wingW * 0.42, wingH + 1.05, D * 0.5 + wingD * 0.38);
        this.root.add(lWing, lRoof);
      } else if (spec.hasWing === 'u_wings') {
        for (const side of [-1, 1] as const) {
          const wing = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(4.6, H + H2, 4.4)), wallMat);
          wing.position.set(side * (W * 0.5 - 2.3), (H + H2) * 0.5, D * 0.5 + 1.8);
          const wingRoof = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(3.9, 2.4, 4)), roofMat);
          wingRoof.rotation.y = Math.PI / 4;
          wingRoof.position.set(side * (W * 0.5 - 2.3), H + H2 + 1.15, D * 0.5 + 1.8);
          const wingWin = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.4, 1.8, 0.14)), glowWinMat);
          wingWin.position.set(side * (W * 0.5 - 2.3), H + H2 * 0.55, D * 0.5 + 4.02);
          this.root.add(wing, wingRoof, wingWin);
        }
      }

      // Front glowing upper windows + frames
      const winCount = w2 >= 13 ? 3 : 2;
      const winW = Math.min(2.6, (w2 - 2.4) / winCount - 0.5);
      for (let wi = 0; wi < winCount; wi++) {
        const wx = offX2 + (wi - (winCount - 1) / 2) * (winW + 0.85);
        const frame = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(winW + 0.2, 1.75, 0.12)), darkMat);
        frame.position.set(wx, topY + H2 * 0.54, -0.2 + d2 / 2 + 0.03);
        const pane = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(winW, 1.55, 0.06)), wi === 0 ? glowWinMat : smokedGlassMat);
        pane.position.set(wx, topY + H2 * 0.54, -0.2 + d2 / 2 + 0.09);
        this.root.add(frame, pane);
      }

      // Upper Balcony with dark balusters (Shophouse Juliet) or sleek glass rail (Villa/Detached/Mansion)
      if (spec.hasBalcony) {
        const balW = isShophouse ? 3.8 : isVilla ? W * 0.72 : w2 * 0.84;
        const balD = isShophouse ? 1.15 : 1.95;
        const balZ = -0.2 + d2 / 2 + balD / 2;
        const balFloor = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(balW, 0.18, balD)), isShophouse ? darkMat : accentMat);
        balFloor.position.set(offX2, topY + 0.09, balZ);
        this.root.add(balFloor);
        if (isShophouse) {
          for (let bi = -3; bi <= 3; bi++) {
            const bar = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.06, 1.0, 0.06)), darkMat);
            bar.position.set(offX2 + bi * 0.52, topY + 0.65, balZ + balD * 0.5 - 0.06);
            this.root.add(bar);
          }
        } else {
          const railGlass = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(balW - 0.1, 1.0, 0.06)), glassMat);
          railGlass.position.set(offX2, topY + 0.65, balZ + balD / 2 - 0.06);
          const railTop = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(balW, 0.08, 0.12)), darkMat);
          railTop.position.set(offX2, topY + 1.15, balZ + balD / 2 - 0.06);
          this.root.add(railGlass, railTop);
        }
      }

      topY += H2;

      // Distinct Roof Geometry per Archetype!
      if (spec.roofStyle === 'monopitch_clerestory') {
        const monoRoof = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(w2 + 1.1, 0.34, d2 + 1.4)), roofMat);
        monoRoof.position.set(offX2, topY + 0.65, -0.2);
        monoRoof.rotation.x = -0.14;
        const clere = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(w2 - 1.2, 0.58, 0.14)), glowWinMat);
        clere.position.set(offX2, topY + 0.38, -0.2 + d2 * 0.5 - 0.1);
        this.root.add(monoRoof, clere);
      } else if (spec.roofStyle === 'thai_hip_dual') {
        const eave = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(w2 + 2.4, 0.24, d2 + 2.4)), woodMat);
        eave.position.set(offX2, topY + 0.08, -0.2);
        const lowerHip = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(w2 * 0.72, 2.3, 4)), roofMat);
        lowerHip.rotation.y = Math.PI / 4;
        lowerHip.scale.set(1.12, 1, d2 / w2);
        lowerHip.position.set(offX2, topY + 1.25, -0.2);
        const crownHip = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(w2 * 0.36, 1.45, 4)), accentMat);
        crownHip.rotation.y = Math.PI / 4;
        crownHip.position.set(offX2, topY + 2.55, -0.2);
        this.root.add(eave, lowerHip, crownHip);
        addYardPalm(W * 0.5 + 3.2, -D * 0.25, 0.92);
      } else if (spec.roofStyle === 'cantilever_teak') {
        // Miami/Phuket wide horizontal teak-soffit cantilevered roof plane
        const teakPlane = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(W + 2.8, 0.36, D + 2.4)), woodMat);
        teakPlane.position.set(0, topY + 0.18, 0.4);
        const whiteCap = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(W + 3.2, 0.18, D + 2.8)), wallMat);
        whiteCap.position.set(0, topY + 0.45, 0.4);
        this.root.add(teakPlane, whiteCap);
        // Sculpted tropical villa yard palms
        addYardPalm(-W * 0.5 - 5.2, -D * 0.36, 1.15);
        addYardPalm(W * 0.5 + 3.8, D * 0.32, 1.05);
      } else if (spec.roofStyle === 'estate_twin_dome') {
        const wingRoofGeo = this.trackGeo(new THREE.ConeGeometry(6.0, 3.2, 4));
        for (const wx of [-w2 * 0.26, w2 * 0.26]) {
          const wr = new THREE.Mesh(wingRoofGeo, roofMat);
          wr.rotation.y = Math.PI / 4;
          wr.scale.set(1.05, 1, 1.15);
          wr.position.set(wx, topY + 1.55, -0.2);
          this.root.add(wr);
        }
        const cupola = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(1.9, 2.2, 1.65, 10)), glowWinMat);
        cupola.position.set(0, topY + 1.35, -0.2);
        const dome = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(2.15, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)), accentMat);
        dome.position.set(0, topY + 2.1, -0.2);
        this.root.add(cupola, dome);
        addYardPalm(-W * 0.5 - 4.2, D * 0.45, 1.25);
        addYardPalm(W * 0.5 + 4.2, D * 0.45, 1.25);
      }
    } else {
      // Single-story Bangkok Soi Dorm: rust-red corrugated awning + flat concrete parapet + roof water tank
      const awning = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(W * 0.86, 0.12, 2.1)), accentMat);
      awning.position.set(0, H - 0.5, D / 2 + 1.05);
      awning.rotation.x = 0.28;
      const parapet = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(W + 0.35, 0.52, D + 0.35)), roofMat);
      parapet.position.set(0, topY + 0.24, 0);
      const waterTank = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.62, 0.62, 1.35, 10)), smokedGlassMat);
      waterTank.position.set(-W * 0.28, topY + 0.95, -D * 0.22);
      this.root.add(awning, parapet, waterTank);
    }

    // Warm interior ceiling recessed downlight strip (ground floor)
    const ceilingLamp = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(W * 0.48, 0.06, 0.36)), warmLightMat);
    ceilingLamp.position.set(0, H - 0.01, 0);
    this.root.add(ceilingLamp);

    // Classical 4-column portico for Grand Mansion or twin porch columns for Thai Modern Detached
    if (spec.hasColumns) {
      const colXs = isMansion ? [-3.8, -1.8, 1.8, 3.8] : [-2.4, 2.4];
      const colH = isMansion ? H + 0.6 : H;
      const colGeo = this.trackGeo(new THREE.CylinderGeometry(0.26, 0.32, colH, 12));
      for (const cx of colXs) {
        const col = new THREE.Mesh(colGeo, isMansion ? quartzMat : wallMat);
        col.position.set(cx, colH * 0.5 + 0.05, D / 2 + (isMansion ? 2.1 : 1.15));
        this.root.add(col);
      }
      const porchRoof = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(isMansion ? 9.2 : 5.8, 0.36, isMansion ? 2.8 : 1.75)),
        roofMat
      );
      porchRoof.position.set(0, colH + 0.14, D / 2 + (isMansion ? 1.45 : 0.75));
      this.root.add(porchRoof);
      if (isMansion) {
        const pediment = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(4.8, 1.8, 4)), quartzMat);
        pediment.rotation.y = Math.PI / 4;
        pediment.scale.set(1.4, 1, 0.5);
        pediment.position.set(0, colH + 1.15, D / 2 + 1.8);
        this.root.add(pediment);
      }
    }

    // Archetype-Distinct Pool Complexes (Villa: L-shaped infinity pool + loungers + cabana; Mansion: rear lap pool)
    if (spec.hasPool) {
      if (isVilla) {
        const poolX = -W / 2 - 4.2;
        const deck = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(8.8, 0.22, 11.2)), woodMat);
        deck.position.set(poolX, 0.11, 1.2);
        const waterMain = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(5.6, 0.14, 8.5)), waterMat);
        waterMain.position.set(poolX - 0.6, 0.2, 1.4);
        const waterLeg = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.2, 0.14, 3.2)), waterMat);
        waterLeg.position.set(poolX + 2.4, 0.2, 4.0);
        // 2 poolside sun loungers
        for (const lz of [-1.2, 0.8]) {
          const lounger = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.9, 0.28, 0.72)), pillowMat);
          lounger.position.set(poolX + 2.8, 0.36, lz);
          this.root.add(lounger);
        }
        // Shaded timber daybed cabana pavilion
        const cabanaDeck = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.4, 0.18, 3.4)), walnutMat);
        cabanaDeck.position.set(poolX - 0.6, 0.3, -4.4);
        const cabanaRoof = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.6, 0.2, 3.6)), wallMat);
        cabanaRoof.position.set(poolX - 0.6, 2.85, -4.4);
        for (const cx of [-1.5, 1.5]) {
          for (const cz of [-1.5, 1.5]) {
            const p = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.14, 2.6, 0.14)), walnutMat);
            p.position.set(poolX - 0.6 + cx, 1.55, -4.4 + cz);
            this.root.add(p);
          }
        }
        this.root.add(deck, waterMain, waterLeg, cabanaDeck, cabanaRoof);
      } else {
        // Grand Mansion rear turquoise lap pool
        const poolDeck = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(12.8, 0.2, 6.2)), quartzMat);
        poolDeck.position.set(0, 0.1, -D / 2 - 3.6);
        const water = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(10.6, 0.14, 4.2)), waterMat);
        water.position.set(0, 0.19, -D / 2 - 3.6);
        this.root.add(poolDeck, water);
      }
    }

    // 6. Sculpted Multi-Part Walk-In Interior Furniture + Proximity Action Hotspots!
    this.root.add(this.interiorGroup);
    // Archetype-tailored interior floor plans (all kept strictly inside walkable bounds ±(W/2-1.2), ±(D/2-1.2))
    const layout = isDorm
      ? {
          bedX: -W * 0.25,
          bedZ: -D * 0.24,
          pcX: W * 0.24,
          pcZ: -D * 0.26,
          sofaX: W * 0.19,
          sofaZ: D * 0.14,
          closetX: -W * 0.31,
          closetZ: D * 0.14,
          kitX: 0.4,
          kitZ: -D * 0.3,
        }
      : isShophouse
      ? {
          bedX: W * 0.27,
          bedZ: -D * 0.26,
          pcX: -W * 0.25,
          pcZ: D * 0.18,
          sofaX: -W * 0.24,
          sofaZ: -D * 0.04,
          closetX: W * 0.34,
          closetZ: D * 0.14,
          kitX: -0.2,
          kitZ: -D * 0.34,
        }
      : isVilla
      ? {
          bedX: W * 0.29,
          bedZ: -D * 0.26,
          pcX: W * 0.28,
          pcZ: D * 0.16,
          sofaX: -W * 0.22,
          sofaZ: D * 0.12,
          closetX: -W * 0.33,
          closetZ: -D * 0.24,
          kitX: 0,
          kitZ: -D * 0.35,
        }
      : isMansion
      ? {
          bedX: -W * 0.34,
          bedZ: -D * 0.26,
          pcX: W * 0.34,
          pcZ: -D * 0.24,
          sofaX: 0,
          sofaZ: D * 0.12,
          closetX: -W * 0.37,
          closetZ: D * 0.16,
          kitX: 0,
          kitZ: -D * 0.35,
        }
      : {
          bedX: -W * 0.28,
          bedZ: -D * 0.26,
          pcX: W * 0.28,
          pcZ: -D * 0.32,
          sofaX: W * 0.25,
          sofaZ: D * 0.16,
          closetX: -W * 0.36,
          closetZ: D * 0.14,
          kitX: 0,
          kitZ: -D * 0.36,
        };
    // (a) Sculpted King/Queen Bed + Tufted Headboard + Nightstand & Lamp
    const bedX = layout.bedX;
    const bedZ = layout.bedZ;
    const bedFootGeo = this.trackGeo(new THREE.CylinderGeometry(0.045, 0.032, 0.12, 8));
    for (const [fx, fz] of [
      [bedX - 0.96, bedZ - 1.05],
      [bedX + 0.96, bedZ - 1.05],
      [bedX - 0.96, bedZ + 1.05],
      [bedX + 0.96, bedZ + 1.05],
    ]) {
      const leg = new THREE.Mesh(bedFootGeo, walnutMat);
      leg.position.set(fx, floorY + 0.06, fz);
      this.interiorGroup.add(leg);
    }
    const bedFrame = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.08, 0.22, 2.26)), walnutMat);
    bedFrame.position.set(bedX, floorY + 0.21, bedZ);
    const headboard = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.14, 1.12, 0.14)), darkMat);
    headboard.position.set(bedX, floorY + 0.58, bedZ - 1.12);
    const fluteGeo = this.trackGeo(new THREE.BoxGeometry(0.32, 0.88, 0.05));
    for (let f = -2; f <= 2; f++) {
      const tuft = new THREE.Mesh(fluteGeo, fabricMat);
      tuft.position.set(bedX + f * 0.38, floorY + 0.64, bedZ - 1.04);
      this.interiorGroup.add(tuft);
    }
    const mattress = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.94, 0.22, 2.08)), pillowMat);
    mattress.position.set(bedX, floorY + 0.43, bedZ + 0.02);
    const duvet = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.98, 0.24, 1.32)), beddingMat);
    duvet.position.set(bedX, floorY + 0.45, bedZ + 0.4);
    const bedRunner = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.0, 0.04, 0.42)), accentMat);
    bedRunner.position.set(bedX, floorY + 0.58, bedZ + 0.72);
    const pillowGeo = this.trackGeo(new THREE.BoxGeometry(0.68, 0.15, 0.4));
    for (const px of [bedX - 0.48, bedX + 0.48]) {
      const pil = new THREE.Mesh(pillowGeo, pillowMat);
      pil.position.set(px, floorY + 0.6, bedZ - 0.74);
      pil.rotation.x = 0.22;
      this.interiorGroup.add(pil);
    }
    // Nightstand + table lamp next to bed
    const nsX = bedX + 1.42;
    const nsZ = bedZ - 0.78;
    const nsBody = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.48, 0.46, 0.46)), walnutMat);
    nsBody.position.set(nsX, floorY + 0.23, nsZ);
    const lampStem = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.03, 0.07, 0.24, 8)), brassMat);
    lampStem.position.set(nsX, floorY + 0.58, nsZ);
    const lampShade = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.11, 0.17, 0.22, 12)), warmLightMat);
    lampShade.position.set(nsX, floorY + 0.78, nsZ);
    this.interiorGroup.add(bedFrame, headboard, mattress, duvet, bedRunner, nsBody, lampStem, lampShade);
    this.hotspots.push({
      action: 'sleep',
      labelTh: '🛏️ นอนพักผ่อน / ข้ามวัน',
      worldX: plot.x + bedX,
      worldZ: plot.z + bedZ,
    });

    // (b) Sculpted Gaming PC Desk + Steel Legs + Keyboard/Mouse + RGB Glass Tower + Ergonomic Chair (back-right)
    const pcX = layout.pcX;
    const pcZ = layout.pcZ;
    const deskLegGeo = this.trackGeo(new THREE.CylinderGeometry(0.028, 0.024, 0.74, 8));
    for (const [lx, lz] of [
      [pcX - 0.92, pcZ - 0.36],
      [pcX + 0.92, pcZ - 0.36],
      [pcX - 0.92, pcZ + 0.36],
      [pcX + 0.92, pcZ + 0.36],
    ]) {
      const leg = new THREE.Mesh(deskLegGeo, darkMat);
      leg.position.set(lx, floorY + 0.37, lz);
      this.interiorGroup.add(leg);
    }
    const deskTop = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.04, 0.06, 0.88)), woodMat);
    deskTop.position.set(pcX, floorY + 0.76, pcZ);
    const deskMat = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.95, 0.015, 0.42)), darkMat);
    deskMat.position.set(pcX - 0.14, floorY + 0.798, pcZ + 0.1);
    const kbd = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.42, 0.025, 0.15)), darkMat);
    kbd.position.set(pcX - 0.24, floorY + 0.815, pcZ + 0.1);
    const kbdGlow = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.38, 0.008, 0.12)), rgbMat);
    kbdGlow.position.set(pcX - 0.24, floorY + 0.83, pcZ + 0.1);
    const mouse = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.065, 0.03, 0.11)), accentMat);
    mouse.position.set(pcX + 0.12, floorY + 0.815, pcZ + 0.11);
    // Ultrawide Curved Monitor + Stand
    const monStand = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.04, 0.05, 0.26, 8)), chromeMat);
    monStand.position.set(pcX - 0.12, floorY + 0.92, pcZ - 0.28);
    const monBezel = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.18, 0.56, 0.05)), darkMat);
    monBezel.position.set(pcX - 0.12, floorY + 1.18, pcZ - 0.24);
    const monitor = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.12, 0.5, 0.02)), screenMat);
    monitor.position.set(pcX - 0.12, floorY + 1.18, pcZ - 0.21);
    // Glass-Side RGB PC Tower
    const pcTower = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.24, 0.52, 0.46)), darkMat);
    pcTower.position.set(pcX + 0.72, floorY + 1.05, pcZ - 0.06);
    const pcGlass = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.02, 0.44, 0.38)), rgbMat);
    pcGlass.position.set(pcX + 0.59, floorY + 1.05, pcZ - 0.06);
    // Ergonomic 5-Star Gaming Chair
    const chZ = pcZ + 0.78;
    const chairBase = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.3, 0.34, 0.06, 5)), darkMat);
    chairBase.position.set(pcX - 0.1, floorY + 0.05, chZ);
    const chairStem = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.34, 8)), chromeMat);
    chairStem.position.set(pcX - 0.1, floorY + 0.24, chZ);
    const chairSeat = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.54, 0.1, 0.52)), darkMat);
    chairSeat.position.set(pcX - 0.1, floorY + 0.44, chZ);
    const chairBack = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.48, 0.76, 0.1)), accentMat);
    chairBack.position.set(pcX - 0.1, floorY + 0.84, chZ + 0.22);
    chairBack.rotation.x = 0.08;
    const chairHead = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.26, 0.14, 0.08)), pillowMat);
    chairHead.position.set(pcX - 0.1, floorY + 1.16, chZ + 0.18);
    this.interiorGroup.add(deskTop, deskMat, kbd, kbdGlow, mouse, monStand, monBezel, monitor, pcTower, pcGlass, chairBase, chairStem, chairSeat, chairBack, chairHead);
    this.hotspots.push({
      action: 'pc',
      labelTh: '💻 เปิดคอมพิวเตอร์ PC (เทรด/ทำงาน/เกม)',
      worldX: plot.x + pcX,
      worldZ: plot.z + pcZ + 0.5,
    });

    // (c) Sculpted Lounge Sofa + Woven Area Rug + Smoked Glass Coffee Table + 75" Wall Media Console
    const sofaX = layout.sofaX;
    const sofaZ = layout.sofaZ;
    const loungeRug = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.4, 0.015, 2.5)), rugMat);
    loungeRug.position.set(sofaX, floorY + 0.008, sofaZ - 0.55);
    this.interiorGroup.add(loungeRug);

    const sofaLegGeo = this.trackGeo(new THREE.CylinderGeometry(0.032, 0.022, 0.14, 8));
    for (const [sx, sz] of [
      [sofaX - 1.05, sofaZ - 0.36],
      [sofaX + 1.05, sofaZ - 0.36],
      [sofaX - 1.05, sofaZ + 0.36],
      [sofaX + 1.05, sofaZ + 0.36],
    ]) {
      const leg = new THREE.Mesh(sofaLegGeo, walnutMat);
      leg.position.set(sx, floorY + 0.07, sz);
      this.interiorGroup.add(leg);
    }
    const sofaChassis = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.34, 0.18, 0.92)), walnutMat);
    sofaChassis.position.set(sofaX, floorY + 0.22, sofaZ);
    const sofaBack = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.34, 0.62, 0.2)), fabricMat);
    sofaBack.position.set(sofaX, floorY + 0.56, sofaZ + 0.35);
    const seatGeo = this.trackGeo(new THREE.BoxGeometry(0.68, 0.16, 0.72));
    const backCushGeo = this.trackGeo(new THREE.BoxGeometry(0.66, 0.38, 0.16));
    for (let cIdx = -1; cIdx <= 1; cIdx++) {
      const sc = new THREE.Mesh(seatGeo, fabricMat);
      sc.position.set(sofaX + cIdx * 0.7, floorY + 0.38, sofaZ - 0.04);
      const bc = new THREE.Mesh(backCushGeo, fabricMat);
      bc.position.set(sofaX + cIdx * 0.7, floorY + 0.6, sofaZ + 0.2);
      bc.rotation.x = 0.14;
      this.interiorGroup.add(sc, bc);
    }
    const armGeo = this.trackGeo(new THREE.BoxGeometry(0.2, 0.44, 0.92));
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(armGeo, fabricMat);
      arm.position.set(sofaX + side * 1.12, floorY + 0.44, sofaZ);
      const throwPil = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.32, 0.28, 0.12)), side > 0 ? accentMat : pillowMat);
      throwPil.position.set(sofaX + side * 0.86, floorY + 0.56, sofaZ + 0.08);
      throwPil.rotation.z = side * 0.28;
      this.interiorGroup.add(arm, throwPil);
    }

    // Coffee table with metal frame, smoked-glass top & ceramic mug
    const ctZ = sofaZ - 1.05;
    const ctLegGeo = this.trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.36, 8));
    for (const [cx, cz] of [
      [sofaX - 0.52, ctZ - 0.26],
      [sofaX + 0.52, ctZ - 0.26],
      [sofaX - 0.52, ctZ + 0.26],
      [sofaX + 0.52, ctZ + 0.26],
    ]) {
      const leg = new THREE.Mesh(ctLegGeo, darkMat);
      leg.position.set(cx, floorY + 0.18, cz);
      this.interiorGroup.add(leg);
    }
    const ctTop = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.18, 0.04, 0.64)), smokedGlassMat);
    ctTop.position.set(sofaX, floorY + 0.38, ctZ);
    const ctTray = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.34, 0.025, 0.22)), walnutMat);
    ctTray.position.set(sofaX - 0.18, floorY + 0.41, ctZ);
    const ctMug = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.042, 0.036, 0.085, 10)), pillowMat);
    ctMug.position.set(sofaX - 0.22, floorY + 0.46, ctZ);
    this.interiorGroup.add(sofaChassis, sofaBack, ctTop, ctTray, ctMug);

    // Media credenza + soundbar + 75" wall OLED TV
    const credenza = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.15, 0.42, 0.44)), walnutMat);
    credenza.position.set(sofaX, floorY + 0.24, -D / 2 + 0.46);
    const soundbar = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.1, 0.07, 0.09)), darkMat);
    soundbar.position.set(sofaX, floorY + 0.49, -D / 2 + 0.46);
    const tvBezel = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.9, 1.04, 0.06)), darkMat);
    tvBezel.position.set(sofaX, floorY + 1.45, -D / 2 + 0.33);
    const tv = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.82, 0.96, 0.02)), screenMat);
    tv.position.set(sofaX, floorY + 1.45, -D / 2 + 0.37);
    this.interiorGroup.add(credenza, soundbar, tvBezel, tv);

    // (d) Boutique Glass-Front Wardrobe Closet + Brass Handles + Hanging Outfits (left-middle)
    const closetX = layout.closetX;
    const closetZ = layout.closetZ;
    const wardrobeBody = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.76, 2.24, 1.78)), walnutMat);
    wardrobeBody.position.set(closetX, floorY + 1.12, closetZ);
    const wardrobeGlass = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.04, 1.98, 1.56)), smokedGlassMat);
    wardrobeGlass.position.set(closetX + 0.39, floorY + 1.14, closetZ);
    const hangerColors = [0x38bdf8, 0xf43f5e, 0xfacc15, 0x22c55e, 0xe2e8f0];
    for (let hIdx = 0; hIdx < hangerColors.length; hIdx++) {
      const shirtMat = this.trackMat(new THREE.MeshStandardMaterial({ color: hangerColors[hIdx], roughness: 0.72 }));
      const shirt = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.32, 0.64, 0.12)), shirtMat);
      shirt.position.set(closetX + 0.16, floorY + 1.38, closetZ - 0.46 + hIdx * 0.23);
      this.interiorGroup.add(shirt);
    }
    for (const hz of [closetZ - 0.12, closetZ + 0.12]) {
      const handle = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.48, 8)), brassMat);
      handle.position.set(closetX + 0.43, floorY + 1.12, hz);
      this.interiorGroup.add(handle);
    }
    this.interiorGroup.add(wardrobeBody, wardrobeGlass);
    this.hotspots.push({
      action: 'closet',
      labelTh: '👔 ตู้เสื้อผ้า / เปลี่ยนชุดแฟชั่น',
      worldX: plot.x + closetX + 0.7,
      worldZ: plot.z + closetZ,
    });

    // (e) Kitchen Quartz Counter + Induction Hob + Faucet + Range Hood + French-Door Fridge (back-center)
    const kitX = layout.kitX;
    const kitZ = layout.kitZ;
    const counter = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.14, 0.86, 0.76)), walnutMat);
    counter.position.set(kitX, floorY + 0.43, kitZ);
    const quartzTop = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.22, 0.06, 0.82)), quartzMat);
    quartzTop.position.set(kitX, floorY + 0.89, kitZ);
    const hobPlate = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.68, 0.02, 0.46)), darkMat);
    hobPlate.position.set(kitX - 0.42, floorY + 0.93, kitZ);
    const rangeHood = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.55, 0.42, 4)), chromeMat);
    rangeHood.rotation.y = Math.PI / 4;
    rangeHood.position.set(kitX - 0.42, floorY + 2.05, kitZ - 0.06);
    const sinkBasin = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.52, 0.04, 0.38)), chromeMat);
    sinkBasin.position.set(kitX + 0.48, floorY + 0.915, kitZ + 0.02);
    const faucet = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.02, 0.025, 0.26, 8)), chromeMat);
    faucet.position.set(kitX + 0.48, floorY + 1.04, kitZ - 0.16);
    // Stainless French-Door Smart Fridge
    const frX = kitX + 1.52;
    const fridge = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.86, 2.05, 0.8)), chromeMat);
    fridge.position.set(frX, floorY + 1.025, kitZ);
    const fridgeSeam = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.03, 1.98, 0.04)), darkMat);
    fridgeSeam.position.set(frX, floorY + 1.025, kitZ + 0.41);
    const dispenser = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.24, 0.34, 0.04)), darkMat);
    dispenser.position.set(frX - 0.2, floorY + 1.24, kitZ + 0.41);
    // Potted Indoor Plant by entrance
    const pot = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.22, 0.16, 0.38, 10)), quartzMat);
    pot.position.set(-W * 0.36, floorY + 0.19, D * 0.36);
    const plantCanopy = new THREE.Mesh(this.trackGeo(new THREE.DodecahedronGeometry(0.34, 0)), leafMat);
    plantCanopy.position.set(-W * 0.36, floorY + 0.62, D * 0.36);
    plantCanopy.scale.set(1, 1.35, 1);

    this.interiorGroup.add(counter, quartzTop, hobPlate, rangeHood, sinkBasin, faucet, fridge, fridgeSeam, dispenser, pot, plantCanopy);
    this.hotspots.push({
      action: 'kitchen',
      labelTh: '🍳 ครัว & ตู้เย็น (กินอาหาร/ดื่มน้ำ)',
      worldX: plot.x + kitX,
      worldZ: plot.z + kitZ + 0.9,
    });

    // Batch static exterior and interior meshes into ~15 draw calls (down from ~119)
    const rootSkip = new Set<THREE.Object3D>([this.interiorGroup]);
    if (this.doorLeftMesh) rootSkip.add(this.doorLeftMesh);
    if (this.doorRightMesh) rootSkip.add(this.doorRightMesh);
    batchGroupMeshesByMaterial(this.root, {
      skip: rootSkip,
      recursive: false,
      trackGeo: (g) => this.trackGeo(g),
      disposeSourceGeos: false,
    });
    batchGroupMeshesByMaterial(this.interiorGroup, {
      recursive: false,
      trackGeo: (g) => this.trackGeo(g),
      disposeSourceGeos: false,
    });

    // Free replaced intermediate source geometries no longer referenced by any mesh
    const referencedGeos = new Set<THREE.BufferGeometry>();
    this.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry) {
        referencedGeos.add(mesh.geometry);
      }
    });
    const keptGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < this.ownedGeos.length; i++) {
      const g = this.ownedGeos[i];
      if (referencedGeos.has(g)) {
        keptGeos.push(g);
      } else {
        g.dispose();
      }
    }
    this.ownedGeos = keptGeos;

    // Freeze static child matrices (keep root & sliding doors dynamic)
    this.root.traverse((obj) => {
      if (obj === this.root || obj.userData.dynamic) return;
      obj.matrixAutoUpdate = false;
      obj.updateMatrix();
    });
  }

  public update(dt: number, playerX: number, playerZ: number, originX: number, originZ: number): void {
    const plot = this.currentPlot;
    const distToHouse = Math.hypot(playerX - plot.x, playerZ - plot.z);
    this.root.visible = distToHouse < 220;
    if (!this.root.visible) return;
    this.interiorGroup.visible = distToHouse < 52;
    this.root.position.set(plot.x - originX, this.baseGroundY, plot.z - originZ);

    // Smooth auto-sliding front glass door when player approaches front entrance
    const doorWorldX = plot.x;
    const doorWorldZ = plot.z + this.houseHalfD;
    const distToDoor = Math.hypot(playerX - doorWorldX, playerZ - doorWorldZ);
    const targetOpen = distToDoor < 4.8 || this.isPlayerInside(playerX, playerZ) ? 1 : 0;
    this.doorOpenProgress += (targetOpen - this.doorOpenProgress) * Math.min(1, dt * 6.5);

    const slideOffset = this.doorOpenProgress * 1.45;
    if (this.doorLeftMesh) this.doorLeftMesh.position.x = -0.8 - slideOffset;
    if (this.doorRightMesh) this.doorRightMesh.position.x = 0.8 + slideOffset;
  }

  public dispose(): void {
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.ownedGeos.forEach((g) => g.dispose());
    this.ownedGeos = [];
    this.ownedMats.forEach((m) => m.dispose());
    this.ownedMats = [];
    this.ownedTextures.forEach((t) => t.dispose());
    this.ownedTextures = [];
  }
}
