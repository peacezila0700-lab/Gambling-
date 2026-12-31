import * as THREE from 'three';
import { CSM } from 'three/examples/jsm/csm/CSM.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { SSRPass } from 'three/examples/jsm/postprocessing/SSRPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { N8AOPass } from 'n8ao';
import {
  getDeviceHardwareBudget,
  isMobileOrTabletDevice,
  shouldUpdateShadowCascade,
} from './perfUtils';

export type GraphicsQualityPreset = 'potato' | 'medium' | 'high' | 'ultra_rtx';
export type TrafficDensityLevel = 'off' | 'low' | 'normal' | 'high';
export type DrawDistanceLevel = 'short' | 'medium' | 'far';
export type ShadowQualityLevel = 'off' | 'low' | 'high';
export type FpsCapOption = 0 | 30 | 60;

export interface GraphicsSettings {
  preset: GraphicsQualityPreset;
  /** Resolution upscaling factor (0.45–1.0 internal res upscaled to full screen) */
  renderScale: number;
  shadows: boolean;
  shadowQuality: ShadowQualityLevel;
  /** Screen-space road reflections & planar Water.js mirror pass */
  ssr: boolean;
  /** Master post-FX flag (kept synced with bloom/gtao/smaa) */
  postFx: boolean;
  bloom: boolean;
  gtao: boolean;
  smaa: boolean;
  fog: boolean;
  drawDistance: DrawDistanceLevel;
  density: TrafficDensityLevel;
  fpsCap: FpsCapOption;
}

const GFX_STORAGE_KEY = 'bkk_miami_gfx_settings_v2';

export function getPresetDefaults(preset: GraphicsQualityPreset): GraphicsSettings {
  switch (preset) {
    case 'potato':
      return {
        preset: 'potato',
        renderScale: 0.55,
        shadows: false,
        shadowQuality: 'off',
        ssr: false,
        postFx: false,
        bloom: false,
        gtao: false,
        smaa: false,
        fog: true,
        drawDistance: 'short',
        density: 'low',
        fpsCap: 60,
      };
    case 'medium':
      return {
        preset: 'medium',
        renderScale: 0.8,
        shadows: true,
        shadowQuality: 'low', // 1-2 cascade shadows (crisp car & building shadows at 60 FPS on mobile/tablet)
        ssr: false, // Water uses animated Fresnel wave shader directly (zero heavy SSR pass overhead)
        postFx: true,
        bloom: true,
        gtao: false,
        smaa: false,
        fog: true,
        drawDistance: 'medium',
        density: 'normal',
        fpsCap: 60,
      };
    case 'high':
      return {
        preset: 'high',
        renderScale: 0.92,
        shadows: true,
        shadowQuality: 'high', // Crisp 2-cascade 2048px CSM shadows (razor-sharp nearby, 33% fewer shadow draw calls!)
        ssr: false,
        postFx: true,
        bloom: true,
        gtao: false, // Reserve heavy N8AOPass for ultra_rtx so high preset locks buttery 60 FPS
        smaa: true,
        fog: true,
        drawDistance: 'far',
        density: 'normal',
        fpsCap: 0,
      };
    case 'ultra_rtx':
    default:
      return {
        preset: 'ultra_rtx',
        renderScale: 1.0,
        shadows: true,
        shadowQuality: 'high',
        ssr: false,
        postFx: true,
        bloom: true,
        gtao: true,
        smaa: true,
        fog: true,
        drawDistance: 'far',
        density: 'high',
        fpsCap: 0,
      };
  }
}

export function detectRecommendedGraphicsSettings(opts?: {
  rendererStr?: string;
  userAgent?: string;
  viewport?: { width: number; height: number; dpr: number; maxTouchPoints?: number };
  searchStr?: string;
}): GraphicsSettings {
  if (typeof window === 'undefined' && !opts) return getPresetDefaults('medium');
  const hw = getDeviceHardwareBudget({
    rendererStr: opts?.rendererStr,
    userAgent: opts?.userAgent,
    viewport: opts?.viewport,
    searchStr: opts?.searchStr,
  });

  if (typeof window !== 'undefined' && !opts) {
    try {
      const raw = window.localStorage.getItem(GFX_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<GraphicsSettings>;
        if (parsed && typeof parsed.renderScale === 'number' && parsed.preset) {
          const base = getPresetDefaults(parsed.preset);
          const shadows = typeof parsed.shadows === 'boolean' ? parsed.shadows : base.shadows;
          const bloom = typeof parsed.bloom === 'boolean' ? parsed.bloom : base.bloom;
          const gtao = typeof parsed.gtao === 'boolean' ? parsed.gtao : base.gtao;
          const smaa = typeof parsed.smaa === 'boolean' ? parsed.smaa : base.smaa;
          return {
            preset: parsed.preset,
            renderScale: Math.max(0.45, Math.min(1.0, parsed.renderScale)),
            shadows,
            shadowQuality: parsed.shadowQuality ?? (shadows ? base.shadowQuality : 'off'),
            ssr: typeof parsed.ssr === 'boolean' ? parsed.ssr : base.ssr,
            postFx: bloom || gtao || smaa,
            bloom,
            gtao,
            smaa,
            fog: typeof parsed.fog === 'boolean' ? parsed.fog : base.fog,
            drawDistance: parsed.drawDistance ?? base.drawDistance,
            density: parsed.density ?? base.density,
            fpsCap: parsed.fpsCap ?? base.fpsCap,
          };
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  if (hw.profile === 'xiaomi_pad6') {
    // Dedicated Xiaomi Pad 6 (SD870 / Adreno 650 TBDR / 2880×1800 / 144Hz):
    // single tight 1024px PCFShadowMap + direct ACES forward render (zero offscreen HDR FBO overhead!)
    return {
      ...getPresetDefaults('medium'),
      renderScale: 1.0, // DPR is already capped at 1.15 in threeScene for crisp ~1470×920 native shading
      shadows: true,
      shadowQuality: 'low',
      ssr: false,
      bloom: false,
      gtao: false,
      smaa: false,
      postFx: false,
      drawDistance: 'medium',
      density: 'normal',
      fpsCap: 60,
    };
  }

  if (hw.profile === 'mobile_tablet') {
    return {
      ...getPresetDefaults('medium'),
      renderScale: 0.85,
      bloom: false,
      postFx: false,
      smaa: false,
      gtao: false,
      ssr: false,
      fpsCap: 60,
    };
  }
  return getPresetDefaults('high');
}

export function saveGraphicsSettings(settings: GraphicsSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GFX_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export interface CinematicPostFxParams {
  bloomStrength: number;
  bloomThreshold: number;
  saturation: number;
  contrast: number;
  vignetteStrength: number;
  chromaticAberration: number;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function computeCinematicPostFxParams(
  preset: GraphicsQualityPreset,
  nightFactor: number,
  boostFactor: number
): CinematicPostFxParams {
  const night = clamp01(Number.isFinite(nightFactor) ? nightFactor : 0);
  const boost = clamp01(Number.isFinite(boostFactor) ? boostFactor : 0);
  let bloomStrength = 0;
  if (preset === 'medium') bloomStrength = 0.22 + night * 0.16;
  else if (preset === 'high') bloomStrength = 0.28 + night * 0.22;
  else if (preset === 'ultra_rtx') bloomStrength = 0.34 + night * 0.26;
  return {
    bloomStrength,
    bloomThreshold: 0.92 - night * 0.06,
    saturation: 1.16 + night * 0.06,
    contrast: 1.05 + night * 0.03,
    vignetteStrength: 0.16 + boost * 0.2,
    chromaticAberration: boost * 0.0032,
  };
}

export const CINEMATIC_GRADING_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uSaturation: { value: 1.12 },
    uContrast: { value: 1.04 },
    uVignette: { value: 0.16 },
    uChromatic: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignette;
    uniform float uChromatic;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      vec3 color;
      if (uChromatic > 0.0001) {
        vec2 offset = centered * uChromatic * (0.4 + dist * 1.4);
        color.r = texture2D(tDiffuse, vUv + offset).r;
        color.g = texture2D(tDiffuse, vUv).g;
        color.b = texture2D(tDiffuse, vUv - offset).b;
      } else {
        color = texture2D(tDiffuse, vUv).rgb;
      }

      // Perceptual luminance saturation boost (counteracts AgX highlight desaturation)
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(luma), color, uSaturation);

      // Gentle filmic contrast around mid-grey
      color = (color - 0.5) * uContrast + 0.5;

      // Smooth radial vignette (intensifies during NOS/EV boost and high speed)
      float vig = smoothstep(0.36, 0.92, dist);
      color *= 1.0 - vig * uVignette;

      gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
    }
  `,
};

export interface RtxPipelineOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  width: number;
  height: number;
  isSoftwareGl: boolean;
  initialSettings?: GraphicsSettings;
  ssrSelects?: THREE.Mesh[];
}

export class RtxPipelineController {
  public readonly isSoftwareGl: boolean;
  public settings: GraphicsSettings;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private width: number;
  private height: number;
  private ssrSelects: THREE.Mesh[] | null;

  private csm: CSM | null = null;
  private registeredCsmMats = new WeakSet<THREE.Material>();

  private composer: EffectComposer | null = null;
  private composerTarget: THREE.WebGLRenderTarget | null = null;
  private renderPass: RenderPass | null = null;
  private ssrPass: SSRPass | null = null;
  private n8aoPass: N8AOPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private smaaPass: SMAAPass | null = null;
  private outputPass: OutputPass | null = null;
  private gradingPass: ShaderPass | null = null;

  private usesHardwareMsaa = false;
  private lastFlagSig = '';
  private lastSunIntensity = -1;
  private lastSunColorHex = -1;
  private lastSunDirX = 0;
  private lastSunDirY = -1;
  private lastSunDirZ = 0;
  private lastNightFactor = 0;
  private lastBoostFactor = 0;
  private initialGlbScanDone = false;
  private renderFrameIndex = 0;
  private forceCascadeShadowUpdate = true;
  private readonly mountedAtMs: number;

  constructor(opts: RtxPipelineOptions) {
    this.renderer = opts.renderer;
    this.scene = opts.scene;
    this.camera = opts.camera;
    this.width = Math.max(1, opts.width);
    this.height = Math.max(1, opts.height);
    this.ssrSelects = opts.ssrSelects && opts.ssrSelects.length > 0 ? opts.ssrSelects : null;
    this.isSoftwareGl = opts.isSoftwareGl;
    this.settings = opts.initialSettings ?? getPresetDefaults('medium');
    this.mountedAtMs = typeof performance !== 'undefined' ? performance.now() : 0;

    if (this.isSoftwareGl) {
      this.usesHardwareMsaa = false;
      this.renderer.shadowMap.enabled = false;
      return;
    }

    const isMobile = isMobileOrTabletDevice();
    const isLowOrMed = this.settings.preset === 'potato' || this.settings.preset === 'medium';
    const isUltra = this.settings.preset === 'ultra_rtx';

    // Read real GPU renderer string for Xiaomi Pad 6 (Adreno 650) tuning
    let rendererStr = '';
    try {
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) rendererStr = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    } catch {
      rendererStr = '';
    }
    const hw = getDeviceHardwareBudget({ isSoftwareGl: this.isSoftwareGl, rendererStr });

    // 1. Real GPU Shadows: PCFShadowMap replaces deprecated PCFSoftShadowMap in Three r186+
    //    Single-cascade devices (Xiaomi Pad 6 / mobile tablets) skip CSM so the tight directional sunLight owns shadows (50% fewer shadow draw calls!)
    this.renderer.shadowMap.enabled = this.settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const useSingleShadow = hw.shadowCascades === 1 || this.settings.preset === 'potato';
    if (!useSingleShadow) {
      const useLightCsm = isMobile || isLowOrMed;
      this.csm = new CSM({
        maxFar: isMobile ? 125 : isLowOrMed ? 145 : isUltra ? 225 : 185,
        cascades: isUltra ? 3 : 2,
        mode: 'practical',
        parent: this.scene,
        shadowMapSize: useLightCsm ? 1024 : 2048,
        shadowBias: -0.00045,
        lightIntensity: 1.65,
        lightDirection: new THREE.Vector3(-0.45, -0.82, -0.35).normalize(),
        camera: this.camera,
      });
      this.csm.fade = true;
      for (const light of this.csm.lights) {
        light.shadow.normalBias = 0.03;
        light.shadow.radius = 2.0;
        light.castShadow = this.settings.shadows;
      }
    }

    // 2. Defer HDR EffectComposer / HalfFloat RTs / Bloom / SMAA allocation until a post-FX pass is enabled
    // (saves ~16 offscreen GPU render targets on mobile/tablet where direct ACES rendering is active!)
    this.ensureOptionalPasses();
    this.applyFlags(false, 0.24);
  }

  private hasAnyPostFxRequested(): boolean {
    return Boolean(this.settings.bloom || this.settings.gtao || this.settings.smaa || this.settings.ssr);
  }

  private ensureComposer() {
    if (this.isSoftwareGl || this.composer) return;
    const isMobile = isMobileOrTabletDevice();
    const isLowOrMed = this.settings.preset === 'potato' || this.settings.preset === 'medium';
    const isUltra = this.settings.preset === 'ultra_rtx';
    const pr = this.renderer.getPixelRatio();
    const isWebGL2 = this.renderer.capabilities.isWebGL2;
    const msaaSamples = !isWebGL2 || isMobile || isLowOrMed ? 0 : isUltra ? 4 : 2;
    this.usesHardwareMsaa = msaaSamples > 0;
    const rtWidth = Math.max(1, Math.floor(this.width * pr));
    const rtHeight = Math.max(1, Math.floor(this.height * pr));
    if (isWebGL2) {
      this.composerTarget = new THREE.WebGLRenderTarget(rtWidth, rtHeight, {
        type: THREE.HalfFloatType,
        samples: msaaSamples,
      });
      this.composer = new EffectComposer(this.renderer, this.composerTarget);
    } else {
      this.composer = new EffectComposer(this.renderer);
    }
    this.composer.setPixelRatio(pr);
    this.composer.setSize(this.width, this.height);

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    // Half-resolution selective HDR Bloom (tuned to catch headlights & neon cleanly)
    const halfW = Math.max(1, Math.floor(this.width * 0.5));
    const halfH = Math.max(1, Math.floor(this.height * 0.5));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(halfW, halfH), 0.28, 0.42, 0.94);
    this.composer.addPass(this.bloomPass);

    // OutputPass (AgX Tone Mapping + Linear->sRGB)
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    // Lightweight Cinematic Color Grading + Vignette + Boost Chromatic Aberration
    this.gradingPass = new ShaderPass(CINEMATIC_GRADING_SHADER);
    this.composer.addPass(this.gradingPass);

    // Only instantiate multi-pass SMAAPass when explicitly requested and hardware MSAA isn't active
    if (!this.usesHardwareMsaa && this.settings.smaa) {
      this.smaaPass = new SMAAPass();
      this.composer.addPass(this.smaaPass);
    }
  }

  private configureN8aoQuality() {
    if (!this.n8aoPass) return;
    const isUltra = this.settings.preset === 'ultra_rtx';
    this.n8aoPass.configuration.halfRes = !isUltra;
    this.n8aoPass.configuration.aoSamples = isUltra ? 16 : 8;
    this.n8aoPass.configuration.denoiseSamples = isUltra ? 8 : 4;
    this.n8aoPass.configuration.aoRadius = isUltra ? 1.8 : 1.6;
    this.n8aoPass.configuration.distanceFalloff = 1.1;
    this.n8aoPass.configuration.intensity = isUltra ? 1.65 : 1.45;
    this.n8aoPass.configuration.denoiseRadius = 8;
    this.n8aoPass.configuration.gammaCorrection = false;
  }

  private ensureOptionalPasses() {
    if (this.isSoftwareGl) return;
    if (!this.hasAnyPostFxRequested()) return;
    this.ensureComposer();
    if (!this.composer) return;
    if (this.settings.smaa && !this.usesHardwareMsaa && !this.smaaPass) {
      this.smaaPass = new SMAAPass();
      this.composer.addPass(this.smaaPass);
    }
    // Lazily allocate SSR / N8AO passes only when enabled (never on Software WebGL)
    if (this.settings.ssr && !this.ssrPass) {
      this.ssrPass = new SSRPass({
        renderer: this.renderer,
        scene: this.scene,
        camera: this.camera,
        width: this.width,
        height: this.height,
        selects: this.ssrSelects,
        isBouncing: false,
        groundReflector: null,
      });
      this.ssrPass.maxDistance = 100;
      this.ssrPass.thickness = 0.025;
      this.ssrPass.opacity = 0.24;
      this.composer.insertPass(this.ssrPass, 1);
    }
    if (this.settings.gtao && !this.n8aoPass) {
      this.n8aoPass = new N8AOPass(this.scene, this.camera, this.width, this.height);
      this.configureN8aoQuality();
      const bloomIdx = this.bloomPass ? this.composer.passes.indexOf(this.bloomPass) : 1;
      this.composer.insertPass(this.n8aoPass, Math.max(1, bloomIdx));
    }
  }

  public get hasActiveCsmShadows(): boolean {
    return !this.isSoftwareGl && this.csm !== null && this.settings.shadows && this.settings.shadowQuality !== 'off';
  }

  public setSettings(settings: GraphicsSettings, isIndoors = false, roadReflectionOpacity = 0.24) {
    this.settings = settings;
    this.ensureOptionalPasses();
    this.lastFlagSig = '';
    this.applyFlags(isIndoors, roadReflectionOpacity);
  }

  private applyFlags(isIndoors: boolean, roadReflectionOpacity: number) {
    if (this.isSoftwareGl) return;

    const quantRefl = Math.round(roadReflectionOpacity * 50);
    const sig = `${this.settings.preset}|${this.settings.shadows ? 1 : 0}|${this.settings.shadowQuality}|${
      this.settings.ssr ? 1 : 0
    }|${this.settings.gtao ? 1 : 0}|${this.settings.bloom ? 1 : 0}|${this.settings.smaa ? 1 : 0}|${
      isIndoors ? 1 : 0
    }|${quantRefl}`;
    if (sig === this.lastFlagSig) return;
    this.lastFlagSig = sig;

    const shadowsOn = this.settings.shadows && this.settings.shadowQuality !== 'off';
    this.renderer.shadowMap.enabled = shadowsOn;
    if (this.csm) {
      this.csm.lights.forEach((light, idx) => {
        // Low shadow quality activates only the 2 nearest cascades (big GPU save while keeping crisp car/building shadows)
        light.castShadow = shadowsOn && (this.settings.shadowQuality === 'high' || idx < 2);
      });
    }

    const useSsr = this.settings.ssr && !isIndoors && Boolean(this.ssrPass);
    if (this.ssrPass) {
      this.ssrPass.enabled = useSsr;
      this.ssrPass.opacity = roadReflectionOpacity;
    }
    if (this.renderPass) {
      this.renderPass.enabled = !useSsr;
    }

    if (this.n8aoPass) {
      this.n8aoPass.enabled = this.settings.gtao;
      this.configureN8aoQuality();
    }
    const fxParams = computeCinematicPostFxParams(
      this.settings.preset,
      this.lastNightFactor,
      this.lastBoostFactor
    );
    if (this.bloomPass) {
      this.bloomPass.enabled = this.settings.bloom;
      this.bloomPass.strength = fxParams.bloomStrength;
      this.bloomPass.threshold = fxParams.bloomThreshold;
    }
    if (this.gradingPass) {
      this.gradingPass.enabled = this.settings.bloom || this.settings.gtao || this.settings.smaa || this.settings.ssr;
      this.gradingPass.uniforms.uSaturation.value = fxParams.saturation;
      this.gradingPass.uniforms.uContrast.value = fxParams.contrast;
      this.gradingPass.uniforms.uVignette.value = fxParams.vignetteStrength;
      this.gradingPass.uniforms.uChromatic.value = fxParams.chromaticAberration;
    }
    if (this.smaaPass) {
      this.smaaPass.enabled = this.settings.smaa && !this.usesHardwareMsaa;
    }
  }

  public setSsrSelects(selects: THREE.Mesh[]) {
    this.ssrSelects = selects.length > 0 ? selects : null;
    if (this.ssrPass) {
      this.ssrPass.selects = this.ssrSelects;
    }
  }

  public registerMaterial(mat: THREE.Material | null | undefined) {
    if (!this.csm || !mat) return;
    if (this.registeredCsmMats.has(mat)) return;
    if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
      this.registeredCsmMats.add(mat);
      const prevOnBeforeCompile = mat.onBeforeCompile;
      const prevCacheKey = mat.customProgramCacheKey?.bind(mat);
      this.csm.setupMaterial(mat);
      const csmOnBeforeCompile = mat.onBeforeCompile;
      mat.onBeforeCompile = (shader, renderer) => {
        csmOnBeforeCompile.call(mat, shader, renderer);
        if (prevOnBeforeCompile) {
          prevOnBeforeCompile.call(mat, shader, renderer);
        }
      };
      if (prevCacheKey) {
        const keySnapshot = prevCacheKey();
        mat.customProgramCacheKey = () => `csm_${keySnapshot}`;
      }
      mat.needsUpdate = true;
    }
  }

  public registerObjectMaterials(root: THREE.Object3D) {
    if (!this.csm) return;
    root.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => this.registerMaterial(m));
        } else {
          this.registerMaterial(mesh.material);
        }
      }
    });
  }

  public syncLighting(opts: {
    sunDir: THREE.Vector3;
    sunColor: THREE.Color;
    sunIntensity: number;
    isIndoors: boolean;
    roadReflectionOpacity: number;
    nightFactor?: number;
    boostFactor?: number;
  }) {
    const nextNight = clamp01(opts.nightFactor ?? 0);
    const nextBoost = clamp01(opts.boostFactor ?? 0);
    if (this.csm) {
      const shadowsOn = this.settings.shadows && this.settings.shadowQuality !== 'off';
      const targetInt = !shadowsOn ? 0 : opts.isIndoors ? 0.28 : opts.sunIntensity;
      const len = Math.max(0.0001, opts.sunDir.length());
      const nx = opts.sunDir.x / len;
      const ny = opts.sunDir.y / len;
      const nz = opts.sunDir.z / len;
      const dirChanged =
        Math.abs(nx - this.lastSunDirX) + Math.abs(ny - this.lastSunDirY) + Math.abs(nz - this.lastSunDirZ) > 0.002;
      if (dirChanged) {
        this.csm.lightDirection.set(nx, ny, nz);
        this.lastSunDirX = nx;
        this.lastSunDirY = ny;
        this.lastSunDirZ = nz;
        this.forceCascadeShadowUpdate = true;
      }
      const colHex = opts.sunColor.getHex();
      const intChanged = Math.abs(targetInt - this.lastSunIntensity) > 0.005;
      if (colHex !== this.lastSunColorHex || intChanged) {
        this.lastSunColorHex = colHex;
        this.lastSunIntensity = targetInt;
        for (const light of this.csm.lights) {
          light.color.copy(opts.sunColor);
          light.intensity = targetInt;
        }
      }
    }
    this.applyFlags(opts.isIndoors, opts.roadReflectionOpacity);
    if (
      Math.abs(nextNight - this.lastNightFactor) > 0.004 ||
      Math.abs(nextBoost - this.lastBoostFactor) > 0.004
    ) {
      this.lastNightFactor = nextNight;
      this.lastBoostFactor = nextBoost;
      const fx = computeCinematicPostFxParams(this.settings.preset, nextNight, nextBoost);
      if (this.bloomPass) {
        this.bloomPass.strength = fx.bloomStrength;
        this.bloomPass.threshold = fx.bloomThreshold;
      }
      if (this.gradingPass) {
        this.gradingPass.uniforms.uSaturation.value = fx.saturation;
        this.gradingPass.uniforms.uContrast.value = fx.contrast;
        this.gradingPass.uniforms.uVignette.value = fx.vignetteStrength;
        this.gradingPass.uniforms.uChromatic.value = fx.chromaticAberration;
      }
    }
  }

  public prewarmShaders() {
    if (this.isSoftwareGl) return;
    try {
      const r = this.renderer as THREE.WebGLRenderer & {
        compileAsync?: (scene: THREE.Scene, camera: THREE.Camera) => Promise<unknown>;
      };
      if (typeof r.compileAsync === 'function') {
        void r.compileAsync(this.scene, this.camera).catch(() => {
          // Ignore async compile edge cases on restricted drivers
        });
      } else {
        this.renderer.compile(this.scene, this.camera);
      }
    } catch {
      // Ignore WebGL compile edge cases on restricted drivers
    }
  }

  public handleContextRestored() {
    if (this.isSoftwareGl) return;
    this.lastFlagSig = '';
    if (this.composer) {
      this.composer.setSize(this.width, this.height);
    }
    this.applyFlags(false, 0.24);
    this.csm?.updateFrustums();
    this.forceCascadeShadowUpdate = true;
    this.prewarmShaders();
  }

  public updateFrustums() {
    this.csm?.updateFrustums();
  }

  public setSize(width: number, height: number, pixelRatio?: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    if (this.isSoftwareGl || !this.composer) return;
    if (typeof pixelRatio === 'number') {
      this.composer.setPixelRatio(pixelRatio);
    }
    this.composer.setSize(this.width, this.height);
    if (this.n8aoPass) {
      this.n8aoPass.setSize(this.width, this.height);
    }
    // Keep Bloom at crisp half-resolution after resize (prevents accidental 4x full-res fill-rate spike!)
    if (this.bloomPass) {
      const halfW = Math.max(1, Math.floor(this.width * 0.5));
      const halfH = Math.max(1, Math.floor(this.height * 0.5));
      this.bloomPass.setSize(halfW, halfH);
    }
    this.csm?.updateFrustums();
  }

  public render() {
    this.renderFrameIndex = (this.renderFrameIndex + 1) | 0;
    if (this.hasActiveCsmShadows && this.csm) {
      // Single one-time scan after async GLB startup finishes (eliminates periodic 3.5s full-scene traverse hitches!)
      if (!this.initialGlbScanDone && performance.now() - this.mountedAtMs > 2800) {
        this.initialGlbScanDone = true;
        this.registerObjectMaterials(this.scene);
        this.prewarmShaders();
      }
      this.csm.lights.forEach((light, idx) => {
        if (!light.castShadow) return;
        const updateNow = shouldUpdateShadowCascade(idx, this.renderFrameIndex, this.forceCascadeShadowUpdate);
        light.shadow.autoUpdate = idx === 0;
        if (idx > 0 && updateNow) {
          light.shadow.needsUpdate = true;
        }
      });
      this.forceCascadeShadowUpdate = false;
      this.csm.update();
    }

    const anyPostFx =
      this.settings.bloom ||
      this.settings.gtao ||
      (this.settings.smaa && !this.usesHardwareMsaa) ||
      (this.settings.ssr && Boolean(this.ssrPass?.enabled));

    const useComposer = !this.isSoftwareGl && this.composer !== null && anyPostFx;

    if (!useComposer) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer!.render();
    }
  }

  public dispose() {
    this.csm?.remove();
    this.csm?.dispose();
    this.csm = null;
    this.ssrPass?.dispose();
    this.n8aoPass?.dispose();
    this.bloomPass?.dispose();
    this.smaaPass?.dispose();
    this.outputPass?.dispose();
    this.gradingPass?.dispose();
    this.composerTarget?.dispose();
    this.composerTarget = null;
    this.composer?.dispose();
    this.composer = null;
  }
}
