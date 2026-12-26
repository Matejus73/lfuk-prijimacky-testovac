import { memo, useCallback, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { ChapterSegment } from './readerUtils.ts';

interface ChapterScrollbarRailProps {
  chapters: readonly ChapterSegment[];
  totalPages: number;
  thumbTopPct: number;
  thumbHeightPct: number;
  isSegmentActive: (segment: ChapterSegment) => boolean;
  onScrubRatio: (ratio: number) => void;
  onSelectSegment: (segment: ChapterSegment) => void;
  onDragStart?: () => void;
}

export const ChapterScrollbarRail = memo(function ChapterScrollbarRail({
  chapters,
  totalPages,
  thumbTopPct,
  thumbHeightPct,
  isSegmentActive,
  onScrubRatio,
  onSelectSegment,
  onDragStart,
}: ChapterScrollbarRailProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    startY: number;
    moved: boolean;
    clickedSegment: ChapterSegment | null;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [hoveredSegment, setHoveredSegment] = useState<{
    segment: ChapterSegment;
    topPct: number;
  } | null>(null);

  const getPositionAtClientY = useCallback(
    (clientY: number): { ratio: number; segment: ChapterSegment | null; topPct: number } => {
      const track = trackRef.current;
      if (!track) return { ratio: 0, segment: null, topPct: 0 };
      const rect = track.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (clientY - rect.top) / Math.max(1, rect.height)));
      const hoverPage = Math.max(1, Math.min(totalPages, Math.round(ratio * (totalPages - 1)) + 1));
      const segment =
        chapters.find((c) => hoverPage >= c.startPage && hoverPage <= c.endPage) ?? null;
      const topPct = Math.min(92, Math.max(8, ratio * 100));
      return { ratio, segment, topPct };
    },
    [chapters, totalPages],
  );

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      onDragStart?.();
      const track = trackRef.current;
      if (!track) return;
      event.preventDefault();
      track.setPointerCapture(event.pointerId);
      const { segment, topPct } = getPositionAtClientY(event.clientY);
      dragRef.current = {
        startY: event.clientY,
        moved: false,
        clickedSegment: segment,
      };
      setHoveredSegment(segment ? { segment, topPct } : null);
      setIsDragging(true);
    },
    [getPositionAtClientY, onDragStart],
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const track = trackRef.current;
      if (!track) return;
      const { ratio, segment, topPct } = getPositionAtClientY(event.clientY);
      setHoveredSegment(segment ? { segment, topPct } : null);
      if (track.hasPointerCapture(event.pointerId)) {
        const drag = dragRef.current;
        if (drag && (drag.moved || Math.abs(event.clientY - drag.startY) > 4)) {
          drag.moved = true;
          onScrubRatio(ratio);
        }
      }
    },
    [getPositionAtClientY, onScrubRatio],
  );

  const handlePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const track = trackRef.current;
      if (track?.hasPointerCapture(event.pointerId)) {
        track.releasePointerCapture(event.pointerId);
      }
      const drag = dragRef.current;
      dragRef.current = null;
      setIsDragging(false);
      if (drag && !drag.moved && drag.clickedSegment) {
        onSelectSegment(drag.clickedSegment);
      }
    },
    [onSelectSegment],
  );

  return (
    <div className="books-chapter-rail" aria-label="Chapter scrollbar">
      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          if (!isDragging) setHoveredSegment(null);
        }}
        className={`books-chapter-track ${isDragging ? 'books-chapter-track-dragging' : ''}`.trim()}
      >
        {chapters.map((seg) => {
          const span = Math.max(1, seg.endPage - seg.startPage + 1);
          const active = isSegmentActive(seg);
          const hovered = hoveredSegment?.segment.id === seg.id;
          return (
            <div
              key={seg.id}
              aria-hidden="true"
              style={{ flexGrow: span }}
              className={`books-chapter-segment ${
                seg.isIntro ? 'books-chapter-segment-intro' : ''
              } ${active ? 'books-chapter-segment-active' : ''} ${
                hovered ? 'books-chapter-segment-hover' : ''
              }`.trim()}
            />
          );
        })}

        <div
          aria-hidden="true"
          className="books-chapter-thumb"
          style={{
            top: `${thumbTopPct}%`,
            height: `${thumbHeightPct}%`,
          }}
        />
      </div>

      {hoveredSegment && (
        <div
          className="books-chapter-tooltip"
          role="tooltip"
          lang="sk"
          style={{ top: `${hoveredSegment.topPct}%` }}
        >
          <div className="books-chapter-tooltip-title">{hoveredSegment.segment.label}</div>
          <div className="books-chapter-tooltip-page">
            {hoveredSegment.segment.printedPageStart !== undefined
              ? `p. ${hoveredSegment.segment.printedPageStart}`
              : `PDF ${hoveredSegment.segment.startPage}–${hoveredSegment.segment.endPage}`}
          </div>
        </div>
      )}
    </div>
  );
});
