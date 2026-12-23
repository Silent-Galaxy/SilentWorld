import type { PaintedTreeCell, PaintedTreeSpecies } from './CreatorFoliageGrid.ts';
import { DRY_WATER_Y } from './CreatorWaterGrid.ts';

const BLK = 32;
const BLK_CELLS = BLK * BLK;
const SPECIES_LIST: readonly PaintedTreeSpecies[] = ['broadleaf', 'pine', 'cypress'];

class ByteWriter {
  public buf = new Uint8Array(1024);
  public len = 0;

  private ensure(extra: number): void {
    if (this.len + extra <= this.buf.length) return;
    const next = new Uint8Array(Math.max(this.buf.length * 2, this.len + extra));
    next.set(this.buf.subarray(0, this.len));
    this.buf = next;
  }

  public writeByte(b: number): void {
    this.ensure(1);
    this.buf[this.len++] = b & 0xff;
  }

  public writeVarint(u: number): void {
    let v = u >>> 0;
    this.ensure(5);
    while (v >= 0x80) {
      this.buf[this.len++] = (v & 0x7f) | 0x80;
      v >>>= 7;
    }
    this.buf[this.len++] = v;
  }

  public writeSigned(n: number): void {
    const zz = ((n << 1) ^ (n >> 31)) >>> 0;
    this.writeVarint(zz);
  }

  public toBytes(): Uint8Array {
    return this.buf.subarray(0, this.len);
  }
}

class ByteReader {
  public pos = 0;
  constructor(private readonly buf: Uint8Array) {}

  public readByte(): number {
    return this.pos < this.buf.length ? this.buf[this.pos++] : 0;
  }

  public readVarint(): number {
    let res = 0;
    let shift = 0;
    while (this.pos < this.buf.length) {
      const b = this.buf[this.pos++];
      res |= (b & 0x7f) << shift;
      if ((b & 0x80) === 0) break;
      shift += 7;
    }
    return res >>> 0;
  }

  public readSigned(): number {
    const u = this.readVarint();
    return (u >>> 1) ^ -(u & 1);
  }
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(bin);
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function writeZeroRleDelta(w: ByteWriter, vals: Int32Array, count: number): void {
  let prev = 0;
  let i = 0;
  while (i < count) {
    const delta = vals[i] - prev;
    if (delta === 0) {
      let run = 1;
      while (i + run < count && vals[i + run] - prev === 0) run++;
      w.writeVarint(0);
      w.writeVarint(run);
      i += run;
    } else {
      prev = vals[i];
      const zz = ((delta << 1) ^ (delta >> 31)) >>> 0;
      w.writeVarint(zz);
      i++;
    }
  }
}

function readZeroRleDelta(r: ByteReader, out: Int32Array, count: number): void {
  let cur = 0;
  let i = 0;
  while (i < count) {
    const zz = r.readVarint();
    if (zz === 0) {
      const run = r.readVarint();
      for (let k = 0; k < run && i < count; k++) out[i++] = cur;
    } else {
      cur += (zz >>> 1) ^ -(zz & 1);
      out[i++] = cur;
    }
  }
}

function writeByteRle(w: ByteWriter, arr: Uint8Array, count: number): void {
  let i = 0;
  while (i < count) {
    const v = arr[i];
    let run = 1;
    while (i + run < count && arr[i + run] === v) run++;
    w.writeVarint(run);
    w.writeByte(v);
    i += run;
  }
}

function readByteRle(r: ByteReader, out: Uint8Array, count: number): void {
  let i = 0;
  while (i < count) {
    const run = r.readVarint();
    const v = r.readByte();
    for (let k = 0; k < run && i < count; k++) out[i++] = v;
  }
}

export function encodeTerrainPacked(
  hBlocks: ReadonlyMap<string, Float32Array>,
  bBlocks: ReadonlyMap<string, Uint8Array>
): string {
  const keys = Array.from(new Set([...hBlocks.keys(), ...bBlocks.keys()]));
  if (keys.length === 0) return '';
  const w = new ByteWriter();
  w.writeVarint(keys.length);
  const hScratch = new Int32Array(BLK_CELLS);
  const bEmpty = new Uint8Array(BLK_CELLS);

  for (const key of keys) {
    const [bx, bz] = key.split(',').map(Number);
    w.writeSigned(bx);
    w.writeSigned(bz);
    const hArr = hBlocks.get(key);
    if (hArr) {
      for (let i = 0; i < BLK_CELLS; i++) hScratch[i] = Math.round(hArr[i] * 100);
    } else {
      hScratch.fill(0);
    }
    writeZeroRleDelta(w, hScratch, BLK_CELLS);
    writeByteRle(w, bBlocks.get(key) ?? bEmpty, BLK_CELLS);
  }
  return `SW3T:${bytesToB64(w.toBytes())}`;
}

export function decodeTerrainPacked(
  packed: string,
  setCell: (gx: number, gz: number, dh: number, bc: number) => void
): void {
  if (!packed.startsWith('SW3T:')) return;
  const r = new ByteReader(b64ToBytes(packed.slice(5)));
  const count = r.readVarint();
  const hScratch = new Int32Array(BLK_CELLS);
  const bScratch = new Uint8Array(BLK_CELLS);

  for (let b = 0; b < count; b++) {
    const bx = r.readSigned();
    const bz = r.readSigned();
    readZeroRleDelta(r, hScratch, BLK_CELLS);
    readByteRle(r, bScratch, BLK_CELLS);
    for (let lz = 0; lz < BLK; lz++) {
      for (let lx = 0; lx < BLK; lx++) {
        const i = lz * BLK + lx;
        if (hScratch[i] !== 0 || bScratch[i] > 0) {
          setCell(bx * BLK + lx, bz * BLK + lz, hScratch[i] / 100, bScratch[i]);
        }
      }
    }
  }
}

export function encodeWaterPacked(
  lBlocks: ReadonlyMap<string, Float32Array>,
  fxBlocks: ReadonlyMap<string, Float32Array>,
  fzBlocks: ReadonlyMap<string, Float32Array>
): string {
  if (lBlocks.size === 0) return '';
  const w = new ByteWriter();
  w.writeVarint(lBlocks.size);
  const mask = new Uint8Array(BLK_CELLS);
  const wetY = new Int32Array(BLK_CELLS);
  const wetFx = new Int32Array(BLK_CELLS);
  const wetFz = new Int32Array(BLK_CELLS);

  for (const [key, lArr] of lBlocks) {
    const [bx, bz] = key.split(',').map(Number);
    w.writeSigned(bx);
    w.writeSigned(bz);
    const xArr = fxBlocks.get(key);
    const zArr = fzBlocks.get(key);
    let wetCount = 0;
    for (let i = 0; i < BLK_CELLS; i++) {
      const ly = lArr[i];
      if (ly > DRY_WATER_Y + 1) {
        mask[i] = 1;
        wetY[wetCount] = Math.round(ly * 100);
        wetFx[wetCount] = Math.round((xArr?.[i] ?? 0) * 100);
        wetFz[wetCount] = Math.round((zArr?.[i] ?? 0) * 100);
        wetCount++;
      } else {
        mask[i] = 0;
      }
    }
    writeByteRle(w, mask, BLK_CELLS);
    if (wetCount > 0) {
      writeZeroRleDelta(w, wetY, wetCount);
      writeZeroRleDelta(w, wetFx, wetCount);
      writeZeroRleDelta(w, wetFz, wetCount);
    }
  }
  return `SW3W:${bytesToB64(w.toBytes())}`;
}

export function decodeWaterPacked(
  packed: string,
  setCell: (gx: number, gz: number, ly: number, fx: number, fz: number) => void
): void {
  if (!packed.startsWith('SW3W:')) return;
  const r = new ByteReader(b64ToBytes(packed.slice(5)));
  const count = r.readVarint();
  const mask = new Uint8Array(BLK_CELLS);
  const wetY = new Int32Array(BLK_CELLS);
  const wetFx = new Int32Array(BLK_CELLS);
  const wetFz = new Int32Array(BLK_CELLS);

  for (let b = 0; b < count; b++) {
    const bx = r.readSigned();
    const bz = r.readSigned();
    readByteRle(r, mask, BLK_CELLS);
    let wetCount = 0;
    for (let i = 0; i < BLK_CELLS; i++) if (mask[i] === 1) wetCount++;
    if (wetCount === 0) continue;
    readZeroRleDelta(r, wetY, wetCount);
    readZeroRleDelta(r, wetFx, wetCount);
    readZeroRleDelta(r, wetFz, wetCount);
    let wi = 0;
    for (let lz = 0; lz < BLK; lz++) {
      for (let lx = 0; lx < BLK; lx++) {
        if (mask[lz * BLK + lx] === 1) {
          setCell(bx * BLK + lx, bz * BLK + lz, wetY[wi] / 100, wetFx[wi] / 100, wetFz[wi] / 100);
          wi++;
        }
      }
    }
  }
}

export function encodeFoliagePacked(items: readonly PaintedTreeCell[]): string {
  if (items.length === 0) return '';
  const sorted = [...items].sort((a, b) => a.gz - b.gz || a.gx - b.gx);
  const w = new ByteWriter();
  w.writeVarint(sorted.length);
  let px = 0, pz = 0;
  for (const c of sorted) {
    w.writeSigned(c.gx - px);
    w.writeSigned(c.gz - pz);
    px = c.gx; pz = c.gz;
    w.writeSigned(Math.round(c.x * 10 - c.gx * 60));
    w.writeSigned(Math.round(c.y * 10));
    w.writeSigned(Math.round(c.z * 10 - c.gz * 60));
    w.writeByte(Math.max(0, SPECIES_LIST.indexOf(c.species)));
    w.writeVarint(Math.round(c.scale * 100));
    w.writeVarint(Math.round(c.rotY * 100));
  }
  return `SW3F:${bytesToB64(w.toBytes())}`;
}

export function decodeFoliagePacked(packed: string, hashFn: (x: number, z: number, s: number) => number): PaintedTreeCell[] {
  if (!packed.startsWith('SW3F:')) return [];
  const r = new ByteReader(b64ToBytes(packed.slice(5)));
  const count = r.readVarint();
  const out: PaintedTreeCell[] = [];
  let px = 0, pz = 0;
  for (let i = 0; i < count; i++) {
    px += r.readSigned();
    pz += r.readSigned();
    const ox = r.readSigned();
    const y = r.readSigned() / 10;
    const oz = r.readSigned();
    const sp = SPECIES_LIST[r.readByte()] ?? 'broadleaf';
    const scale = r.readVarint() / 100;
    const rotY = r.readVarint() / 100;
    out.push({
      gx: px, gz: pz, x: (px * 60 + ox) / 10, y, z: (pz * 60 + oz) / 10,
      species: sp, scale, rotY, tint: hashFn(px * 41, pz * 17, 509)
    });
  }
  return out;
}
