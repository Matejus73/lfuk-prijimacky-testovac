import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import type {
  Question,
  QuestionStudyLinksMap,
  Subject,
  TestQuestionGrade,
  TestResultRecord,
} from '../../types.ts';
import {
  blurControlOnArrowNav,
  shouldIgnoreGlobalArrowNav,
} from '../../utils/keyboardNav.ts';
import {
  LFUK_SUBJECT_WEIGHT_PCT,
  LFUK_TOTAL_WEIGHT_PCT,
  formatDurationHuman,
  formatSignedPoints,
  getLfukWeightedScore,
  getTestItemDisplayedOptions,
} from '../../utils/testUtils.ts';
import {
  useCurrentJumpRef,
  useMotionRef,
  usePresence,
} from '../../utils/useAnimationHelpers.ts';
import {
  AlmostIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  BookmarkRibbonIcon,
  CheckIcon,
  ChevronDownIcon,
  ClipboardCheckIcon,
  ClockIcon,
  CloseIcon,
  PlayIcon,
  SortAscendingIcon,
  SortBestKnownIcon,
  SortLeastKnownIcon,
  TrophyIcon,
} from '../common/Icons.tsx';
import { RollingNumber } from '../common/RollingNumber.tsx';
import type { WorkspaceShellHosts } from '../layout/WorkspaceShell.tsx';
import { AccuracyProgressBar } from '../stats/AccuracyProgressBar.tsx';
import type { PdfReaderRequest } from '../study/PdfViewerDialog.tsx';
import { StudyLinksDrawer } from '../study/StudyLinksDrawer.tsx';
import { TestSideSearchBar, type TestSideFilterOption } from './TestSideSearchBar.tsx';
import { TestTabBar } from './TestTabBar.tsx';
import { VirtualTestSideList } from './VirtualTestSideList.tsx';

interface TestReviewViewProps {
  hosts: WorkspaceShellHosts;
  result: TestResultRecord;
  questions: Record<Subject, Question[]>;
  questionById?: Record<Subject, Map<string, Question>>;
  onStartNewTest: () => void;
  studyLinksBySubject?: Partial<Record<Subject, QuestionStudyLinksMap>>;
  onOpenStudyReader?: (request: PdfReaderRequest) => void;
}

type ReviewTab = 'summary' | 'review';
type ReviewFilter = 'all' | 'mistakes' | 'perfect' | 'lowest' | 'highest';

const SCORE_BUCKETS = ['4', '2', '0', '-2', '-4'] as const;

const REVIEW_FILTER_OPTIONS: TestSideFilterOption[] = [
  {
    value: 'all',
    label: 'All',
    icon: <SortAscendingIcon className="sort-option-icon h-3.5 w-3.5 shrink-0" />,
  },
  {
    value: 'mistakes',
    label: 'Mistakes',
    icon: <CloseIcon className="sort-option-icon h-3.5 w-3.5 shrink-0" />,
  },
  {
    value: 'perfect',
    label: 'Perfect',
    icon: <CheckIcon className="sort-option-icon h-3.5 w-3.5 shrink-0" />,
  },
  {
    value: 'lowest',
    label: 'Lowest',
    icon: <SortLeastKnownIcon className="sort-option-icon h-3.5 w-3.5 shrink-0" />,
  },
  {
    value: 'highest',
    label: 'Highest',
    icon: <SortBestKnownIcon className="sort-option-icon h-3.5 w-3.5 shrink-0" />,
  },
];

const getPointsToneClass = (points: number, maxPoints: number): string => {
  if (points === maxPoints) return 'text-emerald-800';
  if (points >= 0) return 'text-amber-500';
  return 'text-rose-800';
};

const getPercentageToneClass = (percentage: number): string => {
  if (percentage >= 80) return 'text-emerald-800';
  if (percentage >= 50) return 'text-amber-500';
  return 'text-rose-800';
};

const renderPointsIcon = (points: number, maxPoints: number) => {
  if (points === maxPoints) return <CheckIcon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />;
  if (points >= 0) return <AlmostIcon className="h-3.5 w-3.5 shrink-0" />;
  return <CloseIcon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />;
};

interface ReviewHistoryRowProps {
  grade: TestQuestionGrade;
  index: number;
  question: Question | undefined;
  isCurrent: boolean;
  isExpanded: boolean;
  onSelect: (index: number) => void;
  onToggleExpand: (key: string) => void;
}

const ReviewHistoryRow = memo(function ReviewHistoryRow({
  grade,
  index,
  question,
  isCurrent,
  isExpanded,
  onSelect,
  onToggleExpand,
}: ReviewHistoryRowProps) {
  const rowBaseId = useId();
  const jumpRef = useCurrentJumpRef<HTMLSpanElement>(isCurrent);
  const { shouldRender: shouldRenderDetails, isVisible: isDrawerOpen } = usePresence(
    isExpanded,
    290,
  );
  const isDrawerSettling = shouldRenderDetails && !isDrawerOpen;

  const toneClass = getPointsToneClass(grade.points, grade.maxPoints);
  const options = useMemo(
    () => (shouldRenderDetails ? getTestItemDisplayedOptions(question, grade.optionLabels) : []),
    [grade.optionLabels, question, shouldRenderDetails],
  );

  return (
    <div
      data-drawer-settling={isDrawerSettling ? '1' : undefined}
      className={`history-item ${
        isCurrent ? 'history-item-current' : ''
      } ${isExpanded ? 'history-item-expanded' : ''}`}
    >
        <div className="history-item-header">
          <button
            type="button"
            onClick={() => onSelect(index)}
            className="flex min-w-0 flex-1 cursor-pointer items-stretch self-stretch pl-3.5 pr-1 text-left"
          >
            <div className="flex w-full items-stretch justify-between gap-2.5">
              <span className="flex min-w-0 items-baseline">
                <span className="history-item-number shrink-0 py-2">
                  <span ref={jumpRef} className="inline-block">
                    {index + 1}
                  </span>
                  .
                </span>
                <span
                  className={`history-flag-slot ${grade.wasFlagged ? 'history-flag-amber' : ''}`.trim()}
                  data-tooltip={grade.wasFlagged ? 'Bookmarked' : undefined}
                  aria-hidden="true"
                >
                  <span
                    className={`history-flag-ribbon ${
                      grade.wasFlagged ? 'history-flag-ribbon-visible' : ''
                    }`.trim()}
                  >
                    <BookmarkRibbonIcon className="h-[13px] w-[9px]" />
                  </span>
                </span>
                <span className="min-w-0 py-2">
                <span
                  lang="sk"
                  className={`history-item-question min-w-0 line-clamp-2 ${
                    isCurrent ? 'history-item-question-current' : ''
                  }`}
                >
                  {question?.question ?? grade.questionId}
                </span>
                </span>
              </span>

              <span
                className={`history-item-mastery flex shrink-0 self-center items-center gap-1 py-2 text-xs font-semibold ${toneClass}`}
              >
                {renderPointsIcon(grade.points, grade.maxPoints)}
                <span>{formatSignedPoints(grade.points)}</span>
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onToggleExpand(grade.key)}
            data-tooltip={isExpanded ? 'Hide answers' : 'Show answers'}
            aria-label={`${isExpanded ? 'Collapse' : 'Expand'} question ${index + 1} answer`}
            aria-expanded={isExpanded}
            className="history-expand-btn mr-2 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md"
          >
            <span
              className={`history-chevron ${
                isExpanded ? 'history-chevron-expanded' : ''
              }`}
            >
              <ChevronDownIcon />
            </span>
          </button>
        </div>

        {shouldRenderDetails && (
          <div
            className={`history-details-drawer ${
              isDrawerOpen ? 'history-details-drawer-open' : ''
            }`}
            inert={!isExpanded}
            aria-hidden={!isExpanded}
          >
            <div className="history-details-drawer-inner">
              <div className="history-details px-3.5 pb-3.5 pt-3">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                  <span className={`inline-flex items-center gap-1.5 font-semibold ${toneClass}`}>
                    {renderPointsIcon(grade.points, grade.maxPoints)}
                    <span>
                      {formatSignedPoints(grade.points)} / {grade.maxPoints}
                    </span>
                  </span>

                  <span className="tabular-nums text-gray-500">
                    {grade.subject === 'Biology' ? 'Bio' : 'Chem'} #{grade.bankNumber}
                    {!grade.wasVisited ? ' · Unvisited' : ''}
                  </span>
                </div>

                <div className="space-y-2">
                  {options.map((option, optIndex) => {
                    const wasSelected = grade.selectedLabels.includes(option.label);
                    const isMatch = wasSelected === option.is_correct;
                    const displayLabel = String.fromCharCode(97 + optIndex);

                    let optionStyle = 'border-gray-200 bg-white';
                    if (wasSelected) {
                      optionStyle = option.is_correct
                        ? 'border-emerald-500 bg-emerald-50'
                        : 'border-rose-500 bg-rose-50';
                    } else if (option.is_correct) {
                      optionStyle = 'border-emerald-500 bg-emerald-50/50';
                    }

                    const optionTextId = `${rowBaseId}-opt-${option.label}`;
                    return (
                      <div
                        key={option.label}
                        className={`history-expanded-option flex items-start gap-2.5 px-2.5 py-2 text-sm ${optionStyle}`}
                      >
                        <input
                          type="checkbox"
                          checked={wasSelected}
                          disabled
                          readOnly
                          aria-labelledby={optionTextId}
                          className="circle-checkbox mt-[0.1875rem]"
                        />
                        <span
                          id={optionTextId}
                          lang="sk"
                          className="min-w-0 flex-1 leading-snug text-gray-800"
                        >
                          <strong className="mr-1 font-semibold uppercase">{displayLabel})</strong>
                          {option.text}
                        </span>
                        <span
                          className={`test-option-delta shrink-0 ${
                            isMatch ? 'test-option-delta-plus' : 'test-option-delta-minus'
                          }`}
                        >
                          {isMatch ? '+1' : '−1'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
  );
});

export const TestReviewView = memo(function TestReviewView({
  hosts,
  result,
  questions,
  questionById,
  onStartNewTest,
  studyLinksBySubject,
  onOpenStudyReader,
}: TestReviewViewProps) {
  const reviewBaseId = useId();
  const [activeTab, setActiveTab] = useState<ReviewTab>('summary');
  const [tabDirection, setTabDirection] = useState<'next' | 'prev' | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [selectedGradeIndex, setSelectedGradeIndex] = useState<number>(0);
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());

  const handleToggleExpand = useCallback((key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const handleSelectTab = useCallback(
    (nextTab: ReviewTab) => {
      if (nextTab === activeTab) return;
      setTabDirection(nextTab === 'review' ? 'next' : 'prev');
      setActiveTab(nextTab);
    },
    [activeTab],
  );

  const fallbackQuestionMaps = useMemo(
    () =>
      questionById
        ? null
        : {
            Biology: new Map(questions.Biology.map((question) => [question.id, question] as const)),
            Chemistry: new Map(
              questions.Chemistry.map((question) => [question.id, question] as const),
            ),
          },
    [questionById, questions.Biology, questions.Chemistry],
  );
  const questionMaps = questionById ?? fallbackQuestionMaps!;

  const hasBothSubjects = Boolean(result.bySubject.Biology && result.bySubject.Chemistry);
  const lfukWeight = useMemo(() => getLfukWeightedScore(result), [result]);

  const partialCount = useMemo(
    () => result.grades.filter((grade) => !grade.isPerfect && grade.points >= 0).length,
    [result.grades],
  );
  const negativeCount = useMemo(
    () => result.grades.filter((grade) => grade.points < 0).length,
    [result.grades],
  );

  const deferredSearchQuery = useDeferredValue(searchQuery);
  const isStaleSearch = deferredSearchQuery !== searchQuery;

  const filteredEntries = useMemo(() => {
    const q = deferredSearchQuery.trim().toLocaleLowerCase();
    const matched = result.grades
      .map((grade, index) => ({ grade, index }))
      .filter(({ grade }) => {
        if (filter === 'mistakes') return !grade.isPerfect;
        if (filter === 'perfect') return grade.isPerfect;
        return true;
      })
      .filter(({ grade, index }) => {
        if (!q) return true;
        const question = questionMaps[grade.subject].get(grade.questionId);
        const subjectText = grade.subject === 'Biology' ? 'biology bio' : 'chemistry chem';
        const haystack = `#${index + 1} ${index + 1}. ${subjectText} #${grade.bankNumber} ${question?.question ?? grade.questionId}`.toLocaleLowerCase();
        return haystack.includes(q);
      });

    if (filter === 'lowest') {
      return [...matched].sort((a, b) => a.grade.points - b.grade.points || a.index - b.index);
    }
    if (filter === 'highest') {
      return [...matched].sort((a, b) => b.grade.points - a.grade.points || a.index - b.index);
    }
    return matched;
  }, [deferredSearchQuery, filter, questionMaps, result.grades]);

  const getReviewEntryKey = useCallback(
    (entry: { grade: TestQuestionGrade; index: number }) => entry.grade.key,
    [],
  );
  const isReviewEntryExpanded = useCallback(
    (entry: { grade: TestQuestionGrade; index: number }) => expandedKeys.has(entry.grade.key),
    [expandedKeys],
  );

  const safeSelectedIndex = Math.min(
    Math.max(selectedGradeIndex, 0),
    Math.max(result.grades.length - 1, 0),
  );
  const activeGrade: TestQuestionGrade | undefined = result.grades[safeSelectedIndex];
  const reviewQuestionMotionRef = useMotionRef<HTMLDivElement>(
    activeGrade?.key ?? safeSelectedIndex,
    'fade',
    {
      orderKey: safeSelectedIndex,
      orderValue: safeSelectedIndex,
    },
  );
  const reviewListMotionRef = useMotionRef<HTMLDivElement>(filter, 'fade');
  const activeQuestion = activeGrade
    ? questionMaps[activeGrade.subject].get(activeGrade.questionId)
    : undefined;
  const activeOptions = useMemo(
    () =>
      activeGrade ? getTestItemDisplayedOptions(activeQuestion, activeGrade.optionLabels) : [],
    [activeGrade, activeQuestion],
  );

  const currentFilteredPos = useMemo(
    () => filteredEntries.findIndex((entry) => entry.index === safeSelectedIndex),
    [filteredEntries, safeSelectedIndex],
  );

  const distributionBuckets = useMemo(() => {
    const bucketSet = new Set<string>(SCORE_BUCKETS);
    for (const key of Object.keys(result.scoreDistribution)) {
      if (Number.isFinite(Number(key))) {
        bucketSet.add(key);
      }
    }
    return Array.from(bucketSet).sort((a, b) => Number(b) - Number(a));
  }, [result.scoreDistribution]);

  const handlePrevReview = useCallback(() => {
    if (currentFilteredPos > 0) {
      setSelectedGradeIndex(filteredEntries[currentFilteredPos - 1].index);
    } else if (currentFilteredPos === -1 && safeSelectedIndex > 0) {
      setSelectedGradeIndex(safeSelectedIndex - 1);
    }
  }, [currentFilteredPos, filteredEntries, safeSelectedIndex]);

  const handleNextReview = useCallback(() => {
    if (currentFilteredPos >= 0 && currentFilteredPos < filteredEntries.length - 1) {
      setSelectedGradeIndex(filteredEntries[currentFilteredPos + 1].index);
    } else if (currentFilteredPos === -1 && safeSelectedIndex < result.grades.length - 1) {
      setSelectedGradeIndex(safeSelectedIndex + 1);
    }
  }, [currentFilteredPos, filteredEntries, result.grades.length, safeSelectedIndex]);

  const isPrevDisabled =
    currentFilteredPos >= 0 ? currentFilteredPos === 0 : safeSelectedIndex === 0;
  const isNextDisabled =
    currentFilteredPos >= 0
      ? currentFilteredPos === filteredEntries.length - 1
      : safeSelectedIndex >= result.grades.length - 1;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (
        typeof document !== 'undefined' &&
        document.querySelector('dialog[open], .settings-modal-window-open')
      ) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (shouldIgnoreGlobalArrowNav(target)) {
        return;
      }

      const lower = event.key.toLowerCase();
      if (lower === 's') {
        event.preventDefault();
        blurControlOnArrowNav(target);
        handleSelectTab(activeTab === 'summary' ? 'review' : 'summary');
        return;
      }

      if (activeTab === 'summary') {
        if (
          event.key === 'Enter' &&
          (!target ||
            (target.tagName !== 'BUTTON' &&
              target.tagName !== 'A' &&
              !target.closest('button, a, [role="button"]')))
        ) {
          event.preventDefault();
          handleSelectTab('review');
        }
        return;
      }

      if (event.key === 'ArrowLeft') {
        if (isPrevDisabled) return;
        event.preventDefault();
        blurControlOnArrowNav(target);
        handlePrevReview();
      } else if (event.key === 'ArrowRight') {
        if (isNextDisabled) return;
        event.preventDefault();
        blurControlOnArrowNav(target);
        handleNextReview();
      } else if (lower === 'f' && result.grades.length > 0) {
        const nextFlagged = result.grades.findIndex(
          (g, idx) => idx > safeSelectedIndex && Boolean(g.wasFlagged),
        );
        const wrappedFlagged =
          nextFlagged >= 0
            ? nextFlagged
            : result.grades.findIndex((g) => Boolean(g.wasFlagged));
        if (wrappedFlagged >= 0) {
          event.preventDefault();
          blurControlOnArrowNav(target);
          setSelectedGradeIndex(wrappedFlagged);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeTab,
    handleNextReview,
    handlePrevReview,
    handleSelectTab,
    isNextDisabled,
    isPrevDisabled,
    result.grades,
    safeSelectedIndex,
  ]);

  const handleSelectRow = useCallback(
    (index: number) => {
      setSelectedGradeIndex(index);
      handleSelectTab('review');
    },
    [handleSelectTab],
  );

  const clampedBarPct = Math.min(Math.max(result.percentage, 0), 100);
  const contentEnterClass =
    tabDirection === 'next'
      ? 'subject-content-enter-next'
      : tabDirection === 'prev'
        ? 'subject-content-enter-prev'
        : '';

  return (
    <>
      {hosts.headerTabs &&
        createPortal(
          <TestTabBar
            variant="presets"
            tabs={[
              {
                id: 'summary',
                label: 'Results',
                icon: <TrophyIcon className="h-3.5 w-3.5 shrink-0 text-blue-600" />,
                badge: `${result.percentage}%`,
              },
              {
                id: 'review',
                label: 'Review',
                icon: <ClipboardCheckIcon className="h-3.5 w-3.5 shrink-0 text-gray-500" />,
                badge: (
                  <span className="inline-flex items-baseline">
                    <RollingNumber value={safeSelectedIndex + 1} align="right" />/
                    {result.totalQuestions}
                  </span>
                ),
              },
            ]}
            activeTabId={activeTab}
            onSelectTab={(id) => handleSelectTab(id as ReviewTab)}
          />,
          hosts.headerTabs,
        )}

      {hosts.card &&
        createPortal(
          <div data-card-morph-body="" className="flex min-h-0 flex-1 flex-col">
          {activeTab === 'summary' ? (
            <div key="summary" className={`flex min-h-0 flex-1 flex-col ${contentEnterClass}`}>
              <div className="test-setup-body min-h-0 flex-1 overflow-y-auto pr-1">
                <div className="test-result-hero">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <div>
                      {result.timedOut && (
                        <span className="test-subject-pill test-subject-pill-warn mb-1 inline-block text-[11px] font-semibold">
                          Timeout
                        </span>
                      )}
                      <div className="test-hero-score">
                        <span className={getPercentageToneClass(result.percentage)}>
                          {formatSignedPoints(result.totalPoints)}
                        </span>
                        <span className="test-hero-score-max"> / {result.maxPoints}</span>
                      </div>
                    </div>

                    <div className="text-right">
                      <div
                        className={`test-hero-pct ${getPercentageToneClass(result.percentage)}`}
                      >
                        {result.percentage}%
                      </div>
                      <div className="mt-0.5 inline-flex items-center gap-1 text-xs tabular-nums text-gray-500">
                        <ClockIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>{formatDurationHuman(result.elapsedSeconds)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="stats-coverage-track mt-3" aria-hidden="true">
                    <div
                      className="stats-coverage-fill"
                      style={{
                        width: `${clampedBarPct}%`,
                        backgroundColor:
                          result.percentage >= 80
                            ? 'var(--correct)'
                            : result.percentage >= 50
                              ? 'var(--almost)'
                              : 'var(--incorrect)',
                      }}
                    />
                  </div>
                </div>

                <div className="test-subjects-grid">
                  {(['Biology', 'Chemistry'] as const).map((subject) => {
                    const breakdown = result.bySubject[subject];
                    if (!breakdown) return null;
                    const weightPct =
                      subject === 'Biology'
                        ? lfukWeight.bioWeightPct
                        : lfukWeight.chemWeightPct;

                    return (
                      <div key={subject} className="test-config-panel">
                        <div className="test-config-panel-header">
                          <span className="test-config-subject-name">{subject}</span>
                          <span
                            className={`text-sm font-bold tabular-nums ${getPercentageToneClass(breakdown.percentage)}`}
                          >
                            {breakdown.percentage}%
                          </span>
                        </div>
                        <div className="mt-1 flex items-baseline justify-between gap-2 tabular-nums">
                          <span className="text-lg font-bold text-gray-900">
                            {formatSignedPoints(breakdown.points)}
                            <span className="text-xs font-medium text-gray-500">
                              {' '}
                              / {breakdown.maxPoints}
                            </span>
                          </span>
                          {weightPct !== null && (
                            <span
                              className="text-xs font-medium text-gray-500"
                              data-tooltip={`${subject}: ${LFUK_SUBJECT_WEIGHT_PCT}% of LFUK score`}
                            >
                              {weightPct}/{LFUK_SUBJECT_WEIGHT_PCT}%
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex items-center gap-3 text-xs tabular-nums">
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                            <CheckIcon className="h-3 w-3 shrink-0" />
                            {breakdown.perfectCount}
                          </span>
                          <span className="inline-flex items-center gap-1 font-semibold text-rose-800">
                            <CloseIcon className="h-3 w-3 shrink-0" />
                            {breakdown.mistakeCount}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {hasBothSubjects && lfukWeight.totalWeightPct !== null && (
                  <div
                    className="test-weight-note"
                    data-tooltip="42% Bio + 42% Chem of LFUK score"
                  >
                    <span className="text-xs text-gray-500">LFUK weight</span>
                    <span className="text-xs font-bold tabular-nums text-gray-900">
                      {lfukWeight.totalWeightPct}% / {LFUK_TOTAL_WEIGHT_PCT}%
                    </span>
                  </div>
                )}

                <div className="test-config-panel">
                  <div className="test-config-panel-header">
                    <span className="test-config-subject-name">Distribution</span>
                    <span className="text-xs tabular-nums text-gray-500">
                      {result.perfectCount} ✓ · {result.mistakeCount} ✕
                    </span>
                  </div>
                  <div className="test-dist-grid">
                    {distributionBuckets.map((bucket) => {
                      const count = result.scoreDistribution[bucket] ?? 0;
                      const numeric = Number(bucket);
                      const share =
                        result.totalQuestions > 0
                          ? Math.round((count / result.totalQuestions) * 100)
                          : 0;
                      const toneClass =
                        numeric === 4
                          ? 'test-dist-bar-perfect'
                          : numeric >= 0
                            ? 'test-dist-bar-partial'
                            : 'test-dist-bar-negative';

                      return (
                        <div
                          key={bucket}
                          className="test-dist-col"
                          data-tooltip={`${formatSignedPoints(numeric)} pts: ${count} (${share}%)`}
                        >
                          <span className="text-xs font-bold tabular-nums text-gray-900">
                            {count}
                          </span>
                          <div className="test-dist-track">
                            <div
                              className={`test-dist-bar ${toneClass}`}
                              style={{ height: `${Math.max(share, count > 0 ? 10 : 0)}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-semibold tabular-nums text-gray-500">
                            {formatSignedPoints(numeric)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="question-navigation mt-auto flex shrink-0 items-center justify-center">
                <button
                  type="button"
                  onClick={onStartNewTest}
                  className="test-action-btn test-action-btn-primary cursor-pointer"
                >
                  <PlayIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>New Test</span>
                </button>
              </div>
            </div>
          ) : activeGrade && activeQuestion ? (
            <div key="review" className={`flex min-h-0 flex-1 flex-col ${contentEnterClass}`}>
              <div className="question-card-body relative flex min-h-0 flex-1 flex-col">
                <div ref={reviewQuestionMotionRef} className="flex min-h-0 flex-1 flex-col">
                  <div className="question-morph-section">
                    <div className="question-title-morph">
                      <h2 lang="sk" className="question-title-heading">
                        {activeQuestion.question}
                      </h2>
                    </div>
                  </div>

                  <div className="question-option-list question-option-list-scroll min-h-0 flex-1 overflow-y-auto">
                    {activeOptions.map((option, optIndex) => {
                      const wasSelected = activeGrade.selectedLabels.includes(option.label);
                      const isMatch = wasSelected === option.is_correct;
                      const displayLabel = String.fromCharCode(97 + optIndex);

                      let optionStateClass = 'question-option-interactive';
                      let labelToneClass = 'text-gray-700';

                      if (option.is_correct) {
                        optionStateClass = 'question-option-correct';
                        labelToneClass = 'text-emerald-800';
                      } else if (wasSelected && !option.is_correct) {
                        optionStateClass = 'question-option-incorrect';
                        labelToneClass = 'text-rose-700';
                      }

                      const optionTextId = `${reviewBaseId}-opt-${option.label}`;
                      return (
                        <div key={option.label} className="mb-2 last:mb-0">
                          <div
                            className={`question-option flex items-start gap-2.5 shadow-2xs ${optionStateClass}`}
                          >
                            <input
                              type="checkbox"
                              checked={wasSelected}
                              disabled
                              readOnly
                              aria-labelledby={optionTextId}
                              className="circle-checkbox mt-[0.1875rem]"
                            />
                            <span className={`shrink-0 font-semibold uppercase ${labelToneClass}`}>
                              {displayLabel})
                            </span>
                            <span
                              id={optionTextId}
                              lang="sk"
                              className="question-option-text block min-w-0 flex-1 leading-snug text-gray-800"
                            >
                              {option.text}
                            </span>
                            <span
                              className={`test-option-delta shrink-0 ${
                                isMatch ? 'test-option-delta-plus' : 'test-option-delta-minus'
                              }`}
                            >
                              {isMatch ? '+1' : '−1'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {activeGrade &&
                onOpenStudyReader &&
                (studyLinksBySubject?.[activeGrade.subject]?.[activeQuestion.id]?.length ?? 0) > 0 && (
                  <div className="shrink-0 pb-2.5">
                    <StudyLinksDrawer
                      questionId={activeQuestion.id}
                      links={studyLinksBySubject?.[activeGrade.subject]?.[activeQuestion.id] ?? []}
                      onOpenReader={onOpenStudyReader}
                      variant="review"
                    />
                  </div>
                )}

              <div className="question-navigation mt-auto flex shrink-0 items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handlePrevReview}
                  disabled={isPrevDisabled}
                  data-tooltip="Previous (←)"
                  aria-label="Previous question"
                  className="nav-morph-btn nav-morph-btn-secondary-surface nav-arrow-btn nav-morph-btn-icon group cursor-pointer shadow-2xs"
                >
                  <span className="flex h-full w-full items-center justify-center">
                    <span className="nav-arrow-icon nav-arrow-left">
                      <ArrowLeftIcon />
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectTab('summary')}
                  className="test-action-btn test-action-btn-secondary cursor-pointer"
                >
                  Results
                </button>

                <button
                  type="button"
                  onClick={handleNextReview}
                  disabled={isNextDisabled}
                  data-tooltip="Next (→)"
                  aria-label="Next question"
                  className="nav-morph-btn nav-morph-btn-secondary-surface nav-arrow-btn nav-morph-btn-icon group cursor-pointer shadow-2xs"
                >
                  <span className="flex h-full w-full items-center justify-center">
                    <span className="nav-arrow-icon nav-arrow-right">
                      <ArrowRightIcon />
                    </span>
                  </span>
                </button>
              </div>
            </div>
          ) : null}
          </div>,
          hosts.card,
        )}

      {hosts.statsTop &&
        createPortal(
            <AccuracyProgressBar
              knowsCount={result.perfectCount}
              almostCount={partialCount}
              doesntKnowCount={negativeCount}
              answeredCount={result.totalQuestions}
              variant="test-review"
            />,
          hosts.statsTop,
        )}

      {hosts.statsDetails &&
        createPortal(
              <div className="stats-details-content">
                <div
                  className="stats-coverage-row"
                  data-tooltip={`Total: ${result.percentage}%`}
                >
                  <span className="stats-item">
                    <TrophyIcon className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                    <span className="stats-item-label">Score:</span>
                    <span className={getPercentageToneClass(result.percentage)}>
                      {formatSignedPoints(result.totalPoints)}
                      <span className="stats-item-sub">/{result.maxPoints}</span>
                    </span>
                  </span>

                  <div className="stats-coverage-track" aria-hidden="true">
                    <div
                      className="stats-coverage-fill"
                      style={{
                        width: `${clampedBarPct}%`,
                        minWidth: clampedBarPct > 0 ? '0.5rem' : undefined,
                        backgroundColor:
                          result.percentage >= 80
                            ? 'var(--correct)'
                            : result.percentage >= 50
                              ? 'var(--almost)'
                              : 'var(--incorrect)',
                      }}
                    />
                  </div>

                  <span
                    className={`stats-item ${getPercentageToneClass(result.percentage)}`}
                  >
                    {result.percentage}%
                  </span>
                </div>

                <div className="stats-numbers-row">
                  <div className="stats-item text-gray-500" data-tooltip="Test duration">
                    <ClockIcon className="h-3.5 w-3.5 shrink-0" />
                    <span className="stats-item-label">Time:</span>
                    <span>{formatDurationHuman(result.elapsedSeconds)}</span>
                  </div>
                  {result.bySubject.Biology && (
                    <div className="stats-item text-gray-500">
                      <span className="stats-item-label">Bio:</span>
                      <span className={getPercentageToneClass(result.bySubject.Biology.percentage)}>
                        {result.bySubject.Biology.percentage}%
                      </span>
                    </div>
                  )}
                  {result.bySubject.Chemistry && (
                    <div className="stats-item text-gray-500">
                      <span className="stats-item-label">Chem:</span>
                      <span className={getPercentageToneClass(result.bySubject.Chemistry.percentage)}>
                        {result.bySubject.Chemistry.percentage}%
                      </span>
                    </div>
                  )}
                  {hasBothSubjects && lfukWeight.totalWeightPct !== null && (
                    <div
                      className="stats-item text-gray-500"
                      data-tooltip="LFUK weight (42% Bio + 42% Chem)"
                    >
                      <span className="stats-item-label">LFUK:</span>
                      <span className="text-gray-900">
                        {lfukWeight.totalWeightPct}/{LFUK_TOTAL_WEIGHT_PCT}%
                      </span>
                    </div>
                  )}
                </div>
              </div>,
          hosts.statsDetails,
        )}

      {hosts.sideBody &&
        createPortal(
          <>
        <TestSideSearchBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchLabel="Search graded questions"
          options={REVIEW_FILTER_OPTIONS}
          selectedValue={filter}
          onSelectValue={(value) => setFilter(value as ReviewFilter)}
          filterLabel="Filter graded questions"
        />

        <div className="relative flex min-h-0 max-h-[65vh] flex-col lg:flex-1 lg:max-h-none">
          <VirtualTestSideList
            items={filteredEntries}
            getKey={getReviewEntryKey}
            isItemExpanded={isReviewEntryExpanded}
            listRef={reviewListMotionRef}
            resetScrollKey={`${filter}:${deferredSearchQuery}`}
            isStaleFilter={isStaleSearch}
            emptyState={
              <p className="rounded-lg border border-dashed border-gray-300 px-3 py-6 text-center text-sm text-gray-500">
                {searchQuery.trim()
                  ? `No questions match “${searchQuery}”.`
                  : 'No matching questions.'}
              </p>
            }
            renderItem={({ grade, index }) => (
              <ReviewHistoryRow
                grade={grade}
                index={index}
                question={questionMaps[grade.subject].get(grade.questionId)}
                isCurrent={activeTab === 'review' && index === safeSelectedIndex}
                isExpanded={expandedKeys.has(grade.key)}
                onSelect={handleSelectRow}
                onToggleExpand={handleToggleExpand}
              />
            )}
          />
        </div>
          </>,
          hosts.sideBody,
        )}
    </>
  );
});
