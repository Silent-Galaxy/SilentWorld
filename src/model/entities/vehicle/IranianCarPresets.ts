import type { CarPresetId, CarSpec } from './VehicleTypes.ts';

export const IRANIAN_CAR_PRESETS: Record<CarPresetId, CarSpec> = {
  pride131: {
    presetId: 'pride131',
    nameFa: 'پراید ۱۳۱ سفید',
    nameEn: 'Saipa Pride 131',
    bodyColor: 0xf1f5f9,
    accentColor: 0x1e293b,
    width: 1.68,
    height: 1.4,
    length: 3.9,
    maxSpeedMs: 36,
    accelMs2: 12.5,
    style: 'compact'
  },
  peugeot405: {
    presetId: 'peugeot405',
    nameFa: 'پژو ۴۰۵ نقره‌ای',
    nameEn: 'Peugeot 405 GLX',
    bodyColor: 0xb6c0cc,
    accentColor: 0x0f172a,
    width: 1.78,
    height: 1.42,
    length: 4.4,
    maxSpeedMs: 44,
    accelMs2: 15.5,
    style: 'sedan'
  },
  paykan: {
    presetId: 'paykan',
    nameFa: 'پیکان کلاسیک آلبالویی',
    nameEn: 'Paykan Classic',
    bodyColor: 0x7f1d2d,
    accentColor: 0xe2e8f0,
    width: 1.72,
    height: 1.44,
    length: 4.15,
    maxSpeedMs: 33,
    accelMs2: 11.2,
    style: 'classic'
  },
  nissanAbi: {
    presetId: 'nissanAbi',
    nameFa: 'نیسان آبی زامیاد',
    nameEn: 'Nissan Zamyad Blue',
    bodyColor: 0x1d4ed8,
    accentColor: 0xef4444,
    width: 1.92,
    height: 1.85,
    length: 4.65,
    maxSpeedMs: 38,
    accelMs2: 14.0,
    style: 'pickup'
  }
};