import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefCallback,
} from 'react';
import type {
  AllStats,
  HistorySort,
  PracticeFlagFilter,
  Question,
  QuestionFlagColor,
  Subject,
} from '../../types.ts';
import { getQuestionStats } from '../../utils/questionUtils.ts';
import {
  buildBaseHistoryEntries,
  filterAndSortHistoryEntries,
  type HistoryEntry,
} from '../../utils/historyUtils.ts';
import {
  EMPTY_PRACTICE_FLAG_FILTER,
  getCombinedFlagSummary,
  getFlagSummary,
  isPracticeFlagFilterActive,
  type FlagSummaryItem,
  type KnowledgeSummary,
  type RevisionFilterOptions,
} from '../../utils/scoringUtils.ts';
import {
  loadStoredHistoryScrollAnchors,
  loadStoredStatsCollapsed,
  saveStoredHistoryScrollAnchors,
  saveStoredStatsCollapsed,
} from '../../utils/storageUtils.ts';
import { schedulePersist } from '../../utils/deferredPersistence.ts';
import { runSwooshScroll } from '../../utils/scrollSwoosh.ts';
import { useMotionRef } from '../../utils/useAnimationHelpers.ts';
import { EdgeLight } from '../common/EdgeLight.tsx';
import { ChevronDownIcon } from '../common/Icons.tsx';
import { AccuracyProgressBar } from '../stats/AccuracyProgressBar.tsx';
import { StatsDetails } from '../stats/StatsDetails.tsx';
import { HistoryItem } from './HistoryItem.tsx';
import { HistorySearchAndSort } from './HistorySearchAndSort.tsx';

interface QuestionHistoryProps {
  className?: string;
  hideStatsHeader?: boolean;
  questions: Record<Subject, Question[]>;
  stats: AllStats;
  currentSubject: Subject;
  includeAllSubjects?: boolean;
  precomputedFlagSummary?: FlagSummaryItem[];
  precomputedEntries?: HistoryEntry[];
  precomputedStaleFilter?: boolean;
  isRevisionMode?: boolean;
  revisionFilter?: RevisionFilterOptions;
  revisedInGoCount?: number;
  toReviseNowCount?: number;
  currentQuestionId: string;
  knowledgeSummary: KnowledgeSummary;
  historySearch: string;
  onHistorySearchChange: (value: string) => void;
  historySort: HistorySort;
  onHistorySortChange: (sort: HistorySort) => void;
  expandedHistoryIds: Set<string>;
  onToggleExpandHistory: (key: string) => void;
  onSelectQuestion: (subject: Subject, index: number) => void;
  onToggleAllSubjects: () => void;
  randomNext?: boolean;
  onToggleRandomNext?: () => void;
  randomRangeStart?: number;
  randomRangeEnd?: number;
  randomRangeMax?: number;
  onRandomRangeStartChange?: (value: number) => void;
  onRandomRangeEndChange?: (value: number) => void;
  practiceFlagFilter?: PracticeFlagFilter;
  onTogglePracticeAnyFlagged?: () => void;
  onTogglePracticeFlagColor?: (color: QuestionFlagColor) => void;
  adaptiveRevision?: boolean;
  onToggleAdaptiveRevision?: () => void;
  revisionUnknownCount?: number;
  onToggleRevisionUnknown?: () => void;
  onToggleRevisionFlagColor?: (color: QuestionFlagColor) => void;
}

interface HistoryListProps {
  items: HistoryEntry[];
  searchQuery: string;
  stats: AllStats;
  currentSubject: Subject;
  currentQuestionId: string;
  includeAllSubjects: boolean;
  expandedHistoryIds: Set<string>;
  onToggleExpandHistory: (key: string) => void;
  onSelectQuestion: (subject: Subject, index: number) => void;
  isStaleFilter: boolean;
  isPracticeFlagFiltered: boolean;
  listMotionRef: RefCallback<HTMLDivElement>;
  scopeResetKey: string;
}

const EMPTY_ALL_STATS: AllStats = {
  Biology: {},
  Chemistry: {},
};

const SCOPE_ORDER: Record<Subject | 'all', number> = {
  Biology: 0,
  Chemistry: 1,
  all: 2,
};

const DEFAULT_COLLAPSED_HEIGHT = 68;
const DEFAULT_EXPANDED_HEIGHT = 328;
const OVERSCAN_PX = 360;

const findStartIndex = (offsets: Float64Array, count: number, minTop: number): number => {
  let low = 0;
  let high = count;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (offsets[mid + 1] <= minTop) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }
  return low;
};

const findEndIndex = (
  offsets: Float64Array,
  count: number,
  startIndex: number,
  maxBottom: number,
): number => {
  let low = startIndex;
  let high = count;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (offsets[mid] < maxBottom) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }
  return low;
};

const HistoryList = memo(
  function HistoryList({
    items,
    searchQuery,
    stats,
    currentSubject,
    currentQuestionId,
    includeAllSubjects,
    expandedHistoryIds,
    onToggleExpandHistory,
    onSelectQuestion,
    isStaleFilter,
    isPracticeFlagFiltered,
    listMotionRef,
    scopeResetKey,
  }: HistoryListProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const swooshContentRef = useRef<HTMLDivElement>(null);
    const cancelSwooshRef = useRef<(() => void) | null>(null);
    const latestOffsetsRef = useRef<Float64Array>(new Float64Array(1));
    const prevScopeResetKeyRef = useRef(scopeResetKey);
    const prevAutoScrollKeyRef = useRef<string | null>(null);
    const prevAutoScrollScopeRef = useRef<string | null>(null);
    const scrollAnchorsRef = useRef<Record<string, number> | null>(null);
    const [viewportHeight, setViewportHeight] = useState(640);
    const [scrollTop, setScrollTop] = useState(
      () => loadStoredHistoryScrollAnchors()[scopeResetKey] ?? 0,
    );
    const [scrollbarWidth, setScrollbarWidth] = useState(0);
    const [measuredHeights, setMeasuredHeights] = useState<Map<string, number>>(() => new Map());
    const rowObserverRef = useRef<ResizeObserver | null>(null);
    const mountedRowsRef = useRef<Set<HTMLElement>>(new Set());
    const rafMeasureRef = useRef<number | null>(null);
    const scrollRafRef = useRef<number | null>(null);
    const pendingUpdatesRef = useRef<Map<string, number>>(new Map());
    const lastContainerWidthRef = useRef(0);

    const applyMeasuredHeights = useCallback((updates: Array<[string, number]>) => {
      setMeasuredHeights((prev) => {
        let next: Map<string, number> | null = null;
        for (const [key, height] of updates) {
          const existing = (next ?? prev).get(key);
          const fallback = key.endsWith(':1') ? DEFAULT_EXPANDED_HEIGHT : DEFAULT_COLLAPSED_HEIGHT;
          const effectiveCurrent = existing ?? fallback;
          if (Math.abs(effectiveCurrent - height) > 1) {
            if (!next) {
              next = new Map(prev);
            }
            next.set(key, height);
          }
        }
        return next ?? prev;
      });
    }, []);

    useLayoutEffect(() => {
      const container = containerRef.current;
      if (!container || typeof ResizeObserver === 'undefined') return;

      const updateViewport = () => {
        const nextWidth = container.clientWidth;
        const nextHeight = container.clientHeight;
        const nextScrollbarWidth = Math.max(0, container.offsetWidth - nextWidth);
        if (nextWidth > 0) {
          if (
            lastContainerWidthRef.current > 0 &&
            Math.abs(lastContainerWidthRef.current - nextWidth) > 4
          ) {
            pendingUpdatesRef.current.clear();
            setMeasuredHeights(new Map());
          }
          lastContainerWidthRef.current = nextWidth;
        }
        if (nextHeight > 0) {
          setViewportHeight((prev) => (Math.abs(prev - nextHeight) > 1 ? nextHeight : prev));
        }
        setScrollbarWidth((prev) =>
          prev !== nextScrollbarWidth ? nextScrollbarWidth : prev,
        );
      };

      updateViewport();
      const viewportObserver = new ResizeObserver(updateViewport);
      viewportObserver.observe(container);

      const rowObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const element = entry.target as HTMLElement;
          const measureKey = element.dataset.measureKey;
          if (!measureKey) continue;
          const cardEl = element.firstElementChild as HTMLElement | null;
          if (cardEl?.dataset.drawerSettling) {
            continue;
          }
          const nextHeight =
            entry.borderBoxSize?.[0]?.blockSize ?? element.getBoundingClientRect().height;
          if (nextHeight > 0) {
            pendingUpdatesRef.current.set(measureKey, nextHeight);
          }
        }
        if (pendingUpdatesRef.current.size > 0 && rafMeasureRef.current === null) {
          rafMeasureRef.current = window.requestAnimationFrame(() => {
            rafMeasureRef.current = null;
            const updates = Array.from(pendingUpdatesRef.current.entries());
            pendingUpdatesRef.current.clear();
            if (updates.length > 0) {
              applyMeasuredHeights(updates);
            }
          });
        }
      });

      rowObserverRef.current = rowObserver;
      for (const row of mountedRowsRef.current) {
        rowObserver.observe(row);
      }

      return () => {
        if (rafMeasureRef.current !== null) {
          window.cancelAnimationFrame(rafMeasureRef.current);
          rafMeasureRef.current = null;
        }
        viewportObserver.disconnect();
        rowObserver.disconnect();
        rowObserverRef.current = null;
      };
    }, [applyMeasuredHeights]);

    useLayoutEffect(() => {
      if (scrollAnchorsRef.current === null) {
        scrollAnchorsRef.current = loadStoredHistoryScrollAnchors();
      }
      const anchors = scrollAnchorsRef.current;
      if (prevScopeResetKeyRef.current !== scopeResetKey) {
        prevScopeResetKeyRef.current = scopeResetKey;
        cancelSwooshRef.current?.();
        cancelSwooshRef.current = null;
        const restoredTop = anchors[scopeResetKey] ?? 0;
        const container = containerRef.current;
        if (container) {
          container.scrollTop = restoredTop;
        }
        setScrollTop(restoredTop);
      } else {
        const container = containerRef.current;
        const savedTop = anchors[scopeResetKey] ?? 0;
        if (container && savedTop > 0 && Math.abs(container.scrollTop - savedTop) > 1) {
          container.scrollTop = savedTop;
        }
      }
    }, [scopeResetKey]);

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;
      const stopAutoScroll = () => {
        if (cancelSwooshRef.current) {
          cancelSwooshRef.current();
          cancelSwooshRef.current = null;
        }
      };
      container.addEventListener('wheel', stopAutoScroll, { passive: true });
      container.addEventListener('touchstart', stopAutoScroll, { passive: true });
      container.addEventListener('pointerdown', stopAutoScroll, { passive: true });
      return () => {
        container.removeEventListener('wheel', stopAutoScroll);
        container.removeEventListener('touchstart', stopAutoScroll);
        container.removeEventListener('pointerdown', stopAutoScroll);
        stopAutoScroll();
      };
    }, []);

    useEffect(
      () => () => {
        if (scrollRafRef.current !== null) {
          window.cancelAnimationFrame(scrollRafRef.current);
        }
      },
      [],
    );

    const registerRowNode = useCallback((node: HTMLDivElement | null) => {
      if (!node) return;
      mountedRowsRef.current.add(node);
      rowObserverRef.current?.observe(node);
      return () => {
        mountedRowsRef.current.delete(node);
        rowObserverRef.current?.unobserve(node);
      };
    }, []);

    const handleScroll = useCallback(() => {
      if (scrollRafRef.current !== null) return;
      scrollRafRef.current = window.requestAnimationFrame(() => {
        scrollRafRef.current = null;
        const el = containerRef.current;
        if (!el) return;
        const nextScrollTop = el.scrollTop;
        if (cancelSwooshRef.current === null) {
          const anchors = scrollAnchorsRef.current ?? loadStoredHistoryScrollAnchors();
          scrollAnchorsRef.current = anchors;
          const prevAnchor = anchors[scopeResetKey] ?? 0;
          const isUnsettledInitialZero =
            nextScrollTop === 0 && prevAnchor > 0 && el.scrollHeight <= el.clientHeight + 1;
          if (!isUnsettledInitialZero) {
            anchors[scopeResetKey] = nextScrollTop;
            schedulePersist('history-scroll-anchors', () =>
              saveStoredHistoryScrollAnchors(anchors),
            );
          }
        }
        setScrollTop((prev) => (prev !== nextScrollTop ? nextScrollTop : prev));
      });
    }, [scopeResetKey]);

    const count = items.length;
    const { offsets, totalHeight } = useMemo(() => {
      const nextOffsets = new Float64Array(count + 1);
      for (let i = 0; i < count; i += 1) {
        const entry = items[i];
        const isExpanded = expandedHistoryIds.has(entry.key);
        const measureKey = `${entry.key}:${isExpanded ? 1 : 0}`;
        const measured = measuredHeights.get(measureKey);
        const fallback = isExpanded ? DEFAULT_EXPANDED_HEIGHT : DEFAULT_COLLAPSED_HEIGHT;
        nextOffsets[i + 1] = nextOffsets[i] + (measured ?? fallback);
      }
      return { offsets: nextOffsets, totalHeight: nextOffsets[count] };
    }, [count, expandedHistoryIds, items, measuredHeights]);

    useLayoutEffect(() => {
      latestOffsetsRef.current = offsets;
    }, [offsets]);

    useEffect(() => {
      const nextKey = `${currentSubject}:${currentQuestionId}:${scopeResetKey}`;
      const isInitialScroll = prevAutoScrollKeyRef.current === null;
      const isScopeChange =
        prevAutoScrollScopeRef.current !== null &&
        prevAutoScrollScopeRef.current !== scopeResetKey;
      if (prevAutoScrollKeyRef.current === nextKey) return;

      const container = containerRef.current;
      if (!container || items.length === 0) return;

      const targetIndex = items.findIndex(
        (entry) => entry.subject === currentSubject && entry.question.id === currentQuestionId,
      );
      if (targetIndex < 0) return;

      const viewHeight = container.clientHeight || viewportHeight;
      const curOffsets = latestOffsetsRef.current;
      if (targetIndex >= curOffsets.length - 1) return;

      prevAutoScrollKeyRef.current = nextKey;
      prevAutoScrollScopeRef.current = scopeResetKey;

      const itemTop = curOffsets[targetIndex];
      const itemBottom = curOffsets[targetIndex + 1];
      const currentScroll = container.scrollTop;

      let scrollEdge: 'top' | 'bottom' | null = null;
      let initialTargetTop = currentScroll;
      if (itemTop < currentScroll) {
        scrollEdge = 'top';
        initialTargetTop = Math.max(0, itemTop);
      } else if (itemBottom > currentScroll + viewHeight) {
        scrollEdge = 'bottom';
        initialTargetTop = Math.max(0, itemBottom - viewHeight);
      }

      if (scrollEdge === null || Math.abs(initialTargetTop - currentScroll) <= 1) {
        return;
      }

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      cancelSwooshRef.current?.();
      cancelSwooshRef.current = runSwooshScroll({
        container,
        contentEl: swooshContentRef.current,
        viewHeight,
        instant: isInitialScroll || isScopeChange || prefersReducedMotion,
        getTargetScrollTop: () => {
          const liveOffsets = latestOffsetsRef.current;
          if (targetIndex >= liveOffsets.length - 1) return initialTargetTop;
          return scrollEdge === 'top'
            ? Math.max(0, liveOffsets[targetIndex])
            : Math.max(0, liveOffsets[targetIndex + 1] - viewHeight);
        },
        onSettled: (nextScrollTop) => {
          cancelSwooshRef.current = null;
          const anchors = scrollAnchorsRef.current ?? loadStoredHistoryScrollAnchors();
          scrollAnchorsRef.current = anchors;
          anchors[scopeResetKey] = nextScrollTop;
          schedulePersist('history-scroll-anchors', () =>
            saveStoredHistoryScrollAnchors(anchors),
          );
          setScrollTop((prev) => (prev !== nextScrollTop ? nextScrollTop : prev));
        },
      });
    }, [currentQuestionId, currentSubject, items, offsets, scopeResetKey, viewportHeight]);

    const maxScrollTop = Math.max(0, totalHeight - viewportHeight);
    const effectiveScrollTop = Math.min(scrollTop, maxScrollTop);
    const minTop = Math.max(0, effectiveScrollTop - OVERSCAN_PX);
    const maxBottom = effectiveScrollTop + viewportHeight + OVERSCAN_PX;

    const startIndex = count > 0 ? findStartIndex(offsets, count, minTop) : 0;
    const endIndex = count > 0 ? findEndIndex(offsets, count, startIndex, maxBottom) : 0;

    const topSpacerHeight = offsets[startIndex];
    const bottomSpacerHeight = Math.max(0, totalHeight - offsets[endIndex]);
    const visibleItems = items.slice(startIndex, endIndex);

    const isScrolledTop = effectiveScrollTop > 1;
    const isScrolledBottom = maxScrollTop > 1 && effectiveScrollTop < maxScrollTop - 1;
    const cornerMaskClass = isScrolledTop && isScrolledBottom
      ? 'scroll-window-corners-both'
      : isScrolledTop
        ? 'scroll-window-corners-top'
        : isScrolledBottom
          ? 'scroll-window-corners-bottom'
          : '';

    return (
      <div
        style={
          { '--history-scrollbar-w': `${scrollbarWidth}px` } as CSSProperties
        }
        className="relative flex min-h-0 flex-1 flex-col"
      >
        <div
          className={`loading-hairline ${isStaleFilter ? 'loading-hairline-active' : ''}`.trim()}
          aria-hidden="true"
        />
        <div
          ref={containerRef}
          onScroll={handleScroll}
          className={`history-list min-h-0 flex-1 overflow-y-scroll ${
            isStaleFilter ? 'history-list-stale' : ''
          }`.trim()}
        >
          <div ref={swooshContentRef}>
            <div ref={listMotionRef}>
            {topSpacerHeight > 0 && <div style={{ height: topSpacerHeight }} aria-hidden="true" />}

            {visibleItems.map((entry, offsetIdx) => {
              const absoluteIdx = startIndex + offsetIdx;
              const questionStats = getQuestionStats(stats, entry.subject, entry.question.id);
              const isCurrent =
                entry.subject === currentSubject && entry.question.id === currentQuestionId;
              const isExpanded = expandedHistoryIds.has(entry.key);
              const measureKey = `${entry.key}:${isExpanded ? 1 : 0}`;

              return (
                <div
                  key={entry.key}
                  ref={registerRowNode}
                  data-measure-key={measureKey}
                  className={absoluteIdx < count - 1 ? 'pb-2.5' : undefined}
                >
                  <HistoryItem
                    itemKey={entry.key}
                    subject={entry.subject}
                    showSubjectBadge={includeAllSubjects}
                    question={entry.question}
                    index={entry.index}
                    questionStats={questionStats}
                    isCurrent={isCurrent}
                    isExpanded={isExpanded}
                    onSelect={onSelectQuestion}
                    onToggleExpand={onToggleExpandHistory}
                  />
                </div>
              );
            })}

            {bottomSpacerHeight > 0 && (
              <div style={{ height: bottomSpacerHeight }} aria-hidden="true" />
            )}

            {count === 0 && (
              <p className="rounded-lg border border-dashed border-gray-300 px-3 py-6 text-center text-sm text-gray-500">
                {searchQuery.trim()
                  ? `No questions match “${searchQuery}”.`
                  : isPracticeFlagFiltered
                    ? 'No questions match the active flag filter.'
                    : 'No questions to revise. Search to look up any question.'}
              </p>
            )}
            </div>
          </div>
        </div>

        <div
          className={`history-scroll-shades ${
            isScrolledTop ? 'history-scroll-shades-top' : ''
          } ${isScrolledBottom ? 'history-scroll-shades-bottom' : ''}`}
          aria-hidden="true"
        />

        <div
          className={`scroll-window-corners scroll-window-corners-history ${cornerMaskClass}`.trim()}
          aria-hidden="true"
        />
      </div>
    );
  },
  (prev, next) =>
    prev.items === next.items &&
    prev.searchQuery === next.searchQuery &&
    prev.stats === next.stats &&
    prev.currentSubject === next.currentSubject &&
    prev.currentQuestionId === next.currentQuestionId &&
    prev.includeAllSubjects === next.includeAllSubjects &&
    prev.expandedHistoryIds === next.expandedHistoryIds &&
    prev.isStaleFilter === next.isStaleFilter &&
    prev.isPracticeFlagFiltered === next.isPracticeFlagFiltered &&
    prev.listMotionRef === next.listMotionRef &&
    prev.scopeResetKey === next.scopeResetKey &&
    prev.onSelectQuestion === next.onSelectQuestion &&
    prev.onToggleExpandHistory === next.onToggleExpandHistory,
);

export const QuestionHistory = memo(function QuestionHistory({
  className = '',
  hideStatsHeader = false,
  questions,
  stats,
  currentSubject,
  includeAllSubjects = false,
  precomputedFlagSummary,
  precomputedEntries,
  precomputedStaleFilter,
  isRevisionMode = false,
  revisionFilter,
  revisedInGoCount = 0,
  toReviseNowCount = 0,
  currentQuestionId,
  knowledgeSummary,
  historySearch,
  onHistorySearchChange,
  historySort,
  onHistorySortChange,
  expandedHistoryIds,
  onToggleExpandHistory,
  onSelectQuestion,
  onToggleAllSubjects,
  randomNext = false,
  onToggleRandomNext,
  randomRangeStart = 1,
  randomRangeEnd = 1,
  randomRangeMax = 1,
  onRandomRangeStartChange,
  onRandomRangeEndChange,
  practiceFlagFilter = EMPTY_PRACTICE_FLAG_FILTER,
  onTogglePracticeAnyFlagged,
  onTogglePracticeFlagColor,
  adaptiveRevision = true,
  onToggleAdaptiveRevision,
  revisionUnknownCount = 0,
  onToggleRevisionUnknown,
  onToggleRevisionFlagColor,
}: QuestionHistoryProps) {
  const [isStatsCollapsed, setIsStatsCollapsed] = useState<boolean>(() =>
    hideStatsHeader ? false : loadStoredStatsCollapsed(),
  );

  const handleToggleStatsCollapsed = useCallback(() => {
    setIsStatsCollapsed((prev) => {
      const next = !prev;
      schedulePersist('stats-collapsed', () => saveStoredStatsCollapsed(next));
      return next;
    });
  }, []);

  const historyScopeKey: Subject | 'all' = includeAllSubjects ? 'all' : currentSubject;
  const flagSummary = useMemo(
    () =>
      precomputedFlagSummary ??
      (includeAllSubjects
        ? getCombinedFlagSummary(questions, stats)
        : getFlagSummary(questions[currentSubject], stats[currentSubject])),
    [currentSubject, includeAllSubjects, precomputedFlagSummary, questions, stats],
  );

  const deferredSearch = useDeferredValue(historySearch);
  const deferredSort = useDeferredValue(historySort);
  const deferredPracticeFlagFilter = useDeferredValue(practiceFlagFilter);
  const deferredStats = useDeferredValue(stats);
  const isStaleFilter =
    precomputedStaleFilter ??
    (deferredSearch !== historySearch ||
      deferredSort !== historySort ||
      deferredPracticeFlagFilter !== practiceFlagFilter);

  const baseEntries = useMemo<HistoryEntry[]>(
    () =>
      precomputedEntries
        ? []
        : buildBaseHistoryEntries(questions, currentSubject, includeAllSubjects),
    [currentSubject, includeAllSubjects, precomputedEntries, questions],
  );
  const isPracticeFlagFiltered =
    !isRevisionMode && isPracticeFlagFilterActive(deferredPracticeFlagFilter);
  const sortNeedsStats =
    isRevisionMode ||
    isPracticeFlagFiltered ||
    (deferredSort !== 'ascending' && deferredSort !== 'descending');
  const statsForFilterAndSort = sortNeedsStats ? deferredStats : EMPTY_ALL_STATS;

  const filteredHistoryQuestions = useMemo(
    () => {
      if (precomputedEntries) {
        return precomputedEntries;
      }
      return filterAndSortHistoryEntries({
        baseEntries,
        stats: statsForFilterAndSort,
        searchQuery: deferredSearch,
        sort: deferredSort,
        isRevisionMode,
        revisionFilter,
        practiceFlagFilter: deferredPracticeFlagFilter,
      });
    },
    [
      baseEntries,
      deferredPracticeFlagFilter,
      deferredSearch,
      deferredSort,
      isRevisionMode,
      precomputedEntries,
      revisionFilter,
      statsForFilterAndSort,
    ],
  );

  const scopeResetKey = `${isRevisionMode ? 'rev' : 'prac'}:${historyScopeKey}`;
  const filterMotionToken = isRevisionMode
    ? `${revisionFilter?.includeUnknown ? 1 : 0}:${revisionFilter?.flagColors.join(',') ?? ''}`
    : deferredPracticeFlagFilter.anyFlagged
      ? 'any'
      : deferredPracticeFlagFilter.flagColors.join(',');
  const listMotionRef = useMotionRef<HTMLDivElement>(
    `${scopeResetKey}:${deferredSort}:${filterMotionToken}`,
    'fade',
    {
      orderKey: historyScopeKey,
      orderValue: SCOPE_ORDER[historyScopeKey],
    },
  );

  const searchAndList = (
    <>
      <HistorySearchAndSort
        searchQuery={historySearch}
        onSearchChange={onHistorySearchChange}
        sortOption={historySort}
        onSortChange={onHistorySortChange}
        usedFlags={flagSummary}
        isRevisionMode={isRevisionMode}
        isAllSubjects={includeAllSubjects}
        onToggleAllSubjects={onToggleAllSubjects}
        randomNext={randomNext}
        onToggleRandomNext={onToggleRandomNext}
        randomRangeStart={randomRangeStart}
        randomRangeEnd={randomRangeEnd}
        randomRangeMax={randomRangeMax}
        onRandomRangeStartChange={onRandomRangeStartChange}
        onRandomRangeEndChange={onRandomRangeEndChange}
        practiceFlagFilter={practiceFlagFilter}
        onTogglePracticeAnyFlagged={onTogglePracticeAnyFlagged}
        onTogglePracticeFlagColor={onTogglePracticeFlagColor}
        adaptiveRevision={adaptiveRevision}
        onToggleAdaptiveRevision={onToggleAdaptiveRevision}
        revisionUnknownCount={revisionUnknownCount}
        revisionIncludeUnknown={revisionFilter?.includeUnknown ?? true}
        revisionFlagColors={revisionFilter?.flagColors ?? []}
        onToggleRevisionUnknown={onToggleRevisionUnknown}
        onToggleRevisionFlagColor={onToggleRevisionFlagColor}
      />

      <div className="relative flex min-h-0 max-h-[70dvh] flex-col lg:flex-1 lg:max-h-none">
        <HistoryList
          items={filteredHistoryQuestions}
          searchQuery={deferredSearch}
          stats={stats}
          currentSubject={currentSubject}
          currentQuestionId={currentQuestionId}
          includeAllSubjects={includeAllSubjects}
          expandedHistoryIds={expandedHistoryIds}
          onToggleExpandHistory={onToggleExpandHistory}
          onSelectQuestion={onSelectQuestion}
          isStaleFilter={isStaleFilter}
          isPracticeFlagFiltered={isPracticeFlagFiltered}
          listMotionRef={listMotionRef}
          scopeResetKey={scopeResetKey}
        />
      </div>
    </>
  );

  if (hideStatsHeader) {
    return searchAndList;
  }

  return (
    <div
      className={`history-card ${className} min-h-0 min-w-0 lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:overflow-hidden`.trim()}
    >
      <div className="stats-header flex shrink-0 flex-col">
        <div className="stats-top-row">
          <AccuracyProgressBar
            knowsCount={knowledgeSummary.knowsCount}
            almostCount={knowledgeSummary.almostCount}
            doesntKnowCount={knowledgeSummary.doesntKnowCount}
            answeredCount={knowledgeSummary.answeredCount}
            revisedInGoCount={revisedInGoCount}
            toReviseNowCount={toReviseNowCount}
            variant={isRevisionMode ? 'revision' : 'practice'}
          />

          <button
            type="button"
            onClick={handleToggleStatsCollapsed}
            data-tooltip={isStatsCollapsed ? 'Show stats' : 'Hide stats'}
            aria-label={
              isStatsCollapsed ? 'Expand detailed statistics' : 'Collapse detailed statistics'
            }
            aria-expanded={!isStatsCollapsed}
            aria-controls="stats-details-drawer"
            className="stats-collapse-btn flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md"
          >
            <EdgeLight channel="copy" burstTiming="shutter" rimWidth={1.15} />
            <span
              className={`stats-collapse-chevron ${
                isStatsCollapsed ? '' : 'stats-collapse-chevron-expanded'
              }`}
              aria-hidden="true"
            >
              <ChevronDownIcon className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>

        <div
          id="stats-details-drawer"
          className={`stats-details-drawer ${
            isStatsCollapsed ? '' : 'stats-details-drawer-open'
          }`}
          inert={isStatsCollapsed}
          aria-hidden={isStatsCollapsed}
        >
          <div className="stats-details-drawer-inner">
            <StatsDetails
              unansweredCount={knowledgeSummary.unansweredCount}
              totalQuestions={knowledgeSummary.total}
              answeredCount={knowledgeSummary.answeredCount}
              totalAttempts={knowledgeSummary.totalAttempts}
              averageMasteryPercentage={knowledgeSummary.averageMasteryPercentage}
              keepsForgettingCount={knowledgeSummary.keepsForgettingCount}
              overallRevisedCount={knowledgeSummary.overallRevisedCount}
              isRevisionMode={isRevisionMode}
              flagSummary={flagSummary}
            />
          </div>
        </div>
      </div>

      {searchAndList}
    </div>
  );
});
