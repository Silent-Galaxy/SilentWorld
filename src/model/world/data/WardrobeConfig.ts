export type PlayerSkinId =
  | 'explorer'
  | 'npc_casual'
  | 'npc_hoodie'
  | 'npc_man'
  | 'npc_woman_casual'
  | 'npc_woman_dress'
  | 'npc_worker';

export interface PlayerSkinDef {
  readonly id: PlayerSkinId;
  readonly nameFa: string;
  readonly nameEn: string;
  readonly descFa: string;
  readonly descEn: string;
  readonly accentHex: string;
  readonly heightM: number;
}

export interface WardrobeWallBox {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly height: number;
}

export const WARDROBE_SITE = {
  x: -44.25,
  y: 0.02,
  z: 22.01,
  interactRadius: 4.2
} as const;

/** Solid walls of the Boutique pavilion (East +X front stays open for the 3.6m doorway). */
export const WARDROBE_WALLS: readonly WardrobeWallBox[] = [
  { x: -48.25, z: 22.01, width: 0.45, depth: 7.6, height: 3.4 },
  { x: -44.25, z: 18.41, width: 8.4, depth: 0.45, height: 3.4 },
  { x: -44.25, z: 25.61, width: 8.4, depth: 0.45, height: 3.4 },
  { x: -40.25, z: 19.26, width: 0.45, depth: 1.9, height: 3.4 },
  { x: -40.25, z: 24.76, width: 0.45, depth: 1.9, height: 3.4 }
];

export const PLAYER_SKIN_CATALOG: readonly PlayerSkinDef[] = [
  { id: 'explorer', nameFa: 'ماجراجو', nameEn: 'Explorer', descFa: 'لباس گشت‌وگذار و کوله‌پشتی', descEn: 'Explorer cargo & backpack', accentHex: '#2563eb', heightM: 1.76 },
  { id: 'npc_casual', nameFa: 'کژوال عکاس', nameEn: 'Photographer', descFa: 'استایل روزمره کژوال', descEn: 'Everyday casual street style', accentHex: '#0ea5e9', heightM: 1.75 },
  { id: 'npc_hoodie', nameFa: 'هودی اسپرت', nameEn: 'Street Hoodie', descFa: 'هودی راحت و هدفون', descEn: 'Oversized hoodie & sneakers', accentHex: '#8b5cf6', heightM: 1.75 },
  { id: 'npc_man', nameFa: 'کت‌وشلوار جنتلمن', nameEn: 'Gentleman', descFa: 'کت و شلوار رسمی کلاسیک', descEn: 'Tailored formal suit', accentHex: '#475569', heightM: 1.77 },
  { id: 'npc_woman_casual', nameFa: 'استایل اداری زنانه', nameEn: 'Executive', descFa: 'کت و شلوار شیک زنانه', descEn: 'Smart blazer & trousers', accentHex: '#ec4899', heightM: 1.68 },
  { id: 'npc_woman_dress', nameFa: 'پیراهن مجلسی', nameEn: 'Garden Dress', descFa: 'لباس کژوال مجلسی', descEn: 'Stylish evening dress', accentHex: '#f43f5e', heightM: 1.68 },
  { id: 'npc_worker', nameFa: 'لباس کار و ایمنی', nameEn: 'Road Worker', descFa: 'یونیفرم کار با کلاه ایمنی', descEn: 'Hi-vis workwear & hard hat', accentHex: '#f59e0b', heightM: 1.78 }
];