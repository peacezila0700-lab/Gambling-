import * as THREE from 'three';

export interface ProceduralAtlases {
  asphaltTex: THREE.CanvasTexture;
  asphaltNormalTex: THREE.CanvasTexture;
  asphaltRoughTex: THREE.CanvasTexture;
  intersectionTex: THREE.CanvasTexture;
  sidewalkTex: THREE.CanvasTexture;
  cbdGlassTex: THREE.CanvasTexture;
  facadeNormalTex: THREE.CanvasTexture;
  luxuryFacadeTex: THREE.CanvasTexture;
  slumShopTex: THREE.CanvasTexture;
  neonBillboardTex: THREE.CanvasTexture;
  beachSandTex: THREE.CanvasTexture;
  waterTex: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralAtlases(maxAnisotropy: number): ProceduralAtlases {
  // 1A. Clean Multi-Lane Wet Asphalt Road Strip (1 tile wide across road, repeats smoothly along travel axis)
  const [cAsphalt, ctxA] = makeCanvas(512, 512);
  ctxA.fillStyle = '#181d27';
  ctxA.fillRect(0, 0, 512, 512);

  // Subtle asphalt aggregate grain (organic hash, no diagonal stripes)
  for (let i = 0; i < 2200; i++) {
    const s1 = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    const s2 = Math.sin(i * 45.164 + 19.87) * 28461.123;
    const x = Math.floor((s1 - Math.floor(s1)) * 512);
    const y = Math.floor((s2 - Math.floor(s2)) * 512);
    ctxA.fillStyle = i % 3 === 0 ? 'rgba(203, 213, 225, 0.05)' : 'rgba(15, 23, 42, 0.14)';
    ctxA.fillRect(x, y, 2, 2);
  }
  // Subtle roadside gutter & crisp white shoulder lines
  ctxA.fillStyle = '#0f131b';
  ctxA.fillRect(0, 0, 14, 512);
  ctxA.fillRect(498, 0, 14, 512);
  ctxA.fillStyle = 'rgba(248, 250, 252, 0.85)';
  ctxA.fillRect(20, 0, 5, 512);
  ctxA.fillRect(487, 0, 5, 512);

  // Thai double yellow center divider
  ctxA.fillStyle = '#facc15';
  ctxA.fillRect(248, 0, 5, 512);
  ctxA.fillRect(259, 0, 5, 512);

  // Clean dashed white lane dividers (2 lanes each direction)
  ctxA.fillStyle = 'rgba(226, 232, 240, 0.85)';
  for (let y = 18; y < 512; y += 84) {
    ctxA.fillRect(134, y, 5, 42);
    ctxA.fillRect(373, y, 5, 42);
  }
  const asphaltTex = finalizeTexture(cAsphalt, maxAnisotropy, 1, 20, true);

  // 1A-Normal & Roughness (aggregate micro-grain + glossy wet puddle pockets!)
  const [cANor, ctxAN] = makeCanvas(256, 256);
  const [cARgh, ctxAR] = makeCanvas(256, 256);
  ctxAN.fillStyle = 'rgb(128,128,255)';
  ctxAN.fillRect(0, 0, 256, 256);
  ctxAR.fillStyle = 'rgb(212,212,212)';
  ctxAR.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const s1 = Math.sin(i * 12.9898 + 41.2) * 43758.5453;
    const s2 = Math.sin(i * 45.164 + 89.7) * 28461.123;
    const x = Math.floor((s1 - Math.floor(s1)) * 256);
    const y = Math.floor((s2 - Math.floor(s2)) * 256);
    const nx = 112 + ((i * 29) % 33);
    const ny = 112 + ((i * 47) % 33);
    ctxAN.fillStyle = `rgb(${nx},${ny},255)`;
    ctxAN.fillRect(x, y, 2, 2);
    const rv = 175 + ((i * 19) % 70);
    ctxAR.fillStyle = `rgb(${rv},${rv},${rv})`;
    ctxAR.fillRect(x, y, 2, 2);
  }
  // Subtle damp wheel-track puddles for specular neon shimmer
  for (const px of [78, 178]) {
    const grad = ctxAR.createRadialGradient(px, 128, 6, px, 128, 52);
    grad.addColorStop(0, 'rgba(32,32,32,0.82)');
    grad.addColorStop(1, 'rgba(210,210,210,0)');
    ctxAR.fillStyle = grad;
    ctxAR.fillRect(px - 52, 76, 104, 104);
  }
  const asphaltNormalTex = finalizeTexture(cANor, maxAnisotropy, 1, 20, false);
  const asphaltRoughTex = finalizeTexture(cARgh, maxAnisotropy, 1, 20, false);

  // 1B. Crisp 4-Way Intersection Plaza with Zebra Crosswalks & Stop Lines
  const [cInter, ctxI] = makeCanvas(512, 512);
  ctxI.fillStyle = '#181d27';
  ctxI.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1200; i++) {
    const s1 = Math.sin(i * 19.31 + 3.1) * 43758.5453;
    const s2 = Math.sin(i * 71.17 + 11.4) * 28461.123;
    const x = Math.floor((s1 - Math.floor(s1)) * 512);
    const y = Math.floor((s2 - Math.floor(s2)) * 512);
    ctxI.fillStyle = 'rgba(203, 213, 225, 0.045)';
    ctxI.fillRect(x, y, 2, 2);
  }
  // Subtle yellow Bangkok box-junction diamond in center
  ctxI.strokeStyle = 'rgba(250, 204, 21, 0.35)';
  ctxI.lineWidth = 4;
  ctxI.strokeRect(128, 128, 256, 256);
  // Crisp white zebra crosswalk stripes on all 4 edges
  ctxI.fillStyle = 'rgba(241, 245, 249, 0.88)';
  for (let k = 58; k <= 434; k += 34) {
    // Top & Bottom crosswalks
    ctxI.fillRect(k, 16, 18, 56);
    ctxI.fillRect(k, 440, 18, 56);
    // Left & Right crosswalks
    ctxI.fillRect(16, k, 56, 18);
    ctxI.fillRect(440, k, 56, 18);
  }
  const intersectionTex = finalizeTexture(cInter, maxAnisotropy, 1, 1);

  // 1C. Clean Urban Concrete Sidewalk & Plaza Tile Texture (underneath buildings & city blocks)
  const [cSide, ctxSide] = makeCanvas(256, 256);
  ctxSide.fillStyle = '#252c3b';
  ctxSide.fillRect(0, 0, 256, 256);
  ctxSide.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctxSide.lineWidth = 2;
  for (let p = 0; p <= 256; p += 32) {
    ctxSide.beginPath();
    ctxSide.moveTo(p, 0);
    ctxSide.lineTo(p, 256);
    ctxSide.stroke();
    ctxSide.beginPath();
    ctxSide.moveTo(0, p);
    ctxSide.lineTo(256, p);
    ctxSide.stroke();
  }
  const sidewalkTex = finalizeTexture(cSide, maxAnisotropy, 44, 48);

  // 2. CBD Modern Glass Curtain Wall Skyscraper Texture
  const [cCbd, ctxC] = makeCanvas(256, 512);
  ctxC.fillStyle = '#0a1222';
  ctxC.fillRect(0, 0, 256, 512);
  for (let r = 0; r < 24; r++) {
    for (let c = 0; c < 8; c++) {
      const hash = (r * 13 + c * 7) % 11;
      let color = '#132138';
      if (hash <= 3) color = '#38bdf8';
      else if (hash === 4 || hash === 5) color = '#7dd3fc';
      else if (hash === 6) color = '#fbbf24';
      ctxC.fillStyle = color;
      ctxC.fillRect(8 + c * 30, 8 + r * 20, 22, 13);
    }
    // Neon floor trim every 8 floors
    if (r % 8 === 0) {
      ctxC.fillStyle = 'rgba(56, 189, 248, 0.65)';
      ctxC.fillRect(0, r * 20, 256, 3);
    }
  }
  const cbdGlassTex = finalizeTexture(cCbd, maxAnisotropy);

  // Recessed Curtain-Wall Normal Map for Glass Skyscrapers
  const [cFNor, ctxFN] = makeCanvas(256, 512);
  ctxFN.fillStyle = 'rgb(128,128,255)';
  ctxFN.fillRect(0, 0, 256, 512);
  for (let r = 0; r < 24; r++) {
    ctxFN.fillStyle = 'rgb(128,96,245)';
    ctxFN.fillRect(0, r * 20, 256, 4);
    for (let c = 0; c < 8; c++) {
      ctxFN.fillStyle = 'rgb(98,128,245)';
      ctxFN.fillRect(6 + c * 30, 8 + r * 20, 2, 13);
      ctxFN.fillStyle = 'rgb(158,128,245)';
      ctxFN.fillRect(28 + c * 30, 8 + r * 20, 2, 13);
    }
  }
  const facadeNormalTex = finalizeTexture(cFNor, maxAnisotropy, 1, 1, false);

  // 3. Luxury Coastal Condo Facade (Miami Gold & Champagne Ivory)
  const [cLux, ctxL] = makeCanvas(256, 512);
  ctxL.fillStyle = '#1f1b24';
  ctxL.fillRect(0, 0, 256, 512);
  for (let r = 0; r < 20; r++) {
    // Balcony slab
    ctxL.fillStyle = '#cbd5e1';
    ctxL.fillRect(0, r * 25 + 19, 256, 4);
    for (let c = 0; c < 4; c++) {
      const warm = (r + c * 3) % 4 !== 0;
      ctxL.fillStyle = warm ? '#fde68a' : '#2a2438';
      ctxL.fillRect(10 + c * 61, r * 25 + 4, 48, 13);
    }
  }
  ctxL.fillStyle = '#f43f5e';
  ctxL.fillRect(0, 0, 256, 6);
  const luxuryFacadeTex = finalizeTexture(cLux, maxAnisotropy);

  // 4. Bangkok Shophouse / Soi Market Texture
  const [cSlum, ctxS] = makeCanvas(256, 256);
  ctxS.fillStyle = '#292524';
  ctxS.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 4; c++) {
      const lit = (r * 5 + c) % 3 !== 0;
      ctxS.fillStyle = lit ? '#fb923c' : '#1c1917';
      ctxS.fillRect(14 + c * 60, 12 + r * 30, 38, 18);
    }
    if (r === 6) {
      // Striped street market awning
      for (let x = 0; x < 256; x += 16) {
        ctxS.fillStyle = (x / 16) % 2 === 0 ? '#dc2626' : '#f8fafc';
        ctxS.fillRect(x, 198, 16, 12);
      }
    }
  }
  const slumShopTex = finalizeTexture(cSlum, maxAnisotropy);

  // 5. Thai × Miami Neon Billboard Atlas
  const [cNeon, ctxN] = makeCanvas(512, 256);
  ctxN.fillStyle = '#090714';
  ctxN.fillRect(0, 0, 512, 256);

  // Panel 1: MIAMI × BANGKOK NEON
  ctxN.strokeStyle = '#f43f5e';
  ctxN.lineWidth = 6;
  ctxN.strokeRect(10, 10, 236, 108);
  ctxN.fillStyle = '#fda4af';
  ctxN.font = 'bold 28px sans-serif';
  ctxN.fillText('BANGKOK NEON', 24, 58);
  ctxN.fillStyle = '#38bdf8';
  ctxN.font = 'bold 20px sans-serif';
  ctxN.fillText('MIAMI BAY 2026', 32, 94);

  // Panel 2: ก๋วยเตี๋ยว 24 ชม.
  ctxN.strokeStyle = '#2dd4bf';
  ctxN.strokeRect(266, 10, 236, 108);
  ctxN.fillStyle = '#fbbf24';
  ctxN.font = 'bold 26px sans-serif';
  ctxN.fillText('ก๋วยเตี๋ยว · 24 ชม.', 284, 58);
  ctxN.fillStyle = '#5eead4';
  ctxN.font = 'bold 20px sans-serif';
  ctxN.fillText('BTS SKY EXPRESS', 292, 94);

  // Panel 3: CYBER DRIP / SUPERCAR
  ctxN.strokeStyle = '#a855f7';
  ctxN.strokeRect(10, 136, 492, 108);
  ctxN.fillStyle = '#f0abfc';
  ctxN.font = 'bold 34px sans-serif';
  ctxN.fillText('CYBER DRIP · SUPERCAR SHOWROOM', 28, 198);
  const neonBillboardTex = finalizeTexture(cNeon, maxAnisotropy);

  // 6. Tropical Golden Beach Sand Texture (organic hash noise, zero diagonal grid)
  const [cSand, ctxSand] = makeCanvas(256, 256);
  ctxSand.fillStyle = '#e6c78c';
  ctxSand.fillRect(0, 0, 256, 256);
  const hash01 = (n: number) => {
    const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
  for (let i = 0; i < 2400; i++) {
    const x = Math.floor(hash01(i * 1.13) * 256);
    const y = Math.floor(hash01(i * 2.71 + 99) * 256);
    ctxSand.fillStyle = i % 2 === 0 ? 'rgba(176,126,64,0.16)' : 'rgba(255,248,228,0.22)';
    ctxSand.fillRect(x, y, 2, 2);
  }
  const beachSandTex = finalizeTexture(cSand, maxAnisotropy, 6, 16);

  // 7. Miami Turquoise Bay Water Texture
  const [cWater, ctxWa] = makeCanvas(256, 256);
  const wGrad = ctxWa.createLinearGradient(0, 0, 256, 256);
  wGrad.addColorStop(0, '#0891b2');
  wGrad.addColorStop(0.5, '#06b6d4');
  wGrad.addColorStop(1, '#0284c7');
  ctxWa.fillStyle = wGrad;
  ctxWa.fillRect(0, 0, 256, 256);
  ctxWa.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctxWa.lineWidth = 2;
  for (let y = 16; y < 256; y += 28) {
    ctxWa.beginPath();
    ctxWa.moveTo(0, y);
    ctxWa.bezierCurveTo(64, y - 8, 192, y + 8, 256, y);
    ctxWa.stroke();
  }
  const waterTex = finalizeTexture(cWater, maxAnisotropy, 8, 20);

  return {
    asphaltTex,
    asphaltNormalTex,
    asphaltRoughTex,
    intersectionTex,
    sidewalkTex,
    cbdGlassTex,
    facadeNormalTex,
    luxuryFacadeTex,
    slumShopTex,
    neonBillboardTex,
    beachSandTex,
    waterTex,
    dispose: () => {
      asphaltTex.dispose();
      asphaltNormalTex.dispose();
      asphaltRoughTex.dispose();
      intersectionTex.dispose();
      sidewalkTex.dispose();
      cbdGlassTex.dispose();
      facadeNormalTex.dispose();
      luxuryFacadeTex.dispose();
      slumShopTex.dispose();
      neonBillboardTex.dispose();
      beachSandTex.dispose();
      waterTex.dispose();
    },
  };
}
