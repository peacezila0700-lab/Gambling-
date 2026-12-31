import * as THREE from 'three';
import { HANDCRAFTED_SPLINE_ROADS } from './handcraftedRoads';
import { SharedWorldMaterials } from './gtaAtmosphere';
import { CHUNK_SIZE_M } from './megaWorldCore';
import { getWeatheredCurbTexture } from './worldTextureAtlas';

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
    weatheredCurbMat,
  } = getSharedRoadMats();

  // -------------------------------------------------------------------------
  // 1. Handcrafted Curved Spline Roads (Chao Phraya S-Curve + Touge Pass)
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

    let vBase = 0;
    let lBase = 0;
    let dBase = 0;
    const hw = road.halfWidth;
    const isWideMultiLane = hw >= 7.0;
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
      const ay = a.y + 0.14;
      const by = b.y + 0.14;

      // Asphalt ribbon quad (2 triangles)
      segPositions.push(
        ax - a.nx * hw, ay, az - a.nz * hw,
        ax + a.nx * hw, ay, az + a.nz * hw,
        bx - b.nx * hw, by, bz - b.nz * hw,
        bx + b.nx * hw, by, bz + b.nz * hw
      );
      segNormals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      const va = a.distAlongM / 12;
      const vb = b.distAlongM / 12;
      segUvs.push(0, va, 1, va, 0, vb, 1, vb);
      segIndices.push(vBase, vBase + 2, vBase + 1, vBase + 1, vBase + 2, vBase + 3);
      vBase += 4;

      // Center yellow divider strip
      const lw = 0.22;
      linePositions.push(
        ax - a.nx * lw, ay + 0.03, az - a.nz * lw,
        ax + a.nx * lw, ay + 0.03, az + a.nz * lw,
        bx - b.nx * lw, by + 0.03, bz - b.nz * lw,
        bx + b.nx * lw, by + 0.03, bz + b.nz * lw
      );
      lineNormals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      lineUvs.push(0, 0, 1, 0, 0, 1, 1, 1);
      lineIndices.push(lBase, lBase + 2, lBase + 1, lBase + 1, lBase + 2, lBase + 3);
      lBase += 4;

      // Dashed white lane dividers on wide curved urban expressways
      if (isWideMultiLane && i % 2 === 0) {
        const dlw = 0.11;
        for (const side of [-1, 1] as const) {
          const laneOff = side * (hw * 0.5);
          dashPositions.push(
            ax + a.nx * (laneOff - dlw), ay + 0.032, az + a.nz * (laneOff - dlw),
            ax + a.nx * (laneOff + dlw), ay + 0.032, az + a.nz * (laneOff + dlw),
            bx + b.nx * (laneOff - dlw), by + 0.032, bz + b.nz * (laneOff - dlw),
            bx + b.nx * (laneOff + dlw), by + 0.032, bz + b.nz * (laneOff + dlw)
          );
          dashNormals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
          dashUvs.push(0, 0, 1, 0, 0, 1, 1, 1);
          dashIndices.push(dBase, dBase + 2, dBase + 1, dBase + 1, dBase + 2, dBase + 3);
          dBase += 4;
        }
      }

      // Guardrail posts + Armco ribbon + night cat's-eye studs every 2 segments
      if (road.guardrails && i % 2 === 0) {
        const yaw = Math.atan2(b.x - a.x, b.z - a.z);
        const segLen = Math.hypot(b.x - a.x, b.z - a.z) * 2.05;
        for (const side of [-1, 1] as const) {
          const rx = midX + a.nx * side * (hw + 0.35) - x0;
          const rz = midZ + a.nz * side * (hw + 0.35) - z0;
          const ry = (a.y + b.y) * 0.5 + 0.65;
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
        stud.position.set(midX - x0, (a.y + b.y) * 0.5 + 0.19, midZ - z0);
        stud.rotation.y = yaw;
        group.add(stud);
      }

      // Solid earth/concrete embankment skirt beneath elevated mountain Touge segments so road never floats!
      if (road.isMountainTouge && a.y > 0.8 && i % 3 === 0) {
        const pierH = Math.max(1.5, a.y);
        const pier = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(hw * 1.9, pierH, 8.5)),
          mats.viaductConcrete
        );
        pier.position.set(ax, pierH * 0.5, az);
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
  // 3. Yaowarat Night Street (Kamurocho / Yakuza Dense Neon Corridor at x=200, z=-180..-20)
  // -------------------------------------------------------------------------
  if (minWX <= 220 && maxWX >= 180 && minWZ <= 0 && maxWZ >= -200) {
    const yaowaratSigns = [
      { t: 'เยาวราช 耀華力', bg: '#7f1d1d', fg: '#fef08a', bd: '#ef4444' },
      { t: 'ราชาหูฉลาม', bg: '#1e1b4b', fg: '#67e8f9', bd: '#38bdf8' },
      { t: 'ก๋วยจั๊บอ้วน', bg: '#450a0a', fg: '#fed7aa', bd: '#f97316' },
      { t: 'ทองแท้ 96.5%', bg: '#422006', fg: '#fde047', bd: '#facc15' },
      { t: 'บะหมี่มังกร', bg: '#3b0764', fg: '#f9a8d4', bd: '#ec4899' },
    ];
    for (let i = 0; i < 6; i++) {
      const wz = -170 + i * 30;
      if (wz < minWZ || wz >= maxWZ) continue;
      // Overhead steel gate + hanging neon sign + flanking red lanterns
      const g = new THREE.Group();
      g.position.set(200 - x0, 0, wz - z0);
      for (const s of [-1, 1] as const) {
        const p = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 7.6, 0.32)), blackCurbMat);
        p.position.set(s * 10.6, 3.8, 0);
        g.add(p);
        // Hanging red Chinese lantern
        const lant = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.42, 10, 8)), redLanternMat);
        lant.position.set(s * 7.8, 5.5, 0);
        lant.scale.set(1, 1.3, 1);
        g.add(lant);
      }
      const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(21.6, 0.32, 0.32)), redCurbMat);
      beam.position.set(0, 7.1, 0);
      g.add(beam);
      const sd = yaowaratSigns[i % yaowaratSigns.length];
      const mat = getNeonSignMat(sd.t, sd.bg, sd.fg, sd.bd);
      const board = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 2.2, 0.26)), mat);
      board.position.set(0, 7.15, 0);
      g.add(board);
      group.add(g);
    }
    addZebraCrosswalk(200, -18, 19, 0);
  }

  // -------------------------------------------------------------------------
  // 4. Thonglor–Ekkamai Nightlife Strip Arch (x=200, z=140..220)
  // -------------------------------------------------------------------------
  if (minWX <= 220 && maxWX >= 180 && minWZ <= 240 && maxWZ >= 120) {
    addGantrySign(200, 148, 23.0, 0, 'ทองหล่อ · เอกมัย STRIP', 'VALET • CLUBS • CAR MEET', '#4c1d95');
    addZebraCrosswalk(200, 142, 19, 0);
    for (let wz = 156; wz <= 212; wz += 14) {
      if (wz < minWZ || wz >= maxWZ) continue;
      for (const side of [-1, 1] as const) {
        const b = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 1.05, 8)), violetGlow);
        b.position.set(200 + side * 10.6 - x0, 0.65, wz - z0);
        group.add(b);
      }
    }
  }
}
