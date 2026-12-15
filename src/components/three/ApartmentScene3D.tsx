import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LifeSimState } from '../../sim/types';
import { computeNetWorth, computeTotalDebt } from '../../sim/lifeEngine';
import {
  createProceduralTextures,
  drawMonitorMainCanvas,
  drawMonitorSideCanvas,
  drawPhoneCanvas,
  ProceduralTextures,
} from './roomMaterials';
import { buildApartmentRoom, HotspotId, RoomHandles } from './roomBuilders';

export type CameraPresetId = 'overview' | 'pc' | 'shelf' | 'phone' | 'sleep';

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { pos: [-1.15, 2.05, 2.45], target: [0.25, 1.05, -0.9] },
  pc: { pos: [0.05, 1.38, -0.35], target: [0.04, 1.15, -1.78] },
  shelf: { pos: [0.42, 1.32, -0.25], target: [2.32, 1.12, -0.35] },
  phone: { pos: [-0.88, 1.35, -0.68], target: [-0.78, 0.82, -1.42] },
  sleep: { pos: [0.15, 1.72, 1.95], target: [-1.85, 0.65, 0.45] },
};

interface ApartmentScene3DProps {
  simState: LifeSimState;
  cameraPreset: CameraPresetId;
  pausedRendering: boolean;
  onSelectHotspot: (hotspot: HotspotId) => void;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

// Pre-allocated scratch vectors outside render loop (zero GC churn)
const _targetCamPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _mouseNdc = new THREE.Vector2();

export const ApartmentScene3D: React.FC<ApartmentScene3DProps> = ({
  simState,
  cameraPreset,
  pausedRendering,
  onSelectHotspot,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);
  const [webglFallback, setWebglFallback] = useState<boolean>(false);

  const simRef = useRef<LifeSimState>(simState);
  simRef.current = simState;

  const pausedRef = useRef<boolean>(pausedRendering);
  pausedRef.current = pausedRendering;

  const onSelectRef = useRef(onSelectHotspot);
  onSelectRef.current = onSelectHotspot;

  const transitionRef = useRef<{
    active: boolean;
    preset: CameraPresetId;
  }>({ active: false, preset: cameraPreset });

  const handlesRef = useRef<RoomHandles | null>(null);
  const texturesRef = useRef<ProceduralTextures | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);

  // Trigger camera transition whenever preset changes
  useEffect(() => {
    transitionRef.current = { active: true, preset: cameraPreset };
    requestRenderRef.current?.();
  }, [cameraPreset]);

  const syncRoomToSimState = (
    state: LifeSimState,
    handles: RoomHandles,
    textures: ProceduralTextures,
    scene: THREE.Scene
  ) => {
    const nw = computeNetWorth(state);
    const debt = computeTotalDebt(state);
    const tier = state.housingTier;

    // 1. Update Room Mood & Materials by Housing Tier (4 = Penthouse, 3 = Condo, 2 = Walk-up, 1 = Motel)
    if (tier === 4) {
      handles.wallMat.color.setHex(0x28303e);
      handles.floorMat.color.setHex(0xffffff);
      handles.windowBackdropMat.map = textures.cityLuxury;
      handles.keyLight.color.setHex(0xffe6bf);
      handles.keyLight.intensity = 1.85;
      handles.deskLampLight.color.setHex(0xffd088);
      handles.deskLampLight.intensity = 3.1;
      handles.coveLightMat.emissive.setHex(0xffd27d);
      handles.coveLightMat.emissiveIntensity = 1.8;
      handles.rugMesh.visible = true;
      (scene.background as THREE.Color).setHex(0x0c1118);
      if (scene.fog instanceof THREE.FogExp2) scene.fog.color.setHex(0x0c1118);
    } else if (tier === 3) {
      handles.wallMat.color.setHex(0x252b35);
      handles.floorMat.color.setHex(0xe8dfd5);
      handles.windowBackdropMat.map = textures.cityLuxury;
      handles.keyLight.color.setHex(0xffe0b5);
      handles.keyLight.intensity = 1.65;
      handles.deskLampLight.color.setHex(0xffc97d);
      handles.deskLampLight.intensity = 2.7;
      handles.coveLightMat.emissive.setHex(0xffc570);
      handles.coveLightMat.emissiveIntensity = 1.3;
      handles.rugMesh.visible = true;
      (scene.background as THREE.Color).setHex(0x0b0f15);
      if (scene.fog instanceof THREE.FogExp2) scene.fog.color.setHex(0x0b0f15);
    } else if (tier === 2) {
      handles.wallMat.color.setHex(0x31363d);
      handles.floorMat.color.setHex(0xa89f96);
      handles.windowBackdropMat.map = textures.cityAlley;
      handles.keyLight.color.setHex(0xcbd9eb);
      handles.keyLight.intensity = 1.25;
      handles.deskLampLight.color.setHex(0xe2c799);
      handles.deskLampLight.intensity = 2.0;
      handles.coveLightMat.emissive.setHex(0x64748b);
      handles.coveLightMat.emissiveIntensity = 0.55;
      handles.rugMesh.visible = false;
      (scene.background as THREE.Color).setHex(0x0e1115);
      if (scene.fog instanceof THREE.FogExp2) scene.fog.color.setHex(0x0e1115);
    } else {
      handles.wallMat.color.setHex(0x2a2926);
      handles.floorMat.color.setHex(0x736b64);
      handles.windowBackdropMat.map = textures.cityAlley;
      handles.keyLight.color.setHex(0x9cb3c9);
      handles.keyLight.intensity = 0.92;
      handles.deskLampLight.color.setHex(0xf59e0b);
      handles.deskLampLight.intensity = 1.75;
      handles.coveLightMat.emissive.setHex(0x334155);
      handles.coveLightMat.emissiveIntensity = 0.2;
      handles.rugMesh.visible = false;
      (scene.background as THREE.Color).setHex(0x090b0d);
      if (scene.fog instanceof THREE.FogExp2) scene.fog.color.setHex(0x090b0d);
    }
    handles.windowBackdropMat.needsUpdate = true;

    // 2. Sync Physical Asset Props on Shelf
    const isOwned = (type: string) =>
      state.assets.some((a) => a.propType === type && a.status === 'owned');

    handles.propCar.visible = isOwned('car');
    handles.propCondoDeed.visible = isOwned('condo');
    handles.propPenthouseTrophy.visible = isOwned('penthouse');
    handles.propWatchBox.visible = isOwned('watch');
    handles.propGoldBars.visible = isOwned('gold');

    const topSkin = [...state.skins].sort((a, b) => b.marketValue - a.marketValue)[0];
    handles.propWeaponRack.visible = Boolean(topSkin);
    if (topSkin) {
      handles.propWeaponAccentMat.color.set(topSkin.accentHex);
    }

    const displayCards = [...state.cards]
      .sort((a, b) => b.gradedValue - a.gradedValue)
      .slice(0, 3);
    handles.propPsaSlabs.forEach((slab, idx) => {
      const card = displayCards[idx];
      slab.visible = Boolean(card);
      if (card) {
        handles.propPsaFaceMats[idx].color.set(card.accentHex);
      }
    });

    const hasUrgentDebt = state.loans.some((l) => l.lenderType === 'shark' || l.missedDays > 0);
    handles.debtNoticesGroup.visible = hasUrgentDebt || tier <= 2;

    // 3. Redraw Live Monitor & Phone Textures
    const btc = state.cryptos.find((c) => c.symbol === 'BTC');
    const spy = state.stocks.find((s) => s.symbol === 'VOOX');
    const unread = state.messages.filter((m) => !m.read).length;
    const hasUrgentMsg = state.messages.some((m) => !m.read && m.urgent);

    drawMonitorMainCanvas(textures.monitorMainCanvas, {
      cash: state.cash,
      netWorth: nw,
      debt,
      btcHistory: btc?.history ?? [93000, 94200],
      housingTier: tier,
    });
    textures.monitorMain.needsUpdate = true;

    drawMonitorSideCanvas(textures.monitorSideCanvas, {
      btcPrice: btc?.price ?? 94200,
      spyPrice: spy?.price ?? 500,
      stress: state.stress,
      unread,
    });
    textures.monitorSide.needsUpdate = true;

    drawPhoneCanvas(textures.phoneCanvas, unread, hasUrgentMsg);
    textures.phoneScreen.needsUpdate = true;
    (handles.phoneGlowRing.material as THREE.MeshBasicMaterial).opacity = hasUrgentMsg ? 0.85 : 0;
  };

  // Sync live simulation state into 3D room visuals without recreating WebGL context
  useEffect(() => {
    const handles = handlesRef.current;
    const textures = texturesRef.current;
    const scene = sceneRef.current;
    if (!handles || !textures || !scene) return;

    syncRoomToSimState(simState, handles, textures, scene);
    requestRenderRef.current?.();
  }, [simState]);

  // Mount WebGLRenderer once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0f15);
    scene.fog = new THREE.FogExp2(0x0b0f15, 0.055);
    sceneRef.current = scene;

    // Mandatory studio environment map for crisp metallic reflections (same on all devices)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      40
    );
    const initPreset = CAMERA_PRESETS.overview;
    camera.position.set(...initPreset.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 1.1;
    controls.maxDistance = 4.2;
    controls.minPolarAngle = 0.48;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.minAzimuthAngle = -Math.PI * 0.45;
    controls.maxAzimuthAngle = Math.PI * 0.45;
    controls.target.set(...initPreset.target);
    controls.update();

    const textures = createProceduralTextures(renderer);
    texturesRef.current = textures;

    const handles = buildApartmentRoom(scene, textures, isSoftwareGl);
    handlesRef.current = handles;

    syncRoomToSimState(simRef.current, handles, textures, scene);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Software-WebGL safe pacing + on-demand coalesced rendering
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 90);
      }
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = window.requestAnimationFrame((now) => {
        if (disposed) return;
        const dt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        renderDirty = false;

        // Smooth camera preset damping (stops once arrived or user interacts)
        let stillAnimating = false;
        if (transitionRef.current.active) {
          const p = CAMERA_PRESETS[transitionRef.current.preset];
          _targetCamPos.set(p.pos[0], p.pos[1], p.pos[2]);
          _targetLook.set(p.target[0], p.target[1], p.target[2]);

          if (isSoftwareGl) {
            camera.position.copy(_targetCamPos);
            controls.target.copy(_targetLook);
            transitionRef.current.active = false;
          } else {
            const k = 6.5;
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, k, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, k, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, k, dt);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, k, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, k, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, k, dt);

            if (
              camera.position.distanceToSquared(_targetCamPos) < 0.0004 &&
              controls.target.distanceToSquared(_targetLook) < 0.0004
            ) {
              transitionRef.current.active = false;
            } else {
              stillAnimating = true;
            }
          }
        }

        const didDamp = controls.update();
        if (!pausedRef.current) {
          renderer.render(scene, camera);
        }

        const done = () => {
          renderBusy = false;
          if (!disposed && (renderDirty || stillAnimating || (!isSoftwareGl && didDamp))) {
            requestRender();
          }
        };

        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    requestRenderRef.current = requestRender;

    controls.addEventListener('start', () => {
      transitionRef.current.active = false;
    });
    controls.addEventListener('change', requestRender);

    // Raycasting strictly against dedicated hotspot proxies
    const raycaster = new THREE.Raycaster();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverTs = 0;

    const updateMouseNdc = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _mouseNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      _mouseNdc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTs < 60) return;
      lastHoverTs = now;
      updateMouseNdc(e);
      raycaster.setFromCamera(_mouseNdc, camera);
      const hits = raycaster.intersectObjects(handles.interactables, false);
      if (hits.length > 0) {
        const label = hits[0].object.userData.labelTh as string | undefined;
        renderer.domElement.style.cursor = 'pointer';
        setHoveredLabel(label ?? null);
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredLabel(null);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 36) return; // Dragged orbit, not a click
      updateMouseNdc(e);
      raycaster.setFromCamera(_mouseNdc, camera);
      const hits = raycaster.intersectObjects(handles.interactables, false);
      if (hits.length > 0) {
        const hotspot = hits[0].object.userData.hotspot as HotspotId | undefined;
        if (hotspot) {
          onSelectRef.current(hotspot);
        }
      }
    };

    const onResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFallback(true);
    };
    const onContextRestored = () => {
      setWebglFallback(false);
      requestRender();
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);
    window.addEventListener('resize', onResize);

    // Trigger initial render
    requestRender();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      textures.dispose();
      envTex.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      renderer.dispose();
      handlesRef.current = null;
      texturesRef.current = null;
      sceneRef.current = null;
      requestRenderRef.current = null;
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b0f15]">
      <div ref={mountRef} className="w-full h-full" data-testid="apartment-3d-canvas" />

      {webglFallback && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0d121a] p-6 text-center">
          <div className="max-w-md border border-white/10 bg-[#141b26] p-6 rounded-xl">
            <p className="text-base font-semibold text-[#f5f0e6]">โหมดประหยัดกราฟิก 2D</p>
            <p className="text-xs text-[#94a3b8] mt-1">
              เบราว์เซอร์ไม่สามารถเปิด WebGL ได้ชั่วคราว คุณยังสามารถเปิดแอปทั้งหมดจากแถบด้านล่างได้ตามปกติ
            </p>
          </div>
        </div>
      )}

      {hoveredLabel && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-lg bg-[#0d121a]/95 border border-[#d4af37]/45 text-xs font-medium text-[#f5f0e6] shadow-lg whitespace-nowrap">
          {hoveredLabel}
        </div>
      )}
    </div>
  );
};
