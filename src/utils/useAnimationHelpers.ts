import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefCallback,
} from 'react';

export type MotionDirection = 'next' | 'prev' | 'fade';

export interface MotionRefOptions {
  enabled?: boolean;
  variant?: 'content' | 'text';
  orderKey?: string | number;
  orderValue?: number;
}

/**
 * Keeps an element mounted during its CSS exit transition and triggers its
 * enter transition on the next animation frame after mounting.
 */
export function usePresence(
  isOpen: boolean,
  exitDelayMs = 290,
): { shouldRender: boolean; isVisible: boolean } {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isVisible, setIsVisible] = useState(isOpen);

  if (isOpen && !shouldRender) {
    setShouldRender(true);
  }
  if (!isOpen && isVisible) {
    setIsVisible(false);
  }

  useEffect(() => {
    if (isOpen) {
      const frameId = window.requestAnimationFrame(() => {
        setIsVisible(true);
      });
      return () => {
        window.cancelAnimationFrame(frameId);
      };
    }

    if (shouldRender) {
      const timerId = window.setTimeout(() => {
        setShouldRender(false);
      }, exitDelayMs);
      return () => {
        window.clearTimeout(timerId);
      };
    }
  }, [exitDelayMs, isOpen, shouldRender]);

  return { shouldRender, isVisible };
}

/**
 * Alternates `data-jump="a" | "b"` directly on attached DOM nodes inside
 * `useLayoutEffect` whenever `isCurrent` transitions from `false` to `true`,
 * re-triggering the jump keyframe before paint with zero extra React renders.
 */
export function useCurrentJumpRef<T extends HTMLElement = HTMLElement>(
  isCurrent: boolean,
): RefCallback<T> {
  const nodesRef = useRef<Set<HTMLElement>>(new Set());
  const prevRef = useRef<{ isCurrent: boolean; tick: number } | null>(null);

  const attachRef = useCallback((node: T | null) => {
    if (!node) return;
    nodesRef.current.add(node);
    return () => {
      nodesRef.current.delete(node);
    };
  }, []);

  useLayoutEffect(() => {
    if (prevRef.current === null) {
      prevRef.current = { isCurrent, tick: 0 };
      return;
    }

    const prev = prevRef.current;
    if (isCurrent === prev.isCurrent) {
      return;
    }

    const nextTick = isCurrent ? prev.tick + 1 : prev.tick;
    prevRef.current = { isCurrent, tick: nextTick };
    const nextAttr = isCurrent && nextTick > 0 ? (nextTick % 2 === 1 ? 'a' : 'b') : '';

    for (const el of nodesRef.current) {
      if (nextAttr) {
        el.setAttribute('data-jump', nextAttr);
      } else {
        el.removeAttribute('data-jump');
      }
    }
  }, [isCurrent]);

  return attachRef;
}

/**
 * Alternates `data-motion` keyframe tokens directly on attached DOM nodes in
 * `useLayoutEffect` whenever `triggerKey` changes, triggering directional
 * slides or fades before paint with zero extra React renders or render-phase
 * ref reads.
 */
export function useMotionRef<T extends HTMLElement = HTMLElement>(
  triggerKey: string | number,
  direction: MotionDirection = 'fade',
  options?: MotionRefOptions,
): RefCallback<T> {
  const enabled = options?.enabled ?? true;
  const variant = options?.variant ?? 'content';
  const orderKey = options?.orderKey;
  const orderValue = options?.orderValue;

  const nodesRef = useRef<Set<HTMLElement>>(new Set());
  const prevRef = useRef<{
    key: string | number;
    orderKey: string | number | undefined;
    orderValue: number | undefined;
    tick: number;
  } | null>(null);

  const attachRef = useCallback((node: T | null) => {
    if (!node) return;
    nodesRef.current.add(node);
    return () => {
      nodesRef.current.delete(node);
    };
  }, []);

  useLayoutEffect(() => {
    if (prevRef.current === null) {
      prevRef.current = {
        key: triggerKey,
        orderKey,
        orderValue,
        tick: 0,
      };
      return;
    }

    const prev = prevRef.current;
    if (!enabled) {
      prevRef.current = {
        key: triggerKey,
        orderKey,
        orderValue,
        tick: 0,
      };
      for (const el of nodesRef.current) {
        el.removeAttribute('data-motion');
      }
      return;
    }

    if (triggerKey === prev.key) {
      prevRef.current = {
        key: triggerKey,
        orderKey,
        orderValue,
        tick: prev.tick,
      };
      return;
    }

    const nextTick = prev.tick + 1;
    const effectiveDirection: MotionDirection =
      orderKey !== undefined &&
      orderValue !== undefined &&
      prev.orderValue !== undefined &&
      orderKey !== prev.orderKey
        ? orderValue >= prev.orderValue
          ? 'next'
          : 'prev'
        : direction;

    prevRef.current = {
      key: triggerKey,
      orderKey,
      orderValue,
      tick: nextTick,
    };

    const suffix = nextTick % 2 === 1 ? 'a' : 'b';
    const nextAttr =
      variant === 'text'
        ? `text-swap-${suffix}`
        : effectiveDirection === 'next'
          ? `slide-next-${suffix}`
          : effectiveDirection === 'prev'
            ? `slide-prev-${suffix}`
            : `fade-${suffix}`;

    for (const el of nodesRef.current) {
      el.setAttribute('data-motion', nextAttr);
    }
  }, [direction, enabled, orderKey, orderValue, triggerKey, variant]);

  return attachRef;
}

/**
 * Alternates between `-a` and `-b` GPU keyframe classes whenever `triggerKey`
 * changes. Suitable for lightweight leaf components; prefer `useMotionRef` on
 * hot-path or large container components to avoid render-phase re-renders.
 */
export function useMotionClass(
  triggerKey: string | number,
  direction: MotionDirection = 'fade',
  options?: {
    enabled?: boolean;
    variant?: 'content' | 'text';
  },
): string {
  const enabled = options?.enabled ?? true;
  const variant = options?.variant ?? 'content';
  const [motionState, setMotionState] = useState<{
    key: string | number;
    direction: MotionDirection;
    tick: number;
  }>({
    key: triggerKey,
    direction,
    tick: 0,
  });

  if (triggerKey !== motionState.key) {
    setMotionState({
      key: triggerKey,
      direction,
      tick: enabled ? motionState.tick + 1 : 0,
    });
  }

  if (!enabled || motionState.tick === 0) {
    return '';
  }

  const suffix = motionState.tick % 2 === 1 ? 'a' : 'b';
  if (variant === 'text') {
    return `motion-text-swap-${suffix}`;
  }
  if (motionState.direction === 'next') {
    return `motion-slide-next-${suffix}`;
  }
  if (motionState.direction === 'prev') {
    return `motion-slide-prev-${suffix}`;
  }
  return `motion-fade-${suffix}`;
}
