import { ALL_FLAG_COLOR_OPTIONS } from '../constants/flags.ts';
import {
  DEBUG_SETTINGS_STORAGE_KEY,
  FAKE_STATS_BACKUP_STORAGE_KEY,
  FAKE_TEST_HISTORY_BACKUP_STORAGE_KEY,
} from '../constants/storage.ts';
import type {
  AllStats,
  Question,
  QuestionFlagColor,
  QuestionStats,
  Subject,
  TestConfig,
  TestResultRecord,
} from '../types.ts';
import { createTestSession, getTestItemDisplayedOptions, gradeTestSession } from './testUtils.ts';

export type DebugThemeMode = 'dark' | 'light';

export type PhotoEffectTargetId =
  | 'heroPointer'
  | 'heroHolder'
  | 'heroHand'
  | 'sieveHand'
  | 'sieveStrainer'
  | 'sievePeople'
  | 'ipadHand'
  | 'okHand'
  | 'footerCutout'
  | 'logoSifter';

export type PhotoEffectTargets = Record<PhotoEffectTargetId, boolean>;

export interface PhotoEffectSettings {
  theme: DebugThemeMode;
  outline: number;
  outlineSmoothness: number;
  outlineColor: string;
  heroOutlineColor: string;
  lightHeroOutlineColor: string;
  grayscale: number;
  celShade: number;
  comic: number;
  print: number;
  printSize: number;
  targets: PhotoEffectTargets;
}

export interface ThumbFollowSettings {
  topMaxAngle: number;
  bottomMaxAngle: number;
}

export interface DebugSettingsState {
  theme: DebugThemeMode;
  accentColor: string;
  ticketColor: string;
  lightTicketTitleColor: string;
  rimlight: boolean;
  fakeStats: boolean;
  releaseVersion: boolean;
  shellPadding: number;
  lineThick: number;
  lineMedium: number;
  lineLight: number;
  historyEdgeSoftness: number;
  photoOutline: number;
  photoOutlineSmoothness: number;
  photoOutlineColor: string;
  photoHeroOutlineColor: string;
  photoLightHeroOutlineColor: string;
  photoGrayscale: number;
  photoCelShade: number;
  photoComic: number;
  photoPrint: number;
  photoPrintSize: number;
  photoTargets: PhotoEffectTargets;
  thumbTopMaxAngle: number;
  thumbBottomMaxAngle: number;
  shadowIntensity: number;
  shadowSpread: number;
  shadowSmoothness: number;
  cutoutShadowIntensity: number;
  cutoutShadowSpread: number;
  cutoutShadowSmoothness: number;
  isOpen: boolean;
}

export const MIN_SHELL_PADDING = 12;
export const MAX_SHELL_PADDING = 96;
export const DEFAULT_SHELL_PADDING = 60;
export const MIN_LINE_WIDTH = 0.5;
export const MAX_LINE_WIDTH = 5;
export const DEFAULT_LINE_THICK = 3;
export const DEFAULT_LINE_MEDIUM = 2;
export const DEFAULT_LINE_LIGHT = 1.5;
export const MIN_HISTORY_EDGE_SOFTNESS = 0;
export const MAX_HISTORY_EDGE_SOFTNESS = 80;
export const DEFAULT_HISTORY_EDGE_SOFTNESS = 28;
export const DEFAULT_ACCENT_COLOR = '#2362c7';
export const DEFAULT_TICKET_COLOR = '#2d2d2d';
export const DEFAULT_LIGHT_TICKET_COLOR = '#ffffff';
export const DEFAULT_LIGHT_TICKET_TITLE_COLOR = '#334155';

export interface AccentColorPreset {
  id: string;
  label: string;
  value: string;
}

export const ACCENT_COLOR_PRESETS: AccentColorPreset[] = [
  { id: 'cobalt', label: 'Sito Cobalt', value: '#2362c7' },
  { id: 'volt', label: 'Acid Volt', value: '#b8ee26' },
  { id: 'coral', label: 'Signal Coral', value: '#ff5e2b' },
  { id: 'pink', label: 'Hyper Pink', value: '#ff3d8a' },
  { id: 'violet', label: 'Electric Violet', value: '#8b6eff' },
  { id: 'silver', label: 'Stark Silver', value: '#e4e4e7' },
  { id: 'cyan', label: 'Legacy Cyan', value: '#23bfca' },
];

export const TICKET_COLOR_PRESETS: AccentColorPreset[] = [
  { id: 'slate', label: 'Ticket Slate', value: '#2d2d2d' },
  { id: 'charcoal', label: 'Deep Charcoal', value: '#1f2229' },
  { id: 'navy', label: 'Midnight Navy', value: '#1c2638' },
  { id: 'obsidian', label: 'Soft Obsidian', value: '#26242b' },
  { id: 'stone', label: 'Warm Stone', value: '#2c2927' },
  { id: 'pine', label: 'Deep Pine', value: '#1d2825' },
];

export const LIGHT_TICKET_COLOR_PRESETS: AccentColorPreset[] = [
  { id: 'paper', label: 'Pure Paper', value: '#ffffff' },
  { id: 'mist', label: 'Cool Mist', value: '#f4f6fa' },
  { id: 'ice', label: 'Ice Blue', value: '#eef3fb' },
  { id: 'lavender', label: 'Pale Lavender', value: '#f4f1fb' },
  { id: 'cream', label: 'Warm Cream', value: '#faf6ee' },
  { id: 'mint', label: 'Soft Mint', value: '#eef7f2' },
];

const DARK_TO_LIGHT_TICKET_MAP: Record<string, string> = {
  '#2d2d2d': '#ffffff',
  '#1f2229': '#f4f6fa',
  '#1c2638': '#eef3fb',
  '#26242b': '#f4f1fb',
  '#2c2927': '#faf6ee',
  '#1d2825': '#eef7f2',
};

const LIGHT_TO_DARK_TICKET_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(DARK_TO_LIGHT_TICKET_MAP).map(([dark, light]) => [light, dark]),
);

function normalizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  const full = /^#([0-9a-f]{6})$/i.exec(trimmed);
  if (full) return `#${full[1].toLowerCase()}`;
  const short = /^#([0-9a-f]{3})$/i.exec(trimmed);
  if (short) {
    const [r, g, b] = short[1].toLowerCase();
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

export const normalizeAccentColor = (value: unknown): string =>
  normalizeHexColor(value, DEFAULT_ACCENT_COLOR);

export const normalizeTicketColor = (value: unknown): string =>
  normalizeHexColor(value, DEFAULT_TICKET_COLOR);

export const DEFAULT_PHOTO_OUTLINE_COLOR = '#e8e4da';

export const PHOTO_OUTLINE_COLOR_PRESETS: AccentColorPreset[] = [
  { id: 'cream', label: 'Paper Cream', value: '#e8e4da' },
  { id: 'ivory', label: 'Warm Ivory', value: '#f4f3ef' },
  { id: 'stone', label: 'Soft Stone', value: '#dad6cc' },
  { id: 'white', label: 'Pure White', value: '#ffffff' },
];

export const normalizePhotoOutlineColor = (value: unknown): string =>
  normalizeHexColor(value, DEFAULT_PHOTO_OUTLINE_COLOR);

export const DEFAULT_HERO_PHOTO_OUTLINE_COLOR = DEFAULT_PHOTO_OUTLINE_COLOR;

export const normalizeHeroPhotoOutlineColor = (value: unknown): string =>
  normalizeHexColor(value, DEFAULT_HERO_PHOTO_OUTLINE_COLOR);

export const DEFAULT_LIGHT_HERO_PHOTO_OUTLINE_COLOR = '#f4f3ef';

export const normalizeLightHeroPhotoOutlineColor = (value: unknown): string =>
  normalizeHexColor(value, DEFAULT_LIGHT_HERO_PHOTO_OUTLINE_COLOR);

export const LIGHT_TICKET_TITLE_COLOR_PRESETS: AccentColorPreset[] = [
  { id: 'slate', label: 'Slate', value: '#334155' },
  { id: 'muted', label: 'Muted Slate', value: '#475569' },
  { id: 'deep', label: 'Deep Slate', value: '#1e293b' },
  { id: 'ink', label: 'Ink Black', value: '#0f172a' },
  { id: 'cobalt', label: 'Sito Cobalt', value: '#2362c7' },
];

export const normalizeLightTicketTitleColor = (value: unknown): string =>
  normalizeHexColor(value, DEFAULT_LIGHT_TICKET_TITLE_COLOR);

export function resolveThemeTicketColor(ticketColor: string, theme: DebugThemeMode): string {
  const normalized = normalizeTicketColor(ticketColor);
  if (theme === 'light') {
    const mapped = DARK_TO_LIGHT_TICKET_MAP[normalized];
    if (mapped) return mapped;
    const [r, g, b] = hexToRgb(normalized);
    if (relativeLuminance(r, g, b) < 0.45) {
      const [h, s] = rgbToHsl(r, g, b);
      return hslToHex(h, Math.min(s, 0.35), 0.96);
    }
    return normalized;
  }

  const mapped = LIGHT_TO_DARK_TICKET_MAP[normalized];
  if (mapped) return mapped;
  const [r, g, b] = hexToRgb(normalized);
  if (relativeLuminance(r, g, b) >= 0.45) {
    const [h, s] = rgbToHsl(r, g, b);
    return hslToHex(h, Math.min(s, 0.35), 0.17);
  }
  return normalized;
}

function hexToRgb(hex: string): [number, number, number] {
  const normalized = normalizeAccentColor(hex);
  return [
    Number.parseInt(normalized.slice(1, 3), 16),
    Number.parseInt(normalized.slice(3, 5), 16),
    Number.parseInt(normalized.slice(5, 7), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h * 60, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const light = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;
  let rn = 0;
  let gn = 0;
  let bn = 0;
  if (hue < 60) {
    rn = c;
    gn = x;
  } else if (hue < 120) {
    rn = x;
    gn = c;
  } else if (hue < 180) {
    gn = c;
    bn = x;
  } else if (hue < 240) {
    gn = x;
    bn = c;
  } else if (hue < 300) {
    rn = x;
    bn = c;
  } else {
    rn = c;
    bn = x;
  }
  return rgbToHex((rn + m) * 255, (gn + m) * 255, (bn + m) * 255);
}

function relativeLuminance(r: number, g: number, b: number): number {
  const linearize = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

export function resolveThemeAccentTokens(
  accentColor: string,
  theme: DebugThemeMode,
): { highlight: string; hover: string; ink: string } {
  const base = normalizeAccentColor(accentColor);
  const [r, g, b] = hexToRgb(base);
  const lum = relativeLuminance(r, g, b);
  const [h, s, l] = rgbToHsl(r, g, b);

  let highlight = base;
  let hover = base;

  if (theme === 'dark') {
    if (lum < 0.14) {
      const liftedL = Math.max(l, 0.54);
      highlight = hslToHex(h, s, liftedL);
      hover = hslToHex(h, s, Math.min(0.82, liftedL + 0.08));
    } else {
      const hoverL = l > 0.74 ? Math.max(0.2, l - 0.1) : Math.min(0.92, l + 0.08);
      hover = hslToHex(h, s, hoverL);
    }
  } else {
    // Light theme: keep vibrant hue while ensuring strong contrast on #ffffff / #dce2eb
    const isHighLumaHue = h >= 42 && h <= 172;
    const maxLightL = s < 0.12 ? 0.3 : isHighLumaHue ? 0.28 : 0.39;
    const targetL = lum > 0.16 ? Math.min(l, maxLightL) : l;
    highlight = targetL !== l ? hslToHex(h, Math.min(1, s * 1.05), targetL) : base;
    hover = hslToHex(h, Math.min(1, s * 1.05), Math.max(0.14, targetL - 0.06));
  }

  const [hr, hg, hb] = hexToRgb(highlight);
  const resolvedLum = relativeLuminance(hr, hg, hb);
  const ink = resolvedLum > 0.26 ? '#090909' : '#ffffff';

  return { highlight, hover, ink };
}

export const clampShellPadding = (value: number): number =>
  Math.min(MAX_SHELL_PADDING, Math.max(MIN_SHELL_PADDING, Math.round(value)));

export const clampLineWidth = (value: number): number =>
  Math.round(Math.min(MAX_LINE_WIDTH, Math.max(MIN_LINE_WIDTH, value)) * 4) / 4;

export const MIN_PHOTO_OUTLINE = 0;
export const MAX_PHOTO_OUTLINE = 24;
export const DEFAULT_PHOTO_OUTLINE = 8;

export const clampPhotoOutline = (value: number): number =>
  Math.round(Math.min(MAX_PHOTO_OUTLINE, Math.max(MIN_PHOTO_OUTLINE, value)) * 10) / 10;

export const MIN_PHOTO_OUTLINE_SMOOTHNESS = 0;
export const MAX_PHOTO_OUTLINE_SMOOTHNESS = 1;
export const DEFAULT_PHOTO_OUTLINE_SMOOTHNESS = 0.76;

export const clampPhotoOutlineSmoothness = (value: number): number =>
  Math.round(
    Math.min(MAX_PHOTO_OUTLINE_SMOOTHNESS, Math.max(MIN_PHOTO_OUTLINE_SMOOTHNESS, value)) * 100,
  ) / 100;

export const MIN_PHOTO_GRAYSCALE = 0;
export const MAX_PHOTO_GRAYSCALE = 1;
export const DEFAULT_PHOTO_GRAYSCALE = 0;

export const clampPhotoGrayscale = (value: number): number =>
  Math.round(Math.min(MAX_PHOTO_GRAYSCALE, Math.max(MIN_PHOTO_GRAYSCALE, value)) * 100) / 100;

export const MIN_PHOTO_CEL_SHADE = 0;
export const MAX_PHOTO_CEL_SHADE = 1;
export const DEFAULT_PHOTO_CEL_SHADE = 0.12;

export const clampPhotoCelShade = (value: number): number =>
  Math.round(Math.min(MAX_PHOTO_CEL_SHADE, Math.max(MIN_PHOTO_CEL_SHADE, value)) * 100) / 100;

export const MIN_PHOTO_COMIC = 0;
export const MAX_PHOTO_COMIC = 1;
export const DEFAULT_PHOTO_COMIC = 0.1;

export const clampPhotoComic = (value: number): number =>
  Math.round(Math.min(MAX_PHOTO_COMIC, Math.max(MIN_PHOTO_COMIC, value)) * 100) / 100;

export const MIN_PHOTO_PRINT = 0;
export const MAX_PHOTO_PRINT = 1;
export const DEFAULT_PHOTO_PRINT = 0.1;

export const clampPhotoPrint = (value: number): number =>
  Math.round(Math.min(MAX_PHOTO_PRINT, Math.max(MIN_PHOTO_PRINT, value)) * 100) / 100;

export const MIN_PHOTO_PRINT_SIZE = 0.4;
export const MAX_PHOTO_PRINT_SIZE = 3.0;
export const DEFAULT_PHOTO_PRINT_SIZE = 0.8;

export const clampPhotoPrintSize = (value: number): number =>
  Math.round(Math.min(MAX_PHOTO_PRINT_SIZE, Math.max(MIN_PHOTO_PRINT_SIZE, value)) * 100) / 100;

export const MIN_THUMB_TOP_MAX_ANGLE = 0;
export const MAX_THUMB_TOP_MAX_ANGLE = 360;
export const DEFAULT_THUMB_TOP_MAX_ANGLE = 32;

export const clampThumbTopMaxAngle = (value: number): number =>
  Math.round(Math.min(MAX_THUMB_TOP_MAX_ANGLE, Math.max(MIN_THUMB_TOP_MAX_ANGLE, value)) * 2) / 2;

export const MIN_THUMB_BOTTOM_MAX_ANGLE = 0;
export const MAX_THUMB_BOTTOM_MAX_ANGLE = 360;
export const DEFAULT_THUMB_BOTTOM_MAX_ANGLE = 101;

export const clampThumbBottomMaxAngle = (value: number): number =>
  Math.round(
    Math.min(MAX_THUMB_BOTTOM_MAX_ANGLE, Math.max(MIN_THUMB_BOTTOM_MAX_ANGLE, value)) * 2,
  ) / 2;

export const MIN_SHADOW_INTENSITY = 0;
export const MAX_SHADOW_INTENSITY = 2;
export const DEFAULT_SHADOW_INTENSITY = 1;

export const MIN_SHADOW_SPREAD = 0;
export const MAX_SHADOW_SPREAD = 2;
export const DEFAULT_SHADOW_SPREAD = 1;

export const MIN_SHADOW_SMOOTHNESS = 0;
export const MAX_SHADOW_SMOOTHNESS = 2;
export const DEFAULT_SHADOW_SMOOTHNESS = 1;

const clampShadowFactor = (value: number, min: number, max: number): number =>
  Math.round(Math.min(max, Math.max(min, value)) * 100) / 100;

export const clampShadowIntensity = (value: number): number =>
  clampShadowFactor(value, MIN_SHADOW_INTENSITY, MAX_SHADOW_INTENSITY);

export const clampShadowSpread = (value: number): number =>
  clampShadowFactor(value, MIN_SHADOW_SPREAD, MAX_SHADOW_SPREAD);

export const clampShadowSmoothness = (value: number): number =>
  clampShadowFactor(value, MIN_SHADOW_SMOOTHNESS, MAX_SHADOW_SMOOTHNESS);

export const clampHistoryEdgeSoftness = (value: number): number =>
  Math.round(
    Math.min(MAX_HISTORY_EDGE_SOFTNESS, Math.max(MIN_HISTORY_EDGE_SOFTNESS, value)),
  );

export interface PhotoEffectTargetOption {
  id: PhotoEffectTargetId;
  label: string;
  group: string;
  isColorCutout: boolean;
}

export const PHOTO_EFFECT_TARGET_OPTIONS: PhotoEffectTargetOption[] = [
  { id: 'heroPointer', label: 'Girl pointing', group: 'Hero', isColorCutout: true },
  { id: 'heroHolder', label: 'Doctor holding ticket', group: 'Hero', isColorCutout: true },
  { id: 'heroHand', label: 'Hand on ticket', group: 'Hero', isColorCutout: true },
  { id: 'sieveHand', label: 'Holding hand', group: 'Sieve', isColorCutout: true },
  { id: 'sieveStrainer', label: 'Big sifter', group: 'Sieve', isColorCutout: true },
  { id: 'sievePeople', label: 'Little people & diploma', group: 'Sieve', isColorCutout: false },
  { id: 'ipadHand', label: 'Hand holding iPad', group: 'App', isColorCutout: true },
  { id: 'okHand', label: 'OK hand', group: 'Compare', isColorCutout: true },
  { id: 'footerCutout', label: 'Person with sieve', group: 'Footer', isColorCutout: false },
  { id: 'logoSifter', label: 'Logo O sifter', group: 'Logo', isColorCutout: false },
];

export const createDefaultPhotoTargets = (): PhotoEffectTargets => ({
  heroPointer: true,
  heroHolder: true,
  heroHand: true,
  sieveHand: true,
  sieveStrainer: false,
  sievePeople: false,
  ipadHand: true,
  okHand: true,
  footerCutout: false,
  logoSifter: false,
});

export function normalizePhotoTargets(
  value: Partial<Record<PhotoEffectTargetId, unknown>> | null | undefined,
): PhotoEffectTargets {
  const defaults = createDefaultPhotoTargets();
  if (!value || typeof value !== 'object') return defaults;
  return {
    heroPointer:
      typeof value.heroPointer === 'boolean' ? value.heroPointer : defaults.heroPointer,
    heroHolder: typeof value.heroHolder === 'boolean' ? value.heroHolder : defaults.heroHolder,
    heroHand: typeof value.heroHand === 'boolean' ? value.heroHand : defaults.heroHand,
    sieveHand: typeof value.sieveHand === 'boolean' ? value.sieveHand : defaults.sieveHand,
    sieveStrainer:
      typeof value.sieveStrainer === 'boolean' ? value.sieveStrainer : defaults.sieveStrainer,
    sievePeople:
      typeof value.sievePeople === 'boolean' ? value.sievePeople : defaults.sievePeople,
    ipadHand: typeof value.ipadHand === 'boolean' ? value.ipadHand : defaults.ipadHand,
    okHand: typeof value.okHand === 'boolean' ? value.okHand : defaults.okHand,
    footerCutout:
      typeof value.footerCutout === 'boolean' ? value.footerCutout : defaults.footerCutout,
    logoSifter: typeof value.logoSifter === 'boolean' ? value.logoSifter : defaults.logoSifter,
  };
}

export const DEBUG_SETTINGS_APPLIED_EVENT = 'sito-debug-settings-applied';
export interface DebugSettingsAppliedDetail {
  photoEffects: PhotoEffectSettings;
  thumbFollow: ThumbFollowSettings;
}

export interface FakeStatsBackup {
  stats: AllStats;
  testHistory: TestResultRecord[];
}

export const createDefaultDebugSettings = (): DebugSettingsState => ({
  theme: 'light',
  accentColor: DEFAULT_ACCENT_COLOR,
  ticketColor: DEFAULT_TICKET_COLOR,
  lightTicketTitleColor: DEFAULT_LIGHT_TICKET_TITLE_COLOR,
  rimlight: false,
  fakeStats: true,
  releaseVersion: true,
  shellPadding: DEFAULT_SHELL_PADDING,
  lineThick: DEFAULT_LINE_THICK,
  lineMedium: DEFAULT_LINE_MEDIUM,
  lineLight: DEFAULT_LINE_LIGHT,
  historyEdgeSoftness: DEFAULT_HISTORY_EDGE_SOFTNESS,
  photoOutline: DEFAULT_PHOTO_OUTLINE,
  photoOutlineSmoothness: DEFAULT_PHOTO_OUTLINE_SMOOTHNESS,
  photoOutlineColor: DEFAULT_PHOTO_OUTLINE_COLOR,
  photoHeroOutlineColor: DEFAULT_HERO_PHOTO_OUTLINE_COLOR,
  photoLightHeroOutlineColor: DEFAULT_LIGHT_HERO_PHOTO_OUTLINE_COLOR,
  photoGrayscale: DEFAULT_PHOTO_GRAYSCALE,
  photoCelShade: DEFAULT_PHOTO_CEL_SHADE,
  photoComic: DEFAULT_PHOTO_COMIC,
  photoPrint: DEFAULT_PHOTO_PRINT,
  photoPrintSize: DEFAULT_PHOTO_PRINT_SIZE,
  photoTargets: createDefaultPhotoTargets(),
  thumbTopMaxAngle: DEFAULT_THUMB_TOP_MAX_ANGLE,
  thumbBottomMaxAngle: DEFAULT_THUMB_BOTTOM_MAX_ANGLE,
  shadowIntensity: DEFAULT_SHADOW_INTENSITY,
  shadowSpread: DEFAULT_SHADOW_SPREAD,
  shadowSmoothness: DEFAULT_SHADOW_SMOOTHNESS,
  cutoutShadowIntensity: DEFAULT_SHADOW_INTENSITY,
  cutoutShadowSpread: DEFAULT_SHADOW_SPREAD,
  cutoutShadowSmoothness: DEFAULT_SHADOW_SMOOTHNESS,
  isOpen: false,
});

export function extractPhotoEffectSettings(
  state: Partial<
    Pick<
      DebugSettingsState,
      | 'theme'
      | 'photoOutline'
      | 'photoOutlineSmoothness'
      | 'photoOutlineColor'
      | 'photoHeroOutlineColor'
      | 'photoLightHeroOutlineColor'
      | 'photoGrayscale'
      | 'photoCelShade'
      | 'photoComic'
      | 'photoPrint'
      | 'photoPrintSize'
      | 'photoTargets'
    >
  >,
): PhotoEffectSettings {
  return {
    theme: state.theme === 'dark' ? 'dark' : 'light',
    outline: clampPhotoOutline(state.photoOutline ?? DEFAULT_PHOTO_OUTLINE),
    outlineSmoothness: clampPhotoOutlineSmoothness(
      state.photoOutlineSmoothness ?? DEFAULT_PHOTO_OUTLINE_SMOOTHNESS,
    ),
    outlineColor: normalizePhotoOutlineColor(state.photoOutlineColor),
    heroOutlineColor: normalizeHeroPhotoOutlineColor(state.photoHeroOutlineColor),
    lightHeroOutlineColor: normalizeLightHeroPhotoOutlineColor(state.photoLightHeroOutlineColor),
    grayscale: clampPhotoGrayscale(state.photoGrayscale ?? DEFAULT_PHOTO_GRAYSCALE),
    celShade: clampPhotoCelShade(state.photoCelShade ?? DEFAULT_PHOTO_CEL_SHADE),
    comic: clampPhotoComic(state.photoComic ?? DEFAULT_PHOTO_COMIC),
    print: clampPhotoPrint(state.photoPrint ?? DEFAULT_PHOTO_PRINT),
    printSize: clampPhotoPrintSize(state.photoPrintSize ?? DEFAULT_PHOTO_PRINT_SIZE),
    targets: normalizePhotoTargets(state.photoTargets),
  };
}

let lastAppliedPhotoEffects: PhotoEffectSettings | null = null;

export function getAppliedPhotoEffects(): PhotoEffectSettings {
  if (lastAppliedPhotoEffects) {
    return lastAppliedPhotoEffects;
  }
  const stored = loadStoredDebugSettings();
  return extractPhotoEffectSettings(stored);
}

export function extractThumbFollowSettings(
  state: Partial<Pick<DebugSettingsState, 'thumbTopMaxAngle' | 'thumbBottomMaxAngle'>>,
): ThumbFollowSettings {
  return {
    topMaxAngle: clampThumbTopMaxAngle(state.thumbTopMaxAngle ?? DEFAULT_THUMB_TOP_MAX_ANGLE),
    bottomMaxAngle: clampThumbBottomMaxAngle(
      state.thumbBottomMaxAngle ?? DEFAULT_THUMB_BOTTOM_MAX_ANGLE,
    ),
  };
}

let lastAppliedThumbFollow: ThumbFollowSettings | null = null;

export function getAppliedThumbFollowSettings(): ThumbFollowSettings {
  if (lastAppliedThumbFollow) {
    return lastAppliedThumbFollow;
  }
  const stored = loadStoredDebugSettings();
  return extractThumbFollowSettings(stored);
}

export function loadStoredDebugSettings(): DebugSettingsState {
  const defaults = createDefaultDebugSettings();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(DEBUG_SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<DebugSettingsState> | null;
    if (!parsed || typeof parsed !== 'object') return defaults;
    const resolvedTheme: DebugThemeMode = parsed.theme === 'dark' ? 'dark' : 'light';
    return {
      theme: resolvedTheme,
      accentColor: normalizeAccentColor(parsed.accentColor),
      ticketColor: normalizeTicketColor(parsed.ticketColor),
      lightTicketTitleColor: normalizeLightTicketTitleColor(parsed.lightTicketTitleColor),
      rimlight: typeof parsed.rimlight === 'boolean' ? parsed.rimlight : defaults.rimlight,
      fakeStats: typeof parsed.fakeStats === 'boolean' ? parsed.fakeStats : defaults.fakeStats,
      releaseVersion:
        typeof parsed.releaseVersion === 'boolean' ? parsed.releaseVersion : defaults.releaseVersion,
      shellPadding:
        typeof parsed.shellPadding === 'number' && Number.isFinite(parsed.shellPadding)
          ? clampShellPadding(parsed.shellPadding)
          : defaults.shellPadding,
      lineThick:
        typeof parsed.lineThick === 'number' && Number.isFinite(parsed.lineThick)
          ? clampLineWidth(parsed.lineThick)
          : defaults.lineThick,
      lineMedium:
        typeof parsed.lineMedium === 'number' && Number.isFinite(parsed.lineMedium)
          ? clampLineWidth(parsed.lineMedium)
          : defaults.lineMedium,
      lineLight:
        typeof parsed.lineLight === 'number' && Number.isFinite(parsed.lineLight)
          ? clampLineWidth(parsed.lineLight)
          : defaults.lineLight,
      historyEdgeSoftness:
        typeof parsed.historyEdgeSoftness === 'number' &&
        Number.isFinite(parsed.historyEdgeSoftness)
          ? clampHistoryEdgeSoftness(parsed.historyEdgeSoftness)
          : defaults.historyEdgeSoftness,
      photoOutline:
        typeof parsed.photoOutline === 'number' && Number.isFinite(parsed.photoOutline)
          ? clampPhotoOutline(parsed.photoOutline)
          : defaults.photoOutline,
      photoOutlineSmoothness:
        typeof parsed.photoOutlineSmoothness === 'number' &&
        Number.isFinite(parsed.photoOutlineSmoothness)
          ? clampPhotoOutlineSmoothness(parsed.photoOutlineSmoothness)
          : defaults.photoOutlineSmoothness,
      photoOutlineColor: normalizePhotoOutlineColor(parsed.photoOutlineColor),
      photoHeroOutlineColor: normalizeHeroPhotoOutlineColor(parsed.photoHeroOutlineColor),
      photoLightHeroOutlineColor: normalizeLightHeroPhotoOutlineColor(
        parsed.photoLightHeroOutlineColor,
      ),
      photoGrayscale:
        typeof parsed.photoGrayscale === 'number' && Number.isFinite(parsed.photoGrayscale)
          ? clampPhotoGrayscale(parsed.photoGrayscale)
          : defaults.photoGrayscale,
      photoCelShade:
        typeof parsed.photoCelShade === 'number' && Number.isFinite(parsed.photoCelShade)
          ? clampPhotoCelShade(parsed.photoCelShade)
          : defaults.photoCelShade,
      photoComic:
        typeof parsed.photoComic === 'number' && Number.isFinite(parsed.photoComic)
          ? clampPhotoComic(parsed.photoComic)
          : defaults.photoComic,
      photoPrint:
        typeof parsed.photoPrint === 'number' && Number.isFinite(parsed.photoPrint)
          ? clampPhotoPrint(parsed.photoPrint)
          : defaults.photoPrint,
      photoPrintSize:
        typeof parsed.photoPrintSize === 'number' && Number.isFinite(parsed.photoPrintSize)
          ? clampPhotoPrintSize(parsed.photoPrintSize)
          : defaults.photoPrintSize,
      photoTargets: normalizePhotoTargets(parsed.photoTargets),
      thumbTopMaxAngle:
        typeof parsed.thumbTopMaxAngle === 'number' && Number.isFinite(parsed.thumbTopMaxAngle)
          ? clampThumbTopMaxAngle(parsed.thumbTopMaxAngle)
          : defaults.thumbTopMaxAngle,
      thumbBottomMaxAngle:
        typeof parsed.thumbBottomMaxAngle === 'number' &&
        Number.isFinite(parsed.thumbBottomMaxAngle)
          ? clampThumbBottomMaxAngle(parsed.thumbBottomMaxAngle)
          : defaults.thumbBottomMaxAngle,
      shadowIntensity:
        typeof parsed.shadowIntensity === 'number' && Number.isFinite(parsed.shadowIntensity)
          ? clampShadowIntensity(parsed.shadowIntensity)
          : defaults.shadowIntensity,
      shadowSpread:
        typeof parsed.shadowSpread === 'number' && Number.isFinite(parsed.shadowSpread)
          ? clampShadowSpread(parsed.shadowSpread)
          : defaults.shadowSpread,
      shadowSmoothness:
        typeof parsed.shadowSmoothness === 'number' && Number.isFinite(parsed.shadowSmoothness)
          ? clampShadowSmoothness(parsed.shadowSmoothness)
          : defaults.shadowSmoothness,
      cutoutShadowIntensity:
        typeof parsed.cutoutShadowIntensity === 'number' &&
        Number.isFinite(parsed.cutoutShadowIntensity)
          ? clampShadowIntensity(parsed.cutoutShadowIntensity)
          : defaults.cutoutShadowIntensity,
      cutoutShadowSpread:
        typeof parsed.cutoutShadowSpread === 'number' && Number.isFinite(parsed.cutoutShadowSpread)
          ? clampShadowSpread(parsed.cutoutShadowSpread)
          : defaults.cutoutShadowSpread,
      cutoutShadowSmoothness:
        typeof parsed.cutoutShadowSmoothness === 'number' &&
        Number.isFinite(parsed.cutoutShadowSmoothness)
          ? clampShadowSmoothness(parsed.cutoutShadowSmoothness)
          : defaults.cutoutShadowSmoothness,
      isOpen: typeof parsed.isOpen === 'boolean' ? parsed.isOpen : defaults.isOpen,
    };
  } catch {
    return defaults;
  }
}

export function saveStoredDebugSettings(state: DebugSettingsState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEBUG_SETTINGS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function applyDebugSettings(
  state: Pick<DebugSettingsState, 'theme' | 'rimlight'> & {
    accentColor?: string;
    ticketColor?: string;
    lightTicketTitleColor?: string;
    shellPadding?: number;
    lineThick?: number;
    lineMedium?: number;
    lineLight?: number;
    historyEdgeSoftness?: number;
    photoOutline?: number;
    photoOutlineSmoothness?: number;
    photoOutlineColor?: string;
    photoHeroOutlineColor?: string;
    photoLightHeroOutlineColor?: string;
    photoGrayscale?: number;
    photoCelShade?: number;
    photoComic?: number;
    photoPrint?: number;
    photoPrintSize?: number;
    photoTargets?: PhotoEffectTargets;
    thumbTopMaxAngle?: number;
    thumbBottomMaxAngle?: number;
    shadowIntensity?: number;
    shadowSpread?: number;
    shadowSmoothness?: number;
    cutoutShadowIntensity?: number;
    cutoutShadowSpread?: number;
    cutoutShadowSmoothness?: number;
  },
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const fxValue = state.rimlight ? 'on' : 'off';
  const resolvedPadding = clampShellPadding(state.shellPadding ?? DEFAULT_SHELL_PADDING);
  const resolvedLineThick = clampLineWidth(state.lineThick ?? DEFAULT_LINE_THICK);
  const resolvedLineMedium = clampLineWidth(state.lineMedium ?? DEFAULT_LINE_MEDIUM);
  const resolvedLineLight = clampLineWidth(state.lineLight ?? DEFAULT_LINE_LIGHT);
  const resolvedHistoryEdgeSoftness = clampHistoryEdgeSoftness(
    state.historyEdgeSoftness ?? DEFAULT_HISTORY_EDGE_SOFTNESS,
  );
  const resolvedHistoryShadeOpacity =
    resolvedHistoryEdgeSoftness <= 0
      ? 0
      : Math.min(94, Math.round(68 + (resolvedHistoryEdgeSoftness / 28) * 22));
  const resolvedPhotoEffects = extractPhotoEffectSettings(state);
  lastAppliedPhotoEffects = resolvedPhotoEffects;
  const resolvedThumbFollow = extractThumbFollowSettings(state);
  lastAppliedThumbFollow = resolvedThumbFollow;

  const resolvedAccent = resolveThemeAccentTokens(
    state.accentColor ?? DEFAULT_ACCENT_COLOR,
    state.theme,
  );
  const resolvedTicketSurface = resolveThemeTicketColor(
    state.ticketColor ?? DEFAULT_TICKET_COLOR,
    state.theme,
  );
  root.dataset.theme = state.theme;
  root.style.colorScheme = state.theme;
  if (typeof root.style?.setProperty === 'function') {
    root.style.setProperty('--space-shell', `${resolvedPadding}px`);
    root.style.setProperty('--line-thick', `${resolvedLineThick}px`);
    root.style.setProperty('--line-medium', `${resolvedLineMedium}px`);
    root.style.setProperty('--line-light', `${resolvedLineLight}px`);
    root.style.setProperty(
      '--history-scroll-shade-height',
      `${resolvedHistoryEdgeSoftness}px`,
    );
    root.style.setProperty(
      '--history-scroll-shade-opacity',
      `${resolvedHistoryShadeOpacity}%`,
    );
    root.style.setProperty(
      '--logo-shadow-intensity',
      String(clampShadowIntensity(state.shadowIntensity ?? DEFAULT_SHADOW_INTENSITY)),
    );
    root.style.setProperty(
      '--logo-shadow-spread',
      String(clampShadowSpread(state.shadowSpread ?? DEFAULT_SHADOW_SPREAD)),
    );
    root.style.setProperty(
      '--logo-shadow-smoothness',
      String(clampShadowSmoothness(state.shadowSmoothness ?? DEFAULT_SHADOW_SMOOTHNESS)),
    );
    root.style.setProperty(
      '--cutout-shadow-intensity',
      String(clampShadowIntensity(state.cutoutShadowIntensity ?? DEFAULT_SHADOW_INTENSITY)),
    );
    root.style.setProperty(
      '--cutout-shadow-spread',
      String(clampShadowSpread(state.cutoutShadowSpread ?? DEFAULT_SHADOW_SPREAD)),
    );
    root.style.setProperty(
      '--cutout-shadow-smoothness',
      String(clampShadowSmoothness(state.cutoutShadowSmoothness ?? DEFAULT_SHADOW_SMOOTHNESS)),
    );
    root.style.setProperty('--highlight', resolvedAccent.highlight);
    root.style.setProperty('--highlight-hover', resolvedAccent.hover);
    root.style.setProperty('--highlight-ink', resolvedAccent.ink);
    root.style.setProperty('--ticket-surface', resolvedTicketSurface);
    root.style.setProperty(
      '--light-ticket-title-color',
      normalizeLightTicketTitleColor(state.lightTicketTitleColor),
    );
  }
  root.dataset.rimlight = fxValue;
  root.dataset.cardFx = fxValue;
  root.dataset.historyFx = fxValue;
  root.dataset.pillToggleFx = fxValue;
  root.dataset.barTrackFx = fxValue;
  root.dataset.statsFxKnows = fxValue;
  root.dataset.statsFxAlmost = fxValue;
  root.dataset.statsFxDoesntKnow = fxValue;
  root.dataset.statsFxCoverage = fxValue;
  root.dataset.copyEdgeFx = fxValue;
  if (
    typeof window !== 'undefined' &&
    typeof window.dispatchEvent === 'function' &&
    typeof CustomEvent === 'function'
  ) {
    window.dispatchEvent(
      new CustomEvent<DebugSettingsAppliedDetail>(DEBUG_SETTINGS_APPLIED_EVENT, {
        detail: {
          photoEffects: resolvedPhotoEffects,
          thumbFollow: resolvedThumbFollow,
        },
      }),
    );
  }
}

export function loadStoredFakeStatsBackup(): FakeStatsBackup | null {
  if (typeof window === 'undefined') return null;
  try {
    const rawStats = window.localStorage.getItem(FAKE_STATS_BACKUP_STORAGE_KEY);
    const rawHistory = window.localStorage.getItem(FAKE_TEST_HISTORY_BACKUP_STORAGE_KEY);
    if (!rawStats && !rawHistory) return null;
    const parsedStats = rawStats ? (JSON.parse(rawStats) as AllStats) : { Biology: {}, Chemistry: {} };
    const parsedHistory = rawHistory ? (JSON.parse(rawHistory) as TestResultRecord[]) : [];
    return {
      stats: {
        Biology: parsedStats?.Biology ?? {},
        Chemistry: parsedStats?.Chemistry ?? {},
      },
      testHistory: Array.isArray(parsedHistory) ? parsedHistory : [],
    };
  } catch {
    return null;
  }
}

export function saveStoredFakeStatsBackup(backup: FakeStatsBackup): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FAKE_STATS_BACKUP_STORAGE_KEY, JSON.stringify(backup.stats));
    window.localStorage.setItem(
      FAKE_TEST_HISTORY_BACKUP_STORAGE_KEY,
      JSON.stringify(backup.testHistory),
    );
  } catch {
    // Ignore storage errors
  }
}

export function clearStoredFakeStatsBackup(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(FAKE_STATS_BACKUP_STORAGE_KEY);
    window.localStorage.removeItem(FAKE_TEST_HISTORY_BACKUP_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FLAG_PALETTE_FOR_FAKE: QuestionFlagColor[] = ALL_FLAG_COLOR_OPTIONS.slice(0, 8).map(
  (option) => option.value,
);

export function buildFakeStats(
  datasets: Record<Subject, Question[]>,
  seed = 1337,
): AllStats {
  const rand = mulberry32(seed);
  const result: AllStats = {
    Biology: {},
    Chemistry: {},
  };

  for (const subject of ['Biology', 'Chemistry'] as const) {
    const list = datasets[subject];
    for (let i = 0; i < list.length; i += 1) {
      const question = list[i];
      const roll = rand();
      // Leave ~40% unanswered so coverage & unanswered filters stay meaningful
      if (roll > 0.6) {
        // Occasionally flag even an unanswered question
        if (rand() < 0.04) {
          const flag = FLAG_PALETTE_FOR_FAKE[Math.floor(rand() * FLAG_PALETTE_FOR_FAKE.length)];
          result[subject][question.id] = {
            correct: 0,
            incorrect: 0,
            attempts: 0,
            streak: 0,
            mastery: 0,
            lastAnswer: [],
            flag,
          };
        }
        continue;
      }

      const correctLabels = question.options
        .filter((option) => option.is_correct)
        .map((option) => option.label);
      const incorrectLabels = question.options
        .filter((option) => !option.is_correct)
        .map((option) => option.label);

      const bucket = rand();
      let entry: QuestionStats;

      if (bucket < 0.56) {
        // Knows
        const attempts = 2 + Math.floor(rand() * 4);
        const hadSlip = rand() < 0.25;
        const incorrect = hadSlip ? 1 : 0;
        const correct = attempts - incorrect;
        const mastery = Math.round((0.82 + rand() * 0.17) * 1000) / 1000;
        entry = {
          correct,
          incorrect,
          attempts,
          streak: Math.max(1, correct - incorrect),
          mastery,
          lastAnswer: correctLabels,
          lastResult: 'correct',
          revisedCount: hadSlip && rand() < 0.7 ? 1 + Math.floor(rand() * 2) : 0,
        };
      } else if (bucket < 0.8) {
        // Almost knows
        const attempts = 2 + Math.floor(rand() * 3);
        const incorrect = 1 + Math.floor(rand() * 2);
        const correct = Math.max(1, attempts - incorrect);
        const lastWasCorrect = rand() < 0.55;
        const mastery = Math.round((0.44 + rand() * 0.33) * 1000) / 1000;
        const fallbackWrong = incorrectLabels.length > 0 ? [incorrectLabels[0]] : [];
        entry = {
          correct,
          incorrect,
          attempts: correct + incorrect,
          streak: lastWasCorrect ? 1 : -1,
          mastery,
          lastAnswer: lastWasCorrect ? correctLabels : fallbackWrong,
          lastResult: lastWasCorrect ? 'correct' : 'incorrect',
          lapses: !lastWasCorrect && rand() < 0.45 ? 1 : 0,
          revisedCount: rand() < 0.4 ? 1 : 0,
        };
      } else {
        // Doesn't know (with some keeps-forgetting lapses)
        const incorrect = 1 + Math.floor(rand() * 3);
        const correct = rand() < 0.35 ? 1 : 0;
        const mastery = Math.round((0.12 + rand() * 0.25) * 1000) / 1000;
        const fallbackWrong = incorrectLabels.length > 0 ? [incorrectLabels[0]] : [];
        entry = {
          correct,
          incorrect,
          attempts: correct + incorrect,
          streak: -incorrect,
          mastery,
          lastAnswer: fallbackWrong,
          lastResult: 'incorrect',
          lapses: incorrect >= 2 || correct > 0 ? 1 + Math.floor(rand() * 2) : 0,
          revisedCount: rand() < 0.25 ? 1 : 0,
        };
      }

      if (rand() < 0.14) {
        entry.flag = FLAG_PALETTE_FOR_FAKE[Math.floor(rand() * FLAG_PALETTE_FOR_FAKE.length)];
      }

      result[subject][question.id] = entry;
    }
  }

  return result;
}

export function buildFakeTestHistory(
  datasets: Record<Subject, Question[]>,
  fakeStats: AllStats,
  seed = 4242,
): TestResultRecord[] {
  const rand = mulberry32(seed);
  const questionMaps: Record<Subject, Map<string, Question>> = {
    Biology: new Map(datasets.Biology.map((question) => [question.id, question] as const)),
    Chemistry: new Map(datasets.Chemistry.map((question) => [question.id, question] as const)),
  };

  const runs: Array<{
    id: string;
    daysAgo: number;
    bioCount: number;
    chemCount: number;
    durationMinutes: number;
    elapsedSeconds: number;
    targetAccuracy: number;
  }> = [
    {
      id: 'fake-test-4',
      daysAgo: 1,
      bioCount: Math.min(100, datasets.Biology.length),
      chemCount: Math.min(100, datasets.Chemistry.length),
      durationMinutes: 150,
      elapsedSeconds: 5940,
      targetAccuracy: 0.84,
    },
    {
      id: 'fake-test-3',
      daysAgo: 4,
      bioCount: Math.min(20, datasets.Biology.length),
      chemCount: Math.min(20, datasets.Chemistry.length),
      durationMinutes: 30,
      elapsedSeconds: 1410,
      targetAccuracy: 0.78,
    },
    {
      id: 'fake-test-2',
      daysAgo: 8,
      bioCount: Math.min(100, datasets.Biology.length),
      chemCount: Math.min(100, datasets.Chemistry.length),
      durationMinutes: 150,
      elapsedSeconds: 6820,
      targetAccuracy: 0.71,
    },
    {
      id: 'fake-test-1',
      daysAgo: 14,
      bioCount: Math.min(20, datasets.Biology.length),
      chemCount: Math.min(20, datasets.Chemistry.length),
      durationMinutes: 30,
      elapsedSeconds: 1680,
      targetAccuracy: 0.62,
    },
  ];

  const now = Date.now();
  const records: TestResultRecord[] = [];

  for (const run of runs) {
    const config: TestConfig = {
      Biology: {
        count: run.bioCount,
        rangeStart: 1,
        rangeEnd: Math.max(1, datasets.Biology.length),
      },
      Chemistry: {
        count: run.chemCount,
        rangeStart: 1,
        rangeEnd: Math.max(1, datasets.Chemistry.length),
      },
      timerEnabled: true,
      durationMinutes: run.durationMinutes,
      questionFilter: {
        known: true,
        unknown: true,
        unanswered: true,
        keepsForgetting: true,
        flagColors: [],
      },
    };

    const session = createTestSession(config, datasets, fakeStats);
    session.id = run.id;

    for (const item of session.items) {
      session.visitedKeys.push(item.key);
      const question = questionMaps[item.subject].get(item.questionId);
      if (!question) continue;
      const displayed = getTestItemDisplayedOptions(question, item.optionLabels);
      const correctLabels = displayed
        .filter((option) => option.is_correct)
        .map((option) => option.label);

      if (rand() < run.targetAccuracy) {
        if (correctLabels.length > 0) {
          session.answers[item.key] = correctLabels;
        } else {
          session.confirmedNoneKeys.push(item.key);
        }
      } else {
        const wrong = displayed.find((option) => !option.is_correct);
        session.answers[item.key] = wrong ? [wrong.label] : [];
        if (!wrong) {
          session.confirmedNoneKeys.push(item.key);
        }
      }
    }

    const completedAt = new Date(now - run.daysAgo * 86_400_000).toISOString();
    records.push(
      gradeTestSession(session, datasets, {
        elapsedSeconds: run.elapsedSeconds,
        timedOut: false,
        completedAt,
      }),
    );
  }

  return records;
}

export type DebugSettingsChanges = Partial<Omit<DebugSettingsState, 'isOpen' | 'photoTargets'>> & {
  photoTargets?: Partial<PhotoEffectTargets>;
};

/** Returns only the debug settings fields (and nested photoTargets) that differ from defaults. */
export function getDebugSettingsChanges(state: DebugSettingsState): DebugSettingsChanges {
  const defaults = createDefaultDebugSettings();
  const changes: DebugSettingsChanges = {};
  const mutableChanges = changes as Record<string, unknown>;

  for (const key of Object.keys(defaults) as Array<keyof DebugSettingsState>) {
    if (key === 'isOpen') continue;
    if (key === 'photoTargets') {
      const targetChanges: Partial<PhotoEffectTargets> = {};
      for (const targetKey of Object.keys(defaults.photoTargets) as Array<
        keyof PhotoEffectTargets
      >) {
        if (state.photoTargets[targetKey] !== defaults.photoTargets[targetKey]) {
          targetChanges[targetKey] = state.photoTargets[targetKey];
        }
      }
      if (Object.keys(targetChanges).length > 0) {
        changes.photoTargets = targetChanges;
      }
      continue;
    }

    if (state[key] !== defaults[key]) {
      mutableChanges[key] = state[key];
    }
  }

  return changes;
}

/** Counts individual changed settings, counting each changed photoTarget toggle separately. */
export function countDebugSettingsChanges(changes: DebugSettingsChanges): number {
  let count = 0;
  for (const key of Object.keys(changes) as Array<keyof DebugSettingsChanges>) {
    if (key === 'photoTargets') {
      count += Object.keys(changes.photoTargets ?? {}).length;
    } else {
      count += 1;
    }
  }
  return count;
}

/** Formats changed debug settings into a pasteable prompt snippet. */
export function formatDebugSettingsChanges(state: DebugSettingsState): string {
  const changes = getDebugSettingsChanges(state);
  if (countDebugSettingsChanges(changes) === 0) {
    return 'No debug changes from defaults.';
  }
  return `Apply these debug settings defaults:\n${JSON.stringify(changes, null, 2)}`;
}
