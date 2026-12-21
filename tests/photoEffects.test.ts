import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDefaultPhotoTargets, type PhotoEffectSettings } from '../src/utils/debugSettings.ts';
import {
  applyPhotoPixelEffects,
  buildOutlineMaskMetrics,
  buildOutlineSvgPathFromMetrics,
  computeBinaryDistanceField,
  detectCroppedEdges,
  extractIsoContourLoops,
  hasAnyPhotoEffectsActive,
} from '../src/utils/photoEffects.ts';

function createCircleAlpha(width: number, height: number, cx: number, cy: number, radius: number) {
  const alpha = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (Math.hypot(x - cx, y - cy) <= radius) {
        alpha[y * width + x] = 255;
      }
    }
  }
  return alpha;
}

describe('photoEffects', () => {
  it('computes exact Euclidean distance transform and iso-contour loops', () => {
    const w = 31;
    const h = 31;
    const mask = new Uint8Array(w * h);
    mask[15 * w + 15] = 1;

    const field = computeBinaryDistanceField(mask, w, h);
    assert.equal(field[15 * w + 15], 0);
    assert.equal(field[15 * w + 18], 3);
    assert.ok(Math.abs(field[18 * w + 19] - 5) < 1e-4);

    const loops = extractIsoContourLoops(field, w, h, 6);
    assert.equal(loops.length, 1);
    assert.ok(loops[0].length > 16);
  });

  it('builds scissor-cut polygonal outline at smoothness=0 without cutting into the shape', () => {
    const cx = 100;
    const cy = 100;
    const radius = 38;
    const outlinePx = 10;
    const alpha = createCircleAlpha(200, 200, cx, cy, radius);
    const metrics = buildOutlineMaskMetrics(alpha, 200, 200);

    const emptyPath = buildOutlineSvgPathFromMetrics(metrics, 0, 0.5);
    assert.equal(emptyPath, '');

    const scissorPath = buildOutlineSvgPathFromMetrics(metrics, outlinePx, 0);
    assert.ok(scissorPath.startsWith('M'));
    assert.ok(scissorPath.includes('L'));
    assert.ok(!scissorPath.includes('Q'));

    // Every scissor vertex and every segment midpoint must stay cleanly outside the circle
    const vertices = [...scissorPath.matchAll(/[ML](-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g)].map(
      (m) => ({ x: Number(m[1]), y: Number(m[2]) }),
    );
    assert.ok(vertices.length >= 8);
    for (let i = 0; i < vertices.length; i += 1) {
      const a = vertices[i];
      const b = vertices[(i + 1) % vertices.length];
      assert.ok(Math.hypot(a.x - cx, a.y - cy) >= radius + outlinePx * 0.6);
      const midX = (a.x + b.x) * 0.5;
      const midY = (a.y + b.y) * 0.5;
      assert.ok(
        Math.hypot(midX - cx, midY - cy) >= radius + outlinePx * 0.55,
        `Segment midpoint (${midX}, ${midY}) intruded too close to circle`,
      );
    }

    const midSmoothPath = buildOutlineSvgPathFromMetrics(metrics, outlinePx, 0.3);
    assert.ok(midSmoothPath.includes('L'));
    assert.ok(midSmoothPath.includes('Q'));

    const smoothPath = buildOutlineSvgPathFromMetrics(metrics, outlinePx, 1);
    assert.ok(smoothPath.startsWith('M'));
    assert.ok(smoothPath.includes('Q'));
    assert.ok(!smoothPath.includes('L'));

    const smoothCurveCount = (smoothPath.match(/Q/g) ?? []).length;
    assert.ok(vertices.length < smoothCurveCount);
  });

  it('detects cropped border edges and clips expanded outline cleanly along cropped borders', () => {
    const w = 100;
    const h = 100;
    const alpha = new Uint8Array(w * h);
    // Solid block touching left (x=0) and bottom (y=h-1) borders heavily (>8%)
    for (let y = 50; y < h; y += 1) {
      for (let x = 0; x < 45; x += 1) {
        alpha[y * w + x] = 255;
      }
    }

    const cropped = detectCroppedEdges(alpha, w, h);
    assert.equal(cropped.left, true);
    assert.equal(cropped.bottom, true);
    assert.equal(cropped.top, false);
    assert.equal(cropped.right, false);

    const metrics = buildOutlineMaskMetrics(alpha, w, h);
    const path = buildOutlineSvgPathFromMetrics(metrics, 10, 0);
    const coords = [...path.matchAll(/[ML](-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g)].map((m) => ({
      x: Number(m[1]),
      y: Number(m[2]),
    }));
    assert.ok(coords.length > 3);
    assert.ok(coords.every((pt) => pt.x >= 0 && pt.y <= h));
    assert.ok(coords.some((pt) => pt.x === 0));
    assert.ok(coords.some((pt) => pt.y === h));
  });

  it('applies grayscale, cel-shade, comic dots, and print dots cleanly (sparse on white, scaled by printSize)', () => {
    const w = 32;
    const h = 32;
    const src = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const idx = (y * w + x) * 4;
        if (x === 0 && y === 0) {
          src[idx] = 123;
          src[idx + 1] = 200;
          src[idx + 2] = 50;
          src[idx + 3] = 0;
        } else {
          src[idx] = Math.round((x / (w - 1)) * 220 + 20);
          src[idx + 1] = Math.round((y / (h - 1)) * 180 + 30);
          src[idx + 2] = 110;
          src[idx + 3] = 255;
        }
      }
    }

    // 1. Identity passthrough
    const identityDst = new Uint8ClampedArray(src.length);
    applyPhotoPixelEffects(src, identityDst, w, h, {
      grayscale: 0,
      celShade: 0,
      comic: 0,
      print: 0,
    });
    assert.deepEqual(identityDst, src);

    // 2. Full grayscale makes R=G=B and clears transparent RGB
    const grayDst = new Uint8ClampedArray(src.length);
    applyPhotoPixelEffects(src, grayDst, w, h, {
      grayscale: 1,
      celShade: 0,
      comic: 0,
      print: 0,
    });
    assert.equal(grayDst[3], 0);
    for (let i = 1; i < w * h; i += 1) {
      const idx = i * 4;
      assert.equal(grayDst[idx], grayDst[idx + 1]);
      assert.equal(grayDst[idx + 1], grayDst[idx + 2]);
      assert.equal(grayDst[idx + 3], 255);
    }

    // 3. Cel-shade alters tonal distribution
    const celDst = new Uint8ClampedArray(src.length);
    applyPhotoPixelEffects(src, celDst, w, h, {
      grayscale: 0,
      celShade: 1,
      comic: 0,
      print: 0,
    });
    assert.equal(celDst[3], 0);
    let celDiffs = 0;
    for (let i = 4; i < src.length; i += 4) {
      if (celDst[i] !== src[i] || celDst[i + 1] !== src[i + 1] || celDst[i + 2] !== src[i + 2]) {
        celDiffs += 1;
      }
    }
    assert.ok(celDiffs > 100);

    // 4. Comic halftone darkens a uniform dark swatch with spatial dot variation
    const uniformDark = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i += 1) {
      uniformDark[i * 4] = 90;
      uniformDark[i * 4 + 1] = 80;
      uniformDark[i * 4 + 2] = 75;
      uniformDark[i * 4 + 3] = 255;
    }
    const comicDst = new Uint8ClampedArray(uniformDark.length);
    applyPhotoPixelEffects(uniformDark, comicDst, w, h, {
      grayscale: 0,
      celShade: 0,
      comic: 1,
      print: 0,
    });
    const comicLums = new Set<number>();
    let darkerThanOriginal = 0;
    for (let i = 0; i < w * h; i += 1) {
      comicLums.add(comicDst[i * 4]);
      if (comicDst[i * 4] < uniformDark[i * 4]) {
        darkerThanOriginal += 1;
      }
    }
    assert.ok(comicLums.size > 3);
    assert.ok(darkerThanOriginal > 0);

    // 5. Print CMYK dots introduce colorful channel variation on a midtone swatch
    const printSmallDst = new Uint8ClampedArray(uniformDark.length);
    applyPhotoPixelEffects(uniformDark, printSmallDst, w, h, {
      grayscale: 0,
      celShade: 0,
      comic: 0,
      print: 1,
      printSize: 1.0,
    });
    const printLargeDst = new Uint8ClampedArray(uniformDark.length);
    applyPhotoPixelEffects(uniformDark, printLargeDst, w, h, {
      grayscale: 0,
      celShade: 0,
      comic: 0,
      print: 1,
      printSize: 2.5,
    });
    const printR = new Set<number>();
    let hasChannelSeparation = false;
    let printSizeDiffs = 0;
    for (let i = 0; i < w * h; i += 1) {
      const r = printSmallDst[i * 4];
      const g = printSmallDst[i * 4 + 1];
      const b = printSmallDst[i * 4 + 2];
      printR.add(r);
      if (r !== g || g !== b) {
        hasChannelSeparation = true;
      }
      if (
        printSmallDst[i * 4] !== printLargeDst[i * 4] ||
        printSmallDst[i * 4 + 1] !== printLargeDst[i * 4 + 1]
      ) {
        printSizeDiffs += 1;
      }
    }
    assert.ok(printR.size > 3);
    assert.equal(hasChannelSeparation, true);
    assert.ok(printSizeDiffs > w * h * 0.5);

    // 6. Print effect stays nearly dot-free on white/near-white surfaces
    const nearWhite = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i += 1) {
      nearWhite[i * 4] = 242;
      nearWhite[i * 4 + 1] = 242;
      nearWhite[i * 4 + 2] = 240;
      nearWhite[i * 4 + 3] = 255;
    }
    const nearWhitePrintDst = new Uint8ClampedArray(nearWhite.length);
    applyPhotoPixelEffects(nearWhite, nearWhitePrintDst, w, h, {
      grayscale: 0,
      celShade: 0,
      comic: 0,
      print: 1,
      printSize: 1.5,
    });
    let maxWhiteDelta = 0;
    for (let i = 0; i < w * h; i += 1) {
      const idx = i * 4;
      const d = Math.max(
        Math.abs(nearWhitePrintDst[idx] - nearWhite[idx]),
        Math.abs(nearWhitePrintDst[idx + 1] - nearWhite[idx + 1]),
        Math.abs(nearWhitePrintDst[idx + 2] - nearWhite[idx + 2]),
      );
      if (d > maxWhiteDelta) maxWhiteDelta = d;
    }
    assert.ok(maxWhiteDelta <= 6, `Expected near-white dot delta <= 6, got ${maxWhiteDelta}`);
  });

  it('checks hasAnyPhotoEffectsActive accurately across targets and skipOutline', () => {
    const base: PhotoEffectSettings = {
      theme: 'dark',
      outline: 0,
      outlineSmoothness: 0.5,
      outlineColor: '#e8e4da',
      heroOutlineColor: '#e8e4da',
      lightHeroOutlineColor: '#ffffff',
      grayscale: 0,
      celShade: 0,
      comic: 0,
      print: 0,
      printSize: 1,
      targets: createDefaultPhotoTargets(),
    };

    assert.equal(hasAnyPhotoEffectsActive(base, true), false);
    assert.equal(hasAnyPhotoEffectsActive({ ...base, outline: 8 }, false), false);
    assert.equal(hasAnyPhotoEffectsActive({ ...base, outline: 8 }, true), true);
    assert.equal(hasAnyPhotoEffectsActive({ ...base, outline: 8 }, true, true), false);
    assert.equal(hasAnyPhotoEffectsActive({ ...base, outline: 8, comic: 0.5 }, true, true), true);
  });
});
