import * as THREE from 'three';
import { buildSculptedHumanRig, SculptedHumanRig } from './sculptedHuman';
import {
  PetVisualSpec,
  resolvePartnerAppearance,
  resolvePetVisualSpec,
  stepPartnerCompanion,
  stepPetCompanion,
} from './worldIntegration';

interface PetRuntime {
  petId: string;
  spec: PetVisualSpec;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  tailPivot: THREE.Group;
  legs: THREE.Group[];
  worldX: number;
  worldZ: number;
  heading: number;
  clip: 'idle' | 'walk' | 'run' | 'wave';
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
}

interface PartnerRuntime {
  partnerId: string;
  rig: SculptedHumanRig;
  worldX: number;
  worldZ: number;
  worldY: number;
  heading: number;
  clip: 'idle' | 'walk' | 'run' | 'wave';
  waveCooldownSec: number;
  extrasGeos: THREE.BufferGeometry[];
  extrasMats: THREE.Material[];
}

function buildPartnerDistinction(rig: SculptedHumanRig, spec: { hairHex: number; skinHex: number; nameTh: string; shirtHex: string }) {
  const extrasGeos: THREE.BufferGeometry[] = [];
  const extrasMats: THREE.Material[] = [];

  // Styled long hair + side locks so partner looks distinctly different from the player
  const hairMat = new THREE.MeshStandardMaterial({ color: spec.hairHex, roughness: 0.72, metalness: 0.06 });
  extrasMats.push(hairMat);
  const backHairGeo = new THREE.CapsuleGeometry(0.088, 0.28, 6, 12);
  extrasGeos.push(backHairGeo);
  const backHair = new THREE.Mesh(backHairGeo, hairMat);
  backHair.position.set(0, -0.08, -0.105);
  backHair.rotation.x = 0.18;
  backHair.scale.set(1.25, 1.0, 0.72);
  rig.headGroup.add(backHair);

  const lockGeo = new THREE.CapsuleGeometry(0.036, 0.2, 5, 8);
  extrasGeos.push(lockGeo);
  for (const sx of [-0.105, 0.105]) {
    const lock = new THREE.Mesh(lockGeo, hairMat);
    lock.position.set(sx, -0.07, 0.02);
    rig.headGroup.add(lock);
  }

  // Stylized flared skirt/peplum hem matching outfit accent for clear silhouette distinction
  const hemGeo = new THREE.CylinderGeometry(0.155, 0.225, 0.26, 14);
  const hemMat = new THREE.MeshStandardMaterial({ color: spec.shirtHex, roughness: 0.72, metalness: 0.05 });
  extrasGeos.push(hemGeo);
  extrasMats.push(hemMat);
  const hem = new THREE.Mesh(hemGeo, hemMat);
  hem.position.set(0, -0.06, 0);
  rig.hips.add(hem);

  // Subtle compact rose-gold halo pin above head
  const markerGeo = new THREE.OctahedronGeometry(0.055, 0);
  const markerMat = new THREE.MeshStandardMaterial({
    color: 0xfb7185,
    emissive: 0xf43f5e,
    emissiveIntensity: 0.65,
    roughness: 0.25,
  });
  extrasGeos.push(markerGeo);
  extrasMats.push(markerMat);
  const marker = new THREE.Mesh(markerGeo, markerMat);
  marker.position.set(0, 1.96, 0);
  marker.name = 'partner_marker';
  rig.root.add(marker);

  // Slimmer, slightly shorter companion proportions
  rig.root.scale.set(0.9, 0.92, 0.9);

  return { extrasGeos, extrasMats };
}

function buildArticulatedPet(spec: PetVisualSpec): Omit<PetRuntime, 'worldX' | 'worldZ' | 'heading' | 'clip'> {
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

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.scale.setScalar(spec.scale);
  root.add(bodyGroup);

  const furMat = trackMat(new THREE.MeshStandardMaterial({ color: spec.bodyHex, roughness: 0.78, metalness: 0.02 }));
  const accentMat = trackMat(new THREE.MeshStandardMaterial({ color: spec.accentHex, roughness: 0.82 }));
  const collarMat = trackMat(new THREE.MeshStandardMaterial({ color: spec.collarHex, roughness: 0.4, metalness: 0.25 }));
  const eyeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.15 }));
  const noseMat = trackMat(new THREE.MeshStandardMaterial({ color: spec.species === 'cat' ? 0xfda4af : 0x1f2937, roughness: 0.35 }));

  const hipY = spec.legLength + spec.bodyHeight * 0.52;

  // Sculpted torso
  const torso = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(spec.bodyHeight * 0.48, Math.max(0.18, spec.bodyLength - spec.bodyHeight * 0.4), 6, 12)),
    furMat
  );
  torso.rotation.x = Math.PI / 2;
  torso.position.set(0, hipY, 0);
  bodyGroup.add(torso);

  // Chest / belly accent patch
  const chest = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(spec.bodyHeight * 0.38, 10, 8)),
    accentMat
  );
  chest.position.set(0, hipY - spec.bodyHeight * 0.05, spec.bodyLength * 0.28);
  chest.scale.set(0.88, 0.92, 0.72);
  bodyGroup.add(chest);

  // Collar + small bell tag
  const collar = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(spec.bodyHeight * 0.36, 0.025, 6, 14)),
    collarMat
  );
  collar.position.set(0, hipY + spec.bodyHeight * 0.12, spec.bodyLength * 0.36);
  collar.rotation.x = 0.55;
  bodyGroup.add(collar);

  // Head pivot
  const headGroup = new THREE.Group();
  headGroup.position.set(0, hipY + spec.bodyHeight * 0.35, spec.bodyLength * 0.46);
  bodyGroup.add(headGroup);

  const cranium = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(spec.bodyHeight * 0.46, 12, 10)), furMat);
  headGroup.add(cranium);

  const snout = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(spec.bodyHeight * 0.36, spec.bodyHeight * 0.24, spec.species === 'dog' ? 0.16 : 0.08)),
    accentMat
  );
  snout.position.set(0, -spec.bodyHeight * 0.1, spec.bodyHeight * 0.36);
  headGroup.add(snout);

  const nose = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.028, 6, 6)), noseMat);
  nose.position.set(0, -spec.bodyHeight * 0.05, spec.bodyHeight * 0.45 + (spec.species === 'dog' ? 0.04 : 0));
  headGroup.add(nose);

  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.022, 6, 6));
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(0.055, 0.03, spec.bodyHeight * 0.38);
  eyeR.position.set(-0.055, 0.03, spec.bodyHeight * 0.38);
  headGroup.add(eyeL, eyeR);

  // Ears
  const earH = spec.earStyle === 'tall_corgi' ? 0.16 : 0.11;
  const earGeo = trackGeo(new THREE.ConeGeometry(0.052, earH, 6));
  const earL = new THREE.Mesh(earGeo, furMat);
  const earR = new THREE.Mesh(earGeo, furMat);
  earL.position.set(0.08, spec.bodyHeight * 0.42, -0.01);
  earL.rotation.z = -0.22;
  earR.position.set(-0.08, spec.bodyHeight * 0.42, -0.01);
  earR.rotation.z = 0.22;
  headGroup.add(earL, earR);

  // Tail pivot
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, hipY + spec.bodyHeight * 0.18, -spec.bodyLength * 0.45);
  const tailLen = spec.species === 'cat' ? 0.34 : 0.18;
  const tail = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.026, tailLen, 4, 8)),
    furMat
  );
  tail.position.set(0, tailLen * 0.48, -0.04);
  tail.rotation.x = spec.species === 'cat' ? -0.32 : -0.65;
  tailPivot.add(tail);
  bodyGroup.add(tailPivot);

  // 4 articulated legs
  const legGeo = trackGeo(new THREE.CapsuleGeometry(0.036, Math.max(0.08, spec.legLength - 0.04), 4, 8));
  const pawGeo = trackGeo(new THREE.SphereGeometry(0.038, 6, 6));
  const legOffsets: Array<[number, number]> = [
    [spec.bodyHeight * 0.32, spec.bodyLength * 0.28],
    [-spec.bodyHeight * 0.32, spec.bodyLength * 0.28],
    [spec.bodyHeight * 0.32, -spec.bodyLength * 0.28],
    [-spec.bodyHeight * 0.32, -spec.bodyLength * 0.28],
  ];
  const legs: THREE.Group[] = [];
  for (const [lx, lz] of legOffsets) {
    const pivot = new THREE.Group();
    pivot.position.set(lx, spec.legLength, lz);
    const legMesh = new THREE.Mesh(legGeo, furMat);
    legMesh.position.y = -spec.legLength * 0.5;
    const paw = new THREE.Mesh(pawGeo, accentMat);
    paw.position.y = -spec.legLength + 0.02;
    pivot.add(legMesh, paw);
    bodyGroup.add(pivot);
    legs.push(pivot);
  }

  return { petId: spec.petId, spec, root, bodyGroup, headGroup, tailPivot, legs, geometries, materials };
}

/**
 * Live 3D Companion Manager for Phase E2 (Dating Partner) and Phase E3 (Adopted Pets).
 * Follows the player smoothly on foot, stays firmly grounded independently of player jumps,
 * and hides gracefully inside vehicles or indoors.
 */
export class CompanionManager {
  public readonly root = new THREE.Group();
  private partner: PartnerRuntime | null = null;
  private partnerAffection = 50;
  private pets: PetRuntime[] = [];

  constructor(parent: THREE.Object3D) {
    parent.add(this.root);
  }

  public syncCompanions(
    partnerId: string | null,
    petIds: readonly string[],
    playerX: number,
    playerZ: number,
    affection = 50
  ) {
    this.partnerAffection = affection;

    // E2. Partner 3D character
    if (!partnerId) {
      if (this.partner) {
        this.root.remove(this.partner.rig.root);
        this.partner.extrasGeos.forEach((g) => g.dispose());
        this.partner.extrasMats.forEach((m) => m.dispose());
        this.partner.rig.dispose();
        this.partner = null;
      }
    } else if (!this.partner || this.partner.partnerId !== partnerId) {
      if (this.partner) {
        this.root.remove(this.partner.rig.root);
        this.partner.extrasGeos.forEach((g) => g.dispose());
        this.partner.extrasMats.forEach((m) => m.dispose());
        this.partner.rig.dispose();
      }
      const spec = resolvePartnerAppearance(partnerId);
      if (spec) {
        const rig = buildSculptedHumanRig(
          {
            outfitId: `partner_${spec.partnerId}`,
            brandTh: 'Companion',
            nameTh: spec.nameTh,
            styleTag: 'companion',
            accessory: 'none',
            shirtHex: spec.shirtHex,
            pantsHex: spec.pantsHex,
            shoeHex: spec.shoesHex,
          },
          { skinHex: spec.skinHex, hairHex: spec.hairHex, feminine: true }
        );
        const extras = buildPartnerDistinction(rig, spec);
        const sx = playerX - 2.4;
        const sz = playerZ - 1.6;
        rig.root.position.set(sx, 0, sz);
        this.root.add(rig.root);
        this.partner = {
          partnerId,
          rig,
          worldX: sx,
          worldZ: sz,
          worldY: 0,
          heading: 0,
          clip: 'idle',
          waveCooldownSec: 1.0, // brief greeting wave on initial spawn only
          extrasGeos: extras.extrasGeos,
          extrasMats: extras.extrasMats,
        };
      } else {
        this.partner = null;
      }
    }

    // E3. Pet 3D companions (cap at 3 simultaneous on-screen followers for perf)
    const desiredIds = petIds.slice(0, 3);
    const keep = new Set(desiredIds);
    for (let i = this.pets.length - 1; i >= 0; i--) {
      if (!keep.has(this.pets[i].petId)) {
        const p = this.pets[i];
        this.root.remove(p.root);
        p.geometries.forEach((g) => g.dispose());
        p.materials.forEach((m) => m.dispose());
        this.pets.splice(i, 1);
      }
    }

    const existing = new Set(this.pets.map((p) => p.petId));
    for (let i = 0; i < desiredIds.length; i++) {
      const id = desiredIds[i];
      if (existing.has(id)) continue;
      const spec = resolvePetVisualSpec(id);
      if (!spec) continue;
      const built = buildArticulatedPet(spec);
      const sx = playerX - 2.2 - i * 1.1;
      const sz = playerZ - 1.9;
      built.root.position.set(sx, 0, sz);
      this.root.add(built.root);
      this.pets.push({
        ...built,
        worldX: sx,
        worldZ: sz,
        heading: 0,
        clip: 'idle',
      });
    }
  }

  public update(
    dt: number,
    nowSec: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    inVehicle: boolean,
    originX: number,
    originZ: number,
    getGroundY?: (x: number, z: number, hintY: number) => number
  ) {
    this.root.visible = !inVehicle;
    if (inVehicle) return;

    if (this.partner) {
      const step = stepPartnerCompanion(
        this.partner.worldX,
        this.partner.worldZ,
        this.partner.heading,
        playerX,
        playerZ,
        dt,
        -2.35,
        this.partnerAffection
      );
      if (step.teleported) {
        this.partner.waveCooldownSec = 1.6;
      }
      this.partner.waveCooldownSec = Math.max(0, this.partner.waveCooldownSec - dt);
      this.partner.worldX = step.x;
      this.partner.worldZ = step.z;
      this.partner.heading = step.heading;
      this.partner.clip = this.partner.waveCooldownSec > 0 ? 'wave' : step.clip === 'wave' ? 'idle' : step.clip;
      // Ground partner independently on actual terrain surface — NEVER mirror player jump Y!
      const pGroundY = getGroundY ? getGroundY(step.x, step.z, this.partner.worldY) : this.partner.worldY;
      this.partner.worldY = THREE.MathUtils.damp(this.partner.worldY, Math.max(0, pGroundY), 14, dt);
      this.partner.rig.root.position.set(step.x - originX, this.partner.worldY, step.z - originZ);
      this.partner.rig.root.rotation.y = step.heading;
      this.partner.rig.updateAnimation(dt, nowSec, step.speed, true, false, false);
      const marker = this.partner.rig.root.getObjectByName('partner_marker');
      if (marker) {
        marker.position.y = 2.02 + Math.sin(nowSec * 3.0) * 0.05;
        marker.rotation.y = nowSec * 1.4;
      }
      if (this.partner.clip === 'wave' && this.partner.waveCooldownSec > 0) {
        this.partner.rig.rightShoulder.rotation.x = -2.0;
        this.partner.rig.rightShoulder.rotation.z = -0.35 + Math.sin(nowSec * 6.5) * 0.22;
      } else {
        this.partner.rig.rightShoulder.rotation.z = THREE.MathUtils.damp(this.partner.rig.rightShoulder.rotation.z, 0, 10, dt);
      }
    }

    for (let i = 0; i < this.pets.length; i++) {
      const pet = this.pets[i];
      const step = stepPetCompanion(
        pet.worldX,
        pet.worldZ,
        pet.heading,
        playerX,
        playerZ,
        dt,
        i,
        pet.spec.speedMax
      );
      pet.worldX = step.x;
      pet.worldZ = step.z;
      pet.heading = step.heading;
      pet.clip = step.clip;
      const petGroundY = getGroundY ? Math.max(0, getGroundY(step.x, step.z, playerY)) : 0;
      pet.root.position.set(step.x - originX, petGroundY, step.z - originZ);
      pet.root.rotation.y = step.heading;

      // Procedural quadruped animation: gait, body bounce, head bob & tail wag
      const moving = step.speed > 0.25;
      const cycle = nowSec * (step.clip === 'run' ? 14 : step.clip === 'walk' ? 9 : 2.2) + i;
      const swing = moving ? (step.clip === 'run' ? 0.68 : 0.42) : 0;
      pet.legs[0].rotation.x = Math.sin(cycle) * swing;
      pet.legs[1].rotation.x = -Math.sin(cycle) * swing;
      pet.legs[2].rotation.x = -Math.sin(cycle) * swing;
      pet.legs[3].rotation.x = Math.sin(cycle) * swing;
      pet.bodyGroup.position.y = moving ? Math.abs(Math.sin(cycle)) * 0.04 : Math.sin(cycle) * 0.008;
      pet.tailPivot.rotation.y = Math.sin(nowSec * (moving ? 9 : 4.5) + i) * 0.45;
      pet.headGroup.rotation.x = moving ? 0.06 * Math.sin(cycle * 2) : 0.08 * Math.sin(nowSec * 1.6 + i);
    }
  }

  public getDebugStats() {
    return {
      partnerActive: Boolean(this.partner),
      partnerId: this.partner?.partnerId ?? null,
      partnerClip: this.partner?.clip ?? null,
      petCount: this.pets.length,
      pets: this.pets.map((p) => ({
        petId: p.petId,
        species: p.spec.species,
        clip: p.clip,
      })),
    };
  }

  public dispose() {
    if (this.partner) {
      this.root.remove(this.partner.rig.root);
      this.partner.rig.dispose();
      this.partner = null;
    }
    for (const p of this.pets) {
      this.root.remove(p.root);
      p.geometries.forEach((g) => g.dispose());
      p.materials.forEach((m) => m.dispose());
    }
    this.pets = [];
    this.root.parent?.remove(this.root);
  }
}
