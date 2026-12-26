import { useEffect, type RefObject } from 'react';
import type { StudyCropBox } from '../../types.ts';

export interface ChapterSegment {
  id: string;
  label: string;
  shortLabel: string;
  startPage: number;
  endPage: number;
  printedPageStart?: number;
  isIntro?: boolean;
}

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 3;
export const ZOOM_STEP = 0.25;

export const clampZoom = (z: number): number =>
  Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)) * 100) / 100;

export const serializeHighlightKey = (
  passageOutlineBox?: StudyCropBox,
  highlightBoxes?: readonly StudyCropBox[],
): string => {
  const outlinePart = passageOutlineBox
    ? `${passageOutlineBox.page}:${passageOutlineBox.x}:${passageOutlineBox.y}:${passageOutlineBox.w}:${passageOutlineBox.h}`
    : '';
  const highlightsPart = highlightBoxes
    ? highlightBoxes.map((b) => `${b.page}:${b.x}:${b.y}:${b.w}:${b.h}`).join('|')
    : '';
  return `${outlinePart}#${highlightsPart}`;
};

export const useCtrlWheelZoom = (
  viewportRef: RefObject<HTMLDivElement | null>,
  zoomRef: RefObject<number>,
  enabled: boolean,
  onZoomChange: (nextZoom: number) => void,
  options?: {
    onZoomStart?: () => void;
    onAfterZoom?: () => void;
  },
): void => {
  const onZoomStart = options?.onZoomStart;
  const onAfterZoom = options?.onAfterZoom;
  useEffect(() => {
    if (!enabled) return;
    const viewport = viewportRef.current;
    if (!viewport) return;

    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      onZoomStart?.();

      const delta = event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
      const prevZoom = zoomRef.current;
      const nextZoom = clampZoom(prevZoom + delta);
      if (nextZoom === prevZoom) return;

      const rect = viewport.getBoundingClientRect();
      const relX =
        (event.clientX - rect.left + viewport.scrollLeft) / Math.max(1, viewport.scrollWidth);
      const relY =
        (event.clientY - rect.top + viewport.scrollTop) / Math.max(1, viewport.scrollHeight);

      onZoomChange(nextZoom);
      requestAnimationFrame(() => {
        const targetX = relX * viewport.scrollWidth - (event.clientX - rect.left);
        const targetY = relY * viewport.scrollHeight - (event.clientY - rect.top);
        viewport.scrollLeft = Math.max(0, targetX);
        viewport.scrollTop = Math.max(0, targetY);
        onAfterZoom?.();
      });
    };

    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', handleWheel);
  }, [enabled, onAfterZoom, onZoomChange, onZoomStart, viewportRef, zoomRef]);
};
