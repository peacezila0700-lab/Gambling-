import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const TARGET_DIRS = [
  'public/assets/models/buildings',
  'public/assets/models/landmarks',
  'public/assets/models/vehicles',
  'public/assets/models/props',
  'public/assets/models/interiors',
];

const SKIP_FILES = new Set([
  'fire_hydrant.glb',
  'metal_trash_can.glb',
  'painted_wooden_bench.glb',
  'concrete_road_barrier.glb',
  'sofa_01.glb',
  'coffee_table.glb',
  'dining_table.glb',
  'bar_stool.glb',
  'potted_plant.glb',
]);

function readGlbStats(filePath) {
  const buf = fs.readFileSync(filePath);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
  const nodes = (json.nodes || []).map((n) => n.name).filter(Boolean);
  const meshes = (json.meshes || []).length;
  const materials = (json.materials || []).length;
  let hasColor0 = false;
  let hasUv0 = false;
  for (const m of json.meshes || []) {
    for (const p of m.primitives || []) {
      if (p.attributes && p.attributes.COLOR_0 !== undefined) {
        hasColor0 = true;
      }
      if (p.attributes && p.attributes.TEXCOORD_0 !== undefined) {
        hasUv0 = true;
      }
    }
  }
  return { bytes: buf.length, meshes, materials, hasColor0, hasUv0, nodeCount: nodes.length, sampleNodes: nodes.slice(0, 6) };
}

const args = process.argv.slice(2);
const filterDirs = args.length > 0 ? args : TARGET_DIRS;
let totalBytes = 0;
let count = 0;

for (const dir of filterDirs) {
  if (!fs.existsSync(dir)) continue;
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.glb') && !SKIP_FILES.has(f)).sort();
  for (const f of files) {
    const full = path.join(dir, f);
    const before = fs.statSync(full).size;
    const tmp = `${full}.opt.glb`;
    try {
      // IMPORTANT: Use `draco` (NOT `optimize`) because `optimize` runs `prune()`, which strips TEXCOORD_0 & COLOR_0 when materials have no embedded image textures!
      execSync(
        `npx -y @gltf-transform/cli draco "${full}" "${tmp}" --method edgebreaker`,
        { stdio: 'pipe' }
      );
      const after = fs.statSync(tmp).size;
      if (after > 512 && after < before) {
        fs.renameSync(tmp, full);
      } else {
        fs.unlinkSync(tmp);
      }
    } catch (err) {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      console.warn(`[WARN] draco skipped for ${full}:`, err?.message || err);
    }
    const stats = readGlbStats(full);
    totalBytes += stats.bytes;
    count += 1;
    console.log(
      `[GLB] ${full.padEnd(56)} ${(stats.bytes / 1024).toFixed(1).padStart(7)} KB | meshes:${String(stats.meshes).padStart(2)} | mats:${String(stats.materials).padStart(2)} | UV:${stats.hasUv0 ? 'YES' : 'NO '} | COLOR_0:${stats.hasColor0 ? 'YES' : 'NO '} | nodes:${stats.nodeCount}`
    );
  }
}

console.log(`\nTotal optimized assets: ${count} | Total size: ${(totalBytes / (1024 * 1024)).toFixed(2)} MB`);
