import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import {
  measureAndLayoutSitoText,
  parseSitoFontBuffer,
  SITO_FONT_CAP_HEIGHT,
  SITO_FONT_DEFAULT_WEIGHT,
  type SitoPlacedGlyph,
} from '../src/utils/sitoFont.ts';

function getGlyphOutlineBounds(glyph: SitoPlacedGlyph): { minX: number; maxX: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  for (const contour of glyph.contours) {
    for (const pt of contour) {
      const x = glyph.x + pt.x;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
  }
  return { minX, maxX };
}

describe('sitoFont optical spacing & variable glyphs', () => {
  const fontBytes = readFileSync(
    resolve(process.cwd(), 'src/assets/fonts/sito-colander-variable.ttf'),
  );
  const buffer = fontBytes.buffer.slice(
    fontBytes.byteOffset,
    fontBytes.byteOffset + fontBytes.byteLength,
  );
  const font = parseSitoFontBuffer(buffer);

  it('parses variable axes and GPOS pair kerning from sito-colander-variable.ttf', () => {
    assert.equal(font.unitsPerEm, 1000);
    assert.ok(font.numGlyphs >= 46);
    assert.deepEqual(
      font.axes.map((axis) => axis.tag),
      ['wght', 'HOLE', 'HRND', 'RAND'],
    );
    assert.ok(font.kerning.size > 1000);
    assert.equal(SITO_FONT_DEFAULT_WEIGHT, 1000);
  });

  it('keeps tight cohesive SITO spacing with optical S-I compensation', () => {
    const layout700 = measureAndLayoutSitoText(font, 'SITO', { weight: 700 });
    assert.equal(layout700.glyphs.length, 4);
    assert.equal(layout700.capHeight, SITO_FONT_CAP_HEIGHT);

    const bounds = layout700.glyphs.map(getGlyphOutlineBounds);
    const gapSI = bounds[1].minX - bounds[0].maxX;
    const gapIT = bounds[2].minX - bounds[1].maxX;
    const gapTO = bounds[3].minX - bounds[2].maxX;

    // Tight cohesive base spacing (not wide) while giving S-I extra optical room over I-T
    assert.ok(gapSI >= 28 && gapSI <= 45, `Expected condensed S-I gap in [28, 45], got ${gapSI}`);
    assert.ok(gapSI > gapIT, `Expected S-I (${gapSI}) wider than I-T (${gapIT})`);
    assert.ok(gapIT >= 14 && gapIT <= 30, `Expected tight I-T gap in [14, 30], got ${gapIT}`);
    assert.ok(gapTO > 0 && gapTO <= 20, `Expected positive tight T-O gap, got ${gapTO}`);
  });

  it('scales cleanly at default weight 1000 and adjusts tracking via letterSpacing', () => {
    const boldLayout = measureAndLayoutSitoText(font, 'SITO', {
      weight: SITO_FONT_DEFAULT_WEIGHT,
    });
    const bounds = boldLayout.glyphs.map(getGlyphOutlineBounds);
    const gapSI = bounds[1].minX - bounds[0].maxX;
    const gapIT = bounds[2].minX - bounds[1].maxX;
    const gapTO = bounds[3].minX - bounds[2].maxX;

    assert.ok(gapSI >= 28, `Expected bold S-I gap >= 28 UPM, got ${gapSI}`);
    assert.ok(gapIT >= 14, `Expected bold I-T gap >= 14 UPM, got ${gapIT}`);
    assert.ok(gapTO > 0, `Expected bold T-O gap > 0 UPM, got ${gapTO}`);

    // All colander dots at HOLE=0 should be stripped so S=1 contour, O=2 contours, I=1, T=1
    assert.equal(boldLayout.glyphs[0].contours.length, 1);
    assert.equal(boldLayout.glyphs[1].contours.length, 1);
    assert.equal(boldLayout.glyphs[2].contours.length, 1);
    assert.equal(boldLayout.glyphs[3].contours.length, 2);

    // Extra letterSpacing shifts each subsequent glyph linearly by unitsPerEm * letterSpacing
    const spacedLayout = measureAndLayoutSitoText(font, 'SITO', {
      weight: SITO_FONT_DEFAULT_WEIGHT,
      letterSpacing: 0.02,
    });
    const spacedBounds = spacedLayout.glyphs.map(getGlyphOutlineBounds);
    assert.ok(Math.abs((spacedBounds[1].minX - bounds[1].minX) - 20) < 0.1);
  });

  it('supports arbitrary phrases and Slovak/Czech diacritic decomposition', () => {
    const layout = measureAndLayoutSitoText(font, 'Prejdi sitom · Biológia ČŠŤŽ');
    assert.ok(layout.width > 0 && layout.height > SITO_FONT_CAP_HEIGHT);
    const accentedGlyph = layout.glyphs.find((g) => g.char === 'ó');
    assert.ok(accentedGlyph);
    assert.equal(accentedGlyph.baseChar, 'O');
    assert.equal(accentedGlyph.diacritic, 'acute');
    assert.ok(accentedGlyph.contours.length > 0);
    const caronGlyph = layout.glyphs.find((g) => g.char === 'Č');
    assert.ok(caronGlyph);
    assert.equal(caronGlyph.diacritic, 'caron');
  });
});
