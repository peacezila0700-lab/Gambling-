import * as THREE from 'three';
import { HANDCRAFTED_SPLINE_ROADS, shouldSuppressSplineGuardrailAt } from './handcraftedRoads';
import { SharedWorldMaterials } from './gtaAtmosphere';
import { CHUNK_SIZE_M, getBaseTerrainHeight } from './megaWorldCore';
import { getWeatheredCurbTexture } from './worldTextureAtlas';
import { batchGroupMeshesByMaterial } from './meshBatchUtils';

/**
 * Handcrafted Phase 2 Bangkok Streetscape & Curved Spline Road Renderer.
 * Renders cleanly inside streamed chunks with shared tracked geometries/materials:
 *  - Smooth curved asphalt ribbons (Chao Phraya S-Curve + 8-bend Khao Yai/Doi Suthep Touge Pass)
 *  - Armco outer steel guardrails, yellow-black corner chevrons, night cat's-eye studs
 *  - Authentic Thai red-white no-parking curbs & bold Zebra Crosswalks on Victory Monument CBD approach
 *  - Overhead Thai Expressway/Boulevard green gantry signboards
 *  - Yaowarat Night Street Neon Arches & Red Hanging Lanterns (Yakuza/Kamurocho density!)
 *  - Thonglor Nightlife Strip Valet/Club Arch
 */

const gantrySignTexCache = new Map<string, THREE.CanvasTexture>();
const neonSignTexCache = new Map<string, THREE.CanvasTexture>();
const gantrySignMatCache = new Map<string, THREE.MeshStandardMaterial>();
const neonSignMatCache = new Map<string, THREE.MeshStandardMaterial>();

let sharedRoadMats: {
  redCurbMat: THREE.MeshStandardMaterial;
  yellowCurbMat: THREE.MeshStandardMaterial;
  blackCurbMat: THREE.MeshStandardMaterial;
  railMat: THREE.MeshStandardMaterial;
  studMat: THREE.MeshBasicMaterial;
  redLanternMat: THREE.MeshStandardMaterial;
  gutterAoMat: THREE.MeshBasicMaterial;
  violetGlow: THREE.MeshStandardMaterial;
  cyanGlow: THREE.MeshStandardMaterial;
  pinkGlow: THREE.MeshStandardMaterial;
  goldGlow: THREE.MeshStandardMaterial;
  whiteSignMat: THREE.MeshStandardMaterial;
  portRedMat: THREE.MeshStandardMaterial;
  portWhiteMat: THREE.MeshStandardMaterial;
  containerColors: THREE.MeshStandardMaterial[];
  weatheredCurbMat: THREE.MeshStandardMaterial | null;
} | null = null;

function getSharedRoadMats() {
  if (!sharedRoadMats) {
    const curbTex = getWeatheredCurbTexture();
    sharedRoadMats = {
      redCurbMat: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 }),
      yellowCurbMat: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.58 }),
      blackCurbMat: new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.7 }),
      railMat: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.78 }),
      studMat: new THREE.MeshBasicMaterial({ color: 0xfef08a }),
      redLanternMat: new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 1.5,
        roughness: 0.4,
      }),
      gutterAoMat: new THREE.MeshBasicMaterial({
        color: 0x0b0f14,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      violetGlow: new THREE.MeshStandardMaterial({
        color: 0xa855f7,
        emissive: 0x9333ea,
        emissiveIntensity: 1.4,
        roughness: 0.2,
      }),
      cyanGlow: new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.55,
        roughness: 0.2,
      }),
      pinkGlow: new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        emissive: 0xec4899,
        emissiveIntensity: 1.45,
        roughness: 0.25,
      }),
      goldGlow: new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.35,
        roughness: 0.25,
      }),
      whiteSignMat: new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: 0xfef3c7,
        emissiveIntensity: 1.15,
        roughness: 0.22,
      }),
      portRedMat: new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55, metalness: 0.35 }),
      portWhiteMat: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5, metalness: 0.2 }),
      containerColors: [
        new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.72, metalness: 0.18 }),
        new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.72, metalness: 0.18 }),
        new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.72, metalness: 0.18 }),
        new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.72, metalness: 0.18 }),
      ],
      weatheredCurbMat: curbTex
        ? new THREE.MeshStandardMaterial({
            map: curbTex,
            color: 0xe6e2dc,
            roughness: 0.86,
            metalness: 0.02,
          })
        : null,
    };
  }
  return sharedRoadMats;
}

function makeThaiGantrySignTexture(
  line1Th: string,
  line2En: string,
  bgHex = '#0a5e3a',
  accentHex = '#facc15'
): THREE.CanvasTexture {
  const cacheKey = `${line1Th}|${line2En}|${bgHex}|${accentHex}`;
  const cached = gantrySignTexCache.get(cacheKey);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 320;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 1024, 320);

  // Subtle vertical metal panel seams for realism
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let x = 256; x < 1024; x += 256) {
    ctx.fillRect(x, 0, 3, 320);
  }

  // Crisp double border
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.strokeRect(16, 16, 992, 288);

  // Highway route shield badge (left)
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(42, 42, 92, 72, 12);
  ctx.fill();
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BKK', 88, 90);

  // Sharp Thai & English text (safely clear of left BKK route shield [42..134])
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(line1Th, 568, 114, 790);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 32px sans-serif';
  ctx.fillText(line2En, 568, 174, 790);

  // Bottom lane direction arrows bar
  ctx.fillStyle = accentHex;
  ctx.fillRect(36, 208, 952, 6);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 62px sans-serif';
  ctx.fillText('↓       ↓       ↘', 512, 276);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  gantrySignTexCache.set(cacheKey, tex);
  return tex;
}

function getThaiGantrySignMat(
  line1Th: string,
  line2En: string,
  bgHex = '#0a5e3a',
  accentHex = '#facc15'
): THREE.MeshStandardMaterial {
  const cacheKey = `${line1Th}|${line2En}|${bgHex}|${accentHex}`;
  const cached = gantrySignMatCache.get(cacheKey);
  if (cached) return cached;
  const tex = makeThaiGantrySignTexture(line1Th, line2En, bgHex, accentHex);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 0.18,
    roughness: 0.42,
    metalness: 0.12,
  });
  gantrySignMatCache.set(cacheKey, mat);
  return mat;
}

function makeNeonSignTexture(
  text: string,
  bgHex: string,
  fgHex: string,
  borderHex: string
): THREE.CanvasTexture {
  const cacheKey = `${text}|${bgHex}|${fgHex}|${borderHex}`;
  const cached = neonSignTexCache.get(cacheKey);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 84);
  ctx.fillStyle = fgHex;
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 49);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  neonSignTexCache.set(cacheKey, tex);
  return tex;
}

function getNeonSignMat(
  text: string,
  bgHex: string,
  fgHex: string,
  borderHex: string
): THREE.MeshStandardMaterial {
  const cacheKey = `${text}|${bgHex}|${fgHex}|${borderHex}`;
  const cached = neonSignMatCache.get(cacheKey);
  if (cached) return cached;
  const tex = makeNeonSignTexture(text, bgHex, fgHex, borderHex);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 0.72,
    roughness: 0.25,
  });
  neonSignMatCache.set(cacheKey, mat);
  return mat;
}

export function attachHandcraftedRoadsAndDistrictsToChunk(opts: {
  cx: number;
  cz: number;
  x0: number;
  z0: number;
  group: THREE.Group;
  mats: SharedWorldMaterials;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  isSoftwareGl: boolean;
}): void {
  const { x0, z0, group, mats, trackGeo } = opts;
  const minWX = x0;
  const maxWX = x0 + CHUNK_SIZE_M;
  const minWZ = z0;
  const maxWZ = z0 + CHUNK_SIZE_M;

  // Shared module-level singleton materials (never disposed per chunk, merges cleanly across buckets)
  const {
    redCurbMat,
    yellowCurbMat,
    blackCurbMat,
    railMat,
    studMat,
    redLanternMat,
    gutterAoMat,
    violetGlow,
    cyanGlow,
    pinkGlow,
    goldGlow,
    whiteSignMat,
    portRedMat,
    portWhiteMat,
    containerColors,
    weatheredCurbMat,
  } = getSharedRoadMats();

  // -------------------------------------------------------------------------
  // 1. Handcrafted Curved Spline Roads (flush terrain clamping + zero-barricade junctions!)
  // -------------------------------------------------------------------------
  for (const road of HANDCRAFTED_SPLINE_ROADS) {
    if (
      road.maxX + 20 < minWX ||
      road.minX - 20 > maxWX ||
      road.maxZ + 20 < minWZ ||
      road.minZ - 20 > maxWZ
    ) {
      continue;
    }

    const segPositions: number[] = [];
    const segNormals: number[] = [];
    const segUvs: number[] = [];
    const segIndices: number[] = [];

    const linePositions: number[] = [];
    const lineNormals: number[] = [];
    const lineUvs: number[] = [];
    const lineIndices: number[] = [];

    const dashPositions: number[] = [];
    const dashNormals: number[] = [];
    const dashUvs: number[] = [];
    const dashIndices: number[] = [];

    const swPositions: number[] = [];
    const swNormals: number[] = [];
    const swUvs: number[] = [];
    const swIndices: number[] = [];

    let vBase = 0;
    let lBase = 0;
    let dBase = 0;
    let swBase = 0;
    const hw = road.halfWidth;
    const isWideMultiLane = hw >= 7.0;
    const isUrbanSidewalkRoad =
      !road.isMountainTouge && !road.isElevatedFlyover && road.id !== 'coastal_bay_highway';
    const useBanking = road.isMountainTouge || road.id === 'coastal_bay_highway';
    const samples = road.samples;

    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i];
      const b = samples[i + 1];
      const midX = (a.x + b.x) * 0.5;
      const midZ = (a.z + b.z) * 0.5;
      if (midX < minWX || midX >= maxWX || midZ < minWZ || midZ >= maxWZ) continue;

      const ax = a.x - x0;
      const az = a.z - z0;
      const bx = b.x - x0;
      const bz = b.z - z0;
      const groundA = getBaseTerrainHeight(a.x, a.z);
      const groundB = getBaseTerrainHeight(b.x, b.z);
      const yLift = road.isMountainTouge ? 0.16 : 0.105;
      const ay = Math.max(groundA, a.y) + yLift;
      const by = Math.max(groundB, b.y) + yLift;
      const bankA = useBanking ? Math.max(-0.32, Math.min(0.32, a.curvature * 14)) : 0;
      const bankB = useBanking ? Math.max(-0.32, Math.min(0.32, b.curvature * 14)) : 0;
      const suppressJunction = shouldSuppressSplineGuardrailAt(road, i);

      // Asphalt ribbon quad (with subtle inward banking/camber on mountain & coastal curves!)
      segPositions.push(
        ax - a.nx * hw, ay - bankA, az - a.nz * hw,
        ax + a.nx * hw, ay + bankA, az + a.nz * hw,
        bx - b.nx * hw, by - bankB, bz - b.nz * hw,
        bx + b.nx * hw, by + bankB, bz + b.nz * hw
      );
      segNormals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      const va = a.distAlongM / 12;
      const vb = b.distAlongM / 12;
      segUvs.push(0, va, 1, va, 0, vb, 1, vb);
      segIndices.push(vBase, vBase + 2, vBase + 1, vBase + 1, vBase + 2, vBase + 3);
      vBase += 4;

      // Center yellow divider strip (breaks cleanly at urban T/X junctions!)
      if (road.isMountainTouge || road.isElevatedFlyover || !suppressJunction) {
        const lw = 0.22;
        linePositions.push(
          ax - a.nx * lw, ay + 0.025, az - a.nz * lw,
          ax + a.nx * lw, ay + 0.025, az + a.nz * lw,
          bx - b.nx * lw, by + 0.025, bz - b.nz * lw,
          bx + b.nx * lw, by + 0.025, bz + b.nz * lw
        );
        lineNormals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
        lineUvs.push(0, 0, 1, 0, 0, 1, 1, 1);
        lineIndices.push(lBase, lBase + 2, lBase + 1, lBase + 1, lBase + 2, lBase + 3);
        lBase += 4;
      }

      // Dashed white lane dividers on wide curved urban expressways
      if (isWideMultiLane && !suppressJunction && i % 2 === 0) {
        const dlw = 0.11;
        for (const side of [-1, 1] as const) {
          const laneOff = side * (hw * 0.5);
          dashPositions.push(
            ax + a.nx * (laneOff - dlw), ay + 0.028 + bankA * side * 0.5, az + a.nz * (laneOff - dlw),
            ax + a.nx * (laneOff + dlw), ay + 0.028 + bankA * side * 0.5, az + a.nz * (laneOff + dlw),
            bx + b.nx * (laneOff - dlw), by + 0.028 + bankB * side * 0.5, bz + b.nz * (laneOff - dlw),
            bx + b.nx * (laneOff + dlw), by + 0.028 + bankB * side * 0.5, bz + b.nz * (laneOff + dlw)
          );
          dashNormals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
          dashUvs.push(0, 0, 1, 0, 0, 1, 1, 1);
          dashIndices.push(dBase, dBase + 2, dBase + 1, dBase + 1, dBase + 2, dBase + 3);
          dBase += 4;
        }
      }

      // Continuous curved granite sidewalks + streetlamps for inner urban boulevards
      if (isUrbanSidewalkRoad && !suppressJunction) {
        const swOuter = hw + 2.8;
        const swY_a = ay + 0.14;
        const swY_b = by + 0.14;
        for (const side of [-1, 1] as const) {
          const p0x = ax + a.nx * side * hw;
          const p0z = az + a.nz * side * hw;
          const p1x = ax + a.nx * side * swOuter;
          const p1z = az + a.nz * side * swOuter;
          const p2x = bx + b.nx * side * hw;
          const p2z = bz + b.nz * side * hw;
          const p3x = bx + b.nx * side * swOuter;
          const p3z = bz + b.nz * side * swOuter;
          swPositions.push(p0x, swY_a, p0z, p1x, swY_a, p1z, p2x, swY_b, p2z, p3x, swY_b, p3z);
          swNormals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
          swUvs.push(0, va, 1, va, 0, vb, 1, vb);
          if (side > 0) {
            swIndices.push(swBase, swBase + 2, swBase + 1, swBase + 1, swBase + 2, swBase + 3);
          } else {
            swIndices.push(swBase, swBase + 1, swBase + 2, swBase + 1, swBase + 3, swBase + 2);
          }
          swBase += 4;
        }
        // Curved streetlamp poles every 6 segments
        if (i % 6 === 0) {
          const side = (i / 6) % 2 === 0 ? 1 : -1;
          const lx = ax + a.nx * side * (hw + 2.1);
          const lz = az + a.nz * side * (hw + 2.1);
          const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.11, 6.2, 6)), mats.darkSteel);
          pole.position.set(lx, swY_a + 3.1, lz);
          const head = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.14, 0.28)), mats.lampBulb);
          head.position.set(lx - a.nx * side * 0.45, swY_a + 6.1, lz - a.nz * side * 0.45);
          head.rotation.y = Math.atan2(a.tx, a.tz);
          group.add(pole, head);
        }
      } else if (road.guardrails && !suppressJunction && i % 2 === 0) {
        // Guardrail posts + Armco ribbon + night cat's-eye studs on Touge, elevated flyover & coastal curves
        const yaw = Math.atan2(b.x - a.x, b.z - a.z);
        const segLen = Math.hypot(b.x - a.x, b.z - a.z) * 2.05;
        for (const side of [-1, 1] as const) {
          const rx = midX + a.nx * side * (hw + 0.35) - x0;
          const rz = midZ + a.nz * side * (hw + 0.35) - z0;
          const ry = (ay + by) * 0.5 + (bankA + bankB) * 0.25 * side + 0.55;
          const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.38, segLen)), railMat);
          rail.position.set(rx, ry, rz);
          rail.rotation.y = yaw;
          group.add(rail);

          const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.85, 0.16)), railMat);
          post.position.set(rx, ry - 0.25, rz);
          group.add(post);

          // Corner chevron warning board on sharp curves!
          if (road.chevronCorners && Math.abs(a.curvature) > 0.014 && i % 4 === 0) {
            const isOuter = (a.curvature > 0 && side > 0) || (a.curvature < 0 && side < 0);
            if (isOuter) {
              const chev = new THREE.Mesh(
                trackGeo(new THREE.BoxGeometry(0.12, 0.68, 0.92)),
                i % 8 === 0 ? yellowCurbMat : blackCurbMat
              );
              chev.position.set(rx + a.nx * side * 0.35, ry + 0.55, rz + a.nz * side * 0.35);
              chev.rotation.y = yaw;
              group.add(chev);
            }
          }
        }
        // Center cat's-eye reflector stud
        const stud = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.06, 0.26)), studMat);
        stud.position.set(midX - x0, (ay + by) * 0.5 + 0.05, midZ - z0);
        stud.rotation.y = yaw;
        group.add(stud);
      }

      // Elevated flyover concrete underside slab + viaduct support piers!
      if (road.isElevatedFlyover && a.y > groundA + 1.2) {
        const yaw = Math.atan2(a.tx, a.tz);
        const deckLen = Math.hypot(b.x - a.x, b.z - a.z) + 0.4;
        const deckBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(hw * 2.04, 0.85, deckLen)), mats.viaductConcrete);
        deckBox.position.set(midX - x0, (ay + by) * 0.5 - 0.5, midZ - z0);
        deckBox.rotation.y = yaw;
        group.add(deckBox);
        if (i % 4 === 0) {
          const pierH = Math.max(1.2, a.y - groundA);
          const col = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.15, 1.35, pierH, 10)), mats.viaductConcrete);
          col.position.set(ax, groundA + pierH * 0.5 - 0.35, az);
          group.add(col);
        }
      }

      // Solid earth/concrete embankment skirt beneath elevated mountain Touge segments above hill slope
      if (road.isMountainTouge && a.y > groundA + 1.2 && i % 3 === 0) {
        const pierH = Math.max(1.5, a.y - groundA + 1.2);
        const pier = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(hw * 1.9, pierH, 8.5)),
          mats.viaductConcrete
        );
        pier.position.set(ax, groundA + pierH * 0.5 - 0.6, az);
        pier.rotation.y = Math.atan2(a.tx, a.tz);
        group.add(pier);
      }
    }

    if (segPositions.length > 0) {
      const geo = trackGeo(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.Float32BufferAttribute(segPositions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(segNormals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(segUvs, 2));
      geo.setIndex(segIndices);
      const mesh = new THREE.Mesh(geo, mats.asphaltHighway);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    if (swPositions.length > 0) {
      const swGeo = trackGeo(new THREE.BufferGeometry());
      swGeo.setAttribute('position', new THREE.Float32BufferAttribute(swPositions, 3));
      swGeo.setAttribute('normal', new THREE.Float32BufferAttribute(swNormals, 3));
      swGeo.setAttribute('uv', new THREE.Float32BufferAttribute(swUvs, 2));
      swGeo.setIndex(swIndices);
      const swMesh = new THREE.Mesh(swGeo, mats.sidewalkConcrete);
      swMesh.receiveShadow = true;
      group.add(swMesh);
    }
    if (linePositions.length > 0) {
      const lGeo = trackGeo(new THREE.BufferGeometry());
      lGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
      lGeo.setAttribute('normal', new THREE.Float32BufferAttribute(lineNormals, 3));
      lGeo.setAttribute('uv', new THREE.Float32BufferAttribute(lineUvs, 2));
      lGeo.setIndex(lineIndices);
      const lMesh = new THREE.Mesh(lGeo, mats.lineYellow);
      group.add(lMesh);
    }
    if (dashPositions.length > 0) {
      const dGeo = trackGeo(new THREE.BufferGeometry());
      dGeo.setAttribute('position', new THREE.Float32BufferAttribute(dashPositions, 3));
      dGeo.setAttribute('normal', new THREE.Float32BufferAttribute(dashNormals, 3));
      dGeo.setAttribute('uv', new THREE.Float32BufferAttribute(dashUvs, 2));
      dGeo.setIndex(dashIndices);
      const dMesh = new THREE.Mesh(dGeo, mats.lineWhite);
      group.add(dMesh);
    }
  }

  // Helper to place authentic double-chord structural steel lattice highway gantry signs
  const addGantrySign = (wx: number, wz: number, spanW: number, yaw: number, l1: string, l2: string, bg = '#0b6b42') => {
    if (wx < minWX || wx >= maxWX || wz < minWZ || wz >= maxWZ) return;
    const g = new THREE.Group();
    g.position.set(wx - x0, 0, wz - z0);
    g.rotation.y = yaw;
    const h = 7.6;
    const trussH = 0.85;
    const trussDepth = 0.65;
    const topY = h;
    const botY = h - trussH;

    const steelDark = mats.darkSteel;
    const baseConc = mats.viaductConcrete;

    // Concrete pier pedestals + twin tubular steel support columns + cross-struts
    for (const s of [-1, 1] as const) {
      const colX = s * (spanW * 0.5);
      const ped = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.85, 1.15)), baseConc);
      ped.position.set(colX, 0.42, 0);
      g.add(ped);
      for (const zOff of [-0.26, 0.26] as const) {
        const p = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.16, h + 0.15, 8)), steelDark);
        p.position.set(colX, h * 0.5 + 0.1, zOff);
        g.add(p);
      }
      // Horizontal ladder rungs on columns
      for (let ry = 1.6; ry < h - 0.5; ry += 1.45) {
        const rung = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.1, 0.56)), steelDark);
        rung.position.set(colX, ry, 0);
        g.add(rung);
      }
    }

    // Double-chord box truss (4 longitudinal steel chords)
    const chordGeo = trackGeo(new THREE.BoxGeometry(spanW + 0.6, 0.12, 0.12));
    for (const cy of [botY, topY] as const) {
      for (const cz of [-trussDepth * 0.5, trussDepth * 0.5] as const) {
        const chord = new THREE.Mesh(chordGeo, steelDark);
        chord.position.set(0, cy, cz);
        g.add(chord);
      }
    }

    // Vertical struts + diagonal Warren lattice web bracing
    const bayCount = Math.max(8, Math.round(spanW / 2.4));
    const bayW = spanW / bayCount;
    const diagLen = Math.hypot(bayW, trussH);
    const diagAng = Math.atan2(trussH, bayW);
    const vertGeo = trackGeo(new THREE.BoxGeometry(0.08, trussH, 0.08));
    const diagGeo = trackGeo(new THREE.BoxGeometry(diagLen, 0.065, 0.065));
    const tieGeo = trackGeo(new THREE.BoxGeometry(0.07, 0.07, trussDepth));

    for (let i = 0; i <= bayCount; i++) {
      const bx = -spanW * 0.5 + i * bayW;
      for (const cz of [-trussDepth * 0.5, trussDepth * 0.5] as const) {
        const v = new THREE.Mesh(vertGeo, steelDark);
        v.position.set(bx, (botY + topY) * 0.5, cz);
        g.add(v);
      }
      const tieB = new THREE.Mesh(tieGeo, steelDark);
      tieB.position.set(bx, botY, 0);
      const tieT = new THREE.Mesh(tieGeo, steelDark);
      tieT.position.set(bx, topY, 0);
      g.add(tieB, tieT);

      if (i < bayCount) {
        const mx = bx + bayW * 0.5;
        const flip = i % 2 === 0 ? 1 : -1;
        for (const cz of [-trussDepth * 0.5, trussDepth * 0.5] as const) {
          const d = new THREE.Mesh(diagGeo, steelDark);
          d.position.set(mx, (botY + topY) * 0.5, cz);
          d.rotation.z = flip * diagAng;
          g.add(d);
        }
      }
    }

    // Dark rear aluminum sign backing plate & clean mounting rails
    const backing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.62, 2.74, 0.16)), steelDark);
    backing.position.set(0, h - 0.35, trussDepth * 0.5 + 0.1);
    g.add(backing);

    const signMat = getThaiGantrySignMat(l1, l2, bg);
    const board = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(8.4, 2.55)), signMat);
    board.position.set(0, h - 0.35, trussDepth * 0.5 + 0.19);
    g.add(board);
    group.add(g);
  };

  // Helper to stamp bold Zebra Crosswalks on major CBD roads
  const addZebraCrosswalk = (wx: number, wz: number, roadW: number, yaw: number) => {
    if (wx < minWX || wx >= maxWX || wz < minWZ || wz >= maxWZ) return;
    const g = new THREE.Group();
    g.position.set(wx - x0, 0.135, wz - z0);
    g.rotation.y = yaw;
    const stripeCount = Math.floor(roadW / 1.45);
    const stripeGeo = trackGeo(new THREE.BoxGeometry(0.75, 0.025, 3.2));
    for (let i = 0; i < stripeCount; i++) {
      const sx = -roadW * 0.44 + i * ((roadW * 0.88) / Math.max(1, stripeCount - 1));
      const stripe = new THREE.Mesh(stripeGeo, mats.lineWhite);
      stripe.position.set(sx, 0, 0);
      g.add(stripe);
    }
    group.add(g);
  };

  // -------------------------------------------------------------------------
  // 2. Victory Monument Core Approach: Weathered Red-White Curbs, Gutter AO, Crosswalks & Gantries
  // -------------------------------------------------------------------------
  if (minWX <= 40 && maxWX >= -40 && minWZ <= 190 && maxWZ >= 40) {
    const curbMat = weatheredCurbMat ?? redCurbMat;
    const hasCurbTex = Boolean(weatheredCurbMat);

    // Build continuous weathered red-white curb runs cleanly split around showroom/garage driveway (z = 82..112)
    const curbRuns: Array<[number, number]> = [
      [48, 82],
      [112, 178],
    ];
    for (const [rz0, rz1] of curbRuns) {
      const s0 = Math.max(rz0, minWZ);
      const s1 = Math.min(rz1, maxWZ);
      if (s1 <= s0 + 0.5) continue;
      const len = s1 - s0;
      const midZ = (s0 + s1) * 0.5;
      const curbRunGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.24, len));
      // Tile weathered red-white pattern horizontally along run length (approx 1 pair per 2.6m)
      const uvAttr = curbRunGeo.getAttribute('uv');
      const normAttr = curbRunGeo.getAttribute('normal');
      if (uvAttr && normAttr && hasCurbTex) {
        const rep = Math.max(1, len / 4.2);
        for (let i = 0; i < uvAttr.count; i++) {
          if (Math.abs(normAttr.getY(i)) > 0.5) {
            uvAttr.setXY(i, uvAttr.getY(i) * rep, uvAttr.getX(i));
          } else {
            uvAttr.setX(i, uvAttr.getX(i) * rep);
          }
        }
        uvAttr.needsUpdate = true;
      }
      const gutterGeo = trackGeo(new THREE.PlaneGeometry(0.88, len));
      gutterGeo.rotateX(-Math.PI / 2);

      for (const side of [-1, 1] as const) {
        const cx = side * 12.1;
        if (cx < minWX || cx >= maxWX) continue;
        const c = new THREE.Mesh(curbRunGeo, curbMat);
        c.position.set(cx - x0, 0.18, midZ - z0);
        group.add(c);

        // Soft asphalt roadside gutter dirt/contact AO shadow right along curb edge
        const gAo = new THREE.Mesh(gutterGeo, gutterAoMat);
        gAo.position.set((side * 11.45) - x0, 0.11, midZ - z0);
        group.add(gAo);
      }
    }
    addZebraCrosswalk(0, 52, 22, 0);
    addZebraCrosswalk(0, 134, 22, 0);
    addGantrySign(0, 126, 26.8, 0, 'อนุสาวรีย์ฯ · เยาวราช', 'VICTORY MONUMENT  |  YAOWARAT →', '#0b6b42');
    addGantrySign(0, 62, 26.8, 0, 'โค้งเจ้าพระยา ←  |  → ทองหล่อ', 'RIVERSIDE S-CURVE  •  TOUGE PASS', '#0f4c81');
  }

  // -------------------------------------------------------------------------
  // 3. Yaowarat Chinatown Neon Quarter (X=200 & Z=-200 dense Kamurocho corridors)
  // -------------------------------------------------------------------------
  const yaowaratSigns = [
    { t: 'เยาวราช 耀華力', bg: '#7f1d1d', fg: '#fef08a', bd: '#ef4444' },
    { t: 'ราชาหูฉลาม', bg: '#1e1b4b', fg: '#67e8f9', bd: '#38bdf8' },
    { t: 'ก๋วยจั๊บอ้วน', bg: '#450a0a', fg: '#fed7aa', bd: '#f97316' },
    { t: 'ทองแท้ 96.5%', bg: '#422006', fg: '#fde047', bd: '#facc15' },
    { t: 'บะหมี่มังกร', bg: '#3b0764', fg: '#f9a8d4', bd: '#ec4899' },
  ];
  const addYaowaratGate = (wx: number, wz: number, yaw: number, idx: number) => {
    if (wx < minWX || wx >= maxWX || wz < minWZ || wz >= maxWZ) return;
    const g = new THREE.Group();
    g.position.set(wx - x0, 0, wz - z0);
    g.rotation.y = yaw;
    for (const s of [-1, 1] as const) {
      const p = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 7.8, 0.36)), blackCurbMat);
      p.position.set(s * 10.6, 3.9, 0);
      g.add(p);
      const lant = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.45, 8, 6)), redLanternMat);
      lant.position.set(s * 7.6, 5.5, 0);
      lant.scale.set(1, 1.32, 1);
      g.add(lant);
      const lantGold = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 8, 6)), goldGlow);
      lantGold.position.set(s * 5.2, 5.9, 0);
      g.add(lantGold);
    }
    const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(21.6, 0.38, 0.38)), redCurbMat);
    beam.position.set(0, 7.1, 0);
    g.add(beam);
    const sd = yaowaratSigns[idx % yaowaratSigns.length];
    const mat = getNeonSignMat(sd.t, sd.bg, sd.fg, sd.bd);
    const board = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 2.2, 0.28)), mat);
    board.position.set(0, 7.2, 0);
    g.add(board);
    group.add(g);
  };
  if (minWX <= 220 && maxWX >= 180 && minWZ <= 0 && maxWZ >= -360) {
    for (let i = 0; i < 10; i++) {
      const wz = -335 + i * 32;
      if (Math.abs(wz + 200) < 18) continue;
      addYaowaratGate(200, wz, 0, i);
    }
    addZebraCrosswalk(200, -18, 19, 0);
    addGantrySign(200, -34, 23.0, 0, 'เยาวราช ไชน่าทาวน์', 'YAOWARAT NEON NIGHT STREET', '#7f1d1d');
  }
  if (minWX <= 540 && maxWX >= 210 && minWZ <= -180 && maxWZ >= -220) {
    for (let i = 0; i < 8; i++) {
      const wx = 240 + i * 36;
      if (Math.abs(wx - 400) < 18) continue;
      addYaowaratGate(wx, -200, Math.PI / 2, i + 2);
    }
  }

  // -------------------------------------------------------------------------
  // 4. Thonglor–Ekkamai Luxury Nightlife Strip (x=200, z=60..360 + Crescent Entry)
  // -------------------------------------------------------------------------
  if (minWX <= 220 && maxWX >= 180 && minWZ <= 380 && maxWZ >= 40) {
    addGantrySign(200, 148, 23.0, 0, 'ทองหล่อ · เอกมัย STRIP', 'VALET • CLUBS • CAR MEET', '#4c1d95');
    addGantrySign(200, 340, 23.0, 0, 'ทองหล่อใต้ · โค้งสุขุมวิท', 'LUXURY NIGHTLIFE • CRESCENT →', '#3b0764');
    addZebraCrosswalk(200, 142, 19, 0);
    for (let wz = 76; wz <= 360; wz += 18) {
      if (Math.abs(wz - 200) < 20) continue;
      if (wz < minWZ || wz >= maxWZ) continue;
      for (const side of [-1, 1] as const) {
        const b = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 1.1, 8)), violetGlow);
        b.position.set(200 + side * 10.8 - x0, 0.65, wz - z0);
        group.add(b);
      }
    }
  }

  // -------------------------------------------------------------------------
  // 5. Miami Bay Pastel Neon Promenade Arches (along Coastal S-Curve)
  // -------------------------------------------------------------------------
  const miamiArches: Array<{ x: number; z: number; yaw: number }> = [
    { x: 360, z: 955, yaw: 0.72 },
    { x: 530, z: 1085, yaw: 1.48 },
    { x: 725, z: 935, yaw: 1.52 },
    { x: 890, z: 1095, yaw: 0.78 },
  ];
  for (let ai = 0; ai < miamiArches.length; ai++) {
    const a = miamiArches[ai];
    if (a.x < minWX || a.x >= maxWX || a.z < minWZ || a.z >= maxWZ) continue;
    const g = new THREE.Group();
    g.position.set(a.x - x0, 0, a.z - z0);
    g.rotation.y = a.yaw;
    const archGlow = ai % 2 === 0 ? pinkGlow : cyanGlow;
    for (const s of [-1, 1] as const) {
      const col = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 7.2, 0.55)), portWhiteMat);
      col.position.set(s * 8.6, 3.6, 0);
      const strip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 6.8, 0.62)), archGlow);
      strip.position.set(s * 8.3, 3.6, 0);
      g.add(col, strip);
    }
    const top = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(17.8, 0.6, 0.6)), archGlow);
    top.position.set(0, 7.2, 0);
    g.add(top);
    group.add(g);
  }

  // -------------------------------------------------------------------------
  // 6. Iconic Landmark: Giant 46m Asiatique Chao Phraya Sky Ferris Wheel (-395, 110)
  // -------------------------------------------------------------------------
  if (-395 >= minWX && -395 < maxWX && 110 >= minWZ && 110 < maxWZ) {
    const fwGroup = new THREE.Group();
    fwGroup.position.set(-395 - x0, 0, 110 - z0);
    fwGroup.rotation.y = Math.PI * 0.42; // faces slightly SE toward downtown skyline

    const hubY = 24.5;
    const wheelR = 19.0;

    // Riverside plaza plinth & ticket pavilion
    const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16, 0.9, 26)), mats.marbleCivic);
    plinth.position.set(0, 0.45, 0);
    const pavilion = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.5, 4.2, 8.5)), portWhiteMat);
    pavilion.position.set(6.2, 2.5, 0);
    const pavRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.0, 0.45, 10.2)), cyanGlow);
    pavRoof.position.set(6.2, 4.75, 0);
    fwGroup.add(plinth, pavilion, pavRoof);

    // Sculpted A-frame steel support legs on both sides
    for (const zSide of [-2.4, 2.4] as const) {
      for (const s of [-1, 1] as const) {
        const legLen = Math.hypot(9.2, hubY);
        const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.68, legLen, 8)), portWhiteMat);
        leg.position.set(s * 4.6, hubY * 0.5, zSide);
        leg.rotation.z = s * Math.atan2(9.2, hubY);
        fwGroup.add(leg);
      }
    }

    // Twin outer glowing rims
    for (const zSide of [-1.45, 1.45] as const) {
      const rim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(wheelR, 0.46, 8, 36)), cyanGlow);
      rim.position.set(0, hubY, zSide);
      fwGroup.add(rim);
      const innerRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(wheelR * 0.68, 0.24, 6, 28)), portWhiteMat);
      innerRim.position.set(0, hubY, zSide);
      fwGroup.add(innerRim);
    }

    // Central axle & glowing hub cap
    const hub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.75, 1.75, 5.6, 12)), goldGlow);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(0, hubY, 0);
    fwGroup.add(hub);

    // 16 spokes + 16 colorful lit passenger gondolas
    const spokeGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, wheelR * 2, 6));
    const gondolaGeo = trackGeo(new THREE.BoxGeometry(1.9, 2.1, 2.1));
    const gondolaMats = [pinkGlow, cyanGlow, goldGlow, violetGlow];
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      if (i < 8) {
        const sp = new THREE.Mesh(spokeGeo, i % 2 === 0 ? portWhiteMat : goldGlow);
        sp.position.set(0, hubY, 0);
        sp.rotation.z = ang;
        fwGroup.add(sp);
      }
      const gx = Math.cos(ang) * wheelR;
      const gy = hubY + Math.sin(ang) * wheelR;
      const gon = new THREE.Mesh(gondolaGeo, gondolaMats[i % gondolaMats.length]);
      gon.position.set(gx, gy - 0.55, 0);
      fwGroup.add(gon);
    }
    batchGroupMeshesByMaterial(fwGroup, { trackGeo, disposeSourceGeos: false });
    group.add(fwGroup);
  }

  // -------------------------------------------------------------------------
  // 7. Iconic Landmark: Vinewood-Style Giant "BANGKOK" Hillside Sign (-1180, -1240)
  // -------------------------------------------------------------------------
  if (-1180 >= minWX && -1180 < maxWX && -1240 >= minWZ && -1240 < maxWZ) {
    const signGroup = new THREE.Group();
    const baseY = getBaseTerrainHeight(-1180, -1240);
    signGroup.position.set(-1180 - x0, 0, -1240 - z0);
    signGroup.rotation.y = Math.atan2(1180, 1240); // faces SE directly toward Victory Monument & Thonburi!

    const letterDefs: Record<string, Array<[number, number, number, number]>> = {
      B: [
        [-2.2, 0, 1.4, 11],
        [0.4, 4.7, 4.6, 1.6],
        [0.2, 0.2, 4.2, 1.5],
        [0.4, -4.7, 4.6, 1.6],
        [2.3, 2.5, 1.3, 3.8],
        [2.3, -2.3, 1.3, 4.0],
      ],
      A: [
        [-2.1, 0, 1.4, 11],
        [2.1, 0, 1.4, 11],
        [0, 4.7, 4.8, 1.6],
        [0, -0.4, 4.4, 1.5],
      ],
      N: [
        [-2.2, 0, 1.4, 11],
        [2.2, 0, 1.4, 11],
        [0, 0, 1.4, 11.4],
      ],
      G: [
        [-2.2, 0, 1.4, 11],
        [0.2, 4.7, 5.2, 1.6],
        [0.2, -4.7, 5.2, 1.6],
        [2.2, -2.2, 1.4, 5.0],
        [0.8, 0, 3.2, 1.4],
      ],
      K: [
        [-2.2, 0, 1.4, 11],
        [0.4, 2.5, 1.4, 6.2],
        [0.4, -2.5, 1.4, 6.2],
        [1.9, 4.1, 1.4, 2.8],
        [1.9, -4.1, 1.4, 2.8],
      ],
      O: [
        [-2.2, 0, 1.4, 11],
        [2.2, 0, 1.4, 11],
        [0, 4.7, 4.8, 1.6],
        [0, -4.7, 4.8, 1.6],
      ],
    };

    const word = 'BANGKOK';
    const spacing = 11.0;
    const startX = -((word.length - 1) * spacing) * 0.5;
    const yaw = signGroup.rotation.y;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    for (let li = 0; li < word.length; li++) {
      const ch = word[li];
      const lx = startX + li * spacing;
      const worldLx = -1180 + lx * cosY;
      const worldLz = -1240 - lx * sinY;
      const groundHere = getBaseTerrainHeight(worldLx, worldLz);
      const letterCenterY = Math.max(baseY, groundHere) + 9.2;

      const bars = letterDefs[ch] ?? letterDefs.O;
      for (let bi = 0; bi < bars.length; bi++) {
        const [bx, by, bw, bh] = bars[bi];
        const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw, bh, 1.35)), whiteSignMat);
        if (ch === 'N' && bi === 2) m.rotation.z = 0.42;
        if (ch === 'K' && bi === 1) m.rotation.z = -0.62;
        if (ch === 'K' && bi === 2) m.rotation.z = 0.62;
        m.position.set(lx + bx, letterCenterY + by, 0);
        signGroup.add(m);
      }

      // Twin steel truss support stilts anchored deeply into hillside slope
      for (const sx of [-2.0, 2.0] as const) {
        const stiltTop = letterCenterY - 5.2;
        const stiltBot = groundHere - 3.5;
        const stiltH = Math.max(4, stiltTop - stiltBot);
        const stilt = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, stiltH, 0.45)), mats.darkSteel);
        stilt.position.set(lx + sx, stiltBot + stiltH * 0.5, -0.45);
        signGroup.add(stilt);
      }
    }
    batchGroupMeshesByMaterial(signGroup, { trackGeo, disposeSourceGeos: false });
    group.add(signGroup);
  }

  // -------------------------------------------------------------------------
  // 8. Khlong Toei Industrial Port: 42m Red-White Gantry Cranes & Shipping Containers
  // -------------------------------------------------------------------------
  const portCranes: Array<{ x: number; z: number; yaw: number }> = [
    { x: -910, z: 700, yaw: 0 },
    { x: -1310, z: 900, yaw: Math.PI * 0.5 },
  ];
  for (const cr of portCranes) {
    if (cr.x < minWX || cr.x >= maxWX || cr.z < minWZ || cr.z >= maxWZ) continue;
    const cg = new THREE.Group();
    cg.position.set(cr.x - x0, 0, cr.z - z0);
    cg.rotation.y = cr.yaw;
    for (const sx of [-5.5, 5.5] as const) {
      for (const sz of [-5.5, 5.5] as const) {
        const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 34, 1.1)), portRedMat);
        leg.position.set(sx, 17, sz);
        cg.add(leg);
      }
      const tie = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.0, 1.0, 12.2)), portWhiteMat);
      tie.position.set(sx, 22, 0);
      cg.add(tie);
    }
    const boom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(46, 2.2, 3.2)), portRedMat);
    boom.position.set(6, 33.5, 0);
    const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 3.4, 3.8)), portWhiteMat);
    cabin.position.set(0, 35.8, 0);
    const apex = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 8.5, 1.6)), portWhiteMat);
    apex.position.set(0, 39.2, 0);
    cg.add(boom, cabin, apex);
    batchGroupMeshesByMaterial(cg, { trackGeo, disposeSourceGeos: false });
    group.add(cg);
  }

  // Stacked corrugated shipping container yards inside Khlong Toei port blocks
  const containerStacks: Array<{ x: number; z: number; yaw: number }> = [
    { x: -1100, z: 700, yaw: 0 },
    { x: -910, z: 900, yaw: Math.PI / 2 },
    { x: -1100, z: 1100, yaw: 0 },
  ];
  for (let si = 0; si < containerStacks.length; si++) {
    const yard = containerStacks[si];
    if (yard.x < minWX || yard.x >= maxWX || yard.z < minWZ || yard.z >= maxWZ) continue;
    const yg = new THREE.Group();
    yg.position.set(yard.x - x0, 0, yard.z - z0);
    yg.rotation.y = yard.yaw;
    const cGeo = trackGeo(new THREE.BoxGeometry(12.2, 2.9, 2.6));
    for (let row = -1; row <= 1; row++) {
      for (let col = -1; col <= 1; col++) {
        const layers = 1 + ((si + Math.abs(row * 3 + col)) % 3);
        for (let lv = 0; lv < layers; lv++) {
          const mat = containerColors[(si + row + col + lv + 8) % containerColors.length];
          const box = new THREE.Mesh(cGeo, mat);
          box.position.set(col * 13.4, 1.45 + lv * 2.92, row * 3.4);
          yg.add(box);
        }
      }
    }
    batchGroupMeshesByMaterial(yg, { trackGeo, disposeSourceGeos: false });
    group.add(yg);
  }
}
