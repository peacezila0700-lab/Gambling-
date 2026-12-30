import * as THREE from 'three';
import { assetLibrary, normalizeGltfRoot } from './assetLibrary';
import { harmonizeStylizedObject } from './stylizedMaterialPass';
import { loadInteriorGlbInstances, loadSharedPropInstances } from './propAssetCache';
import { CityBoxCollider } from './cityCollisions';
import { InteriorBounds, InteriorHotspot, InteriorSpotAction } from './interiorScene';
import { ResourceTracker } from './playerController';
import type { VehicleBodyStyle } from '../data/vehicles';
import { resolveVehicleGlbAsset } from './vehicleController';

export interface VenuePlayerCarSpec {
  modelId: string;
  bodyStyle: VehicleBodyStyle;
  colorHex: string;
}

export type PublicVenueInteriorKind =
  | 'hotel_lobby'
  | 'hospital_lobby'
  | 'shop_interior'
  | 'cafe_3d'
  | 'sasom_boutique'
  | 'office_floor'
  | 'restaurant_interior'
  | 'gym_interior'
  | 'police_station'
  | 'prison_cell'
  | 'garage_workshop'
  | 'dealership_showroom'
  | 'casino_floor';

function createVenueFloorTexture(kind: PublicVenueInteriorKind): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  if (kind === 'hotel_lobby') {
    ctx.fillStyle = '#1b2334';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.16)';
    ctx.lineWidth = 3;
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
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.08)';
    ctx.lineWidth = 2;
    for (let v = 0; v < 8; v++) {
      ctx.beginPath();
      ctx.moveTo(v * 64, 0);
      ctx.quadraticCurveTo(v * 64 + 40, 256, v * 64 - 20, 512);
      ctx.stroke();
    }
  } else if (kind === 'hospital_lobby') {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 64) {
      for (let y = 0; y < 512; y += 64) {
        ctx.fillStyle = ((x + y) / 64) % 2 === 0 ? '#dbe5ed' : '#cfdbe6';
        ctx.fillRect(x, y, 64, 64);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
        ctx.strokeRect(x, y, 64, 64);
      }
    }
  } else if (kind === 'shop_interior') {
    // 7-24 warm ceramic terrazzo floor tiles
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 64) {
      for (let y = 0; y < 512; y += 64) {
        ctx.fillStyle = ((x + y) / 64) % 2 === 0 ? '#e2e8f0' : '#d1fae5';
        ctx.fillRect(x, y, 64, 64);
        ctx.strokeStyle = 'rgba(30, 41, 59, 0.14)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, 64, 64);
      }
    }
  } else if (kind === 'cafe_3d') {
    // Warm herringbone oak timber planks
    ctx.fillStyle = '#5c3d28';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 32) {
      ctx.fillStyle = (y / 32) % 2 === 0 ? '#6b472f' : '#533522';
      ctx.fillRect(0, y, 512, 30);
      ctx.strokeStyle = 'rgba(15, 10, 5, 0.25)';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
  } else if (kind === 'office_floor') {
    // Corporate slate carpet tiles
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 64) {
      for (let y = 0; y < 512; y += 64) {
        ctx.fillStyle = ((x + y) / 64) % 2 === 0 ? '#3b4a60' : '#2d3b4e';
        ctx.fillRect(x, y, 64, 64);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
        ctx.strokeRect(x, y, 64, 64);
      }
    }
  } else if (kind === 'restaurant_interior') {
    // Warm stone & walnut bistro tiles
    ctx.fillStyle = '#44352d';
    ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 64) {
      for (let y = 0; y < 512; y += 64) {
        ctx.fillStyle = ((x + y) / 64) % 2 === 0 ? '#574338' : '#3d2f28';
        ctx.fillRect(x, y, 64, 64);
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.10)';
        ctx.strokeRect(x, y, 64, 64);
      }
    }
  } else if (kind === 'gym_interior') {
    // Speckled charcoal shock-absorbent rubber mat floor
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#38bdf8' : '#52525b';
      ctx.fillRect((i * 73) % 512, (i * 137) % 512, 3, 3);
    }
  } else if (kind === 'prison_cell') {
    // Weathered concrete prison cellblock floor with control joints
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#334155';
    for (let i = 0; i < 600; i++) {
      ctx.fillRect((i * 89) % 512, (i * 151) % 512, 4, 4);
    }
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = 4;
    for (let x = 0; x <= 512; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    for (let y = 0; y <= 512; y += 128) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
  } else if (kind === 'police_station') {
    // Institutional cool terrazzo lobby floor
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 64) {
      for (let y = 0; y < 512; y += 64) {
        ctx.fillStyle = ((x + y) / 64) % 2 === 0 ? '#cbd5e1' : '#94a3b8';
        ctx.fillRect(x, y, 64, 64);
      }
    }
  } else if (kind === 'garage_workshop') {
    // Epoxy garage bay concrete with yellow safety floor stripes
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
    ctx.lineWidth = 6;
    ctx.strokeRect(16, 16, 480, 480);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = 3;
    for (let i = 128; i < 512; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
  } else if (kind === 'dealership_showroom') {
    // Glossy obsidian marble showroom tiles with fine amber veining
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.22)';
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
  } else if (kind === 'casino_floor') {
    // Deep emerald-and-gold diamond VIP casino carpet
    ctx.fillStyle = '#064e3b';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
    ctx.lineWidth = 3;
    for (let x = 0; x < 512; x += 64) {
      for (let y = 0; y < 512; y += 64) {
        ctx.beginPath();
        ctx.moveTo(x + 32, y + 6);
        ctx.lineTo(x + 58, y + 32);
        ctx.lineTo(x + 32, y + 58);
        ctx.lineTo(x + 6, y + 32);
        ctx.closePath();
        ctx.stroke();
      }
    }
  } else {
    // SASOM Sleek Dark Microcement Gallery Floor
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(232, 121, 249, 0.14)';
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
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Weathered poured-concrete / architectural plaster wall albedo + bump maps for realistic interiors. */
function createVenueWallTextures(
  kind: PublicVenueInteriorKind,
  wallHex: number
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const W = 512;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = W;
  bCanvas.height = H;
  const bCtx = bCanvas.getContext('2d')!;

  const baseCol = new THREE.Color(wallHex);
  const br = Math.round(baseCol.r * 255);
  const bg = Math.round(baseCol.g * 255);
  const bb = Math.round(baseCol.b * 255);

  ctx.fillStyle = `rgb(${br},${bg},${bb})`;
  ctx.fillRect(0, 0, W, H);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, W, H);

  if (kind === 'prison_cell') {
    // Weathered raw poured concrete cellblock walls: horizontal formwork seams, tie-rod holes & lower damp grime
    ctx.fillStyle = '#525b66';
    ctx.fillRect(0, 0, W, H);

    // Subtle vertical damp staining gradient (heavier near baseboard floor)
    const dampGrad = ctx.createLinearGradient(0, 0, 0, H);
    dampGrad.addColorStop(0.0, 'rgba(30, 38, 48, 0.22)');
    dampGrad.addColorStop(0.55, 'rgba(82, 91, 102, 0.0)');
    dampGrad.addColorStop(0.84, 'rgba(28, 34, 42, 0.28)');
    dampGrad.addColorStop(1.0, 'rgba(18, 24, 30, 0.46)');
    ctx.fillStyle = dampGrad;
    ctx.fillRect(0, 0, W, H);

    // Concrete aggregate speckling & subtle plaster patches
    for (let i = 0; i < 6500; i++) {
      const x = (i * 73 + (i % 17) * 19) % W;
      const y = (i * 149 + Math.floor(i / W) * 31) % H;
      const delta = ((i * 29) % 34) - 17;
      const v = Math.max(36, Math.min(138, 86 + delta));
      ctx.fillStyle = `rgba(${v},${v + 4},${v + 10},0.48)`;
      ctx.fillRect(x, y, 2, 2);
      bCtx.fillStyle = `rgb(${128 + delta * 2},${128 + delta * 2},${128 + delta * 2})`;
      bCtx.fillRect(x, y, 2, 2);
    }

    // Horizontal & staggered vertical concrete block/formwork joints
    ctx.strokeStyle = 'rgba(20, 26, 34, 0.48)';
    ctx.lineWidth = 3;
    bCtx.strokeStyle = '#363636';
    bCtx.lineWidth = 4;
    for (let y = 0; y <= H; y += 128) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.lineTo(W, y);
      bCtx.stroke();
    }
    for (let r = 0; r < 4; r++) {
      const y0 = r * 128;
      const offset = (r % 2) * 128;
      for (let x = offset; x < W; x += 256) {
        ctx.beginPath();
        ctx.moveTo(x, y0);
        ctx.lineTo(x, y0 + 128);
        ctx.stroke();
        bCtx.beginPath();
        bCtx.moveTo(x, y0);
        bCtx.lineTo(x, y0 + 128);
        bCtx.stroke();
        // Poured formwork tie-rod dimples
        ctx.fillStyle = 'rgba(18, 24, 32, 0.56)';
        ctx.beginPath();
        ctx.arc(x + 64, y0 + 64, 5, 0, Math.PI * 2);
        ctx.arc(x + 192, y0 + 64, 5, 0, Math.PI * 2);
        ctx.fill();
        bCtx.fillStyle = '#242424';
        bCtx.beginPath();
        bCtx.arc(x + 64, y0 + 64, 5, 0, Math.PI * 2);
        bCtx.arc(x + 192, y0 + 64, 5, 0, Math.PI * 2);
        bCtx.fill();
      }
    }
  } else {
    // Subtle architectural matte plaster micro-grain + soft dado line
    for (let i = 0; i < 3600; i++) {
      const x = (i * 67) % W;
      const y = (i * 131 + Math.floor(i / W) * 29) % H;
      const d = ((i * 19) % 16) - 8;
      ctx.fillStyle = d >= 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
      ctx.fillRect(x, y, 2, 2);
      bCtx.fillStyle = `rgb(${128 + d * 2},${128 + d * 2},${128 + d * 2})`;
      bCtx.fillRect(x, y, 2, 2);
    }
    const wallGrad = ctx.createLinearGradient(0, 0, 0, H);
    wallGrad.addColorStop(0.0, 'rgba(0,0,0,0.12)');
    wallGrad.addColorStop(0.5, 'rgba(255,255,255,0.02)');
    wallGrad.addColorStop(1.0, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, W, H);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(kind === 'prison_cell' ? 3 : 2, 1);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(kind === 'prison_cell' ? 3 : 2, 1);
  return { map, bumpMap };
}

function createPrisonWindowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, '#6098cf');
  grad.addColorStop(0.55, '#a7ccf0');
  grad.addColorStop(1.0, '#dcebfa');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);
  // Subtle dusty glass streaks
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.moveTo(24, 0);
  ctx.lineTo(86, 0);
  ctx.lineTo(44, 128);
  ctx.lineTo(0, 128);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Walkable 3D Architectural Public Venue Interiors with calibrated lighting, procedural floor tiles,
 * ceiling slabs + recessed light fixtures, stocked shelves/chillers, and full-body articulated staff:
 * - 5-Star Grand Siam Hotel Lobby
 * - Bangkok International Hospital Lobby
 * - 7-24 Siam Convenience Store
 * - Roast Neon Specialty Café (cafe_3d)
 * - SASOM Flagship Streetwear Boutique (sasom_boutique)
 */
export class VenueInteriorBuilder {
  public readonly root = new THREE.Group();
  public bounds: InteriorBounds = { minX: -9, maxX: 9, minZ: -8, maxZ: 8, spawnX: 0, spawnZ: 5.5 };
  public hotspots: InteriorHotspot[] = [];
  public colliders: CityBoxCollider[] = [];
  public activeKind: PublicVenueInteriorKind | null = null;

  private ownedGeos: THREE.BufferGeometry[] = [];
  private ownedMats: THREE.Material[] = [];
  private ownedTexs: THREE.Texture[] = [];
  private animatedNpcArms: THREE.Object3D[] = [];
  private animatedSlidingDoors: Array<{ left: THREE.Mesh; right: THREE.Mesh; baseX: number; z: number }> = [];
  private buildVersion = 0;
  private lastGarageCarKey = '';
  private tracker: ResourceTracker;

  constructor() {
    this.tracker = {
      trackGeo: <T extends THREE.BufferGeometry>(g: T): T => {
        this.ownedGeos.push(g);
        return g;
      },
      trackMat: <T extends THREE.Material>(m: T): T => {
        this.ownedMats.push(m);
        return m;
      },
    };
    this.root.visible = false;
  }

  public dispose() {
    this.buildVersion++;
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.ownedGeos.forEach((g) => g.dispose());
    this.ownedGeos = [];
    this.ownedMats.forEach((m) => m.dispose());
    this.ownedMats = [];
    this.ownedTexs.forEach((tx) => tx.dispose());
    this.ownedTexs = [];
    this.hotspots = [];
    this.colliders = [];
    this.animatedNpcArms = [];
    this.animatedSlidingDoors = [];
    this.activeKind = null;
    this.lastGarageCarKey = '';
  }

  public rebuild(kind: PublicVenueInteriorKind, playerCarSpec?: VenuePlayerCarSpec) {
    const carKey =
      kind === 'garage_workshop' && playerCarSpec
        ? `${playerCarSpec.modelId}|${playerCarSpec.bodyStyle}|${playerCarSpec.colorHex}`
        : '';
    if (this.activeKind === kind && this.root.children.length > 0 && (kind !== 'garage_workshop' || this.lastGarageCarKey === carKey)) {
      return;
    }
    this.dispose();
    const myBuild = this.buildVersion;
    this.activeKind = kind;
    this.lastGarageCarKey = carKey;
    const t = this.tracker;

    const isHotel = kind === 'hotel_lobby';
    const isHospital = kind === 'hospital_lobby';
    const isCafe = kind === 'cafe_3d';
    const isBoutique = kind === 'sasom_boutique';
    const isOffice = kind === 'office_floor';
    const isRestaurant = kind === 'restaurant_interior';
    const isGym = kind === 'gym_interior';
    const isPolice = kind === 'police_station';
    const isPrison = kind === 'prison_cell';
    const isGarage = kind === 'garage_workshop';
    const isShowroom = kind === 'dealership_showroom';
    const isCasino = kind === 'casino_floor';

    const roomW =
      isHotel || isShowroom || isCasino
        ? 24
        : isHospital || isOffice || isGarage
        ? 22
        : isBoutique || isRestaurant || isGym || isPolice || isPrison
        ? 18
        : 16;
    const roomD =
      isHotel || isShowroom || isCasino
        ? 20
        : isHospital || isOffice || isGarage
        ? 18
        : isBoutique || isRestaurant || isGym || isPolice || isPrison
        ? 16
        : 14;
    const wallH =
      isHotel || isShowroom || isCasino
        ? 6.2
        : isGarage
        ? 5.4
        : isHospital || isOffice
        ? 4.8
        : isBoutique || isGym
        ? 4.5
        : isPrison
        ? 4.2
        : 4.0;

    this.bounds = {
      minX: -roomW / 2 + 1.0,
      maxX: roomW / 2 - 1.0,
      minZ: -roomD / 2 + 1.0,
      maxZ: roomD / 2 - 1.0,
      spawnX: 0,
      spawnZ: isPrison ? 1.5 : roomD / 2 - 2.6,
    };

    const wallColor = isHotel
      ? 0x262030
      : isHospital
      ? 0xcbd5e1
      : isCafe
      ? 0x2b211a
      : isBoutique || isShowroom
      ? 0x18181b
      : isOffice || isGarage
      ? 0x1e293b
      : isRestaurant
      ? 0x3b2a24
      : isCasino
      ? 0x1e1326
      : isGym
      ? 0x18181b
      : isPrison
      ? 0x334155
      : isPolice
      ? 0xdbeafe
      : 0xdbeafe;
    const baseboardHex = isHotel || isShowroom
      ? 0x0f172a
      : isHospital
      ? 0x0f766e
      : isCafe
      ? 0x1c1917
      : isBoutique
      ? 0x09090b
      : isOffice || isGarage
      ? 0x0f172a
      : isRestaurant
      ? 0x291d17
      : isCasino
      ? 0x78350f
      : isGym
      ? 0x09090b
      : isPrison
      ? 0x0f172a
      : isPolice
      ? 0x1e3a8a
      : 0x15803d;
    const accentHex = isHotel || isShowroom || isCasino
      ? 0xf59e0b
      : isHospital
      ? 0x0d9488
      : isCafe
      ? 0xd97706
      : isBoutique
      ? 0xe879f9
      : isOffice || isGarage
      ? 0x38bdf8
      : isRestaurant
      ? 0xf59e0b
      : isGym
      ? 0x22d3ee
      : isPrison
      ? 0xf97316
      : isPolice
      ? 0x2563eb
      : 0x16a34a;

    const floorTex = createVenueFloorTexture(kind);
    const wallTexSet = createVenueWallTextures(kind, wallColor);
    this.ownedTexs.push(floorTex, wallTexSet.map, wallTexSet.bumpMap);
    const floorMat = t.trackMat(
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: isHotel || isBoutique ? 0.25 : isPrison ? 0.78 : 0.48,
        metalness: isHotel ? 0.2 : 0.08,
      })
    );
    const wallMat = t.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: wallTexSet.map,
        bumpMap: wallTexSet.bumpMap,
        bumpScale: isPrison ? 0.045 : 0.015,
        roughness: isPrison ? 0.88 : 0.74,
      })
    );
    const ceilingMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 }));
    const trimMat = t.trackMat(new THREE.MeshStandardMaterial({ color: baseboardHex, roughness: 0.45, metalness: 0.25 }));
    const accentMat = t.trackMat(
      new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.72, roughness: 0.3 })
    );
    const darkWoodMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.5 }));
    const marbleMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.12 }));
    const glassDoorMat = t.trackMat(
      new THREE.MeshPhysicalMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.45, roughness: 0.1 })
    );
    const ledPanelMat = t.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xe0f2fe, emissiveIntensity: 0.65, roughness: 0.2 })
    );

    const floor = new THREE.Mesh(t.trackGeo(new THREE.PlaneGeometry(roomW, roomD)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.root.add(floor);

    // Full Architectural Perimeter Walls + Glass Storefront Window Bays + Ceiling + Recessed LED Panels
    const backWall = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(roomW, wallH, 0.35)), wallMat);
    backWall.position.set(0, wallH / 2, -roomD / 2);
    const wingW = roomW / 2 - 2.0;
    const glassBayH = Math.max(1.2, wallH - 1.72);
    const mullionGeo = t.trackGeo(new THREE.BoxGeometry(0.11, glassBayH + 0.08, 0.22));
    for (const sideSign of [-1, 1] as const) {
      const centerX = sideSign * (roomW / 4 + 1.0);
      const kneeWall = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(wingW, 0.88, 0.35)), wallMat);
      kneeWall.position.set(centerX, 0.44, roomD / 2);
      const headWall = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(wingW, 0.84, 0.35)), wallMat);
      headWall.position.set(centerX, wallH - 0.42, roomD / 2);
      const storefrontGlass = new THREE.Mesh(
        t.trackGeo(new THREE.BoxGeometry(Math.max(0.8, wingW - 0.14), glassBayH, 0.07)),
        glassDoorMat
      );
      storefrontGlass.position.set(centerX, 0.88 + glassBayH / 2, roomD / 2);
      this.root.add(kneeWall, headWall, storefrontGlass);

      for (const mFrac of [-0.46, 0, 0.46]) {
        const mullion = new THREE.Mesh(mullionGeo, trimMat);
        mullion.position.set(centerX + mFrac * (wingW - 0.2), 0.88 + glassBayH / 2, roomD / 2);
        this.root.add(mullion);
      }
    }
    const frontCenterHeader = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(4.0, Math.max(0.5, wallH - 3.05), 0.35)), wallMat);
    frontCenterHeader.position.set(0, wallH - Math.max(0.5, wallH - 3.05) / 2, roomD / 2);

    // Subtle exterior Bangkok street apron visible through storefront glass & sliding doors
    const extSidewalk = new THREE.Mesh(
      t.trackGeo(new THREE.PlaneGeometry(roomW + 14, 5.5)),
      t.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.88 }))
    );
    extSidewalk.rotation.x = -Math.PI / 2;
    extSidewalk.position.set(0, -0.02, roomD / 2 + 2.8);
    const extGlowStrip = new THREE.Mesh(
      t.trackGeo(new THREE.BoxGeometry(roomW + 8, 1.4, 0.2)),
      t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: accentHex, emissiveIntensity: 0.22, roughness: 0.9 }))
    );
    extGlowStrip.position.set(0, 0.7, roomD / 2 + 5.6);

    const leftWall = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.35, wallH, roomD)), wallMat);
    leftWall.position.set(-roomW / 2, wallH / 2, 0);
    const rightWall = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.35, wallH, roomD)), wallMat);
    rightWall.position.set(roomW / 2, wallH / 2, 0);
    const ceiling = new THREE.Mesh(t.trackGeo(new THREE.PlaneGeometry(roomW, roomD)), ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = wallH;
    const baseB = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(roomW, 0.24, 0.4)), trimMat);
    baseB.position.set(0, 0.12, -roomD / 2);
    const baseL = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.4, 0.24, roomD)), trimMat);
    baseL.position.set(-roomW / 2, 0.12, 0);
    const baseR = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.4, 0.24, roomD)), trimMat);
    baseR.position.set(roomW / 2, 0.12, 0);
    this.root.add(
      backWall,
      frontCenterHeader,
      extSidewalk,
      extGlowStrip,
      leftWall,
      rightWall,
      ceiling,
      baseB,
      baseL,
      baseR
    );

    for (const lz of [-roomD * 0.24, roomD * 0.2]) {
      const panel = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(roomW * 0.38, 0.08, 1.1)), ledPanelMat);
      panel.position.set(0, wallH - 0.05, lz);
      this.root.add(panel);
    }

    // Physically Calibrated Interior Lighting (skip 6-pass cubemap shadow on Xiaomi Pad 6 / tablets!)
    const isTabletLike =
      typeof window !== 'undefined' &&
      (/[?&](?:device|profile)=xiaomi_pad6(?:&|$)/i.test(window.location.search) ||
        /Android|iPhone|iPad|iPod|Mobile|Tablet|Mi Pad|23043RP34/i.test(navigator.userAgent));
    const mainLight = new THREE.PointLight(isHotel || isCafe ? 0xfef3c7 : 0xf8fafc, isHotel ? 145 : 115, roomW * 2.2, 1.85);
    mainLight.position.set(0, wallH - 0.65, -1.0);
    mainLight.castShadow = !isTabletLike;
    if (!isTabletLike) {
      mainLight.shadow.mapSize.set(1024, 1024);
      mainLight.shadow.bias = -0.0012;
    }
    const frontLight = new THREE.PointLight(isBoutique ? 0xf0abfc : 0xbae6fd, isBoutique ? 82 : 68, roomW * 1.9, 1.85);
    frontLight.position.set(0, wallH - 0.85, roomD * 0.25);
    this.root.add(mainLight, frontLight);

    // Automatic Sliding Glass Exit Doors on Front Wall (+Z)
    const doorZ = roomD / 2 - 0.25;
    const doorLeafGeo = t.trackGeo(new THREE.BoxGeometry(1.45, 2.75, 0.08));
    const doorLeft = new THREE.Mesh(doorLeafGeo, glassDoorMat);
    doorLeft.position.set(-0.74, 1.38, doorZ);
    const doorRight = new THREE.Mesh(doorLeafGeo, glassDoorMat);
    doorRight.position.set(0.74, 1.38, doorZ);
    const doorHeader = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(3.8, 0.38, 0.32)), accentMat);
    doorHeader.position.set(0, 2.95, doorZ);
    this.root.add(doorLeft, doorRight, doorHeader);
    this.animatedSlidingDoors.push({ left: doorLeft, right: doorRight, baseX: 0.74, z: doorZ });

    // Full-Body Articulated Humanoid Staff NPC (Legs + Shoes + Torso + Collar + 2 Arms + Head + Hair + Face)
    const addStaffNpc = (x: number, z: number, uniformHex: number, pantsHex = 0x0f172a, apronHex?: number) => {
      const npc = new THREE.Group();
      npc.position.set(x, 0, z);
      const skin = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xe8be9e, roughness: 0.52 }));
      const cloth = t.trackMat(new THREE.MeshStandardMaterial({ color: uniformHex, roughness: 0.56 }));
      const pants = t.trackMat(new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.75 }));
      const hair = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.72 }));
      const shoeMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.45 }));

      // Legs & Shoes
      for (const sx of [-0.11, 0.11]) {
        const leg = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.088, 0.072, 0.74, 10)), pants);
        leg.position.set(sx, 0.42, 0);
        const shoe = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.14, 0.09, 0.24)), shoeMat);
        shoe.position.set(sx, 0.045, 0.03);
        npc.add(leg, shoe);
      }

      // Contoured Torso + Shoulder Caps
      const torso = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.22, 0.19, 0.58, 12)), cloth);
      torso.scale.set(1.06, 1, 0.7);
      torso.position.y = 1.12;
      npc.add(torso);
      if (apronHex !== undefined) {
        const apronMat = t.trackMat(new THREE.MeshStandardMaterial({ color: apronHex, roughness: 0.65 }));
        const apron = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.36, 0.55, 0.05)), apronMat);
        apron.position.set(0, 0.98, 0.155);
        npc.add(apron);
      }

      // Neck, Cranium, Hair & Eyes
      const neck = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.068, 0.08, 0.12, 10)), skin);
      neck.position.y = 1.46;
      const head = new THREE.Group();
      head.position.y = 1.63;
      const cranium = new THREE.Mesh(t.trackGeo(new THREE.SphereGeometry(0.165, 14, 12)), skin);
      const hairCap = new THREE.Mesh(
        t.trackGeo(new THREE.SphereGeometry(0.174, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58)),
        hair
      );
      hairCap.position.set(0, 0.02, -0.01);
      const eyeMat = t.trackMat(new THREE.MeshBasicMaterial({ color: 0x0f172a }));
      const eyeGeo = t.trackGeo(new THREE.SphereGeometry(0.019, 6, 5));
      for (const ex of [-0.055, 0.055]) {
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(ex, 0.01, 0.152);
        head.add(eye);
      }
      head.add(cranium, hairCap);
      npc.add(neck, head);

      // Left & Right Articulated Arms + Hands
      for (const sx of [-1, 1] as const) {
        const shoulder = new THREE.Group();
        shoulder.position.set(sx * 0.27, 1.36, 0);
        const cap = new THREE.Mesh(t.trackGeo(new THREE.SphereGeometry(0.075, 10, 8)), cloth);
        const upperArm = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.068, 0.055, 0.44, 10)), cloth);
        upperArm.position.y = -0.22;
        const hand = new THREE.Mesh(t.trackGeo(new THREE.SphereGeometry(0.055, 8, 8)), skin);
        hand.position.y = -0.46;
        shoulder.add(cap, upperArm, hand);
        npc.add(shoulder);
        if (sx === 1) {
          this.animatedNpcArms.push(shoulder);
        } else {
          shoulder.rotation.x = -0.15;
        }
      }

      this.root.add(npc);
    };

    // Ambient Civilian Patrons / Shoppers / Guests bringing venues to life
    const addPatronNpc = (x: number, z: number, rotY: number, shirtHex: number, seated = true) => {
      const npc = new THREE.Group();
      npc.position.set(x, 0, z);
      npc.rotation.y = rotY;
      const skin = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xd9ab88, roughness: 0.54 }));
      const cloth = t.trackMat(new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.62 }));
      const pants = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 }));
      const hair = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.72 }));
      const shoeMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.48 }));

      const hipY = seated ? 0.5 : 0.82;
      for (const sx of [-0.11, 0.11]) {
        if (seated) {
          const thigh = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.085, 0.074, 0.42, 8)), pants);
          thigh.rotation.x = Math.PI / 2;
          thigh.position.set(sx, hipY, 0.21);
          const shin = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.07, 0.06, 0.42, 8)), pants);
          shin.position.set(sx, 0.24, 0.4);
          const shoe = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.13, 0.08, 0.22)), shoeMat);
          shoe.position.set(sx, 0.04, 0.44);
          npc.add(thigh, shin, shoe);
        } else {
          const leg = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.086, 0.07, 0.74, 10)), pants);
          leg.position.set(sx, 0.42, 0);
          const shoe = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.13, 0.085, 0.22)), shoeMat);
          shoe.position.set(sx, 0.045, 0.03);
          npc.add(leg, shoe);
        }
      }

      const torso = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.21, 0.18, 0.54, 12)), cloth);
      torso.scale.set(1.05, 1, 0.7);
      torso.position.y = hipY + 0.3;
      const neck = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.065, 0.076, 0.11, 10)), skin);
      neck.position.y = hipY + 0.62;
      const head = new THREE.Group();
      head.position.y = hipY + 0.78;
      const cranium = new THREE.Mesh(t.trackGeo(new THREE.SphereGeometry(0.155, 12, 10)), skin);
      const hairCap = new THREE.Mesh(
        t.trackGeo(new THREE.SphereGeometry(0.164, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58)),
        hair
      );
      hairCap.position.set(0, 0.02, -0.01);
      head.add(cranium, hairCap);
      npc.add(torso, neck, head);

      for (const sx of [-1, 1] as const) {
        const arm = new THREE.Group();
        arm.position.set(sx * 0.25, hipY + 0.52, 0);
        const upperArm = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.062, 0.05, 0.42, 8)), cloth);
        upperArm.position.y = -0.2;
        const hand = new THREE.Mesh(t.trackGeo(new THREE.SphereGeometry(0.05, 8, 8)), skin);
        hand.position.y = -0.42;
        arm.add(upperArm, hand);
        arm.rotation.x = seated ? -0.65 : -0.22;
        npc.add(arm);
      }
      this.root.add(npc);
    };

    if (isHotel) {
      // 5-STAR GRAND SIAM HOTEL LOBBY
      const chand = new THREE.Group();
      chand.position.set(0, wallH - 1.2, -1);
      const ring1 = new THREE.Mesh(t.trackGeo(new THREE.TorusGeometry(2.1, 0.08, 8, 24)), accentMat);
      ring1.rotation.x = Math.PI / 2;
      const ring2 = new THREE.Mesh(t.trackGeo(new THREE.TorusGeometry(1.2, 0.07, 8, 20)), accentMat);
      ring2.rotation.x = Math.PI / 2;
      ring2.position.y = -0.55;
      chand.add(ring1, ring2);
      this.root.add(chand);

      const desk = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(6.8, 1.18, 1.4)), darkWoodMat);
      desk.position.set(0, 0.59, -5.2);
      const deskTop = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(7.0, 0.14, 1.55)), marbleMat);
      deskTop.position.set(0, 1.22, -5.2);
      const goldLogo = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(4.2, 1.1, 0.14)), accentMat);
      goldLogo.position.set(0, 3.6, -roomD / 2 + 0.25);
      this.root.add(desk, deskTop, goldLogo);
      this.colliders.push({ minX: -3.5, maxX: 3.5, minZ: -6.0, maxZ: -4.4 });
      addStaffNpc(-1.2, -6.2, 0x1e293b);
      addStaffNpc(1.2, -6.2, 0xb45309);

      const velvetMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.8 }));
      for (const sx of [-7.2, 7.2]) {
        const sofa = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.2, 0.85, 4.4)), velvetMat);
        sofa.position.set(sx, 0.43, 0.5);
        const tbl = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.3, 0.45, 2.2)), marbleMat);
        tbl.position.set(sx > 0 ? sx - 2.2 : sx + 2.2, 0.23, 0.5);
        this.root.add(sofa, tbl);
        this.colliders.push({ minX: sx - 1.2, maxX: sx + 1.2, minZ: -1.8, maxZ: 2.8 });
      }
      addPatronNpc(-6.1, 0.4, Math.PI / 2, 0x1e40af, true);
      addPatronNpc(6.1, 0.9, -Math.PI / 2, 0x9f1239, true);
      addPatronNpc(-2.3, -3.5, Math.PI, 0x0f766e, false);

      const elevFrame = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(3.2, 3.1, 0.3)), accentMat);
      elevFrame.position.set(7.6, 1.55, -roomD / 2 + 0.28);
      this.root.add(elevFrame);

      void loadSharedPropInstances('sheen_chair', [
        { x: -5.0, y: 0, z: 3.0, rotY: Math.PI * 0.76, targetSize: 0.94 },
        { x: 5.0, y: 0, z: 3.0, rotY: -Math.PI * 0.76, targetSize: 0.94 },
      ]).then((chairs) => {
        if (this.buildVersion !== myBuild) return;
        for (const chair of chairs) this.root.add(chair);
      });
      void Promise.all([
        loadInteriorGlbInstances('prop_sofa', [
          { x: -6.2, y: 0, z: 4.9, rotY: Math.PI * 0.5, targetSize: 2.2 },
        ]),
        loadInteriorGlbInstances('prop_coffee_table', [
          { x: -4.2, y: 0, z: 4.9, targetSize: 1.05 },
        ]),
        loadInteriorGlbInstances('prop_potted_plant', [
          { x: -8.6, y: 0, z: -6.8, rotY: 0.5, targetSize: 1.35 },
          { x: 8.6, y: 0, z: -6.8, rotY: -0.7, targetSize: 1.35 },
        ]),
      ]).then((groups) => {
        if (this.buildVersion !== myBuild) return;
        for (const list of groups) {
          for (const node of list) this.root.add(node);
        }
      });

      this.hotspots.push(
        { action: 'reception', labelTh: '🏨 เคาน์เตอร์เช็กอิน 5 ดาว · พักฟื้นเต็ม 100% (฿1,500)', x: 0, z: -3.4, radius: 3.0 },
        { action: 'fridge', labelTh: '🍽️ สั่งอาหารห้องอาหารรูฟท็อป 5 ดาว', x: -6.0, z: 0.5, radius: 3.0 },
        { action: 'door', labelTh: '🚪 ออกประตูอัตโนมัติสู่เมือง 3D', x: 0, z: roomD / 2 - 1.5, radius: 2.6 }
      );
    } else if (isHospital) {
      // BANGKOK INTERNATIONAL HOSPITAL LOBBY (Calm sage-teal clinical finishes)
      const tealWallPanel = new THREE.Mesh(
        t.trackGeo(new THREE.BoxGeometry(roomW - 2, wallH - 0.5, 0.14)),
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.65 }))
      );
      tealWallPanel.position.set(0, wallH * 0.5, -roomD / 2 + 0.24);
      const redCrossMat = t.trackMat(
        new THREE.MeshStandardMaterial({ color: 0xe11d48, emissive: 0xe11d48, emissiveIntensity: 0.9 })
      );
      const crossV = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.65, 2.2, 0.14)), redCrossMat);
      crossV.position.set(0, 3.1, -roomD / 2 + 0.34);
      const crossH = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.2, 0.65, 0.14)), redCrossMat);
      crossH.position.set(0, 3.1, -roomD / 2 + 0.34);
      this.root.add(tealWallPanel, crossV, crossH);

      const counter = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(6.8, 1.12, 1.35)), marbleMat);
      counter.position.set(0, 0.56, -4.6);
      const stripe = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(6.85, 0.2, 1.4)), accentMat);
      stripe.position.set(0, 0.92, -4.6);
      const glassScreen = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(5.8, 0.75, 0.08)), glassDoorMat);
      glassScreen.position.set(0, 1.5, -4.4);
      const monitor = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.95, 0.62, 0.08)), trimMat);
      monitor.position.set(-1.6, 1.42, -4.8);
      this.root.add(counter, stripe, glassScreen, monitor);
      this.colliders.push({ minX: -3.5, maxX: 3.5, minZ: -5.4, maxZ: -3.8 });
      addStaffNpc(-0.8, -5.7, 0x0d9488, 0x0f766e);
      addStaffNpc(1.2, -5.7, 0xf8fafc, 0x334155);

      const benchMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.55 }));
      for (const sx of [-6.4, 6.4]) {
        const seat = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.4, 0.45, 4.4)), benchMat);
        seat.position.set(sx, 0.42, 0.6);
        const back = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.24, 0.78, 4.4)), trimMat);
        back.position.set(sx < 0 ? sx - 0.62 : sx + 0.62, 0.76, 0.6);
        this.root.add(seat, back);
        this.colliders.push({ minX: sx - 0.9, maxX: sx + 0.9, minZ: -1.6, maxZ: 2.8 });
      }
      addPatronNpc(-5.5, 0.0, Math.PI / 2, 0x0369a1, true);
      addPatronNpc(5.5, 1.3, -Math.PI / 2, 0x475569, true);

      // Real CC0 Potted Botanical Planters (replaces procedural DodecahedronGeometry spheres)
      void loadInteriorGlbInstances('prop_potted_plant', [
        { x: -8.8, y: 0, z: -7.2, rotY: 0.3, targetSize: 1.45 },
        { x: 8.8, y: 0, z: -7.2, rotY: -0.6, targetSize: 1.45 },
      ]).then((plants) => {
        if (this.buildVersion !== myBuild) return;
        for (const plant of plants) this.root.add(plant);
      });

      this.hotspots.push(
        { action: 'nurse_desk', labelTh: '🏥 เคาน์เตอร์พยาบาล · รักษาบาดเจ็บ/ตรวจสุขภาพ', x: 0, z: -2.8, radius: 3.2 },
        { action: 'door', labelTh: '🚪 ออกประตูอัตโนมัติสู่เมือง 3D', x: 0, z: roomD / 2 - 1.5, radius: 2.6 }
      );
    } else if (isCafe) {
      // ROAST NEON SPECIALTY CAFE (Warm wood espresso bar, pastry display, Edison globes, tables & barista)
      const espressoBar = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(7.2, 1.08, 1.35)), darkWoodMat);
      espressoBar.position.set(-1.5, 0.54, -3.6);
      const barTop = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(7.4, 0.12, 1.55)), marbleMat);
      barTop.position.set(-1.5, 1.12, -3.6);
      const espressoMachine = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.4, 0.75, 0.7)), trimMat);
      espressoMachine.position.set(-2.6, 1.52, -3.7);
      const pastryCase = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.6, 0.7, 0.85)), glassDoorMat);
      pastryCase.position.set(0.4, 1.5, -3.5);
      const menuBoard = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(6.8, 1.6, 0.15)), trimMat);
      menuBoard.position.set(-1.5, 2.75, -roomD / 2 + 0.25);
      const neonCupSign = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(4.2, 0.22, 0.18)), accentMat);
      neonCupSign.position.set(-1.5, 2.0, -roomD / 2 + 0.28);
      this.root.add(espressoBar, barTop, espressoMachine, pastryCase, menuBoard, neonCupSign);
      this.colliders.push({ minX: -5.2, maxX: 2.3, minZ: -4.4, maxZ: -2.8 });
      addStaffNpc(-1.5, -4.9, 0xf8fafc, 0x1c1917, 0x92400e);

      // Café Oak Tables + Cushioned Chairs + Ceramic Coffee Mugs
      const cushionMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.75 }));
      const mugMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 }));
      for (const [tx, tz] of [
        [-4.6, 2.0],
        [4.2, -1.2],
        [4.2, 2.4],
      ] as const) {
        const tbl = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 16)), darkWoodMat);
        tbl.position.set(tx, 0.78, tz);
        const leg = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.08, 0.28, 0.76, 8)), trimMat);
        leg.position.set(tx, 0.38, tz);
        const mug = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.08, 0.07, 0.14, 8)), mugMat);
        mug.position.set(tx + 0.18, 0.89, tz);
        for (const cx of [-1.0, 1.0]) {
          const chairSeat = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.55, 0.44, 0.55)), cushionMat);
          chairSeat.position.set(tx + cx, 0.24, tz);
          this.root.add(chairSeat);
        }
        this.root.add(tbl, leg, mug);
        this.colliders.push({ minX: tx - 1.1, maxX: tx + 1.1, minZ: tz - 0.9, maxZ: tz + 0.9 });
      }
      addPatronNpc(-3.6, 2.0, -Math.PI / 2, 0xd97706, true);
      addPatronNpc(5.2, -1.2, -Math.PI / 2, 0x4338ca, true);

      void loadSharedPropInstances('sheen_chair', [
        { x: -5.5, y: 0, z: -1.0, rotY: Math.PI * 0.35, targetSize: 0.9 },
        { x: 5.4, y: 0, z: 4.1, rotY: -Math.PI * 0.78, targetSize: 0.9 },
      ]).then((chairs) => {
        if (this.buildVersion !== myBuild) return;
        for (const chair of chairs) this.root.add(chair);
      });
      void Promise.all([
        loadInteriorGlbInstances('prop_bar_stool', [
          { x: -3.2, y: 0, z: -2.25, rotY: Math.PI, targetSize: 0.78 },
          { x: -1.5, y: 0, z: -2.25, rotY: Math.PI, targetSize: 0.78 },
          { x: 0.2, y: 0, z: -2.25, rotY: Math.PI, targetSize: 0.78 },
        ]),
        loadInteriorGlbInstances('prop_coffee_table', [
          { x: -4.4, y: 0, z: -0.6, targetSize: 0.92 },
        ]),
        loadInteriorGlbInstances('prop_potted_plant', [
          { x: 6.2, y: 0, z: -4.2, rotY: -0.5, targetSize: 1.18 },
        ]),
      ]).then((groups) => {
        if (this.buildVersion !== myBuild) return;
        for (const list of groups) {
          for (const node of list) this.root.add(node);
        }
      });

      this.hotspots.push(
        { action: 'cashier', labelTh: '☕ สั่งกาแฟ Specialty & เบเกอรี่ (เติมพลัง & ลดเครียด)', x: -1.5, z: -1.8, radius: 3.0 },
        { action: 'door', labelTh: '🚪 ออกประตูอัตโนมัติ Roast Café สู่เมือง 3D', x: 0, z: roomD / 2 - 1.5, radius: 2.6 }
      );
    } else if (isBoutique) {
      // SASOM FLAGSHIP STREETWEAR BOUTIQUE (Spotlighted Sneaker Pedestals, Hanging Racks, Mirror & Stylist)
      const brandWall = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(6.8, 1.4, 0.18)), accentMat);
      brandWall.position.set(0, 3.1, -roomD / 2 + 0.28);
      const desk = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(5.2, 1.05, 1.1)), marbleMat);
      desk.position.set(0, 0.53, -4.8);
      this.root.add(brandWall, desk);
      this.colliders.push({ minX: -2.7, maxX: 2.7, minZ: -5.4, maxZ: -4.2 });
      addStaffNpc(0, -5.9, 0x09090b, 0x18181b, 0xa855f7);

      // 4 Lit Sneaker Display Plinths
      const pedColors = [0xe11d48, 0x38bdf8, 0xfacc15, 0x10b981];
      for (let s = 0; s < 4; s++) {
        const px = -5.4 + s * 3.6;
        const plinth = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.15, 1.1, 1.15)), trimMat);
        plinth.position.set(px, 0.55, -0.4);
        const topGlow = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.18, 0.08, 1.18)), accentMat);
        topGlow.position.set(px, 1.12, -0.4);
        const sneakerBody = new THREE.Mesh(
          t.trackGeo(new THREE.BoxGeometry(0.32, 0.24, 0.55)),
          t.trackMat(new THREE.MeshStandardMaterial({ color: pedColors[s], roughness: 0.35 }))
        );
        sneakerBody.position.set(px, 1.32, -0.4);
        sneakerBody.rotation.y = 0.4;
        this.root.add(plinth, topGlow, sneakerBody);
        this.colliders.push({ minX: px - 0.7, maxX: px + 0.7, minZ: -1.1, maxZ: 0.3 });
      }
      addPatronNpc(-2.0, -1.9, 0.45, 0x7c3aed, false);
      addPatronNpc(5.5, 0.9, -Math.PI * 0.65, 0x18181b, false);

      // Garment Racks on Left & Right Walls with Hanging Shirts/Hoodies
      const railGeo = t.trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 5.4, 8));
      railGeo.rotateX(Math.PI / 2);
      const garmentGeo = t.trackGeo(new THREE.BoxGeometry(0.45, 0.95, 0.16));
      for (const rx of [-7.4, 7.4]) {
        const rail = new THREE.Mesh(railGeo, marbleMat);
        rail.position.set(rx, 1.75, 0.4);
        this.root.add(rail);
        for (let gIdx = 0; gIdx < 5; gIdx++) {
          const gMat = t.trackMat(
            new THREE.MeshStandardMaterial({
              color: pedColors[(gIdx + (rx > 0 ? 1 : 0)) % 4],
              roughness: 0.7,
            })
          );
          const garment = new THREE.Mesh(garmentGeo, gMat);
          garment.position.set(rx, 1.22, -1.6 + gIdx * 1.0);
          this.root.add(garment);
        }
        this.colliders.push({ minX: rx - 0.5, maxX: rx + 0.5, minZ: -2.4, maxZ: 3.2 });
      }

      this.hotspots.push(
        { action: 'boutique_rack', labelTh: '👟 เปิดแค็ตตาล็อก SASOM Streetwear & ลองชุดใหม่', x: 0, z: -3.2, radius: 3.2 },
        { action: 'boutique_rack', labelTh: '🔥 ชมสนีกเกอร์ไฮป์บนแท่นโชว์ SASOM', x: 0, z: 0.9, radius: 3.2 },
        { action: 'door', labelTh: '🚪 ออกประตูอัตโนมัติ SASOM สู่เมือง 3D', x: 0, z: roomD / 2 - 1.5, radius: 2.6 }
      );
    } else if (kind === 'shop_interior') {
      // 7-24 SIAM CONVENIENCE STORE (Warm terrazzo floor, colorful multi-shelf snack aisles, stocked drink chillers)
      const counter = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(4.6, 1.05, 1.15)), darkWoodMat);
      counter.position.set(-4.2, 0.53, 1.6);
      const greenBand = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(4.64, 0.24, 1.2)), accentMat);
      greenBand.position.set(-4.2, 0.92, 1.6);
      const orangeBand = new THREE.Mesh(
        t.trackGeo(new THREE.BoxGeometry(4.64, 0.14, 1.2)),
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 }))
      );
      orangeBand.position.set(-4.2, 0.72, 1.6);
      const posMonitor = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.65, 0.48, 0.12)), trimMat);
      posMonitor.position.set(-3.2, 1.32, 1.55);
      const bunSteamer = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.62, 0.55, 0.52)), glassDoorMat);
      bunSteamer.position.set(-5.2, 1.34, 1.6);
      this.root.add(counter, greenBand, orangeBand, posMonitor, bunSteamer);
      this.colliders.push({ minX: -6.6, maxX: -1.8, minZ: 0.95, maxZ: 2.25 });
      addStaffNpc(-4.2, 0.45, 0x16a34a, 0x1e293b, 0x15803d);

      // Stocked Multi-Tier Product Shelving Aisles
      const shelfFrameMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 }));
      const deckMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5 }));
      const packColors = [0xf97316, 0x38bdf8, 0xfacc15, 0xef4444, 0xa855f7, 0x10b981];
      for (let a = 0; a < 2; a++) {
        const ax = 1.6 + a * 3.5;
        const spine = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.18, 2.1, 6.2)), shelfFrameMat);
        spine.position.set(ax, 1.05, -1.2);
        this.root.add(spine);
        this.colliders.push({ minX: ax - 0.65, maxX: ax + 0.65, minZ: -4.4, maxZ: 2.0 });
        for (let tier = 0; tier < 3; tier++) {
          const ty = 0.48 + tier * 0.62;
          const board = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.12, 0.08, 6.2)), deckMat);
          board.position.set(ax, ty, -1.2);
          this.root.add(board);
          for (let p = 0; p < 5; p++) {
            const pMat = t.trackMat(
              new THREE.MeshStandardMaterial({ color: packColors[(a * 3 + tier + p) % packColors.length], roughness: 0.42 })
            );
            const box = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.95, 0.36, 0.92)), pMat);
            box.position.set(ax, ty + 0.22, -3.5 + p * 1.15);
            this.root.add(box);
          }
        }
      }
      addPatronNpc(0.25, -1.8, Math.PI * 0.45, 0x0284c7, false);
      addPatronNpc(3.45, -0.3, -Math.PI * 0.45, 0xe11d48, false);

      // Walk-Up Glass-Front Beverage Cooler Wall with Visible Drink Rows Inside
      const coolerBackMat = t.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x0c4a6e, emissive: 0x0284c7, emissiveIntensity: 0.38, roughness: 0.3 })
      );
      const coolerBox = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(roomW - 2.4, 2.6, 0.5)), coolerBackMat);
      coolerBox.position.set(0, 1.3, -roomD / 2 + 0.42);
      const coolerGlass = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(roomW - 2.6, 2.2, 0.06)), glassDoorMat);
      coolerGlass.position.set(0, 1.35, -roomD / 2 + 0.7);
      this.root.add(coolerBox, coolerGlass);
      const bottleGeo = t.trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.32, 8));
      for (let b = 0; b < 12; b++) {
        for (let row = 0; row < 2; row++) {
          const bMat = t.trackMat(
            new THREE.MeshStandardMaterial({ color: packColors[(b + row) % packColors.length], roughness: 0.25 })
          );
          const bottle = new THREE.Mesh(bottleGeo, bMat);
          bottle.position.set(-roomW / 2 + 2.2 + b * 1.05, 0.95 + row * 0.65, -roomD / 2 + 0.55);
          this.root.add(bottle);
        }
      }

      this.hotspots.push(
        { action: 'cashier', labelTh: '🏪 เคาน์เตอร์ 7-24 · ซื้อข้าวกล่อง & เครื่องดื่ม', x: -3.2, z: 3.1, radius: 3.0 },
        { action: 'fridge', labelTh: '🥤 ตู้แช่เครื่องดื่ม 7-24 · เลือกซื้อน้ำ/ขนม', x: 0, z: -roomD / 2 + 2.2, radius: 3.0 },
        { action: 'door', labelTh: '🚪 ออกประตูอัตโนมัติ 7-24 สู่เมือง 3D', x: 0, z: roomD / 2 - 1.5, radius: 2.6 }
      );
    }

    // Phase E4: Additional walkable priority interiors with full furniture colliders
    if (isOffice) {
      const deskMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45 }));
      const monMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x0ea5e9, emissiveIntensity: 0.45 }));
      const deskPositions: Array<[number, number]> = [
        [-5.5, -2.5],
        [-1.5, -2.5],
        [2.5, -2.5],
        [6.5, -2.5],
        [-5.5, 2.0],
        [6.5, 2.0],
      ];
      for (const [dx, dz] of deskPositions) {
        const desk = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.6, 0.78, 1.2)), deskMat);
        desk.position.set(dx, 0.39, dz);
        const monitor = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.95, 0.56, 0.08)), monMat);
        monitor.position.set(dx, 1.08, dz - 0.32);
        this.root.add(desk, monitor);
        this.colliders.push({ minX: dx - 1.35, maxX: dx + 1.35, minZ: dz - 0.65, maxZ: dz + 0.65 });
      }
      // Conference table in back center
      const confTable = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(6.0, 0.82, 2.2)), darkWoodMat);
      confTable.position.set(0, 0.41, -6.2);
      this.root.add(confTable);
      this.colliders.push({ minX: -3.05, maxX: 3.05, minZ: -7.35, maxZ: -5.05 });
      this.hotspots.push(
        { action: 'pc', labelTh: '💼 โต๊ะทำงานสาทร CBD · เข้ากะ & จัดการเอกสาร', x: -1.5, z: -0.9, radius: 2.8 },
        { action: 'reception', labelTh: '📋 โต๊ะประชุมผู้บริหาร · รายงานความคืบหน้า', x: 0, z: -4.2, radius: 3.0 },
        { action: 'door', labelTh: '🚪 ออกจากอาคารสำนักงานสู่เมือง 3D', x: 0, z: roomD / 2 - 1.5, radius: 2.6 }
      );
    } else if (isRestaurant) {
      const tableMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.42 }));
      const passMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.55 }));
      const tables: Array<[number, number]> = [
        [-5.2, -1.5],
        [-1.6, -1.5],
        [2.0, -1.5],
        [5.6, -1.5],
        [-3.4, 2.8],
        [3.4, 2.8],
      ];
      for (const [tx, tz] of tables) {
        const tbl = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.7, 0.78, 1.3)), tableMat);
        tbl.position.set(tx, 0.39, tz);
        const lamp = new THREE.Mesh(t.trackGeo(new THREE.SphereGeometry(0.16, 10, 8)), accentMat);
        lamp.position.set(tx, 2.85, tz);
        this.root.add(tbl, lamp);
        this.colliders.push({ minX: tx - 0.9, maxX: tx + 0.9, minZ: tz - 0.7, maxZ: tz + 0.7 });
      }
      const kitchenPass = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(11.5, 1.05, 1.4)), passMat);
      kitchenPass.position.set(0, 0.525, -5.8);
      this.root.add(kitchenPass);
      this.colliders.push({ minX: -5.8, maxX: 5.8, minZ: -6.55, maxZ: -5.05 });
      this.hotspots.push(
        { action: 'dining', labelTh: '🍽️ โต๊ะดินเนอร์ทองหล่อ · รับประทานอาหาร/ออกเดต', x: -1.6, z: -0.2, radius: 2.8 },
        { action: 'stove', labelTh: '👨‍🍳 เคาน์เตอร์ครัวเปิด · เข้ากะเชฟ/สั่งเมนูพิเศษ', x: 0, z: -4.2, radius: 3.0 },
        { action: 'door', labelTh: '🚪 ออกจากร้านอาหารสู่เมือง 3D', x: 0, z: roomD / 2 - 1.5, radius: 2.6 }
      );
    } else if (isGym) {
      const steelMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.35, metalness: 0.75 }));
      const padMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 }));
      // 3 treadmills along the west side
      for (let i = 0; i < 3; i++) {
        const mz = -3.8 + i * 3.1;
        const deck = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.4, 0.24, 1.15)), padMat);
        deck.position.set(-5.8, 0.12, mz);
        const consolePost = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.28, 1.35, 0.9)), steelMat);
        consolePost.position.set(-4.75, 0.72, mz);
        this.root.add(deck, consolePost);
        this.colliders.push({ minX: -7.05, maxX: -4.55, minZ: mz - 0.62, maxZ: mz + 0.62 });
      }
      // Squat rack & bench press
      const rack = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.6, 2.3, 1.6)), steelMat);
      rack.position.set(4.8, 1.15, -3.5);
      const bench = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.1, 0.55, 0.85)), padMat);
      bench.position.set(4.8, 0.28, 1.6);
      this.root.add(rack, bench);
      this.colliders.push(
        { minX: 3.45, maxX: 6.15, minZ: -4.35, maxZ: -2.65 },
        { minX: 3.7, maxX: 5.9, minZ: 1.12, maxZ: 2.08 }
      );
      this.hotspots.push(
        { action: 'gym', labelTh: '🏋️ เวทเทรนนิ่ง & ลู่วิ่ง · ออกกำลังกายเพิ่มฟิตเนส', x: 1.8, z: 0.4, radius: 3.2 },
        { action: 'door', labelTh: '🚪 ออกจากฟิตเนสสู่เมือง 3D', x: 0, z: roomD / 2 - 1.5, radius: 2.6 }
      );
    } else if (isPolice) {
      const counterMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.45, metalness: 0.2 }));
      const barMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.3, metalness: 0.8 }));
      const dispatchDesk = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(8.5, 1.08, 1.5)), counterMat);
      dispatchDesk.position.set(0, 0.54, -2.6);
      this.root.add(dispatchDesk);
      this.colliders.push({ minX: -4.3, maxX: 4.3, minZ: -3.4, maxZ: -1.8 });
      // Holding cell bars at back-left
      const cellWall = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(5.5, 3.2, 0.25)), barMat);
      cellWall.position.set(-5.2, 1.6, -6.2);
      this.root.add(cellWall);
      this.colliders.push({ minX: -8.0, maxX: -2.4, minZ: -6.4, maxZ: -6.0 });
      this.hotspots.push(
        { action: 'reception', labelTh: '👮 เคาน์เตอร์ร้อยเวร · แจ้งความ/ชำระค่าปรับ', x: 0, z: -0.9, radius: 3.0 },
        { action: 'door', labelTh: '🚪 ออกจากสถานีตำรวจสู่เมือง 3D', x: 0, z: roomD / 2 - 1.5, radius: 2.6 }
      );
    } else if (isPrison) {
      const ironMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.45, metalness: 0.85 }));
      const mattressMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 }));
      const sheetMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.85 }));
      const steelMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.35, metalness: 0.72 }));

      // Heavy iron cell bars separating main cell from guard corridor (South side at z = 4.1)
      const barGeo = t.trackGeo(new THREE.CylinderGeometry(0.05, 0.05, wallH, 8));
      for (let bx = -roomW / 2 + 0.8; bx <= roomW / 2 - 0.8; bx += 0.72) {
        if (Math.abs(bx) < 0.95) continue; // locked barred cell door center
        const bar = new THREE.Mesh(barGeo, ironMat);
        bar.position.set(bx, wallH / 2, 4.1);
        this.root.add(bar);
      }
      // Locked iron cell gate bars at center (visually enclosed)
      for (let bx = -0.6; bx <= 0.6; bx += 0.3) {
        const doorBar = new THREE.Mesh(barGeo, ironMat);
        doorBar.position.set(bx, wallH / 2, 4.1);
        this.root.add(doorBar);
      }
      const topRail = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(roomW, 0.16, 0.18)), ironMat);
      topRail.position.set(0, 2.8, 4.1);
      const lowRail = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(roomW, 0.16, 0.18)), ironMat);
      lowRail.position.set(0, 0.9, 4.1);
      this.root.add(topRail, lowRail);
      this.colliders.push({ minX: -roomW / 2, maxX: roomW / 2, minZ: 3.9, maxZ: 4.35 });

      // Iconic East-Side Iron Cellblock Partition Bars (clearly visible right in camera frame!)
      for (let bz = -roomD / 2 + 1.0; bz <= 3.6; bz += 0.72) {
        const sideBar = new THREE.Mesh(barGeo, ironMat);
        sideBar.position.set(4.6, wallH / 2, bz);
        this.root.add(sideBar);
      }
      const sideTopRail = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.18, 0.16, 11.4)), ironMat);
      sideTopRail.position.set(4.6, 2.8, -1.6);
      const sideLowRail = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.18, 0.16, 11.4)), ironMat);
      sideLowRail.position.set(4.6, 0.9, -1.6);
      this.root.add(sideTopRail, sideLowRail);
      this.colliders.push({ minX: 4.35, maxX: 4.85, minZ: -roomD / 2, maxZ: 4.1 });

      // High Barred Prison Cell Window on Back North Wall (natural sky gradient + steel mullions)
      const winTex = createPrisonWindowTexture();
      this.ownedTexs.push(winTex);
      const winFrame = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(3.4, 1.15, 0.22)), ironMat);
      winFrame.position.set(0, 2.95, -roomD / 2 + 0.14);
      const winGlow = new THREE.Mesh(
        t.trackGeo(new THREE.PlaneGeometry(3.1, 0.9)),
        t.trackMat(new THREE.MeshBasicMaterial({ map: winTex }))
      );
      winGlow.position.set(0, 2.95, -roomD / 2 + 0.26);
      this.root.add(winFrame, winGlow);
      const winBarGeo = t.trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 1.1, 8));
      for (let wx = -1.2; wx <= 1.2; wx += 0.4) {
        const wbar = new THREE.Mesh(winBarGeo, ironMat);
        wbar.position.set(wx, 2.95, -roomD / 2 + 0.28);
        this.root.add(wbar);
      }

      // Industrial Overhead Caged Fluorescent Light Fixture + Calibrated Cool Cellblock Point Light
      const lampHousing = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.1, 0.14, 0.34)), ironMat);
      lampHousing.position.set(-0.5, wallH - 0.12, -1.2);
      const lampTube = new THREE.Mesh(
        t.trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 1.9, 8)),
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, emissive: 0xdbeafe, emissiveIntensity: 1.35 }))
      );
      lampTube.rotation.z = Math.PI / 2;
      lampTube.position.set(-0.5, wallH - 0.22, -1.2);
      const cellLight = new THREE.PointLight(0xdbeafe, 1.35, 15, 1.8);
      cellLight.position.set(-0.5, wallH - 0.5, -1.2);
      this.root.add(lampHousing, lampTube, cellLight);

      // Prison Guard standing outside the East iron bars watching the cellblock
      addStaffNpc(6.4, -1.2, 0x1e3a8a, 0x0f172a, 0x1e293b);

      // Steel Bunk Bed on West wall (with woven mattress, rolled pillow, and folded orange prison blanket)
      const bedFrame = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.6, 0.16, 1.2)), ironMat);
      bedFrame.position.set(-5.8, 0.45, -4.6);
      const topFrame = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.6, 0.14, 1.2)), ironMat);
      topFrame.position.set(-5.8, 1.95, -4.6);
      const matLow = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.4, 0.18, 1.08)), mattressMat);
      matLow.position.set(-5.8, 0.61, -4.6);
      const pillow = new THREE.Mesh(
        t.trackGeo(new THREE.BoxGeometry(0.45, 0.14, 0.72)),
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.92 }))
      );
      pillow.position.set(-6.68, 0.74, -4.6);
      const blanket = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.48, 0.2, 1.1)), sheetMat);
      blanket.position.set(-5.28, 0.63, -4.6);
      for (const px of [-7.0, -4.6]) {
        for (const pz of [-5.1, -4.1]) {
          const post = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.1, 2.2, 0.1)), ironMat);
          post.position.set(px, 1.1, pz);
          this.root.add(post);
        }
      }
      this.root.add(bedFrame, topFrame, matLow, pillow, blanket);
      this.colliders.push({ minX: -7.2, maxX: -4.4, minZ: -5.3, maxZ: -3.9 });

      // Stainless Steel Prison Sink + Toilet Combo on North-East inside-cell corner
      const sinkBase = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.92, 0.88, 0.65)), steelMat);
      sinkBase.position.set(2.8, 0.44, -6.35);
      const basinRim = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.26, 0.22, 0.1, 12)), ironMat);
      basinRim.position.set(2.8, 0.91, -6.28);
      const faucet = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 8)), steelMat);
      faucet.position.set(2.8, 1.02, -6.54);
      const toiletBowl = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.24, 0.18, 0.44, 12)), steelMat);
      toiletBowl.position.set(2.8, 0.22, -5.85);
      this.root.add(sinkBase, basinRim, faucet, toiletBowl);
      this.colliders.push({ minX: 2.2, maxX: 3.4, minZ: -6.7, maxZ: -5.6 });

      // Heavy Industrial Prison Work Desk & Stool inside cell
      const cart = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.8, 0.1, 1.0)), steelMat);
      cart.position.set(2.4, 0.84, -0.8);
      for (const lx of [1.62, 3.18]) {
        for (const lz of [-1.22, -0.38]) {
          const leg = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.08, 0.82, 0.08)), ironMat);
          leg.position.set(lx, 0.41, lz);
          this.root.add(leg);
        }
      }
      this.root.add(cart);
      this.colliders.push({ minX: 1.4, maxX: 3.4, minZ: -1.4, maxZ: -0.2 });

      // Concrete bench
      const bench = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(3.2, 0.52, 0.8)), steelMat);
      bench.position.set(-4.8, 0.26, 0.8);
      this.root.add(bench);
      this.colliders.push({ minX: -6.5, maxX: -3.1, minZ: 0.35, maxZ: 1.25 });

      this.hotspots.push(
        { action: 'bed', labelTh: '🛏️ เตียงนักโทษ · นอนพัก/ลดวันจำคุก', x: -5.2, z: -3.2, radius: 3.0 },
        { action: 'reception', labelTh: '🧺 แฟ้มโทษ & งานเรือนจำ · เช็กประกันตัว/ทำงาน', x: 2.1, z: 0.6, radius: 3.0 },
        { action: 'door', labelTh: '⛓️ ประตูกรงเหล็ก · เช็กกำหนดปล่อยตัว', x: 0, z: 3.2, radius: 2.6 }
      );
    } else if (isGarage) {
      // DYNO PRO · BKK CUSTOMS WALK-IN 3D TUNING GARAGE
      const liftMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3, metalness: 0.72 }));
      const toolRedMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.34, metalness: 0.52 }));
      const rubberMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88 }));
      const steelMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.24, metalness: 0.85 }));
      const titaniumMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.18, metalness: 0.92 }));
      const ledTubeMat = t.trackMat(new THREE.MeshBasicMaterial({ color: 0xf0f9ff }));

      // Overhead Workshop White LED Tube Bars
      for (const lx of [-5.2, 0, 5.2]) {
        for (const lz of [-4.4, 0.8]) {
          const tube = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(3.4, 0.08, 0.18)), ledTubeMat);
          tube.position.set(lx, wallH - 0.18, lz);
          this.root.add(tube);
        }
      }

      // Neon Header Sign ("DYNO PRO · BKK CUSTOMS")
      const neonCanvas = document.createElement('canvas');
      neonCanvas.width = 1024;
      neonCanvas.height = 160;
      const nctx = neonCanvas.getContext('2d')!;
      nctx.fillStyle = '#090f1d';
      nctx.fillRect(0, 0, 1024, 160);
      nctx.strokeStyle = '#38bdf8';
      nctx.lineWidth = 8;
      nctx.strokeRect(10, 10, 1004, 140);
      nctx.font = 'bold 64px "Plus Jakarta Sans", system-ui, sans-serif';
      nctx.textAlign = 'center';
      nctx.textBaseline = 'middle';
      nctx.fillStyle = '#38bdf8';
      nctx.fillText('DYNO PRO · BKK CUSTOMS', 512, 68);
      nctx.font = 'bold 28px system-ui, sans-serif';
      nctx.fillStyle = '#facc15';
      nctx.fillText('TUNING · WHEELS · TURBO · WRAP STUDIO', 512, 120);
      const neonTex = new THREE.CanvasTexture(neonCanvas);
      neonTex.colorSpace = THREE.SRGBColorSpace;
      this.ownedTexs.push(neonTex);
      const bannerMat = t.trackMat(new THREE.MeshBasicMaterial({ map: neonTex }));
      const banner = new THREE.Mesh(t.trackGeo(new THREE.PlaneGeometry(8.8, 1.35)), bannerMat);
      banner.position.set(0, 4.15, -roomD / 2 + 0.18);
      this.root.add(banner);

      // Glowing Dyno Telemetry Wall Screen (HP / Torque Curves)
      const dynoCanvas = document.createElement('canvas');
      dynoCanvas.width = 640;
      dynoCanvas.height = 360;
      const dctx = dynoCanvas.getContext('2d')!;
      dctx.fillStyle = '#0b1220';
      dctx.fillRect(0, 0, 640, 360);
      dctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
      dctx.lineWidth = 2;
      for (let gx = 40; gx <= 600; gx += 70) {
        dctx.beginPath();
        dctx.moveTo(gx, 52);
        dctx.lineTo(gx, 305);
        dctx.stroke();
      }
      for (let gy = 55; gy <= 305; gy += 50) {
        dctx.beginPath();
        dctx.moveTo(40, gy);
        dctx.lineTo(600, gy);
        dctx.stroke();
      }
      // HP curve (cyan)
      dctx.strokeStyle = '#38bdf8';
      dctx.lineWidth = 6;
      dctx.beginPath();
      dctx.moveTo(45, 290);
      dctx.bezierCurveTo(180, 235, 390, 125, 575, 72);
      dctx.stroke();
      // Torque curve (amber)
      dctx.strokeStyle = '#f59e0b';
      dctx.lineWidth = 5;
      dctx.beginPath();
      dctx.moveTo(45, 240);
      dctx.bezierCurveTo(210, 118, 410, 128, 575, 198);
      dctx.stroke();
      dctx.fillStyle = '#f8fafc';
      dctx.font = 'bold 26px system-ui, sans-serif';
      dctx.fillText('BKK DYNO PRO — LIVE TELEMETRY', 38, 36);
      dctx.font = 'bold 22px monospace';
      dctx.fillStyle = '#38bdf8';
      dctx.fillText('PEAK: 642 WHP @ 7,800 RPM', 42, 340);
      dctx.fillStyle = '#f59e0b';
      dctx.fillText('715 Nm', 492, 340);
      const dynoTex = new THREE.CanvasTexture(dynoCanvas);
      dynoTex.colorSpace = THREE.SRGBColorSpace;
      this.ownedTexs.push(dynoTex);
      const screenFrame = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(3.8, 2.15, 0.14)), trimMat);
      screenFrame.position.set(5.8, 2.22, -roomD / 2 + 0.14);
      const screenFace = new THREE.Mesh(
        t.trackGeo(new THREE.PlaneGeometry(3.58, 1.94)),
        t.trackMat(new THREE.MeshBasicMaterial({ map: dynoTex }))
      );
      screenFace.position.set(5.8, 2.22, -roomD / 2 + 0.22);
      this.root.add(screenFrame, screenFace);

      // 2-Post Hydraulic Lift on West Bay
      const garagePlaceholders: THREE.Object3D[] = [];
      for (const lx of [-6.8, -3.4]) {
        const post = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.36, 3.8, 0.38)), liftMat);
        post.position.set(lx, 1.9, -2.0);
        const arm = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.4, 0.14, 0.22)), steelMat);
        arm.position.set(lx > -5 ? lx - 0.7 : lx + 0.7, 1.48, -2.0);
        this.root.add(post, arm);
        garagePlaceholders.push(post, arm);
      }
      const crossBeam = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(3.8, 0.22, 0.3)), liftMat);
      crossBeam.position.set(-5.1, 3.85, -2.0);
      this.root.add(crossBeam);
      garagePlaceholders.push(crossBeam);
      this.colliders.push({ minX: -7.1, maxX: -3.1, minZ: -2.4, maxZ: -1.6 });

      // Dyno Roller Bay on East Side (Player's own car sits here!)
      const dynoFrame = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(4.4, 0.16, 6.2)), trimMat);
      dynoFrame.position.set(4.5, 0.08, -1.5);
      this.root.add(dynoFrame);
      const rollerGeo = t.trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 3.4, 14));
      rollerGeo.rotateZ(Math.PI / 2);
      for (const rz of [-2.8, -0.2]) {
        const roller = new THREE.Mesh(rollerGeo, steelMat);
        roller.position.set(4.5, 0.18, rz);
        this.root.add(roller);
      }
      const dynoRimStrip = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(4.52, 0.05, 6.32)), accentMat);
      dynoRimStrip.position.set(4.5, 0.025, -1.5);
      this.root.add(dynoRimStrip);

      // Alloy Rim Display Wall Rack (6 forged rims along East Wall)
      const rimRackBack = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.18, 2.5, 6.4)), trimMat);
      rimRackBack.position.set(roomW / 2 - 0.15, 2.2, -1.4);
      this.root.add(rimRackBack);
      const rimColors = [0xe2e8f0, 0xf59e0b, 0x334155, 0x38bdf8, 0xf8fafc, 0xb45309];
      const rimGeo = t.trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 18));
      rimGeo.rotateZ(Math.PI / 2);
      for (let i = 0; i < 6; i++) {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const rimMat = t.trackMat(new THREE.MeshStandardMaterial({ color: rimColors[i], roughness: 0.2, metalness: 0.92 }));
        const rim = new THREE.Mesh(rimGeo, rimMat);
        rim.position.set(roomW / 2 - 0.36, 1.7 + row * 1.0, -3.2 + col * 1.8);
        this.root.add(rim);
      }

      // Titanium Exhaust & Turbo Display Bench along West Wall
      const benchTop = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.1, 0.08, 4.6)), darkWoodMat);
      benchTop.position.set(-roomW / 2 + 0.75, 0.96, 1.2);
      const benchBase = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.0, 0.92, 4.4)), toolRedMat);
      benchBase.position.set(-roomW / 2 + 0.75, 0.46, 1.2);
      const exPipeGeo = t.trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 1.4, 12));
      exPipeGeo.rotateX(Math.PI / 2);
      for (const ez of [-0.1, 1.0, 2.2]) {
        const pipe = new THREE.Mesh(exPipeGeo, titaniumMat);
        pipe.position.set(-roomW / 2 + 0.72, 1.12, ez);
        const turboHousing = new THREE.Mesh(t.trackGeo(new THREE.TorusGeometry(0.16, 0.06, 10, 18)), steelMat);
        turboHousing.position.set(-roomW / 2 + 0.72, 1.18, ez + 0.52);
        this.root.add(pipe, turboHousing);
      }
      this.root.add(benchTop, benchBase);
      this.colliders.push({ minX: -roomW / 2 + 0.1, maxX: -roomW / 2 + 1.4, minZ: -1.2, maxZ: 3.6 });

      // Red Mechanic Tool Cabinets along Back Wall (flanking center reception cleanly between lift & dyno)
      const toolPlaceholders: THREE.Object3D[] = [];
      for (const tx of [-1.8, 1.8]) {
        const chest = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.1, 1.15, 0.85)), toolRedMat);
        chest.position.set(tx, 0.58, -roomD / 2 + 0.85);
        this.root.add(chest);
        toolPlaceholders.push(chest);
        this.colliders.push({ minX: tx - 1.1, maxX: tx + 1.1, minZ: -roomD / 2 + 0.35, maxZ: -roomD / 2 + 1.35 });
      }

      // Performance Tire Stacks
      const tireGeo = t.trackGeo(new THREE.TorusGeometry(0.36, 0.14, 10, 18));
      tireGeo.rotateX(Math.PI / 2);
      for (const [sx, sz] of [[-8.6, 2.6], [8.6, 2.6]] as const) {
        for (let k = 0; k < 4; k++) {
          const tire = new THREE.Mesh(tireGeo, rubberMat);
          tire.position.set(sx, 0.16 + k * 0.28, sz);
          this.root.add(tire);
        }
        this.colliders.push({ minX: sx - 0.6, maxX: sx + 0.6, minZ: sz - 0.6, maxZ: sz + 0.6 });
      }
      addStaffNpc(0, -6.2, 0x0284c7, 0x0f172a, 0x1e293b);

      // Resolve Player's Own 3D Car GLB for East Dyno Roller Bay
      const pSpec = playerCarSpec ?? { modelId: 'italian_super', bodyStyle: 'supercar', colorHex: '#dc2626' };
      const resolvedPlayerGlb = resolveVehicleGlbAsset(pSpec.modelId, pSpec.bodyStyle);
      const playerCarKey = resolvedPlayerGlb?.key ?? (pSpec.bodyStyle === 'ev_sedan' ? 'car_concept' : 'ferrari');
      const playerCarLen = resolvedPlayerGlb?.targetLen ?? 4.5;
      const paintColorHex = pSpec.colorHex || '#dc2626';
      const playerPaintMat = t.trackMat(
        new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(paintColorHex),
          metalness: 0.45,
          roughness: 0.18,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
        })
      );

      void Promise.all([
        assetLibrary.cloneModel(playerCarKey, false),
        assetLibrary.cloneModel('veh_jdm_coupe', false),
        loadInteriorGlbInstances('int_car_lift', [
          { x: -5.1, y: 0, z: -2.0, targetSize: 3.65 },
        ]),
        loadInteriorGlbInstances('int_tool_cabinet', [
          { x: -1.8, y: 0, z: -roomD / 2 + 0.85, targetSize: 1.25 },
          { x: 1.8, y: 0, z: -roomD / 2 + 0.85, targetSize: 1.25 },
        ]),
      ]).then(([playerCarRes, jdmRes, lifts, cabinets]) => {
        if (myBuild !== this.buildVersion) return;
        if (playerCarRes) {
          const pCar = normalizeGltfRoot(playerCarRes.root, playerCarLen, 'length');
          pCar.position.set(4.5, 0.2, -1.5);
          pCar.rotation.y = Math.PI;
          if (!resolvedPlayerGlb?.preserveLivery) {
            pCar.traverse((obj) => {
              const mesh = obj as THREE.Mesh;
              if (!mesh.isMesh) return;
              const matName = Array.isArray(mesh.material)
                ? mesh.material.map((m) => m.name).join(' ')
                : mesh.material?.name ?? '';
              const combo = `${mesh.name || ''} ${matName}`.toLowerCase();
              if (combo.includes('body_color') || combo.includes('body_paint') || combo.includes('paint')) {
                mesh.material = playerPaintMat;
              }
            });
          }
          harmonizeStylizedObject(pCar, { role: 'vehicle' });
          this.root.add(pCar);
        }
        if (jdmRes) {
          const liftCar = normalizeGltfRoot(jdmRes.root, 4.42, 'length');
          liftCar.position.set(-5.1, 1.55, -2.0);
          liftCar.rotation.y = Math.PI;
          harmonizeStylizedObject(liftCar, { role: 'vehicle' });
          this.root.add(liftCar);
        }
        if (lifts.length > 0) {
          garagePlaceholders.forEach((p) => { p.visible = false; });
          for (const liftObj of lifts) {
            liftObj.traverse((c) => {
              if (c.name && c.name.startsWith('Arm_')) {
                c.position.y += 1.2;
              }
            });
          }
        }
        if (cabinets.length > 0) toolPlaceholders.forEach((p) => { p.visible = false; });
        for (const n of [...lifts, ...cabinets]) this.root.add(n);
      });

      this.hotspots.push(
        { action: 'reception', labelTh: '🏎️ แต่งรถ · จูนไดโน่ · พ่นสีรถของคุณ [E]', x: 2.2, z: -1.2, radius: 3.2 },
        { action: 'reception', labelTh: '🔧 เคาน์เตอร์อู่แต่งรถ & Dyno Pro · เปิดเมนูจูน/ซ่อมรถ', x: 0, z: -4.2, radius: 3.4 },
        { action: 'door', labelTh: '🚪 ออกจากอู่แต่งรถสู่ถนน 3D', x: 0, z: roomD / 2 - 1.5, radius: 2.6 }
      );
    } else if (isShowroom) {
      // LUXURY SUPERCAR SHOWROOM (4 illuminated display turntables showcasing Ferrari, Porsche GT3 RS, JDM Coupe & G63 SUV)
      const desk = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(6.4, 1.1, 1.35)), marbleMat);
      desk.position.set(0, 0.55, -6.2);
      const brandBar = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(7.2, 0.9, 0.16)), accentMat);
      brandBar.position.set(0, 4.2, -roomD / 2 + 0.25);
      this.root.add(desk, brandBar);
      this.colliders.push({ minX: -3.3, maxX: 3.3, minZ: -6.95, maxZ: -5.45 });
      addStaffNpc(0, -7.4, 0x0f172a, 0x18181b);

      const turntableSpecs: Array<{
        x: number;
        z: number;
        rotY: number;
        color: number;
        modelKey: 'ferrari' | 'veh_porsche_gt' | 'veh_jdm_coupe' | 'suv_black';
        len: number;
      }> = [
        { x: -6.2, z: -1.8, rotY: Math.PI + 0.35, color: 0xdc2626, modelKey: 'ferrari', len: 4.35 },
        { x: 6.2, z: -1.8, rotY: -0.35, color: 0xf59e0b, modelKey: 'veh_porsche_gt', len: 4.35 },
        { x: -6.2, z: 3.8, rotY: Math.PI + 0.55, color: 0x0284c7, modelKey: 'veh_jdm_coupe', len: 4.35 },
        { x: 6.2, z: 3.8, rotY: -0.55, color: 0x1e293b, modelKey: 'suv_black', len: 4.45 },
      ];
      const carPlaceholders: THREE.Object3D[][] = [];
      for (const spec of turntableSpecs) {
        const plinth = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(2.65, 2.85, 0.24, 28)), trimMat);
        plinth.position.set(spec.x, 0.12, spec.z);
        const rimRing = new THREE.Mesh(t.trackGeo(new THREE.TorusGeometry(2.7, 0.055, 8, 28)), accentMat);
        rimRing.rotation.x = Math.PI / 2;
        rimRing.position.set(spec.x, 0.25, spec.z);
        const body = new THREE.Mesh(
          t.trackGeo(new THREE.BoxGeometry(1.9, 0.64, 4.1)),
          t.trackMat(new THREE.MeshPhysicalMaterial({ color: spec.color, metalness: 0.48, roughness: 0.17, clearcoat: 1.0 }))
        );
        body.position.set(spec.x, 0.68, spec.z);
        body.rotation.y = spec.rotY;
        const cabin = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.58, 0.46, 1.9)), glassDoorMat);
        cabin.position.set(spec.x, 1.18, spec.z - 0.1);
        cabin.rotation.y = spec.rotY;
        this.root.add(plinth, rimRing, body, cabin);
        carPlaceholders.push([body, cabin]);
        this.colliders.push({ minX: spec.x - 2.35, maxX: spec.x + 2.35, minZ: spec.z - 2.35, maxZ: spec.z + 2.35 });
      }
      void Promise.all([
        ...turntableSpecs.map((s) => assetLibrary.cloneModel(s.modelKey, false)),
        loadInteriorGlbInstances('int_reception_bar', [{ x: 0, y: 0, z: -6.2, targetSize: 4.6 }]),
        loadInteriorGlbInstances('prop_sofa', [{ x: -2.6, y: 0, z: 5.2, rotY: Math.PI / 2, targetSize: 2.2 }]),
      ]).then((results) => {
        if (myBuild !== this.buildVersion) return;
        const desks = results[4] as THREE.Object3D[];
        const sofas = results[5] as THREE.Object3D[];
        turntableSpecs.forEach((spec, idx) => {
          const modelRes = results[idx] as Awaited<ReturnType<typeof assetLibrary.cloneModel>>;
          if (modelRes) {
            const w = normalizeGltfRoot(modelRes.root, spec.len, 'length');
            w.position.set(spec.x, 0.25, spec.z);
            w.rotation.y = spec.rotY;
            harmonizeStylizedObject(w, { role: 'vehicle' });
            carPlaceholders[idx].forEach((p) => { p.visible = false; });
            this.root.add(w);
          }
        });
        if (desks.length > 0) desk.visible = false;
        for (const n of [...desks, ...sofas]) this.root.add(n);
      });

      addPatronNpc(-2.2, -2.5, 0.6, 0x1d4ed8, false);
      addPatronNpc(2.6, 1.8, -0.7, 0x334155, false);

      this.hotspots.push(
        { action: 'reception', labelTh: '🏎️ ที่ปรึกษาโชว์รูมรถหรู · เปิดแค็ตตาล็อกซื้อรถใหม่', x: 0, z: -4.2, radius: 3.4 },
        { action: 'door', labelTh: '🚪 ออกจากโชว์รูมสู่เมือง 3D', x: 0, z: roomD / 2 - 1.5, radius: 2.6 }
      );
    } else if (isCasino) {
      // GRAND MARINA VIP CASINO FLOOR (Chandelier, Roulette & Baccarat GLBs, Slot row, Cashier Cage & tuxedo dealers)
      const feltMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x047857, roughness: 0.75 }));
      const chandRing = new THREE.Mesh(t.trackGeo(new THREE.TorusGeometry(2.5, 0.1, 10, 28)), accentMat);
      chandRing.rotation.x = Math.PI / 2;
      chandRing.position.set(0, wallH - 1.1, -0.8);
      this.root.add(chandRing);

      // Cashier Cage at Back Wall
      const cageDesk = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(7.2, 1.15, 1.4)), darkWoodMat);
      cageDesk.position.set(0, 0.58, -6.8);
      const cageSign = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(5.6, 0.9, 0.16)), accentMat);
      cageSign.position.set(0, 3.9, -roomD / 2 + 0.25);
      this.root.add(cageDesk, cageSign);
      this.colliders.push({ minX: -3.7, maxX: 3.7, minZ: -7.6, maxZ: -6.0 });
      addStaffNpc(0, -8.0, 0x09090b, 0x09090b, 0xb45309);

      // 3 Felt Gaming Tables (Baccarat / Blackjack / Roulette)
      const tablePlaceholders: THREE.Object3D[] = [];
      for (const [tx, tz] of [[-5.8, -1.2], [0, -1.2], [5.8, -1.2]] as const) {
        const base = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(1.1, 1.3, 0.82, 14)), darkWoodMat);
        base.position.set(tx, 0.41, tz);
        const top = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(1.9, 1.9, 0.16, 20)), feltMat);
        top.position.set(tx, 0.88, tz);
        const trim = new THREE.Mesh(t.trackGeo(new THREE.TorusGeometry(1.92, 0.08, 8, 22)), accentMat);
        trim.rotation.x = Math.PI / 2;
        trim.position.set(tx, 0.94, tz);
        this.root.add(base, top, trim);
        tablePlaceholders.push(base, top, trim);
        this.colliders.push({ minX: tx - 2.0, maxX: tx + 2.0, minZ: tz - 2.0, maxZ: tz + 2.0 });
        addStaffNpc(tx, tz - 2.35, 0x111827, 0x09090b, 0x991b1b);
      }
      addPatronNpc(-5.8, 1.25, Math.PI, 0x7c2d12, false);
      addPatronNpc(5.8, 1.25, Math.PI, 0x1e3a8a, false);

      void Promise.all([
        loadInteriorGlbInstances('int_chandelier', [{ x: 0, y: wallH - 2.65, z: -0.8, targetSize: 3.6 }]),
        loadInteriorGlbInstances('int_roulette_table', [{ x: -5.8, y: 0, z: -1.2, targetSize: 2.85 }]),
        loadInteriorGlbInstances('int_baccarat_table', [
          { x: 0, y: 0, z: -1.2, targetSize: 2.85 },
          { x: 5.8, y: 0, z: -1.2, targetSize: 2.85 },
        ]),
        loadInteriorGlbInstances('int_slot_machine', [
          { x: -8.6, y: 0, z: 3.0, rotY: Math.PI / 2, targetSize: 2.15 },
          { x: -8.6, y: 0, z: 4.15, rotY: Math.PI / 2, targetSize: 2.15 },
          { x: -8.6, y: 0, z: 5.3, rotY: Math.PI / 2, targetSize: 2.15 },
          { x: 8.6, y: 0, z: 3.0, rotY: -Math.PI / 2, targetSize: 2.15 },
          { x: 8.6, y: 0, z: 4.15, rotY: -Math.PI / 2, targetSize: 2.15 },
          { x: 8.6, y: 0, z: 5.3, rotY: -Math.PI / 2, targetSize: 2.15 },
        ]),
        loadInteriorGlbInstances('int_reception_bar', [{ x: 0, y: 0, z: -6.8, targetSize: 5.2 }]),
      ]).then(([chands, roul, bacc, slots, cages]) => {
        if (!this.root.visible && this.root.children.length === 0) return;
        if (chands.length > 0) chandRing.visible = false;
        if (cages.length > 0) cageDesk.visible = false;
        if (roul.length > 0 || bacc.length > 0) tablePlaceholders.forEach((p) => { p.visible = false; });
        for (const n of [...chands, ...roul, ...bacc, ...slots, ...cages]) this.root.add(n);
      });

      this.hotspots.push(
        { action: 'reception', labelTh: '🎰 โต๊ะเดิมพัน VIP & แลกชิป · เปิดเกมคาสิโน Grand Marina', x: 0, z: 1.5, radius: 3.6 },
        { action: 'door', labelTh: '🚪 ออกจาก Grand Marina Casino สู่เมือง 3D', x: 0, z: roomD / 2 - 1.5, radius: 2.6 }
      );
    }

    // Semi-Stylized Phase 5: Attach sculpted Blender 4.0 Hero GLBs for remaining public venues!
    const attachVenueGlbs = async () => {
      const loads: Promise<THREE.Group[]>[] = [];
      if (isHotel) {
        loads.push(
          loadInteriorGlbInstances('int_chandelier', [{ x: 0, y: wallH - 2.6, z: -0.5, targetSize: 3.4 }]),
          loadInteriorGlbInstances('int_reception_bar', [{ x: 0, y: 0, z: -5.4, targetSize: 4.8 }])
        );
      } else if (isHospital) {
        loads.push(
          loadInteriorGlbInstances('int_reception_bar', [{ x: 0, y: 0, z: -5.2, targetSize: 4.5 }])
        );
      } else if (kind === 'shop_interior') {
        loads.push(
          loadInteriorGlbInstances('int_shelf_cooler', [
            { x: -5.6, y: 0, z: -4.9, targetSize: 2.25 },
            { x: 5.6, y: 0, z: -4.9, targetSize: 2.25 },
          ]),
          loadInteriorGlbInstances('int_reception_bar', [{ x: 0, y: 0, z: -3.8, targetSize: 3.2 }])
        );
      } else if (isBoutique) {
        loads.push(
          loadInteriorGlbInstances('int_wardrobe', [
            { x: -5.2, y: 0, z: -4.6, targetSize: 2.35 },
            { x: 5.2, y: 0, z: -4.6, targetSize: 2.35 },
          ]),
          loadInteriorGlbInstances('int_reception_bar', [{ x: 0, y: 0, z: -4.2, targetSize: 3.4 }])
        );
      } else if (isGym) {
        loads.push(
          loadInteriorGlbInstances('int_gym_treadmill', [
            { x: -4.8, y: 0, z: -2.4, targetSize: 1.9 },
            { x: -2.6, y: 0, z: -2.4, targetSize: 1.9 },
            { x: 2.6, y: 0, z: -2.4, targetSize: 1.9 },
            { x: 4.8, y: 0, z: -2.4, targetSize: 1.9 },
          ])
        );
      } else if (isOffice || isPolice) {
        loads.push(
          loadInteriorGlbInstances('int_gaming_desk', [
            { x: -3.8, y: 0, z: -3.2, targetSize: 2.0 },
            { x: 3.8, y: 0, z: -3.2, targetSize: 2.0 },
          ]),
          loadInteriorGlbInstances('int_reception_bar', [{ x: 0, y: 0, z: -5.2, targetSize: 3.6 }])
        );
      } else if (isRestaurant) {
        loads.push(
          loadInteriorGlbInstances('int_reception_bar', [{ x: 0, y: 0, z: -5.2, targetSize: 3.8 }]),
          loadInteriorGlbInstances('prop_dining_table', [
            { x: -3.8, y: 0, z: 0.4, targetSize: 1.8 },
            { x: 3.8, y: 0, z: 0.4, targetSize: 1.8 },
          ])
        );
      }
      if (loads.length === 0) return;
      const groups = await Promise.all(loads);
      if (!this.root.visible && this.root.children.length === 0) return;
      for (const arr of groups) {
        for (const node of arr) this.root.add(node);
      }
    };
    void attachVenueGlbs();

    this.root.traverse((child) => {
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

  public update(dt: number, nowSec: number, playerX: number, playerZ: number) {
    if (!this.root.visible) return;
    // Gentle receptionist / clerk idle wave
    for (let i = 0; i < this.animatedNpcArms.length; i++) {
      this.animatedNpcArms[i].rotation.x = -0.35 + Math.sin(nowSec * 2.4 + i) * 0.18;
    }
    // Smooth automatic sliding exit glass doors when player approaches
    for (const d of this.animatedSlidingDoors) {
      const dist = Math.hypot(playerX, playerZ - d.z);
      const openFrac = dist < 4.0 ? 1 : 0;
      const targetOffset = d.baseX + openFrac * 1.25;
      d.left.position.x = THREE.MathUtils.damp(d.left.position.x, -targetOffset, 8, dt);
      d.right.position.x = THREE.MathUtils.damp(d.right.position.x, targetOffset, 8, dt);
    }
  }

  public findNearbySpot(x: number, z: number): InteriorHotspot | null {
    let best: InteriorHotspot | null = null;
    let bestD = Infinity;
    for (const h of this.hotspots) {
      const d = Math.hypot(x - h.x, z - h.z);
      if (d <= h.radius && d < bestD) {
        bestD = d;
        best = h;
      }
    }
    return best;
  }
}

export function isVenueSpotAction(action: InteriorSpotAction): boolean {
  return (
    action === 'reception' ||
    action === 'nurse_desk' ||
    action === 'cashier' ||
    action === 'boutique_rack'
  );
}
