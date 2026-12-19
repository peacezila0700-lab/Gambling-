import * as THREE from 'three';
import { assetLibrary, normalizeGltfRoot } from './assetLibrary';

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
