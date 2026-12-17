import { EN_LOCALE } from './localeEn.ts';
import { FA_LOCALE } from './localeFa.ts';
import type { LocaleDict, LocaleId } from './localesTypes.ts';

export type { LocaleDict, LocaleId };

export const LOCALES: Record<LocaleId, LocaleDict> = {
  fa: FA_LOCALE,
  en: EN_LOCALE
};
