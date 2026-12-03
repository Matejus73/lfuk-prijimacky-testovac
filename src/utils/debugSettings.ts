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

export interface DebugSettingsState {
  theme: DebugThemeMode;
  accentColor: string;
  rimlight: boolean;
  fakeStats: boolean;
  releaseVersion: boolean;
  shellPadding: number;
  logoHoverHole: number;
  logoHoverRadius: number;
  logoLoadSpeed: number;
  logoGap: number;
  logoGridSize: number;
  logoSmoothness: number;
  logoSdfRandomness: number;
  logoRuggedness: number;
  logoRoughness: number;
  isOpen: boolean;
}

export const MIN_SHELL_PADDING = 12;
export const MAX_SHELL_PADDING = 96;
export const DEFAULT_SHELL_PADDING = 60;
export const DEFAULT_ACCENT_COLOR = '#2362c7';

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

export const normalizeAccentColor = (value: unknown): string => {
  if (typeof value !== 'string') return DEFAULT_ACCENT_COLOR;
  const trimmed = value.trim();
  const full = /^#([0-9a-f]{6})$/i.exec(trimmed);
  if (full) return `#${full[1].toLowerCase()}`;
  const short = /^#([0-9a-f]{3})$/i.exec(trimmed);
  if (short) {
    const [r, g, b] = short[1].toLowerCase();
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return DEFAULT_ACCENT_COLOR;
};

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
    // Light theme: keep vibrant hue while ensuring strong contrast on #ffffff / #f0f3f8
    const isHighLumaHue = h >= 42 && h <= 172;
    const maxLightL = s < 0.12 ? 0.3 : isHighLumaHue ? 0.28 : 0.39;
    const targetL = lum > 0.22 ? Math.min(l, maxLightL) : l;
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

export const MIN_LOGO_HOVER_HOLE = 0;
export const MAX_LOGO_HOVER_HOLE = 1;
export const DEFAULT_LOGO_HOVER_HOLE = 0.63;

export const clampLogoHoverHole = (value: number): number =>
  Math.round(Math.min(MAX_LOGO_HOVER_HOLE, Math.max(MIN_LOGO_HOVER_HOLE, value)) * 100) / 100;

export const MIN_LOGO_HOVER_RADIUS = 0.2;
export const MAX_LOGO_HOVER_RADIUS = 1.0;
export const DEFAULT_LOGO_HOVER_RADIUS = 0.94;

export const clampLogoHoverRadius = (value: number): number =>
  Math.round(Math.min(MAX_LOGO_HOVER_RADIUS, Math.max(MIN_LOGO_HOVER_RADIUS, value)) * 100) / 100;

export const MIN_LOGO_LOAD_SPEED = 0.25;
export const MAX_LOGO_LOAD_SPEED = 3.0;
export const DEFAULT_LOGO_LOAD_SPEED = 0.95;

export const clampLogoLoadSpeed = (value: number): number =>
  Math.round(Math.min(MAX_LOGO_LOAD_SPEED, Math.max(MIN_LOGO_LOAD_SPEED, value)) * 100) / 100;

export const MIN_LOGO_GAP = -0.04;
export const MAX_LOGO_GAP = 0.1;
export const DEFAULT_LOGO_GAP = -0.01;

export const clampLogoGap = (value: number): number =>
  Math.round(Math.min(MAX_LOGO_GAP, Math.max(MIN_LOGO_GAP, value)) * 1000) / 1000;

export const MIN_LOGO_GRID_SIZE = 32;
export const MAX_LOGO_GRID_SIZE = 140;
export const DEFAULT_LOGO_GRID_SIZE = 98;

export const clampLogoGridSize = (value: number): number =>
  Math.min(MAX_LOGO_GRID_SIZE, Math.max(MIN_LOGO_GRID_SIZE, Math.round(value)));

export const MIN_LOGO_SMOOTHNESS = 0;
export const MAX_LOGO_SMOOTHNESS = 1;
export const DEFAULT_LOGO_SMOOTHNESS = 1;

export const clampLogoSmoothness = (value: number): number =>
  Math.round(Math.min(MAX_LOGO_SMOOTHNESS, Math.max(MIN_LOGO_SMOOTHNESS, value)) * 100) / 100;

export const MIN_LOGO_SDF_RANDOMNESS = 0;
export const MAX_LOGO_SDF_RANDOMNESS = 1;
export const DEFAULT_LOGO_SDF_RANDOMNESS = 0.46;

export const clampLogoSdfRandomness = (value: number): number =>
  Math.round(Math.min(MAX_LOGO_SDF_RANDOMNESS, Math.max(MIN_LOGO_SDF_RANDOMNESS, value)) * 100) / 100;

export const MIN_LOGO_RUGGEDNESS = 0;
export const MAX_LOGO_RUGGEDNESS = 1;
export const DEFAULT_LOGO_RUGGEDNESS = 0.5;

export const clampLogoRuggedness = (value: number): number =>
  Math.round(Math.min(MAX_LOGO_RUGGEDNESS, Math.max(MIN_LOGO_RUGGEDNESS, value)) * 100) / 100;

export const MIN_LOGO_ROUGHNESS = 0.35;
export const MAX_LOGO_ROUGHNESS = 3.0;
export const DEFAULT_LOGO_ROUGHNESS = 1.6;

export const clampLogoRoughness = (value: number): number =>
  Math.round(Math.min(MAX_LOGO_ROUGHNESS, Math.max(MIN_LOGO_ROUGHNESS, value)) * 100) / 100;

export interface FakeStatsBackup {
  stats: AllStats;
  testHistory: TestResultRecord[];
}

export const createDefaultDebugSettings = (): DebugSettingsState => ({
  theme: 'dark',
  accentColor: DEFAULT_ACCENT_COLOR,
  rimlight: false,
  fakeStats: true,
  releaseVersion: true,
  shellPadding: DEFAULT_SHELL_PADDING,
  logoHoverHole: DEFAULT_LOGO_HOVER_HOLE,
  logoHoverRadius: DEFAULT_LOGO_HOVER_RADIUS,
  logoLoadSpeed: DEFAULT_LOGO_LOAD_SPEED,
  logoGap: DEFAULT_LOGO_GAP,
  logoGridSize: DEFAULT_LOGO_GRID_SIZE,
  logoSmoothness: DEFAULT_LOGO_SMOOTHNESS,
  logoSdfRandomness: DEFAULT_LOGO_SDF_RANDOMNESS,
  logoRuggedness: DEFAULT_LOGO_RUGGEDNESS,
  logoRoughness: DEFAULT_LOGO_ROUGHNESS,
  isOpen: false,
});

export function loadStoredDebugSettings(): DebugSettingsState {
  const defaults = createDefaultDebugSettings();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(DEBUG_SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as (Partial<DebugSettingsState> & {
      logoStopFrame?: number;
    }) | null;
    if (!parsed || typeof parsed !== 'object') return defaults;
    return {
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      accentColor: normalizeAccentColor(parsed.accentColor),
      rimlight: typeof parsed.rimlight === 'boolean' ? parsed.rimlight : defaults.rimlight,
      fakeStats: typeof parsed.fakeStats === 'boolean' ? parsed.fakeStats : defaults.fakeStats,
      releaseVersion:
        typeof parsed.releaseVersion === 'boolean' ? parsed.releaseVersion : defaults.releaseVersion,
      shellPadding:
        typeof parsed.shellPadding === 'number' && Number.isFinite(parsed.shellPadding)
          ? clampShellPadding(parsed.shellPadding)
          : defaults.shellPadding,
      logoHoverHole:
        typeof parsed.logoHoverHole === 'number' && Number.isFinite(parsed.logoHoverHole)
          ? clampLogoHoverHole(parsed.logoHoverHole)
          : typeof parsed.logoStopFrame === 'number' && Number.isFinite(parsed.logoStopFrame)
            ? clampLogoHoverHole((22 - parsed.logoStopFrame) / 16)
            : defaults.logoHoverHole,
      logoHoverRadius:
        typeof parsed.logoHoverRadius === 'number' && Number.isFinite(parsed.logoHoverRadius)
          ? clampLogoHoverRadius(parsed.logoHoverRadius)
          : defaults.logoHoverRadius,
      logoLoadSpeed:
        typeof parsed.logoLoadSpeed === 'number' && Number.isFinite(parsed.logoLoadSpeed)
          ? clampLogoLoadSpeed(parsed.logoLoadSpeed)
          : defaults.logoLoadSpeed,
      logoGap:
        typeof parsed.logoGap === 'number' && Number.isFinite(parsed.logoGap)
          ? clampLogoGap(parsed.logoGap)
          : defaults.logoGap,
      logoGridSize:
        typeof parsed.logoGridSize === 'number' && Number.isFinite(parsed.logoGridSize)
          ? clampLogoGridSize(parsed.logoGridSize)
          : defaults.logoGridSize,
      logoSmoothness:
        typeof parsed.logoSmoothness === 'number' && Number.isFinite(parsed.logoSmoothness)
          ? clampLogoSmoothness(parsed.logoSmoothness)
          : defaults.logoSmoothness,
      logoSdfRandomness:
        typeof parsed.logoSdfRandomness === 'number' && Number.isFinite(parsed.logoSdfRandomness)
          ? clampLogoSdfRandomness(parsed.logoSdfRandomness)
          : defaults.logoSdfRandomness,
      logoRuggedness:
        typeof parsed.logoRuggedness === 'number' && Number.isFinite(parsed.logoRuggedness)
          ? clampLogoRuggedness(parsed.logoRuggedness)
          : defaults.logoRuggedness,
      logoRoughness:
        typeof parsed.logoRoughness === 'number' && Number.isFinite(parsed.logoRoughness)
          ? clampLogoRoughness(parsed.logoRoughness)
          : defaults.logoRoughness,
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
    shellPadding?: number;
    logoGap?: number;
  },
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const fxValue = state.rimlight ? 'on' : 'off';
  const resolvedPadding = clampShellPadding(state.shellPadding ?? DEFAULT_SHELL_PADDING);
  const resolvedGap = clampLogoGap(state.logoGap ?? DEFAULT_LOGO_GAP);
  const resolvedAccent = resolveThemeAccentTokens(
    state.accentColor ?? DEFAULT_ACCENT_COLOR,
    state.theme,
  );
  root.dataset.theme = state.theme;
  root.style.colorScheme = state.theme;
  if (typeof root.style?.setProperty === 'function') {
    root.style.setProperty('--space-shell', `${resolvedPadding}px`);
    root.style.setProperty('--sito-gap', `${resolvedGap}em`);
    root.style.setProperty('--highlight', resolvedAccent.highlight);
    root.style.setProperty('--highlight-hover', resolvedAccent.hover);
    root.style.setProperty('--highlight-ink', resolvedAccent.ink);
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
