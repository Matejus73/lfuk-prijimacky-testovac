import {
  memo,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type RefObject,
} from 'react';
import {
  applyEdgeLightVariables,
  computeEdgeLightGeometry,
  getDirectionalEdgeLightGeometry,
  type EdgeLightBurstTiming,
  type EdgeLightDirection,
  type EdgeLightMode,
} from '../../utils/edgeLight.ts';

export interface EdgeLightProps {
  /** 'static' keeps rim light visible; 'burst' pulses whenever `burstKey` increments. */
  mode?: EdgeLightMode;
  /** Light color (any valid CSS color string). */
  color?: string;
  /** Intensity percentage (`0` = off, `100` = normal, `200` = 2x). */
  intensity?: number;
  /** Reach in pixels from `sourceRef`, or spread scale for standalone directional lighting. */
  range?: number;
  /** Direction for standalone lighting when `sourceRef` is not set. */
  direction?: EdgeLightDirection;
  /** Optional external light source element; computes live 2D distance falloff and facing edge. */
  sourceRef?: RefObject<HTMLElement | null>;
  /** Optional target element if `<EdgeLight />` is not a direct child of the lit element. */
  targetRef?: RefObject<HTMLElement | null>;
  /** Increment to trigger a burst animation in `mode="burst"`. */
  burstKey?: number;
  /** Animation envelope: `'standard'` (smooth flash) or `'shutter'` (dip + flash). */
  burstTiming?: EdgeLightBurstTiming;
  /** Burst animation duration in milliseconds. */
  burstDurationMs?: number;
  /** Rim border thickness in pixels. */
  rimWidth?: number;
  /** Peak rim opacity percentage at 100% intensity. */
  rimAlpha?: number;
  /** Peak inner surface spill opacity percentage at 100% intensity. */
  spillAlpha?: number;
  /** Optional broadcast channel (e.g. `'copy'`) triggered by an ancestor flash class. */
  channel?: string;
  /** Optional named source override for `updateEdgeLightChannel` (`data-edge-light-source`). */
  channelSource?: string;
  /** Disables the edge light without unmounting. */
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
}

export const EdgeLight = memo(function EdgeLight({
  mode = 'static',
  color,
  intensity,
  range = 280,
  direction = 'top',
  sourceRef,
  targetRef,
  burstKey = 0,
  burstTiming = 'standard',
  burstDurationMs,
  rimWidth,
  rimAlpha,
  spillAlpha,
  channel,
  channelSource,
  disabled = false,
  className = '',
  style,
}: EdgeLightProps) {
  const layerRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const layer = layerRef.current;
    if (!layer || disabled || channel) return;
    if (mode === 'burst' && burstKey === 0) return;

    const updateGeometry = () => {
      const target = targetRef?.current ?? layer.parentElement ?? layer;
      const targetRect = target.getBoundingClientRect();
      const sourceEl = sourceRef?.current ?? null;

      if (sourceEl) {
        const sourceRect = sourceEl.getBoundingClientRect();
        const geometry = computeEdgeLightGeometry([sourceRect], targetRect, range);
        applyEdgeLightVariables(layer, {
          falloff: geometry.falloff,
          originX: geometry.originX,
          originY: geometry.originY,
          spreadX: geometry.spreadX,
          spreadY: geometry.spreadY,
        });
        return;
      }

      const geometry = getDirectionalEdgeLightGeometry(
        direction,
        targetRect.width,
        targetRect.height,
        range,
      );
      applyEdgeLightVariables(layer, {
        falloff: geometry.falloff,
        originX: geometry.originX,
        originY: geometry.originY,
        spreadX: geometry.spreadX,
        spreadY: geometry.spreadY,
      });
    };

    updateGeometry();

    if (mode !== 'static') return undefined;

    let resizeRafId: number | null = null;
    const scheduleUpdate = () => {
      if (resizeRafId !== null) return;
      resizeRafId = window.requestAnimationFrame(() => {
        resizeRafId = null;
        updateGeometry();
      });
    };

    const target = targetRef?.current ?? layer.parentElement ?? layer;
    const sourceEl = sourceRef?.current ?? null;
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleUpdate) : null;
    resizeObserver?.observe(target);
    if (sourceEl && sourceEl !== target) {
      resizeObserver?.observe(sourceEl);
    }
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    return () => {
      if (resizeRafId !== null) {
        window.cancelAnimationFrame(resizeRafId);
      }
      resizeObserver?.disconnect();
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [burstKey, channel, color, direction, disabled, intensity, mode, range, rimAlpha, rimWidth, sourceRef, spillAlpha, targetRef]);

  const modeClass = disabled
    ? 'edge-light-disabled'
    : channel
      ? ''
      : mode === 'static'
        ? 'edge-light-static'
        : burstKey > 0
          ? burstKey % 2 === 1
            ? 'edge-light-burst-a'
            : 'edge-light-burst-b'
          : '';

  const fallbackDirectional =
    !disabled && !channel && !sourceRef
      ? getDirectionalEdgeLightGeometry(direction, 0, 0, range)
      : null;

  const computedStyle: CSSProperties = {
    ...(color !== undefined ? { '--el-color': color } : {}),
    ...(intensity !== undefined ? { '--el-intensity': Math.max(0, intensity / 100) } : {}),
    ...(rimWidth !== undefined ? { '--el-rim-width': `${Math.max(0, rimWidth)}px` } : {}),
    ...(rimAlpha !== undefined ? { '--el-rim-alpha': Math.max(0, rimAlpha) } : {}),
    ...(spillAlpha !== undefined ? { '--el-spill-alpha': Math.max(0, spillAlpha) } : {}),
    ...(burstDurationMs !== undefined
      ? { '--el-burst-duration': `${Math.max(0, burstDurationMs)}ms` }
      : {}),
    ...(fallbackDirectional
      ? {
          '--el-falloff': fallbackDirectional.falloff,
          '--el-origin-x': fallbackDirectional.originX,
          '--el-origin-y': fallbackDirectional.originY,
          '--el-spread-x': fallbackDirectional.spreadX,
          '--el-spread-y': fallbackDirectional.spreadY,
        }
      : {}),
    ...style,
  } as CSSProperties;

  return (
    <span
      ref={layerRef}
      data-edge-light-channel={channel}
      data-edge-light-source={channelSource}
      data-edge-light-timing={mode === 'burst' || channel ? burstTiming : undefined}
      style={computedStyle}
      className={`edge-light-layer ${modeClass} ${className}`.trim()}
      aria-hidden="true"
    />
  );
});
