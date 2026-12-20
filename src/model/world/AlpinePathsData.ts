import { clamp, smoothstep } from '../../core/MathUtils.ts';
import { ALPINE_MARSH, ALPINE_PEAK, sampleBaseAlpineHeight } from './AlpineBaseField.ts';

export interface AlpinePathNode {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly nx: number;
  readonly nz: number;
  readonly halfW: number;
  readonly t: number;
}

export interface StreamNode {
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly s: number;
  readonly width: number;
  readonly cascade: number;
}

function attachNormals(
  pts: readonly { x: number; y: number; z: number; t: number }[],
  halfW: number
): AlpinePathNode[] {
  const out: AlpinePathNode[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const l = Math.max(0.01, Math.hypot(vx, vz));
    out.push({ x: pts[i].x, y: pts[i].y, z: pts[i].z, nx: -vz / l, nz: vx / l, halfW, t: pts[i].t });
  }
  return out;
}

function smoothElevations(pts: { x: number; y: number; z: number }[], passes: number): void {
  const tmp = new Float32Array(pts.length);
  for (let p = 0; p < passes; p++) {
    tmp[0] = pts[0].y;
    tmp[pts.length - 1] = pts[pts.length - 1].y;
    for (let i = 1; i < pts.length - 1; i++) tmp[i] = pts[i - 1].y * 0.25 + pts[i].y * 0.5 + pts[i + 1].y * 0.25;
    for (let i = 1; i < pts.length - 1; i++) pts[i].y = tmp[i];
  }
}

// 1) Stream & 3 Waterfalls in dedicated SSE sector (+1.30 rad), starting at r=16m so 765m apex stays intact
function buildStreamPath(): StreamNode[] {
  const raw: { x: number; y: number; z: number; s: number; width: number }[] = [];
  const count = 11;
  const r0 = 16;
  const r1 = 250;
  for (let i = 0; i <= count; i++) {
    const s = i / count;
    const r = r0 + (r1 - r0) * s;
    const ang = 1.29 + Math.sin(s * Math.PI * 2.2) * 0.04;
    const x = ALPINE_PEAK.x + Math.cos(ang) * r;
    const z = ALPINE_PEAK.z + Math.sin(ang) * r;
    const baseY = i === count ? ALPINE_MARSH.waterY : sampleBaseAlpineHeight(x, z);
    raw.push({ x, y: baseY, z, s, width: 5.8 + s * 4.4 });
  }
  raw[0].y = Math.max(720, raw[0].y - 2);
  for (let i = 1; i < raw.length - 1; i++) raw[i].y = Math.min(raw[i - 1].y - 10, raw[i].y);
  raw[3].y = Math.min(raw[2].y - 84, raw[3].y - 16);
  raw[4].y = Math.min(raw[3].y - 14, raw[4].y);
  raw[5].y = Math.min(raw[4].y - 14, raw[5].y);
  raw[6].y = Math.min(raw[5].y - 86, raw[6].y - 16);
  raw[7].y = Math.min(raw[6].y - 14, raw[7].y);
  raw[8].y = Math.min(raw[7].y - 14, raw[8].y);
  raw[9].y = Math.max(ALPINE_MARSH.waterY + 12, Math.min(raw[8].y - 74, raw[9].y - 14));
  raw[10].y = Math.max(ALPINE_MARSH.waterY + 3.5, Math.min(raw[9].y - 8, raw[10].y));
  raw[11].y = ALPINE_MARSH.waterY;
  return raw.map((n, i) => ({
    x: n.x, z: n.z, y: n.y, s: n.s, width: n.width,
    cascade: i === 3 || i === 6 || i === 9 || i === 11 ? 1.0 : (i === 2 || i === 5 || i === 8 || i === 10 ? 0.35 : 0.12)
  }));
}

// 2) Smooth C-infinity Hairpin Switchback Highway (East -> North -> NW, -2.40..+0.80 rad) linked cleanly from (0, -640)
function buildHairpinCarRoad(): AlpinePathNode[] {
  const pts: { x: number; y: number; z: number; t: number }[] = [];
  const startX = ALPINE_PEAK.x + Math.cos(0.76) * 336;
  const startZ = ALPINE_PEAK.z + Math.sin(0.76) * 336;
  for (let c = 0; c < 4; c++) {
    const f = c / 4;
    const x = startX * f;
    const z = -640 + (startZ + 640) * f;
    pts.push({ x, y: sampleBaseAlpineHeight(x, z), z, t: 0 });
  }

  // 5 smooth sweeps ending East-Southeast (ang ~ +0.71 rad) facing directly toward the sun & open sky
  const samples = 84;
  const tanhNorm = Math.tanh(2.35);
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const ang = -0.8 + 1.56 * (Math.tanh(2.35 * Math.cos(u * 4.92 * Math.PI)) / tanhNorm);
    const r = 336 - 270 * u;
    const x = ALPINE_PEAK.x + Math.cos(ang) * r;
    const z = ALPINE_PEAK.z + Math.sin(ang) * r;
    pts.push({ x, y: sampleBaseAlpineHeight(x, z), z, t: u });
  }
  smoothElevations(pts, 10);
  for (let i = 1; i < pts.length; i++) {
    const segLen = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    pts[i].y = clamp(pts[i].y, pts[i - 1].y + 0.04, pts[i - 1].y + segLen * 0.21);
    pts[i].t = i / (pts.length - 1);
  }
  smoothElevations(pts, 3);
  return attachNormals(pts, 5.2);
}

// 3) International-grade Zigzag Mountain Staircase (~30 deg, switchback landings, 2.2m trail width)
function buildTerrainStairPath(): AlpinePathNode[] {
  const pts: { x: number; y: number; z: number; t: number }[] = [];
  const count = 132;
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const r = 248 + (8 - 248) * t;
    const upperClear = smoothstep(0.68, 0.85, t);
    const swingAmp = 0.13 + upperClear * 0.18;
    const ang = (0.99 - upperClear * 0.08) + Math.sin(t * Math.PI * 11.0) * swingAmp * (1 - t * 0.25);
    const x = ALPINE_PEAK.x + Math.cos(ang) * r;
    const z = ALPINE_PEAK.z + Math.sin(ang) * r;
    pts.push({ x, y: sampleBaseAlpineHeight(x, z) + 0.28, z, t });
  }
  smoothElevations(pts, 5);
  for (let i = 1; i < pts.length; i++) pts[i].y = Math.max(pts[i - 1].y + 0.15, pts[i].y);
  pts[count].y = Math.max(pts[count].y, 762);
  return attachNormals(pts, 1.25);
}

// 4) Wide Groomed S-curved Ski Bowl in SW snow sector (+2.25..+2.75 rad) with soft rollers & base plaza
function buildSkiPath(): AlpinePathNode[] {
  const pts: { x: number; y: number; z: number; t: number }[] = [];
  const count = 26;
  const x0 = -248; const z0 = -900;
  const x1 = -462; const z1 = -736;
  const dx = x1 - x0; const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  const px = -dz / len; const pz = dx / len;
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const sway = Math.sin(t * Math.PI * 2.2) * 22 * Math.sin(t * Math.PI);
    const x = x0 + dx * t + px * sway;
    const z = z0 + dz * t + pz * sway;
    const roller = Math.sin(t * Math.PI * 6.0) * 1.6 * Math.sin(t * Math.PI);
    pts.push({ x, y: sampleBaseAlpineHeight(x, z) + roller, z, t });
  }
  smoothElevations(pts, 6);
  for (let i = 1; i < pts.length; i++) {
    const minDrop = i > count - 3 ? 0.3 : 1.5;
    pts[i].y = Math.min(pts[i - 1].y - minDrop, pts[i].y);
  }
  return attachNormals(pts, 14.0);
}

export const ALPINE_STREAM_PATH: readonly StreamNode[] = buildStreamPath();
export const ALPINE_CAR_ROAD: readonly AlpinePathNode[] = buildHairpinCarRoad();
const roadEnd = ALPINE_CAR_ROAD[ALPINE_CAR_ROAD.length - 1];
export const ALPINE_PARKING_SPOT = { x: roadEnd.x, z: roadEnd.z, y: roadEnd.y, radius: 17 } as const;
export const ALPINE_STAIR_PATH: readonly AlpinePathNode[] = buildTerrainStairPath();
export const ALPINE_SKI_PISTE: readonly AlpinePathNode[] = buildSkiPath();

export interface PathHit { readonly dist: number; readonly y: number; readonly halfW: number; readonly t: number }

function queryPolyline2D(path: readonly AlpinePathNode[], x: number, z: number): PathHit {
  let bestDist = 9999; let bestY = 0; let bestHW = path[0].halfW; let bestT = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i]; const b = path[i + 1];
    const vx = b.x - a.x; const vz = b.z - a.z;
    const lenSq = vx * vx + vz * vz;
    const u = lenSq > 0.001 ? clamp(((x - a.x) * vx + (z - a.z) * vz) / lenSq, 0, 1) : 0;
    const d = Math.hypot(x - (a.x + vx * u), z - (a.z + vz * u));
    if (d < bestDist) {
      bestDist = d; bestY = a.y + (b.y - a.y) * u; bestHW = a.halfW + (b.halfW - a.halfW) * u; bestT = a.t + (b.t - a.t) * u;
    }
  }
  return { dist: bestDist, y: bestY, halfW: bestHW, t: bestT };
}

const EMPTY_HIT: PathHit = { dist: 9999, y: 0, halfW: 5, t: 0 };

export function sampleAlpineCarRoad(x: number, z: number): PathHit & { mask: number; isParking: boolean } {
  const dx = x - ALPINE_PEAK.x;
  const dz = z - ALPINE_PEAK.z;
  const rSq = dx * dx + dz * dz;
  if (rSq < 2500 && z < -650) return { ...EMPTY_HIT, mask: 0, isParking: false };
  const ang = Math.atan2(dz, dx);
  if (z < -660 && ang > 0.94 && ang < 2.9) return { ...EMPTY_HIT, mask: 0, isParking: false };
  const parkDist = Math.hypot(x - ALPINE_PARKING_SPOT.x, z - ALPINE_PARKING_SPOT.z);
  const hit = queryPolyline2D(ALPINE_CAR_ROAD, x, z);
  if (parkDist <= ALPINE_PARKING_SPOT.radius + 7) {
    const mask = 1 - smoothstep(ALPINE_PARKING_SPOT.radius - 1, ALPINE_PARKING_SPOT.radius + 1.5, parkDist);
    return { dist: Math.min(hit.dist, parkDist), y: ALPINE_PARKING_SPOT.y, halfW: ALPINE_PARKING_SPOT.radius, t: 1, mask, isParking: true };
  }
  return { ...hit, mask: 1 - smoothstep(hit.halfW - 0.5, hit.halfW + 1.4, hit.dist), isParking: false };
}

export function sampleAlpineSkiPiste(x: number, z: number): PathHit & { mask: number } {
  if (x < -495 || x > -220 || z < -930 || z > -705) return { ...EMPTY_HIT, mask: 0 };
  const hit = queryPolyline2D(ALPINE_SKI_PISTE, x, z);
  return { ...hit, mask: 1 - smoothstep(hit.halfW - 1.5, hit.halfW + 4.5, hit.dist) };
}

export function sampleAlpineStair(x: number, z: number): PathHit & { mask: number } {
  if (x < -255 || x > -55 || z < -935 || z > -670) return { ...EMPTY_HIT, mask: 0 };
  const hit = queryPolyline2D(ALPINE_STAIR_PATH, x, z);
  return { ...hit, mask: 1 - smoothstep(hit.halfW - 0.2, hit.halfW + 1.8, hit.dist) };
}

export function sampleAlpineStructureHeight(x: number, z: number, terrainH: number, curY?: number): number {
  if (Math.abs(x - ALPINE_PEAK.x) > 275 || Math.abs(z - ALPINE_PEAK.z) > 275) return terrainH;
  const st = sampleAlpineStair(x, z);
  if (st.dist <= st.halfW + 0.15) {
    if (curY === undefined || (curY >= st.y - 2.8 && curY <= st.y + 4.0)) return Math.max(terrainH, st.y);
  }
  return terrainH;
}