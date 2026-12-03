import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  ACTIVE_TEST_STORAGE_KEY,
  CUSTOM_TEST_CONFIG_STORAGE_KEY,
  TEST_CONFIG_STORAGE_KEY,
  TEST_HISTORY_STORAGE_KEY,
} from '../src/constants/storage.ts';
import type {
  AllStats,
  Question,
  Subject,
  TestConfig,
  TestSession,
} from '../src/types.ts';
import {
  emptyStats,
  loadStoredActiveTest,
  loadStoredCustomTestConfig,
  loadStoredTestConfig,
  loadStoredTestHistory,
  saveStoredActiveTest,
  saveStoredCustomTestConfig,
  saveStoredTestConfig,
  saveStoredTestHistory,
} from '../src/utils/storageUtils.ts';
import {
  DEFAULT_SUBJECT_TEST_COUNT,
  DEFAULT_TEST_DURATION_MINUTES,
  DEFAULT_TEST_QUESTION_FILTER,
  applyTestResultToStats,
  areTestConfigsEqual,
  countMatchingQuestionsInRange,
  createDefaultTestConfig,
  createDefaultTestQuestionFilter,
  createTestSession,
  formatDurationClock,
  formatDurationHuman,
  formatSignedPoints,
  formatTestQuestionFilterSummary,
  formatTestPresetSummary,
  getDefaultTestPresets,
  getLfukWeightedScore,
  getTestConfigDiff,
  getTestHistorySummary,
  gradeTestSession,
  isRealExamConfig,
  normalizeTestConfig,
  pickTestOptionLabels,
  scoreTestQuestion,
} from '../src/utils/testUtils.ts';

const makeQuestion = (
  subject: Subject,
  index: number,
  correctLabels: string[],
): Question => ({
  id: `${subject === 'Biology' ? 'BIO' : 'CHEM'}_${index}`,
  subject,
  question: `${subject} question #${index}`,
  options: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((label) => ({
    label,
    text: `Option ${label} for ${index}`,
    is_correct: correctLabels.includes(label),
  })),
});

const sampleDatasets: Record<Subject, Question[]> = {
  Biology: [
    makeQuestion('Biology', 1, ['a', 'c']),
    makeQuestion('Biology', 2, []), // 0 correct options!
    makeQuestion('Biology', 3, ['a', 'b', 'c', 'd']),
    makeQuestion('Biology', 4, ['b']),
    makeQuestion('Biology', 5, ['a', 'd', 'e']),
  ],
  Chemistry: [
    makeQuestion('Chemistry', 1, ['a', 'b']),
    makeQuestion('Chemistry', 2, ['c']),
    makeQuestion('Chemistry', 3, ['a', 'b', 'c', 'd']),
    makeQuestion('Chemistry', 4, []),
    makeQuestion('Chemistry', 5, ['d']),
  ],
};

class MemoryStorage implements Storage {
  private map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

describe('testUtils config & session creation', () => {
  it('createDefaultTestConfig defaults to LFUK 100 Bio + 100 Chem and 180 min timer', () => {
    const config = createDefaultTestConfig({ Biology: 1000, Chemistry: 1000 });
    assert.deepEqual(config.Biology, {
      count: DEFAULT_SUBJECT_TEST_COUNT,
      rangeStart: 1,
      rangeEnd: 1000,
    });
    assert.deepEqual(config.Chemistry, {
      count: DEFAULT_SUBJECT_TEST_COUNT,
      rangeStart: 1,
      rangeEnd: 1000,
    });
    assert.equal(config.timerEnabled, true);
    assert.equal(config.durationMinutes, DEFAULT_TEST_DURATION_MINUTES);
    assert.deepEqual(config.questionFilter, DEFAULT_TEST_QUESTION_FILTER);
  });

  it('normalizeTestConfig clamps counts to range length and allows 0 on a subject', () => {
    const config = normalizeTestConfig(
      {
        Biology: { count: 50, rangeStart: 10, rangeEnd: 29 },
        Chemistry: { count: 0, rangeStart: 1, rangeEnd: 100 },
        timerEnabled: false,
        durationMinutes: 9999,
        questionFilter: {
          known: false,
          unknown: true,
          unanswered: false,
          keepsForgetting: true,
          flagColors: ['purple', 'red'],
        },
      },
      { Biology: 1000, Chemistry: 1000 },
    );

    assert.deepEqual(config.Biology, { count: 20, rangeStart: 10, rangeEnd: 29 });
    assert.deepEqual(config.Chemistry, { count: 0, rangeStart: 1, rangeEnd: 100 });
    assert.equal(config.timerEnabled, false);
    assert.equal(config.durationMinutes, 600);
    assert.deepEqual(config.questionFilter, {
      known: false,
      unknown: true,
      unanswered: false,
      keepsForgetting: true,
      flagColors: ['red', 'purple'],
    });

    const migratedLegacy = normalizeTestConfig(
      {
        Biology: { count: 10, rangeStart: 1, rangeEnd: 100 },
        Chemistry: { count: 10, rangeStart: 1, rangeEnd: 100 },
        revisionOnly: true,
      },
      { Biology: 100, Chemistry: 100 },
    );
    assert.deepEqual(migratedLegacy.questionFilter, {
      known: false,
      unknown: true,
      unanswered: false,
      keepsForgetting: false,
      flagColors: [],
    });
  });

  it('pickTestOptionLabels picks 4 distinct options and allows 0 correct options', () => {
    const zeroCorrectQuestion = sampleDatasets.Biology[1];
    const picked = pickTestOptionLabels(zeroCorrectQuestion);
    assert.equal(picked.length, 4);
    assert.equal(new Set(picked).size, 4);
    const correctInPicked = zeroCorrectQuestion.options.filter(
      (opt) => picked.includes(opt.label) && opt.is_correct,
    );
    assert.equal(correctInPicked.length, 0);
  });

  it('createTestSession samples strictly from configured Bio and Chem ranges', () => {
    const config: TestConfig = {
      Biology: { count: 2, rangeStart: 2, rangeEnd: 4 },
      Chemistry: { count: 2, rangeStart: 3, rangeEnd: 5 },
      timerEnabled: true,
      durationMinutes: 45,
      questionFilter: createDefaultTestQuestionFilter(),
    };

    const session = createTestSession(config, sampleDatasets, 1_700_000_000_000);
    assert.equal(session.items.length, 4);
    assert.equal(session.durationSeconds, 45 * 60);
    assert.equal(session.startedAt, 1_700_000_000_000);
    assert.deepEqual(session.visitedKeys, [session.items[0].key]);

    const bioItems = session.items.filter((item) => item.subject === 'Biology');
    const chemItems = session.items.filter((item) => item.subject === 'Chemistry');
    assert.equal(bioItems.length, 2);
    assert.equal(chemItems.length, 2);

    for (const item of bioItems) {
      assert.ok(item.bankNumber >= 2 && item.bankNumber <= 4);
      assert.equal(item.optionLabels.length, 4);
    }
    for (const item of chemItems) {
      assert.ok(item.bankNumber >= 3 && item.bankNumber <= 5);
      assert.equal(item.optionLabels.length, 4);
    }
  });

  it('createTestSession mixes Biology and Chemistry questions rather than dividing by subject', () => {
    const largeDatasets: Record<Subject, Question[]> = {
      Biology: Array.from({ length: 30 }, (_, i) => makeQuestion('Biology', i + 1, ['a'])),
      Chemistry: Array.from({ length: 30 }, (_, i) => makeQuestion('Chemistry', i + 1, ['b'])),
    };
    const config: TestConfig = {
      Biology: { count: 30, rangeStart: 1, rangeEnd: 30 },
      Chemistry: { count: 30, rangeStart: 1, rangeEnd: 30 },
      timerEnabled: false,
      durationMinutes: 60,
      questionFilter: createDefaultTestQuestionFilter(),
    };

    const session = createTestSession(config, largeDatasets, 1_700_000_000_000);
    assert.equal(session.items.length, 60);
    const hasSubjectTransitionBackToBio = session.items.some(
      (item, idx) => idx > 0 && item.subject === 'Biology' && session.items[idx - 1].subject === 'Chemistry',
    );
    assert.equal(hasSubjectTransitionBackToBio, true);
  });

  it('createTestSession and countMatchingQuestionsInRange filter by known, unknown, unanswered, keepsForgetting, and flags', () => {
    const stats: AllStats = {
      Biology: {
        BIO_1: {
          correct: 0,
          incorrect: 2,
          attempts: 2,
          streak: -2,
          mastery: 0.15, // doesnt-know + keepsForgetting
          lastAnswer: ['b'],
          lastResult: 'incorrect',
          lapses: 1,
        },
        BIO_2: {
          correct: 1,
          incorrect: 1,
          attempts: 2,
          streak: 0,
          mastery: 0.55, // almost (unknown)
          lastAnswer: [],
          lastResult: 'correct',
        },
        BIO_3: {
          correct: 3,
          incorrect: 0,
          attempts: 3,
          streak: 3,
          mastery: 0.92, // knows + cyan flag
          lastAnswer: ['a', 'b', 'c', 'd'],
          lastResult: 'correct',
          flag: 'cyan',
        },
        BIO_4: {
          correct: 0,
          incorrect: 0,
          attempts: 0,
          streak: 0,
          mastery: 0,
          lastAnswer: [],
          flag: 'red',
        },
        BIO_5: {
          correct: 0,
          incorrect: 0,
          attempts: 0,
          streak: 0,
          mastery: 0,
          lastAnswer: [],
          flag: 'gray',
        },
      },
      Chemistry: {
        CHEM_2: {
          correct: 0,
          incorrect: 1,
          attempts: 1,
          streak: -1,
          mastery: 0.2,
          lastAnswer: ['a'],
          lastResult: 'incorrect',
        },
      },
    };

    const unknownFilter = {
      known: false,
      unknown: true,
      unanswered: false,
      keepsForgetting: false,
      flagColors: [],
    };
    assert.equal(
      countMatchingQuestionsInRange(sampleDatasets.Biology, stats.Biology, 1, 5, unknownFilter),
      2,
    );
    assert.equal(
      countMatchingQuestionsInRange(sampleDatasets.Biology, stats.Biology, 2, 5, unknownFilter),
      1,
    );

    const unknownSession = createTestSession(
      {
        Biology: { count: 5, rangeStart: 1, rangeEnd: 5 },
        Chemistry: { count: 5, rangeStart: 1, rangeEnd: 5 },
        timerEnabled: true,
        durationMinutes: 30,
        questionFilter: unknownFilter,
      },
      sampleDatasets,
      stats,
      1_700_000_000_000,
    );
    assert.equal(unknownSession.items.length, 3);
    assert.deepEqual(
      new Set(unknownSession.items.map((item) => item.questionId)),
      new Set(['BIO_1', 'BIO_2', 'CHEM_2']),
    );

    const knownOnlySession = createTestSession(
      {
        Biology: { count: 5, rangeStart: 1, rangeEnd: 5 },
        Chemistry: { count: 5, rangeStart: 1, rangeEnd: 5 },
        timerEnabled: false,
        durationMinutes: 30,
        questionFilter: {
          known: true,
          unknown: false,
          unanswered: false,
          keepsForgetting: false,
          flagColors: [],
        },
      },
      sampleDatasets,
      stats,
    );
    assert.deepEqual(knownOnlySession.items.map((item) => item.questionId), ['BIO_3']);

    const keepsForgettingAndRedSession = createTestSession(
      {
        Biology: { count: 5, rangeStart: 1, rangeEnd: 5 },
        Chemistry: { count: 0, rangeStart: 1, rangeEnd: 5 },
        timerEnabled: false,
        durationMinutes: 30,
        questionFilter: {
          known: false,
          unknown: false,
          unanswered: false,
          keepsForgetting: true,
          flagColors: ['red'],
        },
      },
      sampleDatasets,
      stats,
    );
    assert.deepEqual(
      new Set(keepsForgettingAndRedSession.items.map((item) => item.questionId)),
      new Set(['BIO_1', 'BIO_4']),
    );

    const unansweredSession = createTestSession(
      {
        Biology: { count: 5, rangeStart: 1, rangeEnd: 5 },
        Chemistry: { count: 0, rangeStart: 1, rangeEnd: 5 },
        timerEnabled: false,
        durationMinutes: 30,
        questionFilter: {
          known: false,
          unknown: false,
          unanswered: true,
          keepsForgetting: false,
          flagColors: [],
        },
      },
      sampleDatasets,
      stats,
    );
    assert.deepEqual(
      new Set(unansweredSession.items.map((item) => item.questionId)),
      new Set(['BIO_4', 'BIO_5']),
    );
  });

  it('areTestConfigsEqual compares ranges, counts, timer, and questionFilter', () => {
    const base = createDefaultTestConfig({ Biology: 100, Chemistry: 100 });
    assert.equal(areTestConfigsEqual(base, { ...base }), true);
    assert.equal(
      areTestConfigsEqual(base, {
        ...base,
        questionFilter: { ...base.questionFilter, keepsForgetting: true },
      }),
      false,
    );
    assert.equal(
      areTestConfigsEqual(
        {
          ...base,
          questionFilter: { ...base.questionFilter, flagColors: ['purple', 'red'] },
        },
        {
          ...base,
          questionFilter: { ...base.questionFilter, flagColors: ['red', 'purple'] },
        },
      ),
      true,
    );
    assert.equal(
      areTestConfigsEqual(base, { ...base, Biology: { ...base.Biology, count: 50 } }),
      false,
    );
  });

  it('getDefaultTestPresets returns Real Exam and Custom presets', () => {
    const presets = getDefaultTestPresets({ Biology: 1000, Chemistry: 1000 });
    assert.deepEqual(
      presets.map((preset) => preset.label),
      ['Real Exam', 'Custom'],
    );
    assert.equal(presets[0].config.Biology.count, 100);
    assert.equal(presets[0].config.Chemistry.count, 100);
    assert.equal(presets[0].config.durationMinutes, 180);
    assert.equal(presets[1].config.Biology.count, 20);
    assert.equal(presets[1].config.Chemistry.count, 20);
    assert.equal(presets[1].config.durationMinutes, 30);
  });

  it('getTestConfigDiff highlights modified fields accurately', () => {
    const base = createDefaultTestConfig({ Biology: 1000, Chemistry: 1000 });
    const cleanDiff = getTestConfigDiff(base, base);
    assert.equal(cleanDiff.hasChanges, false);
    assert.equal(cleanDiff.Biology.any, false);
    assert.equal(cleanDiff.Chemistry.any, false);
    assert.equal(cleanDiff.timerEnabled, false);
    assert.equal(cleanDiff.durationMinutes, false);
    assert.equal(cleanDiff.questionFilter, false);

    const modified: TestConfig = {
      Biology: { count: 40, rangeStart: 10, rangeEnd: 1000 },
      Chemistry: { count: 100, rangeStart: 1, rangeEnd: 500 },
      timerEnabled: true,
      durationMinutes: 90,
      questionFilter: {
        known: false,
        unknown: true,
        unanswered: false,
        keepsForgetting: false,
        flagColors: ['red'],
      },
    };
    const dirtyDiff = getTestConfigDiff(modified, base);
    assert.equal(dirtyDiff.hasChanges, true);
    assert.deepEqual(dirtyDiff.Biology, {
      count: true,
      rangeStart: true,
      rangeEnd: false,
      any: true,
    });
    assert.deepEqual(dirtyDiff.Chemistry, {
      count: false,
      rangeStart: false,
      rangeEnd: true,
      any: true,
    });
    assert.equal(dirtyDiff.timerEnabled, false);
    assert.equal(dirtyDiff.durationMinutes, true);
    assert.equal(dirtyDiff.questionFilter, true);

    const untimedDiff = getTestConfigDiff({ ...base, timerEnabled: false, durationMinutes: 90 }, base);
    assert.equal(untimedDiff.timerEnabled, true);
    assert.equal(untimedDiff.durationMinutes, false);
    assert.equal(untimedDiff.questionFilter, false);

    const filterOnlyDiff = getTestConfigDiff(
      { ...base, questionFilter: { ...base.questionFilter, known: false } },
      base,
    );
    assert.equal(filterOnlyDiff.hasChanges, true);
    assert.equal(filterOnlyDiff.questionFilter, true);
  });

  it('formatTestPresetSummary and formatTestQuestionFilterSummary format filter & timer text', () => {
    const base = createDefaultTestConfig({ Biology: 1000, Chemistry: 1000 });
    assert.equal(formatTestPresetSummary(base), '100+100 · 3h');
    assert.equal(formatTestPresetSummary({ ...base, durationMinutes: 30 }), '100+100 · 30m');
    assert.equal(formatTestPresetSummary({ ...base, timerEnabled: false }), '100+100');
    const filtered = {
      known: false,
      unknown: true,
      unanswered: false,
      keepsForgetting: true,
      flagColors: ['red' as const],
    };
    assert.equal(formatTestQuestionFilterSummary(filtered), 'Unknown, Keeps forgetting, Red flag');
    assert.equal(
      formatTestPresetSummary({ ...base, timerEnabled: false, questionFilter: filtered }),
      '100+100 · Unknown, Keeps forgetting, Red flag',
    );
  });
});

describe('testUtils LFUK real exam scoring (-4 to +4)', () => {
  it('scores +4, +2, 0, -2, -4 accurately on a 2-correct 4-option question', () => {
    const question = sampleDatasets.Biology[0]; // a & c are correct
    const opts = ['a', 'b', 'c', 'd'];

    // 4/4 match -> +4
    assert.deepEqual(scoreTestQuestion(question, opts, ['a', 'c']), {
      points: 4,
      maxPoints: 4,
      matchedOptions: 4,
      isPerfect: true,
      correctLabels: ['a', 'c'],
    });

    // 3/4 match -> +2
    assert.equal(scoreTestQuestion(question, opts, ['a']).points, 2);
    assert.equal(scoreTestQuestion(question, opts, ['a']).isPerfect, false);

    // 2/4 match (blank row on 2-correct question) -> 0
    assert.equal(scoreTestQuestion(question, opts, []).points, 0);

    // 1/4 match -> -2
    assert.equal(scoreTestQuestion(question, opts, ['b']).points, -2);

    // 0/4 match -> -4
    assert.equal(scoreTestQuestion(question, opts, ['b', 'd']).points, -4);
  });

  it('awards +4 when 0 options are correct and 0 options are selected', () => {
    const zeroCorrectQ = sampleDatasets.Biology[1];
    const score = scoreTestQuestion(zeroCorrectQ, ['a', 'b', 'c', 'd'], []);
    assert.equal(score.points, 4);
    assert.equal(score.isPerfect, true);
    assert.deepEqual(score.correctLabels, []);

    const oneWrong = scoreTestQuestion(zeroCorrectQ, ['a', 'b', 'c', 'd'], ['a']);
    assert.equal(oneWrong.points, 2);
    assert.equal(oneWrong.isPerfect, false);
  });

  it('awards -4 when all 4 options are correct and 0 are selected', () => {
    const allCorrectQ = sampleDatasets.Biology[2];
    const score = scoreTestQuestion(allCorrectQ, ['a', 'b', 'c', 'd'], []);
    assert.equal(score.points, -4);
    assert.equal(score.isPerfect, false);
  });
});

describe('testUtils grading, stats integration & LFUK weights', () => {
  const buildDeterministicSession = (): TestSession => ({
    id: 'test-session-1',
    config: {
      Biology: { count: 2, rangeStart: 1, rangeEnd: 5 },
      Chemistry: { count: 2, rangeStart: 1, rangeEnd: 5 },
      timerEnabled: true,
      durationMinutes: 180,
      questionFilter: createDefaultTestQuestionFilter(),
    },
    items: [
      {
        key: 'Biology:BIO_1',
        subject: 'Biology',
        questionId: 'BIO_1',
        bankNumber: 1,
        optionLabels: ['a', 'b', 'c', 'd'], // a, c correct
      },
      {
        key: 'Biology:BIO_2',
        subject: 'Biology',
        questionId: 'BIO_2',
        bankNumber: 2,
        optionLabels: ['a', 'b', 'c', 'd'], // 0 correct
      },
      {
        key: 'Chemistry:CHEM_1',
        subject: 'Chemistry',
        questionId: 'CHEM_1',
        bankNumber: 1,
        optionLabels: ['a', 'b', 'c', 'd'], // a, b correct
      },
      {
        key: 'Chemistry:CHEM_3',
        subject: 'Chemistry',
        questionId: 'CHEM_3',
        bankNumber: 3,
        optionLabels: ['a', 'b', 'c', 'd'], // a, b, c, d correct (unvisited!)
      },
    ],
    startedAt: 1_700_000_000_000,
    durationSeconds: 180 * 60,
    answers: {
      'Biology:BIO_1': ['a', 'c'], // +4 (perfect)
      'Chemistry:CHEM_1': ['a'], // +2 (mistake)
    },
    confirmedNoneKeys: ['Biology:BIO_2'], // +4 (perfect 0-correct)
    visitedKeys: ['Biology:BIO_1', 'Biology:BIO_2', 'Chemistry:CHEM_1'], // CHEM_3 is unvisited!
    flaggedKeys: ['Chemistry:CHEM_1'],
    currentIndex: 2,
  });

  it('grades all questions by real exam rules while tracking visited vs unvisited', () => {
    const session = buildDeterministicSession();
    const result = gradeTestSession(session, sampleDatasets, {
      elapsedSeconds: 600,
      timedOut: false,
      completedAt: '2026-11-27T00:00:00.000Z',
    });

    // Bio: +4 + +4 = +8 / 8 (100%)
    // Chem: +2 + (-4 unvisited) = -2 / 8 (-25%)
    // Total: +6 / 16 (37.5%)
    assert.equal(result.totalPoints, 6);
    assert.equal(result.maxPoints, 16);
    assert.equal(result.percentage, 37.5);
    assert.equal(result.perfectCount, 2);
    assert.equal(result.mistakeCount, 2);
    assert.equal(result.visitedCount, 3);
    assert.equal(result.recordedToStatsCount, 3);

    assert.equal(result.bySubject.Biology?.points, 8);
    assert.equal(result.bySubject.Biology?.percentage, 100);
    assert.equal(result.bySubject.Chemistry?.points, -2);
    assert.equal(result.bySubject.Chemistry?.percentage, -25);

    assert.equal(result.scoreDistribution['4'], 2);
    assert.equal(result.scoreDistribution['2'], 1);
    assert.equal(result.scoreDistribution['-4'], 1);

    // Preserves bookmarked status on graded questions for review & history
    assert.equal(result.grades.find((grade) => grade.key === 'Chemistry:CHEM_1')?.wasFlagged, true);
    assert.equal(result.grades.find((grade) => grade.key === 'Biology:BIO_1')?.wasFlagged, false);
    assert.equal(result.grades.find((grade) => grade.key === 'Biology:BIO_2')?.wasFlagged, false);
    assert.equal(result.grades.find((grade) => grade.key === 'Chemistry:CHEM_3')?.wasFlagged, false);

    // LFUK weights: Bio 100% of 42% = 42%; Chem negative floored to 0%; total 42% / 84%
    const lfuk = getLfukWeightedScore(result);
    assert.equal(lfuk.bioWeightPct, 42);
    assert.equal(lfuk.chemWeightPct, 0);
    assert.equal(lfuk.totalWeightPct, 42);
  });

  it('applyTestResultToStats updates only visited/answered questions into overall stats', () => {
    const session = buildDeterministicSession();
    const result = gradeTestSession(session, sampleDatasets, {
      elapsedSeconds: 600,
      timedOut: false,
    });

    const initialStats: AllStats = emptyStats();
    const updatedStats = applyTestResultToStats(initialStats, result, sampleDatasets);

    // BIO_1 was visited and perfect (+4) with weight 4/8 = 0.5
    assert.equal(updatedStats.Biology.BIO_1?.attempts, 1);
    assert.equal(updatedStats.Biology.BIO_1?.lastResult, 'correct');
    assert.equal(updatedStats.Biology.BIO_1?.correct, 0.5);
    assert.deepEqual(updatedStats.Biology.BIO_1?.lastAnswer, ['a', 'c']);

    // BIO_2 was visited (0-correct confirmed) and perfect (+4)
    assert.equal(updatedStats.Biology.BIO_2?.attempts, 1);
    assert.equal(updatedStats.Biology.BIO_2?.lastResult, 'correct');
    assert.deepEqual(updatedStats.Biology.BIO_2?.lastAnswer, []);

    // CHEM_1 was visited and had a mistake (+2)
    assert.equal(updatedStats.Chemistry.CHEM_1?.attempts, 1);
    assert.equal(updatedStats.Chemistry.CHEM_1?.lastResult, 'incorrect');
    assert.equal(updatedStats.Chemistry.CHEM_1?.incorrect, 0.5);

    // CHEM_3 was unvisited -> must NOT be recorded into practice stats
    assert.equal(updatedStats.Chemistry.CHEM_3, undefined);
  });

  it('getTestHistorySummary computes count, average, best, and per-subject averages', () => {
    const session = buildDeterministicSession();
    const r1 = gradeTestSession(session, sampleDatasets, {
      elapsedSeconds: 300,
      timedOut: false,
    });
    const r2 = {
      ...r1,
      id: 'test-session-2',
      percentage: 82.5,
      bySubject: {
        Biology: r1.bySubject.Biology ? { ...r1.bySubject.Biology, percentage: 80 } : null,
        Chemistry: r1.bySubject.Chemistry ? { ...r1.bySubject.Chemistry, percentage: 85 } : null,
      },
    };

    const summary = getTestHistorySummary([r2, r1]);
    assert.equal(summary.testCount, 2);
    assert.equal(summary.averagePercentage, 60);
    assert.equal(summary.bestPercentage, 82.5);
    assert.equal(summary.realExamCount, 0);
    assert.equal(summary.bestRealExamPercentage, null);
    assert.equal(summary.latestPercentage, 82.5);
    assert.equal(summary.bySubjectAverage.Biology, 90);
    assert.equal(summary.bySubjectAverage.Chemistry, 30);
  });

  it('detects real exam configs and tracks real exam count and max score', () => {
    const counts = { Biology: 1000, Chemistry: 1000 };
    const realExamPreset = getDefaultTestPresets(counts).find(
      (preset) => preset.id === 'real-exam',
    );
    assert.ok(realExamPreset);
    assert.equal(isRealExamConfig(realExamPreset.config, counts), true);
    assert.equal(
      isRealExamConfig(
        { ...realExamPreset.config, questionFilter: { ...DEFAULT_TEST_QUESTION_FILTER, known: false } },
        counts,
      ),
      false,
    );
    assert.equal(isRealExamConfig({ ...realExamPreset.config, timerEnabled: false }, counts), false);
    assert.equal(
      isRealExamConfig(
        {
          ...realExamPreset.config,
          Biology: { ...realExamPreset.config.Biology, rangeEnd: 500 },
        },
        counts,
      ),
      false,
    );

    const baseRecord = gradeTestSession(buildDeterministicSession(), sampleDatasets, {
      elapsedSeconds: 300,
      timedOut: false,
    });
    const quickRecord = {
      ...baseRecord,
      id: 'quick-1',
      percentage: 95,
    };
    const realExamRecord1 = {
      ...baseRecord,
      id: 'real-1',
      config: realExamPreset.config,
      percentage: 74.5,
    };
    const realExamRecord2 = {
      ...baseRecord,
      id: 'real-2',
      config: realExamPreset.config,
      percentage: 88,
    };

    const summary = getTestHistorySummary(
      [realExamRecord2, quickRecord, realExamRecord1],
      counts,
    );
    assert.equal(summary.testCount, 3);
    assert.equal(summary.bestPercentage, 95);
    assert.equal(summary.realExamCount, 2);
    assert.equal(summary.bestRealExamPercentage, 88);
  });
});

describe('testUtils formatting & storageUtils persistence', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: new MemoryStorage(),
      configurable: true,
    });
  });

  it('formats clocks, durations, and signed points cleanly', () => {
    assert.equal(formatDurationClock(0), '00:00');
    assert.equal(formatDurationClock(125), '02:05');
    assert.equal(formatDurationClock(3 * 3600 + 4 * 60 + 9), '3:04:09');
    assert.equal(formatDurationHuman(45), '45s');
    assert.equal(formatDurationHuman(125), '2m 5s');
    assert.equal(formatDurationHuman(5400), '1h 30m');
    assert.equal(formatSignedPoints(4), '+4');
    assert.equal(formatSignedPoints(0), '0');
    assert.equal(formatSignedPoints(-4), '-4');
  });

  it('persists and restores test config, custom config, history, and active test session', () => {
    const config = normalizeTestConfig(
      {
        Biology: { count: 4, rangeStart: 1, rangeEnd: 5 },
        Chemistry: { count: 3, rangeStart: 1, rangeEnd: 5 },
        timerEnabled: false,
        durationMinutes: 60,
        questionFilter: {
          known: false,
          unknown: true,
          unanswered: false,
          keepsForgetting: false,
          flagColors: ['cyan'],
        },
      },
      { Biology: 5, Chemistry: 5 },
    );
    saveStoredTestConfig(config);
    assert.ok(localStorage.getItem(TEST_CONFIG_STORAGE_KEY));
    assert.deepEqual(loadStoredTestConfig({ Biology: 5, Chemistry: 5 }), config);

    saveStoredCustomTestConfig(config);
    assert.ok(localStorage.getItem(CUSTOM_TEST_CONFIG_STORAGE_KEY));
    assert.deepEqual(loadStoredCustomTestConfig({ Biology: 5, Chemistry: 5 }), config);

    const sessionConfig: TestConfig = {
      ...config,
      questionFilter: createDefaultTestQuestionFilter(),
    };
    const session = createTestSession(sessionConfig, sampleDatasets, 1000);
    saveStoredActiveTest(session);
    assert.ok(localStorage.getItem(ACTIVE_TEST_STORAGE_KEY));
    assert.deepEqual(loadStoredActiveTest(), session);

    const result = gradeTestSession(session, sampleDatasets, {
      elapsedSeconds: 90,
      timedOut: false,
    });
    saveStoredTestHistory([result]);
    assert.ok(localStorage.getItem(TEST_HISTORY_STORAGE_KEY));
    assert.equal(loadStoredTestHistory().length, 1);
    assert.equal(loadStoredTestHistory()[0].id, result.id);

    saveStoredActiveTest(null);
    assert.equal(loadStoredActiveTest(), null);
  });

  it('loadStoredCustomTestConfig falls back to default custom config and clamps stored values', () => {
    const fallback = loadStoredCustomTestConfig({ Biology: 100, Chemistry: 100 });
    assert.equal(fallback.Biology.count, 20);
    assert.equal(fallback.Chemistry.count, 20);
    assert.equal(fallback.durationMinutes, 30);
    assert.equal(fallback.timerEnabled, true);

    localStorage.setItem(
      CUSTOM_TEST_CONFIG_STORAGE_KEY,
      JSON.stringify({
        Biology: { count: 999, rangeStart: 5, rangeEnd: 14 },
        Chemistry: { count: 0, rangeStart: 1, rangeEnd: 50 },
        timerEnabled: false,
        durationMinutes: 9999,
      }),
    );
    const clamped = loadStoredCustomTestConfig({ Biology: 100, Chemistry: 100 });
    assert.deepEqual(clamped.Biology, { count: 10, rangeStart: 5, rangeEnd: 14 });
    assert.deepEqual(clamped.Chemistry, { count: 0, rangeStart: 1, rangeEnd: 50 });
    assert.equal(clamped.timerEnabled, false);
    assert.equal(clamped.durationMinutes, 600);
  });
});
