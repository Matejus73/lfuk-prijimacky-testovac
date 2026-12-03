import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { PRACTICE_ALL_SUBJECTS_STORAGE_KEY } from '../src/constants/storage.ts';
import type { AllStats, Question, Subject } from '../src/types.ts';
import {
  buildBaseHistoryEntries,
  filterAndSortHistoryEntries,
  getPracticeRandomCandidates,
  pickAdjacentPracticeEntry,
  pickRandomPracticeCandidate,
} from '../src/utils/historyUtils.ts';
import {
  EMPTY_PRACTICE_FLAG_FILTER,
  recordQuestionAttempt,
  resolvePracticeFlagFilterForScope,
  setQuestionFlag,
  togglePracticeAnyFlaggedFilter,
  togglePracticeFlagColorFilter,
} from '../src/utils/scoringUtils.ts';
import {
  loadStoredPracticeAllSubjects,
  saveStoredPracticeAllSubjects,
} from '../src/utils/storageUtils.ts';

const makeQuestion = (id: string, subject: Subject, text?: string): Question => ({
  id,
  subject,
  question: text ?? `Question ${id}?`,
  options: [
    { label: 'a', text: 'Option A', is_correct: true },
    { label: 'b', text: 'Option B', is_correct: false },
    { label: 'c', text: 'Option C', is_correct: false },
    { label: 'd', text: 'Option D', is_correct: false },
  ],
});

const datasets: Record<Subject, Question[]> = {
  Biology: [
    makeQuestion('BIO_1', 'Biology', 'Mitochondria function'),
    makeQuestion('BIO_2', 'Biology', 'Cell membrane lipids'),
    makeQuestion('BIO_3', 'Biology', 'DNA replication'),
  ],
  Chemistry: [
    makeQuestion('CHEM_1', 'Chemistry', 'Acids and bases'),
    makeQuestion('CHEM_2', 'Chemistry', 'Periodic lipids trend'),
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

describe('historyUtils practice ordering & all subjects', () => {
  it('interleaves Biology and Chemistry as 1bio, 1chem, 2bio, 2chem in All subjects ascending order', () => {
    const allEntries = buildBaseHistoryEntries(datasets, 'Biology', true);
    assert.deepEqual(
      allEntries.map((entry) => entry.key),
      [
        'Biology:BIO_1',
        'Chemistry:CHEM_1',
        'Biology:BIO_2',
        'Chemistry:CHEM_2',
        'Biology:BIO_3',
      ],
    );

    const bioOnlyEntries = buildBaseHistoryEntries(datasets, 'Biology', false);
    assert.deepEqual(
      bioOnlyEntries.map((entry) => entry.key),
      ['Biology:BIO_1', 'Biology:BIO_2', 'Biology:BIO_3'],
    );
  });

  it('picks next and prev practice questions strictly from the current history order', () => {
    const wrong = recordQuestionAttempt(undefined, { isCorrect: false, selectedLabels: ['b'] });
    const right = recordQuestionAttempt(
      recordQuestionAttempt(undefined, { isCorrect: true, selectedLabels: ['a'] }),
      { isCorrect: true, selectedLabels: ['a'] },
    );

    const stats: AllStats = {
      Biology: {
        BIO_1: setQuestionFlag(right, 'green')!,
        BIO_3: wrong,
      },
      Chemistry: {
        CHEM_2: setQuestionFlag(wrong, 'red')!,
      },
    };

    const baseAll = buildBaseHistoryEntries(datasets, 'Biology', true);

    // Ascending interleaved sequence
    const asc = filterAndSortHistoryEntries({
      baseEntries: baseAll,
      stats,
      searchQuery: '',
      sort: 'ascending',
      isRevisionMode: false,
    });
    assert.equal(pickAdjacentPracticeEntry(asc, 'Biology:BIO_1', 'next')?.key, 'Chemistry:CHEM_1');
    assert.equal(pickAdjacentPracticeEntry(asc, 'Chemistry:CHEM_1', 'next')?.key, 'Biology:BIO_2');
    assert.equal(pickAdjacentPracticeEntry(asc, 'Chemistry:CHEM_1', 'prev')?.key, 'Biology:BIO_1');
    assert.equal(pickAdjacentPracticeEntry(asc, 'Biology:BIO_1', 'prev'), null);
    assert.equal(pickAdjacentPracticeEntry(asc, 'Biology:BIO_3', 'next'), null);

    // Descending reverses the interleaved order
    const desc = filterAndSortHistoryEntries({
      baseEntries: baseAll,
      stats,
      searchQuery: '',
      sort: 'descending',
      isRevisionMode: false,
    });
    assert.deepEqual(
      desc.map((entry) => entry.key),
      [
        'Biology:BIO_3',
        'Chemistry:CHEM_2',
        'Biology:BIO_2',
        'Chemistry:CHEM_1',
        'Biology:BIO_1',
      ],
    );
    assert.equal(pickAdjacentPracticeEntry(desc, 'Biology:BIO_3', 'next')?.key, 'Chemistry:CHEM_2');

    // Least-known surfaces doesnt-know items first in interleaved tiebreak order
    const leastKnown = filterAndSortHistoryEntries({
      baseEntries: baseAll,
      stats,
      searchQuery: '',
      sort: 'least-known',
      isRevisionMode: false,
    });
    assert.equal(leastKnown[0]?.key, 'Chemistry:CHEM_2');
    assert.equal(leastKnown[1]?.key, 'Biology:BIO_3');
    assert.equal(
      pickAdjacentPracticeEntry(leastKnown, 'Chemistry:CHEM_2', 'next')?.key,
      'Biology:BIO_3',
    );

    // Flag filter excludes non-matching entries across both history and navigation
    const flagRedOnly = filterAndSortHistoryEntries({
      baseEntries: baseAll,
      stats,
      searchQuery: '',
      sort: 'ascending',
      isRevisionMode: false,
      practiceFlagFilter: { anyFlagged: false, flagColors: ['red'] },
    });
    assert.deepEqual(
      flagRedOnly.map((entry) => entry.key),
      ['Chemistry:CHEM_2'],
    );
    assert.equal(pickAdjacentPracticeEntry(flagRedOnly, 'Biology:BIO_1', 'next')?.key, 'Chemistry:CHEM_2');
    assert.equal(pickAdjacentPracticeEntry(flagRedOnly, 'Chemistry:CHEM_2', 'next'), null);

    const anyFlagDesc = filterAndSortHistoryEntries({
      baseEntries: baseAll,
      stats,
      searchQuery: '',
      sort: 'descending',
      isRevisionMode: false,
      practiceFlagFilter: { anyFlagged: true, flagColors: [] },
    });
    assert.deepEqual(
      anyFlagDesc.map((entry) => entry.key),
      ['Chemistry:CHEM_2', 'Biology:BIO_1'],
    );

    // Search filters list and Next jumps to first match when current question is outside search
    const searched = filterAndSortHistoryEntries({
      baseEntries: baseAll,
      stats,
      searchQuery: 'lipids',
      sort: 'ascending',
      isRevisionMode: false,
    });
    assert.deepEqual(
      searched.map((entry) => entry.key),
      ['Biology:BIO_2', 'Chemistry:CHEM_2'],
    );
    assert.equal(pickAdjacentPracticeEntry(searched, 'Biology:BIO_1', 'next')?.key, 'Biology:BIO_2');
    assert.equal(
      pickAdjacentPracticeEntry(searched, 'Biology:BIO_2', 'next')?.key,
      'Chemistry:CHEM_2',
    );
  });

  it('picks random practice questions from either one subject or all subjects', () => {
    const singleCandidates = getPracticeRandomCandidates({
      questions: datasets,
      currentSubject: 'Biology',
      includeAllSubjects: false,
      rangeStart: 1,
      rangeEnd: 3,
      currentKey: 'Biology:BIO_2',
    });
    assert.deepEqual(
      singleCandidates.map((item) => item.key),
      ['Biology:BIO_1', 'Biology:BIO_3'],
    );

    const allCandidates = getPracticeRandomCandidates({
      questions: datasets,
      currentSubject: 'Biology',
      includeAllSubjects: true,
      rangeStart: 1,
      rangeEnd: 1,
      currentKey: 'Biology:BIO_1',
    });
    assert.deepEqual(
      allCandidates.map((item) => item.key),
      ['Chemistry:CHEM_1'],
    );
    assert.equal(pickRandomPracticeCandidate(allCandidates, () => 0)?.key, 'Chemistry:CHEM_1');

    const fullAllCandidates = getPracticeRandomCandidates({
      questions: datasets,
      currentSubject: 'Biology',
      includeAllSubjects: true,
      rangeStart: 1,
      rangeEnd: 3,
      currentKey: 'Chemistry:CHEM_1',
    });
    assert.deepEqual(
      fullAllCandidates.map((item) => item.key),
      ['Biology:BIO_1', 'Biology:BIO_2', 'Biology:BIO_3', 'Chemistry:CHEM_2'],
    );

    const stats: AllStats = {
      Biology: {
        BIO_1: setQuestionFlag(undefined, 'green')!,
      },
      Chemistry: {
        CHEM_2: setQuestionFlag(undefined, 'red')!,
      },
    };
    const filteredRandom = getPracticeRandomCandidates({
      questions: datasets,
      currentSubject: 'Biology',
      includeAllSubjects: true,
      rangeStart: 1,
      rangeEnd: 3,
      currentKey: 'Biology:BIO_3',
      stats,
      flagFilter: { anyFlagged: true, flagColors: [] },
    });
    assert.deepEqual(
      filteredRandom.map((item) => item.key),
      ['Biology:BIO_1', 'Chemistry:CHEM_2'],
    );
  });

  it('resolves practice flag filters safely across single and combined scopes', () => {
    const stats: AllStats = {
      Biology: {},
      Chemistry: {
        CHEM_1: setQuestionFlag(undefined, 'red')!,
      },
    };

    assert.deepEqual(
      resolvePracticeFlagFilterForScope({ anyFlagged: false, flagColors: ['red'] }, stats, 'Biology', true),
      { anyFlagged: false, flagColors: ['red'] },
    );
    assert.deepEqual(
      resolvePracticeFlagFilterForScope({ anyFlagged: false, flagColors: ['red'] }, stats, 'Biology', false),
      EMPTY_PRACTICE_FLAG_FILTER,
    );

    const usedColors = ['red', 'amber', 'green'] as const;
    const allSelected = togglePracticeAnyFlaggedFilter(EMPTY_PRACTICE_FLAG_FILTER, [...usedColors]);
    assert.deepEqual(allSelected, { anyFlagged: true, flagColors: [] });
    assert.deepEqual(togglePracticeAnyFlaggedFilter(allSelected, [...usedColors]), EMPTY_PRACTICE_FLAG_FILTER);

    // Deselecting one colour from "all flags" keeps the remaining colours selected
    const withoutRed = togglePracticeFlagColorFilter(allSelected, 'red', [...usedColors]);
    assert.deepEqual(withoutRed, { anyFlagged: false, flagColors: ['amber', 'green'] });

    // Selecting the remaining colour means all colours are selected, so clicking "all flags" clears all
    const allExplicit = togglePracticeFlagColorFilter(withoutRed, 'red', [...usedColors]);
    assert.deepEqual(allExplicit, { anyFlagged: false, flagColors: ['amber', 'green', 'red'] });
    assert.deepEqual(togglePracticeAnyFlaggedFilter(allExplicit, [...usedColors]), EMPTY_PRACTICE_FLAG_FILTER);
  });
});

describe('practiceAllSubjects persistence', () => {
  beforeEach(() => {
    memoryStorage.clear();
    Object.defineProperty(globalThis, 'localStorage', {
      value: memoryStorage,
      configurable: true,
      writable: true,
    });
  });

  it('persists practiceAllSubjects with false default', () => {
    assert.equal(loadStoredPracticeAllSubjects(), false);
    saveStoredPracticeAllSubjects(true);
    assert.equal(memoryStorage.getItem(PRACTICE_ALL_SUBJECTS_STORAGE_KEY), 'true');
    assert.equal(loadStoredPracticeAllSubjects(), true);
  });
});
