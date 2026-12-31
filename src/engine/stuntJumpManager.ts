import * as THREE from 'three';
import { batchGroupMeshesByMaterial } from './meshBatchUtils';

export type StuntRampStyle =
  | 'construction_steel'
  | 'wooden_dock'
  | 'concrete_overpass'
  | 'shipping_container'
  | 'dirt_kicker'
  | 'neon_stunt';

export interface StuntRampDef {
  id: number;
  nameTh: string;
  style: StuntRampStyle;
  x: number;
  z: number;
  /** Direction the ramp climbs toward (radians, matching Three.js +Z forward yaw) */
  heading: number;
  width: number;
  length: number;
  height: number;
  accentHex: number;
  bodyHex: number;
}

export interface StuntRampSample {
  onRamp: boolean;
  surfaceY: number;
  rampId: number;
  progress: number; // 0 = foot, 1 = launch lip
  slope: number; // rise / run
  nearLip: boolean;
}

export interface StuntJumpEvent {
  rampNameTh: string;
  style: StuntRampStyle;
  airTimeSec: number;
  distanceM: number;
  rewardThb: number;
}

function seededRand(seed: number, salt: number): number {
  const s = Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

const ALL_STUNT_STYLES: readonly StuntRampStyle[] = [
  'construction_steel',
  'wooden_dock',
  'concrete_overpass',
  'shipping_container',
  'dirt_kicker',
  'neon_stunt',
];

const CONTAINER_COLORS = [0x991b1b, 0x1e3a8a, 0x115e59, 0x9a3412, 0x475569];
const NEON_COLORS = [0x38bdf8, 0xf59e0b, 0x94a3b8, 0x64748b];

/**
 * Generates 24 natural, varied stunt jump ramps tucked into realistic side locations:
 * road-work shoulders, industrial shipping yards, riverfront wooden piers, empty lots,
 * and dirt embankments — NEVER blocking main driving lanes or bus stops!
 */
export function generateStuntRamps(seedOffset = 0): StuntRampDef[] {
  const anchors: Array<{ x: number; z: number; h: number; labelTh: string; styleHint?: StuntRampStyle }> = [
    // Relocated out of core Victory Monument/Siam avenues & clear of Chao Phraya river onto dry suburban/industrial lots
    { x: -660, z: 310, h: Math.PI, labelTh: 'ไซต์ก่อสร้างอุตสาหกรรมฝั่งตะวันตก', styleHint: 'construction_steel' },
    { x: 470, z: 310, h: 0, labelTh: 'ทางลาดลานจอดบางนา', styleHint: 'concrete_overpass' },
    { x: 490, z: -290, h: Math.PI * 0.5, labelTh: 'ลานตู้คอนเทนเนอร์ลาดกระบัง', styleHint: 'shipping_container' },
    { x: -660, z: -270, h: -Math.PI * 0.5, labelTh: 'แท่นปูนลานว่างฝั่งตะวันตกเหนือ', styleHint: 'concrete_overpass' },
    { x: 234, z: 152, h: 0, labelTh: 'เนินดินริมซอยชานเมืองตะวันออก', styleHint: 'dirt_kicker' },
    { x: -248, z: 148, h: Math.PI, labelTh: 'ท่าเทียบเรือไม้ฝั่งตะวันตก', styleHint: 'wooden_dock' },
    { x: 36, z: -178, h: Math.PI, labelTh: 'กองวัสดุก่อสร้างทางด่วนเหนือ', styleHint: 'construction_steel' },
    { x: 232, z: -228, h: 0.42, labelTh: 'ลานตู้สินค้าคลังสินค้า', styleHint: 'shipping_container' },
    { x: -238, z: -222, h: -0.55, labelTh: 'เนินดินลับชานเมือง', styleHint: 'dirt_kicker' },
    { x: 424, z: 38, h: Math.PI * 0.5, labelTh: 'ลานปูนรัชดา', styleHint: 'concrete_overpass' },
    { x: -356, z: 42, h: -Math.PI * 0.5, labelTh: 'สะพานไม้ริมน้ำเจ้าพระยา', styleHint: 'wooden_dock' },
    { x: 38, z: 426, h: 0, labelTh: 'ทางลาดก่อสร้างบางนา', styleHint: 'construction_steel' },
    { x: 438, z: 424, h: -2.35, labelTh: 'ท่าเรือตู้คอนเทนเนอร์ใต้', styleHint: 'shipping_container' },
    { x: -620, z: 430, h: 0.72, labelTh: 'ทางลาดคอนกรีตชายฝั่ง', styleHint: 'concrete_overpass' },
    { x: 448, z: -432, h: -1.1, labelTh: 'เนินดินเขาทางเหนือ', styleHint: 'dirt_kicker' },
    { x: -438, z: -440, h: 2.05, labelTh: 'ท่าไม้เกาะตะวันตกเฉียงเหนือ', styleHint: 'wooden_dock' },
    { x: 648, z: 228, h: Math.PI * 0.5, labelTh: 'ไซต์โครงเหล็กข้างมอเตอร์เวย์', styleHint: 'construction_steel' },
    { x: -654, z: -220, h: -Math.PI * 0.5, labelTh: 'ทางลาดริมโคสต์ไลน์', styleHint: 'neon_stunt' },
    { x: 244, z: 642, h: 0, labelTh: 'ทางลาดคอนกรีตใต้สะพาน', styleHint: 'concrete_overpass' },
    { x: -240, z: -648, h: Math.PI, labelTh: 'กองตู้คอนเทนเนอร์นิคมฯ', styleHint: 'shipping_container' },
    { x: 822, z: -38, h: Math.PI * 0.5, labelTh: 'เนินดินธรรมชาติเกาะนอก', styleHint: 'dirt_kicker' },
    { x: -826, z: 42, h: -Math.PI * 0.5, labelTh: 'สะพานเทียบไม้ชายหาด', styleHint: 'wooden_dock' },
    { x: 42, z: 838, h: 0, labelTh: 'ทางลาดปูนชายทะเล', styleHint: 'concrete_overpass' },
    { x: -42, z: -836, h: Math.PI, labelTh: 'ไซต์ก่อสร้างวงแหวนรอบนอก', styleHint: 'construction_steel' },
  ];

  return anchors.map((a, idx) => {
    const r1 = seededRand(idx + 1 + seedOffset * 13, 1);
    const r2 = seededRand(idx + 1 + seedOffset * 13, 2);
    const r3 = seededRand(idx + 1 + seedOffset * 13, 3);
    const r4 = seededRand(idx + 1 + seedOffset * 13, 4);

    const style: StuntRampStyle =
      a.styleHint ?? ALL_STUNT_STYLES[Math.floor(r1 * ALL_STUNT_STYLES.length) % ALL_STUNT_STYLES.length];
    const width = 4.6 + r2 * 3.4; // 4.6..8.0m realistic vehicle-width ramps
    const length = 9.0 + r3 * 6.5; // 9.0..15.5m natural gentle climb
    const height =
      style === 'dirt_kicker'
        ? 1.7 + r4 * 1.4
        : style === 'shipping_container'
        ? 2.2 + r4 * 1.5
        : style === 'wooden_dock'
        ? 1.8 + r4 * 1.3
        : 1.9 + r4 * 1.6;

    const headingJitter = (r1 - 0.5) * 0.14;
    const bodyHex =
      style === 'shipping_container'
        ? CONTAINER_COLORS[Math.floor(r2 * CONTAINER_COLORS.length)]
        : style === 'wooden_dock'
        ? 0x7a5230
        : style === 'dirt_kicker'
        ? 0x7d6546
        : style === 'construction_steel'
        ? 0x475569
        : style === 'neon_stunt'
        ? 0x64748b
        : 0x8b95a1;

    const accentHex =
      style === 'neon_stunt'
        ? NEON_COLORS[Math.floor(r3 * NEON_COLORS.length)]
        : style === 'construction_steel'
        ? 0xeab308
        : style === 'wooden_dock'
        ? 0x926239
        : style === 'shipping_container'
        ? 0xdbeafe
        : style === 'dirt_kicker'
        ? 0x657b3d
        : 0xd97706;

    return {
      id: idx,
      nameTh: a.labelTh,
      style,
      x: a.x,
      z: a.z,
      heading: a.h + headingJitter,
      width,
      length,
      height,
      accentHex,
      bodyHex,
    };
  });
}

/**
 * Queries whether world position (wx, wz) sits on top of a stunt jump ramp
 * and returns the exact elevated ramp surface height & launch slope.
 */
export function queryStuntRampSurface(
  ramps: readonly StuntRampDef[],
  wx: number,
  wz: number,
  baseGroundY: number
): StuntRampSample {
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    const dx = wx - r.x;
    const dz = wz - r.z;
    const maxReach = r.length * 0.6 + r.width * 0.6;
    if (Math.abs(dx) > maxReach || Math.abs(dz) > maxReach) continue;

    // Transform into ramp local frame (+Z along climb direction)
    const sinH = Math.sin(r.heading);
    const cosH = Math.cos(r.heading);
    const localZ = dx * sinH + dz * cosH;
    const localX = dx * cosH - dz * sinH;

    const halfW = r.width * 0.52;
    const halfL = r.length * 0.5;
    if (Math.abs(localX) > halfW || localZ < -halfL || localZ > halfL) continue;

    const progress = (localZ + halfL) / r.length; // 0 -> 1
    // Gentle curved kicker profile so suspension loads smoothly then kicks upward at lip!
    const curve = Math.pow(progress, 1.32);
    const surfaceY = baseGroundY + curve * r.height;
    const slope = (1.32 * Math.pow(Math.max(0.15, progress), 0.32) * r.height) / r.length;
    return {
      onRamp: true,
      surfaceY,
      rampId: r.id,
      progress,
      slope,
      nearLip: progress >= 0.84,
    };
  }
  return { onRamp: false, surfaceY: baseGroundY, rampId: -1, progress: 0, slope: 0, nearLip: false };
}

function buildWedgeGeometry(width: number, length: number, height: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-length * 0.5, 0);
  shape.lineTo(length * 0.5, 0);
  shape.lineTo(length * 0.5, height);
  // Subtle curved launch surface sampled across 6 steps
  for (let i = 5; i >= 0; i--) {
    const t = i / 6;
    const lz = -length * 0.5 + t * length;
    const ly = Math.pow(t, 1.32) * height;
    shape.lineTo(lz, ly);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  // Center width along X, align climb along +Z
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

export class StuntJumpManager {
  public readonly root = new THREE.Group();
  public readonly ramps: StuntRampDef[];
  private readonly rampGroups: THREE.Group[] = [];
  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];
  private readonly beaconMats: THREE.MeshStandardMaterial[] = [];

  private activeLaunchRamp: StuntRampDef | null = null;
  private launchStartX = 0;
  private launchStartZ = 0;
  private airTimeSec = 0;
  private inStuntFlight = false;
  private cooldownSec = 0;

  constructor(
    parent: THREE.Object3D,
    getGroundY: (x: number, z: number, curY: number) => number,
    seedOffset = 0
  ) {
    this.ramps = generateStuntRamps(seedOffset);
    this.buildMeshes(getGroundY);
    parent.add(this.root);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.ownedGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.ownedMats.push(m);
    return m;
  }

  private buildMeshes(getGroundY: (x: number, z: number, curY: number) => number) {
    for (const r of this.ramps) {
      const grp = new THREE.Group();
      const baseY = getGroundY(r.x, r.z, 0);
      grp.position.set(r.x, baseY, r.z);
      grp.rotation.y = r.heading;

      const bodyMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: r.bodyHex,
          roughness: r.style === 'dirt_kicker' ? 0.96 : r.style === 'wooden_dock' ? 0.85 : 0.48,
          metalness: r.style === 'construction_steel' || r.style === 'shipping_container' ? 0.55 : 0.1,
        })
      );
      const accentMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: r.accentHex,
          roughness: r.style === 'neon_stunt' ? 0.35 : 0.58,
          metalness: r.style === 'construction_steel' ? 0.35 : 0.15,
          emissive: r.style === 'neon_stunt' ? new THREE.Color(r.accentHex) : new THREE.Color(0x000000),
          emissiveIntensity: r.style === 'neon_stunt' ? 0.42 : 0,
        })
      );

      // Core launch deck wedge (curved to match queryStuntRampSurface!)
      const wedge = new THREE.Mesh(this.trackGeo(buildWedgeGeometry(r.width, r.length, r.height)), bodyMat);
      wedge.castShadow = true;
      wedge.receiveShadow = true;
      grp.add(wedge);

      // Unique style-specific props & silhouettes (zero Ctrl+C / Ctrl+V ramps!)
      if (r.style === 'construction_steel') {
        // Side hazard rails + blinking amber work beacons at the top lip
        const railGeo = this.trackGeo(new THREE.BoxGeometry(0.18, 0.48, r.length * 0.95));
        const tilt = -Math.atan2(r.height, r.length);
        for (const side of [-1, 1]) {
          const rail = new THREE.Mesh(railGeo, accentMat);
          rail.position.set(side * (r.width * 0.5 + 0.08), r.height * 0.48 + 0.22, 0);
          rail.rotation.x = tilt;
          grp.add(rail);
        }
        const lampMat = this.trackMat(
          new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0xd97706, emissiveIntensity: 0.55 })
        );
        this.beaconMats.push(lampMat);
        const lampGeo = this.trackGeo(new THREE.SphereGeometry(0.16, 8, 8));
        const coneGeo = this.trackGeo(new THREE.ConeGeometry(0.26, 0.65, 8));
        const coneMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.65 }));
        for (const side of [-1, 1]) {
          const lamp = new THREE.Mesh(lampGeo, lampMat);
          lamp.position.set(side * (r.width * 0.48), r.height + 0.38, r.length * 0.46);
          const cone = new THREE.Mesh(coneGeo, coneMat);
          cone.position.set(side * (r.width * 0.5 + 0.45), 0.325, -r.length * 0.44);
          grp.add(lamp, cone);
        }
      } else if (r.style === 'wooden_dock') {
        // Thick weathered side pilings & wooden guard posts
        const postGeo = this.trackGeo(new THREE.CylinderGeometry(0.18, 0.22, r.height + 0.9, 8));
        for (const side of [-1, 1]) {
          const topPost = new THREE.Mesh(postGeo, accentMat);
          topPost.position.set(side * (r.width * 0.5 + 0.12), (r.height + 0.9) * 0.5, r.length * 0.45);
          const midPost = new THREE.Mesh(postGeo, bodyMat);
          midPost.scale.y = 0.6;
          midPost.position.set(side * (r.width * 0.5 + 0.12), r.height * 0.28, 0);
          grp.add(topPost, midPost);
        }
      } else if (r.style === 'shipping_container') {
        // Ribbed cargo stripes along the sides & white corner trim bars
        const ribGeo = this.trackGeo(new THREE.BoxGeometry(0.12, r.height * 0.52, 0.28));
        for (let rz = -r.length * 0.3; rz <= r.length * 0.42; rz += 1.35) {
          const p = (rz + r.length * 0.5) / r.length;
          const colH = Math.max(0.25, Math.pow(p, 1.32) * r.height);
          for (const side of [-1, 1]) {
            const rib = new THREE.Mesh(ribGeo, accentMat);
            rib.scale.y = colH / (r.height * 0.52);
            rib.position.set(side * (r.width * 0.5 + 0.05), colH * 0.5, rz);
            grp.add(rib);
          }
        }
      } else if (r.style === 'neon_stunt') {
        // Subtle reflective edge guide rails + muted lip marker strip (blends into asphalt/concrete)
        const stripGeo = this.trackGeo(new THREE.BoxGeometry(0.16, 0.12, r.length * 0.96));
        const tilt = -Math.atan2(r.height, r.length);
        for (const side of [-1, 1]) {
          const strip = new THREE.Mesh(stripGeo, accentMat);
          strip.position.set(side * (r.width * 0.48), r.height * 0.46 + 0.06, 0);
          strip.rotation.x = tilt;
          grp.add(strip);
        }
        const lipBar = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(r.width * 0.96, 0.1, 0.24)),
          accentMat
        );
        lipBar.position.set(0, r.height + 0.05, r.length * 0.48);
        grp.add(lipBar);
        this.beaconMats.push(accentMat);
      } else if (r.style === 'concrete_overpass') {
        // Heavy concrete jersey curb blocks + painted orange chevron bars on deck
        const chevronGeo = this.trackGeo(new THREE.BoxGeometry(r.width * 0.72, 0.06, 0.45));
        for (let i = 1; i <= 3; i++) {
          const t = i * 0.24;
          const lz = -r.length * 0.5 + t * r.length;
          const ly = Math.pow(t, 1.32) * r.height + 0.04;
          const bar = new THREE.Mesh(chevronGeo, accentMat);
          bar.position.set(0, ly, lz);
          grp.add(bar);
        }
      } else {
        // dirt_kicker: wooden flag stakes marking the takeoff line
        const stakeGeo = this.trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 1.4, 6));
        const flagGeo = this.trackGeo(new THREE.BoxGeometry(0.55, 0.34, 0.06));
        for (const side of [-1, 1]) {
          const stake = new THREE.Mesh(stakeGeo, bodyMat);
          stake.position.set(side * (r.width * 0.46), r.height + 0.5, r.length * 0.42);
          const flag = new THREE.Mesh(flagGeo, accentMat);
          flag.position.set(side * (r.width * 0.46 + 0.24), r.height + 1.0, r.length * 0.42);
          grp.add(stake, flag);
        }
      }

      batchGroupMeshesByMaterial(grp, {
        recursive: false,
        trackGeo: (g) => this.trackGeo(g),
        disposeSourceGeos: false,
      });
      grp.userData.worldX = r.x;
      grp.userData.worldZ = r.z;
      grp.userData.baseY = baseY;
      this.rampGroups.push(grp);
      this.root.add(grp);
    }
  }

  public queryRampSurfaceY(wx: number, wz: number, baseGroundY: number): number {
    return queryStuntRampSurface(this.ramps, wx, wz, baseGroundY).surfaceY;
  }

  public update(
    dt: number,
    nowSec: number,
    originX: number,
    originZ: number,
    inVehicle: boolean,
    vehX: number,
    vehY: number,
    vehZ: number,
    vehSpeedMs: number,
    isAirborne: boolean,
    baseGroundY: number,
    onLaunchUp: (vy: number) => void
  ): StuntJumpEvent | null {
    // Distance-cull ramp groups beyond 210m (physics uses math data in this.ramps)
    const CULL_SQ = 210 * 210;
    let anyVisible = false;
    for (let i = 0; i < this.rampGroups.length; i++) {
      const grp = this.rampGroups[i];
      const wx = grp.userData.worldX as number;
      const wz = grp.userData.worldZ as number;
      const dx = wx - vehX;
      const dz = wz - vehZ;
      const vis = dx * dx + dz * dz <= CULL_SQ;
      grp.visible = vis;
      if (vis) {
        anyVisible = true;
        grp.position.set(wx - originX, grp.userData.baseY as number, wz - originZ);
      }
    }

    // Gentle amber/reflector beacon pulse (never harsh arcade glow)
    if (anyVisible) {
      const pulse = 0.42 + Math.sin(nowSec * 3.6) * 0.22;
      for (let i = 0; i < this.beaconMats.length; i++) {
        this.beaconMats[i].emissiveIntensity = pulse;
      }
    }

    if (this.cooldownSec > 0) this.cooldownSec = Math.max(0, this.cooldownSec - dt);
    if (!inVehicle) {
      this.inStuntFlight = false;
      this.activeLaunchRamp = null;
      return null;
    }

    const sample = queryStuntRampSurface(this.ramps, vehX, vehZ, baseGroundY);
    if (sample.onRamp && sample.nearLip && Math.abs(vehSpeedMs) >= 14 && this.cooldownSec <= 0 && !this.inStuntFlight) {
      const launchVy = Math.min(23.5, Math.max(7.2, Math.abs(vehSpeedMs) * sample.slope * 1.35));
      onLaunchUp(launchVy);
      this.inStuntFlight = true;
      this.activeLaunchRamp = this.ramps[sample.rampId];
      this.launchStartX = vehX;
      this.launchStartZ = vehZ;
      this.airTimeSec = 0;
      this.cooldownSec = 1.25;
      return null;
    }

    if (this.inStuntFlight) {
      this.airTimeSec += dt;
      if (!isAirborne && this.airTimeSec >= 0.45 && vehY <= baseGroundY + 1.2) {
        const dist = Math.hypot(vehX - this.launchStartX, vehZ - this.launchStartZ);
        const ramp = this.activeLaunchRamp;
        this.inStuntFlight = false;
        this.activeLaunchRamp = null;
        if (ramp && dist >= 10) {
          const rewardThb = Math.round(Math.min(25000, dist * 160 + this.airTimeSec * 1200));
          return {
            rampNameTh: ramp.nameTh,
            style: ramp.style,
            airTimeSec: Number(this.airTimeSec.toFixed(1)),
            distanceM: Math.round(dist),
            rewardThb,
          };
        }
      }
    }

    return null;
  }

  public dispose() {
    this.root.parent?.remove(this.root);
    this.ownedGeos.forEach((g) => g.dispose());
    this.ownedGeos.length = 0;
    this.ownedMats.forEach((m) => m.dispose());
    this.ownedMats.length = 0;
  }
}
