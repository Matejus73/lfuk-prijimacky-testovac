import { isExtraFlagColor } from '../constants/flags.ts';
import {
  ACTIVE_TEST_STORAGE_KEY,
  FLAG_PALETTE_STORAGE_KEY,
  HISTORY_SCROLL_ANCHORS_STORAGE_KEY,
  HISTORY_VIEW_STATE_STORAGE_KEY,
  LAST_BOOK_STATE_STORAGE_KEY,
  PRACTICE_POSITION_STORAGE_KEY,
  PRACTICE_ALL_SUBJECTS_STORAGE_KEY,
  QUESTIONS_STORAGE_KEY,
  REVISION_ADAPTIVE_STORAGE_KEY,
  REVISION_ALL_SUBJECTS_STORAGE_KEY,
  RIGHT_PANEL_TAB_STORAGE_KEY,
  STATS_COLLAPSED_STORAGE_KEY,
  STATS_STORAGE_KEY,
  TEST_CONFIG_STORAGE_KEY,
  TEST_HISTORY_STORAGE_KEY,
  CUSTOM_TEST_CONFIG_STORAGE_KEY,
} from '../constants/storage.ts';
import type {
  AllStats,
  HistorySort,
  Question,
  QuestionFlagColor,
  RightPanelTab,
  StatsByQuestion,
  StoredPracticePosition,
  Subject,
  TestConfig,
  TestResultRecord,
  TestSession,
} from '../types.ts';
export { loadStoredSelectedSchoolId, saveStoredSelectedSchoolId } from './schoolStorage.ts';
import { normalizeQuestionStats } from './scoringUtils.ts';
import {
  createDefaultCustomTestConfig,
  createDefaultTestConfig,
  normalizeTestConfig,
} from './testUtils.ts';

const MAX_STORED_TEST_HISTORY = 50;

export const emptyStats = (): AllStats => ({
  Biology: {},
  Chemistry: {},
});

const normalizeSubjectStats = (raw: unknown): StatsByQuestion => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: StatsByQuestion = {};
  for (const [questionId, value] of Object.entries(raw as Record<string, unknown>)) {
    const normalized = normalizeQuestionStats(value);
    if (normalized) {
      result[questionId] = normalized;
    }
  }
  return result;
};

export const loadStoredStats = (): AllStats => {
  const defaults = emptyStats();
  let savedStats: string | null = null;

  try {
    savedStats = localStorage.getItem(STATS_STORAGE_KEY);
  } catch {
    return defaults;
  }

  if (!savedStats) return defaults;

  try {
    const parsed = JSON.parse(savedStats) as Partial<Record<Subject, unknown>>;
    return {
      Biology: normalizeSubjectStats(parsed.Biology),
      Chemistry: normalizeSubjectStats(parsed.Chemistry),
    };
  } catch {
    return defaults;
  }
};

export const saveStoredStats = (stats: AllStats): void => {
  try {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Storage can be unavailable in restricted contexts.
  }
};

interface QuestionOverridesPayload {
  version: 2;
  overrides: Record<Subject, Record<string, Question>>;
}

const areQuestionsEqual = (a: Question, b: Question): boolean => {
  if (a.id !== b.id || a.subject !== b.subject || a.question !== b.question) return false;
  if (a.options.length !== b.options.length) return false;
  for (let i = 0; i < a.options.length; i += 1) {
    const optA = a.options[i];
    const optB = b.options[i];
    if (
      optA.label !== optB.label ||
      optA.text !== optB.text ||
      optA.is_correct !== optB.is_correct
    ) {
      return false;
    }
  }
  return true;
};

const isValidQuestion = (raw: unknown): raw is Question => {
  if (!raw || typeof raw !== 'object') return false;
  const q = raw as Partial<Question>;
  return (
    typeof q.id === 'string' &&
    typeof q.subject === 'string' &&
    typeof q.question === 'string' &&
    Array.isArray(q.options) &&
    q.options.length > 0
  );
};

export const loadStoredQuestions = (
  defaults: Record<Subject, Question[]>,
): Record<Subject, Question[]> => {
  let savedQuestions: string | null = null;

  try {
    savedQuestions = localStorage.getItem(QUESTIONS_STORAGE_KEY);
  } catch {
    return defaults;
  }

  if (!savedQuestions) return defaults;

  try {
    const parsed = JSON.parse(savedQuestions) as unknown;
    if (!parsed || typeof parsed !== 'object') return defaults;

    // Compact v2 overrides format
    const maybeV2 = parsed as Partial<QuestionOverridesPayload>;
    if (maybeV2.version === 2 && maybeV2.overrides && typeof maybeV2.overrides === 'object') {
      const mergeSubject = (subject: Subject): Question[] => {
        const overrides = maybeV2.overrides?.[subject];
        if (!overrides || typeof overrides !== 'object') return defaults[subject];
        let changed = false;
        const merged = defaults[subject].map((question) => {
          const override = overrides[question.id];
          if (isValidQuestion(override)) {
            changed = true;
            return override;
          }
          return question;
        });
        return changed ? merged : defaults[subject];
      };
      return {
        Biology: mergeSubject('Biology'),
        Chemistry: mergeSubject('Chemistry'),
      };
    }

    // Legacy full-array format
    const legacy = parsed as Partial<Record<Subject, Question[]>>;
    if (
      !Array.isArray(legacy.Biology) ||
      !Array.isArray(legacy.Chemistry) ||
      legacy.Biology.length === 0 ||
      legacy.Chemistry.length === 0
    ) {
      return defaults;
    }
    return {
      Biology: legacy.Biology,
      Chemistry: legacy.Chemistry,
    };
  } catch {
    return defaults;
  }
};

export const saveStoredQuestions = (
  questions: Record<Subject, Question[]>,
  defaultDatasets?: Record<Subject, Question[]>,
): void => {
  try {
    if (!defaultDatasets) {
      localStorage.setItem(QUESTIONS_STORAGE_KEY, JSON.stringify(questions));
      return;
    }

    const overrides: Record<Subject, Record<string, Question>> = {
      Biology: {},
      Chemistry: {},
    };
    let count = 0;
    for (const subject of ['Biology', 'Chemistry'] as const) {
      const defaultById = new Map(defaultDatasets[subject].map((q) => [q.id, q] as const));
      for (const question of questions[subject]) {
        const base = defaultById.get(question.id);
        if (!base || !areQuestionsEqual(question, base)) {
          overrides[subject][question.id] = question;
          count += 1;
        }
      }
    }

    if (count === 0) {
      localStorage.removeItem(QUESTIONS_STORAGE_KEY);
      return;
    }
    const payload: QuestionOverridesPayload = { version: 2, overrides };
    localStorage.setItem(QUESTIONS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Storage can be unavailable in restricted contexts.
  }
};

export const loadStoredPracticeAllSubjects = (): boolean => {
  try {
    return localStorage.getItem(PRACTICE_ALL_SUBJECTS_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

export const saveStoredPracticeAllSubjects = (enabled: boolean): void => {
  try {
    localStorage.setItem(PRACTICE_ALL_SUBJECTS_STORAGE_KEY, String(enabled));
  } catch {
    // Storage can be unavailable in restricted contexts.
  }
};

export const loadStoredRevisionAllSubjects = (): boolean => {
  try {
    return localStorage.getItem(REVISION_ALL_SUBJECTS_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

export const saveStoredRevisionAllSubjects = (enabled: boolean): void => {
  try {
    localStorage.setItem(REVISION_ALL_SUBJECTS_STORAGE_KEY, String(enabled));
  } catch {
    // Storage can be unavailable in restricted contexts.
  }
};

export const loadStoredRevisionAdaptive = (): boolean => {
  try {
    return localStorage.getItem(REVISION_ADAPTIVE_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
};

export const saveStoredRevisionAdaptive = (enabled: boolean): void => {
  try {
    localStorage.setItem(REVISION_ADAPTIVE_STORAGE_KEY, String(enabled));
  } catch {
    // Storage can be unavailable in restricted contexts.
  }
};

export const loadStoredFlagPalette = (): QuestionFlagColor[] => {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(FLAG_PALETTE_STORAGE_KEY);
  } catch {
    return [];
  }
  if (!saved) return [];
  try {
    const parsed = JSON.parse(saved) as unknown;
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<QuestionFlagColor>();
    for (const item of parsed) {
      if (isExtraFlagColor(item)) {
        seen.add(item);
      }
    }
    return Array.from(seen);
  } catch {
    return [];
  }
};

export const saveStoredFlagPalette = (colors: QuestionFlagColor[]): void => {
  try {
    localStorage.setItem(FLAG_PALETTE_STORAGE_KEY, JSON.stringify(colors));
  } catch {
    // Storage can be unavailable in restricted contexts.
  }
};

export const hasStoredPracticePosition = (): boolean => {
  try {
    return localStorage.getItem(PRACTICE_POSITION_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
};

export const loadStoredPracticePositions = (
  questions: Record<Subject, Question[]>,
): { subject: Subject; index: number; indices: Record<Subject, number> } => {
  const fallback = {
    subject: 'Biology' as Subject,
    index: 0,
    indices: { Biology: 0, Chemistry: 0 } as Record<Subject, number>,
  };
  let saved: string | null = null;

  try {
    saved = localStorage.getItem(PRACTICE_POSITION_STORAGE_KEY);
  } catch {
    return fallback;
  }

  if (!saved) return fallback;

  try {
    const parsed = JSON.parse(saved) as Partial<StoredPracticePosition>;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const resolveIndex = (subject: Subject, questionId: unknown): number => {
      const subjectQuestions = questions[subject];
      if (!Array.isArray(subjectQuestions) || subjectQuestions.length === 0) {
        return 0;
      }
      if (typeof questionId !== 'string') return 0;
      const idx = subjectQuestions.findIndex((question) => question.id === questionId);
      return idx >= 0 ? idx : 0;
    };

    const bySubject =
      parsed.bySubject && typeof parsed.bySubject === 'object' && !Array.isArray(parsed.bySubject)
        ? parsed.bySubject
        : undefined;

    const indices: Record<Subject, number> = {
      Biology: resolveIndex('Biology', bySubject?.Biology),
      Chemistry: resolveIndex('Chemistry', bySubject?.Chemistry),
    };

    const subject: Subject =
      parsed.subject === 'Biology' || parsed.subject === 'Chemistry' ? parsed.subject : 'Biology';
    const activeIndex = resolveIndex(subject, parsed.questionId);
    indices[subject] = activeIndex;

    return { subject, index: activeIndex, indices };
  } catch {
    return fallback;
  }
};

export const loadStoredPracticePosition = (
  questions: Record<Subject, Question[]>,
): { subject: Subject; index: number } => {
  const { subject, index } = loadStoredPracticePositions(questions);
  return { subject, index };
};

export const saveStoredPracticePosition = (
  subject: Subject,
  questionId: string,
  bySubject?: Partial<Record<Subject, string>>,
): void => {
  try {
    const payload: StoredPracticePosition = bySubject
      ? { subject, questionId, bySubject: { ...bySubject, [subject]: questionId } }
      : { subject, questionId };
    localStorage.setItem(PRACTICE_POSITION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Storage can be unavailable in restricted contexts.
  }
};

export const loadStoredStatsCollapsed = (): boolean => {
  try {
    return localStorage.getItem(STATS_COLLAPSED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

export const saveStoredStatsCollapsed = (collapsed: boolean): void => {
  try {
    localStorage.setItem(STATS_COLLAPSED_STORAGE_KEY, String(collapsed));
  } catch {
    // Storage can be unavailable in restricted contexts.
  }
};

export const loadStoredTestConfig = (
  questionCounts: Record<Subject, number>,
): TestConfig => {
  const defaults = createDefaultTestConfig(questionCounts);
  let saved: string | null = null;

  try {
    saved = localStorage.getItem(TEST_CONFIG_STORAGE_KEY);
  } catch {
    return defaults;
  }

  if (!saved) return defaults;

  try {
    const parsed = JSON.parse(saved) as Partial<TestConfig>;
    if (!parsed || typeof parsed !== 'object') return defaults;
    return normalizeTestConfig(parsed, questionCounts);
  } catch {
    return defaults;
  }
};

export const saveStoredTestConfig = (config: TestConfig): void => {
  try {
    localStorage.setItem(TEST_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Storage can be unavailable in restricted contexts.
  }
};

export const loadStoredCustomTestConfig = (
  questionCounts: Record<Subject, number>,
): TestConfig => {
  const defaults = createDefaultCustomTestConfig(questionCounts);
  let saved: string | null = null;

  try {
    saved = localStorage.getItem(CUSTOM_TEST_CONFIG_STORAGE_KEY);
  } catch {
    return defaults;
  }

  if (!saved) return defaults;

  try {
    const parsed = JSON.parse(saved) as Partial<TestConfig>;
    if (!parsed || typeof parsed !== 'object') return defaults;
    return normalizeTestConfig(parsed, questionCounts);
  } catch {
    return defaults;
  }
};

export const saveStoredCustomTestConfig = (config: TestConfig): void => {
  try {
    localStorage.setItem(CUSTOM_TEST_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Storage can be unavailable in restricted contexts.
  }
};

const isValidSubjectTestConfig = (raw: unknown): boolean => {
  if (!raw || typeof raw !== 'object') return false;
  const cfg = raw as { count?: unknown; rangeStart?: unknown; rangeEnd?: unknown };
  return (
    typeof cfg.count === 'number' &&
    typeof cfg.rangeStart === 'number' &&
    typeof cfg.rangeEnd === 'number'
  );
};

const isValidTestConfig = (raw: unknown): boolean => {
  if (!raw || typeof raw !== 'object') return false;
  const cfg = raw as Partial<TestConfig>;
  return isValidSubjectTestConfig(cfg.Biology) && isValidSubjectTestConfig(cfg.Chemistry);
};

const isValidTestResultRecord = (raw: unknown): raw is TestResultRecord => {
  if (!raw || typeof raw !== 'object') return false;
  const record = raw as Partial<TestResultRecord>;
  return (
    typeof record.id === 'string' &&
    typeof record.completedAt === 'string' &&
    typeof record.totalPoints === 'number' &&
    typeof record.maxPoints === 'number' &&
    typeof record.percentage === 'number' &&
    typeof record.totalQuestions === 'number' &&
    Array.isArray(record.grades) &&
    Boolean(record.bySubject) &&
    isValidTestConfig(record.config)
  );
};

export const loadStoredTestHistory = (): TestResultRecord[] => {
  let saved: string | null = null;

  try {
    saved = localStorage.getItem(TEST_HISTORY_STORAGE_KEY);
  } catch {
    return [];
  }

  if (!saved) return [];

  try {
    const parsed = JSON.parse(saved) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidTestResultRecord).slice(0, MAX_STORED_TEST_HISTORY);
  } catch {
    return [];
  }
};

export const saveStoredTestHistory = (history: TestResultRecord[]): void => {
  try {
    localStorage.setItem(
      TEST_HISTORY_STORAGE_KEY,
      JSON.stringify(history.slice(0, MAX_STORED_TEST_HISTORY)),
    );
  } catch {
    // Storage can be unavailable in restricted contexts.
  }
};

const isValidTestSession = (raw: unknown): raw is TestSession => {
  if (!raw || typeof raw !== 'object') return false;
  const session = raw as Partial<TestSession>;
  return (
    typeof session.id === 'string' &&
    typeof session.startedAt === 'number' &&
    isValidTestConfig(session.config) &&
    Array.isArray(session.items) &&
    session.items.length > 0 &&
    session.items.every(
      (item) =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.key === 'string' &&
        (item.subject === 'Biology' || item.subject === 'Chemistry') &&
        typeof item.questionId === 'string' &&
        Array.isArray(item.optionLabels),
    ) &&
    typeof session.currentIndex === 'number' &&
    Boolean(session.answers && typeof session.answers === 'object') &&
    Array.isArray(session.visitedKeys) &&
    Array.isArray(session.flaggedKeys) &&
    Array.isArray(session.confirmedNoneKeys)
  );
};

export const loadStoredActiveTest = (): TestSession | null => {
  let saved: string | null = null;

  try {
    saved = localStorage.getItem(ACTIVE_TEST_STORAGE_KEY);
  } catch {
    return null;
  }

  if (!saved) return null;

  try {
    const parsed = JSON.parse(saved) as unknown;
    return isValidTestSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

export const saveStoredActiveTest = (session: TestSession | null): void => {
  try {
    if (!session) {
      localStorage.removeItem(ACTIVE_TEST_STORAGE_KEY);
    } else {
      localStorage.setItem(ACTIVE_TEST_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Storage can be unavailable in restricted contexts.
  }
};

export interface StoredHistoryViewState {
  searchQuery: string;
  sortOption: HistorySort;
}

const VALID_HISTORY_SORTS = new Set<HistorySort>([
  'ascending',
  'descending',
  'least-known',
  'most-known',
]);

export const loadStoredHistoryViewState = (): StoredHistoryViewState => {
  const fallback: StoredHistoryViewState = { searchQuery: '', sortOption: 'ascending' };
  try {
    const raw = localStorage.getItem(HISTORY_VIEW_STATE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredHistoryViewState> | null;
    if (!parsed || typeof parsed !== 'object') return fallback;
    return {
      searchQuery: typeof parsed.searchQuery === 'string' ? parsed.searchQuery : '',
      sortOption:
        parsed.sortOption && VALID_HISTORY_SORTS.has(parsed.sortOption)
          ? parsed.sortOption
          : 'ascending',
    };
  } catch {
    return fallback;
  }
};

export const saveStoredHistoryViewState = (state: StoredHistoryViewState): void => {
  try {
    localStorage.setItem(HISTORY_VIEW_STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage can be unavailable in restricted contexts.
  }
};

export const loadStoredHistoryScrollAnchors = (): Record<string, number> => {
  try {
    const raw = localStorage.getItem(HISTORY_SCROLL_ANCHORS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
        result[key] = value;
      }
    }
    return result;
  } catch {
    return {};
  }
};

export const saveStoredHistoryScrollAnchors = (anchors: Record<string, number>): void => {
  try {
    localStorage.setItem(HISTORY_SCROLL_ANCHORS_STORAGE_KEY, JSON.stringify(anchors));
  } catch {
    // Storage can be unavailable in restricted contexts.
  }
};

export const loadStoredRightPanelTab = (): RightPanelTab => {
  try {
    const raw = localStorage.getItem(RIGHT_PANEL_TAB_STORAGE_KEY);
    return raw === 'books' ? 'books' : 'history';
  } catch {
    return 'history';
  }
};

export const saveStoredRightPanelTab = (tab: RightPanelTab): void => {
  try {
    localStorage.setItem(RIGHT_PANEL_TAB_STORAGE_KEY, tab);
  } catch {
    // Storage can be unavailable in restricted contexts.
  }
};

export interface StoredLastBookState {
  materialId: string;
  page: number;
  spreadSide?: 'left' | 'right' | 'both';
}

export const loadStoredLastBookState = (): StoredLastBookState | null => {
  try {
    const raw = localStorage.getItem(LAST_BOOK_STATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLastBookState> | null;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.materialId !== 'string' ||
      parsed.materialId.length === 0 ||
      typeof parsed.page !== 'number' ||
      !Number.isInteger(parsed.page) ||
      parsed.page < 1
    ) {
      return null;
    }
    const spreadSide =
      parsed.spreadSide === 'left' || parsed.spreadSide === 'right' || parsed.spreadSide === 'both'
        ? parsed.spreadSide
        : undefined;
    return spreadSide
      ? { materialId: parsed.materialId, page: parsed.page, spreadSide }
      : { materialId: parsed.materialId, page: parsed.page };
  } catch {
    return null;
  }
};

export const saveStoredLastBookState = (state: StoredLastBookState): void => {
  try {
    localStorage.setItem(LAST_BOOK_STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage can be unavailable in restricted contexts.
  }
};
