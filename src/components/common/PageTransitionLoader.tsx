import { memo, useEffect, useLayoutEffect, useState } from 'react';
import { SitoLogo } from './SitoLogo.tsx';

interface PageSuspendSignalProps {
  label?: string;
  onChange: (active: boolean, label?: string) => void;
}

/**
 * Mounted inside a React <Suspense> fallback so the real page can load behind
 * PageRevealCurtain and smoothly dissolve into view once painted.
 */
export function PageSuspendSignal({ label = 'Loading page', onChange }: PageSuspendSignalProps) {
  useLayoutEffect(() => {
    onChange(true, label);
    return () => {
      onChange(false);
    };
  }, [label, onChange]);

  return null;
}

interface PageRevealCurtainProps {
  active: boolean;
  label?: string;
}

/**
 * Overlay curtain that covers the main viewport area while a lazy page loads
 * behind it, then waits two animation frames after mount before smoothly
 * fading away to reveal the loaded page.
 */
export const PageRevealCurtain = memo(function PageRevealCurtain({
  active,
  label = 'Loading page',
}: PageRevealCurtainProps) {
  const [prevActive, setPrevActive] = useState(active);
  const [isRendered, setIsRendered] = useState(active);
  const [isLeaving, setIsLeaving] = useState(false);

  if (active !== prevActive) {
    setPrevActive(active);
    if (active) {
      setIsRendered(true);
      setIsLeaving(false);
    }
  }

  useEffect(() => {
    if (active || !isRendered) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      const id = window.requestAnimationFrame(() => {
        setIsLeaving(false);
        setIsRendered(false);
      });
      return () => window.cancelAnimationFrame(id);
    }

    let raf1 = 0;
    let raf2 = 0;
    let timer = 0;

    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setIsLeaving(true);
        timer = window.setTimeout(() => {
          setIsLeaving(false);
          setIsRendered(false);
        }, 420);
      });
    });

    return () => {
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      if (timer) window.clearTimeout(timer);
    };
  }, [active, isRendered]);

  if (!isRendered) return null;

  return (
    <div
      className={`page-reveal-curtain ${isLeaving ? 'page-reveal-curtain-leaving' : 'page-reveal-curtain-active'}`.trim()}
      role="status"
      aria-live="polite"
      aria-label={label}
      aria-hidden={isLeaving}
    >
      <div className="page-transition-loader-inner">
        <SitoLogo className="page-transition-loader-logo" ariaHidden />
        <div className="page-transition-loader-track" aria-hidden="true">
          <span className="page-transition-loader-bar" />
        </div>
      </div>
    </div>
  );
});
