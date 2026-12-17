import { clamp } from '../../core/MathUtils.ts';
import type { EventBus } from '../../core/EventBus.ts';
import { chunkKey, getChunksInRadius, worldToChunk } from '../../core/SpatialGrid3D.ts';
import type { PhysicsWorld } from '../physics/PhysicsWorld.ts';
import { buildChunkData, type ChunkModelData } from './ChunkDataBuilder.ts';
import { WORLD_CONFIG } from './WorldConfig.ts';
import type { WorldEvents } from './WorldTypes.ts';

export class WorldChunkStreamer {
  public readonly loaded = new Map<string, ChunkModelData>();
  private lastChunkKey = '';
  private radiusChunks: number = WORLD_CONFIG.streamRadiusChunks;

  constructor(
    private readonly physics: PhysicsWorld,
    private readonly events: EventBus<WorldEvents>
  ) {}

  public setStreamRadius(radius: number, curX: number, curZ: number): void {
    const next = clamp(Math.round(radius), 1, 3);
    if (next === this.radiusChunks) return;
    this.radiusChunks = next;
    this.sync(curX, curZ, true);
  }

  public sync(x: number, z: number, force: boolean): void {
    const center = worldToChunk(x, z, WORLD_CONFIG.chunkSize);
    const currentKey = chunkKey(center.cx, center.cz);
    if (!force && currentKey === this.lastChunkKey) return;
    this.lastChunkKey = currentKey;

    const needed = getChunksInRadius(
      center.cx,
      center.cz,
      this.radiusChunks,
      WORLD_CONFIG.maxChunkIndex
    );
    const keepKeys = new Set<string>();
    for (const coord of needed) {
      const key = chunkKey(coord.cx, coord.cz);
      keepKeys.add(key);
      if (!this.loaded.has(key)) {
        const data = buildChunkData(coord.cx, coord.cz, key);
        this.loaded.set(key, data);
        this.physics.addTerrainChunk(data);
        this.events.emit('chunk:added', data);
      }
    }
    for (const existingKey of this.loaded.keys()) {
      if (!keepKeys.has(existingKey)) {
        this.loaded.delete(existingKey);
        this.physics.removeTerrainChunk(existingKey);
        this.events.emit('chunk:removed', existingKey);
      }
    }
  }
}

