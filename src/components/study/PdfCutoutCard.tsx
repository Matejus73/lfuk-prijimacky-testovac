import { memo, useEffect, useRef, useState } from 'react';
import { getStudyMaterialById } from '../../data/studyMaterials.ts';
import type { StudyCropBox } from '../../types.ts';
import { formatStudyPageRange } from '../../utils/studyMaterialsUtils.ts';
import type { ResolvedCutoutItem } from '../../utils/studyAskUtils.ts';
import { ChevronRightIcon, LearnIcon } from '../common/Icons.tsx';
import { renderRoundedWordHighlights } from './highlightText.tsx';
import { renderPdfRegionToCanvas } from './pdfjsRuntime.ts';

interface PdfCutoutCardProps {
  item: ResolvedCutoutItem;
  isLocalAvailable: boolean;
  onOpenPage: (target: {
    materialId: string;
    page: number;
    spreadSide?: 'left' | 'right' | 'both';
    passageOutlineBox?: StudyCropBox;
    highlightBoxes?: StudyCropBox[];
    section?: string;
  }) => void;
  badgeLabel?: string;
  compact?: boolean;
  hideAnchorText?: boolean;
  highlightQuery?: string;
}

export const PdfCutoutCard = memo(function PdfCutoutCard({
  item,
  isLocalAvailable,
  onOpenPage,
  hideAnchorText = false,
  highlightQuery,
}: PdfCutoutCardProps) {
  const material = getStudyMaterialById(item.materialId);
  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const primaryBox = item.boxes[0];
  const highlightKey = (item.highlightBoxes ?? [])
    .map((b) => `${b.page}:${b.x}:${b.y}:${b.w}:${b.h}`)
    .join('|');
  const boxKey = primaryBox
    ? `${primaryBox.page}:${primaryBox.x}:${primaryBox.y}:${primaryBox.w}:${primaryBox.h}`
    : '';
  const renderKey = `${item.materialId}:${boxKey}:${highlightKey}:${isLocalAvailable ? 1 : 0}`;
  const [renderState, setRenderState] = useState<{
    key: string;
    status: 'loading' | 'ready' | 'fallback';
  }>({ key: '', status: 'loading' });

  const status: 'loading' | 'ready' | 'fallback' = !isLocalAvailable
    ? 'fallback'
    : renderState.key === renderKey
      ? renderState.status
      : 'loading';

  useEffect(() => {
    if (!isLocalAvailable || !material || !primaryBox) {
      return;
    }

    const canvas = canvasRef.current;
    const wrap = canvasWrapRef.current;
    if (!canvas || !wrap) return;

    const controller = new AbortController();

    const measureAndRender = async () => {
      const targetWidth = Math.max(200, wrap.clientWidth || 320);
      try {
        const result = await renderPdfRegionToCanvas({
          materialId: item.materialId,
          pageNumber: primaryBox.page,
          canvas,
          cropBox: primaryBox,
          highlightBoxes: item.highlightBoxes?.filter((b) => b.page === primaryBox.page),
          targetWidthPx: targetWidth,
          maxScale: 2.2,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setRenderState({ key: renderKey, status: result ? 'ready' : 'fallback' });
        }
      } catch {
        if (!controller.signal.aborted) {
          setRenderState({ key: renderKey, status: 'fallback' });
        }
      }
    };

    void measureAndRender();
    return () => {
      controller.abort();
    };
  }, [boxKey, highlightKey, isLocalAvailable, item.highlightBoxes, item.materialId, material, primaryBox, renderKey]);

  if (!material || !primaryBox) return null;

  const pageRange = formatStudyPageRange(
    item.pdfPageStart,
    item.pdfPageEnd,
    item.printedPageStart,
    item.pdfPageEnd === item.pdfPageStart ? item.printedPageStart : undefined,
    item.spreadSide,
  );

  const ocrText = !hideAnchorText ? item.startAnchor?.trim() : '';
  const showVisual = isLocalAvailable && status !== 'fallback';

  const handleOpen = () =>
    onOpenPage({
      materialId: item.materialId,
      page: primaryBox.page,
      spreadSide: item.spreadSide,
      passageOutlineBox: item.highlightBoxes?.length ? undefined : primaryBox,
      highlightBoxes: item.highlightBoxes,
      section: item.section,
    });

  return (
    <div className="books-cutout-group">
      {ocrText && (
        <p className="books-cutout-ocr-text" lang="sk">
          {renderRoundedWordHighlights(ocrText, highlightQuery)}
        </p>
      )}

      {showVisual ? (
        <button
          type="button"
          aria-label={`Open ${material.shortTitle}, ${pageRange.primary}`}
          onClick={handleOpen}
          className="books-cutout-card"
        >
          <div ref={canvasWrapRef} className="books-cutout-visual">
            <canvas
              ref={canvasRef}
              className={`books-cutout-canvas ${status === 'ready' ? 'books-cutout-canvas-ready' : ''}`.trim()}
            />
            {status === 'loading' && (
              <div className="books-cutout-skeleton" aria-hidden="true">
                <span className="books-cutout-skeleton-line" />
                <span className="books-cutout-skeleton-line books-cutout-skeleton-line-short" />
                <span className="books-cutout-skeleton-line" />
              </div>
            )}
          </div>
          <div className="books-cutout-caption">
            <LearnIcon className="books-cutout-caption-icon h-3.5 w-3.5 shrink-0" />
            <span className="books-cutout-caption-book truncate" lang="sk">
              {material.shortTitle}
            </span>
            <span className="books-cutout-caption-sep" aria-hidden="true">·</span>
            <span className="books-cutout-caption-page">{pageRange.primary}</span>
            <ChevronRightIcon className="books-cutout-meta-arrow ml-auto h-3.5 w-3.5 shrink-0" />
          </div>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleOpen}
          className="books-cutout-fallback-link"
        >
          <LearnIcon className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate" lang="sk">
            {material.shortTitle} · {pageRange.primary}
          </span>
          <ChevronRightIcon className="books-cutout-meta-arrow ml-auto h-3.5 w-3.5 shrink-0" />
        </button>
      )}
    </div>
  );
});
