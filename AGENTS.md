# Project Engineering Constitution (SilentWorld3D - MVC-L)

Stack: Vite 8 + Strict TypeScript 5.9 + Three.js (`0.187+`) + Rapier3D (`@dimforge/rapier3d-compat`) + HTML/CSS HUD.

## 1. Strict MVC-L Layer Isolation
- **Model (`src/model/`)**: Pure TypeScript simulation ONLY. ZERO imports from `three`, DOM (`window`, `document`), or audio. Must stay portable to a headless Node/Bun server.
- **View (`src/view/`)**: Read-only visual projection (`three/`, `ui/`, `audio/`). Reads `WorldSnapshot` or subscribes to `EventBus`; NEVER mutates simulation state.
- **Controller (`src/controller/`)**: Fixed-timestep `60Hz` loop (`GameController.ts`) & keyboard/mouse input (`InputController.ts`).
- **Language (`src/language/`)**: All user-facing strings live in `locales.ts` via `LanguageManager` (`RTL`/`LTR`).

## 2. File Size & Submodule Rule (<= 200 Lines)
- Hard limit: Keep every `.ts` file **under 200 lines** (ideal: 50-175 lines).
- Split by Single Responsibility into dedicated subfolders before exceeding ~180 lines.
- No circular imports (`core -> model/world/data -> TerrainSampler -> ChunkDataBuilder -> WorldTypes / WorldCameraRig / WorldMountHelpers -> WorldModel`).

## 3. Feature Isolation, Fault Boundary & Verification Gate
- Independent subsystems communicate via `EventBus` or read-only `WorldSnapshot` contracts.
- Wrap optional subsystem ticks in `SafeRunner`.
- **Mandatory check after edits**: `npx tsc --noEmit` and `npm run build` must pass with zero errors.

## 4. Asset & Size Budget (< 50 MB Total `public/`)
- Keep total `public/` assets strictly **under 50 MB** (`<= 10 MB` per `.glb` model, max `1K` JPG textures). NEVER add 4K/8K maps or heavy multi-file raw animation dumps.
- Textures: **CC0 Poly Haven 1K PBR JPG** (`<slug>_{diff,nor_gl,arm}_1k.jpg`), loaded by `TextureLibrary.ts` with instant `FallbackTextures.ts` canvases. Normal maps MUST use **OpenGL (`+Y` up, `nor_gl`)**, NEVER DirectX (`nor_dx`).
- Active explorer GLB: `public/models/explorer.glb` IS **Quaternius `UAL1_Standard.glb` (`7.74 MB`, CC0 1.0)** (65-bone UE5 Mannequin rig with 43 embedded clips: `Idle_Loop`, `Walk_Loop`, `Jog_Fwd_Loop`, `Sprint_Loop`, `Crouch_Idle_Loop`, `Jump_Loop`, etc.), wired via `"explorer": "/models/explorer.glb"` in `public/models/manifest.json`. Do NOT replace with sci-fi/armored `Soldier.glb`.
- `ModelAssetLoader.ts` MUST set `frustumCulled = false` on `SkinnedMesh` and `root.updateMatrixWorld(true)` before measuring bounds.

## 5. WebGL2 Sampler Limit & CSM Shadow Standard
- WebGL2 guarantees **16 texture units** (`MAX_TEXTURE_IMAGE_UNITS`). With 3-cascade `CSM` (`3` shadow samplers) + `PMREM` `envMap` (`1` sampler), custom shaders MUST keep total samplers **<= 12** (terrain uses **3**).
- Terrain textures (`grass`, `mud`, `sand`, `cobble`, `concrete`, `asphalt`) MUST stay packed in two `512x512 x 6` `DataArrayTexture`s (`generateMipmaps = true`, `RGBAFormat`, `highp sampler2DArray`, `textureGrad` in uniform control flow for anti-repetition dual-scale sampling).
- **CSM Hook Rule**: NEVER call raw `csm.setupMaterial(mat)` on materials that already use `onBeforeCompile` (`TerrainMaterial`, `WorldCurveShader`, `TreeWindShader`) — ALWAYS use `attachCsmToMaterial(csm, mat)` in `WorldCurveShader.ts` so shader hooks chain instead of overwriting.
- `SceneManager` uses `THREE.PCFShadowMap` (already soft in Three.js r182+; avoid deprecated `PCFSoftShadowMap`).

## 6. 3D Material Standard (Khronos glTF 2.0 PBR + Disney BRDF)
- **Strict Dielectric vs Metal Rule**: Non-metals (concrete, brick, asphalt, terrain, bark, foliage, cloth, leather, skin) MUST set `metalness: 0.0`. Fractional metalness (`0.1-0.4`) on stone/concrete is forbidden. Only real bare metals use `metalness: 0.85..1.0`.
- Organic cloth, skin, and hair use `THREE.MeshPhysicalMaterial` with calibrated `sheen` (`0.2..0.45`) and `roughness` (`0.55..0.92`).
- Albedo maps use `THREE.SRGBColorSpace`; Normal/ARM data maps use `THREE.NoColorSpace` (linear). `ARM` channel order is strictly `R=AO, G=Roughness, B=Metalness`.
- Keep base albedo RGB inside physical reflectance bounds (`0.04..0.85` linear; no `#000000` or `#ffffff` base surfaces) to preserve `ACESFilmicToneMapping` headroom.

## 7. 3D UI / HUD Standard (Material Design 3 Spatial HUD)
- Follow **Material Design 3** adapted for 3D games: translucent glass surfaces (`backdrop-filter: blur`), `8px` spacing grid, `>= 4.5:1` text contrast, `font-variant-numeric: tabular-nums` on live gauges, M3 emphasized easing (`cubic-bezier(0.2, 0, 0, 1)`), logical CSS (`RTL`/`LTR`), and `<= 15%` screen occlusion.

## 8. Coordinate, Character & Locomotion Standards
- Right-handed Y-up (`+X` East, `+Y` Up, `+Z` South, `-Z` North). World is `4096m x 4096m` (`128m` chunks, `32x32` segments).
- **Heading convention**: Vehicles & Horse face `+Z` when `yaw = 0`; Explorer faces `-Z` when `yaw = 0`.
- **Human Locomotion (`ExplorerModel.ts` + `ExplorerGaitSolver.ts` + `ExplorerMeshFactory.ts`)**:
  - Realistic speed & inertia (`~4.5 m/s` brisk walk/jog, `~9.7 m/s` sprint), surface traction (`asphalt/concrete/cobble/grass/sand/mud`), slope slowdown & cliff slide, coyote time + jump buffer + landing impulse, obstacle sliding (`ExplorerObstacles.ts`), surface footstep particles (`FootstepEffects.ts`) + procedural Web Audio (`ExplorerAudio.ts`).
  - `ExplorerMeshFactory.ts` drives `UAL1_Standard.glb` (`+Z` rotated `PI` to `-Z`) using phase-warped `crossFadeTo(..., 0.2, warp)` across `Idle_Loop` / `Walk_Loop` / `Jog_Fwd_Loop` / `Sprint_Loop` / `Jump_Loop` / `Crouch_Idle_Loop`, with `ExplorerGaitSolver.ts` (`58%` stance / `42%` swing fallback) active whenever `.glb` is absent.
- **Horse Locomotion (`HorseModel.ts` + `HorseMeshFactory.ts`)**:
  - Supports 4-beat Walk (`LF-RH-RF-LH`), 2-beat Diagonal Trot, 3-beat Asymmetric Canter/Gallop with knee/hock flexion & head counterbalance (or optional `"horse_kurd"` GLB).
- **Camera & Input**: Decouple camera `yaw/pitch` from entity heading (`WorldCameraRig.ts`); `InputController.ts` uses `unadjustedMovement` + warp/spike filtering + drag-look fallback; `V` toggles 3rd/1st person on foot.

## 9. Directory Map
- `public/models/manifest.json`: Optional GLB overrides (`peugeot405`, `army_heli`, optional `explorer`, `horse_kurd`).
- `src/model/world/data/`: `SurfaceZones.ts` (roads & biomes), `WardrobeConfig.ts`, `InitialVehicles.ts` (spawns).
- `src/view/three/`: `SkyDomeGlsl.ts` + `SkyDomeShader.ts` + `SkyPresets.ts` + `SkyAtmosphere.ts` (Early-Z Rayleigh/Mie sky, 2-tap clouds, 2-cascade CSM, PMREM IBL), `PostProcessPipeline.ts`, `TerrainMaterial.ts`, `TreeBranchMesher.ts` + `TreeGeometryBuilder.ts`.

## 10. Anti-Guessing & "OpenCart MVC-L" Socket Contract (Read First!)
- **Zero Blind Guessing Rule**: NEVER invent dimensions, proportions, or attachment coordinates (`saddleY`, `mouthZ`, `seatOffset`, `Box3` approximations) for any `*SculptBuilder.ts` or `.glb` file you have not read in the current chat context. Ask for the exact file or read the socket contract first.
- **Standard Mount Socket Contract (`src/view/three/RigSockets.ts`)**: Every mountable rig (Horse, Car, Helicopter) exposes `MountSocketRefs` (`seat`, `barrelHalfWidth`, optional `leftFootPeg`/`rightFootPeg`/`leftGrip`/`rightGrip`) directly from its builder/loader. `ExplorerMeshFactory.ts` reads `seat.getWorldPosition()` / `getWorldQuaternion()` and `barrelHalfWidth` — zero hardcoded rider magic numbers.
- **Rig Specification & Live JSON Inspector (`public/models/entity-specs.json` + `Shift+C`)**:
  - Static dimensions, sockets, driver seats, and clips live in `public/models/entity-specs.json`.
  - Pressing **`Shift+C`** while mounted/on-foot runs `EntityInspector.ts` and copies a complete live JSON report (exact live Three.js node tree, positions, sizes, sockets, steering pivots, and physics snapshot) to clipboard so the user can paste exact ground-truth entity data into any AI chat.
- **Active Procedural Horse & Wildlife (`procedural-animals`)**:
  - `HorseMeshFactory.ts` now instantiates `createAnimal('horse', { variant: 'darkbay', quality: 'high', ground: sampleTerrain })` asynchronously in a Web Worker (keeping `group` at identity `(0, 0, 0)` per contract!) while using `HorseSculptBuilder.ts` only during the ~1s worker warmup.
  - `attachments.seat` & `attachments.stirrups` are mapped to `MountSocketRefs` via `HorseVisual.getSockets()`.
  - `WORLD_STRUCTURES` is cleared (open terrain without city houses). `WildlifeManager.ts` + `WildlifeBehaviors.ts` + `StableAndLakeView.ts` populate: **Central Ranch & Stables** at `(46.36, 25.65)` (`horse`, `goat`, `dog`, `cat`, `rabbit`), overhead sky birds (`eagle`, `crow`, `owl`), and **West Wilderness Oasis Lake** at `(-340, -110)` (`duck`, `deer`, `rabbit`, `wolf`, `tiger`, `bear`).
- **Minimal Context Bundles for Future AI Chats** (only request the files for the target module):
  - *Horse / Rider Seating*: `vite.config.ts`, `src/model/entities/horse/HorseModel.ts`, `src/view/three/HorseSculptBuilder.ts`, `src/view/three/HorseGaitHelper.ts`, `src/view/three/HorseMeshFactory.ts`, `src/view/three/ExplorerMeshFactory.ts`.
  - *Car Steering / Handling*: `src/model/entities/vehicle/IranianCarPresets.ts`, `VehicleHandling.ts`, `VehicleStability.ts`, `VehicleMeshFactory.ts`.
  - *Terrain / World / Sky*: `TerrainSampler.ts`, `SurfaceZones.ts`, `TerrainMaterial.ts`, `SkyAtmosphere.ts`.