<div align="center">

# SilentWorld3D

**A living 4 km × 4 km open-world 3D browser sandbox — and the modular engine foundation behind my upcoming games.**

[**Play Live Demo**](https://silent-world.amiralisalehpoor.workers.dev) · [**Report Bug / Feedback**](https://github.com/Silent-Galaxy/SilentWorld/issues) · [**معرفی کامل فارسی**](#-معرفی-کامل-پروژه-به-زبان-فارسی)

[![Three.js](https://img.shields.io/badge/Three.js-0.187+-000000?logo=threedotjs&logoColor=white)](https://threejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9_Strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Rapier3D](https://img.shields.io/badge/Physics-Rapier3D_0.21-F97316)](https://rapier.rs/)
[![Vite](https://img.shields.io/badge/Build-Vite_8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Cloudflare Workers](https://img.shields.io/badge/Hosted-Cloudflare_Workers-F38020?logo=cloudflare&logoColor=white)](https://silent-world.amiralisalehpoor.workers.dev)
[![Bilingual](https://img.shields.io/badge/UI-Persian_RTL_%2F_English_LTR-10B981)](#bilingual--spatial-hud-design)
[![Version](https://img.shields.io/badge/Version-0.4.2-0EA5E9)](#-whats-new--release-history)

</div>

---

## Table of Contents

- [Welcome to SilentWorld3D (The Short Version)](#-welcome-to-silentworld3d-the-short-version)
- [Cool Features Worth Trying Right Now](#-cool-features-worth-trying-right-now)
- [What's New & Release History](#-whats-new--release-history)
- [The Story & Deeper Vision](#-the-story--deeper-vision)
- [7-Angle Architectural Analysis (Diagrams)](#-7-angle-architectural-analysis)
- [Security, Privacy & Fault Isolation](#-security-privacy--fault-isolation)
- [Zero-Cost Open Resources, Textures & Languages](#-zero-cost-open-resources-textures--languages)
- [Controls Cheat Sheet](#-controls-cheat-sheet)
- [Run Locally & Deploy](#-run-locally--deploy)
- [Roadmap](#-roadmap)
- [Collaborate with AI (AiPatch) & Deploy Your Own](#-collaborate-with-ai-aipatch--deploy-your-own)

- [In-Game World Map, Developer Inspectors & Custom Mountains](#-in-game-world-map-developer-inspectors--custom-mountains)

- [معرفی کامل پروژه به زبان فارسی](#-معرفی-کامل-پروژه-به-زبان-فارسی)

---

## 🌍 Welcome to SilentWorld3D (The Short Version)

Imagine clicking a single link in your browser—on a laptop or a phone—and stepping straight into a **4096 m × 4096 m 3D open world** with **no download, no launcher, and no paywall**.

You spawn in a sunlit plaza surrounded by rolling hills, paved highways, and off-road trails. Within seconds you can sprint and slide across grass or asphalt, summon and drive a **Peugeot 405**, **Saipa Pride 131**, **Paykan Classic**, **Nissan Zamyad**, or **Ferrari**, ride any of **5 horses**, pilot a **helicopter**, visit a **20-species zoo & overhead Sky Aquarium**, ride **5 animated carnival attractions**, climb **765 m Mount Silent** past alpine waterfalls, or trek out to the **wilderness oasis lake** where predators and prey roam on their own.


- **Instant Play**: Hosted as static assets on Cloudflare Workers — open [`silent-world.amiralisalehpoor.workers.dev`](https://silent-world.amiralisalehpoor.workers.dev) and explore.
- **Desktop & Mobile Ready**: Full Pointer-Lock mouse/keyboard support **plus** an automatic, drag-and-drop customizable **Mobile Touch HUD**.
- **Bilingual Native**: Press `L` anytime to flip the entire interface seamlessly between **English (LTR)** and **Persian (RTL)**.

---

## ✨ Cool Features Worth Trying Right Now

1. **Iranian Classics Meet Real-Time Drift Tuning (`G`)**: Summon and drive iconic Iranian vehicles (`Saipa Pride 131`, `Peugeot 405 GLX`, `Paykan Classic`, `Nissan Zamyad Blue`) or a sports coupe, then press `G` to tweak suspension, ABS, and drift physics live while driving.
2. **Garage & Animal Spawner (`B`)**: Spawn any vehicle or animal right in front of you—custom spawns persist locally across reloads.
3. **Wardrobe Boutique (`E`)**: Visit the boutique west of the plaza (`-44.25, 22.01`) to switch between **7 playable skins** (`Explorer`, `Photographer`, `Street Hoodie`, `Gentleman`, `Executive`, `Garden Dress`, `Road Worker`).
4. **Mount Silent Alpine Peak & Amusement Park**: Ascend the **765 m alpine peak** with **3 waterfalls, alpine marsh, ski piste, stairs, and mountain road**, or explore the **Amusement Park (`686, -583`)** featuring **5 animated rides** (Ferris Wheel, Carousel, Pirate Ship, Wave Swinger, and 26.6 m Drop Tower) plus carnival stalls.
5. **20-Species Zoo, Optical Aquariums & Sky Aquarium**: Explore 12 biome enclosures with **diegetic 3D shelters & doorway emergence**, an optical shark tank, reef basin, frog paludarium, elevated aviary, and a **curved overhead Sky Aquarium**—powered by Snell's Window/TIR, volumetric god-rays, Voronoi caustics, interactive ripples, planar reflections, and wet-shore shaders.
6. **Zero-Stutter Procedural Horses & Living Ranch**: Ride **5 distinct horses** (async Web Worker generation with walk/trot/gallop gaits, rearing, carrot feeding, and ranch waste/sweeper NPC routines).
7. **True 1st-Person Body (`V`) & Adaptive FPS Guard**: Toggle 1st-person while keeping your full body/legs visible (head hidden only from camera, preserved in shadows), backed by forward-cone culling and a closed-loop `PerformanceGovernor` (with optional `FSR-CAS` sharpening & `Bloom`).
8. **Dynamic Atmosphere (`T`) & `Shift+C` Rig Inspector**: Cycle **Day**, golden **Sunset**, and starry **Night** with headlights (`H`), or press `Shift+C` (`Alt+C` for coords) to copy a live JSON rig & socket snapshot.


---

## 🚀 What's New & Release History

### `v0.4.2` — Steep-Alpine Water Fix (`STUDIO-WATER-01`), Biome Blending Preservation & Studio Macro Split
- **Steep-Alpine `lake` & `river` Polish (`AiMacroWater.ts` + `CreatorWaterMesh.ts`)**: Added level shoreline rims (`rimY` cut-and-fill embankments), deeper submerged channel/bowl carving, monotonic downhill river grading + `WATER_STEP_M` water bounds with existing-water junction protection, and fixed `CreatorWaterMesh.ts` pulling shoreline corners uphill onto steep cliffs (`groundH < avgY - 1.6`).
- **Biome Blending & Studio DSL Improvements (`AlpineTerrainShader.ts` + `CreatorWorldState.ts` + `WorldPatchDsl.ts`)**: Preserved painted `grass`/`sand`/`mud`/`cobble` biomes on high/steep Blank Planet `alpine` slopes, normalized base & shader terrain weights, and forwarded water style + `tag`/`note`/positional `biome` options in `WorldPatchDsl.ts`.
- **Modular `<= 200`-Line Creator Pipeline (`AiOpsExecutor.ts` + `AiMacroRunner.ts`)**: Split `AiOpsExecutor.ts` and `AiMacroTerrain.ts` into clean `<= 200`-line modules (`AiMacroRunner.ts`, `AiMacroWater.ts`) with an acyclic dependency DAG and cleaned up `AiMagicPromptBuilder.ts`.

### `v0.4.1` — Self-Contained AI Magic Prompt, AI Ops v2 Macros, Named World Tags & Blank-Planet Wildlife/NPCs
- **Zero-Code-Read AI Magic Prompt (`AiMagicPromptBuilder.ts`)**: Upgraded Studio's AI Copy export into a self-contained prompt containing the live planet/player pose, saved named `tags`, occupied Earth roads/zones (`SurfaceZones` SSOT) to prevent collisions, and the compact AI Ops v2 DSL cheatsheet so fresh AI chats can generate valid world-building JSON immediately.
- **AI Ops v2 & Macro Builders (`AiOpsExecutor.ts` + `AiMacroTerrain.ts`)**: Added live active-planet patching (`planet` preset, gravity, sky/fog + Rapier/chunk reload), `timeHours`, `clear`, polyline `ridge` (mountain ranges/canyons), directional `river` carving + water flow, one-line `sea` flooding, smart `pour` (`fillY`/`repeat`), and `drain`.
- **Blank-Planet Animals, NPCs & Named Tags (`CreatorTagsAndSpawns.ts` + `WorldAiSpawnHelper.ts`)**: Fixed custom animal/bird rendering on blank planets (`EntityViewsManager` + `WildlifeManager.updateCustomOnly`), added custom patrol/shopkeeper NPCs (`NpcHumanViews` `skinKey`), per-planet spawn persistence, and reusable `tag` / `"at"` spatial anchors (`island_1`, `shop_1`, etc.).

### `v0.4.0` — Seeded Planet Surfaces, Hydraulic Water Pour/Drain, Forest Scatter, M3 Space Navigator & AiPatch Ops
- **Real Seeded Planet Surfaces & Studio Grid (`PlanetTerrainBase.ts` + `TerrainShaderChunks.ts`)**: Added 5 planet surface presets (`rolling`, `flat`, `canyon`, `archipelago`, `alpine`) driven by `PlanetDef.seed` + custom planet sky/fog tinting in `SkyAtmosphere`, plus a zero-sampler toggleable `10m`/`50m` Studio Grid and terrain-hugging brush gizmo (`CreatorSceneHelper.ts`).
- **Hydraulic Basin Water Pour & Forest Scatter (`CreatorWaterGrid.ts` + `CreatorWaterMesh.ts` + `CreatorFoliageGrid.ts`)**: Pour water downhill into dug craters/valleys with volume-conserving flood-fill, live wave height/speed & shallow/deep color sliders, full swimming/buoyancy/underwater/ripple physics (`WaterZones`, `WaterRippleSimulator`), and instanced `Broadleaf`/`Pine`/`Cypress` forest painting.
- **Clear M3 Space Solar System Navigator (`PlanetGlobeView.ts` + `SpaceNavigatorOverlay.ts`)**: Fixed orbital coordinates, visible orbital & selection rings, live ghost spawn preview when creating planets, screen-projected M3 Planet Beacon Chips (`🎯 Focus` / `🛬 Enter` + off-screen direction arrows), and clean `MAP-SYNC` Blank Planet map isolation.
- **AiPatch-Native Studio Workflow (`AiPatchExporter.ts`)**: One-click `AiPatch` Game Spec export + live **Apply AI Ops JSON** importer in the Studio Save/AI tab to build terrain, lakes, forests, and planets directly from AI JSON.

### `v0.3.0` — Isolated World Creator Studio (`/studio.html`), `O(1)` 4m Sculpt/Copy-Paste Engine, Space Planets & WoW Cartographic Map
- **Isolated World Creator Studio (`studio.html` + `B` + `src/model/creator/`)**: Launched a real-engine multi-entry studio (`/studio.html` boots straight onto a clean Blank Planet; main game `/` remains untouched with `[B]` toggle). Features a `Material Design 3` Top Bar + Tool Rail + 3-Tab Inspector (`Brush` / `Space` / `Save`), detached damped Free-Fly Editor Camera (no character obstruction, right-drag orbit, wheel zoom, zero PointerLock capture), and one-click **`👤 Play Character`** drop-in.
- **`O(1)` Sparse `4m` Terrain Grid & Cross-Planet Copy/Paste (`CreatorTerrainGrid.ts` + `CommandBus.ts`)**: Instant Raise, Dig, Flatten, 3x3 Gaussian Smooth, Biome Painting, and Lock Target Y with C2 quintic edge softness (`Radius 4–250m`, `Strength 0.5–80`), single-stroke Undo/Redo, visual-only fast drag updates (physics/map sync on release), `localStorage` auto-save + JSON Save/Load/Export + `WORLD_AI_SUMMARY.md`.
- **Clean Blank Planet Shader Mask & Space Planets (`TerrainShaderChunks.ts` + `PlanetGlobeView.ts`)**: Added `uEarthDetailsMask` to strip Earth roads/wet-shores on blank planets, isolated Blank Planet entity/detail spawning (`🐾 Details`), fixed-coordinate 3D planets in outer space with configurable orbit distance/radius + Space Orbit (`[G]`) and click-in-space planet landing.
- **WoW-Inspired Cartographic & Bathymetric World Map (`WorldMapPalette.ts` + `WorldMapTopoCache.ts`)**: Upgraded map to a tiled `invalidateMapTopoRect`-ready cache with sunlit hypsometric land palette, NW 3D hillshade, shoreline rim, deep bathymetry 2m contours, compass rose, M3 Schematic/Labels chips, and double-click / click-to-teleport.

### `v0.2.3` — Waterfall LOD Impostor, Fixed Valley Gorge & Bridges, Broad 6.8m Plaza Lake & Topo-Bathymetric Map + Teleport
- **Waterfall Distance Impostor & Gorge Fix (`AlpineWaterImpostor.ts` + `WaterwayLayout.ts`)**: Replaced buggy 1 km distant waterfall shader rendering with a zero-cost distant hide (`> 660m`), a single-draw-call static waterfall mist impostor (`285–660m`), and full animated 3D cascades up close (`<= 335m`); sculpted a continuous mountain-to-valley river gorge (`MARSH_WATERWAY_PATH`) with flush `y = 0` plain banks, rebuilt both stone arch bridges (`bridge_ave_north`, `bridge_ring_north`) with zero asphalt z-fighting, broadened the deep `6.8m` Plaza Waterfront Lake with a walkable lakeside viewing pier looking toward Mount Silent, and kept `ScenicWaterwayView.ts` + `AlpineMountainView.ts` cleanly under 200 lines.
- **Material Design 3 Topographic & Bathymetric World Map + Teleport (`WorldMapTopoCache.ts` + `WorldMapPanel.ts`)**: Added cached NW-hillshaded elevation relief, 25m/100m contour lines, shallow-to-deep bathymetric water coloring, waterfall/river/bridge/pier schematics, cursor elevation & water depth readouts, and instant **`⚡ Teleport`** (`WorldModel.teleportTo`) across foot/mount/fly states.
- **Creator Studio Standards (`AGENTS.md` §20 & `CREATOR-01`)**: Registered the declarative pure-TS JSON World-Ops & AI-bake standard as Priority #1 for live terrain/lake/mountain/tunnel sculpting, wave sliders, road/city repeat patterns, custom planets, and rig/steering/lighting test tools.

### `v0.2.2` — Unified Inherited Water Engine (`WATER-UNIFY`), Sky Aquarium & Frog Pond Optics, Swim & Underwater Polish
- **Single Inherited Water Core & Connected Plaza Waterway (`WaterPresets.ts` + `WaterwayLayout.ts` + `ScenicWaterwayView.ts`)**: Consolidated all surface and volumetric water shaders into one iterative Gerstner/Beer-Lambert/Caustic/Snell-TIR architecture with OOP preset inheritance (`sea`, `plains_river`, `lake`, `marsh`, `city_marsh`, `stream_waterfall`, `aquarium_surface`, `frog_pond`, `trough`), wave-group swell variability (`uSwellVar`), domain-warped procedural normals/caustics, and connected Mount Silent's waterfalls into Alpine Marsh and down through two drivable stone arch bridges straight to a Plaza Waterfront Marsh-Lagoon.
- **Sky Aquarium & Frog Paludarium Fixes**: Added normalized tube cross-section depth (`SkyAquariumGeo`), day/sunset/night sky sync, flowing volumetric caustics, and 6 confined oxygen diffuser plumes in `ZooSkyAquarium`; constrained `ZOO_FROG_PALUDARIUM` water walls/meniscus strictly to the pond zone with emerald optics, accurate per-exhibit bed caustics, and scattered pond bubbles.
- **Natural Swimming & Underwater Sync**: Added swim depth hysteresis & floor-safe buoyancy + underwater pitch-assisted diving (`ExplorerWaterPhysics`, `ExplorerModel`), fixed double-pitch body lean & refined treading/crawl arm poses (`ExplorerMeshFactory`, `ExplorerAirPosture`), eliminated underwater bubble surface-pancaking & 1-frame fog lag (`UnderwaterEffects`, `SkyAtmosphere`, `SceneManager`).

### `v0.2.1` — Deepened Oasis Lake & Fish Schools, Multi-Zone Water Reflections, Boulder Physics & Natural Swim Audio
- **Multi-Zone Water Reflections & Upgraded Shaders**: Generalized `WaterPlanarReflection` across Oasis Lake (`-340, -110`) and Alpine Marsh (`-152, -660`) with widescreen aspect-matched RTs, zero frame-lag jitter, horizon/sun/cloud sky reflections on streams/waterfalls/pools, and a user toggle (**Water Reflections**) in Graphics Settings.
- **4m Deep Oasis Lake & Animated Fish Schools**: Sculpted a natural sandy shoreline-to-4m basin in `TerrainSampler`, added instanced freshwater `trout`/`carp`/`chromis` schools (`OasisFishSchool`), deeper lake bubbles, and swimming buoyancy for horses (`HorseWaterHelper`).
- **SSOT Rock Colliders & Wildlife Water Awareness**: Unified Oasis and Alpine boulders/logs in `WildRocksLayout.ts` for both Rapier (`PhysicsWorld`) and Explorer (`ExplorerObstacles`), added tangential shore steering and instant water-escape + ripple reactions for land animals, and fixed underwater `wild_snake_2` spawn.
- **Natural Wading & Swimming Audio (`WaterAudioHelper`)**: Replaced footstep-like water pops with pink-noise wading slosh, smooth crawl swim strokes, ambient water lapping, and muffled underwater acoustics + bubble pops.

### `v0.2.0` — Mobile FPS & Thermal Control, Touch UI Fix & Fullscreen Landscape
- **Mobile Performance & Thermal Protection**: Added strict mobile budget capping (`PerformanceGovernor`), proactive thermal dynamic resolution (`DynamicResolutionController` down to `0.78` scale, keeping crisp `0.85–2.0` mobile DPR with MSAA & continuous terrain chunks), lighter mobile terrain/alpine/sky fragment paths (`uTerrainFastMode` + road-loop early-out), `50%` lower tree foliage overdraw (`1` card/anchor + `MeshLambertMaterial`), single-per-frame crowd AI ticks inside `WorldModel`, tighter mobile LOD/culling/boot prewarm across NPCs, horses, wildlife, and landmarks, plus a `4 FPS` GPU cool-down mode while Settings or Map modals are open.
- **Reliable Mobile Touch UI (`TapHelper`)**: Fixed unresponsive mobile HUD/Settings/Map/Spawner/Wardrobe/Handling buttons by stopping touch bleed-through into `touch-look-zone` (`pointer-events: auto` + `stopTouchLeak`), adding fast `pointerup` tap handling (`bindFastTap`), enlarging touch hit targets (`>= 36px`), raising map tap tolerance, and enabling smooth `pan-y` scrolling inside dialogs.
- **Fast Fullscreen & Auto-Landscape (`MobileFullscreenHelper` + PWA Manifest)**: Added `manifest.webmanifest`, `100dvh` + notch safe-area layout, automatic first-gesture fullscreen + `screen.orientation.lock('landscape')` to clear mobile browser URL bars immediately, an in-HUD `⛶` Fullscreen Landscape toggle, and an iOS portrait hint banner.

### `v0.1.0` — Initial Open-World Engine Foundation
- Launched the 4 km × 4 km MVC-L open world with Rapier3D physics, Iranian & sports vehicles + live handling tuner, 5 procedural horses, 20-species Zoo & Sky Aquarium, Mount Silent alpine peak, Amusement Park, and bilingual `FA`/`EN` Material Design 3 spatial HUD.

---

## 📖 The Story & Deeper Vision

**SilentWorld3D** began as **my first 3D web game project**—a personal challenge to see how far a browser, pure TypeScript, and **free, open-source resources** could go without relying on proprietary engines or paid asset packs.

As the world grew from an empty terrain grid into a living ecosystem with physics, vehicles, animals, shaders, and spatial UI, one goal shaped every architectural decision:

> **SilentWorld3D is not a throwaway demo — it is the foundational engine for my future games.**

Whether my next project is a **story-driven narrative game**, a **quest-based adventure**, or a **specialized driving/flight experience**, the hard infrastructure is already solved here:
- **Pure, Headless Simulation**: Every line of physics and world logic in `src/model/` is completely decoupled from `Three.js` and the browser DOM (`window`, `document`), meaning the core simulation can eventually power mission logic or even run on a headless Node/Bun server.
- **Strict Modularity**: Every `.ts` file is kept focused (`<= 200` lines) with clear contracts (`EventBus`, `WorldSnapshot`, `RigSockets`), making it easy to plug in new quests, dialogues, vehicles, or entire worlds without rewriting the engine.

---

## 🧭 7-Angle Architectural Analysis

Below are **seven focused diagrams** looking at SilentWorld3D from seven complementary perspectives—from high-level separation of concerns down to shader budgets, state machines, and future evolution.

### 1. MVC-L Layer Isolation Architecture
How the codebase strictly isolates headless physics/simulation (`Model`) from read-only rendering (`View`), 60Hz input/tick orchestration (`Controller`), and `RTL`/`LTR` localization (`Language`).

```mermaid
flowchart TB
    Input["Browser & Mobile Touch Input"] --> Ctrl["Controller Layer<br/>GameController 60Hz · InputController"]
    Ctrl --> Model["Model Layer · Pure TS + Rapier3D<br/>ZERO Three.js / DOM / Audio imports"]
    subgraph SimCore["Headless Simulation Core"]
        Model --> World["4km World & Chunk Streamer"]
        Model --> Entities["Explorer · Cars · Horse · Helicopter"]
        Model --> Physics["Rapier3D Colliders & Traction"]
    end
    SimCore -->|"Read-only WorldSnapshot + EventBus"| Fault["SafeRunner Fault Boundary"]
    Fault --> View["View Layer · Read-Only Projection"]
    subgraph RenderUI["Visuals · Sound · Spatial HUD"]
        View --> Three["Three.js WebGL2 + CSM + Shaders"]
        View --> Audio["Procedural Web Audio"]
        View --> HUD["Material Design 3 Spatial HUD"]
    end
    Lang["LanguageManager · FA RTL / EN LTR"] --> HUD
```

---

### 2. Fixed 60Hz Simulation & Frame Data Flow
Step-by-step lifecycle of a single `60Hz` tick—showing how user gestures flow into Rapier3D physics and project cleanly onto the Three.js scene and spatial HUD.

```mermaid
sequenceDiagram
    autonumber
    participant User as Player Input
    participant Ctrl as GameController 60Hz
    participant Model as Pure TS Model & Rapier3D
    participant Bus as WorldSnapshot & EventBus
    participant View as Three.js, Audio & HUD

    User->>Ctrl: Keyboard, PointerLock, or Touch state
    Ctrl->>Model: Step fixed 60Hz simulation tick
    Model->>Model: Update physics, traction, mounts, AI
    Model-->>Bus: Emit immutable WorldSnapshot + events
    Bus-->>View: Deliver read-only state via SafeRunner
    View->>View: Sync 3D rigs, shaders, audio, M3 gauges
```

---

### 3. Open-World 4 km × 4 km Map & Chunk Streaming
Spatial organization of the seeded `4096 m × 4096 m` terrain (`128 m` chunks) and the handcrafted zones connected by six physical surface types.

```mermaid
flowchart LR
    subgraph Engine["4096m x 4096m Streaming Engine"]
        Cfg["WORLD_CONFIG<br/>Seed 42077 · 128m Chunks"] --> Stream["WorldChunkStreamer<br/>Dynamic Chunk Radius"]
        Stream --> Terr["TerrainSampler<br/>6 Physical Surfaces"]
    end
    Terr --> Plaza["Central Plaza & Spawn<br/>0, 22"]
    Terr --> Shop["Wardrobe Boutique<br/>-44, 22 · 7 Playable Skins"]
    Terr --> Ranch["Central Ranch & Stables<br/>46, 25 · 5 Horses & Sweeper"]
    Terr --> Zoo["20-Species Zoo<br/>12 Enclosures · Ground & Sky Aquarium"]
    Terr --> Oasis["West Oasis Lake<br/>-340, -110 · Wildlife AI"]
    Terr --> Base["Military Airbase<br/>185, -185 · Helipad"]
    Terr --> Alpine["Mount Silent Peak<br/>765m · Waterfalls · Marsh · Ski Piste"]
    Terr --> Park["Amusement Park<br/>686, -583 · 5 Animated Rides"]

```

---

### 4. Unified Mount Socket Contract (`RigSockets`)
How characters seamlessly mount procedural horses, Iranian/sports cars, and helicopters via live 3D socket references instead of brittle hardcoded coordinates.

```mermaid
classDiagram
    class MountSocketRefs {
        +Object3D seat
        +number barrelHalfWidth
        +Object3D leftFootPeg
        +Object3D rightFootPeg
    }
    class ExplorerMeshFactory {
        +UAL1_Standard_65Bones
        +bindRiderToSocket(sockets)
    }
    class HorseMeshFactory {
        +WebWorker_procedural_animals
        +Walk_Trot_Gallop_Gait()
        +getSockets() MountSocketRefs
    }
    class VehicleMeshFactory {
        +IranianPresets_and_Sports
        +HandlingTuner_ABS_Drift()
        +getSockets() MountSocketRefs
    }
    class HelicopterMeshFactory {
        +Rotor_Yaw_Spotlight
        +getSockets() MountSocketRefs
    }
    MountSocketRefs <-- HorseMeshFactory : exposes
    MountSocketRefs <-- VehicleMeshFactory : exposes
    MountSocketRefs <-- HelicopterMeshFactory : exposes
    ExplorerMeshFactory ..> MountSocketRefs : binds world matrix
```

---

### 5. WebGL2 Rendering, Shader Hooks & Sampler Budget
How 1K CC0 textures are packed into dual `DataArrayTexture`s and chained with Cascaded Shadow Maps (`CSM`) and Rayleigh/Mie sky while staying safely under WebGL2's 16-sampler limit.

```mermaid
flowchart LR
    Assets["Poly Haven 1K CC0 JPGs<br/>diff · nor_gl +Y · arm"] --> Pack["2x DataArrayTexture<br/>512x512x6 · textureGrad"]
    Fallback["FallbackTextures<br/>Instant Procedural Canvas"] -.->|"instant startup"| Pack
    Pack --> Hook["attachCsmToMaterial<br/>Chained Shader Hooks"]
    Shaders["TerrainMaterial · WorldCurve · TreeWind"] --> Hook
    Sky["SkyAtmosphere<br/>Rayleigh/Mie + PMREM IBL"] --> Lights["3-Cascade CSM Shadows<br/>PCFShadowMap"]
    Hook --> Post["PostProcessPipeline<br/>ACESFilmic + Opt-In FSR-CAS / Bloom"]
    Lights --> Post
    Post --> Budget["WebGL2 Safe Output<br/>Max 12 custom samplers"]
```

---

### 6. Player & Mount Locomotion State Machine
Every movement mode and live interaction transition available to the explorer across ground, air, road, and saddle.

```mermaid
stateDiagram-v2
    [*] --> OnFoot
    OnFoot --> Sprinting : Hold Shift
    Sprinting --> OnFoot : Release Shift
    Sprinting --> Sliding : Press C or Ctrl
    Sliding --> OnFoot : End slide
    OnFoot --> AirJump : Press Space x2 Double Jump
    AirJump --> OnFoot : Land on terrain
    OnFoot --> FreeFly : Press F
    FreeFly --> OnFoot : Press F
    OnFoot --> DrivingCar : Press E near Car
    DrivingCar --> OnFoot : Press E Exit
    OnFoot --> RidingHorse : Press E near Horse
    RidingHorse --> OnFoot : Press E Dismount
    OnFoot --> PilotingHeli : Press E near Helicopter
    PilotingHeli --> OnFoot : Press E Exit
```

---

### 7. Security Boundary, Open Stack & Future Game Foundation
How static edge hosting, browser-local persistence, and zero-cost open tooling form a secure launchpad for future story-driven 3D titles.

```mermaid
flowchart TB
    subgraph Security["Security & Privacy Model"]
        Static["100% Static Client SPA<br/>Zero Backend DB or Tracking"]
        Local["Browser-Local Storage<br/>Settings & Custom Spawns"]
        Guard["SafeRunner + Pointer Spike Filter<br/>+ Strict TypeScript Gate"]
        Static --> Local
        Local --> Guard
    end
    subgraph FreeStack["Zero-Cost Open Resources"]
        OSS["Three.js · Rapier3D · Vite<br/>procedural-animals"]
        CC0["Poly Haven CC0 Textures<br/>Quaternius CC0 Character"]
        Edge["GitHub Public + Cloudflare Free Tier"]
        OSS --> Edge
        CC0 --> Edge
    end
    subgraph Future["Foundation for Future Games"]
        Core["SilentWorld3D Core Engine<br/>Headless MVC-L + Sockets"]
        Next1["Story-Driven & Quest Games"]
        Next2["Custom Worlds & Multiplayer Ready"]
        Core --> Next1
        Core --> Next2
    end
    Security --> Future
    FreeStack --> Future
```

---

## 🔒 Security, Privacy & Fault Isolation

Because SilentWorld3D runs directly in users' browsers, keeping the experience lightweight, private, and safe by design is a core priority:

- **Zero Backend & Zero User Tracking**: Deployed as a pure static client application via Cloudflare Workers Static Assets (`wrangler.jsonc`). There is **no database, no account login, no analytics tracker, and no server-side data collection**.
- **Local-Only Persistence**: Graphics preferences, custom touch layouts, vehicle handling profiles, and saved spawner items stay strictly inside your browser's local storage (`StorageHelper`, `CustomSpawnStore`, `HandlingProfileStore`).
- **Explicit Clipboard Actions Only**: Developer shortcuts (`Shift+C` Entity Inspector, `Alt+C` Coordinates) only write to the clipboard when you explicitly press the shortcut—never silently in the background.
- **Runtime Fault Boundary & Input Guards**:
  - Optional subsystems tick inside `SafeRunner` so a non-critical fault never freezes the main simulation loop.
  - `InputController` applies Pointer-Lock `unadjustedMovement` with spike-jump filtering to prevent sudden camera snaps across browsers.
  - Strict TypeScript checking (`tsc --noEmit`) + production bundle verification (`npm run build`) serve as a mandatory quality gate.
  - `.gitignore` strictly excludes `.env`, `.env.*`, `.wrangler/`, and `.dev.vars` so environment files are never committed to Git.

> **Reporting a Security Concern**: If you spot any bug or security issue, please open an issue in the [GitHub Issues tab](https://github.com/Silent-Galaxy/SilentWorld/issues) with reproduction details.

---

## 🎨 Zero-Cost Open Resources, Textures & Languages

One of the guiding principles of this project was proving that a rich 3D browser world can be built **entirely with free, open-source, and CC0 resources**:

| Category | Source / Technology | Cost & License | Technical Notes |
| :--- | :--- | :--- | :--- |
| **3D Engine** | [Three.js](https://threejs.org/) (`0.187+`) | Free · MIT | WebGL2 PBR (`MeshPhysicalMaterial`), 3-cascade CSM, `PCFShadowMap`, `ACESFilmicToneMapping` |
| **Physics** | [Rapier3D](https://rapier.rs/) (`0.21`) | Free · Apache-2.0 | Deterministic `60Hz` rigid-body & terrain collider simulation |
| **Surface Textures** | [Poly Haven](https://polyhaven.com/) | Free · CC0 | `1K` JPG maps (`diff`, OpenGL `+Y` `nor_gl`, `arm` = AO/Roughness/Metalness) packed into `512×512×6` `DataArrayTexture`s + instant `FallbackTextures` canvases |
| **Explorer Character** | [Quaternius](https://quaternius.com/) (`UAL1_Standard.glb`) | Free · CC0 1.0 | `7.74 MB`, 65-bone rig with 43 embedded animation clips |
| **Animals & Wildlife** | [`threejs-procedural-animals`](https://github.com/majidmanzarpour/threejs-procedural-animals) | Free · Open Source | Procedural animated mammals, birds, swimmers, reptiles & async Web Worker horse |
| **Build & Hosting** | Vite 8 + TypeScript 5.9 + Cloudflare Workers + GitHub | Free Tier · OSS | Total `public/` budget kept under `50 MB` (`<= 10 MB` per `.glb`) for fast global loading |

### Bilingual & Spatial HUD Design
- **Instant `FA` ↔ `EN` Switching (`L`)**: All UI strings live centrally in `src/language/` (`localeFa.ts`, `localeEn.ts`) and adapt layout direction (`RTL` / `LTR`) dynamically through `LanguageManager`.
- **Material Design 3 Spatial HUD**: Translucent glass gauges (`tabular-nums`), logical CSS spacing (`<= 15%` screen occlusion), graphics quality presets (`Low` → `Ultra`), and a customizable **Mobile Touch Controls** editor.

---

## 🎮 Controls Cheat Sheet

| Action | On Foot | Vehicle / Horse | Fly / Helicopter |
| :--- | :--- | :--- | :--- |
| **Move / Drive / Pitch** | `W A S D` / Arrows | `W S` Gas & Brake · `A D` Steer | `W A S D` Move / Thrust & Yaw |
| **Jump / Handbrake / Climb** | `Space` (×2 Double Jump) | `Space` Handbrake / Jump | `Space` Ascend · `Q` Descend |
| **Sprint / Boost / Gallop** | `Shift` | `Shift` Gallop (Horse) | `Shift` Boost |
| **Crouch / Slide** | `C` or `Ctrl` | — | — |
| **Interact / Mount / Shop** | `E` | `E` Exit / Dismount | `E` Exit Helicopter |
| **Map / Fly / Camera / Time** | `M` Map · `F` Fly · `V` Cam · `T` Time | `M` Map · `V` Cam · `R` Recover | `M` Map · `V` Cam · `F` Exit Fly |
| **Tools & Settings** | `B` Spawn · `L` Lang · `Esc` / `O` / `F10` Settings | `G` Handling · `H` Lights | `H` Spotlight |
| **Developer Inspectors** | `Shift+C` Rig JSON · `Alt+C` Coords | `Shift+C` Rig JSON | `Shift+C` Rig JSON |

---

## 🛠 Run Locally & Deploy

**Prerequisites:** Node.js `20.19+` or `22.12+` (recommended: Node `22` as pinned in `.node-version`).

```bash
# 1. Clone the repository
git clone https://github.com/Silent-Galaxy/SilentWorld.git
cd SilentWorld

# 2. Install dependencies
npm install

# 3. Start local dev server
npm run dev

# 4. Verify spatial map sync & zero overlaps
npm run map:check

# 5. Type-check & build production bundle (dist/)
npm run build

# 6. Preview production build locally
npm run preview

# 7. Deploy static assets to Cloudflare Workers (wrangler.jsonc -> ./dist)
npx wrangler deploy
```

For Windows one-command GitHub commit/push + build + Cloudflare Workers deployment:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/deploy.ps1
```

### ⚡ VS Code Quick Commands (Run, Build & Troubleshoot)
- **Easiest 1-Click Run (No Typing!)**: Open VS Code **Explorer** (`Ctrl + Shift + E`) → expand **`NPM SCRIPTS`** at the bottom → click **▶** next to **`dev`** (auto-opens `http://localhost:5173` with instant hot reload).
- **Or via VS Code Integrated Terminal** (`Ctrl + ~` or **Terminal → New Terminal**):


| Goal | Command | Notes |
| :--- | :--- | :--- |
| **Run Locally (Dev)** | `npm run dev` | Starts Vite at `http://localhost:5173` with hot reload |
| **Run World Studio** | `npm run dev:studio` | Opens Creator Studio directly at `http://localhost:5173/studio.html` |
| **Check TypeScript Errors** | `npm run typecheck` | Runs `tsc --noEmit` across the whole project |
| **Check Map & Overlaps** | `npm run map:check` | Verifies `docs/WORLD_MAP.md` & zone/rig overlaps (`npm run map:sync` to update) |
| **Production Build** | `npm run build` | Type-checks + builds `dist/` bundle |
| **Preview Built App** | `npm run preview` | Tests the production `dist/` build locally |
| **Deploy Online (Cloudflare)** | `npx wrangler deploy` | Uploads `dist/` to Cloudflare Workers (`npx wrangler login` once if needed) |

**Fast Error-Hunting Tips in VS Code:**
- **Save Tokens in AI Chats**: Use `npm run dev` while testing changes live; only paste the exact red error lines from `npm run typecheck` or Browser Console (`F12`), never full Vite chunk lists.

- **Code / Type Errors**: Run `npm run typecheck` (or open VS Code **Problems** panel with `Ctrl + Shift + M`), then paste the exact error lines to your AI chat.
- **Runtime / 3D Visual Bugs**: Open Browser DevTools (`F12` → **Console**), and press **`Shift+C`** / **`Alt+C`** in-game to copy live rig/position JSON for the AI.
- **Map Out-of-Sync Error**: Run `npm run map:sync` followed by `npm run map:check`.

---

## 🗺 Roadmap


- [ ] **Ocean Swells & Deep Sea Biomes (`WATER-00` / `TASK-01`)**: Multi-spectrum ocean swells, coastal beaches, swamps, and deep underwater exploration.
- [ ] **Immersive 3D Soundscape (`TASK-07`)**: Surface/speed-aware footsteps, horse hooves, punchier engine & gear audio, wildlife calls, and ambient nature soundscapes.
- [ ] **Living World & Infrastructure**: Expanded Airport & Military Power Plant, aerial sky-tram/rollercoaster, horse-riding NPCs, and shift-based city routines.
- [ ] **Story, Missions & Multi-Planet Vision**: Layer quest triggers, dialogue hooks, and multi-planet travel onto the headless `src/model/` core.


---

## 🤝 Collaborate with AI (AiPatch) & Deploy Your Own

Want to fix a bug, refine an idea, or build a new feature for **SilentWorld3D** much faster? Use **[AiPatch](https://github.com/NetForgeDev/AiPatch)** instead of asking web chats to rewrite entire files—it cuts AI token usage by up to **75–90%** and applies multi-file edits cleanly with full Undo.

### Why AiPatch Is So Much Faster (Quick Example)
Without AiPatch, changing one setting or tuning value means pasting a 175-line file, waiting for the AI to regenerate all 175 lines, and copy-pasting manually. With AiPatch, the AI outputs only ~15 tokens and applies it in one click:

```text
@@EDIT src/core/GameSettingsDefaults.ts
@@SUB viewDistance: 380 @@> viewDistance: 420
@@END
```

### Recommended Workflow & AI Chats
1. **Recommended AI Chats**:
   - **Primary**: [Google AI Studio (`aistudio.google.com/prompts/new_chat`)](https://aistudio.google.com/prompts/new_chat)
   - **Low-Bandwidth / Backup**: [Qwen Chat (`chat.qwenlm.ai`)](https://chat.qwenlm.ai/)
2. **Step 1 — Copy Magic Prompt**: In **AiPatch**, click **`Copy Magic Prompt`** and paste it into your new chat first so the AI replies `Ready.`.
3. **Step 2 — Enable Extras & URL Context**: Turn on AiPatch's Prompt Builder **Extras** (`@@PACK`, `@@GET`, Code Quality rules, custom notes) and enable **URL / URL Context** in your AI chat (e.g., AI Studio Tools).
4. **Step 3 — Never Dump the Whole Project**: Share the high-level overview first (`=== PROJECT STRUCTURE ===`, `AGENTS.md`, `docs/TASKS.md`, `docs/WORLD_MAP.md`), then remind the AI of the standards and **only `@@PACK` the exact target area / §10 bundle** you want to fix or brainstorm.
5. **Step 4 — Use Named Task & Agent Files (Coordination)**:
   - If you have your own ideas or tasks, create files under **your own name** (for example: `docs/Mamad.TASKS.md` and `docs/Mamad.AGENTS.md`) so we know who owns what and can coordinate easily.
   - Before starting, the AI should ask: *"Which task & agent file should we start from—yours (e.g., `Mamad`) or SilentWorld's main files (`AGENTS.md` / `docs/TASKS.md`)?"* to keep tokens minimal.
   - If an idea still has bugs or rough/incomplete parts, write a short honest note right inside that task entry—and if you have a **better approach**, feel free to follow it cleanly while respecting `AGENTS.md` (`src/model/` pure TS, `<= 200` lines/file, Zero-GC, and `npm run map:check` + `npm run build`).
6. **Step 5 — Sync Fixes & Updates Back**: Push your verified fixes or improvements and open a Pull Request so the main project stays in sync.

### Host Your Own Preview on Cloudflare (Free Tier)
You can spin up your own live version on **Cloudflare Workers Static Assets** in minutes:
- Change `"name"` in `wrangler.jsonc` to your own Worker name, run `npm run build`, and run `npx wrangler deploy` (or `scripts/deploy.ps1`).
- **Keep Asset Size Within Limits**: Never exceed Cloudflare's static asset limit (**25 MiB max per single file**) and keep `public/` strictly under SilentWorld's **50 MB total budget** (`<= 10 MB` per `.glb`, `1K` JPG textures).

---

## 🧭 In-Game World Map, Developer Inspectors & Custom Mountains

### 1. Interactive World Map (`M`), Guiding Line & Fast Fly Travel (`F`)
- Press **`M`** (or click **`🗺️ Map [M]`** on the top-left HUD) to open the interactive 2D world map showing every built zone, road, Mount Silent, Amusement Park, and your live directional arrow.
- **Set & Follow a Guiding Line**: Click any landmark in the sidebar—or click any exact spot on the map—then close/toggle the map (`M` or **Go & Close**). A **3D glowing guiding ribbon + vertical sky beacon** stays drawn across the curved terrain straight to your destination, along with a compact HUD distance bar where you can toggle the line ON/OFF or clear it anytime.
- **Fast Travel Tip (`F`)**: Distant peaks and zones are hundreds of meters apart—press **`F`** to turn on **Fly Mode** (`Space` Ascend · `Q` Descend · `Shift` Boost) to fly straight along the guiding line in seconds!

### 2. Using `Alt+C` & `Shift+C` Developer JSON Outputs with AI
Instead of guessing positions or dimensions (`AGENTS.md` §10), press these shortcuts in-game and paste the copied JSON straight into your AI chat:

- **`Alt+C` (Exact Position, Yaw, Zone & Surface)**:
  ```json
  {"pos":[-66.95,0,56.24],"yaw":-3.14,"zone":"city_zoo","surface":"grass"}
  ```
  - `pos`: `[X, Y, Z]` in meters (`+X` East, `+Y` Up, `+Z` South).
  - `yaw`: Heading in radians (`-3.14` ≈ facing `-Z` North).
  - `zone` & `surface`: Current zone ID and physical terrain surface (`grass`, `cobble`, `asphalt`, `sand`, `mud`, `concrete`).

- **`Shift+C` (Full 3D Object / Building / Rig Inspector)**:
  Aim your crosshair at any building, animal, or vehicle (or press `Shift+C` while mounted) to copy its live world bounding dimensions (`sizeM`) and sub-part offsets (`parts` / `sockets`) relative to the object root:
  ```json
  {
    "object": "city_zoo_view",
    "kind": "building",
    "sizeM": [89.36, 36.06, 72.44],
    "parts": [
      { "name": "Group", "size": [0.14, 1.06, 2.02], "pos": [-38, 0, 47.9] }
    ]
  }
  ```
  Paste this JSON to the AI when asking to add gates, resize walls, align sockets, or spawn new landmarks at exact coordinates.

### 3. Example: Creating & Controlling a Custom Mountain (Coordinates, Radius & Height)
SilentWorld shapes mountains mathematically in pure TypeScript (`src/model/world/AlpineBaseField.ts` + `TerrainSampler.ts`) so physics, trees, roads, and visuals always share the exact same elevation:

```ts
// Example inside src/model/world/AlpineBaseField.ts (or a new terrain feature helper)
export const CUSTOM_PEAK = { x: 420, z: -720, radius: 220, peakHeight: 320 } as const;

export function sampleCustomMountain(x: number, z: number, baseHeight: number) {
  const dist = Math.hypot(x - CUSTOM_PEAK.x, z - CUSTOM_PEAK.z);
  if (dist >= CUSTOM_PEAK.radius) return { height: baseHeight, rockMask: 0, snowMask: 0 };

  const u = 1 - dist / CUSTOM_PEAK.radius; // 1 at summit, 0 at outer edge
  const edgeFade = smoothstep(CUSTOM_PEAK.radius, CUSTOM_PEAK.radius - 45, dist);
  const slope = Math.pow(u, 1.56) * CUSTOM_PEAK.peakHeight * edgeFade;
  const height = baseHeight + slope;

  return {
    height,
    rockMask: clamp(smoothstep(140, 290, height), 0, 1), // rocky cliffs above 140m
    snowMask: clamp(smoothstep(260, 320, height), 0, 1)  // snow cap near summit
  };
}
```

- **Control everything precisely**: move `x, z` to place the peak (`Alt+C` / Map `M`), tune `radius` for footprint width, adjust `peakHeight` and exponent (`1.56` steep vs `2.0` sharp spire), flatten a plateau/helipad in `src/model/world/data/SurfaceZones.ts` (`flattenY`), run `npm run map:sync` + `npm run map:check`, then open the **Map (`M`)** and press **`F`** to fly straight to your new mountain!

---

<div dir="rtl">

## 🇮🇷 معرفی کامل پروژه به زبان فارسی

**SilentWorld3D** اولین پروژه بازی سه‌بعدی (3D) من در بستر وب است؛ دنیایی باز به وسعت **۴ در ۴ کیلومتر** که بدون نیاز به هیچ نصبی، مستقیم در مرورگر کامپیوتر و موبایل اجرا می‌شود.

### داستان شکل‌گیری و آینده این پروژه
این پروژه فقط یک تست یا دموی ساده نیست؛ از همان روز اول هدف این بوده که **SilentWorld3D زیربنا و هسته اصلی بازی‌های آینده من باشد**—چه بازی‌های **داستانی و ماجراجویی**، چه پروژه‌های شبیه‌سازی و دنیای باز بعدی.

به همین خاطر تمام ساختار کد بر پایه معماری تمیز **MVC-L** ساخته شده:
- بخش منطق و فیزیک (`src/model/`) کاملاً مستقل از گرافیک و مرورگر است (حتی قابلیت اجرا روی سرور headless را دارد).
- سیستم اتصال کاراکتر به وسایل و اسب (`RigSockets`) به‌صورت استاندارد طراحی شده تا اضافه کردن کاراکترها و وسایل نقلیه جدید در بازی‌های بعدی راحت و بی‌دردسر باشد.
- تمام فایل‌های کد سبک و ماژولار نگه داشته شده‌اند تا توسعه مداوم پروژه در آینده سریع و قابل نگهداری بماند.

### امکانات جذاب فعلی داخل بازی
- **تنوع وسایل نقلیه و تیونینگ لحظه‌ای (`G`):** اسپان و رانندگی با خودروهای **پراید ۱۳۱، پژو ۴۰۵، پیکان کلاسیک، نیسان آبی زامیاد** و خودروی اسپرت، همراه با تنظیم زنده دریفت، تعلیق، ABS و نور چراغ‌ها (`H`).
- **کوهستان Mount Silent و شهربازی زنده:** صعود به قله برفی **۷۶۵ متری** با ۳ آبشار، مرداب کوهستانی، پیست اسکی و جاده کوهستانی، به‌علاوه **شهربازی** مجهز به ۵ وسیله متحرک (چرخ‌وفلک، کاروسل، کشتی صبا، تاب چرخان و برج سقوط).
- **اسب‌سواری (۵ اسب متمایز) و پرواز با هلیکوپتر:** سواری روی اسب‌ها با انیمیشن و گام‌های واقعی (قدم، یورتمه، تاخت)، تغذیه هویج و شبیه‌سازی مزرعه در کنار پرواز بر فراز نقشه با هلیکوپتر.
- **باغ‌وحش ۲۰ گونه‌ای، آکواریوم‌ها و آکواریوم آسمانی:** ۱۲ محوطه با شلترهای سه‌بعدی واقعی، مخزن کوسه و صخره، پالوداریوم قورباغه، پرندگان و **آکواریوم آسمانی حلقوی**—همراه با آپتیک پیشرفته آب (پرتوهای God-Ray، پنجره اسنل، موج‌های تعاملی، بازتاب آب و ساحل خیس).
- **بوتیک ۷ لباسه (`E`)، گاراژ/اسپانر (`B`) و اول‌شخص واقعی (`V`):** تعویض بین ۷ استایل کاراکتر، اسپان خودرو یا حیوان با ذخیره محلی، و نمای اول‌شخص با نمایش کامل بدن و پاها.
- **گرافیک هوشمند، زبان و منابع ۱۰۰٪ رایگان:** کنترل خودکار فریم (`PerformanceGovernor`)، پشتیبانی اختیاری از `FSR-CAS` و `Bloom`، بافت‌های `Poly Haven` (CC0)، کاراکتر `Quaternius` (CC0)، فیزیک `Rapier3D`، میزبانی رایگان `Cloudflare Workers` و تغییر آنی زبان بین **فارسی (راست‌به‌چپ)** و **انگلیسی** (`L`).

### 🚀 تغییرات نسخه `0.4.2` (اصلاح دریاچه و رودخانه در کوهستان `alpine`، حفظ ترکیب بیوم‌ها و ماژولارسازی استودیو)
- **رفع مشکل خشک‌شدن یا بریدگی دریاچه و رودخانه در شیب تند (`AiMacroWater.ts` + `CreatorWaterMesh.ts`):** تراز کردن دیواره ساحلی (`rimY`) و شیب‌سازی نرم اطراف لبه، برش عمیق‌تر بستر، هموارسازی تک‌جهته جریان رودخانه بدون سدسازی روی آب موجود و اصلاح باگ بالا کشیده‌شدن گوشه‌های مش آب روی صخره‌ها (`groundH < avgY - 1.6`).
- **حفظ ترکیب بیوم‌ها و بهبود DSL استودیو (`AlpineTerrainShader.ts` + `CreatorWorldState.ts` + `WorldPatchDsl.ts`):** جلوگیری از پاک‌شدن بیوم‌های رنگ‌آمیزی‌شده (`grass`/`sand`/`mud`/`cobble`) زیر متریال صخره و برف در سیاره‌های خام `alpine`، نرمال‌سازی وزن‌های بیوم در CPU/شیدر و تکمیل پارامترهای `river`/`lake`/`biome` در `WorldPatchDsl.ts`.
- **ماژولارسازی زیر ۲۰۰ خط و پاکسازی کد (`AiOpsExecutor.ts` + `AiMacroRunner.ts` + `AiMagicPromptBuilder.ts`):** جداسازی تمیز اجرای ماکروها و آب به `AiMacroRunner.ts` و `AiMacroWater.ts` بدون چرخه ایمپورت و حذف ایمپورت‌های بلااستفاده.

### 🚀 تغییرات نسخه `0.4.1` (پرامپت جادویی خودکفا، AI Ops v2، تگ‌های نام‌دار و حیوانات/NPC در سیاره‌های خام)
- **پرامپت جادویی AI بدون نیاز به دیدن کد (`AiMagicPromptBuilder.ts`):** خروجی دکمه کپی AI در استودیو به یک پرامپت کامل و خودکفا ارتقا یافت که وضعیت سیاره، مختصات/زاویه فعلی پلیر، تگ‌های ذخیره‌شده، تمام جاده‌ها و مناطق اشغال‌شده زمین اصلی (برای جلوگیری از تداخل و رعایت شهرسازی) و گرامر فشرده `AI Ops v2` را یک‌جا تولید می‌کند.
- **ماکروهای کم‌توکن و کنترل کامل دنیا (`AiOpsExecutor.ts` + `AiMacroTerrain.ts`):** پشتیبانی از تغییر زنده پریست سیاره، جاذبه (با ریلود خودکار فیزیک و چانک‌ها)، رنگ آسمان/مه، ساعت شبانه‌روز (`timeHours`)، پاکسازی، رشته‌کوه/دره چندنقطه‌ای (`ridge`)، رودخانه با جریان و ساحل (`river`)، پرکردن سطح دریا (`sea`)، پرکردن هوشمند با ارتفاع هدف (`pour` + `fillY`) و تخلیه آب (`drain`).
- **فعال‌سازی حیوانات، پرندگان، NPC و تگ‌های نام‌دار در سیاره خام (`CreatorTagsAndSpawns.ts` + `EntityViewsManager.ts`):** رفع باگ مخفی بودن حیوانات سفارشی در سیاره‌های خام (`WildlifeManager.updateCustomOnly`)، افزودن اسپان گله‌ای حیوانات، اسب، خودرو و NPC (با لباس و مسیر گشت‌زنی) به‌همراه ذخیره تگ‌های نام‌دار (`tag` و ارجاع سریع با `"at"`) برای ویرایش بخش‌های خاص مثل جزیره یا مغازه در چت‌های بعدی.

### 🚀 تغییرات نسخه `0.3.0`
### 🚀 تغییرات نسخه `0.4.0` (سطوح واقعی سیاره، ریختن آب با فیزیک پرشدن گودال، کاشت جنگل، ناوبری فضایی M3 و ایمپورتر AI Ops)
- **سطوح واقعی سیاره‌ها و گرید استودیو (`PlanetTerrainBase.ts` + `TerrainShaderChunks.ts`):** اضافه شدن ۵ پریست سطح (`تپه و دشت`، `کاملاً صاف`، `دره و حفره`، `جزیره و دریا`، `کوه‌های بلند`) بر اساس `seed` و رنگ آسمان اختصاصی هر سیاره، همراه با گرید `۱۰/۵۰` متری و گیزموی منطبق با شیب زمین.
- **ریختن آب با فیزیک جریان و پرشدن محیط (`CreatorWaterGrid.ts` + `CreatorWaterMesh.ts`) و کاشت جنگل:** آب به‌صورت فیزیکی در گودال‌ها و شیب زمین جاری و جمع می‌شود، با اسلایدرهای موج و رنگ سطح/زیرآب (متصل به شنا، موج تعاملی و نمای زیرآب)، به‌علاوه قلم کاشت/حذف درخت‌های پهن‌برگ، کاج و سرو.
- **ناوبری واضح منظومه فضا با استاندارد Material Design 3 (`SpaceNavigatorOverlay.ts` + `PlanetGlobeView.ts`):** مدارها و حلقه سیاره فعال، پیش‌نمایش شفاف محل ساخت سیاره جدید قبل از ایجاد، کارت‌های شناور روی هر سیاره با فاصله، دکمه‌های `🎯 فوکوس` و `🛬 ورود به سطح` + نشانگر جهت سیاره‌های خارج از دید، و رفع کامل `MAP-SYNC` در نقشه ۲بعدی.
- **بهینه‌سازی برای کار با هوش مصنوعی و AiPatch (`AiPatchExporter.ts`):** کپی مشخصات فشرده بازی و اعمال مستقیم خروجی JSON هوش مصنوعی (`WorldOverrideOps`) روی سیاره در لحظه.
 (استودیو جهان‌سازی مجزا `/studio.html`، گرید `O(1)` کندن/کوه/کپی منطقه، سیاره‌های فضایی و نقشه کارت‌وگرافی WoW)
- **استودیو واقعی جهان‌سازی (`/studio.html` و کلید `B`):** جداسازی تمیز ورودی استودیو روی هسته واقعی موتور (بدون تداخل با بازی اصلی)، همراه با رابط کاربری **Material Design 3** (نوار بالا، ریل ابزار و پنل سه‌تب)، دوربین آزاد پرواز بدون مزاحمت کاراکتر، رفع کامل باگ قفل‌شدن ماوس و کلیک راست، و دکمه **👤 تست با کاراکتر** برای ورود آنی به دنیای ساخته‌شده.
- **مجسمه‌سازی زمین `O(1)` و کپی/پیست منطقه بین سیاره‌ها (`CreatorTerrainGrid.ts`):** پیاده‌سازی ابزارهای کوه‌سازی، حفر چاله، هم‌سطح، نرم‌کردن واقعی `3x3`، نقاشی بیوم، قفل ارتفاع هدف، شعاع تا `۲۵۰` متر، Undo/Redo تک‌ضربه‌ای، ذخیره/بارگذاری فایل JSON، خلاصه `WORLD_AI_SUMMARY.md`، و کپی/چسباندن یک کوه یا حفره روی مپ فعلی یا سیاره‌های دیگر.
- **سیاره خالی کاملاً تمیز و فضای بین سیاره‌ها (`uEarthDetailsMask` + `PlanetGlobeView.ts`):** حذف کامل جاده‌ها، اسب‌ها، هلیکوپتر و حیوانات مپ قبل در سیاره خالی (با قابلیت افزودن اختیاری از بخش **🐾 جزئیات**)، نمای سریع **🚀 فضا (`G`)** با سیاره‌های دارای مختصات و فاصله واقعی در آسمان و فرود با کلیک روی سیاره.
- **ارتقای نقشه به سبک World of Warcraft + M3:** کش کاشی‌بندی‌شده با بازسازی فقط نواحی تغییریافته، رنگ‌بندی طبیعی ارتفاع، سایه‌زنی سه‌بعدی، عمق‌سنجی آب با خطوط تراز عمق، چیپ‌های شماتیک/نام مناطق و تلپورت سریع با دابل‌کلیک.

### 🚀 تغییرات نسخه `0.2.1` (عمق بیشتر دریاچه و ماهی‌ها، بازتاب سراسری آب، فیزیک سنگ‌ها و صدای طبیعی شنا)
### 🚀 تغییرات نسخه `0.2.2` (یکپارچه‌سازی وراثتی آب `WATER-UNIFY`، آکواریوم هوایی، حوضچه قورباغه و بهینه‌سازی شنا)
### 🚀 تغییرات نسخه `0.2.3` (بهینه‌سازی دید دور آبشار، اصلاح آبراه و پل‌ها، دریاچه عمیق ۶.۸ متری میدان و نقشه توپوگرافی + تلپورت)
- **اصلاح باگ دید دور آبشار و جریان پیوسته تا دریاچه میدان (`AlpineWaterImpostor.ts` + `WaterwayLayout.ts` + `WaterwayGeoBuilder.ts`):** حذف رندر باگ‌دار و سنگین آبشار از فاصله ۱ کیلومتری میدان، نمایش ایمپوستر تک‌درخواستی سبک در فاصله میانی (`285–660m`) و روشن‌شدن شیدر کامل آبشار در نزدیکی کوه (`<= 335m`)؛ اصلاح بستر دره و شیب آبراه از مرداب کوهستانی تا دشت بدون برش معلق، بازسازی دو پل قوسی خیابان و رینگ شمالی بدون تداخل با آسفالت، گسترش دریاچه ۶.۸ متری کنار میدان همراه با اسکله تماشای کوهستان و شکستن فایل‌های نما زیر ۲۰۰ خط.
- **نقشه توپوگرافی و عمق‌سنجی متریال دیزاین + تلپورت (`WorldMapTopoCache.ts` + `WorldMapPanel.ts`):** رندر کش‌شده ارتفاعات، سایه‌روشن کوهستان، خطوط تراز، رنگ‌بندی عمق آب از فیروزه‌ای کم‌عمق تا سرمه‌ای عمیق، شماتیک آبشارها، جویبار، پل‌ها و اسکله، نمایش ارتفاع و عمق زیر نشانگر و افزودن دکمه **⚡ تلپورت** آنی (با پیاده‌شدن ایمن از وسیله/اسب و لود همزمان چانک‌ها).
- **ثبت استاندارد و تسک اولویت اول موتور دنیاسازی (`AGENTS.md` §20 + `CREATOR-01`):** ثبت معماری بهینه و کم‌مصرف JSON-Ops برای حفر دریاچه و تونل، کوه‌سازی، تنظیم موج آب، تکرار شهری/جنگلی، افزودن سیاره، تست استخوان/فرمان/نور و خروجی آماده برای اعمال مستقیم توسط هوش مصنوعی.

- **معماری واحد وراثتی آب و اتصال آبشار تا حاشیه میدان مرکزی (`WaterPresets.ts` + `WaterwayLayout.ts` + `ScenicWaterwayView.ts`):** تجمیع تمام شیدرهای آب با ارث‌بری پریست و امواج متغیر بلند و کوتاه (`uSwellVar`)، اتصال مستقیم آبشار کوهستان به مرداب بالایی و سرازیر شدن آبراه از زیر دو پل سنگی/آسفالتی خیابان‌های شمالی تا تالاب زیبای کنار میدان مرکزی همراه با بازتاب واقعی و امواج تعاملی.
- **اصلاح آکواریوم هوایی و پالوداریوم قورباغه‌ها:** محاسبه عمق واقعی مقطع لوله‌ای آکواریوم هوایی با هماهنگی نور شب/روز، پرتوهای زیرآب و ۶ دیفیوزر حباب محصور داخل شیشه؛ محدودشدن دیواره‌های حجمی و منیسک حوضچه قورباغه‌ها به بخش آبی با کستیک دقیق بستر و حباب‌های طبیعی.
- **شنا و نمای زیرآب طبیعی‌تر کاراکتر:** افزودن هیسترزیس عمق شنا، هدایت زیرآب با زاویه دید، رفع زاویه تکراری بدن و بهبود حرکت دست‌ها در حالت شناور و شنا، رفع انباشته‌شدن حباب‌های زیرآب روی سطح و رفع تأخیر یک‌فریمی مه/روشنایی زیرآب در `SceneManager`.

- **بازتاب واقعی آب در چند ناحیه و تقویت شیدر آب:** تعمیم `WaterPlanarReflection` به هر دو دریاچه واحه (`-340, -110`) و مرداب کوهستان (`-152, -660`) با رندر عریض و بدون لرزش فریم، بازتاب آسمان و خورشید در آبشار/جویبار کوهستان و آکواریوم‌ها، و افزودن کلید **بازتاب واقعی آب** در تنظیمات گرافیک.
- **عمیق‌سازی دریاچه تا ۴ متر و گله‌های ماهی:** اصلاح بستر دریاچه برای غواصی و شنای کامل زیر آب، افزودن دسته‌های ماهی (`trout`, `carp`, `chromis`) با حرکت گروهی و فرار از صخره‌ها و بازیکن (`OasisFishSchool`)، حباب‌های عمقی، و شناوری اسب‌ها در آب عمیق (`HorseWaterHelper`).
- **فیزیک برخورد سنگ‌ها و واکنش حیوانات خشکی به آب:** ثبت یکجای صخره‌ها و تنه‌های چوب در `WildRocksLayout.ts` برای برخورد کامل بازیکن، خودروها و اسب‌ها (`PhysicsWorld` و `ExplorerObstacles`)، دور زدن ساحل و واکنش سریع + موج‌سازی حیوانات هنگام ورود به آب و اصلاح اسپان زیرآب مار.
- **صدای طبیعی شنا و راه‌رفتن در آب (`WaterAudioHelper`):** جایگزینی صدای قدم‌مانند قبلی با صدای واقعی موج و پاشش آب با نویز صورتی، صدای کشش دست حین شنا، صدای زیرآب خفه به‌همراه حباب و پاشش سم اسب در آب.

### 🚀 تغییرات نسخه `0.2.0` (بهینه‌سازی موبایل، رفع مشکل دکمه‌ها و تمام‌صفحه افقی)
- **افزایش چشمگیر FPS و جلوگیری از داغ شدن گوشی:** اعمال سقف بودجه موبایل در `PerformanceGovernor` و مقیاس‌دهی خودکار حرارتی (`DynamicResolutionController`)، سبک‌سازی شیدر زمین/کوهستان/آسمان (`uTerrainFastMode` و خروج سریع حلقه جاده)، کاهش ۵۰٪ اوردرا برگ درخت‌ها (`MeshLambertMaterial` + تک‌کارت)، اجرای یک‌بار در فریم هوش مصنوعی جمعیت در `WorldModel`، بهینه‌سازی LOD و بارگذاری NPCها/اسب‌ها/حیات‌وحش، و حالت خنک‌کننده ۴ فریم هنگام باز بودن تنظیمات یا نقشه.
- **رفع کامل مشکل دکمه‌های لمسی در موبایل (`TapHelper`):** جلوگیری از دزدیده شدن لمس دکمه‌ها توسط لایه چرخش دوربین (`pointer-events: auto` و `stopTouchLeak`)، تشخیص سریع لمس (`bindFastTap`) حتی در فریم‌ریت پایین، بزرگ‌تر شدن دکمه‌های لمسی HUD و اسکرول روان داخل پنجره‌ها.
- **فول‌اسکرین سریع و چرخش افقی خودکار (`MobileFullscreenHelper` + PWA):** اضافه شدن `manifest.webmanifest`، پشتیبانی `100dvh` و Safe-Area، ورود خودکار به حالت تمام‌صفحه و قفل افقی (`landscape`) با اولین لمس صفحه برای حذف نوار آدرس مرورگر، به‌همراه دکمه سریع `⛶` در HUD و راهنمای اختصاصی برای iOS.

### 🤝 راهنمای همکاری، استفاده از AiPatch و انتشار نسخه آنلاین شخصی

برای اینکه خیلی سریع‌تر و با کمترین مصرف توکن روی **SilentWorld3D** کار کنید، به‌جای کپی کردن دستی کدها از **[AiPatch](https://github.com/NetForgeDev/AiPatch)** استفاده کنید؛ با این روش به‌جای بازنویسی کل فایل‌ها، فقط تغییر دقیق اعمال می‌شود و سرعت توسعه چند برابر می‌شود.

**مثال کوتاه سرعت کار با AiPatch:**  
به‌جای فرستادن یک فایل ۱۷۵ خطی و صبر کردن برای بازنویسی کل آن، هوش مصنوعی فقط حدود ۱۵ توکن خروجی می‌دهد و با یک کلیک روی فایل اعمال می‌شود:

```text
@@EDIT src/core/GameSettingsDefaults.ts
@@SUB viewDistance: 380 @@> viewDistance: 420
@@END
```

**مراحل پیشنهادی برای کار سریع و کم‌مصرف توکن:**
1. **هوش مصنوعی پیشنهادی:**
   - گزینه اصلی: [`aistudio.google.com/prompts/new_chat`](https://aistudio.google.com/prompts/new_chat)
   - گزینه جایگزین (وقتی اینترنت ضعیف است یا بالا نمی‌آید): [`chat.qwenlm.ai`](https://chat.qwenlm.ai/)
2. **ارسال Magic Prompt و تنظیمات اولیه:** اول در AiPatch روی **`Copy Magic Prompt`** بزنید و به هوش مصنوعی بدهید تا `Ready.` بدهد؛ سپس گزینه‌های **Extras** (مثل `@@PACK`، `@@GET` و قوانین کیفیت کد) و قابلیت **URL / URL Context** را روشن کنید.
3. **کل پروژه را نفرستید!** اول فقط کلیات پروژه (`=== PROJECT STRUCTURE ===`، `AGENTS.md`، `docs/TASKS.md` و `docs/WORLD_MAP.md`) را بدهید تا معماری و استانداردها را یاد بگیرد، و برای اصلاح یا ایده‌پردازی فقط فایل‌های دقیق همان نقطه (باندل‌های §10 در `AGENTS.md`) را با `@@PACK` بفرستید.
4. **ثبت تسک و فایل ایجنت با نام خودتان (برای هماهنگی):** اگر ایده یا تسک جدیدی دارید، فایل‌هایش را با نام خودتان بسازید (مثلاً `docs/Mamad.TASKS.md` و `docs/Mamad.AGENTS.md`) تا مشخص باشد مربوط به چه کسی است و هماهنگی راحت‌تر انجام شود. اگر ایده‌تان هنوز خطا یا بخش ناقصی دارد، خیلی کوتاه در همان تسک بنویسید؛ اگر هم روش بهتری بلد هستید با رعایت استانداردهای `AGENTS.md` (`<= 200` خط، جداسازی MVC-L و پاس شدن `npm run map:check` و `npm run build`) جلو بروید.
5. **پرسش شروع جلسه (صرفه‌جویی در توکن):** هوش مصنوعی قبل از شروع از شما می‌پرسد که می‌خواهید از تسک و فایل ایجنت **خودتان** (مثلاً `Mamad`) شروع کنید یا فایل اصلی **SilentWorld**.
6. **همگام‌سازی و انتشار روی کلادفلر خودتان:**
   - هر باگی برطرف کردید یا قابلیتی اضافه کردید، روی گیت ارسال (PR) کنید تا با پروژه اصلی سینک شود.
   - برای بالا آوردن نسخه آنلاین شخصی روی **Cloudflare Workers** رایگان، کافی است نام ورکر را در `wrangler.jsonc` به نام دلخواه خودتان تغییر دهید و `npm run build` و سپس `npx wrangler deploy` بزنید. حتماً حواستان باشد حجم فایل‌ها از محدودیت کلادفلر (حداکثر **۲۵ مگابایت** برای هر فایل استاتیک) و سقف **۵۰ مگابایت** کل پوشه `public/` بیشتر نشود.

### 🧭 کار با نقشه داخل بازی (`M`)، ابزارهای مختصات (`Alt+C` / `Shift+C`) و ساخت کوه

1. **نقشه تعاملی دنیا (`M`) + خط راهنمای سه‌بعدی + پرواز سریع (`F`):**
   - با کلید **`M`** (یا دکمه **`🗺️ نقشه`** در HUD) نقشه کامل مناطق ساخته‌شده، جاده‌ها، قله Mount Silent، شهربازی و جهت حرکت خودتان را ببینید.
   - روی هر مکان یا هر نقطه‌ای از نقشه کلیک کنید تا مقصد انتخاب شود؛ وقتی نقشه را ببندید (`M` یا دکمه **مسیریابی و بستن**)، یک **خط نورانی سه‌بعدی روی زمین + ستون نور در مقصد** کشیده می‌شود و نوار فاصله در بالای صفحه ظاهر می‌شود (می‌توانید خط را روشن/خاموش یا پاک کنید).
   - **پرواز سریع (`F`):** برای رسیدن سریع و راحت به قله‌ها و مناطق دور، کلید **`F`** را بزنید (`Space` اوج‌گیری · `Q` فرود · `Shift` بوست سرعت) و مستقیم روی خط راهنما پرواز کنید!

2. **کار با خروجی‌های JSON ابزارهای `Alt+C` و `Shift+C`:**
   - با **`Alt+C`** مختصات دقیق، زاویه دید (`yaw`)، نام منطقه (`zone`) و جنس زمین (`surface`) کپی می‌شود:
     `{"pos":[-66.95,0,56.24],"yaw":-3.14,"zone":"city_zoo","surface":"grass"}`
   - با **`Shift+C`** (وقتی نشانه وسط صفحه روی ساختمان، حیوان یا خودرو است یا سوار وسیله هستید)، نام آبجکت، ابعاد کلی به متر (`sizeM`) و موقعیت دقیق قطعات داخلی (`parts` / `sockets`) کپی می‌شود تا هوش مصنوعی بدون حدس زدن، درب‌ها، دیوارها یا آبجکت جدید را دقیقاً در جای درست بگذارد.

3. **مثال عملی ساخت و کنترل کوه با ارتفاع و مختصات:**
   در `src/model/world/AlpineBaseField.ts` می‌توانید با مختصات `(x, z)`، شعاع پایه (`radius`)، ارتفاع قله (`peakHeight`) و ماسک صخره/برف (`rockMask` / `snowMask`) کوه بسازید و همه‌چیز را دقیق کنترل کنید:
   ```ts
   const CUSTOM_PEAK = { x: 420, z: -720, radius: 220, peakHeight: 320 };
   const dist = Math.hypot(x - CUSTOM_PEAK.x, z - CUSTOM_PEAK.z);
   if (dist < CUSTOM_PEAK.radius) {
     const u = 1 - dist / CUSTOM_PEAK.radius;
     const edgeFade = smoothstep(CUSTOM_PEAK.radius, CUSTOM_PEAK.radius - 45, dist);
     const height = baseHeight + Math.pow(u, 1.56) * CUSTOM_PEAK.peakHeight * edgeFade;
     const snowMask = clamp(smoothstep(260, 320, height), 0, 1);
   }
   ```
   بعد از تنظیم مختصات یا اضافه کردن سطح صاف در `SurfaceZones.ts`، دستور `npm run map:sync` را بزنید و با نقشه **`M`** و حالت پرواز **`F`** مستقیم روی قله جدید فرود بیایید!

### ⚡ دستورات ساده اجرا، بیلد و اروریابی سریع در VS Code
- **راحت‌ترین روش با یک کلیک (بدون تایپ!):** در نوار چپ **VS Code** وارد **Explorer** (`Ctrl + Shift + E`) شوید، پایین صفحه بخش **`NPM SCRIPTS`** را باز کنید و دکمه **▶** کنار **`dev`** را بزنید تا بازی خودکار روی `http://localhost:5173` باز شود.
- **یا از ترمینال VS Code (`Ctrl + ~`):**
- **نکته صرفه‌جویی توکن در چت‌های بعدی:** موقع تست از `npm run dev` استفاده کنید و اگر خطایی دیدید فقط چند خط خطای قرمز (`npm run typecheck` یا `F12` کنسول) را به هوش مصنوعی بدهید، نه کل خروجی بیلد را!

- **اجرای لوکال بازی (تست سریع با رفرش خودکار روی `localhost:5173`):**
  `npm run dev`
- **اجرای مستقیم استودیو جهان‌سازی (`localhost:5173/studio.html`):**
  `npm run dev:studio`
- **پیدا کردن خطاهای کد و TypeScript قبل از بیلد:**
  `npm run typecheck` *(یا دیدن تب Problems با `Ctrl + Shift + M`)*
- **چک کردن همگام‌سازی نقشه و تداخل مختصات (و آپدیت خودکار نقشه در صورت خطا):**
  `npm run map:check` ← اگر خطای `OUT-OF-SYNC` داد بزنید: `npm run map:sync`
- **بیلد نهایی نسخه انتشار (تایپ‌چک + ساخت پوشه `dist/`):**
  `npm run build`
- **تست لوکال نسخه بیلدشده:**
  `npm run preview`
- **اروریابی داخل مرورگر و بازی:** کلید **`F12`** (تب **Console**) را باز کنید و خطای قرمز یا خروجی **`Alt+C`** / **`Shift+C`** را مستقیم به هوش مصنوعی بدهید.
- **انتشار نسخه آنلاین روی کلادفلر خودتان:** `npx wrangler deploy` *(اگر بار اول است اول `npx wrangler login` بزنید)*

🎮 **اجرای آنلاین بدون نصب:** https://silent-world.amiralisalehpoor.workers.dev  
⭐ اگر پروژه برایتان جالب بود، یک **Star** در گیت‌هاب خیلی انرژی می‌ده!

</div>

---

## 📄 Open-Source Credits & Licenses

All external libraries, 3D models, and PBR textures remain under their respective open-source or CC0 licenses (`MIT`, `Apache-2.0`, and `CC0 1.0`).