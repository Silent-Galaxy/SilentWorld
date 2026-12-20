export const fmt = (n) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100));

function zoneAabb(z) {
  const hw = z.shape === 'circle' ? (z.radius ?? 20) : (z.width ?? 20) * 0.5;
  const hd = z.shape === 'circle' ? (z.radius ?? 20) : (z.depth ?? 20) * 0.5;
  return { minX: z.x - hw, maxX: z.x + hw, minZ: z.z - hd, maxZ: z.z + hd };
}

function zonesOverlap(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') {
    return Math.hypot(a.x - b.x, a.z - b.z) < (a.radius ?? 20) + (b.radius ?? 20) - 0.01;
  }
  if (a.shape === 'circle' || b.shape === 'circle') {
    const c = a.shape === 'circle' ? a : b;
    const r = zoneAabb(a.shape === 'circle' ? b : a);
    const cx = Math.max(r.minX, Math.min(c.x, r.maxX));
    const cz = Math.max(r.minZ, Math.min(c.z, r.maxZ));
    return Math.hypot(c.x - cx, c.z - cz) < (c.radius ?? 20) - 0.01;
  }
  const ra = zoneAabb(a);
  const rb = zoneAabb(b);
  return ra.minX < rb.maxX - 0.01 && ra.maxX > rb.minX + 0.01 && ra.minZ < rb.maxZ - 0.01 && ra.maxZ > rb.minZ + 0.01;
}

function segDistPt(px, pz, x1, z1, x2, z2) {
  const vx = x2 - x1;
  const vz = z2 - z1;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 1e-4 ? Math.max(0, Math.min(1, ((px - x1) * vx + (pz - z1) * vz) / lenSq)) : 0;
  return Math.hypot(px - (x1 + vx * t), pz - (z1 + vz * t));
}

function roadHitsZone(road, zone) {
  const pad = road.width * 0.5;
  if (zone.shape === 'circle') {
    return segDistPt(zone.x, zone.z, road.x1, road.z1, road.x2, road.z2) <= (zone.radius ?? 20) + pad - 0.01;
  }
  const b = zoneAabb(zone);
  const steps = Math.max(8, Math.ceil(Math.hypot(road.x2 - road.x1, road.z2 - road.z1) / 4));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = road.x1 + (road.x2 - road.x1) * t;
    const z = road.z1 + (road.z2 - road.z1) * t;
    if (x >= b.minX - pad + 0.01 && x <= b.maxX + pad - 0.01 && z >= b.minZ - pad + 0.01 && z <= b.maxZ + pad - 0.01) {
      return true;
    }
  }
  return false;
}

export function formatWorldMeta(cfg) {
  return `- World: \`${cfg.worldHalfSize * 2}m x ${cfg.worldHalfSize * 2}m\` (\`half=${cfg.worldHalfSize}\`), Chunk: \`${cfg.chunkSize}m\` (\`${cfg.chunkSegments}x${cfg.chunkSegments}\` segs), Seed: \`${cfg.seed}\`, Spawn: \`(${cfg.spawnPoint.x}, ${cfg.spawnPoint.z})\``;
}

export function formatSurfaceZones(zones) {
  const rows = zones.map((z) => {
    const b = zoneAabb(z);
    const shape = z.shape === 'circle' ? `circle r=${fmt(z.radius ?? 20)}` : `rect ${fmt(z.width ?? 20)}x${fmt(z.depth ?? 20)}`;
    return `| \`${z.id}\` | ${shape} | ${fmt(b.minX)}..${fmt(b.maxX)} | ${fmt(b.minZ)}..${fmt(b.maxZ)} | ${fmt(z.flattenY)} | ${z.surface} |`;
  });
  return ['| ID | Shape | X Range | Z Range | Y | Surface |', '| --- | --- | --- | --- | --- | --- |', ...rows].join('\n');
}

export function formatRoads(roads) {
  const rows = roads.map((r) => `| \`${r.id}\` | (${fmt(r.x1)}, ${fmt(r.z1)}) | (${fmt(r.x2)}, ${fmt(r.z2)}) | ${fmt(r.width)} |`);
  return ['| ID | Start (x,z) | End (x,z) | Width |', '| --- | --- | --- | --- |', ...rows].join('\n');
}

export function formatSettlements(stable, mil, wardrobe) {
  const b = stable.STABLE_PADDOCK_BOUNDS;
  const mb = mil.MILITARY_BASE;
  const ws = wardrobe.WARDROBE_SITE;
  return [
    `- **Stable & Pasture**: \`X[${fmt(b.minX)}..${fmt(b.maxX)}] Z[${fmt(b.minZ)}..${fmt(b.maxZ)}]\`, gate \`(${fmt(stable.STABLE_GATE_POINT.x)}, ${fmt(stable.STABLE_GATE_POINT.z)})\`, broom \`(${fmt(stable.BROOM_STAND_POS.x)}, ${fmt(stable.BROOM_STAND_POS.z)})\`, ${stable.STABLE_BARN_STALLS.length} barn stalls, ${stable.STABLE_HAY_SPOTS.length} hay, ${stable.STABLE_WATER_SPOTS.length} troughs, ${stable.STABLE_REST_SPOTS.length} rest spots, ${stable.STABLE_COLLIDER_BOXES.length} colliders`,
    `- **Military Airbase**: center \`(${fmt(mb.x)}, ${fmt(mb.z)})\`, walls \`X[148..222] Z[-213..-157]\`, \`groundY=${fmt(mb.groundY)}\`, \`HQ roofY=${fmt(mb.roofY)}\` (\`heliSpawnY=${fmt(mb.heliSpawnY)}\`), \`hangar roofY=5.52\`, ${mil.MILITARY_COLLIDER_BOXES.length} colliders`,
    `- **Wardrobe Boutique**: center \`(${fmt(ws.x)}, ${fmt(ws.z)})\`, \`y=${fmt(ws.y)}\`, \`interactR=${fmt(ws.interactRadius)}\`, ${wardrobe.WARDROBE_WALLS.length} walls (East doorway open), ${wardrobe.PLAYER_SKIN_CATALOG.length} skins`
  ].join('\n');
}

export function formatNpcBounds(routesMod) {
  const groups = { 'City/Roads': [], 'Stable/Ranch': [], Oasis: [], Zoo: [] };
  for (const [name, val] of Object.entries(routesMod)) {
    if (!Array.isArray(val) || val.length === 0 || !Array.isArray(val[0])) continue;
    const key = name.includes('ZOO') ? 'Zoo' : name.includes('OASIS') ? 'Oasis' : (name.includes('STABLE') || name.includes('RANCH')) ? 'Stable/Ranch' : 'City/Roads';
    groups[key].push(val);
  }
  return Object.entries(groups).map(([label, list]) => {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const pts of list) {
      for (const [x, z] of pts) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
    }
    return `- \`${label}\` (${list.length} ${list.length === 1 ? 'route' : 'routes'}): \`X[${fmt(minX)}..${fmt(maxX)}] Z[${fmt(minZ)}..${fmt(maxZ)}]\``;
  }).join('\n');
}

export function formatZooData(zoo) {
  const b = zoo.ZOO_BOUNDS, t = zoo.ZOO_AQUARIUM_TANK, r = zoo.ZOO_REEF_BASIN, f = zoo.ZOO_FROG_PALUDARIUM;
  const header = [
    `- \`ZOO_BOUNDS\`: \`X[${fmt(b.minX)}..${fmt(b.maxX)}] Z[${fmt(b.minZ)}..${fmt(b.maxZ)}]\``,
    `- \`ZOO_AQUARIUM_TANK\`: \`X[${fmt(t.minX)}..${fmt(t.maxX)}] Z[${fmt(t.minZ)}..${fmt(t.maxZ)}] waterY=${fmt(t.waterY)}\` (${zoo.ZOO_TANK_ROCKS.length} rocks \`topY=${fmt(zoo.ZOO_TANK_ROCKS[0]?.topY ?? 0)}\`)`,
    `- \`ZOO_REEF_BASIN\`: \`X[${fmt(r.minX)}..${fmt(r.maxX)}] Z[${fmt(r.minZ)}..${fmt(r.maxZ)}] waterY=${fmt(r.waterY)}\` (${zoo.ZOO_REEF_ROCKS.length} rocks \`topY=${fmt(zoo.ZOO_REEF_ROCKS[0]?.topY ?? 0)}\`)`,
    `- \`ZOO_FROG_PALUDARIUM\`: \`X[${fmt(f.minX)}..${fmt(f.maxX)}] Z[${fmt(f.minZ)}..${fmt(f.maxZ)}] waterY=${fmt(f.waterY)} shoreZ>=${fmt(f.shoreMinZ)}\` (${zoo.ZOO_LILY_PADS.length} lily pads, ${zoo.ZOO_FROG_PROPS.length} props \`topY=1..1.1\`)`
  ];
  const rows = zoo.ZOO_ENCLOSURES.map((e) => {
    const s = zoo.ZOO_SHELTERS[e.id];
    const sh = s ? `${s.style} (${s.facing}, [${s.insidePos.map(fmt).join(', ')}])` : 'none';
    return `| \`${e.id}\` | ${fmt(e.minX)}..${fmt(e.maxX)} | ${fmt(e.minZ)}..${fmt(e.maxZ)} | ${e.biome} | ${e.gate.side} (${fmt(e.gate.x)}, ${fmt(e.gate.z)}) | ${sh} | ${e.boulders.length}b, ${e.trees.length}t |`;
  });
  return [...header, '| ID | X Range | Z Range | Biome | Gate | Shelter (facing, inside) | Props |', '| --- | --- | --- | --- | --- | --- | --- |', ...rows].join('\n');
}

export function formatRigsAndCompartments(presets, getVehicleComp, heliComp, horseCfg) {
  const carRows = Object.values(presets).map((spec) => {
    const c = getVehicleComp(spec);
    const eb = `X[${fmt(c.engineBay.minX)}..${fmt(c.engineBay.maxX)}] Y[${fmt(c.engineBay.minY)}..${fmt(c.engineBay.maxY)}] Z[${fmt(c.engineBay.minZ)}..${fmt(c.engineBay.maxZ)}]`;
    return `| \`${spec.presetId}\` | ${fmt(spec.width)}x${fmt(spec.height)}x${fmt(spec.length)} | \`${eb}\` | \`[${c.headlightL.center.map(fmt).join(', ')}]\` | \`[${c.driverSeatLocal.map(fmt).join(', ')}]\` |`;
  });
  return [
    '| Preset | WxHxL (m) | engineBay (-Z front) | headlightL | driverSeatLocal |',
    '| --- | --- | --- | --- | --- |',
    ...carRows,
    '',
    `- **Heli (\`HeliCompartments.ts\`)**: \`pilotSeat [${heliComp.pilotSeatLocal.map(fmt).join(', ')}]\`, \`mainRotor [${heliComp.mainRotorCenter.map(fmt).join(', ')}] r=${fmt(heliComp.mainRotorRadius)}\`, \`tailRotor [${heliComp.tailRotorCenter.map(fmt).join(', ')}] r=${fmt(heliComp.tailRotorRadius)}\`, \`tailZ<=${fmt(heliComp.tailTip.maxZ)}\`, \`physicsHull half [${heliComp.physicsHullHalf.map(fmt).join(', ')}]\` (\`maxAlt=112m\`).`,
    `- **Horse (\`HorseHandling.ts\`)**: walk \`${fmt(horseCfg.walkSpeedMs)} m/s\`, trot \`${fmt(horseCfg.trotSpeedMs)} m/s\`, gallop \`${fmt(horseCfg.gallopSpeedMs)} m/s\`, reverse \`${fmt(horseCfg.reverseSpeedMs)} m/s\`, jump \`${fmt(horseCfg.jumpSpeedMs)} m/s\`, \`withers=1.63m\`, \`barrelHalfW=0.31m\`.`
  ].join('\n');
}

export function formatOverlapAudit(zones, roads, enclosures, carIssues, heliIssues, knownLegacy) {
  const lines = [];
  let hasUnexpected = false;
  for (let i = 0; i < zones.length; i++) {
    for (let j = i + 1; j < zones.length; j++) {
      if (!zonesOverlap(zones[i], zones[j])) continue;
      const key = `zone:${zones[i].id}<->${zones[j].id}`;
      const legacy = knownLegacy.has(key);
      if (!legacy) hasUnexpected = true;
      lines.push(`- [${legacy ? 'LEGACY' : 'NEW'}] Zone-Zone: \`${zones[i].id}\` <-> \`${zones[j].id}\``);
    }
  }
  for (const z of zones) {
    if (z.id !== 'central_plaza') {
      const b = zoneAabb(z);
      const cx = z.shape === 'circle' ? z.x : Math.max(b.minX, Math.min(0, b.maxX));
      const cz = z.shape === 'circle' ? z.z : Math.max(b.minZ, Math.min(0, b.maxZ));
      const minD = z.shape === 'circle' ? Math.max(0, Math.hypot(cx, cz) - (z.radius ?? 20)) : Math.hypot(cx, cz);
      if (minD < 37.49) {
        const key = `road:${z.id}<->central_ring`;
        const legacy = knownLegacy.has(key);
        if (!legacy) hasUnexpected = true;
        lines.push(`- [${legacy ? 'LEGACY' : 'NEW'}] Zone-Road: \`${z.id}\` <-> \`central_ring\``);
      }
    }
    for (const r of roads) {
      if (!roadHitsZone(r, z)) continue;
      const key = `road:${z.id}<->${r.id}`;
      const legacy = knownLegacy.has(key);
      if (!legacy) hasUnexpected = true;
      lines.push(`- [${legacy ? 'LEGACY' : 'NEW'}] Zone-Road: \`${z.id}\` <-> \`${r.id}\``);
    }
  }
  for (let i = 0; i < enclosures.length; i++) {
    for (let j = i + 1; j < enclosures.length; j++) {
      const a = enclosures[i], b = enclosures[j];
      if (a.minX < b.maxX - 0.01 && a.maxX > b.minX + 0.01 && a.minZ < b.maxZ - 0.01 && a.maxZ > b.minZ + 0.01) {
        hasUnexpected = true;
        lines.push(`- [NEW] Zoo Enclosure: \`${a.id}\` <-> \`${b.id}\``);
      }
    }
  }
  if (carIssues.length > 0 || heliIssues.length > 0) hasUnexpected = true;
  lines.push(carIssues.length === 0 ? '- Vehicle Compartments: PASS (0 overlaps across 4 presets)' : `- Vehicle Compartments FAIL: ${carIssues.join('; ')}`);
  lines.push(heliIssues.length === 0 ? '- Helicopter Compartments: PASS (0 overlaps)' : `- Helicopter Compartments FAIL: ${heliIssues.join('; ')}`);
  if (!lines.some((l) => l.includes('Zoo Enclosure:'))) {
    lines.push(`- Zoo Enclosures: PASS (0 pairwise overlaps across ${enclosures.length} enclosures)`);
  }
  return { text: lines.join('\n'), hasUnexpected };
}