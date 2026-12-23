# SilentWorld3D — Active Tasks, Bugs & Perf Ledger

> Keep tiny (`<= 45` lines). Delete resolved rows immediately (Git preserves history; record only non-obvious 1-line traps in `AGENTS.md` §17).

## 1. Active Ideas (`TaskAgent`, Priority Order)
| ID | Pri | Domain | Goal & Next Step | Target Files | Status |
| --- | --- | --- | --- | --- | --- |
| `CREATOR-01` | `P0-MAIN` | `creator/studio` | **Priority #1 (§20, `v0.4.0`)**: Studio (`docs/Studio.TASKS.md`) — done: seeded Planet Surfaces, hydraulic water pour/drain, forest scatter, Space Navigator M3 HUD, Blank Map sync & AI Ops; next: Spline roads/bridges (`CREATOR-01C`) | `docs/Studio.TASKS.md`, `CreatorWaterGrid.ts`, `SpaceNavigatorOverlay.ts` | in-progress |
| `WATER-00` | `P0-GATE` | `water/sea/aq` | Enforce §15 AAA Water Standard (done: `WATER-UNIFY`, waterfall distant impostor LOD, fixed gorge/bridges + broad `6.8m` Plaza Lake & pier, topo/bathymetry map+teleport; next: Ocean FFT swells & Sea underwater biomes) | `WaterPresets.ts`, `WaterwayLayout.ts`, `AlpineMountainView.ts`, `WorldMapCanvas.ts` | in-progress |
| `CREATOR-02` | `P1` | `creator/rig` | Procedural repeat/city-block & planet builder + live rig/bone, steering & lighting/timeline sandbox drawer | `WorldOverrideOps`, `PlanetGlobeView.ts`, `EntityInspector.ts`, `VehicleHandling.ts` | planned |
| `TASK-01` | `P0` | `terrain/sea` | Distant mountains, plains, swamps, forests + deep oceanarium-grade sea/underwater (`WATER-00` §15) + weather/seasons using PBR textures | `TerrainSampler.ts`, `WaterShaderEffects.ts`, `TextureLibrary.ts`, `ChunkDataBuilder.ts` | planned |
| `TASK-02` | `P1` | `zoo/snakes` | Polish zoo details; fix repetitive shelter cycles & add varied snake/animal animations | `ZooSnakeLogic.ts`, `ZooHerdBehaviors.ts`, `ZooShelterScheduler.ts` | planned |
| `TASK-07` | `P1` | `audio/sfx` | Immersive 3D audio: surface/speed footsteps (player+NPC), horse hooves, punchy car/gear SFX, zoo/NPC voices, rain/nature & music | `ExplorerAudio.ts`, `VehicleAudio.ts`, `SceneManager.ts` | planned |
| `TASK-03` | `P2` | `stable/herds` | Diverse non-repetitive Stable herd behaviors & shelter cadence | `StableHerdBehaviors.ts`, `StableShelterScheduler.ts` | planned |
| `TASK-04` | `P2` | `military/infra` | Expand Airport, Military Base & Military Power Plant | `MilitaryBaseLayout.ts`, `MilitaryBaseView.ts`, `SurfaceZones.ts` | planned |
| `TASK-05` | `P2` | `world/coaster` | Aerial rollercoaster / sky tram across city & zones with height clearances | `WORLD_MAP.md`, `WorldConfig.ts` | planned |
| `TASK-08` | `P2` | `npc/living` | Horse-riding NPCs, jobs/shift swaps/closed shops, hair growth & barbershop + long-range bird/animal migration | `NpcRoutes.ts`, `NpcHumanModel.ts`, `WildlifeBirdBehavior.ts` | planned |
| `TASK-06` | `P3` | `world/planets` | Multi-planet expansion & travel | `PlanetGlobeView.ts` | planned |

## 2. Open Bugs (`BugAgent`, Priority Order)
| ID | Pri | Domain | Symptom & Root Cause | Files | Status |
| --- | --- | --- | --- | --- | --- |
| `BUG-01` | `P0` | `terrain/zoo` | `west_mud_flats` (`-140,110 r=48`) overlaps `city_zoo` (`aviary/snakes/goats`) + `ave_west`/`ave_south` | `SurfaceZones.ts` | open |
| `BUG-02` | `P0` | `terrain` | Obsolete `zoneId === 'helipad_central'` check (should be `'military_airbase'`) | `ChunkDataBuilder.ts:97` | open |
| `BUG-06` | `P0` | `zoo/fish` | Aquarium/sky/reef fish suddenly teleport | `ZooAquariumSchool.ts`, `ZooSkyAquarium.ts`, `ZooManager.ts`, `AnimalVisualPool.ts` | open |
| `BUG-07` | `P0` | `zoo/frogs` | Frogs move poorly and get stuck in paludarium soil/rocks | `ZooAquariumLayout.ts`, `ZooHerdBehaviors.ts`, `ZooManager.ts` | open |
| `BUG-09` | `P0` | `npc/collision` | NPCs walk through player (no solid player-NPC body collision) | `NpcSteering.ts`, `NpcHumanModel.ts`, `ExplorerObstacles.ts` | open |
| `BUG-10` | `P1` | `explorer/hands` | Player arms/hands float in mid-air with no unified idle/action/prop standard | `ExplorerMeshFactory.ts`, `ExplorerGaitSolver.ts`, `ExplorerClipLoader.ts` | open |
| `BUG-03` | `P1` | `zoo/snakes` | `bodyScratch.y=4.2` & trailing `spineX/Z[1..5]` not pushed out of boulders/walls | `ZooSnakeLogic.ts` | open |
| `BUG-04` | `P1` | `horse/carrot` | Carrot snaps from hand during `'biting'`, no `play('eat')` for carrot, player target lacks `petLook`, `head` fallback | `HorseCarrotBehavior.ts`, `CarrotPropView.ts`, `HorseMeshFactory.ts`, `HorseGaitHelper.ts` | open |

## 3. Performance Watch (`PerfAgent`)
| ID | Pri | Domain | Bottleneck / Debt | Files | Status |
| --- | --- | --- | --- | --- | --- |
| `PERF-01` | `P2` | `npc/wildlife` | Legacy §14 debt: simulation AI in `src/view/` + inline sine gait | `WildlifeManager.ts`, `WildlifeBehaviors.ts`, `NpcHumanViews.ts` | open |