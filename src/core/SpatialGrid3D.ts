export interface ChunkCoord {
  readonly cx: number;
  readonly cz: number;
}

export interface ChunkBounds {
  readonly cx: number;
  readonly cz: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function worldToChunk(x: number, z: number, chunkSize: number): ChunkCoord {
  return {
    cx: Math.floor(x / chunkSize),
    cz: Math.floor(z / chunkSize)
  };
}

export function getChunkBounds(
  cx: number,
  cz: number,
  chunkSize: number
): ChunkBounds {
  const minX = cx * chunkSize;
  const minZ = cz * chunkSize;
  return {
    cx,
    cz,
    minX,
    maxX: minX + chunkSize,
    minZ,
    maxZ: minZ + chunkSize
  };
}

export function getChunksInRadius(
  centerCx: number,
  centerCz: number,
  radiusInChunks: number,
  maxChunkIndex: number
): ChunkCoord[] {
  const coords: ChunkCoord[] = [];
  for (let dz = -radiusInChunks; dz <= radiusInChunks; dz++) {
    for (let dx = -radiusInChunks; dx <= radiusInChunks; dx++) {
      const cx = centerCx + dx;
      const cz = centerCz + dz;
      if (Math.abs(cx) > maxChunkIndex || Math.abs(cz) > maxChunkIndex) {
        continue;
      }
      coords.push({ cx, cz });
    }
  }
  coords.sort((a, b) => {
    const da = (a.cx - centerCx) ** 2 + (a.cz - centerCz) ** 2;
    const db = (b.cx - centerCx) ** 2 + (b.cz - centerCz) ** 2;
    return da - db;
  });
  return coords;
}