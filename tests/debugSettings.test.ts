import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEBUG_SETTINGS_STORAGE_KEY } from '../src/constants/storage.ts';
import bioData from '../src/data/OtazkyBio.json' with { type: 'json' };
import chemData from '../src/data/OtazkyChem.json' with { type: 'json' };
import type { Question, Subject } from '../src/types.ts';
import {
  applyDebugSettings,
  buildFakeStats,
  buildFakeTestHistory,
  clampLogoGap,
  clampLogoGridSize,
  clampLogoHoverHole,
  clampLogoHoverRadius,
  clampLogoLoadSpeed,
  clampLogoRoughness,
  clampLogoRuggedness,
  clampLogoSdfRandomness,
  clampLogoSmoothness,
  clearStoredFakeStatsBackup,
  createDefaultDebugSettings,
  DEFAULT_LOGO_GAP,
  DEFAULT_LOGO_GRID_SIZE,
  DEFAULT_LOGO_HOVER_HOLE,
  DEFAULT_LOGO_HOVER_RADIUS,
  DEFAULT_LOGO_LOAD_SPEED,
  DEFAULT_LOGO_ROUGHNESS,
  DEFAULT_LOGO_RUGGEDNESS,
  DEFAULT_LOGO_SDF_RANDOMNESS,
  DEFAULT_LOGO_SMOOTHNESS,
  DEFAULT_SHELL_PADDING,
  DEFAULT_ACCENT_COLOR,
  loadStoredDebugSettings,
  loadStoredFakeStatsBackup,
  normalizeAccentColor,
  resolveThemeAccentTokens,
  saveStoredDebugSettings,
  saveStoredFakeStatsBackup,
} from '../src/utils/debugSettings.ts';
import { getKnowledgeSummary, getFlagSummary } from '../src/utils/scoringUtils.ts';
import { getTestHistorySummary } from '../src/utils/testUtils.ts';

const datasets: Record<Subject, Question[]> = {
  Biology: (bioData as Question[]).slice(0, 60),
  Chemistry: (chemData as Question[]).slice(0, 60),
};

describe('debugSettings', () => {
  it('creates expected default settings and clamps variable parameters', () => {
    assert.deepEqual(createDefaultDebugSettings(), {
      theme: 'dark',
      accentColor: DEFAULT_ACCENT_COLOR,
      rimlight: true,
      fakeStats: false,
      releaseVersion: false,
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
    assert.equal(DEFAULT_LOGO_HOVER_HOLE, 0.62);
    assert.equal(clampLogoHoverHole(-0.2), 0);
    assert.equal(clampLogoHoverHole(1.4), 1);
    assert.equal(DEFAULT_LOGO_HOVER_RADIUS, 0.46);
    assert.equal(clampLogoHoverRadius(0.05), 0.2);
    assert.equal(clampLogoHoverRadius(1.5), 1.0);
    assert.equal(DEFAULT_LOGO_LOAD_SPEED, 1.0);
    assert.equal(clampLogoLoadSpeed(0.1), 0.25);
    assert.equal(clampLogoLoadSpeed(5.0), 3.0);
    assert.equal(DEFAULT_LOGO_GAP, 0);
    assert.equal(clampLogoGap(-0.1), -0.04);
    assert.equal(clampLogoGap(0.25), 0.1);
    assert.equal(DEFAULT_LOGO_GRID_SIZE, 80);
    assert.equal(clampLogoGridSize(10), 32);
    assert.equal(clampLogoGridSize(220), 140);
    assert.equal(DEFAULT_LOGO_SMOOTHNESS, 0.22);
    assert.equal(clampLogoSmoothness(-0.5), 0);
    assert.equal(clampLogoSmoothness(1.8), 1);
    assert.equal(DEFAULT_LOGO_SDF_RANDOMNESS, 0.35);
    assert.equal(clampLogoSdfRandomness(-0.1), 0);
    assert.equal(clampLogoSdfRandomness(2.0), 1);
    assert.equal(DEFAULT_LOGO_RUGGEDNESS, 0.55);
    assert.equal(clampLogoRuggedness(-0.5), 0);
    assert.equal(clampLogoRuggedness(2.5), 1);
    assert.equal(DEFAULT_LOGO_ROUGHNESS, 1.0);
    assert.equal(clampLogoRoughness(0.1), 0.35);
    assert.equal(clampLogoRoughness(5.0), 3.0);
    assert.equal(normalizeAccentColor('#F0A'), '#ff00aa');
    assert.equal(normalizeAccentColor('invalid'), DEFAULT_ACCENT_COLOR);
    const lightTokens = resolveThemeAccentTokens(DEFAULT_ACCENT_COLOR, 'light');
    assert.equal(lightTokens.ink, '#ffffff');
  });

  it('persists, migrates legacy logoStopFrame, and loads debug settings safely', () => {
    const store = new Map<string, string>();
    const originalWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, value: string) => {
            store.set(key, value);
          },
          removeItem: (key: string) => {
            store.delete(key);
          },
        },
      },
    });

    try {
      saveStoredDebugSettings({
        theme: 'light',
        accentColor: '#ff3d8a',
        rimlight: false,
        fakeStats: true,
        releaseVersion: true,
        shellPadding: 64,
        logoHoverHole: 0.5,
        logoHoverRadius: 0.62,
        logoLoadSpeed: 1.5,
        logoGap: 0.012,
        logoGridSize: 64,
        logoSmoothness: 0.4,
        logoSdfRandomness: 0.6,
        logoRuggedness: 0.8,
        logoRoughness: 1.75,
        isOpen: true,
      });

      assert.deepEqual(loadStoredDebugSettings(), {
        theme: 'light',
        accentColor: '#ff3d8a',
        rimlight: false,
        fakeStats: true,
        releaseVersion: true,
        shellPadding: 64,
        logoHoverHole: 0.5,
        logoHoverRadius: 0.62,
        logoLoadSpeed: 1.5,
        logoGap: 0.012,
        logoGridSize: 64,
        logoSmoothness: 0.4,
        logoSdfRandomness: 0.6,
        logoRuggedness: 0.8,
        logoRoughness: 1.75,
        isOpen: true,
      });

      store.set(DEBUG_SETTINGS_STORAGE_KEY, JSON.stringify({ logoStopFrame: 14 }));
      const migrated = loadStoredDebugSettings();
      assert.equal(migrated.logoHoverHole, 0.5);

      const backupStats = {
        Biology: {
          '1': {
            correct: 2,
            incorrect: 0,
            attempts: 2,
            streak: 2,
            mastery: 0.85,
            lastAnswer: ['A'],
            lastResult: 'correct' as const,
          },
        },
        Chemistry: {},
      };
      saveStoredFakeStatsBackup({ stats: backupStats, testHistory: [] });
      assert.deepEqual(loadStoredFakeStatsBackup(), {
        stats: backupStats,
        testHistory: [],
      });

      clearStoredFakeStatsBackup();
      assert.equal(loadStoredFakeStatsBackup(), null);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originalWindow,
      });
    }
  });

  it('applies theme, gap CSS variable, and rimlight attributes to document.documentElement', () => {
    const originalDocument = globalThis.document;
    const styleProps = new Map<string, string>();
    const fakeRoot = {
      dataset: {} as Record<string, string>,
      style: {
        colorScheme: '',
        setProperty: (name: string, value: string) => {
          styleProps.set(name, value);
        },
      },
    };
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { documentElement: fakeRoot },
    });

    try {
      applyDebugSettings({ theme: 'light', rimlight: false, shellPadding: 64, logoGap: 0.014 });
      assert.equal(fakeRoot.dataset.theme, 'light');
      assert.equal(fakeRoot.style.colorScheme, 'light');
      assert.equal(styleProps.get('--space-shell'), '64px');
      assert.equal(styleProps.get('--sito-gap'), '0.014em');
      assert.ok(styleProps.get('--highlight')?.startsWith('#'));
      assert.equal(styleProps.get('--highlight-ink'), '#ffffff');
      assert.equal(fakeRoot.dataset.rimlight, 'off');
      assert.equal(fakeRoot.dataset.cardFx, 'off');
      assert.equal(fakeRoot.dataset.historyFx, 'off');
      assert.equal(fakeRoot.dataset.pillToggleFx, 'off');
      assert.equal(fakeRoot.dataset.barTrackFx, 'off');
      assert.equal(fakeRoot.dataset.statsFxKnows, 'off');
      assert.equal(fakeRoot.dataset.statsFxAlmost, 'off');
      assert.equal(fakeRoot.dataset.statsFxDoesntKnow, 'off');
      assert.equal(fakeRoot.dataset.statsFxCoverage, 'off');
      assert.equal(fakeRoot.dataset.copyEdgeFx, 'off');

      applyDebugSettings({ theme: 'dark', rimlight: true, shellPadding: 32, logoGap: -0.01 });
      assert.equal(fakeRoot.dataset.theme, 'dark');
      assert.equal(fakeRoot.style.colorScheme, 'dark');
      assert.equal(styleProps.get('--space-shell'), '32px');
      assert.equal(styleProps.get('--sito-gap'), '-0.01em');
      assert.equal(fakeRoot.dataset.rimlight, 'on');
      assert.equal(fakeRoot.dataset.cardFx, 'on');
      assert.equal(fakeRoot.dataset.historyFx, 'on');
      assert.equal(fakeRoot.dataset.pillToggleFx, 'on');
      assert.equal(fakeRoot.dataset.barTrackFx, 'on');
      assert.equal(fakeRoot.dataset.statsFxKnows, 'on');
      assert.equal(fakeRoot.dataset.statsFxAlmost, 'on');
      assert.equal(fakeRoot.dataset.statsFxDoesntKnow, 'on');
      assert.equal(fakeRoot.dataset.statsFxCoverage, 'on');
      assert.equal(fakeRoot.dataset.copyEdgeFx, 'on');
    } finally {
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: originalDocument,
      });
    }
  });

  it('generates realistic fake stats and fake test history across knowledge states and flags', () => {
    const fakeStats = buildFakeStats(datasets, 1337);
    const bioSummary = getKnowledgeSummary(datasets.Biology, fakeStats.Biology);
    const chemSummary = getKnowledgeSummary(datasets.Chemistry, fakeStats.Chemistry);
    const bioFlags = getFlagSummary(datasets.Biology, fakeStats.Biology);

    assert.ok(bioSummary.knowsCount > 0);
    assert.ok(bioSummary.almostCount > 0);
    assert.ok(bioSummary.doesntKnowCount > 0);
    assert.ok(bioSummary.unansweredCount > 0);
    assert.ok(chemSummary.answeredCount > 0);
    assert.ok(bioFlags.length > 0);

    const fakeHistory = buildFakeTestHistory(datasets, fakeStats, 4242);
    assert.equal(fakeHistory.length, 4);
    const historySummary = getTestHistorySummary(fakeHistory, {
      Biology: datasets.Biology.length,
      Chemistry: datasets.Chemistry.length,
    });
    assert.equal(historySummary.testCount, 4);
    assert.ok(historySummary.averagePercentage > 0);
  });
});
