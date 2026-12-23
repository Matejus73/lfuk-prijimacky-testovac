import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import {
  computeTooltipPosition,
  parseTooltipContent,
  type TooltipObstacle,
  type TooltipPlacement,
  type TooltipPositionResult,
} from '../../utils/tooltipUtils.ts';

interface ActiveTooltip {
  anchor: HTMLElement;
  text: string;
  preferredPlacement: TooltipPlacement;
}

const SHOW_DELAY_MS = 320;
const WARM_SWITCH_DELAY_MS = 70;
const WARM_WINDOW_MS = 220;
const FOCUS_DELAY_MS = 160;
const EXIT_DURATION_MS = 150;

const INTERACTIVE_OBSTACLE_SELECTOR =
  'button, a, input, select, textarea, [role="tab"], [role="switch"], [data-tooltip]';
const CONTENT_OBSTACLE_SELECTOR =
  '.subject-tab, .mode-toggle, .question-title-morph, .question-option, .history-item, .test-config-panel, .test-specs-columns, .test-scoring-info, .test-preset-name-box, .edit-section-bar, .card-top-cutout-well';
const COMBINED_OBSTACLE_SELECTOR = `${INTERACTIVE_OBSTACLE_SELECTOR}, ${CONTENT_OBSTACLE_SELECTOR}`;

const resolveTooltipTarget = (target: EventTarget | null): HTMLElement | null => {
  if (!(target instanceof Element)) return null;
  const el = target.closest<HTMLElement>('[data-tooltip]');
  if (!el) return null;
  const text = el.getAttribute('data-tooltip')?.trim();
  if (!text) return null;
  if (el.closest('[inert]')) return null;
  return el;
};

const isFocusVisible = (element: HTMLElement): boolean => {
  try {
    return element.matches(':focus-visible');
  } catch {
    return false;
  }
};

const parsePreferredPlacement = (raw: string | null): TooltipPlacement => {
  if (raw === 'bottom' || raw === 'left' || raw === 'right') return raw;
  return 'top';
};

const collectTooltipObstacles = (
  anchor: HTMLElement,
  anchorRect: DOMRect,
  tooltipSize: { width: number; height: number },
): TooltipObstacle[] => {
  const obstacles: TooltipObstacle[] = [];
  const marginX = Math.max(tooltipSize.width + 64, 320);
  const marginY = Math.max(tooltipSize.height + 64, 220);
  const minX = Math.max(0, anchorRect.left - marginX);
  const maxX = Math.min(window.innerWidth, anchorRect.right + marginX);
  const minY = Math.max(0, anchorRect.top - marginY);
  const maxY = Math.min(window.innerHeight, anchorRect.bottom + marginY);

  for (const el of document.querySelectorAll<HTMLElement>(COMBINED_OBSTACLE_SELECTOR)) {
    if (el === anchor) continue;
    if (el.contains(anchor) || anchor.contains(el)) continue;
    if (el.closest('[inert], [aria-hidden="true"]')) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    if (
      rect.right <= minX ||
      rect.left >= maxX ||
      rect.bottom <= minY ||
      rect.top >= maxY
    ) {
      continue;
    }
    const weight = el.matches(INTERACTIVE_OBSTACLE_SELECTOR) ? 4 : 1;
    obstacles.push({
      rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
      weight,
    });
  }

  return obstacles;
};

export function AppTooltipLayer() {
  const tooltipId = useId();
  const [active, setActive] = useState<ActiveTooltip | null>(null);
  const [rendered, setRendered] = useState<ActiveTooltip | null>(null);
  const [position, setPosition] = useState<TooltipPositionResult | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isMeasuring, setIsMeasuring] = useState(false);

  const tooltipRef = useRef<HTMLDivElement>(null);
  const showTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const revealFrame1Ref = useRef<number | null>(null);
  const revealFrame2Ref = useRef<number | null>(null);
  const pendingAnchorRef = useRef<HTMLElement | null>(null);
  const lastClosedAtRef = useRef<number>(0);
  const activeRef = useRef<ActiveTooltip | null>(null);
  const isVisibleRef = useRef(false);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    isVisibleRef.current = isVisible;
  }, [isVisible]);

  const cancelRevealFrames = useCallback(() => {
    if (revealFrame1Ref.current !== null) {
      window.cancelAnimationFrame(revealFrame1Ref.current);
      revealFrame1Ref.current = null;
    }
    if (revealFrame2Ref.current !== null) {
      window.cancelAnimationFrame(revealFrame2Ref.current);
      revealFrame2Ref.current = null;
    }
  }, []);

  const clearExitTimer = useCallback(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  const clearShowTimer = useCallback(() => {
    if (showTimerRef.current !== null) {
      window.clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }
    pendingAnchorRef.current = null;
  }, []);

  const hideTooltip = useCallback(() => {
    clearShowTimer();
    cancelRevealFrames();
    if (!activeRef.current && !isVisibleRef.current) {
      return;
    }
    if (activeRef.current) {
      lastClosedAtRef.current = performance.now();
    }
    setActive(null);
    setIsVisible(false);
    setIsMeasuring(false);
  }, [cancelRevealFrames, clearShowTimer]);

  const openTooltipFor = useCallback(
    (anchor: HTMLElement) => {
      if (!anchor.isConnected) return;
      const text = anchor.getAttribute('data-tooltip')?.trim();
      if (!text) return;
      const preferredPlacement = parsePreferredPlacement(
        anchor.getAttribute('data-tooltip-placement'),
      );
      clearExitTimer();
      const nextTooltip: ActiveTooltip = { anchor, text, preferredPlacement };
      if (!isVisibleRef.current) {
        setIsMeasuring(true);
      }
      setActive(nextTooltip);
      setRendered(nextTooltip);
    },
    [clearExitTimer],
  );

  const scheduleShow = useCallback(
    (anchor: HTMLElement, delayMs: number) => {
      clearShowTimer();
      pendingAnchorRef.current = anchor;
      showTimerRef.current = window.setTimeout(() => {
        showTimerRef.current = null;
        pendingAnchorRef.current = null;
        openTooltipFor(anchor);
      }, delayMs);
    },
    [clearShowTimer, openTooltipFor],
  );

  useEffect(() => {
    if (active) {
      clearExitTimer();
      return;
    }
    if (!rendered) return;
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      setRendered(null);
      setPosition(null);
    }, EXIT_DURATION_MS);
    return clearExitTimer;
  }, [active, clearExitTimer, rendered]);

  useEffect(() => {
    let disconnectCheckFrame: number | null = null;

    const handlePointerOver = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const targetEl = resolveTooltipTarget(event.target);
      if (!targetEl) {
        if (activeRef.current || pendingAnchorRef.current) {
          hideTooltip();
        }
        return;
      }

      if (activeRef.current?.anchor === targetEl || pendingAnchorRef.current === targetEl) {
        return;
      }

      const isWarm =
        Boolean(activeRef.current) ||
        performance.now() - lastClosedAtRef.current < WARM_WINDOW_MS;
      scheduleShow(targetEl, isWarm ? WARM_SWITCH_DELAY_MS : SHOW_DELAY_MS);
    };

    const handlePointerOut = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const nextTarget = resolveTooltipTarget(event.relatedTarget);
      if (
        nextTarget &&
        (nextTarget === activeRef.current?.anchor || nextTarget === pendingAnchorRef.current)
      ) {
        return;
      }
      if (!nextTarget) {
        hideTooltip();
      }
    };

    const handleFocusIn = (event: FocusEvent) => {
      const targetEl = resolveTooltipTarget(event.target);
      if (!targetEl || !isFocusVisible(targetEl)) return;
      if (activeRef.current?.anchor === targetEl) return;
      scheduleShow(targetEl, FOCUS_DELAY_MS);
    };

    const handleFocusOut = (event: FocusEvent) => {
      const nextTarget = resolveTooltipTarget(event.relatedTarget);
      if (!nextTarget) {
        hideTooltip();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        hideTooltip();
        return;
      }
      if (activeRef.current && disconnectCheckFrame === null) {
        disconnectCheckFrame = window.requestAnimationFrame(() => {
          disconnectCheckFrame = null;
          if (activeRef.current && !activeRef.current.anchor.isConnected) {
            hideTooltip();
          }
        });
      }
    };

    document.addEventListener('pointerover', handlePointerOver);
    document.addEventListener('pointerout', handlePointerOut);
    document.addEventListener('pointerdown', hideTooltip);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', hideTooltip, { capture: true, passive: true });
    window.addEventListener('blur', hideTooltip);

    return () => {
      clearShowTimer();
      clearExitTimer();
      cancelRevealFrames();
      if (disconnectCheckFrame !== null) {
        window.cancelAnimationFrame(disconnectCheckFrame);
      }
      document.removeEventListener('pointerover', handlePointerOver);
      document.removeEventListener('pointerout', handlePointerOut);
      document.removeEventListener('pointerdown', hideTooltip);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', hideTooltip, true);
      window.removeEventListener('blur', hideTooltip);
    };
  }, [cancelRevealFrames, clearExitTimer, clearShowTimer, hideTooltip, scheduleShow]);

  useEffect(() => {
    if (!active) return;
    const { anchor } = active;

    const prevDescribedBy = anchor.getAttribute('aria-describedby');
    const describedTokens = prevDescribedBy ? prevDescribedBy.split(/\s+/).filter(Boolean) : [];
    if (!describedTokens.includes(tooltipId)) {
      describedTokens.push(tooltipId);
      anchor.setAttribute('aria-describedby', describedTokens.join(' '));
    }

    const frameId = window.requestAnimationFrame(() => {
      if (!anchor.isConnected) {
        hideTooltip();
      }
    });

    const syncAnchorState = () => {
      if (
        !anchor.isConnected ||
        anchor.hasAttribute('disabled') ||
        anchor.getAttribute('aria-hidden') === 'true' ||
        Boolean(anchor.closest('[inert], [aria-hidden="true"]'))
      ) {
        hideTooltip();
        return;
      }
      const nextText = anchor.getAttribute('data-tooltip')?.trim();
      if (!nextText) {
        hideTooltip();
        return;
      }
      if (nextText !== active.text) {
        setActive((prev) => (prev && prev.anchor === anchor ? { ...prev, text: nextText } : prev));
        setRendered((prev) =>
          prev && prev.anchor === anchor ? { ...prev, text: nextText } : prev,
        );
      }
    };

    const anchorObserver = new MutationObserver(syncAnchorState);
    anchorObserver.observe(anchor, {
      attributes: true,
      attributeFilter: ['data-tooltip', 'disabled', 'aria-hidden'],
    });

    const parentEl = anchor.parentElement;
    const parentObserver = parentEl
      ? new MutationObserver(() => {
          if (!anchor.isConnected) {
            hideTooltip();
          }
        })
      : null;
    if (parentEl && parentObserver) {
      parentObserver.observe(parentEl, { childList: true });
    }

    return () => {
      window.cancelAnimationFrame(frameId);
      anchorObserver.disconnect();
      parentObserver?.disconnect();
      if (prevDescribedBy === null) {
        anchor.removeAttribute('aria-describedby');
      } else {
        anchor.setAttribute('aria-describedby', prevDescribedBy);
      }
    };
  }, [active, hideTooltip, tooltipId]);

  useLayoutEffect(() => {
    if (!active) return;
    const tooltipEl = tooltipRef.current;
    if (!tooltipEl || !active.anchor.isConnected) return;

    const updatePosition = () => {
      if (!active.anchor.isConnected || !tooltipRef.current) return;
      const anchorRect = active.anchor.getBoundingClientRect();
      if (anchorRect.width === 0 && anchorRect.height === 0) {
        hideTooltip();
        return;
      }
      const tooltipRect = tooltipRef.current.getBoundingClientRect();
      const obstacles = collectTooltipObstacles(active.anchor, anchorRect, {
        width: tooltipRect.width,
        height: tooltipRect.height,
      });
      const nextPosition = computeTooltipPosition(
        anchorRect,
        { width: tooltipRect.width, height: tooltipRect.height },
        { width: window.innerWidth, height: window.innerHeight },
        active.preferredPlacement,
        obstacles,
      );
      setPosition(nextPosition);

      if (!isVisibleRef.current) {
        cancelRevealFrames();
        revealFrame1Ref.current = window.requestAnimationFrame(() => {
          revealFrame1Ref.current = null;
          revealFrame2Ref.current = window.requestAnimationFrame(() => {
            revealFrame2Ref.current = null;
            if (activeRef.current) {
              setIsMeasuring(false);
              setIsVisible(true);
            }
          });
        });
      }
    };

    let resizeFrameId: number | null = null;
    const handleResize = () => {
      if (resizeFrameId !== null) return;
      resizeFrameId = window.requestAnimationFrame(() => {
        resizeFrameId = null;
        updatePosition();
      });
    };

    updatePosition();
    window.addEventListener('resize', handleResize);
    return () => {
      if (resizeFrameId !== null) {
        window.cancelAnimationFrame(resizeFrameId);
      }
      window.removeEventListener('resize', handleResize);
    };
  }, [active, cancelRevealFrames, hideTooltip]);

  if (!rendered) return null;

  const { title, description } = parseTooltipContent(rendered.text);

  return (
    <div
      id={tooltipId}
      ref={tooltipRef}
      role="tooltip"
      data-placement={position?.placement ?? rendered.preferredPlacement}
      style={
        {
          '--tooltip-x': position ? `${position.left}px` : '0px',
          '--tooltip-y': position ? `${position.top}px` : '0px',
          '--tooltip-arrow-x': position ? `${position.arrowX}px` : '50%',
          '--tooltip-arrow-y': position ? `${position.arrowY}px` : '50%',
        } as CSSProperties
      }
      className={`app-tooltip ${isVisible ? 'app-tooltip-visible' : ''} ${
        isMeasuring ? 'app-tooltip-measuring' : ''
      }`.trim()}
    >
      <div className={`app-tooltip-title ${description ? '' : 'app-tooltip-title-only'}`.trim()}>
        {title}
      </div>
      {description && <div className="app-tooltip-desc">{description}</div>}
      <span className="app-tooltip-arrow" aria-hidden="true" />
    </div>
  );
}
