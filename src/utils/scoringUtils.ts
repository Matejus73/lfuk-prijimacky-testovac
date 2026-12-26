import { FLAG_SORT_ORDER, getFlagColorLabel, isValidQuestionFlag } from '../constants/flags.ts';
import type {
  AllStats,
  AnswerResult,
  ForcedKnowledgeState,
  KnowledgeState,
  PracticeFlagFilter,
  Question,
  QuestionFlag,
  QuestionFlagColor,
  QuestionStats,
  StatsByQuestion,
  Subject,
} from '../types.ts';
import { roundStat } from './questionUtils.ts';

export const INITIAL_MASTERY = 0.35;
export const ALPHA_CORRECT = 0.48;
export const ALPHA_INCORRECT = 0.50;
export const INCORRECT_MIN_WEIGHT = 0.5;
export const KNOWS_THRESHOLD = 0.80;
export const ALMOST_THRESHOLD = 0.40;

export interface KnowledgeSummary {
  total: number;
  knowsCount: number;
  almostCount: number;
  doesntKnowCount: number;
  unansweredCount: number;
  answeredCount: number;
  revisionCount: number;
  totalAttempts: number;
  averageMasteryPercentage: number;
  keepsForgettingCount: number;
  overallRevisedCount: number;
}

export interface FlagSummaryItem {
  color: QuestionFlagColor;
  label: string;
  count: number;
}

export interface RevisionFilterOptions {
  includeUnknown: boolean;
  flagColors: QuestionFlagColor[];
}

export const EMPTY_PRACTICE_FLAG_FILTER: PracticeFlagFilter = {
  anyFlagged: false,
  flagColors: [],
};

export const isPracticeFlagFilterActive = (filter?: PracticeFlagFilter): boolean =>
  Boolean(filter && (filter.anyFlagged || filter.flagColors.length > 0));

export const matchesPracticeFlagFilter = (
  questionStats: QuestionStats | undefined,
  filter?: PracticeFlagFilter,
): boolean => {
  if (!isPracticeFlagFilterActive(filter)) {
    return true;
  }
  const flag = questionStats?.flag;
  if (!flag || flag === 'gray') {
    return false;
  }
  if (filter?.anyFlagged) {
    return true;
  }
  return Boolean(filter?.flagColors.includes(flag));
};

export const togglePracticeAnyFlaggedFilter = (
  current: PracticeFlagFilter,
  usedColors: QuestionFlagColor[] = [],
): PracticeFlagFilter => {
  const allSelected =
    current.anyFlagged ||
    (usedColors.length > 0 && usedColors.every((color) => current.flagColors.includes(color)));
  return allSelected ? EMPTY_PRACTICE_FLAG_FILTER : { anyFlagged: true, flagColors: [] };
};

export const togglePracticeFlagColorFilter = (
  current: PracticeFlagFilter,
  color: QuestionFlagColor,
  usedColors: QuestionFlagColor[] = [],
): PracticeFlagFilter => {
  const baseColors = current.anyFlagged ? usedColors : current.flagColors;
  const exists = baseColors.includes(color);
  const nextColors = exists
    ? baseColors.filter((item) => item !== color)
    : [...baseColors, color];
  return {
    anyFlagged: false,
    flagColors: nextColors,
  };
};

export const resolvePracticeFlagFilterForSubject = (
  filter: PracticeFlagFilter,
  statsByQuestion: StatsByQuestion | undefined,
): PracticeFlagFilter => {
  if (!isPracticeFlagFilterActive(filter)) {
    return EMPTY_PRACTICE_FLAG_FILTER;
  }
  const usedColors = new Set<QuestionFlagColor>();
  for (const entry of Object.values(statsByQuestion ?? {})) {
    if (entry.flag && entry.flag !== 'gray') {
      usedColors.add(entry.flag);
    }
  }
  if (filter.anyFlagged) {
    return usedColors.size > 0 ? { anyFlagged: true, flagColors: [] } : EMPTY_PRACTICE_FLAG_FILTER;
  }
  const nextColors = filter.flagColors.filter((color) => usedColors.has(color));
  return nextColors.length > 0
    ? { anyFlagged: false, flagColors: nextColors }
    : EMPTY_PRACTICE_FLAG_FILTER;
};

export const resolvePracticeFlagFilterForScope = (
  filter: PracticeFlagFilter,
  stats: AllStats,
  currentSubject: Subject,
  includeAllSubjects: boolean,
): PracticeFlagFilter => {
  if (!isPracticeFlagFilterActive(filter)) {
    return EMPTY_PRACTICE_FLAG_FILTER;
  }
  const subjectsToCheck: Subject[] = includeAllSubjects ? ['Biology', 'Chemistry'] : [currentSubject];
  const usedColors = new Set<QuestionFlagColor>();
  for (const subject of subjectsToCheck) {
    for (const entry of Object.values(stats[subject] ?? {})) {
      if (entry.flag && entry.flag !== 'gray') {
        usedColors.add(entry.flag);
      }
    }
  }
  if (filter.anyFlagged) {
    return usedColors.size > 0 ? { anyFlagged: true, flagColors: [] } : EMPTY_PRACTICE_FLAG_FILTER;
  }
  const nextColors = filter.flagColors.filter((color) => usedColors.has(color));
  return nextColors.length > 0
    ? { anyFlagged: false, flagColors: nextColors }
    : EMPTY_PRACTICE_FLAG_FILTER;
};

export const clampMastery = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.min(Math.max(value, 0), 1);
  return Math.round(clamped * 10000) / 10000;
};

export const getRealKnowledgeState = (questionStats?: QuestionStats): KnowledgeState => {
  if (!questionStats || questionStats.attempts <= 0) {
    return 'unanswered';
  }
  if (questionStats.mastery >= KNOWS_THRESHOLD) {
    return 'knows';
  }
  if (questionStats.mastery >= ALMOST_THRESHOLD) {
    return 'almost';
  }
  return 'doesnt-know';
};

export const getKnowledgeState = (questionStats?: QuestionStats): KnowledgeState => {
  if (questionStats?.forcedState) {
    return questionStats.forcedState;
  }
  return getRealKnowledgeState(questionStats);
};

export const getKnowledgeLabel = (state: KnowledgeState): string => {
  switch (state) {
    case 'knows':
      return 'Knows';
    case 'almost':
      return 'Almost knows';
    case 'doesnt-know':
      return 'Doesn\'t know';
    case 'unanswered':
      return 'Never answered';
  }
};

export const getMasteryPercentage = (questionStats?: QuestionStats): number => {
  if (!questionStats || questionStats.attempts <= 0) return 0;
  return Math.round(clampMastery(questionStats.mastery) * 100);
};

export const needsRevision = (questionStats?: QuestionStats): boolean => {
  const state = getKnowledgeState(questionStats);
  return state === 'doesnt-know' || state === 'almost';
};

export const isKeepsForgetting = (questionStats?: QuestionStats): boolean => {
  if (!questionStats || questionStats.attempts <= 0) return false;
  if (getKnowledgeState(questionStats) === 'knows') return false;
  if ((questionStats.lapses ?? 0) >= 1) return true;
  if (
    questionStats.correct > 0 &&
    questionStats.incorrect > 0 &&
    questionStats.lastResult === 'incorrect'
  ) {
    return true;
  }
  return (
    questionStats.attempts >= 2 &&
    questionStats.incorrect >= 1 &&
    clampMastery(questionStats.mastery) < ALMOST_THRESHOLD
  );
};

export const getForgettingScore = (questionStats?: QuestionStats): number => {
  if (!questionStats || questionStats.attempts <= 0) return 0;
  const lapses = questionStats.lapses ?? 0;
  const errorRatio = questionStats.incorrect / Math.max(questionStats.attempts, 1);
  const negativeStreakPenalty = questionStats.streak < 0 ? Math.abs(questionStats.streak) * 0.4 : 0;
  return (
    lapses * 2 +
    errorRatio * 2 +
    (isKeepsForgetting(questionStats) ? 1.5 : 0) +
    negativeStreakPenalty
  );
};

export const matchesRevisionFilter = (
  questionStats: QuestionStats | undefined,
  options: RevisionFilterOptions,
): boolean => {
  if (options.includeUnknown && needsRevision(questionStats)) {
    return true;
  }
  const flag = questionStats?.flag;
  return Boolean(flag && flag !== 'gray' && options.flagColors.includes(flag));
};

export const getRevisionQuestions = (
  questions: Question[],
  statsByQuestion: StatsByQuestion | undefined,
  options: RevisionFilterOptions,
): Question[] =>
  questions.filter((question) => matchesRevisionFilter(statsByQuestion?.[question.id], options));

export const setQuestionForcedState = (
  previous: QuestionStats | undefined,
  forcedState: ForcedKnowledgeState | undefined,
): QuestionStats | undefined => {
  if (!forcedState) {
    if (!previous) return undefined;
    const { forcedState: _removed, ...rest } = previous;
    if (
      rest.attempts <= 0 &&
      rest.correct === 0 &&
      rest.incorrect === 0 &&
      !rest.lastResult &&
      rest.lastAnswer.length === 0 &&
      !rest.flag &&
      !rest.lapses &&
      !rest.revisedCount
    ) {
      return undefined;
    }
    return rest;
  }

  const lapses = previous?.lapses && previous.lapses > 0 ? Math.round(previous.lapses) : 0;
  const revisedCount =
    previous?.revisedCount && previous.revisedCount > 0 ? Math.round(previous.revisedCount) : 0;

  return {
    correct: previous?.correct ?? 0,
    incorrect: previous?.incorrect ?? 0,
    attempts: previous?.attempts ?? 0,
    streak: previous?.streak ?? 0,
    mastery: previous?.mastery ?? 0,
    lastAnswer: previous?.lastAnswer ? [...previous.lastAnswer] : [],
    ...(previous?.lastResult ? { lastResult: previous.lastResult } : {}),
    forcedState,
    ...(previous?.flag ? { flag: previous.flag } : {}),
    ...(lapses > 0 ? { lapses } : {}),
    ...(revisedCount > 0 ? { revisedCount } : {}),
  };
};

export const setQuestionFlag = (
  previous: QuestionStats | undefined,
  flag: QuestionFlag | undefined,
): QuestionStats | undefined => {
  if (!flag) {
    if (!previous) return undefined;
    const { flag: _removed, ...rest } = previous;
    if (
      rest.attempts <= 0 &&
      rest.correct === 0 &&
      rest.incorrect === 0 &&
      !rest.lastResult &&
      rest.lastAnswer.length === 0 &&
      !rest.forcedState &&
      !rest.lapses &&
      !rest.revisedCount
    ) {
      return undefined;
    }
    return rest;
  }

  const lapses = previous?.lapses && previous.lapses > 0 ? Math.round(previous.lapses) : 0;
  const revisedCount =
    previous?.revisedCount && previous.revisedCount > 0 ? Math.round(previous.revisedCount) : 0;

  return {
    correct: previous?.correct ?? 0,
    incorrect: previous?.incorrect ?? 0,
    attempts: previous?.attempts ?? 0,
    streak: previous?.streak ?? 0,
    mastery: previous?.mastery ?? 0,
    lastAnswer: previous?.lastAnswer ? [...previous.lastAnswer] : [],
    ...(previous?.lastResult ? { lastResult: previous.lastResult } : {}),
    ...(previous?.forcedState ? { forcedState: previous.forcedState } : {}),
    flag,
    ...(lapses > 0 ? { lapses } : {}),
    ...(revisedCount > 0 ? { revisedCount } : {}),
  };
};

export const recordQuestionAttempt = (
  previous: QuestionStats | undefined,
  params: {
    isCorrect: boolean;
    selectedLabels: string[];
    weight?: number;
    isRevision?: boolean;
  },
): QuestionStats => {
  const rawWeight = params.weight;
  const weight = Number.isFinite(rawWeight) ? Math.min(Math.max(rawWeight as number, 0), 1) : 1;
  const prevAttempts = previous?.attempts ?? 0;
  const baseMastery = prevAttempts > 0 ? clampMastery(previous?.mastery ?? INITIAL_MASTERY) : INITIAL_MASTERY;

  const effectiveAlpha = params.isCorrect
    ? ALPHA_CORRECT * weight
    : ALPHA_INCORRECT * (INCORRECT_MIN_WEIGHT + (1 - INCORRECT_MIN_WEIGHT) * weight);

  const nextMastery = clampMastery(
    params.isCorrect
      ? (1 - effectiveAlpha) * baseMastery + effectiveAlpha
      : (1 - effectiveAlpha) * baseMastery,
  );

  const prevStreak = previous?.streak ?? 0;
  const nextStreak = params.isCorrect
    ? prevStreak > 0
      ? prevStreak + 1
      : 1
    : prevStreak < 0
      ? prevStreak - 1
      : -1;

  const prevRealState = getRealKnowledgeState(previous);
  const didLapse =
    !params.isCorrect &&
    prevAttempts > 0 &&
    (prevStreak > 0 || prevRealState === 'knows' || prevRealState === 'almost');
  const prevLapses = previous?.lapses && previous.lapses > 0 ? Math.round(previous.lapses) : 0;
  const nextLapses = prevLapses + (didLapse ? 1 : 0);

  const prevRevised =
    previous?.revisedCount && previous.revisedCount > 0 ? Math.round(previous.revisedCount) : 0;
  const nextRevisedCount = prevRevised + (params.isRevision ? 1 : 0);

  return {
    correct: roundStat((previous?.correct ?? 0) + (params.isCorrect ? weight : 0)),
    incorrect: roundStat((previous?.incorrect ?? 0) + (params.isCorrect ? 0 : weight)),
    attempts: prevAttempts + 1,
    streak: nextStreak,
    mastery: nextMastery,
    lastAnswer: [...params.selectedLabels],
    lastResult: params.isCorrect ? 'correct' : 'incorrect',
    ...(previous?.forcedState ? { forcedState: previous.forcedState } : {}),
    ...(previous?.flag ? { flag: previous.flag } : {}),
    ...(nextLapses > 0 ? { lapses: nextLapses } : {}),
    ...(nextRevisedCount > 0 ? { revisedCount: nextRevisedCount } : {}),
  };
};

const isValidAnswerResult = (value: unknown): value is AnswerResult =>
  value === 'correct' || value === 'incorrect' || value === 'unanswered';

const isValidForcedState = (value: unknown): value is ForcedKnowledgeState =>
  value === 'knows' || value === 'almost' || value === 'doesnt-know';

export const normalizeQuestionStats = (raw: unknown): QuestionStats | undefined => {
  if (!raw || typeof raw !== 'object') return undefined;
  const record = raw as Partial<QuestionStats>;

  const correct =
    typeof record.correct === 'number' && Number.isFinite(record.correct) && record.correct >= 0
      ? roundStat(record.correct)
      : 0;
  const incorrect =
    typeof record.incorrect === 'number' && Number.isFinite(record.incorrect) && record.incorrect >= 0
      ? roundStat(record.incorrect)
      : 0;
  const lastAnswer = Array.isArray(record.lastAnswer)
    ? record.lastAnswer.filter((item): item is string => typeof item === 'string')
    : [];
  const lastResult = isValidAnswerResult(record.lastResult) ? record.lastResult : undefined;
  const forcedState = isValidForcedState(record.forcedState) ? record.forcedState : undefined;
  const rawFlag =
    (record.flag as unknown) === 'orange' || (record.flag as unknown) === 'yellow'
      ? 'amber'
      : record.flag;
  const flag = isValidQuestionFlag(rawFlag) ? rawFlag : undefined;
  const lapses =
    typeof record.lapses === 'number' && Number.isFinite(record.lapses) && record.lapses > 0
      ? Math.round(record.lapses)
      : 0;
  const revisedCount =
    typeof record.revisedCount === 'number' &&
    Number.isFinite(record.revisedCount) &&
    record.revisedCount > 0
      ? Math.round(record.revisedCount)
      : 0;

  if (
    typeof record.attempts === 'number' &&
    Number.isFinite(record.attempts) &&
    record.attempts >= 0 &&
    typeof record.mastery === 'number' &&
    Number.isFinite(record.mastery)
  ) {
    const attempts = Math.round(record.attempts);
    const streak =
      typeof record.streak === 'number' && Number.isFinite(record.streak)
        ? Math.round(record.streak)
        : 0;

    return {
      correct,
      incorrect,
      attempts,
      streak,
      mastery: attempts > 0 ? clampMastery(record.mastery) : 0,
      lastAnswer,
      ...(lastResult ? { lastResult } : {}),
      ...(forcedState ? { forcedState } : {}),
      ...(flag ? { flag } : {}),
      ...(lapses > 0 ? { lapses } : {}),
      ...(revisedCount > 0 ? { revisedCount } : {}),
    };
  }

  // Migrate legacy stats entries that predate attempts / streak / mastery
  if (
    lastResult === 'unanswered' ||
    (correct === 0 && incorrect === 0 && lastResult !== 'correct' && lastResult !== 'incorrect')
  ) {
    return {
      correct: 0,
      incorrect: 0,
      attempts: 0,
      streak: 0,
      mastery: 0,
      lastAnswer,
      ...(lastResult ? { lastResult } : {}),
      ...(forcedState ? { forcedState } : {}),
      ...(flag ? { flag } : {}),
      ...(lapses > 0 ? { lapses } : {}),
      ...(revisedCount > 0 ? { revisedCount } : {}),
    };
  }

  const attempts = Math.max(1, Math.round(correct + incorrect));
  const base = (correct + INITIAL_MASTERY) / (correct + incorrect + 1);
  const bias = lastResult === 'correct' ? 0.04 : -0.08;
  const mastery = clampMastery(Math.min(0.98, Math.max(0.05, base + bias)));
  const streak = lastResult === 'correct' ? 1 : lastResult === 'incorrect' ? -1 : 0;

  return {
    correct,
    incorrect,
    attempts,
    streak,
    mastery,
    lastAnswer,
    ...(lastResult ? { lastResult } : {}),
    ...(forcedState ? { forcedState } : {}),
    ...(flag ? { flag } : {}),
    ...(lapses > 0 ? { lapses } : {}),
    ...(revisedCount > 0 ? { revisedCount } : {}),
  };
};

const KNOWLEDGE_TIER_ORDER: Record<ForcedKnowledgeState, number> = {
  'doesnt-know': 0,
  almost: 1,
  knows: 2,
};

export const getFlagSummary = (
  questions: Question[],
  statsByQuestion: StatsByQuestion | undefined,
): FlagSummaryItem[] => {
  const counts = new Map<QuestionFlagColor, number>();
  for (const question of questions) {
    const flag = statsByQuestion?.[question.id]?.flag;
    if (flag && flag !== 'gray') {
      counts.set(flag, (counts.get(flag) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .sort(([leftColor], [rightColor]) => FLAG_SORT_ORDER[leftColor] - FLAG_SORT_ORDER[rightColor])
    .map(([color, count]) => ({
      color,
      label: getFlagColorLabel(color),
      count,
    }));
};

export const getCombinedFlagSummary = (
  datasets: Record<Subject, Question[]>,
  stats: AllStats,
): FlagSummaryItem[] => {
  const counts = new Map<QuestionFlagColor, number>();
  for (const subject of ['Biology', 'Chemistry'] as const) {
    for (const question of datasets[subject]) {
      const flag = stats[subject]?.[question.id]?.flag;
      if (flag && flag !== 'gray') {
        counts.set(flag, (counts.get(flag) ?? 0) + 1);
      }
    }
  }

  return Array.from(counts.entries())
    .sort(([leftColor], [rightColor]) => FLAG_SORT_ORDER[leftColor] - FLAG_SORT_ORDER[rightColor])
    .map(([color, count]) => ({
      color,
      label: getFlagColorLabel(color),
      count,
    }));
};

export const compareByKnowledge = (
  leftStats: QuestionStats | undefined,
  rightStats: QuestionStats | undefined,
  leftIndex: number,
  rightIndex: number,
  direction: 'least-known' | 'most-known',
): number => {
  const leftState = getKnowledgeState(leftStats);
  const rightState = getKnowledgeState(rightStats);
  const leftCategorized = leftState !== 'unanswered';
  const rightCategorized = rightState !== 'unanswered';

  // Keep categorized/answered questions ranked ahead of unseen ones so struggling/mastered items surface first
  if (leftCategorized !== rightCategorized) {
    return leftCategorized ? -1 : 1;
  }
  if (leftState === 'unanswered' || rightState === 'unanswered') {
    return leftIndex - rightIndex;
  }

  const tierDiff =
    direction === 'least-known'
      ? KNOWLEDGE_TIER_ORDER[leftState] - KNOWLEDGE_TIER_ORDER[rightState]
      : KNOWLEDGE_TIER_ORDER[rightState] - KNOWLEDGE_TIER_ORDER[leftState];
  if (tierDiff !== 0) {
    return tierDiff;
  }

  const leftMastery = (leftStats?.attempts ?? 0) > 0 ? clampMastery(leftStats?.mastery ?? 0) : 0;
  const rightMastery = (rightStats?.attempts ?? 0) > 0 ? clampMastery(rightStats?.mastery ?? 0) : 0;
  const masteryDiff =
    direction === 'least-known' ? leftMastery - rightMastery : rightMastery - leftMastery;
  if (Math.abs(masteryDiff) > 1e-6) {
    return masteryDiff;
  }

  const leftStreak = leftStats?.streak ?? 0;
  const rightStreak = rightStats?.streak ?? 0;
  const streakDiff =
    direction === 'least-known' ? leftStreak - rightStreak : rightStreak - leftStreak;
  if (streakDiff !== 0) {
    return streakDiff;
  }

  const attemptsDiff = (rightStats?.attempts ?? 0) - (leftStats?.attempts ?? 0);
  if (attemptsDiff !== 0) {
    return attemptsDiff;
  }

  return leftIndex - rightIndex;
};

const summarizeSubjectKnowledge = (
  questions: Question[],
  statsByQuestion: StatsByQuestion | undefined,
): {
  summary: KnowledgeSummary;
  realAnsweredCount: number;
  masterySum: number;
} => {
  let knowsCount = 0;
  let almostCount = 0;
  let doesntKnowCount = 0;
  let unansweredCount = 0;
  let totalAttempts = 0;
  let realAnsweredCount = 0;
  let masterySum = 0;
  let keepsForgettingCount = 0;
  let overallRevisedCount = 0;

  for (const question of questions) {
    const qStats = statsByQuestion?.[question.id];
    const state = getKnowledgeState(qStats);
    switch (state) {
      case 'knows':
        knowsCount += 1;
        break;
      case 'almost':
        almostCount += 1;
        break;
      case 'doesnt-know':
        doesntKnowCount += 1;
        break;
      case 'unanswered':
        unansweredCount += 1;
        break;
    }
    if ((qStats?.attempts ?? 0) > 0) {
      realAnsweredCount += 1;
      masterySum += clampMastery(qStats?.mastery ?? 0);
    }
    if (isKeepsForgetting(qStats)) {
      keepsForgettingCount += 1;
    }
    overallRevisedCount += qStats?.revisedCount ?? 0;
    totalAttempts += qStats?.attempts ?? 0;
  }

  const answeredCount = knowsCount + almostCount + doesntKnowCount;
  const revisionCount = doesntKnowCount + almostCount;
  const averageMasteryPercentage =
    realAnsweredCount > 0 ? Math.round((masterySum / realAnsweredCount) * 100) : 0;

  return {
    summary: {
      total: questions.length,
      knowsCount,
      almostCount,
      doesntKnowCount,
      unansweredCount,
      answeredCount,
      revisionCount,
      totalAttempts,
      averageMasteryPercentage,
      keepsForgettingCount,
      overallRevisedCount,
    },
    realAnsweredCount,
    masterySum,
  };
};

export const getKnowledgeSummary = (
  questions: Question[],
  statsByQuestion: StatsByQuestion | undefined,
): KnowledgeSummary => summarizeSubjectKnowledge(questions, statsByQuestion).summary;

export const getCombinedKnowledgeSummary = (
  datasets: Record<Subject, Question[]>,
  stats: AllStats,
): KnowledgeSummary => {
  const bio = summarizeSubjectKnowledge(datasets.Biology, stats.Biology);
  const chem = summarizeSubjectKnowledge(datasets.Chemistry, stats.Chemistry);
  const realAnsweredCount = bio.realAnsweredCount + chem.realAnsweredCount;
  const masterySum = bio.masterySum + chem.masterySum;

  return {
    total: bio.summary.total + chem.summary.total,
    knowsCount: bio.summary.knowsCount + chem.summary.knowsCount,
    almostCount: bio.summary.almostCount + chem.summary.almostCount,
    doesntKnowCount: bio.summary.doesntKnowCount + chem.summary.doesntKnowCount,
    unansweredCount: bio.summary.unansweredCount + chem.summary.unansweredCount,
    answeredCount: bio.summary.answeredCount + chem.summary.answeredCount,
    revisionCount: bio.summary.revisionCount + chem.summary.revisionCount,
    totalAttempts: bio.summary.totalAttempts + chem.summary.totalAttempts,
    averageMasteryPercentage:
      realAnsweredCount > 0 ? Math.round((masterySum / realAnsweredCount) * 100) : 0,
    keepsForgettingCount: bio.summary.keepsForgettingCount + chem.summary.keepsForgettingCount,
    overallRevisedCount: bio.summary.overallRevisedCount + chem.summary.overallRevisedCount,
  };
};
