import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  REVISION_ADAPTIVE_STORAGE_KEY,
  REVISION_ALL_SUBJECTS_STORAGE_KEY,
} from '../src/constants/storage.ts';
import type { AllStats, Question, Subject } from '../src/types.ts';
import {
  buildBaseHistoryEntries,
  filterAndSortHistoryEntries,
} from '../src/utils/historyUtils.ts';
import {
  buildRevisionPool,
  clearRetryFromQueue,
  filterRevisionPoolByRange,
  getAdaptiveQuestionWeight,
  makeRevisionKey,
  parseRevisionKey,
  pickNextRevisionKey,
  scheduleIncorrectRetry,
  shouldShowHistoryItemInRevision,
  toggleRevisionFlagColorFilter,
} from '../src/utils/revisionUtils.ts';
import {
  getCombinedFlagSummary,
  getCombinedKnowledgeSummary,
  getForgettingScore,
  getKnowledgeSummary,
  isKeepsForgetting,
  normalizeQuestionStats,
  recordQuestionAttempt,
  setQuestionFlag,
  setQuestionForcedState,
} from '../src/utils/scoringUtils.ts';
import {
  loadStoredRevisionAdaptive,
  loadStoredRevisionAllSubjects,
  saveStoredRevisionAdaptive,
  saveStoredRevisionAllSubjects,
} from '../src/utils/storageUtils.ts';

const makeQuestion = (id: string, subject: Subject): Question => ({
  id,
  subject,
  question: `Question ${id}?`,
  options: [
    { label: 'a', text: 'Option A', is_correct: true },
    { label: 'b', text: 'Option B', is_correct: false },
    { label: 'c', text: 'Option C', is_correct: false },
    { label: 'd', text: 'Option D', is_correct: false },
  ],
});

const datasets: Record<Subject, Question[]> = {
  Biology: [
    makeQuestion('BIO_1', 'Biology'),
    makeQuestion('BIO_2', 'Biology'),
    makeQuestion('BIO_3', 'Biology'),
    makeQuestion('BIO_4', 'Biology'),
  ],
  Chemistry: [
    makeQuestion('CHEM_1', 'Chemistry'),
    makeQuestion('CHEM_2', 'Chemistry'),
    makeQuestion('CHEM_3', 'Chemistry'),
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

const memoryStorage = new MemoryStorage();

describe('revision & forgetting scoringUtils', () => {
  it('tracks lapses on relapse and omits zero optional counters for backward compatibility', () => {
    const firstWrong = recordQuestionAttempt(undefined, {
      isCorrect: false,
      selectedLabels: ['b'],
    });
    assert.equal(firstWrong.lapses, undefined);
    assert.equal(firstWrong.revisedCount, undefined);
    assert.equal(isKeepsForgetting(firstWrong), false);

    // Consecutive wrong answer while still in doesnt-know with negative streak is not a relapse yet
    const secondWrong = recordQuestionAttempt(firstWrong, {
      isCorrect: false,
      selectedLabels: ['c'],
    });
    assert.equal(secondWrong.lapses, undefined);
    assert.equal(isKeepsForgetting(secondWrong), true);

    // Answering correctly once builds positive streak / almost, then getting it wrong counts as a lapse
    const firstRight = recordQuestionAttempt(undefined, {
      isCorrect: true,
      selectedLabels: ['a'],
    });
    assert.equal(firstRight.lapses, undefined);
    assert.equal(isKeepsForgetting(firstRight), false);

    const relapsed = recordQuestionAttempt(firstRight, {
      isCorrect: false,
      selectedLabels: ['b'],
      isRevision: true,
    });
    assert.equal(relapsed.lapses, 1);
    assert.equal(relapsed.revisedCount, 1);
    assert.equal(isKeepsForgetting(relapsed), true);
    assert.ok(getForgettingScore(relapsed) > getForgettingScore(firstWrong));
  });

  it('tracks revisedCount across weighted revision attempts and clears forgetting once mastered', () => {
    let entry = recordQuestionAttempt(undefined, {
      isCorrect: false,
      selectedLabels: ['b'],
      isRevision: true,
    });
    assert.equal(entry.revisedCount, 1);

    entry = recordQuestionAttempt(entry, {
      isCorrect: true,
      selectedLabels: ['a'],
      weight: 0.5,
      isRevision: true,
    });
    assert.equal(entry.revisedCount, 2);

    // Recover all the way to 'knows'
    for (let i = 0; i < 4; i += 1) {
      entry = recordQuestionAttempt(entry, {
        isCorrect: true,
        selectedLabels: ['a'],
        isRevision: true,
      });
    }
    assert.equal(entry.revisedCount, 6);
    assert.equal(isKeepsForgetting(entry), false);
  });

  it('preserves lapses and revisedCount across forcedState, flag updates, and normalization', () => {
    const initial = recordQuestionAttempt(
      recordQuestionAttempt(undefined, { isCorrect: true, selectedLabels: ['a'] }),
      { isCorrect: false, selectedLabels: ['b'], isRevision: true },
    );

    const withFlag = setQuestionFlag(initial, 'amber');
    assert.equal(withFlag?.lapses, 1);
    assert.equal(withFlag?.revisedCount, 1);

    const withForced = setQuestionForcedState(withFlag, 'almost');
    assert.equal(withForced?.lapses, 1);
    assert.equal(withForced?.revisedCount, 1);

    const clearedFlag = setQuestionFlag(withForced, undefined);
    assert.equal(clearedFlag?.lapses, 1);
    assert.equal(clearedFlag?.revisedCount, 1);

    const normalized = normalizeQuestionStats(clearedFlag);
    assert.equal(normalized?.lapses, 1);
    assert.equal(normalized?.revisedCount, 1);

    const sanitized = normalizeQuestionStats({
      ...clearedFlag,
      lapses: -2,
      revisedCount: 0,
    });
    assert.equal(sanitized?.lapses, undefined);
    assert.equal(sanitized?.revisedCount, undefined);
  });

  it('computes single-subject and combined knowledge & flag summaries accurately', () => {
    const bioMastered = recordQuestionAttempt(
      recordQuestionAttempt(
        recordQuestionAttempt(undefined, { isCorrect: true, selectedLabels: ['a'] }),
        { isCorrect: true, selectedLabels: ['a'] },
      ),
      { isCorrect: true, selectedLabels: ['a'] },
    );
    const bioRelapsed = recordQuestionAttempt(
      recordQuestionAttempt(undefined, { isCorrect: true, selectedLabels: ['a'] }),
      { isCorrect: false, selectedLabels: ['b'], isRevision: true },
    );
    const chemWrongTwice = recordQuestionAttempt(
      recordQuestionAttempt(undefined, { isCorrect: false, selectedLabels: ['b'], isRevision: true }),
      { isCorrect: false, selectedLabels: ['c'], isRevision: true },
    );

    const stats: AllStats = {
      Biology: {
        BIO_1: setQuestionFlag(bioMastered, 'blue')!,
        BIO_2: setQuestionFlag(bioRelapsed, 'amber')!,
      },
      Chemistry: {
        CHEM_1: setQuestionFlag(chemWrongTwice, 'blue')!,
      },
    };

    const bioSummary = getKnowledgeSummary(datasets.Biology, stats.Biology);
    assert.equal(bioSummary.knowsCount, 1);
    assert.equal(bioSummary.doesntKnowCount + bioSummary.almostCount, 1);
    assert.equal(bioSummary.keepsForgettingCount, 1);
    assert.equal(bioSummary.overallRevisedCount, 1);

    const combined = getCombinedKnowledgeSummary(datasets, stats);
    assert.equal(combined.total, 7);
    assert.equal(combined.knowsCount, 1);
    assert.equal(combined.revisionCount, 2);
    assert.equal(combined.keepsForgettingCount, 2);
    assert.equal(combined.overallRevisedCount, 3);

    const combinedFlags = getCombinedFlagSummary(datasets, stats);
    assert.deepEqual(
      combinedFlags.map((item) => [item.color, item.count]),
      [
        ['amber', 1],
        ['blue', 2],
      ],
    );
  });
});

describe('revisionUtils pool, spaced repetition & adaptive selection', () => {
  it('makes and parses composite revision keys safely', () => {
    const key = makeRevisionKey('Chemistry', 'CHEM_12');
    assert.equal(key, 'Chemistry:CHEM_12');
    assert.deepEqual(parseRevisionKey(key), { subject: 'Chemistry', questionId: 'CHEM_12' });
    assert.equal(parseRevisionKey('Physics:1'), null);
    assert.equal(parseRevisionKey('badkey'), null);
  });

  it('builds single-subject and all-subjects pools with pinned question support', () => {
    const wrongOnce = recordQuestionAttempt(undefined, { isCorrect: false, selectedLabels: ['b'] });
    const mastered = recordQuestionAttempt(
      recordQuestionAttempt(
        recordQuestionAttempt(undefined, { isCorrect: true, selectedLabels: ['a'] }),
        { isCorrect: true, selectedLabels: ['a'] },
      ),
      { isCorrect: true, selectedLabels: ['a'] },
    );

    const stats: AllStats = {
      Biology: {
        BIO_1: wrongOnce,
        BIO_2: mastered,
      },
      Chemistry: {
        CHEM_1: setQuestionFlag(mastered, 'teal')!,
        CHEM_2: wrongOnce,
      },
    };

    const bioOnly = buildRevisionPool(
      datasets,
      stats,
      'Biology',
      false,
      { includeUnknown: true, flagColors: [] },
    );
    assert.deepEqual(
      bioOnly.map((item) => item.key),
      ['Biology:BIO_1'],
    );

    const bioPinned = buildRevisionPool(
      datasets,
      stats,
      'Biology',
      false,
      { includeUnknown: true, flagColors: [] },
      'Biology:BIO_2',
    );
    assert.deepEqual(
      bioPinned.map((item) => item.key),
      ['Biology:BIO_1', 'Biology:BIO_2'],
    );

    const allSubjects = buildRevisionPool(
      datasets,
      stats,
      'Biology',
      true,
      { includeUnknown: true, flagColors: ['teal'] },
    );
    assert.deepEqual(
      allSubjects.map((item) => item.key),
      ['Biology:BIO_1', 'Chemistry:CHEM_1', 'Chemistry:CHEM_2'],
    );

    assert.deepEqual(
      filterRevisionPoolByRange(allSubjects, 2, 3).map((item) => item.key),
      ['Chemistry:CHEM_2'],
    );
  });

  it('schedules incorrect retries after 2 or 3 other questions and clears on demand', () => {
    const q2 = scheduleIncorrectRetry([], 'Biology:BIO_1', 5, 10, () => 0.1);
    assert.deepEqual(q2, [{ key: 'Biology:BIO_1', dueAtStep: 8 }]); // step 5 + 1 + 2

    const q3 = scheduleIncorrectRetry(q2, 'Biology:BIO_1', 5, 10, () => 0.9);
    assert.deepEqual(q3, [{ key: 'Biology:BIO_1', dueAtStep: 9 }]); // step 5 + 1 + 3 (deduped)

    // Clamps gap when pool has only 2 questions
    const qTiny = scheduleIncorrectRetry([], 'Biology:BIO_1', 5, 2, () => 0.9);
    assert.deepEqual(qTiny, [{ key: 'Biology:BIO_1', dueAtStep: 7 }]);

    // Pool of 1 needs no requeue
    assert.deepEqual(scheduleIncorrectRetry(q3, 'Biology:BIO_1', 5, 1, () => 0.1), []);
    assert.deepEqual(clearRetryFromQueue(q3, 'Biology:BIO_1'), []);
  });

  it('prioritizes due retries and weights keeps-forgetting questions higher in adaptive mode', () => {
    const mastered = recordQuestionAttempt(
      recordQuestionAttempt(
        recordQuestionAttempt(undefined, { isCorrect: true, selectedLabels: ['a'] }),
        { isCorrect: true, selectedLabels: ['a'] },
      ),
      { isCorrect: true, selectedLabels: ['a'] },
    );
    const forgetting = recordQuestionAttempt(
      recordQuestionAttempt(
        recordQuestionAttempt(undefined, { isCorrect: true, selectedLabels: ['a'] }),
        { isCorrect: false, selectedLabels: ['b'], isRevision: true },
      ),
      { isCorrect: false, selectedLabels: ['c'], isRevision: true },
    );

    const stats: AllStats = {
      Biology: {
        BIO_1: forgetting,
        BIO_2: setQuestionFlag(mastered, 'blue')!,
        BIO_3: setQuestionFlag(mastered, 'blue')!,
      },
      Chemistry: {},
    };

    const pool = buildRevisionPool(datasets, stats, 'Biology', false, {
      includeUnknown: true,
      flagColors: ['blue'],
    });
    assert.equal(pool.length, 3);

    // Due retry item is surfaced immediately once nextStep reaches dueAtStep
    const pickedDue = pickNextRevisionKey({
      pool,
      stats,
      currentKey: 'Biology:BIO_2',
      adaptive: true,
      queue: [{ key: 'Biology:BIO_1', dueAtStep: 4 }],
      nextStep: 4,
      randomFn: () => 0.99,
    });
    assert.equal(pickedDue, 'Biology:BIO_1');

    // Weight comparison favors forgetting question strongly over mastered one
    assert.ok(
      getAdaptiveQuestionWeight(forgetting, undefined, 10) >
        getAdaptiveQuestionWeight(mastered, undefined, 10) * 5,
    );

    // Recency cooldown lowers weight cleanly
    assert.ok(
      getAdaptiveQuestionWeight(forgetting, 9, 10) < getAdaptiveQuestionWeight(forgetting, 1, 10),
    );

    // In non-adaptive mode, due queue is ignored and selection avoids repeating currentKey
    const uniformPick = pickNextRevisionKey({
      pool,
      stats,
      currentKey: 'Biology:BIO_1',
      adaptive: false,
      queue: [{ key: 'Biology:BIO_3', dueAtStep: 1 }],
      nextStep: 4,
      randomFn: () => 0,
    });
    assert.equal(uniformPick, 'Biology:BIO_2');
  });

  it('hides unanswered and known items in revision history unless searched or matched by active filter', () => {
    const wrongOnce = recordQuestionAttempt(undefined, { isCorrect: false, selectedLabels: ['b'] });
    const almost = recordQuestionAttempt(undefined, { isCorrect: true, selectedLabels: ['a'] });
    const mastered = recordQuestionAttempt(almost, { isCorrect: true, selectedLabels: ['a'] });
    const blueMastered = setQuestionFlag(mastered, 'blue')!;
    const blueUnanswered = setQuestionFlag(undefined, 'blue')!;
    const defaultFilter = { includeUnknown: true, flagColors: [] };

    // Hides unanswered & knows when not searching
    assert.equal(
      shouldShowHistoryItemInRevision({
        questionStats: undefined,
        revisionFilter: defaultFilter,
        hasSearchQuery: false,
      }),
      false,
    );
    assert.equal(
      shouldShowHistoryItemInRevision({
        questionStats: mastered,
        revisionFilter: defaultFilter,
        hasSearchQuery: false,
      }),
      false,
    );
    assert.equal(
      shouldShowHistoryItemInRevision({
        questionStats: wrongOnce,
        revisionFilter: defaultFilter,
        hasSearchQuery: false,
      }),
      true,
    );
    assert.equal(
      shouldShowHistoryItemInRevision({
        questionStats: almost,
        revisionFilter: defaultFilter,
        hasSearchQuery: false,
      }),
      true,
    );

    // All practice sort orders in revision mode hide unanswered & knows unless searching
    for (const sort of ['ascending', 'descending', 'least-known', 'most-known'] as const) {
      assert.equal(
        shouldShowHistoryItemInRevision({ questionStats: undefined, hasSearchQuery: false }),
        false,
        `expected unanswered hidden for sort ${sort}`,
      );
      assert.equal(
        shouldShowHistoryItemInRevision({ questionStats: mastered, hasSearchQuery: false }),
        false,
        `expected mastered hidden for sort ${sort}`,
      );
      assert.equal(
        shouldShowHistoryItemInRevision({ questionStats: undefined, hasSearchQuery: true }),
        true,
      );
      assert.equal(
        shouldShowHistoryItemInRevision({ questionStats: mastered, hasSearchQuery: true }),
        true,
      );
    }

    // filterAndSortHistoryEntries filters to revision items only and applies all 4 sort orders
    const dataset: Record<Subject, Question[]> = {
      Biology: [
        makeQuestion('BIO_1', 'Biology'),
        makeQuestion('BIO_2', 'Biology'),
        makeQuestion('BIO_3', 'Biology'),
        makeQuestion('BIO_4', 'Biology'),
      ],
      Chemistry: [],
    };
    const stats: AllStats = {
      Biology: {
        BIO_1: mastered,
        BIO_2: wrongOnce,
        BIO_3: almost,
      },
      Chemistry: {},
    };
    const baseEntries = buildBaseHistoryEntries(dataset, 'Biology', false);
    const getSortedIds = (sort: 'ascending' | 'descending' | 'least-known' | 'most-known') =>
      filterAndSortHistoryEntries({
        baseEntries,
        stats,
        searchQuery: '',
        sort,
        isRevisionMode: true,
        revisionFilter: defaultFilter,
      }).map((entry) => entry.question.id);

    assert.deepEqual(getSortedIds('ascending'), ['BIO_2', 'BIO_3']);
    assert.deepEqual(getSortedIds('descending'), ['BIO_3', 'BIO_2']);
    assert.deepEqual(getSortedIds('least-known'), ['BIO_2', 'BIO_3']);
    assert.deepEqual(getSortedIds('most-known'), ['BIO_3', 'BIO_2']);

    // Flagged revision sources surface matching flagged questions across sort orders
    assert.equal(
      shouldShowHistoryItemInRevision({
        questionStats: blueMastered,
        revisionFilter: { includeUnknown: false, flagColors: ['blue'] },
        hasSearchQuery: false,
      }),
      true,
    );
    assert.equal(
      shouldShowHistoryItemInRevision({
        questionStats: blueUnanswered,
        revisionFilter: { includeUnknown: false, flagColors: ['blue'] },
        hasSearchQuery: false,
      }),
      true,
    );
  });

  it('switches the unknown (arrows) toggle ON when deselecting the sole active flag if unknown items exist', () => {
    // Selecting the first flag automatically turns off includeUnknown
    assert.deepEqual(
      toggleRevisionFlagColorFilter({ includeUnknown: true, flagColors: [] }, 'blue', 4),
      { includeUnknown: false, flagColors: ['blue'] },
    );

    // Adding a second flag preserves includeUnknown (both when false and when manually re-enabled)
    assert.deepEqual(
      toggleRevisionFlagColorFilter({ includeUnknown: false, flagColors: ['blue'] }, 'amber', 4),
      { includeUnknown: false, flagColors: ['blue', 'amber'] },
    );
    assert.deepEqual(
      toggleRevisionFlagColorFilter({ includeUnknown: true, flagColors: ['blue'] }, 'amber', 4),
      { includeUnknown: true, flagColors: ['blue', 'amber'] },
    );

    assert.deepEqual(
      toggleRevisionFlagColorFilter({ includeUnknown: false, flagColors: ['blue'] }, 'blue', 4),
      { includeUnknown: true, flagColors: [] },
    );

    // Keeps blocking deselection when there are zero unknown revision items
    assert.equal(
      toggleRevisionFlagColorFilter({ includeUnknown: false, flagColors: ['blue'] }, 'blue', 0),
      null,
    );

    // Normal multi-flag deselection leaves includeUnknown unchanged
    assert.deepEqual(
      toggleRevisionFlagColorFilter(
        { includeUnknown: false, flagColors: ['blue', 'amber'] },
        'blue',
        4,
      ),
      { includeUnknown: false, flagColors: ['amber'] },
    );
  });
});

describe('revision storage preferences', () => {
  beforeEach(() => {
    memoryStorage.clear();
    Object.defineProperty(globalThis, 'localStorage', {
      value: memoryStorage,
      configurable: true,
      writable: true,
    });
  });

  it('persists revisionAllSubjects (default false) and revisionAdaptive (default true)', () => {
    assert.equal(loadStoredRevisionAllSubjects(), false);
    assert.equal(loadStoredRevisionAdaptive(), true);

    saveStoredRevisionAllSubjects(true);
    saveStoredRevisionAdaptive(false);

    assert.equal(memoryStorage.getItem(REVISION_ALL_SUBJECTS_STORAGE_KEY), 'true');
    assert.equal(memoryStorage.getItem(REVISION_ADAPTIVE_STORAGE_KEY), 'false');
    assert.equal(loadStoredRevisionAllSubjects(), true);
    assert.equal(loadStoredRevisionAdaptive(), false);
  });
});
