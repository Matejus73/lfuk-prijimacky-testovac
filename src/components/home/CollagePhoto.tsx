import { memo, useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import {
  DEBUG_SETTINGS_APPLIED_EVENT,
  getAppliedPhotoEffects,
  type DebugSettingsAppliedDetail,
  type PhotoEffectSettings,
  type PhotoEffectTargetId,
} from '../../utils/debugSettings.ts';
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
}

const HERO_PHOTO_TARGETS = new Set<PhotoEffectTargetId>([
  'heroPointer',
  'heroHolder',
  'heroHand',
  'logoSifter',
]);

function isSamePhotoEffects(a: PhotoEffectSettings, b: PhotoEffectSettings): boolean {
  if (
    a.theme !== b.theme ||
    a.outline !== b.outline ||
    a.outlineSmoothness !== b.outlineSmoothness ||
    a.outlineColor !== b.outlineColor ||
    a.heroOutlineColor !== b.heroOutlineColor ||
    a.lightHeroOutlineColor !== b.lightHeroOutlineColor ||
    a.grayscale !== b.grayscale ||
    a.celShade !== b.celShade ||
    a.comic !== b.comic ||
    a.print !== b.print ||
    a.printSize !== b.printSize
  ) {
    return false;
  }
  const keys = Object.keys(a.targets) as PhotoEffectTargetId[];
  for (const key of keys) {
    if (a.targets[key] !== b.targets[key]) return false;
  }
  return true;
}

function measureUnrotatedWidth(el: Element | null): number {
  if (!el) return 0;
  if (el instanceof HTMLElement && el.offsetWidth > 8) {
    return el.offsetWidth;
  }
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    const cssWidth = Number.parseFloat(window.getComputedStyle(el).width);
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
}: CollagePhotoProps) {
  const isHeroTarget = HERO_PHOTO_TARGETS.has(targetId);
  const clipId = useId();
  const elementRef = useRef<HTMLImageElement | SVGSVGElement | null>(null);
  const [effects, setEffects] = useState<PhotoEffectSettings>(() => getAppliedPhotoEffects());
  const [rendered, setRendered] = useState<RenderedCutoutResult | null>(null);
  const [isImgLoaded, setIsImgLoaded] = useState(false);
  const [isNearViewport, setIsNearViewport] = useState<boolean>(
    () => isHeroTarget || typeof IntersectionObserver === 'undefined',
  );

  useEffect(() => {
    const handleApplied = (event: Event) => {
      const detail = (event as CustomEvent<DebugSettingsAppliedDetail>).detail;
      if (detail?.photoEffects) {
        setEffects((prev) =>
          isSamePhotoEffects(prev, detail.photoEffects) ? prev : detail.photoEffects,
        );
      }
    };
    window.addEventListener(DEBUG_SETTINGS_APPLIED_EVENT, handleApplied);
    return () => {
      window.removeEventListener(DEBUG_SETTINGS_APPLIED_EVENT, handleApplied);
    };
  }, []);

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

  useEffect(() => {
    if (!isActive || !isNearViewport) {
      return;
    }

    let cancelled = false;
    let rafId = 0;

    rafId = window.requestAnimationFrame(() => {
      const displayWidth = measureUnrotatedWidth(elementRef.current);

      renderCutoutEffects(src, effects, displayWidth, skipOutline)
        .then((result) => {
          if (!cancelled) {
            setRendered(result);
          }
        })
        .catch(() => {
          // Fallback to original image cleanly on decode error
        });
    });

    return () => {
      cancelled = true;
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [effects, isActive, isNearViewport, skipOutline, src]);

  if (!isActive || !rendered) {
    return (
      <img
        ref={(node) => {
          elementRef.current = node;
          if (node && node.complete && node.naturalWidth > 0 && !isImgLoaded) {
            setIsImgLoaded(true);
          }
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
        onLoad={() => setIsImgLoaded(true)}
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
