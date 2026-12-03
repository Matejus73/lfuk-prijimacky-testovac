import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

interface TestSideScrollListProps {
  children: ReactNode;
  className?: string;
}

export function TestSideScrollList({ children, className = '' }: TestSideScrollListProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const scrollRafRef = useRef<number | null>(null);
  const measureRafRef = useRef<number | null>(null);
  const [scrollMetrics, setScrollMetrics] = useState({
    top: false,
    bottom: false,
    scrollbarWidth: 0,
  });

  const updateFullMetrics = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
    const nextTop = el.scrollTop > 1;
    const nextBottom = maxScrollTop > 1 && el.scrollTop < maxScrollTop - 1;
    const nextScrollbarWidth = Math.max(0, el.offsetWidth - el.clientWidth);

    setScrollMetrics((prev) =>
      prev.top === nextTop &&
      prev.bottom === nextBottom &&
      prev.scrollbarWidth === nextScrollbarWidth
        ? prev
        : { top: nextTop, bottom: nextBottom, scrollbarWidth: nextScrollbarWidth },
    );
  }, []);

  const scheduleFullMetrics = useCallback(() => {
    if (measureRafRef.current !== null) return;
    measureRafRef.current = window.requestAnimationFrame(() => {
      measureRafRef.current = null;
      updateFullMetrics();
    });
  }, [updateFullMetrics]);

  const handleScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const el = containerRef.current;
      if (!el) return;
      const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
      const nextTop = el.scrollTop > 1;
      const nextBottom = maxScrollTop > 1 && el.scrollTop < maxScrollTop - 1;

      setScrollMetrics((prev) =>
        prev.top === nextTop && prev.bottom === nextBottom
          ? prev
          : { ...prev, top: nextTop, bottom: nextBottom },
      );
    });
  }, []);

  useLayoutEffect(() => {
    updateFullMetrics();
    const el = containerRef.current;
    const contentEl = contentRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(scheduleFullMetrics);
    observer.observe(el);
    if (contentEl) {
      observer.observe(contentEl);
    }

    return () => {
      observer.disconnect();
    };
  }, [scheduleFullMetrics, updateFullMetrics]);

  useEffect(
    () => () => {
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
      if (measureRafRef.current !== null) {
        window.cancelAnimationFrame(measureRafRef.current);
      }
    },
    [],
  );

  const cornerMaskClass =
    scrollMetrics.top && scrollMetrics.bottom
      ? 'scroll-window-corners-both'
      : scrollMetrics.top
        ? 'scroll-window-corners-top'
        : scrollMetrics.bottom
          ? 'scroll-window-corners-bottom'
          : '';

  return (
    <div
      style={{ '--history-scrollbar-w': `${scrollMetrics.scrollbarWidth}px` } as CSSProperties}
      className={`relative flex min-h-0 flex-1 flex-col ${className}`.trim()}
    >
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="history-list min-h-0 flex-1 overflow-y-scroll"
      >
        <div ref={contentRef}>{children}</div>
      </div>

      <div
        className={`history-scroll-shades ${
          scrollMetrics.top ? 'history-scroll-shades-top' : ''
        } ${scrollMetrics.bottom ? 'history-scroll-shades-bottom' : ''}`}
        aria-hidden="true"
      />

      <div
        className={`scroll-window-corners scroll-window-corners-history ${cornerMaskClass}`.trim()}
        aria-hidden="true"
      />
    </div>
  );
}
