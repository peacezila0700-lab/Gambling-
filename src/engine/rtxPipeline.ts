import * as THREE from 'three';
import { CSM } from 'three/examples/jsm/csm/CSM.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { SSRPass } from 'three/examples/jsm/postprocessing/SSRPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export type GraphicsQualityPreset = 'potato' | 'medium' | 'high' | 'ultra_rtx';
export type TrafficDensityLevel = 'low' | 'normal' | 'high';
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
        renderScale: 0.75,
        shadows: false,
        shadowQuality: 'off',
        ssr: false,
        postFx: false,
        bloom: false,
        gtao: false,
        smaa: true,
        fog: true,
        drawDistance: 'medium',
        density: 'normal',
        fpsCap: 0,
      };
    case 'high':
      return {
        preset: 'high',
        renderScale: 0.9,
        shadows: true,
        shadowQuality: 'low',
        ssr: false,
        postFx: true,
        bloom: true,
        gtao: false,
        smaa: true,
        fog: true,
        drawDistance: 'far',
        density: 'high',
        fpsCap: 0,
      };
    case 'ultra_rtx':
    default:
      return {
        preset: 'ultra_rtx',
        renderScale: 1.0,
        shadows: true,
        shadowQuality: 'high',
        ssr: true,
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

export function detectRecommendedGraphicsSettings(): GraphicsSettings {
  if (typeof window === 'undefined') return getPresetDefaults('medium');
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

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || window.innerWidth < 820;
  return getPresetDefaults(isMobile ? 'medium' : 'ultra_rtx');
}

export function saveGraphicsSettings(settings: GraphicsSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GFX_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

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

  private csm: CSM | null = null;
  private registeredCsmMats = new WeakSet<THREE.Material>();

  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private ssrPass: SSRPass | null = null;
  private gtaoPass: GTAOPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private smaaPass: SMAAPass | null = null;
  private outputPass: OutputPass | null = null;

  private lastScanMs = 0;

  constructor(opts: RtxPipelineOptions) {
    this.renderer = opts.renderer;
    this.scene = opts.scene;
    this.camera = opts.camera;
    this.isSoftwareGl = opts.isSoftwareGl;
    this.settings = opts.initialSettings ?? getPresetDefaults('medium');

    if (this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = false;
      return;
    }

    // 1. Real GPU Shadows + 4-Cascade CSM (Crisp up close & 240m downtown horizon)
    this.renderer.shadowMap.enabled = this.settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.csm = new CSM({
      maxFar: 220,
      cascades: 4,
      mode: 'practical',
      parent: this.scene,
      shadowMapSize: 2048,
      shadowBias: -0.0004,
      lightIntensity: 1.5,
      lightDirection: new THREE.Vector3(-0.45, -0.82, -0.35).normalize(),
      camera: this.camera,
    });
    this.csm.fade = true;
    for (const light of this.csm.lights) {
      light.shadow.normalBias = 0.025;
      light.castShadow = this.settings.shadows;
    }

    // 2. HalfFloat HDR EffectComposer + Post-Processing Stack (bypassed automatically when postFx & ssr are OFF)
    const pr = this.renderer.getPixelRatio();
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(opts.width, opts.height);

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    // SSRPass for mirror-like wet roads & architectural reflections
    this.ssrPass = new SSRPass({
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      width: opts.width,
      height: opts.height,
      selects: opts.ssrSelects && opts.ssrSelects.length > 0 ? opts.ssrSelects : null,
      isBouncing: false,
      groundReflector: null,
    });
    this.ssrPass.maxDistance = 110;
    this.ssrPass.thickness = 0.025;
    this.ssrPass.opacity = 0.24;
    this.composer.addPass(this.ssrPass);

    // GTAO Contact Ambient Occlusion
    this.gtaoPass = new GTAOPass(this.scene, this.camera, opts.width, opts.height);
    this.gtaoPass.output = GTAOPass.OUTPUT.Default;
    this.gtaoPass.blendIntensity = 0.44;
    this.gtaoPass.updateGtaoMaterial({
      radius: 0.65,
      distanceExponent: 1.8,
      thickness: 1.2,
      scale: 1.15,
      samples: 12,
    });
    this.composer.addPass(this.gtaoPass);

    // Cinematic HDR Bloom
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(opts.width, opts.height),
      0.42,
      0.45,
      0.86
    );
    this.composer.addPass(this.bloomPass);

    // OutputPass (ACESFilmic Tone Mapping + Linear->sRGB) BEFORE SMAA so anti-aliasing runs in post-tonemap sRGB space!
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.smaaPass = new SMAAPass();
    this.composer.addPass(this.smaaPass);

    this.applyFlags(false, 0.24);
  }

  public get hasActiveCsmShadows(): boolean {
    return !this.isSoftwareGl && this.csm !== null && this.settings.shadows;
  }

  public setSettings(settings: GraphicsSettings, isIndoors = false, roadReflectionOpacity = 0.24) {
    this.settings = settings;
    this.applyFlags(isIndoors, roadReflectionOpacity);
  }

  private applyFlags(isIndoors: boolean, roadReflectionOpacity: number) {
    if (this.isSoftwareGl) return;

    const shadowsOn = this.settings.shadows && this.settings.shadowQuality !== 'off';
    this.renderer.shadowMap.enabled = shadowsOn;
    if (this.csm) {
      this.csm.lights.forEach((light, idx) => {
        // Low shadow quality activates only the 2 nearest cascades (big GPU save while keeping crisp car/player shadows)
        light.castShadow =
          shadowsOn && (this.settings.shadowQuality === 'high' || idx < 2);
      });
    }

    const useSsr = this.settings.ssr && !isIndoors;
    if (this.ssrPass) {
      this.ssrPass.enabled = useSsr;
      this.ssrPass.opacity = roadReflectionOpacity;
      if (this.renderPass) {
        this.renderPass.enabled = !useSsr;
      }
    } else if (this.renderPass) {
      this.renderPass.enabled = true;
    }

    if (this.gtaoPass) {
      this.gtaoPass.enabled = this.settings.gtao;
    }
    if (this.bloomPass) {
      this.bloomPass.enabled = this.settings.bloom;
      this.bloomPass.strength = this.settings.preset === 'ultra_rtx' ? 0.44 : 0.3;
    }
    if (this.smaaPass) {
      this.smaaPass.enabled = this.settings.smaa;
    }
  }

  public setSsrSelects(selects: THREE.Mesh[]) {
    if (this.ssrPass) {
      this.ssrPass.selects = selects.length > 0 ? selects : null;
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
  }) {
    if (this.csm) {
      const shadowsOn = this.settings.shadows && this.settings.shadowQuality !== 'off';
      this.csm.lightDirection.copy(opts.sunDir).normalize();
      for (const light of this.csm.lights) {
        light.color.copy(opts.sunColor);
        light.intensity = !shadowsOn ? 0 : opts.isIndoors ? 0.28 : opts.sunIntensity;
      }
    }
    this.applyFlags(opts.isIndoors, opts.roadReflectionOpacity);
  }

  public updateFrustums() {
    this.csm?.updateFrustums();
  }

  public setSize(width: number, height: number, pixelRatio?: number) {
    if (this.isSoftwareGl || !this.composer) return;
    if (typeof pixelRatio === 'number') {
      this.composer.setPixelRatio(pixelRatio);
    }
    this.composer.setSize(width, height);
    this.csm?.updateFrustums();
  }

  public render() {
    if (this.hasActiveCsmShadows && this.csm) {
      const now = performance.now();
      if (now - this.lastScanMs > 3500) {
        this.lastScanMs = now;
        this.registerObjectMaterials(this.scene);
      }
      this.csm.update();
    }

    const anyPostFx =
      this.settings.bloom ||
      this.settings.gtao ||
      this.settings.smaa ||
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
    this.gtaoPass?.dispose();
    this.bloomPass?.dispose();
    this.smaaPass?.dispose();
    this.outputPass?.dispose();
    this.composer?.dispose();
    this.composer = null;
  }
}
