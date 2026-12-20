import * as THREE from 'three';
import { PlayerOutfit } from '../types/game';

/**
 * Anatomically Proportioned Sculpted 3D Humanoid + Blended Animation State Machine.
 * Zero 2D floating face planes, zero stiff snap-cuts: smooth idle breathing, natural walk/run
 * with knee flexion & arm counter-swing, jump tuck, phone glance, and car entry/exit!
 */

export type HumanAnimState = 'idle' | 'walk' | 'run' | 'jump' | 'phone' | 'sit';

export interface SculptedHumanRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  headGroup: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  phoneProp: THREE.Group;
  shirtMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  shoeMat: THREE.MeshStandardMaterial;
  updateAnimation: (
    dt: number,
    nowSec: number,
    moveSpeed: number,
    isGrounded: boolean,
    isHoldingPhone: boolean,
    isSitting?: boolean
  ) => void;
  applyOutfit: (outfit: PlayerOutfit) => void;
  dispose: () => void;
}

export function buildSculptedHumanRig(
  initialOutfit?: PlayerOutfit,
  appearance?: { skinHex?: number; hairHex?: number; feminine?: boolean }
): SculptedHumanRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: appearance?.skinHex ?? 0xe3b491, roughness: 0.62, metalness: 0.02 })
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({ color: appearance?.hairHex ?? 0x1c1917, roughness: 0.78, metalness: 0.05 })
  );
  const eyeWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 })
  );
  const pupilMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.15 })
  );
  const lipMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb97464, roughness: 0.55 })
  );
  const shirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialOutfit?.shirtHex ?? '#1e293b'),
      roughness: 0.78,
      metalness: 0.04,
    })
  );
  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialOutfit?.pantsHex ?? '#1f2937'),
      roughness: 0.84,
      metalness: 0.02,
    })
  );
  const shoeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55, metalness: 0.06 })
  );
  const soleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 })
  );
  const watchGoldMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.25, metalness: 0.9 })
  );

  const root = new THREE.Group();

  // Pelvis / Hips root (y = 0.94m above soles)
  const hips = new THREE.Group();
  hips.position.y = 0.94;
  root.add(hips);

  const pelvisMesh = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.155, 0.1, 6, 12)),
    pantsMat
  );
  pelvisMesh.rotation.z = Math.PI / 2;
  pelvisMesh.scale.set(0.85, 1.0, 0.78);
  hips.add(pelvisMesh);

  // Torso (waist -> chest -> shoulders)
  const torso = new THREE.Group();
  torso.position.y = 0.08;
  hips.add(torso);

  const isFem = Boolean(appearance?.feminine);
  const chestMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(isFem ? 0.175 : 0.205, isFem ? 0.14 : 0.162, 0.46, 14)),
    shirtMat
  );
  chestMesh.scale.set(isFem ? 0.96 : 1.05, 1.0, isFem ? 0.65 : 0.68);
  chestMesh.position.y = 0.24;
  chestMesh.castShadow = true;
  torso.add(chestMesh);

  const shoulderPadGeo = trackGeo(new THREE.SphereGeometry(isFem ? 0.072 : 0.088, 10, 8));
  for (const side of [-1, 1] as const) {
    const sh = new THREE.Mesh(shoulderPadGeo, shirtMat);
    sh.position.set(side * (isFem ? 0.178 : 0.21), 0.43, 0);
    torso.add(sh);
  }

  // Collar + Neck
  const collar = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.082, 0.025, 8, 14)),
    shirtMat
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.47;
  torso.add(collar);

  const neck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.056, 0.064, 0.11, 10)),
    skinMat
  );
  neck.position.y = 0.51;
  torso.add(neck);

  // Sculpted 3D Head (Jawline + Cranium + Nose Bridge + Recessed Eyes + Ears + Styled Hair!)
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.64;
  torso.add(headGroup);

  const cranium = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.115, 16, 14)),
    skinMat
  );
  cranium.scale.set(0.92, 1.06, 0.98);
  cranium.position.y = 0.02;
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Tapered chin/jaw
  const jaw = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.082, 0.048, 0.085, 12)),
    skinMat
  );
  jaw.scale.set(0.95, 1.0, 0.85);
  jaw.position.set(0, -0.055, 0.018);
  headGroup.add(jaw);

  // Sculpted 3D Nose Bridge
  const nose = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.016, 0.046, 6)),
    skinMat
  );
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, -0.008, 0.115);
  headGroup.add(nose);

  // Recessed 3D Eyes + Eyebrows + Lips + Ears
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.016, 8, 8));
  const pupilGeo = trackGeo(new THREE.SphereGeometry(0.009, 8, 8));
  const browGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.009, 0.012));
  const earGeo = trackGeo(new THREE.SphereGeometry(0.022, 8, 8));
  earGeo.scale(0.45, 1.0, 0.7);

  for (const side of [-1, 1] as const) {
    const eye = new THREE.Mesh(eyeGeo, eyeWhiteMat);
    eye.position.set(side * 0.036, 0.014, 0.095);
    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(side * 0.036, 0.014, 0.107);
    const brow = new THREE.Mesh(browGeo, hairMat);
    brow.position.set(side * 0.036, 0.036, 0.102);
    brow.rotation.z = -side * 0.08;
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(side * 0.105, 0.0, -0.005);
    headGroup.add(eye, pupil, brow, ear);
  }

  const lips = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.011, 0.012)), lipMat);
  lips.position.set(0, -0.048, 0.096);
  headGroup.add(lips);

  // Layered Modern Styled Hair Crown (cleanly sculpted, zero sphere poking through face!)
  const hairCrown = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.122, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58)),
    hairMat
  );
  hairCrown.scale.set(0.95, 1.04, 1.03);
  hairCrown.position.set(0, 0.032, -0.008);
  const hairFringe = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.16, 0.042, 0.05)),
    hairMat
  );
  hairFringe.position.set(0, 0.088, 0.084);
  hairFringe.rotation.x = 0.18;
  const hairBack = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.114, 12, 10)),
    hairMat
  );
  hairBack.scale.set(0.92, 0.85, 0.72);
  hairBack.position.set(0, 0.01, -0.042);
  headGroup.add(hairCrown, hairFringe, hairBack);

  // Articulated Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Hand)
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.195, 0.405, 0);
    torso.add(shoulder);

    const upperArm = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.052, 0.22, 6, 10)),
      shirtMat
    );
    upperArm.position.y = -0.135;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.265;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.043, 0.21, 6, 10)),
      skinMat
    );
    forearm.position.y = -0.125;
    forearm.castShadow = true;
    elbow.add(forearm);

    const hand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.085, 0.032)), skinMat);
    hand.position.y = -0.255;
    elbow.add(hand);

    if (side === -1) {
      const watch = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.044, 0.01, 6, 12)), watchGoldMat);
      watch.rotation.x = Math.PI / 2;
      watch.position.y = -0.21;
      elbow.add(watch);
    }

    return { shoulder, elbow };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Handheld Smartphone Prop mounted in Right Hand (visible smoothly when phone is open!)
  const phoneProp = new THREE.Group();
  phoneProp.position.set(0, -0.27, 0.04);
  phoneProp.rotation.x = -Math.PI * 0.35;
  const phoneBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.072, 0.148, 0.012)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.85 }))
  );
  const phoneScreen = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.064, 0.136)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.3,
        roughness: 0.1,
      })
    )
  );
  phoneScreen.position.z = 0.007;
  phoneProp.add(phoneBody, phoneScreen);
  phoneProp.visible = false;
  rightArm.elbow.add(phoneProp);

  // Articulated Legs (Hip -> Thigh -> Knee -> Shin -> Sculpted Sneaker, seamless overlapping joints!)
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.098, -0.01, 0);
    hips.add(hip);

    const thigh = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.072, 0.34, 6, 10)),
      pantsMat
    );
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.42;
    hip.add(knee);

    const kneeJoint = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.064, 8, 8)), pantsMat);
    knee.add(kneeJoint);

    const shin = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.058, 0.34, 6, 10)),
      pantsMat
    );
    shin.position.y = -0.21;
    shin.castShadow = true;
    knee.add(shin);

    const shoe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.102, 0.09, 0.24)), shoeMat);
    shoe.position.set(0, -0.445, 0.048);
    shoe.castShadow = true;
    const sole = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.106, 0.028, 0.248)), soleMat);
    sole.position.set(0, -0.484, 0.048);
    knee.add(shoe, sole);

    return { hip, knee };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  let gaitPhase = 0;
  let phoneBlend = 0;

  return {
    root,
    hips,
    torso,
    headGroup,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    phoneProp,
    shirtMat,
    pantsMat,
    shoeMat,
    updateAnimation: (dt, nowSec, moveSpeed, isGrounded, isHoldingPhone, isSitting = false) => {
      phoneBlend = THREE.MathUtils.damp(phoneBlend, isHoldingPhone ? 1 : 0, 10, dt);
      phoneProp.visible = phoneBlend > 0.15;

      if (isSitting) {
        hips.position.y = THREE.MathUtils.damp(hips.position.y, 0.62, 10, dt);
        leftLeg.hip.rotation.x = THREE.MathUtils.damp(leftLeg.hip.rotation.x, -1.45, 10, dt);
        rightLeg.hip.rotation.x = THREE.MathUtils.damp(rightLeg.hip.rotation.x, -1.45, 10, dt);
        leftLeg.knee.rotation.x = THREE.MathUtils.damp(leftLeg.knee.rotation.x, 1.45, 10, dt);
        rightLeg.knee.rotation.x = THREE.MathUtils.damp(rightLeg.knee.rotation.x, 1.45, 10, dt);
        torso.rotation.x = THREE.MathUtils.damp(torso.rotation.x, 0.05, 8, dt);
        leftArm.shoulder.rotation.x = THREE.MathUtils.damp(leftArm.shoulder.rotation.x, -0.4, 8, dt);
        leftArm.elbow.rotation.x = THREE.MathUtils.damp(leftArm.elbow.rotation.x, -0.5, 8, dt);
        return;
      }

      const speedNorm = Math.min(1, moveSpeed / 6.5);
      const isRunning = moveSpeed > 4.2;

      if (!isGrounded) {
        // Jump airborne tuck animation
        hips.position.y = THREE.MathUtils.damp(hips.position.y, 0.98, 10, dt);
        torso.rotation.x = THREE.MathUtils.damp(torso.rotation.x, 0.14, 10, dt);
        leftLeg.hip.rotation.x = THREE.MathUtils.damp(leftLeg.hip.rotation.x, -0.55, 10, dt);
        leftLeg.knee.rotation.x = THREE.MathUtils.damp(leftLeg.knee.rotation.x, 0.85, 10, dt);
        rightLeg.hip.rotation.x = THREE.MathUtils.damp(rightLeg.hip.rotation.x, 0.25, 10, dt);
        rightLeg.knee.rotation.x = THREE.MathUtils.damp(rightLeg.knee.rotation.x, 0.55, 10, dt);
        leftArm.shoulder.rotation.x = THREE.MathUtils.damp(leftArm.shoulder.rotation.x, -0.75, 10, dt);
        leftArm.elbow.rotation.x = THREE.MathUtils.damp(leftArm.elbow.rotation.x, -0.45, 10, dt);
      } else if (speedNorm > 0.06) {
        // Realistic Walk / Run Cycle with Knee Flexion, Arm Counter-Swing, Torso Twist & Bob!
        const freq = isRunning ? 10.5 : 6.8;
        gaitPhase += dt * freq * (0.45 + 0.55 * speedNorm);
        const s = Math.sin(gaitPhase);
        const c = Math.cos(gaitPhase);
        const strideAmp = isRunning ? 0.82 : 0.54 * speedNorm;

        hips.position.y = THREE.MathUtils.damp(
          hips.position.y,
          0.94 + Math.abs(c) * (isRunning ? 0.055 : 0.028) - (isRunning ? 0.03 : 0),
          16,
          dt
        );
        torso.rotation.x = THREE.MathUtils.damp(torso.rotation.x, isRunning ? 0.18 : 0.06 * speedNorm, 12, dt);
        torso.rotation.y = THREE.MathUtils.damp(torso.rotation.y, -s * 0.14 * speedNorm, 14, dt);

        leftLeg.hip.rotation.x = THREE.MathUtils.damp(leftLeg.hip.rotation.x, s * strideAmp, 16, dt);
        rightLeg.hip.rotation.x = THREE.MathUtils.damp(rightLeg.hip.rotation.x, -s * strideAmp, 16, dt);
        // Natural knee flexion during forward swing phase (only bends backward +X)
        leftLeg.knee.rotation.x = THREE.MathUtils.damp(
          leftLeg.knee.rotation.x,
          Math.max(0.06, (c + 0.35) * (isRunning ? 0.95 : 0.58) * speedNorm),
          16,
          dt
        );
        rightLeg.knee.rotation.x = THREE.MathUtils.damp(
          rightLeg.knee.rotation.x,
          Math.max(0.06, (-c + 0.35) * (isRunning ? 0.95 : 0.58) * speedNorm),
          16,
          dt
        );

        leftArm.shoulder.rotation.x = THREE.MathUtils.damp(leftArm.shoulder.rotation.x, -s * strideAmp * 0.85, 14, dt);
        leftArm.elbow.rotation.x = THREE.MathUtils.damp(leftArm.elbow.rotation.x, isRunning ? -1.05 : -0.32, 12, dt);

        const rShTarget = THREE.MathUtils.lerp(s * strideAmp * 0.85, -0.78, phoneBlend);
        const rElTarget = THREE.MathUtils.lerp(isRunning ? -1.05 : -0.32, -1.18, phoneBlend);
        rightArm.shoulder.rotation.x = THREE.MathUtils.damp(rightArm.shoulder.rotation.x, rShTarget, 14, dt);
        rightArm.elbow.rotation.x = THREE.MathUtils.damp(rightArm.elbow.rotation.x, rElTarget, 14, dt);
      } else {
        // Subtle Idle Breathing & Weight Shift
        const breath = Math.sin(nowSec * 2.1);
        hips.position.y = THREE.MathUtils.damp(hips.position.y, 0.94 + breath * 0.008, 8, dt);
        torso.rotation.x = THREE.MathUtils.damp(torso.rotation.x, breath * 0.015, 8, dt);
        torso.rotation.y = THREE.MathUtils.damp(torso.rotation.y, Math.sin(nowSec * 0.7) * 0.04, 6, dt);
        leftLeg.hip.rotation.x = THREE.MathUtils.damp(leftLeg.hip.rotation.x, 0.02, 10, dt);
        rightLeg.hip.rotation.x = THREE.MathUtils.damp(rightLeg.hip.rotation.x, -0.02, 10, dt);
        leftLeg.knee.rotation.x = THREE.MathUtils.damp(leftLeg.knee.rotation.x, 0.04, 10, dt);
        rightLeg.knee.rotation.x = THREE.MathUtils.damp(rightLeg.knee.rotation.x, 0.04, 10, dt);
        leftArm.shoulder.rotation.x = THREE.MathUtils.damp(leftArm.shoulder.rotation.x, 0.04, 8, dt);
        leftArm.elbow.rotation.x = THREE.MathUtils.damp(leftArm.elbow.rotation.x, -0.14, 8, dt);

        const rShIdle = THREE.MathUtils.lerp(-0.04, -0.82, phoneBlend);
        const rElIdle = THREE.MathUtils.lerp(-0.14, -1.22, phoneBlend);
        rightArm.shoulder.rotation.x = THREE.MathUtils.damp(rightArm.shoulder.rotation.x, rShIdle, 10, dt);
        rightArm.elbow.rotation.x = THREE.MathUtils.damp(rightArm.elbow.rotation.x, rElIdle, 10, dt);
      }

      // Natural head glance down toward smartphone when checking apps
      headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, phoneBlend * 0.34, 10, dt);
      headGroup.rotation.y = THREE.MathUtils.damp(
        headGroup.rotation.y,
        phoneBlend > 0.3 ? -0.12 : Math.sin(nowSec * 0.55) * 0.08,
        6,
        dt
      );
    },
    applyOutfit: (outfit: PlayerOutfit) => {
      if (outfit.shirtHex) shirtMat.color.set(outfit.shirtHex);
      if (outfit.pantsHex) pantsMat.color.set(outfit.pantsHex);
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
