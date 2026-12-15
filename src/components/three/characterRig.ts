import * as THREE from 'three';
import { OutfitAccessory, OutfitState, OutfitStyleTag } from '../../sim/types';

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
  // Materials
  shirtMat: THREE.MeshStandardMaterial;
  secondaryMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  shoeMat: THREE.MeshStandardMaterial;
  hairMat: THREE.MeshStandardMaterial;
  skinMat: THREE.MeshStandardMaterial;
  sleeveLowerMat: THREE.MeshStandardMaterial;
  // Style & Fashion layers
  hoodieGroup: THREE.Group;
  streetwearGroup: THREE.Group;
  blazerGroup: THREE.Group;
  tieMesh: THREE.Mesh;
  bowTieGroup: THREE.Group;
  leatherGroup: THREE.Group;
  tracksuitTorsoGroup: THREE.Group;
  trackStripes: THREE.Mesh[];
  cargoPockets: THREE.Mesh[];
  // Head & Accessories
  hairSweepMesh: THREE.Mesh;
  capGroup: THREE.Group;
  beanieGroup: THREE.Group;
  sunglassesGroup: THREE.Group;
  chainGroup: THREE.Group;
  watchMesh: THREE.Mesh;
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
  grad.addColorStop(0, 'rgba(0,0,0,0.58)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.24)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  sharedShadowTex = new THREE.CanvasTexture(c);
  return sharedShadowTex;
}

// Sculpted GTA V / Roblox stylized athletic torso (tapered V-shape chest extruded with bevels)
function createAthleticTorsoGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.165, 0.0);
  s.lineTo(0.165, 0.0);
  s.lineTo(0.215, 0.46);
  s.quadraticCurveTo(0.16, 0.54, 0, 0.55);
  s.quadraticCurveTo(-0.16, 0.54, -0.215, 0.46);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.21,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.032,
    bevelThickness: 0.035,
  });
  geo.translate(0, 0, -0.105);
  geo.computeVertexNormals();
  return geo;
}

const GEO = {
  pelvis: new THREE.BoxGeometry(0.35, 0.16, 0.22),
  belt: new THREE.BoxGeometry(0.37, 0.055, 0.24),
  chest: createAthleticTorsoGeo(),
  shoulderCap: new THREE.SphereGeometry(0.068, 10, 8),
  neck: new THREE.CylinderGeometry(0.058, 0.068, 0.12, 10),
  collar: new THREE.TorusGeometry(0.095, 0.025, 6, 14),
  headSkull: new THREE.SphereGeometry(0.155, 16, 14),
  jaw: new THREE.BoxGeometry(0.22, 0.12, 0.22),
  hairCrown: new THREE.SphereGeometry(0.168, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
  hairSweep: new THREE.CapsuleGeometry(0.068, 0.13, 6, 10),
  hairBack: new THREE.BoxGeometry(0.27, 0.16, 0.13),
  ear: new THREE.SphereGeometry(0.032, 8, 6),
  eyeWhite: new THREE.SphereGeometry(0.024, 8, 6),
  pupil: new THREE.SphereGeometry(0.014, 8, 6),
  brow: new THREE.BoxGeometry(0.055, 0.015, 0.018),
  upperArm: new THREE.CapsuleGeometry(0.066, 0.175, 6, 10),
  forearm: new THREE.CapsuleGeometry(0.056, 0.175, 6, 10),
  cuff: new THREE.CylinderGeometry(0.062, 0.06, 0.045, 10),
  hand: new THREE.SphereGeometry(0.055, 10, 8),
  upperLeg: new THREE.CapsuleGeometry(0.088, 0.24, 6, 10),
  shin: new THREE.CapsuleGeometry(0.072, 0.23, 6, 10),
  shoeUpper: new THREE.CapsuleGeometry(0.07, 0.12, 6, 10),
  shoeSole: new THREE.BoxGeometry(0.152, 0.045, 0.275),
  cargoPocket: new THREE.BoxGeometry(0.045, 0.16, 0.13),
  phone: new THREE.BoxGeometry(0.082, 0.155, 0.018),
  foodBox: new THREE.BoxGeometry(0.32, 0.22, 0.28),
  cup: new THREE.CylinderGeometry(0.046, 0.036, 0.13, 10),
  shadow: new THREE.CircleGeometry(0.52, 18),
};

GEO.shoeUpper.rotateX(Math.PI / 2);

export function buildCharacterRig(opts: {
  shirtHex: string;
  secondaryHex?: string;
  pantsHex: string;
  shoeHex?: string;
  hairHex?: string;
  skinHex?: string;
  styleTag?: OutfitStyleTag;
  accessory?: OutfitAccessory;
  withGlasses?: boolean;
  npcRole?: 'chef' | 'mart' | 'office';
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
    roughness: 0.58,
    metalness: 0.08,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.secondaryHex ?? '#f8fafc'),
    roughness: 0.52,
    metalness: 0.12,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.pantsHex),
    roughness: 0.76,
    metalness: 0.04,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.hairHex ?? '#1c1917'),
    roughness: 0.52,
    metalness: 0.12,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.skinHex ?? '#e6b89c'),
    roughness: 0.5,
    metalness: 0.02,
  });
  const sleeveLowerMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.skinHex ?? '#e6b89c'),
    roughness: 0.54,
    metalness: 0.05,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.shoeHex ?? '#111827'),
    roughness: 0.34,
    metalness: 0.16,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.45,
  });
  const beltMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.38,
    metalness: 0.25,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.2,
    metalness: 0.9,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.22,
    metalness: 0.88,
  });
  const darkEyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15 });
  const whiteEyeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.88;
  root.add(bodyGroup);

  // Pelvis + Belt + Buckle
  const pelvisMesh = new THREE.Mesh(GEO.pelvis, pantsMat);
  pelvisMesh.castShadow = true;
  bodyGroup.add(pelvisMesh);

  const belt = new THREE.Mesh(GEO.belt, beltMat);
  belt.position.y = 0.075;
  bodyGroup.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.052, 0.024), goldMat);
  buckle.position.set(0, 0.075, 0.125);
  bodyGroup.add(buckle);

  // Torso group pivoted at waist
  const torso = new THREE.Group();
  torso.position.y = 0.09;
  bodyGroup.add(torso);

  const chestMesh = new THREE.Mesh(GEO.chest, shirtMat);
  chestMesh.castShadow = true;
  torso.add(chestMesh);

  const collarMesh = new THREE.Mesh(GEO.collar, secondaryMat);
  collarMesh.rotation.x = Math.PI / 2;
  collarMesh.position.set(0, 0.54, 0.01);
  torso.add(collarMesh);

  // === FASHION LAYER 1: HOODIE (Folded hood + kangaroo pocket + drawstrings) ===
  const hoodieGroup = new THREE.Group();
  const hoodBack = new THREE.Mesh(
    new THREE.TorusGeometry(0.15, 0.055, 8, 14, Math.PI * 1.2),
    shirtMat
  );
  hoodBack.rotation.x = Math.PI / 2 + 0.35;
  hoodBack.rotation.z = Math.PI;
  hoodBack.position.set(0, 0.53, -0.05);
  const kangarooPocket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.045), shirtMat);
  kangarooPocket.position.set(0, 0.14, 0.135);
  const drawL = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.18, 6), secondaryMat);
  drawL.position.set(-0.045, 0.42, 0.145);
  const drawR = drawL.clone();
  drawR.position.x = 0.045;
  hoodieGroup.add(hoodBack, kangarooPocket, drawL, drawR);
  torso.add(hoodieGroup);

  // === FASHION LAYER 2: STREETWEAR VARSITY / BOMBER (Inner tee + contrasting trim + chest patch) ===
  const streetwearGroup = new THREE.Group();
  const innerTeeFront = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.48, 0.03), secondaryMat);
  innerTeeFront.position.set(0, 0.28, 0.138);
  const varsityHem = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.06, 0.265), secondaryMat);
  varsityHem.position.set(0, 0.03, 0);
  const varsityPatch = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.025), goldMat);
  varsityPatch.position.set(0.115, 0.38, 0.142);
  streetwearGroup.add(innerTeeFront, varsityHem, varsityPatch);
  torso.add(streetwearGroup);

  // === FASHION LAYER 3: TAILORED BLAZER / TUXEDO (Shirt V-front + lapels + necktie or bow tie) ===
  const blazerGroup = new THREE.Group();
  const dressShirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.028), secondaryMat);
  dressShirt.position.set(0, 0.29, 0.136);
  const lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.32, 0.034), shirtMat);
  lapelL.position.set(-0.075, 0.37, 0.142);
  lapelL.rotation.z = -0.22;
  const lapelR = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.32, 0.034), shirtMat);
  lapelR.position.set(0.075, 0.37, 0.142);
  lapelR.rotation.z = 0.22;
  const tieMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.34, 0.022),
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.35 })
  );
  tieMesh.position.set(0, 0.31, 0.15);
  const bowTieGroup = new THREE.Group();
  bowTieGroup.position.set(0, 0.48, 0.155);
  const bowL = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.055, 6), goldMat);
  bowL.rotation.z = -Math.PI / 2;
  bowL.position.x = -0.022;
  const bowR = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.055, 6), goldMat);
  bowR.rotation.z = Math.PI / 2;
  bowR.position.x = 0.022;
  bowTieGroup.add(bowL, bowR);
  const pocketSq = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.025, 0.02), secondaryMat);
  pocketSq.position.set(0.115, 0.39, 0.146);
  blazerGroup.add(dressShirt, lapelL, lapelR, tieMesh, bowTieGroup, pocketSq);
  torso.add(blazerGroup);

  // === FASHION LAYER 4: ROCKSTAR BIKER LEATHER JACKET (Asymmetrical chrome zip + lapels) ===
  const leatherGroup = new THREE.Group();
  const leatherTee = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.44, 0.028), secondaryMat);
  leatherTee.position.set(0, 0.29, 0.136);
  const zipStripe = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.46, 0.026), silverMat);
  zipStripe.position.set(0.055, 0.28, 0.144);
  zipStripe.rotation.z = -0.09;
  const epauletL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, 0.16), silverMat);
  epauletL.position.set(-0.18, 0.535, 0);
  const epauletR = epauletL.clone();
  epauletR.position.x = 0.18;
  leatherGroup.add(leatherTee, zipStripe, epauletL, epauletR);
  torso.add(leatherGroup);

  // === FASHION LAYER 5: TRACKSUIT ZIP & RACING STRIPES ===
  const tracksuitTorsoGroup = new THREE.Group();
  const zipCenter = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.48, 0.028), secondaryMat);
  zipCenter.position.set(0, 0.28, 0.142);
  const trackCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.075, 14), shirtMat);
  trackCollar.position.set(0, 0.56, 0);
  tracksuitTorsoGroup.add(zipCenter, trackCollar);
  torso.add(tracksuitTorsoGroup);

  // === CUBAN GOLD CHAIN ACCESSORY ===
  const chainGroup = new THREE.Group();
  const chainTorus = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.017, 8, 18), goldMat);
  chainTorus.rotation.x = Math.PI / 2 - 0.45;
  chainTorus.position.set(0, 0.49, 0.06);
  const pendant = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), goldMat);
  pendant.position.set(0, 0.39, 0.155);
  chainGroup.add(chainTorus, pendant);
  torso.add(chainGroup);

  // === OPTIONAL NPC ROLE PROPS (Chef Hat & Apron / Mart Vest) ===
  if (opts.npcRole === 'chef') {
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.03), whiteEyeMat);
    apron.position.set(0, 0.24, 0.142);
    torso.add(apron);
  } else if (opts.npcRole === 'mart') {
    const vestTrim = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.25), secondaryMat);
    vestTrim.position.set(0, 0.28, 0);
    torso.add(vestTrim);
  }

  // === SCULPTED GTA / ROBLOX HEAD GROUP ===
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.57;
  torso.add(headGroup);

  const neckMesh = new THREE.Mesh(GEO.neck, skinMat);
  neckMesh.position.y = 0.04;
  headGroup.add(neckMesh);

  const headMesh = new THREE.Mesh(GEO.headSkull, skinMat);
  headMesh.scale.set(0.96, 1.06, 0.98);
  headMesh.position.y = 0.20;
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Crisp stylized chin / jaw line
  const jawMesh = new THREE.Mesh(GEO.jaw, skinMat);
  jawMesh.position.set(0, 0.145, 0.022);
  headGroup.add(jawMesh);

  // Ears & Nose Bridge
  const earL = new THREE.Mesh(GEO.ear, skinMat);
  earL.position.set(-0.148, 0.19, -0.01);
  const earR = new THREE.Mesh(GEO.ear, skinMat);
  earR.position.set(0.148, 0.19, -0.01);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, 0.04), skinMat);
  nose.position.set(0, 0.19, 0.148);
  headGroup.add(earL, earR, nose);

  // Styled GTA Haircut (Fade + Crown + Front Sweep)
  const hairCrown = new THREE.Mesh(GEO.hairCrown, hairMat);
  hairCrown.scale.set(1.01, 1.04, 1.05);
  hairCrown.position.set(0, 0.22, -0.015);
  hairCrown.rotation.x = -0.18;
  const hairBack = new THREE.Mesh(GEO.hairBack, hairMat);
  hairBack.position.set(0, 0.22, -0.095);
  const hairSweepMesh = new THREE.Mesh(GEO.hairSweep, hairMat);
  hairSweepMesh.rotation.z = Math.PI / 2 - 0.15;
  hairSweepMesh.position.set(0.01, 0.34, 0.082);
  headGroup.add(hairCrown, hairBack, hairSweepMesh);

  // Expressive Eyes (Sclera + Pupils + Brows)
  const browL = new THREE.Mesh(GEO.brow, hairMat);
  browL.position.set(-0.056, 0.238, 0.145);
  const browR = new THREE.Mesh(GEO.brow, hairMat);
  browR.position.set(0.056, 0.238, 0.145);
  const eyeWL = new THREE.Mesh(GEO.eyeWhite, whiteEyeMat);
  eyeWL.position.set(-0.056, 0.205, 0.136);
  const eyeWR = new THREE.Mesh(GEO.eyeWhite, whiteEyeMat);
  eyeWR.position.set(0.056, 0.205, 0.136);
  const pupilL = new THREE.Mesh(GEO.pupil, darkEyeMat);
  pupilL.position.set(-0.056, 0.205, 0.152);
  const pupilR = new THREE.Mesh(GEO.pupil, darkEyeMat);
  pupilR.position.set(0.056, 0.205, 0.152);
  headGroup.add(browL, browR, eyeWL, eyeWR, pupilL, pupilR);

  // Chef Hat (optional NPC)
  if (opts.npcRole === 'chef') {
    const toqueBase = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.12, 12), whiteEyeMat);
    toqueBase.position.set(0, 0.39, 0);
    const toquePuff = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), whiteEyeMat);
    toquePuff.position.set(0, 0.49, 0);
    headGroup.add(toqueBase, toquePuff);
  }

  // === SNAPBACK BASEBALL CAP ACCESSORY ===
  const capGroup = new THREE.Group();
  const capDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.174, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
    shirtMat
  );
  capDome.position.set(0, 0.24, -0.01);
  const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.024, 0.16), secondaryMat);
  capBrim.position.set(0, 0.27, 0.165);
  capBrim.rotation.x = 0.08;
  const capLogo = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.025), goldMat);
  capLogo.position.set(0, 0.32, 0.155);
  capGroup.add(capDome, capBrim, capLogo);
  headGroup.add(capGroup);

  // === RIBBED BEANIE ACCESSORY ===
  const beanieGroup = new THREE.Group();
  const beanieDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.176, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    shirtMat
  );
  beanieDome.position.set(0, 0.245, -0.01);
  const beanieCuff = new THREE.Mesh(new THREE.TorusGeometry(0.164, 0.032, 8, 16), secondaryMat);
  beanieCuff.rotation.x = Math.PI / 2;
  beanieCuff.position.set(0, 0.265, -0.005);
  beanieGroup.add(beanieDome, beanieCuff);
  headGroup.add(beanieGroup);

  // === AVIATOR / WAYFARER SUNGLASSES ACCESSORY ===
  const sunglassesGroup = new THREE.Group();
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x050811,
    roughness: 0.08,
    metalness: 0.9,
  });
  const lensGeo = new THREE.BoxGeometry(0.1, 0.058, 0.024);
  const lensL = new THREE.Mesh(lensGeo, glassMat);
  lensL.position.set(-0.06, 0.208, 0.156);
  const lensR = new THREE.Mesh(lensGeo, glassMat);
  lensR.position.set(0.06, 0.208, 0.156);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.015, 0.022), goldMat);
  bridge.position.set(0, 0.22, 0.156);
  const templeL = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.18), goldMat);
  templeL.position.set(-0.115, 0.215, 0.07);
  const templeR = templeL.clone();
  templeR.position.x = 0.115;
  sunglassesGroup.add(lensL, lensR, bridge, templeL, templeR);
  headGroup.add(sunglassesGroup);

  const trackStripes: THREE.Mesh[] = [];
  const cargoPockets: THREE.Mesh[] = [];

  // Sculpted Arms (Upper sleeve always shirtMat; Forearm uses sleeveLowerMat so Tee = bare arm, Hoodie/Jacket = full sleeve!)
  const makeArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.255, 0.475, 0);
    torso.add(armPivot);

    const shoulder = new THREE.Mesh(GEO.shoulderCap, shirtMat);
    armPivot.add(shoulder);

    const upper = new THREE.Mesh(GEO.upperArm, shirtMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    armPivot.add(upper);

    const armStripe = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.22, 0.045), secondaryMat);
    armStripe.position.set(side * 0.062, -0.14, 0);
    armPivot.add(armStripe);
    trackStripes.push(armStripe);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.y = -0.275;
    armPivot.add(forearmPivot);

    const fore = new THREE.Mesh(GEO.forearm, sleeveLowerMat);
    fore.position.y = -0.135;
    fore.castShadow = true;
    forearmPivot.add(fore);

    const foreStripe = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.2, 0.04), secondaryMat);
    foreStripe.position.set(side * 0.052, -0.135, 0);
    forearmPivot.add(foreStripe);
    trackStripes.push(foreStripe);

    const hand = new THREE.Mesh(GEO.hand, skinMat);
    hand.position.y = -0.275;
    forearmPivot.add(hand);

    return { armPivot, forearmPivot };
  };

  const leftA = makeArm(-1);
  const rightA = makeArm(1);

  // Luxury Wristwatch on left wrist
  const watchMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.036, 12), goldMat);
  watchMesh.position.y = -0.225;
  leftA.forearmPivot.add(watchMesh);

  // Handheld Props
  const phoneMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const phoneProp = new THREE.Mesh(GEO.phone, phoneMat);
  phoneProp.position.set(0, -0.31, 0.075);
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
  foodBoxProp.position.set(0, 0.24, 0.35);
  foodBoxProp.visible = false;
  torso.add(foodBoxProp);

  // Sculpted Legs, Cargo Pockets, Track Stripes & Layered Hype Sneakers
  const makeLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.118, -0.05, 0);
    bodyGroup.add(legPivot);

    const thigh = new THREE.Mesh(GEO.upperLeg, pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    legPivot.add(thigh);

    const legStripeTop = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.32, 0.05), secondaryMat);
    legStripeTop.position.set(side * 0.084, -0.2, 0);
    legPivot.add(legStripeTop);
    trackStripes.push(legStripeTop);

    const cargoPocket = new THREE.Mesh(GEO.cargoPocket, pantsMat);
    cargoPocket.position.set(side * 0.095, -0.24, 0.01);
    legPivot.add(cargoPocket);
    cargoPockets.push(cargoPocket);

    const shinPivot = new THREE.Group();
    shinPivot.position.y = -0.4;
    legPivot.add(shinPivot);

    const shin = new THREE.Mesh(GEO.shin, pantsMat);
    shin.position.y = -0.19;
    shin.castShadow = true;
    shinPivot.add(shin);

    const legStripeLow = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.3, 0.045), secondaryMat);
    legStripeLow.position.set(side * 0.068, -0.19, 0);
    shinPivot.add(legStripeLow);
    trackStripes.push(legStripeLow);

    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.39, 0.045);
    const shoeTop = new THREE.Mesh(GEO.shoeUpper, shoeMat);
    shoeTop.position.y = 0.026;
    shoeTop.castShadow = true;
    const shoeSole = new THREE.Mesh(GEO.shoeSole, soleMat);
    shoeSole.position.y = -0.02;
    const shoeHeelAccent = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.04, 0.07), secondaryMat);
    shoeHeelAccent.position.set(0, 0.028, -0.08);
    shoeGroup.add(shoeTop, shoeSole, shoeHeelAccent);
    shinPivot.add(shoeGroup);

    return { legPivot, shinPivot };
  };

  const leftL = makeLeg(-1);
  const rightL = makeLeg(1);

  const rig: ArticulatedCharacterRig = {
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
    secondaryMat,
    pantsMat,
    shoeMat,
    hairMat,
    skinMat,
    sleeveLowerMat,
    hoodieGroup,
    streetwearGroup,
    blazerGroup,
    tieMesh,
    bowTieGroup,
    leatherGroup,
    tracksuitTorsoGroup,
    trackStripes,
    cargoPockets,
    hairSweepMesh,
    capGroup,
    beanieGroup,
    sunglassesGroup,
    chainGroup,
    watchMesh,
    shadowMesh,
    gaitPhase: 0,
  };

  applyOutfitToRig(rig, {
    shirtHex: opts.shirtHex,
    secondaryHex: opts.secondaryHex,
    pantsHex: opts.pantsHex,
    shoeHex: opts.shoeHex,
    hairHex: opts.hairHex ?? '#1c1917',
    skinHex: opts.skinHex ?? '#e6b89c',
    styleTag: opts.styleTag ?? 'tee',
    accessory: opts.withGlasses ? 'sunglasses' : opts.accessory ?? 'none',
  });

  return rig;
}

export function applyOutfitToRig(
  rig: ArticulatedCharacterRig,
  outfit: Pick<
    OutfitState,
    'shirtHex' | 'secondaryHex' | 'pantsHex' | 'shoeHex' | 'hairHex' | 'skinHex' | 'styleTag' | 'accessory'
  >
): void {
  const style: OutfitStyleTag = outfit.styleTag ?? 'tee';
  const acc: OutfitAccessory = outfit.accessory ?? 'none';

  rig.shirtMat.color.set(outfit.shirtHex);
  rig.secondaryMat.color.set(outfit.secondaryHex ?? '#f8fafc');
  rig.pantsMat.color.set(outfit.pantsHex);
  rig.shoeMat.color.set(outfit.shoeHex ?? '#111827');
  rig.hairMat.color.set(outfit.hairHex);
  rig.skinMat.color.set(outfit.skinHex);

  // Short-sleeve tee shows bare forearm skin; hoodies/jackets/suits extend sleeve color to wrist!
  if (style === 'tee') {
    rig.sleeveLowerMat.color.set(outfit.skinHex);
    rig.sleeveLowerMat.roughness = 0.52;
  } else {
    rig.sleeveLowerMat.color.set(outfit.shirtHex);
    rig.sleeveLowerMat.roughness = style === 'leather' ? 0.3 : 0.58;
  }
  rig.shirtMat.roughness = style === 'leather' ? 0.28 : style === 'tux' ? 0.35 : 0.58;
  rig.shirtMat.metalness = style === 'leather' ? 0.24 : style === 'tux' ? 0.18 : 0.08;

  // Toggle sculpted fashion layers
  rig.hoodieGroup.visible = style === 'hoodie';
  rig.streetwearGroup.visible = style === 'streetwear';
  rig.blazerGroup.visible = style === 'blazer' || style === 'tux';
  rig.tieMesh.visible = style === 'blazer';
  rig.bowTieGroup.visible = style === 'tux';
  rig.leatherGroup.visible = style === 'leather';
  rig.tracksuitTorsoGroup.visible = style === 'tracksuit';

  const showTrackStripes = style === 'tracksuit';
  for (const s of rig.trackStripes) s.visible = showTrackStripes;

  const showCargo = style === 'hoodie' || style === 'streetwear';
  for (const p of rig.cargoPockets) p.visible = showCargo;

  // Accessories
  const hasCap = acc === 'cap' || acc === 'cap_chain';
  const hasBeanie = acc === 'beanie';
  const hasGlasses = acc === 'sunglasses' || acc === 'glasses_chain';
  const hasChain = acc === 'chain' || acc === 'cap_chain' || acc === 'glasses_chain';

  rig.capGroup.visible = hasCap;
  rig.beanieGroup.visible = hasBeanie;
  rig.hairSweepMesh.visible = !hasCap && !hasBeanie;
  rig.sunglassesGroup.visible = hasGlasses;
  rig.chainGroup.visible = hasChain;
  rig.watchMesh.visible = style === 'blazer' || style === 'tux' || style === 'streetwear';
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
  let lArmZ = 0.09;
  let lForeX = -0.14;
  let rArmX = 0;
  let rArmZ = -0.09;
  let rForeX = -0.14;
  let lLegX = 0;
  let lShinX = 0;
  let rLegX = 0;
  let rShinX = 0;

  if (mode === 'idle') {
    const breath = Math.sin(elapsed * 2.1);
    bodyY = 0.88 + breath * 0.012;
    lArmZ = 0.1 + breath * 0.025;
    rArmZ = -0.1 - breath * 0.025;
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
