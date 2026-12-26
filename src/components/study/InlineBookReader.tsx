import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { StudyCropBox, StudyMaterial } from '../../types.ts';
import { findSectionForPdfPage } from '../../utils/studyAskUtils.ts';
import { getDriveStudyUrl } from '../../utils/studyMaterialsUtils.ts';
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  CollapseIcon,
  ExpandIcon,
  LearnIcon,
  MinusIcon,
  PlusIcon,
} from '../common/Icons.tsx';
import { BookSpreadView } from './BookSpreadView.tsx';
import { ChapterScrollbarRail } from './ChapterScrollbarRail.tsx';
import { loadPdfDocument, renderPdfRegionToCanvas } from './pdfjsRuntime.ts';
import {
  ZOOM_MAX,
  ZOOM_MIN,
  ZOOM_STEP,
  clampZoom,
  serializeHighlightKey,
  useCtrlWheelZoom,
  type ChapterSegment,
} from './readerUtils.ts';

interface InlineBookReaderProps {
  material: StudyMaterial;
  initialPage: number;
  initialSpreadSide?: 'left' | 'right' | 'both';
  passageOutlineBox?: StudyCropBox;
  highlightBoxes?: StudyCropBox[];
  isLocalAvailable: boolean;
  onBack: () => void;
  backLabel?: string;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onExpand: () => void;
  onPageChange?: (page: number, spreadSide: 'left' | 'right' | 'both') => void;
}

const buildChapterSegments = (material: StudyMaterial, totalPages: number): ChapterSegment[] => {
  const toc = material.toc;
  if (!toc || toc.length === 0) return [];

  const isTopLevel = (sec?: string) => /^\d+\.?$/u.test((sec ?? '').trim());
  const isSecondLevel = (sec?: string) => /^\d+\.\d+\.?$/u.test((sec ?? '').trim());

  let chosen = toc.filter((entry) => isTopLevel(entry.section));
  if (chosen.length < 3) {
    const deeper = toc.filter((entry) => isTopLevel(entry.section) || isSecondLevel(entry.section));
    if (deeper.length > chosen.length) {
      chosen = deeper;
    }
  }
  if (chosen.length === 0) {
    chosen = toc;
  }

  const sorted = [...chosen]
    .filter((e) => Number.isFinite(e.pdfPageStart) && e.pdfPageStart >= 1 && e.pdfPageStart <= totalPages)
    .sort((a, b) => a.pdfPageStart - b.pdfPageStart);

  // Keep first entry per unique start page
  const deduped: typeof sorted = [];
  for (const entry of sorted) {
    const prev = deduped[deduped.length - 1];
    if (prev && prev.pdfPageStart === entry.pdfPageStart) continue;
    deduped.push(entry);
  }
  if (deduped.length === 0) return [];

  const segments: ChapterSegment[] = [];
  if (deduped[0].pdfPageStart > 1) {
    segments.push({
      id: 'intro',
      label: 'Cover & contents',
      shortLabel: 'Intro',
      startPage: 1,
      endPage: deduped[0].pdfPageStart - 1,
      isIntro: true,
    });
  }

  for (let i = 0; i < deduped.length; i += 1) {
    const entry = deduped[i];
    const nextStart = deduped[i + 1]?.pdfPageStart ?? totalPages + 1;
    const endPage = Math.max(entry.pdfPageStart, Math.min(totalPages, nextStart - 1));
    const sec = (entry.section ?? '').trim();
    segments.push({
      id: `${sec}-${entry.pdfPageStart}-${i}`,
      label: sec ? `${sec} ${entry.title}` : entry.title,
      shortLabel: sec || String(i + 1),
      startPage: entry.pdfPageStart,
      endPage,
      printedPageStart: entry.printedPageStart,
    });
  }

  return segments;
};

type SpreadSide = 'left' | 'right' | 'both';

interface InlineDisplaySlot {
  key: string;
  pdfPage: number;
  side: SpreadSide;
}

const makeSlotKey = (pdfPage: number, side: SpreadSide): string => `${pdfPage}:${side}`;

const parseSlotKey = (slotKey: string): { pdfPage: number; side: SpreadSide } | null => {
  const idx = slotKey.indexOf(':');
  if (idx <= 0) return null;
  const pdfPage = Number.parseInt(slotKey.slice(0, idx), 10);
  const rawSide = slotKey.slice(idx + 1);
  if (!Number.isFinite(pdfPage)) return null;
  if (rawSide === 'left' || rawSide === 'right' || rawSide === 'both') {
    return { pdfPage, side: rawSide };
  }
  return null;
};

const boxOverlapsSide = (box: StudyCropBox, side: SpreadSide): boolean => {
  if (side === 'left') return box.x < 0.505;
  if (side === 'right') return box.x + box.w > 0.495;
  return true;
};

interface InlinePdfPageProps {
  materialId: string;
  slotKey: string;
  pageNumber: number;
  isSpread: boolean;
  spreadView: SpreadSide;
  defaultAspectRatio: number;
  targetWidthPx: number;
  shouldRender: boolean;
  passageOutlineBox?: StudyCropBox;
  highlightBoxes?: StudyCropBox[];
  driveUrl: string;
  isExpanded: boolean;
  onRegisterEl: (slotKey: string, el: HTMLDivElement | null) => void;
  onOpenPage: (pageNumber: number, side: SpreadSide) => void;
}

const InlinePdfPage = memo(function InlinePdfPage({
  materialId,
  slotKey,
  pageNumber,
  isSpread,
  spreadView,
  defaultAspectRatio,
  targetWidthPx,
  shouldRender,
  passageOutlineBox,
  highlightBoxes,
  driveUrl,
  isExpanded,
  onRegisterEl,
  onOpenPage,
}: InlinePdfPageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [measuredRatio, setMeasuredRatio] = useState<number | null>(null);
  const safeTargetWidth = Math.min(1800, Math.max(120, targetWidthPx));
  const highlightKey = serializeHighlightKey(passageOutlineBox, highlightBoxes);
  const renderKey = `${materialId}:${slotKey}:${safeTargetWidth}:${highlightKey}`;
  const [renderState, setRenderState] = useState<{
    key: string;
    status: 'ready' | 'error';
  } | null>(null);

  const isCurrentReady =
    shouldRender && renderState?.key === renderKey && renderState.status === 'ready';
  const isCurrentError =
    shouldRender && renderState?.key === renderKey && renderState.status === 'error';

  const setRef = useCallback(
    (node: HTMLDivElement | null) => {
      onRegisterEl(slotKey, node);
    },
    [onRegisterEl, slotKey],
  );

  useEffect(() => {
    if (!shouldRender || safeTargetWidth < 120) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const controller = new AbortController();
    const cropBox =
      isSpread && spreadView === 'left'
        ? { x: 0, y: 0, w: 0.505, h: 1 }
        : isSpread && spreadView === 'right'
          ? { x: 0.495, y: 0, w: 0.505, h: 1 }
          : undefined;

    void renderPdfRegionToCanvas({
      materialId,
      pageNumber,
      canvas,
      cropBox,
      passageOutlineBox,
      highlightBoxes,
      targetWidthPx: safeTargetWidth,
      maxScale: 3.25,
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        if (res && res.width > 0 && res.height > 0) {
          setMeasuredRatio(res.width / res.height);
          setRenderState({ key: renderKey, status: 'ready' });
        } else {
          setRenderState({ key: renderKey, status: 'error' });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRenderState({ key: renderKey, status: 'error' });
        }
      });

    return () => {
      controller.abort();
    };
  }, [
    highlightBoxes,
    isSpread,
    materialId,
    pageNumber,
    passageOutlineBox,
    renderKey,
    safeTargetWidth,
    shouldRender,
    spreadView,
  ]);

  const aspectRatio = measuredRatio ?? defaultAspectRatio;
  const sideLabel = isSpread && spreadView !== 'both' ? spreadView : null;
  const placeholderLabel = sideLabel
    ? `${pageNumber}${sideLabel === 'left' ? 'L' : 'R'}`
    : String(pageNumber);

  return (
    <div
      ref={setRef}
      data-slot-key={slotKey}
      data-pdf-page={pageNumber}
      role={isExpanded ? undefined : 'button'}
      tabIndex={isExpanded ? undefined : 0}
      aria-label={
        isExpanded
          ? sideLabel
            ? `Page ${pageNumber} (${sideLabel})`
            : `Page ${pageNumber}`
          : sideLabel
            ? `Expand page ${pageNumber} (${sideLabel}) to full view`
            : `Expand page ${pageNumber} to full view`
      }
      onClick={isExpanded ? undefined : () => onOpenPage(pageNumber, spreadView)}
      onKeyDown={
        isExpanded
          ? undefined
          : (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onOpenPage(pageNumber, spreadView);
              }
            }
      }
      className={`books-reader-page-slot ${isCurrentReady ? 'books-reader-page-slot-ready' : ''}`.trim()}
      style={{ aspectRatio: String(aspectRatio) }}
    >
      {shouldRender && (
        <canvas
          ref={canvasRef}
          className={`books-reader-canvas ${
            isCurrentReady ? 'books-reader-canvas-ready' : ''
          }`.trim()}
        />
      )}

      {!isCurrentReady && !isCurrentError && (
        <div className="books-reader-page-placeholder" aria-hidden="true">
          <span className="books-reader-page-placeholder-num">{placeholderLabel}</span>
        </div>
      )}

      {isCurrentError && (
        <div
          className="books-reader-page-error"
          onClick={(event) => event.stopPropagation()}
        >
          <p>Could not render page {pageNumber}.</p>
          <a
            href={driveUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="books-drive-pill"
          >
            <span>Open in Google Drive</span>
            <ArrowUpRightIcon className="h-3.5 w-3.5" />
          </a>
        </div>
      )}
    </div>
  );
});

export const InlineBookReader = memo(function InlineBookReader({
  material,
  initialPage,
  initialSpreadSide,
  passageOutlineBox,
  highlightBoxes,
  isLocalAvailable,
  onBack,
  backLabel = 'Back',
  isExpanded,
  onToggleExpand,
  onExpand,
  onPageChange,
}: InlineBookReaderProps) {
  const totalPages = Math.max(1, material.pages);
  const clampPage = (p: number) => Math.min(Math.max(1, p), totalPages);
  const initialPageClamped = clampPage(initialPage);
  const initialSide: SpreadSide = (() => {
    if (!material.isSpread) return 'both';
    if (initialSpreadSide === 'left' || initialSpreadSide === 'right') {
      return initialSpreadSide;
    }
    if (passageOutlineBox && passageOutlineBox.page === initialPageClamped) {
      return passageOutlineBox.x + passageOutlineBox.w / 2 >= 0.5 ? 'right' : 'left';
    }
    const firstHighlight = highlightBoxes?.find((hb) => hb.page === initialPageClamped);
    if (firstHighlight) {
      return firstHighlight.x + firstHighlight.w / 2 >= 0.5 ? 'right' : 'left';
    }
    return 'left';
  })();

  const displaySlots = useMemo<InlineDisplaySlot[]>(() => {
    const slots: InlineDisplaySlot[] = [];
    for (let pg = 1; pg <= totalPages; pg += 1) {
      if (material.isSpread) {
        slots.push(
          { key: makeSlotKey(pg, 'left'), pdfPage: pg, side: 'left' },
          { key: makeSlotKey(pg, 'right'), pdfPage: pg, side: 'right' },
        );
      } else {
        slots.push({ key: makeSlotKey(pg, 'both'), pdfPage: pg, side: 'both' });
      }
    }
    return slots;
  }, [material.isSpread, totalPages]);

  const [page, setPage] = useState(() => initialPageClamped);
  const [pageInput, setPageInput] = useState(() => String(initialPageClamped));
  const [zoom, setZoom] = useState(1);
  const [renderZoom, setRenderZoom] = useState(1);
  const [viewportWidth, setViewportWidth] = useState(360);
  const [ratioState, setRatioState] = useState<{ materialId: string; ratio: number } | null>(null);
  const [scrollMetrics, setScrollMetrics] = useState<{
    topPct: number;
    heightPct: number;
    isScrolledTop: boolean;
    isScrolledBottom: boolean;
  }>({
    topPct: 0,
    heightPct: Math.min(100, Math.max(6, (1 / Math.max(1, displaySlots.length)) * 100)),
    isScrolledTop: false,
    isScrolledBottom: displaySlots.length > 1,
  });
  const [isPanning, setIsPanning] = useState(false);
  const [visibleSlots, setVisibleSlots] = useState<Set<string>>(() => {
    const seed = new Set<string>();
    const initialKey = makeSlotKey(initialPageClamped, initialSide);
    const initialIdx = displaySlots.findIndex((s) => s.key === initialKey);
    const startIdx = initialIdx >= 0 ? initialIdx : 0;
    for (let i = startIdx - 1; i <= startIdx + 2; i += 1) {
      const slot = displaySlots[i];
      if (slot) seed.add(slot.key);
    }
    return seed;
  });

  const fullDefaultAspectRatio =
    ratioState?.materialId === material.id ? ratioState.ratio : material.isSpread ? 1.41 : 0.71;
  const inlineDefaultAspectRatio = material.isSpread
    ? fullDefaultAspectRatio * 0.505
    : fullDefaultAspectRatio;

  const viewportRef = useRef<HTMLDivElement>(null);
  const pageInputFocusedRef = useRef(false);
  const slotElementsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const currentPageRef = useRef(initialPageClamped);
  const currentSideRef = useRef<SpreadSide>(initialSide);
  const userScrolledRef = useRef(false);
  const initialScrolledRef = useRef(false);
  const ratioRefinedScrollRef = useRef(false);
  const rafScrollRef = useRef<number | null>(null);
  const pendingJumpRef = useRef<{
    slotKey: string;
    page: number;
    side: SpreadSide;
    normalizedOffsetY: number;
    timer: number | null;
  } | null>(null);
  const panStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startScrollLeft: number;
    startScrollTop: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const zoomRef = useRef(1);
  const prevExpandedRef = useRef(isExpanded);
  const pendingExpandAnchorRef = useRef<{
    page: number;
    side: SpreadSide;
    offsetRatio: number;
  } | null>(null);

  const isWideSpread = isExpanded && material.isSpread;
  const maxPageWidth = isExpanded ? (isWideSpread ? 1152 : 768) : Number.POSITIVE_INFINITY;

  const chapters = useMemo(
    () => buildChapterSegments(material, totalPages),
    [material, totalPages],
  );
  const hasChapterTrack = isLocalAvailable && chapters.length > 0;

  // Debounce canvas re-rasterization while zoom changes rapidly (wheel/pinch)
  useEffect(() => {
    zoomRef.current = zoom;
    const timer = window.setTimeout(() => {
      setRenderZoom(zoom);
    }, 160);
    return () => window.clearTimeout(timer);
  }, [zoom]);

  const highlightsByPage = useMemo(() => {
    if (!highlightBoxes || highlightBoxes.length === 0) return null;
    const map = new Map<number, StudyCropBox[]>();
    for (const hb of highlightBoxes) {
      const list = map.get(hb.page);
      if (list) list.push(hb);
      else map.set(hb.page, [hb]);
    }
    return map;
  }, [highlightBoxes]);

  const highlightsBySlot = useMemo(() => {
    if (!highlightsByPage) return null;
    const map = new Map<string, StudyCropBox[]>();
    for (const [pg, boxes] of highlightsByPage.entries()) {
      if (material.isSpread) {
        const leftBoxes = boxes.filter((hb) => boxOverlapsSide(hb, 'left'));
        const rightBoxes = boxes.filter((hb) => boxOverlapsSide(hb, 'right'));
        if (leftBoxes.length > 0) map.set(makeSlotKey(pg, 'left'), leftBoxes);
        if (rightBoxes.length > 0) map.set(makeSlotKey(pg, 'right'), rightBoxes);
      } else {
        map.set(makeSlotKey(pg, 'both'), boxes);
      }
    }
    return map;
  }, [highlightsByPage, material.isSpread]);

  const registerSlotEl = useCallback((slotKey: string, el: HTMLDivElement | null) => {
    if (el) {
      slotElementsRef.current.set(slotKey, el);
    } else {
      slotElementsRef.current.delete(slotKey);
    }
  }, []);

  const updateScrollMetrics = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const { scrollTop, scrollHeight, clientHeight } = viewport;
    if (scrollHeight <= 0 || clientHeight <= 0) return;
    const heightPct = Math.min(100, Math.max(4, (clientHeight / scrollHeight) * 100));
    const maxScroll = Math.max(0, scrollHeight - clientHeight);
    const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, scrollTop / maxScroll)) : 0;
    const topPct = ratio * (100 - heightPct);
    const isScrolledTop = scrollTop > 1;
    const isScrolledBottom = maxScroll > 1 && scrollTop < maxScroll - 1;
    setScrollMetrics((prev) =>
      prev.topPct === topPct &&
      prev.heightPct === heightPct &&
      prev.isScrolledTop === isScrolledTop &&
      prev.isScrolledBottom === isScrolledBottom
        ? prev
        : { topPct, heightPct, isScrolledTop, isScrolledBottom },
    );
  }, []);

  const scrollToPage = useCallback(
    (
      targetRaw: number,
      behavior: ScrollBehavior = 'smooth',
      normalizedOffsetY = 0,
      lockExactLanding = false,
      targetSideRaw?: SpreadSide,
    ) => {
      const targetPage = Math.min(Math.max(1, targetRaw), totalPages);
      const targetSide: SpreadSide = material.isSpread
        ? targetSideRaw === 'right'
          ? 'right'
          : 'left'
        : 'both';
      const targetSlotKey = makeSlotKey(targetPage, targetSide);
      const distance = Math.abs(targetPage - currentPageRef.current);
      const effectiveBehavior: ScrollBehavior =
        behavior === 'smooth' && distance > 10 ? 'instant' : behavior;

      currentPageRef.current = targetPage;
      currentSideRef.current = targetSide;
      setPage(targetPage);
      if (!pageInputFocusedRef.current) {
        setPageInput(String(targetPage));
      }

      const targetIdx = displaySlots.findIndex((s) => s.key === targetSlotKey);
      if (targetIdx >= 0) {
        setVisibleSlots((prev) => {
          let next: Set<string> | null = null;
          for (let i = targetIdx - 1; i <= targetIdx + 2; i += 1) {
            const slot = displaySlots[i];
            if (slot && !prev.has(slot.key)) {
              next ??= new Set(prev);
              next.add(slot.key);
            }
          }
          return next ?? prev;
        });
      }

      const alignNow = (scrollBehavior: ScrollBehavior) => {
        const viewport = viewportRef.current;
        const slot = slotElementsRef.current.get(targetSlotKey);
        if (!viewport || !slot) return;
        const vpRect = viewport.getBoundingClientRect();
        const slotRect = slot.getBoundingClientRect();
        const extraY =
          normalizedOffsetY > 0 ? Math.max(0, normalizedOffsetY - 0.1) * slotRect.height : 0;
        const targetTop = viewport.scrollTop + (slotRect.top - vpRect.top) + extraY - 3;
        viewport.scrollTo({ top: Math.max(0, targetTop), behavior: scrollBehavior });
      };

      alignNow(effectiveBehavior);

      if (pendingJumpRef.current?.timer) {
        window.clearTimeout(pendingJumpRef.current.timer);
      }

      if (lockExactLanding) {
        // Re-align after nearby page heights/ratios settle so we always land at the exact target page
        const timer = window.setTimeout(() => {
          const pending = pendingJumpRef.current;
          if (!pending || pending.slotKey !== targetSlotKey) return;
          pendingJumpRef.current = null;
          const viewport = viewportRef.current;
          const slot = slotElementsRef.current.get(targetSlotKey);
          if (!viewport || !slot) return;
          const vpRect = viewport.getBoundingClientRect();
          const slotRect = slot.getBoundingClientRect();
          const delta = slotRect.top - vpRect.top - 3;
          const maxScroll = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
          if (Math.abs(delta) > 4 && viewport.scrollTop < maxScroll - 2) {
            alignNow('instant');
          }
          currentPageRef.current = targetPage;
          currentSideRef.current = targetSide;
          setPage(targetPage);
          if (!pageInputFocusedRef.current) {
            setPageInput(String(targetPage));
          }
          updateScrollMetrics();
        }, effectiveBehavior === 'instant' ? 180 : 480);

        pendingJumpRef.current = {
          slotKey: targetSlotKey,
          page: targetPage,
          side: targetSide,
          normalizedOffsetY,
          timer,
        };
      } else {
        pendingJumpRef.current = null;
      }
    },
    [displaySlots, material.isSpread, totalPages, updateScrollMetrics],
  );

  // Measure natural page aspect ratio from a representative interior page for stable scroll geometry
  useEffect(() => {
    if (!isLocalAvailable) return;
    let cancelled = false;
    void loadPdfDocument(material.id)
      .then((doc) => doc.getPage(Math.min(3, doc.numPages)))
      .then((pdfPage) => {
        if (cancelled) return;
        const vp = pdfPage.getViewport({ scale: 1 });
        if (vp.width > 0 && vp.height > 0) {
          setRatioState({
            materialId: material.id,
            ratio: vp.width / vp.height,
          });
        }
      })
      .catch(() => {
        // Keep fallback ratio
      });
    return () => {
      cancelled = true;
    };
  }, [isLocalAvailable, material.id]);

  // Measure viewport base width (at zoom=1) so zoomed canvases re-render crisply
  useEffect(() => {
    if (!isLocalAvailable || isExpanded) return;
    const viewport = viewportRef.current;
    if (!viewport) return;

    const updateWidth = () => {
      const raw = Math.max(200, Math.floor(viewport.clientWidth) - 8);
      const next = Math.min(raw, maxPageWidth);
      setViewportWidth((prev) => (Math.abs(prev - next) >= 10 ? next : prev));
      updateScrollMetrics();
    };

    const observer = new ResizeObserver(updateWidth);
    observer.observe(viewport);
    updateWidth();
    return () => {
      observer.disconnect();
    };
  }, [isExpanded, isLocalAvailable, maxPageWidth, updateScrollMetrics]);

  // Capture current reading position right before expanded layout updates widths
  const captureReadingAnchor = useCallback(() => {
    const pg = currentPageRef.current;
    const side = currentSideRef.current;
    if (isExpanded) return { page: pg, side, offsetRatio: 0 };
    const viewport = viewportRef.current;
    const slot = slotElementsRef.current.get(makeSlotKey(pg, side));
    if (!viewport || !slot) return { page: pg, side, offsetRatio: 0 };
    const vpRect = viewport.getBoundingClientRect();
    const slotRect = slot.getBoundingClientRect();
    const offsetPx = vpRect.top - slotRect.top;
    const offsetRatio =
      slotRect.height > 0 ? Math.min(0.95, Math.max(0, offsetPx / slotRect.height)) : 0;
    return { page: pg, side, offsetRatio };
  }, [isExpanded]);

  // Re-anchor scroll position to the same page/offset when collapsing back to split view
  useEffect(() => {
    if (prevExpandedRef.current === isExpanded) return;
    prevExpandedRef.current = isExpanded;
    const anchor = pendingExpandAnchorRef.current ?? {
      page: currentPageRef.current,
      side: currentSideRef.current,
      offsetRatio: 0,
    };
    pendingExpandAnchorRef.current = null;
    setZoom(1);

    if (isExpanded || !isLocalAvailable) return;
    let innerFrame = 0;
    const outerFrame = requestAnimationFrame(() => {
      innerFrame = requestAnimationFrame(() => {
        const viewport = viewportRef.current;
        const slot = slotElementsRef.current.get(makeSlotKey(anchor.page, anchor.side));
        if (!viewport || !slot) return;
        const vpRect = viewport.getBoundingClientRect();
        const slotRect = slot.getBoundingClientRect();
        const targetTop =
          viewport.scrollTop + (slotRect.top - vpRect.top) + anchor.offsetRatio * slotRect.height;
        viewport.scrollTo({ top: Math.max(0, targetTop), behavior: 'instant' });
        currentPageRef.current = anchor.page;
        currentSideRef.current = anchor.side;
        setPage(anchor.page);
        if (!pageInputFocusedRef.current) {
          setPageInput(String(anchor.page));
        }
        updateScrollMetrics();
      });
    });
    return () => {
      cancelAnimationFrame(outerFrame);
      if (innerFrame) cancelAnimationFrame(innerFrame);
    };
  }, [isExpanded, isLocalAvailable, updateScrollMetrics]);

  // Observe visible & nearby pages for lazy canvas rendering
  useEffect(() => {
    if (!isLocalAvailable || isExpanded) return;
    const viewport = viewportRef.current;
    if (!viewport) return;

    const observer = new IntersectionObserver(
      (entries) => {
        setVisibleSlots((prev) => {
          let next: Set<string> | null = null;
          for (const entry of entries) {
            const slotKey = (entry.target as HTMLElement).dataset.slotKey;
            if (!slotKey) continue;
            if (entry.isIntersecting) {
              if (!prev.has(slotKey)) {
                next ??= new Set(prev);
                next.add(slotKey);
              }
            } else if (prev.has(slotKey)) {
              next ??= new Set(prev);
              next.delete(slotKey);
            }
          }
          return next ?? prev;
        });
      },
      {
        root: viewport,
        rootMargin: '700px 0px',
        threshold: 0,
      },
    );

    for (const el of slotElementsRef.current.values()) {
      observer.observe(el);
    }

    return () => {
      observer.disconnect();
    };
  }, [isExpanded, isLocalAvailable, displaySlots.length]);

  // Jump to initialPage (and cutout/highlight offset) on mount and refine once ratio loads
  useEffect(() => {
    if (!isLocalAvailable) return;
    const highlightForInitial =
      passageOutlineBox && passageOutlineBox.page === initialPageClamped
        ? passageOutlineBox.y
        : highlightsByPage?.get(initialPageClamped)?.[0]?.y ?? 0;

    if (!initialScrolledRef.current) {
      initialScrolledRef.current = true;
      const frame = requestAnimationFrame(() => {
        if (initialPageClamped > 1 || initialSide === 'right' || highlightForInitial > 0) {
          scrollToPage(initialPageClamped, 'instant', highlightForInitial, false, initialSide);
        }
        updateScrollMetrics();
      });
      return () => cancelAnimationFrame(frame);
    }

    if (
      ratioState?.materialId === material.id &&
      !ratioRefinedScrollRef.current &&
      !userScrolledRef.current &&
      (initialPageClamped > 1 || initialSide === 'right' || highlightForInitial > 0)
    ) {
      ratioRefinedScrollRef.current = true;
      const frame = requestAnimationFrame(() => {
        scrollToPage(initialPageClamped, 'instant', highlightForInitial, false, initialSide);
        updateScrollMetrics();
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [
    highlightsByPage,
    initialPageClamped,
    initialSide,
    isLocalAvailable,
    material.id,
    passageOutlineBox,
    ratioState?.materialId,
    scrollToPage,
    updateScrollMetrics,
  ]);

  // Refresh scroll thumb metrics when zoom or aspect ratio changes
  useEffect(() => {
    const frame = requestAnimationFrame(updateScrollMetrics);
    return () => cancelAnimationFrame(frame);
  }, [zoom, inlineDefaultAspectRatio, updateScrollMetrics]);

  // Ctrl/Cmd + Wheel zoom anchored on the viewport (continuous split view only)
  const markUserScrolled = useCallback(() => {
    userScrolledRef.current = true;
  }, []);
  const wheelZoomOptions = useMemo(
    () => ({ onZoomStart: markUserScrolled, onAfterZoom: updateScrollMetrics }),
    [markUserScrolled, updateScrollMetrics],
  );
  useCtrlWheelZoom(viewportRef, zoomRef, isLocalAvailable && !isExpanded, setZoom, wheelZoomOptions);

  // Sync active page indicator & chapter scrollbar thumb as the user scrolls
  const handleScroll = useCallback(() => {
    if (rafScrollRef.current !== null) return;
    rafScrollRef.current = requestAnimationFrame(() => {
      rafScrollRef.current = null;
      const viewport = viewportRef.current;
      if (!viewport) return;

      updateScrollMetrics();

      const vpRect = viewport.getBoundingClientRect();
      const markerY = vpRect.top + Math.min(140, vpRect.height * 0.28);

      let activePage = currentPageRef.current;
      let activeSide = currentSideRef.current;
      let closestDist = Number.POSITIVE_INFINITY;

      for (const [slotKey, el] of slotElementsRef.current.entries()) {
        const rect = el.getBoundingClientRect();
        if (rect.bottom < vpRect.top - 80 || rect.top > vpRect.bottom + 80) {
          continue;
        }
        const parsed = parseSlotKey(slotKey);
        if (!parsed) continue;
        if (rect.top <= markerY && rect.bottom >= markerY) {
          activePage = parsed.pdfPage;
          activeSide = parsed.side;
          closestDist = 0;
          break;
        }
        const dist = Math.min(Math.abs(rect.top - markerY), Math.abs(rect.bottom - markerY));
        if (dist < closestDist) {
          closestDist = dist;
          activePage = parsed.pdfPage;
          activeSide = parsed.side;
        }
      }

      currentSideRef.current = activeSide;
      if (activePage !== currentPageRef.current) {
        currentPageRef.current = activePage;
        setPage(activePage);
        if (!pageInputFocusedRef.current) {
          setPageInput(String(activePage));
        }
      }
    });
  }, [updateScrollMetrics]);

  useEffect(() => {
    return () => {
      if (rafScrollRef.current !== null) {
        cancelAnimationFrame(rafScrollRef.current);
      }
      if (pendingJumpRef.current?.timer) {
        window.clearTimeout(pendingJumpRef.current.timer);
      }
    };
  }, []);

  const handleUserScrollIntent = useCallback(() => {
    userScrolledRef.current = true;
    if (pendingJumpRef.current?.timer) {
      window.clearTimeout(pendingJumpRef.current.timer);
    }
    pendingJumpRef.current = null;
  }, []);

  // Drag-to-pan when zoomed in (suppresses page click only if pointer actually dragged)
  const handleViewportPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      userScrolledRef.current = true;
      suppressClickRef.current = false;
      if (zoomRef.current <= 1 || event.button !== 0 || event.pointerType !== 'mouse') return;
      const viewport = viewportRef.current;
      if (!viewport) return;
      panStateRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startScrollLeft: viewport.scrollLeft,
        startScrollTop: viewport.scrollTop,
        moved: false,
      };
    },
    [],
  );

  const handleViewportPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    const viewport = viewportRef.current;
    if (!pan || !viewport || event.pointerId !== pan.pointerId) return;
    const dx = event.clientX - pan.startX;
    const dy = event.clientY - pan.startY;
    if (!pan.moved && Math.hypot(dx, dy) > 5) {
      pan.moved = true;
      suppressClickRef.current = true;
      setIsPanning(true);
      viewport.setPointerCapture(pan.pointerId);
    }
    if (pan.moved) {
      viewport.scrollLeft = pan.startScrollLeft - dx;
      viewport.scrollTop = pan.startScrollTop - dy;
    }
  }, []);

  const handleViewportPointerUp = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    const viewport = viewportRef.current;
    if (!pan || event.pointerId !== pan.pointerId) return;
    if (pan.moved && viewport?.hasPointerCapture(pan.pointerId)) {
      viewport.releasePointerCapture(pan.pointerId);
    }
    panStateRef.current = null;
    setIsPanning(false);
    if (suppressClickRef.current) {
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    }
  }, []);

  const handleOpenPage = useCallback(
    (pageNumber: number, side: SpreadSide) => {
      if (suppressClickRef.current || isExpanded) return;
      pendingExpandAnchorRef.current = { page: pageNumber, side, offsetRatio: 0 };
      onExpand();
    },
    [isExpanded, onExpand],
  );

  const handleToggleExpandClick = useCallback(() => {
    pendingExpandAnchorRef.current = captureReadingAnchor();
    onToggleExpand();
  }, [captureReadingAnchor, onToggleExpand]);

  // Chapter scrollbar scrub/drag
  const handleScrubRatio = useCallback((ratio: number) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const maxScroll = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
    viewport.scrollTop = ratio * maxScroll;
  }, []);

  const handleSelectChapterSegment = useCallback(
    (segment: ChapterSegment) => {
      scrollToPage(segment.startPage, 'smooth', 0, true);
    },
    [scrollToPage],
  );

  const isChapterSegmentActive = useCallback(
    (segment: ChapterSegment) => page >= segment.startPage && page <= segment.endPage,
    [page],
  );

  const handleGoToPage = useCallback(
    (targetRaw: number) => {
      const clamped = Math.min(Math.max(1, targetRaw), totalPages);
      const changedPage = clamped !== currentPageRef.current;
      currentPageRef.current = clamped;
      if (changedPage) {
        currentSideRef.current = material.isSpread ? 'left' : 'both';
      }
      setPage(clamped);
      if (!pageInputFocusedRef.current) {
        setPageInput(String(clamped));
      }
      if (!isExpanded) {
        scrollToPage(clamped, 'smooth', 0, true, material.isSpread ? 'left' : 'both');
      }
    },
    [isExpanded, material.isSpread, scrollToPage, totalPages],
  );

  const handleSubmitPage = (event: FormEvent) => {
    event.preventDefault();
    const parsed = Number.parseInt(pageInput, 10);
    if (Number.isFinite(parsed)) {
      userScrolledRef.current = true;
      handleGoToPage(parsed);
    } else {
      setPageInput(String(page));
    }
  };

  useEffect(() => {
    if (!onPageChange) return;
    onPageChange(page, currentSideRef.current);
  }, [onPageChange, page]);

  const currentSection = findSectionForPdfPage(material, page);
  const driveUrl = getDriveStudyUrl(material.driveId);
  const targetCanvasWidth = Math.round(viewportWidth * renderZoom);
  const spreadPairStart =
    !material.isSpread ? (page % 2 === 1 ? page : Math.max(1, page - 1)) : page;
  const spreadPairSuffix =
    isExpanded && !material.isSpread && spreadPairStart + 1 <= totalPages
      ? `–${spreadPairStart + 1}`
      : '';

  return (
    <div
      className={`books-reader ${isExpanded ? 'books-reader-expanded' : ''} ${
        isWideSpread ? 'books-reader-wide-spread' : ''
      } ${zoom > 1 ? 'books-reader-zoomed' : ''}`.trim()}
    >
      <div className="books-reader-topbar">
        <div className="books-reader-topbar-left">
          <button
            type="button"
            onClick={onBack}
            aria-label={`Back to ${backLabel}`}
            data-tooltip={backLabel}
            className="books-icon-action"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>

        <div className="books-reader-title-wrap">
          <div className="books-reader-title" lang="sk">
            {material.shortTitle}
          </div>
          {currentSection && (
            <div className="books-reader-section" lang="sk">
              {currentSection}
            </div>
          )}
        </div>

        <div className="books-reader-topbar-right">
          {isExpanded && isLocalAvailable && (
            <div className="books-zoom-controls" role="group" aria-label="Zoom controls">
              <button
                type="button"
                onClick={() => setZoom((z) => clampZoom(z - ZOOM_STEP))}
                disabled={zoom <= ZOOM_MIN}
                aria-label="Zoom out"
                data-tooltip="Zoom out"
                data-tooltip-placement="bottom"
                className="books-zoom-btn"
              >
                <MinusIcon className="h-3.5 w-3.5 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                disabled={zoom === 1}
                aria-label={zoom === 1 ? 'Zoom 100%' : `Reset zoom from ${Math.round(zoom * 100)}% to 100%`}
                data-tooltip={zoom === 1 ? undefined : 'Reset zoom'}
                data-tooltip-placement="bottom"
                className="books-zoom-readout"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => clampZoom(z + ZOOM_STEP))}
                disabled={zoom >= ZOOM_MAX}
                aria-label="Zoom in"
                data-tooltip="Zoom in"
                data-tooltip-placement="bottom"
                className="books-zoom-btn"
              >
                <PlusIcon className="h-3.5 w-3.5 shrink-0" />
              </button>
            </div>
          )}

          <form onSubmit={handleSubmitPage} className="books-page-form">
            <input
              type="number"
              min={1}
              max={totalPages}
              value={pageInput}
              onFocus={() => {
                pageInputFocusedRef.current = true;
              }}
              onChange={(event) => setPageInput(event.target.value)}
              onBlur={() => {
                pageInputFocusedRef.current = false;
                const parsed = Number.parseInt(pageInput, 10);
                if (Number.isFinite(parsed) && parsed !== page) {
                  userScrolledRef.current = true;
                  handleGoToPage(parsed);
                } else {
                  setPageInput(String(page));
                }
              }}
              aria-label="Page number"
              className="books-page-input"
            />
            {spreadPairSuffix && (
              <span className="books-page-total books-page-range-suffix">{spreadPairSuffix}</span>
            )}
            <span className="books-page-total">/ {totalPages}</span>
          </form>

          <button
            type="button"
            onClick={handleToggleExpandClick}
            aria-label={isExpanded ? 'Exit full view' : 'Expand to full view'}
            aria-pressed={isExpanded}
            data-tooltip={isExpanded ? 'Exit full view' : 'Full view'}
            data-tooltip-placement="bottom"
            className="books-icon-action"
          >
            {isExpanded ? (
              <CollapseIcon className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <ExpandIcon className="h-3.5 w-3.5 shrink-0" />
            )}
          </button>
        </div>
      </div>

      {isExpanded ? (
        <BookSpreadView
          material={material}
          currentPage={page}
          totalPages={totalPages}
          defaultAspectRatio={fullDefaultAspectRatio}
          zoom={zoom}
          renderZoom={renderZoom}
          onZoomChange={setZoom}
          onGoToPage={handleGoToPage}
          chapters={chapters}
          passageOutlineBox={passageOutlineBox}
          highlightsByPage={highlightsByPage}
          isLocalAvailable={isLocalAvailable}
          driveUrl={driveUrl}
        />
      ) : (
        <div className="books-reader-body">
        <div className="books-reader-viewport-wrap">
          <div
            ref={viewportRef}
            onScroll={isLocalAvailable ? handleScroll : undefined}
            onWheel={isLocalAvailable ? handleUserScrollIntent : undefined}
            onTouchMove={isLocalAvailable ? handleUserScrollIntent : undefined}
            onPointerDown={isLocalAvailable ? handleViewportPointerDown : undefined}
            onPointerMove={isLocalAvailable ? handleViewportPointerMove : undefined}
            onPointerUp={isLocalAvailable ? handleViewportPointerUp : undefined}
            onPointerCancel={isLocalAvailable ? handleViewportPointerUp : undefined}
            className={`books-reader-viewport ${
              hasChapterTrack ? 'books-reader-viewport-custom-scroll' : ''
            } ${zoom > 1 ? 'books-reader-viewport-zoomed' : ''} ${
              isPanning ? 'books-reader-viewport-panning' : ''
            }`.trim()}
          >
            {isLocalAvailable ? (
              <div
                className="books-reader-pages-stack"
                style={
                  zoom > 1
                    ? {
                        width: `${zoom * 100}%`,
                        maxWidth: 'none',
                      }
                    : undefined
                }
              >
                {displaySlots.map((slot) => {
                  const slotOutline =
                    passageOutlineBox &&
                    passageOutlineBox.page === slot.pdfPage &&
                    boxOverlapsSide(passageOutlineBox, slot.side)
                      ? passageOutlineBox
                      : undefined;
                  const slotHighlights = highlightsBySlot?.get(slot.key);
                  return (
                    <InlinePdfPage
                      key={slot.key}
                      materialId={material.id}
                      slotKey={slot.key}
                      pageNumber={slot.pdfPage}
                      isSpread={material.isSpread}
                      spreadView={slot.side}
                      defaultAspectRatio={inlineDefaultAspectRatio}
                      targetWidthPx={targetCanvasWidth}
                      shouldRender={visibleSlots.has(slot.key)}
                      passageOutlineBox={slotOutline}
                      highlightBoxes={slotHighlights}
                      driveUrl={driveUrl}
                      isExpanded={isExpanded}
                      onRegisterEl={registerSlotEl}
                      onOpenPage={handleOpenPage}
                    />
                  );
                })}
              </div>
            ) : (
              <div className="books-reader-empty">
                <LearnIcon className="h-6 w-6 opacity-70" />
                <p>
                  Local PDF files are stored outside git. Open <strong>{material.title}</strong> on
                  Google Drive to view page {page}.
                </p>
                <a
                  href={driveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="books-drive-pill"
                >
                  <span>Open in Google Drive</span>
                  <ArrowUpRightIcon className="h-3.5 w-3.5" />
                </a>
              </div>
            )}
          </div>

          {isLocalAvailable && (
            <div
              className={`history-scroll-shades books-reader-scroll-shades ${
                scrollMetrics.isScrolledTop ? 'history-scroll-shades-top' : ''
              } ${scrollMetrics.isScrolledBottom ? 'history-scroll-shades-bottom' : ''}`.trim()}
              aria-hidden="true"
            />
          )}

          {isLocalAvailable && zoom > 1 && (
            <button
              type="button"
              onClick={() => setZoom(1)}
              aria-label={`Reset zoom from ${Math.round(zoom * 100)}% to 100%`}
              className="books-zoom-pill"
            >
              <span>{Math.round(zoom * 100)}%</span>
              <span className="books-zoom-pill-reset">Reset</span>
            </button>
          )}
        </div>

        {hasChapterTrack && (
          <ChapterScrollbarRail
            chapters={chapters}
            totalPages={totalPages}
            thumbTopPct={scrollMetrics.topPct}
            thumbHeightPct={scrollMetrics.heightPct}
            isSegmentActive={isChapterSegmentActive}
            onScrubRatio={handleScrubRatio}
            onSelectSegment={handleSelectChapterSegment}
            onDragStart={markUserScrolled}
          />
        )}
      </div>
      )}
    </div>
  );
});
