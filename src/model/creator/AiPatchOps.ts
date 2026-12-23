import type { CellBackupEntry, CopiedAreaStamp } from './CreatorTerrainGrid.ts';
import type { FoliageBackupEntry } from './CreatorFoliageGrid.ts';
import type { WaterBackupEntry } from './CreatorWaterGrid.ts';
import type { AiOpsApplyResult, CompactOpsApplyContext } from './AiMacroRunner.ts';
import { applyRoadMacro } from './AiMacroTerrain.ts';
import {
  deleteActiveTag, findTagByName, getActiveSpawnsSnapshot, rebuildNpcRuntimes, resolveAnchor, upsertTag
} from './CreatorTagsAndSpawns.ts';
import type { CreatorSurfaceKind, PlanetDef, PlanetSurfacePreset, WaterPresetId } from './WorldOverrideOps.ts';

let copiedStamp: CopiedAreaStamp | null = null;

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

function parseRef(tok: string, px: number, pz: number): { x: number; z: number } | null {
  if (tok.startsWith('@')) {
    const pm = tok.slice(1).match(/^([^+,-]+)([+-]\d+(?:\.\d+)?),?([+-]\d+(?:\.\d+)?)?$/);
    if (!pm) return resolveAnchor(undefined, undefined, tok.slice(1), 0, 0, px, pz);
    return resolveAnchor(undefined, undefined, pm[1], pm[2] ? Number(pm[2]) : 0, pm[3] ? Number(pm[3]) : 0, px, pz);
  }
  const [a, b] = tok.split(',').map(Number);
  return Number.isFinite(a) && Number.isFinite(b) ? { x: a, z: b } : null;
}

function parsePts(raw: string): [number, number][] {
  return raw.split('>').map((s) => s.trim().split(',').map(Number))
    .filter((a) => a.length >= 2 && Number.isFinite(a[0]) && Number.isFinite(a[1]))
    .map((a) => [a[0], a[1]]);
}

function matchAndDeleteSpawns(selRaw: string): number {
  const sel = selRaw.replace(/^@/, '').toLowerCase();
  const sp = getActiveSpawnsSnapshot();
  const prevN = sp.animals.length + sp.npcs.length + (sp.vehicles?.length ?? 0) + (sp.horses?.length ?? 0);
  sp.animals = sp.animals.filter((a) => a.id.toLowerCase() !== sel && a.kind.toLowerCase() !== sel);
  sp.npcs = sp.npcs.filter((n) => n.id.toLowerCase() !== sel && (n.tag ?? '').toLowerCase() !== sel && (n.skin ?? '').toLowerCase() !== sel);
  if (sp.vehicles) sp.vehicles = sp.vehicles.filter((v) => v.id.toLowerCase() !== sel && v.presetId.toLowerCase() !== sel);
  if (sp.horses) sp.horses = sp.horses.filter((h) => (h.id ?? '').toLowerCase() !== sel && sel !== 'horse');
  rebuildNpcRuntimes();
  return prevN - (sp.animals.length + sp.npcs.length + (sp.vehicles?.length ?? 0) + (sp.horses?.length ?? 0));
}

function matchAndMoveSpawns(selRaw: string, dstX: number, dstZ: number): number {
  const sel = selRaw.replace(/^@/, '').toLowerCase();
  const sp = getActiveSpawnsSnapshot();
  let moved = 0;
  sp.animals = sp.animals.map((a) => (a.id.toLowerCase() === sel || a.kind.toLowerCase() === sel) ? (moved++, { ...a, x: dstX, z: dstZ }) : a);
  sp.npcs = sp.npcs.map((n) => (n.id.toLowerCase() === sel || (n.tag ?? '').toLowerCase() === sel) ? (moved++, { ...n, x: dstX, z: dstZ }) : n);
  if (sp.vehicles) sp.vehicles = sp.vehicles.map((v) => (v.id.toLowerCase() === sel || v.presetId.toLowerCase() === sel) ? (moved++, { ...v, x: dstX, z: dstZ }) : v);
  if (sp.horses) sp.horses = sp.horses.map((h) => ((h.id ?? '').toLowerCase() === sel || sel === 'horse') ? (moved++, { ...h, x: dstX, z: dstZ }) : h);
  if (moved > 0) rebuildNpcRuntimes();
  return moved;
}

export function applyWorldPatchOps(
  patchLines: readonly { lineNo: number; text: string }[],
  ctx: CompactOpsApplyContext,
  runWorldLines: (lines: string[]) => AiOpsApplyResult
): AiOpsApplyResult {
  let count = 0, planetMutated = false, waterTouched = false;
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  const expand = (x: number, z: number, r: number): void => {
    minX = Math.min(minX, x - r - 8); minZ = Math.min(minZ, z - r - 8);
    maxX = Math.max(maxX, x + r + 8); maxZ = Math.max(maxZ, z + r + 8);
  };
  const errors: string[] = [];
  const forward: string[] = [];
  let tpPos: { x: number; z: number } | undefined;
  const px = ctx.playerPos.x, pz = ctx.playerPos.z;
  const tBackup = new Map<string, CellBackupEntry>();
  const wBackup = new Map<string, WaterBackupEntry>();
  const fBackup = new Map<string, FoliageBackupEntry>();

  const updateWaterStyle = (kv: Record<string, string>, num: (k: string, fb?: number) => number | undefined): void => {
    ctx.water.style = {
      presetId: (kv.preset as WaterPresetId) ?? ctx.water.style.presetId,
      waveHeight: num('wave', ctx.water.style.waveHeight)!,
      waveSpeed: num('speed', ctx.water.style.waveSpeed)!,
      shallowHex: kv.shallow ?? ctx.water.style.shallowHex,
      deepHex: kv.deep ?? ctx.water.style.deepHex
    };
    waterTouched = true; count++;
  };

  for (const { lineNo, text } of patchLines) {
    const loc = `line ${lineNo}`;
    const toks = tokenize(text);
    const cmd = toks[0]?.toLowerCase() ?? '';
    const { pos, kv, note } = parseKv(toks.slice(1));
    const num = (k: string, fb?: number): number | undefined => kv[k] !== undefined && Number.isFinite(Number(kv[k])) ? Number(kv[k]) : fb;

    if (cmd === 'set' && pos[0]?.toLowerCase() === 'planet') {
      const p = ctx.activePlanet();
      if (kv.name) p.name = kv.name;
      if (kv.preset && p.blankBase) p.surfacePreset = kv.preset as PlanetSurfacePreset;
      if (num('g') !== undefined) p.gravityY = Math.max(-35, Math.min(-0.2, num('g')!));
      if (kv.sky) p.skyHex = kv.sky;
      if (kv.fog) p.fogHex = kv.fog;
      if (num('seed') !== undefined) p.seed = num('seed')!;
      if (num('time') !== undefined) ctx.onSetTimeHours(((num('time')! % 24) + 24) % 24);
      planetMutated = true; count++;
    } else if ((cmd === 'set' && pos[0]?.toLowerCase() === 'water') || cmd === 'waterstyle') {
      updateWaterStyle(kv, num);
    } else if (cmd === 'tp') {
      const dst = pos[0] ? parseRef(pos[0], px, pz) : null;
      if (dst) { tpPos = dst; count++; } else errors.push(`${loc}: tp needs x,z|@ref`);
    } else if (cmd === 'planet') {
      const sub = pos[0]?.toLowerCase();
      if (sub === 'switch' && pos[1]) { ctx.onSwitchPlanet(pos[1]); planetMutated = true; count++; }
      else if (sub === 'new' && pos[1]) {
        const id = `planet_${Date.now().toString(36)}`;
        const p: PlanetDef = { id, name: pos.slice(1).join(' '), seed: Math.floor(10000 + Math.random() * 89000), radius: 2048, gravityY: num('g', -9.81)!, skyHex: kv.sky ?? '#7cc0ff', fogHex: kv.fog ?? kv.sky ?? '#b8d7ee', blankBase: true, surfacePreset: (kv.preset as PlanetSurfacePreset) ?? 'rolling' };
        ctx.onAddPlanet(p); ctx.onSwitchPlanet(id); planetMutated = true; count++;
      } else errors.push(`${loc}: planet expects new|switch`);
    } else if (cmd === 'del') {
      const what = pos[0]?.toLowerCase();
      if (what === 'tag' && pos[1]) { if (deleteActiveTag(pos[1])) count++; else errors.push(`${loc}: tag "${pos[1]}" not found`); }
      else if (what === 'trees' && pos[1]) {
        const p = parseRef(pos[1], px, pz);
        if (!p) { errors.push(`${loc}: del trees needs x,z|@ref`); continue; }
        const rad = num('r', 40)!;
        ctx.foliage.paintAt(p.x, p.z, rad, 'broadleaf', 1, true, ctx.fullGroundFn, () => false, fBackup);
        expand(p.x, p.z, rad); count++;
      } else if (what === 'spawn' && pos[1]) {
        if (pos[1].toLowerCase() === 'all') { ctx.onClearKind('spawns'); count++; continue; }
        const rm = matchAndDeleteSpawns(pos[1]);
        if (rm > 0) count += rm; else errors.push(`${loc}: no spawn matching "${pos[1]}"`);
      } else errors.push(`${loc}: del expects tag|spawn|trees`);
    } else if (cmd === 'edit' && pos[0]?.toLowerCase() === 'tag' && pos[1]) {
      const t = findTagByName(pos[1]);
      if (!t) { errors.push(`${loc}: tag "${pos[1]}" not found`); continue; }
      upsertTag({ ...t, r: num('r', t.r), yaw: num('yaw', t.yaw), road: kv.road ?? t.road, kind: kv.kind ?? t.kind, note: note ?? t.note, details: kv.details ? kv.details.split(',') : t.details });
      count++;
    } else if (cmd === 'mov' && pos[1] && pos[2]) {
      const dst = parseRef(pos[2], px, pz);
      if (!dst) { errors.push(`${loc}: mov target invalid`); continue; }
      if (pos[0]?.toLowerCase() === 'tag') {
        const t = findTagByName(pos[1]);
        if (!t) { errors.push(`${loc}: tag "${pos[1]}" not found`); continue; }
        upsertTag({ ...t, x: Math.round(dst.x), z: Math.round(dst.z) });
        tpPos = dst; count++;
      } else if (pos[0]?.toLowerCase() === 'spawn') {
        const mv = matchAndMoveSpawns(pos[1], dst.x, dst.z);
        if (mv > 0) { tpPos = dst; count += mv; } else errors.push(`${loc}: no spawn matching "${pos[1]}"`);
      } else errors.push(`${loc}: mov expects tag|spawn`);
    } else if (cmd === 'copy' && pos[0]) {
      const p = parseRef(pos[0], px, pz);
      if (!p) { errors.push(`${loc}: copy needs x,z|@ref`); continue; }
      copiedStamp = ctx.terrain.copyRegion(p.x, p.z, num('r', 40)!, ctx.baseHeightFn);
      count++;
    } else if (cmd === 'paste' && pos[0]) {
      const p = parseRef(pos[0], px, pz);
      if (!p || !copiedStamp) { errors.push(`${loc}: paste needs prior copy + x,z`); continue; }
      ctx.terrain.pasteRegion(copiedStamp, p.x, p.z, num('soft', 0.75)!, ctx.baseHeightFn, tBackup);
      expand(p.x, p.z, copiedStamp.radius); tpPos = p; count++;
    } else if (cmd === 'drain' && pos[0]) {
      const p = parseRef(pos[0], px, pz), rad = num('r', 40)!;
      if (!p) { errors.push(`${loc}: drain needs x,z|@ref`); continue; }
      ctx.water.drainAt(p.x, p.z, rad, num('str', 12)!, ctx.fullGroundFn, wBackup);
      expand(p.x, p.z, rad); waterTouched = true; count++;
    } else if (cmd === 'road') {
      const pts = parsePts(text.slice(cmd.length).replace(/\b\w+=\S+/g, '').replace(/"[^"]*"/g, '').trim());
      if (pts.length < 2) { errors.push(`${loc}: road needs >= 2 pts`); continue; }
      count += applyRoadMacro(pts, num('w', 10)!, (kv.surf as CreatorSurfaceKind) ?? 'asphalt', ctx.terrain, ctx.fullGroundFn, tBackup, expand);
      tpPos = { x: pts[0][0], z: pts[0][1] };
    } else if (cmd === 'repeat' && (pos[0] === 'line' || pos[0] === 'grid') && pos[1]) {
      const subIdx = pos[0] === 'line' ? 2 : 2;
      const subVerb = pos[subIdx];
      const restToks = toks.slice(toks.indexOf(subVerb) + 1);
      if (!subVerb) { errors.push(`${loc}: repeat missing sub-cmd`); continue; }
      if (pos[0] === 'line') {
        const pts = parsePts(pos[1]);
        const n = Math.max(2, Math.min(20, Math.round(num('n', 4)!)));
        if (pts.length < 2) { errors.push(`${loc}: repeat line needs x1,z1>x2,z2`); continue; }
        for (let k = 0; k < n; k++) {
          const t = k / (n - 1), rx = Math.round(pts[0][0] + (pts[1][0] - pts[0][0]) * t), rz = Math.round(pts[0][1] + (pts[1][1] - pts[0][1]) * t);
          forward.push(subVerb === 'tag' ? `tag ${pos[subIdx + 1] ?? 'p'}_${k + 1} ${rx},${rz} ${restToks.slice(1).join(' ')}` : `${subVerb} ${rx},${rz} ${restToks.join(' ')}`);
        }
      } else {
        const orig = parseRef(pos[1], px, pz);
        const nx = Math.max(1, Math.min(8, Math.round(num('nx', 2)!))), nz = Math.max(1, Math.min(8, Math.round(num('nz', 2)!)));
        const sx = num('sx', 22)!, sz = num('sz', 22)!;
        if (!orig) { errors.push(`${loc}: repeat grid needs origin x,z`); continue; }
        let idx = 1;
        for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
          const rx = Math.round(orig.x + ix * sx), rz = Math.round(orig.z + iz * sz);
          forward.push(subVerb === 'tag' ? `tag ${pos[subIdx + 1] ?? 'g'}_${idx++} ${rx},${rz} ${restToks.slice(1).join(' ')}` : `${subVerb} ${rx},${rz} ${restToks.join(' ')}`);
        }
      }
      count++;
    } else {
      forward.push(text);
    }
  }

  let subRes: AiOpsApplyResult | undefined;
  if (forward.length > 0) subRes = runWorldLines(forward);
  if (planetMutated || waterTouched) ctx.onPlanetMutated(planetMutated);
  if (Number.isFinite(minX)) ctx.onDirtyRect(minX, minZ, maxX, maxZ);
  const totalCount = count + (subRes?.count ?? 0);
  const allErrs = [...errors, ...(subRes?.errorText ? [subRes.errorText] : [])];
  if (allErrs.length > 0) {
    return {
      ok: totalCount > 0, count: totalCount, summary: `🩹 ${totalCount}`,
      errorText: allErrs[0],
      aiFixPrompt: `FIX ONLY THESE PATCH LINES:\n${allErrs.map((e) => `- ${e}`).join('\n')}\nReply with ONLY fixed @@PATCH lines.`,
      focusPos: tpPos ?? subRes?.focusPos, explicitFocus: Boolean(tpPos ?? subRes?.explicitFocus)
    };
  }
  return { ok: totalCount > 0, count: totalCount, summary: `🩹 ${totalCount}`, focusPos: tpPos ?? subRes?.focusPos, explicitFocus: Boolean(tpPos ?? subRes?.explicitFocus) };
}