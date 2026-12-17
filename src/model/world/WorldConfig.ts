export type SurfaceType = 'grass' | 'asphalt' | 'cobble' | 'sand' | 'concrete' | 'mud';
export type TimeOfDay = 'day' | 'sunset' | 'night';

export const WORLD_CONFIG = {
  seed: 42077,
  worldHalfSize: 2048,
  chunkSize: 128,
  chunkSegments: 32,
  streamRadiusChunks: 2,
  maxChunkIndex: 15,
  spawnPoint: { x: 0, z: 22 }
} as const;