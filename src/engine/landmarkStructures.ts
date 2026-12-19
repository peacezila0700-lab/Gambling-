import * as THREE from 'three';
import type { CityBoxCollider } from './cityCollisions';
import type { SharedWorldMaterials } from './gtaAtmosphere';
import {
  MegaLandmarkDef,
  HomeNeighborhoodPlot,
  canPlaceBuildingFootprint,
  getBaseTerrainHeight,
} from './megaWorldCore';

export interface LandmarkBuildContext {
  group: THREE.Group;
  x0: number;
  z0: number;
  mats: SharedWorldMaterials;
  isSoftwareGl: boolean;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  colliders: CityBoxCollider[];
}

function addBox(
  parent: THREE.Object3D,
  ctx: LandmarkBuildContext,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  px: number,
  py: number,
  pz: number,
  castShadow = true
) {
  const m = new THREE.Mesh(ctx.trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
  m.position.set(px, py, pz);
  m.castShadow = castShadow && !ctx.isSoftwareGl;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addCyl(
  parent: THREE.Object3D,
  ctx: LandmarkBuildContext,
  rt: number,
  rb: number,
  h: number,
  segs: number,
  mat: THREE.Material,
  px: number,
  py: number,
  pz: number,
  rx = 0,
  ry = 0,
  rz = 0
) {
  const m = new THREE.Mesh(ctx.trackGeo(new THREE.CylinderGeometry(rt, rb, h, segs)), mat);
  m.position.set(px, py, pz);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = !ctx.isSoftwareGl;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function findSafeOffset(
  wx: number,
  wz: number,
  halfW: number,
  halfD: number,
  preferred: Array<[number, number]>
): [number, number] {
  for (const [ox, oz] of preferred) {
    if (canPlaceBuildingFootprint(wx + ox, wz + oz, halfW, halfD, 2.5)) {
      return [ox, oz];
    }
  }
  return preferred[0];
}

export function buildMegaLandmarkStructure(
  lm: MegaLandmarkDef,
  ctx: LandmarkBuildContext
): void {
  const by = getBaseTerrainHeight(lm.x, lm.z);
  const lx = lm.x - ctx.x0;
  const lz = lm.z - ctx.z0;

  // Always draw clean drive-up illuminated portal ring + corner bollards at (lm.x, lm.z)
  const accentColor = new THREE.Color(lm.accentHex);
  const accentEmissiveMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 1.25,
      roughness: 0.25,
    })
  );
  const ringGeo = ctx.trackGeo(new THREE.RingGeometry(4.1, 5.0, 28));
  ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, accentEmissiveMat);
  ring.position.set(lx, by + 0.14, lz);
  ctx.group.add(ring);

  // Skip duplicating buildings on home_plot landmarks — those are built from MEGA_HOME_PLOTS below
  if (lm.action === 'home_plot') return;

  const root = new THREE.Group();
  const [ox, oz] = findSafeOffset(lm.x, lm.z, 13, 10, [
    [0, -18],
    [0, 18],
    [-18, 0],
    [18, 0],
  ]);
  const bWorldX = lm.x + ox;
  const bWorldZ = lm.z + oz;
  const bGroundY = getBaseTerrainHeight(bWorldX, bWorldZ);
  root.position.set(bWorldX - ctx.x0, bGroundY, bWorldZ - ctx.z0);
  // Orient front facade toward the portal ring (0, 0)
  root.rotation.y = Math.atan2(-ox, -oz);

  let colHalfW = 11.5;
  let colHalfD = 8.5;

  switch (lm.action) {
    case 'car_dealership': {
      // Luxury Glass Supercar Showroom Pavilion + Rooftop Gold Crown + Display Turntable
      addBox(root, ctx, 24, 0.35, 16, ctx.mats.marbleCivic, 0, 0.17, 0);
      addBox(root, ctx, 21.5, 7.2, 13, ctx.mats.glassTowers[1], 0, 3.7, 0);
      addBox(root, ctx, 23.2, 0.75, 15.2, ctx.mats.darkSteel, 0, 7.6, 0);
      addBox(root, ctx, 18.0, 0.45, 0.6, accentEmissiveMat, 0, 7.9, 7.5);
      for (const px of [-10.6, -3.6, 3.6, 10.6]) {
        addBox(root, ctx, 0.55, 7.5, 0.55, ctx.mats.steelPole, px, 3.75, 6.8);
      }
      // Illuminated showcase display car + rotating plinth out front-left
      addCyl(root, ctx, 3.4, 3.7, 0.42, 20, ctx.mats.marbleCivic, -6.5, 0.52, 8.6);
      addBox(root, ctx, 4.1, 0.78, 1.9, ctx.mats.goldAccent, -6.5, 1.12, 8.6);
      addBox(root, ctx, 2.0, 0.52, 1.6, ctx.mats.glassTowers[0], -6.6, 1.65, 8.6);
      colHalfW = 12;
      colHalfD = 8;
      break;
    }

    case 'garage': {
      // Twin-Bay Dyno Pro Auto Shop + Hydraulic Lift Posts + Neon Cyan Fascia
      addBox(root, ctx, 23, 0.3, 15, ctx.mats.sidewalkConcrete, 0, 0.15, 0);
      addBox(root, ctx, 21, 6.4, 11.5, ctx.mats.concreteWalls[1], 0, 3.3, -1.2);
      addBox(root, ctx, 22.5, 0.9, 13.5, ctx.mats.darkSteel, 0, 6.9, -0.5);
      addBox(root, ctx, 19.5, 0.38, 0.45, accentEmissiveMat, 0, 6.75, 6.35);
      // 2 open service bay portals & hydraulic 2-post lift columns
      for (const bx of [-5.2, 5.2]) {
        addBox(root, ctx, 6.6, 4.6, 0.4, ctx.mats.darkSteel, bx, 2.4, 4.55);
        addBox(root, ctx, 0.35, 3.6, 0.35, accentEmissiveMat, bx - 1.9, 1.9, 7.6);
        addBox(root, ctx, 0.35, 3.6, 0.35, accentEmissiveMat, bx + 1.9, 1.9, 7.6);
      }
      colHalfW = 11.5;
      colHalfD = 7.5;
      break;
    }

    case 'gas_station': {
      // Full Fuel Canopy + 4 Illuminated Pumps + EV Superchargers + Mart Building
      addBox(root, ctx, 24, 0.28, 18, ctx.mats.sidewalkConcrete, 0, 0.14, 0);
      // Fuel Canopy forward (open to drive under from sides!)
      addBox(root, ctx, 18, 0.78, 8.5, ctx.mats.marbleCivic, 0, 5.6, 3.8);
      addBox(root, ctx, 18.2, 0.36, 8.7, accentEmissiveMat, 0, 5.35, 3.8);
      for (const [cx, cz] of [[-6.5, 2.0], [6.5, 2.0], [-6.5, 5.6], [6.5, 5.6]]) {
        addCyl(root, ctx, 0.28, 0.32, 5.4, 10, ctx.mats.steelPole, cx, 2.7, cz);
      }
      for (const px of [-3.4, 0, 3.4]) {
        addBox(root, ctx, 0.9, 1.75, 0.6, ctx.mats.suburbWalls[0], px, 1.0, 3.8);
        addBox(root, ctx, 0.65, 0.55, 0.64, accentEmissiveMat, px, 1.38, 3.8);
      }
      // Mart shop behind canopy (tight collider strictly on shop building!)
      addBox(root, ctx, 16, 4.4, 6.2, ctx.mats.glassTowers[2], 0, 2.35, -5.2);
      addBox(root, ctx, 16.4, 0.5, 6.5, accentEmissiveMat, 0, 4.75, -5.2);
      // Place collider strictly on the rear shop so players can drive under fuel canopy!
      ctx.colliders.push({
        minX: bWorldX - 8.2,
        maxX: bWorldX + 8.2,
        minZ: bWorldZ - 8.5,
        maxZ: bWorldZ - 2.0,
      });
      ctx.group.add(root);
      return;
    }

    case 'bank':
    case 'stock_exchange': {
      // Neoclassical & Glass Financial Headquarters with Gold Spire Crown
      addBox(root, ctx, 24, 0.65, 20, ctx.mats.marbleCivic, 0, 0.32, 0);
      addBox(root, ctx, 20, 9.5, 16, ctx.mats.marbleCivic, 0, 5.1, 0);
      for (let cx = -7.5; cx <= 7.5; cx += 3.0) {
        addCyl(root, ctx, 0.45, 0.52, 8.6, 12, ctx.mats.artDecoLimestone, cx, 4.9, 8.3);
      }
      addBox(root, ctx, 15.5, 22, 12.5, ctx.mats.glassTowers[lm.action === 'bank' ? 2 : 0], 0, 20.5, 0);
      addBox(root, ctx, 16.2, 0.7, 13.2, accentEmissiveMat, 0, 31.8, 0);
      addCyl(root, ctx, 0.2, 2.2, 9.5, 8, ctx.mats.goldAccent, 0, 36.5, 0);
      colHalfW = 11.5;
      colHalfD = 9.5;
      break;
    }

    case 'hospital': {
      // International Medical Center + Porte-Cochère + Red Cross Emblem + Rooftop Helipad
      const crossMat = ctx.trackMat(
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.9, roughness: 0.3 })
      );
      addBox(root, ctx, 24, 0.4, 18, ctx.mats.marbleCivic, 0, 0.2, 0);
      addBox(root, ctx, 22, 14, 14, ctx.mats.marbleCivic, 0, 7.2, -1);
      addBox(root, ctx, 20.5, 1.8, 14.3, ctx.mats.glassTowers[0], 0, 5.5, -1);
      addBox(root, ctx, 20.5, 1.8, 14.3, ctx.mats.glassTowers[0], 0, 9.5, -1);
      // Glowing Red Cross on Front Facade
      addBox(root, ctx, 1.2, 4.2, 0.35, crossMat, 0, 10.6, 6.2);
      addBox(root, ctx, 4.2, 1.2, 0.35, crossMat, 0, 10.6, 6.2);
      // Rooftop Helipad circle
      addCyl(root, ctx, 4.6, 4.6, 0.3, 20, ctx.mats.darkSteel, 0, 14.35, -1);
      addBox(root, ctx, 10, 0.45, 5.5, ctx.mats.marbleCivic, 0, 4.1, 7.4);
      colHalfW = 11.5;
      colHalfD = 8.5;
      break;
    }

    case 'job_center':
    case 'real_estate': {
      // Cantilevered Architectural Plaza Tower & Corporate Lobby
      addBox(root, ctx, 22, 0.4, 18, ctx.mats.marbleCivic, 0, 0.2, 0);
      addBox(root, ctx, 18, 22, 14, ctx.mats.glassTowers[lm.action === 'job_center' ? 1 : 3], 0, 11.2, 0);
      addBox(root, ctx, 20.5, 1.1, 15.8, ctx.mats.darkSteel, 0, 4.8, 0);
      addBox(root, ctx, 19.0, 0.5, 14.6, accentEmissiveMat, 0, 22.4, 0);
      colHalfW = 10.5;
      colHalfD = 8.5;
      break;
    }

    case 'casino': {
      // Grand Marina Club & Casino — Opulent Emerald & Gold Palace + Roman Colonnade + Fountain Plaza
      addBox(root, ctx, 30, 0.5, 24, ctx.mats.marbleCivic, 0, 0.25, 0);
      addBox(root, ctx, 26, 9.5, 18, ctx.mats.artDecoLimestone, 0, 5.0, -1);
      addBox(root, ctx, 18, 22, 13, ctx.mats.glassTowers[2], 0, 20.5, -1);
      addBox(root, ctx, 19.2, 1.1, 14.2, ctx.mats.goldAccent, 0, 31.8, -1);
      addCyl(root, ctx, 0.3, 4.5, 8.0, 12, ctx.mats.goldAccent, 0, 36.2, -1);
      // Grand Illuminated Gold Porte-Cochère + 6 Corinthian Gold Columns
      addBox(root, ctx, 16, 0.9, 6.2, ctx.mats.goldAccent, 0, 6.8, 9.8);
      addBox(root, ctx, 14.5, 0.45, 0.5, accentEmissiveMat, 0, 7.1, 12.95);
      for (const cx of [-6.4, -3.8, -1.2, 1.2, 3.8, 6.4]) {
        addCyl(root, ctx, 0.38, 0.44, 6.4, 12, ctx.mats.goldAccent, cx, 3.4, 11.4);
      }
      colHalfW = 14.5;
      colHalfD = 11.0;
      break;
    }

    case 'airport': {
      // North International Airport: Terminal Concourse + Tall ATC Control Tower + Tarmac Apron & Parked Jetliner
      addBox(root, ctx, 68, 0.3, 46, ctx.mats.asphaltCity, 0, 0.15, -14);
      // Terminal concourse building
      addBox(root, ctx, 42, 8.5, 16, ctx.mats.glassTowers[0], -4, 4.4, -18);
      addBox(root, ctx, 44, 0.8, 18, ctx.mats.marbleCivic, -4, 9.0, -18);
      addBox(root, ctx, 38, 0.4, 0.5, accentEmissiveMat, -4, 9.1, -9);
      // Towering Air Traffic Control (ATC) Tower
      addCyl(root, ctx, 2.6, 3.4, 28, 12, ctx.mats.marbleCivic, 24, 14.0, -18);
      addCyl(root, ctx, 5.4, 3.2, 4.4, 12, ctx.mats.glassTowers[0], 24, 29.8, -18);
      addCyl(root, ctx, 5.8, 5.8, 0.6, 12, accentEmissiveMat, 24, 32.3, -18);
      // Parked Widebody Airliner silhouette on tarmac apron
      addCyl(root, ctx, 1.65, 1.65, 18, 14, ctx.mats.marbleCivic, -12, 2.4, 2, Math.PI / 2, 0, 0);
      addBox(root, ctx, 19, 0.32, 3.4, ctx.mats.marbleCivic, -12, 2.1, 2);
      addBox(root, ctx, 0.45, 4.6, 3.2, accentEmissiveMat, -12, 5.0, -6.5);
      ctx.colliders.push({
        minX: bWorldX - 25,
        maxX: bWorldX + 27,
        minZ: bWorldZ - 27,
        maxZ: bWorldZ - 9,
      });
      ctx.group.add(root);
      return;
    }

    case 'racetrack': {
      // Grand Circuit Start/Finish Gantry Bridge + Tiered Spectator Grandstand + FIA Red/White Curbs
      addBox(root, ctx, 28, 0.25, 36, ctx.mats.asphaltHighway, 0, 0.12, -10);
      // FIA Start/Finish overhead timing gantry
      addBox(root, ctx, 1.4, 8.2, 1.4, ctx.mats.darkSteel, -11.5, 4.1, 4);
      addBox(root, ctx, 1.4, 8.2, 1.4, ctx.mats.darkSteel, 11.5, 4.1, 4);
      addBox(root, ctx, 24.4, 2.1, 1.6, ctx.mats.darkSteel, 0, 7.6, 4);
      addBox(root, ctx, 18.0, 0.65, 1.75, accentEmissiveMat, 0, 7.6, 4);
      // Tiered Grandstand overlooking circuit
      for (let tier = 0; tier < 4; tier++) {
        addBox(root, ctx, 32, 1.2, 3.2, ctx.mats.concreteWalls[tier % 2], 0, 0.8 + tier * 1.25, -16 - tier * 2.8);
      }
      addBox(root, ctx, 33, 0.55, 13.5, ctx.mats.awningMats[0], 0, 8.4, -20);
      colHalfW = 16;
      colHalfD = 6;
      ctx.colliders.push({
        minX: bWorldX - colHalfW,
        maxX: bWorldX + colHalfW,
        minZ: bWorldZ - 26,
        maxZ: bWorldZ - 14,
      });
      ctx.group.add(root);
      return;
    }
  }

  ctx.group.add(root);
  ctx.colliders.push({
    minX: bWorldX - colHalfW,
    maxX: bWorldX + colHalfW,
    minZ: bWorldZ - colHalfD,
    maxZ: bWorldZ + colHalfD,
  });
}

export function buildHomePlotExterior(
  hp: HomeNeighborhoodPlot,
  ctx: LandmarkBuildContext
): void {
  const by = getBaseTerrainHeight(hp.x, hp.z);
  const root = new THREE.Group();
  // Offset residence cleanly back from teleport arrival coordinates (hp.x, hp.z)
  const [ox, oz] = findSafeOffset(hp.x, hp.z, 12, 10, [
    [0, -16],
    [0, 16],
    [-16, 0],
    [16, 0],
  ]);
  const bWorldX = hp.x + ox;
  const bWorldZ = hp.z + oz;
  const bGroundY = getBaseTerrainHeight(bWorldX, bWorldZ);
  root.position.set(bWorldX - ctx.x0, bGroundY, bWorldZ - ctx.z0);
  root.rotation.y = Math.atan2(-ox, -oz);

  // Illuminated home arrival pad at (hp.x, hp.z)
  const homeBeaconMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 1.1 })
  );
  const ringGeo = ctx.trackGeo(new THREE.RingGeometry(3.4, 4.2, 24));
  ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, homeBeaconMat);
  ring.position.set(hp.x - ctx.x0, by + 0.14, hp.z - ctx.z0);
  ctx.group.add(ring);

  if (hp.tier === 'condo') {
    addBox(root, ctx, 20, 0.4, 18, ctx.mats.marbleCivic, 0, 0.2, 0);
    addBox(root, ctx, 15, 36, 13, ctx.mats.glassTowers[1], 0, 18, 0);
    addBox(root, ctx, 16.5, 0.7, 14.5, ctx.mats.goldAccent, 0, 36.2, 0);
    addBox(root, ctx, 11, 0.5, 4.8, ctx.mats.marbleCivic, 0, 4.2, 8.2);
  } else {
    addBox(root, ctx, 24, 0.25, 20, ctx.mats.parkGrass, 0, 0.12, 0);
    addBox(root, ctx, 15, 6.8, 11, ctx.mats.suburbWalls[0], -1, 3.5, 0);
    addBox(root, ctx, 6.5, 3.2, 7.5, ctx.mats.concreteWalls[1], 8.2, 1.7, 1.5);
    const roofGeo = ctx.trackGeo(new THREE.ConeGeometry(11.4, 3.0, 4));
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, ctx.mats.roofTiles[0]);
    roof.position.set(-1, 8.4, 0);
    roof.castShadow = !ctx.isSoftwareGl;
    root.add(roof);
    if (hp.tier === 'pool_villa' || hp.tier === 'hillside_mansion') {
      addBox(root, ctx, 9.0, 0.26, 4.8, ctx.mats.fountainWater, 3.2, 0.25, 7.2);
    }
  }

  ctx.group.add(root);
  ctx.colliders.push({
    minX: bWorldX - 10.5,
    maxX: bWorldX + 10.5,
    minZ: bWorldZ - 8.5,
    maxZ: bWorldZ + 8.5,
  });
}
