import { executeAiAskQuery } from './AiContextQuery.ts';
import { parseAiJsonWithDiagnostics } from './AiJsonParser.ts';
import { parseWorldPatchDsl } from './WorldPatchDsl.ts';
import { computeAiJsonHash } from './AiJsonHistory.ts';
import { applyWorldPatchOps } from './AiPatchOps.ts';
import {
  createMacroRunState,
  pushMacroError,
  runMacroQueue,
  type AiOpsApplyResult,
  type CompactOpsApplyContext
} from './AiMacroRunner.ts';
import type { AiOpsBundleV2, PlanetSurfacePreset, Vec3Op } from './WorldOverrideOps.ts';

export type { AiOpsApplyResult, CompactOpsApplyContext } from './AiMacroRunner.ts';

export function applyCompactWorldOverrideOps(rawJson: string, ctx: CompactOpsApplyContext): AiOpsApplyResult {
  const dsl = parseWorldPatchDsl(rawJson);
  if (dsl?.kind === 'ask') {
    if (!dsl.askKeys?.length) return { ok: false, count: 0, errorText: 'بلوک @@ASK خالی است' };
    return {
      ok: true,
      count: dsl.askKeys.length,
      askResultJson: executeAiAskQuery(dsl.askKeys, {
        terrain: ctx.terrain, water: ctx.water, foliage: ctx.foliage,
        activePlanet: ctx.activePlanet(), allPlanets: ctx.allPlanets,
        spawn: ctx.activeSpawn, player: ctx.playerInfo, timeHours: ctx.timeHours
      })
    };
  }
  if (dsl?.kind === 'patch') {
    if (!dsl.patchLines?.length) return { ok: false, count: 0, errorText: 'بلوک @@PATCH خالی است' };
    const pHash = computeAiJsonHash(dsl.patchLines.map((l) => l.text));
    if (!ctx.force && ctx.isHashApplied?.(pHash)) return { ok: false, count: 0, duplicate: true };
    const patchRes = applyWorldPatchOps(dsl.patchLines, ctx, (lines) =>
      applyCompactWorldOverrideOps(`@@WORLD\n${lines.join('\n')}\n@@END`, { ...ctx, force: true })
    );
    if (patchRes.ok && !patchRes.aiFixPrompt) ctx.onRecordHash?.(pHash);
    return patchRes;
  }
  const parsedRes = dsl?.bundle ? { parsed: dsl.bundle } : parseAiJsonWithDiagnostics(rawJson);
  if (parsedRes.parsed === undefined) {
    return { ok: false, count: 0, errorText: parsedRes.syntaxError, aiFixPrompt: parsedRes.aiFixPrompt };
  }
  const ops = parsedRes.parsed as AiOpsBundleV2 & { ask?: unknown };
  if (Array.isArray(ops.ask) && ops.ask.length > 0) {
    const askKeys = ops.ask.filter((k): k is string => typeof k === 'string');
    if (askKeys.length === 0) return { ok: false, count: 0, errorText: 'آرایه ask خالی است' };
    return {
      ok: true,
      count: askKeys.length,
      askResultJson: executeAiAskQuery(askKeys, {
        terrain: ctx.terrain, water: ctx.water, foliage: ctx.foliage,
        activePlanet: ctx.activePlanet(), allPlanets: ctx.allPlanets,
        spawn: ctx.activeSpawn, player: ctx.playerInfo, timeHours: ctx.timeHours
      })
    };
  }
  const jsonHash = computeAiJsonHash(ops);
  if (!ctx.force && ctx.isHashApplied?.(jsonHash)) return { ok: false, count: 0, duplicate: true };

  const st = createMacroRunState(dsl ? dsl.lineErrors : []);
  let planetMutated = false, needFullReload = false;

  if (Array.isArray(ops.planets)) {
    for (let i = 0; i < ops.planets.length; i++) {
      const p = ops.planets[i];
      if (p?.id && p?.name) { ctx.onAddPlanet(p); st.count++; needFullReload = true; }
      else pushMacroError(st, `planets[${i}]`, 'requires id & name', p);
    }
  }
  if (ops.activePlanetId) { ctx.onSwitchPlanet(ops.activePlanetId); planetMutated = true; needFullReload = true; }

  const clearList = Array.isArray(ops.clear) ? ops.clear : ops.clear ? [ops.clear] : [];
  for (const c of clearList) {
    ctx.onClearKind(c);
    if (c === 'all' || c === 'terrain' || c === 'trees') needFullReload = true;
    st.count++;
  }

  const pPatch = ops.planet;
  if (pPatch) {
    const active = ctx.activePlanet();
    if (pPatch.name) active.name = pPatch.name;
    if (typeof pPatch.seed === 'number') active.seed = pPatch.seed;
    const preset = pPatch.preset ?? pPatch.surfacePreset;
    if (preset && active.blankBase) active.surfacePreset = preset as PlanetSurfacePreset;
    const grav = pPatch.gravityY ?? pPatch.g;
    if (typeof grav === 'number') active.gravityY = Math.max(-35, Math.min(-0.2, grav));
    const sky = pPatch.skyHex ?? pPatch.sky;
    if (sky) active.skyHex = sky;
    const fog = pPatch.fogHex ?? pPatch.fog ?? sky;
    if (fog) active.fogHex = fog;
    planetMutated = true; needFullReload = true; st.count++;
    ctx.onPlanetMutated(false);
  }

  const timeH = ops.timeHours ?? ops.time;
  if (typeof timeH === 'number' && Number.isFinite(timeH)) { ctx.onSetTimeHours(((timeH % 24) + 24) % 24); st.count++; }
  if (ops.spawnPoint) { ctx.onSetSpawn(ops.spawnPoint); st.count++; }

  runMacroQueue(ops, ctx, st);

  if (planetMutated || needFullReload) ctx.onPlanetMutated(needFullReload);
  if (Number.isFinite(st.minX)) ctx.onDirtyRect(st.minX, st.minZ, st.maxX, st.maxZ);
  if (st.count > 0 && st.errors.length === 0) ctx.onRecordHash?.(jsonHash);

  const focusRaw = (ops as { focus?: Vec3Op }).focus ?? ops.spawnPoint;
  const explicitFocus = Boolean(focusRaw && Number.isFinite(focusRaw.x) && Number.isFinite(focusRaw.z));
  const wideSpan = Number.isFinite(st.minX) && (st.maxX - st.minX > 520 || st.maxZ - st.minZ > 520);
  const focusPos = explicitFocus && focusRaw
    ? { x: focusRaw.x, z: focusRaw.z }
    : st.fxN > 0
      ? (wideSpan && st.firstFx ? st.firstFx : { x: Math.round(st.sumFx / st.fxN), z: Math.round(st.sumFz / st.fxN) })
      : undefined;

  const segs = [pPatch ? '🌍' : '', st.tN ? `⛰️${st.tN}` : '', st.wN ? `💧${st.wN}` : '', st.fN ? `🌲${st.fN}` : '', st.sN ? `🐾${st.sN}` : '', st.tgN ? `🏷️${st.tgN}` : ''].filter(Boolean);
  const summary = segs.join(' · ');
  if (st.errors.length > 0) {
    const first = st.errors[0];
    const errorText = st.count > 0
      ? `${st.count} مورد اجرا شد (${summary})، اما ${st.errors.length} خطا: ${first.loc} (${first.msg})`
      : `${st.errors.length} خطا: ${first.loc} — ${first.msg}`;
    const aiFixPrompt = `FIX ONLY THESE FAILED STUDIO OPS (${st.count} valid ops were already applied — do NOT repeat them):\n`
      + st.errors.map((e) => `- ${e.loc}: ${e.msg} | ${e.raw}`).join('\n')
      + `\nReply ONLY with ONE compact valid JSON containing the fixed ops.`;
    return { ok: st.count > 0, count: st.count, summary, errorText, aiFixPrompt, focusPos, explicitFocus };
  }
  return { ok: st.count > 0, count: st.count, summary, focusPos, explicitFocus };
}