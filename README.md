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
[![Version](https://img.shields.io/badge/Version-0.2.0-0EA5E9)](#-whats-new--release-history)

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

### `v0.2.0` — Mobile FPS & Thermal Control, Touch UI Fix & Fullscreen Landscape
- **Mobile Performance & Thermal Protection**: Added strict mobile budget capping (`PerformanceGovernor`), proactive thermal dynamic resolution (`DynamicResolutionController` down to `0.54` scale), lighter mobile terrain/alpine/sky fragment paths (`uTerrainFastMode` + road-loop early-out), `50%` lower tree foliage overdraw (`1` card/anchor + `MeshLambertMaterial`), single-per-frame crowd AI ticks inside `WorldModel`, tighter mobile LOD/culling/boot prewarm across NPCs, horses, wildlife, and landmarks, plus a `4 FPS` GPU cool-down mode while Settings or Map modals are open.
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