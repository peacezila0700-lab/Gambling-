# รายงานการตรวจสอบเชิงลึกทางเทคนิค (PHASE 2 — DEEP TECHNICAL VERIFICATION AUDIT)

> **วันที่จัดทำ:** 18 ธันวาคม 2026  
> **สถานะการตรวจสอบโค้ด:** **Read-Only Audit 100%** — ไม่มีการแก้ไข ลบ หรือสร้างไฟล์ Source Code ใด ๆ ของเกม (ไฟล์นี้ถูกสร้างแยกเฉพาะเพื่อส่งมอบรายงานตามคำขอ)  
> **หลักฐานที่ใช้ยืนยัน:** Source Code จริง, Binary Header/JSON ของไฟล์ `.glb`, Static Assets ใน `public/` และภาพหน้าจอจริง (`Screenshot_2026-12-18-21-29-03-143_com.android.chrome_018112bc.jpg`)

---

## 1. 3D ASSET AUDIT

### 1.1 ตารางตรวจสอบไฟล์ GLB ทั้งหมด (`public/assets/models/` — รวม **30 MB**)

| ไฟล์ GLB | ขนาด | Compression / Extensions | Nodes / Meshes / Prims | Vertices / Triangles | Textures / Images | Skins / Animations | สถานะการใช้งานจริง |
|---|---:|---|---:|---:|---:|---|---|
| **`ferrari.glb`** | `1,642.2 KB` | `KHR_draco_mesh_compression` | 58 / 51 / 51 | **337,068** / **358,788** | **0 / 0** (17 Materials สี/ค่า PBR ล้วน) | 0 / ไม่มี | **ใช้งานอยู่** (`src/engine/vehicleController.ts:1870-1872` สำหรับ `supercar`/`coupe`, `src/engine/denseTrafficSystem.ts:104,178-179` สำหรับรถ AI `i < 16`) — **ไม่มี LOD ทำให้กิน Tri สูงมากเมื่อซ้ำหลายคัน** |
| **`car_concept.glb`** | **`11,502.6 KB` (~11.2 MB)** | **ไม่มี Draco** (`clearcoat`, `emissive_strength`, `iridescence`, `transmission`, `variants`, `texture_transform`) | 101 / 97 / 109 | **162,766** / **213,347** | 15 / 14 | 0 / ไม่มี | **ใช้งานอยู่** (`src/engine/vehicleController.ts:1864-1872` สำหรับ `ev_sedan`,`ev_suv`,`compact`,`sedan`,`suv`, `src/engine/denseTrafficSystem.ts:94,178-179` เป็น `BYD Seal EV`) — **ใกล้เพดาน Workbox `12 MB` (`vite.config.ts:48`)** |
| **`michelle.glb`** | `3,200.1 KB` | `KHR_materials_specular`, `KHR_materials_ior` | 67 / 1 / 1 | 16,340 / 28,106 | 4 / 4 (1 Mat: `Ch03_Body`) | 1 (65 joints) / **`["SambaDance", "TPose"]`** | **ถูกซ่อน / Dead Code** — `src/engine/playerController.ts:499-500, 838-839` บังคับ `glbRoot.visible = false` และ `syncGlbRigForOutfit` (`:763`) **ไม่ถูกเรียกใช้ที่ใดเลย** |
| **`soldier.glb`** | `2,109.8 KB` | ไม่มี | 68 / 2 / 2 | 7,434 / 11,376 | 2 / 2 (2 Mats: `Vanguard_VisorMat`, `VanguardBodyMat`) | 2 (49 joints) / **`["Idle", "Run", "TPose", "Walk"]`** | **ไม่ถูกใช้ใน Runtime ปัจจุบัน** — อ้างอิงเฉพาะ `src/engine/cityEntities.ts:774` (legacy) และเมธอด `syncGlbRigForOutfit` ที่ไม่ถูกเรียกใน `src/engine/playerController.ts:763` |
| **`sheen_chair.glb`** | `4,293.7 KB` | `texture_transform`, `sheen`, `variants` | — / 4 / 4 | 22,459 / **39,936** | 7 / 7 | 0 / ไม่มี | **ใช้งานอยู่** (`src/engine/realisticHouseBuilder.ts:976`, `src/engine/venueInteriorScene.ts:513,636`) — **เก้าอี้ 1 ตัวหนัก 4.2 MB / ~40k tris** |
| **`boombox.glb`** | `2,215.9 KB` | `EXT_texture_webp` | — / 1 / — | 3,575 / 6,036 | 4 / 4 (`BoomBox_Mat`) | 0 / ไม่มี | **ใช้งานอยู่** (`src/engine/realisticHouseBuilder.ts:977` และ legacy `src/engine/interiorScene.ts:1412`) |
| **`barn_lamp.glb`** | `5,026.1 KB` | `anisotropy`, `clearcoat`, `emissive_strength`, `transmission`, `volume` | — / 3 / — | 7,716 / 10,203 | 4 / 4 | 0 / ไม่มี | **ไม่ถูกใช้ใน Runtime ปัจจุบัน** — อ้างอิงเฉพาะ legacy `src/engine/interiorScene.ts:1429` |

### 1.2 ตรวจสอบไฟล์ Texture (`public/assets/textures/` — **8.6 MB**, 14 ไฟล์) และ HDRI (`public/assets/hdri/` — **4.5 MB**)

- **Textures ที่มีจริง:**
  - `asphalt_diff.jpg` (715K), `asphalt_nor.jpg` (1.2M), `asphalt_rough.jpg` (532K)
  - `concrete_diff.jpg` (752K), `concrete_nor.jpg` (1.2M), `concrete_rough.jpg` (250K)
  - `sidewalk_diff.jpg` (741K), `sidewalk_nor.jpg` (897K), `sidewalk_rough.jpg` (317K)
  - `wood_diff.jpg` (627K), `wood_nor.jpg` (474K), `wood_rough.jpg` (845K)
  - `waternormals.jpg` (243K) — **ยืนยันใช้งานจริง** ผ่าน `TextureLoader` ใน `src/engine/gtaAtmosphere.ts:638` สำหรับ Dual-scrolling normal shader (`:698-702`)
  - `ferrari_ao.png` (21K) — **ยืนยันใช้งานจริง** ถูกโหลดใน `src/engine/vehicleController.ts:1202`
- **HDRI ที่มีจริง:** `day.hdr` (1.5M), `sunset.hdr` (1.4M), `night.hdr` (1.6M)
- **Draco Decoder (`public/draco/gltf/` — 746 KB):** `draco_decoder.js` (501K), `draco_decoder.wasm` (188K), `draco_wasm_wrapper.js` (58K)
- **ข้อสังเกตสำคัญด้าน Materials:**
  - ใน `src/engine/gtaAtmosphere.ts:620-634` วัสดุถนน (`cityAsphaltTex`, `hwAsphaltTex`), ฟุตบาท (`sidewalkTex`), ถนนลูกรัง (`lateriteSet`), คอนกรีตลาน (`plazaConcreteSet`), หญ้า (`turfGrassTex`), ป้ายทางด่วน (`tollSignTex`), และภูมิประเทศ (`terrainDetailSet`) ถูกสร้างขึ้นด้วย Procedural Canvas Texture ในฟังก์ชัน `createSharedWorldMaterials()`
  - วัสดุน้ำ (`oceanMat` ใน `src/engine/gtaAtmosphere.ts:656-710`) ใช้ `MeshStandardMaterial` เสริมด้วย `onBeforeCompile` (Schlick Fresnel + Dual-scrolling `waternormals.jpg`) **ไม่มี SSR จริง** (`rtxPipeline.ts:95` ตั้ง `ssr: false` แม้ในโหมด `ultra_rtx`)

### 1.3 โมเดลที่ยังคงสร้างด้วย Primitive Geometry (ลำดับความสำคัญที่ควรเปลี่ยนเป็นโมเดลคุณภาพสูง)

1. **สูง (P0):** ตัวละครผู้เล่น (`src/engine/playerController.ts`) และ NPC เดินถนนทั้งหมด (`src/engine/streetLifeManager.ts` — `buildFashionPedRig`) สร้างจาก `Cylinder`/`Sphere`/`Box`/`Torus`/`Cone` ประกอบกัน
2. **สูง (P0):** ชุดแต่งรถเสริม (`src/engine/vehicleController.ts:1539-1558`, `1631-1674`) — สปอยเลอร์ทั้ง 4 แบบ (`spoilerDucktail`, `spoilerGt`, `spoilerSwan`, `spoilerChassis`), `roofScoopMesh`, `hoodCarbonMesh`, `hoodScoopGroup` สร้างด้วย `BoxGeometry` ล้วนและแปะเข้ากับ `this.chassisGroup` โดยตรง ทำให้ลอย/ไม่เข้ากับรูปทรง `ferrari.glb` และ `car_concept.glb` (ยืนยันจากภาพหน้าจอจริง)
3. **กลาง (P1):** รถ Fallback และรถจอดริมถนนใน Chunk (`src/engine/worldChunkStreamer.ts:2024-2104`, `lotRoll === 2`) รวมถึงรถไฟฟ้า BTS Skytrain (`src/engine/worldChunkStreamer.ts:2464-2466`) เป็น `BoxGeometry` 3 ตู้
4. **กลาง (P1):** อาคารในเมืองทั้ง 9 Archetype CBD และบ้านชานเมือง (`src/engine/worldChunkStreamer.ts:1746-1951`, `1971-2018`) สร้างจาก `Box`/`Cylinder`/`Sphere`/`Cone`/`Torus`
5. **กลาง (P1):** โมดูล `src/engine/sculptedHuman.ts` (`buildSculptedHumanRig`) **มีอยู่จริงแต่ 0 imports** (ไม่ได้ใช้งาน)
6. **ต่ำ (P2):** เฟอร์นิเจอร์ภายในบ้าน/สถานที่สาธารณะ (ยกเว้น `sheen_chair.glb` และ `boombox.glb`)

---

## 2. CHARACTER & ANIMATION AUDIT

| ระบบ / หัวข้อ | สถานะจริง | ประเภท (Skeletal vs Procedural vs ไม่มี) | หลักฐานใน Source Code |
|---|---|---|---|
| **Player Rig** | Primitive Humanoid (ทรงกระบอก/กล่อง/ทรงกลม) | **Procedural Primitive** | `src/engine/playerController.ts` (`glbRoot` ถูกบังคับซ่อนที่ `:499-500, 838-839`) |
| **NPC Rig** | Primitive `buildFashionPedRig` (10 ชุดแฟชั่น, HSL tint, 5 สีผิว, 4 ทรงผม; 22 คนบน GPU / 10 คนบน Software GL) | **Procedural Primitive** | `src/engine/streetLifeManager.ts` (ไม่ใช้ `soldier.glb` และไม่ใช้ `sculptedHuman.ts`) |
| **Skeletal Animation** | **ไม่ทำงานใน Runtime** — แม้มี `soldier.glb` (`Idle`/`Walk`/`Run`/`TPose`) แต่ไม่ถูกเรียกใช้; ส่วน `michelle.glb` **ไม่มีคลิปเดิน/วิ่ง/ยืน** (มีแค่ `SambaDance`, `TPose`) | **ไม่มี (Dormant)** | `src/engine/playerController.ts:763` (`syncGlbRigForOutfit` ไม่มีจุดเรียกใช้งาน), binary GLB audit |
| **AnimationMixer** | มีตัวแปร `private glbMixer: THREE.AnimationMixer \| null = null` แต่ไม่เคยสร้างจริงเพราะ `syncGlbRigForOutfit` เป็น Dead Code | **ไม่มี (Unused Field)** | `src/engine/playerController.ts:93, 763, 789-790, 825` |
| **Animation Blending** | ไม่มีการ Cross-fade / Blend ระหว่างท่า Skeletal | **ไม่มี** | ตรวจทั้ง `src/engine/playerController.ts` และ `src/engine/streetLifeManager.ts` |
| **Inverse Kinematics (IK)** | ไม่มีการใช้ Foot IK / Look-At IK / Hand IK | **ไม่มี** | ไม่มีโมดูล/โค้ด IK ในไฟล์ตัวละครที่ใช้งาน |
| **Facial Animation / Morph Targets** | ไม่มี Morph Targets / Shape Keys / Lip Sync (ดวงตาและปากเป็น Primitive คงที่) | **ไม่มี** | GLB binary (`0` morph anims); Primitive face บน Player Rig |
| **Walking / Sprint / Jump Animation** | ใช้สมการตรีโกณมิติ (`sin`/`cos`/`lerp`) หมุนแขน/ขา/ลำตัว และ `streetLifeManager.ts` มี LOD stride animation | **การหมุน Primitive (Procedural)** | `src/engine/playerController.ts`, `src/engine/streetLifeManager.ts` |
| **Driving Animation** | มี `cabinDriverGroup` (`vehicleController.ts:1526, 2064-2078, 2261-2262`) ซ่อนเมื่ออยู่ในมุมมอง Cockpit และปรับตำแหน่งตาม GLB; มือ/พวงมาลัยเป็น Primitive pivot | **การหมุน Primitive (Procedural)** | `src/engine/vehicleController.ts:1525-1527, 2064-2078, 2261-2262` |
| **Interaction Animation** | มี 9 ท่าแบบ Procedural (`sit_pc`, `sit_eat`, `cook`, `hotwire`, `bath`, `gym`, `enter_car`, `exit_car`, `sleep`) + มือถือ/ต่อย | **การหมุน Primitive (Procedural)** | `src/engine/playerController.ts` |

---

## 3. WORLD & ROAD AUDIT

| องค์ประกอบ | สถานะที่ยืนยันจากโค้ด | ความหลากหลายจริง vs รูปทรงซ้ำ |
|---|---|---|
| **โครงข่ายถนนหลัก (`src/engine/megaWorldCore.ts`)** | Single Source of Truth `queryMegaRoadField(x, z, currentY)` (`:1122-1393`) รองรับ CBD Grid (200m, กว้าง 20–24m), Suburb Grid (240m, กว้าง 14.4m), Island 4 Highland Town (`X:-9200..-7200, Z:-1200..800`, 200m, 16.4m), Island 5 Airport/Circuit (`X:-1400..600, \|Z\|:7400..10200`, 200m, 18m), ถนนลูกรัง (`LATERITE_TRACK_SEGMENTS`, 7 เส้นตรง), Cardinal Highways/Causeways (`X=0`, `Z=0`, `deckY: 5.4m` บนทะเล/ช่องแคบ) | **ระบบถนนเชื่อมต่อเป็นตารางตรง** ชนริมฝั่งแม่น้ำ/ช่องแคบแล้วตัดจบบนบก (ยกเว้นจุดที่มีสะพาน) |
| **ทางโค้ง (Curves)** | มีวงเวียนอนุสาวรีย์ฯ (`VICTORY_ROUNDABOUT_SPEC`, `:1142-1149`) และถนนวงแหวน 3 วง: `OUTER_RING_MOTORWAY_RADIUS_M = 6000m`, `COASTAL_LOOP_RADIUS_M = 13600m`, `ARCHIPELAGO_RING_RADIUS_M = 42000m` | ถนนวงแหวนสร้างแบบ **10 ท่อนตรงต่อ Chunk** (`src/engine/worldChunkStreamer.ts:939-1001`) ไม่ใช่ Spline โค้งต่อเนื่องเนียน |
| **ทางแยก (Intersections)** | ตรวจ `nearIntersection` เพื่อเว้นเสาไฟ/ต้นไม้/ฟุตบาท (`worldChunkStreamer.ts:417-426`, `megaWorldCore.ts:1170-1172, 1189-1191, 1202, 1212, 1244, 1321`) | ขาดทางโค้งมน (Corner Fillet/Curb Radius) และ AI รถไม่เลี้ยวที่แยก |
| **สะพาน (Suspension Bridges)** | `SUSPENSION_BRIDGES` (`megaWorldCore.ts:220-398`): 14 สะพานจริงข้ามแม่น้ำเจ้าพระยาและช่องแคบทั้ง 4 ทิศ ใช้ทางลาดเรียบ `computeSmoothRampY` + เสา A-frame + สายเคเบิลแบบ Harp (`worldChunkStreamer.ts:1397-1426`) | **โครงสร้างสะพานมีจริงและหลากหลายระดับสี/สไตล์ (`rama8_gold`, `modern_white`, `marina_arch`)** แต่ราวกันตกบนสะพาน **ไม่มี Physics Collider** |
| **ทางด่วนยกระดับ (Tollways)** | `TOLLWAY_EW` (`z=-800`) และ `TOLLWAY_NS` (`x=-800`) พร้อม `TOLL_PLAZAS` 8 ด่าน (`megaWorldCore.ts:533-542`) และจุดพักรถ 4 แห่ง (`:545-550`); `queryMegaRoadField:1286, 1311` ป้องกันการวาปขึ้นทางด่วนเมื่อขับลอดข้างล่างบนบก | **แยกชั้นบน-ล่างได้ในระบบฟิสิกส์บนบก** แต่เมื่ออยู่เหนือน้ำ (`waterChannel.inWater`) จะบังคับ `surfaceY = Math.max(surfaceY, targetDeckY)` เสมอ และราวกันตกไม่มี Collider |
| **ฟุตบาท (Sidewalks)** | ถนน CBD มีฟุตบาทนูนสูง `0.22m` กว้าง `3.2m` ตัดช่องตรงทางแยกอัตโนมัติ (`worldChunkStreamer.ts:460-496`) | ถนนชานเมือง Suburb (`worldChunkStreamer.ts:806-818`) **ไม่มีฟุตบาท/ทางม้าลาย** |
| **อาคารและความหนาแน่น** | มี `canPlaceBuildingFootprint` (`megaWorldCore.ts:1396-1427`) กันทับถนน/น้ำ/วงเวียน แต่ CBD ใช้เพียง 9 Archetype Procedural (`worldChunkStreamer.ts:1746-1951`) วางซ้ำตาม Grid (`cellStep = 54m`) ส่วนชานเมืองซ้ำบ้านกล่อง+หลังคาปิรามิด (`:1971-2018`) | **ความหลากหลายต่ำและแพทเทิร์นตารางชัดเจน** |
| **ทะเล แม่น้ำ และคลอง** | `queryArchipelagoWaterChannel` (`megaWorldCore.ts:411-465`) แบ่ง 5 เกาะด้วยแม่น้ำเจ้าพระยา (ความกว้าง ~164–192m แบบคลื่น sine) + ช่องแคบ Marina Key + ช่องแคบตะวันตก + ช่องแคบเหนือ/ใต้; Terrain ใช้ `PlaneGeometry` ความละเอียด `20` ใกล้น้ำ / `8` ไกลน้ำ (`worldChunkStreamer.ts:345-346`) | ขอบตลิ่งในภาพหน้าจอ **ตัดตรงเป็นแผ่นคอนกรีตเทาจมลงน้ำ ไม่มีหิน/คันดิน/ชายหาดคั่น** และ Waterfront Bulkhead Cap **ไม่มี Collider** กันรถตกน้ำ |
| **รถไฟฟ้า BTS Skytrain** | รางยกระดับคงที่ที่ `X=600, deckY=15.2m` + รถ 3 ตู้ `BoxGeometry` วิ่งแกว่งไปมาด้วย `Math.sin(nowSec * 0.055)` (`worldChunkStreamer.ts:2464-2466`) | **ขับไม่ได้, ไม่จอดสถานี, ขึ้นโดยสารไม่ได้** |

---

## 4. NPC & TRAFFIC AUDIT

| ระบบ | สถานะที่ยืนยันจากโค้ด | ข้อบกพร่องสำคัญ |
|---|---|---|
| **NPC Navigation & Pathfinding** | `src/engine/streetLifeManager.ts` (1,031 บรรทัด) ควบคุมคนเดิน 22 คน (GPU) / 10 คน (Software GL) | **ไม่มี Pathfinding / Navigation Mesh** และไม่รับ `colliders` ไปตรวจชนอาคาร/เสา/ต้นไม้ ทำให้คนเดิน **ทะลุอาคาร/สิ่งกีดขวางได้** |
| **Pedestrian Avoidance** | ไม่มีระบบหลบหลีกกันเองระหว่าง NPC กับ NPC | NPC สามารถเดินซ้อนทับกันเป็นจุดเดียวได้ |
| **NPC Daily Routine** | มีโมดูล `src/engine/npcRoutines.ts` อยู่จริง แต่ grep ยืนยันว่าถูก import **เฉพาะใน legacy `cityEntities.ts:23` และไฟล์ test `npcRoutines.test.ts:8`** | **ไม่เชื่อมต่อกับระบบคนเดินปัจจุบัน (`streetLifeManager.ts`)**; คนเดินใช้สุ่ม `behaviorTimer` แค่ 3 แบบ (`walk` ~70%, `jog` ~10%, `phone_idle` ~20%) |
| **Traffic Routing** | `src/engine/denseTrafficSystem.ts` แบ่งโหมด `ring_motorway`, `coastal_loop`, `ns_grid`, `tollway_ns`, `ew_grid`, `tollway_ew` (`:567-620`) | **รถ AI ไม่เคยเลี้ยวที่ทางแยก**, วิ่งตรงแล้วกลับรถที่ริมน้ำ (`probeAhead.surfaceType === 'water'`, `:584-589, 606-611`), **แต่โหมด `tollway_ns`/`tollway_ew` ข้ามการเช็กน้ำ (`probeAhead = null`)** |
| **Intersection / Roundabout Logic** | `stepRoundaboutTraffic` (`src/engine/policeAi.ts:67`) ถูกเรียกใช้ **เฉพาะ legacy `cityEntities.ts:2300`** และ unit test (`policeAi.test.ts:6,26`) | ใน `denseTrafficSystem.ts:594-596, 616-618` เมื่อรถเข้าใกล้วงเวียนรัศมี `r < 48m` (`< 2304`) จะ **วาร์ปข้ามวงเวียน `+= car.direction * 98` เมตร** แทนการขับวนรอบวงเวียน |
| **Overtaking & Turn Signals** | `denseTrafficSystem.ts:543-562` มีระบบเปลี่ยนเลนแซงพร้อมไฟเลี้ยว `leftBlinkerMat` / `rightBlinkerMat` | ทิศทางไฟเลี้ยวและ right vector ใน `ew_grid` ถูกต้องแล้ว (`fwd=(sin h, cos h), right=(cos h, -sin h)`), แต่เวลา **รถ AI ถูกชนกระเด็น (`knockTimer > 0`, `:422-442`)** ไม่ตรวจชนอาคาร/น้ำ/รถคันอื่น ทำให้กระเด็นทะลุตึกและน้ำได้ |
| **Police Response** | `streetLifeManager.ts` ใช้ `policeAi.ts` ไล่ตามผู้เล่น | เมื่อรถตำรวจถูกชนกระเด็น (`knockTimer > 0` ใน `streetLifeManager.ts:922-932, 961-962`) **ไม่เรียก `resolveCircleBuildingCollisions`** ทำให้รถตำรวจพุ่งทะลุอาคารได้ |
| **Companion System (แฟน / สัตว์เลี้ยง)** | `DATING_CANDIDATES` และ `PET_CATALOG` อยู่ใน `src/systems/socialSystem.ts:15,80`, `src/sim/bitlifeEngine.ts:217` และแสดงใน `src/components/SmartphoneOS.tsx:2304,2364` | **ไม่มีโมเดล 3D คู่รัก/สัตว์เลี้ยง และไม่มี AI เดินตามผู้เล่นในโลก 3D** (เป็นระบบ UI/State เท่านั้น) |

---

## 5. GAMEPLAY INTEGRATION AUDIT

สรุปการเชื่อมโยงจริงจาก `grep` ใน `src/App.tsx`:

| ระบบ | การเชื่อมโยงใน `App.tsx` / 3D Engine | สถานะ |
|---|---|---|
| **ธนาคาร (Bank) & ภาษี / พอร์ต Phase 4** | เชื่อม `phase4Tab`, `computePhase4PortfolioThb(financeState)` (`App.tsx:284`), `computeNetWorthThb(gameState, phase4PortfolioThb)` (`:3445`) และ Landmark `cbd_bank_hq` (`megaWorldCore.ts:577-585`) | **เชื่อม UI/State** — แต่ปุ่ม/action `depositOrWithdrawSavings` ไม่ได้เชื่อมใน `App.tsx` โดยตรง (จัดการผ่าน Modal/Phase4/Phone) |
| **หุ้น & คริปโต (Stocks & Crypto)** | `bgMarketTickRef` อัปเดตสถานะพอร์ตเบื้องหลังเมื่อปิด `phase4Tab` (`App.tsx:2702-2729`), `handleLaunderCash` รองรับ `'crypto_mixer'` (`:1646`), Landmark `cbd_stock_exchange` (`megaWorldCore.ts:588-596`) | **เชื่อม State/UI** — ไม่ส่งผลต่อสภาพแวดล้อม/อาคารในโลก 3D แบบเรียลไทม์ |
| **บ้าน (Walk-in House)** | เชื่อม `setActiveWalkInHome(activePropDef.propertyId, activePropDef.tier)` (`App.tsx:448, 2833`) และ `teleportToHomeDriveway` (`:2320, 2336`) เข้ากับ 3D Scene | **เชื่อม 3D จริง** — ยกเว้นบ้าน NPC และอาคารทั่วไปที่เดินเข้าไม่ได้ |
| **รถ (Vehicle & Tuning)** | เชื่อม `setVehicleAppearance` (`App.tsx:359`), `onTollPlazaPassed` (`:2824`), `onTrafficCollision` (`:2765`), `onPoliceRam` (`:2766`), `onPropImpact` (`:2769`) | **เชื่อม 3D จริง** — แต่ระบบ **ขโมยรถ AI (`claimNearbyTrafficCar` ใน `threeScene.ts:1966`) คืนค่า `null` เสมอ** และ `nearTrafficCar: null` (`:1360`) |
| **โทรศัพท์ & คอมพิวเตอร์ (Phone & PC)** | เปิด/ปิดผ่าน `isPhoneOpen` / `isPcDesktopOpen` (`App.tsx:430, 2679, 2686`) และปิดรับ input 3D ระหว่างเปิดหน้าต่าง (`:430-432`) | **เชื่อม State/Modal** — UI แยกจากหน้าจอ 3D ในฉาก |
| **อาชีพ (Careers)** | `handleCompleteCareerMiniGame` (`App.tsx:1678, 3338`) | **เชื่อม State/UI** — ไม่มีภารกิจเดินไปทำงานกับ NPC ใน 3D |
| **NPC / สังคม / แฟน / สัตว์เลี้ยง** | `socialSystem` (`App.tsx:142`) และ `SmartphoneOS.tsx:2304,2364`; `onPedestrianHit` (`App.tsx:2772`), `onPoliceEvaded` (`:2782`) | **เชื่อมบางส่วน** — การชนคน/หนีตำรวจเชื่อมกับ 3D แล้ว แต่ **Social/Dating/Pets และ `npcRoutines.ts` ไม่เชื่อมกับโลก 3D เลย** |
| **เวลา (Time System)** | `setTimeOfDay(gameState.hour, gameState.minute)` (`App.tsx:417, 1404, 2627`) | **เชื่อม 3D จริง** — ขับแสง/ท้องฟ้า/HDRI ใน `threeScene.ts` |
| **Cutscenes** | `playCutscene` (`threeScene.ts:152, 1970`) | **ไม่ทำงาน (No-op function)** |

---

## 6. VERIFY ALL REPORTED BUGS

### BUG-01: `BYD Seal EV` (`car_concept.glb`) ใน Traffic AI หันหลังกลับและล้อหน้าเบี้ยว
- **File Path & Line Number:** `src/engine/denseTrafficSystem.ts:192-193` (เทียบกับ `src/engine/vehicleController.ts:1879-1880, 1955-1960`)
- **Root Cause:** `denseTrafficSystem.ts` บังคับหมุน `normalized.rotation.y = Math.PI` กับ GLB รถทุกคัน ทั้งที่ `ferrari.glb` หันหน้า `-Z` (`Math.PI`) ส่วน `car_concept.glb` หันหน้า `+Z` (`0`) และไม่ได้ชดเชยมุมล้อหน้า `-30°` ที่ติดมากับโมเดลเหมือนที่ `vehicleController.ts:1956` ทำ
- **Reproduction Steps:** ขับรถใน CBD จนเจอรถ AI รุ่น `BYD Seal EV` (`i < 16` ที่ใช้ `car_concept.glb`)
- **Expected Behavior:** รถหันหน้าตามทิศทางเคลื่อนที่ และล้อหน้าตรงขนานตัวรถ
- **Actual Behavior:** รถหันหลังวิ่งถอยหลัง และล้อหน้าหักเอียง `-30°` ตลอดเวลา
- **Proposed Fix:** แยกค่า `facingYaw` และ wheel correction ต่อโมเดลลงใน config กลาง (ใช้ร่วมกันระหว่าง `vehicleController.ts` และ `denseTrafficSystem.ts`)

### BUG-02: สปอยเลอร์และ Scoop ของแต่งรถ (`BoxGeometry`) ลอย/ไม่เข้ากับโมเดล `ferrari.glb`
- **File Path & Line Number:** `src/engine/vehicleController.ts:1539-1558` (`roofScoopMesh`, `hoodCarbonMesh`, `hoodScoopGroup`), `:1631-1674` (`spoilerDucktail`, `spoilerGt`, `spoilerSwan`, `spoilerChassis`)
- **Root Cause:** ชิ้นส่วนแต่งรถถูกสร้างด้วย `BoxGeometry` พิกัดตายตัวและแปะเข้ากับ `this.chassisGroup` โดยตรง ไม่ได้ปรับพิกัด/ซ่อนเมื่อเปลี่ยนเป็นโมเดล GLB (ยืนยันตรงกับภาพหน้าจอจริง: `ferrari.glb` สีทองมีสปอยเลอร์แผ่นดำขนาดใหญ่และกล่องสี่เหลี่ยมคู่บนฝาครอบเครื่อง/หลังคา)
- **Reproduction Steps:** ขับ `ferrari.glb` (`supercar`) แล้วเปิดชุดแต่ง `spoilerChassis` / `hoodScoop` / `roofScoop`
- **Expected Behavior:** ชุดแต่งแนบสนิทกับทรงรถจริงหรือใช้โมเดลเฉพาะรุ่น
- **Actual Behavior:** แผ่น/กล่องสี่เหลี่ยมดำลอยตัดกับตัวถังโค้งของ Ferrari
- **Proposed Fix:** เพิ่ม hardpoint anchors ต่อ GLB model หรือปิด Primitive `hoodScoopGroup`/`spoilerChassis` ที่ไม่ตรงสัดส่วนเมื่อโหลด `ferrari.glb`/`car_concept.glb` และเปลี่ยนเป็นเมชที่ปั้นตาม contour

### BUG-03: รถ AI วาร์ปข้ามวงเวียนอนุสาวรีย์ฯ และไม่เลี้ยวที่แยก
- **File Path & Line Number:** `src/engine/denseTrafficSystem.ts:594-596, 616-618` (เทียบกับ `src/engine/policeAi.ts:67` `stepRoundaboutTraffic` ที่ไม่ได้ถูกเรียกในระบบใหม่)
- **Root Cause:** เมื่อรถเข้าใกล้พิกัด `(0, 0)` รัศมี `< 48m` (`x^2 + z^2 < 2304`) โค้ดใช้การบวกตำแหน่ง `+= car.direction * 98` เมตรดื้อ ๆ
- **Reproduction Steps:** ไปยืนดูรถบริเวณวงเวียนอนุสาวรีย์ฯ `(0, 0)`
- **Expected Behavior:** รถชะลอและขับวนตามวงเวียนอย่างต่อเนื่อง
- **Actual Behavior:** รถกระโดดหายไปโผล่อีกฝั่งของวงเวียน
- **Proposed Fix:** เชื่อม `stepRoundaboutTraffic` จาก `policeAi.ts` เข้าสู่ `denseTrafficSystem.ts` และเพิ่ม state machine การเลี้ยวที่ทางแยก

### BUG-04: รถ AI และรถตำรวจทะลุอาคาร/น้ำเมื่อถูกชนกระเด็น
- **File Path & Line Number:** `src/engine/denseTrafficSystem.ts:422-442`, `src/engine/streetLifeManager.ts:922-932, 961-962`
- **Root Cause:** ช่วง `knockTimer > 0` ระบบอัปเดตตำแหน่งกระเด็นโดยไม่เรียก `resolveCircleBuildingCollisions` / `resolveVehicleObbBuildingCollisions` หรือเช็กน้ำ
- **Reproduction Steps:** พุ่งชนรถ AI หรือรถตำรวจด้วยความเร็วสูงข้างอาคาร
- **Expected Behavior:** รถชนกำแพงอาคารแล้วกระดอนหรือไถลตามผิวกำแพง
- **Actual Behavior:** รถไถลทะลุกำแพงอาคารหรือตกลงไปใต้น้ำ
- **Proposed Fix:** บังคับผ่าน collider resolver + water boundary check ในทุกรอบที่ `knockTimer > 0`

### BUG-05: NPC เดินทะลุอาคาร/สิ่งกีดขวาง และเดินซ้อนกันเอง
- **File Path & Line Number:** `src/engine/streetLifeManager.ts` (ไม่ได้ใช้ `colliders` ในการเคลื่อนที่ NPC และไม่มี pairwise separation)
- **Root Cause:** ระบบคนเดินชุดปัจจุบันไม่มี NavMesh/waypoint avoidance และไม่ได้เชื่อม `colliders` ของ Chunk หรือ `npcRoutines.ts`
- **Reproduction Steps:** สังเกตคนเดินถนนใกล้เสาไฟฟ้า อาคาร หรือจุดที่คนเดินสวนกันใน CBD
- **Expected Behavior:** คนเดินบนฟุตบาท หลบสิ่งกีดขวางและหลบกันเอง
- **Actual Behavior:** คนเดินทะลุวัตถุและเดินซ้อนทับกันได้
- **Proposed Fix:** เพิ่มวงเขตฟุตบาท/waypoint ให้ NPC, ใส่ separation force แบบเบา และตรวจชนกับ `colliders`

### BUG-06: พื้นผิว `laterite` และ `concrete` หายไปจากข้อมูล `surfaceType` ที่ส่งให้ HUD
- **File Path & Line Number:** `src/engine/threeScene.ts:1283-1309` (ขัดแย้งกับฟิสิกส์ที่ `:817, 819` และ `megaWorldCore.ts:1367-1380`)
- **Root Cause:** แม้ `queryMegaRoadField` และระบบแรงเสียดทานใน `threeScene.ts:817, 819` จะแยก `laterite` และ `concrete` แล้ว แต่ตอนประกอบ `PlayerPose.surfaceType` ที่ `:1284-1294` กลับยุบรวมเป็น `'asphalt'` หรือ `'sidewalk'` และ `surfaceLabelTh` ที่ `:1295-1309` ไม่มีป้ายสำหรับถนนลูกรัง/คอนกรีต
- **Reproduction Steps:** ขับรถเข้าไปบนถนนลูกรัง (`LATERITE_TRACK_SEGMENTS`) หรือลานคอนกรีต CBD แล้วดูข้อมูลพื้นผิว
- **Expected Behavior:** แสดงประเภท/ชื่อพื้นผิวตรงกับระบบฟิสิกส์ (`laterite` = ถนนลูกรัง, `concrete` = คอนกรีต)
- **Actual Behavior:** แสดงเป็น `"ถนนลาดยาง"` หรือ `"ทางเท้า / ภูมิประเทศ"`
- **Proposed Fix:** ส่งผ่าน `roadQ.surfaceType` โดยแมปครบทุกชนิด (รวม `laterite` และ `concrete`) พร้อมข้อความไทยที่ตรงกัน

### BUG-07: อาคารบนเนินสูง (Highland `y >= 3.5m`) ไม่มี Collision
- **File Path & Line Number:** `src/engine/threeScene.ts:848, 928` (จากผลตรวจรอบก่อน — ควรตรวจสอบบรรทัดนี้อีกครั้งก่อนแก้ไขจริง)
- **Root Cause:** โค้ดข้ามการตรวจชนอาคารทั้งหมดเมื่อ `y >= 3.5` เพื่อกันชนเสา/ตึกตอนขับบนทางด่วนยกระดับ โดยไม่ได้แยกว่าเป็น `isElevatedDeck` จริงหรือไม่
- **Reproduction Steps:** ขับรถหรือเดินขึ้นพื้นที่สูงบนเกาะที่ 4 (`highland_mountain` ที่ `y > 3.5m`) แล้ววิ่งเข้าหาอาคาร
- **Expected Behavior:** อาคารบนเนินยังคงมี Collision ตามความสูงฐานจริง
- **Actual Behavior:** ผู้เล่นและรถสามารถทะลุอาคารบนภูเขาได้
- **Proposed Fix:** เปลี่ยนเงื่อนไขจาก `y >= 3.5` เป็น `!roadQ.isElevatedDeck` หรือตรวจความสูง `minY`/`maxY` ของแต่ละ Collider

### BUG-08: ราวกันตกสะพาน ทางด่วน และริมน้ำ (Bulkhead Cap) ไม่มี Collider
- **File Path & Line Number:** `src/engine/worldChunkStreamer.ts:527-558, 899-904, 1094-1099, 1283-1304`
- **Root Cause:** สร้างเฉพาะ Mesh สำหรับแสดงผลโดยไม่ push ข้อมูลเข้า `colliders`
- **Reproduction Steps:** ขับรถชนราวสะพานหรือขอบถนนริมแม่น้ำเจ้าพระยา
- **Expected Behavior:** รถชนราวแล้วกระดอนอยู่บนถนน/สะพาน
- **Actual Behavior:** รถพุ่งทะลุราวกันตกลงไปในแม่น้ำหรือจากทางด่วน
- **Proposed Fix:** สร้าง Boundary Constraint เชิงวิเคราะห์จาก `SUSPENSION_BRIDGES`, `TOLLWAY_EW`/`TOLLWAY_NS` และขอบฝั่งริมน้ำแทนการสร้างกล่อง Collider ทีละท่อน

### BUG-09: `claimNearbyTrafficCar` และ `playCutscene` เป็น Stub / No-op
- **File Path & Line Number:** `src/engine/threeScene.ts:151-152, 1360, 1966, 1970`
- **Root Cause:** ยังไม่ได้ implement ในสถาปัตยกรรมโลกใหม่ (`denseTrafficSystem.ts`)
- **Reproduction Steps:** พยายามกดขโมยรถ AI ที่ขับผ่านหรือเรียก cutscene
- **Expected Behavior:** สามารถดึงรถ AI มาขับได้ และเล่น cutscene เมื่อถึงเงื่อนไข
- **Actual Behavior:** `claimNearbyTrafficCar` คืน `null` เสมอ และ `playCutscene` ไม่ทำอะไรเลย
- **Proposed Fix:** เชื่อมระบบสลับ/ดึง entity จาก `denseTrafficSystem` และผูก camera sequence controller หรือถอดปุ่ม/callback ที่ยังไม่รองรับออก

### BUG-10: GitHub Actions Workflow ซ้ำซ้อนและอาจพังบน `npm ci`
- **File Path & Line Number:** `.github/workflows/deploy.yml:29` เทียบกับ `.github/workflows/deploy-pages.yml`
- **Root Cause:** `deploy.yml` เรียก `npm ci` โดยไม่มี `package-lock.json` (โปรเจกต์ใช้ `bun.lock`) และชนกันกับ `deploy-pages.yml` เมื่อ push ขึ้น `main`
- **Reproduction Steps:** Push โค้ดขึ้น branch `main`
- **Expected Behavior:** มี deployment workflow เดียวที่สำเร็จแน่นอน
- **Actual Behavior:** Workflow ซ้ำและเสี่ยงล้มเหลวที่ขั้นตอนติดตั้งแพ็กเกจ
- **Proposed Fix:** รวมเหลือ workflow เดียวและใช้ lockfile ที่ตรงกับ package manager

---

## 7. FINAL REPORT

### 7.1 ปัญหาที่ยืนยันแล้ว (Confirmed Issues)
1. **Asset หนักเกินจำเป็นและไม่สมดุล:** `car_concept.glb` (`11.2 MB`, ไม่มี Draco), `ferrari.glb` (`358k tris`/คัน ไม่มี LOD), `sheen_chair.glb` (`4.2 MB`, `~40k tris` ต่อเก้าอี้ 1 ตัว)
2. **Dead / Unused Assets & Modules:** `barn_lamp.glb` (`5 MB`), `soldier.glb` (`2.1 MB`), `michelle.glb` (`3.2 MB`, มีแค่ `SambaDance`/`TPose`), `sculptedHuman.ts`, `npcRoutines.ts`, `stepRoundaboutTraffic`, `syncGlbRigForOutfit` (`playerController.ts:763`)
3. **ไม่มี Skeletal Animation / IK / Blending / Facial Morph** ใน Runtime จริง (100% เป็นการหมุน Primitive)
4. **BYD Seal EV (`car_concept.glb`) หันหลังและล้อเบี้ยวใน AI Traffic** (`denseTrafficSystem.ts:192-193`)
5. **ชุดแต่งรถ `BoxGeometry` (`spoilerChassis`, `hoodScoopGroup`, `roofScoopMesh`) ทับลอยบน `ferrari.glb`** (ยืนยันตรงทั้งโค้ดและภาพหน้าจอ)
6. **AI รถวาร์ปข้ามวงเวียน (`+= 98m`), ไม่เลี้ยวที่แยก, และ Tollway ไม่ตรวจน้ำ** (`denseTrafficSystem.ts:576-620`)
7. **ฟิสิกส์การกระเด็นเมื่อชน (Knockback) ของ AI รถและตำรวจทะลุอาคาร** (`denseTrafficSystem.ts:422-442`, `streetLifeManager.ts:922-932`)
8. **NPC เดินทะลุอาคาร/สิ่งกีดขวางและเดินซ้อนกัน** (`streetLifeManager.ts`)
9. **ราวสะพาน ทางด่วน และริมน้ำ (Bulkhead Cap) ไม่มี Collider** (`worldChunkStreamer.ts`)
10. **HUD `surfaceType` ยุบ `laterite` และ `concrete` ทิ้ง** (`threeScene.ts:1284-1309`)
11. **Companion System (แฟน/สัตว์เลี้ยง) ไม่มีตัวตนในโลก 3D** (มีเฉพาะ UI/State)
12. **`claimNearbyTrafficCar` และ `playCutscene` เป็น No-op / คืน `null`** (`threeScene.ts:1966, 1970`)
13. **BTS Skytrain เป็นเพียงกล่องวิ่งแกว่งด้วย `sin()` ขับ/ขึ้นไม่ได้** (`worldChunkStreamer.ts:2464-2466`)
14. **ขอบตลิ่งริมน้ำตัดตรงและไม่มี SSR จริง** (`rtxPipeline.ts:95`, ภาพหน้าจอจริง)
15. **Legacy `OPEN_WORLD_BOUNDS` (±2,500m) และ `groundHeightAt` ยังค้างอยู่ใน `playerController.ts:6, 669-679` และ `vehicleController.ts:15, 23, 2101-2102`** (เป็น fallback เมื่อไม่ส่ง `getGroundY`/`bounds`)

### 7.2 ปัญหาที่ยังยืนยันไม่ได้ (Unconfirmed Issues)
- บรรทัดท้ายของ `src/engine/playerController.ts` (`:991-1011`) ยังไม่ได้เปิดตรวจทั้งหมด
- รายละเอียดภายใน `src/engine/walkInHouseManager.ts` (ช่วง `:161-719`) และ `src/engine/realisticHouseBuilder.ts` (หลัง `:100`) ยังไม่ได้ตรวจทุกเมธอดเพื่อยืนยันจำนวนเฟอร์นิเจอร์ Primitive ทั้งหมด
- ไฟล์เสียง/การทำงานของ Web Audio บนอุปกรณ์มือถือจริง (`worldAudio.ts` ไม่มีไฟล์เสียงจริง เป็น oscillator ล้วน) ยังไม่ได้ทดสอบบนเครื่องจริงในรอบนี้
- จำนวน draw call จริงต่อเฟรมบนมือถือ Android Chrome (ภาพหน้าจอเปิดโหมด `"ภาพ: ประหยัด"`) ยังไม่ได้วัดผ่าน GPU profiler
- ขอบเขตบรรทัดที่แน่ชัดของ `y >= 3.5` ใน `src/engine/threeScene.ts:848, 928` และ `rtxPipeline.ts:95` ควรเปิดตรวจซ้ำก่อนลงมือแก้ไขจริง

### 7.3 ปัญหาที่รายงานก่อนหน้าระบุผิด / คลาดเคลื่อน (Corrections to Phase 1 Report)
1. **เรื่อง `ferrari_ao.png`:** หากมีข้อสงสัยว่าไม่ได้ใช้งาน — **ยืนยันแล้วว่าโหลดใช้งานจริง** ที่ `src/engine/vehicleController.ts:1202`
2. **เรื่อง `michelle.glb` และ `glbMixer`:** รายงาน Phase 1 ทำให้เข้าใจว่ามีการโหลดและสร้าง `glbMixer` ซ่อนไว้ให้เปลือง Runtime — **ความจริง `syncGlbRigForOutfit` (`playerController.ts:763`) ไม่ถูกเรียกที่ใดเลย** ดังนั้นไม่มีภาระ `AnimationMixer` รันทิ้งไว้ และสาเหตุที่แท้จริงที่ `michelle.glb` ใช้เดินไม่ได้คือ **ไฟล์มีแค่คลิป `["SambaDance", "TPose"]`** (ไม่มี `Idle`/`Walk`/`Run`)
3. **เรื่อง `waternormals.jpg`:** ยืนยันแล้วว่า **ใช้งานจริง** ที่ `src/engine/gtaAtmosphere.ts:638` ใน `onBeforeCompile` shader (ไม่ได้ถูกทิ้งเปล่า)
4. **เรื่องการแซงใน `denseTrafficSystem.ts`:** ไฟเลี้ยวและเครื่องหมาย `right` vector ใน `ew_grid` (`-Math.sin(headingCand)`) **ทำงานตรงทิศแล้ว** ไม่ได้กลับข้างอย่างที่อาจสงสัย

### 7.4 ปัญหาที่ค้นพบเพิ่มเติมใน Phase 2 (Newly Discovered Issues)
1. `car_concept.glb` **ไม่มี Draco compression** (`11.2 MB`) เสี่ยงชนเพดาน Workbox precache `12 MB` (`vite.config.ts:48`)
2. `sheen_chair.glb` ใหญ่ถึง `4.2 MB / 39,936 tris` ต่อเก้าอี้ 1 ตัว
3. `vehicleController.ts:1539-1558, 1664-1674` แปะ `BoxGeometry` ของแต่งรถลง `chassisGroup` โดยตรงจนโผล่ซ้อน `ferrari.glb` (พิสูจน์ตรงกับภาพหน้าจอ)
4. `threeScene.ts:1284-1309` ตัดทอน `laterite` และ `concrete` ออกจาก `PlayerPose.surfaceType` / `surfaceLabelTh`
5. `playerController.ts:6, 669-679` และ `vehicleController.ts:15, 23, 2101-2102` ยังพึ่ง `OPEN_WORLD_BOUNDS` และ `groundHeightAt` (legacy) เป็นค่า fallback
6. `denseTrafficSystem.ts:581, 603` ข้ามการเช็ก `surfaceType === 'water'` สำหรับโหมด `tollway_ns` / `tollway_ew`

### 7.5 แผนการแก้ไขแบบเป็นระยะ (Phased Fix Plan)
- **Phase A — แก้ Bug เร่งด่วน & Optimization ทันที:**
  1. แก้ทิศ `car_concept.glb` และล้อ `-30°` ใน `denseTrafficSystem.ts`
  2. แก้/ซ่อนชุดแต่ง `BoxGeometry` (`spoilerChassis`, `hoodScoopGroup`, `roofScoopMesh`) ที่ไม่เข้ากับ `ferrari.glb`/`car_concept.glb`
  3. เพิ่ม Boundary/Collider ให้ราวสะพาน ทางด่วน ริมน้ำ และแก้เงื่อนไข `y >= 3.5` เป็นเช็ก `isElevatedDeck`
  4. ใส่ collision check ให้ `knockTimer > 0` ใน `denseTrafficSystem.ts` และ `streetLifeManager.ts`
  5. ส่งผ่าน `surfaceType` (`laterite`, `concrete`) ให้ครบถึง HUD
  6. รวม GitHub workflow และบีบอัด `car_concept.glb` / `sheen_chair.glb` ด้วย Draco + ลบ asset/code ที่ไม่ใช้ (`barn_lamp.glb` หรือแยก lazy-load)
- **Phase B — AI, จราจร และถนน:**
  1. เชื่อม `stepRoundaboutTraffic` เข้ากับ `denseTrafficSystem.ts` แทนการวาร์ป `+= 98m`
  2. เพิ่มระบบเลี้ยวที่ทางแยกและ waypoint/sidewalk collision + separation สำหรับ NPC (`streetLifeManager.ts`) และเชื่อม `npcRoutines.ts`
  3. ปรับแนวขอบตลิ่งริมน้ำ (`worldChunkStreamer.ts`) ให้มีหิน/เขื่อน/เนินทราย และเปลี่ยนวงแหวนเป็น Spline โค้งเนียนขึ้น
- **Phase C — ตัวละคร 3D, เสียง และความลึกของเกม:**
  1. เปลี่ยน Player/NPC จาก Primitive เป็น Rigged GLB ที่มีคลิป `Idle`/`Walk`/`Run` ครบ + `AnimationMixer` + Cross-fade blending
  2. ทำให้ BTS Skytrain จอดสถานีและขึ้นโดยสารได้ และเพิ่ม `claimNearbyTrafficCar` จริง
  3. เพิ่มระบบเสียงเครื่องยนต์/สิ่งแวดล้อมจริง (audio samples/Web Audio synthesis ที่ไม่ถูกกลืน error) และ Companion 3D ในโลก

### 7.6 Dependencies ระหว่างระบบ (Cross-System Dependencies)
- `megaWorldCore.ts` (`queryMegaRoadField`, `SUSPENSION_BRIDGES`, `TOLLWAY_*`, `queryArchipelagoWaterChannel`) **เป็นฐานกลาง** ของ `worldChunkStreamer.ts`, `threeScene.ts`, `denseTrafficSystem.ts`, และ `streetLifeManager.ts` — การแก้ระดับถนน/ตลิ่ง/สะพานจะกระทบทั้งฟิสิกส์รถ AI และการวางตึกพร้อมกัน
- `vehicleController.ts` <-> `denseTrafficSystem.ts` ควรแชร์ **Vehicle Model Registry** เดียวกัน (path, `facingYaw`, wheel axis correction, hardpoints ของชุดแต่ง)
- `threeScene.ts` เป็นตัวกลางเชื่อม State จาก `App.tsx` (เวลา, รถ, บ้าน, อาชีพ, ของสวมใส่) เข้ากับทุกระบบ 3D — การแก้ `PlayerPose` หรือ `surfaceType` ต้องซิงก์กับ Type ใน `cityCollisions.ts` และ UI ใน `App.tsx`
- `streetLifeManager.ts` <-> `policeAi.ts` <-> `npcRoutines.ts` ต้องแชร์ `colliders` และ spatial index ชุดเดียวกับ Chunk Streamer

### 7.7 ความเสี่ยงในการแก้ไข (Risks)
1. **การบีบอัด Draco ให้ `car_concept.glb`:** ต้องทดสอบ Extension (`clearcoat`, `iridescence`, `transmission`, `variants`) หลังบีบอัด เพราะบางเครื่องมืออาจทำ texture/variant หาย
2. **การเพิ่ม Collider ราวสะพาน/ริมน้ำ และ `colliders` ให้ NPC:** หากคำนวณระยะคลาดเคลื่อนเพียง 0.5–1m อาจทำให้รถติดหรือ NPC เดินสะดุดขอบฟุตบาท
3. **การปรับ `queryMegaRoadField`:** เสี่ยงกระทบทั้งตำแหน่งอาคาร `canPlaceBuildingFootprint`, จุดสปอว์นบ้าน และรถ AI พร้อมกัน ควรรัน unit test ฝั่งโลก (`worldCore.test.ts`, `worldLayout.test.ts`) หลังทุกการแก้ไข
4. **ข้อจำกัดหน่วยความจำและ FPS บนมือถือ Android:** การแทนที่ NPC 10–22 คนด้วย Skeletal GLB ต้องระวังจำนวน bones/draw calls และควรทำ Instancing หรือ LOD ระยะไกลคู่กัน
