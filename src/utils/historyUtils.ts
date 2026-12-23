import type { AllStats, HistorySort, PracticeFlagFilter, Question, Subject } from '../types.ts';
import { getQuestionStats } from './questionUtils.ts';
import { makeRevisionKey, shouldShowHistoryItemInRevision } from './revisionUtils.ts';
import {
  compareByKnowledge,
  isPracticeFlagFilterActive,
  matchesPracticeFlagFilter,
  type RevisionFilterOptions,
} from './scoringUtils.ts';

export interface HistoryEntry {
  key: string;
  subject: Subject;
  question: Question;
  index: number;
  combinedOrder: number;
}

export interface PracticeRandomCandidate {
  key: string;
  subject: Subject;
  index: number;
  question: Question;
}

const searchTextCache = new WeakMap<Question, string>();

export const getQuestionSearchText = (question: Question): string => {
  let cached = searchTextCache.get(question);
  if (cached === undefined) {
    cached = `${question.id} ${question.question}`.toLocaleLowerCase();
    searchTextCache.set(question, cached);
  }
  return cached;
};

export const buildBaseHistoryEntries = (
  questions: Record<Subject, Question[]>,
  currentSubject: Subject,
  includeAllSubjects: boolean,
): HistoryEntry[] => {
  const entries: HistoryEntry[] = [];
  let combinedOrder = 0;

  if (includeAllSubjects) {
    const bioQuestions = questions.Biology;
    const chemQuestions = questions.Chemistry;
    const maxLen = Math.max(bioQuestions.length, chemQuestions.length);

    for (let index = 0; index < maxLen; index += 1) {
      if (index < bioQuestions.length) {
        const question = bioQuestions[index];
        entries.push({
          key: makeRevisionKey('Biology', question.id),
          subject: 'Biology',
          question,
          index,
          combinedOrder,
        });
        combinedOrder += 1;
      }
      if (index < chemQuestions.length) {
        const question = chemQuestions[index];
        entries.push({
          key: makeRevisionKey('Chemistry', question.id),
          subject: 'Chemistry',
          question,
          index,
          combinedOrder,
        });
        combinedOrder += 1;
      }
    }

    return entries;
  }

  const subjectQuestions = questions[currentSubject];
  for (let index = 0; index < subjectQuestions.length; index += 1) {
    const question = subjectQuestions[index];
    entries.push({
      key: makeRevisionKey(currentSubject, question.id),
      subject: currentSubject,
      question,
      index,
      combinedOrder,
    });
    combinedOrder += 1;
  }

  return entries;
};

export const filterAndSortHistoryEntries = ({
  baseEntries,
  stats,
  searchQuery,
  sort,
  isRevisionMode,
  revisionFilter,
  practiceFlagFilter,
}: {
  baseEntries: HistoryEntry[];
  stats: AllStats;
  searchQuery: string;
  sort: HistorySort;
  isRevisionMode: boolean;
  revisionFilter?: RevisionFilterOptions;
  practiceFlagFilter?: PracticeFlagFilter;
}): HistoryEntry[] => {
  const normalizedSearch = searchQuery.trim().toLocaleLowerCase();
  let matched = normalizedSearch
    ? baseEntries.filter((entry) =>
        getQuestionSearchText(entry.question).includes(normalizedSearch),
      )
    : baseEntries;

  if (isRevisionMode && !normalizedSearch) {
    matched = matched.filter((entry) =>
      shouldShowHistoryItemInRevision({
        questionStats: getQuestionStats(stats, entry.subject, entry.question.id),
        revisionFilter,
        hasSearchQuery: false,
      }),
    );
  } else if (!isRevisionMode && isPracticeFlagFilterActive(practiceFlagFilter)) {
    matched = matched.filter((entry) =>
      matchesPracticeFlagFilter(
        getQuestionStats(stats, entry.subject, entry.question.id),
        practiceFlagFilter,
      ),
    );
  }

  if (sort === 'ascending') {
    return matched;
  }
  if (sort === 'descending') {
    return [...matched].reverse();
  }

  const knowledgeDirection = sort === 'most-known' ? 'most-known' : 'least-known';
  return [...matched].sort((left, right) =>
    compareByKnowledge(
      getQuestionStats(stats, left.subject, left.question.id),
      getQuestionStats(stats, right.subject, right.question.id),
      left.combinedOrder,
      right.combinedOrder,
      knowledgeDirection,
    ),
  );
};

export const pickAdjacentPracticeEntry = (
  entries: HistoryEntry[],
  currentKey: string,
  direction: 'next' | 'prev',
): HistoryEntry | null => {
  if (entries.length === 0) return null;
  const currentIndex = entries.findIndex((entry) => entry.key === currentKey);
  if (direction === 'next') {
    if (currentIndex === -1) {
      return entries[0] ?? null;
    }
    return entries[currentIndex + 1] ?? null;
  }
  if (currentIndex <= 0) {
    return null;
  }
  return entries[currentIndex - 1] ?? null;
};

export const getPracticeRandomCandidates = ({
  questions,
  currentSubject,
  includeAllSubjects,
  rangeStart,
  rangeEnd,
  currentKey,
  stats,
  flagFilter,
}: {
  questions: Record<Subject, Question[]>;
  currentSubject: Subject;
  includeAllSubjects: boolean;
  rangeStart: number;
  rangeEnd: number;
  currentKey?: string;
  stats?: AllStats;
  flagFilter?: PracticeFlagFilter;
}): PracticeRandomCandidate[] => {
  const subjects: Subject[] = includeAllSubjects ? ['Biology', 'Chemistry'] : [currentSubject];
  const candidates: PracticeRandomCandidate[] = [];
  const startIdx = Math.max(Math.round(rangeStart) - 1, 0);
  const endIdx = Math.max(Math.round(rangeEnd) - 1, startIdx);

  for (const subject of subjects) {
    const subjectQuestions = questions[subject];
    const clampedEnd = Math.min(endIdx, subjectQuestions.length - 1);
    for (let index = startIdx; index <= clampedEnd; index += 1) {
      const question = subjectQuestions[index];
      const key = makeRevisionKey(subject, question.id);
      if (currentKey && key === currentKey) continue;
      if (
        stats &&
        isPracticeFlagFilterActive(flagFilter) &&
        !matchesPracticeFlagFilter(getQuestionStats(stats, subject, question.id), flagFilter)
      ) {
        continue;
      }
      candidates.push({ key, subject, index, question });
    }
  }

  return candidates;
};

export const pickRandomPracticeCandidate = (
  candidates: PracticeRandomCandidate[],
  randomFn: () => number = Math.random,
  excludeKey?: string,
): PracticeRandomCandidate | null => {
  const pool = excludeKey
    ? candidates.filter((candidate) => candidate.key !== excludeKey)
    : candidates;
  if (pool.length === 0) return null;
  const pickedIndex = Math.min(
    pool.length - 1,
    Math.max(0, Math.floor(randomFn() * pool.length)),
  );
  return pool[pickedIndex] ?? null;
};
