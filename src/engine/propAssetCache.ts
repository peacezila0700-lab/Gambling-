import * as THREE from 'three';
import { assetLibrary, normalizeGltfRoot } from './assetLibrary';
import { harmonizeStylizedObject } from './stylizedMaterialPass';

/**
 * Shared Furniture & Interior Prop GLB Registry + Optimized Cloning Helper (Phase B4).
 *
 * Preserves full PBR materials (including sheen, clearcoat, transmission, WebP textures)
 * while reusing cached GPU geometries and materials across repeated prop instances.
 */

export type PropGlbKey = 'sheen_chair' | 'boombox' | 'barn_lamp';

export interface PropAssetMetadata {
  key: PropGlbKey;
  modelPath: string;
  auditedBytes: number;
  auditedTriangles: number;
  auditedMeshes: number;
  auditedMaterials: number;
  auditedTextures: number;
  dracoCompressed: boolean;
  defaultTargetSize: number;
  sizeAxis: 'height' | 'length' | 'max';
  castShadowByDefault: boolean;
  usedIn: readonly string[];
}

export const PROP_ASSET_REGISTRY: Readonly<Record<PropGlbKey, PropAssetMetadata>> = {
  sheen_chair: {
    key: 'sheen_chair',
    modelPath: 'assets/models/sheen_chair.glb',
    auditedBytes: 4_396_728,
    auditedTriangles: 39_936,
    auditedMeshes: 4,
    auditedMaterials: 6,
    auditedTextures: 7,
    dracoCompressed: false,
    defaultTargetSize: 0.92,
    sizeAxis: 'height',
    castShadowByDefault: true,
    usedIn: ['interiorScene.ts', 'realisticHouseBuilder.ts', 'venueInteriorScene.ts'],
  },
  boombox: {
    key: 'boombox',
    modelPath: 'assets/models/boombox.glb',
    auditedBytes: 2_269_084,
    auditedTriangles: 6_036,
    auditedMeshes: 1,
    auditedMaterials: 1,
    auditedTextures: 4,
    dracoCompressed: false,
    defaultTargetSize: 0.5,
    sizeAxis: 'max',
    castShadowByDefault: true,
    usedIn: ['interiorScene.ts', 'realisticHouseBuilder.ts'],
  },
  barn_lamp: {
    key: 'barn_lamp',
    modelPath: 'assets/models/barn_lamp.glb',
    auditedBytes: 5_146_716,
    auditedTriangles: 10_203,
    auditedMeshes: 3,
    auditedMaterials: 3,
    auditedTextures: 4,
    dracoCompressed: false,
    defaultTargetSize: 0.44,
    sizeAxis: 'height',
    castShadowByDefault: false, // High PBR shader cost (transmission/volume); disable shadow pass for fast interiors
    usedIn: ['interiorScene.ts', 'realisticHouseBuilder.ts'],
  },
};

export function getPropAssetMetadata(key: PropGlbKey): PropAssetMetadata {
  return PROP_ASSET_REGISTRY[key];
}

export function getAllPropAssets(): readonly PropAssetMetadata[] {
  return [
    PROP_ASSET_REGISTRY.sheen_chair,
    PROP_ASSET_REGISTRY.boombox,
    PROP_ASSET_REGISTRY.barn_lamp,
  ];
}

/**
 * Configures shadows and ensures non-cloning PBR material reuse across placed prop instances.
 */
export function configureSharedPropMeshes(root: THREE.Object3D, castShadow: boolean): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
  });
}

/**
 * Places multiple normalized clones of a single GLB prop while sharing its GPU geometries
 * and PBR materials (zero redundant shader recompilation or texture duplication).
 */
export async function loadSharedPropInstances(
  key: PropGlbKey,
  placements: ReadonlyArray<{
    x: number;
    y: number;
    z: number;
    rotY?: number;
    targetSize?: number;
    castShadow?: boolean;
  }>
): Promise<THREE.Group[]> {
  if (placements.length === 0) return [];
  const meta = PROP_ASSET_REGISTRY[key];
  const loaded = await assetLibrary.cloneModel(key, false);
  if (!loaded) return [];

  const results: THREE.Group[] = [];
  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    const sourceRoot = i === 0 ? loaded.root : loaded.root.clone(true);
    const wrapped = normalizeGltfRoot(
      sourceRoot,
      p.targetSize ?? meta.defaultTargetSize,
      meta.sizeAxis
    );
    wrapped.position.set(p.x, p.y, p.z);
    if (p.rotY) wrapped.rotation.y = p.rotY;
    configureSharedPropMeshes(wrapped, p.castShadow ?? meta.castShadowByDefault);
    results.push(wrapped);
  }
  return results;
}

export type InteriorGlbKey =
  | 'prop_sofa'
  | 'prop_coffee_table'
  | 'prop_dining_table'
  | 'prop_bar_stool'
  | 'prop_potted_plant'
  | 'int_bed_luxury'
  | 'int_kitchen_island'
  | 'int_tv_console'
  | 'int_gaming_desk'
  | 'int_wardrobe'
  | 'int_slot_machine'
  | 'int_roulette_table'
  | 'int_baccarat_table'
  | 'int_chandelier'
  | 'int_car_lift'
  | 'int_tool_cabinet'
  | 'int_reception_bar'
  | 'int_gym_treadmill'
  | 'int_shelf_cooler';

export interface InteriorGlbDefault {
  key: InteriorGlbKey;
  defaultTargetSize: number;
  sizeAxis: 'height' | 'length' | 'max';
  castShadowByDefault: boolean;
}

export const INTERIOR_GLB_DEFAULTS: Readonly<Record<InteriorGlbKey, InteriorGlbDefault>> = {
  prop_sofa: {
    key: 'prop_sofa',
    defaultTargetSize: 2.25,
    sizeAxis: 'length',
    castShadowByDefault: true,
  },
  prop_coffee_table: {
    key: 'prop_coffee_table',
    defaultTargetSize: 1.05,
    sizeAxis: 'max',
    castShadowByDefault: true,
  },
  prop_dining_table: {
    key: 'prop_dining_table',
    defaultTargetSize: 1.75,
    sizeAxis: 'length',
    castShadowByDefault: true,
  },
  prop_bar_stool: {
    key: 'prop_bar_stool',
    defaultTargetSize: 0.78,
    sizeAxis: 'height',
    castShadowByDefault: true,
  },
  prop_potted_plant: {
    key: 'prop_potted_plant',
    defaultTargetSize: 0.92,
    sizeAxis: 'height',
    castShadowByDefault: true,
  },
  int_bed_luxury: {
    key: 'int_bed_luxury',
    defaultTargetSize: 2.65,
    sizeAxis: 'length',
    castShadowByDefault: true,
  },
  int_kitchen_island: {
    key: 'int_kitchen_island',
    defaultTargetSize: 2.75,
    sizeAxis: 'length',
    castShadowByDefault: true,
  },
  int_tv_console: {
    key: 'int_tv_console',
    defaultTargetSize: 2.6,
    sizeAxis: 'length',
    castShadowByDefault: true,
  },
  int_gaming_desk: {
    key: 'int_gaming_desk',
    defaultTargetSize: 2.0,
    sizeAxis: 'length',
    castShadowByDefault: true,
  },
  int_wardrobe: {
    key: 'int_wardrobe',
    defaultTargetSize: 2.35,
    sizeAxis: 'height',
    castShadowByDefault: true,
  },
  int_slot_machine: {
    key: 'int_slot_machine',
    defaultTargetSize: 2.15,
    sizeAxis: 'height',
    castShadowByDefault: true,
  },
  int_roulette_table: {
    key: 'int_roulette_table',
    defaultTargetSize: 2.8,
    sizeAxis: 'length',
    castShadowByDefault: true,
  },
  int_baccarat_table: {
    key: 'int_baccarat_table',
    defaultTargetSize: 2.75,
    sizeAxis: 'length',
    castShadowByDefault: true,
  },
  int_chandelier: {
    key: 'int_chandelier',
    defaultTargetSize: 3.1,
    sizeAxis: 'length',
    castShadowByDefault: false,
  },
  int_car_lift: {
    key: 'int_car_lift',
    defaultTargetSize: 3.65,
    sizeAxis: 'height',
    castShadowByDefault: true,
  },
  int_tool_cabinet: {
    key: 'int_tool_cabinet',
    defaultTargetSize: 1.2,
    sizeAxis: 'height',
    castShadowByDefault: true,
  },
  int_reception_bar: {
    key: 'int_reception_bar',
    defaultTargetSize: 3.5,
    sizeAxis: 'length',
    castShadowByDefault: true,
  },
  int_gym_treadmill: {
    key: 'int_gym_treadmill',
    defaultTargetSize: 1.9,
    sizeAxis: 'length',
    castShadowByDefault: true,
  },
  int_shelf_cooler: {
    key: 'int_shelf_cooler',
    defaultTargetSize: 2.25,
    sizeAxis: 'height',
    castShadowByDefault: true,
  },
};

export async function loadInteriorGlbInstances(
  key: InteriorGlbKey,
  placements: ReadonlyArray<{
    x: number;
    y: number;
    z: number;
    rotY?: number;
    targetSize?: number;
    castShadow?: boolean;
  }>
): Promise<THREE.Group[]> {
  if (placements.length === 0) return [];
  const meta = INTERIOR_GLB_DEFAULTS[key];
  const loaded = await assetLibrary.cloneModel(key, false);
  if (!loaded) return [];

  const results: THREE.Group[] = [];
  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    const sourceRoot = i === 0 ? loaded.root : loaded.root.clone(true);
    const wrapped = normalizeGltfRoot(
      sourceRoot,
      p.targetSize ?? meta.defaultTargetSize,
      meta.sizeAxis
    );
    wrapped.position.set(p.x, p.y, p.z);
    if (p.rotY) wrapped.rotation.y = p.rotY;
    configureSharedPropMeshes(wrapped, p.castShadow ?? meta.castShadowByDefault);
    harmonizeStylizedObject(wrapped, {
      role: 'interior',
      castShadow: p.castShadow ?? meta.castShadowByDefault,
    });
    results.push(wrapped);
  }
  return results;
}
