import * as THREE from 'three';
import { PlayerOutfit } from '../types/game';
import { groundHeightAt } from './cityCollisions';
import { getCharacterFaceTexture, getStreetwearShirtTexture } from './streetwearTextures';
import { OPEN_WORLD_BOUNDS } from './vehiclePhysics';

export type PlayerActionAnim =
  | 'none'
  | 'sit_eat'
  | 'sit_pc'
  | 'sleep'
  | 'cook'
  | 'hotwire'
  | 'bath'
  | 'gym'
  | 'enter_car'
  | 'exit_car';

export interface OnFootInput {
  moveX: number; // -1..1 (right positive)
  moveY: number; // -1..1 (up/forward negative)
  sprint: boolean;
  jump: boolean;
  cameraYaw: number;
}

export interface ResourceTracker {
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

export class PlayerOnFootController {
  public readonly group: THREE.Group;
  public readonly position = new THREE.Vector3(2.4, 0, 12);
  public heading = Math.PI;
  public velocityY = 0;
  public isGrounded = true;
  public moveSpeed = 0;

  private bodyRoot: THREE.Group;
  private glbCharGroup: THREE.Group;
  private mixer: THREE.AnimationMixer | null = null;
  private idleAction: THREE.AnimationAction | null = null;
  private walkAction: THREE.AnimationAction | null = null;
  private runAction: THREE.AnimationAction | null = null;
  private currentAnimState: 'idle' | 'walk' | 'run' = 'idle';
  private glbOutfitMat: THREE.MeshStandardMaterial | null = null;
  private headGroup: THREE.Group;
  private shirtMat: THREE.MeshStandardMaterial;
  private sleeveMat: THREE.MeshStandardMaterial;
  private pantsMat: THREE.MeshStandardMaterial;
  private shoeMat: THREE.MeshStandardMaterial;
  private hoodMesh: THREE.Mesh;
  private hoodieDetailsGroup: THREE.Group;
  private suitLapelsGroup: THREE.Group;
  private teeCollarMesh: THREE.Mesh;
  private longSleeveForearms: THREE.Mesh[] = [];
  private sunglassesMesh: THREE.Mesh;
  private capMesh: THREE.Mesh;
  private chainMesh: THREE.Mesh;
  private riderHelmetGroup: THREE.Group;
  private riderBackpackGroup: THREE.Group;
  private chefHatMesh: THREE.Mesh;
  private chefApronMesh: THREE.Mesh;
  private ceoTieMesh: THREE.Mesh;

  private leftArmPivot: THREE.Group;
  private rightArmPivot: THREE.Group;
  private leftForearmPivot: THREE.Group;
  private rightForearmPivot: THREE.Group;
  private leftLegPivot: THREE.Group;
  private rightLegPivot: THREE.Group;
  private leftShinPivot: THREE.Group;
  private rightShinPivot: THREE.Group;

  private walkPhase = 0;
  private jumpLatch = false;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private punchTimer = 0;
  private punchCombo = 0;
  private activeActionAnim: PlayerActionAnim = 'none';
  private actionAnimTimer = 0;

  constructor(tracker: ResourceTracker, initialOutfit: PlayerOutfit) {
    this.group = new THREE.Group();
    this.bodyRoot = new THREE.Group();
    this.glbCharGroup = new THREE.Group();
    this.group.add(this.bodyRoot, this.glbCharGroup);

    const skinMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xe8be9e, roughness: 0.55 }));
    const faceMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ map: getCharacterFaceTexture('#e8be9e'), roughness: 0.48 })
    );
    const hairMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.65 }));
    const darkMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.25, metalness: 0.5 }));
    const goldMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2, metalness: 0.88 }));
    const whiteSoleMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
    const shadowMat = tracker.trackMat(
      new THREE.MeshBasicMaterial({ color: 0x020617, transparent: true, opacity: 0.42, depthWrite: false })
    );

    this.shirtMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: getStreetwearShirtTexture(initialOutfit.printKey ?? 'default', initialOutfit.shirtHex),
        roughness: 0.62,
      })
    );
    this.sleeveMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: initialOutfit.shirtHex, roughness: 0.65 }));
    this.pantsMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: initialOutfit.pantsHex, roughness: 0.72 }));
    this.shoeMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: initialOutfit.shoeHex, roughness: 0.42 }));

    // Soft Ground Contact Shadow
    const shadowDisk = new THREE.Mesh(tracker.trackGeo(new THREE.CircleGeometry(0.42, 16)), shadowMat);
    shadowDisk.rotation.x = -Math.PI / 2;
    shadowDisk.position.y = 0.03;
    this.group.add(shadowDisk);

    // Contoured Multi-Part Streetwear Torso (Tapered athletic chest + crisp graphic + rounded shoulder caps)
    const torso = new THREE.Mesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.245, 0.21, 0.58, 16)),
      [this.shirtMat, this.sleeveMat, this.sleeveMat]
    );
    torso.scale.set(1.06, 1, 0.66);
    torso.rotation.y = Math.PI;
    torso.position.y = 1.19;
    this.bodyRoot.add(torso);

    // Smooth Trapezius / Upper-Chest Yoke connecting neck smoothly into shoulder deltoids
    const chestYoke = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.112, 0.252, 0.11, 14)), this.sleeveMat);
    chestYoke.scale.set(1.06, 1, 0.67);
    chestYoke.position.set(0, 1.468, 0);
    this.bodyRoot.add(chestYoke);

    // Rounded Overlapping Shoulder Deltoid Caps so arm joints merge organically with torso
    for (const sx of [-0.255, 0.255]) {
      const shoulderCap = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.106, 12, 10)), this.sleeveMat);
      shoulderCap.scale.set(1.06, 0.96, 0.92);
      shoulderCap.position.set(sx, 1.415, 0);
      this.bodyRoot.add(shoulderCap);
    }

    // Crisp Waist Belt & Metallic Buckle Detail
    const beltBand = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.228, 0.23, 0.052, 14)), darkMat);
    beltBand.scale.set(1.07, 1, 0.71);
    beltBand.position.set(0, 0.89, 0);
    const beltBuckle = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.072, 0.048, 0.028)), goldMat);
    beltBuckle.position.set(0, 0.89, 0.165);
    this.bodyRoot.add(beltBand, beltBuckle);

    // Layered Sculpted Hoodie Collar / Back Hood Drape + Kangaroo Pocket + Drawstrings
    this.hoodMesh = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.22, 0.26, 0.17, 14)), this.sleeveMat);
    this.hoodMesh.position.set(0, 1.5, -0.07);
    this.bodyRoot.add(this.hoodMesh);

    const cordMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 }));
    this.hoodieDetailsGroup = new THREE.Group();
    const hoodFold = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.18, 12, 10)), this.sleeveMat);
    hoodFold.scale.set(1.18, 0.72, 0.92);
    hoodFold.position.set(0, 1.49, -0.17);
    const kangarooPocket = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.32, 0.16, 0.055)), this.sleeveMat);
    kangarooPocket.position.set(0, 1.03, 0.165);
    const cordGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.22, 6));
    const cordL = new THREE.Mesh(cordGeo, cordMat);
    cordL.position.set(-0.065, 1.36, 0.175);
    const cordR = new THREE.Mesh(cordGeo, cordMat);
    cordR.position.set(0.065, 1.36, 0.175);
    const waistRib = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.225, 0.215, 0.075, 14)), this.sleeveMat);
    waistRib.scale.set(1.07, 1, 0.68);
    waistRib.position.set(0, 0.91, 0);
    this.hoodieDetailsGroup.add(hoodFold, kangarooPocket, cordL, cordR, waistRib);
    this.bodyRoot.add(this.hoodieDetailsGroup);

    // Sculpted Crew-Neck T-Shirt Collar Ring
    this.teeCollarMesh = new THREE.Mesh(tracker.trackGeo(new THREE.TorusGeometry(0.108, 0.02, 8, 16)), this.sleeveMat);
    this.teeCollarMesh.rotation.x = Math.PI / 2;
    this.teeCollarMesh.position.set(0, 1.48, 0.01);
    this.bodyRoot.add(this.teeCollarMesh);

    // Tailored Suit Blazer Lapels & Inner Crisp White Dress Shirt V
    this.suitLapelsGroup = new THREE.Group();
    const innerShirt = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.14, 0.28, 0.03)), cordMat);
    innerShirt.position.set(0, 1.33, 0.168);
    const lapelGeo = tracker.trackGeo(new THREE.BoxGeometry(0.08, 0.34, 0.04));
    const lapelL = new THREE.Mesh(lapelGeo, this.sleeveMat);
    lapelL.position.set(-0.09, 1.32, 0.175);
    lapelL.rotation.z = -0.18;
    const lapelR = new THREE.Mesh(lapelGeo, this.sleeveMat);
    lapelR.position.set(0.09, 1.32, 0.175);
    lapelR.rotation.z = 0.18;
    this.suitLapelsGroup.add(innerShirt, lapelL, lapelR);
    this.suitLapelsGroup.visible = false;
    this.bodyRoot.add(this.suitLapelsGroup);

    const pelvis = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.23, 0.21, 0.18, 12)), this.pantsMat);
    pelvis.scale.set(1.08, 1, 0.72);
    pelvis.position.y = 0.83;
    this.bodyRoot.add(pelvis);

    const neck = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.075, 0.09, 0.14, 12)), skinMat);
    neck.position.y = 1.54;
    this.bodyRoot.add(neck);

    // Sculpted Contoured Humanoid Head (Rounded sphere cranium + crisp face plate + layered hairstyle)
    this.headGroup = new THREE.Group();
    this.headGroup.position.y = 1.75;
    this.bodyRoot.add(this.headGroup);

    const cranium = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.185, 16, 14)), skinMat);
    cranium.scale.set(0.94, 1.06, 0.96);
    this.headGroup.add(cranium);

    const facePlate = new THREE.Mesh(tracker.trackGeo(new THREE.PlaneGeometry(0.24, 0.24)), faceMat);
    facePlate.position.set(0, -0.01, 0.175);
    this.headGroup.add(facePlate);

    // Sculpted Textured Streetwear Hair Crown, Tapered Nape, Sideburns & Ears
    const hairTop = new THREE.Mesh(
      tracker.trackGeo(new THREE.SphereGeometry(0.195, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56)),
      hairMat
    );
    hairTop.scale.set(0.98, 1.04, 1.02);
    hairTop.position.set(0, 0.02, -0.01);
    const hairBack = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.18, 12, 10)), hairMat);
    hairBack.scale.set(0.95, 0.85, 0.65);
    hairBack.position.set(0, -0.01, -0.09);
    const hairNape = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.165, 0.125, 0.15, 12)), hairMat);
    hairNape.scale.set(0.94, 1, 0.56);
    hairNape.position.set(0, -0.095, -0.105);
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.038, 8, 8)), skinMat);
      ear.scale.set(0.45, 1.15, 0.72);
      ear.position.set(side * 0.174, -0.015, 0.008);
      const sideburn = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.028, 0.075, 0.04)), hairMat);
      sideburn.position.set(side * 0.162, 0.01, 0.048);
      this.headGroup.add(ear, sideburn);
    }
    this.headGroup.add(hairTop, hairBack, hairNape);

    // Gentle Monster / Chrome Hearts Shades
    this.sunglassesMesh = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.32, 0.08, 0.06)), darkMat);
    this.sunglassesMesh.position.set(0, 0.02, 0.175);
    this.headGroup.add(this.sunglassesMesh);

    // Curved Streetwear Cap
    this.capMesh = new THREE.Mesh(
      tracker.trackGeo(new THREE.SphereGeometry(0.205, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)),
      darkMat
    );
    this.capMesh.position.set(0, 0.04, 0);
    const visor = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.32, 0.03, 0.18)), darkMat);
    visor.position.set(0, 0.03, 0.2);
    this.capMesh.add(visor);
    this.headGroup.add(this.capMesh);

    // Cuban Link Chain
    this.chainMesh = new THREE.Mesh(tracker.trackGeo(new THREE.TorusGeometry(0.155, 0.02, 8, 18)), goldMat);
    this.chainMesh.rotation.x = Math.PI / 2 + 0.38;
    this.chainMesh.position.set(0, 1.44, 0.11);
    this.bodyRoot.add(this.chainMesh);

    // Sculpted Uniform Attachments: Delivery Rider Helmet + Insulated Thermal Box, Chef Toque + Apron, CEO Tie
    const riderGreenMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.35, metalness: 0.25 }));
    const riderVisorMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.85 }));
    const chefWhiteMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 }));
    const tieRedMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }));

    this.riderHelmetGroup = new THREE.Group();
    const helmetShell = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.225, 14, 12)), riderGreenMat);
    const helmetVisor = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.32, 0.13, 0.14)), riderVisorMat);
    helmetVisor.position.set(0, 0.01, 0.17);
    this.riderHelmetGroup.add(helmetShell, helmetVisor);
    this.riderHelmetGroup.visible = false;
    this.headGroup.add(this.riderHelmetGroup);

    this.riderBackpackGroup = new THREE.Group();
    const thermalBox = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.42, 0.44, 0.32)), riderGreenMat);
    thermalBox.position.set(0, 1.24, -0.31);
    const reflectStrip = new THREE.Mesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.38, 0.07, 0.02)),
      tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.9 }))
    );
    reflectStrip.position.set(0, 1.22, -0.475);
    this.riderBackpackGroup.add(thermalBox, reflectStrip);
    this.riderBackpackGroup.visible = false;
    this.bodyRoot.add(this.riderBackpackGroup);

    this.chefHatMesh = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.19, 0.16, 0.26, 12)), chefWhiteMat);
    this.chefHatMesh.position.set(0, 0.24, 0);
    this.chefHatMesh.visible = false;
    this.headGroup.add(this.chefHatMesh);

    this.chefApronMesh = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.42, 0.62, 0.04)), chefWhiteMat);
    this.chefApronMesh.position.set(0, 1.04, 0.185);
    this.chefApronMesh.visible = false;
    this.bodyRoot.add(this.chefApronMesh);

    this.ceoTieMesh = new THREE.Mesh(tracker.trackGeo(new THREE.ConeGeometry(0.045, 0.34, 4)), tieRedMat);
    this.ceoTieMesh.rotation.x = Math.PI;
    this.ceoTieMesh.position.set(0, 1.28, 0.182);
    this.ceoTieMesh.visible = false;
    this.bodyRoot.add(this.ceoTieMesh);

    // Articulated Contoured Cylindrical Arms (Tapered Sleeve + Elbow + Forearm + Rounded Hand)
    const buildArm = (side: -1 | 1): [THREE.Group, THREE.Group] => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.292, 1.425, 0);
      const upper = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.096, 0.078, 0.31, 12)), this.sleeveMat);
      upper.position.y = -0.14;
      shoulder.add(upper);

      const elbow = new THREE.Group();
      elbow.position.y = -0.29;
      const elbowJoint = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.068, 8, 8)), skinMat);
      const lower = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.068, 0.056, 0.26, 10)), skinMat);
      lower.position.y = -0.13;
      // Optional long-sleeve forearm cuff toggled on for Hoodies, Jackets, and Suits!
      const longSleeve = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.08, 0.066, 0.24, 10)), this.sleeveMat);
      longSleeve.position.y = -0.11;
      this.longSleeveForearms.push(longSleeve);
      const hand = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.064, 10, 8)), skinMat);
      hand.position.y = -0.27;
      elbow.add(elbowJoint, lower, longSleeve, hand);
      shoulder.add(elbow);
      this.bodyRoot.add(shoulder);
      return [shoulder, elbow];
    };
    [this.leftArmPivot, this.leftForearmPivot] = buildArm(-1);
    [this.rightArmPivot, this.rightForearmPivot] = buildArm(1);

    // Articulated Contoured Legs + Chunky Sculpted Sneakers
    const buildLeg = (side: -1 | 1): [THREE.Group, THREE.Group] => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.135, 0.76, 0);
      const thigh = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.115, 0.098, 0.38, 12)), this.pantsMat);
      thigh.position.y = -0.18;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.y = -0.37;
      const kneeJoint = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.092, 8, 8)), this.pantsMat);
      const shin = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.095, 0.082, 0.32, 12)), this.pantsMat);
      shin.position.y = -0.15;
      const shoeUpper = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.18, 0.1, 0.28)), this.shoeMat);
      shoeUpper.position.set(0, -0.32, 0.04);
      const shoeTongue = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.14, 0.055, 0.1)), this.shoeMat);
      shoeTongue.position.set(0, -0.265, 0.075);
      const shoeHeelCounter = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.172, 0.07, 0.05)), whiteSoleMat);
      shoeHeelCounter.position.set(0, -0.32, -0.085);
      const shoeToe = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.088, 10, 8)), this.shoeMat);
      shoeToe.scale.set(1.0, 0.58, 1.15);
      shoeToe.position.set(0, -0.32, 0.16);
      const shoeSole = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.2, 0.05, 0.33)), whiteSoleMat);
      shoeSole.position.set(0, -0.37, 0.05);
      knee.add(kneeJoint, shin, shoeUpper, shoeTongue, shoeHeelCounter, shoeToe, shoeSole);
      hip.add(knee);
      this.bodyRoot.add(hip);
      return [hip, knee];
    };
    [this.leftLegPivot, this.leftShinPivot] = buildLeg(-1);
    [this.rightLegPivot, this.rightShinPivot] = buildLeg(1);

    this.applyOutfit(initialOutfit);
    this.bodyRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  }

  public setHeightScale(heightCm: number, fitness = 50) {
    const scale = THREE.MathUtils.clamp(heightCm / 174, 0.9, 1.12);
    const widthFit = THREE.MathUtils.clamp(0.94 + (fitness / 100) * 0.14, 0.92, 1.1);
    this.bodyRoot.scale.set(scale * widthFit, scale, scale * (0.96 + (fitness / 100) * 0.08));
    this.glbCharGroup.scale.set(scale * widthFit, scale, scale);
  }

  public triggerPunch(): boolean {
    if (this.punchTimer > 0.08) return false;
    this.punchTimer = 0.36;
    this.punchCombo = (this.punchCombo + 1) % 2;
    return true;
  }

  public triggerActionAnim(anim: PlayerActionAnim, durationSec = 2.6) {
    this.activeActionAnim = anim;
    this.actionAnimTimer = anim === 'none' ? 0 : Math.max(0.4, durationSec);
  }

  public applyOutfit(outfit: PlayerOutfit) {
    const printKey = outfit.printKey ?? inferPrintKey(outfit.outfitId, outfit.brandTh);
    this.shirtMat.map = getStreetwearShirtTexture(printKey, outfit.shirtHex);
    this.shirtMat.color.set('#ffffff');
    this.shirtMat.needsUpdate = true;

    this.sleeveMat.color.set(outfit.shirtHex);
    this.pantsMat.color.set(outfit.pantsHex);
    this.shoeMat.color.set(outfit.shoeHex);

    if (this.glbOutfitMat) {
      this.glbOutfitMat.color.set('#d8dee9').lerp(new THREE.Color(outfit.shirtHex), 0.42);
    }

    const idLower = `${outfit.outfitId} ${outfit.nameTh} ${outfit.brandTh}`.toLowerCase();
    const styleLower = String(outfit.styleTag ?? '').toLowerCase();
    const isRider = idLower.includes('rider') || idLower.includes('ไรเดอร์') || idLower.includes('delivery');
    const isChef = idLower.includes('chef') || idLower.includes('เชฟ');
    const isSuit = styleLower.includes('suit') || idLower.includes('ceo') || idLower.includes('สูท');
    const isHoodie = !isRider && !isChef && !isSuit && (styleLower.includes('hoodie') || idLower.includes('hoodie') || idLower.includes('ฮู้ด'));
    const isStreetwear = styleLower.includes('streetwear') || styleLower.includes('sport');
    const isLongSleeve = isHoodie || isSuit || isRider || isStreetwear;

    this.hoodMesh.visible = isHoodie || (!isRider && !isChef && !isSuit && styleLower.includes('streetwear'));
    this.hoodieDetailsGroup.visible = isHoodie;
    this.suitLapelsGroup.visible = isSuit && !isRider && !isChef;
    this.teeCollarMesh.visible = !isHoodie && !isSuit && !isRider && !isChef;
    for (const ls of this.longSleeveForearms) {
      ls.visible = isLongSleeve;
    }

    this.sunglassesMesh.visible = !isRider && outfit.accessory === 'sunglasses';
    this.capMesh.visible = !isRider && !isChef && (outfit.accessory === 'cap' || outfit.accessory === 'beanie');
    this.chainMesh.visible = !isRider && !isChef && outfit.accessory === 'chain';
    this.riderHelmetGroup.visible = isRider;
    this.riderBackpackGroup.visible = isRider;
    this.chefHatMesh.visible = isChef;
    this.chefApronMesh.visible = isChef;
    this.ceoTieMesh.visible = isSuit && !isRider && !isChef;
  }

  public update(dt: number, input: OnFootInput) {
    const fwdX = Math.sin(input.cameraYaw);
    const fwdZ = Math.cos(input.cameraYaw);
    const rightX = -Math.cos(input.cameraYaw);
    const rightZ = Math.sin(input.cameraYaw);

    const forwardInput = -input.moveY;
    const strafeInput = input.moveX;

    let worldDx = fwdX * forwardInput + rightX * strafeInput;
    let worldDz = fwdZ * forwardInput + rightZ * strafeInput;
    const mag = Math.hypot(worldDx, worldDz);

    const maxSpeed = input.sprint ? 12.2 : 6.8;
    const targetSpeed = mag > 0.08 ? Math.min(1, mag) * maxSpeed : 0;
    this.moveSpeed = THREE.MathUtils.lerp(this.moveSpeed, targetSpeed, Math.min(1, dt * 14));

    if (mag > 0.08) {
      worldDx /= mag;
      worldDz /= mag;
      const desiredHeading = Math.atan2(worldDx, worldDz);
      this.heading = lerpAngle(this.heading, desiredHeading, Math.min(1, dt * 13));

      this.position.x = THREE.MathUtils.clamp(
        this.position.x + worldDx * this.moveSpeed * dt,
        OPEN_WORLD_BOUNDS.minX,
        OPEN_WORLD_BOUNDS.maxX
      );
      this.position.z = THREE.MathUtils.clamp(
        this.position.z + worldDz * this.moveSpeed * dt,
        OPEN_WORLD_BOUNDS.minZ,
        OPEN_WORLD_BOUNDS.maxZ
      );
    }

    let groundY = groundHeightAt(this.position.x, this.position.z, this.position.y);
    if (this.position.y < -3 || isNaN(this.position.y) || isNaN(this.position.x)) {
      this.position.set(0, groundHeightAt(0, 12, 0), 12);
      this.velocityY = 0;
      groundY = groundHeightAt(0, 12, 0);
    }

    // Coyote time (120ms) + Jump buffer (120ms) for crisp, reliable jumping on slopes/curbs
    if (this.isGrounded) {
      this.coyoteTimer = 0.12;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (input.jump && !this.jumpLatch) {
      this.jumpBufferTimer = 0.12;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }
    this.jumpLatch = input.jump;

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.velocityY = 8.4;
      this.isGrounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
    }

    if (!this.isGrounded) {
      this.velocityY -= 24 * dt;
      this.position.y += this.velocityY * dt;
      if (this.position.y <= groundY) {
        this.position.y = groundY;
        this.velocityY = 0;
        this.isGrounded = true;
      }
    } else {
      this.position.y = groundY;
    }

    this.group.position.copy(this.position);
    this.group.rotation.y = this.heading;

    if (this.punchTimer > 0) {
      this.punchTimer = Math.max(0, this.punchTimer - dt);
    }

    // Update Skeletal AnimationMixer for rigged GLB character
    if (this.mixer) {
      const nextState: 'idle' | 'walk' | 'run' =
        this.moveSpeed > 8.2 ? 'run' : this.moveSpeed > 0.7 ? 'walk' : 'idle';
      if (nextState !== this.currentAnimState) {
        const prev =
          this.currentAnimState === 'run'
            ? this.runAction
            : this.currentAnimState === 'walk'
            ? this.walkAction
            : this.idleAction;
        const next =
          nextState === 'run'
            ? this.runAction
            : nextState === 'walk'
            ? this.walkAction
            : this.idleAction;
        if (next) {
          next.enabled = true;
          next.setEffectiveWeight(1);
          next.reset();
          next.play();
          if (prev && prev !== next) {
            prev.crossFadeTo(next, 0.22, false);
          }
        }
        this.currentAnimState = nextState;
      }
      this.mixer.update(dt);
    }

    // Procedural Articulated Gait Animation (for fallback rig)
    const normalizedSpeed = this.moveSpeed / 6.8;
    if (!this.isGrounded) {
      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, -0.45, dt * 12);
      this.leftShinPivot.rotation.x = THREE.MathUtils.lerp(this.leftShinPivot.rotation.x, 0.7, dt * 12);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, 0.25, dt * 12);
      this.rightShinPivot.rotation.x = THREE.MathUtils.lerp(this.rightShinPivot.rotation.x, 0.45, dt * 12);
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.7, dt * 12);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.7, dt * 12);
    } else if (normalizedSpeed > 0.08) {
      this.walkPhase += dt * (input.sprint ? 14.5 : 9.8);
      const swing = Math.sin(this.walkPhase) * (input.sprint ? 0.82 : 0.56);
      const kneeL = Math.max(0, -Math.cos(this.walkPhase)) * 0.72;
      const kneeR = Math.max(0, Math.cos(this.walkPhase)) * 0.72;

      this.leftLegPivot.rotation.x = swing;
      this.rightLegPivot.rotation.x = -swing;
      this.leftShinPivot.rotation.x = kneeL;
      this.rightShinPivot.rotation.x = kneeR;

      this.leftArmPivot.rotation.x = -swing * 0.82;
      this.rightArmPivot.rotation.x = swing * 0.82;
      this.leftForearmPivot.rotation.x = -0.35 - Math.max(0, swing) * 0.4;
      this.rightForearmPivot.rotation.x = -0.35 - Math.max(0, -swing) * 0.4;

      this.bodyRoot.rotation.x = THREE.MathUtils.lerp(this.bodyRoot.rotation.x, input.sprint ? 0.16 : 0.06, dt * 10);
      this.bodyRoot.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.05;
    } else {
      const idleBreath = Math.sin(performance.now() * 0.0025) * 0.03;
      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, 0, dt * 10);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, 0, dt * 10);
      this.leftShinPivot.rotation.x = THREE.MathUtils.lerp(this.leftShinPivot.rotation.x, 0, dt * 10);
      this.rightShinPivot.rotation.x = THREE.MathUtils.lerp(this.rightShinPivot.rotation.x, 0, dt * 10);
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, idleBreath, dt * 10);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -idleBreath, dt * 10);
      this.leftForearmPivot.rotation.x = THREE.MathUtils.lerp(this.leftForearmPivot.rotation.x, -0.1, dt * 10);
      this.rightForearmPivot.rotation.x = THREE.MathUtils.lerp(this.rightForearmPivot.rotation.x, -0.1, dt * 10);
      this.bodyRoot.rotation.x = THREE.MathUtils.lerp(this.bodyRoot.rotation.x, 0, dt * 10);
      this.bodyRoot.position.y = idleBreath * 0.35;
    }

    // Contextual Sims/GTA Life Animations (sit_eat, sit_pc, sleep, cook, hotwire, bath, gym, enter_car, exit_car)
    if (this.actionAnimTimer > 0) {
      this.actionAnimTimer = Math.max(0, this.actionAnimTimer - dt);
      const allowsMovement = this.activeActionAnim === 'exit_car';
      if (this.moveSpeed > 1.2 && !allowsMovement) {
        this.actionAnimTimer = 0;
        this.activeActionAnim = 'none';
      } else {
        const tSec = performance.now() * 0.005;
        if (this.activeActionAnim === 'sit_pc') {
          this.bodyRoot.position.y = -0.28;
          this.leftLegPivot.rotation.x = -1.35;
          this.rightLegPivot.rotation.x = -1.35;
          this.leftShinPivot.rotation.x = 1.35;
          this.rightShinPivot.rotation.x = 1.35;
          this.leftArmPivot.rotation.x = -0.85 + Math.sin(tSec * 4.5) * 0.12;
          this.rightArmPivot.rotation.x = -0.85 - Math.sin(tSec * 4.5) * 0.12;
          this.leftForearmPivot.rotation.x = -0.45;
          this.rightForearmPivot.rotation.x = -0.45;
        } else if (this.activeActionAnim === 'sit_eat') {
          this.bodyRoot.position.y = -0.28;
          this.leftLegPivot.rotation.x = -1.3;
          this.rightLegPivot.rotation.x = -1.3;
          this.leftShinPivot.rotation.x = 1.3;
          this.rightShinPivot.rotation.x = 1.3;
          this.rightArmPivot.rotation.x = -0.7 - Math.abs(Math.sin(tSec * 1.6)) * 0.65;
          this.rightForearmPivot.rotation.x = -0.9;
        } else if (this.activeActionAnim === 'cook') {
          this.rightArmPivot.rotation.x = -1.05 + Math.sin(tSec * 3.4) * 0.32;
          this.rightForearmPivot.rotation.x = -0.65;
          this.leftArmPivot.rotation.x = -0.75;
          this.bodyRoot.rotation.x = 0.08;
        } else if (this.activeActionAnim === 'hotwire') {
          this.bodyRoot.position.y = -0.35;
          this.bodyRoot.rotation.x = 0.35;
          this.leftArmPivot.rotation.x = -1.1 + Math.sin(tSec * 5) * 0.18;
          this.rightArmPivot.rotation.x = -1.1 - Math.sin(tSec * 5) * 0.18;
        } else if (this.activeActionAnim === 'bath') {
          const scrub = Math.sin(tSec * 3.8);
          this.bodyRoot.position.y = Math.abs(scrub) * 0.03;
          this.bodyRoot.rotation.x = 0.06;
          this.headGroup.rotation.x = 0.15 + scrub * 0.08;
          this.leftArmPivot.rotation.x = -1.35 + scrub * 0.32;
          this.rightArmPivot.rotation.x = -1.35 - scrub * 0.32;
          this.leftForearmPivot.rotation.x = -0.95;
          this.rightForearmPivot.rotation.x = -0.95;
        } else if (this.activeActionAnim === 'gym') {
          const rep = (Math.sin(tSec * 2.2) + 1) * 0.5;
          this.bodyRoot.position.y = -0.14 * (1 - rep);
          this.leftLegPivot.rotation.x = -0.28 * (1 - rep);
          this.rightLegPivot.rotation.x = -0.28 * (1 - rep);
          this.leftShinPivot.rotation.x = 0.42 * (1 - rep);
          this.rightShinPivot.rotation.x = 0.42 * (1 - rep);
          this.leftArmPivot.rotation.x = -1.15 - rep * 1.1;
          this.rightArmPivot.rotation.x = -1.15 - rep * 1.1;
          this.leftForearmPivot.rotation.x = -0.85 + rep * 0.55;
          this.rightForearmPivot.rotation.x = -0.85 + rep * 0.55;
        } else if (this.activeActionAnim === 'enter_car') {
          this.bodyRoot.position.y = -0.26;
          this.bodyRoot.rotation.x = 0.22;
          this.leftLegPivot.rotation.x = -0.95;
          this.rightLegPivot.rotation.x = -0.65;
          this.leftShinPivot.rotation.x = 0.95;
          this.rightShinPivot.rotation.x = 0.7;
          this.leftArmPivot.rotation.x = -1.1;
          this.rightArmPivot.rotation.x = -1.1;
        } else if (this.activeActionAnim === 'exit_car') {
          const blend = Math.min(1, this.actionAnimTimer / 0.55);
          this.bodyRoot.position.y = -0.22 * blend;
          this.bodyRoot.rotation.x = 0.14 * blend;
          this.leftLegPivot.rotation.x = -0.55 * blend;
          this.rightLegPivot.rotation.x = -0.35 * blend;
          this.leftArmPivot.rotation.x = -0.65 * blend;
          this.rightArmPivot.rotation.x = -0.55 * blend;
        } else if (this.activeActionAnim === 'sleep') {
          this.bodyRoot.rotation.x = -Math.PI * 0.48;
          this.bodyRoot.position.y = 0.25;
        }
        // Subtle pose sync for optional rigged GLB humanoid
        if (this.glbCharGroup.visible) {
          this.glbCharGroup.position.y = this.activeActionAnim === 'sleep' ? 0.25 : this.bodyRoot.position.y * 0.45;
          this.glbCharGroup.rotation.x = this.activeActionAnim === 'sleep' ? -Math.PI * 0.48 : this.bodyRoot.rotation.x * 0.45;
        }
        if (this.actionAnimTimer <= 0) {
          this.activeActionAnim = 'none';
          this.headGroup.rotation.x = 0;
          if (this.glbCharGroup.visible) {
            this.glbCharGroup.position.y = 0;
            this.glbCharGroup.rotation.x = 0;
          }
        }
      }
    } else if (this.glbCharGroup.visible) {
      this.glbCharGroup.position.y = THREE.MathUtils.lerp(this.glbCharGroup.position.y, 0, dt * 10);
      this.glbCharGroup.rotation.x = THREE.MathUtils.lerp(this.glbCharGroup.rotation.x, 0, dt * 10);
    }

    // Melee Punch Animation Overlay (Left/Right Jab Hook Combo!)
    if (this.punchTimer > 0) {
      const p = 1 - this.punchTimer / 0.36; // 0 -> 1
      const strikeArc = Math.sin(p * Math.PI);
      if (this.punchCombo === 0) {
        this.rightArmPivot.rotation.x = -1.55 * strikeArc;
        this.rightForearmPivot.rotation.x = -0.25 * (1 - strikeArc);
        this.leftArmPivot.rotation.x = -0.65 * strikeArc;
        this.bodyRoot.rotation.y = -0.45 * strikeArc;
      } else {
        this.leftArmPivot.rotation.x = -1.55 * strikeArc;
        this.leftForearmPivot.rotation.x = -0.25 * (1 - strikeArc);
        this.rightArmPivot.rotation.x = -0.65 * strikeArc;
        this.bodyRoot.rotation.y = 0.45 * strikeArc;
      }
    } else {
      this.bodyRoot.rotation.y = THREE.MathUtils.lerp(this.bodyRoot.rotation.y, 0, Math.min(1, dt * 14));
    }
  }
}

function inferPrintKey(outfitId: string, brandTh: string): string {
  const s = `${outfitId} ${brandTh}`.toLowerCase();
  if (s.includes('chrome')) return 'chrome_hearts';
  if (s.includes('stussy') || s.includes('stüssy')) return 'stussy';
  if (s.includes('travis') || s.includes('cactus')) return 'travis_scott';
  if (s.includes('balenciaga')) return 'balenciaga';
  if (s.includes('bape') || s.includes('bathing')) return 'bape';
  if (s.includes('supreme')) return 'supreme';
  if (s.includes('off-white') || s.includes('offwhite')) return 'off_white';
  if (s.includes('essential')) return 'essentials';
  if (s.includes('goyard')) return 'goyard';
  if (s.includes('lv') || s.includes('vuitton')) return 'lv';
  if (s.includes('gucci')) return 'gucci';
  if (s.includes('burberry')) return 'burberry';
  if (s.includes('versace')) return 'versace';
  return 'default';
}
