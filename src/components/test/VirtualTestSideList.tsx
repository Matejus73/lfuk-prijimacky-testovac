import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefCallback,
} from 'react';

interface VirtualTestSideListProps<T> {
  items: readonly T[];
  getKey: (item: T) => string;
  isItemExpanded?: (item: T) => boolean;
  defaultCollapsedHeight?: number;
  defaultExpandedHeight?: number;
  renderItem: (item: T, index: number, isLast: boolean) => ReactNode;
  emptyState: ReactNode;
  listClassName?: string;
  listRef?: RefCallback<HTMLDivElement>;
  className?: string;
  resetScrollKey?: string;
  isStaleFilter?: boolean;
}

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

export function VirtualTestSideList<T>({
  items,
  getKey,
  isItemExpanded,
  defaultCollapsedHeight = 68,
  defaultExpandedHeight = 328,
  renderItem,
  emptyState,
  listClassName = '',
  listRef,
  className = '',
  resetScrollKey = '',
  isStaleFilter = false,
}: VirtualTestSideListProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const prevResetKeyRef = useRef(resetScrollKey);
  const [viewportHeight, setViewportHeight] = useState(640);
  const [scrollTop, setScrollTop] = useState(0);
  const [scrollbarWidth, setScrollbarWidth] = useState(0);
  const [measuredHeights, setMeasuredHeights] = useState<Map<string, number>>(() => new Map());
  const rowObserverRef = useRef<ResizeObserver | null>(null);
  const mountedRowsRef = useRef<Set<HTMLElement>>(new Set());
  const rafMeasureRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const pendingUpdatesRef = useRef<Map<string, number>>(new Map());

  const applyMeasuredHeights = useCallback(
    (updates: Array<[string, number]>) => {
      setMeasuredHeights((prev) => {
        let next: Map<string, number> | null = null;
        for (const [key, height] of updates) {
          const existing = (next ?? prev).get(key);
          const fallback = key.endsWith(':1') ? defaultExpandedHeight : defaultCollapsedHeight;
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
    },
    [defaultCollapsedHeight, defaultExpandedHeight],
  );

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;

    const updateViewport = () => {
      const nextHeight = container.clientHeight;
      const nextScrollbarWidth = Math.max(0, container.offsetWidth - container.clientWidth);
      if (nextHeight > 0) {
        setViewportHeight((prev) => (Math.abs(prev - nextHeight) > 1 ? nextHeight : prev));
      }
      setScrollbarWidth((prev) => (prev !== nextScrollbarWidth ? nextScrollbarWidth : prev));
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
    if (prevResetKeyRef.current !== resetScrollKey) {
      prevResetKeyRef.current = resetScrollKey;
      const container = containerRef.current;
      if (container) {
        container.scrollTop = 0;
      }
      setScrollTop(0);
    }
  }, [resetScrollKey]);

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
      setScrollTop((prev) => (prev !== nextScrollTop ? nextScrollTop : prev));
    });
  }, []);

  const count = items.length;
  const { offsets, totalHeight } = useMemo(() => {
    const nextOffsets = new Float64Array(count + 1);
    for (let i = 0; i < count; i += 1) {
      const item = items[i];
      const expanded = isItemExpanded ? isItemExpanded(item) : false;
      const measureKey = `${getKey(item)}:${expanded ? 1 : 0}`;
      const measured = measuredHeights.get(measureKey);
      const fallback = expanded ? defaultExpandedHeight : defaultCollapsedHeight;
      nextOffsets[i + 1] = nextOffsets[i] + (measured ?? fallback);
    }
    return { offsets: nextOffsets, totalHeight: nextOffsets[count] };
  }, [count, defaultCollapsedHeight, defaultExpandedHeight, getKey, isItemExpanded, items, measuredHeights]);

  const maxScrollTop = Math.max(0, totalHeight - viewportHeight);
  const effectiveScrollTop = Math.min(scrollTop, maxScrollTop);
  const minTop = Math.max(0, effectiveScrollTop - OVERSCAN_PX);
  const maxBottom = effectiveScrollTop + viewportHeight + OVERSCAN_PX;

  const startIndex = count > 0 ? findStartIndex(offsets, count, minTop) : 0;
  const endIndex = count > 0 ? findEndIndex(offsets, count, startIndex, maxBottom) : 0;

  const topSpacerHeight = offsets[startIndex];
  const bottomSpacerHeight = Math.max(0, totalHeight - offsets[endIndex]);

  const isScrolledTop = effectiveScrollTop > 1;
  const isScrolledBottom = maxScrollTop > 1 && effectiveScrollTop < maxScrollTop - 1;
  const cornerMaskClass =
    isScrolledTop && isScrolledBottom
      ? 'scroll-window-corners-both'
      : isScrolledTop
        ? 'scroll-window-corners-top'
        : isScrolledBottom
          ? 'scroll-window-corners-bottom'
          : '';

  const renderedRows: ReactNode[] = [];
  for (let idx = startIndex; idx < endIndex; idx += 1) {
    const item = items[idx];
    const key = getKey(item);
    const expanded = isItemExpanded ? isItemExpanded(item) : false;
    const measureKey = `${key}:${expanded ? 1 : 0}`;
    const isLast = idx === count - 1;
    renderedRows.push(
      <div
        key={key}
        ref={registerRowNode}
        data-measure-key={measureKey}
        className={!isLast ? 'pb-2.5' : undefined}
      >
        {renderItem(item, idx, isLast)}
      </div>,
    );
  }

  return (
    <div
      style={{ '--history-scrollbar-w': `${scrollbarWidth}px` } as CSSProperties}
      className={`relative flex min-h-0 flex-1 flex-col ${className}`.trim()}
    >
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className={`history-list min-h-0 flex-1 overflow-y-scroll ${
          isStaleFilter ? 'history-list-stale' : ''
        }`.trim()}
      >
        {count === 0 ? (
          emptyState
        ) : (
          <div ref={listRef} className={listClassName}>
            {topSpacerHeight > 0 && <div style={{ height: topSpacerHeight }} aria-hidden="true" />}
            {renderedRows}
            {bottomSpacerHeight > 0 && (
              <div style={{ height: bottomSpacerHeight }} aria-hidden="true" />
            )}
          </div>
        )}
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
}
