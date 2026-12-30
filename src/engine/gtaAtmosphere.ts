import * as THREE from 'three';
import { WeatherType } from '../types/game';
import { assetLibrary } from './assetLibrary';
import {
  RenderingPipelineCapabilities,
  getPipelineCapabilities,
  resolveWetRoadParams,
  solveAtmosphereState,
} from './atmosphereSolver';
import {
  InteriorMappingController,
  WetAsphaltController,
  applyInteriorMappingShader,
  applyWetAsphaltShader,
} from './realisticShaders';

/**
 * GTA-Style Natural Daylight PBR Atmosphere, Sky Dome with Procedural Cumulus Clouds,
 * Dynamic Texel-Snapped Sun Shadow Tracker, and High-Resolution Real PBR + Architectural Material Library.
 */

export interface SharedWorldMaterials {
  asphaltCity: THREE.MeshStandardMaterial;
  asphaltHighway: THREE.MeshStandardMaterial;
  lateriteGravel: THREE.MeshStandardMaterial;
  plazaConcrete: THREE.MeshStandardMaterial;
  sidewalkConcrete: THREE.MeshStandardMaterial;
  viaductConcrete: THREE.MeshStandardMaterial;
  jerseyBarrier: THREE.MeshStandardMaterial;
  curbStone: THREE.MeshStandardMaterial;
  lineWhite: THREE.MeshStandardMaterial;
  lineYellow: THREE.MeshStandardMaterial;
  terrainVertexMat: THREE.MeshStandardMaterial;
  oceanMat: THREE.MeshStandardMaterial;
  glassTowers: THREE.MeshPhysicalMaterial[];
  concreteWalls: THREE.MeshStandardMaterial[];
  suburbWalls: THREE.MeshStandardMaterial[];
  roofTiles: THREE.MeshStandardMaterial[];
  // World-metropolis architectural variety materials
  artDecoLimestone: THREE.MeshStandardMaterial;
  terracottaFacade: THREE.MeshStandardMaterial;
  marbleCivic: THREE.MeshStandardMaterial;
  architecturalGlass: THREE.MeshPhysicalMaterial;
  aircraftWhite: THREE.MeshStandardMaterial;
  copperDome: THREE.MeshStandardMaterial;
  goldAccent: THREE.MeshStandardMaterial;
  timberEaves: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  parkGrass: THREE.MeshStandardMaterial;
  fountainWater: THREE.MeshPhysicalMaterial;
  bridgePylonGold: THREE.MeshStandardMaterial;
  bridgePylonWhite: THREE.MeshStandardMaterial;
  bridgeCableMat: THREE.MeshStandardMaterial;
  marinaBoardwalk: THREE.MeshStandardMaterial;
  shophouseWalls: THREE.MeshStandardMaterial[];
  awningMats: THREE.MeshStandardMaterial[];
  billboardMats: THREE.MeshStandardMaterial[];
  btsTrainMat: THREE.MeshStandardMaterial;
  trunkBark: THREE.MeshStandardMaterial;
  foliageCanopy: THREE.MeshStandardMaterial;
  palmFrond: THREE.MeshStandardMaterial;
  steelPole: THREE.MeshStandardMaterial;
  lampBulb: THREE.MeshStandardMaterial;
  tollCanopyMat: THREE.MeshStandardMaterial;
  tollSignMat: THREE.MeshStandardMaterial;
  signStopMat: THREE.MeshStandardMaterial;
  signWarnMat: THREE.MeshStandardMaterial;
  signStreetMat: THREE.MeshStandardMaterial;
  barrierArmMat: THREE.MeshStandardMaterial;
  signalRed: THREE.MeshStandardMaterial;
  signalYellow: THREE.MeshStandardMaterial;
  signalGreen: THREE.MeshStandardMaterial;
  signalHousing: THREE.MeshStandardMaterial;
  updateWater: (
    nowSec: number,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    skyColor: THREE.Color,
    nightFactor: number,
    windStrength?: number
  ) => void;
  updateWetRoads: (wetness: number) => void;
  dispose: () => void;
}

function makeAsphaltTexture(isHighway: boolean, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isHighway ? '#191d24' : '#1e232c';
  ctx.fillRect(0, 0, 512, 512);

  // Isotropic random aggregate bitumen grain (rich dark Thai charcoal asphalt)
  let seed = isHighway ? 918731 : 482719;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) | 0;
    return ((seed >>> 0) / 4294967296);
  };
  for (let i = 0; i < 20000; i++) {
    const x = Math.floor(rand() * 512);
    const y = Math.floor(rand() * 512);
    const v = (isHighway ? 24 : 30) + Math.floor((rand() - 0.5) * 18);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    ctx.fillRect(x, y, rand() < 0.3 ? 2 : 1, 1);
  }

  // Soft realistic tire-polish wheel tracks along lane centers
  const trackGradL = ctx.createLinearGradient(74, 0, 174, 0);
  trackGradL.addColorStop(0, 'rgba(18, 22, 28, 0)');
  trackGradL.addColorStop(0.5, 'rgba(18, 22, 28, 0.28)');
  trackGradL.addColorStop(1, 'rgba(18, 22, 28, 0)');
  ctx.fillStyle = trackGradL;
  ctx.fillRect(74, 0, 100, 512);

  const trackGradR = ctx.createLinearGradient(338, 0, 438, 0);
  trackGradR.addColorStop(0, 'rgba(18, 22, 28, 0)');
  trackGradR.addColorStop(0.5, 'rgba(18, 22, 28, 0.28)');
  trackGradR.addColorStop(1, 'rgba(18, 22, 28, 0)');
  ctx.fillStyle = trackGradR;
  ctx.fillRect(338, 0, 100, 512);

  // Subtle weathered tar seam hairline
  ctx.strokeStyle = 'rgba(14, 17, 22, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(254, 0);
  ctx.bezierCurveTo(248, 160, 262, 340, 254, 512);
  ctx.stroke();

  if (isHighway) {
    ctx.fillStyle = 'rgba(16, 20, 26, 0.34)';
    ctx.fillRect(0, 254, 512, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function makeCurtainWallTextures(
  baseHex: string,
  glassHex: string,
  mullionHex: string,
  litColor: string,
  seed: number,
  maxAniso: number
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const S = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bCtx = bumpCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = 512;
  emCanvas.height = 512;
  const eCtx = emCanvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#e5e5e5'; // Raised aluminum mullions & floor spandrels
  bCtx.fillRect(0, 0, 512, 512);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 512, 512);

  const cols = 10;
  const rows = 14;
  const cellW = S / cols;
  const cellH = S / rows;

  for (let r = 0; r < rows; r++) {
    const ry = r * cellH;
    // Structural spandrel slab band + subtle underside shadow (architectural floor-plate depth)
    const spandrelH = Math.round(cellH * 0.24);
    ctx.fillStyle = mullionHex;
    ctx.fillRect(0, ry, S, spandrelH);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
    ctx.fillRect(0, ry + spandrelH - 4, S, 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(0, ry, S, 3);

    bCtx.fillStyle = '#ffffff';
    bCtx.fillRect(0, (ry / S) * 512, 512, (spandrelH / S) * 512);

    for (let c = 0; c < cols; c++) {
      const h = ((r * 37 + c * 19 + seed * 53) % 100) / 100;
      const gx = c * cellW + 5;
      const gy = ry + spandrelH + 3;
      const gw = cellW - 10;
      const gh = cellH - spandrelH - 6;

      // Sky-to-ground gradient reflection inside each architectural glass pane
      const grad = ctx.createLinearGradient(gx, gy, gx + gw * 0.35, gy + gh);
      if (h > 0.74) {
        grad.addColorStop(0, glassHex);
        grad.addColorStop(0.55, litColor);
        grad.addColorStop(1, glassHex);
        eCtx.fillStyle = litColor;
        eCtx.fillRect((gx / S) * 512 + 1, (gy / S) * 512 + 1, (gw / S) * 512 - 2, (gh / S) * 512 - 2);
      } else if (h > 0.38) {
        grad.addColorStop(0, glassHex);
        grad.addColorStop(0.65, baseHex);
        grad.addColorStop(1, '#101826');
      } else {
        grad.addColorStop(0, '#3a556e');
        grad.addColorStop(0.5, glassHex);
        grad.addColorStop(1, baseHex);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(gx, gy, gw, gh);

      // Subtle interior Venetian blinds or ceiling office strip depth (breaks up flat glass!)
      if (h > 0.22 && h < 0.68) {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.12)';
        const blindH = gh * (0.22 + (h - 0.22) * 0.65);
        ctx.fillRect(gx + 2, gy + 2, gw - 4, blindH);
      }
      if (h > 0.78) {
        ctx.fillStyle = 'rgba(255, 250, 235, 0.45)';
        ctx.fillRect(gx + gw * 0.18, gy + 4, gw * 0.64, 4);
      }

      // Crisp diagonal sky reflection sheen
      ctx.fillStyle = 'rgba(224, 242, 254, 0.14)';
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + gw * 0.72, gy);
      ctx.lineTo(gx + gw * 0.28, gy + gh * 0.58);
      ctx.lineTo(gx, gy + gh * 0.58);
      ctx.closePath();
      ctx.fill();

      // Thin dark aluminum window gasket frame
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.42)';
      ctx.lineWidth = 2;
      ctx.strokeRect(gx, gy, gw, gh);

      // Recessed window pane in bump map so sunlight catches real 3D mullion relief
      bCtx.fillStyle = '#383838';
      bCtx.fillRect((gx / S) * 512, (gy / S) * 512, (gw / S) * 512, (gh / S) * 512);
    }
  }

  const configure = (c: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 2);
    tex.anisotropy = Math.min(8, maxAniso);
    return tex;
  };

  return {
    map: configure(canvas, true),
    bumpMap: configure(bumpCanvas, false),
    emissiveMap: configure(emCanvas, true),
  };
}

function makeMasonryBumpTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const rowH = 256 / rows;
  ctx.strokeStyle = '#606060';
  ctx.lineWidth = 3;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
    const offset = (r % 2) * 32;
    for (let x = offset; x < 256; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + rowH);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = Math.min(4, maxAniso);
  return tex;
}

function makeStoneFacadeTexture(
  stoneHex: string,
  bandHex: string,
  windowHex: string,
  maxAniso: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = stoneHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle horizontal ashlar stone bands & cornice shadows
  const rows = 8;
  const cols = 6;
  const rowH = 512 / rows;
  const colW = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    ctx.fillStyle = bandHex;
    ctx.fillRect(0, y, 512, 6);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.fillRect(0, y + 6, 512, 3);
    for (let c = 0; c < cols; c++) {
      const wx = c * colW + 14;
      const wy = y + 14;
      const ww = colW - 28;
      const wh = rowH - 22;
      // Recessed window frame + tinted glass
      ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
      ctx.fillStyle = windowHex;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = 'rgba(219, 234, 254, 0.22)';
      ctx.fillRect(wx + 2, wy + 2, ww * 0.42, wh * 0.42);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 3);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function makeBillboardTexture(
  bgA: string,
  bgB: string,
  title: string,
  sub: string,
  accent: string,
  maxAniso: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, bgA);
  grad.addColorStop(1, bgB);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 236);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px Prompt, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 120);
  ctx.fillStyle = accent;
  ctx.font = 'bold 28px "JetBrains Mono", sans-serif';
  ctx.fillText(sub, 256, 182);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function makeCleanMarbleTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e4dfd6';
  ctx.fillRect(0, 0, 512, 512);
  // Subtle natural travertine veining & stone block joints (ZERO office windows!)
  for (let i = 0; i < 42; i++) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(176, 168, 155, 0.24)' : 'rgba(255, 252, 245, 0.32)';
    ctx.lineWidth = 2 + (i % 4);
    ctx.beginPath();
    const y0 = (i * 29) % 512;
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(170, y0 + ((i % 5) - 2) * 14, 340, y0 - ((i % 3) - 1) * 18, 512, y0 + 6);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(130, 122, 110, 0.16)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 512; p += 128) {
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function makeTollGantrySignTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#065f46';
  ctx.fillRect(0, 0, 1024, 192);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 1004, 172);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px Prompt, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ทางด่วนพิเศษ  ·  TOLLWAY  ·  EASY PASS', 512, 74);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 30px "JetBrains Mono", monospace';
  ctx.fillText('CBD  ·  MOTORWAY RING  ·  AIRPORT  ·  COASTAL LOOP', 512, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function makeStopSignTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('STOP', 128, 114);
  ctx.font = 'bold 34px Prompt, sans-serif';
  ctx.fillText('หยุด', 128, 166);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAniso);
  return tex;
}

function makeCrosswalkWarnSignTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 12;
  ctx.strokeRect(14, 14, 228, 228);
  // Crisp pedestrian silhouette + zebra stripes
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(128, 72, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 94);
  ctx.lineTo(122, 146);
  ctx.moveTo(96, 122);
  ctx.lineTo(126, 106);
  ctx.lineTo(160, 128);
  ctx.moveTo(122, 146);
  ctx.lineTo(96, 192);
  ctx.moveTo(122, 146);
  ctx.lineTo(154, 190);
  ctx.stroke();
  for (let sx = 64; sx <= 192; sx += 32) {
    ctx.fillRect(sx - 8, 206, 16, 12);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAniso);
  return tex;
}

function makeStreetBladeSignTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#15803d';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 36px Prompt, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ถ. สุขุมวิท · SUKHUMVIT RD', 256, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAniso);
  return tex;
}

function makeSidewalkTexture(maxAniso: number): THREE.CanvasTexture {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#9b968d';
  ctx.fillRect(0, 0, S, S);
  let swSeed = 314159;
  const swRand = () => {
    swSeed = (swSeed * 1664525 + 1013904223) | 0;
    return ((swSeed >>> 0) / 4294967296);
  };
  // Subtle alternating granite/concrete Bangkok paver tiles (8x8 grid)
  const tile = S / 8;
  for (let ty = 0; ty < 8; ty++) {
    for (let tx = 0; tx < 8; tx++) {
      const shade = 148 + Math.floor((swRand() - 0.5) * 18);
      const warm = Math.floor((swRand() - 0.5) * 6);
      ctx.fillStyle = `rgb(${shade + warm},${shade + warm - 3},${shade - 6})`;
      ctx.fillRect(tx * tile + 2, ty * tile + 2, tile - 4, tile - 4);
      // Soft top-left bevel highlight + bottom-right micro shadow
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(tx * tile + 2, ty * tile + 2, tile - 4, 2);
      ctx.fillRect(tx * tile + 2, ty * tile + 2, 2, tile - 4);
      ctx.fillStyle = 'rgba(20,24,30,0.16)';
      ctx.fillRect(tx * tile + 2, (ty + 1) * tile - 4, tile - 4, 2);
    }
  }
  // Fine stone aggregate speckle
  for (let i = 0; i < 6500; i++) {
    const x = Math.floor(swRand() * S);
    const y = Math.floor(swRand() * S);
    const v = 135 + Math.floor((swRand() - 0.5) * 32);
    ctx.fillStyle = `rgba(${v},${v - 2},${v - 6},0.45)`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Crisp dark mortar joints
  ctx.strokeStyle = 'rgba(54, 52, 48, 0.52)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= S; i += tile) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, S);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(S, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function makeLateriteGravelTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = 512;
  bCanvas.height = 512;
  const bCtx = bCanvas.getContext('2d')!;

  // Rich Thai red-ochre compacted laterite earth base
  ctx.fillStyle = '#9f4e2a';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);

  // Subtle loose dusty shoulder & twin compacted tire ruts
  ctx.fillStyle = 'rgba(196, 114, 62, 0.28)';
  ctx.fillRect(0, 0, 54, 512);
  ctx.fillRect(458, 0, 54, 512);
  ctx.fillStyle = 'rgba(94, 41, 18, 0.34)';
  ctx.fillRect(118, 0, 68, 512);
  ctx.fillRect(326, 0, 68, 512);
  bCtx.fillStyle = '#5a5a5a';
  bCtx.fillRect(122, 0, 60, 512);
  bCtx.fillRect(330, 0, 60, 512);

  // Coarse gravel stones, ironstone pebbles, and sand mottling (isotropic PRNG)
  let latSeed = 771239;
  const latRand = () => {
    latSeed = (latSeed * 1664525 + 1013904223) | 0;
    return ((latSeed >>> 0) / 4294967296);
  };
  for (let i = 0; i < 14000; i++) {
    const x = Math.floor(latRand() * 512);
    const y = Math.floor(latRand() * 512);
    const sz = latRand() < 0.16 ? 3 : 2;
    const tone = Math.floor(latRand() * 5);
    if (tone === 0) {
      ctx.fillStyle = '#c97442';
      bCtx.fillStyle = '#dcdcdc';
    } else if (tone === 1) {
      ctx.fillStyle = '#753318';
      bCtx.fillStyle = '#484848';
    } else if (tone === 2) {
      ctx.fillStyle = '#b45c32';
      bCtx.fillStyle = '#b0b0b0';
    } else {
      ctx.fillStyle = '#8d4122';
      bCtx.fillStyle = '#909090';
    }
    ctx.fillRect(x, y, sz, sz);
    bCtx.fillRect(x, y, sz, sz);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = Math.min(8, maxAniso);

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = Math.min(8, maxAniso);
  return { map, bumpMap };
}

function makeTerrainDetailTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = 512;
  bCanvas.height = 512;
  const bCtx = bCanvas.getContext('2d')!;

  // Mid-high neutral organic earth/turf base (ZERO square grid seams — eliminates Minecraft grass artifacts!)
  ctx.fillStyle = '#e8e6e1';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#848484';
  bCtx.fillRect(0, 0, 512, 512);

  // Soft natural multi-scale soil/grass organic noise clouds (no straight grid lines)
  for (let i = 0; i < 420; i++) {
    const x = (i * 151) % 512;
    const y = (i * 271) % 512;
    const rad = 16 + (i % 34);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(130,126,118,0.14)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Organic multi-scale stone/turf/soil mottling (survives mipmapping cleanly)
  for (let i = 0; i < 620; i++) {
    const x = (i * 137) % 512;
    const y = (i * 293) % 512;
    const rad = 10 + (i % 24);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(115,108,98,0.26)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
    bCtx.fillStyle = i % 2 === 0 ? 'rgba(230,230,230,0.28)' : 'rgba(42,42,42,0.28)';
    bCtx.beginPath();
    bCtx.arc(x, y, rad * 0.85, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Isotropic hash-based natural earth/grass/pebble grain (zero diagonal lattice striping on hillsides!)
  let rngState = 133791;
  const nextRand = () => {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 4294967296;
  };
  for (let i = 0; i < 6500; i++) {
    const x = nextRand() * 512;
    const y = nextRand() * 512;
    const r = 1.2 + nextRand() * 3.8;
    const tone = 165 + Math.floor(nextRand() * 68);
    ctx.fillStyle = `rgba(${tone},${tone - 1},${tone - 5},0.32)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    const bv = 92 + Math.floor(nextRand() * 72);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.34)`;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = Math.min(8, maxAniso);

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = Math.min(8, maxAniso);
  return { map, bumpMap };
}

function makePlazaConcreteTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = 512;
  bCanvas.height = 512;
  const bCtx = bCanvas.getContext('2d')!;

  ctx.fillStyle = '#565d67';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(0, 0, 512, 512);

  let pzSeed = 271828;
  const pzRand = () => {
    pzSeed = (pzSeed * 1664525 + 1013904223) | 0;
    return ((pzSeed >>> 0) / 4294967296);
  };
  // Architectural alternating dark slate-granite courtyard paving tiles (4x4 slabs)
  const slab = 128;
  for (let ty = 0; ty < 4; ty++) {
    for (let tx = 0; tx < 4; tx++) {
      const shade = 92 + ((tx + ty) % 2 === 0 ? 10 : -4) + Math.floor((pzRand() - 0.5) * 14);
      ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 9})`;
      ctx.fillRect(tx * slab + 2, ty * slab + 2, slab - 4, slab - 4);
      // Subtle inset inner border for crafted stone courtyard feel
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 2;
      ctx.strokeRect(tx * slab + 10, ty * slab + 10, slab - 20, slab - 20);
    }
  }
  for (let i = 0; i < 9500; i++) {
    const x = Math.floor(pzRand() * 512);
    const y = Math.floor(pzRand() * 512);
    const v = 86 + Math.floor((pzRand() - 0.5) * 28);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 6},0.48)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp recessed courtyard expansion joints
  ctx.strokeStyle = '#333942';
  ctx.lineWidth = 4;
  bCtx.strokeStyle = '#424242';
  bCtx.lineWidth = 5;
  for (let p = 0; p <= 512; p += slab) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(p, 0);
    bCtx.lineTo(p, 512);
    bCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(0, p);
    bCtx.lineTo(512, p);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = Math.min(8, maxAniso);

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = Math.min(8, maxAniso);
  return { map, bumpMap };
}

function makeTurfGrassTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  // Rich natural tropical olive-emerald turf (eliminates plastic neon-green planter blocks!)
  ctx.fillStyle = '#2d5832';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = (i * 79) % 256;
    const y = (i * 151) % 256;
    const rad = 6 + (i % 14);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(32, 68, 36, 0.38)' : 'rgba(72, 108, 52, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  let tfSeed = 551199;
  const tfRand = () => {
    tfSeed = (tfSeed * 1664525 + 1013904223) | 0;
    return ((tfSeed >>> 0) / 4294967296);
  };
  for (let i = 0; i < 6500; i++) {
    const x = Math.floor(tfRand() * 256);
    const y = Math.floor(tfRand() * 256);
    const g = 74 + Math.floor((tfRand() - 0.5) * 34);
    ctx.fillStyle = `rgb(${Math.floor(g * 0.56)},${g},${Math.floor(g * 0.44)})`;
    ctx.fillRect(x, y, 2, 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

/** Weathered ringed tropical palm & tree bark albedo + bump texture. */
function makePalmBarkTextures(maxAniso: number): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = 256;
  bCanvas.height = 512;
  const bCtx = bCanvas.getContext('2d')!;

  ctx.fillStyle = '#6f5e50';
  ctx.fillRect(0, 0, 256, 512);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, 256, 512);

  // Organic fibrous vertical streaks
  for (let i = 0; i < 900; i++) {
    const x = (i * 37) % 256;
    const y = (i * 97) % 512;
    const h = 14 + (i % 28);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(68, 52, 40, 0.35)' : 'rgba(148, 134, 118, 0.25)';
    ctx.fillRect(x, y, 2, h);
    bCtx.fillStyle = i % 2 === 0 ? '#5a5a5a' : '#b8b8b8';
    bCtx.fillRect(x, y, 2, h);
  }

  // Horizontal palm trunk growth rings / leaf scars
  for (let y = 12; y < 512; y += 22) {
    ctx.fillStyle = 'rgba(46, 36, 28, 0.52)';
    ctx.fillRect(0, y, 256, 4);
    ctx.fillStyle = 'rgba(164, 150, 134, 0.34)';
    ctx.fillRect(0, y + 4, 256, 3);
    bCtx.fillStyle = '#2e2e2e';
    bCtx.fillRect(0, y, 256, 4);
    bCtx.fillStyle = '#dcdcdc';
    bCtx.fillRect(0, y + 4, 256, 4);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 2);
  map.anisotropy = Math.min(8, maxAniso);

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, 2);
  bumpMap.anisotropy = Math.min(8, maxAniso);
  return { map, bumpMap };
}

/** Alpha-cutout feathered tropical palm frond texture (woody central stem + realistic individual leaflets!). */
function makePalmFrondTexture(maxAniso: number): THREE.CanvasTexture {
  const W = 256;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  const cx = W / 2;
  // Lush overlapping tropical lance-shaped leaflets (thick enough to read cleanly at 10-80m without skeletal gaps)
  const numPairs = 34;
  for (let i = 0; i < numPairs; i++) {
    const t = i / (numPairs - 1); // 0 = base near trunk, 1 = tip
    const y = H * (0.97 - t * 0.93);
    const span = Math.sin(Math.pow(t, 0.66) * Math.PI) * (W * 0.49);
    if (span < 10) continue;

    for (const side of [-1, 1] as const) {
      const shade = 74 + ((i * 19 + (side > 0 ? 13 : 0)) % 36);
      const r = Math.round(shade * 0.44);
      const g = Math.round(shade * 1.06);
      const b = Math.round(shade * 0.36);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.beginPath();
      ctx.moveTo(cx, y + 6);
      ctx.quadraticCurveTo(cx + side * span * 0.48, y - 16, cx + side * span, y - 24 - t * 14);
      ctx.quadraticCurveTo(cx + side * span * 0.56, y + 4, cx, y - 7);
      ctx.closePath();
      ctx.fill();

      // Secondary shaded lower sub-blade for layered tropical depth
      ctx.fillStyle = `rgba(${Math.round(r * 0.72)},${Math.round(g * 0.78)},${Math.round(b * 0.72)},0.75)`;
      ctx.beginPath();
      ctx.moveTo(cx, y + 3);
      ctx.quadraticCurveTo(cx + side * span * 0.42, y - 6, cx + side * span * 0.86, y - 12 - t * 10);
      ctx.quadraticCurveTo(cx + side * span * 0.45, y + 7, cx, y - 1);
      ctx.closePath();
      ctx.fill();

      // Sunlit center leaflet vein highlight
      ctx.strokeStyle = 'rgba(154, 196, 98, 0.52)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.lineTo(cx + side * span * 0.86, y - 19 - t * 12);
      ctx.stroke();
    }
  }

  // Woody olive-brown central rachis stem tapering to tip
  const stemGrad = ctx.createLinearGradient(0, H, 0, 0);
  stemGrad.addColorStop(0, '#5a6a30');
  stemGrad.addColorStop(1, '#366026');
  ctx.fillStyle = stemGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 7, H);
  ctx.lineTo(cx + 7, H);
  ctx.lineTo(cx + 2, 12);
  ctx.lineTo(cx - 2, 12);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

export function createSharedWorldMaterials(maxAniso: number): SharedWorldMaterials {
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const cityAsphaltTex = trackTex(makeAsphaltTexture(false, maxAniso));
  const hwAsphaltTex = trackTex(makeAsphaltTexture(true, maxAniso));
  const sidewalkTex = trackTex(makeSidewalkTexture(maxAniso));
  const lateriteSet = makeLateriteGravelTextures(maxAniso);
  trackTex(lateriteSet.map);
  trackTex(lateriteSet.bumpMap);
  const terrainDetailSet = makeTerrainDetailTextures(maxAniso);
  trackTex(terrainDetailSet.map);
  trackTex(terrainDetailSet.bumpMap);
  const plazaConcreteSet = makePlazaConcreteTextures(maxAniso);
  trackTex(plazaConcreteSet.map);
  trackTex(plazaConcreteSet.bumpMap);
  const turfGrassTex = trackTex(makeTurfGrassTexture(maxAniso));
  const palmBarkSet = makePalmBarkTextures(maxAniso);
  trackTex(palmBarkSet.map);
  trackTex(palmBarkSet.bumpMap);
  const palmFrondTex = trackTex(makePalmFrondTexture(maxAniso));
  const tollSignTex = trackTex(makeTollGantrySignTexture(maxAniso));
  const cleanMarbleTex = trackTex(makeCleanMarbleTexture(maxAniso));
  const stopSignTex = trackTex(makeStopSignTexture(maxAniso));
  const warnSignTex = trackTex(makeCrosswalkWarnSignTexture(maxAniso));
  const streetSignTex = trackTex(makeStreetBladeSignTexture(maxAniso));
  const masonryBumpTex = trackTex(makeMasonryBumpTexture(maxAniso));

  // Real ocean & Chao Phraya river normal map hosted in /public/assets/textures/waternormals.jpg
  const waterNormalTex = trackTex(
    new THREE.TextureLoader().load('./assets/textures/waternormals.jpg', (t) => {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1, 1);
      t.needsUpdate = true;
    })
  );
  waterNormalTex.wrapS = THREE.RepeatWrapping;
  waterNormalTex.wrapT = THREE.RepeatWrapping;

  const waterUniforms = {
    uWaterTime: { value: 0 },
    uWaterNormalMap: { value: waterNormalTex },
    uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.45).normalize() },
    uSunSpecColor: { value: new THREE.Color(0xfff6dc) },
    uSkyReflectColor: { value: new THREE.Color(0x7cc0ed) },
  };
  const foliageWindUniforms = {
    uWindTime: { value: 0 },
    uWindStrength: { value: 0.25 },
  };

  const oceanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b6b88,
      roughness: 0.14,
      metalness: 0.18,
    })
  );
  oceanMat.customProgramCacheKey = () => 'bkk_fresnel_wave_water_v2';
  oceanMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = waterUniforms.uWaterTime;
    shader.uniforms.uWaterNormalMap = waterUniforms.uWaterNormalMap;
    shader.uniforms.uSunDir = waterUniforms.uSunDir;
    shader.uniforms.uSunSpecColor = waterUniforms.uSunSpecColor;
    shader.uniforms.uSkyReflectColor = waterUniforms.uSkyReflectColor;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWaterWorldPos;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWaterWorldPos;
        uniform float uWaterTime;
        uniform sampler2D uWaterNormalMap;
        uniform vec3 uSunDir;
        uniform vec3 uSunSpecColor;
        uniform vec3 uSkyReflectColor;`
      )
      .replace(
        '#include <opaque_fragment>',
        `
        // Dual-scrolling normal waves + Schlick Fresnel sky reflection + sunlit specular glitter path
        // Injected BEFORE tonemapping, colorspace, and fog_fragment so water blends seamlessly with horizon fog & ACES!
        vec2 wUvA = vWaterWorldPos.xz * 0.014 + vec2(uWaterTime * 0.032, uWaterTime * 0.019);
        vec2 wUvB = vWaterWorldPos.xz * 0.029 - vec2(uWaterTime * 0.022, -uWaterTime * 0.027);
        vec3 nA = texture2D(uWaterNormalMap, wUvA).rgb * 2.0 - 1.0;
        vec3 nB = texture2D(uWaterNormalMap, wUvB).rgb * 2.0 - 1.0;
        vec3 waveN = normalize(vec3((nA.x + nB.x) * 0.34, 1.0, (nA.y + nB.y) * 0.34));

        vec3 viewDir = normalize(cameraPosition - vWaterWorldPos);
        float ndotv = max(dot(waveN, viewDir), 0.0);
        float fresnel = pow(1.0 - ndotv, 3.6);

        // Linear-space turquoise coastal/river ripple tint + sky Fresnel reflection
        float rippleBand = 0.5 + 0.5 * sin(vWaterWorldPos.x * 0.035 + vWaterWorldPos.z * 0.028 + uWaterTime * 1.4);
        vec3 deepCol = vec3(0.008, 0.085, 0.145);
        vec3 shallowCol = vec3(0.018, 0.21, 0.27);
        vec3 waterBase = mix(deepCol, shallowCol, rippleBand * 0.45 + 0.25);

        vec3 reflDir = reflect(-viewDir, waveN);
        float sunSpec = pow(max(dot(reflDir, normalize(uSunDir)), 0.0), 84.0);
        float broadGlint = pow(max(dot(reflDir, normalize(uSunDir)), 0.0), 16.0);

        vec3 waterFinal = mix(waterBase, uSkyReflectColor * 0.65, clamp(fresnel * 0.72 + 0.08, 0.0, 0.84));
        waterFinal += uSunSpecColor * (sunSpec * 1.05 + broadGlint * 0.14);

        outgoingLight = mix(outgoingLight, waterFinal, 0.82);
        #include <opaque_fragment>`
      );
  };

  const towerPalettes: Array<[string, string, string, string]> = [
    ['#1e293b', '#4d769b', '#cbd5e1', '#e0f2fe'], // Silver-Blue Modern Curtain Wall
    ['#2a2623', '#606d78', '#d6d0c6', '#fef3c7'], // Warm Limestone & Slate
    ['#152830', '#38727d', '#94a3b8', '#cffafe'], // Emerald-Cyan Tech Tower
    ['#2d241f', '#736255', '#e2d7c9', '#fde68a'], // Architectural Bronze & Sandstone
    ['#1c1f2e', '#465480', '#b8c4dc', '#dbeafe'], // Deep Cobalt Financial Tower
    ['#242429', '#5a5f6b', '#d4d4d8', '#fce7f3'], // Graphite & Chrome Tower
  ];

  const interiorControllers: InteriorMappingController[] = [];
  const towerInteriorTints = [0xe0f2fe, 0xfef3c7, 0xcffafe, 0xfde68a, 0xdbeafe, 0xfce7f3];
  const glassTowers = towerPalettes.map((pal, idx) => {
    const texSet = makeCurtainWallTextures(pal[0], pal[1], pal[2], pal[3], idx + 1, maxAniso);
    trackTex(texSet.map);
    trackTex(texSet.bumpMap);
    trackTex(texSet.emissiveMap);
    const mat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: texSet.map,
        bumpMap: texSet.bumpMap,
        bumpScale: 0.4,
        emissiveMap: texSet.emissiveMap,
        emissive: 0xffe8b6,
        emissiveIntensity: 0.06,
        roughness: 0.16,
        metalness: 0.52,
        clearcoat: 0.82,
        clearcoatRoughness: 0.1,
      })
    );
    // Wire 3D parallax interior mapping behind recessed curtain-wall mullions!
    interiorControllers.push(
      applyInteriorMappingShader(mat, {
        bayWidth: 3.8 + (idx % 3) * 0.55,
        floorHeight: 3.4 + (idx % 2) * 0.4,
        roomDepth: 3.3,
        emissiveStrength: 1.18,
        tintHex: towerInteriorTints[idx % towerInteriorTints.length],
      })
    );
    return mat;
  });

  const concreteWalls = [0xb3ada3, 0xa29d93, 0xbab4a9, 0x969087].map((hex) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: hex,
        bumpMap: masonryBumpTex,
        bumpScale: 0.22,
        roughness: 0.86,
        metalness: 0.04,
      })
    )
  );

  const suburbWalls = [0xd6cfc3, 0xc9c0b1, 0xc3cbd0, 0xd1c5b6].map((hex) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: hex,
        bumpMap: masonryBumpTex,
        bumpScale: 0.16,
        roughness: 0.8,
        metalness: 0.02,
      })
    )
  );

  const roofTiles = [0x6b3f2b, 0x475569, 0x7c4a32, 0x3b4856].map((hex) =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.72, metalness: 0.08 }))
  );

  const asphaltCity = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5f6875,
      map: cityAsphaltTex,
      roughness: 0.7,
      metalness: 0.1,
      envMapIntensity: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const asphaltHighway = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x565f6b,
      map: hwAsphaltTex,
      roughness: 0.64,
      metalness: 0.11,
      envMapIntensity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const wetAsphaltControllers: WetAsphaltController[] = [
    applyWetAsphaltShader(asphaltCity),
    applyWetAsphaltShader(asphaltHighway),
  ];
  let cachedWetness = 0;
  let cachedShaderTimeSec = 0;
  const lateriteGravel = trackMat(
    new THREE.MeshStandardMaterial({
      map: lateriteSet.map,
      bumpMap: lateriteSet.bumpMap,
      bumpScale: 0.44,
      roughness: 0.93,
      metalness: 0.01,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const plazaConcrete = trackMat(
    new THREE.MeshStandardMaterial({
      map: plazaConcreteSet.map,
      bumpMap: plazaConcreteSet.bumpMap,
      bumpScale: 0.24,
      roughness: 0.86,
      metalness: 0.03,
    })
  );
  const sidewalkConcrete = trackMat(
    new THREE.MeshStandardMaterial({
      map: sidewalkTex,
      bumpMap: masonryBumpTex,
      bumpScale: 0.12,
      roughness: 0.85,
      metalness: 0.02,
    })
  );
  const viaductConcrete = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8b939e, roughness: 0.84, metalness: 0.06 })
  );
  const timberEaves = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8b5e3c, roughness: 0.72, metalness: 0.05 })
  );

  const shophouseWalls = [0xf4e3c1, 0xdbeafe, 0xfde2e4, 0xdcfce7].map((hex) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: hex,
        bumpMap: masonryBumpTex,
        bumpScale: 0.18,
        roughness: 0.8,
        metalness: 0.03,
      })
    )
  );
  const awningMats = [0xdc2626, 0x0284c7, 0x15803d, 0xd97706].map((hex) =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.65, metalness: 0.05 }))
  );
  const billboardDefs: Array<[string, string, string, string, string]> = [
    ['#0f172a', '#1d4ed8', 'SIAM TECH HUB', 'AI · EV · CLOUD CAMPUS', '#38bdf8'],
    ['#450a0a', '#b91c1c', 'GRAND MOTOR SHOW', 'SUPERCAR TUNING EXPO', '#fde047'],
    ['#064e3b', '#047857', 'BANGKOK EXCHANGE', 'SET 50 · GLOBAL MARKETS', '#6ee7b7'],
    ['#3b0764', '#7e22ce', 'LEONIDA MARINA', 'CASINO · YACHTS · VILLAS', '#f0abfc'],
  ];
  const billboardMats = billboardDefs.map(([a, b, t, s, acc]) => {
    const bTex = trackTex(makeBillboardTexture(a, b, t, s, acc, maxAniso));
    return trackMat(
      new THREE.MeshStandardMaterial({
        map: bTex,
        emissiveMap: bTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.55,
        roughness: 0.25,
      })
    );
  });

  // Async-upgrade road, sidewalk, concrete, and wood surfaces with real photo PBR normal+roughness maps!
  const aniso = Math.min(8, maxAniso);
  void assetLibrary.loadPbrMaps('asphalt', 1, 1, aniso).then((pbr) => {
    if (!pbr) return;
    asphaltCity.map = pbr.map;
    asphaltCity.normalMap = pbr.normalMap;
    asphaltCity.normalScale = new THREE.Vector2(0.38, 0.38);
    asphaltCity.roughnessMap = pbr.roughnessMap;
    asphaltCity.color.setHex(0x9aa3b0);
    asphaltCity.needsUpdate = true;

    asphaltHighway.map = pbr.map;
    asphaltHighway.normalMap = pbr.normalMap;
    asphaltHighway.normalScale = new THREE.Vector2(0.32, 0.32);
    asphaltHighway.roughnessMap = pbr.roughnessMap;
    asphaltHighway.color.setHex(0x88919e);
    asphaltHighway.needsUpdate = true;
  });

  void assetLibrary.loadPbrMaps('sidewalk', 1, 1, aniso).then((pbr) => {
    if (!pbr) return;
    sidewalkConcrete.map = pbr.map;
    sidewalkConcrete.normalMap = pbr.normalMap;
    sidewalkConcrete.normalScale = new THREE.Vector2(0.6, 0.6);
    sidewalkConcrete.roughnessMap = pbr.roughnessMap;
    sidewalkConcrete.color.setHex(0xe5e0d6);
    sidewalkConcrete.needsUpdate = true;
  });

  void assetLibrary.loadPbrMaps('concrete', 2, 2, aniso).then((pbr) => {
    if (!pbr) return;
    viaductConcrete.map = pbr.map;
    viaductConcrete.normalMap = pbr.normalMap;
    viaductConcrete.roughnessMap = pbr.roughnessMap;
    viaductConcrete.needsUpdate = true;
    for (const cw of concreteWalls) {
      cw.map = pbr.map;
      cw.normalMap = pbr.normalMap;
      cw.roughnessMap = pbr.roughnessMap;
      cw.needsUpdate = true;
    }
  });

  const marinaBoardwalk = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb68452, roughness: 0.76, metalness: 0.04 })
  );

  void assetLibrary.loadPbrMaps('wood', 2, 2, aniso).then((pbr) => {
    if (!pbr) return;
    timberEaves.map = pbr.map;
    timberEaves.normalMap = pbr.normalMap;
    timberEaves.roughnessMap = pbr.roughnessMap;
    timberEaves.color.setHex(0xffffff);
    timberEaves.needsUpdate = true;

    marinaBoardwalk.map = pbr.map;
    marinaBoardwalk.normalMap = pbr.normalMap;
    marinaBoardwalk.roughnessMap = pbr.roughnessMap;
    marinaBoardwalk.color.setHex(0xe8c9a1);
    marinaBoardwalk.needsUpdate = true;
  });

  const lampBulb = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff7ed,
      emissive: 0xfdba74,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    })
  );

  return {
    asphaltCity,
    asphaltHighway,
    lateriteGravel,
    plazaConcrete,
    sidewalkConcrete,
    viaductConcrete,
    jerseyBarrier: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.82, metalness: 0.05 })
    ),
    curbStone: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xa39c92, bumpMap: masonryBumpTex, bumpScale: 0.14, roughness: 0.88, metalness: 0.02 })
    ),
    lineWhite: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.78,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    ),
    lineYellow: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xeab308,
        roughness: 0.68,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    ),
    terrainVertexMat: trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: terrainDetailSet.map,
        bumpMap: terrainDetailSet.bumpMap,
        bumpScale: 0.24,
        roughness: 0.94,
        metalness: 0.01,
      })
    ),
    oceanMat,
    glassTowers,
    concreteWalls,
    suburbWalls,
    roofTiles,
    artDecoLimestone: trackMat(
      new THREE.MeshStandardMaterial({
        map: trackTex(makeStoneFacadeTexture('#c8bba4', '#a89a82', '#2b3e52', maxAniso)),
        bumpMap: masonryBumpTex,
        bumpScale: 0.28,
        roughness: 0.76,
        metalness: 0.06,
      })
    ),
    terracottaFacade: trackMat(
      new THREE.MeshStandardMaterial({
        map: trackTex(makeStoneFacadeTexture('#a8533b', '#873f2c', '#263340', maxAniso)),
        bumpMap: masonryBumpTex,
        bumpScale: 0.28,
        roughness: 0.78,
        metalness: 0.05,
      })
    ),
    marbleCivic: trackMat(
      new THREE.MeshStandardMaterial({
        map: cleanMarbleTex,
        bumpMap: masonryBumpTex,
        bumpScale: 0.14,
        roughness: 0.46,
        metalness: 0.06,
      })
    ),
    architecturalGlass: (() => {
      const m = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x3b6a8a,
          roughness: 0.12,
          metalness: 0.28,
          clearcoat: 0.9,
          clearcoatRoughness: 0.08,
          transparent: true,
          opacity: 0.84,
        })
      );
      interiorControllers.push(
        applyInteriorMappingShader(m, {
          bayWidth: 4.5,
          floorHeight: 3.8,
          roomDepth: 3.6,
          emissiveStrength: 1.05,
          tintHex: 0xfff3d4,
        })
      );
      return m;
    })(),
    aircraftWhite: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        roughness: 0.26,
        metalness: 0.38,
      })
    ),
    copperDome: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x4f9d8a, roughness: 0.36, metalness: 0.62 })
    ),
    goldAccent: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd4a442, roughness: 0.26, metalness: 0.84 })
    ),
    bridgePylonGold: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc9a24b,
        roughness: 0.38,
        metalness: 0.46,
        emissive: 0x6b4f15,
        emissiveIntensity: 0.05,
      })
    ),
    bridgePylonWhite: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe9eef2,
        roughness: 0.48,
        metalness: 0.14,
      })
    ),
    bridgeCableMat: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xddd6c2,
        roughness: 0.32,
        metalness: 0.72,
        emissive: 0xb48a2c,
        emissiveIntensity: 0.08,
      })
    ),
    marinaBoardwalk,
    timberEaves,
    darkSteel: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x263140, roughness: 0.38, metalness: 0.72 })
    ),
    parkGrass: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x62b85e, map: turfGrassTex, roughness: 0.82, metalness: 0.0 })
    ),
    fountainWater: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        roughness: 0.12,
        metalness: 0.1,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.84,
      })
    ),
    shophouseWalls,
    awningMats,
    billboardMats,
    btsTrainMat: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf8fafc,
        roughness: 0.22,
        metalness: 0.35,
        clearcoat: 0.8,
      })
    ),
    trunkBark: trackMat(
      new THREE.MeshStandardMaterial({
        map: palmBarkSet.map,
        bumpMap: palmBarkSet.bumpMap,
        bumpScale: 0.28,
        roughness: 0.9,
        metalness: 0.0,
      })
    ),
    foliageCanopy: (() => {
      const m = trackMat(
        new THREE.MeshStandardMaterial({
          map: turfGrassTex,
          color: 0x8fb888,
          roughness: 0.86,
          metalness: 0.01,
        })
      );
      m.customProgramCacheKey = () => 'bkk_foliage_wind_v1';
      m.onBeforeCompile = (shader) => {
        shader.uniforms.uWindTime = foliageWindUniforms.uWindTime;
        shader.uniforms.uWindStrength = foliageWindUniforms.uWindStrength;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
uniform float uWindTime;
uniform float uWindStrength;`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
vec4 _wSeedPos = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  _wSeedPos = instanceMatrix * _wSeedPos;
#endif
float _wPhase = _wSeedPos.x * 0.27 + _wSeedPos.z * 0.21 + uWindTime * 1.9;
float _wAmp = clamp(uWindStrength, 0.08, 1.2) * 0.12 * clamp((transformed.y + 1.0) * 0.45, 0.0, 1.0);
transformed.x += sin(_wPhase) * _wAmp;
transformed.z += cos(_wPhase * 0.83) * _wAmp * 0.72;`
          );
      };
      return m;
    })(),
    palmFrond: (() => {
      const m = trackMat(
        new THREE.MeshStandardMaterial({
          map: palmFrondTex,
          alphaTest: 0.35,
          roughness: 0.62,
          metalness: 0.02,
          side: THREE.DoubleSide,
        })
      );
      m.customProgramCacheKey = () => 'bkk_palm_wind_v1';
      m.onBeforeCompile = (shader) => {
        shader.uniforms.uWindTime = foliageWindUniforms.uWindTime;
        shader.uniforms.uWindStrength = foliageWindUniforms.uWindStrength;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
uniform float uWindTime;
uniform float uWindStrength;`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
vec4 _pSeed = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  _pSeed = instanceMatrix * _pSeed;
#endif
float _tipWeight = clamp(length(transformed.xz) * 0.32, 0.0, 1.0);
float _pWave = sin(_pSeed.x * 0.19 + _pSeed.z * 0.17 + uWindTime * 2.25);
float _pAmp = clamp(uWindStrength, 0.1, 1.25) * 0.24 * _tipWeight;
transformed.y += _pWave * _pAmp * 0.75;
transformed.x += cos(_pSeed.z * 0.23 + uWindTime * 1.7) * _pAmp * 0.55;`
          );
      };
      return m;
    })(),
    steelPole: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.36, metalness: 0.78 })
    ),
    lampBulb,
    tollCanopyMat: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42, metalness: 0.35 })
    ),
    tollSignMat: trackMat(
      new THREE.MeshStandardMaterial({
        map: tollSignTex,
        emissive: 0x064e3b,
        emissiveIntensity: 0.25,
        roughness: 0.35,
      })
    ),
    signStopMat: trackMat(
      new THREE.MeshStandardMaterial({
        map: stopSignTex,
        roughness: 0.38,
        metalness: 0.12,
      })
    ),
    signWarnMat: trackMat(
      new THREE.MeshStandardMaterial({
        map: warnSignTex,
        roughness: 0.38,
        metalness: 0.1,
      })
    ),
    signStreetMat: trackMat(
      new THREE.MeshStandardMaterial({
        map: streetSignTex,
        roughness: 0.36,
        metalness: 0.12,
      })
    ),
    barrierArmMat: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4, metalness: 0.2 })
    ),
    signalRed: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 0.2, roughness: 0.25 })
    ),
    signalYellow: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x451a03, emissive: 0xf59e0b, emissiveIntensity: 0.1, roughness: 0.25 })
    ),
    signalGreen: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 1.6, roughness: 0.25 })
    ),
    signalHousing: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.5 })
    ),
    updateWater: (nowSec, sunDir, sunColor, skyColor, nightFactor, windStrength = 0.25) => {
      cachedShaderTimeSec = nowSec;
      waterUniforms.uWaterTime.value = nowSec;
      waterUniforms.uSunDir.value.copy(sunDir).normalize();
      waterUniforms.uSunSpecColor.value.copy(sunColor);
      waterUniforms.uSkyReflectColor.value.copy(skyColor);
      foliageWindUniforms.uWindTime.value = nowSec;
      foliageWindUniforms.uWindStrength.value = windStrength;
      // Warm night window, 3D interior parallax occupancy & streetlamp bloom glow
      const winEmissive = 0.06 + nightFactor * 0.92;
      for (let i = 0; i < glassTowers.length; i++) {
        glassTowers[i].emissiveIntensity = winEmissive;
      }
      for (let i = 0; i < interiorControllers.length; i++) {
        interiorControllers[i].setNightMix(nightFactor);
      }
      for (let i = 0; i < wetAsphaltControllers.length; i++) {
        wetAsphaltControllers[i].setWetness(cachedWetness, nowSec, nightFactor);
      }
      lampBulb.emissiveIntensity = 0.25 + nightFactor * 1.95;
    },
    updateWetRoads: (wetness) => {
      cachedWetness = wetness;
      const wp = resolveWetRoadParams(wetness);
      asphaltCity.roughness = wp.cityRoughness;
      asphaltCity.envMapIntensity = wp.cityEnvMapIntensity;
      asphaltCity.color.setRGB(
        (0xb8 / 255) * wp.cityColorScale,
        (0xc0 / 255) * wp.cityColorScale,
        (0xcc / 255) * wp.cityColorScale
      );
      asphaltHighway.roughness = wp.highwayRoughness;
      asphaltHighway.envMapIntensity = wp.highwayEnvMapIntensity;
      asphaltHighway.color.setRGB(
        (0x9e / 255) * wp.highwayColorScale,
        (0xa7 / 255) * wp.highwayColorScale,
        (0xb4 / 255) * wp.highwayColorScale
      );
      sidewalkConcrete.roughness = wp.sidewalkRoughness;
      for (let i = 0; i < wetAsphaltControllers.length; i++) {
        wetAsphaltControllers[i].setWetness(wetness, cachedShaderTimeSec);
      }
    },
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export interface GtaAtmosphereRig {
  skyDome: THREE.Mesh;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  getSunState: () => {
    sunDir: THREE.Vector3;
    sunColor: THREE.Color;
    skyColor: THREE.Color;
    nightFactor: number;
    wetness: number;
    rainIntensity: number;
    windStrength: number;
  };
  getCapabilities: (ssrEnabled: boolean) => RenderingPipelineCapabilities;
  update: (
    hourFloat: number,
    weather: WeatherType,
    camX: number,
    camY: number,
    camZ: number,
    focusRenderX: number,
    focusRenderZ: number,
    isIndoors: boolean,
    nowSec?: number
  ) => void;
  dispose: () => void;
}

function makeTileableCloudTexture(): THREE.DataTexture {
  const S = 256;
  const data = new Uint8Array(S * S * 4);

  const hashPeriodic = (ix: number, iy: number, period: number, seed: number): number => {
    const px = ((ix % period) + period) % period;
    const py = ((iy % period) + period) % period;
    let h = (px * 374761393 + py * 668265263 + seed * 1442695041) | 0;
    h = (h ^ (h >>> 13)) | 0;
    h = Math.imul(h, 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };

  const smoothTileNoise = (u: number, v: number, period: number, seed: number): number => {
    const x = u * period;
    const y = v * period;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = hashPeriodic(ix, iy, period, seed);
    const b = hashPeriodic(ix + 1, iy, period, seed);
    const c = hashPeriodic(ix, iy + 1, period, seed);
    const d = hashPeriodic(ix + 1, iy + 1, period, seed);
    return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
  };

  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      // R: 4-octave smooth billowing cumulus density (period 4, 8, 16, 32)
      const rVal =
        smoothTileNoise(u, v, 4, 11) * 0.5 +
        smoothTileNoise(u, v, 8, 23) * 0.25 +
        smoothTileNoise(u, v, 16, 37) * 0.15 +
        smoothTileNoise(u, v, 32, 53) * 0.1;
      // G: 3-octave crisp cloud detail (period 8, 16, 32)
      const gVal =
        smoothTileNoise(u, v, 8, 71) * 0.52 +
        smoothTileNoise(u, v, 16, 89) * 0.3 +
        smoothTileNoise(u, v, 32, 107) * 0.18;

      const idx = (y * S + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(rVal * 255)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(gVal * 255)));
      data[idx + 2] = 255;
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function createGtaAtmosphereRig(
  scene: THREE.Scene,
  isSoftwareGl: boolean
): GtaAtmosphereRig {
  const cloudTex = makeTileableCloudTexture();
  const skyGeo = new THREE.SphereGeometry(900, 32, 20);
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(0x0e3f96) },
    uMidColor: { value: new THREE.Color(0x377fd4) },
    uHorizonColor: { value: new THREE.Color(0xf0d2b6) },
    uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.45).normalize() },
    uSunColor: { value: new THREE.Color(0xffc978) },
    uCloudTint: { value: new THREE.Color(0xffe8c8) },
    uCloudCover: { value: 0.44 },
    uCloudTex: { value: cloudTex },
    uTime: { value: 0 },
    uNightFactor: { value: 0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthTest: true,
    depthWrite: false,
    transparent: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 clipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = vec4(clipPos.xy, clipPos.w * 0.99998, clipPos.w);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uCloudTint;
      uniform float uCloudCover;
      uniform sampler2D uCloudTex;
      uniform float uTime;
      uniform float uNightFactor;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 dir = normalize(vDir);
        vec3 sunD = normalize(uSunDir);
        float h = clamp(dir.y, 0.0, 1.0);

        // Physically-inspired Rayleigh zenith gradient + atmospheric horizon scattering
        vec3 col = mix(uHorizonColor, uMidColor, pow(h, 0.36));
        col = mix(col, uTopColor, smoothstep(0.14, 0.78, h));

        // Subtle warm tropical horizon haze band
        float horizonGlow = exp(-abs(dir.y - 0.02) * 16.0);
        col = mix(col, mix(uHorizonColor, uSunColor, 0.28), horizonGlow * (0.45 * (1.0 - uNightFactor * 0.65)));

        // Mie forward scattering haze around the sun near the horizon
        float sunDot = max(dot(dir, sunD), 0.0);
        float horizonBelt = pow(1.0 - h, 3.2);
        float mieScatter = pow(sunDot, 5.0) * 0.30 + pow(sunDot, 22.0) * 0.24;
        col += uSunColor * (mieScatter * (0.45 + 0.55 * horizonBelt) * (1.0 - uNightFactor * 0.72));
        // Crisp solar disc + corona
        col += uSunColor * smoothstep(0.9982, 0.9995, sunDot) * (1.45 * (1.0 - uNightFactor * 0.85));

        // Subtle night twinkling circular radial starfield (zero square pixel blocks!)
        if (uNightFactor > 0.18 && dir.y > 0.05) {
          vec2 starUv = (dir.xz / (dir.y + 0.35)) * 108.0;
          vec2 starCell = floor(starUv);
          vec2 starLocal = fract(starUv) - 0.5;
          float starRnd = hash21(starCell);
          float jitterX = (hash21(starCell + 13.7) - 0.5) * 0.48;
          float jitterY = (hash21(starCell + 41.3) - 0.5) * 0.48;
          float dStar = length(starLocal - vec2(jitterX, jitterY));
          float starRadius = mix(0.08, 0.16, hash21(starCell + 7.1));
          float starDot = smoothstep(starRadius, 0.015, dStar);
          float twinkle = 0.62 + 0.38 * sin(uTime * 2.4 + starRnd * 62.0);
          float starMask = step(0.988, starRnd) * starDot * smoothstep(0.05, 0.32, dir.y) * uNightFactor;
          col += mix(vec3(0.82, 0.9, 1.0), vec3(1.0, 0.94, 0.82), hash21(starCell + 91.5)) * starMask * twinkle * 0.95;
        }

        // Fast 3-lookup tileable cumulus clouds with sunlit silver-lining & darkened undersides
        if (dir.y > 0.02) {
          float proj = 1.0 / (dir.y + 0.18);
          vec2 driftA = vec2(uTime * 0.0024, uTime * 0.0012);
          vec2 driftB = vec2(-uTime * 0.0015, uTime * 0.0020);
          vec2 uvA = dir.xz * proj * 0.34 + driftA;
          vec2 uvB = dir.xz * proj * 0.72 + driftB;

          float baseNoise = texture2D(uCloudTex, uvA).r;
          float detailNoise = texture2D(uCloudTex, uvB).g;
          float density = baseNoise * 0.72 + detailNoise * 0.28;

          float shadowSample = texture2D(uCloudTex, uvA + sunD.xz * 0.045).r;
          float selfLit = clamp((density - shadowSample) * 2.8 + 0.56, 0.16, 1.0);

          float coverLow = 0.52 - uCloudCover * 0.24;
          float cloudMask = smoothstep(coverLow, coverLow + 0.25, density) * smoothstep(0.02, 0.20, dir.y);
          float edgeSilver = smoothstep(coverLow, coverLow + 0.13, density) * (1.0 - smoothstep(coverLow + 0.13, coverLow + 0.28, density));

          vec3 cloudShadowCol = mix(uMidColor * 0.56, uHorizonColor * 0.74, 0.42) * (1.0 - uNightFactor * 0.45);
          vec3 cloudBrightCol = mix(uCloudTint, uSunColor, pow(sunDot, 3.0) * 0.48);
          vec3 cloudCol = mix(cloudShadowCol, cloudBrightCol, selfLit);
          // Sunlit silver-lining rim around backlit cumulus edges
          cloudCol += uSunColor * edgeSilver * pow(sunDot, 4.0) * 0.58 * (1.0 - uNightFactor * 0.8);

          // Atmospheric distance fade into horizon haze so clouds dissolve naturally
          float horizonFade = smoothstep(0.02, 0.16, dir.y);
          col = mix(col, cloudCol, cloudMask * 0.82 * horizonFade);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  // Draw LAST in opaque pass (after buildings/roads/terrain write depth) so GPU Early-Z skips occluded sky pixels
  skyDome.renderOrder = 999;
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  // 1-draw-call 360-degree Distant Bangkok Skyline Silhouette Ring (closes empty horizon gaps!)
  const skylineRingR = 820;
  const skylinePos: number[] = [];
  const skylineUv: number[] = [];
  const skylineSeed: number[] = [];
  const skylineIdx: number[] = [];
  let sVert = 0;
  let skSeed = 90210;
  const skRand = () => {
    skSeed = (skSeed * 1664525 + 1013904223) >>> 0;
    return skSeed / 4294967296;
  };
  const towerCount = 72;
  for (let i = 0; i < towerCount; i++) {
    const aCenter = (i / towerCount) * Math.PI * 2 + (skRand() - 0.5) * 0.03;
    const isCluster = Math.sin(aCenter * 3.0 + 0.6) > -0.15;
    const angularW = (0.042 + skRand() * 0.048) * (isCluster ? 1.05 : 0.8);
    const height = (isCluster ? 58 + skRand() * 142 : 28 + skRand() * 68);
    const dist = skylineRingR - skRand() * 55;
    const a0 = aCenter - angularW * 0.5;
    const a1 = aCenter + angularW * 0.5;
    const y0 = -28;
    const y1 = height;
    const x0 = Math.sin(a0) * dist;
    const z0 = Math.cos(a0) * dist;
    const x1 = Math.sin(a1) * dist;
    const z1 = Math.cos(a1) * dist;
    const seedVal = skRand();

    // Quad facing inward toward camera
    skylinePos.push(x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y1, z0);
    skylineUv.push(0, 0, 1, 0, 1, 1, 0, 1);
    skylineSeed.push(seedVal, seedVal, seedVal, seedVal);
    skylineIdx.push(sVert, sVert + 2, sVert + 1, sVert, sVert + 3, sVert + 2);
    sVert += 4;

    // Optional stepped crown / spire for authentic Bangkok CBD skyline silhouette
    if (height > 105 && skRand() < 0.62) {
      const ca0 = aCenter - angularW * 0.28;
      const ca1 = aCenter + angularW * 0.28;
      const cy1 = y1 + 18 + skRand() * 32;
      const cx0 = Math.sin(ca0) * (dist - 2);
      const cz0 = Math.cos(ca0) * (dist - 2);
      const cx1 = Math.sin(ca1) * (dist - 2);
      const cz1 = Math.cos(ca1) * (dist - 2);
      skylinePos.push(cx0, y1 - 2, cz0, cx1, y1 - 2, cz1, cx1, cy1, cz1, cx0, cy1, cz0);
      skylineUv.push(0.2, 0.8, 0.8, 0.8, 0.8, 1.0, 0.2, 1.0);
      skylineSeed.push(seedVal, seedVal, seedVal, seedVal);
      skylineIdx.push(sVert, sVert + 2, sVert + 1, sVert, sVert + 3, sVert + 2);
      sVert += 4;
    }
  }
  const skylineGeo = new THREE.BufferGeometry();
  skylineGeo.setAttribute('position', new THREE.Float32BufferAttribute(skylinePos, 3));
  skylineGeo.setAttribute('uv', new THREE.Float32BufferAttribute(skylineUv, 2));
  skylineGeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(skylineSeed, 1));
  skylineGeo.setIndex(skylineIdx);

  const skylineUniforms = {
    uHorizonColor: { value: new THREE.Color(0xf0d2b6) },
    uMidColor: { value: new THREE.Color(0x377fd4) },
    uSunColor: { value: new THREE.Color(0xffc978) },
    uNightFactor: { value: 0 },
  };
  const skylineMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    transparent: true,
    fog: false,
    uniforms: skylineUniforms,
    vertexShader: `
      attribute float aSeed;
      varying vec2 vUv;
      varying float vSeed;
      void main() {
        vUv = uv;
        vSeed = aSeed;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying float vSeed;
      uniform vec3 uHorizonColor;
      uniform vec3 uMidColor;
      uniform vec3 uSunColor;
      uniform float uNightFactor;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.12);
        return fract(p.x * p.y);
      }

      void main() {
        // Aerial perspective slate-blue silhouette tinted by sky & horizon haze
        vec3 dayBase = mix(uMidColor * 0.42 + vec3(0.18, 0.22, 0.28), uHorizonColor, 0.56 + (1.0 - vUv.y) * 0.26);
        vec3 nightBase = vec3(0.05, 0.08, 0.14);
        vec3 col = mix(dayBase, nightBase, uNightFactor);

        // Subtle sunlit edge sheen near rooftops
        col += uSunColor * smoothstep(0.75, 1.0, vUv.y) * 0.10 * (1.0 - uNightFactor * 0.8);

        // Distant faint office window bands at dusk & night
        if (uNightFactor > 0.08 && vUv.y > 0.18 && vUv.y < 0.94) {
          vec2 grid = vec2(floor(vUv.x * 8.0 + vSeed * 5.0), floor(vUv.y * 28.0));
          float lit = step(0.68, hash21(grid + vSeed * 19.0));
          float strip = step(0.28, fract(vUv.y * 28.0)) * step(0.18, fract(vUv.x * 8.0 + vSeed * 5.0));
          vec3 winCol = mix(vec3(1.0, 0.84, 0.55), vec3(0.72, 0.88, 1.0), hash21(grid * 1.7));
          col += winCol * lit * strip * uNightFactor * 0.58;
        }

        float baseFade = smoothstep(0.0, 0.22, vUv.y);
        float alpha = mix(0.50, 0.84, vUv.y) * mix(0.72, 0.94, uNightFactor) * baseFade;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const skylineRing = new THREE.Mesh(skylineGeo, skylineMat);
  // Draw FIRST in transparent pass (after opaque buildings + skyDome, before foreground glass/water)
  skylineRing.renderOrder = -50;
  skylineRing.frustumCulled = false;
  scene.add(skylineRing);

  const hemiLight = new THREE.HemisphereLight(0x94c9ff, 0x3e3932, 0.46);
  scene.add(hemiLight);

  const fillLight = new THREE.DirectionalLight(0xcbe6ff, 0.18);
  fillLight.position.set(-90, 85, -110);
  scene.add(fillLight);

  const sunLight = new THREE.DirectionalLight(0xfff6e3, 2.55);
  sunLight.position.set(120, 190, 90);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.set(2048, 2048);
  const shadowSpan = 105;
  sunLight.shadow.camera.left = -shadowSpan;
  sunLight.shadow.camera.right = shadowSpan;
  sunLight.shadow.camera.top = shadowSpan;
  sunLight.shadow.camera.bottom = -shadowSpan;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 480;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.025;
  scene.add(sunLight);
  scene.add(sunLight.target);

  scene.fog = new THREE.FogExp2(0xc2dcf4, 0.00028);
  scene.background = new THREE.Color(0x90c2ef);

  const _top = new THREE.Color();
  const _mid = new THREE.Color();
  const _hor = new THREE.Color();
  const _sunCol = new THREE.Color();
  const _cloudTint = new THREE.Color();
  let lastNightFactor = 0;
  let lastWetness = 0;
  let lastRainIntensity = 0;
  let lastWindStrength = 0.2;

  return {
    skyDome,
    sunLight,
    hemiLight,
    getSunState: () => ({
      sunDir: skyUniforms.uSunDir.value,
      sunColor: skyUniforms.uSunColor.value,
      skyColor: skyUniforms.uMidColor.value,
      nightFactor: lastNightFactor,
      wetness: lastWetness,
      rainIntensity: lastRainIntensity,
      windStrength: lastWindStrength,
    }),
    getCapabilities: (ssrEnabled: boolean) => getPipelineCapabilities(ssrEnabled, isSoftwareGl),
    update: (hourFloat, weather, camX, camY, camZ, focusRenderX, focusRenderZ, isIndoors, nowSec) => {
      skyDome.position.set(camX, camY * 0.15, camZ);
      skyDome.visible = !isIndoors;
      skylineRing.position.set(camX, 0, camZ);
      skylineRing.visible = !isIndoors;

      const atmo = solveAtmosphereState(hourFloat, weather, isIndoors);
      lastNightFactor = atmo.nightFactor;
      lastWetness = atmo.wetness;
      lastRainIntensity = atmo.rainIntensity;
      lastWindStrength = atmo.windStrength;

      _top.setRGB(atmo.topColor.r, atmo.topColor.g, atmo.topColor.b);
      _mid.setRGB(atmo.midColor.r, atmo.midColor.g, atmo.midColor.b);
      _hor.setRGB(atmo.horizonColor.r, atmo.horizonColor.g, atmo.horizonColor.b);
      _sunCol.setRGB(atmo.sunColor.r, atmo.sunColor.g, atmo.sunColor.b);
      _cloudTint.setRGB(atmo.cloudTint.r, atmo.cloudTint.g, atmo.cloudTint.b);

      sunLight.intensity = atmo.sunIntensity;
      hemiLight.intensity = atmo.hemiIntensity;
      fillLight.intensity = atmo.fillIntensity;
      hemiLight.color.setRGB(atmo.hemiSkyColor.r, atmo.hemiSkyColor.g, atmo.hemiSkyColor.b);
      hemiLight.groundColor.setRGB(
        atmo.hemiGroundColor.r,
        atmo.hemiGroundColor.g,
        atmo.hemiGroundColor.b
      );

      skyUniforms.uTopColor.value.copy(_top);
      skyUniforms.uMidColor.value.copy(_mid);
      skyUniforms.uHorizonColor.value.copy(_hor);
      skyUniforms.uSunColor.value.copy(_sunCol);
      skyUniforms.uCloudTint.value.copy(_cloudTint);
      skyUniforms.uCloudCover.value = atmo.cloudCover;
      skyUniforms.uNightFactor.value = atmo.nightFactor;
      skyUniforms.uTime.value =
        typeof nowSec === 'number'
          ? nowSec
          : typeof performance !== 'undefined'
          ? performance.now() * 0.001
          : 0;
      skyUniforms.uSunDir.value.set(atmo.sunDir.x, atmo.sunDir.y, atmo.sunDir.z).normalize();
      sunLight.color.copy(_sunCol);

      skylineUniforms.uHorizonColor.value.copy(_hor);
      skylineUniforms.uMidColor.value.copy(_mid);
      skylineUniforms.uSunColor.value.copy(_sunCol);
      skylineUniforms.uNightFactor.value = atmo.nightFactor;

      const snapX = Math.round(focusRenderX / 4) * 4;
      const snapZ = Math.round(focusRenderZ / 4) * 4;
      sunLight.target.position.set(snapX, 0, snapZ);
      sunLight.position.set(
        snapX + skyUniforms.uSunDir.value.x * 210,
        skyUniforms.uSunDir.value.y * 210,
        snapZ + skyUniforms.uSunDir.value.z * 210
      );

      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(_hor);
        scene.fog.density = atmo.fogDensity;
      }
      if (scene.background instanceof THREE.Color) {
        scene.background.copy(_hor);
      }
    },
    dispose: () => {
      cloudTex.dispose();
      skyGeo.dispose();
      skyMat.dispose();
      skylineGeo.dispose();
      skylineMat.dispose();
    },
  };
}
