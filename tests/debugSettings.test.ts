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
  clampHistoryEdgeSoftness,
  clampHistoryEdgeSmoothness,
  clampLineWidth,
  clampPhotoCelShade,
  clampPhotoComic,
  clampPhotoGrayscale,
  clampPhotoOutline,
  clampPhotoOutlineSmoothness,
  clampPhotoPrint,
  clampPhotoPrintSize,
  clampShadowIntensity,
  clampShadowSmoothness,
  clampShadowSpread,
  clampThumbBottomMaxAngle,
  clampThumbTopMaxAngle,
  clearStoredFakeStatsBackup,
  countDebugSettingsChanges,
  createDefaultDebugSettings,
  createDefaultPhotoTargets,
  DEFAULT_ACCENT_COLOR,
  DEFAULT_HERO_PHOTO_OUTLINE_COLOR,
  DEFAULT_HISTORY_EDGE_SOFTNESS,
  DEFAULT_HISTORY_EDGE_SMOOTHNESS,
  DEFAULT_LIGHT_HERO_PHOTO_OUTLINE_COLOR,
  DEFAULT_LIGHT_TICKET_COLOR,
  DEFAULT_LIGHT_TICKET_TITLE_COLOR,
  DEFAULT_LINE_LIGHT,
  DEFAULT_LINE_MEDIUM,
  DEFAULT_LINE_THICK,
  DEFAULT_PHOTO_CEL_SHADE,
  DEFAULT_PHOTO_COMIC,
  DEFAULT_PHOTO_GRAYSCALE,
  DEFAULT_PHOTO_OUTLINE,
  DEFAULT_PHOTO_OUTLINE_COLOR,
  DEFAULT_PHOTO_OUTLINE_SMOOTHNESS,
  DEFAULT_PHOTO_PRINT,
  DEFAULT_PHOTO_PRINT_SIZE,
  DEFAULT_SHADOW_INTENSITY,
  DEFAULT_SHADOW_SMOOTHNESS,
  DEFAULT_SHADOW_SPREAD,
  DEFAULT_SHELL_PADDING,
  DEFAULT_THUMB_BOTTOM_MAX_ANGLE,
  DEFAULT_THUMB_TOP_MAX_ANGLE,
  DEFAULT_TICKET_COLOR,
  formatDebugSettingsChanges,
  getDebugSettingsChanges,
  getAppliedPhotoEffects,
  getAppliedThumbFollowSettings,
  loadStoredDebugSettings,
  loadStoredFakeStatsBackup,
  normalizeAccentColor,
  normalizePhotoTargets,
  resolveThemeAccentTokens,
  resolveThemeTicketColor,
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
      theme: 'light',
      accentColor: DEFAULT_ACCENT_COLOR,
      ticketColor: DEFAULT_TICKET_COLOR,
      lightTicketTitleColor: DEFAULT_LIGHT_TICKET_TITLE_COLOR,
      rimlight: false,
      fakeStats: true,
      releaseVersion: false,
      shellPadding: DEFAULT_SHELL_PADDING,
      lineThick: DEFAULT_LINE_THICK,
      lineMedium: DEFAULT_LINE_MEDIUM,
      lineLight: DEFAULT_LINE_LIGHT,
      historyEdgeSoftness: DEFAULT_HISTORY_EDGE_SOFTNESS,
      historyEdgeSmoothness: DEFAULT_HISTORY_EDGE_SMOOTHNESS,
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
    assert.equal(DEFAULT_LINE_THICK, 3);
    assert.equal(DEFAULT_LINE_MEDIUM, 2);
    assert.equal(DEFAULT_LINE_LIGHT, 1.5);
    assert.equal(clampLineWidth(0.1), 0.5);
    assert.equal(clampLineWidth(8), 5);
    assert.equal(clampLineWidth(1.38), 1.5);
    assert.equal(DEFAULT_HISTORY_EDGE_SOFTNESS, 28);
    assert.equal(clampHistoryEdgeSoftness(-10), 0);
    assert.equal(clampHistoryEdgeSoftness(120), 80);
    assert.equal(clampHistoryEdgeSoftness(42.4), 42);
    assert.equal(DEFAULT_HISTORY_EDGE_SMOOTHNESS, 70);
    assert.equal(clampHistoryEdgeSmoothness(-5), 0);
    assert.equal(clampHistoryEdgeSmoothness(150), 100);
    assert.equal(clampHistoryEdgeSmoothness(64.6), 65);

    // Thumb angle clamps and defaults
    assert.equal(DEFAULT_THUMB_TOP_MAX_ANGLE, 32);
    assert.equal(clampThumbTopMaxAngle(-4), 0);
    assert.equal(clampThumbTopMaxAngle(400), 360);
    assert.equal(clampThumbTopMaxAngle(360), 360);
    assert.equal(clampThumbTopMaxAngle(14.74), 14.5);
    assert.equal(DEFAULT_THUMB_BOTTOM_MAX_ANGLE, 101);
    assert.equal(clampThumbBottomMaxAngle(-2), 0);
    assert.equal(clampThumbBottomMaxAngle(400), 360);
    assert.equal(clampThumbBottomMaxAngle(360), 360);
    assert.equal(clampThumbBottomMaxAngle(8.26), 8.5);

    // Photo effects clamps and defaults
    assert.equal(DEFAULT_PHOTO_OUTLINE, 8);
    assert.equal(clampPhotoOutline(-5), 0);
    assert.equal(clampPhotoOutline(40), 24);
    assert.equal(clampPhotoOutline(6.34), 6.3);
    assert.equal(DEFAULT_PHOTO_OUTLINE_SMOOTHNESS, 0.76);
    assert.equal(clampPhotoOutlineSmoothness(-1), 0);
    assert.equal(clampPhotoOutlineSmoothness(2), 1);
    assert.equal(DEFAULT_PHOTO_GRAYSCALE, 0);
    assert.equal(clampPhotoGrayscale(-0.2), 0);
    assert.equal(clampPhotoGrayscale(1.5), 1);
    assert.equal(DEFAULT_PHOTO_CEL_SHADE, 0.12);
    assert.equal(clampPhotoCelShade(-0.2), 0);
    assert.equal(clampPhotoCelShade(1.5), 1);
    assert.equal(DEFAULT_PHOTO_COMIC, 0.1);
    assert.equal(clampPhotoComic(-0.2), 0);
    assert.equal(clampPhotoComic(1.5), 1);
    assert.equal(DEFAULT_PHOTO_PRINT, 0.1);
    assert.equal(clampPhotoPrint(-0.2), 0);
    assert.equal(clampPhotoPrint(1.5), 1);
    assert.equal(DEFAULT_PHOTO_PRINT_SIZE, 0.8);
    assert.equal(clampPhotoPrintSize(0.1), 0.4);
    assert.equal(clampPhotoPrintSize(5.0), 3.0);
    assert.equal(clampPhotoPrintSize(1.85), 1.85);

    // Shadow clamps and defaults
    assert.equal(DEFAULT_SHADOW_INTENSITY, 1);
    assert.equal(clampShadowIntensity(-0.5), 0);
    assert.equal(clampShadowIntensity(3.5), 2);
    assert.equal(clampShadowIntensity(0.754), 0.75);
    assert.equal(DEFAULT_SHADOW_SPREAD, 1);
    assert.equal(clampShadowSpread(-0.5), 0);
    assert.equal(clampShadowSpread(3.5), 2);
    assert.equal(clampShadowSpread(1.246), 1.25);
    assert.equal(DEFAULT_SHADOW_SMOOTHNESS, 1);
    assert.equal(clampShadowSmoothness(-0.2), 0);
    assert.equal(clampShadowSmoothness(2.5), 2);
    assert.equal(clampShadowSmoothness(0.6), 0.6);

    // Ensure holding hand and big sifter are independent photo targets
    const customTargets = normalizePhotoTargets({
      sieveHand: false,
      sieveStrainer: true,
      logoSifter: true,
    });
    assert.equal(customTargets.sieveHand, false);
    assert.equal(customTargets.sieveStrainer, true);
    assert.equal(customTargets.logoSifter, true);
    assert.equal(customTargets.sievePeople, false);
    assert.equal(customTargets.heroPointer, true);

    assert.equal(normalizeAccentColor('#F0A'), '#ff00aa');
    assert.equal(normalizeAccentColor('invalid'), DEFAULT_ACCENT_COLOR);
    const lightTokens = resolveThemeAccentTokens(DEFAULT_ACCENT_COLOR, 'light');
    assert.equal(lightTokens.ink, '#ffffff');
    assert.equal(resolveThemeTicketColor(DEFAULT_TICKET_COLOR, 'light'), DEFAULT_LIGHT_TICKET_COLOR);
    assert.equal(resolveThemeTicketColor('#1c2638', 'light'), '#eef3fb');
    assert.equal(resolveThemeTicketColor('#faf6ee', 'dark'), '#2c2927');
  });

  it('persists, defaults missing theme to light, and loads debug settings safely', () => {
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
      const customTargets = {
        ...createDefaultPhotoTargets(),
        sieveHand: false,
        sieveStrainer: true,
        footerCutout: true,
      };
      saveStoredDebugSettings({
        theme: 'light',
        accentColor: '#ff3d8a',
        ticketColor: '#1c2638',
        lightTicketTitleColor: '#1e293b',
        rimlight: false,
        fakeStats: true,
        releaseVersion: true,
        shellPadding: 64,
        lineThick: 3,
        lineMedium: 2,
        lineLight: 1.5,
        historyEdgeSoftness: 28,
        historyEdgeSmoothness: 70,
        photoOutline: 8.5,
        photoOutlineSmoothness: 0.12,
        photoOutlineColor: '#f4f3ef',
        photoHeroOutlineColor: '#e8e4da',
        photoLightHeroOutlineColor: '#f4f3ef',
        photoGrayscale: 0.4,
        photoCelShade: 0.65,
        photoComic: 0.8,
        photoPrint: 0.35,
        photoPrintSize: 1.85,
        photoTargets: customTargets,
        thumbTopMaxAngle: 17.5,
        thumbBottomMaxAngle: 6.5,
        shadowIntensity: 0.75,
        shadowSpread: 0.85,
        shadowSmoothness: 1.2,
        cutoutShadowIntensity: 0.65,
        cutoutShadowSpread: 0.9,
        cutoutShadowSmoothness: 1.1,
        isOpen: true,
      });

      assert.deepEqual(loadStoredDebugSettings(), {
        theme: 'light',
        accentColor: '#ff3d8a',
        ticketColor: '#1c2638',
        lightTicketTitleColor: '#1e293b',
        rimlight: false,
        fakeStats: true,
        releaseVersion: true,
        shellPadding: 64,
        lineThick: 3,
        lineMedium: 2,
        lineLight: 1.5,
        historyEdgeSoftness: 28,
        historyEdgeSmoothness: 70,
        photoOutline: 8.5,
        photoOutlineSmoothness: 0.12,
        photoOutlineColor: '#f4f3ef',
        photoHeroOutlineColor: '#e8e4da',
        photoLightHeroOutlineColor: '#f4f3ef',
        photoGrayscale: 0.4,
        photoCelShade: 0.65,
        photoComic: 0.8,
        photoPrint: 0.35,
        photoPrintSize: 1.85,
        photoTargets: customTargets,
        thumbTopMaxAngle: 17.5,
        thumbBottomMaxAngle: 6.5,
        shadowIntensity: 0.75,
        shadowSpread: 0.85,
        shadowSmoothness: 1.2,
        cutoutShadowIntensity: 0.65,
        cutoutShadowSpread: 0.9,
        cutoutShadowSmoothness: 1.1,
        isOpen: true,
      });

      store.set(DEBUG_SETTINGS_STORAGE_KEY, JSON.stringify({ accentColor: '#ff3d8a' }));
      const loadedPartial = loadStoredDebugSettings();
      assert.equal(loadedPartial.theme, 'light');
      assert.equal(loadedPartial.accentColor, '#ff3d8a');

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

  it('applies theme, gap CSS variable, rimlight, thumb angles, and photo effects to document and applied state', () => {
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
      applyDebugSettings({
        theme: 'light',
        lightTicketTitleColor: '#475569',
        rimlight: false,
        shellPadding: 64,
        lineThick: 3.5,
        lineMedium: 2.25,
        lineLight: 1.25,
        photoOutline: 9,
        photoOutlineSmoothness: 0,
        photoHeroOutlineColor: '#e8e4da',
        photoLightHeroOutlineColor: '#ffffff',
        photoGrayscale: 0.25,
        photoCelShade: 0.5,
        photoComic: 0.75,
        photoPrint: 0.4,
        photoPrintSize: 2.1,
        photoTargets: {
          ...createDefaultPhotoTargets(),
          sieveHand: false,
          sieveStrainer: true,
        },
        thumbTopMaxAngle: 18.5,
        thumbBottomMaxAngle: 7.5,
        shadowIntensity: 0.75,
        shadowSpread: 0.6,
        shadowSmoothness: 1.35,
        cutoutShadowIntensity: 0.8,
        cutoutShadowSpread: 0.9,
        cutoutShadowSmoothness: 1.15,
      });
      assert.equal(fakeRoot.dataset.theme, 'light');
      assert.equal(fakeRoot.style.colorScheme, 'light');
      assert.equal(styleProps.get('--space-shell'), '64px');
      assert.equal(styleProps.get('--line-thick'), '3.5px');
      assert.equal(styleProps.get('--line-medium'), '2.25px');
      assert.equal(styleProps.get('--line-light'), '1.25px');
      assert.equal(styleProps.get('--light-ticket-title-color'), '#475569');
      assert.equal(styleProps.get('--logo-shadow-intensity'), '0.75');
      assert.equal(styleProps.get('--logo-shadow-spread'), '0.6');
      assert.equal(styleProps.get('--logo-shadow-smoothness'), '1.35');
      assert.equal(styleProps.get('--cutout-shadow-intensity'), '0.8');
      assert.equal(styleProps.get('--cutout-shadow-spread'), '0.9');
      assert.equal(styleProps.get('--cutout-shadow-smoothness'), '1.15');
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

      const appliedPhoto = getAppliedPhotoEffects();
      assert.equal(appliedPhoto.theme, 'light');
      assert.equal(appliedPhoto.outline, 9);
      assert.equal(appliedPhoto.outlineSmoothness, 0);
      assert.equal(appliedPhoto.lightHeroOutlineColor, '#ffffff');
      assert.equal(appliedPhoto.grayscale, 0.25);
      assert.equal(appliedPhoto.celShade, 0.5);
      assert.equal(appliedPhoto.comic, 0.75);
      assert.equal(appliedPhoto.print, 0.4);
      assert.equal(appliedPhoto.printSize, 2.1);
      assert.equal(appliedPhoto.targets.sieveHand, false);
      assert.equal(appliedPhoto.targets.sieveStrainer, true);

      const appliedThumb = getAppliedThumbFollowSettings();
      assert.equal(appliedThumb.topMaxAngle, 18.5);
      assert.equal(appliedThumb.bottomMaxAngle, 7.5);

      applyDebugSettings({ theme: 'dark', rimlight: true, shellPadding: 32 });
      assert.equal(fakeRoot.dataset.theme, 'dark');
      assert.equal(fakeRoot.style.colorScheme, 'dark');
      assert.equal(styleProps.get('--space-shell'), '32px');
      assert.equal(styleProps.get('--light-ticket-title-color'), DEFAULT_LIGHT_TICKET_TITLE_COLOR);
      assert.equal(styleProps.get('--logo-shadow-intensity'), '1');
      assert.equal(styleProps.get('--logo-shadow-spread'), '1');
      assert.equal(styleProps.get('--logo-shadow-smoothness'), '1');
      assert.equal(styleProps.get('--cutout-shadow-intensity'), '1');
      assert.equal(styleProps.get('--cutout-shadow-spread'), '1');
      assert.equal(styleProps.get('--cutout-shadow-smoothness'), '1');
      assert.deepEqual(getAppliedThumbFollowSettings(), {
        topMaxAngle: DEFAULT_THUMB_TOP_MAX_ANGLE,
        bottomMaxAngle: DEFAULT_THUMB_BOTTOM_MAX_ANGLE,
      });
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

  it('diffs, counts, and formats only changed debug settings excluding isOpen', () => {
    const defaults = createDefaultDebugSettings();
    assert.deepEqual(getDebugSettingsChanges({ ...defaults, isOpen: true }), {});
    assert.deepEqual(
      getDebugSettingsChanges({ ...defaults, theme: 'dark' }),
      { theme: 'dark' },
    );
    assert.equal(countDebugSettingsChanges(getDebugSettingsChanges(defaults)), 0);
    assert.equal(formatDebugSettingsChanges(defaults), 'No debug changes from defaults.');

    const modified = {
      ...defaults,
      isOpen: true,
      shadowIntensity: 0.75,
      shellPadding: 48,
      photoTargets: {
        ...defaults.photoTargets,
        heroPointer: !defaults.photoTargets.heroPointer,
      },
    };
    const changes = getDebugSettingsChanges(modified);
    assert.deepEqual(changes, {
      shadowIntensity: 0.75,
      shellPadding: 48,
      photoTargets: {
        heroPointer: !defaults.photoTargets.heroPointer,
      },
    });
    assert.equal(countDebugSettingsChanges(changes), 3);
    assert.equal(
      formatDebugSettingsChanges(modified),
      `Apply these debug settings defaults:\n${JSON.stringify(changes, null, 2)}`,
    );
  });
});
