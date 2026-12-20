import * as THREE from 'three';

export interface HeadResourceTracker {
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
}

export interface BuiltSculptedHead {
  eyeBlinkGroups: THREE.Group[];
  gazePupilGroups: THREE.Group[];
  browMeshes: Array<{ mesh: THREE.Mesh; side: -1 | 1; baseY: number }>;
  upperLipMesh: THREE.Mesh;
  lowerLipMesh: THREE.Mesh;
  hairCrownMeshes: THREE.Mesh[];
  hairNapeMesh: THREE.Mesh;
  textures: THREE.Texture[];
}

export interface SculptedHeadOptions {
  /** Base radius scale: 1.0 = PlayerOnFootController (~0.162m head), 0.72 = SculptedHumanRig NPC (~0.117m head). */
  scale?: number;
  skinHex?: number;
  hairHex?: number;
  irisHex?: number;
  lipHex?: number;
  feminine?: boolean;
}

const faceTextureCache = new Map<string, THREE.CanvasTexture>();
let sharedIrisTexture: THREE.CanvasTexture | null = null;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0 || 1));
  return t * t * (3 - 2 * t);
}

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function rgba(r: number, g: number, b: number, a: number): string {
  return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;
}

/**
 * Pure analytical vertex deformation for a single seamless humanoid head mesh.
 * Exposed for unit-testing anatomical symmetry, smooth normals, and recessed sockets.
 */
export function evaluateSculptedHeadPoint(
  ux: number,
  uy: number,
  uz: number,
  radius: number,
  feminine = false
): [number, number, number] {
  // Base cranial oval (natural human proportions, narrower temples, graceful height)
  let x = ux * radius * (feminine ? 0.85 : 0.88);
  let y = uy * radius * 1.08;
  let z = uz * radius * 0.96;

  // Front face mask (uz > 0 is +Z face)
  const frontMask = smoothstep(0.05, 0.55, uz);

  // 1. Tapered V-line jawline & softly defined chin (eliminates bulbous balloon face)
  if (uy < 0.08) {
    const downT = smoothstep(0.08, -0.92, uy);
    const sideMask = smoothstep(0.12, 0.75, Math.abs(ux));
    const jawTaper = (feminine ? 0.34 : 0.27) * downT * (0.55 + 0.45 * sideMask);
    x *= 1 - jawTaper;
    // Slight clean jaw angle near ears, narrowing cleanly toward chin
    const chinFactor = Math.exp(-((ux * ux) / 0.14) - ((uy + 0.84) * (uy + 0.84)) / 0.14) * frontMask;
    y -= chinFactor * radius * 0.085;
    z += chinFactor * radius * 0.065;
  }

  // 2. Subtle temple slimming & contoured cheekbones (high-fashion / stylized AAA look)
  const templeMask =
    Math.exp(-((Math.abs(ux) - 0.76) ** 2) / 0.08 - ((uy - 0.24) ** 2) / 0.09) * smoothstep(-0.1, 0.6, uz);
  x *= 1 - templeMask * 0.06;

  const cheekMask =
    Math.exp(-((Math.abs(ux) - 0.52) ** 2) / 0.07 - ((uy + 0.1) ** 2) / 0.065) * frontMask;
  x += Math.sign(ux) * cheekMask * radius * 0.022;
  z += cheekMask * radius * 0.028;

  // 3. Natural recessed orbital sockets so eyes sit inside the skull instead of bulging out
  const eyeSocket =
    Math.exp(-((Math.abs(ux) - 0.33) ** 2) / 0.036 - ((uy - 0.06) ** 2) / 0.024) * frontMask;
  z -= eyeSocket * radius * 0.085;

  // 4. Gentle organic brow arch (replaces ugly blocky brow slab!)
  const browArch =
    Math.exp(-((Math.abs(ux) - 0.31) ** 2) / 0.065 - ((uy - 0.23) ** 2) / 0.016) * frontMask;
  z += browArch * radius * (feminine ? 0.024 : 0.042);

  // 5. Seamless sculpted nose bridge, refined tip & soft nostril wings (replaces box + clown ball!)
  const noseBridge =
    Math.exp(-((ux * ux) / 0.0095) - ((uy + 0.06) ** 2) / 0.048) * smoothstep(0.55, 0.92, uz);
  const noseTip =
    Math.exp(-((ux * ux) / 0.012) - ((uy + 0.2) ** 2) / 0.011) * smoothstep(0.6, 0.94, uz);
  const nostrilWing =
    Math.exp(-((Math.abs(ux) - 0.095) ** 2) / 0.0045 - ((uy + 0.235) ** 2) / 0.0065) * smoothstep(0.6, 0.92, uz);
  const noseLift = noseBridge * 0.085 + noseTip * 0.115 + nostrilWing * 0.042;
  z += noseLift * radius;
  y -= noseTip * radius * 0.015;

  // 6. Soft philtrum + natural sculpted lip mound + subtle labiomental dip above chin
  const upperLipBump =
    Math.exp(-((ux * ux) / 0.032) - ((uy + 0.415) ** 2) / 0.0045) * smoothstep(0.55, 0.9, uz);
  const lowerLipBump =
    Math.exp(-((ux * ux) / 0.026) - ((uy + 0.485) ** 2) / 0.0055) * smoothstep(0.55, 0.9, uz);
  const mouthSeam =
    Math.exp(-((ux * ux) / 0.035) - ((uy + 0.45) ** 2) / 0.0014) * smoothstep(0.55, 0.9, uz);
  const chinDip =
    Math.exp(-((ux * ux) / 0.045) - ((uy + 0.59) ** 2) / 0.008) * smoothstep(0.5, 0.88, uz);
  z += (upperLipBump * 0.042 + lowerLipBump * 0.045 - mouthSeam * 0.022 - chinDip * 0.028) * radius;

  // 7. Gently flatten the lower back of skull into the neck transition
  if (uz < -0.35 && uy < -0.25) {
    const backNeck = smoothstep(-0.35, -0.85, uz) * smoothstep(-0.25, -0.85, uy);
    z += backNeck * radius * 0.09;
  }

  return [x, y, z];
}

function createSculptedHeadGeometry(radius: number, feminine: boolean): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 36, 28);
  // Rotate so UV (u=0.5, v=0.5) faces dead-center FRONT (+Z) and seam hides in back hair (-Z)!
  geo.rotateY(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const len = Math.hypot(vx, vy, vz) || 1;
    const [sx, sy, sz] = evaluateSculptedHeadPoint(vx / len, vy / len, vz / len, radius, feminine);
    pos.setXYZ(i, sx, sy, sz);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a clean 512x512 stylized skin & facial shading map aligned with rotateY(-PI/2) SphereGeometry UVs:
 * u = 0.5 is center of face (+Z); v = 0.5 is equator (y = 0); canvas Y = (1 - v) * H.
 */
function getOrCreateFaceSkinTexture(
  skinHex: number,
  lipHex: number,
  feminine: boolean
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const key = `${skinHex.toString(16)}_${lipHex.toString(16)}_${feminine ? 'f' : 'm'}`;
  const cached = faceTextureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const [sr, sg, sb] = hexToRgb(skinHex);
  const [lr, lg, lb] = hexToRgb(lipHex);

  // Base smooth warm skin tone
  ctx.fillStyle = `rgb(${sr},${sg},${sb})`;
  ctx.fillRect(0, 0, W, H);

  // Subtle vertical forehead-to-chin warm shading gradient (soft subsurface feel)
  const vertGrad = ctx.createLinearGradient(0, 0, 0, H);
  vertGrad.addColorStop(0.0, rgba(sr * 0.92, sg * 0.89, sb * 0.87, 0.35));
  vertGrad.addColorStop(0.32, rgba(Math.min(255, sr + 14), Math.min(255, sg + 11), Math.min(255, sb + 8), 0.35));
  vertGrad.addColorStop(0.55, rgba(sr, sg, sb, 0));
  vertGrad.addColorStop(0.84, rgba(sr * 0.84, sg * 0.77, sb * 0.74, 0.45));
  vertGrad.addColorStop(1.0, rgba(sr * 0.72, sg * 0.64, sb * 0.6, 0.6));
  ctx.fillStyle = vertGrad;
  ctx.fillRect(0, 0, W, H);

  // Helper converting front normalized (nx, ny) roughly to UV canvas pixels
  const px = (nx: number) => W * (0.5 + (Math.asin(Math.max(-0.98, Math.min(0.98, nx))) / (Math.PI * 2)));
  const py = (ny: number) => H * (0.5 - Math.asin(Math.max(-0.98, Math.min(0.98, ny))) / Math.PI);

  // Warm healthy peach-rose cheek blush (fresh & natural)
  const blushAlpha = feminine ? 0.28 : 0.16;
  for (const side of [-1, 1] as const) {
    const cx = px(side * 0.43);
    const cy = py(-0.11);
    const bg = ctx.createRadialGradient(cx, cy, 4, cx, cy, 36);
    bg.addColorStop(0, rgba(218, 114, 98, blushAlpha));
    bg.addColorStop(1, rgba(218, 114, 98, 0));
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, 36, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft orbital socket ambient occlusion + crisp upper eyelid crease & lash line
  for (const side of [-1, 1] as const) {
    const ex = px(side * 0.32);
    const ey = py(0.06);
    const sockGrad = ctx.createRadialGradient(ex, ey, 3, ex, ey, 24);
    sockGrad.addColorStop(0, rgba(sr * 0.62, sg * 0.5, sb * 0.45, 0.42));
    sockGrad.addColorStop(0.65, rgba(sr * 0.74, sg * 0.62, sb * 0.56, 0.18));
    sockGrad.addColorStop(1, rgba(sr, sg, sb, 0));
    ctx.fillStyle = sockGrad;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 24, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle natural upper-lid shadow + soft double-eyelid crease
    ctx.strokeStyle = rgba(sr * 0.46, sg * 0.34, sb * 0.29, 0.46);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ex - 15 * side, ey - 6);
    ctx.quadraticCurveTo(ex, ey - 15.5, ex + 14 * side, ey - 5);
    ctx.stroke();

    // Soft feathered lashline contour & gentle lower-eye tear-trough warmth
    ctx.strokeStyle = rgba(26, 18, 15, feminine ? 0.84 : 0.68);
    ctx.lineWidth = feminine ? 2.6 : 2.0;
    ctx.beginPath();
    ctx.moveTo(ex - 14 * side, ey - 1);
    ctx.quadraticCurveTo(ex, ey - 8.5, ex + 15 * side, ey - 1.5);
    ctx.stroke();

    ctx.strokeStyle = rgba(sr * 0.72, sg * 0.56, sb * 0.5, 0.26);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(ex - 10 * side, ey + 9);
    ctx.quadraticCurveTo(ex, ey + 13, ex + 10 * side, ey + 8.5);
    ctx.stroke();
  }

  // Soft natural forehead hairline gradient shadow so hair meets skin organically instead of a hard plastic edge
  const hairlineGrad = ctx.createLinearGradient(0, 0, 0, py(0.32));
  hairlineGrad.addColorStop(0.0, rgba(sr * 0.42, sg * 0.33, sb * 0.29, 0.52));
  hairlineGrad.addColorStop(0.68, rgba(sr * 0.62, sg * 0.5, sb * 0.44, 0.22));
  hairlineGrad.addColorStop(1.0, rgba(sr, sg, sb, 0));
  ctx.fillStyle = hairlineGrad;
  ctx.fillRect(0, 0, W, py(0.32));

  // Refined nose bridge specular highlight + subtle side contours & soft underside shadow
  const noseX = px(0);
  const noseTopY = py(0.08);
  const noseTipY = py(-0.2);
  for (const side of [-1, 1] as const) {
    const sideGrad = ctx.createLinearGradient(px(side * 0.085), noseTopY, px(side * 0.13), noseTipY);
    sideGrad.addColorStop(0, rgba(sr * 0.66, sg * 0.54, sb * 0.48, 0.28));
    sideGrad.addColorStop(1, rgba(sr * 0.66, sg * 0.54, sb * 0.48, 0));
    ctx.fillStyle = sideGrad;
    ctx.beginPath();
    ctx.ellipse(px(side * 0.085), (noseTopY + noseTipY) * 0.52, 5.5, Math.abs(noseTipY - noseTopY) * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const noseGrad = ctx.createLinearGradient(noseX, noseTopY, noseX, noseTipY);
  noseGrad.addColorStop(0, rgba(255, 240, 224, 0.26));
  noseGrad.addColorStop(0.85, rgba(255, 236, 218, 0.32));
  noseGrad.addColorStop(1, rgba(255, 236, 218, 0));
  ctx.fillStyle = noseGrad;
  ctx.beginPath();
  ctx.ellipse(noseX, (noseTopY + noseTipY) * 0.5, 5.2, Math.abs(noseTipY - noseTopY) * 0.54, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft nostril shadow dots (subtle, realistic)
  ctx.fillStyle = rgba(sr * 0.42, sg * 0.3, sb * 0.25, 0.68);
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.ellipse(px(side * 0.065), py(-0.252), 3.8, 2.0, side * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft under-nose shadow
  const underNose = ctx.createRadialGradient(noseX, py(-0.285), 1, noseX, py(-0.285), 16);
  underNose.addColorStop(0, rgba(sr * 0.58, sg * 0.46, sb * 0.4, 0.38));
  underNose.addColorStop(1, rgba(sr, sg, sb, 0));
  ctx.fillStyle = underNose;
  ctx.beginPath();
  ctx.ellipse(noseX, py(-0.285), 16, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft, natural sculpted lips with cupid's bow & lower-lip sheen (NO ugly brick lips!)
  const mouthY = py(-0.442);
  const lipW = feminine ? 18.5 : 20.0;

  // Upper lip with cupid's bow
  ctx.fillStyle = rgba(lr, lg, lb, feminine ? 0.92 : 0.78);
  ctx.beginPath();
  ctx.moveTo(noseX - lipW, mouthY);
  ctx.quadraticCurveTo(noseX - lipW * 0.42, mouthY - 7.0, noseX, mouthY - 3.0);
  ctx.quadraticCurveTo(noseX + lipW * 0.42, mouthY - 7.0, noseX + lipW, mouthY);
  ctx.quadraticCurveTo(noseX, mouthY + 1.8, noseX - lipW, mouthY);
  ctx.fill();

  // Lower lip fuller soft pillow
  ctx.fillStyle = rgba(Math.min(255, lr + 14), Math.min(255, lg + 10), Math.min(255, lb + 8), feminine ? 0.88 : 0.72);
  ctx.beginPath();
  ctx.moveTo(noseX - lipW * 0.9, mouthY + 0.6);
  ctx.quadraticCurveTo(noseX, mouthY + 10.5, noseX + lipW * 0.9, mouthY + 0.6);
  ctx.quadraticCurveTo(noseX, mouthY + 2.4, noseX - lipW * 0.9, mouthY + 0.6);
  ctx.fill();

  // Crisp subtle mouth parting line + gentle warm smile corners
  ctx.strokeStyle = rgba(sr * 0.36, sg * 0.22, sb * 0.2, 0.82);
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(noseX - lipW - 1.8, mouthY - 0.8);
  ctx.quadraticCurveTo(noseX, mouthY + 2.6, noseX + lipW + 1.8, mouthY - 0.8);
  ctx.stroke();

  // Lower lip subtle specular highlight
  ctx.fillStyle = rgba(255, 240, 236, feminine ? 0.38 : 0.22);
  ctx.beginPath();
  ctx.ellipse(noseX, mouthY + 4.8, 8.0, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle shadow directly below lower lip (chin contour)
  const underLip = ctx.createRadialGradient(noseX, mouthY + 14, 1, noseX, mouthY + 14, 15);
  underLip.addColorStop(0, rgba(sr * 0.6, sg * 0.48, sb * 0.43, 0.36));
  underLip.addColorStop(1, rgba(sr, sg, sb, 0));
  ctx.fillStyle = underLip;
  ctx.beginPath();
  ctx.ellipse(noseX, mouthY + 14, 15, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  faceTextureCache.set(key, tex);
  return tex;
}

/** Crisp 128x128 radial iris texture with limbal ring, warm brown fibers, pupil, and dual glossy catchlights. */
function getOrCreateIrisTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (sharedIrisTexture) return sharedIrisTexture;

  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const c = S / 2;
  ctx.clearRect(0, 0, S, S);

  // Crisp dark limbal ring + warm layered hazel-brown iris depth
  const grad = ctx.createRadialGradient(c, c, S * 0.14, c, c, S * 0.48);
  grad.addColorStop(0.0, '#090605');
  grad.addColorStop(0.36, '#3a2214');
  grad.addColorStop(0.62, '#694025');
  grad.addColorStop(0.84, '#24150d');
  grad.addColorStop(1.0, '#0c0705');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(c, c, S * 0.48, 0, Math.PI * 2);
  ctx.fill();

  // Subtle iris radial fibers
  ctx.strokeStyle = 'rgba(192, 138, 92, 0.26)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * S * 0.19, c + Math.sin(a) * S * 0.19);
    ctx.lineTo(c + Math.cos(a) * S * 0.42, c + Math.sin(a) * S * 0.42);
    ctx.stroke();
  }

  // Deep black pupil
  ctx.fillStyle = '#070709';
  ctx.beginPath();
  ctx.arc(c, c, S * 0.22, 0, Math.PI * 2);
  ctx.fill();

  // Bright primary & secondary window catchlights (gives real life to the eyes!)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.beginPath();
  ctx.arc(c + S * 0.14, c - S * 0.14, S * 0.095, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(224, 242, 254, 0.62)';
  ctx.beginPath();
  ctx.arc(c - S * 0.12, c + S * 0.15, S * 0.048, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  sharedIrisTexture = tex;
  return tex;
}

/**
 * Builds a complete, seamless, modern stylized 3D humanoid head (smooth sculpted manifold,
 * painted skin/eye/lip shading, recessed almond eyes with blinking eyelids, tapered brows,
 * sculpted ears, and sleek high-hairline contemporary hair) attached into `headGroup`.
 */
export function buildSculptedCharacterHead(
  headGroup: THREE.Group,
  tracker: HeadResourceTracker,
  opts: SculptedHeadOptions = {}
): BuiltSculptedHead {
  const s = opts.scale ?? 1.0;
  const feminine = Boolean(opts.feminine);
  // Warm natural skin tone that stays rich and never washes out to white under indoor lights
  const skinHex = opts.skinHex ?? (feminine ? 0xe4b896 : 0xdba982);
  const hairHex = opts.hairHex ?? 0x18181b;
  const lipHex = opts.lipHex ?? (feminine ? 0xc85d62 : 0xb2645a);
  const baseRadius = 0.162 * s;

  const faceTex = getOrCreateFaceSkinTexture(skinHex, lipHex, feminine);
  const irisTex = getOrCreateIrisTexture();

  const headSkinMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: faceTex ? 0xf5ece4 : skinHex,
      map: faceTex ?? undefined,
      roughness: 0.74,
      metalness: 0.0,
    })
  );
  const earSkinMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: skinHex,
      roughness: 0.74,
      metalness: 0.0,
    })
  );
  const hairMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: hairHex,
      roughness: 0.62,
      metalness: 0.06,
    })
  );
  const hairHighlightMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(hairHex).offsetHSL(0, 0, 0.05),
      roughness: 0.54,
      metalness: 0.08,
    })
  );
  const scleraMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.02 })
  );
  const irisMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: irisTex ? 0xffffff : opts.irisHex ?? 0x2b1b12,
      map: irisTex ?? undefined,
      roughness: 0.12,
      metalness: 0.05,
      transparent: Boolean(irisTex),
    })
  );
  const lashMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x111013, roughness: 0.45 })
  );
  const lipAccentMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: lipHex,
      roughness: 0.45,
      transparent: true,
      opacity: 0.34,
    })
  );

  // 1. Single Seamless Sculpted Head Manifold (zero seams between cranium, cheeks, nose, jaw & chin!)
  const headGeo = tracker.trackGeo(createSculptedHeadGeometry(baseRadius, feminine));
  const headMesh = new THREE.Mesh(headGeo, headSkinMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  // 2. Unobstructed Almond Eyes + Sleek Curved Eyelids + Tapered Arched Brows + Sculpted Ears
  const eyeBlinkGroups: THREE.Group[] = [];
  const gazePupilGroups: THREE.Group[] = [];
  const browMeshes: Array<{ mesh: THREE.Mesh; side: -1 | 1; baseY: number }> = [];

  const scleraGeo = tracker.trackGeo(new THREE.SphereGeometry(0.0205 * s, 16, 12));
  const irisDiscGeo = tracker.trackGeo(new THREE.CircleGeometry(0.0134 * s, 18));
  const lidGeo = tracker.trackGeo(
    new THREE.SphereGeometry(0.0218 * s, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.34)
  );
  const browGeo = tracker.trackGeo(new THREE.CapsuleGeometry(0.0038 * s, 0.041 * s, 4, 8));
  browGeo.rotateZ(Math.PI / 2);
  const earOuterGeo = tracker.trackGeo(new THREE.SphereGeometry(0.032 * s, 10, 10));
  const earInnerGeo = tracker.trackGeo(new THREE.SphereGeometry(0.019 * s, 8, 8));
  const earInnerMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(skinHex).multiplyScalar(0.82),
      roughness: 0.72,
    })
  );

  for (const side of [-1, 1] as const) {
    const eyeGroup = new THREE.Group();
    // Flush inside sculpted orbital socket — clearly readable, expressive, zero bug-eye
    eyeGroup.position.set(side * 0.047 * s, 0.012 * s, 0.128 * s);
    eyeGroup.rotation.y = side * 0.18;

    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    sclera.scale.set(1.18, 0.82, 0.68);

    const gazeGroup = new THREE.Group();
    const irisDisc = new THREE.Mesh(irisDiscGeo, irisMat);
    irisDisc.position.set(0, 0, 0.0165 * s);
    gazeGroup.add(irisDisc);

    // Sleek dark upper eyelid lash rim hugging only the top curve of the eye
    const upperLid = new THREE.Mesh(lidGeo, lashMat);
    upperLid.scale.set(1.2, 0.84, 0.72);
    upperLid.rotation.x = -0.24;
    upperLid.position.set(0, 0.0022 * s, 0.0006 * s);

    eyeGroup.add(sclera, gazeGroup, upperLid);
    headGroup.add(eyeGroup);
    eyeBlinkGroups.push(eyeGroup);
    gazePupilGroups.push(gazeGroup);

    // Crisp slim arched eyebrow sitting cleanly above the eye socket
    const brow = new THREE.Mesh(browGeo, hairMat);
    const baseY = (feminine ? 0.047 : 0.045) * s;
    brow.position.set(side * 0.049 * s, baseY, 0.143 * s);
    brow.rotation.z = side * (feminine ? -0.11 : -0.07);
    brow.rotation.y = side * 0.24;
    brow.scale.set(1.0, feminine ? 0.78 : 1.0, 0.62);
    headGroup.add(brow);
    browMeshes.push({ mesh: brow, side, baseY });

    // Sculpted Ears angled organically against the sides of the head
    const earOuter = new THREE.Mesh(earOuterGeo, earSkinMat);
    earOuter.scale.set(0.36, 1.12, 0.66);
    earOuter.position.set(side * 0.143 * s, -0.008 * s, -0.008 * s);
    earOuter.rotation.y = side * -0.18;
    const earInner = new THREE.Mesh(earInnerGeo, earInnerMat);
    earInner.scale.set(0.3, 0.94, 0.54);
    earInner.position.set(side * 0.148 * s, -0.009 * s, -0.004 * s);
    earInner.rotation.y = side * -0.18;
    headGroup.add(earOuter, earInner);
  }

  // Subtle translucent lip expression anchors (keeps characterAnimationController expressions smooth with zero blocky bricks!)
  const upperLipMesh = new THREE.Mesh(
    tracker.trackGeo(new THREE.CapsuleGeometry(0.0042 * s, 0.03 * s, 4, 8)),
    lipAccentMat
  );
  upperLipMesh.rotation.z = Math.PI / 2;
  upperLipMesh.position.set(0, -0.074 * s, 0.134 * s);
  const lowerLipMesh = new THREE.Mesh(
    tracker.trackGeo(new THREE.CapsuleGeometry(0.0046 * s, 0.025 * s, 4, 8)),
    lipAccentMat
  );
  lowerLipMesh.rotation.z = Math.PI / 2;
  lowerLipMesh.position.set(0, -0.082 * s, 0.132 * s);
  headGroup.add(upperLipMesh, lowerLipMesh);

  // 3. Sleek Sculpted Contemporary Hair (High clean hairline — 100% clear of brows & eyes, zero lumpy capsules!)
  const hairCrownMeshes: THREE.Mesh[] = [];

  // Primary smooth cranial cap tilted cleanly back so front hairline sits high on the forehead (~y = +0.11s)
  const mainCrown = new THREE.Mesh(
    tracker.trackGeo(new THREE.SphereGeometry(0.165 * s, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.44)),
    hairMat
  );
  mainCrown.scale.set(0.93, 1.05, 1.02);
  mainCrown.position.set(0, 0.038 * s, -0.02 * s);
  mainCrown.rotation.x = -0.24;
  mainCrown.castShadow = true;
  headGroup.add(mainCrown);
  hairCrownMeshes.push(mainCrown);

  // Smooth sculpted top hair volume swept slightly to the right (natural modern two-block silhouette)
  const topSweep = new THREE.Mesh(
    tracker.trackGeo(new THREE.SphereGeometry(0.142 * s, 18, 12)),
    hairHighlightMat
  );
  topSweep.scale.set(0.96, 0.56, 1.04);
  topSweep.position.set(0.012 * s, 0.132 * s, -0.006 * s);
  topSweep.rotation.set(-0.14, 0.08, -0.08);
  headGroup.add(topSweep);
  hairCrownMeshes.push(topSweep);

  // Sleek tapered 60/40 side-parted forehead bangs curving high along the temples (completely above eyebrows!)
  const bangGeo = tracker.trackGeo(new THREE.SphereGeometry(0.056 * s, 14, 10));
  const leftBang = new THREE.Mesh(bangGeo, hairMat);
  leftBang.scale.set(1.25, 0.46, 0.72);
  leftBang.position.set(-0.068 * s, 0.116 * s, 0.098 * s);
  leftBang.rotation.set(0.26, -0.36, 0.34);
  headGroup.add(leftBang);
  hairCrownMeshes.push(leftBang);

  const rightBang = new THREE.Mesh(bangGeo, hairHighlightMat);
  rightBang.scale.set(1.42, 0.48, 0.74);
  rightBang.position.set(0.056 * s, 0.122 * s, 0.102 * s);
  rightBang.rotation.set(0.24, 0.32, -0.28);
  headGroup.add(rightBang);
  hairCrownMeshes.push(rightBang);

  // Slim flat temple hair edges framing the sides cleanly above the ears
  const templeGeo = tracker.trackGeo(new THREE.SphereGeometry(0.062 * s, 12, 10));
  for (const side of [-1, 1] as const) {
    const templeHair = new THREE.Mesh(templeGeo, hairMat);
    templeHair.scale.set(0.32, 0.92, 0.68);
    templeHair.position.set(side * 0.132 * s, 0.052 * s, 0.018 * s);
    templeHair.rotation.set(0.06, side * 0.14, side * -0.1);
    headGroup.add(templeHair);
    hairCrownMeshes.push(templeHair);
  }

  // Back hair & tapered undercut nape (or flowing layered back hair for feminine characters)
  const hairBack = new THREE.Mesh(
    tracker.trackGeo(new THREE.SphereGeometry(0.156 * s, 16, 12)),
    hairMat
  );
  hairBack.scale.set(0.92, feminine ? 1.08 : 0.88, 0.72);
  hairBack.position.set(0, feminine ? -0.022 * s : 0.008 * s, -0.078 * s);
  headGroup.add(hairBack);
  hairCrownMeshes.push(hairBack);

  const hairNapeMesh = new THREE.Mesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(
        (feminine ? 0.145 : 0.136) * s,
        (feminine ? 0.162 : 0.098) * s,
        (feminine ? 0.24 : 0.125) * s,
        14
      )
    ),
    hairMat
  );
  hairNapeMesh.scale.set(0.92, 1.0, feminine ? 0.62 : 0.54);
  hairNapeMesh.position.set(0, (feminine ? -0.135 : -0.082) * s, -0.092 * s);
  headGroup.add(hairNapeMesh);

  return {
    eyeBlinkGroups,
    gazePupilGroups,
    browMeshes,
    upperLipMesh,
    lowerLipMesh,
    hairCrownMeshes,
    hairNapeMesh,
    textures: [], // cached textures are shared across instances
  };
}
