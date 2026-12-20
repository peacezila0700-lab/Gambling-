import * as THREE from 'three';

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp 2D stylized Roblox-RP character face texture mapped cleanly onto the front of the head.
 */
export function getCharacterFaceTexture(skinHex = '#e8be9e'): THREE.CanvasTexture {
  const key = `face_${skinHex}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle cheek warmth
  ctx.fillStyle = 'rgba(244, 114, 182, 0.16)';
  ctx.beginPath();
  ctx.ellipse(76, 152, 22, 12, 0, 0, Math.PI * 2);
  ctx.ellipse(180, 152, 22, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sharp expressive eyebrows
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(64, 96);
  ctx.quadraticCurveTo(86, 86, 108, 96);
  ctx.moveTo(148, 96);
  ctx.quadraticCurveTo(170, 86, 192, 96);
  ctx.stroke();

  // Stylized glossy dark eyes + specular highlights
  for (const ex of [88, 168]) {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(ex, 124, 13, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 4, 117, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex + 4, 130, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Confident smirk / smile
  ctx.strokeStyle = '#3f2318';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(100, 172);
  ctx.quadraticCurveTo(128, 192, 158, 170);
  ctx.stroke();

  const tex = finalizeTexture(canvas);
  textureCache.set(key, tex);
  return tex;
}

function drawGothicCross(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  // Vertical & horizontal flared Gothic arms
  const drawArm = (rot: number) => {
    ctx.save();
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(-size * 0.14, 0);
    ctx.lineTo(-size * 0.24, -size * 0.85);
    ctx.lineTo(0, -size);
    ctx.lineTo(size * 0.24, -size * 0.85);
    ctx.lineTo(size * 0.14, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };
  drawArm(0);
  drawArm(Math.PI / 2);
  drawArm(Math.PI);
  drawArm((3 * Math.PI) / 2);
  ctx.restore();
}

/**
 * Generates high-contrast procedural SASOM streetwear graphic shirt textures
 * (Chrome Hearts, Stüssy 8-Ball, Travis Scott Cactus Jack, Balenciaga, BAPE Shark Camo,
 * Supreme Box Logo, Off-White Arrows, Essentials, Goyard, LV, Gucci, Burberry, Versace).
 */
export function getStreetwearShirtTexture(printKey: string, baseHex: string): THREE.CanvasTexture {
  const key = `shirt_${printKey}_${baseHex}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle woven cotton knit micro-texture & vertical rib grain (prevents flat plastic shading)
  for (let y = 0; y < 512; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.025)';
    ctx.fillRect(0, y, 512, 2);
  }
  for (let x = 0; x < 512; x += 6) {
    ctx.fillStyle = 'rgba(0,0,0,0.02)';
    ctx.fillRect(x, 0, 1, 512);
  }

  // Soft realistic fabric drapery shading (shoulder highlight, subtle side-seam AO, natural waist folds)
  const drapeGrad = ctx.createLinearGradient(0, 0, 512, 0);
  drapeGrad.addColorStop(0.0, 'rgba(15,23,42,0.16)');
  drapeGrad.addColorStop(0.18, 'rgba(15,23,42,0.03)');
  drapeGrad.addColorStop(0.5, 'rgba(255,255,255,0.04)');
  drapeGrad.addColorStop(0.82, 'rgba(15,23,42,0.03)');
  drapeGrad.addColorStop(1.0, 'rgba(15,23,42,0.16)');
  ctx.fillStyle = drapeGrad;
  ctx.fillRect(0, 0, 512, 512);

  const vertDrape = ctx.createLinearGradient(0, 0, 0, 512);
  vertDrape.addColorStop(0.0, 'rgba(15,23,42,0.14)');
  vertDrape.addColorStop(0.14, 'rgba(255,255,255,0.02)');
  vertDrape.addColorStop(0.75, 'rgba(15,23,42,0.03)');
  vertDrape.addColorStop(1.0, 'rgba(15,23,42,0.18)');
  ctx.fillStyle = vertDrape;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle fabric crease folds near lower torso
  ctx.strokeStyle = 'rgba(15,23,42,0.075)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(140, 390);
  ctx.quadraticCurveTo(220, 412, 310, 388);
  ctx.moveTo(180, 442);
  ctx.quadraticCurveTo(270, 456, 365, 434);
  ctx.stroke();

  // Tailored double-stitched bottom hem & neckline rib shadow
  ctx.strokeStyle = 'rgba(15,23,42,0.14)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(0, 492);
  ctx.lineTo(512, 492);
  ctx.moveTo(0, 498);
  ctx.lineTo(512, 498);
  ctx.stroke();
  ctx.setLineDash([]);

  if (printKey === 'chrome_hearts') {
    // Gothic crosses horseshoe + bold CHROME HEARTS arc
    drawGothicCross(ctx, 256, 225, 76, '#f8fafc');
    drawGothicCross(ctx, 130, 315, 42, '#e2e8f0');
    drawGothicCross(ctx, 382, 315, 42, '#e2e8f0');
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('CHROME HEARTS', 256, 118);
    ctx.font = '700 26px Georgia, serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('HOLLYWOOD • BKK', 256, 412);
  } else if (printKey === 'stussy') {
    // Iconic Stüssy 8-Ball + World Tour script
    ctx.fillStyle = '#09090b';
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(256, 268, 96, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(256, 256, 44, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#09090b';
    ctx.font = '900 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('8', 256, 275);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 62px Georgia, serif';
    ctx.fillText('Stüssy', 256, 128);
    ctx.font = '700 22px monospace';
    ctx.fillStyle = '#e4e4e7';
    ctx.fillText('NEW YORK • TOKYO • BANGKOK', 256, 420);
  } else if (printKey === 'travis_scott') {
    // Travis Scott Cactus Jack × Barça / Astroworld graphic
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(0, 0, 512, 512);
    // Barça inspired dark burgundy & navy stripes if barca, warm mocha grunge
    ctx.fillStyle = 'rgba(251, 146, 60, 0.14)';
    ctx.beginPath();
    ctx.arc(256, 256, 165, 0, Math.PI * 2);
    ctx.fill();
    // Stylized Cactus Jack emblem
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(256, 150);
    ctx.lineTo(256, 330);
    ctx.moveTo(200, 210);
    ctx.lineTo(200, 260);
    ctx.lineTo(256, 260);
    ctx.moveTo(312, 185);
    ctx.lineTo(312, 240);
    ctx.lineTo(256, 240);
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.font = 'italic 900 54px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CACTUS JACK', 256, 114);
    ctx.font = '800 32px sans-serif';
    ctx.fillStyle = '#fb923c';
    ctx.fillText('UTOPIA • 2026', 256, 412);
  } else if (printKey === 'balenciaga') {
    // Bold brutalist Balenciaga distressed wide typography + racing bars
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 58px Arial Black, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BALENCIAGA', 256, 206);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(92, 232, 328, 12);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(92, 252, 328, 12);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 28px monospace';
    ctx.fillText('PARIS • OVERSIZED 01', 256, 320);
  } else if (printKey === 'bape') {
    // BAPE ABC Camo blobs + Shark Teeth + WGM patches
    const camoColors = ['#166534', '#14532d', '#4d7c0f', '#052e16', '#365314'];
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = camoColors[i % camoColors.length];
      ctx.beginPath();
      ctx.ellipse(
        ((i * 97) % 512),
        ((i * 137) % 512),
        40 + (i % 4) * 18,
        24 + (i % 3) * 16,
        i * 0.7,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    // Shark mouth graphic across chest
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(80, 210, 352, 92);
    ctx.fillStyle = '#ffffff';
    for (let x = 94; x < 410; x += 42) {
      ctx.beginPath();
      ctx.moveTo(x, 210);
      ctx.lineTo(x + 21, 258);
      ctx.lineTo(x + 42, 210);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x, 302);
      ctx.lineTo(x + 21, 254);
      ctx.lineTo(x + 42, 302);
      ctx.fill();
    }
    ctx.fillStyle = '#facc15';
    ctx.font = '900 44px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('W G M', 256, 152);
  } else if (printKey === 'supreme') {
    // Iconic red Box Logo centered high on chest
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(102, 178, 308, 96);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 62px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Supreme', 256, 246);
  } else if (printKey === 'off_white') {
    // Off-White diagonal hazard stripes + crossed arrows
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.moveTo(146, 150);
    ctx.lineTo(366, 370);
    ctx.moveTo(366, 150);
    ctx.lineTo(146, 370);
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.font = '900 32px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('"OFF-WHITE"', 256, 108);
    ctx.fillText('c/o VIRGIL', 256, 434);
  } else if (printKey === 'essentials') {
    // Fear of God ESSENTIALS rubberized minimal bold print
    ctx.fillStyle = '#18181b';
    ctx.font = '900 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ESSENTIALS', 256, 232);
    ctx.font = '700 22px sans-serif';
    ctx.fillText('FEAR OF GOD', 256, 272);
  } else if (printKey === 'goyard' || printKey === 'lv') {
    // Luxury repeating chevron / monogram tile pattern
    ctx.strokeStyle = printKey === 'lv' ? '#facc15' : '#e2e8f0';
    ctx.lineWidth = 3;
    for (let y = 24; y < 512; y += 64) {
      for (let x = 24; x < 512; x += 64) {
        if (printKey === 'lv') {
          ctx.fillStyle = 'rgba(250, 204, 21, 0.72)';
          ctx.font = '900 24px Georgia, serif';
          ctx.textAlign = 'center';
          ctx.fillText((x + y) % 128 === 0 ? 'LV' : '✦', x, y);
        } else {
          ctx.beginPath();
          ctx.moveTo(x - 18, y);
          ctx.lineTo(x, y - 16);
          ctx.lineTo(x + 18, y);
          ctx.stroke();
        }
      }
    }
  } else if (printKey === 'gucci') {
    // Iconic Green-Red-Green web stripe down center + GG monogram
    ctx.fillStyle = '#166534';
    ctx.fillRect(196, 0, 120, 512);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(228, 0, 56, 512);
    ctx.fillStyle = '#facc15';
    ctx.font = '900 46px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('GUCCI', 256, 224);
  } else if (printKey === 'burberry') {
    // Classic beige/black/red nova plaid check
    ctx.fillStyle = '#d6b685';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 512; i += 128) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(i, 0, 18, 512);
      ctx.fillRect(0, i, 512, 18);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.fillRect(i + 24, 0, 12, 512);
      ctx.fillRect(0, i + 24, 512, 12);
      ctx.fillStyle = 'rgba(220, 38, 38, 0.75)';
      ctx.fillRect(i + 64, 0, 8, 512);
      ctx.fillRect(0, i + 64, 512, 8);
    }
  } else if (printKey === 'versace') {
    // Gold baroque border & central emblem
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 18;
    ctx.strokeRect(26, 26, 460, 460);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(256, 256, 86, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#171717';
    ctx.font = '900 42px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('VERSACE', 256, 270);
  } else {
    // Minimalist woven chest emblem (subtle tone-on-tone streetwear label instead of stark neon bar)
    const isLightBase = /^#[cdef]/i.test(baseHex.trim());
    ctx.fillStyle = isLightBase ? 'rgba(15,23,42,0.72)' : 'rgba(248,250,252,0.82)';
    ctx.font = '800 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BANGKOK · 88', 256, 224);
    ctx.fillStyle = isLightBase ? 'rgba(51,65,85,0.45)' : 'rgba(148,163,184,0.6)';
    ctx.fillRect(192, 240, 128, 3);
  }

  const tex = finalizeTexture(canvas);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates realistic diagonal denim / chino twill weave texture with subtle seam stitching & fading.
 */
export function getDenimPantsTexture(baseHex: string): THREE.CanvasTexture {
  const key = `pants_${baseHex}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Diagonal denim twill weave lines
  ctx.strokeStyle = 'rgba(255,255,255,0.055)';
  ctx.lineWidth = 1;
  for (let i = -256; i < 512; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
  }
  for (let i = 0; i < 2400; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97 + Math.floor(i / 256) * 23) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.065)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle worn vertical thigh highlight + outer seam shadow & copper topstitching
  const fadeGrad = ctx.createLinearGradient(0, 0, 256, 0);
  fadeGrad.addColorStop(0.0, 'rgba(0,0,0,0.22)');
  fadeGrad.addColorStop(0.25, 'rgba(255,255,255,0.06)');
  fadeGrad.addColorStop(0.5, 'rgba(255,255,255,0.09)');
  fadeGrad.addColorStop(0.75, 'rgba(255,255,255,0.05)');
  fadeGrad.addColorStop(1.0, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = fadeGrad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(217,155,78,0.34)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(8, 256);
  ctx.moveTo(248, 0);
  ctx.lineTo(248, 256);
  ctx.stroke();
  ctx.setLineDash([]);

  const tex = finalizeTexture(canvas, 1, 1);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates a soft feathered Gaussian radial ambient-occlusion contact shadow texture
 * (eliminates flat hard-edged disc shadows under characters and grounds every car onto asphalt).
 */
export function getSoftRadialShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const key = 'soft_radial_ao_shadow';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(4, 8, 16, 0.92)');
  grad.addColorStop(0.38, 'rgba(6, 10, 18, 0.68)');
  grad.addColorStop(0.72, 'rgba(8, 12, 22, 0.24)');
  grad.addColorStop(1.0, 'rgba(8, 12, 22, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates carbon fiber or subtle metallic weave texture for deep garage vehicle wraps.
 */
export function getVehicleWrapTexture(style: 'carbon' | 'matte' | 'chrome'): THREE.CanvasTexture {
  const key = `veh_wrap_${style}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const [canvas, ctx] = makeCanvas(128, 128);
  if (style === 'carbon') {
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 16) {
      for (let x = 0; x < 128; x += 16) {
        const offset = (y / 16) % 2 === 0 ? 0 : 8;
        ctx.fillStyle = '#1f2937';
        ctx.fillRect((x + offset) % 128, y, 8, 8);
        ctx.fillStyle = '#334155';
        ctx.fillRect((x + offset + 4) % 128, y + 8, 8, 8);
      }
    }
  } else {
    ctx.fillStyle = style === 'chrome' ? '#e2e8f0' : '#475569';
    ctx.fillRect(0, 0, 128, 128);
  }

  const tex = finalizeTexture(canvas, 8, 8);
  textureCache.set(key, tex);
  return tex;
}

export function disposeStreetwearTextures(): void {
  textureCache.forEach((tex) => tex.dispose());
  textureCache.clear();
}
