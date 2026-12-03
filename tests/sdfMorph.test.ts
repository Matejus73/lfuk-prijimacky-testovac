import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  clampHoleAmount,
  computeColanderGridMetrics,
  computeCursorBoxDistance,
  computeCursorHoverWeight,
  computeSignedDistanceField,
  computeStrainerFactor,
  DEFAULT_COLANDER_GRID_SIZE_UPM,
  evaluateColanderTextSdf,
  sampleSdfBilinear,
  sampleStrainerNoise,
} from '../src/utils/sdfMorph.ts';

describe('variable-driven sdfMorph', () => {
  it('clamps continuous hole amounts to [0..1] and scales grid pitch by gridSize UPM', () => {
    assert.equal(clampHoleAmount(-0.4), 0);
    assert.equal(clampHoleAmount(0.62), 0.62);
    assert.equal(clampHoleAmount(1.5), 1);
    assert.equal(clampHoleAmount(Number.NaN), 0);

    const fineGrid = computeColanderGridMetrics({ width: 480, height: 240, capPx: 204 }, 56);
    const defaultGrid = computeColanderGridMetrics(
      { width: 480, height: 240, capPx: 204 },
      DEFAULT_COLANDER_GRID_SIZE_UPM,
    );
    const coarseGrid = computeColanderGridMetrics({ width: 480, height: 240, capPx: 204 }, 120);

    assert.ok(fineGrid.texelsPerCell < defaultGrid.texelsPerCell);
    assert.ok(defaultGrid.texelsPerCell < coarseGrid.texelsPerCell);
    assert.ok(fineGrid.gridCellsX > coarseGrid.gridCellsX);
  });

  it('computes accurate Euclidean signed distances', () => {
    const w = 16;
    const h = 16;
    const mask = new Uint8Array(w * h);
    for (let y = 5; y <= 10; y += 1) {
      for (let x = 5; x <= 10; x += 1) {
        mask[y * w + x] = 255;
      }
    }

    const sdf = computeSignedDistanceField(mask, w, h);
    // Center of filled square should be strictly negative
    assert.ok(sdf[7 * w + 7] < -2.0);
    // Exterior corner should be strictly positive
    assert.ok(sdf[0] > 4.0);
    // Adjacent pixels across the boundary should straddle zero cleanly
    assert.ok(sdf[5 * w + 4] > 0 && sdf[5 * w + 5] < 0);

    // Bilinear sampling at the vertical edge midpoint (x=5.0) sits near 0
    const edgeSample = sampleSdfBilinear(sdf, w, h, 5 / w, 7.5 / h);
    assert.ok(Math.abs(edgeSample) < 0.25);
  });

  it('computes circular aspect-corrected cursor hover falloff weights including proximity outside canvas', () => {
    assert.equal(computeCursorHoverWeight(0.5, 0.5, 0.5, 0.5), 1);
    assert.equal(computeCursorHoverWeight(0.0, 0.0, 0.9, 0.9), 0);
    const mid = computeCursorHoverWeight(0.62, 0.5, 0.5, 0.5);
    assert.ok(mid > 0 && mid < 1);

    // Cursor outside the canvas edge (u = -0.1) still activates hover and weights nearby letters when within radius
    assert.equal(computeCursorBoxDistance(0.5, 0.5, 2.0), 0);
    const nearOutsideDist = computeCursorBoxDistance(-0.1, 0.5, 2.0);
    assert.ok(Math.abs(nearOutsideDist - 0.2) < 1e-6);
    assert.ok(nearOutsideDist < 0.46);
    const nearEdgeWeight = computeCursorHoverWeight(0.05, 0.5, -0.1, 0.5, 2.0, 0.46);
    assert.ok(nearEdgeWeight > 0 && nearEdgeWeight < 1);

    // Cursor farther than radius outside canvas does not activate
    const farOutsideDist = computeCursorBoxDistance(-0.3, 0.5, 2.0);
    assert.ok(farOutsideDist > 0.46);
  });

  it('activates strainer ruggedness only when holes are open and samples bounded FBM noise', () => {
    assert.equal(computeStrainerFactor(0), 0);
    assert.equal(computeStrainerFactor(1), 0);
    assert.equal(computeStrainerFactor(0.62), 1);
    assert.ok(computeStrainerFactor(0.12) > 0 && computeStrainerFactor(0.12) < 1);

    for (let i = 0; i < 25; i += 1) {
      const n = sampleStrainerNoise(i / 25, (i * 0.37) % 1);
      assert.ok(n >= -1 && n <= 1);
    }

    const aspect = 1595 / 880;
    const coarse = sampleStrainerNoise(0.6, 0.4, aspect, 2.0);
    const scaledBase = sampleStrainerNoise(0.3, 0.2, aspect, 1.0);
    assert.ok(Math.abs(coarse - scaledBase) < 1e-12);
  });

  it('evaluates variable colander SDF, smoothness fillets, and SDF grate randomness', () => {
    const dSolid = -6.0;
    const gridCellsX = 10;
    const gridCellsY = 10;
    const texelsPerCell = 24;
    const uHoleCenter = 0.55;
    const vHoleCenter = 0.55;

    // Solid rest state (holeAmount=0) returns exact base glyph SDF
    assert.equal(
      evaluateColanderTextSdf(dSolid, uHoleCenter, vHoleCenter, 0, {
        gridCellsX,
        gridCellsY,
        texelsPerCell,
        smoothness: 0.22,
        sdfRandomness: 0,
        ruggedness: 0,
      }),
      dSolid,
    );

    // Mid-open colander punches holes at cell centers while webs remain solid
    const punched = evaluateColanderTextSdf(dSolid, uHoleCenter, vHoleCenter, 0.62, {
      gridCellsX,
      gridCellsY,
      texelsPerCell,
      smoothness: 0.22,
      sdfRandomness: 0,
      ruggedness: 0,
    });
    assert.ok(punched > 0, `Expected hole center at 0.62 to be cut out (d > 0), got ${punched}`);

    const web = evaluateColanderTextSdf(dSolid, 0.5, 0.5, 0.62, {
      gridCellsX,
      gridCellsY,
      texelsPerCell,
      smoothness: 0.22,
      sdfRandomness: 0,
      ruggedness: 0,
    });
    assert.ok(web < 0, `Expected cell web intersection at 0.62 to stay solid (d < 0), got ${web}`);

    // Higher smoothness rounds the solid/hole junction further inward (increases SDF distance)
    const crisp = evaluateColanderTextSdf(dSolid, 0.525, 0.525, 0.62, {
      gridCellsX,
      gridCellsY,
      texelsPerCell,
      smoothness: 0,
      sdfRandomness: 0,
      ruggedness: 0,
    });
    const smooth = evaluateColanderTextSdf(dSolid, 0.525, 0.525, 0.62, {
      gridCellsX,
      gridCellsY,
      texelsPerCell,
      smoothness: 0.9,
      sdfRandomness: 0,
      ruggedness: 0,
    });
    assert.ok(smooth > crisp, `Expected higher smoothness (${smooth}) to round web corner more than crisp (${crisp})`);

    // SDF randomness adds deterministic per-cell variation across neighboring cells
    const uniformA = evaluateColanderTextSdf(dSolid, 0.23, 0.53, 0.62, {
      gridCellsX,
      gridCellsY,
      texelsPerCell,
      smoothness: 0.22,
      sdfRandomness: 0,
      ruggedness: 0,
    });
    const uniformB = evaluateColanderTextSdf(dSolid, 0.33, 0.53, 0.62, {
      gridCellsX,
      gridCellsY,
      texelsPerCell,
      smoothness: 0.22,
      sdfRandomness: 0,
      ruggedness: 0,
    });
    assert.ok(Math.abs(uniformA - uniformB) < 1e-6);

    const stickyA = evaluateColanderTextSdf(dSolid, 0.23, 0.53, 0.62, {
      gridCellsX,
      gridCellsY,
      texelsPerCell,
      smoothness: 0.22,
      sdfRandomness: 0.85,
      ruggedness: 0,
    });
    const stickyB = evaluateColanderTextSdf(dSolid, 0.33, 0.53, 0.62, {
      gridCellsX,
      gridCellsY,
      texelsPerCell,
      smoothness: 0.22,
      sdfRandomness: 0.85,
      ruggedness: 0,
    });
    assert.notEqual(stickyA, stickyB);

    // Fully dissolved (holeAmount=1.0) erodes glyphs completely outside
    const dissolvedWeb = evaluateColanderTextSdf(-1.5, 0.5, 0.5, 1.0, {
      gridCellsX,
      gridCellsY,
      texelsPerCell,
      smoothness: 0.22,
      sdfRandomness: 0.35,
      ruggedness: 0.6,
      roughness: 2,
    });
    const dissolvedHole = evaluateColanderTextSdf(-1.5, uHoleCenter, vHoleCenter, 1.0, {
      gridCellsX,
      gridCellsY,
      texelsPerCell,
      smoothness: 0.22,
      sdfRandomness: 0.35,
      ruggedness: 0.6,
      roughness: 2,
    });
    assert.ok(dissolvedWeb > 0 && dissolvedHole > 0);

    // O-counter fill: solid rest keeps middle hole (d > 0), while grate mask fills O counter into mesh
    const dInsideOCounter = 6.0;
    const dFilledO = -14.0;
    const solidO = evaluateColanderTextSdf(dInsideOCounter, 0.5, 0.5, 0, {
      gridCellsX,
      gridCellsY,
      texelsPerCell,
      dSolidGrate: dFilledO,
      smoothness: 0.22,
      sdfRandomness: 0,
      ruggedness: 0,
    });
    assert.ok(solidO > 0, `Expected solid O center counter to remain empty (d > 0), got ${solidO}`);

    const grateOWeb = evaluateColanderTextSdf(dInsideOCounter, 0.5, 0.5, 0.62, {
      gridCellsX,
      gridCellsY,
      texelsPerCell,
      dSolidGrate: dFilledO,
      smoothness: 0.22,
      sdfRandomness: 0,
      ruggedness: 0,
    });
    assert.ok(grateOWeb < 0, `Expected hovered grate O web at counter center to be solid (d < 0), got ${grateOWeb}`);
  });
});
