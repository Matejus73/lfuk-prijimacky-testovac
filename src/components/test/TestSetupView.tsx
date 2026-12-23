import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  FLAG_COLOR_OPTIONS,
  FLAG_SORT_ORDER,
  getFlagColorLabel,
} from '../../constants/flags.ts';
import type {
  AllStats,
  Question,
  QuestionFlagColor,
  Subject,
  SubjectTestConfig,
  TestConfig,
  TestHistorySummary,
  TestQuestionFilter,
  TestResultRecord,
  TestSession,
} from '../../types.ts';
import { getCombinedFlagSummary } from '../../utils/scoringUtils.ts';
import {
  loadStoredCustomTestConfig,
  saveStoredCustomTestConfig,
} from '../../utils/storageUtils.ts';
import { schedulePersist } from '../../utils/deferredPersistence.ts';
import { useMotionRef, usePresence } from '../../utils/useAnimationHelpers.ts';
import {
  MAX_TEST_DURATION_MINUTES,
  MIN_TEST_DURATION_MINUTES,
  TEST_OPTIONS_PER_QUESTION,
  areTestConfigsEqual,
  countMatchingQuestionsInRange,
  createDefaultTestQuestionFilter,
  formatDurationHuman,
  formatMinutesLabel,
  formatSignedPoints,
  getDefaultTestPresets,
  getTestConfigDiff,
  isDefaultTestQuestionFilter,
  isTestItemAnswered,
  normalizeSubjectTestConfig,
  normalizeTestConfig,
  type SubjectTestConfigDiff,
  type TestConfigDiff,
} from '../../utils/testUtils.ts';
import {
  AlertTriangleIcon,
  AlmostIcon,
  BookmarkIcon,
  CheckIcon,
  CircleHelpIcon,
  CloseIcon,
  EditIcon,
  MasteryIcon,
  ModifiedIcon,
  PlayIcon,
  ReviseIcon,
  SortAscendingIcon,
  SortBestKnownIcon,
  SortDescendingIcon,
  SortLeastKnownIcon,
  TestIcon,
  TrashIcon,
  TrophyIcon,
} from '../common/Icons.tsx';
import { RollingNumber } from '../common/RollingNumber.tsx';
import { IconButton } from '../common/IconButton.tsx';
import { ToggleSwitch } from '../common/ToggleSwitch.tsx';
import type { WorkspaceShellHosts } from '../layout/WorkspaceShell.tsx';
import { TestSideScrollList } from './TestSideScrollList.tsx';
import { TestSideSearchBar, type TestSideFilterOption } from './TestSideSearchBar.tsx';
import { TestTabBar } from './TestTabBar.tsx';

let cachedCustomTestConfig: { key: string; config: TestConfig } | null = null;

const getCachedCustomTestConfig = (questionCounts: Record<Subject, number>): TestConfig => {
  const key = `${questionCounts.Biology}:${questionCounts.Chemistry}`;
  if (cachedCustomTestConfig && cachedCustomTestConfig.key === key) {
    return cachedCustomTestConfig.config;
  }
  const loaded = loadStoredCustomTestConfig(questionCounts);
  cachedCustomTestConfig = { key, config: loaded };
  return loaded;
};

const persistCustomTestConfig = (
  questionCounts: Record<Subject, number>,
  next: TestConfig,
): void => {
  const key = `${questionCounts.Biology}:${questionCounts.Chemistry}`;
  cachedCustomTestConfig = { key, config: next };
  schedulePersist('custom-test-config', () => saveStoredCustomTestConfig(next));
};

interface TestSetupViewProps {
  hosts: WorkspaceShellHosts;
  isActive?: boolean;
  config: TestConfig;
  questions: Record<Subject, Question[]>;
  stats: AllStats;
  questionCounts: Record<Subject, number>;
  testHistory: TestResultRecord[];
  testSummary: TestHistorySummary;
  activeSession: TestSession | null;
  onConfigChange: (next: TestConfig) => void;
  onStartTest: () => void;
  onResumeActiveTest: () => void;
  onDiscardActiveTest: () => void;
  onOpenPastResult: (result: TestResultRecord) => void;
  onDeletePastResult: (id: string) => void;
}

type TestHistorySort = 'newest' | 'oldest' | 'highest' | 'lowest';

const SUBJECTS: Subject[] = ['Biology', 'Chemistry'];

const HISTORY_SORT_OPTIONS: TestSideFilterOption[] = [
  {
    value: 'newest',
    label: 'Newest',
    icon: <SortDescendingIcon className="sort-option-icon h-3.5 w-3.5 shrink-0" />,
  },
  {
    value: 'oldest',
    label: 'Oldest',
    icon: <SortAscendingIcon className="sort-option-icon h-3.5 w-3.5 shrink-0" />,
  },
  {
    value: 'highest',
    label: 'Highest',
    icon: <SortBestKnownIcon className="sort-option-icon h-3.5 w-3.5 shrink-0" />,
  },
  {
    value: 'lowest',
    label: 'Lowest',
    icon: <SortLeastKnownIcon className="sort-option-icon h-3.5 w-3.5 shrink-0" />,
  },
];

let TEST_DATE_FORMATTER: Intl.DateTimeFormat | null = null;
try {
  TEST_DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
} catch {
  TEST_DATE_FORMATTER = null;
}

const formatTestDate = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  if (TEST_DATE_FORMATTER) {
    return TEST_DATE_FORMATTER.format(date);
  }
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const getScoreToneClass = (percentage: number): string => {
  if (percentage >= 80) return 'text-emerald-800';
  if (percentage >= 50) return 'text-amber-500';
  return 'text-rose-800';
};

const renderScoreIcon = (percentage: number) => {
  if (percentage >= 80) return <CheckIcon className="h-3.5 w-3.5 shrink-0" />;
  if (percentage >= 50) return <AlmostIcon className="h-3.5 w-3.5 shrink-0" />;
  return <CloseIcon className="h-3.5 w-3.5 shrink-0" />;
};

interface SubjectConfigPanelProps {
  subject: Subject;
  config: SubjectTestConfig;
  diff: SubjectTestConfigDiff;
  totalAvailable: number;
  isFiltered: boolean;
  matchingInRangeCount: number;
  onChange: (next: SubjectTestConfig) => void;
  onRegisterFlush?: (fn: (() => SubjectTestConfig | null) | null) => void;
}

function SubjectConfigPanel({
  subject,
  config,
  diff,
  totalAvailable,
  isFiltered,
  matchingInRangeCount,
  onChange,
  onRegisterFlush,
}: SubjectConfigPanelProps) {
  const [focusedField, setFocusedField] = useState<'count' | 'start' | 'end' | null>(null);
  const [draft, setDraft] = useState('');
  const latestDraftStateRef = useRef<{
    focusedField: 'count' | 'start' | 'end' | null;
    draft: string;
    config: SubjectTestConfig;
    totalAvailable: number;
  }>({ focusedField, draft, config, totalAvailable });

  useLayoutEffect(() => {
    latestDraftStateRef.current = { focusedField, draft, config, totalAvailable };
  }, [config, draft, focusedField, totalAvailable]);

  useEffect(() => {
    if (!onRegisterFlush) return;
    const flush = (): SubjectTestConfig | null => {
      const state = latestDraftStateRef.current;
      if (!state.focusedField) return null;
      const parsed = Number.parseInt(state.draft, 10);
      if (!Number.isFinite(parsed)) return null;
      if (state.focusedField === 'count') {
        return normalizeSubjectTestConfig(
          { ...state.config, count: parsed },
          state.totalAvailable,
        );
      }
      if (state.focusedField === 'start') {
        const nextStart = Math.min(Math.max(parsed, 1), state.totalAvailable);
        const nextEnd = Math.max(state.config.rangeEnd, nextStart);
        return normalizeSubjectTestConfig(
          { ...state.config, rangeStart: nextStart, rangeEnd: nextEnd },
          state.totalAvailable,
        );
      }
      const nextEnd = Math.min(Math.max(parsed, 1), state.totalAvailable);
      const nextStart = Math.min(state.config.rangeStart, nextEnd);
      return normalizeSubjectTestConfig(
        { ...state.config, rangeStart: nextStart, rangeEnd: nextEnd },
        state.totalAvailable,
      );
    };
    onRegisterFlush(flush);
    return () => {
      onRegisterFlush(null);
    };
  }, [onRegisterFlush]);

  const rangeSize = Math.max(0, config.rangeEnd - config.rangeStart + 1);
  const effectiveCount = isFiltered
    ? config.count > 0
      ? Math.min(config.count, matchingInRangeCount)
      : 0
    : config.count;
  const maxPoints = effectiveCount * TEST_OPTIONS_PER_QUESTION;
  const isDisabled = effectiveCount === 0;

  const commitField = (field: 'count' | 'start' | 'end', raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed)) {
      if (field === 'count') {
        onChange(normalizeSubjectTestConfig({ ...config, count: parsed }, totalAvailable));
      } else if (field === 'start') {
        const nextStart = Math.min(Math.max(parsed, 1), totalAvailable);
        const nextEnd = Math.max(config.rangeEnd, nextStart);
        onChange(
          normalizeSubjectTestConfig(
            { ...config, rangeStart: nextStart, rangeEnd: nextEnd },
            totalAvailable,
          ),
        );
      } else {
        const nextEnd = Math.min(Math.max(parsed, 1), totalAvailable);
        const nextStart = Math.min(config.rangeStart, nextEnd);
        onChange(
          normalizeSubjectTestConfig(
            { ...config, rangeStart: nextStart, rangeEnd: nextEnd },
            totalAvailable,
          ),
        );
      }
    }
    setFocusedField(null);
  };

  const stepCount = (delta: number) => {
    onChange(
      normalizeSubjectTestConfig({ ...config, count: config.count + delta }, totalAvailable),
    );
  };

  const rangeChanged = diff.rangeStart || diff.rangeEnd;

  return (
    <section className={`test-subject-col ${isDisabled ? 'test-subject-col-muted' : ''}`}>
      <div className="test-config-panel-header">
        <span className="test-config-subject-name">{subject}</span>
        <span className="test-config-pts-badge">
          {config.count === 0 ? (
            'Off'
          ) : isFiltered ? (
            <>
              <RollingNumber value={effectiveCount} align="left" />/
              <RollingNumber value={matchingInRangeCount} align="left" /> avail ·{' '}
              <RollingNumber value={maxPoints} suffix=" pts" align="left" />
            </>
          ) : (
            <RollingNumber value={maxPoints} suffix=" pts" align="left" />
          )}
        </span>
      </div>

      <div className="test-config-grid">
        <div className={`test-config-field ${diff.count ? 'test-config-field-modified' : ''}`}>
          <label
            htmlFor={`test-${subject.toLowerCase()}-count`}
            className="test-config-label inline-flex items-center gap-1"
          >
            {diff.count && (
              <span className="edit-element-icon" aria-hidden="true">
                <ModifiedIcon className="h-3 w-3" />
              </span>
            )}
            <span>Questions</span>
          </label>
          <div className="test-stepper">
            <button
              type="button"
              onClick={() => stepCount(-10)}
              disabled={config.count <= 0}
              className="test-stepper-btn"
              data-tooltip="−10 questions"
              aria-label={`Decrease ${subject} questions by 10`}
            >
              −
            </button>
            <input
              id={`test-${subject.toLowerCase()}-count`}
              type="number"
              min={0}
              max={rangeSize}
              value={focusedField === 'count' ? draft : config.count}
              onFocus={() => {
                setFocusedField('count');
                setDraft(String(config.count));
              }}
              onChange={(event) => {
                const raw = event.target.value;
                setDraft(raw);
                if (raw.trim() === '') return;
                const parsed = Number.parseInt(raw, 10);
                if (Number.isFinite(parsed) && parsed >= 0 && parsed <= rangeSize) {
                  onChange(
                    normalizeSubjectTestConfig({ ...config, count: parsed }, totalAvailable),
                  );
                }
              }}
              onBlur={() => commitField('count', draft)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
              }}
              className={`test-number-input ${diff.count ? 'test-number-input-modified' : ''}`}
            />
            <button
              type="button"
              onClick={() => stepCount(10)}
              disabled={config.count >= rangeSize}
              className="test-stepper-btn"
              data-tooltip="+10 questions"
              aria-label={`Increase ${subject} questions by 10`}
            >
              +
            </button>
          </div>
        </div>
        <div className={`test-config-field ${rangeChanged ? 'test-config-field-modified' : ''}`}>
          <span className="test-config-label inline-flex items-center gap-1">
            {rangeChanged && (
              <span className="edit-element-icon" aria-hidden="true">
                <ModifiedIcon className="h-3 w-3" />
              </span>
            )}
            <span>Range</span>
          </span>
          <div className="test-range-inputs">
            <input
              type="number"
              min={1}
              max={totalAvailable}
              aria-label={`${subject} range start`}
              value={focusedField === 'start' ? draft : config.rangeStart}
              onFocus={() => {
                setFocusedField('start');
                setDraft(String(config.rangeStart));
              }}
              onChange={(event) => {
                const raw = event.target.value;
                setDraft(raw);
                if (raw.trim() === '') return;
                const parsed = Number.parseInt(raw, 10);
                if (Number.isFinite(parsed) && parsed >= 1 && parsed <= config.rangeEnd) {
                  onChange(
                    normalizeSubjectTestConfig({ ...config, rangeStart: parsed }, totalAvailable),
                  );
                }
              }}
              onBlur={() => commitField('start', draft)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
              }}
              className={`test-number-input test-number-input-range ${
                diff.rangeStart ? 'test-number-input-modified' : ''
              }`}
            />
            <span className="test-range-sep">–</span>
            <input
              type="number"
              min={1}
              max={totalAvailable}
              aria-label={`${subject} range end`}
              value={focusedField === 'end' ? draft : config.rangeEnd}
              onFocus={() => {
                setFocusedField('end');
                setDraft(String(config.rangeEnd));
              }}
              onChange={(event) => {
                const raw = event.target.value;
                setDraft(raw);
                if (raw.trim() === '') return;
                const parsed = Number.parseInt(raw, 10);
                if (
                  Number.isFinite(parsed) &&
                  parsed >= config.rangeStart &&
                  parsed <= totalAvailable
                ) {
                  onChange(
                    normalizeSubjectTestConfig({ ...config, rangeEnd: parsed }, totalAvailable),
                  );
                }
              }}
              onBlur={() => commitField('end', draft)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
              }}
              className={`test-number-input test-number-input-range ${
                diff.rangeEnd ? 'test-number-input-modified' : ''
              }`}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

export const TestSetupView = memo(function TestSetupView({
  hosts,
  isActive = true,
  config,
  questions,
  stats,
  questionCounts,
  testHistory,
  testSummary,
  activeSession,
  onConfigChange,
  onStartTest,
  onResumeActiveTest,
  onDiscardActiveTest,
  onOpenPastResult,
  onDeletePastResult,
}: TestSetupViewProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftConfig, setDraftConfig] = useState<TestConfig>(() =>
    normalizeTestConfig(config, questionCounts),
  );
  const [isEditingDuration, setIsEditingDuration] = useState(false);
  const [durationDraft, setDurationDraft] = useState('');
  const subjectFlushRefs = useRef<Partial<Record<Subject, (() => SubjectTestConfig | null) | null>>>({});
  const [sortOption, setSortOption] = useState<TestHistorySort>('newest');
  const [customConfig, setCustomConfig] = useState<TestConfig>(() =>
    getCachedCustomTestConfig(questionCounts),
  );
  const defaultPresets = useMemo(
    () => getDefaultTestPresets(questionCounts),
    [questionCounts],
  );
  const realExamConfig = defaultPresets[0].config;
  const [selectedTabId, setSelectedTabId] = useState<'real-exam' | 'custom'>(() => {
    const initialNormalized = normalizeTestConfig(config, questionCounts);
    return areTestConfigsEqual(initialNormalized, realExamConfig) ? 'real-exam' : 'custom';
  });

  if (!isActive && isEditing) {
    setIsEditing(false);
    setIsEditingDuration(false);
  }

  const { shouldRender: shouldRenderEditor, isVisible: isEditorOpen } = usePresence(isEditing, 320);

  const normalizedCurrent = useMemo(
    () => normalizeTestConfig(config, questionCounts),
    [config, questionCounts],
  );
  const normalizedDraft = useMemo(
    () => normalizeTestConfig(draftConfig, questionCounts),
    [draftConfig, questionCounts],
  );
  const displayedConfig = isEditing ? normalizedDraft : normalizedCurrent;

  const activePresetLabel = selectedTabId === 'real-exam' ? 'Real Exam' : 'Custom';
  const activePresetConfig = selectedTabId === 'real-exam' ? realExamConfig : customConfig;
  const diff = useMemo<TestConfigDiff>(
    () => getTestConfigDiff(displayedConfig, activePresetConfig),
    [activePresetConfig, displayedConfig],
  );

  const isFiltered = !isDefaultTestQuestionFilter(displayedConfig.questionFilter);

  const matchingInRangeCounts = useMemo(
    () => ({
      Biology: countMatchingQuestionsInRange(
        questions.Biology,
        stats.Biology,
        displayedConfig.Biology.rangeStart,
        displayedConfig.Biology.rangeEnd,
        displayedConfig.questionFilter,
      ),
      Chemistry: countMatchingQuestionsInRange(
        questions.Chemistry,
        stats.Chemistry,
        displayedConfig.Chemistry.rangeStart,
        displayedConfig.Chemistry.rangeEnd,
        displayedConfig.questionFilter,
      ),
    }),
    [
      displayedConfig.Biology.rangeEnd,
      displayedConfig.Biology.rangeStart,
      displayedConfig.Chemistry.rangeEnd,
      displayedConfig.Chemistry.rangeStart,
      displayedConfig.questionFilter,
      questions.Biology,
      questions.Chemistry,
      stats.Biology,
      stats.Chemistry,
    ],
  );

  const usedFlags = useMemo(
    () => (shouldRenderEditor ? getCombinedFlagSummary(questions, stats) : []),
    [questions, shouldRenderEditor, stats],
  );
  const flagCountMap = useMemo(
    () => new Map(usedFlags.map((item) => [item.color, item.count])),
    [usedFlags],
  );
  const availableFlagColors = useMemo(() => {
    const colors = new Set<QuestionFlagColor>(FLAG_COLOR_OPTIONS.map((option) => option.value));
    for (const item of usedFlags) {
      colors.add(item.color);
    }
    for (const color of displayedConfig.questionFilter.flagColors) {
      colors.add(color);
    }
    return Array.from(colors).sort((a, b) => FLAG_SORT_ORDER[a] - FLAG_SORT_ORDER[b]);
  }, [displayedConfig.questionFilter.flagColors, usedFlags]);

  const effectiveBioCount = isFiltered
    ? displayedConfig.Biology.count > 0
      ? Math.min(displayedConfig.Biology.count, matchingInRangeCounts.Biology)
      : 0
    : displayedConfig.Biology.count;
  const effectiveChemCount = isFiltered
    ? displayedConfig.Chemistry.count > 0
      ? Math.min(displayedConfig.Chemistry.count, matchingInRangeCounts.Chemistry)
      : 0
    : displayedConfig.Chemistry.count;

  const totalQuestions = effectiveBioCount + effectiveChemCount;
  const totalMaxPoints = totalQuestions * TEST_OPTIONS_PER_QUESTION;
  const canStart = totalQuestions > 0;

  const updateQuestionFilter = (
    updater: (prev: TestQuestionFilter) => TestQuestionFilter,
  ) => {
    setDraftConfig((prev) => ({
      ...prev,
      questionFilter: updater(prev.questionFilter),
    }));
  };

  const handleToggleFlagFilter = (color: QuestionFlagColor) => {
    updateQuestionFilter((prev) => {
      const hasColor = prev.flagColors.includes(color);
      const nextColors = hasColor
        ? prev.flagColors.filter((item) => item !== color)
        : [...prev.flagColors, color].sort((a, b) => FLAG_SORT_ORDER[a] - FLAG_SORT_ORDER[b]);
      return {
        ...prev,
        flagColors: nextColors,
      };
    });
  };

  const commitDuration = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed)) {
      const clamped = Math.min(
        Math.max(parsed, MIN_TEST_DURATION_MINUTES),
        MAX_TEST_DURATION_MINUTES,
      );
      setDraftConfig((prev) => ({ ...prev, durationMinutes: clamped }));
    }
    setIsEditingDuration(false);
  };

  const activeAnsweredCount = activeSession
    ? activeSession.items.filter((item) => isTestItemAnswered(activeSession, item.key)).length
    : 0;

  const sortedHistory = useMemo(() => {
    const indexed = testHistory.map((record, index) => ({ record, index }));
    if (sortOption === 'oldest') return [...indexed].reverse();
    if (sortOption === 'highest') {
      return [...indexed].sort((a, b) => b.record.percentage - a.record.percentage);
    }
    if (sortOption === 'lowest') {
      return [...indexed].sort((a, b) => a.record.percentage - b.record.percentage);
    }
    return indexed;
  }, [sortOption, testHistory]);

  const clampedAvgPct = Math.min(Math.max(testSummary.averagePercentage, 0), 100);

  const hasResettableChanges = diff.hasChanges;
  const hasDraftChangesFromCurrent = !areTestConfigsEqual(normalizedDraft, normalizedCurrent);

  const handleSelectTab = (tabId: string) => {
    const nextTabId = tabId === 'custom' ? 'custom' : 'real-exam';
    const targetConfig = nextTabId === 'real-exam' ? realExamConfig : customConfig;
    setSelectedTabId(nextTabId);
    setIsEditing(false);
    setIsEditingDuration(false);
    onConfigChange(normalizeTestConfig(targetConfig, questionCounts));
  };

  const handleResetToCustom = () => {
    setDraftConfig(normalizeTestConfig(activePresetConfig, questionCounts));
    setIsEditingDuration(false);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setIsEditingDuration(false);
  };

  const handleSaveCustomConfig = () => {
    let pendingConfig: TestConfig = { ...normalizedDraft };
    for (const subject of SUBJECTS) {
      const flushed = subjectFlushRefs.current[subject]?.();
      if (flushed) {
        pendingConfig = {
          ...pendingConfig,
          [subject]: flushed,
        };
      }
    }
    if (isEditingDuration) {
      const parsed = Number.parseInt(durationDraft, 10);
      if (Number.isFinite(parsed)) {
        pendingConfig = {
          ...pendingConfig,
          durationMinutes: Math.min(
            Math.max(parsed, MIN_TEST_DURATION_MINUTES),
            MAX_TEST_DURATION_MINUTES,
          ),
        };
      }
    }
    const nextConfig = normalizeTestConfig(pendingConfig, questionCounts);
    setCustomConfig(nextConfig);
    persistCustomTestConfig(questionCounts, nextConfig);
    setSelectedTabId('custom');
    onConfigChange(nextConfig);
    setIsEditing(false);
    setIsEditingDuration(false);
  };

  const handleEditCustomTab = () => {
    if (selectedTabId !== 'custom') {
      const nextCustom = normalizeTestConfig(customConfig, questionCounts);
      setSelectedTabId('custom');
      onConfigChange(nextCustom);
      setDraftConfig(nextCustom);
      setIsEditingDuration(false);
      setIsEditing(true);
      return;
    }

    if (!isEditing) {
      setDraftConfig(normalizedCurrent);
      setIsEditingDuration(false);
      setIsEditing(true);
      return;
    }

    if (!hasDraftChangesFromCurrent) {
      handleCancelEdit();
    } else {
      handleSaveCustomConfig();
    }
  };

  const activeFilter = displayedConfig.questionFilter;
  const hasAnyActiveFilterOption =
    activeFilter.known ||
    activeFilter.unknown ||
    activeFilter.unanswered ||
    activeFilter.keepsForgetting ||
    activeFilter.flagColors.length > 0;

  useLayoutEffect(() => {
    const shellEl = hosts.cardShell;
    const cardEl = hosts.cardFrame;
    if (!isActive) {
      shellEl?.classList.remove('test-setup-card-shell');
      return;
    }
    shellEl?.classList.add('test-setup-card-shell');
    return () => {
      shellEl?.classList.remove('test-setup-card-shell');
      cardEl?.classList.remove('question-card-editing');
    };
  }, [hosts.cardFrame, hosts.cardShell, isActive]);

  useLayoutEffect(() => {
    const cardEl = hosts.cardFrame;
    if (!isActive || !cardEl) return;
    cardEl.classList.toggle('question-card-editing', isEditing);
  }, [hosts.cardFrame, isActive, isEditing]);

  useEffect(() => {
    if (!isActive || isEditing) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key !== 'Enter') return;
      if (
        typeof document !== 'undefined' &&
        document.querySelector('dialog[open], .settings-modal-window-open')
      ) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'BUTTON' ||
          target.tagName === 'A' ||
          target.isContentEditable ||
          Boolean(
            target.closest('button, a, [role="button"], [role="listbox"], [role="dialog"]'),
          ))
      ) {
        return;
      }
      if (activeSession) {
        event.preventDefault();
        onResumeActiveTest();
      } else if (canStart) {
        event.preventDefault();
        onStartTest();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeSession, canStart, isActive, isEditing, onResumeActiveTest, onStartTest]);

  const presetTitleMotionRef = useMotionRef<HTMLHeadingElement>(selectedTabId, 'fade', {
    variant: 'text',
  });
  const filterSummaryKey = `${activeFilter.known ? 1 : 0}${activeFilter.unknown ? 1 : 0}${
    activeFilter.unanswered ? 1 : 0
  }${activeFilter.keepsForgetting ? 1 : 0}:${activeFilter.flagColors.join(',')}`;
  const filterMotionRef = useMotionRef<HTMLDivElement>(filterSummaryKey, 'fade', {
    variant: 'text',
  });
  const timeStateMotionRef = useMotionRef<HTMLElement>(
    displayedConfig.timerEnabled ? 'on' : 'off',
    'fade',
    { variant: 'text' },
  );
  const historyListMotionRef = useMotionRef<HTMLDivElement>(sortOption, 'fade');

  const [lastActiveSessionSummary, setLastActiveSessionSummary] = useState<{
    answeredCount: number;
    total: number;
  } | null>(() =>
    activeSession ? { answeredCount: activeAnsweredCount, total: activeSession.items.length } : null,
  );
  if (
    activeSession &&
    (lastActiveSessionSummary?.answeredCount !== activeAnsweredCount ||
      lastActiveSessionSummary?.total !== activeSession.items.length)
  ) {
    setLastActiveSessionSummary({ answeredCount: activeAnsweredCount, total: activeSession.items.length });
  }

  return (
    <>
      {hosts.headerTabs &&
        createPortal(
          <TestTabBar
            variant="presets"
            tabs={[
              {
                id: 'real-exam',
                label: 'Real Exam',
                icon: <TestIcon className="h-3.5 w-3.5 shrink-0 text-blue-600" />,
                hideBadgeWhenInactive: true,
                badge: (
                  <span className="whitespace-nowrap">
                    <RollingNumber
                      value={
                        selectedTabId === 'real-exam'
                          ? totalQuestions
                          : realExamConfig.Biology.count + realExamConfig.Chemistry.count
                      }
                      suffix=" Q"
                      align="right"
                    />
                  </span>
                ),
              },
              {
                id: 'custom',
                label: 'Custom',
                hideBadgeWhenInactive: true,
                badge: (
                  <span className="whitespace-nowrap">
                    <RollingNumber
                      value={
                        selectedTabId === 'custom'
                          ? totalQuestions
                          : customConfig.Biology.count + customConfig.Chemistry.count
                      }
                      suffix=" Q"
                      align="right"
                    />
                  </span>
                ),
              },
            ]}
            activeTabId={selectedTabId}
            onSelectTab={handleSelectTab}
          />,
          hosts.headerTabs,
        )}

      {hosts.card &&
        createPortal(
          <>
            <div className="question-card-actions">
              <IconButton
                onClick={handleEditCustomTab}
                title={isEditing ? 'Close editor' : 'Edit Custom test'}
                ariaLabel={isEditing ? 'Save or close custom editor' : 'Edit Custom test'}
                ariaPressed={isEditing}
                isActive={isEditing}
                activeTone="edit"
              >
                <EditIcon />
              </IconButton>
            </div>
            <div data-card-morph-body="" className="flex min-h-0 flex-1 flex-col">
            <div className="test-setup-body test-setup-body-compact min-h-0 flex-1 overflow-y-auto pr-1">
              <div
                className={`test-drawer shrink-0 ${activeSession ? 'test-drawer-open' : ''}`.trim()}
                inert={!activeSession}
                aria-hidden={!activeSession}
              >
                <div className="test-drawer-inner">
                  {lastActiveSessionSummary && (
                    <div className="test-resume-banner">
                      <span className="text-sm font-semibold tabular-nums text-gray-900">
                        In progress ·{' '}
                        <RollingNumber value={lastActiveSessionSummary.answeredCount} align="left" />/
                        <RollingNumber value={lastActiveSessionSummary.total} align="left" />
                      </span>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          disabled={!activeSession}
                          onClick={onDiscardActiveTest}
                          className="test-inline-btn test-inline-btn-muted cursor-pointer"
                        >
                          Discard
                        </button>
                        <button
                          type="button"
                          disabled={!activeSession}
                          onClick={onResumeActiveTest}
                          className="test-inline-btn test-inline-btn-primary cursor-pointer"
                        >
                          Resume
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Read-only Exam Specifications view */}
              <div
                className={`test-drawer test-specs-drawer ${
                  !isEditing ? 'test-drawer-open test-specs-drawer-open' : ''
                }`}
                inert={isEditing}
                aria-hidden={isEditing}
              >
                <div className="test-drawer-inner test-specs-drawer-inner">
                  <div className="test-specs-view">
                    <div className="test-specs-header">
                      <h2 ref={presetTitleMotionRef} className="test-specs-title">
                        {activePresetLabel}
                      </h2>
                      {isFiltered && (
                        <div
                          ref={filterMotionRef}
                          className="test-specs-filters"
                          aria-label="Included questions"
                        >
                          <span className="test-specs-filters-label">Include:</span>
                          {!hasAnyActiveFilterOption ? (
                            <span className="test-specs-filter-pill test-specs-filter-pill-none">
                              None selected
                            </span>
                          ) : (
                            <>
                                {activeFilter.known && (
                                  <span className="test-specs-filter-pill test-specs-filter-pill-known">
                                    <CheckIcon className="h-3 w-3 shrink-0" strokeWidth={2.75} />
                                    <span>Known</span>
                                  </span>
                                )}
                                {activeFilter.unknown && (
                                  <span className="test-specs-filter-pill test-specs-filter-pill-unknown">
                                    <ReviseIcon className="h-3 w-3 shrink-0" strokeWidth={2.2} />
                                    <span>Unknown</span>
                                  </span>
                                )}
                                {activeFilter.unanswered && (
                                  <span className="test-specs-filter-pill test-specs-filter-pill-unanswered">
                                    <CircleHelpIcon className="h-3 w-3 shrink-0" strokeWidth={2.2} />
                                    <span>Unanswered</span>
                                  </span>
                                )}
                                {activeFilter.keepsForgetting && (
                                  <span className="test-specs-filter-pill test-specs-filter-pill-forgetting">
                                    <AlertTriangleIcon className="h-3 w-3 shrink-0" strokeWidth={2.2} />
                                    <span>Keeps forgetting</span>
                                  </span>
                                )}
                                {activeFilter.flagColors.map((color) => (
                                  <span
                                    key={color}
                                    className={`test-specs-filter-pill test-specs-filter-pill-flag flag-color-circle-${color}`}
                                  >
                                    <BookmarkIcon filled className="h-3 w-3 shrink-0" strokeWidth={2.2} />
                                    <span>{getFlagColorLabel(color)}</span>
                                  </span>
                                ))}
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="test-specs-columns">
                      {SUBJECTS.map((subject) => {
                        const subjectConfig = displayedConfig[subject];
                        const matchingCount = matchingInRangeCounts[subject];
                        const effectiveCount = isFiltered
                          ? subjectConfig.count > 0
                            ? Math.min(subjectConfig.count, matchingCount)
                            : 0
                          : subjectConfig.count;
                        const maxPoints = effectiveCount * TEST_OPTIONS_PER_QUESTION;
                        const isMuted = effectiveCount === 0;

                        return (
                          <section
                            key={subject}
                            className={`test-spec-subject-col ${
                              isMuted ? 'test-subject-col-muted' : ''
                            }`}
                          >
                            <h3 className="test-spec-subject-name">{subject}</h3>

                            <div className="test-spec-subject-body">
                              <div className="test-spec-hero">
                                {subjectConfig.count === 0 ? (
                                  <span className="test-spec-hero-off">Off</span>
                                ) : (
                                  <>
                                    <RollingNumber
                                      value={effectiveCount}
                                      align="left"
                                      className="test-spec-hero-count"
                                    />
                                    <span className="test-spec-hero-unit">
                                      {isFiltered && effectiveCount < subjectConfig.count ? (
                                        <>
                                          / <RollingNumber value={subjectConfig.count} align="left" />{' '}
                                          questions
                                        </>
                                      ) : effectiveCount === 1 ? (
                                        'question'
                                      ) : (
                                        'questions'
                                      )}
                                    </span>
                                  </>
                                )}
                              </div>

                              {isFiltered && subjectConfig.count > 0 && (
                                <p className="test-spec-filter-note">
                                  <RollingNumber value={matchingCount} align="left" /> matching{' '}
                                  {matchingCount === 1 ? 'question' : 'questions'} in range
                                </p>
                              )}

                              <dl className="test-spec-dl">
                                <div className="test-spec-dl-row">
                                  <dt className="test-spec-dt">Range</dt>
                                  <dd className="test-spec-dd">
                                    <RollingNumber value={subjectConfig.rangeStart} align="left" /> –{' '}
                                    <RollingNumber value={subjectConfig.rangeEnd} align="left" />
                                  </dd>
                                </div>
                                <div className="test-spec-dl-row">
                                  <dt className="test-spec-dt">Max points</dt>
                                  <dd
                                    className={`test-spec-dd ${
                                      effectiveCount > 0 ? 'text-blue-600' : 'test-spec-muted-val'
                                    }`}
                                  >
                                    <RollingNumber value={maxPoints} suffix=" pts" align="left" />
                                  </dd>
                                </div>
                              </dl>
                            </div>
                          </section>
                        );
                      })}
                    </div>

                    <dl className="test-specs-totals">
                      <div className="test-specs-total-item">
                        <dt className="test-specs-total-label">Total</dt>
                        <dd className="test-specs-total-value">
                          <RollingNumber value={totalQuestions} align="left" />{' '}
                          {totalQuestions === 1 ? 'question' : 'questions'}
                        </dd>
                      </div>
                      <div className="test-specs-total-item">
                        <dt className="test-specs-total-label">Max score</dt>
                        <dd className="test-specs-total-value text-blue-600">
                          <RollingNumber value={totalMaxPoints} suffix=" pts" align="left" />
                        </dd>
                      </div>
                      <div className="test-specs-total-item">
                        <dt className="test-specs-total-label">Time</dt>
                        <dd
                          ref={timeStateMotionRef}
                          className={`test-specs-total-value ${
                            !displayedConfig.timerEnabled ? 'test-spec-muted-val' : ''
                          }`.trim()}
                        >
                          {displayedConfig.timerEnabled ? (
                            displayedConfig.durationMinutes >= 60 ? (
                              <>
                                {formatMinutesLabel(displayedConfig.durationMinutes)} (
                                <RollingNumber
                                  value={displayedConfig.durationMinutes}
                                  suffix=" min"
                                  align="left"
                                />
                                )
                              </>
                            ) : (
                              <RollingNumber
                                value={displayedConfig.durationMinutes}
                                suffix=" min"
                                align="left"
                              />
                            )
                          ) : (
                            'Off'
                          )}
                        </dd>
                      </div>
                    </dl>

                    <section className="test-scoring-info" aria-label="Bodovanie">
                      <div className="test-scoring-info-header">
                        <span className="test-scoring-info-title-wrap">
                          <CircleHelpIcon className="h-4 w-4 shrink-0 text-blue-600" />
                          <h3 className="test-scoring-info-title">Bodovanie</h3>
                        </span>
                        <span className="test-scoring-info-range">−4 až +4 b / otázku</span>
                      </div>
                      <ul className="test-scoring-info-list">
                        <li>
                          Každá otázka má <strong>4 možnosti</strong> (správnych môže byť{' '}
                          <strong>0 až 4</strong>). Každá možnosť sa hodnotí samostatne:{' '}
                          <strong className="test-score-plus">+1 b</strong> za správnu odpoveď alebo
                          ponechanie nepravdivej prázdnej,{' '}
                          <strong className="test-score-minus">−1 b</strong> za chybu.
                        </li>
                        <li>
                          Výsledok otázky je <strong>+4, +2, 0, −2 alebo −4 b</strong>. Ak sú všetky
                          možnosti nepravdivé, zvoľte <strong>None</strong>.
                        </li>
                        <li>
                          Váha na prijímacích skúškach LFUK:{' '}
                          <strong>42 % Biológia + 42 % Chémia</strong> (spolu 84 %).
                        </li>
                      </ul>
                    </section>
                  </div>
                </div>
              </div>

              {/* Edit mode controls: Biology/Chemistry inputs, Question inclusion & Time controls */}
              <div
                className={`test-drawer ${isEditorOpen ? 'test-drawer-open' : ''}`}
                inert={!isEditorOpen}
                aria-hidden={!isEditorOpen}
              >
                <div className="test-drawer-inner">
                  {shouldRenderEditor && (
                    <>
                  <div
                    className={`edit-actions-spacer shrink-0 ${
                      !activeSession ? 'edit-actions-spacer-open' : ''
                    }`}
                    aria-hidden="true"
                  >
                    <div className="edit-actions-spacer-inner">
                      <div className="h-7" />
                    </div>
                  </div>
                  <div className="test-subjects-split">
                    {SUBJECTS.map((subject) => (
                      <SubjectConfigPanel
                        key={subject}
                        subject={subject}
                        config={displayedConfig[subject]}
                        diff={diff[subject]}
                        totalAvailable={questionCounts[subject]}
                        isFiltered={isFiltered}
                        matchingInRangeCount={matchingInRangeCounts[subject]}
                        onRegisterFlush={(fn) => {
                          subjectFlushRefs.current[subject] = fn;
                        }}
                        onChange={(nextSubjectConfig) =>
                          setDraftConfig((prev) => ({
                            ...prev,
                            [subject]: nextSubjectConfig,
                          }))
                        }
                      />
                    ))}
                  </div>

                  <div className="test-filter-settings-row">
                    <div className="test-filter-header">
                      <span
                        className={`test-filter-label inline-flex items-center gap-1 ${
                          diff.questionFilter ? 'test-filter-label-modified' : ''
                        }`}
                      >
                        {diff.questionFilter && (
                          <span className="edit-element-icon" aria-hidden="true">
                            <ModifiedIcon className="h-3 w-3" />
                          </span>
                        )}
                        <span>Include</span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftConfig((prev) => ({
                            ...prev,
                            questionFilter: createDefaultTestQuestionFilter(),
                          }))
                        }
                        disabled={!isEditing || !isFiltered}
                        tabIndex={isEditing && isFiltered ? 0 : -1}
                        aria-hidden={!isFiltered}
                        data-tooltip="Reset to default (Known, Unknown, Unanswered)"
                        className={`test-filter-reset-btn cursor-pointer ${
                          isFiltered ? '' : 'test-filter-reset-btn-hidden'
                        }`.trim()}
                      >
                        All
                      </button>
                    </div>

                    <div className="test-filter-controls">
                      <div className="test-filter-chips" role="group" aria-label="Include question types">
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestionFilter((prev) => ({ ...prev, known: !prev.known }))
                          }
                          disabled={!isEditing}
                          tabIndex={isEditing ? 0 : -1}
                          aria-pressed={activeFilter.known}
                          data-tooltip="Include mastered questions"
                          className={`test-filter-chip test-filter-chip-known cursor-pointer ${
                            activeFilter.known ? 'test-filter-chip-selected' : ''
                          }`}
                        >
                          <CheckIcon className="h-3 w-3 shrink-0" strokeWidth={2.75} />
                          <span>Known</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            updateQuestionFilter((prev) => ({ ...prev, unknown: !prev.unknown }))
                          }
                          disabled={!isEditing}
                          tabIndex={isEditing ? 0 : -1}
                          aria-pressed={activeFilter.unknown}
                          data-tooltip="Include questions needing revision"
                          className={`test-filter-chip test-filter-chip-unknown cursor-pointer ${
                            activeFilter.unknown ? 'test-filter-chip-selected' : ''
                          }`}
                        >
                          <ReviseIcon className="h-3 w-3 shrink-0" strokeWidth={2.2} />
                          <span>Unknown</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            updateQuestionFilter((prev) => ({
                              ...prev,
                              unanswered: !prev.unanswered,
                            }))
                          }
                          disabled={!isEditing}
                          tabIndex={isEditing ? 0 : -1}
                          aria-pressed={activeFilter.unanswered}
                          data-tooltip="Include never-answered questions"
                          className={`test-filter-chip test-filter-chip-unanswered cursor-pointer ${
                            activeFilter.unanswered ? 'test-filter-chip-selected' : ''
                          }`}
                        >
                          <CircleHelpIcon className="h-3 w-3 shrink-0" strokeWidth={2.2} />
                          <span>Unanswered</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            updateQuestionFilter((prev) => ({
                              ...prev,
                              keepsForgetting: !prev.keepsForgetting,
                            }))
                          }
                          disabled={!isEditing}
                          tabIndex={isEditing ? 0 : -1}
                          aria-pressed={activeFilter.keepsForgetting}
                          data-tooltip="Include repeatedly missed questions"
                          className={`test-filter-chip test-filter-chip-forgetting cursor-pointer ${
                            activeFilter.keepsForgetting ? 'test-filter-chip-selected' : ''
                          }`}
                        >
                          <AlertTriangleIcon className="h-3 w-3 shrink-0" strokeWidth={2.2} />
                          <span>Keeps forgetting</span>
                        </button>
                      </div>

                      <div
                        className="test-filter-flags"
                        role="group"
                        aria-label="Include flagged questions"
                      >
                        <span className="test-filter-flags-divider" aria-hidden="true" />
                        {availableFlagColors.map((color) => {
                          const isSelected = activeFilter.flagColors.includes(color);
                          const flagCount = flagCountMap.get(color) ?? 0;
                          const label = getFlagColorLabel(color);
                          return (
                            <button
                              key={color}
                              type="button"
                              onClick={() => handleToggleFlagFilter(color)}
                              disabled={!isEditing}
                              tabIndex={isEditing ? 0 : -1}
                              aria-pressed={isSelected}
                              data-tooltip={`${label} flag (${flagCount})`}
                              aria-label={`Include ${label.toLowerCase()} flagged questions (${flagCount})`}
                              className={`revision-source-btn revision-source-flag test-filter-flag-btn flag-color-circle-${color} ${
                                isSelected ? 'revision-source-btn-selected' : ''
                              } ${flagCount === 0 && !isSelected ? 'test-filter-flag-btn-empty' : ''}`.trim()}
                            >
                              <BookmarkIcon
                                filled={isSelected}
                                className="h-3.5 w-3.5"
                                strokeWidth={2.2}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="test-time-settings-row">
                    <ToggleSwitch
                      label="Time"
                      checked={displayedConfig.timerEnabled}
                      onChange={() =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          timerEnabled: !prev.timerEnabled,
                        }))
                      }
                      activeBadgeText="on"
                      inactiveBadgeText="off"
                      title={
                        displayedConfig.timerEnabled
                          ? 'Auto-submits when 00:00'
                          : 'Untimed (tracks elapsed time)'
                      }
                      isModified={diff.timerEnabled}
                    />

                    <div
                      className={`test-header-time-drawer ${
                        displayedConfig.timerEnabled ? 'test-header-time-drawer-open' : ''
                      }`}
                      inert={!displayedConfig.timerEnabled}
                      aria-hidden={!displayedConfig.timerEnabled}
                    >
                      <div className="test-header-time-drawer-inner">
                        <label
                          htmlFor="test-duration-minutes"
                          className={`test-card-time-field ${
                            diff.durationMinutes ? 'test-card-time-field-modified' : ''
                          }`}
                        >
                          {diff.durationMinutes && (
                            <span className="edit-element-icon" aria-hidden="true">
                              <ModifiedIcon className="h-2.5 w-2.5" />
                            </span>
                          )}
                          <input
                            id="test-duration-minutes"
                            type="number"
                            min={MIN_TEST_DURATION_MINUTES}
                            max={MAX_TEST_DURATION_MINUTES}
                            disabled={!isEditing || !displayedConfig.timerEnabled}
                            tabIndex={isEditing && displayedConfig.timerEnabled ? 0 : -1}
                            aria-label="Test duration in minutes"
                            value={
                              isEditingDuration ? durationDraft : displayedConfig.durationMinutes
                            }
                            onFocus={() => {
                              setIsEditingDuration(true);
                              setDurationDraft(String(displayedConfig.durationMinutes));
                            }}
                            onChange={(event) => {
                              const raw = event.target.value;
                              setDurationDraft(raw);
                              if (raw.trim() === '') return;
                              const parsed = Number.parseInt(raw, 10);
                              if (
                                Number.isFinite(parsed) &&
                                parsed >= MIN_TEST_DURATION_MINUTES &&
                                parsed <= MAX_TEST_DURATION_MINUTES
                              ) {
                                setDraftConfig((prev) => ({
                                  ...prev,
                                  durationMinutes: parsed,
                                }));
                              }
                            }}
                            onBlur={() => commitDuration(durationDraft)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') event.currentTarget.blur();
                            }}
                            className="test-header-time-input"
                          />
                          <span className="test-header-time-unit" aria-hidden="true">
                            min
                          </span>
                        </label>
                      </div>
                    </div>
                  </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="question-navigation test-setup-navigation mt-auto flex shrink-0 items-center justify-between">
              <button
                type="button"
                onClick={handleResetToCustom}
                disabled={!isEditing || !hasResettableChanges}
                tabIndex={isEditing ? 0 : -1}
                aria-hidden={!isEditing}
                aria-label={`Reset changes to ${activePresetLabel}`}
                className={`nav-morph-btn nav-morph-btn-secondary-surface test-nav-edge-btn test-nav-btn-reset cursor-pointer shadow-2xs ${
                  isEditing ? 'test-nav-edge-btn-visible' : ''
                }`}
              >
                <span className="nav-morph-stage">
                  <span className="nav-morph-slot test-nav-slot-reset">Reset</span>
                </span>
              </button>

              <div
                className={`nav-morph-spacer nav-morph-spacer-expanded ${
                  !isEditing ? 'test-nav-spacer-tight' : ''
                }`}
                aria-hidden="true"
              />

              <button
                type="button"
                onClick={isEditing ? handleCancelEdit : onStartTest}
                disabled={!isEditing && !canStart}
                aria-label={isEditing ? 'Cancel' : 'Start Test'}
                className={`nav-morph-btn cursor-pointer shadow-2xs ${
                  isEditing
                    ? 'test-nav-btn-cancel nav-morph-btn-secondary-surface'
                    : 'nav-morph-btn-primary nav-morph-btn-primary-surface'
                }`}
              >
                <span className="nav-morph-stage">
                  <span
                    className={`nav-morph-track ${
                      isEditing ? 'test-nav-track-editing' : ''
                    }`.trim()}
                  >
                    <span
                      className="nav-morph-slot nav-morph-slot-primary gap-1.5"
                      aria-hidden={isEditing}
                    >
                      <PlayIcon className="h-3.5 w-3.5 shrink-0" />
                      <span>Start Test</span>
                    </span>
                    <span
                      className="nav-morph-slot test-nav-slot-cancel"
                      aria-hidden={!isEditing}
                    >
                      Cancel
                    </span>
                  </span>
                </span>
              </button>

              <div
                className={`nav-morph-spacer nav-morph-spacer-expanded ${
                  !isEditing ? 'test-nav-spacer-tight' : ''
                }`}
                aria-hidden="true"
              />

              <button
                type="button"
                onClick={handleSaveCustomConfig}
                disabled={!isEditing}
                tabIndex={isEditing ? 0 : -1}
                aria-hidden={!isEditing}
                aria-label="Save"
                className={`nav-morph-btn test-nav-edge-btn test-nav-btn-save cursor-pointer ${
                  isEditing
                    ? 'nav-morph-btn-save shadow-sm test-nav-edge-btn-visible'
                    : 'nav-morph-btn-secondary-surface shadow-2xs'
                }`}
              >
                <span className="nav-morph-stage">
                  <span className="nav-morph-slot test-nav-slot-save">Save</span>
                </span>
              </button>
            </div>
            </div>,
          </>,
          hosts.card,
        )}

      {hosts.statsTop &&
        createPortal(
            <div
              className="stats-coverage-row min-w-0 flex-1"
              data-tooltip={
                testSummary.testCount > 0
                  ? `Avg score: ${testSummary.averagePercentage}%${
                      testSummary.latestPercentage !== null
                        ? ` · Latest: ${testSummary.latestPercentage}%`
                        : ''
                    }`
                  : 'No completed tests yet'
              }
            >
              <span
                className={`stats-item ${
                  testSummary.testCount > 0 ? 'opacity-100' : 'opacity-70'
                }`}
                aria-label={
                  testSummary.testCount > 0
                    ? `Current performance: ${testSummary.averagePercentage}%`
                    : 'Current performance: no tests yet'
                }
              >
                <MasteryIcon className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                <span className={testSummary.testCount > 0 ? 'text-gray-900' : 'text-gray-500'}>
                  {testSummary.testCount > 0 ? (
                    <RollingNumber value={testSummary.averagePercentage} suffix="%" align="left" />
                  ) : (
                    '—'
                  )}
                </span>
              </span>

              <div className="stats-coverage-track" aria-hidden="true">
                <div
                  className={`stats-coverage-fill ${
                    testSummary.testCount === 0 ? 'opacity-0' : ''
                  }`}
                  style={{
                    width: `${clampedAvgPct}%`,
                    minWidth: testSummary.testCount > 0 ? '0.5rem' : undefined,
                  }}
                />
              </div>
            </div>,
          hosts.statsTop,
        )}

      {hosts.statsDetails &&
        createPortal(
              <div className="stats-details-content">
                <div className="stats-coverage-row">
                  <span
                    className={`stats-item ${
                      testSummary.testCount > 0 ? 'opacity-100' : 'opacity-70'
                    }`}
                    data-tooltip={
                      testSummary.testCount > 0
                        ? `Best score: ${testSummary.bestPercentage}%`
                        : 'No completed tests yet'
                    }
                  >
                    <TrophyIcon className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                    <span className="stats-item-label">Best:</span>
                    <span className={testSummary.testCount > 0 ? 'text-gray-900' : 'text-gray-500'}>
                      {testSummary.testCount > 0 ? (
                        <RollingNumber value={testSummary.bestPercentage} suffix="%" align="left" />
                      ) : (
                        '—'
                      )}
                    </span>
                  </span>

                  <div className="stats-coverage-track" aria-hidden="true">
                    <div
                      className={`stats-coverage-fill ${
                        testSummary.testCount === 0 ? 'opacity-0' : ''
                      }`}
                      style={{
                        width: `${
                          testSummary.testCount > 0
                            ? Math.min(Math.max(testSummary.bestPercentage, 0), 100)
                            : 0
                        }%`,
                        minWidth: testSummary.testCount > 0 ? '0.5rem' : undefined,
                      }}
                    />
                  </div>

                  <span
                    className={`stats-item text-gray-500 ${
                      testSummary.latestPercentage !== null ? 'opacity-100' : 'opacity-70'
                    }`}
                    data-tooltip={
                      testSummary.latestPercentage !== null
                        ? `Latest test: ${testSummary.latestPercentage}%`
                        : 'No completed tests yet'
                    }
                  >
                    <span className="stats-item-label">Latest:</span>
                    <span
                      className={
                        testSummary.latestPercentage !== null ? 'text-gray-900' : 'text-gray-500'
                      }
                    >
                      {testSummary.latestPercentage !== null ? (
                        <RollingNumber value={testSummary.latestPercentage} suffix="%" align="right" />
                      ) : (
                        '—'
                      )}
                    </span>
                  </span>
                </div>

                <div className="stats-numbers-row">
                  <div
                    className={`stats-item ${
                      testSummary.testCount > 0 ? 'text-gray-900 opacity-100' : 'text-gray-500 opacity-70'
                    }`}
                    data-tooltip="Completed tests"
                  >
                    <TestIcon className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                    <span className="stats-item-label">Tests:</span>
                    <RollingNumber value={testSummary.testCount} align="left" />
                  </div>

                  <div
                    className={`stats-item ${
                      testSummary.realExamCount > 0
                        ? 'text-gray-900 opacity-100'
                        : 'text-gray-500 opacity-70'
                    }`}
                    data-tooltip="Completed Real Exam simulations"
                  >
                    <TestIcon className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                    <span className="stats-item-label">Real exams:</span>
                    <RollingNumber value={testSummary.realExamCount} align="left" />
                  </div>

                  <div
                    className={`stats-item ${
                      testSummary.realExamCount > 0 && testSummary.bestRealExamPercentage !== null
                        ? 'text-gray-900 opacity-100'
                        : 'text-gray-500 opacity-70'
                    }`}
                    data-tooltip="Best Real Exam score"
                  >
                    <TrophyIcon className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                    <span className="stats-item-label">Real best:</span>
                    {testSummary.realExamCount > 0 && testSummary.bestRealExamPercentage !== null ? (
                      <RollingNumber
                        value={testSummary.bestRealExamPercentage}
                        suffix="%"
                        align="left"
                      />
                    ) : (
                      <span>—</span>
                    )}
                  </div>
                </div>
              </div>,
          hosts.statsDetails,
        )}

      {hosts.sideBody &&
        createPortal(
          <>
        <TestSideSearchBar
          hideSearch
          options={HISTORY_SORT_OPTIONS}
          selectedValue={sortOption}
          onSelectValue={(value) => setSortOption(value as TestHistorySort)}
          filterLabel="Sort tests"
        />

        <div className="relative flex min-h-0 max-h-[70vh] flex-col lg:flex-1 lg:max-h-none">
          <TestSideScrollList>
            {sortedHistory.length === 0 ? (
              <p className="rounded-lg border border-dashed border-gray-300 px-3 py-6 text-center text-sm text-gray-500">
                No completed tests yet.
              </p>
            ) : (
              <div ref={historyListMotionRef}>
                {sortedHistory.map(({ record, index }, pos) => {
                  const toneClass = getScoreToneClass(record.percentage);

                  return (
                    <div
                      key={record.id}
                      className={pos < sortedHistory.length - 1 ? 'pb-2.5' : undefined}
                    >
                      <div className="history-item shadow-2xs">
                        <div className="history-item-header">
                          <button
                            type="button"
                            onClick={() => onOpenPastResult(record)}
                            className="flex min-w-0 flex-1 cursor-pointer items-center self-stretch py-2 pl-3.5 pr-1 text-left"
                          >
                            <div className="flex w-full items-center justify-between gap-2.5">
                              <span className="flex min-w-0 items-baseline gap-2">
                                <span className="history-item-number shrink-0">{index + 1}.</span>
                                <span className="history-item-question min-w-0 line-clamp-2">
                                  {formatTestDate(record.completedAt)} ·{' '}
                                  {formatDurationHuman(record.elapsedSeconds)}
                                </span>
                              </span>

                              <span
                                className={`history-item-mastery flex shrink-0 items-center gap-1 text-xs font-semibold ${toneClass}`}
                              >
                                {renderScoreIcon(record.percentage)}
                                <span>
                                  {formatSignedPoints(record.totalPoints)}/{record.maxPoints}
                                </span>
                              </span>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onDeletePastResult(record.id);
                            }}
                            data-tooltip="Delete test"
                            aria-label={`Delete test from ${formatTestDate(record.completedAt) || `#${index + 1}`} (${record.percentage}%)`}
                            className="history-expand-btn mr-2 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </TestSideScrollList>
        </div>
          </>,
          hosts.sideBody,
        )}
    </>
  );
});
