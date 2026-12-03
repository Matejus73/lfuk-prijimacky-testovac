import { ALL_FLAG_COLOR_OPTIONS, FLAG_SORT_ORDER, getFlagColorLabel } from '../constants/flags.ts';
import type {
  AllStats,
  Option,
  Question,
  QuestionFlagColor,
  QuestionStats,
  StatsByQuestion,
  Subject,
  SubjectTestBreakdown,
  SubjectTestConfig,
  TestConfig,
  TestHistorySummary,
  TestPreset,
  TestQuestionFilter,
  TestQuestionGrade,
  TestQuestionItem,
  TestResultRecord,
  TestSession,
} from '../types.ts';
import { shuffle } from './questionUtils.ts';
import {
  getKnowledgeState,
  isKeepsForgetting,
  needsRevision,
  recordQuestionAttempt,
} from './scoringUtils.ts';

export const DEFAULT_SUBJECT_TEST_COUNT = 100;
export const DEFAULT_TEST_DURATION_MINUTES = 180;
export const MIN_TEST_DURATION_MINUTES = 1;
export const MAX_TEST_DURATION_MINUTES = 600;
export const TEST_OPTIONS_PER_QUESTION = 4;
export const LFUK_SUBJECT_WEIGHT_PCT = 42;
export const LFUK_TOTAL_WEIGHT_PCT = 84;

const SUBJECTS: Subject[] = ['Biology', 'Chemistry'];
const VALID_FLAG_COLOR_SET = new Set<string>(
  ALL_FLAG_COLOR_OPTIONS.map((option) => option.value),
);

export const DEFAULT_TEST_QUESTION_FILTER: TestQuestionFilter = {
  known: true,
  unknown: true,
  unanswered: true,
  keepsForgetting: false,
  flagColors: [],
};

export const createDefaultTestQuestionFilter = (): TestQuestionFilter => ({
  ...DEFAULT_TEST_QUESTION_FILTER,
  flagColors: [],
});

export type LegacyTestConfigInput = Partial<TestConfig> & {
  revisionOnly?: boolean;
};

const normalizeFlagColors = (colors: unknown): QuestionFlagColor[] => {
  if (!Array.isArray(colors)) return [];
  const seen = new Set<QuestionFlagColor>();
  for (const item of colors) {
    if (typeof item === 'string' && VALID_FLAG_COLOR_SET.has(item)) {
      seen.add(item as QuestionFlagColor);
    }
  }
  return Array.from(seen).sort((a, b) => FLAG_SORT_ORDER[a] - FLAG_SORT_ORDER[b]);
};

export const normalizeTestQuestionFilter = (
  raw?: Partial<TestQuestionFilter>,
  legacyRevisionOnly?: boolean,
): TestQuestionFilter => {
  if (!raw && legacyRevisionOnly) {
    return {
      known: false,
      unknown: true,
      unanswered: false,
      keepsForgetting: false,
      flagColors: [],
    };
  }
  if (!raw || typeof raw !== 'object') {
    return createDefaultTestQuestionFilter();
  }
  return {
    known: typeof raw.known === 'boolean' ? raw.known : true,
    unknown: typeof raw.unknown === 'boolean' ? raw.unknown : true,
    unanswered: typeof raw.unanswered === 'boolean' ? raw.unanswered : true,
    keepsForgetting: typeof raw.keepsForgetting === 'boolean' ? raw.keepsForgetting : false,
    flagColors: normalizeFlagColors(raw.flagColors),
  };
};

export const areTestQuestionFiltersEqual = (
  a: TestQuestionFilter,
  b: TestQuestionFilter,
): boolean => {
  if (
    a.known !== b.known ||
    a.unknown !== b.unknown ||
    a.unanswered !== b.unanswered ||
    a.keepsForgetting !== b.keepsForgetting
  ) {
    return false;
  }
  const aColors = normalizeFlagColors(a.flagColors);
  const bColors = normalizeFlagColors(b.flagColors);
  if (aColors.length !== bColors.length) return false;
  return aColors.every((color, idx) => color === bColors[idx]);
};

export const isDefaultTestQuestionFilter = (filter: TestQuestionFilter): boolean =>
  areTestQuestionFiltersEqual(filter, DEFAULT_TEST_QUESTION_FILTER);

export const matchesTestQuestionFilter = (
  questionStats: QuestionStats | undefined,
  filter: TestQuestionFilter,
): boolean => {
  const state = getKnowledgeState(questionStats);
  if (filter.known && state === 'knows') return true;
  if (filter.unknown && (state === 'almost' || state === 'doesnt-know')) return true;
  if (filter.unanswered && state === 'unanswered') return true;
  if (filter.keepsForgetting && isKeepsForgetting(questionStats)) return true;
  const flag = questionStats?.flag;
  return Boolean(flag && flag !== 'gray' && filter.flagColors.includes(flag));
};

const resolveConfigQuestionFilter = (config: LegacyTestConfigInput): TestQuestionFilter =>
  normalizeTestQuestionFilter(config.questionFilter, config.revisionOnly);

const clampInt = (value: number, min: number, max: number): number => {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(Math.round(value), min), max);
};

export const normalizeSubjectTestConfig = (
  raw: Partial<SubjectTestConfig> | undefined,
  totalAvailable: number,
  defaultCount = DEFAULT_SUBJECT_TEST_COUNT,
): SubjectTestConfig => {
  const safeTotal = Math.max(totalAvailable, 0);
  if (safeTotal === 0) {
    return { count: 0, rangeStart: 1, rangeEnd: 1 };
  }

  const rangeStart = clampInt(raw?.rangeStart ?? 1, 1, safeTotal);
  const rangeEnd = clampInt(raw?.rangeEnd ?? safeTotal, rangeStart, safeTotal);
  const rangeSize = rangeEnd - rangeStart + 1;
  const fallbackCount = Math.min(defaultCount, rangeSize);
  const count = clampInt(raw?.count ?? fallbackCount, 0, rangeSize);

  return {
    count,
    rangeStart,
    rangeEnd,
  };
};

export const createDefaultTestConfig = (
  questionCounts: Record<Subject, number>,
): TestConfig => ({
  Biology: normalizeSubjectTestConfig(undefined, questionCounts.Biology),
  Chemistry: normalizeSubjectTestConfig(undefined, questionCounts.Chemistry),
  timerEnabled: true,
  durationMinutes: DEFAULT_TEST_DURATION_MINUTES,
  questionFilter: createDefaultTestQuestionFilter(),
});

export const createDefaultCustomTestConfig = (
  questionCounts: Record<Subject, number>,
): TestConfig => ({
  Biology: normalizeSubjectTestConfig(
    { count: 20, rangeStart: 1, rangeEnd: questionCounts.Biology },
    questionCounts.Biology,
  ),
  Chemistry: normalizeSubjectTestConfig(
    { count: 20, rangeStart: 1, rangeEnd: questionCounts.Chemistry },
    questionCounts.Chemistry,
  ),
  timerEnabled: true,
  durationMinutes: 30,
  questionFilter: createDefaultTestQuestionFilter(),
});

export const normalizeTestConfig = (
  raw: LegacyTestConfigInput | undefined,
  questionCounts: Record<Subject, number>,
): TestConfig => {
  const timerEnabled = typeof raw?.timerEnabled === 'boolean' ? raw.timerEnabled : true;
  const durationMinutes = clampInt(
    raw?.durationMinutes ?? DEFAULT_TEST_DURATION_MINUTES,
    MIN_TEST_DURATION_MINUTES,
    MAX_TEST_DURATION_MINUTES,
  );
  const questionFilter = normalizeTestQuestionFilter(raw?.questionFilter, raw?.revisionOnly);

  return {
    Biology: normalizeSubjectTestConfig(raw?.Biology, questionCounts.Biology),
    Chemistry: normalizeSubjectTestConfig(raw?.Chemistry, questionCounts.Chemistry),
    timerEnabled,
    durationMinutes,
    questionFilter,
  };
};

export const areTestConfigsEqual = (a: TestConfig, b: TestConfig): boolean =>
  a.Biology.count === b.Biology.count &&
  a.Biology.rangeStart === b.Biology.rangeStart &&
  a.Biology.rangeEnd === b.Biology.rangeEnd &&
  a.Chemistry.count === b.Chemistry.count &&
  a.Chemistry.rangeStart === b.Chemistry.rangeStart &&
  a.Chemistry.rangeEnd === b.Chemistry.rangeEnd &&
  a.timerEnabled === b.timerEnabled &&
  a.durationMinutes === b.durationMinutes &&
  areTestQuestionFiltersEqual(
    resolveConfigQuestionFilter(a),
    resolveConfigQuestionFilter(b),
  );

export interface SubjectTestConfigDiff {
  count: boolean;
  rangeStart: boolean;
  rangeEnd: boolean;
  any: boolean;
}

export interface TestConfigDiff {
  hasChanges: boolean;
  Biology: SubjectTestConfigDiff;
  Chemistry: SubjectTestConfigDiff;
  timerEnabled: boolean;
  durationMinutes: boolean;
  questionFilter: boolean;
}

export const getDefaultTestPresets = (
  questionCounts: Record<Subject, number>,
): TestPreset[] => [
  {
    id: 'real-exam',
    label: 'Real Exam',
    config: createDefaultTestConfig(questionCounts),
  },
  {
    id: 'custom',
    label: 'Custom',
    config: createDefaultCustomTestConfig(questionCounts),
  },
];

export const isRealExamConfig = (
  config: TestConfig,
  questionCounts?: Record<Subject, number>,
): boolean => {
  const filter = resolveConfigQuestionFilter(config);
  const bioMatches =
    config.Biology.count === DEFAULT_SUBJECT_TEST_COUNT &&
    config.Biology.rangeStart === 1 &&
    (questionCounts
      ? config.Biology.rangeEnd === questionCounts.Biology
      : config.Biology.rangeEnd >= DEFAULT_SUBJECT_TEST_COUNT);
  const chemMatches =
    config.Chemistry.count === DEFAULT_SUBJECT_TEST_COUNT &&
    config.Chemistry.rangeStart === 1 &&
    (questionCounts
      ? config.Chemistry.rangeEnd === questionCounts.Chemistry
      : config.Chemistry.rangeEnd >= DEFAULT_SUBJECT_TEST_COUNT);

  return (
    bioMatches &&
    chemMatches &&
    config.timerEnabled &&
    config.durationMinutes === DEFAULT_TEST_DURATION_MINUTES &&
    isDefaultTestQuestionFilter(filter)
  );
};

export const getTestConfigDiff = (current: TestConfig, base: TestConfig): TestConfigDiff => {
  const bioCount = current.Biology.count !== base.Biology.count;
  const bioStart = current.Biology.rangeStart !== base.Biology.rangeStart;
  const bioEnd = current.Biology.rangeEnd !== base.Biology.rangeEnd;
  const chemCount = current.Chemistry.count !== base.Chemistry.count;
  const chemStart = current.Chemistry.rangeStart !== base.Chemistry.rangeStart;
  const chemEnd = current.Chemistry.rangeEnd !== base.Chemistry.rangeEnd;
  const timerEnabled = current.timerEnabled !== base.timerEnabled;
  const durationMinutes =
    current.timerEnabled && current.durationMinutes !== base.durationMinutes;
  const questionFilter = !areTestQuestionFiltersEqual(
    resolveConfigQuestionFilter(current),
    resolveConfigQuestionFilter(base),
  );

  return {
    hasChanges: !areTestConfigsEqual(current, base),
    Biology: {
      count: bioCount,
      rangeStart: bioStart,
      rangeEnd: bioEnd,
      any: bioCount || bioStart || bioEnd,
    },
    Chemistry: {
      count: chemCount,
      rangeStart: chemStart,
      rangeEnd: chemEnd,
      any: chemCount || chemStart || chemEnd,
    },
    timerEnabled,
    durationMinutes,
    questionFilter,
  };
};

export const formatTestQuestionFilterSummary = (filter: TestQuestionFilter): string => {
  if (isDefaultTestQuestionFilter(filter)) return 'All';
  const labels: string[] = [];
  if (filter.known) labels.push('Known');
  if (filter.unknown) labels.push('Unknown');
  if (filter.unanswered) labels.push('Unanswered');
  if (filter.keepsForgetting) labels.push('Keeps forgetting');
  if (filter.flagColors.length === 1) {
    labels.push(`${getFlagColorLabel(filter.flagColors[0])} flag`);
  } else if (filter.flagColors.length > 1) {
    labels.push(`${filter.flagColors.length} flags`);
  }
  return labels.length > 0 ? labels.join(', ') : 'None';
};

export const formatTestPresetSummary = (config: TestConfig): string => {
  const bio = config.Biology.count;
  const chem = config.Chemistry.count;
  const countsPart =
    bio > 0 && chem > 0
      ? `${bio}+${chem}`
      : bio > 0
        ? `Bio ${bio}`
        : chem > 0
          ? `Chem ${chem}`
          : '0 Q';
  const parts = [countsPart];
  if (config.timerEnabled) {
    parts.push(formatMinutesLabel(config.durationMinutes));
  }
  const filter = resolveConfigQuestionFilter(config);
  if (!isDefaultTestQuestionFilter(filter)) {
    parts.push(formatTestQuestionFilterSummary(filter));
  }
  return parts.join(' · ');
};

export const countMatchingQuestionsInRange = (
  questions: Question[],
  statsByQuestion: StatsByQuestion | undefined,
  rangeStart: number,
  rangeEnd: number,
  filter: TestQuestionFilter,
): number => {
  if (questions.length === 0) return 0;
  const startIdx = Math.max(0, rangeStart - 1);
  const endIdx = Math.min(questions.length, rangeEnd);
  if (startIdx >= endIdx) return 0;
  if (isDefaultTestQuestionFilter(filter)) {
    return endIdx - startIdx;
  }
  let count = 0;
  for (let i = startIdx; i < endIdx; i += 1) {
    if (matchesTestQuestionFilter(statsByQuestion?.[questions[i].id], filter)) {
      count += 1;
    }
  }
  return count;
};

export const countRevisionQuestionsInRange = (
  questions: Question[],
  statsByQuestion: StatsByQuestion | undefined,
  rangeStart: number,
  rangeEnd: number,
): number => {
  if (questions.length === 0) return 0;
  const startIdx = Math.max(0, rangeStart - 1);
  const endIdx = Math.min(questions.length, rangeEnd);
  let count = 0;
  for (let i = startIdx; i < endIdx; i += 1) {
    if (needsRevision(statsByQuestion?.[questions[i].id])) {
      count += 1;
    }
  }
  return count;
};

/**
 * Picks 4 random options for real exam mode without forcing a correct answer,
 * matching LFUK rules where each question may have 0 to 4 correct answers.
 */
export const pickTestOptionLabels = (question: Question): string[] => {
  const targetCount = Math.min(TEST_OPTIONS_PER_QUESTION, question.options.length);
  if (targetCount === 0) return [];
  return shuffle(question.options)
    .slice(0, targetCount)
    .map((option) => option.label);
};

export const getTestItemDisplayedOptions = (
  question: Question | undefined,
  optionLabels: string[],
): Option[] => {
  if (!question) return [];
  const byLabel = new Map(question.options.map((option) => [option.label, option] as const));
  const resolved = optionLabels
    .map((label) => byLabel.get(label))
    .filter((option): option is Option => Boolean(option));
  return resolved.length > 0 ? resolved : question.options.slice(0, TEST_OPTIONS_PER_QUESTION);
};

const createSessionId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `test-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
};

export const createTestSession = (
  rawConfig: LegacyTestConfigInput,
  datasets: Record<Subject, Question[]>,
  statsOrNow?: AllStats | number,
  nowArg?: number,
): TestSession => {
  const stats = typeof statsOrNow === 'object' && statsOrNow !== null ? statsOrNow : undefined;
  const now = typeof statsOrNow === 'number' ? statsOrNow : (nowArg ?? Date.now());

  const config = normalizeTestConfig(rawConfig, {
    Biology: datasets.Biology.length,
    Chemistry: datasets.Chemistry.length,
  });

  const items: TestQuestionItem[] = [];
  const useQuestionFilter = !isDefaultTestQuestionFilter(config.questionFilter);

  for (const subject of SUBJECTS) {
    const subjectConfig = config[subject];
    if (subjectConfig.count <= 0) continue;

    let pool = datasets[subject]
      .slice(subjectConfig.rangeStart - 1, subjectConfig.rangeEnd)
      .map((question, offset) => ({
        question,
        bankNumber: subjectConfig.rangeStart + offset,
      }));

    if (useQuestionFilter) {
      pool = pool.filter((entry) =>
        matchesTestQuestionFilter(stats?.[subject]?.[entry.question.id], config.questionFilter),
      );
    }

    const chosen = shuffle(pool).slice(0, subjectConfig.count);
    for (const entry of chosen) {
      items.push({
        key: `${subject}:${entry.question.id}`,
        subject,
        questionId: entry.question.id,
        bankNumber: entry.bankNumber,
        optionLabels: pickTestOptionLabels(entry.question),
      });
    }
  }

  const mixedItems = shuffle(items);

  return {
    id: createSessionId(),
    config,
    items: mixedItems,
    startedAt: now,
    durationSeconds: config.timerEnabled ? config.durationMinutes * 60 : null,
    answers: {},
    confirmedNoneKeys: [],
    visitedKeys: mixedItems.length > 0 ? [mixedItems[0].key] : [],
    flaggedKeys: [],
    currentIndex: 0,
  };
};

export interface QuestionScoreResult {
  points: number;
  maxPoints: number;
  matchedOptions: number;
  isPerfect: boolean;
  correctLabels: string[];
}

/**
 * LFUK real Natural Sciences test scoring:
 * Each option (typically 4 per question):
 *   +1 for correctly marked or correctly unmarked
 *   -1 for incorrectly marked or incorrectly unmarked
 * Yields -4 to +4 points per 4-option question.
 */
export const scoreTestQuestion = (
  question: Question,
  optionLabels: string[],
  selectedLabels: string[],
): QuestionScoreResult => {
  const displayedOptions = getTestItemDisplayedOptions(question, optionLabels);
  const selectedSet = new Set(selectedLabels);
  const correctLabels: string[] = [];
  let matchedOptions = 0;

  for (const option of displayedOptions) {
    if (option.is_correct) {
      correctLabels.push(option.label);
    }
    const isSelected = selectedSet.has(option.label);
    if (isSelected === option.is_correct) {
      matchedOptions += 1;
    }
  }

  const maxPoints = displayedOptions.length;
  const mismatchedOptions = maxPoints - matchedOptions;
  const points = matchedOptions - mismatchedOptions;

  return {
    points,
    maxPoints,
    matchedOptions,
    isPerfect: points === maxPoints,
    correctLabels,
  };
};

export const isTestItemAnswered = (
  session: Pick<TestSession, 'answers' | 'confirmedNoneKeys'>,
  key: string,
): boolean => (session.answers[key]?.length ?? 0) > 0 || session.confirmedNoneKeys.includes(key);

export const gradeTestSession = (
  session: TestSession,
  datasets: Record<Subject, Question[]>,
  options: {
    elapsedSeconds: number;
    timedOut: boolean;
    completedAt?: string;
  },
): TestResultRecord => {
  const questionMaps: Record<Subject, Map<string, Question>> = {
    Biology: new Map(datasets.Biology.map((question) => [question.id, question] as const)),
    Chemistry: new Map(datasets.Chemistry.map((question) => [question.id, question] as const)),
  };

  const visitedSet = new Set(session.visitedKeys);
  const confirmedNoneSet = new Set(session.confirmedNoneKeys);
  const flaggedSet = new Set(session.flaggedKeys);
  const scoreDistribution: Record<string, number> = {
    '4': 0,
    '2': 0,
    '0': 0,
    '-2': 0,
    '-4': 0,
  };

  const grades: TestQuestionGrade[] = [];
  let totalPoints = 0;
  let maxPoints = 0;
  let perfectCount = 0;
  let visitedCount = 0;

  for (const item of session.items) {
    const question = questionMaps[item.subject].get(item.questionId);
    const rawSelected = session.answers[item.key] ?? [];
    const optionSet = new Set(item.optionLabels);
    const selectedLabels = rawSelected.filter((label) => optionSet.has(label));
    const wasAnswered = selectedLabels.length > 0 || confirmedNoneSet.has(item.key);
    const wasVisited = visitedSet.has(item.key) || wasAnswered;

    const score = question
      ? scoreTestQuestion(question, item.optionLabels, selectedLabels)
      : {
          points: 0,
          maxPoints: item.optionLabels.length,
          matchedOptions: 0,
          isPerfect: false,
          correctLabels: [],
        };

    totalPoints += score.points;
    maxPoints += score.maxPoints;
    if (score.isPerfect) perfectCount += 1;
    if (wasVisited) visitedCount += 1;

    const bucket = String(score.points);
    scoreDistribution[bucket] = (scoreDistribution[bucket] ?? 0) + 1;

    grades.push({
      key: item.key,
      subject: item.subject,
      questionId: item.questionId,
      bankNumber: item.bankNumber,
      optionLabels: [...item.optionLabels],
      selectedLabels,
      correctLabels: score.correctLabels,
      points: score.points,
      maxPoints: score.maxPoints,
      matchedOptions: score.matchedOptions,
      isPerfect: score.isPerfect,
      wasVisited,
      wasAnswered,
      wasFlagged: flaggedSet.has(item.key),
    });
  }

  const bySubject: Record<Subject, SubjectTestBreakdown | null> = {
    Biology: null,
    Chemistry: null,
  };

  for (const subject of SUBJECTS) {
    const subjectGrades = grades.filter((grade) => grade.subject === subject);
    if (subjectGrades.length === 0) continue;
    const subjPoints = subjectGrades.reduce((sum, grade) => sum + grade.points, 0);
    const subjMax = subjectGrades.reduce((sum, grade) => sum + grade.maxPoints, 0);
    const subjPerfect = subjectGrades.filter((grade) => grade.isPerfect).length;
    const subjVisited = subjectGrades.filter((grade) => grade.wasVisited).length;

    bySubject[subject] = {
      subject,
      points: subjPoints,
      maxPoints: subjMax,
      percentage: subjMax > 0 ? Math.round((subjPoints / subjMax) * 1000) / 10 : 0,
      perfectCount: subjPerfect,
      mistakeCount: subjectGrades.length - subjPerfect,
      totalQuestions: subjectGrades.length,
      visitedCount: subjVisited,
    };
  }

  const percentage = maxPoints > 0 ? Math.round((totalPoints / maxPoints) * 1000) / 10 : 0;

  return {
    id: session.id,
    completedAt: options.completedAt ?? new Date().toISOString(),
    config: session.config,
    elapsedSeconds: Math.max(0, Math.round(options.elapsedSeconds)),
    timedOut: options.timedOut,
    totalPoints,
    maxPoints,
    percentage,
    perfectCount,
    mistakeCount: grades.length - perfectCount,
    totalQuestions: grades.length,
    visitedCount,
    recordedToStatsCount: visitedCount,
    scoreDistribution,
    bySubject,
    grades,
  };
};

/**
 * Records visited/answered test questions into the overall practice mastery
 * statistics & history system. Unvisited questions are excluded from mastery
 * stats while still counted in the exam score.
 */
export const applyTestResultToStats = (
  previousStats: AllStats,
  result: TestResultRecord,
  datasets: Record<Subject, Question[]>,
): AllStats => {
  const questionMaps: Record<Subject, Map<string, Question>> = {
    Biology: new Map(datasets.Biology.map((question) => [question.id, question] as const)),
    Chemistry: new Map(datasets.Chemistry.map((question) => [question.id, question] as const)),
  };

  const nextStats: AllStats = {
    Biology: { ...previousStats.Biology },
    Chemistry: { ...previousStats.Chemistry },
  };

  for (const grade of result.grades) {
    if (!grade.wasVisited) continue;
    const question = questionMaps[grade.subject].get(grade.questionId);
    const totalOptionCount = question?.options.length || grade.optionLabels.length || 1;
    const weight = grade.optionLabels.length / totalOptionCount;
    const prevQuestionStats = nextStats[grade.subject][grade.questionId];

    nextStats[grade.subject][grade.questionId] = recordQuestionAttempt(prevQuestionStats, {
      isCorrect: grade.isPerfect,
      selectedLabels: grade.selectedLabels,
      weight,
    });
  }

  return nextStats;
};

export const getTestHistorySummary = (
  history: TestResultRecord[],
  questionCounts?: Record<Subject, number>,
): TestHistorySummary => {
  if (history.length === 0) {
    return {
      testCount: 0,
      averagePercentage: 0,
      bestPercentage: 0,
      realExamCount: 0,
      bestRealExamPercentage: null,
      latestPercentage: null,
      bySubjectAverage: {
        Biology: null,
        Chemistry: null,
      },
    };
  }

  let pctSum = 0;
  let best = Number.NEGATIVE_INFINITY;
  let realExamCount = 0;
  let bestRealExam = Number.NEGATIVE_INFINITY;
  const subjectSums: Record<Subject, { sum: number; count: number }> = {
    Biology: { sum: 0, count: 0 },
    Chemistry: { sum: 0, count: 0 },
  };

  for (const record of history) {
    pctSum += record.percentage;
    if (record.percentage > best) {
      best = record.percentage;
    }
    if (isRealExamConfig(record.config, questionCounts)) {
      realExamCount += 1;
      if (record.percentage > bestRealExam) {
        bestRealExam = record.percentage;
      }
    }
    for (const subject of SUBJECTS) {
      const breakdown = record.bySubject[subject];
      if (breakdown && breakdown.totalQuestions > 0) {
        subjectSums[subject].sum += breakdown.percentage;
        subjectSums[subject].count += 1;
      }
    }
  }

  return {
    testCount: history.length,
    averagePercentage: Math.round((pctSum / history.length) * 10) / 10,
    bestPercentage: Math.round(best * 10) / 10,
    realExamCount,
    bestRealExamPercentage:
      realExamCount > 0 ? Math.round(bestRealExam * 10) / 10 : null,
    latestPercentage: history[0]?.percentage ?? null,
    bySubjectAverage: {
      Biology:
        subjectSums.Biology.count > 0
          ? Math.round((subjectSums.Biology.sum / subjectSums.Biology.count) * 10) / 10
          : null,
      Chemistry:
        subjectSums.Chemistry.count > 0
          ? Math.round((subjectSums.Chemistry.sum / subjectSums.Chemistry.count) * 10) / 10
          : null,
    },
  };
};

export const getLfukWeightedScore = (
  result: TestResultRecord,
): {
  bioWeightPct: number | null;
  chemWeightPct: number | null;
  totalWeightPct: number | null;
} => {
  const bio = result.bySubject.Biology;
  const chem = result.bySubject.Chemistry;

  const bioWeightPct =
    bio && bio.maxPoints > 0
      ? Math.round(Math.max(0, bio.points / bio.maxPoints) * LFUK_SUBJECT_WEIGHT_PCT * 10) / 10
      : null;
  const chemWeightPct =
    chem && chem.maxPoints > 0
      ? Math.round(Math.max(0, chem.points / chem.maxPoints) * LFUK_SUBJECT_WEIGHT_PCT * 10) / 10
      : null;

  const totalWeightPct =
    bioWeightPct !== null && chemWeightPct !== null
      ? Math.round((bioWeightPct + chemWeightPct) * 10) / 10
      : null;

  return {
    bioWeightPct,
    chemWeightPct,
    totalWeightPct,
  };
};

export const formatDurationClock = (totalSeconds: number): string => {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
};

export const formatDurationHuman = (totalSeconds: number): string => {
  const safe = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  if (minutes > 0) {
    return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  }
  return `${seconds}s`;
};

export const formatMinutesLabel = (minutes: number): string => {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h`;
  return `${mins}m`;
};

export const formatSignedPoints = (points: number): string => {
  if (points > 0) return `+${points}`;
  return String(points);
};
