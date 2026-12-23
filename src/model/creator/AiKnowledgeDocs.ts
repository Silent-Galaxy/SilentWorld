import { IRANIAN_CAR_PRESETS } from '../entities/vehicle/IranianCarPresets.ts';
import { SPAWNABLE_ANIMALS } from '../world/CustomSpawnStore.ts';

function buildDocs(): Record<string, string> {
  const animals = SPAWNABLE_ANIMALS.filter((a) => a.kind !== 'horse').map((a) => a.kind).join('|');
  const cars = Object.keys(IRANIAN_CAR_PRESETS).join('|');
  return {
    terrain: [
      'DOC TERRAIN (1u=1m, repose 30-38° => ALWAYS r >= 1.6*h for natural peaks, walkable<=45°):',
      '- ridge x1,z1 > x2,z2 [w=55] [h=48] [surf=concrete] (fractal jagged range; h<0 canyon)',
      '- canyon x1,z1 > x2,z2 [w=26] [d=18] | hill x,z [r=65] [h=36] (fractal peak, never flat dome)',
      '- flat x,z [r=22] [y=auto] [surf=cobble|asphalt|grass|sand|mud|concrete] (stack wide->narrow)',
      '- smooth x,z [r=30] | biome x,z [r=60] surf=grass|sand|mud|cobble|concrete|asphalt',
      '- raise x,z [r=30] [h=10] | dig x,z [r=30] [d=8] | copy x,z [r=40] | paste x,z [soft=0.75]',
      '- forest x,z [r=60] [sp=broadleaf|pine|cypress] [d=0.65] [erase=1] (skips water & slope>0.62)'
    ].join('\n'),
    water: [
      'DOC WATER (4m grid — river w>=8, start on foothills/valleys NOT peak summits):',
      '- lake x,z [r=42] [d=3.5] [y=auto] [preset=lake|marsh] (rim-leveled bowl + sand shore)',
      '- river x1,z1 > x2,z2 [w=10] [d=2.4] [spd=1.3] [preset=stream_waterfall] (level bench cut)',
      '- sea x,z [r=420] [y=0.0] [preset=sea] (max r=420/op) | pour x,z [r=50] [fillY=-0.3] | drain x,z [r=40]',
      '- waterstyle [preset=lake|sea|marsh|stream_waterfall] [wave=1] [speed=1] [shallow=#19c8d8] [deep=#053a7a]'
    ].join('\n'),
    life: [
      'DOC LIFE (auto-nudges land entities off water/cliffs; keep n<=10/group):',
      `- animals=${animals} | horse (rideable) | cars=${cars} (NO patrol on cars)`,
      '- skins=npc_casual|npc_worker|npc_hoodie|npc_man|npc_woman_casual|npc_woman_dress|explorer',
      '- spawn <type|horse|npc> <x,z|@ref> [n=4] [r=18] [yaw=0] [act=idle|walk|jog|chat|wave|watch|tend] [skin=...] [patrol=x1,z1>x2,z2] [tag=name]'
    ].join('\n'),
    urban: [
      'DOC URBAN (NACTO/AASHTO: 2-lane 6-7m, avenue 10-14m, clear zone >=2m, ramp<=8%, POI 50-150m):',
      '- road x1,z1 > x2,z2 [w=10] [surf=asphalt|cobble|mud] (smoothly grades roadbed + shoulders)',
      '- repeat line x1,z1>x2,z2 n=5 <cmd> ... | repeat grid x,z nx=3 nz=2 sx=22 sz=22 <cmd> ...',
      '- tag <name> <x,z|@ref> [r=16] [yaw=0] [road=...] [kind=shop|island|forest|village|zone|tunnel] [details=a,b] ["note"]',
      '- Limits: 3D buildings/bridges/tunnels/4-seasons are planned; stage tunnels via canyon+road+tag(kind=tunnel).'
    ].join('\n'),
    patch: [
      'DOC PATCH (use @@PATCH ... @@END for 1-2 line surgical edits — never wipe/rewrite whole world):',
      '- set planet [name=..] [preset=rolling|flat|canyon|archipelago|alpine] [g=-9.81] [sky=#..] [fog=#..] [time=16.5]',
      '- set water [preset=..] [wave=1] [speed=1] [shallow=#..] [deep=#..] | waterstyle ...',
      '- mov tag <name> <x,z|@ref+dx,dz> | edit tag <name> [r=..] [yaw=..] [road=..] [details=a,b] ["note"] | del tag <name>',
      '- mov spawn <id|tag|kind> <x,z|@ref+dx,dz> | del spawn <id|tag|kind|all> | del trees <x,z|@ref> r=40',
      '- copy <x,z|@ref> r=40 | paste <x,z|@ref> [soft=0.75] | drain <x,z|@ref> r=40 | tp <x,z|@ref>',
      '- planet new <Name> [preset=rolling] [g=-9.81] [sky=#7cc0ff] | planet switch <id>'
    ].join('\n')
  };
}

export function getAiKnowledgeDoc(rawKey: string): string | null {
  const k = rawKey.trim().toLowerCase().replace(/^doc:/, '');
  const docs = buildDocs();
  return k === 'all' ? Object.values(docs).join('\n\n') : (docs[k] ?? null);
}