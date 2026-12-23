# SilentWorld3D — Spatial, Rig & FPS SSOT (Single-Hop Index)

> Auto-synced via `npm run map:sync` (`npm run map:check` enforces sync + zero new overlaps).
> Contains ONLY non-obvious coordinates, compartments, and budgets (check project tree for file paths).

## 1. World, Elevation & FPS Rules
<!-- SYNC:START:WORLD_META -->
- World: `4096m x 4096m` (`half=2048`), Chunk: `128m` (`32x32` segs), Seed: `42077`, Spawn: `(0, 22)`
<!-- SYNC:END:WORLD_META -->
- Axes: `+X` East, `+Y` Up, `+Z` South, `-Z` North (`1 unit = 1m`).
- Elevation (`TerrainSampler.ts` + `AlpineMountainData.ts`): `UrbanFlat |x|,|z|<=268 (y=0)` -> `Rolling (>268)` + `Mountains (dist 440..960m, peak ~58m)` + `Mount Silent Alpine Peak (-228.48,-919.31 r=335m, peak ~765m, 3 waterfalls -> Marsh -152,-660 -> Valley River & 2 Arch Bridges -> 6.8m Plaza Waterfront Lake & Pier)` -> `SurfaceZones` -> `Roads + central_ring`.
- Prop Rules (`ChunkDataBuilder.ts`): Trees/lamps skip road (`pad 4.8m`), `sand`/`mud`, `zoneId !== null`, `slope > 0.7`.
- FPS Budget: Mobile `low` (`dpr<=0.9, chunkRadius=1, viewDist=280`); Desktop `medium` (`dprScale=0.9, viewDist=380`); `InstancedMesh` props, static merge, forward-cone cull, ZERO allocs in 60Hz ticks, NO `backdrop-filter`.

## 2. Macro Zones & Roads (`SurfaceZones.ts`)
<!-- SYNC:START:SURFACE_ZONES -->
| ID | Shape | X Range | Z Range | Y | Surface |
| --- | --- | --- | --- | --- | --- |
| `central_plaza` | circle r=25 | -25..25 | -25..25 | 0.08 | cobble |
| `military_airbase` | rect 78x58 | 146..224 | -214..-156 | 0.04 | concrete |
| `east_dunes` | circle r=150 | 310..610 | -150..150 | 0.2 | sand |
| `west_mud_flats` | circle r=48 | -188..-92 | 62..158 | 0.14 | mud |
| `ranch_stable` | rect 22.2x30 | 40.8..63 | 10.75..40.75 | 0 | mud |
| `ranch_pasture` | rect 22x32 | 63..85 | 9.75..41.75 | 0 | grass |
| `wild_oasis_lake` | circle r=42 | -382..-298 | -152..-68 | -7.2 | sand |
| `wardrobe_boutique` | rect 12x11 | -50.25..-38.25 | 16.51..27.51 | 0.02 | cobble |
| `city_zoo` | rect 92x76 | -106.5..-14.5 | 36..112 | 0 | grass |
| `amusement_park` | rect 104x96 | 634..738 | -631..-535 | 34.5 | cobble |
<!-- SYNC:END:SURFACE_ZONES -->

<!-- SYNC:START:ROADS -->
| ID | Start (x,z) | End (x,z) | Width |
| --- | --- | --- | --- |
| `main_north_south` | (0, -640) | (0, 640) | 14 |
| `main_east_west` | (-640, 0) | (640, 0) | 14 |
| `ave_west` | (-125, -245) | (-125, 245) | 10 |
| `ave_east` | (125, -245) | (125, 245) | 10 |
| `ave_north` | (-245, -125) | (245, -125) | 10 |
| `ave_south` | (-245, 125) | (245, 125) | 10 |
| `ring_north` | (-245, -245) | (245, -245) | 12 |
| `ring_south` | (-245, 245) | (245, 245) | 12 |
| `ring_west` | (-245, -245) | (-245, 245) | 12 |
| `ring_east` | (245, -245) | (245, 245) | 12 |
<!-- SYNC:END:ROADS -->

## 3. Settlements & NPC Patrol Envelopes
<!-- SYNC:START:SETTLEMENTS -->
- **Stable & Pasture**: `X[40.86..82] Z[11..40.5]`, gate `(40.86, 25.65)`, broom `(40.1, 22.3)`, 3 barn stalls, 3 hay, 2 troughs, 5 rest spots, 15 colliders
- **Military Airbase**: center `(185, -185)`, walls `X[148..222] Z[-213..-157]`, `groundY=0.04`, `HQ roofY=4.04` (`heliSpawnY=4.12`), `hangar roofY=5.52`, 12 colliders
- **Wardrobe Boutique**: center `(-44.25, 22.01)`, `y=0.02`, `interactR=4.2`, 5 walls (East doorway open), 7 skins
<!-- SYNC:END:SETTLEMENTS -->
<!-- SYNC:START:NPC_BOUNDS -->
- `City/Roads` (16 routes): `X[-247.7..247.7] Z[-247.7..247.7]`
- `Stable/Ranch` (2 routes): `X[38.5..56.2] Z[20..26.8]`
- `Oasis` (1 route): `X[-292..-284] Z[-124..-94]`
- `Zoo` (3 routes): `X[-72..-39.5] Z[49..103.5]`
<!-- SYNC:END:NPC_BOUNDS -->
- NPC Shelter Doors: `zoo (-41,38.2)`, `stable (52.2,25.6)`, `lake (-286,-124)`, `west (-40.2,22)`, `east (22,-22)`; budget `6..N`.

## 4. Zoo Exhibits & Enclosures (`ZooLayout.ts`, `activeRange <= 64m`)
<!-- SYNC:START:ZOO_DATA -->
- `ZOO_BOUNDS`: `X[-105..-16] Z[38..110]`
- `ZOO_AQUARIUM_TANK`: `X[-66.5..-47.5] Z[39.5..49.8] waterY=2.35` (8 rocks `topY=0.78`)
- `ZOO_REEF_BASIN`: `X[-66.5..-56.8] Z[51.8..58.2] waterY=0.76` (6 rocks `topY=0.62`)
- `ZOO_FROG_PALUDARIUM`: `X[-56.4..-47.5] Z[51.8..58.2] waterY=0.68 shoreZ>=55.2` (6 lily pads, 4 props `topY=1..1.1`)
| ID | X Range | Z Range | Biome | Gate | Shelter (facing, inside) | Props |
| --- | --- | --- | --- | --- | --- | --- |
| `zoo_lions` | -38..-16 | 38..60 | savanna | w (-38, 49) | stone_den (s, [-27, 0.02, 41.08]) | 1b, 1t |
| `zoo_cheetahs` | -38..-16 | 66..86 | savanna | w (-38, 76) | timber_shed (s, [-27, 0.02, 68.88]) | 1b, 1t |
| `zoo_deer` | -38..-16 | 90..110 | forest | w (-38, 100) | timber_shed (s, [-21.2, 0.02, 93.08]) | 1b, 1t |
| `zoo_aquarium` | -70..-44 | 38..60 | aquatic | s (-57, 60) | none | 0b, 0t |
| `zoo_bears` | -87..-74 | 38..60 | alpine | e (-74, 49) | stone_den (s, [-76.8, 0.02, 43.08]) | 1b, 1t |
| `zoo_aviary` | -105..-91 | 38..60 | alpine | e (-91, 49) | aviary_house (s, [-98, 4.82, 40.2]) | 1b, 0t |
| `zoo_wolves` | -70..-44 | 66..86 | forest | e (-44, 76) | stone_den (s, [-56.5, 0.02, 69.08]) | 1b, 2t |
| `zoo_foxes` | -87..-74 | 66..86 | autumn | e (-74, 76) | wood_hutch (s, [-77.6, 0.02, 69.28]) | 1b, 1t |
| `zoo_snakes` | -105..-91 | 66..86 | savanna | e (-91, 76) | stone_den (s, [-98, 0.02, 69.28]) | 1b, 0t |
| `zoo_rabbits` | -70..-44 | 90..110 | meadow | e (-44, 100) | wood_hutch (e, [-57.12, 0.02, 100.5]) | 0b, 0t |
| `zoo_pigs` | -87..-74 | 90..110 | mud | e (-74, 100) | timber_shed (s, [-78, 0.02, 93.28]) | 0b, 0t |
| `zoo_goats` | -105..-91 | 90..110 | alpine | e (-91, 100) | timber_shed (s, [-95.8, 0.02, 93.28]) | 1b, 0t |
<!-- SYNC:END:ZOO_DATA -->

## 5. Rigs, Compartments & Mount Contracts
- Axis flips: Sculpted cars/heli face `-Z` (`bodyPivot.rotation.y = Math.PI` flips car `-Z -> +Z`, `-X -> +X`). Horse faces `+Z`; Explorer faces `-Z`.
<!-- SYNC:START:RIGS_COMPARTMENTS -->
| Preset | WxHxL (m) | engineBay (-Z front) | headlightL | driverSeatLocal |
| --- | --- | --- | --- | --- |
| `pride131` | 1.68x1.4x3.9 | `X[-0.47..0.47] Y[0.3..0.7] Z[-1.75..-0.98]` | `[-0.54, 0.54, -1.99]` | `[-0.32, 0.53, 0.06]` |
| `peugeot405` | 1.78x1.42x4.4 | `X[-0.5..0.5] Y[0.3..0.7] Z[-1.98..-1.1]` | `[-0.57, 0.54, -2.24]` | `[-0.34, 0.53, 0.06]` |
| `paykan` | 1.72x1.44x4.15 | `X[-0.48..0.48] Y[0.3..0.7] Z[-1.87..-1.04]` | `[-0.55, 0.54, -2.12]` | `[-0.33, 0.53, 0.06]` |
| `nissanAbi` | 1.92x1.85x4.65 | `X[-0.54..0.54] Y[0.3..0.7] Z[-2.09..-1.06]` | `[-0.61, 0.54, -2.37]` | `[-0.36, 0.53, -0.04]` |

- **Heli (`HeliCompartments.ts`)**: `pilotSeat [0.24, 1.06, -0.72]`, `mainRotor [0, 2.58, -0.15] r=4.65`, `tailRotor [0.18, 2.15, 5.95] r=0.75`, `tailZ<=5.98`, `physicsHull half [1.15, 0.95, 2.45]` (`maxAlt=112m`).
- **Horse (`HorseHandling.ts`)**: walk `4 m/s`, trot `8.8 m/s`, gallop `17.2 m/s`, reverse `2.6 m/s`, jump `5.5 m/s`, `withers=1.63m`, `barrelHalfW=0.31m`.
<!-- SYNC:END:RIGS_COMPARTMENTS -->

## 6. Spatial Overlap Audit
<!-- SYNC:START:OVERLAPS -->
- [LEGACY] Zone-Zone: `west_mud_flats` <-> `city_zoo`
- [LEGACY] Zone-Road: `central_plaza` <-> `main_north_south`
- [LEGACY] Zone-Road: `central_plaza` <-> `main_east_west`
- [LEGACY] Zone-Road: `east_dunes` <-> `main_east_west`
- [LEGACY] Zone-Road: `west_mud_flats` <-> `ave_west`
- [LEGACY] Zone-Road: `west_mud_flats` <-> `ave_south`
- Vehicle Compartments: PASS (0 overlaps across 4 presets)
- Helicopter Compartments: PASS (0 overlaps)
- Zoo Enclosures: PASS (0 pairwise overlaps across 12 enclosures)
<!-- SYNC:END:OVERLAPS -->