import * as THREE from 'three';

/**
 * High-Craft 3D Driving Visual FX & Outdoor Automotive Reflection System:
 * 1. Procedural Outdoor Sky + Sun + Horizon Studio PMREM Environment (glossy clearcoat paint on ALL devices!)
 * 2. Continuous 3D Ribbon Tire Skidmark System (dual/quad-wheel floating-origin-safe curved strips)
 * 3. World-Space Pooled Volumetric Tire Smoke Particle System (zero per-frame allocations)
 * 4. High-Speed 3D Wind-Tunnel Speed Streaks (>125 km/h & NOS/EV boost)
 */

/**
 * Builds an outdoor automotive sky/sun/city-horizon scene suitable for PMREMGenerator.fromScene().
 * Gives clearcoat car paint, tinted glass, and chrome rims realistic horizon & sun-streak reflections
 * immediately on frame 1 (both GPU and Software WebGL) instead of flat grey RoomEnvironment!
 */
export function buildOutdoorAutomotiveEnvScene(mode: 'day' | 'sunset' | 'night' = 'day'): THREE.Scene {
  const envScene = new THREE.Scene();

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    if (mode === 'night') {
      grad.addColorStop(0.0, '#071126');
      grad.addColorStop(0.35, '#132445');
      grad.addColorStop(0.49, '#334e75');
      grad.addColorStop(0.52, '#1e293b');
      grad.addColorStop(0.66, '#0b101a');
      grad.addColorStop(1.0, '#05070c');
    } else if (mode === 'sunset') {
      grad.addColorStop(0.0, '#1d3b6d');
      grad.addColorStop(0.28, '#546894');
      grad.addColorStop(0.45, '#f59e6c');
      grad.addColorStop(0.50, '#fde68a');
      grad.addColorStop(0.53, '#473d3d');
      grad.addColorStop(0.70, '#1f232b');
      grad.addColorStop(1.0, '#12151c');
    } else {
      // Crisp tropical Bangkok daylight sky with luminous horizon & dark asphalt ground reflection!
      grad.addColorStop(0.0, '#1e64b8');
      grad.addColorStop(0.24, '#5fa8e6');
      grad.addColorStop(0.43, '#cbe6fb');
      grad.addColorStop(0.495, '#fffbeb');
      grad.addColorStop(0.515, '#5b6675');
      grad.addColorStop(0.65, '#2b323d');
      grad.addColorStop(1.0, '#141820');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Bright overhead automotive softbox cloud/sky specular bands (produces gorgeous curved fender highlights!)
    ctx.fillStyle =
      mode === 'night'
        ? 'rgba(147, 197, 253, 0.35)'
        : mode === 'sunset'
        ? 'rgba(255, 224, 178, 0.65)'
        : 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(150, 72, 95, 16, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(380, 62, 110, 14, 0.05, 0, Math.PI * 2);
    ctx.fill();

    // Crisp city skyline / neon reflection strips right along the horizon line (y = 112..130)
    for (let i = 0; i < 28; i++) {
      const bx = (i * 19 + 7) % 512;
      const bw = 6 + (i % 5) * 3;
      const bh = 8 + ((i * 13) % 22);
      ctx.fillStyle =
        mode === 'night'
          ? i % 3 === 0
            ? 'rgba(56, 189, 248, 0.75)'
            : i % 3 === 1
            ? 'rgba(251, 191, 36, 0.72)'
            : 'rgba(244, 114, 182, 0.65)'
          : 'rgba(241, 245, 249, 0.42)';
      ctx.fillRect(bx, 128 - bh, bw, bh);
    }

    // Blazing directional sun / moon specular hotspot for razor-sharp metallic clearcoat glints
    const sunX = mode === 'sunset' ? 110 : 340;
    const sunY = mode === 'sunset' ? 114 : 68;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, 44);
    if (mode === 'night') {
      sunGrad.addColorStop(0, 'rgba(224, 242, 254, 1.0)');
      sunGrad.addColorStop(0.3, 'rgba(125, 211, 252, 0.55)');
      sunGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    } else if (mode === 'sunset') {
      sunGrad.addColorStop(0, 'rgba(255, 251, 235, 1.0)');
      sunGrad.addColorStop(0.3, 'rgba(251, 146, 60, 0.85)');
      sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
    } else {
      sunGrad.addColorStop(0, 'rgba(255, 255, 250, 1.0)');
      sunGrad.addColorStop(0.28, 'rgba(254, 249, 195, 0.85)');
      sunGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    }
    ctx.fillStyle = sunGrad;
    ctx.fillRect(sunX - 48, sunY - 48, 96, 96);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;

  const domeGeo = new THREE.SphereGeometry(20, 24, 16);
  const domeMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  // Emissive HDR sun & overhead highlight panels so PMREM encodes >1.0 HDR luminance!
  const sunPanelMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(mode === 'night' ? 0x60a5fa : mode === 'sunset' ? 0xfdba74 : 0xfffbeb).multiplyScalar(
      mode === 'night' ? 2.6 : 4.2
    ),
  });
  const sunPanel = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 8), sunPanelMat);
  sunPanel.position.set(mode === 'sunset' ? -12 : 10, mode === 'sunset' ? 4.2 : 11.5, 9);
  envScene.add(sunPanel);

  // Cleanly tag disposable refs on userData for immediate teardown after PMREM bake
  envScene.userData.__disposables = [tex, domeGeo, domeMat, sunPanel.geometry, sunPanelMat];
  return envScene;
}

export function disposeEnvScene(envScene: THREE.Scene): void {
  const list = envScene.userData.__disposables as Array<{ dispose: () => void }> | undefined;
  if (list) {
    for (const item of list) item.dispose();
  }
}

/**
 * Pure continuous skidmark quad strip record (tested in unit tests too!).
 */
export interface SkidQuadWorldData {
  active: boolean;
  /** 4 world corners [leftPrev, rightPrev, leftCur, rightCur] -> 12 floats */
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  x2: number;
  y2: number;
  z2: number;
  x3: number;
  y3: number;
  z3: number;
  alpha: number;
}

export interface SkidWheelTracker {
  hasPrev: boolean;
  prevX: number;
  prevY: number;
  prevZ: number;
  prevRightX: number;
  prevRightZ: number;
}

/**
 * Continuous 3D Ribbon Tire Skidmark System:
 * Renders smooth curved tire rubber tracks using a single ring-buffered dynamic BufferGeometry (1 draw call!).
 * Floating-origin safe: stores true world coordinates and rebases vertices cleanly when origin shifts.
 */
export class RibbonSkidmarkSystem {
  public readonly mesh: THREE.Mesh;
  private readonly maxQuads: number;
  private readonly quads: SkidQuadWorldData[];
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly wheelTrackers: SkidWheelTracker[];
  private cursor = 0;
  private activeQuadCount = 0;
  private lastOriginX = 0;
  private lastOriginZ = 0;

  constructor(maxQuads = 360) {
    this.maxQuads = Math.max(32, maxQuads);
    this.quads = Array.from({ length: this.maxQuads }, () => ({
      active: false,
      x0: 0,
      y0: 0,
      z0: 0,
      x1: 0,
      y1: 0,
      z1: 0,
      x2: 0,
      y2: 0,
      z2: 0,
      x3: 0,
      y3: 0,
      z3: 0,
      alpha: 0,
    }));
    // 6 vertices per quad (2 triangles)
    this.positions = new Float32Array(this.maxQuads * 6 * 3);
    this.colors = new Float32Array(this.maxQuads * 6 * 4);
    this.geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(this.colors, 4);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', posAttr);
    this.geometry.setAttribute('color', colAttr);

    this.material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;

    this.wheelTrackers = Array.from({ length: 4 }, () => ({
      hasPrev: false,
      prevX: 0,
      prevY: 0,
      prevZ: 0,
      prevRightX: 1,
      prevRightZ: 0,
    }));
  }

  public getActiveSegmentCount(): number {
    return this.activeQuadCount;
  }

  public breakAllTrails(): void {
    for (let i = 0; i < this.wheelTrackers.length; i++) {
      this.wheelTrackers[i].hasPrev = false;
    }
  }

  public updateWheelSample(
    wheelIndex: 0 | 1 | 2 | 3,
    emitting: boolean,
    wx: number,
    wy: number,
    wz: number,
    rightX: number,
    rightZ: number,
    slipIntensity: number,
    originX: number,
    originZ: number,
    halfWidth = 0.145
  ): boolean {
    const tr = this.wheelTrackers[wheelIndex];
    if (!emitting) {
      tr.hasPrev = false;
      return false;
    }

    const liftedY = wy + 0.042;
    if (!tr.hasPrev) {
      tr.hasPrev = true;
      tr.prevX = wx;
      tr.prevY = liftedY;
      tr.prevZ = wz;
      tr.prevRightX = rightX;
      tr.prevRightZ = rightZ;
      return false;
    }

    const dist = Math.hypot(wx - tr.prevX, wz - tr.prevZ);
    if (dist < 0.24) return false;
    // Break ribbon cleanly if vehicle teleported or jumped far
    if (dist > 6.5) {
      tr.prevX = wx;
      tr.prevY = liftedY;
      tr.prevZ = wz;
      tr.prevRightX = rightX;
      tr.prevRightZ = rightZ;
      return false;
    }

    const idx = this.cursor % this.maxQuads;
    this.cursor += 1;
    const q = this.quads[idx];
    if (!q.active) {
      q.active = true;
      this.activeQuadCount = Math.min(this.maxQuads, this.activeQuadCount + 1);
    }

    q.x0 = tr.prevX - tr.prevRightX * halfWidth;
    q.y0 = tr.prevY;
    q.z0 = tr.prevZ - tr.prevRightZ * halfWidth;

    q.x1 = tr.prevX + tr.prevRightX * halfWidth;
    q.y1 = tr.prevY;
    q.z1 = tr.prevZ + tr.prevRightZ * halfWidth;

    q.x2 = wx - rightX * halfWidth;
    q.y2 = liftedY;
    q.z2 = wz - rightZ * halfWidth;

    q.x3 = wx + rightX * halfWidth;
    q.y3 = liftedY;
    q.z3 = wz + rightZ * halfWidth;

    q.alpha = Math.max(0.16, Math.min(0.68, 0.22 + slipIntensity * 0.46));

    this.writeQuadToBuffers(idx, q, originX, originZ);
    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;

    tr.prevX = wx;
    tr.prevY = liftedY;
    tr.prevZ = wz;
    tr.prevRightX = rightX;
    tr.prevRightZ = rightZ;
    this.lastOriginX = originX;
    this.lastOriginZ = originZ;
    return true;
  }

  public syncOrigin(originX: number, originZ: number): void {
    if (Math.abs(originX - this.lastOriginX) < 1e-4 && Math.abs(originZ - this.lastOriginZ) < 1e-4) {
      return;
    }
    this.lastOriginX = originX;
    this.lastOriginZ = originZ;
    for (let i = 0; i < this.maxQuads; i++) {
      const q = this.quads[i];
      if (!q.active) continue;
      this.writeQuadToBuffers(i, q, originX, originZ);
    }
    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private writeQuadToBuffers(idx: number, q: SkidQuadWorldData, origX: number, origZ: number): void {
    const pBase = idx * 18;
    const x0 = q.x0 - origX;
    const z0 = q.z0 - origZ;
    const x1 = q.x1 - origX;
    const z1 = q.z1 - origZ;
    const x2 = q.x2 - origX;
    const z2 = q.z2 - origZ;
    const x3 = q.x3 - origX;
    const z3 = q.z3 - origZ;

    // Triangle 1: (0, 2, 1)
    this.positions[pBase] = x0;
    this.positions[pBase + 1] = q.y0;
    this.positions[pBase + 2] = z0;
    this.positions[pBase + 3] = x2;
    this.positions[pBase + 4] = q.y2;
    this.positions[pBase + 5] = z2;
    this.positions[pBase + 6] = x1;
    this.positions[pBase + 7] = q.y1;
    this.positions[pBase + 8] = z1;

    // Triangle 2: (1, 2, 3)
    this.positions[pBase + 9] = x1;
    this.positions[pBase + 10] = q.y1;
    this.positions[pBase + 11] = z1;
    this.positions[pBase + 12] = x2;
    this.positions[pBase + 13] = q.y2;
    this.positions[pBase + 14] = z2;
    this.positions[pBase + 15] = x3;
    this.positions[pBase + 16] = q.y3;
    this.positions[pBase + 17] = z3;

    const cBase = idx * 24;
    for (let v = 0; v < 6; v++) {
      this.colors[cBase + v * 4] = 0.04;
      this.colors[cBase + v * 4 + 1] = 0.045;
      this.colors[cBase + v * 4 + 2] = 0.055;
      this.colors[cBase + v * 4 + 3] = q.alpha;
    }
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

function createSoftSmokePuffTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    // Layered organic multi-lobe smoke cloud so puffs never look like sharp spheres!
    const lobes = [
      { x: 64, y: 64, r: 58, a: 0.72 },
      { x: 46, y: 54, r: 36, a: 0.45 },
      { x: 82, y: 58, r: 34, a: 0.42 },
      { x: 62, y: 78, r: 36, a: 0.38 },
    ];
    for (const l of lobes) {
      const g = ctx.createRadialGradient(l.x, l.y, 4, l.x, l.y, l.r);
      g.addColorStop(0, `rgba(241, 245, 249, ${l.a})`);
      g.addColorStop(0.45, `rgba(226, 232, 240, ${l.a * 0.55})`);
      g.addColorStop(1, 'rgba(203, 213, 225, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface SmokeParticle {
  active: boolean;
  wx: number;
  wy: number;
  wz: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  baseScale: number;
  maxScale: number;
  maxOpacity: number;
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
}

/**
 * World-Space Volumetric Tire Drift & Burnout Smoke System:
 * Spawns soft billowing smoke clouds in true world space behind slipping tires (stays behind car as you slide!).
 */
export class WorldTireSmokeSystem {
  public readonly group = new THREE.Group();
  private readonly particles: SmokeParticle[] = [];
  private readonly texture: THREE.CanvasTexture;
  private cursor = 0;
  private emitAccum = 0;
  private activeCount = 0;

  constructor(poolSize = 48) {
    this.texture = createSoftSmokePuffTexture();
    for (let i = 0; i < poolSize; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.texture,
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.group.add(sprite);
      this.particles.push({
        active: false,
        wx: 0,
        wy: 0,
        wz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 1,
        baseScale: 0.7,
        maxScale: 2.8,
        maxOpacity: 0.45,
        sprite,
        mat,
      });
    }
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  public spawnPuff(
    wx: number,
    wy: number,
    wz: number,
    carVx: number,
    carVz: number,
    intensity: number,
    tintHex = 0xe2e8f0
  ): void {
    const p = this.particles[this.cursor % this.particles.length];
    this.cursor += 1;
    p.active = true;
    p.wx = wx + (Math.random() - 0.5) * 0.2;
    p.wy = wy + 0.14;
    p.wz = wz + (Math.random() - 0.5) * 0.2;
    // Inherit a fraction of car momentum then billow upward and outward organically behind spinning tires
    p.vx = carVx * 0.14 + (Math.random() - 0.5) * 1.1;
    p.vy = 0.62 + Math.random() * 0.7 + intensity * 0.35;
    p.vz = carVz * 0.14 + (Math.random() - 0.5) * 1.1;
    p.age = 0;
    p.maxAge = 0.68 + Math.random() * 0.45 + intensity * 0.24;
    p.baseScale = 0.42 + intensity * 0.22;
    p.maxScale = 1.85 + intensity * 1.25;
    p.maxOpacity = Math.min(0.4, 0.18 + intensity * 0.22);
    p.mat.color.setHex(tintHex);
    p.mat.rotation = Math.random() * Math.PI * 2;
    p.sprite.visible = true;
  }

  public update(
    dt: number,
    originX: number,
    originZ: number,
    emitConfig?: {
      active: boolean;
      intensity: number;
      carVx: number;
      carVz: number;
      wheels: ReadonlyArray<{ wx: number; wy: number; wz: number }>;
      tintHex?: number;
    }
  ): void {
    if (emitConfig && emitConfig.active && emitConfig.wheels.length > 0) {
      const rateHz = 12 + emitConfig.intensity * 26;
      this.emitAccum += dt * rateHz;
      while (this.emitAccum >= 1) {
        this.emitAccum -= 1;
        for (let i = 0; i < emitConfig.wheels.length; i++) {
          const w = emitConfig.wheels[i];
          this.spawnPuff(
            w.wx,
            w.wy,
            w.wz,
            emitConfig.carVx,
            emitConfig.carVz,
            emitConfig.intensity,
            emitConfig.tintHex ?? 0xe2e8f0
          );
        }
      }
    } else {
      this.emitAccum = 0;
    }

    let count = 0;
    const drag = Math.exp(-2.4 * dt);
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      count += 1;
      const t = p.age / p.maxAge;
      p.vx *= drag;
      p.vz *= drag;
      p.wx += p.vx * dt;
      p.wy += p.vy * dt;
      p.wz += p.vz * dt;
      p.vy *= Math.exp(-0.9 * dt);

      const scale = p.baseScale + (p.maxScale - p.baseScale) * Math.pow(t, 0.65);
      const fadeIn = Math.min(1, t / 0.14);
      const fadeOut = Math.pow(1 - t, 1.45);
      p.mat.opacity = p.maxOpacity * fadeIn * fadeOut;
      p.sprite.scale.set(scale, scale, 1);
      p.sprite.position.set(p.wx - originX, p.wy, p.wz - originZ);
    }
    this.activeCount = count;
  }

  public dispose(): void {
    this.texture.dispose();
    for (const p of this.particles) {
      p.mat.dispose();
    }
  }
}

/**
 * High-Speed 3D Wind-Tunnel Speed Streaks:
 * Subtle translucent radial air streaks attached to camera space that rush past the periphery >125 km/h
 * (and glow slightly cyan during NOS / EV Overboost) for exhilarating AAA sense of velocity.
 */
export class HighSpeedStreakSystem {
  public readonly lines: THREE.LineSegments;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly uTime: { value: number };
  private readonly uSpeedNorm: { value: number };
  private readonly uColor: { value: THREE.Color };

  constructor(streakCount = 56) {
    const positions = new Float32Array(streakCount * 2 * 3);
    const endAttr = new Float32Array(streakCount * 2);

    for (let i = 0; i < streakCount; i++) {
      const angle = (i / streakCount) * Math.PI * 2 + (i % 3) * 0.21;
      const radius = 3.2 + ((i * 37) % 100) / 100 * 5.8;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius * 0.62;
      const z = -2.5 - ((i * 53) % 100) / 100 * 24.0;
      const base = i * 6;
      positions[base] = x;
      positions[base + 1] = y;
      positions[base + 2] = z;
      positions[base + 3] = x;
      positions[base + 4] = y;
      positions[base + 5] = z;
      endAttr[i * 2] = 0.0;
      endAttr[i * 2 + 1] = 1.0;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('aEnd', new THREE.BufferAttribute(endAttr, 1));

    this.uTime = { value: 0 };
    this.uSpeedNorm = { value: 0 };
    this.uColor = { value: new THREE.Color(0xe0f2fe) };

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: this.uTime,
        uSpeedNorm: this.uSpeedNorm,
        uColor: this.uColor,
      },
      vertexShader: `
        uniform float uTime;
        uniform float uSpeedNorm;
        attribute float aEnd;
        varying float vAlpha;
        void main() {
          vec3 pos = position;
          float travel = mod(-pos.z - uTime * (34.0 + uSpeedNorm * 68.0), 26.0);
          float curZ = -2.2 - travel;
          pos.z = curZ - aEnd * (1.2 + uSpeedNorm * 3.8);
          // Fade smoothly at far entry & near exit
          float edgeFade = smoothstep(0.0, 4.0, travel) * (1.0 - smoothstep(20.0, 26.0, travel));
          vAlpha = edgeFade * (1.0 - aEnd * 0.72) * uSpeedNorm * 0.34;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          gl_FragColor = vec4(uColor, vAlpha);
        }
      `,
    });

    this.lines = new THREE.LineSegments(this.geometry, this.material);
    this.lines.frustumCulled = false;
    this.lines.visible = false;
  }

  public update(nowSec: number, speedKmH: number, boostActive: boolean, visible: boolean): void {
    const cruiseNorm = Math.max(0, Math.min(1.25, (speedKmH - 120) / 145));
    const boostNorm = boostActive && speedKmH > 85 ? Math.min(0.45, ((speedKmH - 85) / 120) * 0.45) : 0;
    const speedNorm = cruiseNorm + boostNorm;
    const shouldShow = visible && speedNorm > 0.04;
    this.lines.visible = shouldShow;
    if (!shouldShow) return;
    this.uTime.value = nowSec;
    this.uSpeedNorm.value = Math.min(1.3, speedNorm);
    this.uColor.value.setHex(boostActive ? 0x38bdf8 : 0xe2e8f0);
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
