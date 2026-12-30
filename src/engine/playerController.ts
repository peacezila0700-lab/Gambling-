import * as THREE from 'three';
import { PlayerOutfit } from '../types/game';
import { ModelKey, assetLibrary, normalizeGltfRoot } from './assetLibrary';
import { harmonizeStylizedObject } from './stylizedMaterialPass';
import { groundHeightAt } from './cityCollisions';
import {
  getDenimPantsTexture,
  getSoftRadialShadowTexture,
  getStreetwearShirtTexture,
} from './streetwearTextures';
import { OPEN_WORLD_BOUNDS } from './vehiclePhysics';
import {
  CharacterAnimState,
  CharacterFacialExpression,
  CharacterSkeletalMixer,
  FacialAnimState,
  applyMorphTargetsSafe,
  createFacialAnimState,
  resolveCharacterAnimState,
  selectCharacterModelForOutfit,
  stepFacialAnim,
} from './characterAnimationController';
import { buildSculptedCharacterHead } from './characterHeadBuilder';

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
  getGroundHeight?: (x: number, z: number, currentY: number) => number;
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
  private sunglassesMesh: THREE.Group;
  private capMesh: THREE.Mesh;
  private chainMesh: THREE.Mesh;
  private riderHelmetGroup: THREE.Group;
  private riderBackpackGroup: THREE.Group;
  private chefHatMesh: THREE.Mesh;
  private chefApronMesh: THREE.Mesh;
  private ceoTieMesh: THREE.Mesh;
  private hairCrownMeshes: THREE.Mesh[] = [];
  private hairNapeMesh!: THREE.Mesh;
  private handheldPhoneMesh!: THREE.Mesh;
  private holdingPhone = false;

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
  private peakAirY = 0;
  public lastFallDamage = 0;
  private activeActionAnim: PlayerActionAnim = 'none';
  private actionAnimTimer = 0;
  private wasGrounded = true;
  private landTimer = 0;
  private currentAnimState: CharacterAnimState = 'idle';
  private facialExpression: CharacterFacialExpression = 'neutral';
  private readonly facialState: FacialAnimState = createFacialAnimState(0.8);
  private eyeBlinkGroups: THREE.Group[] = [];
  private gazePupilGroups: THREE.Group[] = [];
  private browMeshes: Array<{ mesh: THREE.Mesh; side: -1 | 1; baseY: number }> = [];
  private upperLipMesh!: THREE.Mesh;
  private lowerLipMesh!: THREE.Mesh;

  private glbRoot: THREE.Group | null = null;
  private glbSkeletalMixer: CharacterSkeletalMixer | null = null;
  private glbMorphMeshes: THREE.Mesh[] = [];
  private glbTargetModel: 'none' | ModelKey = 'none';
  private glbLoadGen = 0;
  private usingSkeletalGlb = false;
  private prevHeading = Math.PI;
  private glbScaleX = 1;
  private glbScaleY = 1;
  private glbScaleZ = 1;
  private lastPunchComboPlayed = -1;
  private currentOutfit: PlayerOutfit | null = null;
  private glbAccessoryGroup: THREE.Group | null = null;
  private allowGlbLoad: boolean;
  private pendingGlbOutfit: PlayerOutfit | null = null;

  constructor(tracker: ResourceTracker, initialOutfit: PlayerOutfit, deferGlbUntilOnFoot = false) {
    this.allowGlbLoad = !deferGlbUntilOnFoot;
    this.currentOutfit = initialOutfit;
    this.group = new THREE.Group();
    this.bodyRoot = new THREE.Group();
    this.group.add(this.bodyRoot);

    const skinMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xdba982, roughness: 0.74, metalness: 0.0 }));
    const darkMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.28, metalness: 0.48 }));
    const goldMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.22, metalness: 0.88 }));
    const whiteSoleMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.56 }));
    const shadowTex = getSoftRadialShadowTexture();
    const shadowMat = tracker.trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex ?? undefined,
        color: shadowTex ? 0xffffff : 0x040810,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      })
    );

    this.shirtMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xeaeef2,
        map: getStreetwearShirtTexture(initialOutfit.printKey ?? 'default', initialOutfit.shirtHex),
        roughness: 0.88,
      })
    );
    this.sleeveMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: initialOutfit.shirtHex, roughness: 0.84 }));
    this.pantsMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: getDenimPantsTexture(initialOutfit.pantsHex),
        roughness: 0.86,
      })
    );
    this.shoeMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: initialOutfit.shoeHex, roughness: 0.48 }));

    // Soft Feathered Ambient-Occlusion Ground Contact Shadow (eliminates hard flat disc)
    const shadowDisk = new THREE.Mesh(tracker.trackGeo(new THREE.PlaneGeometry(1.18, 1.18)), shadowMat);
    shadowDisk.rotation.x = -Math.PI / 2;
    shadowDisk.position.y = 0.022;
    this.group.add(shadowDisk);

    // Contoured Multi-Part Streetwear Torso (Natural athletic silhouette + woven cotton drape)
    const torso = new THREE.Mesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.228, 0.194, 0.57, 16)),
      [this.shirtMat, this.sleeveMat, this.sleeveMat]
    );
    torso.scale.set(1.04, 1, 0.65);
    torso.rotation.y = Math.PI;
    torso.position.y = 1.19;
    this.bodyRoot.add(torso);

    // Smooth Trapezius / Upper-Chest Yoke connecting neck smoothly into shoulder deltoids
    const chestYoke = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.104, 0.232, 0.105, 14)), this.sleeveMat);
    chestYoke.scale.set(1.04, 1, 0.66);
    chestYoke.position.set(0, 1.466, 0);
    this.bodyRoot.add(chestYoke);

    // Rounded Overlapping Shoulder Deltoid Caps so arm joints merge organically with torso
    for (const sx of [-0.202, 0.202]) {
      const shoulderCap = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.072, 12, 10)), this.sleeveMat);
      shoulderCap.scale.set(0.95, 0.88, 0.88);
      shoulderCap.position.set(sx, 1.402, 0);
      this.bodyRoot.add(shoulderCap);
    }

    // Crisp Waist Belt & Metallic Buckle Detail (cleanly offset outside pelvis to prevent Z-fighting)
    const beltBand = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.244, 0.244, 0.056, 16)), darkMat);
    beltBand.scale.set(1.09, 1, 0.75);
    beltBand.position.set(0, 0.905, 0);
    const beltBuckle = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.072, 0.048, 0.028)), goldMat);
    beltBuckle.position.set(0, 0.905, 0.184);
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

    // Seamless High-Detail Sculpted 3D Head, Textured Skin/Lips/Iris & Layered Curtain-Fringe Hair
    this.headGroup = new THREE.Group();
    this.headGroup.position.y = 1.75;
    this.bodyRoot.add(this.headGroup);

    const builtHead = buildSculptedCharacterHead(this.headGroup, tracker, {
      scale: 1.0,
      skinHex: 0xdba982,
      hairHex: 0x16181f,
      feminine: false,
    });
    this.eyeBlinkGroups = builtHead.eyeBlinkGroups;
    this.gazePupilGroups = builtHead.gazePupilGroups;
    this.browMeshes = builtHead.browMeshes;
    this.upperLipMesh = builtHead.upperLipMesh;
    this.lowerLipMesh = builtHead.lowerLipMesh;
    this.hairCrownMeshes = builtHead.hairCrownMeshes;
    this.hairNapeMesh = builtHead.hairNapeMesh;

    // Gentle Monster / Chrome Hearts Shades (slim dual-lens frames hugging eyes & sculpted nose bridge)
    this.sunglassesMesh = new THREE.Group();
    const lensGeo = tracker.trackGeo(new THREE.BoxGeometry(0.082, 0.04, 0.014));
    const bridgeMesh = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.032, 0.01, 0.014)), darkMat);
    bridgeMesh.position.set(0, 0.018, 0.154);
    const templeGeo = tracker.trackGeo(new THREE.BoxGeometry(0.01, 0.01, 0.145));
    for (const side of [-1, 1] as const) {
      const lens = new THREE.Mesh(lensGeo, darkMat);
      lens.position.set(side * 0.052, 0.013, 0.152);
      const temple = new THREE.Mesh(templeGeo, darkMat);
      temple.position.set(side * 0.095, 0.016, 0.086);
      this.sunglassesMesh.add(lens, temple);
    }
    this.sunglassesMesh.add(bridgeMesh);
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

    // Articulated Contoured Cylindrical Arms (Natural Sleeve + Elbow + Forearm + Rounded Hand)
    const buildArm = (side: -1 | 1): [THREE.Group, THREE.Group] => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.236, 1.402, 0);
      const deltoidCap = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.078, 10, 10)), this.sleeveMat);
      deltoidCap.scale.set(1.0, 0.96, 0.96);
      deltoidCap.position.y = 0.008;
      const upper = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.078, 0.065, 0.295, 12)), this.sleeveMat);
      upper.position.y = -0.14;
      shoulder.add(deltoidCap, upper);

      const elbow = new THREE.Group();
      elbow.position.y = -0.285;
      const elbowJoint = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.059, 8, 8)), skinMat);
      const lower = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.06, 0.049, 0.26, 10)), skinMat);
      lower.position.y = -0.13;
      // Optional long-sleeve forearm cuff toggled on for Hoodies, Jackets, and Suits!
      const longSleeve = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.072, 0.058, 0.24, 10)), this.sleeveMat);
      longSleeve.position.y = -0.11;
      this.longSleeveForearms.push(longSleeve);
      const hand = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.056, 10, 8)), skinMat);
      hand.position.y = -0.268;
      elbow.add(elbowJoint, lower, longSleeve, hand);
      if (side === -1) {
        // Sleek 3D Luxury Wrist Watch on Left Wrist
        const watchBand = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.062, 0.062, 0.032, 10)), goldMat);
        watchBand.position.y = -0.21;
        const watchDial = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.014, 10)), darkMat);
        watchDial.rotation.x = Math.PI / 2;
        watchDial.position.set(0, -0.21, 0.06);
        elbow.add(watchBand, watchDial);
      } else {
        // Handheld 3D Smartphone Prop in Right Hand (visible when Smartphone OS is open!)
        const phoneMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x38bdf8, emissiveIntensity: 0.75, roughness: 0.15, metalness: 0.8 })
        );
        const phoneMesh = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.082, 0.155, 0.014)), phoneMat);
        phoneMesh.position.set(-0.02, -0.29, 0.065);
        phoneMesh.rotation.x = -0.55;
        phoneMesh.visible = false;
        this.handheldPhoneMesh = phoneMesh;
        elbow.add(phoneMesh);
      }
      shoulder.add(elbow);
      this.bodyRoot.add(shoulder);
      return [shoulder, elbow];
    };
    [this.leftArmPivot, this.leftForearmPivot] = buildArm(-1);
    [this.rightArmPivot, this.rightForearmPivot] = buildArm(1);

    // Articulated Contoured Legs + Chunky Sculpted Sneakers
    const buildLeg = (side: -1 | 1): [THREE.Group, THREE.Group] => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.135, 0.765, 0);
      const thigh = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.115, 0.098, 0.38, 12)), this.pantsMat);
      thigh.position.y = -0.18;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.y = -0.37;
      const kneeJoint = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.092, 8, 8)), this.pantsMat);
      const shin = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.095, 0.082, 0.32, 12)), this.pantsMat);
      shin.position.y = -0.15;
      const shoeUpper = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.148, 0.084, 0.255)), this.shoeMat);
      shoeUpper.position.set(0, -0.315, 0.04);
      const shoeTongue = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.115, 0.048, 0.095)), darkMat);
      shoeTongue.position.set(0, -0.268, 0.072);
      const shoeHeelCounter = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.15, 0.062, 0.048)), darkMat);
      shoeHeelCounter.position.set(0, -0.318, -0.078);
      const shoeToe = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.074, 10, 8)), this.shoeMat);
      shoeToe.scale.set(1.0, 0.56, 1.18);
      shoeToe.position.set(0, -0.322, 0.148);
      const shoeMidsole = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.162, 0.036, 0.295)), whiteSoleMat);
      shoeMidsole.position.set(0, -0.362, 0.048);
      const shoeOutsole = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.165, 0.018, 0.302)), darkMat);
      shoeOutsole.position.set(0, -0.386, 0.048);
      knee.add(kneeJoint, shin, shoeUpper, shoeTongue, shoeHeelCounter, shoeToe, shoeMidsole, shoeOutsole);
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
    this.glbScaleX = scale * widthFit;
    this.glbScaleY = scale;
    this.glbScaleZ = scale * (0.96 + (fitness / 100) * 0.08);
    this.bodyRoot.scale.set(this.glbScaleX, this.glbScaleY, this.glbScaleZ);
    if (this.glbRoot) {
      this.glbRoot.scale.set(this.glbScaleX, this.glbScaleY, this.glbScaleZ);
    }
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

  public getAnimState(): CharacterAnimState {
    return this.currentAnimState;
  }

  public isUsingSkeletalGlb(): boolean {
    return this.usingSkeletalGlb && Boolean(this.glbRoot?.visible);
  }

  public setFacialExpression(expr: CharacterFacialExpression): void {
    this.facialExpression = expr;
  }

  public applyOutfit(outfit: PlayerOutfit) {
    this.currentOutfit = outfit;
    // Sync skeletal GLB rig strictly for compatible tactical/police outfits;
    // keep custom sculpted multi-part avatar for all civilian outfits (never SambaDance michelle.glb!)
    if (this.allowGlbLoad) {
      this.syncGlbRigForOutfit(outfit);
    } else {
      this.pendingGlbOutfit = outfit;
    }
    if (this.glbRoot) {
      this.applyOutfitToGlb(this.glbRoot, outfit);
    }
    if (!this.usingSkeletalGlb) {
      if (this.glbRoot) this.glbRoot.visible = false;
      this.bodyRoot.visible = true;
    }
    const printKey = outfit.printKey ?? inferPrintKey(outfit.outfitId, outfit.brandTh);
    this.shirtMat.map = getStreetwearShirtTexture(printKey, outfit.shirtHex);
    this.shirtMat.color.set('#eaeef2');
    this.shirtMat.needsUpdate = true;

    this.sleeveMat.color.set(outfit.shirtHex);
    this.pantsMat.map = getDenimPantsTexture(outfit.pantsHex);
    this.pantsMat.color.set('#ffffff');
    this.pantsMat.needsUpdate = true;
    this.shoeMat.color.set(outfit.shoeHex);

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

    // Prevent hair clipping through Rider Helmet, Cap, Beanie, or Chef Toque!
    const hasHeadwear = this.riderHelmetGroup.visible || this.capMesh.visible || this.chefHatMesh.visible;
    for (const hm of this.hairCrownMeshes) {
      hm.visible = !hasHeadwear;
    }
    this.hairNapeMesh.visible = !this.riderHelmetGroup.visible;
  }

  private handItemGroup: THREE.Group | null = null;
  private handItemKind: 'none' | 'tablet' | 'bat' | 'taser' | 'katana' | 'pistol' = 'none';

  public setHoldingPhone(holding: boolean) {
    this.holdingPhone = holding;
    if (this.handheldPhoneMesh) {
      this.handheldPhoneMesh.visible = holding;
    }
  }

  public setEquippedHandItem(kind: 'none' | 'tablet' | 'bat' | 'taser' | 'katana' | 'pistol') {
    if (this.handItemKind === kind) return;
    this.handItemKind = kind;
    if (this.handItemGroup) {
      this.rightForearmPivot.remove(this.handItemGroup);
      this.handItemGroup = null;
    }
    if (kind === 'none') return;

    const grp = new THREE.Group();
    grp.position.set(0, -0.25, 0.08);

    if (kind === 'tablet') {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.018, 0.18),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.25 })
      );
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.02, 0.16),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9, roughness: 0.15 })
      );
      screen.position.y = 0.002;
      grp.position.set(-0.04, -0.22, 0.14);
      grp.rotation.x = -0.35;
      grp.add(body, screen);
    } else if (kind === 'bat') {
      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.02, 0.28, 8),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 })
      );
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.038, 0.022, 0.56, 10),
        new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.48, metalness: 0.1 })
      );
      barrel.position.y = 0.4;
      grp.rotation.x = Math.PI * 0.42;
      grp.add(handle, barrel);
    } else if (kind === 'katana') {
      const hilt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.018, 0.24, 8),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 })
      );
      const tsuba = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048, 0.048, 0.014, 10),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.25 })
      );
      tsuba.position.y = 0.13;
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.012, 0.82, 0.034),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.14 })
      );
      blade.position.y = 0.55;
      grp.rotation.x = Math.PI * 0.46;
      grp.add(hilt, tsuba, blade);
    } else if (kind === 'taser') {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, 0.11, 0.15),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
      );
      const prongs = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, 0.02, 0.04),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 1.6 })
      );
      prongs.position.set(0, 0.02, 0.09);
      grp.add(body, prongs);
    } else if (kind === 'pistol') {
      const grip = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.11, 0.055),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 })
      );
      const slide = new THREE.Mesh(
        new THREE.BoxGeometry(0.034, 0.048, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.28 })
      );
      slide.position.set(0, 0.06, 0.055);
      grp.add(grip, slide);
    }

    this.rightForearmPivot.add(grp);
    this.handItemGroup = grp;
  }

  public consumeFallDamage(): number {
    const d = this.lastFallDamage;
    this.lastFallDamage = 0;
    return d;
  }

  public update(dt: number, input: OnFootInput) {
    if (!this.allowGlbLoad) {
      this.allowGlbLoad = true;
      if (this.pendingGlbOutfit) {
        const pending = this.pendingGlbOutfit;
        this.pendingGlbOutfit = null;
        this.syncGlbRigForOutfit(pending);
      }
    }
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

    const floorFn = input.getGroundHeight ?? groundHeightAt;
    let groundY = floorFn(this.position.x, this.position.z, this.position.y);
    if (this.position.y < -3 || isNaN(this.position.y) || isNaN(this.position.x)) {
      this.position.set(0, floorFn(0, 12, 0), 12);
      this.velocityY = 0;
      this.isGrounded = true;
      groundY = floorFn(0, 12, 0);
      this.peakAirY = groundY;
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
      this.peakAirY = Math.max(this.peakAirY, this.position.y);
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
    }

    if (!this.isGrounded) {
      this.peakAirY = Math.max(this.peakAirY, this.position.y);
      this.velocityY -= 24 * dt;
      this.position.y += this.velocityY * dt;
      if (this.position.y <= groundY) {
        const dropH = this.peakAirY - groundY;
        if (dropH > 4.5) {
          this.lastFallDamage = Math.min(55, Math.round((dropH - 4.0) * 6.5));
        }
        this.position.y = groundY;
        this.velocityY = 0;
        this.isGrounded = true;
        this.peakAirY = groundY;
      }
    } else if (this.position.y - groundY > 0.65) {
      this.isGrounded = false;
      this.peakAirY = this.position.y;
      this.velocityY = 0;
    } else {
      this.position.y = groundY;
      this.peakAirY = groundY;
    }

    this.group.position.copy(this.position);
    this.group.rotation.y = this.heading;
    this.animateCharacter(dt, input.sprint);
  }

  /**
   * Drives the high-detail 3D human character directly from floating-origin world physics
   * (decoupled straight walking, climbing stairs, indoors/outdoors) while running full articulated gait & action anims.
   */
  public updateExternalPose(
    dt: number,
    worldX: number,
    worldY: number,
    worldZ: number,
    heading: number,
    speed: number,
    grounded: boolean,
    sprint: boolean,
    renderOriginX = 0,
    renderOriginZ = 0
  ) {
    this.position.set(worldX, worldY, worldZ);
    this.heading = heading;
    this.moveSpeed = speed;
    this.isGrounded = grounded;
    this.group.position.set(worldX - renderOriginX, worldY, worldZ - renderOriginZ);
    this.group.rotation.y = heading;
    this.animateCharacter(dt, sprint);
  }

  private applyOutfitToGlb(wrapper: THREE.Group, outfit: PlayerOutfit) {
    const skipRx = /skin|face|head|eye|lash|brow|hair|teeth|tongue|mouth|hand|arm_skin/;
    const shirtRx = /torso|shirt|jacket|hoodie|top|vest|coat|chest|body_cloth/;
    const pantsRx = /pants|jeans|trouser|legs|bottom|shorts/;
    const shoeRx = /shoe|boot|foot|sneaker/;

    const shirtColor = new THREE.Color(outfit.shirtHex || '#0f172a');
    const pantsColor = new THREE.Color(outfit.pantsHex || '#1e293b');
    const shoeColor = new THREE.Color(outfit.shoeHex || '#f1f5f9');

    let matchedSpecific = false;
    let firstClothingMat: THREE.MeshStandardMaterial | null = null;
    const origColor = new THREE.Color();

    wrapper.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData.__isGlbAccessory) return;
      const matObj = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const matName = matObj?.name ?? '';
      const combo = `${mesh.name || ''} ${matName}`.toLowerCase();
      if (skipRx.test(combo)) return;

      if (!mesh.userData.__outfitCloned && matObj && 'clone' in matObj) {
        mesh.material = matObj.clone();
        mesh.userData.__outfitCloned = true;
      }
      const m = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
      if (!m || !('color' in m) || !(m.color instanceof THREE.Color)) return;
      if (!mesh.userData.__baseHex) {
        mesh.userData.__baseHex = m.color.getHex();
      }
      if (!firstClothingMat) firstClothingMat = m;

      if (shirtRx.test(combo)) {
        m.color.copy(shirtColor);
        matchedSpecific = true;
      } else if (pantsRx.test(combo)) {
        m.color.copy(pantsColor);
        matchedSpecific = true;
      } else if (shoeRx.test(combo)) {
        m.color.copy(shoeColor);
        matchedSpecific = true;
      }
    });

    if (!matchedSpecific && firstClothingMat) {
      const fm = firstClothingMat as THREE.MeshStandardMaterial;
      origColor.setHex(0xffffff);
      fm.color.copy(origColor).lerp(shirtColor, 0.55);
    }

    // Remove previous accessory group cleanly
    if (this.glbAccessoryGroup) {
      if (this.glbAccessoryGroup.parent) {
        this.glbAccessoryGroup.parent.remove(this.glbAccessoryGroup);
      }
      this.glbAccessoryGroup.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) mesh.material.forEach((mt) => mt.dispose());
          else mesh.material.dispose();
        }
      });
      this.glbAccessoryGroup = null;
    }

    const idLower = `${outfit.outfitId} ${outfit.nameTh} ${outfit.brandTh}`.toLowerCase();
    const isRider = idLower.includes('rider') || idLower.includes('ไรเดอร์') || idLower.includes('delivery');
    const isChef = idLower.includes('chef') || idLower.includes('เชฟ');
    const wantShades = !isRider && outfit.accessory === 'sunglasses';
    const wantCap = !isRider && !isChef && (outfit.accessory === 'cap' || outfit.accessory === 'beanie');
    const wantChain = !isRider && !isChef && outfit.accessory === 'chain';

    if (!isRider && !wantShades && !wantCap && !wantChain) return;

    const accGroup = new THREE.Group();
    const tagAcc = (m: THREE.Mesh) => {
      m.userData.__isGlbAccessory = true;
      accGroup.add(m);
    };
    if (wantShades) {
      const shadeMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.18, metalness: 0.72 });
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.042, 0.025), shadeMat);
      frame.position.set(0, 1.61, 0.115);
      tagAcc(frame);
    }
    if (wantCap) {
      const capMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.65 });
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.125, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        capMat
      );
      dome.position.set(0, 1.68, 0);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.018, 0.12), capMat);
      visor.position.set(0, 1.675, 0.12);
      tagAcc(dome);
      tagAcc(visor);
    }
    if (wantChain) {
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.22, metalness: 0.9 });
      const chain = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.014, 8, 18), goldMat);
      chain.rotation.x = Math.PI / 2 + 0.36;
      chain.position.set(0, 1.4, 0.075);
      tagAcc(chain);
    }
    if (isRider) {
      const helmetMat = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.16, metalness: 0.4, clearcoat: 1.0 });
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 14), helmetMat);
      shell.scale.set(0.96, 1.05, 1.08);
      shell.position.set(0, 1.64, 0);
      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.19, 0.075, 0.06),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.12, metalness: 0.85 })
      );
      visor.position.set(0, 1.63, 0.135);
      tagAcc(shell);
      tagAcc(visor);
    }
    this.glbAccessoryGroup = accGroup;
    wrapper.add(accGroup);
  }

  private syncGlbRigForOutfit(outfit: PlayerOutfit) {
    const desired: ModelKey = selectCharacterModelForOutfit(outfit);

    if (this.glbRoot && this.glbTargetModel === desired) {
      this.usingSkeletalGlb = Boolean(this.glbSkeletalMixer?.hasClips());
      this.glbRoot.visible = this.usingSkeletalGlb;
      this.bodyRoot.visible = !this.usingSkeletalGlb;
      this.applyOutfitToGlb(this.glbRoot, this.currentOutfit ?? outfit);
      return;
    }

    this.glbTargetModel = desired;
    const gen = ++this.glbLoadGen;
    void assetLibrary.cloneModel(desired, true).then((loaded) => {
      if (!loaded || gen !== this.glbLoadGen) return;
      if (this.glbRoot) {
        this.group.remove(this.glbRoot);
        this.glbRoot = null;
      }
      this.glbAccessoryGroup = null;
      this.glbSkeletalMixer?.dispose();
      this.glbSkeletalMixer = null;
      this.glbMorphMeshes = [];

      // Standard MakeHuman/ara3d GLBs face +Z naturally
      loaded.root.rotation.y = 0;
      const wrapper = normalizeGltfRoot(loaded.root, 1.76, 'height');
      wrapper.scale.set(this.glbScaleX, this.glbScaleY, this.glbScaleZ);
      harmonizeStylizedObject(wrapper, { role: 'character' });
      this.applyOutfitToGlb(wrapper, this.currentOutfit ?? outfit);

      wrapper.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
          this.glbMorphMeshes.push(mesh);
        }
      });

      const skelMixer = new CharacterSkeletalMixer(loaded.root, loaded.animations);
      this.glbSkeletalMixer = skelMixer;
      this.glbRoot = wrapper;
      this.usingSkeletalGlb = skelMixer.hasClips();
      this.group.add(wrapper);
      wrapper.visible = this.usingSkeletalGlb;
      this.bodyRoot.visible = !wrapper.visible;
    });
  }

  private animateCharacter(dt: number, sprint: boolean) {
    if (this.punchTimer > 0) {
      this.punchTimer = Math.max(0, this.punchTimer - dt);
    }

    const justLanded = !this.wasGrounded && this.isGrounded;
    this.wasGrounded = this.isGrounded;
    if (justLanded) {
      this.landTimer = 0.16;
    } else if (this.landTimer > 0) {
      this.landTimer = Math.max(0, this.landTimer - dt);
    }

    // Track yaw turn rate for natural skeletal banking & head look-into-turn IK
    let headingDelta = ((this.heading - this.prevHeading + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (headingDelta < -Math.PI) headingDelta += Math.PI * 2;
    this.prevHeading = this.heading;
    const yawRate = dt > 0.001 ? THREE.MathUtils.clamp(headingDelta / dt, -5, 5) : 0;

    const nextState = resolveCharacterAnimState({
      moveSpeed: this.moveSpeed,
      isGrounded: this.isGrounded,
      velocityY: this.velocityY,
      sprint,
      justLanded,
      landTimerSec: this.landTimer,
      punchTimerSec: this.punchTimer,
      activeAction: this.activeActionAnim,
    });
    this.currentAnimState = nextState;

    // Update progressive facial animation (gaze, blinking, expressions, exertion/speech mouth + ARKit morphs)
    const nowMs = performance.now();
    const activeExpr: CharacterFacialExpression =
      this.punchTimer > 0
        ? 'angry'
        : sprint && this.moveSpeed > 7.5
        ? 'focused'
        : this.facialExpression;
    const faceFrame = stepFacialAnim(this.facialState, dt, {
      targetGazeYaw: Math.sin(nowMs * 0.0009) * 0.14 + THREE.MathUtils.clamp(yawRate * 0.08, -0.2, 0.2),
      targetGazePitch: this.holdingPhone ? -0.18 : Math.cos(nowMs * 0.0007) * 0.05,
      expression: activeExpr,
      speaking: this.holdingPhone && Math.sin(nowMs * 0.002) > 0.35,
      exertion: sprint && this.moveSpeed > 6 ? 0.75 : this.punchTimer > 0 ? 0.9 : 0,
    });

    // Keep realistic rigged GLB visible across ALL locomotion & life states (zero mannequin pop-in!)
    const showGlb =
      this.usingSkeletalGlb &&
      Boolean(this.glbRoot) &&
      Boolean(this.glbSkeletalMixer);

    if (this.glbRoot) {
      this.glbRoot.visible = showGlb;
    }
    this.bodyRoot.visible = !showGlb;

    if (showGlb && this.glbSkeletalMixer) {
      // Step action timer cleanly on rigged GLBs too so sit/enter/exit/interact conclude properly
      if (this.actionAnimTimer > 0) {
        this.actionAnimTimer = Math.max(0, this.actionAnimTimer - dt);
        if (this.moveSpeed > 0.25) {
          this.actionAnimTimer = 0;
          this.activeActionAnim = 'none';
        } else if (this.actionAnimTimer <= 0) {
          this.activeActionAnim = 'none';
        }
      }

      const upperBlend = this.holdingPhone ? 0.65 : this.punchTimer > 0 ? 0.9 : 0;
      const isGroundLoco =
        nextState === 'idle' ||
        nextState === 'walk' ||
        nextState === 'run' ||
        nextState === 'sprint';

      if (isGroundLoco) {
        this.glbSkeletalMixer.applyLocomotionBlend(dt, this.moveSpeed, this.holdingPhone);
        this.glbSkeletalMixer.currentState = nextState;
      } else {
        const newPunch = nextState === 'punch' && this.punchCombo !== this.lastPunchComboPlayed;
        if (
          this.glbSkeletalMixer.currentState !== nextState ||
          this.glbSkeletalMixer.upperBodyOverlayWeight !== upperBlend ||
          newPunch
        ) {
          if (nextState === 'punch') {
            this.lastPunchComboPlayed = this.punchCombo;
          }
          this.glbSkeletalMixer.transitionTo(nextState, upperBlend, {
            holdingPhone: this.holdingPhone,
          });
        }
      }

      this.glbSkeletalMixer.update(dt, 0);

      // Post-mixer lightweight skeleton IK: natural gaze look-at, sprint lean, and turn bank
      const targetHeadYaw = THREE.MathUtils.clamp(yawRate * 0.1 + Math.sin(nowMs * 0.0008) * 0.06, -0.35, 0.35);
      const targetHeadPitch = this.holdingPhone ? 0.16 : 0;
      const targetSpineFwd = sprint && this.moveSpeed > 6 ? 0.09 : this.moveSpeed > 2 ? 0.035 : 0;
      const targetTurnBank = this.moveSpeed > 1.5 ? THREE.MathUtils.clamp(-yawRate * 0.035, -0.1, 0.1) : 0;
      this.glbSkeletalMixer.applySkeletonLookAndLean(
        dt,
        targetHeadYaw,
        targetHeadPitch,
        targetSpineFwd,
        targetTurnBank
      );

      // Drive real ARKit facial blendshapes (eyeBlinkLeft/Right, browDown, jawOpen, mouthSmile)
      for (let i = 0; i < this.glbMorphMeshes.length; i++) {
        applyMorphTargetsSafe(this.glbMorphMeshes[i], faceFrame.morphWeights);
      }
      return;
    }

    // Apply progressive facial rig on sculpted avatar (blinking, gaze, brow expression, lip movement)
    for (let i = 0; i < this.eyeBlinkGroups.length; i++) {
      this.eyeBlinkGroups[i].scale.y = faceFrame.eyeScaleY;
    }
    for (let i = 0; i < this.gazePupilGroups.length; i++) {
      this.gazePupilGroups[i].position.x = faceFrame.gazeOffsetX;
      this.gazePupilGroups[i].position.y = faceFrame.gazeOffsetY;
    }
    for (let i = 0; i < this.browMeshes.length; i++) {
      const b = this.browMeshes[i];
      b.mesh.position.y = b.baseY + faceFrame.browLiftY;
      b.mesh.rotation.z = b.side * (-0.06 - faceFrame.browTiltRad);
    }
    if (this.upperLipMesh && this.lowerLipMesh) {
      this.upperLipMesh.scale.x = faceFrame.mouthSmileScaleX;
      this.lowerLipMesh.scale.x = faceFrame.mouthSmileScaleX;
      this.lowerLipMesh.position.y = -0.082 + faceFrame.mouthOpenY;
    }

    // Articulated Procedural Gait Animation (civilian outfits + Sims/GTA life interactions)
    const normalizedSpeed = this.moveSpeed / 6.8;
    if (!this.isGrounded) {
      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, -0.45, dt * 12);
      this.leftShinPivot.rotation.x = THREE.MathUtils.lerp(this.leftShinPivot.rotation.x, 0.7, dt * 12);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, 0.25, dt * 12);
      this.rightShinPivot.rotation.x = THREE.MathUtils.lerp(this.rightShinPivot.rotation.x, 0.45, dt * 12);
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.7, dt * 12);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.7, dt * 12);
    } else if (this.landTimer > 0) {
      const k = this.landTimer / 0.16;
      const s = Math.sin(k * Math.PI);
      const hipAng = 0.42 * s;
      // Exact floor-planted knee-absorb drop (thigh 0.37 + shin 0.37 = 0.74m)
      this.bodyRoot.position.y = -0.74 * (1 - Math.cos(hipAng));
      this.bodyRoot.rotation.x = THREE.MathUtils.lerp(this.bodyRoot.rotation.x, 0.14 * s, dt * 16);
      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, -hipAng, dt * 16);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, -hipAng, dt * 16);
      this.leftShinPivot.rotation.x = THREE.MathUtils.lerp(this.leftShinPivot.rotation.x, hipAng * 2, dt * 16);
      this.rightShinPivot.rotation.x = THREE.MathUtils.lerp(this.rightShinPivot.rotation.x, hipAng * 2, dt * 16);
    } else if (normalizedSpeed > 0.08) {
      this.walkPhase += dt * (sprint ? 14.5 : 9.8);
      const swing = Math.sin(this.walkPhase) * (sprint ? 0.82 : 0.56);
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

      this.bodyRoot.rotation.x = THREE.MathUtils.lerp(this.bodyRoot.rotation.x, sprint ? 0.16 : 0.06, dt * 10);
      this.bodyRoot.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.05;
    } else {
      const idleBreath = Math.sin(performance.now() * 0.0025) * 0.03;
      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, 0, dt * 10);
      if (this.holdingPhone) {
        this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.68, dt * 10);
        this.rightForearmPivot.rotation.x = THREE.MathUtils.lerp(this.rightForearmPivot.rotation.x, -1.15, dt * 10);
      }
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, 0, dt * 10);
      this.leftShinPivot.rotation.x = THREE.MathUtils.lerp(this.leftShinPivot.rotation.x, 0, dt * 10);
      this.rightShinPivot.rotation.x = THREE.MathUtils.lerp(this.rightShinPivot.rotation.x, 0, dt * 10);
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, idleBreath, dt * 10);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -idleBreath, dt * 10);
      this.leftForearmPivot.rotation.x = THREE.MathUtils.lerp(this.leftForearmPivot.rotation.x, -0.1, dt * 10);
      this.rightForearmPivot.rotation.x = THREE.MathUtils.lerp(this.rightForearmPivot.rotation.x, -0.1, dt * 10);
      this.bodyRoot.rotation.x = THREE.MathUtils.lerp(this.bodyRoot.rotation.x, 0, dt * 10);
      this.bodyRoot.position.y = Math.max(0, idleBreath * 0.35);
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
          const crouchHip = 0.78;
          this.bodyRoot.position.y = -0.74 * (1 - Math.cos(crouchHip));
          this.bodyRoot.rotation.x = 0.32;
          this.leftLegPivot.rotation.x = -crouchHip;
          this.rightLegPivot.rotation.x = -crouchHip;
          this.leftShinPivot.rotation.x = crouchHip * 2;
          this.rightShinPivot.rotation.x = crouchHip * 2;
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
          const squatHip = 0.54 * (1 - rep);
          this.bodyRoot.position.y = -0.74 * (1 - Math.cos(squatHip));
          this.leftLegPivot.rotation.x = -squatHip;
          this.rightLegPivot.rotation.x = -squatHip;
          this.leftShinPivot.rotation.x = squatHip * 2;
          this.rightShinPivot.rotation.x = squatHip * 2;
          this.leftArmPivot.rotation.x = -1.15 - rep * 1.1;
          this.rightArmPivot.rotation.x = -1.15 - rep * 1.1;
          this.leftForearmPivot.rotation.x = -0.85 + rep * 0.55;
          this.rightForearmPivot.rotation.x = -0.85 + rep * 0.55;
        } else if (this.activeActionAnim === 'enter_car') {
          const enterHip = 0.62;
          this.bodyRoot.position.y = -0.74 * (1 - Math.cos(enterHip));
          this.bodyRoot.rotation.x = 0.22;
          this.leftLegPivot.rotation.x = -enterHip;
          this.rightLegPivot.rotation.x = -enterHip * 0.85;
          this.leftShinPivot.rotation.x = enterHip * 2;
          this.rightShinPivot.rotation.x = enterHip * 1.7;
          this.leftArmPivot.rotation.x = -1.1;
          this.rightArmPivot.rotation.x = -1.1;
        } else if (this.activeActionAnim === 'exit_car') {
          const blend = Math.min(1, this.actionAnimTimer / 0.55);
          const exitHip = 0.4 * blend;
          this.bodyRoot.position.y = -0.74 * (1 - Math.cos(exitHip));
          this.bodyRoot.rotation.x = 0.14 * blend;
          this.leftLegPivot.rotation.x = -exitHip;
          this.rightLegPivot.rotation.x = -exitHip * 0.78;
          this.leftShinPivot.rotation.x = exitHip * 2;
          this.rightShinPivot.rotation.x = exitHip * 1.56;
          this.leftArmPivot.rotation.x = -0.65 * blend;
          this.rightArmPivot.rotation.x = -0.55 * blend;
        } else if (this.activeActionAnim === 'sleep') {
          this.bodyRoot.rotation.x = -Math.PI * 0.48;
          this.bodyRoot.position.y = 0.25;
        }
        if (this.actionAnimTimer <= 0) {
          this.activeActionAnim = 'none';
          this.headGroup.rotation.x = 0;
        }
      }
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
