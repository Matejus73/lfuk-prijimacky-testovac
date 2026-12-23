import type { PhotoEffectSettings } from './debugSettings.ts';

export interface Point2D {
  x: number;
  y: number;
}

export interface CroppedEdges {
  top: boolean;
  bottom: boolean;
  left: boolean;
  right: boolean;
}

export interface PixelEffectOptions {
  grayscale: number;
  celShade: number;
  comic: number;
  print: number;
  printSize?: number;
  dotScale?: number;
}

const COS_45 = Math.SQRT1_2;
const SIN_45 = Math.SQRT1_2;
const COS_15 = Math.cos((15 * Math.PI) / 180);
const SIN_15 = Math.sin((15 * Math.PI) / 180);
const COS_75 = Math.cos((75 * Math.PI) / 180);
const SIN_75 = Math.sin((75 * Math.PI) / 180);

const PRINT_POW_LUT = new Float32Array(256);
for (let i = 0; i < 256; i += 1) {
  PRINT_POW_LUT[i] = Math.pow(i / 255, 0.6);
}

function plateHighlight(v: number, nonWhiteWeight: number): number {
  return clamp01((v - 0.04) / 0.96) * (0.25 + 0.75 * nonWhiteWeight);
}

function screenCoverage(
  x: number,
  y: number,
  printPitch: number,
  aaPrint: number,
  angleCos: number,
  angleSin: number,
  val: number,
  ox: number,
  oy: number,
): number {
  if (val <= 0.015) return 0;
  const u = (x * angleCos + y * angleSin) / printPitch + ox;
  const v = (-x * angleSin + y * angleCos) / printPitch + oy;
  const fx = u - Math.floor(u) - 0.5;
  const fy = v - Math.floor(v) - 0.5;
  const dist = Math.sqrt(fx * fx + fy * fy);
  const lutIdx = Math.min(255, Math.max(0, Math.round(val * 255)));
  const rad = 0.64 * PRINT_POW_LUT[lutIdx];
  const cov = 1 - smoothstep(rad - aaPrint, rad + aaPrint, dist);
  const dotGain = smoothstep(0.015, 0.14, val);
  return cov * dotGain;
}

function clamp01(value: number): number {
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

function clamp255(value: number): number {
  return value <= 0 ? 0 : value >= 255 ? 255 : Math.round(value);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * 1D squared Euclidean distance transform using Felzenszwalb-Huttenlocher parabolic lower envelope.
 */
function edt1d(
  f: Float32Array,
  n: number,
  v: Int32Array,
  z: Float32Array,
  out: Float32Array,
): void {
  let k = 0;
  v[0] = 0;
  z[0] = -1e15;
  z[1] = 1e15;

  for (let q = 1; q < n; q += 1) {
    let s = 0;
    while (true) {
      const r = v[k];
      s = (f[q] + q * q - (f[r] + r * r)) / (2 * (q - r));
      if (s > z[k]) break;
      k -= 1;
      if (k < 0) {
        k = 0;
        break;
      }
    }
    k += 1;
    v[k] = q;
    z[k] = s;
    z[k + 1] = 1e15;
  }

  k = 0;
  for (let q = 0; q < n; q += 1) {
    while (z[k + 1] < q) {
      k += 1;
    }
    const dx = q - v[k];
    out[q] = dx * dx + f[v[k]];
  }
}

/**
 * Computes exact 2D Euclidean distance from foreground pixels (`mask[i] === 1`).
 */
export function computeBinaryDistanceField(
  mask: Uint8Array,
  width: number,
  height: number,
): Float32Array {
  const size = width * height;
  const distSq = new Float32Array(size);
  const INF = 1e11;

  let hasAnyForeground = false;
  for (let i = 0; i < size; i += 1) {
    if (mask[i]) {
      distSq[i] = 0;
      hasAnyForeground = true;
    } else {
      distSq[i] = INF;
    }
  }

  if (!hasAnyForeground) {
    const empty = new Float32Array(size);
    empty.fill(1e5);
    return empty;
  }

  const maxDim = Math.max(width, height);
  const f = new Float32Array(maxDim);
  const out = new Float32Array(maxDim);
  const v = new Int32Array(maxDim);
  const z = new Float32Array(maxDim + 1);

  // Transform columns
  for (let x = 0; x < width; x += 1) {
    for (let y = 0; y < height; y += 1) {
      f[y] = distSq[y * width + x];
    }
    edt1d(f, height, v, z, out);
    for (let y = 0; y < height; y += 1) {
      distSq[y * width + x] = out[y];
    }
  }

  // Transform rows
  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x += 1) {
      f[x] = distSq[rowOffset + x];
    }
    edt1d(f, width, v, z, out);
    for (let x = 0; x < width; x += 1) {
      distSq[rowOffset + x] = Math.sqrt(out[x]);
    }
  }

  return distSq;
}

/**
 * Extracts closed polygon loops at `field <= threshold` using Marching Squares.
 */
export function extractIsoContourLoops(
  field: Float32Array,
  width: number,
  height: number,
  threshold: number,
): Point2D[][] {
  if (width < 2 || height < 2) return [];

  const horizontalOffset = 0;
  const verticalOffset = width * height;

  const hEdgeId = (x: number, y: number) => horizontalOffset + y * width + x;
  const vEdgeId = (x: number, y: number) => verticalOffset + y * width + x;

  const edgePoints = new Map<number, Point2D>();
  const adjacency = new Map<number, number[]>();

  const interpEdge = (
    edgeId: number,
    x0: number,
    y0: number,
    v0: number,
    x1: number,
    y1: number,
    v1: number,
  ): number => {
    if (!edgePoints.has(edgeId)) {
      const denom = v0 - v1;
      const t = Math.abs(denom) < 1e-6 ? 0.5 : clamp01(v0 / denom);
      edgePoints.set(edgeId, {
        x: x0 + (x1 - x0) * t,
        y: y0 + (y1 - y0) * t,
      });
    }
    return edgeId;
  };

  const connect = (eA: number, eB: number) => {
    let listA = adjacency.get(eA);
    if (!listA) {
      listA = [];
      adjacency.set(eA, listA);
    }
    listA.push(eB);

    let listB = adjacency.get(eB);
    if (!listB) {
      listB = [];
      adjacency.set(eB, listB);
    }
    listB.push(eA);
  };

  for (let y = 0; y < height - 1; y += 1) {
    const row0 = y * width;
    const row1 = (y + 1) * width;
    for (let x = 0; x < width - 1; x += 1) {
      const tl = threshold - field[row0 + x];
      const tr = threshold - field[row0 + x + 1];
      const br = threshold - field[row1 + x + 1];
      const bl = threshold - field[row1 + x];

      const idx =
        (tl >= 0 ? 8 : 0) | (tr >= 0 ? 4 : 0) | (br >= 0 ? 2 : 0) | (bl >= 0 ? 1 : 0);

      if (idx === 0 || idx === 15) continue;

      const getTop = () => interpEdge(hEdgeId(x, y), x, y, tl, x + 1, y, tr);
      const getRight = () => interpEdge(vEdgeId(x + 1, y), x + 1, y, tr, x + 1, y + 1, br);
      const getBottom = () => interpEdge(hEdgeId(x, y + 1), x, y + 1, bl, x + 1, y + 1, br);
      const getLeft = () => interpEdge(vEdgeId(x, y), x, y, tl, x, y + 1, bl);

      switch (idx) {
        case 1:
        case 14:
          connect(getBottom(), getLeft());
          break;
        case 2:
        case 13:
          connect(getRight(), getBottom());
          break;
        case 3:
        case 12:
          connect(getRight(), getLeft());
          break;
        case 4:
        case 11:
          connect(getTop(), getRight());
          break;
        case 5: {
          const centerInside = (tl + tr + br + bl) * 0.25 >= 0;
          if (centerInside) {
            connect(getTop(), getLeft());
            connect(getRight(), getBottom());
          } else {
            connect(getTop(), getRight());
            connect(getBottom(), getLeft());
          }
          break;
        }
        case 6:
        case 9:
          connect(getTop(), getBottom());
          break;
        case 7:
        case 8:
          connect(getTop(), getLeft());
          break;
        case 10: {
          const centerInside = (tl + tr + br + bl) * 0.25 >= 0;
          if (centerInside) {
            connect(getTop(), getRight());
            connect(getBottom(), getLeft());
          } else {
            connect(getTop(), getLeft());
            connect(getRight(), getBottom());
          }
          break;
        }
      }
    }
  }

  const visited = new Set<number>();
  const loops: Point2D[][] = [];

  for (const startEdge of adjacency.keys()) {
    if (visited.has(startEdge)) continue;
    const startNeighbors = adjacency.get(startEdge);
    if (!startNeighbors || startNeighbors.length === 0) continue;

    const loop: Point2D[] = [];
    let current = startEdge;
    let prev = -1;

    while (!visited.has(current)) {
      visited.add(current);
      const pt = edgePoints.get(current);
      if (pt) {
        loop.push(pt);
      }
      const neighbors = adjacency.get(current);
      if (!neighbors || neighbors.length === 0) break;

      let next = -1;
      for (const candidate of neighbors) {
        if (candidate !== prev && !visited.has(candidate)) {
          next = candidate;
          break;
        }
      }
      if (next === -1) break;
      prev = current;
      current = next;
    }

    if (loop.length >= 3) {
      loops.push(loop);
    }
  }

  return loops;
}

function polygonSignedArea(points: Point2D[]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

function sampleFieldBilinear(
  field: Float32Array,
  width: number,
  height: number,
  x: number,
  y: number,
): number {
  if (x <= 0 || x >= width - 1 || y <= 0 || y >= height - 1) {
    const cx = Math.max(0, Math.min(width - 1, Math.round(x)));
    const cy = Math.max(0, Math.min(height - 1, Math.round(y)));
    return field[cy * width + cx];
  }
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const row0 = y0 * width + x0;
  const row1 = row0 + width;
  const top = field[row0] + (field[row0 + 1] - field[row0]) * fx;
  const bot = field[row1] + (field[row1 + 1] - field[row1]) * fx;
  return top + (bot - top) * fy;
}

function segmentStaysOutside(
  a: Point2D,
  b: Point2D,
  field: Float32Array,
  width: number,
  height: number,
  minDist: number,
): boolean {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len <= 0.75) return true;
  const steps = Math.max(2, Math.ceil(len / 0.65));
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const sx = a.x + (b.x - a.x) * t;
    const sy = a.y + (b.y - a.y) * t;
    if (sampleFieldBilinear(field, width, height, sx, sy) < minDist) {
      return false;
    }
  }
  return true;
}

function pointLineDistance(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-8) {
    return Math.hypot(p.x - a.x, p.y - a.y);
  }
  return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / Math.sqrt(lenSq);
}

function rdpOpen(
  points: Point2D[],
  epsilon: number,
  canSimplifySegment?: (a: Point2D, b: Point2D) => boolean,
): Point2D[] {
  if (points.length <= 2) return points;
  let maxDist = -1;
  let splitIdx = 1;
  const first = points[0];
  const last = points[points.length - 1];

  for (let i = 1; i < points.length - 1; i += 1) {
    const d = pointLineDistance(points[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      splitIdx = i;
    }
  }

  const canKeepChord =
    maxDist <= epsilon && (!canSimplifySegment || canSimplifySegment(first, last));

  if (!canKeepChord) {
    if (maxDist <= 1e-4) {
      splitIdx = Math.floor(points.length / 2);
    }
    const left = rdpOpen(points.slice(0, splitIdx + 1), epsilon, canSimplifySegment);
    const right = rdpOpen(points.slice(splitIdx), epsilon, canSimplifySegment);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

/**
 * Douglas-Peucker simplification for closed polygons, optionally constraining every chord
 * to remain outside a safety distance field so scissor cuts wrap around shapes without clipping in.
 */
export function simplifyClosedPolygon(
  points: Point2D[],
  epsilon: number,
  canSimplifySegment?: (a: Point2D, b: Point2D) => boolean,
): Point2D[] {
  if (points.length <= 4 || epsilon <= 0.1) return points;

  let idxA = 0;
  let idxB = Math.floor(points.length / 2);
  let maxPairDist = -1;
  const anchor = points[0];

  for (let i = 1; i < points.length; i += 1) {
    const d = (points[i].x - anchor.x) ** 2 + (points[i].y - anchor.y) ** 2;
    if (d > maxPairDist) {
      maxPairDist = d;
      idxB = i;
    }
  }

  let oppositeMax = -1;
  const pointB = points[idxB];
  for (let i = 0; i < points.length; i += 1) {
    const d = (points[i].x - pointB.x) ** 2 + (points[i].y - pointB.y) ** 2;
    if (d > oppositeMax) {
      oppositeMax = d;
      idxA = i;
    }
  }

  if (idxA === idxB) {
    idxA = 0;
    idxB = Math.floor(points.length / 2);
  }

  const start = Math.min(idxA, idxB);
  const end = Math.max(idxA, idxB);

  const half1 = points.slice(start, end + 1);
  const half2 = [...points.slice(end), ...points.slice(0, start + 1)];

  const simp1 = rdpOpen(half1, epsilon, canSimplifySegment);
  const simp2 = rdpOpen(half2, epsilon, canSimplifySegment);

  let merged = [...simp1.slice(0, -1), ...simp2.slice(0, -1)];
  if (merged.length < 3) return points.slice(0, 3);

  // Clean up redundant artificial seam vertices introduced at start/end split
  const seamTargets = [simp1.length - 1, 0];
  for (const rawIndex of seamTargets) {
    if (merged.length <= 3) break;
    const idx = ((rawIndex % merged.length) + merged.length) % merged.length;
    const prev = merged[(idx - 1 + merged.length) % merged.length];
    const curr = merged[idx];
    const next = merged[(idx + 1) % merged.length];
    if (
      pointLineDistance(curr, prev, next) <= epsilon * 0.55 &&
      (!canSimplifySegment || canSimplifySegment(prev, next))
    ) {
      merged = [...merged.slice(0, idx), ...merged.slice(idx + 1)];
    }
  }

  return merged.length >= 3 ? merged : points.slice(0, 3);
}

function clipPolygonHalfPlane(
  points: Point2D[],
  isInside: (p: Point2D) => boolean,
  intersect: (a: Point2D, b: Point2D) => Point2D,
): Point2D[] {
  if (points.length < 3) return [];
  const out: Point2D[] = [];
  let prev = points[points.length - 1];
  let prevIn = isInside(prev);

  for (let i = 0; i < points.length; i += 1) {
    const curr = points[i];
    const currIn = isInside(curr);

    if (currIn) {
      if (!prevIn) {
        out.push(intersect(prev, curr));
      }
      out.push(curr);
    } else if (prevIn) {
      out.push(intersect(prev, curr));
    }

    prev = curr;
    prevIn = currIn;
  }

  return out;
}

function clipPolygonToCroppedEdges(
  points: Point2D[],
  cropped: CroppedEdges,
  width: number,
  height: number,
): Point2D[] {
  let poly = points;

  if (cropped.left) {
    poly = clipPolygonHalfPlane(
      poly,
      (p) => p.x >= 0,
      (a, b) => {
        const dx = b.x - a.x;
        const t = Math.abs(dx) < 1e-6 ? 0 : (0 - a.x) / dx;
        return { x: 0, y: a.y + (b.y - a.y) * t };
      },
    );
  }
  if (cropped.right) {
    poly = clipPolygonHalfPlane(
      poly,
      (p) => p.x <= width,
      (a, b) => {
        const dx = b.x - a.x;
        const t = Math.abs(dx) < 1e-6 ? 0 : (width - a.x) / dx;
        return { x: width, y: a.y + (b.y - a.y) * t };
      },
    );
  }
  if (cropped.top) {
    poly = clipPolygonHalfPlane(
      poly,
      (p) => p.y >= 0,
      (a, b) => {
        const dy = b.y - a.y;
        const t = Math.abs(dy) < 1e-6 ? 0 : (0 - a.y) / dy;
        return { x: a.x + (b.x - a.x) * t, y: 0 };
      },
    );
  }
  if (cropped.bottom) {
    poly = clipPolygonHalfPlane(
      poly,
      (p) => p.y <= height,
      (a, b) => {
        const dy = b.y - a.y;
        const t = Math.abs(dy) < 1e-6 ? 0 : (height - a.y) / dy;
        return { x: a.x + (b.x - a.x) * t, y: height };
      },
    );
  }

  return poly;
}

function chaikinSmoothWeighted(points: Point2D[], weight: number): Point2D[] {
  if (weight <= 0.001 || points.length < 3) return points;
  const w = Math.min(0.25, Math.max(0, weight));
  const inv = 1 - w;
  const next: Point2D[] = [];
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[i];
    const p1 = points[(i + 1) % n];
    next.push({
      x: inv * p0.x + w * p1.x,
      y: inv * p0.y + w * p1.y,
    });
    next.push({
      x: w * p0.x + inv * p1.x,
      y: w * p0.y + inv * p1.y,
    });
  }
  return next;
}

function formatCoord(n: number): string {
  return (Math.round(n * 10) / 10).toString();
}

export interface OutlineBorderBounds {
  cropped: CroppedEdges;
  width: number;
  height: number;
}

export function loopsToSvgPath(
  loops: Point2D[][],
  smoothness: number,
  borderBounds?: OutlineBorderBounds,
): string {
  if (loops.length === 0) return '';
  const smooth = clamp01(smoothness);
  const parts: string[] = [];
  const cornerRatio = smooth <= 0.01 ? 0 : Math.min(0.5, (smooth / 0.55) * 0.5);
  const chaikinWeight = smooth > 0.55 ? 0.25 * ((smooth - 0.55) / 0.45) : 0;

  const isPinnedToCroppedBorder = (p: Point2D): boolean => {
    if (!borderBounds) return false;
    const { cropped, width, height } = borderBounds;
    return (
      (cropped.left && Math.abs(p.x) < 0.2) ||
      (cropped.right && Math.abs(p.x - width) < 0.2) ||
      (cropped.top && Math.abs(p.y) < 0.2) ||
      (cropped.bottom && Math.abs(p.y - height) < 0.2)
    );
  };

  for (const pts of loops) {
    if (pts.length < 3) continue;

    if (cornerRatio <= 0.005) {
      parts.push(`M${formatCoord(pts[0].x)} ${formatCoord(pts[0].y)}`);
      for (let i = 1; i < pts.length; i += 1) {
        parts.push(`L${formatCoord(pts[i].x)} ${formatCoord(pts[i].y)}`);
      }
      parts.push('Z');
    } else {
      const smoothed = chaikinWeight > 0 ? chaikinSmoothWeighted(pts, chaikinWeight) : pts;
      const n = smoothed.length;

      const cornerEntries: Array<{ start: Point2D; control: Point2D | null; end: Point2D }> = [];
      for (let i = 0; i < n; i += 1) {
        const prev = smoothed[(i - 1 + n) % n];
        const curr = smoothed[i];
        const next = smoothed[(i + 1) % n];

        if (isPinnedToCroppedBorder(curr)) {
          cornerEntries.push({ start: curr, control: null, end: curr });
        } else {
          cornerEntries.push({
            start: {
              x: curr.x + (prev.x - curr.x) * cornerRatio,
              y: curr.y + (prev.y - curr.y) * cornerRatio,
            },
            control: curr,
            end: {
              x: curr.x + (next.x - curr.x) * cornerRatio,
              y: curr.y + (next.y - curr.y) * cornerRatio,
            },
          });
        }
      }

      const first = cornerEntries[0];
      parts.push(`M${formatCoord(first.start.x)} ${formatCoord(first.start.y)}`);
      for (let i = 0; i < n; i += 1) {
        const entry = cornerEntries[i];
        const prevEntry = i > 0 ? cornerEntries[i - 1] : null;
        if (i > 0 && (cornerRatio < 0.495 || !entry.control || !prevEntry?.control)) {
          parts.push(`L${formatCoord(entry.start.x)} ${formatCoord(entry.start.y)}`);
        }
        if (entry.control) {
          parts.push(
            `Q${formatCoord(entry.control.x)} ${formatCoord(entry.control.y)} ${formatCoord(entry.end.x)} ${formatCoord(entry.end.y)}`,
          );
        }
      }
      parts.push('Z');
    }
  }

  return parts.join('');
}

export function detectCroppedEdges(
  alphaData: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): CroppedEdges {
  const threshold = 32;
  let topCount = 0;
  let bottomCount = 0;
  let leftCount = 0;
  let rightCount = 0;

  for (let x = 0; x < width; x += 1) {
    if (alphaData[x] > threshold) topCount += 1;
    if (alphaData[(height - 1) * width + x] > threshold) bottomCount += 1;
  }

  for (let y = 0; y < height; y += 1) {
    if (alphaData[y * width] > threshold) leftCount += 1;
    if (alphaData[y * width + (width - 1)] > threshold) rightCount += 1;
  }

  return {
    top: topCount > width * 0.08,
    bottom: bottomCount > width * 0.08,
    left: leftCount > height * 0.08,
    right: rightCount > height * 0.08,
  };
}

export interface OutlineMaskMetrics {
  naturalWidth: number;
  naturalHeight: number;
  maskWidth: number;
  maskHeight: number;
  padMask: number;
  scale: number;
  field: Float32Array;
  cropped: CroppedEdges;
}

export function buildOutlineMaskMetrics(
  alphaData: Uint8ClampedArray | Uint8Array,
  naturalWidth: number,
  naturalHeight: number,
  maxOutlinePx = 84,
): OutlineMaskMetrics {
  const maxMaskDim = 240;
  const maxNatDim = Math.max(naturalWidth, naturalHeight);
  const scale = maxNatDim > maxMaskDim ? maxMaskDim / maxNatDim : 1;
  const coreW = Math.max(2, Math.round(naturalWidth * scale));
  const coreH = Math.max(2, Math.round(naturalHeight * scale));
  const padMask = Math.ceil(maxOutlinePx * scale) + 8;
  const maskWidth = coreW + padMask * 2;
  const maskHeight = coreH + padMask * 2;

  const mask = new Uint8Array(maskWidth * maskHeight);
  for (let my = 0; my < coreH; my += 1) {
    const sy = Math.min(naturalHeight - 1, Math.floor((my + 0.5) / scale));
    const dstRow = (my + padMask) * maskWidth + padMask;
    const srcRow = sy * naturalWidth;
    for (let mx = 0; mx < coreW; mx += 1) {
      const sx = Math.min(naturalWidth - 1, Math.floor((mx + 0.5) / scale));
      if (alphaData[srcRow + sx] >= 64) {
        mask[dstRow + mx] = 1;
      }
    }
  }

  const field = computeBinaryDistanceField(mask, maskWidth, maskHeight);
  const cropped = detectCroppedEdges(alphaData, naturalWidth, naturalHeight);

  return {
    naturalWidth,
    naturalHeight,
    maskWidth,
    maskHeight,
    padMask,
    scale,
    field,
    cropped,
  };
}

export function buildOutlineSvgPathFromMetrics(
  metrics: OutlineMaskMetrics,
  outlinePx: number,
  outlineSmoothness: number,
): string {
  if (outlinePx <= 0.05) return '';

  const smooth = clamp01(outlineSmoothness);
  const { naturalWidth, naturalHeight, maskWidth, maskHeight, padMask, scale, field, cropped } =
    metrics;

  const outerBoost = 1 + 0.14 * (1 - smooth);
  const thresholdMask = outlinePx * outerBoost * scale;

  const rawLoops = extractIsoContourLoops(field, maskWidth, maskHeight, thresholdMask);
  if (rawLoops.length === 0) return '';

  // Ignore micro alpha pinholes/speckles when genuine larger contours exist
  const areas = rawLoops.map((loop) => Math.abs(polygonSignedArea(loop)));
  const significantLoops = rawLoops.filter((_, index) => areas[index] >= 14);
  const loopsToProcess =
    significantLoops.length > 0
      ? significantLoops
      : [rawLoops[areas.indexOf(Math.max(...areas))]];

  const scissorWeight = Math.pow(1 - smooth, 1.35);
  const maxEpsilonMask = Math.max(1.4, Math.min(7.5, thresholdMask * 1.45 + 0.9));
  const minEpsilonMask = 0.28;
  const dpEpsilonMask = minEpsilonMask + (maxEpsilonMask - minEpsilonMask) * scissorWeight;

  // Enforce every straight scissor chord to remain safely outside the cutout foreground
  const safeMinDistMask = Math.min(
    thresholdMask * 0.82,
    Math.max(0.25 * scale, outlinePx * (0.68 - 0.14 * smooth) * scale),
  );
  const canSimplifyMaskSegment =
    scissorWeight > 0.02
      ? (a: Point2D, b: Point2D) =>
          segmentStaysOutside(a, b, field, maskWidth, maskHeight, safeMinDistMask)
      : undefined;

  const naturalLoops: Point2D[][] = [];
  for (const loop of loopsToProcess) {
    const simplifiedMask = simplifyClosedPolygon(loop, dpEpsilonMask, canSimplifyMaskSegment);
    if (simplifiedMask.length < 3) continue;

    const natLoop: Point2D[] = simplifiedMask.map((pt) => ({
      x: (pt.x - padMask) / scale,
      y: (pt.y - padMask) / scale,
    }));

    const clipped = clipPolygonToCroppedEdges(natLoop, cropped, naturalWidth, naturalHeight);
    if (clipped.length >= 3) {
      naturalLoops.push(clipped);
    }
  }

  return loopsToSvgPath(naturalLoops, smooth, {
    cropped,
    width: naturalWidth,
    height: naturalHeight,
  });
}

/**
 * Applies cel-shading, grayscale, black comic halftone dots, and CMYK colorful print dots to RGBA buffers.
 */
export function applyPhotoPixelEffects(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  width: number,
  height: number,
  options: PixelEffectOptions,
): void {
  const grayscale = clamp01(options.grayscale);
  const celShade = clamp01(options.celShade);
  const comic = clamp01(options.comic);
  const print = clamp01(options.print);
  const printSize = Math.max(0.4, Math.min(3.0, options.printSize ?? 1));
  const dotScale = Math.max(0.75, options.dotScale ?? 1);

  if (grayscale <= 0 && celShade <= 0 && comic <= 0 && print <= 0) {
    dst.set(src);
    return;
  }

  const comicPitch = Math.max(4.5, Math.min(28, 5.5 * dotScale));
  const printPitch = Math.max(2.2, Math.min(68, 4.4 * dotScale * printSize));
  const aaComic = 1.15 / comicPitch;
  const aaPrint = Math.min(0.28, 1.1 / printPitch);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const a = src[idx + 3];
      if (a === 0) {
        dst[idx] = 0;
        dst[idx + 1] = 0;
        dst[idx + 2] = 0;
        dst[idx + 3] = 0;
        continue;
      }

      let r = src[idx] / 255;
      let g = src[idx + 1] / 255;
      let b = src[idx + 2] / 255;

      // 1. Cel-shading (quantized tonal bands + clean saturation boost)
      if (celShade > 0) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const bands = 4;
        const scaled = lum * bands;
        const bandIndex = Math.floor(scaled);
        const frac = scaled - bandIndex;
        const edgeWidth = 0.42 * (1 - celShade * 0.86);
        const steppedFrac = smoothstep(0.5 - edgeWidth, 0.5 + edgeWidth, frac);
        const qLum = Math.min(1, (bandIndex + steppedFrac) / bands);

        const gain = (qLum + 0.035) / (lum + 0.035);
        let cr = clamp01(r * gain);
        let cg = clamp01(g * gain);
        let cb = clamp01(b * gain);

        const satBoost = 1 + 0.16 * celShade;
        const cLum = 0.299 * cr + 0.587 * cg + 0.114 * cb;
        cr = clamp01(cLum + (cr - cLum) * satBoost);
        cg = clamp01(cLum + (cg - cLum) * satBoost);
        cb = clamp01(cLum + (cb - cLum) * satBoost);

        r = r + (cr - r) * celShade;
        g = g + (cg - g) * celShade;
        b = b + (cb - b) * celShade;
      }

      // 2. Grayscale
      if (grayscale > 0) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        r = r + (lum - r) * grayscale;
        g = g + (lum - g) * grayscale;
        b = b + (lum - b) * grayscale;
      }

      // 3. Comic effect: 45-degree black halftone shading dots
      if (comic > 0) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const darkness = clamp01((0.88 - lum) / 0.88);
        if (darkness > 0.02) {
          const u = (x * COS_45 + y * SIN_45) / comicPitch;
          const v = (-x * SIN_45 + y * COS_45) / comicPitch;
          const fx = u - Math.floor(u) - 0.5;
          const fy = v - Math.floor(v) - 0.5;
          const dist = Math.sqrt(fx * fx + fy * fy);
          const dotRadius = 0.62 * Math.sqrt(darkness) * (0.35 + 0.65 * comic);
          const dotMask = 1 - smoothstep(dotRadius - aaComic, dotRadius + aaComic, dist);
          const inkOpacity = dotMask * comic * 0.92;
          r = r * (1 - inkOpacity) + 0.06 * inkOpacity;
          g = g * (1 - inkOpacity) + 0.07 * inkOpacity;
          b = b * (1 - inkOpacity) + 0.085 * inkOpacity;
        }
      }

      // 4. Print effect: 4-angle colorful CMYK halftone rosette dots (subtractive, sparse/faint on white)
      if (print > 0) {
        const minRgb = Math.min(r, g, b);
        const maxRgb = Math.max(r, g, b);
        // Suppress print dots on white & near-white paper while preserving bright saturated colors
        const nonWhiteWeight = 1 - smoothstep(0.76, 0.96, minRgb);
        if (nonWhiteWeight > 0.005) {
          const kRaw = 1 - maxRgb;
          const invK = 1 - kRaw;
          const kPlate = clamp01((kRaw - 0.24) / 0.76) * (0.35 + 0.65 * nonWhiteWeight);
          const cRaw = invK > 0.005 ? clamp01((1 - r - kPlate * 0.65) / (1 - kPlate * 0.65)) : 0.7;
          const mRaw = invK > 0.005 ? clamp01((1 - g - kPlate * 0.65) / (1 - kPlate * 0.65)) : 0.7;
          const yRaw = invK > 0.005 ? clamp01((1 - b - kPlate * 0.65) / (1 - kPlate * 0.65)) : 0.7;

          const cPlate = plateHighlight(cRaw, nonWhiteWeight);
          const mPlate = plateHighlight(mRaw, nonWhiteWeight);
          const yPlate = plateHighlight(yRaw, nonWhiteWeight);

          const covC = screenCoverage(x, y, printPitch, aaPrint, COS_15, SIN_15, cPlate, 0.13, 0.07);
          const covM = screenCoverage(x, y, printPitch, aaPrint, COS_75, SIN_75, mPlate, 0.41, 0.29);
          const covY = screenCoverage(x, y, printPitch, aaPrint, 1, 0, yPlate, 0.23, 0.53);
          const covK = screenCoverage(x, y, printPitch, aaPrint, COS_45, SIN_45, kPlate, 0.05, 0.37);

          const paperR = 1 - 0.01 * nonWhiteWeight;
          const paperG = 1 - 0.015 * nonWhiteWeight;
          const paperB = 1 - 0.03 * nonWhiteWeight;

          const pr = paperR * (1 - covC * 0.92) * (1 - covM * 0.1) * (1 - covK * 0.92);
          const pg = paperG * (1 - covM * 0.92) * (1 - covC * 0.12) * (1 - covK * 0.92);
          const pb = paperB * (1 - covY * 0.9) * (1 - covM * 0.08) * (1 - covK * 0.92);

          const blend = print * (0.15 + 0.85 * nonWhiteWeight);
          r = r + (pr - r) * blend;
          g = g + (pg - g) * blend;
          b = b + (pb - b) * blend;
        }
      }

      dst[idx] = clamp255(r * 255);
      dst[idx + 1] = clamp255(g * 255);
      dst[idx + 2] = clamp255(b * 255);
      dst[idx + 3] = a;
    }
  }
}

export function hasAnyPhotoEffectsActive(
  effects: PhotoEffectSettings,
  targetEnabled: boolean,
  skipOutline = false,
): boolean {
  if (!targetEnabled) return false;
  return (
    (!skipOutline && effects.outline > 0.05) ||
    effects.grayscale > 0.005 ||
    effects.celShade > 0.005 ||
    effects.comic > 0.005 ||
    effects.print > 0.005
  );
}

interface CachedSourceData {
  naturalWidth: number;
  naturalHeight: number;
  workWidth: number;
  workHeight: number;
  workSrcRgba: Uint8ClampedArray;
  outlineMetrics: OutlineMaskMetrics;
}

const sourceCache = new Map<string, Promise<CachedSourceData>>();
const processedUrlCache = new Map<string, { url: string; isObjectUrl: boolean }>();
const inFlightPixelCache = new Map<string, Promise<string>>();
const outlinePathCache = new Map<string, string>();
const MAX_PROCESSED_CACHE = 48;
const MAX_OUTLINE_CACHE = 96;
let pixelJobQueue: Promise<void> = Promise.resolve();

function yieldToMainFrame(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  const sched = (window as Window & { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (typeof sched?.yield === 'function') {
    return sched.yield();
  }
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

function enqueuePixelJob<T>(job: () => Promise<T>): Promise<T> {
  const next = pixelJobQueue.then(async () => {
    await yieldToMainFrame();
    return job();
  });
  pixelJobQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function canvasToImageHref(canvas: HTMLCanvasElement): Promise<{ url: string; isObjectUrl: boolean }> {
  if (typeof canvas.toBlob === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    return new Promise((resolve) => {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve({ url: URL.createObjectURL(blob), isObjectUrl: true });
        } else {
          resolve({ url: canvas.toDataURL('image/png'), isObjectUrl: false });
        }
      }, 'image/png');
    });
  }
  return Promise.resolve({ url: canvas.toDataURL('image/png'), isObjectUrl: false });
}

async function decodeImageSource(src: string): Promise<CachedSourceData> {
  const img = new Image();
  img.decoding = 'async';

  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error(`Failed to load collage image: ${src}`));
    img.src = src;
    if (img.complete && img.naturalWidth > 0) {
      resolve();
    }
  });

  const naturalWidth = img.naturalWidth || 1;
  const naturalHeight = img.naturalHeight || 1;

  const natCanvas = document.createElement('canvas');
  natCanvas.width = naturalWidth;
  natCanvas.height = naturalHeight;
  const natCtx = natCanvas.getContext('2d');
  if (!natCtx) {
    throw new Error('2D canvas context unavailable');
  }
  natCtx.drawImage(img, 0, 0, naturalWidth, naturalHeight);
  const natPixels = natCtx.getImageData(0, 0, naturalWidth, naturalHeight).data;
  natCanvas.width = 0;
  natCanvas.height = 0;
  const alphaOnly = new Uint8Array(naturalWidth * naturalHeight);
  for (let i = 0, p = 3; i < alphaOnly.length; i += 1, p += 4) {
    alphaOnly[i] = natPixels[p];
  }
  const outlineMetrics = buildOutlineMaskMetrics(alphaOnly, naturalWidth, naturalHeight);

  const maxWorkDim = 720;
  const maxNat = Math.max(naturalWidth, naturalHeight);
  let workWidth = naturalWidth;
  let workHeight = naturalHeight;
  let workSrcRgba = natPixels;

  if (maxNat > maxWorkDim) {
    const scale = maxWorkDim / maxNat;
    workWidth = Math.max(1, Math.round(naturalWidth * scale));
    workHeight = Math.max(1, Math.round(naturalHeight * scale));
    const workCanvas = document.createElement('canvas');
    workCanvas.width = workWidth;
    workCanvas.height = workHeight;
    const workCtx = workCanvas.getContext('2d');
    if (workCtx) {
      workCtx.imageSmoothingEnabled = true;
      workCtx.imageSmoothingQuality = 'high';
      workCtx.drawImage(img, 0, 0, workWidth, workHeight);
      workSrcRgba = workCtx.getImageData(0, 0, workWidth, workHeight).data;
    }
    workCanvas.width = 0;
    workCanvas.height = 0;
  }

  return {
    naturalWidth,
    naturalHeight,
    workWidth,
    workHeight,
    workSrcRgba,
    outlineMetrics,
  };
}

export function getCachedSourceData(src: string): Promise<CachedSourceData> {
  let entry = sourceCache.get(src);
  if (!entry) {
    entry = decodeImageSource(src).catch((error) => {
      sourceCache.delete(src);
      throw error;
    });
    sourceCache.set(src, entry);
  }
  return entry;
}

export interface RenderedCutoutResult {
  naturalWidth: number;
  naturalHeight: number;
  outlinePath: string;
  imageHref: string;
}

export async function renderCutoutEffects(
  src: string,
  effects: PhotoEffectSettings,
  displayWidthHint: number,
  skipOutline = false,
): Promise<RenderedCutoutResult> {
  const data = await getCachedSourceData(src);
  const effectiveDisplayWidth = displayWidthHint > 16 ? displayWidthHint : data.workWidth;

  const outlineMult =
    displayWidthHint > 16
      ? Math.min(2.8, Math.max(1, Math.pow(data.naturalWidth / displayWidthHint, 0.65)))
      : 1;
  const effectiveOutlinePx = effects.outline * outlineMult;

  const outlineKey =
    !skipOutline && effects.outline > 0.05
      ? `${src}|o${Math.round(effectiveOutlinePx * 10)}|s${Math.round(effects.outlineSmoothness * 100)}`
      : '';

  let outlinePath = '';
  if (outlineKey) {
    const cachedOutline = outlinePathCache.get(outlineKey);
    if (cachedOutline !== undefined) {
      outlinePath = cachedOutline;
    } else {
      outlinePath = buildOutlineSvgPathFromMetrics(
        data.outlineMetrics,
        effectiveOutlinePx,
        effects.outlineSmoothness,
      );
      if (outlinePathCache.size >= MAX_OUTLINE_CACHE) {
        const oldestOutline = outlinePathCache.keys().next().value;
        if (oldestOutline !== undefined) {
          outlinePathCache.delete(oldestOutline);
        }
      }
      outlinePathCache.set(outlineKey, outlinePath);
    }
  }

  const hasPixelFx =
    effects.grayscale > 0.005 ||
    effects.celShade > 0.005 ||
    effects.comic > 0.005 ||
    effects.print > 0.005;

  if (!hasPixelFx) {
    return {
      naturalWidth: data.naturalWidth,
      naturalHeight: data.naturalHeight,
      outlinePath,
      imageHref: src,
    };
  }

  const rawDotScale = data.workWidth / effectiveDisplayWidth;
  const dotScale = Math.round(Math.max(0.75, Math.min(7, rawDotScale)) * 4) / 4;

  const cacheKey = `${src}|g${effects.grayscale.toFixed(2)}|c${effects.celShade.toFixed(2)}|k${effects.comic.toFixed(2)}|p${effects.print.toFixed(2)}|ps${effects.printSize.toFixed(2)}|d${dotScale.toFixed(2)}`;
  const cachedEntry = processedUrlCache.get(cacheKey);
  if (cachedEntry) {
    return {
      naturalWidth: data.naturalWidth,
      naturalHeight: data.naturalHeight,
      outlinePath,
      imageHref: cachedEntry.url,
    };
  }

  let pendingHref = inFlightPixelCache.get(cacheKey);
  if (!pendingHref) {
    pendingHref = enqueuePixelJob(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = data.workWidth;
      canvas.height = data.workHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        canvas.width = 0;
        canvas.height = 0;
        return src;
      }

      const outImg = ctx.createImageData(data.workWidth, data.workHeight);
      applyPhotoPixelEffects(data.workSrcRgba, outImg.data, data.workWidth, data.workHeight, {
        grayscale: effects.grayscale,
        celShade: effects.celShade,
        comic: effects.comic,
        print: effects.print,
        printSize: effects.printSize,
        dotScale,
      });
      ctx.putImageData(outImg, 0, 0);

      const generated = await canvasToImageHref(canvas);
      canvas.width = 0;
      canvas.height = 0;

      if (processedUrlCache.size >= MAX_PROCESSED_CACHE) {
        const oldestKey = processedUrlCache.keys().next().value;
        if (oldestKey !== undefined) {
          const evicted = processedUrlCache.get(oldestKey);
          processedUrlCache.delete(oldestKey);
          if (evicted?.isObjectUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
            URL.revokeObjectURL(evicted.url);
          }
        }
      }
      processedUrlCache.set(cacheKey, generated);
      return generated.url;
    }).finally(() => {
      inFlightPixelCache.delete(cacheKey);
    });
    inFlightPixelCache.set(cacheKey, pendingHref);
  }

  const href = await pendingHref;

  return {
    naturalWidth: data.naturalWidth,
    naturalHeight: data.naturalHeight,
    outlinePath,
    imageHref: href,
  };
}
