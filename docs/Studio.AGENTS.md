# Studio Engineering Constitution (`v0.4.1` — Unified Engine)

Creator Studio (`/studio.html` & `[B]`) runs on the **real `SilentWorld` engine** per `AGENTS.md` §20 (`CREATOR-01` / `CREATOR-02`).

## 1. Session Start Gate (Minimal Token Protocol)
1. Read `AGENTS.md` §17(#4)/§20 and `docs/Studio.TASKS.md` first — **do NOT re-read already-finished files**.
2. Pick the highest-priority open row in `docs/Studio.TASKS.md` and `@@PACK` ONLY its `Touchpoints`.
3. Keep all new/refactored `.ts` files **<= 200 lines** and Zero-GC in 60Hz `tick()`/`render()`.

## 2. Already Implemented & Locked (Do Not Reinvent)
- **Isolated Entry**: `studio.html` -> `src/studio/main.ts` -> `GameController({ studioMode: true })` (starts on Blank Planet; `/` always boots Earth).
- **O(1) Sculpt & Cross-Planet Copy/Paste**: `CreatorTerrainGrid.ts` + `CreatorTerrainStore.ts` + `CommandBus.ts` (`4m` sparse height/biome grid, C2 quintic softness, 3x3 Smooth, Lock Target Y, `copyRegion`/`pasteRegion`, 1-stroke Undo/Redo, JSON Save/Load + `WORLD_AI_SUMMARY.md`).
- **Detached Camera & Clean Blank Planet**: `WorldModel.ts` damped `creatorDetached` 3D flight (`hideExplorerMesh`), `InputController.ts` lock-free mouse + right-drag orbit, `TERRAIN_DETAIL_UNIFORMS.uEarthDetailsMask = 0` (no Earth roads/shores), and isolated blank entity/detail pools (`🐾 Details`).
- **Space Orbit & Multi-Planet**: `PlanetGlobeView.ts` fixed `PlanetDef.space` coordinates + `Space` view (`[G]`) + raycast click-to-land + custom orbit distance/radius + `WorldModel.setPlanetGravity`.
- **M3 UI & WoW Map**: `CreatorDockView.ts` + `CreatorPanel.ts` (3 tabs, no `backdrop-filter`); `WorldMapPalette.ts` + tiled `WorldMapTopoCache.ts` (`invalidateMapTopoRect`) + `WorldMapOverlays.ts` + `dblclick`/click teleport.

## 3. Active Standards & Open Rules
- **Dirty Sync Only**: Visual chunk rebuild during drag (`rebuildPhysics = false`); Rapier collider rebuild + `invalidateMapTopoRect` on stroke end.
- **No Blank Leaks**: Any new map overlay, tree scatter, or water system MUST check `blankPlanet` / active `PlanetDef.id` so Earth and custom planets stay isolated.
- **Water & Foliage Reuse**: Water pouring/waves/colors MUST extend `WaterPresets.ts` + `StylizedWaterShader.ts` + `UnderwaterEffects.ts` (per `AGENTS.md` §15); trees/grass MUST reuse `TreeGeometryBuilder.ts` + `ChunkPropsLayer.ts` instancing (per §11).
- **Verification Gate (PowerShell 5.1)**: `npm run typecheck; if ($?) { npm run build }` and `npm run map:check`.

## 4. Live WorldPatch DSL & AI Ops v2 Contract (`WorldPatchDsl.ts` + `AiOpsExecutor.ts`)
- **Two-Step Magic Prompt (`AiMagicPromptBuilder.ts`)**: Sends pure protocol (`Ready.` handshake + `glTF 2.0`/`NACTO`/`AASHTO`/Angle-of-Repose `r >= 1.6*h` metrics + engineering standards, zero upfront world dump). Uses `@@ASK ... @@END` (`AiContextQuery.ts`) for read-only slices (`here`, `planet`, `earth`, `area`, `tags`, `spawns`, `at`).
- **Build Syntax (`@@WORLD ... @@END`, JSON also accepted)**: Executed via **5-phase pipeline** (`0: tag` -> `1: hill/ridge/raise` -> `1.5: canyon/dig` -> `2: smooth/flat wide->narrow` -> `3: biome/lake/sea/river/pour/drain` -> `4: forest` -> `5: spawn`). Supports `@tag`/`@player`/`@tag+dx,dz`, auto-teleport to `spawn`/`focus`, `AiJsonParser.ts` (prose/fence strip + line `FIX`), and `AiJsonHistory.ts` (per-planet duplicate guard + force re-apply).
- **M3 AI Console (`CreatorAiBoxHelper.ts` + `CreatorPanelDom.ts`)**: Status banner (`waiting`/`ask`/`ok`/`warn`/`err`), manual `Paste`/`Copy`/`Clear` (`user-select: text`), expandable output box, and duplicate confirm button.
- **Shader & Terrain Guards**: `AlpineTerrainShader.ts` gates `skiRaw`/`mtnRoadMask` by `uEarthDetailsMask`; `CreatorFoliageGrid.ts` skips `slope > 0.62` & water; `WorldAiSpawnHelper.ts` snaps land spawns to dry walkable ledges; `CreatorWaterMesh.ts` averages wet corners and tucks steep dry edges.

## 5. Engine Boundaries & Approved World-Builder Patterns
- **Tunnels (`CREATOR-01C`)**: `CreatorTerrainGrid` is a 2.5D heightfield (1 Y per X,Z). Implement via portal `holeMask` + Rapier `Trimesh`/cuboid tube OR trench + overpass rock roof.
- **Planar Curved World vs Space Spheres**: Ground physics runs on a `4096x4096m` plane (`WorldCurveShader` visual horizon curve, `-Y` gravity); Space view (`[G]`) renders 3D spheres (`PlanetGlobeView`). True 360° spherical walking requires a full Cube-Sphere rewrite.
- **4 Seasons & WebGL2 Budget**: Keep custom samplers `<= 12` (`AGENTS.md` §5); implement seasons via lightweight shader uniforms (`uSeason`, `uSnowLineY`) + `InstancedMesh.setColorAt`.
- **Large Real-World Maps (Iran / Earth)**: Never ask LLMs for raw 4m DEM grids; use compact procedural macros (`ridge`, `river`, `seaLevel`) for stylized worlds or a compact 16-bit heightmap/DEM importer for real topography.