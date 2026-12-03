import type {
  AllStats,
  Question,
  QuestionFlagColor,
  QuestionStats,
  Subject,
} from '../types.ts';
import {
  clampMastery,
  getKnowledgeState,
  isKeepsForgetting,
  matchesRevisionFilter,
  needsRevision,
  type RevisionFilterOptions,
} from './scoringUtils.ts';

export interface RevisionEntry {
  key: string;
  subject: Subject;
  question: Question;
  index: number;
}

export interface RevisionRequeueItem {
  key: string;
  dueAtStep: number;
}

const SUBJECT_LIST: Subject[] = ['Biology', 'Chemistry'];

export const makeRevisionKey = (subject: Subject, questionId: string): string =>
  `${subject}:${questionId}`;

export const parseRevisionKey = (
  key: string,
): { subject: Subject; questionId: string } | null => {
  const separatorIndex = key.indexOf(':');
  if (separatorIndex <= 0) return null;
  const subjectRaw = key.slice(0, separatorIndex);
  const questionId = key.slice(separatorIndex + 1);
  if ((subjectRaw !== 'Biology' && subjectRaw !== 'Chemistry') || !questionId) {
    return null;
  }
  return { subject: subjectRaw, questionId };
};

export const buildRevisionPool = (
  datasets: Record<Subject, Question[]>,
  stats: AllStats,
  currentSubject: Subject,
  includeAllSubjects: boolean,
  filter: RevisionFilterOptions,
  pinnedKey?: string | null,
): RevisionEntry[] => {
  const subjectsToInclude = includeAllSubjects ? SUBJECT_LIST : [currentSubject];
  const entries: RevisionEntry[] = [];

  for (const subject of subjectsToInclude) {
    const subjectQuestions = datasets[subject];
    const subjectStats = stats[subject];
    for (let index = 0; index < subjectQuestions.length; index += 1) {
      const question = subjectQuestions[index];
      const key = makeRevisionKey(subject, question.id);
      if (key === pinnedKey || matchesRevisionFilter(subjectStats?.[question.id], filter)) {
        entries.push({ key, subject, question, index });
      }
    }
  }

  return entries;
};

export const filterRevisionPoolByRange = (
  pool: RevisionEntry[],
  rangeStart: number,
  rangeEnd: number,
): RevisionEntry[] => {
  const startIdx = Math.max(Math.round(rangeStart) - 1, 0);
  const endIdx = Math.max(Math.round(rangeEnd) - 1, startIdx);
  return pool.filter((entry) => entry.index >= startIdx && entry.index <= endIdx);
};

export const scheduleIncorrectRetry = (
  queue: RevisionRequeueItem[],
  key: string,
  currentStep: number,
  poolSize: number,
  randomFn: () => number = Math.random,
): RevisionRequeueItem[] => {
  const filtered = queue.filter((item) => item.key !== key);
  if (poolSize <= 1) {
    return filtered;
  }

  // Re-show missed questions after 2 or 3 other questions (clamped only when pool is tiny)
  const desiredOtherQuestions = randomFn() < 0.5 ? 2 : 3;
  const otherQuestionsGap = Math.min(desiredOtherQuestions, poolSize - 1);
  const dueAtStep = currentStep + 1 + otherQuestionsGap;

  return [...filtered, { key, dueAtStep }];
};

export const clearRetryFromQueue = (
  queue: RevisionRequeueItem[],
  key: string,
): RevisionRequeueItem[] => queue.filter((item) => item.key !== key);

export const getAdaptiveQuestionWeight = (
  questionStats?: QuestionStats,
  lastSeenStep?: number,
  currentStep?: number,
): number => {
  let weight = 1;
  const state = getKnowledgeState(questionStats);

  switch (state) {
    case 'doesnt-know':
      weight += 4;
      break;
    case 'almost':
      weight += 1.6;
      break;
    case 'unanswered':
      weight += 1.2;
      break;
    case 'knows':
      weight += 0.4;
      break;
  }

  if (isKeepsForgetting(questionStats)) {
    weight += 3.5;
  }

  if (questionStats && questionStats.attempts > 0) {
    const lapses = questionStats.lapses ?? 0;
    weight += Math.min(lapses * 2.2, 8.8);
    weight += (questionStats.incorrect / Math.max(questionStats.attempts, 1)) * 3;
    if (questionStats.streak < 0) {
      weight += Math.min(Math.abs(questionStats.streak) * 1.1, 4.4);
    }
    weight += (1 - clampMastery(questionStats.mastery)) * 2;
  }

  if (lastSeenStep !== undefined && currentStep !== undefined) {
    const stepsSinceSeen = currentStep - lastSeenStep;
    if (stepsSinceSeen >= 0 && stepsSinceSeen <= 2) {
      weight *= 0.25;
    } else if (stepsSinceSeen > 2 && stepsSinceSeen <= 5) {
      weight *= 0.6;
    }
  }

  return Math.max(weight, 0.1);
};

export const pickNextRevisionKey = ({
  pool,
  stats,
  currentKey,
  adaptive,
  queue,
  nextStep,
  lastSeenStepByKey,
  randomFn = Math.random,
}: {
  pool: RevisionEntry[];
  stats: AllStats;
  currentKey: string | null;
  adaptive: boolean;
  queue: RevisionRequeueItem[];
  nextStep: number;
  lastSeenStepByKey?: Record<string, number>;
  randomFn?: () => number;
}): string | null => {
  if (pool.length === 0) return null;
  if (pool.length === 1) return pool[0].key;

  const candidates = currentKey
    ? pool.filter((entry) => entry.key !== currentKey)
    : pool;
  const effectiveCandidates = candidates.length > 0 ? candidates : pool;

  if (adaptive) {
    const candidateKeys = new Set(effectiveCandidates.map((entry) => entry.key));
    const dueItems = queue
      .filter((item) => candidateKeys.has(item.key) && item.dueAtStep <= nextStep)
      .sort((left, right) => left.dueAtStep - right.dueAtStep);

    if (dueItems.length > 0) {
      return dueItems[0].key;
    }

    const weights = effectiveCandidates.map((entry) =>
      getAdaptiveQuestionWeight(
        stats[entry.subject]?.[entry.question.id],
        lastSeenStepByKey?.[entry.key],
        nextStep,
      ),
    );
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    if (totalWeight > 0) {
      let cursor = randomFn() * totalWeight;
      for (let i = 0; i < effectiveCandidates.length; i += 1) {
        cursor -= weights[i];
        if (cursor <= 0) {
          return effectiveCandidates[i].key;
        }
      }
    }
  }

  const randomIndex = Math.min(
    effectiveCandidates.length - 1,
    Math.max(0, Math.floor(randomFn() * effectiveCandidates.length)),
  );
  return effectiveCandidates[randomIndex]?.key ?? null;
};

export const shouldShowHistoryItemInRevision = ({
  questionStats,
  revisionFilter,
  hasSearchQuery,
}: {
  questionStats?: QuestionStats;
  revisionFilter?: RevisionFilterOptions;
  hasSearchQuery: boolean;
}): boolean => {
  if (hasSearchQuery) return true;
  return revisionFilter
    ? matchesRevisionFilter(questionStats, revisionFilter)
    : needsRevision(questionStats);
};

export const toggleRevisionFlagColorFilter = (
  current: RevisionFilterOptions,
  color: QuestionFlagColor,
  unknownRevisionCount: number,
): RevisionFilterOptions | null => {
  const isCurrentlyIncluded = current.flagColors.includes(color);
  if (isCurrentlyIncluded && !current.includeUnknown && current.flagColors.length <= 1) {
    if (unknownRevisionCount > 0) {
      return {
        includeUnknown: true,
        flagColors: [],
      };
    }
    return null;
  }

  const nextColors = isCurrentlyIncluded
    ? current.flagColors.filter((item) => item !== color)
    : [...current.flagColors, color];

  return {
    includeUnknown:
      !isCurrentlyIncluded && current.flagColors.length === 0 ? false : current.includeUnknown,
    flagColors: nextColors,
  };
};
