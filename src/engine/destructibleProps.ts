import * as THREE from 'three';
import { coastalHighwayX, groundHeightAt } from './cityCollisions';
import { ResourceTracker } from './playerController';

export type DestructiblePropKind = 'streetlamp' | 'hydrant' | 'traffic_sign' | 'market_stall' | 'small_tree';

export interface PropImpactResult {
  knockedDown: boolean;
  vehicleDamage: number;
  speedRetention: number;
  vx: number;
  vy: number;
  vz: number;
}

/**
 * Pure deterministic impact physics for roadside destructible props.
 * - Light props (signs, hydrants, market stalls, lamps) snap free above 5.5 m/s and tumble dynamically!
 * - Heavier objects impart proportional chassis damage and slow the vehicle slightly.
 */
export function computePropImpactKnockdown(
  kind: DestructiblePropKind,
  vehSpeedMs: number,
  impactDirX: number,
  impactDirZ: number
): PropImpactResult {
  const absSpd = Math.abs(vehSpeedMs);
  const threshold = kind === 'small_tree' ? 9.5 : kind === 'streetlamp' ? 6.5 : 4.2;
  if (absSpd < threshold) {
    return {
      knockedDown: false,
      vehicleDamage: Math.round(absSpd * 0.4),
      speedRetention: 0.72,
      vx: 0,
      vy: 0,
      vz: 0,
    };
  }
  const len = Math.hypot(impactDirX, impactDirZ) || 1;
  const nx = impactDirX / len;
  const nz = impactDirZ / len;
  const launch = Math.min(26, absSpd * (kind === 'streetlamp' ? 0.92 : 1.15));
  const dmgBase = kind === 'small_tree' ? 7 : kind === 'streetlamp' ? 5 : 3;
  return {
    knockedDown: true,
    vehicleDamage: Math.min(18, Math.round(dmgBase + absSpd * 0.18)),
    speedRetention: kind === 'small_tree' ? 0.76 : kind === 'streetlamp' ? 0.86 : 0.92,
    vx: nx * launch,
    vy: Math.min(9.5, 3.2 + absSpd * 0.22),
    vz: nz * launch,
  };
}

interface DynamicPropEntity {
  kind: DestructiblePropKind;
  group: THREE.Group;
  lampBulb?: THREE.Mesh;
  homeX: number;
  homeY: number;
  homeZ: number;
  homeRotY: number;
  radius: number;
  broken: boolean;
  vx: number;
  vy: number;
  vz: number;
  angVelX: number;
  angVelZ: number;
  respawnTimer: number;
}

export interface PropCollisionEvent {
  hit: boolean;
  knockedDown: boolean;
  kind: DestructiblePropKind | null;
  vehicleDamage: number;
  speedRetention: number;
}

/**
 * Manages composite 3D roadside props (streetlamps, fire hydrants, traffic signs,
 * night-market stalls with umbrellas, and young trees) that snap and tumble with gravity on impact.
 */
export class DestructibleWorldProps {
  private props: DynamicPropEntity[] = [];
  private sparkBurst: THREE.Mesh;
  private sparkTimer = 0;

  constructor(targetGroup: THREE.Group, tracker: ResourceTracker) {
    const poleMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.3 }));
    const bulbMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.8 }));
    const hydrantMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.45 }));
    const signFaceMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3, metalness: 0.2 }));
    const stallWoodMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 }));
    const umbrellaRedMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.7 }));
    const umbrellaCyanMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.7 }));
    const trunkMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 }));
    const leafMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.75 }));
    const sparkMat = tracker.trackMat(
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.9 })
    );

    this.sparkBurst = new THREE.Mesh(tracker.trackGeo(new THREE.OctahedronGeometry(0.9, 0)), sparkMat);
    this.sparkBurst.visible = false;
    targetGroup.add(this.sparkBurst);

    const poleGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.11, 0.16, 6.2, 8));
    const armGeo = tracker.trackGeo(new THREE.BoxGeometry(1.7, 0.12, 0.14));
    const bulbGeo = tracker.trackGeo(new THREE.BoxGeometry(0.65, 0.14, 0.32));
    const baseGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 0.45, 8));

    const addProp = (kind: DestructiblePropKind, x: number, z: number, rotY = 0) => {
      const y = groundHeightAt(x, z, 0);
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = rotY;
      let lampBulb: THREE.Mesh | undefined;
      let radius = 0.85;

      if (kind === 'streetlamp') {
        const base = new THREE.Mesh(baseGeo, poleMat);
        base.position.y = 0.22;
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.y = 3.1;
        const arm = new THREE.Mesh(armGeo, poleMat);
        arm.position.set(0.75, 6.1, 0);
        lampBulb = new THREE.Mesh(bulbGeo, bulbMat.clone());
        lampBulb.position.set(1.35, 5.98, 0);
        g.add(base, pole, arm, lampBulb);
        radius = 0.9;
      } else if (kind === 'hydrant') {
        const body = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 0.85, 8)), hydrantMat);
        body.position.y = 0.42;
        const cap = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.2, 8, 6)), hydrantMat);
        cap.position.y = 0.86;
        const nozzle = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.48, 0.14, 0.14)), hydrantMat);
        nozzle.position.y = 0.58;
        g.add(body, cap, nozzle);
        radius = 0.65;
      } else if (kind === 'traffic_sign') {
        const post = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 2.8, 6)), poleMat);
        post.position.y = 1.4;
        const plate = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.85, 0.85, 0.06)), signFaceMat);
        plate.position.y = 2.65;
        g.add(post, plate);
        radius = 0.65;
      } else if (kind === 'market_stall') {
        const table = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.2, 0.9, 1.1)), stallWoodMat);
        table.position.y = 0.45;
        const mast = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 2.7, 6)), poleMat);
        mast.position.y = 1.35;
        const canopy = new THREE.Mesh(
          tracker.trackGeo(new THREE.ConeGeometry(1.65, 0.65, 8)),
          (Math.abs(Math.round(x + z)) % 2 === 0 ? umbrellaRedMat : umbrellaCyanMat)
        );
        canopy.position.y = 2.65;
        const stool1 = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.22, 0.24, 0.46, 8)), umbrellaCyanMat);
        stool1.position.set(-0.65, 0.23, 0.95);
        const stool2 = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.22, 0.24, 0.46, 8)), umbrellaRedMat);
        stool2.position.set(0.65, 0.23, 0.95);
        g.add(table, mast, canopy, stool1, stool2);
        radius = 1.35;
      } else {
        const trunk = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.16, 0.26, 2.8, 7)), trunkMat);
        trunk.position.y = 1.4;
        const crown1 = new THREE.Mesh(tracker.trackGeo(new THREE.DodecahedronGeometry(1.35, 0)), leafMat);
        crown1.position.y = 3.2;
        const crown2 = new THREE.Mesh(tracker.trackGeo(new THREE.DodecahedronGeometry(0.95, 0)), leafMat);
        crown2.position.set(0.5, 3.9, 0.25);
        g.add(trunk, crown1, crown2);
        radius = 1.05;
      }

      targetGroup.add(g);
      this.props.push({
        kind,
        group: g,
        lampBulb,
        homeX: x,
        homeY: y,
        homeZ: z,
        homeRotY: rotY,
        radius,
        broken: false,
        vx: 0,
        vy: 0,
        vz: 0,
        angVelX: 0,
        angVelZ: 0,
        respawnTimer: 0,
      });
    };

    // Place destructible streetlamps & signs along main avenues (aligned to CITY_ROAD_NS_XS / EW_ZS curbs!)
    const avenues = [-140, -70, 0, 70, 102];
    for (const ax of avenues) {
      for (let z = -180; z <= 180; z += 45) {
        if (Math.abs(z) < 18 && Math.abs(ax) < 18) continue; // keep roundabout clear
        addProp('streetlamp', ax + 10.6, z, Math.PI);
        if (Math.abs(z) % 90 === 0) {
          addProp('hydrant', ax - 10.4, z + 14, 0);
          addProp('traffic_sign', ax + 10.2, z - 16, 0);
        }
      }
    }

    // Street Food Night Market perimeter stalls alongside BKK Night Market (clear of Night Market & Café colliders)
    const nightStallSpots: Array<[number, number, number]> = [
      [18, 21, 0],
      [25, 21, Math.PI],
      [18, 49, 0],
      [25, 49, Math.PI],
      [32, 49, 0],
      [39, 49, Math.PI],
    ];
    for (const [sx, sz, sRot] of nightStallSpots) {
      addProp('market_stall', sx, sz, sRot);
    }

    // Coastal boulevard young trees aligned neatly on East promenade curb beside curved coastalHighwayX
    for (let z = -160; z <= 160; z += 40) {
      const tz = z + 8;
      const curbX = coastalHighwayX(tz) + 10.4;
      addProp('small_tree', curbX, tz, z * 0.1);
    }
  }

  public update(
    dt: number,
    vehX: number,
    vehZ: number,
    vehSpeedMs: number,
    vehHeading: number,
    inVehicle: boolean
  ): PropCollisionEvent {
    let result: PropCollisionEvent = {
      hit: false,
      knockedDown: false,
      kind: null,
      vehicleDamage: 0,
      speedRetention: 1,
    };

    if (this.sparkTimer > 0) {
      this.sparkTimer = Math.max(0, this.sparkTimer - dt);
      this.sparkBurst.visible = this.sparkTimer > 0;
      const sc = 0.6 + this.sparkTimer * 4.5;
      this.sparkBurst.scale.set(sc, sc, sc);
      this.sparkBurst.rotation.y += dt * 12;
    }

    for (let i = 0; i < this.props.length; i++) {
      const p = this.props[i];
      if (p.broken) {
        p.respawnTimer -= dt;
        // Tumbling rigid-body arc with gravity & bounce
        p.vy -= 21 * dt;
        p.group.position.x += p.vx * dt;
        p.group.position.y += p.vy * dt;
        p.group.position.z += p.vz * dt;
        p.group.rotation.x += p.angVelX * dt;
        p.group.rotation.z += p.angVelZ * dt;

        const gy = groundHeightAt(p.group.position.x, p.group.position.z, 0) + 0.18;
        if (p.group.position.y < gy) {
          p.group.position.y = gy;
          p.vy = -p.vy * 0.28;
          p.vx *= 0.68;
          p.vz *= 0.68;
          p.angVelX *= 0.65;
          p.angVelZ *= 0.65;
        }

        if (p.respawnTimer <= 0 && Math.hypot(vehX - p.homeX, vehZ - p.homeZ) > 45) {
          p.broken = false;
          p.group.position.set(p.homeX, p.homeY, p.homeZ);
          p.group.rotation.set(0, p.homeRotY, 0);
          if (p.lampBulb) {
            (p.lampBulb.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.8;
          }
        }
        continue;
      }

      if (!inVehicle || Math.abs(vehSpeedMs) < 1.2) continue;

      const dx = p.group.position.x - vehX;
      const dz = p.group.position.z - vehZ;
      const hitRad = p.radius + 1.15;
      if (dx * dx + dz * dz < hitRad * hitRad) {
        const imp = computePropImpactKnockdown(
          p.kind,
          vehSpeedMs,
          Math.sin(vehHeading) * (vehSpeedMs >= 0 ? 1 : -1) + dx * 0.2,
          Math.cos(vehHeading) * (vehSpeedMs >= 0 ? 1 : -1) + dz * 0.2
        );
        result = {
          hit: true,
          knockedDown: imp.knockedDown,
          kind: p.kind,
          vehicleDamage: imp.vehicleDamage,
          speedRetention: imp.speedRetention,
        };
        if (imp.knockedDown) {
          p.broken = true;
          p.vx = imp.vx;
          p.vy = imp.vy;
          p.vz = imp.vz;
          p.angVelX = (Math.random() - 0.5) * 9 + 4.5;
          p.angVelZ = (Math.random() - 0.5) * 9;
          p.respawnTimer = 32;
          if (p.lampBulb) {
            (p.lampBulb.material as THREE.MeshStandardMaterial).emissiveIntensity = 0;
          }
          this.sparkBurst.position.set(p.homeX, p.homeY + 1.2, p.homeZ);
          this.sparkBurst.visible = true;
          this.sparkTimer = 0.28;
        }
      }
    }

    return result;
  }
}
