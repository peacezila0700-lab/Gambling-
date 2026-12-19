import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  ONE_SHOT_ANIM_STATES,
  MAX_EYE_GAZE_PITCH,
  MAX_EYE_GAZE_YAW,
  applyMorphTargetsSafe,
  createFacialAnimState,
  getCharacterAnimLodStride,
  getCrossFadeDuration,
  mapStateToSkeletalSlot,
  resolveCharacterAnimState,
  stepFacialAnim,
} from './characterAnimationController';
import {
  getAllVehicleModelEntries,
  getVehicleModelByKey,
  resolveVehicleLodTier,
} from './vehicleModelRegistry';
import { getAllPropAssets, getPropAssetMetadata } from './propAssetCache';
import {
  ALL_BUILDING_ARCHETYPES,
  buildModularBuildingSpec,
  pickArchitecturalArchetype,
} from './modularArchitecture';

test('B1: resolveCharacterAnimState covers all 12 character animation states cleanly', () => {
  const base = {
    moveSpeed: 0,
    isGrounded: true,
    velocityY: 0,
    sprint: false,
    justLanded: false,
    landTimerSec: 0,
    punchTimerSec: 0,
    activeAction: 'none' as const,
  };

  assert.equal(resolveCharacterAnimState(base), 'idle');
  assert.equal(resolveCharacterAnimState({ ...base, moveSpeed: 2.4 }), 'walk');
  assert.equal(resolveCharacterAnimState({ ...base, moveSpeed: 6.2 }), 'run');
  assert.equal(resolveCharacterAnimState({ ...base, moveSpeed: 9.8, sprint: true }), 'sprint');
  assert.equal(resolveCharacterAnimState({ ...base, isGrounded: false, velocityY: 4.5 }), 'jump');
  assert.equal(resolveCharacterAnimState({ ...base, isGrounded: false, velocityY: -3.2 }), 'fall');
  assert.equal(resolveCharacterAnimState({ ...base, justLanded: true }), 'land');
  assert.equal(resolveCharacterAnimState({ ...base, activeAction: 'sit_pc' }), 'sit');
  assert.equal(resolveCharacterAnimState({ ...base, activeAction: 'sit_eat' }), 'sit');
  assert.equal(resolveCharacterAnimState({ ...base, activeAction: 'enter_car' }), 'enter_car');
  assert.equal(resolveCharacterAnimState({ ...base, activeAction: 'exit_car' }), 'exit_car');
  assert.equal(resolveCharacterAnimState({ ...base, activeAction: 'cook' }), 'interact');
  assert.equal(resolveCharacterAnimState({ ...base, activeAction: 'bath' }), 'interact');
  assert.equal(resolveCharacterAnimState({ ...base, punchTimerSec: 0.2 }), 'punch');
});

test('B1: cross-fade durations, skeletal clip mapping, and distance LOD strides are calibrated', () => {
  assert.equal(getCrossFadeDuration('idle', 'idle'), 0);
  assert.ok(getCrossFadeDuration('idle', 'punch') < getCrossFadeDuration('idle', 'walk'));
  assert.ok(ONE_SHOT_ANIM_STATES.has('jump'));
  assert.ok(ONE_SHOT_ANIM_STATES.has('land'));
  assert.ok(ONE_SHOT_ANIM_STATES.has('punch'));

  const sprintSlot = mapStateToSkeletalSlot('sprint');
  const runSlot = mapStateToSkeletalSlot('run');
  assert.equal(sprintSlot.slot, 'run');
  assert.ok(sprintSlot.timeScale > runSlot.timeScale);
  assert.equal(mapStateToSkeletalSlot('walk').slot, 'walk');
  assert.equal(mapStateToSkeletalSlot('idle').slot, 'idle');

  assert.equal(getCharacterAnimLodStride(10), 1);
  assert.equal(getCharacterAnimLodStride(60), 2);
  assert.equal(getCharacterAnimLodStride(120), 4);
  assert.equal(getCharacterAnimLodStride(180), 0);
});

test('B2: progressive facial animation handles gaze clamping, blinking, expressions, mouth, and morph safety', () => {
  const state = createFacialAnimState(0);

  // Gaze must clamp anatomically
  let frame = stepFacialAnim(state, 0.25, {
    targetGazeYaw: 2.5,
    targetGazePitch: -2.0,
    expression: 'happy',
    speaking: false,
    exertion: 0,
    randomValue: 0.5,
  });
  assert.ok(Math.abs(state.gazeYaw) <= MAX_EYE_GAZE_YAW + 1e-6);
  assert.ok(Math.abs(state.gazePitch) <= MAX_EYE_GAZE_PITCH + 1e-6);
  assert.ok(frame.mouthSmileScaleX > 1.0);

  // Advance past blink threshold to verify blinking curve activates
  state.blinkTimerSec = state.nextBlinkIntervalSec;
  frame = stepFacialAnim(state, 0.07, {
    targetGazeYaw: 0,
    targetGazePitch: 0,
    expression: 'angry',
    speaking: true,
    exertion: 0.8,
    randomValue: 0.2,
  });
  assert.ok(frame.blinkAmount > 0.7, `expected blink near peak, got ${frame.blinkAmount}`);
  assert.ok(frame.eyeScaleY < 0.4, `expected narrowed eye during blink, got ${frame.eyeScaleY}`);
  assert.ok(frame.browTiltRad > 0.15);
  assert.ok(frame.mouthOpenY < -0.002);

  // Safe morph-target helper must return 0 on meshes lacking morphTargetDictionary (current GLBs)
  const plainMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  assert.equal(applyMorphTargetsSafe(plainMesh, frame.morphWeights), 0);

  // And update accurately when morph targets ARE present
  const morphMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  morphMesh.morphTargetDictionary = { blink: 0, smile: 1 };
  morphMesh.morphTargetInfluences = [0, 0];
  assert.equal(applyMorphTargetsSafe(morphMesh, { blink: 0.75, smile: 0.4, absent: 1 }), 2);
  assert.equal(morphMesh.morphTargetInfluences[0], 0.75);
  assert.equal(morphMesh.morphTargetInfluences[1], 0.4);
});

test('B3: vehicleModelRegistry records audited GLB budgets and resolves hero/mid/culled LOD tiers', () => {
  const entries = getAllVehicleModelEntries();
  assert.equal(entries.length, 2);

  const ferrari = getVehicleModelByKey('ferrari');
  const concept = getVehicleModelByKey('car_concept');

  assert.equal(ferrari.assetBudget.dracoCompressed, true);
  assert.ok(ferrari.assetBudget.auditedTriangles > 300_000);
  assert.equal(concept.assetBudget.dracoCompressed, false);
  assert.ok(concept.assetBudget.auditedBytes > 10_000_000);

  assert.equal(resolveVehicleLodTier(20 * 20, ferrari), 'hero_glb');
  assert.equal(resolveVehicleLodTier(120 * 120, ferrari), 'mid_sculpted');
  assert.equal(resolveVehicleLodTier(310 * 310, ferrari), 'culled');

  assert.equal(resolveVehicleLodTier(40 * 40, concept), 'hero_glb');
  assert.equal(resolveVehicleLodTier(70 * 70, concept), 'mid_sculpted');
  assert.equal(resolveVehicleLodTier(300 * 300, concept), 'culled');
});

test('B4: propAssetCache registers all 3 furniture/prop GLBs with non-zero audited metadata', () => {
  const props = getAllPropAssets();
  assert.equal(props.length, 3);
  for (const key of ['sheen_chair', 'boombox', 'barn_lamp'] as const) {
    const meta = getPropAssetMetadata(key);
    assert.ok(meta.auditedBytes > 100_000);
    assert.ok(meta.auditedTriangles > 1_000);
    assert.ok(meta.usedIn.length >= 2);
  }
});

test('B5: modularArchitecture covers all 10 archetypes with valid collision proxies and interior anchors', () => {
  assert.equal(ALL_BUILDING_ARCHETYPES.length, 10);

  const roofs = new Set<string>();
  const facades = new Set<string>();
  for (let i = 0; i < ALL_BUILDING_ARCHETYPES.length; i++) {
    const arch = ALL_BUILDING_ARCHETYPES[i];
    const spec = buildModularBuildingSpec(arch, 24, 22, 38, 100 + i * 17, 0);
    assert.equal(spec.archetype, arch);
    assert.ok(spec.height >= 3.5);
    assert.ok(spec.collisionProxy.halfW > 3 && spec.collisionProxy.halfW <= spec.width * 0.55);
    assert.ok(spec.collisionProxy.halfD > 3 && spec.collisionProxy.halfD <= spec.depth * 0.55);
    assert.ok(
      spec.interiorAnchor.localZ > spec.collisionProxy.halfD,
      `interior anchor for ${arch} must sit outside collision proxy`
    );
    roofs.add(spec.roof);
    facades.add(spec.facade);
  }
  assert.ok(roofs.size >= 5, `expected diverse roof styles, got ${roofs.size}`);
  assert.ok(facades.size >= 6, `expected diverse facade styles, got ${facades.size}`);

  // Sampling city lots across districts must yield diverse archetypes (not one repeated box)
  const cbdSet = new Set<string>();
  for (let s = 0; s < 120; s++) {
    cbdSet.add(pickArchitecturalArchetype(s * 13.7, 'cbd', 'siam_core', 500));
  }
  assert.ok(cbdSet.size >= 7, `expected >= 7 CBD archetypes, got ${cbdSet.size}`);

  const suburbSet = new Set<string>();
  for (let s = 0; s < 120; s++) {
    suburbSet.add(pickArchitecturalArchetype(s * 19.3, 'suburb', 'siam_core', 2600));
  }
  assert.ok(suburbSet.size >= 5, `expected >= 5 suburban archetypes, got ${suburbSet.size}`);
});
