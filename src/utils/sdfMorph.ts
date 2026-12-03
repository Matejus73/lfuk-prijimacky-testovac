import {
  drawSitoTextLayout,
  SITO_FONT_CAP_HEIGHT,
  type SitoTextLayout,
} from './sitoFont.ts';

const EDT_INF = 1e12;
const ALPHA_INSIDE_THRESHOLD = 116;

export const DEFAULT_COLANDER_GRID_SIZE_UPM = 80;
export const SDF_TEXT_GRID_HEIGHT = 240;
export const SDF_TEXT_PAD_TEXELS = 18;

export interface SitoTextSdfData {
  key: string;
  width: number;
  height: number;
  aspect: number;
  capPx: number;
  solidSdf: Float32Array;
  grateSolidSdf: Float32Array;
}

export interface ColanderGridMetrics {
  gridCellsX: number;
  gridCellsY: number;
  texelsPerCell: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function smoothstepInc(lo: number, hi: number, x: number): number {
  const t = clamp01((x - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
}

function smoothMax(a: number, b: number, k: number): number {
  if (k <= 0.0001) return Math.max(a, b);
  const h = clamp01(0.5 + 0.5 * (b - a) / k);
  return a + (b - a) * h + k * h * (1 - h);
}

export function clampHoleAmount(holeAmount: number): number {
  return clamp01(Number.isFinite(holeAmount) ? holeAmount : 0);
}

export function computeColanderGridMetrics(
  sdfData: Pick<SitoTextSdfData, 'width' | 'height' | 'capPx'>,
  gridSizeUpm = DEFAULT_COLANDER_GRID_SIZE_UPM,
): ColanderGridMetrics {
  const safeGridSize = Math.max(16, Number.isFinite(gridSizeUpm) ? gridSizeUpm : DEFAULT_COLANDER_GRID_SIZE_UPM);
  const texelsPerCell = Math.max(4, sdfData.capPx * (safeGridSize / SITO_FONT_CAP_HEIGHT));
  return {
    gridCellsX: sdfData.width / texelsPerCell,
    gridCellsY: sdfData.height / texelsPerCell,
    texelsPerCell,
  };
}

export function computeCursorBoxDistance(u: number, v: number, aspect = 1.92): number {
  const clampedU = Math.max(0, Math.min(1, u));
  const clampedV = Math.max(0, Math.min(1, v));
  return Math.hypot((u - clampedU) * aspect, v - clampedV);
}

export function computeCursorHoverWeight(
  u: number,
  v: number,
  cursorU: number,
  cursorV: number,
  aspect = 1.92,
  radius = 0.46,
): number {
  const dx = (u - cursorU) * aspect;
  const dy = v - cursorV;
  const dist = Math.hypot(dx, dy);
  const inner = radius * 0.14;
  if (dist >= radius) return 0;
  if (dist <= inner) return 1;
  const t = (radius - dist) / (radius - inner);
  return t * t * (3 - 2 * t);
}

/**
 * Returns 1 during the colander/strainer state and smoothly fades to 0 when
 * solid (holeAmount <= 0.03) or dissolved (holeAmount >= 1.0).
 */
export function computeStrainerFactor(holeAmount: number): number {
  const h = clampHoleAmount(holeAmount);
  const solidFade = smoothstep(0.03, 0.22, h);
  const emptyFade = smoothstep(1.0, 0.92, h);
  return solidFade * emptyFade;
}

function fract(x: number): number {
  return x - Math.floor(x);
}

function hash21(px: number, py: number): number {
  let x = fract(px * 123.34);
  let y = fract(py * 456.21);
  const d = x * (x + 45.32) + y * (y + 45.32);
  x += d;
  y += d;
  return fract(x * y);
}

function valueNoise2d(px: number, py: number): number {
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const fx = px - ix;
  const fy = py - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash21(ix, iy);
  const b = hash21(ix + 1, iy);
  const c = hash21(ix, iy + 1);
  const d = hash21(ix + 1, iy + 1);
  const top = a + (b - a) * ux;
  const bottom = c + (d - c) * ux;
  return top + (bottom - top) * uy;
}

function fbm2d(px: number, py: number): number {
  let val = 0;
  let amp = 0.5;
  let x = px;
  let y = py;
  for (let i = 0; i < 4; i += 1) {
    val += amp * (valueNoise2d(x, y) * 2 - 1);
    x = x * 2.07 + 17.3;
    y = y * 2.07 + 31.7;
    amp *= 0.5;
  }
  return val;
}

export function sampleStrainerNoise(
  u: number,
  v: number,
  aspect = 1.92,
  roughness = 1,
): number {
  const safeRoughness = Math.max(0.1, Number.isFinite(roughness) ? roughness : 1);
  const px = (u * aspect) / safeRoughness;
  const py = v / safeRoughness;
  return 0.65 * fbm2d(px * 30, py * 30) + 0.35 * fbm2d(px * 74, py * 74);
}

export interface ColanderSdfParams {
  gridCellsX: number;
  gridCellsY: number;
  texelsPerCell: number;
  dSolidGrate?: number;
  smoothness?: number;
  sdfRandomness?: number;
  ruggedness?: number;
  roughness?: number;
  aspect?: number;
}

/**
 * Evaluates the variable-driven colander-morphed SDF distance (in texels) at
 * normalized coordinates (u, v) given a solid glyph SDF value `dSolid`
 * and normalized hole opening `holeAmount` in [0..1] (0 = solid, 1 = dissolved).
 */
export function evaluateColanderTextSdf(
  dSolid: number,
  u: number,
  v: number,
  holeAmount: number,
  params: ColanderSdfParams,
): number {
  const {
    gridCellsX,
    gridCellsY,
    texelsPerCell,
    dSolidGrate,
    smoothness = 0.22,
    sdfRandomness = 0.35,
    ruggedness = 0,
    roughness = 1,
    aspect = 1,
  } = params;

  const morphT = clampHoleAmount(holeAmount);
  const effectiveSolid =
    dSolidGrate !== undefined && dSolidGrate !== dSolid && morphT > 0.03
      ? dSolid + (dSolidGrate - dSolid) * smoothstepInc(0.03, 0.24, morphT)
      : dSolid;
  let d = effectiveSolid;

  if (morphT > 0.002) {
    const gx = u * gridCellsX;
    const gy = v * gridCellsY;
    const cellX = Math.floor(gx);
    const cellY = Math.floor(gy);
    let fx = gx - cellX - 0.5;
    let fy = gy - cellY - 0.5;

    let localMorphT = morphT;
    let stickyWave = 0.5;
    let stickyBias = 0;

    if (sdfRandomness > 0.001) {
      const jx = (hash21(cellX * 1.13 + 7.1, cellY * 1.37 + 3.7) - 0.5) * 0.1 * sdfRandomness;
      const jy = (hash21(cellX * 1.71 + 19.3, cellY * 1.19 + 11.9) - 0.5) * 0.1 * sdfRandomness;
      fx += jx;
      fy += jy;

      const cellRand = hash21(cellX * 2.31 + 5.7, cellY * 1.97 + 13.1);
      stickyWave = valueNoise2d(gx * 0.65 + 4.3, gy * 0.65 + 9.1);
      stickyBias = (cellRand * 0.55 + stickyWave * 0.45) - 0.5;
      const midEnv = 4.0 * morphT * (1.0 - morphT);
      localMorphT = clamp01(morphT - stickyBias * 0.22 * sdfRandomness * midEnv);
    }

    const holeHalf = 0.58 * Math.pow(localMorphT, 1.1);
    const cornerRatio = Math.max(0.24, Math.min(0.55, 0.28 + sdfRandomness * 0.16 * Math.max(stickyBias, 0)));
    const cornerR = holeHalf * cornerRatio;
    const innerHalf = holeHalf - cornerR;
    const qx = Math.abs(fx) - innerHalf;
    const qy = Math.abs(fy) - innerHalf;
    const outDist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
    const inDist = Math.min(Math.max(qx, qy), 0);
    const pinholeSuppress = (1.0 - smoothstepInc(0.0, 0.075, morphT)) * 120.0;
    const midEnv = 4.0 * morphT * (1.0 - morphT);
    const stickyWebOffset =
      sdfRandomness > 0.001
        ? (stickyWave - 0.48) * texelsPerCell * 0.085 * sdfRandomness * midEnv
        : 0;
    const dHole =
      (outDist + inDist - cornerR) * texelsPerCell + pinholeSuppress + stickyWebOffset;

    const erode = smoothstepInc(0.83, 1.0, morphT) * 3.8;
    const smoothFactor = Math.max(
      0,
      Math.min(1.35, smoothness + sdfRandomness * 0.14 * Math.max(stickyWave, 0)),
    );
    const smoothK =
      smoothFactor *
      texelsPerCell *
      0.52 *
      smoothstepInc(0.0, 0.14, morphT) *
      (1.0 - smoothstepInc(0.86, 1.0, morphT) * 0.65);

    d = smoothMax(effectiveSolid + erode, -dHole, smoothK);
  }

  if (ruggedness > 0.001) {
    const strainerFactor = computeStrainerFactor(morphT) * ruggedness;
    if (strainerFactor > 0.001) {
      d += sampleStrainerNoise(u, v, aspect, roughness) * (4.2 * strainerFactor);
    }
  }
  return d;
}

interface EdtScratch {
  f: Float32Array;
  d: Float32Array;
  v: Int32Array;
  z: Float32Array;
  outSq: Float32Array;
  inSq: Float32Array;
}

function createEdtScratch(width: number, height: number): EdtScratch {
  const maxDim = Math.max(width, height);
  const total = width * height;
  return {
    f: new Float32Array(maxDim),
    d: new Float32Array(maxDim),
    v: new Int32Array(maxDim),
    z: new Float32Array(maxDim + 1),
    outSq: new Float32Array(total),
    inSq: new Float32Array(total),
  };
}

let sharedEdtScratch: EdtScratch | null = null;

function getEdtScratch(width: number, height: number): EdtScratch {
  if (
    sharedEdtScratch &&
    sharedEdtScratch.outSq.length === width * height &&
    sharedEdtScratch.f.length >= Math.max(width, height)
  ) {
    return sharedEdtScratch;
  }
  sharedEdtScratch = createEdtScratch(width, height);
  return sharedEdtScratch;
}

/** 1D squared Euclidean distance transform (Felzenszwalb & Huttenlocher). */
function edt1d(
  f: Float32Array,
  n: number,
  v: Int32Array,
  z: Float32Array,
  d: Float32Array,
): void {
  let k = 0;
  v[0] = 0;
  z[0] = -EDT_INF;
  z[1] = EDT_INF;

  for (let q = 1; q < n; q += 1) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k -= 1;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k += 1;
    v[k] = q;
    z[k] = s;
    z[k + 1] = EDT_INF;
  }

  k = 0;
  for (let q = 0; q < n; q += 1) {
    while (z[k + 1] < q) {
      k += 1;
    }
    const dx = q - v[k];
    d[q] = dx * dx + f[v[k]];
  }
}

function runEdt2d(
  alphaMask: Uint8Array,
  width: number,
  height: number,
  insideIsZero: boolean,
  scratch: EdtScratch,
  target: Float32Array,
): void {
  const { f, d, v, z } = scratch;

  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x += 1) {
      const isInside = alphaMask[rowOffset + x] >= ALPHA_INSIDE_THRESHOLD;
      f[x] = (insideIsZero ? isInside : !isInside) ? 0 : EDT_INF;
    }
    edt1d(f, width, v, z, d);
    for (let x = 0; x < width; x += 1) {
      target[rowOffset + x] = d[x];
    }
  }

  for (let x = 0; x < width; x += 1) {
    for (let y = 0; y < height; y += 1) {
      f[y] = target[y * width + x];
    }
    edt1d(f, height, v, z, d);
    for (let y = 0; y < height; y += 1) {
      target[y * width + x] = d[y];
    }
  }
}

/**
 * Computes a signed Euclidean distance field in grid texels:
 * negative inside the glyph, positive outside, zero at the edge.
 */
export function computeSignedDistanceField(
  alphaMask: Uint8Array,
  width: number,
  height: number,
): Float32Array {
  const total = width * height;
  const scratch = getEdtScratch(width, height);
  runEdt2d(alphaMask, width, height, true, scratch, scratch.outSq);
  runEdt2d(alphaMask, width, height, false, scratch, scratch.inSq);

  const sdf = new Float32Array(total);
  const { outSq, inSq } = scratch;

  for (let i = 0; i < total; i += 1) {
    const outD = outSq[i];
    if (outD > 0) {
      sdf[i] = outD >= EDT_INF * 0.5 ? Math.max(width, height) : Math.sqrt(outD) - 0.5;
    } else {
      const inD = inSq[i];
      sdf[i] = inD >= EDT_INF * 0.5 ? -Math.max(width, height) : -(Math.sqrt(inD) - 0.5);
    }

    const alpha = alphaMask[i];
    if (alpha > 0 && alpha < 255 && Math.abs(sdf[i]) <= 0.75) {
      sdf[i] = 0.5 - alpha / 255;
    }
  }

  return sdf;
}

export function sampleSdfBilinear(
  sdf: Float32Array,
  width: number,
  height: number,
  u: number,
  v: number,
): number {
  const gx = Math.max(0, Math.min(width - 1, u * width - 0.5));
  const gy = Math.max(0, Math.min(height - 1, v * height - 0.5));
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const tx = gx - x0;
  const ty = gy - y0;

  const row0 = y0 * width;
  const row1 = y1 * width;
  const d00 = sdf[row0 + x0];
  const d10 = sdf[row0 + x1];
  const d01 = sdf[row1 + x0];
  const d11 = sdf[row1 + x1];

  const top = d00 + (d10 - d00) * tx;
  const bottom = d01 + (d11 - d01) * tx;
  return top + (bottom - top) * ty;
}

const textSdfCache = new Map<string, SitoTextSdfData>();
const MAX_TEXT_SDF_CACHE = 48;
let textRasterCanvas: HTMLCanvasElement | null = null;
let textRasterCtx: CanvasRenderingContext2D | null = null;

export function getOrBuildSitoTextSdf(layout: SitoTextLayout, letterSpacing = 0): SitoTextSdfData {
  const key = `${layout.text}|${Math.round(layout.weight)}|${letterSpacing.toFixed(4)}`;
  const cached = textSdfCache.get(key);
  if (cached) return cached;

  const height = SDF_TEXT_GRID_HEIGHT;
  const padY = SDF_TEXT_PAD_TEXELS;
  const padX = SDF_TEXT_PAD_TEXELS;
  const innerH = Math.max(16, height - padY * 2);
  const scale = innerH / Math.max(layout.height, 1);
  const innerW = Math.ceil(layout.width * scale);
  const width = Math.max(72, Math.min(1440, innerW + padX * 2));

  if (!textRasterCanvas) {
    textRasterCanvas = document.createElement('canvas');
  }
  textRasterCanvas.width = width;
  textRasterCanvas.height = height;
  textRasterCtx = textRasterCanvas.getContext('2d', { willReadFrequently: true });

  const alpha = new Uint8Array(width * height);
  if (textRasterCtx) {
    textRasterCtx.clearRect(0, 0, width, height);
    textRasterCtx.fillStyle = '#ffffff';
    drawSitoTextLayout(textRasterCtx, layout, width, height, padX, padY);
    const img = textRasterCtx.getImageData(0, 0, width, height).data;
    for (let i = 0; i < alpha.length; i += 1) {
      alpha[i] = img[i * 4 + 3];
    }
  }

  const solidSdf = computeSignedDistanceField(alpha, width, height);
  const hasFilledOCandidates = layout.glyphs.some(
    (glyph) => glyph.baseChar === 'O' && glyph.contours.length > 1,
  );
  let grateSolidSdf = solidSdf;
  if (hasFilledOCandidates && textRasterCtx) {
    const alphaGrate = new Uint8Array(width * height);
    textRasterCtx.clearRect(0, 0, width, height);
    textRasterCtx.fillStyle = '#ffffff';
    drawSitoTextLayout(textRasterCtx, layout, width, height, padX, padY, {
      fillOCounters: true,
    });
    const imgGrate = textRasterCtx.getImageData(0, 0, width, height).data;
    for (let i = 0; i < alphaGrate.length; i += 1) {
      alphaGrate[i] = imgGrate[i * 4 + 3];
    }
    grateSolidSdf = computeSignedDistanceField(alphaGrate, width, height);
  }
  const drawScale = Math.min((width - padX * 2) / Math.max(layout.width, 1), innerH / Math.max(layout.height, 1));
  const capPx = Math.max(16, layout.capHeight * drawScale);

  const data: SitoTextSdfData = {
    key,
    width,
    height,
    aspect: width / height,
    capPx,
    solidSdf,
    grateSolidSdf,
  };
  if (textSdfCache.size >= MAX_TEXT_SDF_CACHE) {
    const oldestKey = textSdfCache.keys().next().value;
    if (oldestKey !== undefined) textSdfCache.delete(oldestKey);
  }
  textSdfCache.set(key, data);
  return data;
}

let colorProbeCtx: CanvasRenderingContext2D | null = null;

export function resolveCssColorRgb(cssColor: string): [number, number, number] {
  if (typeof document === 'undefined') {
    return [1, 1, 1];
  }
  if (!colorProbeCtx) {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    colorProbeCtx = probe.getContext('2d', { willReadFrequently: true });
  }
  const ctx = colorProbeCtx;
  if (!ctx) return [1, 1, 1];
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillStyle = cssColor || '#ffffff';
  ctx.fillRect(0, 0, 1, 1);
  const data = ctx.getImageData(0, 0, 1, 1).data;
  return [data[0] / 255, data[1] / 255, data[2] / 255];
}
