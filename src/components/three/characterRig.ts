import * as THREE from 'three';

export type CharacterAnimMode =
  | 'idle'
  | 'walk'
  | 'sprint'
  | 'jump'
  | 'sit_eat'
  | 'sit_drive'
  | 'work_type'
  | 'sleep'
  | 'phone';

export interface ArticulatedCharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  torso: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  leftShin: THREE.Group;
  rightLeg: THREE.Group;
  rightShin: THREE.Group;
  phoneProp: THREE.Mesh;
  foodBoxProp: THREE.Mesh;
  cupProp: THREE.Mesh;
  shirtMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  hairMat: THREE.MeshStandardMaterial;
  skinMat: THREE.MeshStandardMaterial;
  shadowMesh: THREE.Mesh;
  gaitPhase: number;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
function getSoftContactShadowTexture(): THREE.CanvasTexture {
  if (sharedShadowTex) return sharedShadowTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0,0,0,0.56)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  sharedShadowTex = new THREE.CanvasTexture(c);
  return sharedShadowTex;
}

// Sculpted organic rounded geometries (Capsule / Sphere / Cylinder — zero blocky Minecraft cubes!)
const GEO = {
  pelvis: new THREE.CapsuleGeometry(0.145, 0.14, 6, 12),
  belt: new THREE.CylinderGeometry(0.175, 0.175, 0.055, 14),
  chest: new THREE.CapsuleGeometry(0.185, 0.25, 8, 14),
  shoulderCap: new THREE.SphereGeometry(0.09, 10, 8),
  neck: new THREE.CylinderGeometry(0.055, 0.065, 0.1, 10),
  collar: new THREE.TorusGeometry(0.095, 0.028, 6, 14),
  head: new THREE.SphereGeometry(0.155, 16, 14),
  hairCrown: new THREE.SphereGeometry(0.165, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
  hairSweep: new THREE.CapsuleGeometry(0.065, 0.12, 6, 10),
  ear: new THREE.SphereGeometry(0.032, 8, 6),
  eye: new THREE.SphereGeometry(0.02, 8, 6),
  upperArm: new THREE.CapsuleGeometry(0.062, 0.18, 6, 10),
  forearm: new THREE.CapsuleGeometry(0.052, 0.17, 6, 10),
  hand: new THREE.SphereGeometry(0.054, 10, 8),
  upperLeg: new THREE.CapsuleGeometry(0.082, 0.24, 6, 10),
  shin: new THREE.CapsuleGeometry(0.068, 0.24, 6, 10),
  shoeUpper: new THREE.CapsuleGeometry(0.068, 0.11, 6, 10),
  shoeSole: new THREE.BoxGeometry(0.145, 0.04, 0.25),
  phone: new THREE.BoxGeometry(0.08, 0.15, 0.018),
  foodBox: new THREE.BoxGeometry(0.32, 0.22, 0.28),
  cup: new THREE.CylinderGeometry(0.046, 0.036, 0.13, 10),
  shadow: new THREE.CircleGeometry(0.5, 18),
};

// Pre-orient capsules where needed
GEO.pelvis.rotateZ(Math.PI / 2);
GEO.shoeUpper.rotateX(Math.PI / 2);

export function buildCharacterRig(opts: {
  shirtHex: string;
  pantsHex: string;
  hairHex?: string;
  skinHex?: string;
  withGlasses?: boolean;
}): ArticulatedCharacterRig {
  const root = new THREE.Group();

  // Contact shadow disc grounded at y = 0.018
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getSoftContactShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.68,
  });
  const shadowMesh = new THREE.Mesh(GEO.shadow, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.018;
  root.add(shadowMesh);

  const shirtMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.shirtHex),
    roughness: 0.62,
    metalness: 0.08,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.pantsHex),
    roughness: 0.78,
    metalness: 0.04,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.hairHex ?? '#1c1917'),
    roughness: 0.55,
    metalness: 0.12,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.skinHex ?? '#e6b89c'),
    roughness: 0.52,
    metalness: 0.02,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.35,
    metalness: 0.15,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.5,
  });
  const beltMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.4,
    metalness: 0.25,
  });
  const buckleMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.25,
    metalness: 0.85,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.5,
  });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15 });

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.88;
  root.add(bodyGroup);

  // Sculpted pelvis + belt + gold buckle
  const pelvisMesh = new THREE.Mesh(GEO.pelvis, pantsMat);
  pelvisMesh.scale.set(1.0, 0.85, 0.82);
  pelvisMesh.castShadow = true;
  bodyGroup.add(pelvisMesh);

  const belt = new THREE.Mesh(GEO.belt, beltMat);
  belt.scale.set(1.22, 1, 0.78);
  belt.position.y = 0.07;
  bodyGroup.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.048, 0.03), buckleMat);
  buckle.position.set(0, 0.07, 0.138);
  bodyGroup.add(buckle);

  // Sculpted Torso group pivoted at waist
  const torso = new THREE.Group();
  torso.position.y = 0.08;
  bodyGroup.add(torso);

  const chestMesh = new THREE.Mesh(GEO.chest, shirtMat);
  chestMesh.scale.set(1.24, 1.0, 0.74);
  chestMesh.position.y = 0.28;
  chestMesh.castShadow = true;
  torso.add(chestMesh);

  // Subtle V-neck shirt inset & sculpted collar
  const collarMesh = new THREE.Mesh(GEO.collar, accentMat);
  collarMesh.rotation.x = Math.PI / 2;
  collarMesh.position.set(0, 0.53, 0.01);
  torso.add(collarMesh);

  // Sculpted Head group pivoted at neck
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.56;
  torso.add(headGroup);

  const neckMesh = new THREE.Mesh(GEO.neck, skinMat);
  neckMesh.position.y = 0.04;
  headGroup.add(neckMesh);

  const headMesh = new THREE.Mesh(GEO.head, skinMat);
  headMesh.scale.set(0.95, 1.08, 0.98);
  headMesh.position.y = 0.19;
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Ears
  const earL = new THREE.Mesh(GEO.ear, skinMat);
  earL.position.set(-0.145, 0.18, -0.01);
  const earR = new THREE.Mesh(GEO.ear, skinMat);
  earR.position.set(0.145, 0.18, -0.01);
  headGroup.add(earL, earR);

  // Layered modern sculpted hair
  const hairCrown = new THREE.Mesh(GEO.hairCrown, hairMat);
  hairCrown.scale.set(0.99, 1.06, 1.03);
  hairCrown.position.set(0, 0.21, -0.015);
  hairCrown.rotation.x = -0.18;
  headGroup.add(hairCrown);

  const hairFront = new THREE.Mesh(GEO.hairSweep, hairMat);
  hairFront.rotation.z = Math.PI / 2 - 0.14;
  hairFront.position.set(0.01, 0.33, 0.08);
  headGroup.add(hairFront);

  // Eyes facing +Z
  const leftEye = new THREE.Mesh(GEO.eye, eyeMat);
  leftEye.position.set(-0.056, 0.2, 0.138);
  const rightEye = new THREE.Mesh(GEO.eye, eyeMat);
  rightEye.position.set(0.056, 0.2, 0.138);
  headGroup.add(leftEye, rightEye);

  if (opts.withGlasses) {
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x090d16,
      roughness: 0.1,
      metalness: 0.85,
    });
    const lensGeo = new THREE.BoxGeometry(0.095, 0.052, 0.022);
    const lensL = new THREE.Mesh(lensGeo, glassMat);
    lensL.position.set(-0.058, 0.205, 0.15);
    const lensR = new THREE.Mesh(lensGeo, glassMat);
    lensR.position.set(0.058, 0.205, 0.15);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.014, 0.02), buckleMat);
    bridge.position.set(0, 0.215, 0.15);
    headGroup.add(lensL, lensR, bridge);
  }

  // Sculpted Arms with shoulder spheres & capsule sleeves
  const makeArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.275, 0.49, 0);
    torso.add(armPivot);

    const shoulder = new THREE.Mesh(GEO.shoulderCap, shirtMat);
    armPivot.add(shoulder);

    const upper = new THREE.Mesh(GEO.upperArm, shirtMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    armPivot.add(upper);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.y = -0.275;
    armPivot.add(forearmPivot);

    const fore = new THREE.Mesh(GEO.forearm, skinMat);
    fore.position.y = -0.13;
    fore.castShadow = true;
    forearmPivot.add(fore);

    const hand = new THREE.Mesh(GEO.hand, skinMat);
    hand.position.y = -0.27;
    forearmPivot.add(hand);

    return { armPivot, forearmPivot };
  };

  const leftA = makeArm(-1);
  const rightA = makeArm(1);

  // Handheld Props
  const phoneMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const phoneProp = new THREE.Mesh(GEO.phone, phoneMat);
  phoneProp.position.set(0, -0.31, 0.07);
  phoneProp.rotation.x = -0.5;
  phoneProp.visible = false;
  rightA.forearmPivot.add(phoneProp);

  const cupMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
  const cupProp = new THREE.Mesh(GEO.cup, cupMat);
  cupProp.position.set(0, -0.29, 0.06);
  cupProp.visible = false;
  rightA.forearmPivot.add(cupProp);

  const boxMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55 });
  const foodBoxProp = new THREE.Mesh(GEO.foodBox, boxMat);
  foodBoxProp.position.set(0, 0.24, 0.34);
  foodBoxProp.visible = false;
  torso.add(foodBoxProp);

  // Sculpted Legs & Two-Tone Sneakers
  const makeLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.115, -0.05, 0);
    bodyGroup.add(legPivot);

    const thigh = new THREE.Mesh(GEO.upperLeg, pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    legPivot.add(thigh);

    const shinPivot = new THREE.Group();
    shinPivot.position.y = -0.4;
    legPivot.add(shinPivot);

    const shin = new THREE.Mesh(GEO.shin, pantsMat);
    shin.position.y = -0.19;
    shin.castShadow = true;
    shinPivot.add(shin);

    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.39, 0.04);
    const shoeTop = new THREE.Mesh(GEO.shoeUpper, shoeMat);
    shoeTop.position.y = 0.025;
    shoeTop.castShadow = true;
    const shoeSole = new THREE.Mesh(GEO.shoeSole, soleMat);
    shoeSole.position.y = -0.02;
    shoeGroup.add(shoeTop, shoeSole);
    shinPivot.add(shoeGroup);

    return { legPivot, shinPivot };
  };

  const leftL = makeLeg(-1);
  const rightL = makeLeg(1);

  return {
    root,
    bodyGroup,
    torso,
    headGroup,
    leftArm: leftA.armPivot,
    leftForearm: leftA.forearmPivot,
    rightArm: rightA.armPivot,
    rightForearm: rightA.forearmPivot,
    leftLeg: leftL.legPivot,
    leftShin: leftL.shinPivot,
    rightLeg: rightL.legPivot,
    rightShin: rightL.shinPivot,
    phoneProp,
    foodBoxProp,
    cupProp,
    shirtMat,
    pantsMat,
    hairMat,
    skinMat,
    shadowMesh,
    gaitPhase: 0,
  };
}

export function applyOutfitToRig(
  rig: ArticulatedCharacterRig,
  outfit: { shirtHex: string; pantsHex: string; hairHex: string; skinHex: string }
): void {
  rig.shirtMat.color.set(outfit.shirtHex);
  rig.pantsMat.color.set(outfit.pantsHex);
  rig.hairMat.color.set(outfit.hairHex);
  rig.skinMat.color.set(outfit.skinHex);
}

/**
 * Procedural joint-damped animation state machine with hip roll & torso counter-twist.
 */
export function updateCharacterAnimation(
  rig: ArticulatedCharacterRig,
  mode: CharacterAnimMode,
  dt: number,
  elapsed: number,
  moveSpeed = 0,
  carryingBox = false
): void {
  const k = 13;
  const d = (cur: number, tgt: number) => THREE.MathUtils.damp(cur, tgt, k, dt);

  rig.phoneProp.visible = mode === 'phone';
  rig.cupProp.visible = mode === 'sit_eat';
  rig.foodBoxProp.visible = carryingBox && (mode === 'walk' || mode === 'sprint' || mode === 'idle');

  let bodyY = 0.88;
  let bodyRotX = 0;
  let bodyRotZ = 0;
  let torsoRotX = 0;
  let torsoRotY = 0;
  let headRotX = 0;
  let headRotY = 0;
  let lArmX = 0;
  let lArmZ = 0.08;
  let lForeX = -0.14;
  let rArmX = 0;
  let rArmZ = -0.08;
  let rForeX = -0.14;
  let lLegX = 0;
  let lShinX = 0;
  let rLegX = 0;
  let rShinX = 0;

  if (mode === 'idle') {
    const breath = Math.sin(elapsed * 2.1);
    bodyY = 0.88 + breath * 0.012;
    lArmZ = 0.09 + breath * 0.025;
    rArmZ = -0.09 - breath * 0.025;
    headRotX = breath * 0.03;
    headRotY = Math.sin(elapsed * 0.7) * 0.08;
  } else if (mode === 'walk' || mode === 'sprint') {
    const isSprint = mode === 'sprint';
    const strideFreq = isSprint ? 2.55 : 2.1;
    rig.gaitPhase += Math.max(2.0, moveSpeed) * strideFreq * dt;
    const s = Math.sin(rig.gaitPhase);
    const c = Math.cos(rig.gaitPhase);
    const amp = isSprint ? 0.92 : 0.58;

    bodyY = 0.88 + Math.abs(c) * (isSprint ? 0.085 : 0.048);
    bodyRotZ = s * (isSprint ? 0.055 : 0.032);
    torsoRotX = isSprint ? 0.2 : 0.06;
    torsoRotY = -s * (isSprint ? 0.16 : 0.1);
    headRotY = -torsoRotY * 0.7;

    lLegX = s * amp;
    rLegX = -s * amp;
    lShinX = Math.max(0, -c) * (isSprint ? 0.78 : 0.44);
    rShinX = Math.max(0, c) * (isSprint ? 0.78 : 0.44);

    if (carryingBox) {
      lArmX = -0.78;
      rArmX = -0.78;
      lForeX = -0.68;
      rForeX = -0.68;
    } else {
      lArmX = -s * amp * 0.95;
      rArmX = s * amp * 0.95;
      lForeX = isSprint ? -1.05 : -0.35 - Math.max(0, -s) * 0.28;
      rForeX = isSprint ? -1.05 : -0.35 - Math.max(0, s) * 0.28;
    }
  } else if (mode === 'jump') {
    torsoRotX = 0.14;
    lArmX = -0.9;
    rArmX = -0.9;
    lForeX = -0.5;
    rForeX = -0.5;
    lLegX = -0.58;
    lShinX = 0.85;
    rLegX = 0.35;
    rShinX = 0.45;
  } else if (mode === 'sit_eat') {
    bodyY = 0.56;
    lLegX = -1.45;
    rLegX = -1.45;
    lShinX = 1.45;
    rShinX = 1.45;
    const chew = (Math.sin(elapsed * 3.6) + 1) * 0.5;
    rArmX = -0.78 - chew * 0.45;
    rForeX = -0.92 - chew * 0.55;
    lArmX = -0.45;
    lForeX = -0.65;
    headRotX = 0.08 + chew * 0.12;
  } else if (mode === 'sit_drive') {
    bodyY = 0.54;
    lLegX = -1.35;
    rLegX = -1.35;
    lShinX = 1.1;
    rShinX = 1.1;
    lArmX = -1.05;
    rArmX = -1.05;
    lForeX = -0.45;
    rForeX = -0.45;
  } else if (mode === 'work_type') {
    bodyY = 0.56;
    lLegX = -1.45;
    rLegX = -1.45;
    lShinX = 1.45;
    rShinX = 1.45;
    const tap = Math.sin(elapsed * 14);
    lArmX = -0.75;
    rArmX = -0.75;
    lForeX = -0.8 + tap * 0.14;
    rForeX = -0.8 - tap * 0.14;
    headRotX = 0.15;
  } else if (mode === 'sleep') {
    bodyY = 0.36;
    bodyRotX = -Math.PI / 2;
    lArmX = 0.15;
    rArmX = 0.15;
  } else if (mode === 'phone') {
    const breath = Math.sin(elapsed * 2.2);
    bodyY = 0.88 + breath * 0.01;
    rArmX = -0.85;
    rForeX = -0.85;
    headRotX = 0.25;
  }

  rig.bodyGroup.position.y = d(rig.bodyGroup.position.y, bodyY);
  rig.bodyGroup.rotation.x = d(rig.bodyGroup.rotation.x, bodyRotX);
  rig.bodyGroup.rotation.z = d(rig.bodyGroup.rotation.z, bodyRotZ);
  rig.torso.rotation.x = d(rig.torso.rotation.x, torsoRotX);
  rig.torso.rotation.y = d(rig.torso.rotation.y, torsoRotY);
  rig.headGroup.rotation.x = d(rig.headGroup.rotation.x, headRotX);
  rig.headGroup.rotation.y = d(rig.headGroup.rotation.y, headRotY);

  rig.leftArm.rotation.x = d(rig.leftArm.rotation.x, lArmX);
  rig.leftArm.rotation.z = d(rig.leftArm.rotation.z, lArmZ);
  rig.leftForearm.rotation.x = d(rig.leftForearm.rotation.x, lForeX);

  rig.rightArm.rotation.x = d(rig.rightArm.rotation.x, rArmX);
  rig.rightArm.rotation.z = d(rig.rightArm.rotation.z, rArmZ);
  rig.rightForearm.rotation.x = d(rig.rightForearm.rotation.x, rForeX);

  rig.leftLeg.rotation.x = d(rig.leftLeg.rotation.x, lLegX);
  rig.leftShin.rotation.x = d(rig.leftShin.rotation.x, lShinX);
  rig.rightLeg.rotation.x = d(rig.rightLeg.rotation.x, rLegX);
  rig.rightShin.rotation.x = d(rig.rightShin.rotation.x, rShinX);
}
