export interface SwooshScrollPlan {
  mode: 'none' | 'glide' | 'swoosh';
  direction: -1 | 0 | 1;
  distance: number;
  exitOffsetPx: number;
  exitDurationMs: number;
  approachStartTop: number;
  approachTranslatePx: number;
  glideDurationMs: number;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const easeOutQuint = (t: number): number => {
  const c = clamp(t, 0, 1);
  return 1 - (1 - c) ** 5;
};

export const easeInCubic = (t: number): number => {
  const c = clamp(t, 0, 1);
  return c * c * c;
};

/**
 * Computes a bounded scroll plan so short jumps glide directly and huge jumps
 * in virtualized lists swoosh cleanly without mounting hundreds of rows.
 */
export function computeSwooshPlan(
  currentScrollTop: number,
  targetScrollTop: number,
  viewHeight: number,
): SwooshScrollPlan {
  const delta = targetScrollTop - currentScrollTop;
  const distance = Math.abs(delta);
  if (distance <= 1) {
    return {
      mode: 'none',
      direction: 0,
      distance: 0,
      exitOffsetPx: 0,
      exitDurationMs: 0,
      approachStartTop: targetScrollTop,
      approachTranslatePx: 0,
      glideDurationMs: 0,
    };
  }

  const direction: -1 | 1 = delta > 0 ? 1 : -1;
  const safeViewH = Math.max(viewHeight, 320);
  const longThreshold = Math.max(safeViewH * 1.35, 720);

  if (distance <= longThreshold) {
    const glideDurationMs = clamp(Math.round(145 + (distance / safeViewH) * 75), 150, 230);
    return {
      mode: 'glide',
      direction,
      distance,
      exitOffsetPx: 0,
      exitDurationMs: 0,
      approachStartTop: currentScrollTop,
      approachTranslatePx: 0,
      glideDurationMs,
    };
  }

  const approachOffset = Math.min(distance * 0.4, Math.max(safeViewH * 0.42, 180));
  const approachStartTop = Math.max(0, targetScrollTop - direction * approachOffset);
  const exitOffsetPx = clamp(Math.round(safeViewH * 0.12), 48, 88);
  const approachTranslatePx = clamp(Math.round(safeViewH * 0.045), 18, 30);

  return {
    mode: 'swoosh',
    direction,
    distance,
    exitOffsetPx,
    exitDurationMs: 90,
    approachStartTop,
    approachTranslatePx,
    glideDurationMs: 210,
  };
}

export interface RunSwooshScrollOptions {
  container: HTMLElement;
  contentEl?: HTMLElement | null;
  getTargetScrollTop: () => number;
  viewHeight: number;
  instant?: boolean;
  onSettled?: (scrollTop: number) => void;
}

/**
 * Runs a cancellable GPU-friendly scroll glide or quick swoosh jump.
 * Returns a cancel callback that stops any active frame loop and cleans styles.
 */
export function runSwooshScroll({
  container,
  contentEl,
  getTargetScrollTop,
  viewHeight,
  instant = false,
  onSettled,
}: RunSwooshScrollOptions): () => void {
  const initialTarget = Math.max(0, getTargetScrollTop());

  const resetContentStyles = () => {
    if (!contentEl) return;
    contentEl.style.transform = '';
    contentEl.style.opacity = '';
    contentEl.style.willChange = '';
  };

  if (instant) {
    resetContentStyles();
    container.scrollTop = initialTarget;
    onSettled?.(container.scrollTop);
    return () => {};
  }

  const plan = computeSwooshPlan(container.scrollTop, initialTarget, viewHeight);
  if (plan.mode === 'none') {
    resetContentStyles();
    onSettled?.(container.scrollTop);
    return () => {};
  }

  let cancelled = false;
  let rafId: number | null = null;
  let phase: 'exit' | 'glide' = plan.mode === 'swoosh' ? 'exit' : 'glide';
  let phaseStartTime: number | null = null;
  let glideStartTop = plan.approachStartTop;
  let activeDirection = plan.direction;
  let activeApproachTranslatePx = plan.approachTranslatePx;

  const cancel = () => {
    if (cancelled) return;
    cancelled = true;
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    resetContentStyles();
  };

  if (plan.mode === 'swoosh' && contentEl) {
    contentEl.style.willChange = 'transform, opacity';
  }

  const tick = (now: number) => {
    if (cancelled) return;
    if (phaseStartTime === null) {
      phaseStartTime = now;
    }

    if (phase === 'exit') {
      const elapsed = Math.max(0, now - phaseStartTime);
      const t = clamp(elapsed / plan.exitDurationMs, 0, 1);
      const eased = easeInCubic(t);
      if (contentEl) {
        const y = -activeDirection * plan.exitOffsetPx * eased;
        contentEl.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
        contentEl.style.opacity = (1 - 0.78 * eased).toFixed(3);
      }

      if (t >= 1) {
        // Teleport right outside the destination to skip hundreds of intermediate rows
        const latestTarget = Math.max(0, getTargetScrollTop());
        const latestPlan = computeSwooshPlan(container.scrollTop, latestTarget, viewHeight);
        glideStartTop = latestPlan.mode === 'swoosh' ? latestPlan.approachStartTop : latestTarget;
        if (latestPlan.mode === 'swoosh') {
          activeDirection = latestPlan.direction;
          activeApproachTranslatePx = latestPlan.approachTranslatePx;
        }
        container.scrollTop = glideStartTop;
        phase = 'glide';
        phaseStartTime = now;
        if (contentEl) {
          contentEl.style.transform = `translate3d(0, ${(activeDirection * activeApproachTranslatePx).toFixed(1)}px, 0)`;
          contentEl.style.opacity = '0.28';
        }
      }

      rafId = window.requestAnimationFrame(tick);
      return;
    }

    const elapsed = Math.max(0, now - phaseStartTime);
    const t = clamp(elapsed / plan.glideDurationMs, 0, 1);
    const eased = easeOutQuint(t);
    const latestTarget = Math.max(0, getTargetScrollTop());
    const nextScrollTop = glideStartTop + (latestTarget - glideStartTop) * eased;
    container.scrollTop = nextScrollTop;

    if (plan.mode === 'swoosh' && contentEl) {
      const settleY = activeDirection * activeApproachTranslatePx * (1 - eased);
      contentEl.style.transform =
        Math.abs(settleY) < 0.2 ? '' : `translate3d(0, ${settleY.toFixed(1)}px, 0)`;
      contentEl.style.opacity = t >= 1 ? '' : (0.28 + 0.72 * eased).toFixed(3);
    }

    if (t >= 1) {
      container.scrollTop = latestTarget;
      resetContentStyles();
      rafId = null;
      cancelled = true;
      onSettled?.(container.scrollTop);
      return;
    }

    rafId = window.requestAnimationFrame(tick);
  };

  rafId = window.requestAnimationFrame(tick);
  return cancel;
}
