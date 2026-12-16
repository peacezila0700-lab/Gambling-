import * as THREE from 'three';
import { CityBoxCollider } from './cityCollisions';
import { InteriorBounds, InteriorHotspot, InteriorSpotAction } from './interiorScene';
import { ResourceTracker } from './playerController';

export type PublicVenueInteriorKind = 'hotel_lobby' | 'hospital_lobby' | 'shop_interior';

/**
 * Walkable 3D Architectural Public Venue Interiors:
 * - 5-Star Grand Siam Hotel Lobby (marble atrium, golden reception, chandelier, lounge sofas, elevators, animated concierge)
 * - Bangkok International Hospital Lobby (sterile bright atrium, glowing red cross, nurse triage desk, waiting benches)
 * - 7-24 Siam Convenience Store (lit product aisles, glowing beverage chillers, checkout counter, animated clerk)
 */
export class VenueInteriorBuilder {
  public readonly root = new THREE.Group();
  public bounds: InteriorBounds = { minX: -9, maxX: 9, minZ: -8, maxZ: 8, spawnX: 0, spawnZ: 5.5 };
  public hotspots: InteriorHotspot[] = [];
  public colliders: CityBoxCollider[] = [];
  public activeKind: PublicVenueInteriorKind | null = null;

  private ownedGeos: THREE.BufferGeometry[] = [];
  private ownedMats: THREE.Material[] = [];
  private animatedNpcArms: THREE.Object3D[] = [];
  private animatedSlidingDoors: Array<{ left: THREE.Mesh; right: THREE.Mesh; baseX: number; z: number }> = [];
  private tracker: ResourceTracker;

  constructor() {
    this.tracker = {
      trackGeo: <T extends THREE.BufferGeometry>(g: T): T => {
        this.ownedGeos.push(g);
        return g;
      },
      trackMat: <T extends THREE.Material>(m: T): T => {
        this.ownedMats.push(m);
        return m;
      },
    };
    this.root.visible = false;
  }

  public dispose() {
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.ownedGeos.forEach((g) => g.dispose());
    this.ownedGeos = [];
    this.ownedMats.forEach((m) => m.dispose());
    this.ownedMats = [];
    this.hotspots = [];
    this.colliders = [];
    this.animatedNpcArms = [];
    this.animatedSlidingDoors = [];
    this.activeKind = null;
  }

  public rebuild(kind: PublicVenueInteriorKind) {
    if (this.activeKind === kind && this.root.children.length > 0) return;
    this.dispose();
    this.activeKind = kind;
    const t = this.tracker;

    const isHotel = kind === 'hotel_lobby';
    const isHospital = kind === 'hospital_lobby';

    const roomW = isHotel ? 24 : isHospital ? 22 : 16;
    const roomD = isHotel ? 20 : isHospital ? 18 : 14;
    const wallH = isHotel ? 6.2 : isHospital ? 4.8 : 3.9;

    this.bounds = {
      minX: -roomW / 2 + 1.0,
      maxX: roomW / 2 - 1.0,
      minZ: -roomD / 2 + 1.0,
      maxZ: roomD / 2 - 1.0,
      spawnX: 0,
      spawnZ: roomD / 2 - 2.6,
    };

    // Floor & Walls palette tailored to each building
    const floorColor = isHotel ? 0x1e2536 : isHospital ? 0xe2e8f0 : 0xdbeafe;
    const wallColor = isHotel ? 0x262030 : isHospital ? 0xf8fafc : 0xf1f5f9;
    const accentHex = isHotel ? 0xf59e0b : isHospital ? 0xe11d48 : 0x16a34a;

    const floorMat = t.trackMat(
      new THREE.MeshStandardMaterial({ color: floorColor, roughness: isHotel ? 0.18 : 0.35, metalness: isHotel ? 0.25 : 0.08 })
    );
    const wallMat = t.trackMat(new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.65 }));
    const accentMat = t.trackMat(
      new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.75, roughness: 0.3 })
    );
    const darkWoodMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.45 }));
    const marbleMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.18, metalness: 0.15 }));
    const glassDoorMat = t.trackMat(
      new THREE.MeshPhysicalMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.45, roughness: 0.1 })
    );

    const floor = new THREE.Mesh(t.trackGeo(new THREE.PlaneGeometry(roomW, roomD)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.root.add(floor);

    const backWall = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(roomW, wallH, 0.35)), wallMat);
    backWall.position.set(0, wallH / 2, -roomD / 2);
    const leftWall = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.35, wallH, roomD)), wallMat);
    leftWall.position.set(-roomW / 2, wallH / 2, 0);
    const rightWall = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.35, wallH, roomD)), wallMat);
    rightWall.position.set(roomW / 2, wallH / 2, 0);
    this.root.add(backWall, leftWall, rightWall);

    // Warm Architectural Interior Lights
    const mainLight = new THREE.PointLight(isHotel ? 0xfef3c7 : 0xffffff, 2.8, roomW * 1.9);
    mainLight.position.set(0, wallH - 0.6, 0);
    const frontLight = new THREE.PointLight(isHotel ? 0xfde68a : 0xbae6fd, 1.4, roomW * 1.4);
    frontLight.position.set(0, wallH - 1.0, roomD * 0.25);
    this.root.add(mainLight, frontLight);

    // Automatic Sliding Glass Exit Doors on Front Wall (+Z)
    const doorZ = roomD / 2 - 0.25;
    const doorLeafGeo = t.trackGeo(new THREE.BoxGeometry(1.45, 2.75, 0.08));
    const doorLeft = new THREE.Mesh(doorLeafGeo, glassDoorMat);
    doorLeft.position.set(-0.74, 1.38, doorZ);
    const doorRight = new THREE.Mesh(doorLeafGeo, glassDoorMat);
    doorRight.position.set(0.74, 1.38, doorZ);
    const doorHeader = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(3.6, 0.35, 0.28)), accentMat);
    doorHeader.position.set(0, 2.95, doorZ);
    this.root.add(doorLeft, doorRight, doorHeader);
    this.animatedSlidingDoors.push({ left: doorLeft, right: doorRight, baseX: 0.74, z: doorZ });

    const addStaffNpc = (x: number, z: number, uniformHex: number) => {
      const npc = new THREE.Group();
      npc.position.set(x, 0, z);
      const skin = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xe8be9e, roughness: 0.55 }));
      const cloth = t.trackMat(new THREE.MeshStandardMaterial({ color: uniformHex, roughness: 0.55 }));
      const torso = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.22, 0.2, 0.62, 12)), cloth);
      torso.position.y = 1.15;
      const head = new THREE.Mesh(t.trackGeo(new THREE.SphereGeometry(0.17, 12, 10)), skin);
      head.position.y = 1.66;
      const armR = new THREE.Group();
      armR.position.set(0.28, 1.36, 0);
      const armMesh = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.06, 0.05, 0.42, 8)), cloth);
      armMesh.position.y = -0.18;
      armR.add(armMesh);
      npc.add(torso, head, armR);
      this.root.add(npc);
      this.animatedNpcArms.push(armR);
    };

    if (isHotel) {
      // 5-STAR GRAND SIAM HOTEL LOBBY
      // Grand Crystal Chandelier
      const chand = new THREE.Group();
      chand.position.set(0, wallH - 1.2, -1);
      const ring1 = new THREE.Mesh(t.trackGeo(new THREE.TorusGeometry(2.1, 0.08, 8, 24)), accentMat);
      ring1.rotation.x = Math.PI / 2;
      const ring2 = new THREE.Mesh(t.trackGeo(new THREE.TorusGeometry(1.2, 0.07, 8, 20)), accentMat);
      ring2.rotation.x = Math.PI / 2;
      ring2.position.y = -0.55;
      chand.add(ring1, ring2);
      this.root.add(chand);

      // Gold & Marble Reception Concierge Desk (Back Center)
      const desk = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(6.8, 1.18, 1.4)), darkWoodMat);
      desk.position.set(0, 0.59, -5.2);
      const deskTop = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(7.0, 0.14, 1.55)), marbleMat);
      deskTop.position.set(0, 1.22, -5.2);
      const goldLogo = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(4.2, 1.1, 0.14)), accentMat);
      goldLogo.position.set(0, 3.6, -roomD / 2 + 0.25);
      this.root.add(desk, deskTop, goldLogo);
      this.colliders.push({ minX: -3.5, maxX: 3.5, minZ: -6.0, maxZ: -4.4 });
      addStaffNpc(-1.2, -6.2, 0x1e293b);
      addStaffNpc(1.2, -6.2, 0xb45309);

      // Velvet VIP Lounge Sofas & Coffee Tables (Left & Right)
      const velvetMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.8 }));
      for (const sx of [-7.2, 7.2]) {
        const sofa = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.2, 0.85, 4.4)), velvetMat);
        sofa.position.set(sx, 0.43, 0.5);
        const tbl = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.3, 0.45, 2.2)), marbleMat);
        tbl.position.set(sx > 0 ? sx - 2.2 : sx + 2.2, 0.23, 0.5);
        this.root.add(sofa, tbl);
        this.colliders.push({ minX: sx - 1.2, maxX: sx + 1.2, minZ: -1.8, maxZ: 2.8 });
      }

      // Twin VIP Gold Elevator Doors (Right Back)
      const elevFrame = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(3.2, 3.1, 0.3)), accentMat);
      elevFrame.position.set(7.6, 1.55, -roomD / 2 + 0.28);
      this.root.add(elevFrame);

      this.hotspots.push(
        { action: 'reception', labelTh: '🏨 เคาน์เตอร์เช็กอิน 5 ดาว · พักฟื้นเต็ม 100% (฿1,500)', x: 0, z: -3.4, radius: 3.0 },
        { action: 'fridge', labelTh: '🍽️ สั่งอาหารห้องอาหารรูฟท็อป 5 ดาว', x: -6.0, z: 0.5, radius: 3.0 },
        { action: 'door', labelTh: '🚪 ออกประตูอัตโนมัติสู่เมือง 3D', x: 0, z: roomD / 2 - 1.5, radius: 2.6 }
      );
    } else if (isHospital) {
      // BANGKOK INTERNATIONAL HOSPITAL LOBBY
      // Glowing Medical Red Cross Backdrop
      const crossV = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.65, 2.4, 0.14)), accentMat);
      crossV.position.set(0, 3.2, -roomD / 2 + 0.24);
      const crossH = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(2.4, 0.65, 0.14)), accentMat);
      crossH.position.set(0, 3.2, -roomD / 2 + 0.24);
      this.root.add(crossV, crossH);

      // Triage Nurse Counter
      const counter = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(6.4, 1.15, 1.3)), marbleMat);
      counter.position.set(0, 0.58, -4.6);
      const stripe = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(6.45, 0.16, 1.34)), accentMat);
      stripe.position.set(0, 0.95, -4.6);
      this.root.add(counter, stripe);
      this.colliders.push({ minX: -3.3, maxX: 3.3, minZ: -5.3, maxZ: -3.9 });
      addStaffNpc(0, -5.6, 0xf8fafc);

      // Waiting Area Benches
      const benchMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.55 }));
      for (const sx of [-6.4, 6.4]) {
        const bench = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.6, 0.72, 4.2)), benchMat);
        bench.position.set(sx, 0.36, 0.6);
        this.root.add(bench);
        this.colliders.push({ minX: sx - 0.9, maxX: sx + 0.9, minZ: -1.6, maxZ: 2.8 });
      }

      this.hotspots.push(
        { action: 'nurse_desk', labelTh: '🏥 เคาน์เตอร์พยาบาล · รักษาบาดเจ็บ/ตรวจสุขภาพ', x: 0, z: -2.8, radius: 3.2 },
        { action: 'door', labelTh: '🚪 ออกประตูอัตโนมัติสู่เมือง 3D', x: 0, z: roomD / 2 - 1.5, radius: 2.6 }
      );
    } else {
      // 7-24 SIAM CONVENIENCE STORE
      // Checkout Cashier Counter (Left Front)
      const counter = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(4.4, 1.05, 1.1)), marbleMat);
      counter.position.set(-4.2, 0.53, 1.6);
      const greenBand = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(4.44, 0.22, 1.14)), accentMat);
      greenBand.position.set(-4.2, 0.9, 1.6);
      this.root.add(counter, greenBand);
      this.colliders.push({ minX: -6.5, maxX: -1.9, minZ: 1.0, maxZ: 2.2 });
      addStaffNpc(-4.2, 0.6, 0x16a34a);

      // Stocked Product Shelving Aisles
      const shelfMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 }));
      const packColors = [0xf97316, 0x38bdf8, 0xfacc15, 0xef4444];
      for (let a = 0; a < 2; a++) {
        const ax = 1.6 + a * 3.6;
        const shelf = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.0, 2.0, 6.2)), shelfMat);
        shelf.position.set(ax, 1.0, -1.2);
        this.root.add(shelf);
        this.colliders.push({ minX: ax - 0.6, maxX: ax + 0.6, minZ: -4.4, maxZ: 2.0 });
        for (let p = 0; p < 4; p++) {
          const itemMat = t.trackMat(new THREE.MeshStandardMaterial({ color: packColors[(a + p) % 4], roughness: 0.4 }));
          const pack = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(1.06, 0.32, 1.1)), itemMat);
          pack.position.set(ax, 0.6 + p * 0.42, -3.2 + p * 1.4);
          this.root.add(pack);
        }
      }

      // Glowing Beverage Chiller Wall along Back Wall
      const chillerMat = t.trackMat(
        new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.85, roughness: 0.15 })
      );
      const chiller = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(roomW - 2.4, 2.5, 0.55)), chillerMat);
      chiller.position.set(0, 1.25, -roomD / 2 + 0.5);
      this.root.add(chiller);

      this.hotspots.push(
        { action: 'cashier', labelTh: '🏪 เคาน์เตอร์ 7-24 · ซื้อข้าวกล่อง & เครื่องดื่ม', x: -3.2, z: 3.1, radius: 3.0 },
        { action: 'fridge', labelTh: '🥤 ตู้แช่เครื่องดื่ม 7-24 · เลือกซื้อน้ำ/ขนม', x: 0, z: -roomD / 2 + 2.2, radius: 3.0 },
        { action: 'door', labelTh: '🚪 ออกประตูอัตโนมัติ 7-24 สู่เมือง 3D', x: 0, z: roomD / 2 - 1.5, radius: 2.6 }
      );
    }
  }

  public update(dt: number, nowSec: number, playerX: number, playerZ: number) {
    if (!this.root.visible) return;
    // Gentle receptionist / clerk idle wave
    for (let i = 0; i < this.animatedNpcArms.length; i++) {
      this.animatedNpcArms[i].rotation.x = -0.35 + Math.sin(nowSec * 2.4 + i) * 0.18;
    }
    // Smooth automatic sliding exit glass doors when player approaches
    for (const d of this.animatedSlidingDoors) {
      const dist = Math.hypot(playerX, playerZ - d.z);
      const openFrac = dist < 4.0 ? 1 : 0;
      const targetOffset = d.baseX + openFrac * 1.25;
      d.left.position.x = THREE.MathUtils.damp(d.left.position.x, -targetOffset, 8, dt);
      d.right.position.x = THREE.MathUtils.damp(d.right.position.x, targetOffset, 8, dt);
    }
  }

  public findNearbySpot(x: number, z: number): InteriorHotspot | null {
    let best: InteriorHotspot | null = null;
    let bestD = Infinity;
    for (const h of this.hotspots) {
      const d = Math.hypot(x - h.x, z - h.z);
      if (d <= h.radius && d < bestD) {
        bestD = d;
        best = h;
      }
    }
    return best;
  }
}

export function isVenueSpotAction(action: InteriorSpotAction): boolean {
  return action === 'reception' || action === 'nurse_desk' || action === 'cashier';
}
