import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import ts from 'typescript';
import {
  formatNpcBounds,
  formatOverlapAudit,
  formatRigsAndCompartments,
  formatRoads,
  formatSettlements,
  formatSurfaceZones,
  formatWorldMeta,
  formatZooData
} from './world-map-formatters.mjs';

const ROOT = process.cwd();
const CHECK_ONLY = process.argv.includes('--check');
const moduleCache = new Map();

const KNOWN_LEGACY_OVERLAPS = new Set([
  'zone:west_mud_flats<->city_zoo',
  'road:central_plaza<->main_north_south',
  'road:central_plaza<->main_east_west',
  'road:east_dunes<->main_east_west',
  'road:west_mud_flats<->ave_west',
  'road:west_mud_flats<->ave_south'
]);

function resolveTsFile(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec);
  for (const c of [base, `${base}.ts`, `${base}.js`, path.join(base, 'index.ts')]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  throw new Error(`Cannot resolve "${spec}" from ${fromFile}`);
}

function loadTsModule(relOrAbs) {
  const absPath = path.isAbsolute(relOrAbs) ? relOrAbs : path.resolve(ROOT, relOrAbs);
  if (moduleCache.has(absPath)) return moduleCache.get(absPath).exports;
  const source = fs.readFileSync(absPath, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    fileName: absPath,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      verbatimModuleSyntax: false
    }
  });
  const mod = { exports: {} };
  moduleCache.set(absPath, mod);
  const nodeReq = createRequire(absPath);
  const localRequire = (spec) => (spec.startsWith('.') || spec.startsWith('/'))
    ? loadTsModule(resolveTsFile(absPath, spec))
    : nodeReq(spec);
  new Function('exports', 'require', 'module', '__filename', '__dirname', outputText)(
    mod.exports, localRequire, mod, absPath, path.dirname(absPath)
  );
  return mod.exports;
}

function applySyncBlocks(filePath, blocks) {
  const abs = path.resolve(ROOT, filePath);
  const original = fs.readFileSync(abs, 'utf8');
  let next = original;
  for (const [key, body] of Object.entries(blocks)) {
    const startTag = `<!-- SYNC:START:${key} -->`;
    const endTag = `<!-- SYNC:END:${key} -->`;
    const sIdx = next.indexOf(startTag);
    const eIdx = next.indexOf(endTag);
    if (sIdx < 0 || eIdx < 0 || eIdx <= sIdx) throw new Error(`Missing ${startTag} in ${filePath}`);
    next = `${next.slice(0, sIdx + startTag.length)}\n${body}\n${next.slice(eIdx)}`;
  }
  const changed = next !== original;
  if (changed && !CHECK_ONLY) fs.writeFileSync(abs, next, 'utf8');
  return changed;
}

const worldCfg = loadTsModule('src/model/world/WorldConfig.ts');
const surfaceZones = loadTsModule('src/model/world/data/SurfaceZones.ts');
const zooLayout = loadTsModule('src/model/world/data/ZooLayout.ts');
const stableLayout = loadTsModule('src/model/world/data/StableLayout.ts');
const milLayout = loadTsModule('src/model/world/data/MilitaryBaseLayout.ts');
const wardrobeCfg = loadTsModule('src/model/world/data/WardrobeConfig.ts');
const npcRoutes = loadTsModule('src/model/world/npc/NpcRoutes.ts');
const carPresets = loadTsModule('src/model/entities/vehicle/IranianCarPresets.ts');
const compartments = loadTsModule('src/model/entities/vehicle/VehicleCompartments.ts');
const heliCompMod = loadTsModule('src/model/entities/helicopter/HeliCompartments.ts');
const horseHandling = loadTsModule('src/model/entities/horse/HorseHandling.ts');

const carIssues = [];
for (const spec of Object.values(carPresets.IRANIAN_CAR_PRESETS)) {
  for (const issue of compartments.validateVehicleCompartments(compartments.getVehicleCompartments(spec))) {
    carIssues.push(`${spec.presetId}: ${issue}`);
  }
}
const heliIssues = heliCompMod.validateHeliCompartments(heliCompMod.HELI_COMPARTMENTS);

const overlapAudit = formatOverlapAudit(
  surfaceZones.SURFACE_ZONES,
  surfaceZones.ROAD_SEGMENTS,
  zooLayout.ZOO_ENCLOSURES,
  carIssues,
  heliIssues,
  KNOWN_LEGACY_OVERLAPS
);

const changed = applySyncBlocks('docs/WORLD_MAP.md', {
  WORLD_META: formatWorldMeta(worldCfg.WORLD_CONFIG),
  SURFACE_ZONES: formatSurfaceZones(surfaceZones.SURFACE_ZONES),
  ROADS: formatRoads(surfaceZones.ROAD_SEGMENTS),
  SETTLEMENTS: formatSettlements(stableLayout, milLayout, wardrobeCfg),
  NPC_BOUNDS: formatNpcBounds(npcRoutes),
  ZOO_DATA: formatZooData(zooLayout),
  RIGS_COMPARTMENTS: formatRigsAndCompartments(
    carPresets.IRANIAN_CAR_PRESETS,
    compartments.getVehicleCompartments,
    heliCompMod.HELI_COMPARTMENTS,
    horseHandling.DEFAULT_HORSE_HANDLING
  ),
  OVERLAPS: overlapAudit.text
});

if (changed) console.log(`${CHECK_ONLY ? 'OUT-OF-SYNC' : 'UPDATED'}: docs/WORLD_MAP.md`);
console.log('\n--- Spatial Audit ---\n' + overlapAudit.text);

if (overlapAudit.hasUnexpected) {
  console.error('\nERROR: New unexpected spatial or compartment overlap detected!');
  process.exit(1);
}
if (CHECK_ONLY && changed) {
  console.error('\nRun "npm run map:sync" to refresh docs/WORLD_MAP.md.');
  process.exit(1);
}
if (!changed) console.log('\nAll world map data is in sync.');