import {
  memo,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import {
  getAppliedPhotoEffects,
  subscribeDebugSettingsApplied,
  type PhotoEffectTargetId,
} from '../../utils/debugSettingsCore.ts';
import {
  hasAnyPhotoEffectsActive,
  renderCutoutEffects,
  type RenderedCutoutResult,
} from '../../utils/photoEffects.ts';

export interface OutlineClipRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface CollagePhotoProps {
  targetId: PhotoEffectTargetId;
  src: string;
  alt: string;
  className?: string;
  style?: CSSProperties;
  ariaHidden?: boolean;
  draggable?: boolean;
  skipOutline?: boolean;
  outlineClip?: OutlineClipRect;
  fetchPriority?: 'high' | 'low';
}

const HERO_PHOTO_TARGETS = new Set<PhotoEffectTargetId>([
  'heroPointer',
  'heroHolder',
  'heroHand',
  'logoSifter',
]);

function measureUnrotatedWidth(el: Element | null): number {
  if (!el) return 0;
  if (el instanceof HTMLElement && el.offsetParent === null) {
    return 0;
  }
  if (el instanceof HTMLElement && el.offsetWidth > 8) {
    return el.offsetWidth;
  }
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    const computed = window.getComputedStyle(el);
    if (computed.display === 'none' || computed.visibility === 'hidden') {
      return 0;
    }
    const cssWidth = Number.parseFloat(computed.width);
    if (Number.isFinite(cssWidth) && cssWidth > 8) {
      return cssWidth;
    }
  }
  const rect = el.getBoundingClientRect();
  return rect && rect.width > 8 ? rect.width : 0;
}

export const CollagePhoto = memo(function CollagePhoto({
  targetId,
  src,
  alt,
  className,
  style,
  ariaHidden,
  draggable = false,
  skipOutline = false,
  outlineClip,
  fetchPriority,
}: CollagePhotoProps) {
  const isHeroTarget = HERO_PHOTO_TARGETS.has(targetId);
  const clipId = useId();
  const elementRef = useRef<HTMLImageElement | SVGSVGElement | null>(null);
  const effects = useSyncExternalStore(
    subscribeDebugSettingsApplied,
    getAppliedPhotoEffects,
    getAppliedPhotoEffects,
  );
  const [renderedState, setRenderedState] = useState<{
    src: string;
    result: RenderedCutoutResult;
  } | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [measuredWidth, setMeasuredWidth] = useState<number>(0);
  const [isNearViewport, setIsNearViewport] = useState<boolean>(
    () => isHeroTarget || typeof IntersectionObserver === 'undefined',
  );

  const isImgLoaded = loadedSrc === src;
  const rendered = renderedState?.src === src ? renderedState.result : null;

  useEffect(() => {
    const node = elementRef.current;
    if (node instanceof HTMLImageElement && node.complete && node.naturalWidth > 0) {
      setLoadedSrc(src);
    }
  }, [src]);

  const targetEnabled = effects.targets[targetId];
  const isActive = hasAnyPhotoEffectsActive(effects, targetEnabled, skipOutline);

  useEffect(() => {
    if (isNearViewport || !isActive) return;
    const node = elementRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setIsNearViewport(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsNearViewport(true);
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin: '450px 0px' },
    );
    observer.observe(node);

    return () => {
      observer.disconnect();
    };
  }, [isActive, isNearViewport]);

  const hasRendered = rendered !== null;

  // Observe layout width so hidden elements (e.g. hero doctors on mobile) are skipped
  // and resizes across breakpoints re-measure cleanly.
  useEffect(() => {
    if (!isActive || !isNearViewport) return;
    const node = elementRef.current;
    if (!node) return;

    const updateWidth = () => {
      const nextWidth = Math.round(measureUnrotatedWidth(node));
      setMeasuredWidth((prev) => (Math.abs(prev - nextWidth) > 2 ? nextWidth : prev));
    };

    updateWidth();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateWidth);
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [hasRendered, isActive, isImgLoaded, isNearViewport, src]);

  useEffect(() => {
    if (!isActive || !isNearViewport || measuredWidth <= 8) {
      return;
    }

    let cancelled = false;
    const rafId = window.requestAnimationFrame(() => {
      const displayWidth = measureUnrotatedWidth(elementRef.current);
      if (displayWidth <= 8) return;

      renderCutoutEffects(src, effects, displayWidth, skipOutline)
        .then((result) => {
          if (!cancelled) {
            setRenderedState({ src, result });
          }
        })
        .catch(() => {
          // Fallback to original image cleanly on decode error
        });
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [effects, isActive, isNearViewport, measuredWidth, skipOutline, src]);

  if (!isActive || !rendered) {
    return (
      <img
        ref={(node) => {
          elementRef.current = node;
        }}
        src={src}
        alt={alt}
        className={`${className ?? ''} media-fade-img ${
          isImgLoaded ? 'media-fade-img-loaded' : ''
        }`.trim()}
        style={style}
        aria-hidden={ariaHidden}
        draggable={draggable}
        loading={isHeroTarget ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={fetchPriority}
        onLoad={() => setLoadedSrc(src)}
      />
    );
  }

  const { naturalWidth, naturalHeight, outlinePath, imageHref } = rendered;

  return (
    <svg
      ref={(node) => {
        elementRef.current = node;
      }}
      viewBox={`0 0 ${naturalWidth} ${naturalHeight}`}
      width={naturalWidth}
      height={naturalHeight}
      overflow="visible"
      className={`${className ?? ''} media-fade-img media-fade-img-loaded`.trim()}
      style={style}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : (ariaHidden ?? true)}
    >
      {outlinePath && outlineClip && (
        <defs>
          <clipPath id={clipId}>
            <rect
              x={outlineClip.x}
              y={outlineClip.y}
              width={outlineClip.width}
              height={outlineClip.height}
            />
          </clipPath>
        </defs>
      )}
      {outlinePath && (
        <path
          d={outlinePath}
          fill={
            HERO_PHOTO_TARGETS.has(targetId)
              ? effects.theme === 'light'
                ? effects.lightHeroOutlineColor
                : effects.heroOutlineColor
              : effects.outlineColor
          }
          fillRule="evenodd"
          clipPath={outlineClip ? `url(#${clipId})` : undefined}
        />
      )}
      <image
        href={imageHref}
        x={0}
        y={0}
        width={naturalWidth}
        height={naturalHeight}
        preserveAspectRatio="none"
      />
    </svg>
  );
});
