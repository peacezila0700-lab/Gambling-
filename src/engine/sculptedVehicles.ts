import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { VehicleBodyStyle } from '../data/vehicles';
import { getSoftRadialShadowTexture } from './streetwearTextures';

export type SculptedVehicleStyle = VehicleBodyStyle | 'taxi' | 'bus' | 'truck' | 'van' | 'tuktuk';

/**
 * Multi-Part Sculpted PBR Vehicle Builder (Zero-404, 100% Procedural Extruded Bevel Profiles).
 * Includes real animated driver door pivot, rotating steering wheel, suspension-mounted alloy wheels
 * with red brake calipers, interior cabin seats/dash, LED headlights/taillights, and Thai license plates.
 */

export interface SculptedVehicleRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  driverDoorPivot: THREE.Group;
  steeringWheel: THREE.Object3D;
  wheels: Array<{
    pivot: THREE.Group;
    spinGroup: THREE.Group;
    isFront: boolean;
    baseY: number;
  }>;
  paintMat: THREE.MeshPhysicalMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  leftBlinkerMat: THREE.MeshStandardMaterial;
  rightBlinkerMat: THREE.MeshStandardMaterial;
  shadowMeshes: THREE.Mesh[];
  setDoorOpen: (openRatio: number) => void;
  dispose: () => void;
}

interface VehicleProfileSpec {
  halfW: number;
  wheelRadius: number;
  wheelWidth: number;
  wheelBaseHalf: number;
  trackHalf: number;
  clearanceY: number;
  /** 2D side silhouette (z = forward, y = height above clearance) extruded along X width */
  bodyPoints: Array<[number, number]>;
  cabinPoints: Array<[number, number]>;
  hasSpoiler: boolean;
  isTruckBed: boolean;
  isTaxi: boolean;
  isBus: boolean;
}

function getProfileSpec(style: SculptedVehicleStyle): VehicleProfileSpec {
  switch (style) {
    case 'supercar':
      return {
        halfW: 0.96,
        wheelRadius: 0.34,
        wheelWidth: 0.28,
        wheelBaseHalf: 1.38,
        trackHalf: 0.92,
        clearanceY: 0.14,
        bodyPoints: [
          [-2.25, 0.22],
          [-2.15, 0.74],
          [-1.2, 0.82],
          [0.95, 0.72],
          [2.18, 0.48],
          [2.3, 0.24],
          [2.15, 0.08],
          [-2.15, 0.08],
        ],
        cabinPoints: [
          [-1.32, 0.78],
          [-0.65, 1.15],
          [0.25, 1.16],
          [1.08, 0.72],
        ],
        hasSpoiler: true,
        isTruckBed: false,
        isTaxi: false,
        isBus: false,
      };
    case 'coupe':
      return {
        halfW: 0.92,
        wheelRadius: 0.34,
        wheelWidth: 0.25,
        wheelBaseHalf: 1.35,
        trackHalf: 0.88,
        clearanceY: 0.16,
        bodyPoints: [
          [-2.18, 0.22],
          [-2.08, 0.78],
          [-1.1, 0.85],
          [1.05, 0.82],
          [2.15, 0.58],
          [2.24, 0.28],
          [2.1, 0.1],
          [-2.08, 0.1],
        ],
        cabinPoints: [
          [-1.35, 0.82],
          [-0.75, 1.24],
          [0.22, 1.25],
          [0.98, 0.82],
        ],
        hasSpoiler: true,
        isTruckBed: false,
        isTaxi: false,
        isBus: false,
      };
    case 'suv':
    case 'ev_suv':
      return {
        halfW: 0.98,
        wheelRadius: 0.4,
        wheelWidth: 0.27,
        wheelBaseHalf: 1.46,
        trackHalf: 0.94,
        clearanceY: 0.26,
        bodyPoints: [
          [-2.32, 0.26],
          [-2.25, 0.94],
          [1.1, 0.96],
          [2.22, 0.8],
          [2.32, 0.42],
          [2.18, 0.14],
          [-2.18, 0.14],
        ],
        cabinPoints: [
          [-2.05, 0.92],
          [-1.82, 1.56],
          [0.45, 1.58],
          [1.12, 0.94],
        ],
        hasSpoiler: false,
        isTruckBed: false,
        isTaxi: false,
        isBus: false,
      };
    case 'pickup':
    case 'truck':
      return {
        halfW: 0.98,
        wheelRadius: 0.42,
        wheelWidth: 0.28,
        wheelBaseHalf: 1.62,
        trackHalf: 0.95,
        clearanceY: 0.3,
        bodyPoints: [
          [-2.58, 0.26],
          [-2.52, 0.92],
          [1.18, 0.95],
          [2.42, 0.82],
          [2.52, 0.42],
          [2.38, 0.14],
          [-2.42, 0.14],
        ],
        cabinPoints: [
          [-0.45, 0.92],
          [-0.38, 1.58],
          [0.65, 1.58],
          [1.18, 0.94],
        ],
        hasSpoiler: false,
        isTruckBed: true,
        isTaxi: false,
        isBus: false,
      };
    case 'bus':
    case 'van':
      return {
        halfW: 1.12,
        wheelRadius: 0.44,
        wheelWidth: 0.28,
        wheelBaseHalf: 2.15,
        trackHalf: 1.04,
        clearanceY: 0.28,
        bodyPoints: [
          [-3.45, 0.22],
          [-3.4, 2.38],
          [3.15, 2.38],
          [3.42, 1.85],
          [3.45, 0.35],
          [3.3, 0.14],
          [-3.3, 0.14],
        ],
        cabinPoints: [
          [-3.2, 1.25],
          [-3.15, 2.2],
          [3.05, 2.2],
          [3.28, 1.25],
        ],
        hasSpoiler: false,
        isTruckBed: false,
        isTaxi: false,
        isBus: true,
      };
    default:
      // Realistic Modern Sedan / EV Sedan / Compact / Taxi
      return {
        halfW: 0.91,
        wheelRadius: 0.34,
        wheelWidth: 0.24,
        wheelBaseHalf: 1.38,
        trackHalf: 0.88,
        clearanceY: 0.17,
        bodyPoints: [
          [-2.24, 0.2],
          [-2.14, 0.8],
          [-1.38, 0.86],
          [1.08, 0.84],
          [2.18, 0.6],
          [2.28, 0.3],
          [2.12, 0.1],
          [-2.12, 0.1],
        ],
        cabinPoints: [
          [-1.32, 0.82],
          [-0.78, 1.3],
          [0.34, 1.32],
          [1.06, 0.83],
        ],
        hasSpoiler: false,
        isTruckBed: false,
        isTaxi: style === 'taxi',
        isBus: false,
      };
  }
}

function createLicensePlateTexture(plateText: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 112;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 112);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 104);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 46px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(plateText, 128, 60);
  ctx.font = 'bold 20px Prompt, sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText('กรุงเทพมหานคร', 128, 92);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface SharedTrafficPool {
  paintCache: Map<string, THREE.MeshPhysicalMaterial>;
  secondaryTaxiMat: THREE.MeshPhysicalMaterial;
  secondaryDarkMat: THREE.MeshPhysicalMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  trimDarkMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  tireMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  caliperMat: THREE.MeshStandardMaterial;
  interiorLeatherMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  leftBlinkerMat: THREE.MeshStandardMaterial;
  rightBlinkerMat: THREE.MeshStandardMaterial;
  plateMat: THREE.MeshStandardMaterial;
  aoShadowMat: THREE.MeshBasicMaterial;
}

let sharedTrafficPool: SharedTrafficPool | null = null;

function getSharedTrafficPool(): SharedTrafficPool {
  if (sharedTrafficPool) return sharedTrafficPool;
  const sharedPlateTex = createLicensePlateTexture('กท 8824');
  sharedTrafficPool = {
    paintCache: new Map(),
    secondaryTaxiMat: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#16a34a'),
      metalness: 0.35,
      roughness: 0.3,
      clearcoat: 0.8,
    }),
    secondaryDarkMat: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#1e293b'),
      metalness: 0.35,
      roughness: 0.3,
      clearcoat: 0.8,
    }),
    glassMat: new THREE.MeshPhysicalMaterial({
      color: 0x050b14,
      metalness: 0.42,
      roughness: 0.05,
      transparent: true,
      opacity: 0.84,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.55,
    }),
    trimDarkMat: new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.72, metalness: 0.28 }),
    chromeMat: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.94 }),
    tireMat: new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.88, metalness: 0.05 }),
    rimMat: new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.22, metalness: 0.88 }),
    caliperMat: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.55 }),
    interiorLeatherMat: new THREE.MeshStandardMaterial({ color: 0x26262a, roughness: 0.76, metalness: 0.05 }),
    headlightMat: new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xfff7ed,
      emissiveIntensity: 1.4,
      roughness: 0.12,
    }),
    leftBlinkerMat: new THREE.MeshStandardMaterial({
      color: 0x78350f,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.05,
      roughness: 0.25,
    }),
    rightBlinkerMat: new THREE.MeshStandardMaterial({
      color: 0x78350f,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.05,
      roughness: 0.25,
    }),
    plateMat: new THREE.MeshStandardMaterial({ map: sharedPlateTex, roughness: 0.35, metalness: 0.1 }),
    aoShadowMat: new THREE.MeshBasicMaterial({
      map: getSoftRadialShadowTexture() ?? undefined,
      color: getSoftRadialShadowTexture() ? 0xffffff : 0x03060c,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
    }),
  };
  return sharedTrafficPool;
}

function getSharedTrafficPaint(colorHex: string): THREE.MeshPhysicalMaterial {
  const pool = getSharedTrafficPool();
  const key = colorHex.toLowerCase();
  let mat = pool.paintCache.get(key);
  if (!mat) {
    mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(colorHex),
      metalness: 0.56,
      roughness: 0.19,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.4,
    });
    pool.paintCache.set(key, mat);
  }
  return mat;
}

function normalizeGeoForMerge(geo: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry | null {
  const cloned = geo.index ? geo.toNonIndexed() : geo.clone();
  const pos = cloned.getAttribute('position');
  if (!pos) {
    cloned.dispose();
    return null;
  }
  if (!cloned.getAttribute('normal')) {
    cloned.computeVertexNormals();
  }
  if (!cloned.getAttribute('uv')) {
    cloned.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  }
  for (const attrName of Object.keys(cloned.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      cloned.deleteAttribute(attrName);
    }
  }
  cloned.applyMatrix4(matrix);
  return cloned;
}

function mergeGroupMeshesByMaterial(
  group: THREE.Group,
  primaryShadowMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  ownedGeometries: THREE.BufferGeometry[]
): THREE.Mesh[] {
  group.updateMatrixWorld(true);
  const buckets = new Map<THREE.Material, THREE.Mesh[]>();
  const allMeshes: THREE.Mesh[] = [];

  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    allMeshes.push(mesh);
    let list = buckets.get(mesh.material);
    if (!list) {
      list = [];
      buckets.set(mesh.material, list);
    }
    list.push(mesh);
  });

  const mergedOut: THREE.Mesh[] = [];
  const shadowMeshes: THREE.Mesh[] = [];

  for (const [mat, meshes] of buckets.entries()) {
    const geos: THREE.BufferGeometry[] = [];
    for (const m of meshes) {
      const ng = normalizeGeoForMerge(m.geometry, m.matrixWorld);
      if (ng) geos.push(ng);
    }
    if (geos.length === 0) continue;
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (geos.length > 1) {
      for (const g of geos) g.dispose();
    }
    if (!merged) continue;
    merged.computeBoundingSphere();
    trackGeo(merged);
    const outMesh = new THREE.Mesh(merged, mat);
    const isShadowCaster = mat === primaryShadowMat;
    outMesh.castShadow = isShadowCaster;
    outMesh.receiveShadow = isShadowCaster;
    if (isShadowCaster) shadowMeshes.push(outMesh);
    mergedOut.push(outMesh);
  }

  // Clear old unmerged sub-hierarchy and dispose unreferenced temporary geometries
  group.clear();
  for (const m of mergedOut) group.add(m);

  const keptSet = new Set<THREE.BufferGeometry>(mergedOut.map((m) => m.geometry));
  const kept: THREE.BufferGeometry[] = [];
  for (const g of ownedGeometries) {
    if (keptSet.has(g)) kept.push(g);
    else g.dispose();
  }
  ownedGeometries.length = 0;
  for (const g of kept) ownedGeometries.push(g);

  return shadowMeshes;
}

export function buildSculptedVehicleRig(
  colorHex: string,
  bodyStyle: SculptedVehicleStyle,
  plateText = 'กท 9999',
  compactTraffic = false
): SculptedVehicleRig {
  const spec = getProfileSpec(bodyStyle);
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const pool = compactTraffic ? getSharedTrafficPool() : null;

  // Automotive metallic clearcoat paint (GTA/Forza PBR look!)
  const paintMat = pool
    ? getSharedTrafficPaint(spec.isTaxi ? '#eab308' : colorHex)
    : trackMat(
        new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(spec.isTaxi ? '#eab308' : colorHex),
          metalness: 0.45,
          roughness: 0.24,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
        })
      );
  const secondaryPaintMat = pool
    ? spec.isTaxi
      ? pool.secondaryTaxiMat
      : pool.secondaryDarkMat
    : trackMat(
        new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(spec.isTaxi ? '#16a34a' : '#1e293b'),
          metalness: 0.35,
          roughness: 0.3,
          clearcoat: 0.8,
        })
      );
  const glassMat = pool
    ? pool.glassMat
    : trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x0b1422,
          metalness: 0.34,
          roughness: 0.07,
          transparent: true,
          opacity: 0.86,
          clearcoat: 1.0,
        })
      );
  const trimDarkMat = pool
    ? pool.trimDarkMat
    : trackMat(new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.78, metalness: 0.22 }));
  const chromeMat = pool
    ? pool.chromeMat
    : trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.94 }));
  const tireMat = pool
    ? pool.tireMat
    : trackMat(new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.88, metalness: 0.05 }));
  const rimMat = pool
    ? pool.rimMat
    : trackMat(new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.22, metalness: 0.88 }));
  const caliperMat = pool
    ? pool.caliperMat
    : trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.55 }));
  const interiorLeatherMat = pool
    ? pool.interiorLeatherMat
    : trackMat(new THREE.MeshStandardMaterial({ color: 0x26262a, roughness: 0.76, metalness: 0.05 }));
  const headlightMat = pool
    ? pool.headlightMat
    : trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf8fafc,
          emissive: 0xfff7ed,
          emissiveIntensity: 1.4,
          roughness: 0.12,
        })
      );
  // Taillight stays per-car so individual AI traffic vehicles light brake lamps independently
  const taillightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xef4444,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    })
  );
  const leftBlinkerMat = pool
    ? pool.leftBlinkerMat
    : trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x78350f,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.05,
          roughness: 0.25,
        })
      );
  const rightBlinkerMat = pool
    ? pool.rightBlinkerMat
    : trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x78350f,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.05,
          roughness: 0.25,
        })
      );

  // Soft feathered ambient-occlusion under-chassis shadow grounding EVERY traffic & hero vehicle onto asphalt!
  const aoShadowMat = pool
    ? pool.aoShadowMat
    : trackMat(
        new THREE.MeshBasicMaterial({
          map: getSoftRadialShadowTexture() ?? undefined,
          color: getSoftRadialShadowTexture() ? 0xffffff : 0x040810,
          transparent: true,
          opacity: 0.68,
          depthWrite: false,
        })
      );
  const aoW = bodyStyle === 'bike' ? 1.18 : bodyStyle === 'tuktuk' ? 1.85 : spec.halfW * 2.65;
  const aoL =
    bodyStyle === 'bike'
      ? 2.35
      : bodyStyle === 'tuktuk'
      ? 2.85
      : spec.isBus
      ? spec.wheelBaseHalf * 2.9 + 2.4
      : spec.wheelBaseHalf * 3.55;
  const aoShadowMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(aoW, aoL)), aoShadowMat);
  aoShadowMesh.rotation.x = -Math.PI / 2;
  aoShadowMesh.position.set(0, 0.032, 0);
  root.add(aoShadowMesh);

  // Dedicated 2-Wheel Motorcycle & 3-Wheel Bangkok Tuk-Tuk Traffic Rigs!
  if (bodyStyle === 'bike') {
    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.34, 1.35)), trimDarkMat);
    frame.position.set(0, 0.52, 0);
    const tank = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.2, 0.58, 10)), paintMat);
    tank.rotation.x = Math.PI / 2;
    tank.position.set(0, 0.82, 0.2);
    const cowl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.32, 0.56)), paintMat);
    cowl.position.set(0, 0.74, 0.55);
    cowl.rotation.x = 0.28;
    const screen = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.24, 0.26)), glassMat);
    screen.position.set(0, 0.94, 0.62);
    screen.rotation.x = -0.5;
    const fork = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.03, 0.64, 8)), chromeMat);
    fork.position.set(0, 0.62, 0.62);
    fork.rotation.x = -0.34;
    const hl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.1, 0.08)), headlightMat);
    hl.position.set(0, 0.72, 0.86);
    const tl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 0.09, 0.08)), taillightMat);
    tl.position.set(0, 0.84, -0.84);
    const riderBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.44, 0.2)), interiorLeatherMat);
    riderBody.position.set(0, 1.06, -0.14);
    riderBody.rotation.x = 0.45;
    const riderHelm = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.15, 10, 8)), paintMat);
    riderHelm.position.set(0, 1.36, 0.06);
    const steerBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.58, 0.04, 0.05)), trimDarkMat);
    steerBar.position.set(0, 0.92, 0.48);
    chassisGroup.add(frame, tank, cowl, screen, fork, hl, tl, riderBody, riderHelm, steerBar);

    const shadowMeshes = compactTraffic
      ? mergeGroupMeshesByMaterial(chassisGroup, paintMat, trackGeo, geometries)
      : [tank, cowl];

    const tireGeo = trackGeo(new THREE.TorusGeometry(0.28, 0.065, 8, 18));
    tireGeo.rotateY(Math.PI / 2);
    const rimGeo = trackGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.12, 12));
    rimGeo.rotateZ(Math.PI / 2);
    const wheels: SculptedVehicleRig['wheels'] = [];
    for (const wz of [0.74, -0.74]) {
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.34, wz);
      const spinGroup = new THREE.Group();
      spinGroup.add(new THREE.Mesh(tireGeo, tireMat), new THREE.Mesh(rimGeo, rimMat));
      pivot.add(spinGroup);
      root.add(pivot);
      wheels.push({ pivot, spinGroup, isFront: wz > 0, baseY: 0.34 });
    }
    const driverDoorPivot = new THREE.Group();
    return {
      root,
      chassisGroup,
      driverDoorPivot,
      steeringWheel: steerBar,
      wheels,
      paintMat,
      headlightMat,
      taillightMat,
      leftBlinkerMat,
      rightBlinkerMat,
      shadowMeshes,
      setDoorOpen: () => {},
      dispose: () => {
        geometries.forEach((g) => g.dispose());
        materials.forEach((m) => m.dispose());
        textures.forEach((t) => t.dispose());
      },
    };
  }

  if (bodyStyle === 'tuktuk') {
    const tuktukBlueMat = pool
      ? getSharedTrafficPaint('#0284c7')
      : trackMat(new THREE.MeshPhysicalMaterial({ color: 0x0284c7, metalness: 0.4, roughness: 0.28, clearcoat: 0.9 }));
    const yellowTrimMat = pool
      ? getSharedTrafficPaint('#facc15')
      : trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }));
    const canopyMat = pool
      ? pool.secondaryDarkMat
      : trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 }));

    const nose = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.62, 0.85)), tuktukBlueMat);
    nose.position.set(0, 0.62, 0.78);
    const shield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.88, 0.48, 0.08)), glassMat);
    shield.position.set(0, 1.15, 0.92);
    shield.rotation.x = -0.22;
    const cabinBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.34, 0.74, 1.38)), tuktukBlueMat);
    cabinBack.position.set(0, 0.72, -0.32);
    const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.38, 0.14, 1.42)), yellowTrimMat);
    stripe.position.set(0, 0.78, -0.32);
    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.36, 0.12, 1.75)), canopyMat);
    roof.position.set(0, 1.66, -0.18);
    const barGeo = trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.78, 8));
    for (const sx of [-0.62, 0.62]) {
      const p = new THREE.Mesh(barGeo, chromeMat);
      p.position.set(sx, 1.28, -0.94);
      const pf = new THREE.Mesh(barGeo, chromeMat);
      pf.position.set(sx * 0.72, 1.28, 0.56);
      chassisGroup.add(p, pf);
    }
    const hl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12)), headlightMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 0.72, 1.22);
    const tlL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.1, 0.08)), taillightMat);
    tlL.position.set(-0.48, 0.68, -1.03);
    const tlR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.1, 0.08)), taillightMat);
    tlR.position.set(0.48, 0.68, -1.03);
    const steerBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 0.04, 0.06)), trimDarkMat);
    steerBar.position.set(0, 0.98, 0.58);
    chassisGroup.add(nose, shield, cabinBack, stripe, roof, hl, tlL, tlR, steerBar);

    const shadowMeshes = compactTraffic
      ? mergeGroupMeshesByMaterial(chassisGroup, tuktukBlueMat, trackGeo, geometries)
      : [cabinBack, nose];

    const tireGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 16));
    tireGeo.rotateZ(Math.PI / 2);
    const rimGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.19, 12));
    rimGeo.rotateZ(Math.PI / 2);
    const wheels: SculptedVehicleRig['wheels'] = [];
    for (const wd of [
      { x: 0, z: 0.95, isFront: true },
      { x: -0.62, z: -0.68, isFront: false },
      { x: 0.62, z: -0.68, isFront: false },
    ]) {
      const pivot = new THREE.Group();
      pivot.position.set(wd.x, 0.28, wd.z);
      const spinGroup = new THREE.Group();
      spinGroup.add(new THREE.Mesh(tireGeo, tireMat), new THREE.Mesh(rimGeo, rimMat));
      pivot.add(spinGroup);
      root.add(pivot);
      wheels.push({ pivot, spinGroup, isFront: wd.isFront, baseY: 0.28 });
    }
    const driverDoorPivot = new THREE.Group();
    return {
      root,
      chassisGroup,
      driverDoorPivot,
      steeringWheel: steerBar,
      wheels,
      paintMat,
      headlightMat,
      taillightMat,
      leftBlinkerMat,
      rightBlinkerMat,
      shadowMeshes,
      setDoorOpen: () => {},
      dispose: () => {
        geometries.forEach((g) => g.dispose());
        materials.forEach((m) => m.dispose());
        textures.forEach((t) => t.dispose());
      },
    };
  }

  // 1. Sculpted Beveled Lower Body Extrusion (extruded along X then centered cleanly!)
  const bodyShape = new THREE.Shape();
  spec.bodyPoints.forEach(([z, y], idx) => {
    if (idx === 0) bodyShape.moveTo(z, y);
    else bodyShape.lineTo(z, y);
  });
  bodyShape.closePath();

  const bodyExtrudeW = spec.halfW * 2 - 0.14;
  const bodyGeo = trackGeo(
    new THREE.ExtrudeGeometry(bodyShape, {
      depth: bodyExtrudeW,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 3,
    })
  );
  // ExtrudeGeometry extrudes in +Z from XY plane; rotateY(-PI/2) maps shape X->+Z(forward), shape Y->+Y(up), extrude Z->-X!
  bodyGeo.translate(0, 0, -bodyExtrudeW * 0.5);
  bodyGeo.rotateY(-Math.PI / 2);
  bodyGeo.computeVertexNormals();

  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.position.y = spec.clearanceY;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  chassisGroup.add(bodyMesh);

  // Lower rocker skirt / Taxi green bottom half
  if (spec.isTaxi) {
    const skirtGeo = trackGeo(new THREE.BoxGeometry(spec.halfW * 2 + 0.03, 0.36, 4.35));
    const skirt = new THREE.Mesh(skirtGeo, secondaryPaintMat);
    skirt.position.set(0, spec.clearanceY + 0.32, 0);
    chassisGroup.add(skirt);
  }

  // 2. Sculpted Cabin Greenhouse + Tinted Windows
  const cabShape = new THREE.Shape();
  spec.cabinPoints.forEach(([z, y], idx) => {
    if (idx === 0) cabShape.moveTo(z, y);
    else cabShape.lineTo(z, y);
  });
  cabShape.closePath();

  const cabW = spec.isBus ? spec.halfW * 2.01 : spec.halfW * 1.66;
  const cabGeo = trackGeo(
    new THREE.ExtrudeGeometry(cabShape, {
      depth: cabW,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.04,
      bevelSegments: 2,
    })
  );
  cabGeo.translate(0, 0, -cabW * 0.5);
  cabGeo.rotateY(-Math.PI / 2);
  cabGeo.computeVertexNormals();
  const cabMesh = new THREE.Mesh(cabGeo, glassMat);
  cabMesh.position.y = spec.clearanceY;
  chassisGroup.add(cabMesh);

  // Solid Painted Roof Cap on top of greenhouse (for realistic A/B/C pillars & painted roof!)
  if (!spec.isBus) {
    const roofZMin = spec.cabinPoints[1][0];
    const roofZMax = spec.cabinPoints[2][0];
    const roofY = spec.cabinPoints[1][1] + spec.clearanceY;
    const roofCapGeo = trackGeo(
      new THREE.BoxGeometry(cabW + 0.06, 0.09, Math.abs(roofZMax - roofZMin) + 0.08)
    );
    const roofCap = new THREE.Mesh(roofCapGeo, paintMat);
    roofCap.position.set(0, roofY + 0.01, (roofZMin + roofZMax) * 0.5);
    roofCap.castShadow = true;
    chassisGroup.add(roofCap);

    // Sculpted rear bumper diffuser + full-width sleek LED tail bar + subtle ducktail lip
    const rearZ = spec.bodyPoints[0][0];
    const diffuser = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(spec.halfW * 1.88, 0.22, 0.16)),
      interiorLeatherMat
    );
    diffuser.position.set(0, spec.clearanceY + 0.18, rearZ - 0.02);
    chassisGroup.add(diffuser);

    const lightBar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(spec.halfW * 1.72, 0.055, 0.06)),
      taillightMat
    );
    lightBar.position.set(0, spec.clearanceY + 0.62, rearZ - 0.03);
    chassisGroup.add(lightBar);

    const ducktail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(spec.halfW * 1.74, 0.06, 0.22)),
      interiorLeatherMat
    );
    ducktail.position.set(0, spec.clearanceY + 0.82, rearZ + 0.14);
    ducktail.rotation.x = 0.22;
    chassisGroup.add(ducktail);

    // Taxi rooftop illuminated sign
    if (spec.isTaxi) {
      const signGeo = trackGeo(new THREE.BoxGeometry(0.58, 0.18, 0.22));
      const sign = new THREE.Mesh(signGeo, headlightMat);
      sign.position.set(0, roofY + 0.14, 0.05);
      chassisGroup.add(sign);
    }
  }

  // 3. Sculpted Interior Cabin (Dashboard, 2 Bucket Seats, Rotating Steering Wheel visible through glass!)
  const dashGeo = trackGeo(new THREE.BoxGeometry(cabW - 0.14, 0.28, 0.42));
  const dash = new THREE.Mesh(dashGeo, trimDarkMat);
  dash.position.set(0, spec.clearanceY + 0.86, 0.55);
  chassisGroup.add(dash);

  const seatBaseGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.14, 0.48));
  const seatBackGeo = trackGeo(new THREE.BoxGeometry(0.44, 0.52, 0.12));
  for (const sx of [-0.36, 0.36]) {
    const sb = new THREE.Mesh(seatBaseGeo, interiorLeatherMat);
    sb.position.set(sx, spec.clearanceY + 0.58, -0.05);
    const bk = new THREE.Mesh(seatBackGeo, interiorLeatherMat);
    bk.position.set(sx, spec.clearanceY + 0.88, -0.26);
    bk.rotation.x = -0.18;
    chassisGroup.add(sb, bk);
  }

  // Right-hand drive Thai steering wheel (rotates smoothly with player steer!)
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0.36, spec.clearanceY + 0.92, 0.36);
  steeringWheel.rotation.x = -0.45;
  const swRingGeo = trackGeo(new THREE.TorusGeometry(0.16, 0.024, 8, 18));
  const swRing = new THREE.Mesh(swRingGeo, trimDarkMat);
  const swSpokeGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.03, 0.02));
  const swSpoke = new THREE.Mesh(swSpokeGeo, chromeMat);
  steeringWheel.add(swRing, swSpoke);
  chassisGroup.add(steeringWheel);

  // 4. REAL Animated Right-Side Driver Door Pivot (Thai RHD: driver enters on +X right side; opens smoothly 68 deg!)
  const driverDoorPivot = new THREE.Group();
  driverDoorPivot.position.set(spec.halfW + 0.01, spec.clearanceY + 0.52, 0.65);
  const doorPanelGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.56, 1.08));
  doorPanelGeo.translate(0, 0, -0.54);
  const doorPanel = new THREE.Mesh(doorPanelGeo, paintMat);
  const doorHandleGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.05, 0.16));
  const doorHandle = new THREE.Mesh(doorHandleGeo, chromeMat);
  doorHandle.position.set(0.05, 0.16, -0.82);
  // Wing mirror mounted on door!
  const mirrorGeo = trackGeo(new THREE.BoxGeometry(0.2, 0.11, 0.14));
  const mirrorR = new THREE.Mesh(mirrorGeo, paintMat);
  mirrorR.position.set(0.12, 0.3, -0.12);
  driverDoorPivot.add(doorPanel, doorHandle, mirrorR);
  chassisGroup.add(driverDoorPivot);

  // Left static side mirror
  const mirrorL = new THREE.Mesh(mirrorGeo, paintMat);
  mirrorL.position.set(-spec.halfW - 0.12, spec.clearanceY + 0.82, 0.53);
  chassisGroup.add(mirrorL);

  // 5. Front Grille, Recessed LED Headlights, Tail Light Bar, Blinkers, Exhausts & Thai Plates
  const frontZ = spec.bodyPoints[4][0] + 0.04;
  const rearZ = spec.bodyPoints[0][0] - 0.04;

  const grilleGeo = trackGeo(new THREE.BoxGeometry(spec.halfW * 1.15, 0.24, 0.1));
  const grille = new THREE.Mesh(grilleGeo, trimDarkMat);
  grille.position.set(0, spec.clearanceY + 0.34, frontZ);
  chassisGroup.add(grille);

  const hlGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.14, 0.12));
  const tlGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.14, 0.12));
  const blinkGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.12, 0.12));
  const exhaustGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 10));
  exhaustGeo.rotateX(Math.PI / 2);

  for (const side of [-1, 1] as const) {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(side * (spec.halfW - 0.28), spec.clearanceY + 0.48, frontZ);
    const tl = new THREE.Mesh(tlGeo, taillightMat);
    tl.position.set(side * (spec.halfW - 0.3), spec.clearanceY + 0.56, rearZ);
    const fBlink = new THREE.Mesh(blinkGeo, side < 0 ? leftBlinkerMat : rightBlinkerMat);
    fBlink.position.set(side * (spec.halfW - 0.08), spec.clearanceY + 0.48, frontZ);
    const rBlink = new THREE.Mesh(blinkGeo, side < 0 ? leftBlinkerMat : rightBlinkerMat);
    rBlink.position.set(side * (spec.halfW - 0.08), spec.clearanceY + 0.56, rearZ);
    const ex = new THREE.Mesh(exhaustGeo, chromeMat);
    ex.position.set(side * (spec.halfW - 0.36), spec.clearanceY + 0.16, rearZ - 0.04);
    chassisGroup.add(hl, tl, fBlink, rBlink, ex);
  }

  // Rear Spoiler on Sports/Supercar
  if (spec.hasSpoiler) {
    const wingGeo = trackGeo(new THREE.BoxGeometry(spec.halfW * 1.85, 0.06, 0.28));
    const wing = new THREE.Mesh(wingGeo, trimDarkMat);
    wing.position.set(0, spec.clearanceY + 1.02, rearZ + 0.22);
    const strutGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.22, 0.16));
    for (const sx of [-0.55, 0.55]) {
      const st = new THREE.Mesh(strutGeo, trimDarkMat);
      st.position.set(sx, spec.clearanceY + 0.9, rearZ + 0.22);
      chassisGroup.add(st);
    }
    chassisGroup.add(wing);
  }

  // Pickup truck bed dark liner
  if (spec.isTruckBed) {
    const bedGeo = trackGeo(new THREE.BoxGeometry(spec.halfW * 1.72, 0.08, 1.85));
    const bed = new THREE.Mesh(bedGeo, trimDarkMat);
    bed.position.set(0, spec.clearanceY + 0.89, -1.48);
    chassisGroup.add(bed);
  }

  // Thai License Plates (Front & Rear)
  let plateMat: THREE.MeshStandardMaterial;
  if (pool) {
    plateMat = pool.plateMat;
  } else {
    const plateTex = createLicensePlateTexture(plateText);
    if (plateTex) textures.push(plateTex);
    plateMat = trackMat(new THREE.MeshStandardMaterial({ map: plateTex ?? undefined, roughness: 0.35, metalness: 0.1 }));
  }
  const plateGeo = trackGeo(new THREE.PlaneGeometry(0.46, 0.2));
  const rearPlate = new THREE.Mesh(plateGeo, plateMat);
  rearPlate.position.set(0, spec.clearanceY + 0.32, rearZ - 0.05);
  rearPlate.rotation.y = Math.PI;
  const frontPlate = new THREE.Mesh(plateGeo, plateMat);
  frontPlate.position.set(0, spec.clearanceY + 0.24, frontZ + 0.06);
  chassisGroup.add(rearPlate, frontPlate);

  // Merge static AI traffic chassis meshes grouped by material (~28 draw calls -> ~6 draw calls, 100% identical visuals!)
  let shadowMeshes: THREE.Mesh[] = [bodyMesh];
  if (compactTraffic) {
    shadowMeshes = mergeGroupMeshesByMaterial(chassisGroup, paintMat, trackGeo, geometries);
  }

  // 6. Four Sculpted Multi-Spoke Alloy Wheels + Red Brake Calipers + Rubber Tires
  const tireGeo = trackGeo(new THREE.CylinderGeometry(spec.wheelRadius, spec.wheelRadius, spec.wheelWidth, 20));
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = trackGeo(
    new THREE.CylinderGeometry(spec.wheelRadius * 0.66, spec.wheelRadius * 0.66, spec.wheelWidth + 0.02, 16)
  );
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = trackGeo(new THREE.BoxGeometry(spec.wheelWidth + 0.03, spec.wheelRadius * 1.24, 0.06));
  const calGeo = trackGeo(new THREE.BoxGeometry(0.08, spec.wheelRadius * 0.45, spec.wheelRadius * 0.35));

  // For compact AI traffic, bake the tire + 5 star spokes into ONE geometry per wheel (cuts 32 wheel draws -> 8 draws!)
  let compactTireSpokeGeo: THREE.BufferGeometry | null = null;
  if (compactTraffic) {
    const parts: THREE.BufferGeometry[] = [];
    const identity = new THREE.Matrix4();
    const tNorm = normalizeGeoForMerge(tireGeo, identity);
    if (tNorm) parts.push(tNorm);
    const rotMat = new THREE.Matrix4();
    for (let s = 0; s < 5; s++) {
      rotMat.makeRotationX((s / 5) * Math.PI);
      const sNorm = normalizeGeoForMerge(spokeGeo, rotMat);
      if (sNorm) parts.push(sNorm);
    }
    const mergedWheel = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    if (mergedWheel) {
      mergedWheel.computeBoundingSphere();
      compactTireSpokeGeo = trackGeo(mergedWheel);
    }
  }

  const wheelDefs: Array<{ x: number; z: number; isFront: boolean }> = [
    { x: -spec.trackHalf, z: spec.wheelBaseHalf, isFront: true },
    { x: spec.trackHalf, z: spec.wheelBaseHalf, isFront: true },
    { x: -spec.trackHalf, z: -spec.wheelBaseHalf, isFront: false },
    { x: spec.trackHalf, z: -spec.wheelBaseHalf, isFront: false },
  ];

  const wheels: SculptedVehicleRig['wheels'] = [];
  for (const wd of wheelDefs) {
    const pivot = new THREE.Group();
    pivot.position.set(wd.x, spec.wheelRadius, wd.z);

    if (!compactTraffic) {
      // Non-spinning red brake caliper inside the rim (hero player car close-up detail)
      const caliper = new THREE.Mesh(calGeo, caliperMat);
      caliper.position.set(wd.x > 0 ? -0.06 : 0.06, 0.04, -spec.wheelRadius * 0.24);
      pivot.add(caliper);
    }

    const spinGroup = new THREE.Group();
    if (compactTraffic && compactTireSpokeGeo) {
      const tireWithSpokes = new THREE.Mesh(compactTireSpokeGeo, tireMat);
      const rim = new THREE.Mesh(rimGeo, rimMat);
      spinGroup.add(tireWithSpokes, rim);
    } else {
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.castShadow = true;
      const rim = new THREE.Mesh(rimGeo, rimMat);
      spinGroup.add(tire, rim);

      // 5-Spoke Star Alloy Pattern
      for (let s = 0; s < 5; s++) {
        const sp = new THREE.Mesh(spokeGeo, trimDarkMat);
        sp.rotation.x = (s / 5) * Math.PI;
        spinGroup.add(sp);
      }
    }

    pivot.add(spinGroup);
    root.add(pivot);
    wheels.push({ pivot, spinGroup, isFront: wd.isFront, baseY: spec.wheelRadius });
  }

  return {
    root,
    chassisGroup,
    driverDoorPivot,
    steeringWheel,
    wheels,
    paintMat,
    headlightMat,
    taillightMat,
    leftBlinkerMat,
    rightBlinkerMat,
    shadowMeshes,
    setDoorOpen: (openRatio: number) => {
      if (compactTraffic) return;
      const clamped = Math.max(0, Math.min(1, openRatio));
      // Right-hand side door swings outward cleanly (+Y axis rotation opens +X door outward!)
      driverDoorPivot.rotation.y = clamped * 1.18;
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
