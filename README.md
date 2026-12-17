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

</div>

---

## Table of Contents

- [Welcome to SilentWorld3D (The Short Version)](#-welcome-to-silentworld3d-the-short-version)
- [Cool Features Worth Trying Right Now](#-cool-features-worth-trying-right-now)
- [The Story & Deeper Vision](#-the-story--deeper-vision)
- [7-Angle Architectural Analysis (Diagrams)](#-7-angle-architectural-analysis)
- [Security, Privacy & Fault Isolation](#-security-privacy--fault-isolation)
- [Zero-Cost Open Resources, Textures & Languages](#-zero-cost-open-resources-textures--languages)
- [Controls Cheat Sheet](#-controls-cheat-sheet)
- [Run Locally & Deploy](#-run-locally--deploy)
- [Roadmap](#-roadmap)
- [معرفی کامل پروژه به زبان فارسی](#-معرفی-کامل-پروژه-به-زبان-فارسی)

---

## 🌍 Welcome to SilentWorld3D (The Short Version)

Imagine clicking a single link in your browser—on a laptop or a phone—and stepping straight into a **4096 m × 4096 m 3D open world** with **no download, no launcher, and no paywall**.

You spawn in a sunlit plaza surrounded by rolling hills, paved highways, and off-road trails. Within seconds you can sprint and slide across grass or asphalt, hop into a **Peugeot 405**, **Saipa Pride 131**, **Paykan Classic**, **Nissan Zamyad**, or a **Ferrari**, saddle up a **horse**, lift off in a **helicopter**, explore a **13-species zoo**, or trek out to a **wilderness oasis lake** where predators and prey roam on their own.

- **Instant Play**: Hosted as static assets on Cloudflare Workers — open [`silent-world.amiralisalehpoor.workers.dev`](https://silent-world.amiralisalehpoor.workers.dev) and explore.
- **Desktop & Mobile Ready**: Full Pointer-Lock mouse/keyboard support **plus** an automatic, drag-and-drop customizable **Mobile Touch HUD**.
- **Bilingual Native**: Press `L` anytime to flip the entire interface seamlessly between **English (LTR)** and **Persian (RTL)**.

---

## ✨ Cool Features Worth Trying Right Now

1. **Iranian Classics Meet Real-Time Drift Tuning (`G`)**: Drive iconic Iranian vehicles (`Saipa Pride 131`, `Peugeot 405 GLX`, `Paykan Classic`, `Nissan Zamyad Blue`) or a sports coupe, then press `G` to tweak suspension, ABS, and drift physics live while driving.
2. **Garage & Animal Spawner (`B`)**: Summon any vehicle or animal right in front of you—and your custom spawns are saved locally so your world stays yours across reloads.
3. **Wardrobe Boutique (`E`)**: Walk up to the boutique west of the plaza to swap outfits and personalize your explorer.
4. **Live `Shift+C` Entity Rig Inspector**: Built for builders and curious developers—press `Shift+C` on foot or inside any vehicle/horse/helicopter to copy a real-time JSON snapshot of live Three.js sockets, transforms, sizes, and physics state straight to your clipboard.
5. **Dynamic Atmosphere (`T`)**: Cycle smoothly through **Day**, golden **Sunset**, and starry **Night** with Rayleigh/Mie sky scattering, wind-animated trees, and car/chopper headlights (`H`).
6. **Zero-Stutter Procedural Horse**: While you explore, `HorseMeshFactory` builds a high-detail animated horse asynchronously inside a Web Worker so the main render loop never freezes.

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
    Terr --> Shop["Wardrobe Boutique<br/>Outfit Customization"]
    Terr --> Ranch["Central Ranch & Stables<br/>46, 25"]
    Terr --> Zoo["13-Species Zoo<br/>Enclosures · Aquarium · Aviary"]
    Terr --> Oasis["West Oasis Lake<br/>-340, -110 · Wildlife AI"]
    Terr --> Base["Military Base<br/>Landmarks & Helipad"]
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
    Hook --> Post["PostProcessPipeline<br/>ACESFilmic + Optional Bloom"]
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
| **Camera / Fly / Time** | `V` Cam · `F` Fly · `T` Time | `V` Cam · `R` Recover | `V` Cam · `F` Exit Fly |
| **Tools & Settings** | `B` Spawn · `L` Lang · `Esc` / `O` Settings | `G` Handling · `H` Lights | `H` Spotlight |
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

# 4. Type-check & build production bundle
npm run build

# 5. Preview production build
npm run preview
```

For Windows one-command GitHub sync + Cloudflare Workers Static Assets deployment:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/deploy.ps1
```

---

## 🗺 Roadmap

- [ ] **Story & Mission Framework**: Layer quest triggers, dialogue hooks, and objective tracking onto the headless `src/model/` core.
- [ ] **Expanded World Interactions**: Deeper NPC routines, interactive buildings, and scenario presets.
- [ ] **Bundle & Mobile Optimization**: Aggressive code-splitting, frame-pacing refinements, and richer ambient soundscapes.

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
- **تنوع وسایل نقلیه و تیونینگ لحظه‌ای (`G`):** رانندگی با خودروهای **پراید ۱۳۱، پژو ۴۰۵، پیکان کلاسیک، نیسان آبی زامیاد** و خودروی اسپرت، همراه با تنظیم زنده دریفت، تعلیق، ABS و نور چراغ‌ها (`H`).
- **اسب‌سواری و پرواز با هلیکوپتر:** سواری روی اسب با انیمیشن و گام‌های واقعی (قدم، یورتمه، تاخت) و پرواز بر فراز کل نقشه با هلیکوپتر.
- **باغ‌وحش ۱۳ گونه‌ای و حیات‌وحش زنده:** حضور شیر، یوزپلنگ، خرس، گرگ، روباه، گوزن، مار، خرگوش، آکواریوم ماهی و قورباغه، عقاب و حیوانات مزرعه همراه با رفتار هوشمند شکار و بقا.
- **بوتیک لباس (`E`) و گاراژ/اسپانر (`B`):** تعویض لباس کاراکتر و افزودن خودرو یا حیوان دلخواه در لحظه و ذخیره خودکار آن‌ها.
- **گرافیک، زبان و منابع ۱۰۰٪ رایگان:** تمام بافت‌ها (`Poly Haven` با استاندارد CC0 و نرمال‌مپ‌های OpenGL)، مدل کاراکتر (`Quaternius` CC0)، موتور فیزیک (`Rapier3D`)، کتابخانه حیوانات و حتی میزبانی (`Cloudflare Workers` + `GitHub`) از منابع **رایگان و متن‌باز** انتخاب شده‌اند و کل بازی در لحظه بین **فارسی (راست‌به‌چپ)** و **انگلیسی** جابه‌جا می‌شود (`L`).

🎮 **اجرای آنلاین بدون نصب:** https://silent-world.amiralisalehpoor.workers.dev  
⭐ اگر پروژه برایتان جالب بود، یک **Star** در گیت‌هاب خیلی انرژی می‌ده!

</div>

---

## 📄 Open-Source Credits & Licenses

All external libraries, 3D models, and PBR textures remain under their respective open-source or CC0 licenses (`MIT`, `Apache-2.0`, and `CC0 1.0`).