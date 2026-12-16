import * as THREE from 'three';
import { OUTFIT_CATALOG } from '../data/fashion';
import { CityBoxCollider, groundHeightAt, resolveCircleBuildingCollisions, VICTORY_ROUNDABOUT } from './cityCollisions';
import { ResourceTracker } from './playerController';
import { getCharacterFaceTexture, getStreetwearShirtTexture } from './streetwearTextures';

interface NpcPedestrian {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  x: number;
  z: number;
  heading: number;
  speed: number;
  phase: number;
  turnCooldown: number;
  staggerTimer: number;
  panicTimer: number;
  knockVx: number;
  knockVz: number;
}

interface PoliceOfficer {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  heading: number;
  phase: number;
  tackleCooldown: number;
  staggerTimer: number;
  knockVx: number;
  knockVz: number;
}

interface TrafficCar {
  group: THREE.Group;
  chassis: THREE.Group;
  isPolice: boolean;
  sirenRed?: THREE.Mesh;
  sirenBlue?: THREE.Mesh;
  hazardMat: THREE.MeshStandardMaterial;
  smokePuffs: THREE.Mesh[];
  sparkMesh: THREE.Mesh;
  x: number;
  z: number;
  heading: number;
  baseSpeed: number;
  currentSpeed: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  ramCooldown: number;
  crashedTimer: number;
  sparkTimer: number;
  crashTiltZ: number;
}

export interface CityStepEvents {
  hitTraffic: boolean;
  hitPolice: boolean;
  impactDamage: number;
  policeRamDamage: number;
  nearestPoliceDist: number;
}

const SKIN_TONES = ['#f5d0b5', '#e8be9e', '#d4a373', '#b07d56', '#7f4f24'];
const HAIR_COLORS = [0x0f172a, 0x3b2f2f, 0x78350f, 0xd97706, 0xbe185d, 0x38bdf8];
const TRAFFIC_COLORS = [0xec4899, 0x10b981, 0xfacc15, 0xe2e8f0, 0x334155, 0x0284c7, 0xf97316, 0x7c3aed];
const NPC_PRINT_KEYS = ['chrome_hearts', 'stussy', 'travis_scott', 'balenciaga', 'bape', 'supreme', 'off_white', 'essentials', 'gucci', 'lv'];

function buildTrafficSculptGeo(tracker: ResourceTracker): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-2.05, 0.28);
  shape.lineTo(2.1, 0.28);
  shape.quadraticCurveTo(2.18, 0.45, 2.02, 0.72);
  shape.lineTo(1.06, 0.82);
  shape.lineTo(-1.82, 0.84);
  shape.lineTo(-2.05, 0.72);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.76,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.translate(0, 0, -0.88);
  geo.rotateY(-Math.PI / 2);
  return tracker.trackGeo(geo);
}

export class CityLivingWorld {
  private peds: NpcPedestrian[] = [];
  private officers: PoliceOfficer[] = [];
  private traffic: TrafficCar[] = [];
  private collisionCooldown = 0;
  private ambientCrashCooldown = 18;

  constructor(scene: THREE.Scene, tracker: ResourceTracker) {
    this.spawnRandomPedestrians(scene, tracker);
    this.spawnTrafficAndPolice(scene, tracker);
    this.spawnFootPoliceOfficers(scene, tracker);
  }

  private spawnRandomPedestrians(scene: THREE.Scene, tracker: ResourceTracker) {
    const pool = OUTFIT_CATALOG.slice(1);
    const sharedHeadGeo = tracker.trackGeo(new THREE.SphereGeometry(0.165, 12, 10));
    const sharedFaceGeo = tracker.trackGeo(new THREE.PlaneGeometry(0.21, 0.21));
    const sharedTorsoGeo = tracker.trackGeo(new THREE.BoxGeometry(0.46, 0.56, 0.28));
    const sharedShoulderGeo = tracker.trackGeo(new THREE.SphereGeometry(0.095, 8, 8));
    const sharedArmGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.066, 0.055, 0.46, 8));
    const sharedLegGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.09, 0.078, 0.58, 8));
    const sharedHairGeo = tracker.trackGeo(
      new THREE.SphereGeometry(0.175, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)
    );
    const sharedGlassesGeo = tracker.trackGeo(new THREE.BoxGeometry(0.28, 0.065, 0.06));
    const darkMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.3 }));

    const skinMats = SKIN_TONES.map((c) => tracker.trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })));
    const faceMats = SKIN_TONES.map((c) =>
      tracker.trackMat(new THREE.MeshStandardMaterial({ map: getCharacterFaceTexture(c), roughness: 0.55 }))
    );
    const hairMats = HAIR_COLORS.map((c) => tracker.trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 })));

    const sidewalkXs = [-153, -83, -57, -13.5, 13.5, 57, 83, 113, 126];

    for (let i = 0; i < 38; i++) {
      const outfit = pool[(i * 7 + 3) % pool.length];
      const skinIdx = (i * 3) % skinMats.length;
      const skinMat = skinMats[skinIdx];
      const faceMat = faceMats[skinIdx];
      const hairMat = hairMats[(i * 5 + 1) % hairMats.length];
      const printKey = NPC_PRINT_KEYS[i % NPC_PRINT_KEYS.length];
      const shirtFrontMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: getStreetwearShirtTexture(printKey, outfit.shirtHex),
          roughness: 0.65,
        })
      );
      const shirtSideMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: outfit.shirtHex, roughness: 0.68 }));
      const pantsMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: outfit.pantsHex, roughness: 0.75 }));

      const group = new THREE.Group();
      const torso = new THREE.Mesh(sharedTorsoGeo, [
        shirtSideMat,
        shirtSideMat,
        shirtSideMat,
        shirtSideMat,
        shirtFrontMat,
        shirtFrontMat,
      ]);
      torso.position.y = 1.13;
      group.add(torso);

      for (const sx of [-0.24, 0.24]) {
        const sh = new THREE.Mesh(sharedShoulderGeo, shirtSideMat);
        sh.position.set(sx, 1.36, 0);
        group.add(sh);
      }

      const head = new THREE.Mesh(sharedHeadGeo, skinMat);
      head.position.y = 1.62;
      const face = new THREE.Mesh(sharedFaceGeo, faceMat);
      face.position.set(0, 1.61, 0.155);
      const hair = new THREE.Mesh(sharedHairGeo, hairMat);
      hair.position.set(0, 1.64, -0.01);
      group.add(head, face, hair);

      if (outfit.accessory === 'sunglasses' || i % 4 === 0) {
        const glasses = new THREE.Mesh(sharedGlassesGeo, darkMat);
        glasses.position.set(0, 1.63, 0.16);
        group.add(glasses);
      }

      const leftArm = new THREE.Group();
      leftArm.position.set(-0.3, 1.36, 0);
      const lArmMesh = new THREE.Mesh(sharedArmGeo, shirtSideMat);
      lArmMesh.position.y = -0.22;
      leftArm.add(lArmMesh);
      group.add(leftArm);

      const rightArm = new THREE.Group();
      rightArm.position.set(0.3, 1.36, 0);
      const rArmMesh = new THREE.Mesh(sharedArmGeo, shirtSideMat);
      rArmMesh.position.y = -0.22;
      rightArm.add(rArmMesh);
      group.add(rightArm);

      const leftLeg = new THREE.Group();
      leftLeg.position.set(-0.115, 0.8, 0);
      const lLegMesh = new THREE.Mesh(sharedLegGeo, pantsMat);
      lLegMesh.position.y = -0.32;
      leftLeg.add(lLegMesh);
      group.add(leftLeg);

      const rightLeg = new THREE.Group();
      rightLeg.position.set(0.115, 0.8, 0);
      const rLegMesh = new THREE.Mesh(sharedLegGeo, pantsMat);
      rLegMesh.position.y = -0.32;
      rightLeg.add(rLegMesh);
      group.add(rightLeg);

      const sx = sidewalkXs[i % sidewalkXs.length] + ((i % 3) - 1) * 0.8;
      const sz = -170 + ((i * 31) % 340);
      const heading = i % 2 === 0 ? 0 : Math.PI;
      group.position.set(sx, groundHeightAt(sx, sz, 0), sz);
      group.rotation.y = heading;
      scene.add(group);

      this.peds.push({
        group,
        leftLeg,
        rightLeg,
        leftArm,
        rightArm,
        x: sx,
        z: sz,
        heading,
        speed: 1.55 + (i % 4) * 0.35,
        phase: i * 1.1,
        turnCooldown: 5 + (i % 7),
        staggerTimer: 0,
        panicTimer: 0,
        knockVx: 0,
        knockVz: 0,
      });
    }
  }

  private spawnFootPoliceOfficers(scene: THREE.Scene, tracker: ResourceTracker) {
    // Authentic Uniformed Royal Thai Police On-Foot Officers (Khaki uniform, gold badge, dark cap, baton)
    const khakiMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x7c6343, roughness: 0.72 }));
    const darkKhakiMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x4b3b27, roughness: 0.78 }));
    const skinMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.58 }));
    const badgeMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 }));
    const capMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 }));
    const batonMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }));

    const torsoGeo = tracker.trackGeo(new THREE.BoxGeometry(0.48, 0.58, 0.3));
    const badgeGeo = tracker.trackGeo(new THREE.BoxGeometry(0.09, 0.09, 0.04));
    const beltGeo = tracker.trackGeo(new THREE.BoxGeometry(0.5, 0.08, 0.32));
    const headGeo = tracker.trackGeo(new THREE.SphereGeometry(0.165, 12, 10));
    const capGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.19, 0.17, 0.11, 12));
    const visorGeo = tracker.trackGeo(new THREE.BoxGeometry(0.26, 0.03, 0.15));
    const armGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.068, 0.056, 0.46, 8));
    const legGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.092, 0.08, 0.58, 8));
    const batonGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.44, 6));

    const spots: Array<[number, number]> = [
      [-14, -20],
      [14, 38],
      [-56, -15],
      [58, 16],
    ];

    for (let i = 0; i < spots.length; i++) {
      const [ox, oz] = spots[i];
      const group = new THREE.Group();

      const torso = new THREE.Mesh(torsoGeo, khakiMat);
      torso.position.y = 1.15;
      const badge = new THREE.Mesh(badgeGeo, badgeMat);
      badge.position.set(0.12, 1.28, 0.16);
      const belt = new THREE.Mesh(beltGeo, batonMat);
      belt.position.y = 0.86;
      const head = new THREE.Mesh(headGeo, skinMat);
      head.position.y = 1.63;
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(0, 1.78, 0);
      const visor = new THREE.Mesh(visorGeo, capMat);
      visor.position.set(0, 1.73, 0.15);
      group.add(torso, badge, belt, head, cap, visor);

      const leftArm = new THREE.Group();
      leftArm.position.set(-0.31, 1.38, 0);
      const la = new THREE.Mesh(armGeo, khakiMat);
      la.position.y = -0.22;
      leftArm.add(la);

      const rightArm = new THREE.Group();
      rightArm.position.set(0.31, 1.38, 0);
      const ra = new THREE.Mesh(armGeo, khakiMat);
      ra.position.y = -0.22;
      const baton = new THREE.Mesh(batonGeo, batonMat);
      baton.rotation.x = Math.PI / 2;
      baton.position.set(0, -0.44, 0.18);
      rightArm.add(ra, baton);

      const leftLeg = new THREE.Group();
      leftLeg.position.set(-0.12, 0.82, 0);
      const ll = new THREE.Mesh(legGeo, darkKhakiMat);
      ll.position.y = -0.32;
      leftLeg.add(ll);

      const rightLeg = new THREE.Group();
      rightLeg.position.set(0.12, 0.82, 0);
      const rl = new THREE.Mesh(legGeo, darkKhakiMat);
      rl.position.y = -0.32;
      rightLeg.add(rl);

      group.add(leftArm, rightArm, leftLeg, rightLeg);
      group.position.set(ox, groundHeightAt(ox, oz, 0), oz);
      scene.add(group);

      this.officers.push({
        group,
        leftLeg,
        rightLeg,
        leftArm,
        rightArm,
        x: ox,
        z: oz,
        homeX: ox,
        homeZ: oz,
        heading: 0,
        phase: i * 1.4,
        tackleCooldown: 0,
        staggerTimer: 0,
        knockVx: 0,
        knockVz: 0,
      });
    }
  }

  private spawnTrafficAndPolice(scene: THREE.Scene, tracker: ResourceTracker) {
    const sculptedBodyGeo = buildTrafficSculptGeo(tracker);
    const cabinGeo = tracker.trackGeo(new THREE.BoxGeometry(1.52, 0.46, 1.98));
    const wheelGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.25, 12));
    wheelGeo.rotateZ(Math.PI / 2);

    const glassMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.16, metalness: 0.45 }));
    const tireMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88 }));
    const headLightMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 1.7 }));
    const tailLightMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 1.4 }));
    const policeStripeMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.35, metalness: 0.3 }));
    const pushbarMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.7 }));
    const smokeGeo = tracker.trackGeo(new THREE.SphereGeometry(0.38, 8, 6));
    const smokeMat = tracker.trackMat(
      new THREE.MeshBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.62, depthWrite: false })
    );
    const sparkGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.45, 0));
    const sparkMat = tracker.trackMat(new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));

    const headGeo = tracker.trackGeo(new THREE.BoxGeometry(1.42, 0.12, 0.08));
    const sirenGeo = tracker.trackGeo(new THREE.BoxGeometry(0.48, 0.13, 0.26));
    const hazardGeo = tracker.trackGeo(new THREE.BoxGeometry(0.18, 0.1, 0.1));
    const stripeGeo = tracker.trackGeo(new THREE.BoxGeometry(1.94, 0.16, 3.65));
    const pushbarGeo = tracker.trackGeo(new THREE.BoxGeometry(1.5, 0.36, 0.16));

    const lanes = [
      { axis: 'z' as const, fixed: 4.5, dir: 1 as const },
      { axis: 'z' as const, fixed: -4.5, dir: -1 as const },
      { axis: 'z' as const, fixed: 74.5, dir: 1 as const },
      { axis: 'z' as const, fixed: -74.5, dir: -1 as const },
      { axis: 'z' as const, fixed: -144.5, dir: 1 as const },
      { axis: 'x' as const, fixed: 4.5, dir: 1 as const },
      { axis: 'x' as const, fixed: -4.5, dir: -1 as const },
      { axis: 'x' as const, fixed: 74.5, dir: 1 as const },
      { axis: 'x' as const, fixed: -74.5, dir: -1 as const },
      { axis: 'x' as const, fixed: 144.5, dir: -1 as const },
    ];

    for (let i = 0; i < 22; i++) {
      const isPolice = i % 4 === 3;
      const lane = lanes[i % lanes.length];
      const color = isPolice ? 0xf8fafc : TRAFFIC_COLORS[i % TRAFFIC_COLORS.length];

      const group = new THREE.Group();
      const chassis = new THREE.Group();
      group.add(chassis);

      const bodyMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
          color,
          roughness: 0.26,
          metalness: 0.52,
        })
      );
      const body = new THREE.Mesh(sculptedBodyGeo, bodyMat);
      chassis.add(body);

      const cabin = new THREE.Mesh(cabinGeo, glassMat);
      cabin.position.set(0, 1.0, -0.1);
      chassis.add(cabin);

      const hl = new THREE.Mesh(headGeo, headLightMat);
      hl.position.set(0, 0.56, 2.12);
      const tl = new THREE.Mesh(headGeo, tailLightMat);
      tl.position.set(0, 0.56, -2.08);
      chassis.add(hl, tl);

      const hazardMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0 })
      );
      for (const sx of [-0.78, 0.78]) {
        const hz = new THREE.Mesh(hazardGeo, hazardMat);
        hz.position.set(sx, 0.58, -2.1);
        chassis.add(hz);
      }

      for (const [wx, wz] of [
        [-0.92, 1.25],
        [0.92, 1.25],
        [-0.92, -1.25],
        [0.92, -1.25],
      ]) {
        const w = new THREE.Mesh(wheelGeo, tireMat);
        w.position.set(wx, 0.36, wz);
        chassis.add(w);
      }

      let sirenRed: THREE.Mesh | undefined;
      let sirenBlue: THREE.Mesh | undefined;
      if (isPolice) {
        // Thai Police Maroon Side Accent Stripe + Heavy Front Pushbar + Aerodynamic Lightbar
        const stripe = new THREE.Mesh(stripeGeo, policeStripeMat);
        stripe.position.set(0, 0.62, 0);
        const pushbar = new THREE.Mesh(pushbarGeo, pushbarMat);
        pushbar.position.set(0, 0.48, 2.22);
        chassis.add(stripe, pushbar);

        const rMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.4 }));
        const bMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 0.4 }));
        sirenRed = new THREE.Mesh(sirenGeo, rMat);
        sirenRed.position.set(-0.27, 1.3, -0.1);
        sirenBlue = new THREE.Mesh(sirenGeo, bMat);
        sirenBlue.position.set(0.27, 1.3, -0.1);
        chassis.add(sirenRed, sirenBlue);
      }

      // Crash Smoke & Spark FX (hidden until vehicle crashes!)
      const smokePuffs: THREE.Mesh[] = [];
      for (let s = 0; s < 2; s++) {
        const puff = new THREE.Mesh(smokeGeo, smokeMat);
        puff.position.set((s - 0.5) * 0.35, 1.05, 1.35);
        puff.visible = false;
        chassis.add(puff);
        smokePuffs.push(puff);
      }
      const sparkMesh = new THREE.Mesh(sparkGeo, sparkMat);
      sparkMesh.position.set(0, 0.85, 1.75);
      sparkMesh.visible = false;
      chassis.add(sparkMesh);

      const span = -200 + ((i * 43) % 360);
      const x = lane.axis === 'x' ? span : lane.fixed;
      const z = lane.axis === 'z' ? span : lane.fixed;
      const heading =
        lane.axis === 'z'
          ? lane.dir > 0
            ? 0
            : Math.PI
          : lane.dir > 0
          ? Math.PI / 2
          : -Math.PI / 2;

      group.position.set(x, groundHeightAt(x, z, 0), z);
      group.rotation.y = heading;
      scene.add(group);

      this.traffic.push({
        group,
        chassis,
        isPolice,
        sirenRed,
        sirenBlue,
        hazardMat,
        smokePuffs,
        sparkMesh,
        x,
        z,
        heading,
        baseSpeed: isPolice ? 18 : 11 + (i % 5) * 1.8,
        currentSpeed: 12,
        axis: lane.axis,
        dir: lane.dir,
        ramCooldown: 0,
        crashedTimer: 0,
        sparkTimer: 0,
        crashTiltZ: 0,
      });
    }
  }

  private triggerPedPanicNear(cx: number, cz: number, radius = 16) {
    for (const p of this.peds) {
      const dx = p.x - cx;
      const dz = p.z - cz;
      const d = Math.hypot(dx, dz);
      if (d < radius && d > 0.01) {
        p.panicTimer = 5.5;
        p.heading = Math.atan2(dx, dz);
      }
    }
  }

  public checkPunchHit(playerX: number, playerZ: number, playerHeading: number): boolean {
    const fwdX = Math.sin(playerHeading);
    const fwdZ = Math.cos(playerHeading);
    let landed = false;
    for (const p of this.peds) {
      const dx = p.x - playerX;
      const dz = p.z - playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist <= 2.4 && dist > 0.01) {
        const dot = (dx * fwdX + dz * fwdZ) / dist;
        if (dot > 0.25) {
          p.staggerTimer = 1.4;
          p.knockVx = fwdX * 6.5;
          p.knockVz = fwdZ * 6.5;
          landed = true;
        }
      }
    }
    for (const off of this.officers) {
      const dx = off.x - playerX;
      const dz = off.z - playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist <= 2.4 && dist > 0.01) {
        const dot = (dx * fwdX + dz * fwdZ) / dist;
        if (dot > 0.25) {
          off.staggerTimer = 1.4;
          off.knockVx = fwdX * 6.5;
          off.knockVz = fwdZ * 6.5;
          landed = true;
        }
      }
    }
    if (landed) {
      this.triggerPedPanicNear(playerX, playerZ, 18);
    }
    return landed;
  }

  public update(
    dt: number,
    playerX: number,
    playerZ: number,
    playerSpeed: number,
    inVehicle: boolean,
    wantedLevel: number,
    buildingColliders: readonly CityBoxCollider[] = []
  ): CityStepEvents {
    let hitTraffic = false;
    let hitPolice = false;
    let impactDamage = 0;
    let policeRamDamage = 0;
    let nearestPoliceDist = 999;

    if (this.collisionCooldown > 0) this.collisionCooldown -= dt;
    if (this.ambientCrashCooldown > 0) this.ambientCrashCooldown -= dt;

    const nowMs = performance.now();
    const nowSec = nowMs * 0.001;

    // 1. Update Smart Contoured Pedestrians (react to crashes & fights!)
    for (const p of this.peds) {
      if (p.staggerTimer > 0) {
        p.staggerTimer = Math.max(0, p.staggerTimer - dt);
        p.x += p.knockVx * dt;
        p.z += p.knockVz * dt;
        p.knockVx *= Math.exp(-5 * dt);
        p.knockVz *= Math.exp(-5 * dt);
        p.group.rotation.x = -0.38 * (p.staggerTimer / 1.4);
      } else {
        p.group.rotation.x = 0;
        const distPlayer = Math.hypot(p.x - playerX, p.z - playerZ);
        let stepSpeed = p.speed;

        if (p.panicTimer > 0) {
          p.panicTimer = Math.max(0, p.panicTimer - dt);
          stepSpeed = 5.4;
        } else if (inVehicle && distPlayer < 6.5 && Math.abs(playerSpeed) > 4) {
          stepSpeed = 3.6;
        }

        p.x += Math.sin(p.heading) * stepSpeed * dt;
        p.z += Math.cos(p.heading) * stepSpeed * dt;

        if (p.z > 200 || p.z < -200) {
          p.heading += Math.PI;
          p.z = THREE.MathUtils.clamp(p.z, -198, 198);
        }
        p.x = THREE.MathUtils.clamp(p.x, -195, 155);

        if (p.panicTimer <= 0) {
          p.turnCooldown -= dt;
          if (p.turnCooldown <= 0) {
            p.turnCooldown = 8 + (p.phase % 5);
            p.heading += Math.PI;
          }
        }

        p.phase += dt * stepSpeed * 3.4;
        const swing = Math.sin(p.phase) * (p.panicTimer > 0 ? 0.85 : 0.55);
        p.leftLeg.rotation.x = swing;
        p.rightLeg.rotation.x = -swing;
        p.leftArm.rotation.x = p.panicTimer > 0 ? -2.2 + swing * 0.4 : -swing * 0.7;
        p.rightArm.rotation.x = p.panicTimer > 0 ? -2.2 - swing * 0.4 : swing * 0.7;
      }

      p.group.position.set(p.x, groundHeightAt(p.x, p.z, 0), p.z);
      p.group.rotation.y = p.heading;
    }

    // 2. Update On-Foot Uniformed Thai Police Officers (sprint-chase player when wanted & on foot!)
    for (const off of this.officers) {
      if (off.tackleCooldown > 0) off.tackleCooldown -= dt;
      if (off.staggerTimer > 0) {
        off.staggerTimer = Math.max(0, off.staggerTimer - dt);
        off.x += off.knockVx * dt;
        off.z += off.knockVz * dt;
        off.knockVx *= Math.exp(-5 * dt);
        off.knockVz *= Math.exp(-5 * dt);
        off.group.rotation.x = -0.35 * (off.staggerTimer / 1.4);
      } else {
        off.group.rotation.x = 0;
        const dxP = playerX - off.x;
        const dzP = playerZ - off.z;
        const distP = Math.hypot(dxP, dzP);
        if (distP < nearestPoliceDist) nearestPoliceDist = distP;

        if (wantedLevel >= 1 && !inVehicle) {
          // Actively sprint toward player on foot!
          if (distP > 95) {
            // Reposition nearby around the block so pursuit stays tense!
            off.x = playerX + (dxP > 0 ? -26 : 26);
            off.z = playerZ + (dzP > 0 ? -24 : 24);
          } else {
            off.heading = Math.atan2(dxP, dzP);
            const sprintSpd = 6.2 + wantedLevel * 0.65;
            off.x += Math.sin(off.heading) * sprintSpd * dt;
            off.z += Math.cos(off.heading) * sprintSpd * dt;
            off.phase += dt * sprintSpd * 2.5;
            const sw = Math.sin(off.phase) * 0.85;
            off.leftLeg.rotation.x = sw;
            off.rightLeg.rotation.x = -sw;
            off.leftArm.rotation.x = -sw * 0.9;
            off.rightArm.rotation.x = sw * 0.9 - 0.35;

            if (distP < 1.9 && off.tackleCooldown <= 0) {
              off.tackleCooldown = 2.6;
              policeRamDamage += 10 + wantedLevel * 2;
            }
          }
        } else {
          // Calm sidewalk patrol near home beat
          const patrolZ = off.homeZ + Math.sin(nowSec * 0.35 + off.homeX) * 14;
          const dzH = patrolZ - off.z;
          const dxH = off.homeX - off.x;
          const dH = Math.hypot(dxH, dzH);
          if (dH > 0.3) {
            off.heading = Math.atan2(dxH, dzH);
            off.x += (dxH / dH) * 1.6 * dt;
            off.z += (dzH / dH) * 1.6 * dt;
            off.phase += dt * 5.2;
            const sw = Math.sin(off.phase) * 0.45;
            off.leftLeg.rotation.x = sw;
            off.rightLeg.rotation.x = -sw;
            off.leftArm.rotation.x = -sw * 0.5;
            off.rightArm.rotation.x = sw * 0.5;
          }
        }
      }
      if (buildingColliders.length > 0) {
        const offCol = resolveCircleBuildingCollisions(off.x, off.z, 0.55, buildingColliders);
        off.x = offCol.x;
        off.z = offCol.z;
      }
      off.group.position.set(off.x, groundHeightAt(off.x, off.z, 0), off.z);
      off.group.rotation.y = off.heading;
    }

    // 3. Update Traffic, Real Traffic Crashes & Police Cruiser Pursuit
    const hazardBlink = Math.floor(nowMs / 340) % 2 === 0;
    for (const car of this.traffic) {
      if (car.ramCooldown > 0) car.ramCooldown -= dt;
      const distPlayer = Math.hypot(car.x - playerX, car.z - playerZ);
      if (car.isPolice && distPlayer < nearestPoliceDist) {
        nearestPoliceDist = distPlayer;
      }

      // Crashed / Disabled Traffic Vehicle State (tilted chassis, blinking hazards, rising smoke!)
      if (car.crashedTimer > 0) {
        car.crashedTimer = Math.max(0, car.crashedTimer - dt);
        car.currentSpeed = THREE.MathUtils.lerp(car.currentSpeed, 0, dt * 6);
        car.chassis.rotation.z = THREE.MathUtils.lerp(car.chassis.rotation.z, car.crashTiltZ, dt * 8);
        car.chassis.rotation.x = THREE.MathUtils.lerp(car.chassis.rotation.x, 0.09, dt * 8);
        car.hazardMat.emissiveIntensity = hazardBlink ? 4.2 : 0.0;
        car.smokePuffs.forEach((sm, idx) => {
          sm.visible = true;
          const lift = ((nowMs * 0.002 + idx * 0.5) % 1) * 1.3;
          sm.position.y = 0.95 + lift;
          const sc = 0.65 + lift * 1.0;
          sm.scale.set(sc, sc, sc);
        });
        if (car.sparkTimer > 0) {
          car.sparkTimer = Math.max(0, car.sparkTimer - dt);
          car.sparkMesh.visible = true;
          car.sparkMesh.rotation.y += dt * 14;
        } else {
          car.sparkMesh.visible = false;
        }
        if (car.crashedTimer <= 0) {
          car.chassis.rotation.set(0, 0, 0);
          car.hazardMat.emissiveIntensity = 0;
          car.smokePuffs.forEach((sm) => {
            sm.visible = false;
          });
          car.sparkMesh.visible = false;
        }
        car.group.position.set(car.x, groundHeightAt(car.x, car.z, 0), car.z);
        car.group.rotation.y = car.heading;
        continue;
      }

      if (car.isPolice && wantedLevel >= 1) {
        const strobe = Math.sin(nowSec * 18) > 0;
        if (car.sirenRed && car.sirenBlue) {
          (car.sirenRed.material as THREE.MeshStandardMaterial).emissiveIntensity = strobe ? 4.8 : 0.2;
          (car.sirenBlue.material as THREE.MeshStandardMaterial).emissiveIntensity = strobe ? 0.2 : 4.8;
        }
        const desired = Math.atan2(playerX - car.x, playerZ - car.z);
        car.heading = desired;
        const holdOff = !inVehicle && distPlayer <= 6.2;
        const targetSpd = holdOff ? 0 : distPlayer > 2.6 ? 24 + wantedLevel * 3.8 : 14;
        car.currentSpeed = THREE.MathUtils.lerp(car.currentSpeed, targetSpd, dt * 4.8);
        car.x += Math.sin(car.heading) * car.currentSpeed * dt;
        car.z += Math.cos(car.heading) * car.currentSpeed * dt;

        if (buildingColliders.length > 0) {
          const copCol = resolveCircleBuildingCollisions(car.x, car.z, 1.65, buildingColliders);
          car.x = copCol.x;
          car.z = copCol.z;
        }

        if (inVehicle && distPlayer < 3.65 && car.ramCooldown <= 0) {
          car.ramCooldown = 2.4;
          hitPolice = true;
          policeRamDamage += 8 + wantedLevel * 3;
          car.x -= Math.sin(car.heading) * 4.5;
          car.z -= Math.cos(car.heading) * 4.5;
          car.currentSpeed = 0;
        }
      } else {
        if (car.isPolice && car.sirenRed && car.sirenBlue) {
          (car.sirenRed.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.3;
          (car.sirenBlue.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.3;
        }
        let blockedAhead = distPlayer < 8.5;
        if (!blockedAhead) {
          const fwdX = Math.sin(car.heading);
          const fwdZ = Math.cos(car.heading);
          for (const other of this.traffic) {
            if (other === car) continue;
            const dx = other.x - car.x;
            const dz = other.z - car.z;
            const distSq = dx * dx + dz * dz;
            // Occasional realistic AI intersection accident when two non-police cars cross closely!
            if (
              !car.isPolice &&
              !other.isPolice &&
              car.axis !== other.axis &&
              other.crashedTimer <= 0 &&
              distSq < 11.5 &&
              this.ambientCrashCooldown <= 0
            ) {
              this.ambientCrashCooldown = 26;
              car.crashedTimer = 24;
              car.sparkTimer = 0.7;
              car.crashTiltZ = 0.14;
              car.heading += 0.42;
              other.crashedTimer = 24;
              other.sparkTimer = 0.7;
              other.crashTiltZ = -0.14;
              other.heading -= 0.36;
              this.triggerPedPanicNear(car.x, car.z, 18);
              blockedAhead = true;
              break;
            }
            if (distSq < 120) {
              const forwardDot = dx * fwdX + dz * fwdZ;
              const sideDot = Math.abs(dx * fwdZ - dz * fwdX);
              if (forwardDot > 0 && forwardDot < 11.2 && sideDot < 2.8) {
                blockedAhead = true;
                break;
              }
            }
          }
        }
        car.currentSpeed = THREE.MathUtils.lerp(car.currentSpeed, blockedAhead ? 0 : car.baseSpeed, dt * 6);
        if (car.axis === 'z') {
          car.z += car.dir * car.currentSpeed * dt;
          if (car.z > 220) car.z = -220;
          if (car.z < -220) car.z = 220;
          car.heading = car.dir > 0 ? 0 : Math.PI;
        } else {
          car.x += car.dir * car.currentSpeed * dt;
          if (car.x > 105) car.x = -220;
          if (car.x < -220) car.x = 105;
          car.heading = car.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        }

        // Deflect regular lane traffic around Victory Monument Roundabout
        const rdx = car.x - VICTORY_ROUNDABOUT.x;
        const rdz = car.z - VICTORY_ROUNDABOUT.z;
        const rDist = Math.hypot(rdx, rdz);
        if (rDist > 0.01 && rDist < 12.2) {
          const pushScale = 12.2 / rDist;
          car.x = VICTORY_ROUNDABOUT.x + rdx * pushScale;
          car.z = VICTORY_ROUNDABOUT.z + rdz * pushScale;
        }
      }

      car.group.position.set(car.x, groundHeightAt(car.x, car.z, 0), car.z);
      car.group.rotation.y = car.heading;

      // Real Player-vs-Traffic High-Speed Crash!
      const absPlayerSpd = Math.abs(playerSpeed);
      if (inVehicle && distPlayer < 3.55 && absPlayerSpd > 8.5 && this.collisionCooldown <= 0) {
        this.collisionCooldown = 1.6;
        const dmg = Math.min(42, Math.max(8, Math.round(absPlayerSpd * 0.95)));
        impactDamage = Math.max(impactDamage, dmg);
        if (car.isPolice) hitPolice = true;
        else hitTraffic = true;

        // Physically spin & disable the struck traffic car with smoke, sparks & blinking hazards!
        car.crashedTimer = 26;
        car.sparkTimer = 0.85;
        car.crashTiltZ = (Math.random() > 0.5 ? 1 : -1) * 0.16;
        car.heading += (Math.random() > 0.5 ? 1 : -1) * 0.65;
        car.x += (car.x - playerX) * 0.75;
        car.z += (car.z - playerZ) * 0.75;
        this.triggerPedPanicNear(car.x, car.z, 20);
      }
    }

    return { hitTraffic, hitPolice, impactDamage, policeRamDamage, nearestPoliceDist };
  }
}
