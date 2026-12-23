import type { PaintedTreeSpecies } from '../../model/creator/CreatorFoliageGrid.ts';
import type { CreatorSurfaceKind, PlanetDef, PlanetSurfacePreset, WaterPresetId } from '../../model/creator/WorldOverrideOps.ts';

export interface CreatorToolSpec {
  readonly id:
    | 'walk' | 'raise' | 'dig' | 'flatten' | 'smooth' | 'biome'
    | 'water_pour' | 'water_drain' | 'foliage' | 'copy_area' | 'paste_area' | 'set_spawn';
  readonly icon: string;
  readonly fa: string;
  readonly en: string;
  readonly colorHex: number;
  readonly dividerBefore?: boolean;
}

export const CREATOR_TOOLS: readonly CreatorToolSpec[] = [
  { id: 'walk', icon: '🎥', fa: 'دوربین', en: 'Camera', colorHex: 0x94a3b8 },
  { id: 'raise', icon: '⛰️', fa: 'کوه', en: 'Raise', colorHex: 0x22c55e, dividerBefore: true },
  { id: 'dig', icon: '🕳️', fa: 'حفر', en: 'Dig', colorHex: 0x06b6d4 },
  { id: 'flatten', icon: '📏', fa: 'هم‌تراز', en: 'Flatten', colorHex: 0xf59e0b },
  { id: 'smooth', icon: '〰️', fa: 'نرم', en: 'Smooth', colorHex: 0xa855f7 },
  { id: 'biome', icon: '🎨', fa: 'جنس زمین', en: 'Biome', colorHex: 0xeab308 },
  { id: 'water_pour', icon: '💧', fa: 'ریختن آب', en: 'Pour H₂O', colorHex: 0x38bdf8, dividerBefore: true },
  { id: 'water_drain', icon: '🧽', fa: 'تخلیه آب', en: 'Drain', colorHex: 0xfb7185 },
  { id: 'foliage', icon: '🌲', fa: 'جنگل', en: 'Forest', colorHex: 0x10b981 },
  { id: 'copy_area', icon: '✂️', fa: 'کپی', en: 'Copy', colorHex: 0xf43f5e, dividerBefore: true },
  { id: 'paste_area', icon: '📋', fa: 'پیست', en: 'Paste', colorHex: 0xec4899 },
  { id: 'set_spawn', icon: '📍', fa: 'اسپان', en: 'Spawn', colorHex: 0x34d399 }
];

export const SURFACE_OPTS: readonly { id: CreatorSurfaceKind; fa: string; en: string }[] = [
  { id: 'grass', fa: 'چمن', en: 'Grass' }, { id: 'sand', fa: 'شن', en: 'Sand' },
  { id: 'mud', fa: 'خاک', en: 'Mud' }, { id: 'cobble', fa: 'سنگ‌فرش', en: 'Cobble' },
  { id: 'concrete', fa: 'صخره', en: 'Rock' }, { id: 'asphalt', fa: 'آسفالت', en: 'Asphalt' }
];

export const PLANET_PRESETS: readonly { id: PlanetSurfacePreset; fa: string; en: string }[] = [
  { id: 'rolling', fa: 'تپه و دشت', en: 'Rolling' }, { id: 'flat', fa: 'کاملاً صاف', en: 'Flat Grid' },
  { id: 'canyon', fa: 'دره و حفره', en: 'Canyons' }, { id: 'archipelago', fa: 'جزیره و دریا', en: 'Islands' },
  { id: 'alpine', fa: 'کوه‌های بلند', en: 'Alpine' }, { id: 'earth_terrain', fa: '🌍 زمین مپ اصلی (Earth)', en: '🌍 Earth Terrain' }
];

export const WATER_PRESET_OPTS: readonly { id: WaterPresetId; fa: string; en: string; shallow: string; deep: string }[] = [
  { id: 'lake', fa: 'دریاچه', en: 'Lake', shallow: '#19c8d8', deep: '#053a7a' },
  { id: 'sea', fa: 'دریا', en: 'Ocean', shallow: '#1099bd', deep: '#042b66' },
  { id: 'marsh', fa: 'مرداب', en: 'Marsh', shallow: '#3c7d4a', deep: '#102e24' },
  { id: 'stream_waterfall', fa: 'چشمه', en: 'Spring', shallow: '#32bde0', deep: '#0b6b96' }
];

export const TREE_SPECIES_OPTS: readonly { id: PaintedTreeSpecies; fa: string; en: string }[] = [
  { id: 'broadleaf', fa: 'پهن‌برگ', en: 'Oak' }, { id: 'pine', fa: 'کاج', en: 'Pine' }, { id: 'cypress', fa: 'سرو', en: 'Cypress' }
];

export function buildPlanetCardsHtml(planets: readonly PlanetDef[], activeId: string, defaultId: string, isFa: boolean): string {
  return planets.map((p) => {
    const active = p.id === activeId;
    const isDef = p.id === defaultId;
    const dist = p.space ? Math.round(Math.hypot(p.space.x, p.space.z)) : 0;
    const preset = PLANET_PRESETS.find((x) => x.id === (p.surfacePreset ?? 'rolling'));
    const pLbl = p.blankBase ? (isFa ? preset?.fa : preset?.en) : 'Earth';
    return `<div class="cr-planet-card ${active ? 'active' : ''}">
      <div class="cr-pc-info">
        <span class="wp-swatch" style="background:${p.skyHex}"></span>
        <div class="wp-meta">
          <strong>${p.name} ${active ? '★' : ''}${isDef ? '⭐' : ''}</strong>
          <small>${pLbl} · ${dist}m · g=${p.gravityY.toFixed(1)}</small>
        </div>
      </div>
      <div class="cr-pc-acts">
        <button type="button" class="m3-chip-btn ${isDef ? 'primary' : ''}" data-pdef="${p.id}" title="${isFa ? 'تنظیم پیش‌فرض استودیو' : 'Set Studio Default'}">⭐</button>
        <button type="button" class="m3-chip-btn" data-pfocus="${p.id}" title="${isFa ? 'نمایش در فضا' : 'Focus'}">🎯</button>
        <button type="button" class="m3-chip-btn ${active ? 'primary' : ''}" data-penter="${p.id}">${active ? (isFa ? 'فعال' : 'Active') : (isFa ? 'ورود' : 'Land')}</button>
        ${p.id !== 'earth' && p.id !== 'planet_blank_1' ? `<button type="button" class="m3-chip-btn" data-pdel="${p.id}" title="${isFa ? 'حذف سیاره' : 'Delete'}">🗑️</button>` : ''}
      </div>
    </div>`;
  }).join('');
}