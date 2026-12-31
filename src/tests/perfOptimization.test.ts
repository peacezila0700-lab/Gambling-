import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAdaptivePixelRatio,
  computeHighSpeedDrivingLod,
  detectXiaomiPad6,
  getDeviceHardwareBudget,
} from '../engine/perfUtils';
import * as THREE from 'three';
import {
  computeFramePacingStats,
  readRealMemorySnapshot,
  RealHardwareMonitor,
} from '../engine/realHardwareMonitor';
import { WorldInstancePool } from '../engine/worldInstancePool';
import { getGlbTemplateCacheKey, quantizeTemplateHeightSpan } from '../engine/glbInstancer';
import { computeFoliageAndPropCandidates } from '../engine/worldChunkWorker';
import {
  batchGroupMeshesByMaterial,
  mergeUntexturedStaticMeshesWithVertexColors,
} from '../engine/meshBatchUtils';
import { CHUNK_SIZE_M } from '../engine/megaWorldCore';
import { detectRecommendedGraphicsSettings } from '../engine/rtxPipeline';
import { resolveWetRoadParams } from '../engine/atmosphereSolver';
import { HANDCRAFTED_SPLINE_ROADS } from '../engine/handcraftedRoads';
import { resolveVehicleGlbAsset } from '../engine/vehicleController';

describe('Xiaomi Pad 6 Optimization & Anti-Mud Wet-Road Regressions', () => {
  it('detects Xiaomi Pad 6 by model UA strings, Adreno 650 tablet, and ?device=xiaomi_pad6 override', () => {
    assert.equal(
      detectXiaomiPad6(
        'Mozilla/5.0 (Linux; Android 13; 23043RP34G) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        '',
        { width: 1280, height: 800, dpr: 2.25, maxTouchPoints: 5 },
        ''
      ),
      true
    );

    assert.equal(
      detectXiaomiPad6(
        'Mozilla/5.0 (Linux; Android 14; 23043RP34C) AppleWebKit/537.36',
        '',
        { width: 1440, height: 900, dpr: 2.0, maxTouchPoints: 5 },
        ''
      ),
      true
    );

    assert.equal(
      detectXiaomiPad6(
        'Mozilla/5.0 (Linux; Android 13; Xiaomi Pad 6) AppleWebKit/537.36',
        '',
        { width: 1280, height: 800, dpr: 2.0, maxTouchPoints: 5 },
        ''
      ),
      true
    );

    assert.equal(
      detectXiaomiPad6(
        'Mozilla/5.0 (Linux; Android 13; Mi Pad 6) AppleWebKit/537.36',
        '',
        { width: 1280, height: 800, dpr: 2.0, maxTouchPoints: 5 },
        ''
      ),
      true
    );

    assert.equal(
      detectXiaomiPad6(
        'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36',
        'ANGLE (Qualcomm, Adreno (TM) 650, OpenGL ES 3.2)',
        { width: 1280, height: 800, dpr: 2.25, maxTouchPoints: 5 },
        ''
      ),
      true
    );

    assert.equal(
      detectXiaomiPad6(
        'Mozilla/5.0 (X11; Linux x86_64) Chrome/126.0.0.0',
        'SwiftShader',
        { width: 1280, height: 800, dpr: 1, maxTouchPoints: 0 },
        '?device=xiaomi_pad6'
      ),
      true
    );

    assert.equal(
      detectXiaomiPad6(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        'NVIDIA GeForce RTX 4070',
        { width: 1920, height: 1080, dpr: 1, maxTouchPoints: 0 },
        ''
      ),
      false
    );
  });

  it('returns dedicated Xiaomi Pad 6 TBDR budget (DPR <= 1.2, 60fps, 1-cascade 1024 shadow, no postFX)', () => {
    const hw = getDeviceHardwareBudget({
      searchStr: '?device=xiaomi_pad6',
      userAgent: 'Mozilla/5.0 (Linux; Android 13; 23043RP34G)',
    });
    assert.equal(hw.profile, 'xiaomi_pad6');
    assert.ok(hw.maxDpr <= 1.2, `expected maxDpr <= 1.2, got ${hw.maxDpr}`);
    assert.equal(hw.fpsCap, 60);
    assert.equal(hw.shadowCascades, 1);
    assert.equal(hw.shadowMapSize, 1024);
    assert.equal(hw.enablePostFx, false);
    assert.equal(hw.interiorPointLightShadows, false);
    assert.equal(hw.disableBackdropBlur, true);
    assert.equal(hw.activeChunkRadius, 1);
  });

  it('recommends single-pass non-postFX graphics settings for Xiaomi Pad 6', () => {
    const rec = detectRecommendedGraphicsSettings({ searchStr: '?device=xiaomi_pad6' });
    assert.equal(rec.shadows, true);
    assert.equal(rec.shadowQuality, 'low');
    assert.equal(rec.bloom, false);
    assert.equal(rec.gtao, false);
    assert.equal(rec.smaa, false);
    assert.equal(rec.ssr, false);
    assert.equal(rec.postFx, false);
    assert.equal(rec.fpsCap, 60);
  });

  it('keeps wet asphalt rough enough to prevent muddy flat mirror glare', () => {
    const wet = resolveWetRoadParams(1.0);
    assert.ok(wet.cityRoughness >= 0.38, `expected cityRoughness >= 0.38, got ${wet.cityRoughness}`);
    assert.ok(wet.highwayRoughness >= 0.35, `expected highwayRoughness >= 0.35, got ${wet.highwayRoughness}`);
    assert.ok(wet.cityEnvMapIntensity <= 0.75, `expected cityEnvMapIntensity <= 0.75, got ${wet.cityEnvMapIntensity}`);
    assert.ok(wet.highwayEnvMapIntensity <= 0.75, `expected highwayEnvMapIntensity <= 0.75, got ${wet.highwayEnvMapIntensity}`);
  });

  it('scales high-speed driving LOD across full, fast_cruise, and hyper_speed tiers', () => {
    const full = computeHighSpeedDrivingLod(40);
    assert.equal(full.detailMode, 'full');
    assert.equal(full.shedSideFoliageProps, false);
    assert.equal(full.skipRearChunks, false);
    assert.equal(full.shadowUpdateStride, 1);

    const cruise = computeHighSpeedDrivingLod(100);
    assert.equal(cruise.detailMode, 'fast_cruise');
    assert.equal(cruise.shedSideFoliageProps, true);
    assert.equal(cruise.pauseDistantPeds, true);
    assert.equal(cruise.skipRearChunks, false);
    assert.ok(cruise.cameraFarScale < 1.0 && cruise.dprScale < 1.0);

    const hyper = computeHighSpeedDrivingLod(180);
    assert.equal(hyper.detailMode, 'hyper_speed');
    assert.equal(hyper.shedSideFoliageProps, true);
    assert.equal(hyper.skipRearChunks, true);
    assert.equal(hyper.shadowUpdateStride, 3);
    assert.ok(hyper.cameraFarScale < cruise.cameraFarScale);
  });

  it('registers all 5 curved handcrafted spline roads with >= 4 control points each', () => {
    const expectedIds = [
      'chao_phraya_scurve',
      'bkk_touge_pass',
      'sukhumvit_sweep',
      'bkk_outer_ring_curve',
      'coastal_bay_highway',
    ];
    for (const id of expectedIds) {
      const road = HANDCRAFTED_SPLINE_ROADS.find((r) => r.id === id);
      assert.ok(road, `expected spline road ${id} to exist`);
      assert.ok(
        road.controlPoints.length >= 4,
        `expected ${id} to have >= 4 control points, got ${road.controlPoints.length}`
      );
    }
  });

  it('maps distinct vehicle GLB silhouettes and preserves authentic Thai liveries', () => {
    const tuktuk = resolveVehicleGlbAsset('bkk_tuktuk', 'compact');
    assert.equal(tuktuk?.key, 'veh_tuktuk_bkk');
    assert.equal(tuktuk?.preserveLivery, true);

    const taxi = resolveVehicleGlbAsset('bkk_taxi', 'sedan');
    assert.equal(taxi?.key, 'veh_taxi_bkk');
    assert.equal(taxi?.preserveLivery, true);

    const interceptor = resolveVehicleGlbAsset('bkk_interceptor', 'sedan');
    assert.equal(interceptor?.key, 'police_car');
    assert.equal(interceptor?.preserveLivery, true);

    assert.equal(resolveVehicleGlbAsset('porsche_911_gt3', 'supercar')?.key, 'veh_porsche_gt');
    assert.equal(resolveVehicleGlbAsset('jdm_coupe', 'coupe')?.key, 'veh_jdm_coupe');
    assert.equal(resolveVehicleGlbAsset('ev_suv_flagship', 'suv')?.key, 'suv_black');
    assert.equal(resolveVehicleGlbAsset('euro_gt', 'sedan')?.key, 'sedan_silver');
  });

  it('computes real avg FPS, 1% low FPS, and max spike from measured frame times', () => {
    const samples = Array.from({ length: 98 }, () => 16.0);
    samples.push(40.0, 50.0); // 2 stutter frames -> p99 = 50ms (20 FPS), max = 50ms
    const stats = computeFramePacingStats(samples);
    assert.ok(stats.fps >= 55 && stats.fps <= 62, `expected avg fps ~60, got ${stats.fps}`);
    assert.equal(stats.fps1Low, 20);
    assert.equal(stats.maxSpikeMs, 50);

    const empty = computeFramePacingStats([]);
    assert.equal(empty.fps, 0);
    assert.equal(empty.fps1Low, 0);
    assert.equal(empty.maxSpikeMs, 0);
  });

  it('reads real Chromium memory metrics and strictly returns null when browser hides them', () => {
    const hidden = readRealMemorySnapshot({}, {});
    assert.equal(hidden.ramUsedMb, null);
    assert.equal(hidden.ramTotalMb, null);
    assert.equal(hidden.ramLimitGb, null);
    assert.equal(hidden.ramHeapPct, null);
    assert.equal(hidden.deviceRamGb, null);

    const real = readRealMemorySnapshot(
      {
        memory: {
          usedJSHeapSize: 256 * 1024 * 1024,
          totalJSHeapSize: 512 * 1024 * 1024,
          jsHeapSizeLimit: 2 * 1024 * 1024 * 1024,
        },
      },
      { deviceMemory: 8 }
    );
    assert.equal(real.ramUsedMb, 256);
    assert.equal(real.ramTotalMb, 512);
    assert.equal(real.ramLimitGb, 2);
    assert.equal(real.ramHeapPct, 12.5);
    assert.equal(real.deviceRamGb, 8);
  });

  it('allows adaptive DPR to scale below 1.0 under high-speed fill-rate pressure', () => {
    assert.equal(computeAdaptivePixelRatio(25, 0.9, 0.82, true), 0.8);
    assert.equal(computeAdaptivePixelRatio(12, 0.7, 0.82, true), 0.75);
  });

  it('ignores >4500ms pause gaps and clears stale timing samples on resetTiming()', () => {
    const mon = new RealHardwareMonitor(null, true);
    mon.recordFrame(16.0, 2.0, 3.0);
    mon.recordFrame(14532.7, 2.0, 3.0); // Start menu / tab-hidden pause gap must be ignored
    mon.recordFrame(17.0, 2.5, 3.5);

    const mockRenderer = {
      info: {
        render: { calls: 120, triangles: 80000 },
        memory: { geometries: 40, textures: 25 },
        programs: [{}, {}],
      },
      getPixelRatio: () => 1.0,
    } as unknown as Parameters<RealHardwareMonitor['buildSnapshot']>[0];

    const snap = mon.buildSnapshot(mockRenderer, 'xiaomi_pad6', 'MockGPU');
    assert.ok(snap.fps >= 55 && snap.fps <= 65, `expected active gameplay fps ~60, got ${snap.fps}`);
    assert.ok(snap.maxSpikeMs <= 20, `pause gap should not poison spike, got ${snap.maxSpikeMs}`);

    mon.resetTiming();
    const afterReset = mon.buildSnapshot(mockRenderer, 'xiaomi_pad6', 'MockGPU');
    assert.equal(afterReset.fps, 0);
    assert.equal(afterReset.maxSpikeMs, 0);
    mon.dispose();
  });

  it('aggregates cross-chunk instances in WorldInstancePool, toggles visibility, grows safely, and preserves shared geo/mat', () => {
    const parent = new THREE.Group();
    const pool = new WorldInstancePool(parent);
    const sharedGeo = new THREE.BoxGeometry(1, 1, 1);
    const sharedMat = new THREE.MeshBasicMaterial({ color: 0x00ff00 });
    let geoDisposed = 0;
    let matDisposed = 0;
    const origGeoDispose = sharedGeo.dispose.bind(sharedGeo);
    const origMatDispose = sharedMat.dispose.bind(sharedMat);
    sharedGeo.dispose = () => {
      geoDisposed++;
      origGeoDispose();
    };
    sharedMat.dispose = () => {
      matDisposed++;
      origMatDispose();
    };

    const meta = { geometry: sharedGeo, material: sharedMat, castShadow: false, receiveShadow: true };
    const idMat = new THREE.Matrix4();
    const m1 = new Float32Array(idMat.elements);
    const m2 = new Float32Array(idMat.elements);
    m2[12] = 10;

    pool.registerChunkBucket('0,0', 'test_box', meta, m1, 1, true);
    pool.registerChunkBucket('1,0', 'test_box', meta, m2, 1, true);
    assert.equal(pool.getDirtyPoolCount(), 1);
    pool.flushDirty();
    assert.equal(parent.children.length, 1);
    const inst = parent.children[0] as THREE.InstancedMesh;
    assert.equal(inst.count, 2);
    assert.equal(inst.visible, true);
    assert.equal(pool.getStats().activeInstances, 2);

    // Frustum culling excludes chunk 0,0 while keeping it inRange
    pool.setChunkFrustumVisible('0,0', false);
    pool.flushDirty();
    assert.equal(inst.count, 1);
    assert.equal(pool.getStats().activeInstances, 1);
    // Newly registered bucket on an already frustum-culled chunk starts hidden
    pool.registerChunkBucket('0,0', 'test_box_extra', meta, m1, 1, true);
    pool.flushDirty();
    assert.equal(pool.getStats().activeInstances, 1);
    pool.setChunkFrustumVisible('0,0', true);
    pool.flushDirty();
    assert.equal(pool.getStats().activeInstances, 3);
    // removeChunkBucket removes only that specific pool bucket
    pool.removeChunkBucket('0,0', 'test_box_extra');
    pool.flushDirty();
    assert.equal(pool.getStats().activeInstances, 2);

    pool.setChunkVisible('0,0', false);
    pool.flushDirty();
    assert.equal(inst.count, 1);
    pool.setChunkVisible('1,0', false);
    pool.flushDirty();
    assert.equal(inst.visible, false);
    assert.equal(inst.count, 0);

    // Capacity growth (more instances than initial cap) keeps shared geo/mat intact
    const big = new Float32Array(12 * 16);
    for (let i = 0; i < 12; i++) {
      big.set(idMat.elements, i * 16);
      big[i * 16 + 12] = i * 2;
    }
    pool.registerChunkBucket('2,0', 'test_box', meta, big, 12, true);
    pool.flushDirty();
    const grownInst = parent.children.find((c) => c.name === 'pool_test_box') as THREE.InstancedMesh;
    assert.ok(grownInst, 'expected pool_test_box mesh after growth');
    assert.equal(grownInst.count, 12);
    assert.equal(grownInst.visible, true);
    assert.equal(geoDisposed, 0);
    assert.equal(matDisposed, 0);

    pool.removeChunk('2,0');
    pool.flushDirty();
    assert.equal(grownInst.visible, false);

    pool.dispose();
    assert.equal(parent.children.length, 0);
    assert.equal(geoDisposed, 0);
    assert.equal(matDisposed, 0);
    origGeoDispose();
    origMatDispose();
  });

  it('quantizes GLB template height spans to [3..6] and produces identical cache keys within a bucket', () => {
    assert.equal(quantizeTemplateHeightSpan(1.2), 3);
    assert.equal(quantizeTemplateHeightSpan(3.8), 4);
    assert.equal(quantizeTemplateHeightSpan(4.2), 4);
    assert.equal(quantizeTemplateHeightSpan(9.9), 6);
    assert.equal(
      getGlbTemplateCacheKey('bld_office_glass', { role: 'building', fitMode: 'unit_box', heightSpanM: 3.8, castShadow: true, receiveShadow: true }),
      getGlbTemplateCacheKey('bld_office_glass', { role: 'building', fitMode: 'unit_box', heightSpanM: 4.2, castShadow: true, receiveShadow: true })
    );
  });

  it('strides GPU timer queries and deletes active/pending queries on suspendForBackground()', () => {
    let created = 0;
    let deleted = 0;
    let begun = 0;
    let ended = 0;
    const ext = { TIME_ELAPSED_EXT: 0x88bf, GPU_DISJOINT_EXT: 0x8fbb };
    const gl = {
      QUERY_RESULT_AVAILABLE: 0x8867,
      QUERY_RESULT: 0x8866,
      getExtension: (name: string) => (name === 'EXT_disjoint_timer_query_webgl2' ? ext : null),
      createQuery: () => ({ id: ++created }),
      beginQuery: () => {
        begun++;
      },
      endQuery: () => {
        ended++;
      },
      deleteQuery: () => {
        deleted++;
      },
      getQueryParameter: () => false,
      getParameter: () => false,
    };
    const mockRenderer = {
      capabilities: { isWebGL2: true },
      getContext: () => gl,
      info: {
        render: { calls: 100, triangles: 50000 },
        memory: { geometries: 30, textures: 20 },
        programs: [{}],
      },
      getPixelRatio: () => 1.0,
    } as unknown as Parameters<RealHardwareMonitor['buildSnapshot']>[0];

    const mon = new RealHardwareMonitor(mockRenderer, false);
    // Stride is 12 frames -> first 11 frames skip GPU query creation
    for (let i = 0; i < 11; i++) {
      mon.beginGpuFrame();
      mon.endGpuFrame();
    }
    assert.equal(begun, 0);
    // 12th frame begins & ends a query -> pending = 1
    mon.beginGpuFrame();
    mon.endGpuFrame();
    assert.equal(begun, 1);
    assert.equal(ended, 1);
    assert.equal(mon.getPendingQueryCount(), 1);

    // Leave an active query open and suspend -> both pending & active deleted
    for (let i = 0; i < 12; i++) {
      mon.beginGpuFrame();
      if (i < 11) mon.endGpuFrame();
    }
    assert.equal(mon.getPendingQueryCount(), 2);
    mon.suspendForBackground();
    assert.equal(mon.getPendingQueryCount(), 0);
    assert.equal(deleted, 2);

    // While suspended, beginGpuFrame is a no-op
    for (let i = 0; i < 24; i++) {
      mon.beginGpuFrame();
      mon.endGpuFrame();
    }
    assert.equal(mon.getPendingQueryCount(), 0);

    mon.resumeFromBackground();
    for (let i = 0; i < 12; i++) {
      mon.beginGpuFrame();
      mon.endGpuFrame();
    }
    assert.equal(mon.getPendingQueryCount(), 1);
    mon.dispose();
  });

  it('allocates >= 64 cached chunks and maxDpr <= 1.2 for Xiaomi Pad 6', () => {
    const hw = getDeviceHardwareBudget({
      searchStr: '?device=xiaomi_pad6',
      userAgent: 'Mozilla/5.0 (Linux; Android 13; 23043RP34G)',
    });
    assert.ok(hw.maxCachedChunks >= 64, `expected maxCachedChunks >= 64, got ${hw.maxCachedChunks}`);
    assert.ok(hw.maxDpr <= 1.2, `expected maxDpr <= 1.2, got ${hw.maxDpr}`);
  });

  it('computes foliage and prop candidates purely in Node with finite in-bounds coordinates', () => {
    const res = computeFoliageAndPropCandidates(0, 0, false);
    assert.ok(Array.isArray(res.trees));
    assert.ok(Array.isArray(res.props));
    for (const t of res.trees) {
      assert.ok(Number.isFinite(t.lx) && Number.isFinite(t.lz) && Number.isFinite(t.scale));
      assert.ok(t.lx >= -2 && t.lx <= CHUNK_SIZE_M + 2, `tree lx out of bounds: ${t.lx}`);
      assert.ok(t.lz >= -2 && t.lz <= CHUNK_SIZE_M + 2, `tree lz out of bounds: ${t.lz}`);
    }
    for (const p of res.props) {
      assert.ok(Number.isFinite(p.lx) && Number.isFinite(p.lz) && Number.isFinite(p.targetDim));
      assert.ok(p.lx >= -2 && p.lx <= CHUNK_SIZE_M + 2, `prop lx out of bounds: ${p.lx}`);
      assert.ok(p.lz >= -2 && p.lz <= CHUNK_SIZE_M + 2, `prop lz out of bounds: ${p.lz}`);
    }
  });

  it('batches static meshes by material in local space while preserving skipped nodes and distinct materials', () => {
    const root = new THREE.Group();
    root.position.set(10, 5, -20);
    root.rotation.y = Math.PI / 2;

    const matA = new THREE.MeshStandardMaterial({ color: 0xff0000 });
    const matB = new THREE.MeshStandardMaterial({ color: 0x0000ff });
    const m1 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matA);
    m1.position.set(2, 0, 0);
    const m2 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matA);
    m2.position.set(-2, 0, 0);
    const skipped = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matA);
    skipped.position.set(0, 3, 0);
    const other = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matB);
    other.position.set(0, 1, 0);
    root.add(m1, m2, skipped, other);

    const saved = batchGroupMeshesByMaterial(root, {
      skip: new Set<THREE.Object3D>([skipped]),
      recursive: false,
      disposeSourceGeos: true,
    });
    assert.equal(saved, 1);
    assert.equal(root.children.length, 3); // merged matA + skipped + other
    assert.ok(root.children.includes(skipped));
    assert.ok(root.children.includes(other));
    const merged = root.children.find((c) => c !== skipped && c !== other) as THREE.Mesh;
    merged.geometry.computeBoundingBox();
    // Relative to root (not offset by world position 10, 5, -20!)
    const bb = merged.geometry.boundingBox!;
    assert.ok(Math.abs(bb.min.x - -2.5) < 1e-4 && Math.abs(bb.max.x - 2.5) < 1e-4);
    assert.ok(Math.abs(bb.min.y - -0.5) < 1e-4 && Math.abs(bb.max.y - 0.5) < 1e-4);
    merged.geometry.dispose();
    skipped.geometry.dispose();
    other.geometry.dispose();
    matA.dispose();
    matB.dispose();
  });

  it('merges untextured opaque static meshes into one vertex-colored mesh while skipping skipMaterials and skip nodes', () => {
    const root = new THREE.Group();
    const mRed = new THREE.MeshStandardMaterial({ color: 0xff0000 });
    const mBlue = new THREE.MeshStandardMaterial({ color: 0x0000ff });
    const mDyn = new THREE.MeshStandardMaterial({ color: 0x00ff00 });
    const vMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true });

    const a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mRed);
    const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mBlue);
    const dyn = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mDyn);
    const skipMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mRed);
    root.add(a, b, dyn, skipMesh);

    const merged = mergeUntexturedStaticMeshesWithVertexColors(root, vMat, {
      skip: new Set<THREE.Object3D>([skipMesh]),
      skipMaterials: new Set<THREE.Material>([mDyn]),
      recursive: false,
      disposeSourceGeos: true,
    });
    assert.ok(merged, 'expected merged vertex-colored mesh');
    assert.equal(root.children.length, 3); // merged + dyn + skipMesh
    assert.ok(merged.geometry.attributes.color, 'expected vertex color attribute');
    assert.ok(root.children.includes(dyn));
    assert.ok(root.children.includes(skipMesh));
    merged.geometry.dispose();
    dyn.geometry.dispose();
    skipMesh.geometry.dispose();
    mRed.dispose();
    mBlue.dispose();
    mDyn.dispose();
    vMat.dispose();
  });
});
