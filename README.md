<div align="center">

# SilentWorld3D

**An open-world 3D browser sandbox & modular game engine foundation built with Three.js, Rapier3D, and strict MVC-L TypeScript.**

[**Play Live Demo**](https://silent-world.amiralisalehpoor.workers.dev) • [**GitHub Repository**](https://github.com/Silent-Galaxy/SilentWorld) • [**معرفی فارسی**](#-معرفی-پروژه-به-زبان-فارسی)

[![Three.js](https://img.shields.io/badge/Three.js-0.187+-000000?logo=threedotjs&logoColor=white)](https://threejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9_Strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Rapier3D](https://img.shields.io/badge/Physics-Rapier3D_0.21-F97316)](https://rapier.rs/)
[![Vite](https://img.shields.io/badge/Build-Vite_8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Bilingual](https://img.shields.io/badge/Language-FA_%2F_EN-10B981)](#key-features)

</div>

---

## Vision & Why This Exists

**SilentWorld3D** started as my first 3D web game project—an ambition to bring a living, seamless 3D open world straight into any desktop or mobile browser with zero installation.

More importantly, **SilentWorld3D is designed to be the core foundation and reusable engine for my future games** (story-driven experiences, open-world adventures, and specialized 3D worlds). Rather than hardcoding a one-off prototype, every subsystem—physics, chunk streaming, vehicle handling, character locomotion, mount sockets, wildlife AI, atmospheric sky, and bilingual UI—is engineered as clean, decoupled infrastructure that I will keep expanding and building new games upon.

---

## Key Features

### Open-World Exploration (`4096m × 4096m`)
- **Streamed Terrain & Surface Physics**: `128m` streamed chunks with 6 distinct physical surfaces (`grass`, `asphalt`, `cobble`, `sand`, `mud`, `concrete`), surface traction, slope slowdown, cliff sliding, footstep particles, and procedural surface audio.
- **Responsive Character Locomotion**: Brisk walk/jog, sprint (`Shift`), crouch & sprint-slide (`C`/`Ctrl`), coyote-time & double jump (`Space`), free-fly mode (`F`), and instant 1st/3rd-person camera toggle (`V`).
- **Wardrobe Boutique & Custom Spawner**: Swap character outfits at the Wardrobe Boutique (`E`) or spawn custom vehicles and animals directly in front of you via the persistent Garage & Animals panel (`B`).

### Vehicles, Horseback & Helicopter
- **Iranian & Sports Car Presets**: Drive **Saipa Pride 131**, **Peugeot 405 GLX**, **Paykan Classic**, **Nissan Zamyad Blue**, and a sports coupe (`ferrari.glb`) alongside ambient NPC traffic.
- **Real-Time Handling Tuner (`G`)**: Tune suspension, ABS, and drift characteristics on the fly, monitor tire wear & gauges, toggle headlights (`H`), or recover upright (`R`).
- **Horseback Riding**: Realistic 4-beat walk, 2-beat diagonal trot, and 3-beat gallop/canter animations with jumping and procedural/rigged mount sockets.
- **Helicopter Flight**: Take off across the world with thrust, yaw, altitude climb/descend, boost, and spotlight controls.

### Living Zoo & Wilderness Ecosystem
- **13-Species Zoo**: Dedicated enclosures & habitats featuring **Lions, Cheetahs, Deer, Bears, Wolves, Foxes, Snakes, Rabbits, Pigs, Goats**, an **Aquarium** (**Fish, Frogs**), and an **Aviary** (**Eagles**).
- **Wilderness Oasis, Ranch & Landmarks**: Predator/prey AI around the West Wilderness Oasis Lake, overhead circling birds, Central Ranch & Stables (**Horse, Goat, Sheep, Dog, Cat, Chicken**), and a Military Base.

### Atmospheric Rendering & Bilingual Spatial HUD
- **Physically Based Rendering (PBR)**: Three.js `0.187+` with Khronos glTF 2.0 PBR + Disney BRDF materials, 1K OpenGL PBR maps packed into WebGL2 `DataArrayTexture`s, 3-cascade CSM shadows, and optional Bloom.
- **Dynamic Sky & Day/Night Cycle (`T`)**: Rayleigh/Mie atmospheric sky dome with smooth transitions across Day, Sunset, and Night, PMREM IBL, and wind-animated foliage.
- **Bilingual RTL/LTR & Mobile Touch**: Switch between **Persian (RTL)** and **English (LTR)** anytime (`L`), plus an automatic/customizable **Mobile Touch HUD** with drag-and-drop button layout editing.

---

## Architecture (MVC-L)

Built around strict **Model–View–Controller–Language (MVC-L)** isolation so simulation logic stays clean, testable, and reusable for future games:

```text
src/
├── core/          # EventBus, SafeRunner fault boundary, math, spatial grid, settings store
├── model/         # Pure TypeScript simulation + Rapier3D (ZERO Three.js / DOM / Audio imports)
│   ├── entities/  # Explorer locomotion, Vehicle handling & subsystems, Horse, Helicopter
│   ├── physics/   # Rapier3D world & colliders
│   └── world/     # 4km chunk streaming, terrain sampling, NPCs, camera rig, snapshots
├── view/          # Read-only Three.js renderer, Web Audio, and Material Design 3 HUD
│   ├── three/     # Terrain/sky shaders, CSM, RigSockets, Zoo & Wildlife AI, EntityInspector
│   ├── audio/     # Procedural explorer & vehicle audio
│   └── ui/        # HUD, Settings, Handling Tuner, Wardrobe, Spawner, Touch Layout Editor
├── controller/    # Fixed 60Hz loop (GameController), boot loader, InputController
└── language/      # Full English (LTR) & Persian (RTL) localization dictionaries
```

Key engineering principles enforced across the codebase:
- **Headless-ready simulation**: `src/model/` can run independently of rendering/DOM (portable toward future server or story/mission engines).
- **Unified Mount Socket Contract (`RigSockets.ts`)**: Horses, cars, and helicopters expose live attachment sockets (`seat`, `barrelHalfWidth`, grips/pegs) plus a live **`Shift+C` Entity Rig Inspector** exporting JSON scene/physics snapshots.
- **Strict Performance & Asset Budget**: All `.ts` modules kept focused (`<= 200` lines), WebGL2 sampler budget respected (`<= 12` custom samplers), and total `public/` assets kept lightweight (`< 50 MB`).

---

## Controls

| Action | On Foot | Vehicle / Horse | Fly / Helicopter |
| :--- | :--- | :--- | :--- |
| **Move / Drive / Pitch** | `W A S D` / Arrows | `W S` Gas & Brake · `A D` Steer | `W A S D` Move / Thrust & Yaw |
| **Jump / Handbrake / Climb** | `Space` (×2 Double Jump) | `Space` Handbrake / Jump | `Space` Ascend · `Q` Descend |
| **Sprint / Boost / Gallop** | `Shift` | `Shift` Gallop (Horse) | `Shift` Boost |
| **Crouch / Slide** | `C` or `Ctrl` | — | — |
| **Interact / Mount / Shop** | `E` | `E` Exit / Dismount | `E` Exit Helicopter |
| **Camera / Fly / Time** | `V` Cam · `F` Fly · `T` Time | `V` Cam · `R` Recover | `V` Cam · `F` Exit Fly |
| **Tools & Panels** | `B` Spawn · `L` Lang · `Esc` Settings | `G` Handling · `H` Lights | `H` Spotlight |
| **Debug Inspectors** | `Shift+C` Entity Rig JSON · `Alt+C` Coords | `Shift+C` Entity Rig JSON | `Shift+C` Entity Rig JSON |

---

## Running Locally & Deploying

**Requirements:** Node.js `20.19+` or `22.12+` (recommended: Node `22`)

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Type-check & build production bundle
npm run build

# Preview production build locally
npm run preview
```

For automated GitHub push + Cloudflare Workers Static Assets deployment on Windows PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/deploy.ps1
```

---

## Roadmap (Ongoing Work)

- [ ] **Core Engine Generalization**: Extract mission/quest triggers, dialogue hooks, and save-state pipelines for upcoming story-driven titles.
- [ ] **Expanded World Content**: More interactive landmarks, custom scenarios, and richer NPC behaviors.
- [ ] **Performance & Audio Polish**: Further code-splitting optimization, mobile frame-pacing tuning, and environmental ambience.

---

<div dir="rtl">

## معرفی پروژه به زبان فارسی

**SilentWorld3D** اولین پروژه بازی سه‌بعدی (3D) من روی وب است؛ تلاشی برای اینکه یک دنیای بازِ زنده و قابل‌تجربه را بدون نیاز به هیچ نصبی، مستقیم داخل مرورگر (روی کامپیوتر و موبایل) اجرا کنید.

### هدف و آینده این پروژه
این پروژه فقط یک دمو یا تست گذرا نیست؛ **SilentWorld3D قرار است زیربنا و موتور اصلی بازی‌های آینده من باشد**—چه بازی‌های داستانی و ماموریت‌محور، چه پروژه‌های دنیای باز بعدی. به همین دلیل از روز اول روی معماری تمیز (**MVC-L**)، جداسازی کامل منطق شبیه‌سازی از رندرینگ، سیستم فیزیک واقعی (**Rapier3D**)، مدیریت استاندارد مدل‌ها و سوکت‌های اتصال، و استریمینگ نقشه کار شده تا در ادامه بتوانم به‌راحتی بازی‌ها و داستان‌های جدید را روی همین هسته پیاده‌سازی و توسعه دهم.

### چه چیزهایی الان داخل دنیا قابل تجربه است؟
- **گشت‌وگذار در دنیای ۴×۴ کیلومتری:** دویدن، سر خوردن، دابل‌پرش، پرواز آزاد (`F`)، دوربین اول‌شخص و سوم‌شخص (`V`) و تعویض لباس در بوتیک (`E`).
- **خودروهای ایرانی و اسپرت + هندلینگ تیونر (`G`):** رانندگی با **پراید ۱۳۱، پژو ۴۰۵، پیکان کلاسیک، نیسان آبی زامیاد** و خودروی اسپرت، همراه با تنظیم زنده دریفت، تعلیق و ترمز.
- **اسب‌سواری و پرواز با هلیکوپتر:** سواری روی اسب با گام‌های طبیعی (قدم، یورتمه، تاخت) و پرواز با هلیکوپتر بر فراز نقشه.
- **باغ‌وحش، حیات‌وحش و مزرعه:** ۱۳ گونه جانوری در زیستگاه‌های باغ‌وحش (شیر، یوزپلنگ، خرس، گرگ، روباه، گوزن، عقاب، آکواریوم ماهی و قورباغه و...) به‌علاوه اکوسیستم شکار و بقا در طبیعت.
- **گرافیک PBR و آسمان پویا (`T`):** چرخه شبانه‌روز (روز، غروب و شب)، سایه‌های آبشاری، و رابط کاربری کاملاً **دوزبانه (فارسی راست‌به‌چپ و انگلیسی)** همراه با کنترلر لمسی قابل شخصی‌سازی برای موبایل.

🎮 **اجرای آنلاین بازی:** https://silent-world.amiralisalehpoor.workers.dev

</div>

---

## Credits & Open-Source Stack

- [Three.js](https://threejs.org/) — WebGL2 / PBR 3D rendering
- [Rapier3D](https://rapier.rs/) — Rigid-body & collider physics
- [`threejs-procedural-animals`](https://github.com/majidmanzarpour/threejs-procedural-animals) — Procedural animated wildlife & mounts
- [Poly Haven](https://polyhaven.com/) — CC0 1K PBR surface textures
- [Quaternius](https://quaternius.com/) — CC0 1.0 `UAL1_Standard` character rig