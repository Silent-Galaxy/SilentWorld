import type { PaintedTreeSpecies } from '../../model/creator/CreatorFoliageGrid.ts';
import type { WaterStyleConfig } from '../../model/creator/CreatorWaterGrid.ts';
import type { CreatorSurfaceKind, PlanetSurfacePreset } from '../../model/creator/WorldOverrideOps.ts';
import type { CreatorToolSpec } from './CreatorPanelDom.ts';

export type CreatorToolId = CreatorToolSpec['id'];

export interface CreatorBrushSettings {
  tool: CreatorToolId;
  radius: number;
  strength: number;
  softness: number;
  holdMode: boolean;
  lockTargetY: boolean;
  targetY: number;
  surface: CreatorSurfaceKind;
  treeSpecies: PaintedTreeSpecies;
  treeDensity: number;
  eraseTrees: boolean;
  orbitDist: number;
  globeRadius: number;
}

export interface CreatorPanelCallbacks {
  onToolChange(settings: CreatorBrushSettings): void;
  onSaveNow(): void;
  onImportJson(raw: string): void;
  onClearTerrain(): void;
  onClearFlat(): void;
  onClearWater(): void;
  onClearTrees(): void;
  onDeletePlanet(planetId: string): void;
  onSetDefaultPlanet(planetId: string): void;
  onBringEarthTerrain(): void;
  onCloneActivePlanet(): void;
  onGravityChange(gravityY: number): void;
  onSurfacePresetChange(preset: PlanetSurfacePreset): void;
  onSelectPlanet(planetId: string): void;
  onFocusPlanet(planetId: string): void;
  onAddPlanet(name: string, skyHex: string, distM: number, globeRad: number, preset: PlanetSurfacePreset): void;
  onPreviewConfigChange(distM: number, globeRad: number, skyHex: string, show: boolean): void;
  onWaterStyleChange(patch: Partial<WaterStyleConfig>): void;
  onPickGroundY(): number | null;
  onApplyAiOps(raw: string, force?: boolean): void;
  onToggleSpace(): void;
  onExportJson(): void;
  onCopyAiSummary(): void;
  onCopyState(): void;
  onShowToast(msg: string): void;
  onClose(): void;
}

export interface CreatorPanelRefs {
  holdBtn: HTMLButtonElement;
  lockYIn: HTMLInputElement;
  targetYIn: HTMLInputElement;
  biomeRow: HTMLElement;
  waterPresetRow: HTMLElement;
  treeSpeciesRow: HTMLElement;
  radSlider: HTMLInputElement;
  radVal: HTMLElement;
  strSlider: HTMLInputElement;
  strVal: HTMLElement;
  softSlider: HTMLInputElement;
  softVal: HTMLElement;
  copyInfoEl: HTMLElement;
  cursorBadgeEl: HTMLElement;
  sizeBadgeEl: HTMLElement;
  gravSlider: HTMLInputElement;
  gravVal: HTMLElement;
  distSlider: HTMLInputElement;
  distVal: HTMLElement;
  gRadSlider: HTMLInputElement;
  gRadVal: HTMLElement;
  planetListEl: HTMLElement;
  presetSel: HTMLSelectElement;
  newPresetSel: HTMLSelectElement;
  planetNameIn: HTMLInputElement;
  planetColorIn: HTMLInputElement;
  fileIn: HTMLInputElement;
  aiJsonIn: HTMLTextAreaElement;
  aiStatusBox: HTMLElement;
  aiStatusText: HTMLElement;
  aiDupRow: HTMLElement;
  aiOutWrap: HTMLElement;
  aiOutTitle: HTMLElement;
  aiOutBox: HTMLTextAreaElement;
  wHSlider: HTMLInputElement;
  wHVal: HTMLElement;
  wSSlider: HTMLInputElement;
  wSVal: HTMLElement;
  wShallowIn: HTMLInputElement;
  wDeepIn: HTMLInputElement;
  densSlider: HTMLInputElement;
  densVal: HTMLElement;
  eraseTreesIn: HTMLInputElement;
}

export function queryCreatorRefs(el: HTMLElement): CreatorPanelRefs {
  const q = <T extends HTMLElement>(s: string): T => el.querySelector(`[data-el="${s}"]`) as T;
  return {
    holdBtn: el.querySelector('[data-act="holdToggle"]') as HTMLButtonElement,
    lockYIn: q('lockY'), targetYIn: q('targetYIn'), biomeRow: q('biomeRow'),
    waterPresetRow: q('waterPresetRow'), treeSpeciesRow: q('treeSpeciesRow'),
    radSlider: q('radSlider'), radVal: q('radVal'),
    strSlider: q('strSlider'), strVal: q('strVal'),
    softSlider: q('softSlider'), softVal: q('softVal'),
    copyInfoEl: q('copyInfo'), cursorBadgeEl: q('cursorBadge'), sizeBadgeEl: q('sizeBadge'),
    gravSlider: q('gravSlider'), gravVal: q('gravVal'),
    distSlider: q('distSlider'), distVal: q('distVal'),
    gRadSlider: q('gRadSlider'), gRadVal: q('gRadVal'),
    planetListEl: q('planetList'), presetSel: q('presetSel'), newPresetSel: q('newPresetSel'),
    planetNameIn: q('planetName'), planetColorIn: q('planetColor'),
    fileIn: q('fileIn'), aiJsonIn: q('aiJsonIn'),
    aiStatusBox: q('aiStatusBox'), aiStatusText: q('aiStatusText'), aiDupRow: q('aiDupRow'),
    aiOutWrap: q('aiOutWrap'), aiOutTitle: q('aiOutTitle'), aiOutBox: q('aiOutBox'),
    wHSlider: q('wHSlider'), wHVal: q('wHVal'), wSSlider: q('wSSlider'), wSVal: q('wSVal'),
    wShallowIn: q('wShallowIn'), wDeepIn: q('wDeepIn'),
    densSlider: q('densSlider'), densVal: q('densVal'), eraseTreesIn: q('eraseTrees')
  };
}
