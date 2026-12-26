import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { StudyCropBox, StudyMaterial } from '../../types.ts';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  LearnIcon,
} from '../common/Icons.tsx';
import { ChapterScrollbarRail } from './ChapterScrollbarRail.tsx';
import { renderPdfRegionToCanvas } from './pdfjsRuntime.ts';
import {
  ZOOM_STEP,
  clampZoom,
  serializeHighlightKey,
  useCtrlWheelZoom,
  type ChapterSegment,
} from './readerUtils.ts';

const DOUBLE_CLICK_ZOOM = 1.75;
const TWO_PAGE_MIN_WIDTH = 560;
const SPREAD_GAP_PX = 10;

interface SpreadPdfPageProps {
  materialId: string;
  pageNumber: number;
  widthPx: number;
  heightPx: number;
  renderWidthPx: number;
  passageOutlineBox?: StudyCropBox;
  highlightBoxes?: StudyCropBox[];
  driveUrl: string;
  sideClass: 'books-spread-page-left' | 'books-spread-page-right' | 'books-spread-page-full';
  onMeasuredRatio: (pageNumber: number, ratio: number) => void;
  onDoubleClickZoom: (clientX: number, clientY: number) => void;
}

const SpreadPdfPage = memo(function SpreadPdfPage({
  materialId,
  pageNumber,
  widthPx,
  heightPx,
  renderWidthPx,
  passageOutlineBox,
  highlightBoxes,
  driveUrl,
  sideClass,
  onMeasuredRatio,
  onDoubleClickZoom,
}: SpreadPdfPageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const safeTargetWidth = Math.min(1800, Math.max(120, renderWidthPx));
  const highlightKey = serializeHighlightKey(passageOutlineBox, highlightBoxes);
  const renderKey = `${materialId}:${pageNumber}:${safeTargetWidth}:${highlightKey}`;
  const [renderState, setRenderState] = useState<{
    key: string;
    status: 'ready' | 'error';
  } | null>(null);

  const isReady = renderState?.key === renderKey && renderState.status === 'ready';
  const isError = renderState?.key === renderKey && renderState.status === 'error';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const controller = new AbortController();

    void renderPdfRegionToCanvas({
      materialId,
      pageNumber,
      canvas,
      passageOutlineBox,
      highlightBoxes,
      targetWidthPx: safeTargetWidth,
      maxScale: 3.25,
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        if (res && res.width > 0 && res.height > 0) {
          onMeasuredRatio(pageNumber, res.width / res.height);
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
    materialId,
    onMeasuredRatio,
    pageNumber,
    passageOutlineBox,
    renderKey,
    safeTargetWidth,
  ]);

  return (
    <div
      className={`books-spread-page ${sideClass} ${isReady ? 'books-spread-page-ready' : ''}`.trim()}
      style={{ width: `${widthPx}px`, height: `${heightPx}px` }}
      onDoubleClick={(event) => onDoubleClickZoom(event.clientX, event.clientY)}
      aria-label={`Page ${pageNumber}`}
    >
      <canvas
        ref={canvasRef}
        className={`books-reader-canvas ${isReady ? 'books-reader-canvas-ready' : ''}`.trim()}
      />

      {!isReady && !isError && (
        <div className="books-reader-page-placeholder" aria-hidden="true">
          <span className="books-reader-page-placeholder-num">{pageNumber}</span>
        </div>
      )}

      {isError && (
        <div className="books-reader-page-error">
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

interface BookSpreadViewProps {
  material: StudyMaterial;
  currentPage: number;
  totalPages: number;
  defaultAspectRatio: number;
  zoom: number;
  renderZoom: number;
  onZoomChange: (nextZoom: number) => void;
  onGoToPage: (targetPage: number) => void;
  chapters: ChapterSegment[];
  passageOutlineBox?: StudyCropBox;
  highlightsByPage: Map<number, StudyCropBox[]> | null;
  isLocalAvailable: boolean;
  driveUrl: string;
}

export const BookSpreadView = memo(function BookSpreadView({
  material,
  currentPage,
  totalPages,
  defaultAspectRatio,
  zoom,
  renderZoom,
  onZoomChange,
  onGoToPage,
  chapters,
  passageOutlineBox,
  highlightsByPage,
  isLocalAvailable,
  driveUrl,
}: BookSpreadViewProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(zoom);
  const [viewportSize, setViewportSize] = useState({ width: 900, height: 640 });
  const [pageRatios, setPageRatios] = useState<Record<number, number>>({});
  const [isPanning, setIsPanning] = useState(false);
  const [turnMotion, setTurnMotion] = useState<{
    lastSpread: number;
    dir: 'next' | 'prev';
    tick: number;
  } | null>(null);

  const panStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startScrollLeft: number;
    startScrollTop: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  const canPairTwo = !material.isSpread && viewportSize.width >= TWO_PAGE_MIN_WIDTH;
  const spreadStart = useMemo(() => {
    const clamped = Math.min(Math.max(1, currentPage), totalPages);
    if (!canPairTwo) return clamped;
    return clamped % 2 === 1 ? clamped : Math.max(1, clamped - 1);
  }, [canPairTwo, currentPage, totalPages]);

  const visiblePages = useMemo(() => {
    if (!canPairTwo) return [spreadStart];
    return spreadStart + 1 <= totalPages ? [spreadStart, spreadStart + 1] : [spreadStart];
  }, [canPairTwo, spreadStart, totalPages]);

  const lastSpreadStart = canPairTwo
    ? totalPages % 2 === 1
      ? totalPages
      : Math.max(1, totalPages - 1)
    : totalPages;

  const canPrev = spreadStart > 1;
  const canNext = spreadStart < lastSpreadStart;
  const hasChapterTrack = isLocalAvailable && chapters.length > 0;

  // Measure viewport width & height so whole pages always fit cleanly at 100% zoom
  useEffect(() => {
    if (!isLocalAvailable) return;
    const viewport = viewportRef.current;
    if (!viewport) return;

    const updateSize = () => {
      const width = Math.max(160, Math.floor(viewport.clientWidth));
      const height = Math.max(160, Math.floor(viewport.clientHeight));
      setViewportSize((prev) =>
        Math.abs(prev.width - width) >= 2 || Math.abs(prev.height - height) >= 2
          ? { width, height }
          : prev,
      );
    };

    const observer = new ResizeObserver(updateSize);
    observer.observe(viewport);
    updateSize();
    return () => {
      observer.disconnect();
    };
  }, [isLocalAvailable]);

  const handleMeasuredRatio = useCallback((pageNumber: number, ratio: number) => {
    setPageRatios((prev) => {
      const existing = prev[pageNumber];
      if (existing !== undefined && Math.abs(existing - ratio) < 0.01) {
        return prev;
      }
      return { ...prev, [pageNumber]: ratio };
    });
  }, []);

  // Use measured ratio from visible pages (fallback to document interior ratio)
  const effectiveAspectRatio = useMemo(() => {
    const firstRatio = pageRatios[visiblePages[0]];
    if (firstRatio && Number.isFinite(firstRatio) && firstRatio > 0.2) {
      return firstRatio;
    }
    return defaultAspectRatio;
  }, [defaultAspectRatio, pageRatios, visiblePages]);

  const fitDimensions = useMemo(() => {
    const availW = Math.max(120, viewportSize.width - 16);
    const availH = Math.max(120, viewportSize.height - 16);
    const isTwoSlot = canPairTwo;
    const gap = isTwoSlot ? SPREAD_GAP_PX : 0;
    const maxPerPageW = isTwoSlot ? Math.max(60, (availW - gap) / 2) : availW;
    const pageH = Math.max(80, Math.min(availH, maxPerPageW / effectiveAspectRatio));
    const pageW = Math.max(60, Math.floor(pageH * effectiveAspectRatio));
    return {
      pageW,
      pageH: Math.floor(pageH),
      gap,
    };
  }, [canPairTwo, effectiveAspectRatio, viewportSize.height, viewportSize.width]);

  const scaledW = Math.round(fitDimensions.pageW * zoom);
  const scaledH = Math.round(fitDimensions.pageH * zoom);
  const renderTargetW = Math.min(1800, Math.max(120, Math.round(fitDimensions.pageW * renderZoom)));

  const turnToSpread = useCallback(
    (nextPage: number, dir: 'next' | 'prev') => {
      const target = Math.min(Math.max(1, nextPage), lastSpreadStart);
      if (target === spreadStart) return;
      setTurnMotion((prev) => ({
        lastSpread: target,
        dir,
        tick: (prev?.tick ?? 0) + 1,
      }));
      onGoToPage(target);
      const viewport = viewportRef.current;
      if (viewport) {
        viewport.scrollTo({ left: 0, top: 0, behavior: 'instant' });
      }
    },
    [lastSpreadStart, onGoToPage, spreadStart],
  );

  // Also trigger turn direction when jumping externally via page input or chapter scrub
  if (turnMotion && turnMotion.lastSpread !== spreadStart) {
    setTurnMotion({
      lastSpread: spreadStart,
      dir: spreadStart > turnMotion.lastSpread ? 'next' : 'prev',
      tick: turnMotion.tick + 1,
    });
  }

  const handlePrev = useCallback(() => {
    if (!canPrev) return;
    const step = canPairTwo ? 2 : 1;
    turnToSpread(Math.max(1, spreadStart - step), 'prev');
  }, [canPairTwo, canPrev, spreadStart, turnToSpread]);

  const handleNext = useCallback(() => {
    if (!canNext) return;
    const step = canPairTwo ? 2 : 1;
    turnToSpread(Math.min(lastSpreadStart, spreadStart + step), 'next');
  }, [canNext, canPairTwo, lastSpreadStart, spreadStart, turnToSpread]);

  // Keyboard page turning & zoom shortcuts inside full view
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        handlePrev();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        handleNext();
      } else if (event.key === 'Home') {
        event.preventDefault();
        turnToSpread(1, 'prev');
      } else if (event.key === 'End') {
        event.preventDefault();
        turnToSpread(lastSpreadStart, 'next');
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        onZoomChange(clampZoom(zoomRef.current + ZOOM_STEP));
      } else if (event.key === '-') {
        event.preventDefault();
        onZoomChange(clampZoom(zoomRef.current - ZOOM_STEP));
      } else if (event.key === '0') {
        event.preventDefault();
        onZoomChange(1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleNext, handlePrev, lastSpreadStart, onZoomChange, turnToSpread]);

  // Ctrl/Cmd + Wheel zoom anchored on the cursor position
  useCtrlWheelZoom(viewportRef, zoomRef, isLocalAvailable, onZoomChange);

  const handleDoubleClickZoom = useCallback(
    (clientX: number, clientY: number) => {
      const viewport = viewportRef.current;
      const prevZoom = zoomRef.current;
      const nextZoom = prevZoom > 1 ? 1 : DOUBLE_CLICK_ZOOM;
      if (!viewport) {
        onZoomChange(nextZoom);
        return;
      }

      const rect = viewport.getBoundingClientRect();
      const relX =
        (clientX - rect.left + viewport.scrollLeft) / Math.max(1, viewport.scrollWidth);
      const relY =
        (clientY - rect.top + viewport.scrollTop) / Math.max(1, viewport.scrollHeight);

      onZoomChange(nextZoom);
      if (nextZoom > 1) {
        requestAnimationFrame(() => {
          const targetX = relX * viewport.scrollWidth - (clientX - rect.left);
          const targetY = relY * viewport.scrollHeight - (clientY - rect.top);
          viewport.scrollLeft = Math.max(0, targetX);
          viewport.scrollTop = Math.max(0, targetY);
        });
      }
    },
    [onZoomChange],
  );

  // Drag-to-pan when zoomed in
  const handlePointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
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
  }, []);

  const handlePointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    const viewport = viewportRef.current;
    if (!pan || !viewport || event.pointerId !== pan.pointerId) return;
    const dx = event.clientX - pan.startX;
    const dy = event.clientY - pan.startY;
    if (!pan.moved && Math.hypot(dx, dy) > 4) {
      pan.moved = true;
      setIsPanning(true);
      viewport.setPointerCapture(pan.pointerId);
    }
    if (pan.moved) {
      viewport.scrollLeft = pan.startScrollLeft - dx;
      viewport.scrollTop = pan.startScrollTop - dy;
    }
  }, []);

  const handlePointerUp = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    const viewport = viewportRef.current;
    if (!pan || event.pointerId !== pan.pointerId) return;
    if (pan.moved && viewport?.hasPointerCapture(pan.pointerId)) {
      viewport.releasePointerCapture(pan.pointerId);
    }
    panStateRef.current = null;
    setIsPanning(false);
  }, []);

  // Chapter rail navigation
  const handleScrubRatio = useCallback(
    (ratio: number) => {
      const rawPage = Math.max(1, Math.min(totalPages, Math.round(ratio * (totalPages - 1)) + 1));
      const target = canPairTwo ? (rawPage % 2 === 1 ? rawPage : rawPage - 1) : rawPage;
      onGoToPage(Math.min(lastSpreadStart, Math.max(1, target)));
    },
    [canPairTwo, lastSpreadStart, onGoToPage, totalPages],
  );

  const handleSelectChapterSegment = useCallback(
    (segment: ChapterSegment) => {
      const target = segment.startPage;
      const dir = target >= spreadStart ? 'next' : 'prev';
      const snapped = canPairTwo ? (target % 2 === 1 ? target : target - 1) : target;
      turnToSpread(snapped, dir);
    },
    [canPairTwo, spreadStart, turnToSpread],
  );

  const isChapterSegmentActive = useCallback(
    (segment: ChapterSegment) =>
      visiblePages.some((pg) => pg >= segment.startPage && pg <= segment.endPage),
    [visiblePages],
  );

  const thumbHeightPct = Math.min(100, Math.max(4, (visiblePages.length / totalPages) * 100));
  const thumbTopPct =
    lastSpreadStart > 1
      ? ((spreadStart - 1) / (lastSpreadStart - 1)) * (100 - thumbHeightPct)
      : 0;

  const turnAttr = turnMotion
    ? `${turnMotion.dir}-${turnMotion.tick % 2 === 1 ? 'a' : 'b'}`
    : undefined;

  return (
    <div className="books-reader-body books-spread-body">
      <div className="books-spread-stage">
        {isLocalAvailable && (
          <button
            type="button"
            onClick={handlePrev}
            disabled={!canPrev}
            aria-label="Previous pages"
            data-tooltip="Previous"
            data-tooltip-placement="right"
            className="books-spread-arrow books-spread-arrow-prev"
          >
            <ArrowLeftIcon className="h-4 w-4 shrink-0" />
          </button>
        )}

        <div
          ref={viewportRef}
          onPointerDown={isLocalAvailable ? handlePointerDown : undefined}
          onPointerMove={isLocalAvailable ? handlePointerMove : undefined}
          onPointerUp={isLocalAvailable ? handlePointerUp : undefined}
          onPointerCancel={isLocalAvailable ? handlePointerUp : undefined}
          className={`books-spread-viewport ${
            zoom > 1 ? 'books-reader-viewport-zoomed' : ''
          } ${isPanning ? 'books-reader-viewport-panning' : ''}`.trim()}
        >
          {isLocalAvailable ? (
            <div
              className="books-spread-pair"
              data-spread-turn={turnAttr}
              style={{ gap: visiblePages.length > 1 ? `${fitDimensions.gap}px` : undefined }}
            >
              {visiblePages.map((pg, idx) => {
                const sideClass =
                  visiblePages.length === 1
                    ? 'books-spread-page-full'
                    : idx === 0
                      ? 'books-spread-page-left'
                      : 'books-spread-page-right';
                return (
                  <SpreadPdfPage
                    key={pg}
                    materialId={material.id}
                    pageNumber={pg}
                    widthPx={scaledW}
                    heightPx={scaledH}
                    renderWidthPx={renderTargetW}
                    passageOutlineBox={
                      passageOutlineBox && passageOutlineBox.page === pg
                        ? passageOutlineBox
                        : undefined
                    }
                    highlightBoxes={highlightsByPage?.get(pg)}
                    driveUrl={driveUrl}
                    sideClass={sideClass}
                    onMeasuredRatio={handleMeasuredRatio}
                    onDoubleClickZoom={handleDoubleClickZoom}
                  />
                );
              })}
            </div>
          ) : (
            <div className="books-reader-empty books-spread-empty">
              <LearnIcon className="h-6 w-6 opacity-70" />
              <p>
                Local PDF files are stored outside git. Open <strong>{material.title}</strong> on
                Google Drive to view page {spreadStart}.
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
          <button
            type="button"
            onClick={handleNext}
            disabled={!canNext}
            aria-label="Next pages"
            data-tooltip="Next"
            data-tooltip-placement="left"
            className="books-spread-arrow books-spread-arrow-next"
          >
            <ArrowRightIcon className="h-4 w-4 shrink-0" />
          </button>
        )}
      </div>

      {hasChapterTrack && (
        <ChapterScrollbarRail
          chapters={chapters}
          totalPages={totalPages}
          thumbTopPct={thumbTopPct}
          thumbHeightPct={thumbHeightPct}
          isSegmentActive={isChapterSegmentActive}
          onScrubRatio={handleScrubRatio}
          onSelectSegment={handleSelectChapterSegment}
        />
      )}
    </div>
  );
});
