import type { FoliageBackupEntry } from '../model/creator/CreatorFoliageGrid.ts';
import type { CellBackupEntry } from '../model/creator/CreatorTerrainGrid.ts';
import type { WaterBackupEntry } from '../model/creator/CreatorWaterGrid.ts';
import type { WorldModel } from '../model/world/WorldModel.ts';
import type { CreatorPanel } from '../view/ui/CreatorPanel.ts';

export class CreatorBrushSession {
  private backup = new Map<string, CellBackupEntry>();
  private waterBackup = new Map<string, WaterBackupEntry>();
  private foliageBackup = new Map<string, FoliageBackupEntry>();
  private flattenY = 0;
  private holdAccum = 0;
  private lastX = 0;
  private lastZ = 0;
  public active = false;

  constructor(
    private readonly world: WorldModel,
    private readonly panel: CreatorPanel,
    private readonly onSyncUi: () => void
  ) {}

  public begin(x: number, y: number, z: number): boolean {
    const s = this.panel.settings;
    if (s.tool === 'walk') return false;
    if (s.tool === 'set_spawn') {
      this.world.setCreatorSpawn(x, y, z);
      this.onSyncUi();
      return false;
    }
    if (s.tool === 'copy_area') {
      this.world.copyCreatorArea(x, z, s.radius);
      this.panel.setTool('paste_area');
      this.onSyncUi();
      return true;
    }
    if (s.tool === 'paste_area') {
      this.world.pasteCreatorArea(x, z, s.softness);
      this.onSyncUi();
      return true;
    }
    this.active = true;
    this.backup.clear();
    this.waterBackup.clear();
    this.foliageBackup.clear();
    this.flattenY = s.lockTargetY ? s.targetY : y;
    this.holdAccum = 0;
    this.lastX = x;
    this.lastZ = z;
    this.applyPulse(x, z, s.holdMode ? 0.35 : 1.0);
    return true;
  }

  public move(x: number, z: number): void {
    if (!this.active) return;
    const minDist = Math.max(1.8, this.panel.settings.radius * 0.25);
    if (Math.hypot(x - this.lastX, z - this.lastZ) >= minDist) {
      this.lastX = x;
      this.lastZ = z;
      this.applyPulse(x, z, this.panel.settings.holdMode ? 0.28 : 0.75);
    }
  }

  public tickHold(dt: number, hitX: number, hitZ: number, hitValid: boolean): boolean {
    if (!this.active || !this.panel.settings.holdMode) return false;
    const t = this.panel.settings.tool;
    if (t === 'foliage') return false;
    this.holdAccum += dt;
    if (this.holdAccum < (t === 'water_pour' || t === 'water_drain' ? 0.14 : 0.08)) return false;
    this.holdAccum = 0;
    const px = hitValid ? hitX : this.lastX;
    const pz = hitValid ? hitZ : this.lastZ;
    this.applyPulse(px, pz, 0.24);
    return true;
  }

  public end(): void {
    if (!this.active) return;
    this.active = false;
    const t = this.panel.settings.tool;
    if (t === 'water_pour' || t === 'water_drain') {
      this.world.finalizeWaterStroke(this.waterBackup);
      this.waterBackup.clear();
    } else if (t === 'foliage') {
      this.world.finalizeFoliageStroke(this.foliageBackup);
      this.foliageBackup.clear();
    } else {
      this.world.finalizeTerrainStroke(this.backup);
      this.backup.clear();
    }
    this.onSyncUi();
  }

  private applyPulse(x: number, z: number, scale: number): void {
    const s = this.panel.settings;
    if (s.tool === 'walk' || s.tool === 'set_spawn' || s.tool === 'copy_area' || s.tool === 'paste_area') return;
    if (s.tool === 'water_pour' || s.tool === 'water_drain') {
      this.world.pourWaterLive(x, z, s.radius, s.strength * scale, s.tool === 'water_drain', this.waterBackup);
      return;
    }
    if (s.tool === 'foliage') {
      this.world.paintFoliageLive(x, z, s.radius, s.treeSpecies, s.treeDensity, s.eraseTrees, this.foliageBackup);
      return;
    }
    const targetY = s.tool === 'flatten' ? this.flattenY : (s.lockTargetY ? s.targetY : null);
    this.world.applyTerrainBrushLive(
      s.tool, x, z, s.radius, s.strength * scale, s.softness, targetY, s.surface, this.backup
    );
  }
}
