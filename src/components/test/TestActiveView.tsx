import {
  memo,
  type CSSProperties,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import type { Question, Subject, TestSession } from '../../types.ts';
import {
  blurControlOnArrowNav,
  shouldIgnoreGlobalArrowNav,
} from '../../utils/keyboardNav.ts';
import {
  formatDurationClock,
  getTestItemDisplayedOptions,
} from '../../utils/testUtils.ts';
import {
  useCurrentJumpRef,
  useMotionRef,
} from '../../utils/useAnimationHelpers.ts';
import { IconButton } from '../common/IconButton.tsx';
import {
  AlertTriangleIcon,
  AnsweredIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  BanIcon,
  BookmarkIcon,
  BookmarkRibbonIcon,
  CheckIcon,
  CircleHelpIcon,
  ClockIcon,
  TestIcon,
  TimerIcon,
} from '../common/Icons.tsx';
import { RollingNumber } from '../common/RollingNumber.tsx';
import type { WorkspaceShellHosts } from '../layout/WorkspaceShell.tsx';
import { QuestionOptionList } from '../question/QuestionOptionList.tsx';
import { TestSideScrollList } from './TestSideScrollList.tsx';
import { TestTabBar } from './TestTabBar.tsx';

interface TestActiveViewProps {
  hosts: WorkspaceShellHosts;
  session: TestSession;
  questions: Record<Subject, Question[]>;
  questionById?: Record<Subject, Map<string, Question>>;
  onSelectIndex: (index: number) => void;
  onToggleOption: (itemKey: string, label: string) => void;
  onToggleConfirmNone: (itemKey: string) => void;
  onToggleFlag: (itemKey: string) => void;
  onFinishTest: (elapsedSeconds: number, timedOut: boolean) => void;
  onDiscardTest?: () => void;
}

const computeElapsedSeconds = (startedAt: number): number =>
  Math.max(0, Math.floor((Date.now() - startedAt) / 1000));

function useElapsedSeconds(
  startedAt: number,
  visibilityRef?: RefObject<HTMLElement | null>,
): number {
  const [elapsedSeconds, setElapsedSeconds] = useState(() => computeElapsedSeconds(startedAt));
  const [trackedStartedAt, setTrackedStartedAt] = useState(startedAt);

  if (startedAt !== trackedStartedAt) {
    setTrackedStartedAt(startedAt);
    setElapsedSeconds(computeElapsedSeconds(startedAt));
  }

  useEffect(() => {
    const sync = () => {
      if (visibilityRef?.current?.closest('[aria-hidden="true"]')) {
        return;
      }
      const next = computeElapsedSeconds(startedAt);
      setElapsedSeconds((prev) => (prev !== next ? next : prev));
    };
    const intervalId = window.setInterval(sync, 250);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [startedAt, visibilityRef]);

  return elapsedSeconds;
}

const TestTimerPill = memo(function TestTimerPill({
  startedAt,
  durationSeconds,
  onTimeout,
}: {
  startedAt: number;
  durationSeconds: number | null;
  onTimeout: () => void;
}) {
  const elapsedSeconds = useElapsedSeconds(startedAt);
  const hasAutoSubmittedRef = useRef(false);

  useEffect(() => {
    hasAutoSubmittedRef.current = false;
  }, [startedAt]);

  const remainingSeconds =
    durationSeconds !== null ? Math.max(0, durationSeconds - elapsedSeconds) : null;

  useEffect(() => {
    if (durationSeconds !== null && remainingSeconds === 0 && !hasAutoSubmittedRef.current) {
      hasAutoSubmittedRef.current = true;
      onTimeout();
    }
  }, [durationSeconds, onTimeout, remainingSeconds]);

  const timerToneClass =
    remainingSeconds !== null
      ? remainingSeconds <= 120
        ? 'test-timer-pill-urgent'
        : remainingSeconds <= 600
          ? 'test-timer-pill-warn'
          : ''
      : 'test-timer-pill-untimed';

  return (
    <div
      className={`test-timer-pill ${timerToneClass}`.trim()}
      data-tooltip={remainingSeconds !== null ? 'Time left (auto-submits)' : 'Elapsed time'}
      aria-label={
        remainingSeconds !== null
          ? `Time remaining ${formatDurationClock(remainingSeconds)}`
          : `Elapsed time ${formatDurationClock(elapsedSeconds)}`
      }
    >
      {remainingSeconds !== null ? (
        <TimerIcon className="h-3.5 w-3.5 shrink-0" />
      ) : (
        <ClockIcon className="h-3.5 w-3.5 shrink-0" />
      )}
      <span>{formatDurationClock(remainingSeconds !== null ? remainingSeconds : elapsedSeconds)}</span>
    </div>
  );
});

const TestElapsedClock = memo(function TestElapsedClock({ startedAt }: { startedAt: number }) {
  const spanRef = useRef<HTMLSpanElement>(null);
  const elapsedSeconds = useElapsedSeconds(startedAt, spanRef);
  return <span ref={spanRef}>{formatDurationClock(elapsedSeconds)}</span>;
});

interface NavigatorSquareProps {
  globalIndex: number;
  isCurrent: boolean;
  isAnswered: boolean;
  isFlagged: boolean;
  isVisited: boolean;
  onSelectIndex: (index: number) => void;
}

const NavigatorSquare = memo(function NavigatorSquare({
  globalIndex,
  isCurrent,
  isAnswered,
  isFlagged,
  isVisited,
  onSelectIndex,
}: NavigatorSquareProps) {
  const jumpRef = useCurrentJumpRef<HTMLSpanElement>(isCurrent);
  const statusText = isAnswered ? 'Answered' : isVisited ? 'Visited' : 'Unvisited';
  const tooltip = `#${globalIndex + 1} · ${statusText}${isFlagged ? ' · Bookmarked' : ''}`;

  return (
    <button
      type="button"
      onClick={() => onSelectIndex(globalIndex)}
      aria-current={isCurrent ? 'step' : undefined}
      aria-label={`Question ${globalIndex + 1}, ${statusText}${isFlagged ? ', Bookmarked' : ''}`}
      data-tooltip={tooltip}
      className={`test-nav-square cursor-pointer ${
        isCurrent ? 'test-nav-square-current' : ''
      } ${isAnswered ? 'test-nav-square-answered' : isVisited ? 'test-nav-square-visited' : ''} ${
        isFlagged ? 'test-nav-square-flagged' : ''
      }`.trim()}
    >
      <span className="test-nav-square-answered-bg" aria-hidden="true" />
      <span className="relative z-1 inline-flex items-baseline">
        <span ref={jumpRef} className="inline-block">
          {globalIndex + 1}
        </span>
        .
      </span>
      <span
        className={`test-nav-square-ribbon ${
          isFlagged ? 'test-nav-square-ribbon-visible' : ''
        }`.trim()}
        aria-hidden="true"
      >
        <BookmarkRibbonIcon className="h-[10px] w-[7px]" />
      </span>
    </button>
  );
});

const isItemAnsweredFast = (
  answers: Record<string, string[]>,
  confirmedNoneSet: ReadonlySet<string>,
  itemKey: string,
): boolean => (answers[itemKey]?.length ?? 0) > 0 || confirmedNoneSet.has(itemKey);

export const TestActiveView = memo(function TestActiveView({
  hosts,
  session,
  questions,
  questionById,
  onSelectIndex,
  onToggleOption,
  onToggleConfirmNone,
  onToggleFlag,
  onFinishTest,
  onDiscardTest,
}: TestActiveViewProps) {
  const [isConfirmingSubmit, setIsConfirmingSubmit] = useState(false);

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

  const handleTimeout = useCallback(() => {
    if (session.durationSeconds !== null) {
      onFinishTest(session.durationSeconds, true);
    }
  }, [onFinishTest, session.durationSeconds]);

  const safeIndex = Math.min(Math.max(session.currentIndex, 0), session.items.length - 1);
  const currentItem = session.items[safeIndex];
  const questionMotionRef = useMotionRef<HTMLDivElement>(
    currentItem?.key ?? safeIndex,
    'fade',
    {
      orderKey: safeIndex,
      orderValue: safeIndex,
    },
  );
  const currentQuestion = currentItem
    ? questionMaps[currentItem.subject].get(currentItem.questionId)
    : undefined;

  const displayedOptions = useMemo(
    () =>
      currentItem ? getTestItemDisplayedOptions(currentQuestion, currentItem.optionLabels) : [],
    [currentItem, currentQuestion],
  );

  const selectedLabels = currentItem ? (session.answers[currentItem.key] ?? []) : [];

  const visitedSet = useMemo(() => new Set(session.visitedKeys), [session.visitedKeys]);
  const flaggedSet = useMemo(() => new Set(session.flaggedKeys), [session.flaggedKeys]);
  const confirmedNoneSet = useMemo(
    () => new Set(session.confirmedNoneKeys),
    [session.confirmedNoneKeys],
  );
  const isFlagged = currentItem ? flaggedSet.has(currentItem.key) : false;
  const isConfirmedNone = currentItem
    ? confirmedNoneSet.has(currentItem.key) && selectedLabels.length === 0
    : false;

  const answeredCount = useMemo(
    () =>
      session.items.filter((item) =>
        isItemAnsweredFast(session.answers, confirmedNoneSet, item.key),
      ).length,
    [confirmedNoneSet, session.answers, session.items],
  );
  const totalQuestions = session.items.length;
  const unansweredCount = totalQuestions - answeredCount;
  const flaggedCount = session.flaggedKeys.length;
  const visitedCount = session.visitedKeys.length;
  const answeredPct =
    totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  const handlePrev = useCallback(() => {
    if (safeIndex > 0) {
      onSelectIndex(safeIndex - 1);
    }
  }, [onSelectIndex, safeIndex]);

  const handleNext = useCallback(() => {
    if (safeIndex < session.items.length - 1) {
      onSelectIndex(safeIndex + 1);
    }
  }, [onSelectIndex, safeIndex, session.items.length]);

  const handleToggleCurrentOption = useCallback(
    (label: string) => {
      if (currentItem) {
        onToggleOption(currentItem.key, label);
      }
    },
    [currentItem, onToggleOption],
  );

  const handleRequestFinish = useCallback(() => {
    if (unansweredCount === 0 && flaggedCount === 0) {
      onFinishTest(computeElapsedSeconds(session.startedAt), false);
    } else {
      setIsConfirmingSubmit((prev) => !prev);
    }
  }, [flaggedCount, onFinishTest, session.startedAt, unansweredCount]);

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

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        blurControlOnArrowNav(target);
        handlePrev();
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        blurControlOnArrowNav(target);
        handleNext();
        return;
      }
      const isTextInput =
        target?.tagName === 'INPUT' &&
        (target as HTMLInputElement).type !== 'checkbox' &&
        (target as HTMLInputElement).type !== 'radio';
      if (target && (isTextInput || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (!currentItem) return;

      const lower = event.key.toLowerCase();
      if (lower === 'f') {
        event.preventDefault();
        onToggleFlag(currentItem.key);
        return;
      }
      if ((lower === '0' || lower === 'n') && selectedLabels.length === 0) {
        event.preventDefault();
        onToggleConfirmNone(currentItem.key);
        return;
      }

      const indexByKey: Record<string, number> = {
        '1': 0,
        '2': 1,
        '3': 2,
        '4': 3,
        a: 0,
        b: 1,
        c: 2,
        d: 3,
      };
      const optIdx = indexByKey[lower];
      if (optIdx !== undefined && displayedOptions[optIdx]) {
        event.preventDefault();
        onToggleOption(currentItem.key, displayedOptions[optIdx].label);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    currentItem,
    displayedOptions,
    handleNext,
    handlePrev,
    onToggleConfirmNone,
    onToggleFlag,
    onToggleOption,
    selectedLabels.length,
  ]);

  const isLastQuestion = safeIndex === session.items.length - 1;
  const hasSelection = selectedLabels.length > 0;
  const hasBarTotal = totalQuestions > 0;
  const hasAnswered = answeredCount > 0;
  const hasFlagged = flaggedCount > 0;
  const hasUnanswered = unansweredCount > 0;

  if (!currentItem || !currentQuestion) {
    return (
      <>
        {hosts.card &&
          createPortal(
            <div data-card-morph-body="" className="flex min-h-0 flex-1 flex-col">
              <div className="question-empty-state">
                <span className="question-empty-icon" aria-hidden="true">
                  <AlertTriangleIcon className="h-5 w-5" />
                </span>
                <h2 className="question-empty-title">Question unavailable</h2>
                <p className="question-empty-description">
                  This test item could not be loaded from the current question bank.
                </p>
                <div className="question-empty-actions">
                  {onDiscardTest && (
                    <button
                      type="button"
                      onClick={onDiscardTest}
                      className="question-empty-btn question-empty-btn-secondary cursor-pointer"
                    >
                      Discard test
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onFinishTest(computeElapsedSeconds(session.startedAt), false)}
                    className="question-empty-btn question-empty-btn-primary cursor-pointer"
                  >
                    Finish &amp; grade
                  </button>
                </div>
              </div>
            </div>,
            hosts.card,
          )}
      </>
    );
  }

  return (
    <>
      {hosts.headerTabs &&
        createPortal(
          <TestTabBar
            tabs={[
              {
                id: 'test',
                label: 'Test',
                icon: <TestIcon className="h-3.5 w-3.5 shrink-0 text-blue-600" />,
                badge: (
                  <span className="inline-flex items-baseline">
                    <RollingNumber value={safeIndex + 1} align="right" />/{session.items.length}
                  </span>
                ),
              },
            ]}
            activeTabId="test"
          />,
          hosts.headerTabs,
        )}

      {hosts.headerControls &&
        createPortal(
          <div className="question-controls">
            <div className="flex w-full flex-wrap items-center justify-end gap-2">
              <TestTimerPill
                startedAt={session.startedAt}
                durationSeconds={session.durationSeconds}
                onTimeout={handleTimeout}
              />

              <button
                type="button"
                onClick={handleRequestFinish}
                aria-label="Finish test"
                className={`test-header-exit-btn ${
                  unansweredCount === 0 ? 'test-header-finish-btn' : ''
                } cursor-pointer`.trim()}
              >
                <CheckIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Finish Test</span>
              </button>
            </div>
          </div>,
          hosts.headerControls,
        )}

      {hosts.card &&
        createPortal(
          <>
          <div className="question-card-actions">
            <IconButton
              onClick={() => onToggleFlag(currentItem.key)}
              title={
                isFlagged ? 'Unflag (F)' : 'Flag (F)'
              }
              ariaLabel={isFlagged ? 'Remove flag' : 'Flag question'}
              ariaPressed={isFlagged}
              isActive={isFlagged}
              activeTone="edit"
            >
              <BookmarkIcon filled={isFlagged} />
            </IconButton>
          </div>

          <div data-card-morph-body="" className="flex min-h-0 flex-1 flex-col">
          <div
            className={`test-drawer ${isConfirmingSubmit ? 'test-drawer-open' : ''}`}
            inert={!isConfirmingSubmit}
            aria-hidden={!isConfirmingSubmit}
          >
            <div className="test-drawer-inner">
              <div
                className="test-exit-confirm-bar"
                role={isConfirmingSubmit ? 'alert' : undefined}
              >
                <div className="flex items-center gap-2 text-xs font-medium text-gray-800 tabular-nums">
                  <AlertTriangleIcon className="h-4 w-4 shrink-0 text-amber-500" />
                  <span>
                    Finish test? {unansweredCount > 0 ? `${unansweredCount} left` : 'All answered'}
                    {flaggedCount > 0 ? ` · ${flaggedCount} flagged` : ''}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={!isConfirmingSubmit}
                    onClick={() => setIsConfirmingSubmit(false)}
                    className="test-inline-btn test-inline-btn-muted cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!isConfirmingSubmit}
                    onClick={() => onFinishTest(computeElapsedSeconds(session.startedAt), false)}
                    className="test-inline-btn test-inline-btn-primary cursor-pointer"
                  >
                    Submit
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="question-card-body relative flex min-h-0 flex-1 flex-col">
            <div
              className={`test-drawer shrink-0 ${
                isFlagged || isConfirmedNone ? 'test-drawer-open' : ''
              }`.trim()}
              aria-hidden={!isFlagged && !isConfirmedNone}
            >
              <div className="test-drawer-inner">
                <div className="test-question-meta">
                  <span
                    className={`test-meta-badge-slot ${
                      isFlagged ? 'test-meta-badge-slot-visible' : ''
                    }`.trim()}
                    aria-hidden={!isFlagged}
                  >
                    <span className="test-meta-badge-slot-inner">
                      <span className="test-meta-badge test-meta-badge-flag">
                        <BookmarkIcon filled className="h-3 w-3 shrink-0" />
                        Flagged
                      </span>
                    </span>
                  </span>
                  <span
                    className={`test-meta-badge-slot ${
                      isConfirmedNone ? 'test-meta-badge-slot-visible' : ''
                    }`.trim()}
                    aria-hidden={!isConfirmedNone}
                  >
                    <span className="test-meta-badge-slot-inner">
                      <span className="test-meta-badge test-meta-badge-none">
                        <CheckIcon className="h-3 w-3 shrink-0" />0 correct
                      </span>
                    </span>
                  </span>
                </div>
              </div>
            </div>

            <div ref={questionMotionRef} className="flex min-h-0 flex-1 flex-col">
              <div className="question-morph-section">
                <div className="question-title-morph">
                  <h2 lang="sk" className="question-title-heading">
                    {currentQuestion.question}
                  </h2>
                </div>
              </div>

              <QuestionOptionList
                questionKey={currentItem.key}
                options={displayedOptions}
                allOptions={displayedOptions}
                selectedLabels={selectedLabels}
                isEvaluated={false}
                onToggleOption={handleToggleCurrentOption}
              />
            </div>
          </div>

          <div className="question-navigation mt-auto flex shrink-0 items-center justify-between gap-2">
            <button
              type="button"
              onClick={handlePrev}
              disabled={safeIndex === 0}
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
              onClick={() =>
                hasSelection
                  ? isLastQuestion
                    ? handleRequestFinish()
                    : handleNext()
                  : onToggleConfirmNone(currentItem.key)
              }
              data-tooltip={
                hasSelection ? undefined : 'All 4 options false (+4 pts if right)'
              }
              aria-pressed={hasSelection ? undefined : isConfirmedNone}
              className={`test-none-btn test-btn-morph cursor-pointer ${
                hasSelection ? 'test-none-btn-submit' : isConfirmedNone ? 'test-none-btn-active' : ''
              }`.trim()}
            >
              <span
                className={`test-btn-morph-slot ${
                  !hasSelection && !isConfirmedNone ? 'test-btn-morph-slot-active' : ''
                }`.trim()}
                aria-hidden={hasSelection || isConfirmedNone}
              >
                <span className="test-btn-morph-slot-inner">
                  <span className="test-none-btn-slot-content">
                    <BanIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>None</span>
                  </span>
                </span>
              </span>
              <span
                className={`test-btn-morph-slot ${
                  !hasSelection && isConfirmedNone ? 'test-btn-morph-slot-active' : ''
                }`.trim()}
                aria-hidden={hasSelection || !isConfirmedNone}
              >
                <span className="test-btn-morph-slot-inner">
                  <span className="test-none-btn-slot-content">
                    <BanIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>0 correct ✓</span>
                  </span>
                </span>
              </span>
              <span
                className={`test-btn-morph-slot ${
                  hasSelection ? 'test-btn-morph-slot-active' : ''
                }`.trim()}
                aria-hidden={!hasSelection}
              >
                <span className="test-btn-morph-slot-inner">
                  <span className="test-none-btn-slot-content">
                    <CheckIcon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
                    <span>Submit</span>
                  </span>
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={isLastQuestion ? handleRequestFinish : handleNext}
              data-tooltip={isLastQuestion ? undefined : 'Next (→)'}
              aria-label={isLastQuestion ? 'Finish test' : 'Next question'}
              className={`test-active-right-btn test-btn-morph group cursor-pointer ${
                isLastQuestion
                  ? 'nav-morph-btn-primary-surface shadow-sm'
                  : 'nav-morph-btn-secondary-surface nav-arrow-btn shadow-2xs'
              }`}
            >
              <span
                className={`test-btn-morph-slot ${
                  !isLastQuestion ? 'test-btn-morph-slot-active' : ''
                }`.trim()}
                aria-hidden={isLastQuestion}
              >
                <span className="test-btn-morph-slot-inner">
                  <span className="test-active-right-icon-content">
                  <span className="nav-arrow-icon nav-arrow-right">
                    <ArrowRightIcon />
                  </span>
                  </span>
                </span>
              </span>
              <span
                className={`test-btn-morph-slot ${
                  isLastQuestion ? 'test-btn-morph-slot-active' : ''
                }`.trim()}
                aria-hidden={!isLastQuestion}
              >
                <span className="test-btn-morph-slot-inner">
                  <span className="test-active-right-label-content">Finish</span>
                </span>
              </span>
            </button>
          </div>
          </div>
          </>,
          hosts.card,
        )}

      {hosts.statsTop &&
        createPortal(
            <div
              className="accuracy-bar-wrap"
              data-tooltip={`${answeredCount} answered · ${flaggedCount} flagged · ${unansweredCount} left`}
            >
              <span
                className={`accuracy-bar-count text-emerald-800 ${
                  hasAnswered ? 'opacity-100' : 'opacity-70'
                }`}
                aria-label={`${answeredCount} answered`}
                data-tooltip={`Answered: ${answeredCount}`}
              >
                <CheckIcon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
                <RollingNumber value={answeredCount} align="left" />
              </span>

              <div
                className={`accuracy-bar-track ${hasAnswered ? 'accuracy-bar-track-active' : ''}`}
                style={{ '--segment-grow': hasAnswered ? answeredCount : 0 } as CSSProperties}
                aria-hidden="true"
              >
                <div className="accuracy-bar-segment accuracy-bar-segment-knows w-full" />
              </div>

              <span
                className={`accuracy-bar-count accuracy-bar-count-spaced text-amber-500 ${
                  hasFlagged ? 'opacity-100' : 'opacity-70'
                }`}
                aria-label={`${flaggedCount} flagged`}
                data-tooltip={`Flagged: ${flaggedCount}`}
              >
                <BookmarkIcon filled={hasFlagged} className="h-3.5 w-3.5 shrink-0" />
                <RollingNumber value={flaggedCount} align="left" />
              </span>

              <div
                className={`accuracy-bar-track ${hasFlagged ? 'accuracy-bar-track-active' : ''}`}
                style={{ '--segment-grow': hasFlagged ? flaggedCount : 0 } as CSSProperties}
                aria-hidden="true"
              >
                <div className="accuracy-bar-segment accuracy-bar-segment-almost w-full" />
              </div>

              <span
                className={`accuracy-bar-count accuracy-bar-count-spaced text-gray-500 ${
                  hasUnanswered ? 'opacity-100' : 'opacity-70'
                }`}
                aria-label={`${unansweredCount} unanswered`}
                data-tooltip={`Unanswered: ${unansweredCount}`}
              >
                <CircleHelpIcon className="h-3.5 w-3.5 shrink-0" />
                <RollingNumber value={unansweredCount} align="left" />
              </span>

              <div
                className={`accuracy-bar-track ${hasUnanswered ? 'accuracy-bar-track-active' : ''}`}
                style={{ '--segment-grow': hasUnanswered ? unansweredCount : 0 } as CSSProperties}
                aria-hidden="true"
              >
                <div className="accuracy-bar-segment test-active-bar-segment-unanswered w-full" />
              </div>

              <div
                className={`accuracy-bar-track ${
                  !hasBarTotal ? 'accuracy-bar-track-active accuracy-bar-track-empty' : ''
                }`}
                style={{ '--segment-grow': !hasBarTotal ? 1 : 0 } as CSSProperties}
                aria-hidden="true"
              />
            </div>,
          hosts.statsTop,
        )}

      {hosts.statsDetails &&
        createPortal(
              <div className="stats-details-content">
                <div
                  className="stats-coverage-row"
                  data-tooltip={`Completion: ${answeredPct}%`}
                >
                  <span className={`stats-item ${hasAnswered ? 'opacity-100' : 'opacity-70'}`}>
                    <AnsweredIcon className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                    <span className="stats-item-label">Answered:</span>
                    <span className="inline-flex items-baseline">
                      <RollingNumber
                        value={answeredCount}
                        align="left"
                        className={hasAnswered ? 'text-gray-900' : 'text-gray-500'}
                      />
                      <span className="stats-item-sub">/{totalQuestions}</span>
                    </span>
                  </span>

                  <div className="stats-coverage-track" aria-hidden="true">
                    <div
                      className={`stats-coverage-fill ${!hasAnswered ? 'opacity-0' : ''}`}
                      style={{
                        width: `${answeredPct}%`,
                        minWidth: hasAnswered ? '0.5rem' : undefined,
                      }}
                    />
                  </div>

                  <span
                    className={`stats-item text-gray-500 ${
                      hasUnanswered ? 'opacity-100' : 'opacity-70'
                    }`}
                    data-tooltip={`Unanswered: ${unansweredCount}`}
                  >
                    <CircleHelpIcon className="h-3.5 w-3.5 shrink-0" />
                    <span className="stats-item-label">Left:</span>
                    <RollingNumber value={unansweredCount} align="right" />
                  </span>
                </div>

                <div className="stats-numbers-row">
                  <div
                    className={`stats-item ${
                      hasFlagged ? 'text-amber-500 opacity-100' : 'text-gray-500 opacity-70'
                    }`}
                    data-tooltip={`Flagged: ${flaggedCount}`}
                  >
                    <BookmarkIcon filled={hasFlagged} className="h-3.5 w-3.5 shrink-0" />
                    <span className="stats-item-label">Flagged:</span>
                    <RollingNumber value={flaggedCount} align="left" />
                  </div>

                  <div className="stats-item text-gray-500">
                    <span className="stats-item-label">Visited:</span>
                    <span className="inline-flex items-baseline text-gray-900">
                      <RollingNumber value={visitedCount} align="left" />
                      <span className="stats-item-sub">/{totalQuestions}</span>
                    </span>
                  </div>

                  <div className="stats-item text-gray-500" data-tooltip="Elapsed time">
                    <ClockIcon className="h-3.5 w-3.5 shrink-0" />
                    <span className="stats-item-label">Time:</span>
                    <TestElapsedClock startedAt={session.startedAt} />
                  </div>
                </div>
              </div>,
          hosts.statsDetails,
        )}

      {hosts.sideBody &&
        createPortal(
          <>
        <div className="test-nav-divider-line" aria-hidden="true" />

        <div className="relative flex min-h-0 max-h-[65vh] flex-col lg:flex-1 lg:max-h-none">
          <TestSideScrollList>
            <div className="test-nav-grid-wrap">
              <div className="test-nav-grid" aria-label="Test questions">
                {session.items.map((item, globalIndex) => (
                  <NavigatorSquare
                    key={item.key}
                    globalIndex={globalIndex}
                    isCurrent={globalIndex === safeIndex}
                    isAnswered={isItemAnsweredFast(session.answers, confirmedNoneSet, item.key)}
                    isFlagged={flaggedSet.has(item.key)}
                    isVisited={visitedSet.has(item.key)}
                    onSelectIndex={onSelectIndex}
                  />
                ))}
              </div>
            </div>
          </TestSideScrollList>
        </div>
          </>,
          hosts.sideBody,
        )}
    </>
  );
});
