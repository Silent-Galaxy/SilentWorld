# SilentWorld Studio — Active Tasks (`v0.4.2`)

> Keep `<= 45` lines. Delete resolved rows immediately; keep `Last Session Note` fresh.
> New chat start: *"Start from `docs/Studio.AGENTS.md` and `docs/Studio.TASKS.md`."*

## Locked Architecture
- **Engine**: Real `GameController` (`/studio.html` Blank Planet default; `/` Earth default).
- **Terrain**: `O(1)` 4m `CreatorTerrainGrid` + `CommandBus` 1-stroke Undo/Redo + visual-only drag + physics/map on release.
- **Export**: Compact `silentworld-studio-save.json` (`schemaVersion: 3`) + `WORLD_AI_SUMMARY.md`.

## Active Roadmap (Priority Order)
| ID | Pri | Domain | Goal & Next Step | Touchpoints (`@@PACK`) | Status |
| --- | --- | --- | --- | --- | --- |
| `CREATOR-01C` | `P0` | `roads/tunnels` | Add first-class `road` polyline DSL (`asphalt`/`cobble`/`mud`, curbs, grading, `NACTO/AASHTO` widths) + click-point Spline roads + bridges (Rapier deck) + mountain tunnels (`holeMask`+`Trimesh` or trench+roof) + ski slopes | `WorldPatchDsl.ts`, `TerrainSampler.ts`, `PhysicsWorld.ts`, `SceneManager.ts`, `CreatorPanel.ts` | next |
| `EARTH-GEN-01` | `P1` | `scale/seasons` | Lift `4 km` limit via `PlanetDef.radius` (`32–64 km`, dynamic `uPlanetRadius`, moving `WorldMapTopoCache`; note Floating Origin for `>64 km`) + continental ocean/climate zero-byte base + extra PBR ground materials & 4-season/snowLine shader (`uSeason`, `uSnowLineY`, tree `setColorAt`) + optional 16-bit PNG DEM | `WorldConfig.ts`, `PlanetTerrainBase.ts`, `TerrainShaderChunks.ts`, `WorldMapTopoCache.ts` | planned |
| `CREATOR-01D` | `P1` | `prefabs/space` | Placeable 3D `castle`/`shop`/`cabin`/`tower`/`wall`/`lamp_row` + repeat patterns & interior props (linked to `tag` anchors), glowing `star` (Sun) in `PlanetGlobeView`, expanded `Ara 3D Gen` (`lite/game`) NPC skins, MVCL cartridge export | `WorldOverrideOps.ts`, `PlanetGlobeView.ts`, `ModelAssetLoader.ts`, `scripts/build-npc-skins.mjs` | planned |
| `CREATOR-02B` | `P2` | `sandbox/rig` | Non-destructive live test drawer for Explorer bones/joints, vehicle steering/handling, lighting & day-night timeline | `ExplorerPoseBinder.ts`, `RigSockets.ts`, `VehicleHandling.ts`, `WorldTimeController.ts` | planned |

## Future-Chat Quick Guide
- **Zero-Re-Read Rule**: Read `docs/Studio.AGENTS.md` §4-§5 + this board first; `@@PACK` ONLY the target row's `Touchpoints`.
- **Current AI Gap**: Ground surfaces (`biome`: `grass|sand|mud|cobble|concrete|asphalt`) work today, while polyline `road`, `bridge`, `tunnel`, `ski`, 3D `prefabs`/interiors, `4` seasons, and `>4 km` planets are tracked above.

## Last Session Note
- Completed `STUDIO-WATER-01` (`v0.4.2`): fixed steep-alpine `lake` & `river` clipping/dry gaps (`AiMacroWater.ts` level shoreline rim, deeper bed cut, monotonic downhill flow + `WATER_STEP_M` water bounds, `CreatorWaterMesh.ts` `groundH < avgY - 1.6` uphill-spike fix), split `AiOpsExecutor.ts` & `AiMacroTerrain.ts` `<= 200` lines (`AiMacroRunner.ts` + `AiMacroWater.ts`), forwarded `WorldPatchDsl.ts` water/biome tags, preserved painted `biome` weights on alpine terrain (`CreatorTerrainGrid.ts`, `CreatorWorldState.ts`, `PlanetTerrainBase.ts`, `TerrainShaderChunks.ts`, `AlpineTerrainShader.ts`), and cleaned `AiMagicPromptBuilder.ts` unused imports. Next: `CREATOR-01C`.