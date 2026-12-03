export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';

export interface TooltipRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface TooltipObstacle {
  rect: TooltipRect;
  weight?: number;
}

export interface TooltipPositionResult {
  left: number;
  top: number;
  placement: TooltipPlacement;
  arrowX: number;
  arrowY: number;
}

export const TOOLTIP_GAP = 7;
export const TOOLTIP_VIEWPORT_PADDING = 8;
export const TOOLTIP_ARROW_EDGE_PADDING = 10;

export function parseTooltipContent(raw: string): {
  title: string;
  description: string | null;
} {
  const trimmed = raw.trim();
  const newlineIndex = trimmed.indexOf('\n');
  if (newlineIndex === -1) {
    return { title: trimmed, description: null };
  }
  const title = trimmed.slice(0, newlineIndex).trim();
  const description = trimmed.slice(newlineIndex + 1).trim();
  return {
    title: title || description,
    description: title && description ? description : null,
  };
}

const intersectionArea = (a: TooltipRect, b: TooltipRect): number => {
  const overlapX = Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left));
  if (overlapX === 0) return 0;
  const overlapY = Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top));
  return overlapX * overlapY;
};

const clamp = (value: number, min: number, max: number): number =>
  min > max ? min : Math.min(Math.max(value, min), max);

const normalizeObstacles = (obstacles: Array<TooltipRect | TooltipObstacle>): TooltipObstacle[] =>
  obstacles.map((entry) => ('rect' in entry ? entry : { rect: entry, weight: 1 }));

export function computeTooltipPosition(
  anchorRect: TooltipRect,
  tooltipSize: { width: number; height: number },
  viewport: { width: number; height: number },
  preferredPlacement: TooltipPlacement = 'top',
  rawObstacles: Array<TooltipRect | TooltipObstacle> = [],
): TooltipPositionResult {
  const obstacles = normalizeObstacles(rawObstacles);
  const anchorRight = anchorRect.left + anchorRect.width;
  const anchorBottom = anchorRect.top + anchorRect.height;
  const anchorCenterX = anchorRect.left + anchorRect.width / 2;
  const anchorCenterY = anchorRect.top + anchorRect.height / 2;

  const minLeft = TOOLTIP_VIEWPORT_PADDING;
  const maxLeft = Math.max(minLeft, viewport.width - tooltipSize.width - TOOLTIP_VIEWPORT_PADDING);
  const minTop = TOOLTIP_VIEWPORT_PADDING;
  const maxTop = Math.max(minTop, viewport.height - tooltipSize.height - TOOLTIP_VIEWPORT_PADDING);

  const arrowEdgeX = Math.min(TOOLTIP_ARROW_EDGE_PADDING, tooltipSize.width / 2);
  const arrowEdgeY = Math.min(TOOLTIP_ARROW_EDGE_PADDING, tooltipSize.height / 2);

  // Keep horizontal/vertical shift bounds such that the arrow still points at the anchor.
  const arrowValidMinLeft = Math.max(minLeft, anchorCenterX - (tooltipSize.width - arrowEdgeX));
  const arrowValidMaxLeft = Math.min(maxLeft, anchorCenterX - arrowEdgeX);
  const arrowValidMinTop = Math.max(minTop, anchorCenterY - (tooltipSize.height - arrowEdgeY));
  const arrowValidMaxTop = Math.min(maxTop, anchorCenterY - arrowEdgeY);

  const clampHorizontalWithArrow = (candidateLeft: number): number =>
    clamp(Math.round(candidateLeft), minLeft, maxLeft);

  const clampVerticalWithArrow = (candidateTop: number): number =>
    clamp(Math.round(candidateTop), minTop, maxTop);

  const centeredLeft = clampHorizontalWithArrow(anchorCenterX - tooltipSize.width / 2);
  const centeredTop = clampVerticalWithArrow(anchorCenterY - tooltipSize.height / 2);

  const horizontalVariants = (rawTop: number): number[] => {
    const candidates = new Set<number>([
      centeredLeft,
      clampHorizontalWithArrow(anchorRect.left),
      clampHorizontalWithArrow(anchorRight - tooltipSize.width),
    ]);

    const candBand: TooltipRect = {
      left: minLeft,
      top: rawTop,
      width: maxLeft - minLeft + tooltipSize.width,
      height: tooltipSize.height,
    };

    for (const obs of obstacles) {
      if (intersectionArea(candBand, obs.rect) === 0) continue;
      const shiftLeft = clamp(
        Math.round(obs.rect.left - TOOLTIP_GAP - tooltipSize.width),
        arrowValidMinLeft,
        arrowValidMaxLeft,
      );
      const shiftRight = clamp(
        Math.round(obs.rect.left + obs.rect.width + TOOLTIP_GAP),
        arrowValidMinLeft,
        arrowValidMaxLeft,
      );
      candidates.add(shiftLeft);
      candidates.add(shiftRight);
    }

    return Array.from(candidates);
  };

  const verticalVariants = (rawLeft: number): number[] => {
    const candidates = new Set<number>([
      centeredTop,
      clampVerticalWithArrow(anchorRect.top),
      clampVerticalWithArrow(anchorBottom - tooltipSize.height),
    ]);

    const candBand: TooltipRect = {
      left: rawLeft,
      top: minTop,
      width: tooltipSize.width,
      height: maxTop - minTop + tooltipSize.height,
    };

    for (const obs of obstacles) {
      if (intersectionArea(candBand, obs.rect) === 0) continue;
      const shiftUp = clamp(
        Math.round(obs.rect.top - TOOLTIP_GAP - tooltipSize.height),
        arrowValidMinTop,
        arrowValidMaxTop,
      );
      const shiftDown = clamp(
        Math.round(obs.rect.top + obs.rect.height + TOOLTIP_GAP),
        arrowValidMinTop,
        arrowValidMaxTop,
      );
      candidates.add(shiftUp);
      candidates.add(shiftDown);
    }

    return Array.from(candidates);
  };

  const placementOrder: TooltipPlacement[] = ['top', 'bottom', 'left', 'right'];
  const orderedPlacements: TooltipPlacement[] = [
    preferredPlacement,
    ...placementOrder.filter((p) => p !== preferredPlacement),
  ];

  interface ScoredCandidate {
    left: number;
    top: number;
    placement: TooltipPlacement;
    score: number;
  }

  let best: ScoredCandidate | null = null;

  for (let pIndex = 0; pIndex < orderedPlacements.length; pIndex++) {
    const placement = orderedPlacements[pIndex];
    const pairs: Array<{ left: number; top: number; unshiftedLeft: number; unshiftedTop: number }> =
      [];

    if (placement === 'top' || placement === 'bottom') {
      const unshiftedTop =
        placement === 'top'
          ? Math.round(anchorRect.top - TOOLTIP_GAP - tooltipSize.height)
          : Math.round(anchorBottom + TOOLTIP_GAP);
      const clampedTop = clamp(unshiftedTop, minTop, maxTop);
      for (const left of horizontalVariants(clampedTop)) {
        pairs.push({
          left,
          top: clampedTop,
          unshiftedLeft: centeredLeft,
          unshiftedTop,
        });
      }
    } else {
      const unshiftedLeft =
        placement === 'left'
          ? Math.round(anchorRect.left - TOOLTIP_GAP - tooltipSize.width)
          : Math.round(anchorRight + TOOLTIP_GAP);
      const clampedLeft = clamp(unshiftedLeft, minLeft, maxLeft);
      for (const top of verticalVariants(clampedLeft)) {
        pairs.push({
          left: clampedLeft,
          top,
          unshiftedLeft,
          unshiftedTop: centeredTop,
        });
      }
    }

    for (const cand of pairs) {
      const rect: TooltipRect = {
        left: cand.left,
        top: cand.top,
        width: tooltipSize.width,
        height: tooltipSize.height,
      };

      const overflowPenalty =
        Math.abs(cand.left - cand.unshiftedLeft) + Math.abs(cand.top - cand.unshiftedTop);
      const isClippedByViewport =
        cand.unshiftedTop < minTop ||
        cand.unshiftedTop > maxTop ||
        cand.unshiftedLeft < minLeft ||
        cand.unshiftedLeft > maxLeft;

      const anchorOverlap = intersectionArea(rect, anchorRect);
      let obstaclePenalty = 0;
      for (const obs of obstacles) {
        const area = intersectionArea(rect, obs.rect);
        if (area > 0) {
          obstaclePenalty += area * (obs.weight ?? 1);
        }
      }

      const shiftDistance =
        Math.abs(cand.left - centeredLeft) + Math.abs(cand.top - centeredTop);

      const score =
        (isClippedByViewport ? 1_000_000 + overflowPenalty * 100 : 0) +
        (anchorOverlap > 0 ? 500_000 + anchorOverlap * 100 : 0) +
        obstaclePenalty +
        pIndex * 10 +
        shiftDistance * 0.01;

      if (!best || score < best.score) {
        best = {
          left: cand.left,
          top: cand.top,
          placement,
          score,
        };
      }
    }
  }

  const chosen = best ?? {
    left: centeredLeft,
    top: clamp(Math.round(anchorRect.top - TOOLTIP_GAP - tooltipSize.height), minTop, maxTop),
    placement: preferredPlacement,
  };

  const maxArrowX = Math.max(
    TOOLTIP_ARROW_EDGE_PADDING,
    tooltipSize.width - TOOLTIP_ARROW_EDGE_PADDING,
  );
  const maxArrowY = Math.max(
    TOOLTIP_ARROW_EDGE_PADDING,
    tooltipSize.height - TOOLTIP_ARROW_EDGE_PADDING,
  );

  const arrowX = Math.round(
    clamp(anchorCenterX - chosen.left, TOOLTIP_ARROW_EDGE_PADDING, maxArrowX),
  );
  const arrowY = Math.round(
    clamp(anchorCenterY - chosen.top, TOOLTIP_ARROW_EDGE_PADDING, maxArrowY),
  );

  return {
    left: chosen.left,
    top: chosen.top,
    placement: chosen.placement,
    arrowX,
    arrowY,
  };
}
