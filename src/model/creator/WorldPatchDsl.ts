import { IRANIAN_CAR_PRESETS } from '../entities/vehicle/IranianCarPresets.ts';
import { SPAWNABLE_ANIMALS } from '../world/CustomSpawnStore.ts';
import type { AiMacroOpItem, AiOpsBundleV2, CreatorSurfaceKind, PlanetSurfacePreset, WaterPresetId } from './WorldOverrideOps.ts';

export interface DslParseResult {
  readonly kind: 'ask' | 'world' | 'patch';
  readonly askKeys?: string[];
  readonly patchLines?: { lineNo: number; text: string }[];
  readonly bundle?: AiOpsBundleV2;
  readonly lineErrors: { loc: string; msg: string; raw: string }[];
}

const ANIMALS = new Set(SPAWNABLE_ANIMALS.filter((a) => a.kind !== 'horse').map((a) => a.kind));
const CARS = new Set(Object.keys(IRANIAN_CAR_PRESETS));

function stripFences(raw: string): string {
  const m = raw.match(/```(?:\w+)?\s*([\s\S]*?)```/);
  return (m ? m[1] : raw).trim();
}

function parseAnchor(tok: string): { x?: number; z?: number; at?: string; dx?: number; dz?: number } | null {
  if (tok.startsWith('@')) {
    const pm = tok.slice(1).match(/^([^+,-]+)([+-]\d+(?:\.\d+)?),?([+-]\d+(?:\.\d+)?)?$/);
    if (!pm) return { at: tok.slice(1) };
    return { at: pm[1], dx: pm[2] ? Number(pm[2]) : 0, dz: pm[3] ? Number(pm[3]) : 0 };
  }
  const parts = tok.split(',').map(Number);
  if (parts.length < 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) return null;
  return { x: parts[0], z: parts[1] };
}

function parsePts(raw: string): [number, number][] {
  return raw.split('>').map((s) => s.trim().split(',').map(Number))
    .filter((a) => a.length >= 2 && Number.isFinite(a[0]) && Number.isFinite(a[1]))
    .map((a) => [a[0], a[1]]);
}

function tokenize(line: string): string[] {
  const out: string[] = [];
  const re = /"([^"]*)"|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) out.push(m[1] !== undefined ? `"${m[1]}"` : m[2]);
  return out;
}

function parseKv(tokens: string[]): { pos: string[]; kv: Record<string, string>; note?: string } {
  const pos: string[] = [], kv: Record<string, string> = {};
  let note: string | undefined;
  for (const t of tokens) {
    if (t.startsWith('"') && t.endsWith('"')) { note = t.slice(1, -1); continue; }
    const eq = t.indexOf('=');
    if (eq > 0 && !t.startsWith('@')) kv[t.slice(0, eq).toLowerCase()] = t.slice(eq + 1);
    else pos.push(t);
  }
  return { pos, kv, note };
}

export function isWorldPatchDsl(raw: string): boolean {
  const t = stripFences(raw);
  return /^@@(?:ASK|WORLD|OPS|PATCH)\b/im.test(t);
}

export function parseWorldPatchDsl(raw: string): DslParseResult | null {
  const src = stripFences(raw);
  const lines = src.split(/\r?\n/);
  const askIdx = lines.findIndex((l) => /^@@ASK\b/i.test(l.trim()));
  if (askIdx >= 0) {
    const askKeys: string[] = [];
    for (let i = askIdx + 1; i < lines.length; i++) {
      const l = lines[i].trim();
      if (/^@@END\b/i.test(l)) break;
      if (!l || l.startsWith('#') || l.startsWith('//')) continue;
      const parts = l.split(/\s+/);
      askKeys.push(parts.length >= 2 ? `${parts[0]}:${parts.slice(1).join(',')}` : parts[0]);
    }
    return { kind: 'ask', askKeys, lineErrors: [] };
  }

  const wIdx = lines.findIndex((l) => /^@@(?:WORLD|OPS)\b/i.test(l.trim()));
  const pIdx = lines.findIndex((l) => /^@@PATCH\b/i.test(l.trim()));
  if (pIdx >= 0) {
    const patchLines: { lineNo: number; text: string }[] = [];
    for (let i = pIdx + 1; i < lines.length; i++) {
      const l = lines[i].trim();
      if (/^@@END\b/i.test(l)) break;
      if (!l || l.startsWith('#') || l.startsWith('//')) continue;
      patchLines.push({ lineNo: i + 1, text: l });
    }
    return { kind: 'patch', patchLines, lineErrors: [] };
  }
  if (wIdx < 0) return null;

  const bundle: AiOpsBundleV2 = { ops: [] };
  const lineErrors: { loc: string; msg: string; raw: string }[] = [];
  const head = parseKv(tokenize(lines[wIdx].trim().replace(/^@@(?:WORLD|OPS)\s*/i, '')));
  if (head.pos.length || Object.keys(head.kv).length) {
    bundle.planet = {
      ...(head.pos[0] ? { name: head.pos.join(' ') } : {}),
      ...(head.kv.preset ? { preset: head.kv.preset as PlanetSurfacePreset } : {}),
      ...(head.kv.g ? { g: Number(head.kv.g) } : {}),
      ...(head.kv.sky ? { sky: head.kv.sky } : {}),
      ...(head.kv.fog ? { fog: head.kv.fog } : {})
    };
    if (head.kv.time) bundle.timeHours = Number(head.kv.time);
    if (head.kv.spawn) {
      const a = parseAnchor(head.kv.spawn);
      if (a?.x !== undefined && a?.z !== undefined) bundle.spawnPoint = { x: a.x, y: Number(head.kv.y ?? 2), z: a.z };
    }
  }

  for (let i = wIdx + 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (/^@@END\b/i.test(line)) break;
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    const loc = `line ${i + 1}`;
    const toks = tokenize(line);
    const cmd = toks[0].toLowerCase();
    const { pos, kv, note } = parseKv(toks.slice(1));
    const num = (k: string, fb?: number): number | undefined => kv[k] !== undefined && Number.isFinite(Number(kv[k])) ? Number(kv[k]) : fb;

    if (cmd === 'planet') {
      bundle.planet = { ...bundle.planet, ...(pos[0] ? { name: pos.join(' ') } : {}), ...(kv.preset ? { preset: kv.preset as PlanetSurfacePreset } : {}), ...(num('g') !== undefined ? { g: num('g') } : {}), ...(kv.sky ? { sky: kv.sky } : {}), ...(kv.fog ? { fog: kv.fog } : {}) };
    } else if (cmd === 'time') {
      const t = Number(pos[0] ?? kv.h);
      if (Number.isFinite(t)) bundle.timeHours = t; else lineErrors.push({ loc, msg: 'time expects 0..24', raw: line });
    } else if (cmd === 'clear') {
      bundle.clear = (pos[0] ?? 'all') as AiOpsBundleV2['clear'];
    } else if (cmd === 'ridge' || cmd === 'mtn' || cmd === 'canyon' || cmd === 'gorge' || cmd === 'river' || cmd === 'stream') {
      const ptsStr = line.slice(cmd.length).replace(/"[^"]*"/g, '').replace(/\b\w+=\S+/g, '').trim();
      const pts = parsePts(ptsStr);
      if (pts.length < (cmd === 'river' || cmd === 'stream' ? 2 : 1)) {
        lineErrors.push({ loc, msg: `${cmd} needs x,z > x,z points`, raw: line }); continue;
      }
      if (cmd === 'river' || cmd === 'stream') {
        bundle.ops!.push({ op: 'river', pts, w: num('w', num('r', 10)), d: num('d', 2.4), spd: num('spd', num('speed', 1.3)), preset: kv.preset as WaterPresetId | undefined, waveHeight: num('wave'), waveSpeed: num('speed'), shallow: kv.shallow, deep: kv.deep, tag: kv.tag, note });
      } else {
        const isCan = cmd === 'canyon' || cmd === 'gorge';
        bundle.ops!.push({ op: 'ridge', pts, w: num('w', isCan ? 26 : 55), h: isCan ? -Math.abs(num('d', num('h', 18))!) : num('h', 38), surf: (kv.surf ?? (isCan ? 'concrete' : undefined)) as CreatorSurfaceKind | undefined });
      }
    } else if (cmd === 'road') {
      const ptsStr = line.slice(cmd.length).replace(/"[^"]*"/g, '').replace(/\b\w+=\S+/g, '').trim();
      const pts = parsePts(ptsStr);
      if (pts.length < 2) { lineErrors.push({ loc, msg: 'road needs x,z > x,z points', raw: line }); continue; }
      bundle.ops!.push({ op: 'road', pts, w: num('w', 10), surf: (kv.surf ?? 'asphalt') as CreatorSurfaceKind });
    } else if (cmd === 'waterstyle') {
      bundle.ops!.push({ op: 'waterstyle', preset: kv.preset as WaterPresetId | undefined, waveHeight: num('wave'), waveSpeed: num('speed'), shallow: kv.shallow, deep: kv.deep });
    } else if (cmd === 'lake' || cmd === 'pond' || cmd === 'sea' || cmd === 'pour' || cmd === 'drain') {
      const a = pos[0] ? parseAnchor(pos[0]) : null;
      if (!a) { lineErrors.push({ loc, msg: `${cmd} needs x,z or @tag`, raw: line }); continue; }
      const item: AiMacroOpItem = { op: cmd === 'pond' ? 'lake' : cmd, ...a, r: num('r', cmd === 'sea' ? 320 : 42), d: num('d', 3.4), y: num('y'), fillY: num('filly'), preset: kv.preset as WaterPresetId | undefined, waveHeight: num('wave'), waveSpeed: num('speed'), shallow: kv.shallow, deep: kv.deep, tag: kv.tag, note };
      bundle.ops!.push(item);
    } else if (cmd === 'hill' || cmd === 'raise' || cmd === 'dig' || cmd === 'pit' || cmd === 'flat' || cmd === 'flatten' || cmd === 'smooth' || cmd === 'biome') {
      const a = pos[0] ? parseAnchor(pos[0]) : null;
      if (!a) { lineErrors.push({ loc, msg: `${cmd} needs x,z or @tag`, raw: line }); continue; }
      const mapOp = cmd === 'pit' ? 'dig' : cmd === 'flat' ? 'flatten' : cmd;
      bundle.ops!.push({ op: mapOp, ...a, r: num('r', 36), str: num('h', num('d', num('str', 10))), y: num('y'), surf: (kv.surf ?? kv.surface ?? (cmd === 'biome' ? pos[1] : undefined)) as CreatorSurfaceKind | undefined, tag: kv.tag, note });
    } else if (cmd === 'forest' || cmd === 'trees') {
      const a = pos[0] ? parseAnchor(pos[0]) : null;
      if (!a) { lineErrors.push({ loc, msg: `${cmd} needs x,z or @tag`, raw: line }); continue; }
      bundle.ops!.push({ op: 'trees', ...a, r: num('r', 55), sp: kv.sp ?? 'broadleaf', dens: num('d', num('dens', 0.65)), erase: kv.erase === '1' || kv.erase === 'true', tag: kv.tag, note });
    } else if (cmd === 'spawn') {
      const type = pos[0], a = pos[1] ? parseAnchor(pos[1]) : null;
      if (!type || !a) { lineErrors.push({ loc, msg: 'spawn needs <type> <x,z|@tag>', raw: line }); continue; }
      const kind = type === 'horse' ? 'horse' : type === 'npc' ? 'npc' : CARS.has(type) ? 'vehicle' : ANIMALS.has(type as never) ? 'animal' : null;
      if (!kind) { lineErrors.push({ loc, msg: `unknown spawn "${type}"`, raw: line }); continue; }
      const patrol = kv.patrol ? parsePts(kv.patrol) : undefined;
      bundle.ops!.push({ op: 'spawn', kind, type: kind === 'npc' ? kv.skin : type, ...a, n: num('n', 1), r: num('r'), yaw: num('yaw'), act: kv.act, skin: kv.skin, patrol, tag: kv.tag, note });
    } else if (cmd === 'tag') {
      const name = pos[0], a = pos[1] ? parseAnchor(pos[1]) : null;
      if (!name || !a) { lineErrors.push({ loc, msg: 'tag needs <name> <x,z|@ref>', raw: line }); continue; }
      bundle.ops!.push({ op: 'tag', name, ...a, r: num('r', 16), yaw: num('yaw'), road: kv.road, tagKind: kv.kind, note, details: kv.details ? kv.details.split(',') : undefined });
    } else {
      lineErrors.push({ loc, msg: `unknown cmd "${cmd}"`, raw: line });
    }
  }
  return { kind: 'world', bundle, lineErrors };
}