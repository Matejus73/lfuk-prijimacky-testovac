export type EdgeLightMode = 'static' | 'burst';
export type EdgeLightBurstTiming = 'standard' | 'shutter';

export type EdgeLightDirection =
  | 'top'
  | 'bottom'
  | 'left'
  | 'right'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'all'
  | number;

export interface EdgeLightRectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface EdgeLightGeometry {
  distance: number;
  falloff: number;
  originX: string;
  originY: string;
  spreadX: string;
  spreadY: string;
}

export interface EdgeLightCssVariables {
  color?: string;
  intensity?: number;
  falloff?: number;
  originX?: string;
  originY?: string;
  spreadX?: string;
  spreadY?: string;
  rimWidth?: number;
  rimAlpha?: number;
  spillAlpha?: number;
  burstDurationMs?: number;
}

export interface UpdateEdgeLightChannelOptions {
  /** Base range in pixels; falls back to CSS `--copy-edge-range` / 320px if omitted. */
  rangePx?: number;
  /** Optional color override applied to every receiver in the channel. */
  color?: string;
  /** Optional intensity percentage (0-200) override applied to every receiver. */
  intensity?: number;
  /** Optional named source overrides keyed by `data-edge-light-source` value. */
  namedSources?: Record<string, HTMLElement[]>;
  /** Scope container (defaults to `document`). */
  root?: ParentNode;
}

const DIRECTION_ANGLES: Record<Exclude<EdgeLightDirection, 'all' | number>, number> = {
  top: 0,
  'top-right': 45,
  right: 90,
  'bottom-right': 135,
  bottom: 180,
  'bottom-left': 225,
  left: 270,
  'top-left': 315,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundCss(value: number): number {
  return Math.round(value * 100) / 100;
}

function computeSpreadAxes(
  ux: number,
  uy: number,
  width: number,
  height: number,
  rangePx: number,
): { spreadX: number; spreadY: number } {
  const safeWidth = Math.max(width, 1);
  const safeHeight = Math.max(height, 1);
  const safeRange = Math.max(rangePx, 0);
  const absUx = Math.abs(ux);
  const absUy = Math.abs(uy);

  const shallowX = clamp(
    Math.min(safeWidth * 0.58, safeRange * 0.24),
    12,
    Math.max(18, safeWidth * 0.72),
  );
  const shallowY = clamp(
    Math.min(safeHeight * 0.64, safeRange * 0.24),
    12,
    Math.max(18, safeHeight * 0.72),
  );
  const wideX = clamp(
    Math.max(safeWidth * 0.75, safeRange * 0.45),
    40,
    Math.max(120, safeWidth * 1.15),
  );
  const wideY = clamp(
    Math.max(safeHeight * 0.85, safeRange * 0.45),
    40,
    Math.max(120, safeHeight * 1.15),
  );

  return {
    spreadX: shallowX * absUx + wideX * (1 - absUx),
    spreadY: shallowY * absUy + wideY * (1 - absUy),
  };
}

/**
 * Computes distance-attenuated 2D edge light geometry from the nearest source
 * rectangle onto a target rectangle.
 */
export function computeEdgeLightGeometry(
  sourceRects: readonly EdgeLightRectLike[],
  targetRect: EdgeLightRectLike,
  rangePx: number,
): EdgeLightGeometry {
  if (
    sourceRects.length === 0 ||
    targetRect.width <= 0 ||
    targetRect.height <= 0 ||
    rangePx <= 0
  ) {
    return {
      distance: Number.POSITIVE_INFINITY,
      falloff: 0,
      originX: '50%',
      originY: '50%',
      spreadX: '100%',
      spreadY: '100%',
    };
  }

  let bestDistance = Number.POSITIVE_INFINITY;
  let bestAnchorX = targetRect.width / 2;
  let bestAnchorY = targetRect.height / 2;
  let bestUx = 0;
  let bestUy = -1;

  for (const src of sourceRects) {
    if (src.width <= 0 || src.height <= 0) continue;

    let tx: number;
    let sx: number;
    if (src.right < targetRect.left) {
      sx = src.right;
      tx = targetRect.left;
    } else if (src.left > targetRect.right) {
      sx = src.left;
      tx = targetRect.right;
    } else {
      const overlapLeft = Math.max(src.left, targetRect.left);
      const overlapRight = Math.min(src.right, targetRect.right);
      const midX = (overlapLeft + overlapRight) / 2;
      sx = midX;
      tx = midX;
    }

    let ty: number;
    let sy: number;
    if (src.bottom < targetRect.top) {
      sy = src.bottom;
      ty = targetRect.top;
    } else if (src.top > targetRect.bottom) {
      sy = src.top;
      ty = targetRect.bottom;
    } else {
      const overlapTop = Math.max(src.top, targetRect.top);
      const overlapBottom = Math.min(src.bottom, targetRect.bottom);
      const midY = (overlapTop + overlapBottom) / 2;
      sy = midY;
      ty = midY;
    }

    const dx = sx - tx;
    const dy = sy - ty;
    const distance = Math.hypot(dx, dy);

    let ux: number;
    let uy: number;
    let anchorX = tx - targetRect.left;
    let anchorY = ty - targetRect.top;

    if (distance > 0.001) {
      ux = dx / distance;
      uy = dy / distance;
    } else {
      const cdx = src.left + src.width / 2 - (targetRect.left + targetRect.width / 2);
      const cdy = src.top + src.height / 2 - (targetRect.top + targetRect.height / 2);
      const cLen = Math.hypot(cdx, cdy);
      if (cLen > 0.001) {
        ux = cdx / cLen;
        uy = cdy / cLen;
        const maxComp = Math.max(Math.abs(ux), Math.abs(uy), 1e-6);
        anchorX = ((ux / maxComp + 1) / 2) * targetRect.width;
        anchorY = ((uy / maxComp + 1) / 2) * targetRect.height;
      } else {
        ux = 0;
        uy = 0;
      }
    }

    if (distance < bestDistance) {
      bestDistance = distance;
      bestAnchorX = anchorX;
      bestAnchorY = anchorY;
      bestUx = ux;
      bestUy = uy;
    }
  }

  if (!Number.isFinite(bestDistance) || bestDistance >= rangePx) {
    return {
      distance: bestDistance,
      falloff: 0,
      originX: `${roundCss(clamp(bestAnchorX, 0, targetRect.width))}px`,
      originY: `${roundCss(clamp(bestAnchorY, 0, targetRect.height))}px`,
      spreadX: '48px',
      spreadY: '48px',
    };
  }

  const falloff = roundCss(Math.pow(1 - bestDistance / rangePx, 1.35));
  const { spreadX, spreadY } = computeSpreadAxes(
    bestUx,
    bestUy,
    targetRect.width,
    targetRect.height,
    rangePx,
  );

  return {
    distance: roundCss(bestDistance),
    falloff,
    originX: `${roundCss(clamp(bestAnchorX, 0, targetRect.width))}px`,
    originY: `${roundCss(clamp(bestAnchorY, 0, targetRect.height))}px`,
    spreadX: `${roundCss(spreadX)}px`,
    spreadY: `${roundCss(spreadY)}px`,
  };
}

/**
 * Computes edge light geometry from a named direction or angle in degrees
 * (`0deg` = top, `90deg` = right, `180deg` = bottom, `270deg` = left).
 */
export function getDirectionalEdgeLightGeometry(
  direction: EdgeLightDirection,
  width: number,
  height: number,
  rangePx: number,
): EdgeLightGeometry {
  if (rangePx <= 0) {
    return {
      distance: 0,
      falloff: 0,
      originX: '50%',
      originY: '50%',
      spreadX: '100%',
      spreadY: '100%',
    };
  }

  if (direction === 'all') {
    const hasSize = width > 0 && height > 0;
    const spreadScale = clamp(rangePx / 240, 0.45, 2.2);
    return {
      distance: 0,
      falloff: 1,
      originX: '50%',
      originY: '50%',
      spreadX: hasSize
        ? `${roundCss(Math.max(width * 0.85, rangePx * 0.65))}px`
        : `${roundCss(95 * spreadScale)}%`,
      spreadY: hasSize
        ? `${roundCss(Math.max(height * 0.85, rangePx * 0.65))}px`
        : `${roundCss(95 * spreadScale)}%`,
    };
  }

  const rawAngleDeg =
    typeof direction === 'number' ? direction : DIRECTION_ANGLES[direction];
  const angleDeg = Number.isFinite(rawAngleDeg) ? rawAngleDeg : 0;
  const rad = (angleDeg * Math.PI) / 180;
  const ux = Math.sin(rad);
  const uy = -Math.cos(rad);
  const maxComp = Math.max(Math.abs(ux), Math.abs(uy), 1e-6);
  const edgeX = (ux / maxComp + 1) / 2;
  const edgeY = (uy / maxComp + 1) / 2;

  if (width <= 0 || height <= 0) {
    const absUx = Math.abs(ux);
    const absUy = Math.abs(uy);
    const rangeScale = clamp(rangePx / 260, 0.4, 2);
    const pctX = (42 * absUx + 105 * (1 - absUx)) * rangeScale;
    const pctY = (42 * absUy + 105 * (1 - absUy)) * rangeScale;

    return {
      distance: 0,
      falloff: 1,
      originX: `${roundCss(edgeX * 100)}%`,
      originY: `${roundCss(edgeY * 100)}%`,
      spreadX: `${roundCss(pctX)}%`,
      spreadY: `${roundCss(pctY)}%`,
    };
  }

  const { spreadX, spreadY } = computeSpreadAxes(ux, uy, width, height, rangePx);

  return {
    distance: 0,
    falloff: 1,
    originX: `${roundCss(edgeX * width)}px`,
    originY: `${roundCss(edgeY * height)}px`,
    spreadX: `${roundCss(spreadX)}px`,
    spreadY: `${roundCss(spreadY)}px`,
  };
}

/**
 * Applies `--el-*` CSS custom properties onto an `.edge-light-layer` element.
 */
export function applyEdgeLightVariables(
  element: HTMLElement,
  vars: EdgeLightCssVariables,
): void {
  if (vars.color !== undefined) {
    element.style.setProperty('--el-color', vars.color);
  }
  if (vars.intensity !== undefined) {
    element.style.setProperty('--el-intensity', String(Math.max(0, vars.intensity / 100)));
  }
  if (vars.falloff !== undefined) {
    element.style.setProperty('--el-falloff', String(clamp(vars.falloff, 0, 1)));
  }
  if (vars.originX !== undefined) {
    element.style.setProperty('--el-origin-x', vars.originX);
  }
  if (vars.originY !== undefined) {
    element.style.setProperty('--el-origin-y', vars.originY);
  }
  if (vars.spreadX !== undefined) {
    element.style.setProperty('--el-spread-x', vars.spreadX);
  }
  if (vars.spreadY !== undefined) {
    element.style.setProperty('--el-spread-y', vars.spreadY);
  }
  if (vars.rimWidth !== undefined) {
    element.style.setProperty('--el-rim-width', `${Math.max(0, vars.rimWidth)}px`);
  }
  if (vars.rimAlpha !== undefined) {
    element.style.setProperty('--el-rim-alpha', String(Math.max(0, vars.rimAlpha)));
  }
  if (vars.spillAlpha !== undefined) {
    element.style.setProperty('--el-spill-alpha', String(Math.max(0, vars.spillAlpha)));
  }
  if (vars.burstDurationMs !== undefined) {
    element.style.setProperty('--el-burst-duration', `${Math.max(0, vars.burstDurationMs)}ms`);
  }
}

export function readRootCssNumber(varName: string, fallback: number): number {
  if (typeof document === 'undefined' || typeof getComputedStyle === 'undefined') {
    return fallback;
  }
  const raw = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Computes and updates geometry/falloff variables for all rendered `.edge-light-layer`
 * receivers subscribed to a given channel (`[data-edge-light-channel="<channel>"]`).
 * Batches all DOM geometry reads before style writes to avoid forced synchronous reflows.
 */
export function updateEdgeLightChannel(
  channel: string,
  defaultSources: HTMLElement[],
  options: UpdateEdgeLightChannelOptions = {},
): void {
  const scope = options.root ?? (typeof document !== 'undefined' ? document : null);
  if (!scope) return;

  const rangePx =
    options.rangePx ?? readRootCssNumber('--copy-edge-range', 320);

  const defaultSourceRects = defaultSources
    .map((el) => el.getBoundingClientRect())
    .filter((rect) => rect.width > 0 && rect.height > 0);

  const namedSourceRects: Record<string, DOMRect[]> = {};
  if (options.namedSources) {
    for (const [key, elements] of Object.entries(options.namedSources)) {
      namedSourceRects[key] = elements
        .map((el) => el.getBoundingClientRect())
        .filter((rect) => rect.width > 0 && rect.height > 0);
    }
  }

  const layers = scope.querySelectorAll<HTMLElement>(
    `.edge-light-layer[data-edge-light-channel="${channel}"]`,
  );

  // Read phase: measure every layer target before mutating any inline styles
  const measurements: Array<{
    layer: HTMLElement;
    targetRect: DOMRect;
    sourceKey: string | undefined;
  }> = [];

  for (const layer of layers) {
    const target = layer.parentElement ?? layer;
    measurements.push({
      layer,
      targetRect: target.getBoundingClientRect(),
      sourceKey: layer.dataset.edgeLightSource,
    });
  }

  // Write phase: apply computed edge-light CSS variables in a single pass
  for (const { layer, targetRect, sourceKey } of measurements) {
    if (targetRect.width <= 0 || targetRect.height <= 0) {
      applyEdgeLightVariables(layer, { falloff: 0 });
      continue;
    }

    const sourceRects =
      sourceKey && namedSourceRects[sourceKey]?.length
        ? namedSourceRects[sourceKey]
        : defaultSourceRects;

    const geometry = computeEdgeLightGeometry(sourceRects, targetRect, rangePx);
    applyEdgeLightVariables(layer, {
      color: options.color,
      intensity: options.intensity,
      falloff: geometry.falloff,
      originX: geometry.originX,
      originY: geometry.originY,
      spreadX: geometry.spreadX,
      spreadY: geometry.spreadY,
    });
  }
}
