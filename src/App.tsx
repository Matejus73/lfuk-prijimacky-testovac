import {
  lazy,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { QuestionHistory } from './components/history/QuestionHistory.tsx';
import { ModeToggle } from './components/common/ModeToggle.tsx';
import { SchoolBrandBadge } from './components/common/SchoolBrandBadge.tsx';
import { SitoLogo } from './components/common/SitoLogo.tsx';
import {
  PageRevealCurtain,
  PageSuspendSignal,
} from './components/common/PageTransitionLoader.tsx';
import { AskCursorLayer } from './components/common/AskCursorLayer.tsx';
import {
  HomeIcon,
  LearnIcon,
  LibraryIcon,
  MasteryIcon,
  SchoolIcon,
  SettingsIcon,
} from './components/common/Icons.tsx';
import type { PdfReaderRequest } from './components/study/PdfViewerDialog.tsx';

const BooksPanel = lazy(() =>
  import('./components/study/BooksPanel.tsx').then((mod) => ({ default: mod.BooksPanel })),
);

const HomeView = lazy(() =>
  Promise.all([
    import('./components/home/HomeView.tsx'),
    import('./styles/pages.css'),
  ]).then(([mod]) => ({ default: mod.HomeView })),
);
const DebugMenu = lazy(() =>
  import('./components/debug/DebugMenu.tsx').then((mod) => ({ default: mod.DebugMenu })),
);
const PdfViewerDialog = lazy(() =>
  import('./components/study/PdfViewerDialog.tsx').then((mod) => ({
    default: mod.PdfViewerDialog,
  })),
);
const SchoolsView = lazy(() =>
  import('./components/schools/SchoolsView.tsx').then((mod) => ({ default: mod.SchoolsView })),
);
const StudyLibraryView = lazy(() =>
  import('./components/study/StudyLibraryView.tsx').then((mod) => ({
    default: mod.StudyLibraryView,
  })),
);
import {
  KeepAliveLayer,
  WorkspaceShell,
  type WorkspaceSection,
  type WorkspaceShellHosts,
} from './components/layout/WorkspaceShell.tsx';
import { QuestionCard, type QuestionCardEmptyState } from './components/question/QuestionCard.tsx';
import { SubjectSelector } from './components/question/SubjectSelector.tsx';
import { AccuracyProgressBar } from './components/stats/AccuracyProgressBar.tsx';
import { StatsDetails } from './components/stats/StatsDetails.tsx';
import { TestActiveView } from './components/test/TestActiveView.tsx';
import { TestReviewView } from './components/test/TestReviewView.tsx';
import { TestSetupView } from './components/test/TestSetupView.tsx';
import bioData from './data/OtazkyBio.json';
import chemData from './data/OtazkyChem.json';
import { SCHOOLS, getSchoolById } from './data/schools.ts';
import {
  loadStudyLinksForSubject,
  loadStudyOptionLinksForSubject,
} from './data/studyMaterials.ts';
import { fetchLocalStudyAvailability } from './utils/studyMaterialsUtils.ts';
import { FLAG_SORT_ORDER } from './constants/flags.ts';
import type {
  AllStats,
  AppMode,
  AppPage,
  AskSelection,
  CopyStatus,
  EditableQuestion,
  ForcedKnowledgeState,
  HistorySort,
  Option,
  PracticeFlagFilter,
  Question,
  QuestionFlag,
  QuestionFlagColor,
  QuestionStudyLinksMap,
  RightPanelTab,
  SchoolId,
  Subject,
  TestConfig,
  TestPhase,
  TestResultRecord,
  TestSession,
} from './types.ts';
import {
  formatQuestionForClipboard,
  getQuestionEditDiff,
  getQuestionStats,
  getReshuffledOptionLabels,
  isQuestionAnswerCorrect,
} from './utils/questionUtils.ts';
import { updateEdgeLightChannel } from './utils/edgeLight.ts';
import {
  buildBaseHistoryEntries,
  filterAndSortHistoryEntries,
  getPracticeRandomCandidates,
  pickAdjacentPracticeEntry,
  pickRandomPracticeCandidate,
} from './utils/historyUtils.ts';
import {
  blurControlOnArrowNav,
  shouldIgnoreGlobalArrowNav,
} from './utils/keyboardNav.ts';
import {
  buildRevisionPool,
  clearRetryFromQueue,
  filterRevisionPoolByRange,
  makeRevisionKey,
  parseRevisionKey,
  pickNextRevisionKey,
  scheduleIncorrectRetry,
  toggleRevisionFlagColorFilter,
  type RevisionEntry,
  type RevisionRequeueItem,
} from './utils/revisionUtils.ts';
import {
  EMPTY_PRACTICE_FLAG_FILTER,
  getCombinedFlagSummary,
  getCombinedKnowledgeSummary,
  getFlagSummary,
  getKnowledgeSummary,
  isPracticeFlagFilterActive,
  matchesRevisionFilter,
  needsRevision,
  recordQuestionAttempt,
  resolvePracticeFlagFilterForScope,
  resolvePracticeFlagFilterForSubject,
  setQuestionForcedState,
  setQuestionFlag,
  togglePracticeAnyFlaggedFilter,
  togglePracticeFlagColorFilter,
  type RevisionFilterOptions,
} from './utils/scoringUtils.ts';
import {
  hasStoredPracticePosition,
  loadStoredActiveTest,
  loadStoredHistoryViewState,
  loadStoredPracticeAllSubjects,
  loadStoredPracticePositions,
  loadStoredQuestions,
  loadStoredRevisionAdaptive,
  loadStoredRevisionAllSubjects,
  loadStoredRightPanelTab,
  loadStoredSelectedSchoolId,
  loadStoredStats,
  loadStoredStatsCollapsed,
  loadStoredTestConfig,
  loadStoredTestHistory,
  saveStoredActiveTest,
  saveStoredHistoryViewState,
  saveStoredPracticeAllSubjects,
  saveStoredPracticePosition,
  saveStoredQuestions,
  saveStoredRevisionAdaptive,
  saveStoredRevisionAllSubjects,
  saveStoredRightPanelTab,
  saveStoredSelectedSchoolId,
  saveStoredStats,
  saveStoredStatsCollapsed,
  saveStoredTestConfig,
  saveStoredTestHistory,
} from './utils/storageUtils.ts';
import {
  applyTestResultToStats,
  createTestSession,
  getTestHistorySummary,
  gradeTestSession,
} from './utils/testUtils.ts';
import { schedulePersist } from './utils/deferredPersistence.ts';
import {
  buildFakeStats,
  buildFakeTestHistory,
  clearStoredFakeStatsBackup,
  loadStoredDebugSettings,
  loadStoredFakeStatsBackup,
  saveStoredFakeStatsBackup,
} from './utils/debugSettings.ts';
import type { MotionDirection } from './utils/useAnimationHelpers.ts';

const datasets: Record<Subject, Question[]> = {
  Biology: bioData as Question[],
  Chemistry: chemData as Question[],
};

const datasetById: Record<Subject, Map<string, Question>> = {
  Biology: new Map(datasets.Biology.map((question) => [question.id, question] as const)),
  Chemistry: new Map(datasets.Chemistry.map((question) => [question.id, question] as const)),
};

const EMPTY_ALL_STATS: AllStats = {
  Biology: {},
  Chemistry: {},
};

const MAX_REVISION_TRAIL = 200;

const stripUnassignedFlags = (allStats: AllStats): AllStats => {
  let nextStats: AllStats | null = null;
  for (const subject of ['Biology', 'Chemistry'] as const) {
    const subjectStats = allStats[subject];
    for (const [questionId, entry] of Object.entries(subjectStats)) {
      if (entry.flag === 'gray') {
        if (!nextStats) {
          nextStats = {
            Biology: { ...allStats.Biology },
            Chemistry: { ...allStats.Chemistry },
          };
        }
        const updated = setQuestionFlag(entry, undefined);
        if (updated) {
          nextStats[subject][questionId] = updated;
        } else {
          delete nextStats[subject][questionId];
        }
      }
    }
  }
  return nextStats ?? allStats;
};

const resolveRevisionFilterForScope = (
  unknownCount: number,
  usedColors: QuestionFlagColor[],
  includeUnknownPref: boolean,
  flagColorsPref: QuestionFlagColor[],
): RevisionFilterOptions => {
  const filteredColors = flagColorsPref.filter((color) => usedColors.includes(color));
  const hasUnknown = includeUnknownPref && unknownCount > 0;
  if (hasUnknown || filteredColors.length > 0) {
    return {
      includeUnknown: hasUnknown,
      flagColors: filteredColors,
    };
  }
  if (unknownCount > 0) {
    return { includeUnknown: true, flagColors: [] };
  }
  if (usedColors.length > 0) {
    return { includeUnknown: false, flagColors: [usedColors[0]] };
  }
  return { includeUnknown: true, flagColors: [] };
};

const summarizeRevisionScope = (
  questions: Record<Subject, Question[]>,
  stats: AllStats,
  subject: Subject,
  includeAll: boolean,
): { unknownCount: number; usedColors: QuestionFlagColor[] } => {
  let unknownCount = 0;
  const usedColorSet = new Set<QuestionFlagColor>();
  const subjects: readonly Subject[] = includeAll ? ['Biology', 'Chemistry'] : [subject];
  for (const subj of subjects) {
    const subjectStats = stats[subj];
    for (const question of questions[subj]) {
      const entry = subjectStats[question.id];
      if (needsRevision(entry)) {
        unknownCount += 1;
      }
      const flag = entry?.flag;
      if (flag && flag !== 'gray') {
        usedColorSet.add(flag);
      }
    }
  }
  const usedColors = Array.from(usedColorSet).sort(
    (a, b) => FLAG_SORT_ORDER[a] - FLAG_SORT_ORDER[b],
  );
  return { unknownCount, usedColors };
};

export default function App() {
  const [questions, setQuestions] = useState<Record<Subject, Question[]>>(() =>
    loadStoredQuestions(datasets),
  );
  const [initialPracticePosition] = useState(() => loadStoredPracticePositions(questions));
  const [initialDebugSettings] = useState(() => loadStoredDebugSettings());
  const [initialProgressState] = useState(() => {
    const storedStats = stripUnassignedFlags(loadStoredStats());
    const storedHistory = loadStoredTestHistory();
    if (initialDebugSettings.fakeStats && !loadStoredFakeStatsBackup()) {
      const fakeStats = buildFakeStats(questions, 1337);
      const fakeHistory = buildFakeTestHistory(questions, fakeStats, 1337 + 17);
      return {
        stats: fakeStats,
        testHistory: fakeHistory,
        seedBackup: { stats: storedStats, testHistory: storedHistory },
      };
    }
    return { stats: storedStats, testHistory: storedHistory, seedBackup: null };
  });
  useEffect(() => {
    if (initialProgressState.seedBackup && !loadStoredFakeStatsBackup()) {
      saveStoredFakeStatsBackup(initialProgressState.seedBackup);
    }
  }, [initialProgressState]);
  const [initialUrlMode] = useState<AppMode | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const param = new URLSearchParams(window.location.search).get('mode');
      if (param === 'practice' || param === 'revision' || param === 'test') {
        return param;
      }
    } catch {
      // Ignore invalid URL environments.
    }
    return null;
  });
  const [initialActiveTest] = useState<TestSession | null>(() => loadStoredActiveTest());
  const [currentSubject, setCurrentSubject] = useState<Subject>(initialPracticePosition.subject);
  const [stats, setStats] = useState<AllStats>(() => initialProgressState.stats);
  const [allOptionOrders, setAllOptionOrders] = useState<Record<string, string[]>>({});
  const [revisionPinnedKey, setRevisionPinnedKey] = useState<string | null>(null);
  const [practiceAllSubjects, setPracticeAllSubjects] = useState<boolean>(() =>
    loadStoredPracticeAllSubjects(),
  );
  const [revisionAllSubjects, setRevisionAllSubjects] = useState<boolean>(() =>
    loadStoredRevisionAllSubjects(),
  );
  const [adaptiveRevision, setAdaptiveRevision] = useState<boolean>(() =>
    loadStoredRevisionAdaptive(),
  );
  const [initialRevisionSeed] = useState(() => {
    if (initialUrlMode !== 'revision') {
      return {
        includeUnknown: true,
        flagColors: [] as QuestionFlagColor[],
        trail: [] as string[],
        step: 0,
        lastSeenByKey: {} as Record<string, number>,
      };
    }
    const { unknownCount, usedColors } = summarizeRevisionScope(
      questions,
      initialProgressState.stats,
      initialPracticePosition.subject,
      revisionAllSubjects,
    );
    const filter = resolveRevisionFilterForScope(unknownCount, usedColors, true, []);
    const pool = buildRevisionPool(
      questions,
      initialProgressState.stats,
      initialPracticePosition.subject,
      revisionAllSubjects,
      filter,
      null,
    );
    if (pool.length === 0) {
      return {
        includeUnknown: filter.includeUnknown,
        flagColors: filter.flagColors,
        trail: [] as string[],
        step: 0,
        lastSeenByKey: {} as Record<string, number>,
      };
    }
    const chosenKey = pickNextRevisionKey({
      pool,
      stats: initialProgressState.stats,
      currentKey: null,
      adaptive: adaptiveRevision,
      queue: [],
      nextStep: 1,
    });
    const chosenEntry = chosenKey ? pool.find((entry) => entry.key === chosenKey) : pool[0];
    if (!chosenEntry) {
      return {
        includeUnknown: filter.includeUnknown,
        flagColors: filter.flagColors,
        trail: [] as string[],
        step: 0,
        lastSeenByKey: {} as Record<string, number>,
      };
    }
    return {
      includeUnknown: filter.includeUnknown,
      flagColors: filter.flagColors,
      trail: [chosenEntry.key],
      step: 1,
      lastSeenByKey: { [chosenEntry.key]: 1 },
    };
  });
  const [revisionIncludeUnknown, setRevisionIncludeUnknown] = useState(
    initialRevisionSeed.includeUnknown,
  );
  const [revisionFlagColors, setRevisionFlagColors] = useState<QuestionFlagColor[]>(
    initialRevisionSeed.flagColors,
  );
  const [practiceFlagFilter, setPracticeFlagFilter] = useState<PracticeFlagFilter>(
    EMPTY_PRACTICE_FLAG_FILTER,
  );
  const [revisionTrail, setRevisionTrail] = useState<string[]>(initialRevisionSeed.trail);
  const [revisionCursor, setRevisionCursor] = useState<number>(0);
  const [revisionStep, setRevisionStep] = useState<number>(initialRevisionSeed.step);
  const [revisionQueue, setRevisionQueue] = useState<RevisionRequeueItem[]>([]);
  const [revisionLastSeenByKey, setRevisionLastSeenByKey] = useState<Record<string, number>>(
    initialRevisionSeed.lastSeenByKey,
  );
  const [revisedInCurrentGo, setRevisedInCurrentGo] = useState<number>(0);

  const [randomNext, setRandomNext] = useState(false);
  const [practiceRandomBackStack, setPracticeRandomBackStack] = useState<
    Array<{ subject: Subject; index: number }>
  >([]);
  const [randomRange, setRandomRange] = useState(() => ({
    start: 1,
    end: questions[initialPracticePosition.subject].length,
  }));
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [hasOpenedSettings, setHasOpenedSettings] = useState(false);
  const [studyLinksBySubject, setStudyLinksBySubject] = useState<
    Partial<Record<Subject, QuestionStudyLinksMap>>
  >({});
  const [localStudyIds, setLocalStudyIds] = useState<Set<string> | null>(null);
  const [pdfReaderRequest, setPdfReaderRequest] = useState<PdfReaderRequest | null>(null);
  const [rightPanelTab, setRightPanelTab] = useState<RightPanelTab>(() =>
    loadStoredRightPanelTab(),
  );
  const [hasOpenedBooksTab, setHasOpenedBooksTab] = useState(
    () => loadStoredRightPanelTab() === 'books',
  );
  const [isBookExpanded, setIsBookExpanded] = useState(false);
  const [hasExpandedBook, setHasExpandedBook] = useState(false);
  const [isAskModeActive, setIsAskModeActive] = useState(false);
  const [askSelection, setAskSelection] = useState<AskSelection | null>(null);
  const askButtonRef = useRef<HTMLButtonElement>(null);
  const askCardRef = useRef<HTMLElement | null>(null);
  const lastArrowNavAtRef = useRef(0);
  const rapidNavClearTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    void fetchLocalStudyAvailability().then((ids) => {
      if (active) setLocalStudyIds(ids);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleOpenStudyReader = useCallback((request: PdfReaderRequest) => {
    setPdfReaderRequest(request);
  }, []);

  const handleCloseStudyReader = useCallback(() => {
    setPdfReaderRequest(null);
  }, []);

  const handleSelectRightPanelTab = useCallback((tab: RightPanelTab) => {
    setRightPanelTab(tab);
    schedulePersist('right-panel-tab', () => saveStoredRightPanelTab(tab));
    if (tab === 'books') {
      setHasOpenedBooksTab(true);
    } else {
      setIsBookExpanded(false);
      setHasExpandedBook(false);
    }
  }, []);

  const handleSetBookExpanded = useCallback((expanded: boolean) => {
    setIsBookExpanded(expanded);
    if (expanded) {
      setHasExpandedBook(true);
    }
  }, []);

  const handleRightPanelTabKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>, current: RightPanelTab) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') {
        return;
      }
      event.preventDefault();
      const next: RightPanelTab =
        event.key === 'Home'
          ? 'history'
          : event.key === 'End'
            ? 'books'
            : current === 'history'
              ? 'books'
              : 'history';
      handleSelectRightPanelTab(next);
      const nextBtn = event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(
        `#right-panel-tab-${next}`,
      );
      nextBtn?.focus();
    },
    [handleSelectRightPanelTab],
  );

  const handleToggleAskMode = useCallback(() => {
    setIsAskModeActive((prev) => !prev);
  }, []);

  const handleCancelAskMode = useCallback(() => {
    setIsAskModeActive(false);
  }, []);

  const handleAskSelect = useCallback((selection: AskSelection) => {
    setIsAskModeActive(false);
    setAskSelection(selection);
    setHasOpenedBooksTab(true);
    setRightPanelTab('books');
    schedulePersist('right-panel-tab', () => saveStoredRightPanelTab('books'));
    window.getSelection()?.removeAllRanges();
  }, []);

  const handleClearAskSelection = useCallback(() => {
    setAskSelection(null);
  }, []);
  const [pageCurtain, setPageCurtain] = useState<{ active: boolean; label: string }>({
    active: false,
    label: 'Loading page',
  });
  const handlePageSuspendChange = useCallback((active: boolean, label?: string) => {
    setPageCurtain((prev) => ({
      active,
      label: label ?? prev.label,
    }));
  }, []);
  const [activePage, setActivePage] = useState<AppPage>(() =>
    initialUrlMode !== null || hasStoredPracticePosition() ? 'workspace' : 'home',
  );
  const [selectedSchoolId, setSelectedSchoolId] = useState<SchoolId>(() =>
    loadStoredSelectedSchoolId(),
  );
  const activeSchool = useMemo(() => getSchoolById(selectedSchoolId), [selectedSchoolId]);

  // Test mode state
  const questionCounts = useMemo<Record<Subject, number>>(
    () => ({
      Biology: questions.Biology.length,
      Chemistry: questions.Chemistry.length,
    }),
    [questions.Biology.length, questions.Chemistry.length],
  );
  const questionById = useMemo(
    () => ({
      Biology: new Map(questions.Biology.map((question) => [question.id, question] as const)),
      Chemistry: new Map(questions.Chemistry.map((question) => [question.id, question] as const)),
    }),
    [questions.Biology, questions.Chemistry],
  );
  const [appMode, setAppMode] = useState<AppMode>(() => initialUrlMode ?? 'practice');
  const [lastNonTestMode, setLastNonTestMode] = useState<'practice' | 'revision'>(() =>
    initialUrlMode === 'revision' ? 'revision' : 'practice',
  );
  const [hasVisitedTest, setHasVisitedTest] = useState(() => initialUrlMode === 'test');
  const [testPhase, setTestPhase] = useState<TestPhase>(() =>
    initialUrlMode === 'test' && initialActiveTest ? 'running' : 'setup',
  );
  const [isStatsCollapsed, setIsStatsCollapsed] = useState<boolean>(() =>
    loadStoredStatsCollapsed(),
  );
  const handleToggleStatsCollapsed = useCallback(() => {
    setIsStatsCollapsed((prev) => {
      const next = !prev;
      schedulePersist('stats-collapsed', () => saveStoredStatsCollapsed(next));
      return next;
    });
  }, []);
  const [testConfig, setTestConfig] = useState<TestConfig>(() =>
    loadStoredTestConfig({
      Biology: questions.Biology.length,
      Chemistry: questions.Chemistry.length,
    }),
  );
  const [testHistory, setTestHistory] = useState<TestResultRecord[]>(
    () => initialProgressState.testHistory,
  );
  const [fakeStatsEnabled, setFakeStatsEnabled] = useState<boolean>(
    () => initialDebugSettings.fakeStats,
  );
  const [releaseVersionEnabled, setReleaseVersionEnabled] = useState<boolean>(
    () => initialDebugSettings.releaseVersion,
  );
  const fakeStatsSeedRef = useRef(1337);
  const [activeTestSession, setActiveTestSession] = useState<TestSession | null>(
    initialActiveTest,
  );
  const [reviewingResult, setReviewingResult] = useState<TestResultRecord | null>(null);

  const testSummary = useMemo(
    () => getTestHistorySummary(testHistory, questionCounts),
    [questionCounts, testHistory],
  );

  const effectiveNonTestMode: 'practice' | 'revision' =
    appMode === 'test' ? lastNonTestMode : appMode;
  const isRevisionSelected = effectiveNonTestMode === 'revision';
  const isRevisionAllSubjects = isRevisionSelected && revisionAllSubjects;
  const isTestMode = appMode === 'test';
  const isRunningTest = appMode === 'test' && testPhase === 'running' && Boolean(activeTestSession);
  const isReviewingTest = appMode === 'test' && testPhase === 'review' && Boolean(reviewingResult);
  const workspaceSection: WorkspaceSection =
    appMode === 'practice'
      ? 'practice'
      : appMode === 'revision'
        ? 'revision'
        : isRunningTest
          ? 'test-active'
          : isReviewingTest
            ? 'test-review'
            : 'test-setup';
  const hasHeaderControls = isRunningTest;
  const isAllSubjectsActive = isRevisionSelected
    ? revisionAllSubjects
    : practiceAllSubjects;

  // Active question set and revision filter (not-known answers and/or selected flag colours)
  const activeQuestions = questions[currentSubject];
  const usedFlagSummary = useMemo(
    () =>
      isAllSubjectsActive
        ? getCombinedFlagSummary(questions, stats)
        : getFlagSummary(activeQuestions, stats[currentSubject]),
    [activeQuestions, currentSubject, isAllSubjectsActive, questions, stats],
  );
  const usedFlagColors = useMemo(
    () => usedFlagSummary.map((item) => item.color),
    [usedFlagSummary],
  );
  const unknownRevisionCount = useMemo(() => {
    if (!isRevisionSelected) return 0;
    if (!isRevisionAllSubjects) {
      return activeQuestions.filter((question) =>
        needsRevision(getQuestionStats(stats, currentSubject, question.id)),
      ).length;
    }
    let count = 0;
    for (const subject of ['Biology', 'Chemistry'] as const) {
      for (const question of questions[subject]) {
        if (needsRevision(getQuestionStats(stats, subject, question.id))) {
          count += 1;
        }
      }
    }
    return count;
  }, [activeQuestions, currentSubject, isRevisionAllSubjects, isRevisionSelected, questions, stats]);

  const otherSubject: Subject = currentSubject === 'Biology' ? 'Chemistry' : 'Biology';
  const otherSubjectRevisionCount = useMemo(() => {
    if (!isRevisionSelected || isRevisionAllSubjects) return 0;
    const otherQuestions = questions[otherSubject];
    const otherStats = stats[otherSubject];
    return otherQuestions.filter((question) => {
      const entry = otherStats[question.id];
      if (needsRevision(entry)) return true;
      const flag = entry?.flag;
      return Boolean(flag && flag !== 'gray');
    }).length;
  }, [isRevisionAllSubjects, isRevisionSelected, otherSubject, questions, stats]);

  const effectiveRevisionFilter = useMemo<RevisionFilterOptions>(
    () =>
      resolveRevisionFilterForScope(
        unknownRevisionCount,
        usedFlagColors,
        revisionIncludeUnknown,
        revisionFlagColors,
      ),
    [revisionFlagColors, revisionIncludeUnknown, unknownRevisionCount, usedFlagColors],
  );

  const revisionPool = useMemo<RevisionEntry[]>(
    () =>
      isRevisionSelected
        ? buildRevisionPool(
            questions,
            stats,
            currentSubject,
            isRevisionAllSubjects,
            effectiveRevisionFilter,
            null,
          )
        : [],
    [
      currentSubject,
      effectiveRevisionFilter,
      isRevisionAllSubjects,
      isRevisionSelected,
      questions,
      stats,
    ],
  );

  const revisionPoolWithPin = useMemo<RevisionEntry[]>(() => {
    if (!isRevisionSelected || !revisionPinnedKey) {
      return revisionPool;
    }
    if (revisionPool.some((entry) => entry.key === revisionPinnedKey)) {
      return revisionPool;
    }
    const parsed = parseRevisionKey(revisionPinnedKey);
    if (!parsed) {
      return revisionPool;
    }
    if (!isRevisionAllSubjects && parsed.subject !== currentSubject) {
      return revisionPool;
    }
    const subjectList = questions[parsed.subject];
    const index = subjectList.findIndex((question) => question.id === parsed.questionId);
    if (index < 0) {
      return revisionPool;
    }
    return [
      ...revisionPool,
      {
        key: revisionPinnedKey,
        subject: parsed.subject,
        index,
        question: subjectList[index],
      },
    ];
  }, [
    currentSubject,
    isRevisionAllSubjects,
    isRevisionSelected,
    questions,
    revisionPinnedKey,
    revisionPool,
  ]);

  const isRevisionEmpty = isRevisionSelected && revisionPoolWithPin.length === 0;

  // Practice range & position
  const randomRangeMax = isAllSubjectsActive
    ? Math.max(questions.Biology.length, questions.Chemistry.length, 1)
    : Math.max(activeQuestions.length, 1);
  const randomRangeStart = Math.min(Math.max(randomRange.start, 1), randomRangeMax);
  const randomRangeEnd = Math.min(
    Math.max(randomRange.end, randomRangeStart),
    Math.max(randomRangeMax, randomRangeStart),
  );

  const effectiveRevisionRandomPool = useMemo(
    () =>
      isRevisionSelected && !adaptiveRevision
        ? filterRevisionPoolByRange(revisionPool, randomRangeStart, randomRangeEnd)
        : revisionPool,
    [adaptiveRevision, isRevisionSelected, randomRangeEnd, randomRangeStart, revisionPool],
  );

  const [practiceIndices, setPracticeIndices] = useState<Record<Subject, number>>(
    initialPracticePosition.indices,
  );
  const setPracticeIndexForSubject = useCallback((subject: Subject, index: number) => {
    setPracticeIndices((prev) => (prev[subject] === index ? prev : { ...prev, [subject]: index }));
  }, []);
  const safePracticeIndex = Math.min(
    practiceIndices[currentSubject],
    Math.max(activeQuestions.length - 1, 0),
  );
  const practiceQuestion = activeQuestions[safePracticeIndex] ?? activeQuestions[0];

  const activeRevisionEntry = useMemo<RevisionEntry | null>(() => {
    if (!isRevisionSelected || revisionPoolWithPin.length === 0) return null;
    const requestedKey = revisionTrail[revisionCursor];
    if (requestedKey) {
      const found = revisionPoolWithPin.find((entry) => entry.key === requestedKey);
      if (found) return found;
    }
    return revisionPoolWithPin[0] ?? null;
  }, [isRevisionSelected, revisionCursor, revisionPoolWithPin, revisionTrail]);

  const activeCardSubject: Subject =
    isRevisionSelected && activeRevisionEntry ? activeRevisionEntry.subject : currentSubject;

  useEffect(() => {
    if (activePage !== 'workspace') return;
    const subjectsToLoad: Subject[] =
      isAllSubjectsActive || isReviewingTest
        ? ['Biology', 'Chemistry']
        : !isTestMode
          ? [activeCardSubject]
          : [];
    if (subjectsToLoad.length === 0) return;

    let active = true;
    for (const subj of subjectsToLoad) {
      if (studyLinksBySubject[subj]) continue;
      void loadStudyLinksForSubject(subj).then((data) => {
        if (!active || Object.keys(data).length === 0) return;
        setStudyLinksBySubject((prev) => (prev[subj] ? prev : { ...prev, [subj]: data }));
      });
    }
    return () => {
      active = false;
    };
  }, [activeCardSubject, activePage, isAllSubjectsActive, isReviewingTest, isTestMode, studyLinksBySubject]);

  const [selectedLabels, setSelectedLabels] = useState<string[]>([]);
  const [isEvaluated, setIsEvaluated] = useState<boolean>(false);
  const [questionNavDirection, setQuestionNavDirection] = useState<MotionDirection>('fade');

  const [copyStatus, setCopyStatus] = useState<CopyStatus>('idle');
  const [copyPulseKey, setCopyPulseKey] = useState<number>(0);
  const questionStageRef = useRef<HTMLDivElement>(null);
  const appLayoutRef = useRef<HTMLDivElement>(null);
  const copyPulseIdRef = useRef(0);
  const copyPulseTimerRef = useRef<number | null>(null);
  const copyStatusTimerRef = useRef<number | null>(null);
  const [initialHistoryViewState] = useState(() => loadStoredHistoryViewState());
  const [historySearch, setHistorySearch] = useState(initialHistoryViewState.searchQuery);
  const [historySort, setHistorySort] = useState<HistorySort>(initialHistoryViewState.sortOption);
  const prevHistoryViewStateRef = useRef({
    searchQuery: initialHistoryViewState.searchQuery,
    sortOption: initialHistoryViewState.sortOption,
  });
  useEffect(() => {
    const prev = prevHistoryViewStateRef.current;
    if (prev.searchQuery === historySearch && prev.sortOption === historySort) return;
    prevHistoryViewStateRef.current = { searchQuery: historySearch, sortOption: historySort };
    schedulePersist('history-view-state', () =>
      saveStoredHistoryViewState({ searchQuery: historySearch, sortOption: historySort }),
    );
  }, [historySearch, historySort]);
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Set<string>>(new Set());
  const [editingQuestion, setEditingQuestion] = useState<EditableQuestion | null>(null);
  const [editingForcedState, setEditingForcedState] = useState<ForcedKnowledgeState | undefined>(
    undefined,
  );
  const [editingTargetKey, setEditingTargetKey] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const editExitTimerRef = useRef<number | null>(null);
  const [editError, setEditError] = useState('');

  const currentQuestion =
    isRevisionSelected && activeRevisionEntry
      ? activeRevisionEntry.question
      : practiceQuestion;
  const currentQuestionStats = getQuestionStats(stats, activeCardSubject, currentQuestion.id);
  const currentQuestionNumber =
    isRevisionSelected && activeRevisionEntry
      ? activeRevisionEntry.index + 1
      : safePracticeIndex + 1;

  const originalCurrentQuestion = useMemo(
    () => datasetById[activeCardSubject].get(currentQuestion.id),
    [activeCardSubject, currentQuestion.id],
  );

  const currentQuestionEditDiff = useMemo(
    () =>
      getQuestionEditDiff(
        isEditing && editingQuestion ? editingQuestion : currentQuestion,
        originalCurrentQuestion,
      ),
    [currentQuestion, editingQuestion, isEditing, originalCurrentQuestion],
  );

  const currentQuestionKey = makeRevisionKey(activeCardSubject, currentQuestion.id);
  const effectiveBookExpanded =
    isBookExpanded && activePage === 'workspace' && !isTestMode && rightPanelTab === 'books';
  const askCardEligible =
    activePage === 'workspace' && !isTestMode && !isEditing && !isRevisionEmpty;
  const effectiveAskModeActive = isAskModeActive && askCardEligible && !effectiveBookExpanded;

  // Keep the Ask target card ref synced while the Practice/Revision card is mounted
  // so hover previews and persistent highlights work even after exiting Ask mode.
  useEffect(() => {
    if (!askCardEligible) {
      askCardRef.current = null;
      return;
    }
    askCardRef.current =
      questionStageRef.current?.querySelector<HTMLElement>('[data-ask-card="true"]') ?? null;
  }, [askCardEligible, currentQuestionKey]);

  // Pre-fetch option explanations/links as soon as Ask mode is activated
  useEffect(() => {
    if (!effectiveAskModeActive) return;
    void loadStudyOptionLinksForSubject(activeCardSubject);
  }, [activeCardSubject, effectiveAskModeActive]);

  const practiceBaseEntries = useMemo(
    () =>
      effectiveNonTestMode === 'practice'
        ? buildBaseHistoryEntries(questions, currentSubject, practiceAllSubjects)
        : [],
    [currentSubject, effectiveNonTestMode, practiceAllSubjects, questions],
  );
  const effectivePracticeFlagFilter = useMemo(
    () =>
      resolvePracticeFlagFilterForScope(
        practiceFlagFilter,
        stats,
        currentSubject,
        practiceAllSubjects,
      ),
    [currentSubject, practiceAllSubjects, practiceFlagFilter, stats],
  );
  const deferredPracticeHistorySearch = useDeferredValue(historySearch);
  const deferredPracticeHistorySort = useDeferredValue(historySort);
  const deferredPracticeFlagFilter = useDeferredValue(effectivePracticeFlagFilter);
  const deferredStats = useDeferredValue(stats);
  const practiceOrderNeedsStats =
    isPracticeFlagFilterActive(deferredPracticeFlagFilter) ||
    (deferredPracticeHistorySort !== 'ascending' &&
      deferredPracticeHistorySort !== 'descending');
  const practiceStatsForOrder = practiceOrderNeedsStats ? deferredStats : EMPTY_ALL_STATS;

  const practiceOrderedEntries = useMemo(() => {
    if (effectiveNonTestMode !== 'practice') return [];
    return filterAndSortHistoryEntries({
      baseEntries: practiceBaseEntries,
      stats: practiceStatsForOrder,
      searchQuery: deferredPracticeHistorySearch,
      sort: deferredPracticeHistorySort,
      isRevisionMode: false,
      practiceFlagFilter: deferredPracticeFlagFilter,
    });
  }, [
    deferredPracticeFlagFilter,
    deferredPracticeHistorySearch,
    deferredPracticeHistorySort,
    effectiveNonTestMode,
    practiceBaseEntries,
    practiceStatsForOrder,
  ]);
  const practiceSearchIsStale =
    deferredPracticeHistorySearch !== historySearch ||
    deferredPracticeHistorySort !== historySort ||
    deferredPracticeFlagFilter !== effectivePracticeFlagFilter;
  const practiceRandomCandidates = useMemo(
    () =>
      effectiveNonTestMode === 'practice' && randomNext
        ? getPracticeRandomCandidates({
            questions,
            currentSubject,
            includeAllSubjects: practiceAllSubjects,
            rangeStart: randomRangeStart,
            rangeEnd: randomRangeEnd,
            stats,
            flagFilter: effectivePracticeFlagFilter,
          })
        : [],
    [
      currentSubject,
      effectiveNonTestMode,
      effectivePracticeFlagFilter,
      practiceAllSubjects,
      questions,
      randomNext,
      randomRangeEnd,
      randomRangeStart,
      stats,
    ],
  );

  const practiceNextEntry = useMemo(
    () =>
      !isRevisionSelected && !randomNext
        ? pickAdjacentPracticeEntry(practiceOrderedEntries, currentQuestionKey, 'next')
        : null,
    [currentQuestionKey, isRevisionSelected, practiceOrderedEntries, randomNext],
  );
  const practicePrevEntry = useMemo(
    () =>
      !isRevisionSelected && (!randomNext || practiceRandomBackStack.length === 0)
        ? pickAdjacentPracticeEntry(practiceOrderedEntries, currentQuestionKey, 'prev')
        : null,
    [
      currentQuestionKey,
      isRevisionSelected,
      practiceOrderedEntries,
      practiceRandomBackStack.length,
      randomNext,
    ],
  );

  if (isEditing && editingTargetKey !== currentQuestionKey) {
    setEditingTargetKey(currentQuestionKey);
    setEditingQuestion({
      ...currentQuestion,
      options: currentQuestion.options.map((option) => ({ ...option })),
    });
    setEditingForcedState(currentQuestionStats?.forcedState);
    setEditError('');
  }

  const orderedAllOptions = useMemo(() => {
    const customOrder = allOptionOrders[currentQuestionKey];
    if (!customOrder) {
      return currentQuestion.options;
    }
    const optionByLabel = new Map(
      currentQuestion.options.map((option) => [option.label, option] as const),
    );
    const ordered = customOrder
      .map((label) => optionByLabel.get(label))
      .filter((option): option is Option => Boolean(option));
    const seen = new Set(ordered.map((option) => option.label));
    const remaining = currentQuestion.options.filter((option) => !seen.has(option.label));
    return [...ordered, ...remaining];
  }, [allOptionOrders, currentQuestion.options, currentQuestionKey]);

  const displayedOptions = orderedAllOptions;
  const askOptionTexts = useMemo(() => {
    const map: Record<string, string> = {};
    for (const opt of displayedOptions) {
      map[opt.label] = opt.text;
    }
    return map;
  }, [displayedOptions]);
  const normalModeOptions = orderedAllOptions;

  // Keep desktop progress bar vertically aligned with the active settings toggles (or active tabs row when no controls)
  useLayoutEffect(() => {
    const getAncestorTranslateY = (el: HTMLElement, stopAt: HTMLElement | null): number => {
      let translateY = 0;
      let cur: HTMLElement | null = el;
      while (cur && cur !== stopAt) {
        const transform = window.getComputedStyle(cur).transform;
        if (transform && transform !== 'none') {
          const match2d = transform.match(/^matrix\(([^)]+)\)$/);
          if (match2d) {
            const parts = match2d[1].split(',');
            translateY += Number.parseFloat(parts[5] ?? '0') || 0;
          } else {
            const match3d = transform.match(/^matrix3d\(([^)]+)\)$/);
            if (match3d) {
              const parts = match3d[1].split(',');
              translateY += Number.parseFloat(parts[13] ?? '0') || 0;
            }
          }
        }
        cur = cur.parentElement;
      }
      return translateY;
    };

    const getElementVerticalBounds = (
      elements: HTMLElement[],
      stopAt: HTMLElement | null,
    ): { top: number; bottom: number } | null => {
      let minTop = Number.POSITIVE_INFINITY;
      let maxBottom = Number.NEGATIVE_INFINITY;
      for (const el of elements) {
        const rect = el.getBoundingClientRect();
        if (rect.height === 0) continue;
        const ty = getAncestorTranslateY(el, stopAt);
        minTop = Math.min(minTop, rect.top - ty);
        maxBottom = Math.max(maxBottom, rect.bottom - ty);
      }
      return Number.isFinite(minTop) && Number.isFinite(maxBottom)
        ? { top: minTop, bottom: maxBottom }
        : null;
    };

    const updateStatsBarAlignment = () => {
      const layoutEl = appLayoutRef.current;
      if (!layoutEl) return;

      const statsHeaderEl = layoutEl.querySelector<HTMLElement>('.stats-header');
      const barEl =
        layoutEl.querySelector<HTMLElement>('.stats-top-row') ??
        layoutEl.querySelector<HTMLElement>('.accuracy-bar-wrap');
      if (!statsHeaderEl || !barEl) return;

      if (window.innerWidth < 1024) {
        if (barEl.style.getPropertyValue('--stats-bar-offset')) {
          barEl.style.removeProperty('--stats-bar-offset');
        }
        return;
      }

      const headerEl = layoutEl.querySelector<HTMLElement>('.question-header-bar');
      const activeCtrlLayer = headerEl?.querySelector<HTMLElement>('.workspace-ctrl-layer-active');
      const activeTabsLayer = headerEl?.querySelector<HTMLElement>('.workspace-tabs-layer-active');

      const toggleButtons =
        hasHeaderControls && activeCtrlLayer
          ? Array.from(activeCtrlLayer.querySelectorAll<HTMLElement>('.toggle-switch-btn'))
          : [];
      const fallbackTargetEl =
        (hasHeaderControls
          ? activeCtrlLayer?.querySelector<HTMLElement>(
              '.test-timer-pill, .test-header-exit-btn, .question-controls-row, .question-controls',
            )
          : null) ?? activeTabsLayer?.querySelector<HTMLElement>('.subject-tab-clip');

      const targetBounds =
        toggleButtons.length > 0
          ? getElementVerticalBounds(toggleButtons, layoutEl)
          : fallbackTargetEl
            ? getElementVerticalBounds([fallbackTargetEl], layoutEl)
            : null;

      if (!targetBounds) {
        if (barEl.style.getPropertyValue('--stats-bar-offset')) {
          barEl.style.removeProperty('--stats-bar-offset');
        }
        return;
      }

      const targetMidY = (targetBounds.top + targetBounds.bottom) / 2;
      const statsHeaderStyle = window.getComputedStyle(statsHeaderEl);
      const statsTop =
        statsHeaderEl.getBoundingClientRect().top -
        getAncestorTranslateY(statsHeaderEl, layoutEl) +
        (Number.parseFloat(statsHeaderStyle.paddingTop) || 0) +
        (Number.parseFloat(statsHeaderStyle.borderTopWidth) || 0);
      const barHeight = barEl.getBoundingClientRect().height;
      const offset = Math.max(0, Math.round((targetMidY - barHeight / 2 - statsTop) * 2) / 2);
      const nextValue = `${offset}px`;
      if (barEl.style.getPropertyValue('--stats-bar-offset') !== nextValue) {
        barEl.style.setProperty('--stats-bar-offset', nextValue);
      }
    };

    let alignRafId: number | null = null;
    const scheduleStatsBarAlignment = () => {
      if (alignRafId !== null) return;
      alignRafId = window.requestAnimationFrame(() => {
        alignRafId = null;
        updateStatsBarAlignment();
      });
    };

    updateStatsBarAlignment();

    const layoutEl = appLayoutRef.current;
    const headerEl = layoutEl?.querySelector<HTMLElement>('.question-header-bar');
    const controlsSlotEl = headerEl?.querySelector<HTMLElement>('.header-controls-slot');
    const tabsSlotEl = headerEl?.querySelector<HTMLElement>('.header-tabs-slot');
    let lastLayoutWidth = layoutEl?.clientWidth ?? 0;
    let lastHeaderHeight = headerEl?.clientHeight ?? 0;
    let lastControlsHeight = controlsSlotEl?.clientHeight ?? 0;
    let lastTabsHeight = tabsSlotEl?.clientHeight ?? 0;
    const observer = new ResizeObserver((entries) => {
      let shouldAlign = false;
      for (const entry of entries) {
        const box = entry.borderBoxSize?.[0];
        if (entry.target === layoutEl) {
          const nextWidth = box ? Math.round(box.inlineSize) : layoutEl.clientWidth;
          if (Math.abs(nextWidth - lastLayoutWidth) > 0.5) {
            lastLayoutWidth = nextWidth;
            shouldAlign = true;
          }
        } else if (entry.target === headerEl) {
          const nextHeight = box ? Math.round(box.blockSize) : headerEl.clientHeight;
          if (Math.abs(nextHeight - lastHeaderHeight) > 0.5) {
            lastHeaderHeight = nextHeight;
            shouldAlign = true;
          }
        } else if (entry.target === controlsSlotEl) {
          const nextHeight = box ? Math.round(box.blockSize) : controlsSlotEl.clientHeight;
          if (Math.abs(nextHeight - lastControlsHeight) > 0.5) {
            lastControlsHeight = nextHeight;
            shouldAlign = true;
          }
        } else if (entry.target === tabsSlotEl) {
          const nextHeight = box ? Math.round(box.blockSize) : tabsSlotEl.clientHeight;
          if (Math.abs(nextHeight - lastTabsHeight) > 0.5) {
            lastTabsHeight = nextHeight;
            shouldAlign = true;
          }
        }
      }
      if (shouldAlign) {
        scheduleStatsBarAlignment();
      }
    });
    if (layoutEl) observer.observe(layoutEl);
    if (headerEl) observer.observe(headerEl);
    if (controlsSlotEl) observer.observe(controlsSlotEl);
    if (tabsSlotEl) observer.observe(tabsSlotEl);
    const handleHeaderTransitionEnd = (event: TransitionEvent) => {
      if (
        event.propertyName === 'height' ||
        event.propertyName === 'padding-top' ||
        event.propertyName === 'padding-bottom' ||
        event.propertyName === 'flex-grow' ||
        event.propertyName === 'grid-template-columns'
      ) {
        scheduleStatsBarAlignment();
      }
    };
    headerEl?.addEventListener('transitionend', handleHeaderTransitionEnd);
    window.addEventListener('resize', scheduleStatsBarAlignment);

    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) {
          scheduleStatsBarAlignment();
        }
      });
    }

    return () => {
      cancelled = true;
      if (alignRafId !== null) {
        window.cancelAnimationFrame(alignRafId);
      }
      observer.disconnect();
      headerEl?.removeEventListener('transitionend', handleHeaderTransitionEnd);
      window.removeEventListener('resize', scheduleStatsBarAlignment);
    };
  }, [activePage, hasHeaderControls, hasVisitedTest, workspaceSection]);

  // Persist state updates to localStorage off active animation frames (StrictMode-safe via prev-value refs)
  const prevStatsRef = useRef(stats);
  useEffect(() => {
    if (prevStatsRef.current === stats) return;
    prevStatsRef.current = stats;
    schedulePersist('stats', () => saveStoredStats(stripUnassignedFlags(stats)), 180);
  }, [stats]);

  const prevQuestionsRef = useRef(questions);
  useEffect(() => {
    if (prevQuestionsRef.current === questions) return;
    prevQuestionsRef.current = questions;
    schedulePersist('questions', () => saveStoredQuestions(questions, datasets), 260);
  }, [questions]);

  const prevPracticeAllSubjectsRef = useRef(practiceAllSubjects);
  useEffect(() => {
    if (prevPracticeAllSubjectsRef.current === practiceAllSubjects) return;
    prevPracticeAllSubjectsRef.current = practiceAllSubjects;
    schedulePersist('practice-all-subjects', () =>
      saveStoredPracticeAllSubjects(practiceAllSubjects),
    );
  }, [practiceAllSubjects]);

  const prevRevisionAllSubjectsRef = useRef(revisionAllSubjects);
  useEffect(() => {
    if (prevRevisionAllSubjectsRef.current === revisionAllSubjects) return;
    prevRevisionAllSubjectsRef.current = revisionAllSubjects;
    schedulePersist('revision-all-subjects', () =>
      saveStoredRevisionAllSubjects(revisionAllSubjects),
    );
  }, [revisionAllSubjects]);

  const prevRevisionAdaptiveRef = useRef(adaptiveRevision);
  useEffect(() => {
    if (prevRevisionAdaptiveRef.current === adaptiveRevision) return;
    prevRevisionAdaptiveRef.current = adaptiveRevision;
    schedulePersist('revision-adaptive', () => saveStoredRevisionAdaptive(adaptiveRevision));
  }, [adaptiveRevision]);

  const lastRevisionKeyBySubjectRef = useRef<Partial<Record<Subject, string>>>({});
  useEffect(() => {
    if (isRevisionSelected && activeRevisionEntry) {
      lastRevisionKeyBySubjectRef.current[activeRevisionEntry.subject] = activeRevisionEntry.key;
    }
  }, [activeRevisionEntry, isRevisionSelected]);

  const prevPracticePositionRef = useRef<string>(
    `${initialPracticePosition.subject}:${questions[initialPracticePosition.subject][initialPracticePosition.index]?.id ?? ''}`,
  );
  useEffect(() => {
    if (activePage !== 'workspace' || isTestMode || isRevisionSelected || !currentQuestion?.id) {
      return;
    }
    const positionKey = `${activeCardSubject}:${currentQuestion.id}`;
    if (prevPracticePositionRef.current === positionKey) return;
    prevPracticePositionRef.current = positionKey;
    const bySubject: Partial<Record<Subject, string>> = {};
    const bioId =
      questions.Biology[Math.min(practiceIndices.Biology, Math.max(questions.Biology.length - 1, 0))]?.id;
    const chemId =
      questions.Chemistry[
        Math.min(practiceIndices.Chemistry, Math.max(questions.Chemistry.length - 1, 0))
      ]?.id;
    if (bioId) bySubject.Biology = bioId;
    if (chemId) bySubject.Chemistry = chemId;
    schedulePersist('practice-position', () =>
      saveStoredPracticePosition(activeCardSubject, currentQuestion.id, bySubject),
    );
  }, [
    activeCardSubject,
    activePage,
    currentQuestion?.id,
    isRevisionSelected,
    isTestMode,
    practiceIndices.Biology,
    practiceIndices.Chemistry,
    questions.Biology,
    questions.Chemistry,
  ]);

  const prevTestConfigRef = useRef(testConfig);
  useEffect(() => {
    if (prevTestConfigRef.current === testConfig) return;
    prevTestConfigRef.current = testConfig;
    schedulePersist('test-config', () => saveStoredTestConfig(testConfig));
  }, [testConfig]);

  const prevTestHistoryRef = useRef(testHistory);
  useEffect(() => {
    if (prevTestHistoryRef.current === testHistory) return;
    prevTestHistoryRef.current = testHistory;
    schedulePersist('test-history', () => saveStoredTestHistory(testHistory), 220);
  }, [testHistory]);

  const prevActiveTestRef = useRef(activeTestSession);
  useEffect(() => {
    if (prevActiveTestRef.current === activeTestSession) return;
    prevActiveTestRef.current = activeTestSession;
    schedulePersist('active-test', () => saveStoredActiveTest(activeTestSession), 180);
  }, [activeTestSession]);

  // Clean up pending timers on unmount
  useEffect(
    () => () => {
      if (copyPulseTimerRef.current !== null) {
        window.clearTimeout(copyPulseTimerRef.current);
      }
      if (copyStatusTimerRef.current !== null) {
        window.clearTimeout(copyStatusTimerRef.current);
      }
      if (editExitTimerRef.current !== null) {
        window.clearTimeout(editExitTimerRef.current);
      }
    },
    [],
  );

  const closeEditMode = useCallback(() => {
    if (editExitTimerRef.current !== null) {
      window.clearTimeout(editExitTimerRef.current);
      editExitTimerRef.current = null;
    }
    setIsEditing(false);
    setEditError('');
    editExitTimerRef.current = window.setTimeout(() => {
      editExitTimerRef.current = null;
      setEditingTargetKey(null);
      setEditingQuestion(null);
      setEditingForcedState(undefined);
    }, 290);
  }, []);

  const clearGrayFlags = useCallback(() => {
    setStats((previousStats) => stripUnassignedFlags(previousStats));
  }, []);

  const clearTransientQuestionState = useCallback(() => {
    clearGrayFlags();
    setRevisionPinnedKey(null);
    setSelectedLabels([]);
    setIsEvaluated(false);
    if (copyPulseTimerRef.current !== null) {
      window.clearTimeout(copyPulseTimerRef.current);
      copyPulseTimerRef.current = null;
    }
    setCopyPulseKey(0);
    if (copyStatusTimerRef.current !== null) {
      window.clearTimeout(copyStatusTimerRef.current);
      copyStatusTimerRef.current = null;
    }
    setCopyStatus('idle');
  }, [clearGrayFlags]);

  const restoreQuestion = useCallback(() => {
    clearTransientQuestionState();
    if (editExitTimerRef.current !== null) {
      window.clearTimeout(editExitTimerRef.current);
      editExitTimerRef.current = null;
    }
    setIsEditing(false);
    setEditError('');
    setEditingTargetKey(null);
    setEditingQuestion(null);
    setEditingForcedState(undefined);
  }, [clearTransientQuestionState]);

  const randomizeQuestionOptions = useCallback((subject: Subject, question: Question) => {
    const questionKey = makeRevisionKey(subject, question.id);
    setAllOptionOrders((prev) => ({
      ...prev,
      [questionKey]: getReshuffledOptionLabels(
        question,
        prev[questionKey] ?? question.options.map((option) => option.label),
      ),
    }));
  }, []);

  const prepareQuestionOptions = useCallback(
    (subject: Subject, question: Question | undefined) => {
      if (!question) return;
      const targetStats = getQuestionStats(stats, subject, question.id);
      if (targetStats?.lastResult === 'correct' || targetStats?.lastResult === 'incorrect') {
        const questionKey = makeRevisionKey(subject, question.id);
        setAllOptionOrders((prev) => ({
          ...prev,
          [questionKey]: getReshuffledOptionLabels(
            question,
            prev[questionKey] ?? question.options.map((option) => option.label),
          ),
        }));
      }
    },
    [stats],
  );

  const getQuestionFromKey = useCallback(
    (key: string): { subject: Subject; question: Question } | null => {
      const parsed = parseRevisionKey(key);
      if (!parsed) return null;
      const question = questionById[parsed.subject].get(parsed.questionId);
      return question ? { subject: parsed.subject, question } : null;
    },
    [questionById],
  );

  const initializeRevisionSession = useCallback(
    (
      subject: Subject,
      includeAll: boolean,
      filter: RevisionFilterOptions,
      adaptive: boolean,
      preferredKey?: string | null,
    ) => {
      const pool = buildRevisionPool(questions, stats, subject, includeAll, filter, null);
      if (pool.length === 0) {
        setRevisionTrail([]);
        setRevisionCursor(0);
        setRevisionStep(0);
        setRevisionQueue([]);
        setRevisionLastSeenByKey({});
        return;
      }

      const preferredEntry =
        preferredKey ? pool.find((entry) => entry.key === preferredKey) : undefined;
      const chosenKey =
        preferredEntry?.key ??
        pickNextRevisionKey({
          pool,
          stats,
          currentKey: null,
          adaptive,
          queue: [],
          nextStep: 1,
        });
      const chosenEntry = chosenKey ? pool.find((entry) => entry.key === chosenKey) : pool[0];
      if (!chosenEntry) return;

      prepareQuestionOptions(chosenEntry.subject, chosenEntry.question);
      setRevisionTrail([chosenEntry.key]);
      setRevisionCursor(0);
      setRevisionStep(1);
      setRevisionQueue([]);
      setRevisionLastSeenByKey({ [chosenEntry.key]: 1 });
    },
    [prepareQuestionOptions, questions, stats],
  );

  // Test mode handlers
  const handleStartTest = useCallback(() => {
    const session = createTestSession(testConfig, questions, stats);
    if (session.items.length === 0) return;
    setRevisedInCurrentGo(0);
    setActiveTestSession(session);
    setReviewingResult(null);
    setTestPhase('running');
  }, [questions, stats, testConfig]);

  const handleResumeActiveTest = useCallback(() => {
    if (!activeTestSession) return;
    setTestPhase('running');
  }, [activeTestSession]);

  const handleDiscardActiveTest = useCallback(() => {
    setActiveTestSession(null);
    setTestPhase('setup');
  }, []);

  const handleSelectTestIndex = useCallback((index: number) => {
    setActiveTestSession((prev) => {
      if (!prev) return prev;
      const safeIdx = Math.min(Math.max(index, 0), prev.items.length - 1);
      const itemKey = prev.items[safeIdx]?.key;
      const visitedKeys =
        itemKey && !prev.visitedKeys.includes(itemKey)
          ? [...prev.visitedKeys, itemKey]
          : prev.visitedKeys;
      return {
        ...prev,
        currentIndex: safeIdx,
        visitedKeys,
      };
    });
  }, []);

  const handleToggleTestOption = useCallback((itemKey: string, label: string) => {
    setRevisedInCurrentGo(0);
    setActiveTestSession((prev) => {
      if (!prev) return prev;
      const current = prev.answers[itemKey] ?? [];
      const nextSelection = current.includes(label)
        ? current.filter((item) => item !== label)
        : [...current, label];
      const visitedKeys = prev.visitedKeys.includes(itemKey)
        ? prev.visitedKeys
        : [...prev.visitedKeys, itemKey];
      const confirmedNoneKeys = prev.confirmedNoneKeys.includes(itemKey)
        ? prev.confirmedNoneKeys.filter((key) => key !== itemKey)
        : prev.confirmedNoneKeys;

      return {
        ...prev,
        answers: {
          ...prev.answers,
          [itemKey]: nextSelection,
        },
        visitedKeys,
        confirmedNoneKeys,
      };
    });
  }, []);

  const handleToggleTestConfirmNone = useCallback((itemKey: string) => {
    setRevisedInCurrentGo(0);
    setActiveTestSession((prev) => {
      if (!prev) return prev;
      if ((prev.answers[itemKey]?.length ?? 0) > 0) return prev;
      const exists = prev.confirmedNoneKeys.includes(itemKey);
      const confirmedNoneKeys = exists
        ? prev.confirmedNoneKeys.filter((key) => key !== itemKey)
        : [...prev.confirmedNoneKeys, itemKey];
      const visitedKeys = prev.visitedKeys.includes(itemKey)
        ? prev.visitedKeys
        : [...prev.visitedKeys, itemKey];

      return {
        ...prev,
        confirmedNoneKeys,
        visitedKeys,
      };
    });
  }, []);

  const handleToggleTestFlag = useCallback((itemKey: string) => {
    setActiveTestSession((prev) => {
      if (!prev) return prev;
      const exists = prev.flaggedKeys.includes(itemKey);
      const flaggedKeys = exists
        ? prev.flaggedKeys.filter((key) => key !== itemKey)
        : [...prev.flaggedKeys, itemKey];
      return {
        ...prev,
        flaggedKeys,
      };
    });
  }, []);

  const handleFinishTest = useCallback(
    (elapsedSeconds: number, timedOut: boolean) => {
      if (!activeTestSession) return;
      const result = gradeTestSession(activeTestSession, questions, {
        elapsedSeconds,
        timedOut,
      });

      setRevisedInCurrentGo(0);
      setStats((previousStats) => applyTestResultToStats(previousStats, result, questions));
      setTestHistory((previousHistory) => [result, ...previousHistory]);
      setActiveTestSession(null);
      setReviewingResult(result);
      setTestPhase('review');
      restoreQuestion();
    },
    [activeTestSession, questions, restoreQuestion],
  );

  const handleOpenPastResult = useCallback((record: TestResultRecord) => {
    setReviewingResult(record);
    setTestPhase('review');
  }, []);

  const handleDeletePastResult = useCallback(
    (id: string) => {
      setTestHistory((prev) => prev.filter((item) => item.id !== id));
      if (reviewingResult?.id === id) {
        setReviewingResult(null);
        setTestPhase('setup');
      }
    },
    [reviewingResult],
  );

  const handleStartNewTestFromReview = useCallback(() => {
    setReviewingResult(null);
    setTestPhase('setup');
  }, []);

  const handleSubjectChange = useCallback(
    (subject: Subject) => {
      if (!isAllSubjectsActive && subject === currentSubject) return;
      setQuestionNavDirection(subject === 'Chemistry' ? 'next' : 'prev');

      const targetActiveQuestions = questions[subject];

      if (appMode === 'revision') {
        const { unknownCount: targetUnknownCount, usedColors: targetUsedColors } =
          summarizeRevisionScope(questions, stats, subject, false);
        const targetRevisionFilter = resolveRevisionFilterForScope(
          targetUnknownCount,
          targetUsedColors,
          revisionIncludeUnknown,
          revisionFlagColors,
        );
        if (isRevisionAllSubjects) {
          setRevisionAllSubjects(false);
        }
        if (activeRevisionEntry) {
          lastRevisionKeyBySubjectRef.current[activeRevisionEntry.subject] =
            activeRevisionEntry.key;
        }
        const preferredKey =
          activeRevisionEntry && activeRevisionEntry.subject === subject
            ? activeRevisionEntry.key
            : (lastRevisionKeyBySubjectRef.current[subject] ?? null);
        initializeRevisionSession(
          subject,
          false,
          targetRevisionFilter,
          adaptiveRevision,
          preferredKey,
        );
      } else {
        if (practiceAllSubjects) {
          setPracticeAllSubjects(false);
        }
        setPracticeRandomBackStack([]);
        if (subject !== currentSubject) {
          const savedIndex = Math.min(
            practiceIndices[subject],
            Math.max(targetActiveQuestions.length - 1, 0),
          );
          prepareQuestionOptions(subject, targetActiveQuestions[savedIndex]);
        }
      }

      const isKeepingPracticeQuestion = appMode === 'practice' && subject === currentSubject;
      setCurrentSubject(subject);
      const resolvedFilter = resolvePracticeFlagFilterForSubject(
        practiceFlagFilter,
        stats[subject],
      );
      setPracticeFlagFilter(resolvedFilter);
      if (isKeepingPracticeQuestion) {
        clearGrayFlags();
      } else {
        clearTransientQuestionState();
      }
    },
    [
      activeRevisionEntry,
      adaptiveRevision,
      appMode,
      clearGrayFlags,
      clearTransientQuestionState,
      currentSubject,
      practiceFlagFilter,
      initializeRevisionSession,
      isAllSubjectsActive,
      isRevisionAllSubjects,
      practiceAllSubjects,
      practiceIndices,
      prepareQuestionOptions,
      questions,
      revisionFlagColors,
      revisionIncludeUnknown,
      stats,
    ],
  );

  const handleModeChange = useCallback(
    (nextMode: AppMode) => {
      if (nextMode === appMode) return;
      setIsBookExpanded(false);
      setHasExpandedBook(false);
      setQuestionNavDirection('fade');
      restoreQuestion();
      setPracticeRandomBackStack([]);

      if (nextMode === 'revision') {
        const { unknownCount: scopeUnknownCount, usedColors: scopeUsedFlagColors } =
          summarizeRevisionScope(questions, stats, currentSubject, revisionAllSubjects);

        const filteredColors = revisionFlagColors.filter((color) =>
          scopeUsedFlagColors.includes(color),
        );
        let nextIncludeUnknown = revisionIncludeUnknown;
        let nextFlagColors = filteredColors;
        if (
          scopeUnknownCount === 0 &&
          scopeUsedFlagColors.length > 0 &&
          filteredColors.length === 0
        ) {
          nextIncludeUnknown = false;
          nextFlagColors = [scopeUsedFlagColors[0]];
          setRevisionIncludeUnknown(false);
          setRevisionFlagColors(nextFlagColors);
        }

        const nextFilter = resolveRevisionFilterForScope(
          scopeUnknownCount,
          scopeUsedFlagColors,
          nextIncludeUnknown,
          nextFlagColors,
        );
        const activeTrailKey = revisionTrail[revisionCursor] ?? null;
        const targetPool = buildRevisionPool(
          questions,
          stats,
          currentSubject,
          revisionAllSubjects,
          nextFilter,
          null,
        );
        const parsedPinned = revisionPinnedKey ? parseRevisionKey(revisionPinnedKey) : null;
        const canResumePinned =
          Boolean(activeTrailKey) &&
          revisionPinnedKey === activeTrailKey &&
          parsedPinned !== null &&
          (revisionAllSubjects || parsedPinned.subject === currentSubject);
        const canResumeCurrentTrail =
          Boolean(activeTrailKey) &&
          (targetPool.some((entry) => entry.key === activeTrailKey) || canResumePinned);

        if (!canResumeCurrentTrail) {
          initializeRevisionSession(
            currentSubject,
            revisionAllSubjects,
            nextFilter,
            adaptiveRevision,
            lastRevisionKeyBySubjectRef.current[currentSubject] ?? null,
          );
        }
        setLastNonTestMode('revision');
        setAppMode('revision');
        return;
      }

      if (nextMode === 'test') {
        setHasVisitedTest(true);
        setAppMode('test');
        setTestPhase(activeTestSession ? 'running' : reviewingResult ? 'review' : 'setup');
        return;
      }

      if (!(appMode === 'test' && lastNonTestMode === 'practice')) {
        prepareQuestionOptions(currentSubject, practiceQuestion);
      }
      setLastNonTestMode('practice');
      setAppMode('practice');
    },
    [
      activeTestSession,
      adaptiveRevision,
      appMode,
      currentSubject,
      initializeRevisionSession,
      lastNonTestMode,
      practiceQuestion,
      prepareQuestionOptions,
      questions,
      restoreQuestion,
      reviewingResult,
      revisionAllSubjects,
      revisionCursor,
      revisionFlagColors,
      revisionIncludeUnknown,
      revisionPinnedKey,
      revisionTrail,
      stats,
    ],
  );

  const handleToggleRevisionAllSubjects = useCallback(() => {
    const nextAll = !revisionAllSubjects;
    if (!nextAll && activeRevisionEntry) {
      setCurrentSubject(activeRevisionEntry.subject);
    }

    const scopeSubject = !nextAll && activeRevisionEntry ? activeRevisionEntry.subject : currentSubject;
    const { unknownCount: scopeUnknownCount, usedColors: scopeUsedColors } =
      summarizeRevisionScope(questions, stats, scopeSubject, nextAll);

    const nextFilter = resolveRevisionFilterForScope(
      scopeUnknownCount,
      scopeUsedColors,
      revisionIncludeUnknown,
      revisionFlagColors,
    );

    setRevisionAllSubjects(nextAll);
    clearTransientQuestionState();
    initializeRevisionSession(
      scopeSubject,
      nextAll,
      nextFilter,
      adaptiveRevision,
      activeRevisionEntry?.key ?? null,
    );
  }, [
    activeRevisionEntry,
    adaptiveRevision,
    clearTransientQuestionState,
    currentSubject,
    initializeRevisionSession,
    questions,
    revisionAllSubjects,
    revisionFlagColors,
    revisionIncludeUnknown,
    stats,
  ]);

  const handleToggleAdaptiveRevision = useCallback(() => {
    setAdaptiveRevision((prev) => {
      const next = !prev;
      if (!next) {
        setRevisionQueue([]);
      }
      return next;
    });
  }, []);

  const handleToggleRevisionUnknown = useCallback(() => {
    if (unknownRevisionCount === 0) return;
    if (effectiveRevisionFilter.includeUnknown && effectiveRevisionFilter.flagColors.length === 0) {
      return;
    }
    const nextIncludeUnknown = !effectiveRevisionFilter.includeUnknown;
    const nextFilter: RevisionFilterOptions = {
      includeUnknown: nextIncludeUnknown,
      flagColors: effectiveRevisionFilter.flagColors,
    };
    setRevisionIncludeUnknown(nextIncludeUnknown);
    setRevisionFlagColors(effectiveRevisionFilter.flagColors);
    clearTransientQuestionState();
    initializeRevisionSession(
      currentSubject,
      isRevisionAllSubjects,
      nextFilter,
      adaptiveRevision,
      activeRevisionEntry?.key ?? null,
    );
  }, [
    activeRevisionEntry?.key,
    adaptiveRevision,
    clearTransientQuestionState,
    currentSubject,
    effectiveRevisionFilter.flagColors,
    effectiveRevisionFilter.includeUnknown,
    initializeRevisionSession,
    isRevisionAllSubjects,
    unknownRevisionCount,
  ]);

  const handleTogglePracticeAllSubjects = useCallback(() => {
    const nextAll = !practiceAllSubjects;
    setPracticeAllSubjects(nextAll);
    setPracticeRandomBackStack([]);
    clearGrayFlags();
    const nextFilter = resolvePracticeFlagFilterForScope(
      practiceFlagFilter,
      stats,
      currentSubject,
      nextAll,
    );
    setPracticeFlagFilter(nextFilter);
  }, [clearGrayFlags, currentSubject, practiceAllSubjects, practiceFlagFilter, stats]);

  const handleToggleAllSubjects = useCallback(() => {
    if (isRevisionSelected) {
      handleToggleRevisionAllSubjects();
    } else {
      handleTogglePracticeAllSubjects();
    }
  }, [handleTogglePracticeAllSubjects, handleToggleRevisionAllSubjects, isRevisionSelected]);

  const handleTogglePracticeAnyFlagged = useCallback(() => {
    setPracticeFlagFilter((prev) => togglePracticeAnyFlaggedFilter(prev, usedFlagColors));
    setPracticeRandomBackStack([]);
  }, [usedFlagColors]);

  const handleTogglePracticeFlagColor = useCallback((color: QuestionFlagColor) => {
    setPracticeFlagFilter((prev) => togglePracticeFlagColorFilter(prev, color, usedFlagColors));
    setPracticeRandomBackStack([]);
  }, [usedFlagColors]);

  const handleToggleRevisionFlagColor = useCallback(
    (color: QuestionFlagColor) => {
      const nextFilter = toggleRevisionFlagColorFilter(
        effectiveRevisionFilter,
        color,
        unknownRevisionCount,
      );
      if (!nextFilter) {
        return;
      }
      setRevisionIncludeUnknown(nextFilter.includeUnknown);
      setRevisionFlagColors(nextFilter.flagColors);
      clearTransientQuestionState();
      initializeRevisionSession(
        currentSubject,
        isRevisionAllSubjects,
        nextFilter,
        adaptiveRevision,
        activeRevisionEntry?.key ?? null,
      );
    },
    [
      activeRevisionEntry?.key,
      adaptiveRevision,
      clearTransientQuestionState,
      currentSubject,
      effectiveRevisionFilter,
      initializeRevisionSession,
      isRevisionAllSubjects,
      unknownRevisionCount,
    ],
  );

  const handleRandomNextToggle = useCallback(() => {
    setPracticeRandomBackStack([]);
    setRandomNext((prev) => !prev);
  }, []);

  const handleRandomRangeStartChange = useCallback(
    (value: number) => {
      if (!Number.isFinite(value)) return;
      const start = Math.min(Math.max(Math.round(value), 1), randomRangeEnd);
      setRandomRange((previous) => ({ start, end: Math.max(previous.end, start) }));
    },
    [randomRangeEnd],
  );

  const handleRandomRangeEndChange = useCallback(
    (value: number) => {
      if (!Number.isFinite(value)) return;
      const end = Math.min(
        Math.max(Math.round(value), randomRangeStart),
        Math.max(randomRangeMax, randomRangeStart),
      );
      setRandomRange((previous) => ({ start: Math.min(previous.start, end), end }));
    },
    [randomRangeMax, randomRangeStart],
  );

  const handleToggleOption = useCallback(
    (label: string) => {
      if (isEvaluated) return;
      setSelectedLabels((prev) =>
        prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label],
      );
    },
    [isEvaluated],
  );

  const handleNext = useCallback(() => {
    setQuestionNavDirection('next');
    if (isRevisionSelected) {
      if (revisionCursor < revisionTrail.length - 1) {
        const nextCursor = revisionCursor + 1;
        const targetKey = revisionTrail[nextCursor];
        const resolved = targetKey ? getQuestionFromKey(targetKey) : null;
        if (resolved) {
          prepareQuestionOptions(resolved.subject, resolved.question);
          clearTransientQuestionState();
          const targetStats = getQuestionStats(stats, resolved.subject, resolved.question.id);
          if (!matchesRevisionFilter(targetStats, effectiveRevisionFilter)) {
            setRevisionPinnedKey(targetKey);
          }
          setRevisionCursor(nextCursor);
          return;
        }
      }

      const nextStep = revisionStep + 1;
      const nextKey = pickNextRevisionKey({
        pool: effectiveRevisionRandomPool,
        stats,
        currentKey: activeRevisionEntry?.key ?? null,
        adaptive: adaptiveRevision,
        queue: revisionQueue,
        nextStep,
        lastSeenStepByKey: revisionLastSeenByKey,
      });
      if (!nextKey) return;

      const resolved = getQuestionFromKey(nextKey);
      if (!resolved) return;

      prepareQuestionOptions(resolved.subject, resolved.question);
      clearTransientQuestionState();
      const nextTrail = [...revisionTrail.slice(0, revisionCursor + 1), nextKey].slice(
        -MAX_REVISION_TRAIL,
      );
      setRevisionTrail(nextTrail);
      setRevisionCursor(nextTrail.length - 1);
      setRevisionStep(nextStep);
      setRevisionQueue((prev) => clearRetryFromQueue(prev, nextKey));
      setRevisionLastSeenByKey((prev) => ({ ...prev, [nextKey]: nextStep }));
      return;
    }

    if (randomNext) {
      const picked = pickRandomPracticeCandidate(
        practiceRandomCandidates,
        Math.random,
        currentQuestionKey,
      );
      if (!picked) return;
      setPracticeRandomBackStack((prev) => [
        ...prev.slice(-(MAX_REVISION_TRAIL - 1)),
        { subject: currentSubject, index: safePracticeIndex },
      ]);
      prepareQuestionOptions(picked.subject, picked.question);
      setCurrentSubject(picked.subject);
      setPracticeIndexForSubject(picked.subject, picked.index);
      clearTransientQuestionState();
      return;
    }

    if (!practiceNextEntry) return;
    prepareQuestionOptions(practiceNextEntry.subject, practiceNextEntry.question);
    setCurrentSubject(practiceNextEntry.subject);
    setPracticeIndexForSubject(practiceNextEntry.subject, practiceNextEntry.index);
    clearTransientQuestionState();
  }, [
    activeRevisionEntry?.key,
    adaptiveRevision,
    clearTransientQuestionState,
    currentQuestionKey,
    currentSubject,
    effectiveRevisionFilter,
    effectiveRevisionRandomPool,
    getQuestionFromKey,
    isRevisionSelected,
    practiceNextEntry,
    practiceRandomCandidates,
    prepareQuestionOptions,
    randomNext,
    revisionCursor,
    revisionLastSeenByKey,
    revisionQueue,
    revisionStep,
    revisionTrail,
    safePracticeIndex,
    setPracticeIndexForSubject,
    stats,
  ]);

  const handlePrev = useCallback(() => {
    setQuestionNavDirection('prev');
    if (isRevisionSelected) {
      if (revisionCursor <= 0) return;
      const prevCursor = revisionCursor - 1;
      const targetKey = revisionTrail[prevCursor];
      const resolved = targetKey ? getQuestionFromKey(targetKey) : null;
      if (!resolved) return;

      prepareQuestionOptions(resolved.subject, resolved.question);
      clearTransientQuestionState();
      const targetStats = getQuestionStats(stats, resolved.subject, resolved.question.id);
      if (!matchesRevisionFilter(targetStats, effectiveRevisionFilter)) {
        setRevisionPinnedKey(targetKey);
      }
      setRevisionCursor(prevCursor);
      return;
    }

    if (randomNext && practiceRandomBackStack.length > 0) {
      const prevPos = practiceRandomBackStack[practiceRandomBackStack.length - 1];
      const targetQuestion = questions[prevPos.subject][prevPos.index];
      if (targetQuestion) {
        setPracticeRandomBackStack((prev) => prev.slice(0, -1));
        prepareQuestionOptions(prevPos.subject, targetQuestion);
        setCurrentSubject(prevPos.subject);
        setPracticeIndexForSubject(prevPos.subject, prevPos.index);
        clearTransientQuestionState();
        return;
      }
    }

    if (!practicePrevEntry) return;
    prepareQuestionOptions(practicePrevEntry.subject, practicePrevEntry.question);
    setCurrentSubject(practicePrevEntry.subject);
    setPracticeIndexForSubject(practicePrevEntry.subject, practicePrevEntry.index);
    clearTransientQuestionState();
  }, [
    clearTransientQuestionState,
    effectiveRevisionFilter,
    getQuestionFromKey,
    isRevisionSelected,
    practicePrevEntry,
    practiceRandomBackStack,
    prepareQuestionOptions,
    questions,
    randomNext,
    revisionCursor,
    revisionTrail,
    setPracticeIndexForSubject,
    stats,
  ]);

  const handleCheckAnswer = useCallback(() => {
    if (isEvaluated) return;
    const scoreWeight =
      currentQuestion.options.length > 0
        ? displayedOptions.length / currentQuestion.options.length
        : 1;
    const isCorrect = isQuestionAnswerCorrect(displayedOptions, selectedLabels);

    const previousQuestionStats = getQuestionStats(
      stats,
      activeCardSubject,
      currentQuestion.id,
    );
    const nextQuestionStats = recordQuestionAttempt(previousQuestionStats, {
      isCorrect,
      selectedLabels,
      weight: scoreWeight,
      isRevision: isRevisionSelected,
    });

    if (isRevisionSelected) {
      const key = makeRevisionKey(activeCardSubject, currentQuestion.id);
      if (adaptiveRevision) {
        if (!isCorrect) {
          setRevisionQueue((prev) =>
            scheduleIncorrectRetry(prev, key, revisionStep, Math.max(revisionPool.length, 1)),
          );
        } else {
          setRevisionQueue((prev) => clearRetryFromQueue(prev, key));
        }
      }
      if (!matchesRevisionFilter(nextQuestionStats, effectiveRevisionFilter)) {
        setRevisionPinnedKey(key);
      }
      setRevisedInCurrentGo((prev) => prev + 1);
    } else {
      setRevisedInCurrentGo(0);
    }

    setStats((previousStats) => ({
      ...previousStats,
      [activeCardSubject]: {
        ...previousStats[activeCardSubject],
        [currentQuestion.id]: nextQuestionStats,
      },
    }));
    setIsEvaluated(true);
  }, [
    activeCardSubject,
    adaptiveRevision,
    currentQuestion.id,
    currentQuestion.options.length,
    displayedOptions,
    effectiveRevisionFilter,
    isEvaluated,
    isRevisionSelected,
    revisionPool.length,
    revisionStep,
    selectedLabels,
    stats,
  ]);

  const handleTryAgain = useCallback(() => {
    randomizeQuestionOptions(activeCardSubject, currentQuestion);
    setSelectedLabels([]);
    setIsEvaluated(false);
  }, [activeCardSubject, currentQuestion, randomizeQuestionOptions]);

  const triggerCopyPulse = useCallback(() => {
    const stageEl = questionStageRef.current;
    const cardEl = stageEl?.querySelector<HTMLElement>('.question-card');
    const activeTabEls = stageEl?.querySelectorAll<HTMLElement>(
      '.workspace-tabs-layer-active .subject-tab-current, .workspace-tabs-layer-active .subject-tab-active',
    );
    if (cardEl && activeTabEls && activeTabEls.length > 0) {
      const cardRect = cardEl.getBoundingClientRect();
      const cardCenterX = cardRect.left + cardRect.width / 2;
      const tabOrigins = Array.from(activeTabEls, (activeTabEl) => ({
        el: activeTabEl,
        originX: cardCenterX - activeTabEl.getBoundingClientRect().left,
      }));
      for (const { el, originX } of tabOrigins) {
        el.style.setProperty('--copy-tab-origin-x', `${originX}px`);
      }
    }

    const nextPulse = ++copyPulseIdRef.current;
    setCopyPulseKey(nextPulse);
    if (copyPulseTimerRef.current !== null) {
      window.clearTimeout(copyPulseTimerRef.current);
    }
    copyPulseTimerRef.current = window.setTimeout(() => {
      copyPulseTimerRef.current = null;
      setCopyPulseKey((current) => (current === nextPulse ? 0 : current));
    }, 1200);
  }, []);

  const handleCopyCard = useCallback(async () => {
    triggerCopyPulse();

    const cardText = formatQuestionForClipboard(
      activeCardSubject,
      currentQuestion,
      selectedLabels,
      getQuestionStats(stats, activeCardSubject, currentQuestion.id)?.lastResult,
    );

    try {
      await navigator.clipboard.writeText(cardText);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('failed');
    }

    if (copyStatusTimerRef.current !== null) {
      window.clearTimeout(copyStatusTimerRef.current);
    }
    copyStatusTimerRef.current = window.setTimeout(() => {
      copyStatusTimerRef.current = null;
      setCopyStatus('idle');
    }, 2000);
  }, [activeCardSubject, currentQuestion, selectedLabels, stats, triggerCopyPulse]);

  useEffect(() => {
    const handlePreview = () => {
      triggerCopyPulse();
    };
    window.addEventListener('testovac:preview-copy-flash', handlePreview);
    return () => {
      window.removeEventListener('testovac:preview-copy-flash', handlePreview);
    };
  }, [triggerCopyPulse]);

  useLayoutEffect(() => {
    if (copyPulseKey <= 0) return;
    const layoutEl = appLayoutRef.current;
    const stageEl = questionStageRef.current;
    const cardEl = stageEl?.querySelector<HTMLElement>('.question-card');
    const activeTabEls = stageEl
      ? Array.from(
          stageEl.querySelectorAll<HTMLElement>(
            '.workspace-tabs-layer-active .subject-tab-current, .workspace-tabs-layer-active .subject-tab-active',
          ),
        )
      : [];
    if (!layoutEl || !cardEl) return;

    updateEdgeLightChannel('copy', [cardEl], {
      root: layoutEl,
      namedSources: activeTabEls.length > 0 ? { 'active-tab': activeTabEls } : undefined,
    });
  }, [copyPulseKey]);

  const handleSaveCorrection = useCallback(() => {
    if (!editingQuestion) return;
    if (!editingQuestion.question.trim()) {
      setEditError('Enter a question before saving.');
      return;
    }
    if (editingQuestion.options.some((option) => !option.text.trim())) {
      setEditError('Every answer must contain text.');
      return;
    }
    if (!editingQuestion.options.some((option) => option.is_correct)) {
      setEditError('Mark at least one answer as correct.');
      return;
    }

    const trimmedQuestion = editingQuestion.question.trim();
    const trimmedOptions = editingQuestion.options.map((option) => ({
      ...option,
      text: option.text.trim(),
    }));
    const hasContentChanges =
      trimmedQuestion !== currentQuestion.question ||
      trimmedOptions.some((option, index) => {
        const originalOption = currentQuestion.options[index];
        return (
          option.text !== originalOption.text || option.is_correct !== originalOption.is_correct
        );
      });

    if (hasContentChanges) {
      const correctedQuestion: Question = {
        ...editingQuestion,
        question: trimmedQuestion,
        options: trimmedOptions,
      };

      const questionKey = makeRevisionKey(activeCardSubject, correctedQuestion.id);
      setAllOptionOrders((prev) => {
        if (!(questionKey in prev)) return prev;
        const next = { ...prev };
        delete next[questionKey];
        return next;
      });

      setQuestions((previousQuestions) => ({
        ...previousQuestions,
        [activeCardSubject]: previousQuestions[activeCardSubject].map((question) =>
          question.id === correctedQuestion.id ? correctedQuestion : question,
        ),
      }));

      const existingFlag = getQuestionStats(stats, activeCardSubject, correctedQuestion.id)?.flag;
      const nextQuestionStats = existingFlag
        ? setQuestionFlag(setQuestionForcedState(undefined, editingForcedState), existingFlag)
        : setQuestionForcedState(undefined, editingForcedState);
      setStats((previousStats) => {
        const nextSubjectStats = { ...previousStats[activeCardSubject] };
        if (nextQuestionStats) {
          nextSubjectStats[correctedQuestion.id] = nextQuestionStats;
        } else {
          delete nextSubjectStats[correctedQuestion.id];
        }
        return {
          ...previousStats,
          [activeCardSubject]: nextSubjectStats,
        };
      });

      setRevisionPinnedKey(null);
      setSelectedLabels([]);
      setIsEvaluated(false);
    } else {
      const previousQuestionStats = getQuestionStats(
        stats,
        activeCardSubject,
        currentQuestion.id,
      );
      const nextQuestionStats = setQuestionForcedState(previousQuestionStats, editingForcedState);

      setStats((previousStats) => {
        const nextSubjectStats = { ...previousStats[activeCardSubject] };
        if (nextQuestionStats) {
          nextSubjectStats[currentQuestion.id] = nextQuestionStats;
        } else {
          delete nextSubjectStats[currentQuestion.id];
        }
        return {
          ...previousStats,
          [activeCardSubject]: nextSubjectStats,
        };
      });

      if (isRevisionSelected) {
        const key = makeRevisionKey(activeCardSubject, currentQuestion.id);
        if (!matchesRevisionFilter(nextQuestionStats, effectiveRevisionFilter)) {
          setRevisionPinnedKey(key);
        } else if (revisionPinnedKey === key) {
          setRevisionPinnedKey(null);
        }
      }
    }

    closeEditMode();
  }, [
    activeCardSubject,
    closeEditMode,
    currentQuestion.id,
    currentQuestion.options,
    currentQuestion.question,
    editingForcedState,
    editingQuestion,
    effectiveRevisionFilter,
    isRevisionSelected,
    revisionPinnedKey,
    stats,
  ]);

  const handleOpenCorrection = useCallback(() => {
    if (releaseVersionEnabled) return;
    clearGrayFlags();
    if (isEditing && editingQuestion) {
      const hasContentChanges =
        editingQuestion.question !== currentQuestion.question ||
        editingQuestion.options.some((option, index) => {
          const originalOption = currentQuestion.options[index];
          return (
            option.text !== originalOption.text || option.is_correct !== originalOption.is_correct
          );
        });
      const hasForcedStateChange = editingForcedState !== currentQuestionStats?.forcedState;

      if (!hasContentChanges && !hasForcedStateChange) {
        closeEditMode();
      } else {
        handleSaveCorrection();
      }
      return;
    }

    if (editExitTimerRef.current !== null) {
      window.clearTimeout(editExitTimerRef.current);
      editExitTimerRef.current = null;
    }
    setEditingTargetKey(currentQuestionKey);
    setEditingQuestion({
      ...currentQuestion,
      options: currentQuestion.options.map((option) => ({ ...option })),
    });
    setEditingForcedState(currentQuestionStats?.forcedState);
    setEditError('');
    setIsEditing(true);
  }, [
    clearGrayFlags,
    closeEditMode,
    currentQuestion,
    currentQuestionKey,
    currentQuestionStats?.forcedState,
    editingForcedState,
    editingQuestion,
    handleSaveCorrection,
    isEditing,
    releaseVersionEnabled,
  ]);

  const handleResetCorrection = useCallback(() => {
    if (!editingQuestion) return;
    const defaultQuestion = datasetById[activeCardSubject].get(editingQuestion.id);
    if (!defaultQuestion) return;

    setEditingQuestion({
      ...defaultQuestion,
      options: defaultQuestion.options.map((option) => ({ ...option })),
    });
    setEditingForcedState(undefined);
    setEditError('');
  }, [activeCardSubject, editingQuestion]);

  const handleChangeQuestionText = useCallback((text: string) => {
    setEditingQuestion((prev) => (prev ? { ...prev, question: text } : prev));
  }, []);

  const handleToggleOptionCorrect = useCallback((optionIndex: number, isCorrect: boolean) => {
    setEditingQuestion((prev) => {
      if (!prev) return prev;
      const options = prev.options.map((option, index) =>
        index === optionIndex ? { ...option, is_correct: isCorrect } : option,
      );
      return { ...prev, options };
    });
  }, []);

  const handleChangeOptionText = useCallback((optionIndex: number, text: string) => {
    setEditingQuestion((prev) => {
      if (!prev) return prev;
      const options = prev.options.map((option, index) =>
        index === optionIndex ? { ...option, text } : option,
      );
      return { ...prev, options };
    });
  }, []);

  const handleSetQuestionFlag = useCallback(
    (flag: QuestionFlag | undefined) => {
      const currentSubjectStats = stats[activeCardSubject];
      const previousQuestionStats = currentSubjectStats[currentQuestion.id];
      const nextQuestionStats = setQuestionFlag(previousQuestionStats, flag);
      if (nextQuestionStats === previousQuestionStats) {
        return;
      }
      const nextSubjectStats = { ...currentSubjectStats };
      if (nextQuestionStats) {
        nextSubjectStats[currentQuestion.id] = nextQuestionStats;
      } else {
        delete nextSubjectStats[currentQuestion.id];
      }
      const nextAllStats: AllStats = {
        ...stats,
        [activeCardSubject]: nextSubjectStats,
      };
      if (!isRevisionSelected && isPracticeFlagFilterActive(practiceFlagFilter)) {
        setPracticeFlagFilter(
          resolvePracticeFlagFilterForScope(
            practiceFlagFilter,
            nextAllStats,
            currentSubject,
            practiceAllSubjects,
          ),
        );
      } else if (
        isRevisionSelected &&
        !matchesRevisionFilter(nextQuestionStats, effectiveRevisionFilter)
      ) {
        setRevisionPinnedKey(currentQuestionKey);
      }
      setStats((previousStats) => {
        const prevSubj = previousStats[activeCardSubject];
        const prevQ = prevSubj[currentQuestion.id];
        const nextQ = setQuestionFlag(prevQ, flag);
        if (nextQ === prevQ) {
          return previousStats;
        }
        const updatedSubj = { ...prevSubj };
        if (nextQ) {
          updatedSubj[currentQuestion.id] = nextQ;
        } else {
          delete updatedSubj[currentQuestion.id];
        }
        return {
          ...previousStats,
          [activeCardSubject]: updatedSubj,
        };
      });
    },
    [
      activeCardSubject,
      currentQuestion.id,
      currentQuestionKey,
      currentSubject,
      effectiveRevisionFilter,
      isRevisionSelected,
      practiceAllSubjects,
      practiceFlagFilter,
      stats,
    ],
  );

  const handleSelectQuestionFromHistory = useCallback(
    (subject: Subject, index: number) => {
      const targetQuestion = questions[subject][index];
      if (!targetQuestion) return;
      setQuestionNavDirection('fade');
      const targetKey = makeRevisionKey(subject, targetQuestion.id);
      prepareQuestionOptions(subject, targetQuestion);

      if (isRevisionSelected) {
        const isInPool = revisionPool.some((entry) => entry.key === targetKey);
        if (isInPool) {
          const nextStep = revisionStep + 1;
          const nextTrail = [...revisionTrail.slice(0, revisionCursor + 1), targetKey].slice(
            -MAX_REVISION_TRAIL,
          );
          setRevisionTrail(nextTrail);
          setRevisionCursor(nextTrail.length - 1);
          setRevisionStep(nextStep);
          setRevisionQueue((prev) => clearRetryFromQueue(prev, targetKey));
          setRevisionLastSeenByKey((prev) => ({ ...prev, [targetKey]: nextStep }));
        } else {
          setLastNonTestMode('practice');
          setAppMode('practice');
          setCurrentSubject(subject);
          setPracticeIndexForSubject(subject, index);
        }
      } else {
        setPracticeRandomBackStack([]);
        setCurrentSubject(subject);
        setPracticeIndexForSubject(subject, index);
      }

      clearTransientQuestionState();
      const prefersReducedMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    },
    [
      clearTransientQuestionState,
      isRevisionSelected,
      prepareQuestionOptions,
      questions,
      revisionCursor,
      revisionPool,
      revisionStep,
      revisionTrail,
      setPracticeIndexForSubject,
    ],
  );

  const handleToggleExpandHistory = useCallback((key: string) => {
    setExpandedHistoryIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }, []);

  // Aggregated knowledge stats calculations
  const combinedKnowledgeSummary = useMemo(
    () => getCombinedKnowledgeSummary(questions, stats),
    [questions, stats],
  );

  const knowledgeSummary = useMemo(
    () =>
      isAllSubjectsActive
        ? combinedKnowledgeSummary
        : getKnowledgeSummary(questions[activeCardSubject], stats[activeCardSubject]),
    [activeCardSubject, combinedKnowledgeSummary, isAllSubjectsActive, questions, stats],
  );

  const isPrevDisabled = isRevisionSelected
    ? revisionCursor <= 0
    : randomNext && practiceRandomBackStack.length > 0
      ? false
      : !practicePrevEntry;
  const isNextDisabled = isRevisionSelected
    ? revisionCursor >= revisionTrail.length - 1 &&
      !effectiveRevisionRandomPool.some((entry) => entry.key !== activeRevisionEntry?.key)
    : randomNext
      ? !practiceRandomCandidates.some((entry) => entry.key !== currentQuestionKey)
      : !practiceNextEntry;

  const revisionEmptyState = useMemo<QuestionCardEmptyState | null>(() => {
    if (!isRevisionEmpty) return null;
    if (isRevisionAllSubjects) {
      return {
        title:
          knowledgeSummary.answeredCount > 0
            ? 'All caught up across all subjects'
            : 'Nothing to revise yet',
        description:
          "Questions marked Doesn't know, Almost knows, or flagged with a colour will appear here.",
        primaryActionLabel: 'Go to Practice',
        onPrimaryAction: () => handleModeChange('practice'),
      };
    }

    return {
      title:
        knowledgeSummary.answeredCount > 0
          ? `All caught up in ${currentSubject}`
          : `Nothing to revise in ${currentSubject} yet`,
      description:
        "Questions marked Doesn't know, Almost knows, or flagged with a colour will appear here.",
      ...(otherSubjectRevisionCount > 0
        ? {
            secondaryActionLabel: `Switch to ${otherSubject} (${otherSubjectRevisionCount})`,
            onSecondaryAction: () => handleSubjectChange(otherSubject),
          }
        : {}),
      primaryActionLabel: 'Go to Practice',
      onPrimaryAction: () => handleModeChange('practice'),
    };
  }, [
    currentSubject,
    handleModeChange,
    handleSubjectChange,
    isRevisionAllSubjects,
    isRevisionEmpty,
    knowledgeSummary.answeredCount,
    otherSubject,
    otherSubjectRevisionCount,
  ]);

  useEffect(() => {
    if (!effectiveBookExpanded || isSettingsOpen || Boolean(pdfReaderRequest)) {
      return;
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        target.blur();
      }
      setIsBookExpanded(false);
    };

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [effectiveBookExpanded, isSettingsOpen, pdfReaderRequest]);

  useEffect(() => {
    return () => {
      if (rapidNavClearTimerRef.current !== null) {
        window.clearTimeout(rapidNavClearTimerRef.current);
        rapidNavClearTimerRef.current = null;
      }
      delete document.documentElement.dataset.rapidNav;
    };
  }, []);

  useEffect(() => {
    if (
      activePage !== 'workspace' ||
      isTestMode ||
      isEditing ||
      isSettingsOpen ||
      Boolean(pdfReaderRequest) ||
      effectiveBookExpanded ||
      Boolean(revisionEmptyState)
    ) {
      return;
    }

    const ARROW_REPEAT_INTERVAL_MS = 165;

    const clearRapidNav = () => {
      if (rapidNavClearTimerRef.current !== null) {
        window.clearTimeout(rapidNavClearTimerRef.current);
        rapidNavClearTimerRef.current = null;
      }
      delete document.documentElement.dataset.rapidNav;
    };

    const scheduleRapidNavClear = () => {
      if (rapidNavClearTimerRef.current !== null) {
        window.clearTimeout(rapidNavClearTimerRef.current);
      }
      rapidNavClearTimerRef.current = window.setTimeout(() => {
        rapidNavClearTimerRef.current = null;
        delete document.documentElement.dataset.rapidNav;
      }, 280);
    };

    const handleArrowNav = (
      event: KeyboardEvent,
      target: HTMLElement | null,
      direction: 'prev' | 'next',
    ) => {
      if (direction === 'prev' ? isPrevDisabled : isNextDisabled) return;
      event.preventDefault();
      const now = performance.now();
      if (event.repeat) {
        if (now - lastArrowNavAtRef.current < ARROW_REPEAT_INTERVAL_MS) return;
        document.documentElement.dataset.rapidNav = 'true';
        scheduleRapidNavClear();
      } else {
        clearRapidNav();
      }
      lastArrowNavAtRef.current = now;
      blurControlOnArrowNav(target);
      if (direction === 'prev') handlePrev();
      else handleNext();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      if (shouldIgnoreGlobalArrowNav(target)) {
        return;
      }

      if (event.key === 'ArrowLeft') {
        handleArrowNav(event, target, 'prev');
        return;
      }

      if (event.key === 'ArrowRight') {
        handleArrowNav(event, target, 'next');
        return;
      }

      if (event.key === 'Enter') {
        if (
          target &&
          (target.tagName === 'BUTTON' ||
            target.tagName === 'A' ||
            Boolean(target.closest('button, a, [role="button"]')))
        ) {
          return;
        }
        if (!isEvaluated) {
          event.preventDefault();
          handleCheckAnswer();
        }
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        lastArrowNavAtRef.current = 0;
        scheduleRapidNavClear();
      }
    };

    const handleWindowBlur = () => {
      lastArrowNavAtRef.current = 0;
      clearRapidNav();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [
    activePage,
    effectiveBookExpanded,
    handleCheckAnswer,
    handleNext,
    handlePrev,
    isEditing,
    isEvaluated,
    isNextDisabled,
    isPrevDisabled,
    isSettingsOpen,
    isTestMode,
    pdfReaderRequest,
    revisionEmptyState,
  ]);

  const copyEnvClass =
    copyPulseKey > 0
      ? copyPulseKey % 2 === 1
        ? 'copy-env-flash-a'
        : 'copy-env-flash-b'
      : '';

  const copyShutterClass =
    copyPulseKey > 0
      ? copyPulseKey % 2 === 1
        ? 'copy-card-shutter-a'
        : 'copy-card-shutter-b'
      : '';

  const practiceCardClassName = !isTestMode
    ? `question-card-practice ${isEditing ? 'question-card-editing' : ''} ${copyShutterClass}`.trim()
    : '';

  const renderTestPortals = useCallback(
    (hosts: WorkspaceShellHosts) =>
      isRunningTest && activeTestSession ? (
        <TestActiveView
          key={activeTestSession.id}
          hosts={hosts}
          session={activeTestSession}
          questions={questions}
          questionById={questionById}
          onSelectIndex={handleSelectTestIndex}
          onToggleOption={handleToggleTestOption}
          onToggleConfirmNone={handleToggleTestConfirmNone}
          onToggleFlag={handleToggleTestFlag}
          onFinishTest={handleFinishTest}
          onDiscardTest={handleDiscardActiveTest}
        />
      ) : isReviewingTest && reviewingResult ? (
        <TestReviewView
          key={reviewingResult.id}
          hosts={hosts}
          result={reviewingResult}
          questions={questions}
          questionById={questionById}
          onStartNewTest={handleStartNewTestFromReview}
          studyLinksBySubject={studyLinksBySubject}
          onOpenStudyReader={handleOpenStudyReader}
        />
      ) : (
        <KeepAliveLayer isActive={workspaceSection === 'test-setup'}>
          <TestSetupView
            hosts={hosts}
            isActive={workspaceSection === 'test-setup'}
            config={testConfig}
            questions={questions}
            stats={stats}
            questionCounts={questionCounts}
            testHistory={testHistory}
            testSummary={testSummary}
            activeSession={activeTestSession}
            onConfigChange={setTestConfig}
            onStartTest={handleStartTest}
            onResumeActiveTest={handleResumeActiveTest}
            onDiscardActiveTest={handleDiscardActiveTest}
            onOpenPastResult={handleOpenPastResult}
            onDeletePastResult={handleDeletePastResult}
          />
        </KeepAliveLayer>
      ),
    [
      activeTestSession,
      handleDeletePastResult,
      handleDiscardActiveTest,
      handleFinishTest,
      handleOpenPastResult,
      handleResumeActiveTest,
      handleSelectTestIndex,
      handleStartNewTestFromReview,
      handleStartTest,
      handleToggleTestConfirmNone,
      handleOpenStudyReader,
      handleToggleTestFlag,
      handleToggleTestOption,
      isReviewingTest,
      isRunningTest,
      questionById,
      questionCounts,
      questions,
      reviewingResult,
      stats,
      studyLinksBySubject,
      testConfig,
      testHistory,
      testSummary,
      workspaceSection,
    ],
  );

  const handleToggleFakeStats = useCallback(
    (enabled: boolean) => {
      if (enabled) {
        if (!loadStoredFakeStatsBackup()) {
          saveStoredFakeStatsBackup({
            stats,
            testHistory,
          });
        }
        const seed = fakeStatsSeedRef.current;
        const nextFakeStats = buildFakeStats(questions, seed);
        const nextFakeHistory = buildFakeTestHistory(questions, nextFakeStats, seed + 17);
        setStats(nextFakeStats);
        setTestHistory(nextFakeHistory);
        setFakeStatsEnabled(true);
      } else {
        const backup = loadStoredFakeStatsBackup();
        const restoredStats = backup ? stripUnassignedFlags(backup.stats) : EMPTY_ALL_STATS;
        const restoredHistory = backup ? backup.testHistory : [];
        clearStoredFakeStatsBackup();
        setStats(restoredStats);
        setTestHistory(restoredHistory);
        if (
          reviewingResult &&
          !restoredHistory.some((item) => item.id === reviewingResult.id)
        ) {
          setReviewingResult(null);
          setTestPhase('setup');
        }
        setFakeStatsEnabled(false);
      }
      setRevisionPinnedKey(null);
    },
    [questions, reviewingResult, stats, testHistory],
  );

  const handleReseedFakeStats = useCallback(() => {
    if (!fakeStatsEnabled) return;
    fakeStatsSeedRef.current += 97;
    const seed = fakeStatsSeedRef.current;
    const nextFakeStats = buildFakeStats(questions, seed);
    const nextFakeHistory = buildFakeTestHistory(questions, nextFakeStats, seed + 17);
    setStats(nextFakeStats);
    setTestHistory(nextFakeHistory);
    setRevisionPinnedKey(null);
  }, [fakeStatsEnabled, questions]);

  const handleToggleReleaseVersion = useCallback(
    (enabled: boolean) => {
      setReleaseVersionEnabled(enabled);
      if (enabled) {
        closeEditMode();
        setActivePage('workspace');
      }
    },
    [closeEditMode],
  );

  // Pre-mount the Test layer on idle once workspace is open so switching to Test glides cleanly on the very first click
  useEffect(() => {
    if (activePage !== 'workspace' || hasVisitedTest) return;
    if (typeof window === 'undefined') return;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(() => setHasVisitedTest(true), { timeout: 350 });
      return () => {
        win.cancelIdleCallback?.(idleId);
      };
    }
    const timerId = window.setTimeout(() => setHasVisitedTest(true), 120);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [activePage, hasVisitedTest]);

  const handleCloseSettings = useCallback(() => {
    setIsSettingsOpen(false);
  }, []);

  const handleSelectSchool = useCallback((schoolId: SchoolId) => {
    const resolved = getSchoolById(schoolId);
    setSelectedSchoolId(resolved.id);
    schedulePersist('selected-school', () => saveStoredSelectedSchoolId(resolved.id));
  }, []);

  const handleOpenPage = useCallback((page: AppPage) => {
    if (page !== 'workspace') {
      setIsBookExpanded(false);
      setHasExpandedBook(false);
    }
    setActivePage(page);
  }, []);

  const handleStartWorkspaceMode = useCallback(
    (mode: AppMode) => {
      handleModeChange(mode);
      setActivePage('workspace');
    },
    [handleModeChange],
  );

  const handleToggleSettings = useCallback(() => {
    setIsSettingsOpen((prev) => {
      const next = !prev;
      if (next) setHasOpenedSettings(true);
      return next;
    });
  }, []);

  const settingsButton = () => (
    <button
      type="button"
      onClick={handleToggleSettings}
      aria-expanded={isSettingsOpen}
      aria-haspopup="dialog"
      className={`topbar-icon-btn sidebar-nav-btn cursor-pointer ${
        isSettingsOpen ? 'topbar-icon-btn-active' : ''
      }`.trim()}
      aria-label="Settings"
      data-tooltip="Settings"
      data-tooltip-placement="right"
    >
      <SettingsIcon className="h-4 w-4" />
    </button>
  );

  return (
    <div className="app-frame flex min-h-screen w-full bg-slate-100 lg:h-[100dvh] lg:overflow-hidden">
      {!releaseVersionEnabled && (
        <aside className="app-sidebar" aria-label="Left sidebar">
        <div className="sidebar-top">
          <button
            type="button"
            onClick={() => handleOpenPage('home')}
            className={`sidebar-logo-btn cursor-pointer ${
              activePage === 'home' ? 'sidebar-logo-btn-active' : ''
            }`.trim()}
            aria-label="SITO Home"
            data-tooltip="SITO · Home"
            data-tooltip-placement="right"
          >
            <SitoLogo
              className="sidebar-corner-logo"
              ariaHidden
            />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Primary navigation">
          <button
            type="button"
            onClick={() => handleOpenPage('home')}
            aria-current={activePage === 'home' ? 'page' : undefined}
            className={`topbar-icon-btn sidebar-nav-btn cursor-pointer ${
              activePage === 'home' ? 'topbar-icon-btn-active' : ''
            }`.trim()}
            aria-label="Home"
          >
            <HomeIcon className="h-4 w-4" />
            <span className="sidebar-nav-label">Home</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenPage('schools')}
            aria-current={activePage === 'schools' ? 'page' : undefined}
            className={`topbar-icon-btn sidebar-nav-btn cursor-pointer ${
              activePage === 'schools' ? 'topbar-icon-btn-active' : ''
            }`.trim()}
            aria-label="Schools"
          >
            <SchoolIcon className="h-4 w-4" />
            <span className="sidebar-nav-label">Schools</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenPage('workspace')}
            aria-current={activePage === 'workspace' ? 'page' : undefined}
            className={`topbar-icon-btn sidebar-nav-btn cursor-pointer ${
              activePage === 'workspace' ? 'topbar-icon-btn-active' : ''
            }`.trim()}
            aria-label="Learn"
            data-tooltip={activeTestSession ? 'Active test in progress' : undefined}
            data-tooltip-placement="right"
          >
            <LearnIcon className="h-4 w-4" />
            <span className="sidebar-nav-label">Learn</span>
            {activeTestSession && activePage !== 'workspace' && (
              <span className="sidebar-nav-live-dot" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => handleOpenPage('library')}
            aria-current={activePage === 'library' ? 'page' : undefined}
            className={`topbar-icon-btn sidebar-nav-btn cursor-pointer ${
              activePage === 'library' ? 'topbar-icon-btn-active' : ''
            }`.trim()}
            aria-label="Books"
          >
            <LibraryIcon className="h-4 w-4" />
            <span className="sidebar-nav-label">Books</span>
          </button>
        </nav>

        <div className="sidebar-footer">{settingsButton()}</div>
      </aside>
      )}
      <div className="app-main-col relative flex min-h-0 min-w-0 flex-1 flex-col">
        {activePage === 'workspace' && (
          <header className="app-topbar" aria-label="Top bar">
            <div className="app-topbar-left">
              {releaseVersionEnabled ? (
                <div className="topbar-sito-brand">
                  <SitoLogo className="topbar-sito-logo" ariaLabel="SITO" />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => handleOpenPage('home')}
                  className="topbar-sito-brand cursor-pointer"
                  aria-label="SITO Home"
                  data-tooltip="SITO · Home"
                  data-tooltip-placement="bottom"
                >
                  <SitoLogo className="topbar-sito-logo" ariaHidden />
                </button>
              )}
            </div>
            <div className="app-topbar-center app-topbar-center-visible">
              <ModeToggle
                mode={appMode}
                onChange={handleModeChange}
                hasActiveTest={Boolean(activeTestSession)}
              />
              <SchoolBrandBadge
                school={activeSchool}
                schools={SCHOOLS}
                onSelectSchool={handleSelectSchool}
              />
            </div>
            <div className="app-topbar-actions" />
          </header>
        )}
        <main
          className={`app-shell min-w-0 flex-1 ${
            activePage === 'workspace'
              ? 'lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:overflow-hidden'
              : 'app-shell-scrollable lg:min-h-0 lg:overflow-y-auto'
          }`.trim()}
        >
          {activePage === 'home' ? (
            <div key="page-home" className="page-transition-stage">
              <Suspense
                fallback={
                  <PageSuspendSignal label="Loading home" onChange={handlePageSuspendChange} />
                }
              >
                <HomeView
                  activeSchool={activeSchool}
                  onStartMode={handleStartWorkspaceMode}
                />
              </Suspense>
            </div>
          ) : activePage === 'schools' ? (
            <div key="page-schools" className="page-transition-stage">
              <Suspense
                fallback={
                  <PageSuspendSignal label="Loading schools" onChange={handlePageSuspendChange} />
                }
              >
                <SchoolsView
                  schools={SCHOOLS}
                  selectedSchoolId={selectedSchoolId}
                  activeSchoolTotalQuestions={combinedKnowledgeSummary.total}
                  activeSchoolAnsweredQuestions={combinedKnowledgeSummary.answeredCount}
                  onSelectSchool={handleSelectSchool}
                  onLaunchMode={handleStartWorkspaceMode}
                />
              </Suspense>
            </div>
          ) : activePage === 'library' ? (
            <div key="page-library" className="page-transition-stage">
              <Suspense
                fallback={
                  <PageSuspendSignal label="Loading library" onChange={handlePageSuspendChange} />
                }
              >
                <StudyLibraryView
                  availableIds={localStudyIds}
                  onOpenReader={handleOpenStudyReader}
                />
              </Suspense>
            </div>
          ) : (
            <div
              key="page-workspace"
              className="page-transition-stage page-transition-stage-workspace"
            >
            <div
              ref={appLayoutRef}
              data-right-expanded={
                effectiveBookExpanded
                  ? 'true'
                  : hasExpandedBook && rightPanelTab === 'books' && !isTestMode
                    ? 'false'
                    : undefined
              }
              className={`app-layout grid w-full items-start lg:h-full lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1.55fr)_minmax(18.5rem,0.78fr)] lg:grid-rows-[minmax(0,1fr)] ${copyEnvClass}`.trim()}
            >
              <WorkspaceShell
                sectionKey={workspaceSection}
                hasHeaderControls={hasHeaderControls}
                stageRef={questionStageRef}
                cardClassName={practiceCardClassName}
                isStatsCollapsed={isStatsCollapsed}
                onToggleStatsCollapsed={handleToggleStatsCollapsed}
                isRightExpanded={effectiveBookExpanded}
                headerTabs={
                  <SubjectSelector
                    currentSubject={activeCardSubject}
                    onSelectSubject={handleSubjectChange}
                    questionNumber={isRevisionEmpty ? null : currentQuestionNumber}
                    isAllSubjects={isAllSubjectsActive}
                    questionFlag={isRevisionEmpty ? undefined : currentQuestionStats?.flag}
                    copyPulseKey={copyPulseKey}
                  />
                }
            headerControls={null}
            cardContent={
              <QuestionCard
                contentOnly
                currentSubject={activeCardSubject}
                currentQuestion={currentQuestion}
                questionStats={currentQuestionStats}
                displayedOptions={displayedOptions}
                orderedOptions={normalModeOptions}
                selectedLabels={selectedLabels}
                isEvaluated={isEvaluated}
                onToggleOption={handleToggleOption}
                questionFlag={currentQuestionStats?.flag}
                onSetQuestionFlag={handleSetQuestionFlag}
                copyStatus={copyStatus}
                onCopy={handleCopyCard}
                isEditing={isEditing}
                onToggleEdit={handleOpenCorrection}
                editingQuestion={editingQuestion}
                editingForcedState={editingForcedState}
                editDiff={currentQuestionEditDiff}
                onChangeQuestionText={handleChangeQuestionText}
                onToggleOptionCorrect={handleToggleOptionCorrect}
                onChangeOptionText={handleChangeOptionText}
                onSelectEditingForcedState={setEditingForcedState}
                editError={editError}
                onResetCorrection={handleResetCorrection}
                onCancelCorrection={closeEditMode}
                onSaveCorrection={handleSaveCorrection}
                onPrev={handlePrev}
                isPrevDisabled={isPrevDisabled}
                onNext={handleNext}
                isNextDisabled={isNextDisabled}
                onCheckAnswer={handleCheckAnswer}
                onTryAgain={handleTryAgain}
                copyPulseKey={copyPulseKey}
                emptyState={revisionEmptyState}
                navigationDirection={questionNavDirection}
                isRevisionMode={isRevisionSelected}
                isReleaseVersion={releaseVersionEnabled}
                isAskModeActive={effectiveAskModeActive}
                onToggleAskMode={handleToggleAskMode}
                askButtonRef={askButtonRef}
              />
            }
            rightPanelTab={rightPanelTab}
            rightPanelTabs={
              <div className="right-panel-tablist" role="tablist" aria-label="Right panel views">
                <button
                  id="right-panel-tab-history"
                  type="button"
                  role="tab"
                  aria-selected={rightPanelTab === 'history'}
                  aria-controls="right-panel-tabpanel-history"
                  tabIndex={rightPanelTab === 'history' ? 0 : -1}
                  aria-label="History & Stats"
                  data-tooltip="History & Stats"
                  data-tooltip-placement="bottom"
                  onClick={() => handleSelectRightPanelTab('history')}
                  onKeyDown={(e) => handleRightPanelTabKeyDown(e, 'history')}
                  className={`right-panel-tab ${
                    rightPanelTab === 'history' ? 'right-panel-tab-active' : ''
                  }`.trim()}
                >
                  <MasteryIcon className="h-[1.0625rem] w-[1.0625rem] shrink-0" />
                </button>
                <button
                  id="right-panel-tab-books"
                  type="button"
                  role="tab"
                  aria-selected={rightPanelTab === 'books'}
                  aria-controls="right-panel-tabpanel-books"
                  tabIndex={rightPanelTab === 'books' ? 0 : -1}
                  aria-label="Books"
                  data-tooltip="Books"
                  data-tooltip-placement="bottom"
                  onClick={() => handleSelectRightPanelTab('books')}
                  onKeyDown={(e) => handleRightPanelTabKeyDown(e, 'books')}
                  className={`right-panel-tab ${
                    rightPanelTab === 'books' ? 'right-panel-tab-active' : ''
                  }`.trim()}
                >
                  <LearnIcon className="h-[1.0625rem] w-[1.0625rem] shrink-0" />
                </button>
              </div>
            }
            rightPanelBooks={
              hasOpenedBooksTab ? (
                <Suspense
                  fallback={<div className="books-status-note">Loading books…</div>}
                >
                  <BooksPanel
                    currentSubject={activeCardSubject}
                    currentQuestionId={currentQuestion.id}
                    currentQuestionLinks={studyLinksBySubject[activeCardSubject]?.[currentQuestion.id]}
                    availableIds={localStudyIds}
                    askSelection={askSelection}
                    onClearAskSelection={handleClearAskSelection}
                    isExpanded={effectiveBookExpanded}
                    onSetExpanded={handleSetBookExpanded}
                    isActive={rightPanelTab === 'books'}
                  />
                </Suspense>
              ) : null
            }
            statsTop={
              <AccuracyProgressBar
                knowsCount={knowledgeSummary.knowsCount}
                almostCount={knowledgeSummary.almostCount}
                doesntKnowCount={knowledgeSummary.doesntKnowCount}
                answeredCount={knowledgeSummary.answeredCount}
                revisedInGoCount={revisedInCurrentGo}
                toReviseNowCount={revisionPool.length}
                variant={isRevisionSelected ? 'revision' : 'practice'}
              />
            }
            statsDetails={
              <StatsDetails
                unansweredCount={knowledgeSummary.unansweredCount}
                totalQuestions={knowledgeSummary.total}
                answeredCount={knowledgeSummary.answeredCount}
                totalAttempts={knowledgeSummary.totalAttempts}
                averageMasteryPercentage={knowledgeSummary.averageMasteryPercentage}
                keepsForgettingCount={knowledgeSummary.keepsForgettingCount}
                overallRevisedCount={knowledgeSummary.overallRevisedCount}
                isRevisionMode={isRevisionSelected}
                flagSummary={usedFlagSummary}
              />
            }
            sideBody={
              <QuestionHistory
                hideStatsHeader
                questions={questions}
                stats={stats}
                currentSubject={activeCardSubject}
                includeAllSubjects={isAllSubjectsActive}
                precomputedFlagSummary={usedFlagSummary}
                precomputedEntries={
                  effectiveNonTestMode === 'practice' ? practiceOrderedEntries : undefined
                }
                precomputedStaleFilter={
                  effectiveNonTestMode === 'practice' ? practiceSearchIsStale : undefined
                }
                isRevisionMode={isRevisionSelected}
                revisionFilter={effectiveRevisionFilter}
                revisedInGoCount={revisedInCurrentGo}
                toReviseNowCount={revisionPool.length}
                currentQuestionId={isRevisionEmpty ? '' : currentQuestion.id}
                knowledgeSummary={knowledgeSummary}
                historySearch={historySearch}
                onHistorySearchChange={setHistorySearch}
                historySort={historySort}
                onHistorySortChange={setHistorySort}
                expandedHistoryIds={expandedHistoryIds}
                onToggleExpandHistory={handleToggleExpandHistory}
                onSelectQuestion={handleSelectQuestionFromHistory}
                onToggleAllSubjects={handleToggleAllSubjects}
                randomNext={randomNext}
                onToggleRandomNext={handleRandomNextToggle}
                randomRangeStart={randomRangeStart}
                randomRangeEnd={randomRangeEnd}
                randomRangeMax={randomRangeMax}
                onRandomRangeStartChange={handleRandomRangeStartChange}
                onRandomRangeEndChange={handleRandomRangeEndChange}
                practiceFlagFilter={effectivePracticeFlagFilter}
                onTogglePracticeAnyFlagged={handleTogglePracticeAnyFlagged}
                onTogglePracticeFlagColor={handleTogglePracticeFlagColor}
                adaptiveRevision={adaptiveRevision}
                onToggleAdaptiveRevision={handleToggleAdaptiveRevision}
                revisionUnknownCount={unknownRevisionCount}
                onToggleRevisionUnknown={handleToggleRevisionUnknown}
                onToggleRevisionFlagColor={handleToggleRevisionFlagColor}
              />
            }
            renderPortals={hasVisitedTest ? renderTestPortals : undefined}
          />
            </div>
            </div>
          )}
        </main>
        <PageRevealCurtain active={pageCurtain.active} label={pageCurtain.label} />
      </div>
      {releaseVersionEnabled && (
        <button
          type="button"
          onClick={handleToggleSettings}
          aria-expanded={isSettingsOpen}
          aria-haspopup="dialog"
          className={`floating-settings-btn cursor-pointer ${
            isSettingsOpen ? 'floating-settings-btn-active' : ''
          }`.trim()}
          aria-label="Settings"
          data-tooltip="Settings"
          data-tooltip-placement="right"
        >
          <SettingsIcon className="h-4 w-4" />
        </button>
      )}
      {hasOpenedSettings && (
        <Suspense fallback={null}>
          <DebugMenu
            isOpen={isSettingsOpen}
            onClose={handleCloseSettings}
            fakeStatsEnabled={fakeStatsEnabled}
            onToggleFakeStats={handleToggleFakeStats}
            onReseedFakeStats={handleReseedFakeStats}
            releaseVersionEnabled={releaseVersionEnabled}
            onToggleReleaseVersion={handleToggleReleaseVersion}
          />
        </Suspense>
      )}
      {pdfReaderRequest && (
        <Suspense fallback={null}>
          <PdfViewerDialog
            request={pdfReaderRequest}
            availableIds={localStudyIds}
            onClose={handleCloseStudyReader}
            onSelectRequest={handleOpenStudyReader}
          />
        </Suspense>
      )}
      {activePage === 'workspace' && !isTestMode && !isEditing && !isRevisionEmpty && (
        <AskCursorLayer
          isActive={effectiveAskModeActive}
          activeSelection={askSelection}
          isSelectionVisible={rightPanelTab === 'books' && !effectiveBookExpanded}
          cardRef={askCardRef}
          buttonRef={askButtonRef}
          subject={activeCardSubject}
          questionId={currentQuestion.id}
          optionTexts={askOptionTexts}
          onSelect={handleAskSelect}
          onCancel={handleCancelAskMode}
        />
      )}
    </div>
  );
}
