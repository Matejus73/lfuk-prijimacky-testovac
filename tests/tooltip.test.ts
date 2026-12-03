import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeTooltipPosition,
  parseTooltipContent,
  TOOLTIP_ARROW_EDGE_PADDING,
  TOOLTIP_GAP,
  TOOLTIP_VIEWPORT_PADDING,
} from '../src/utils/tooltipUtils.ts';

describe('tooltipUtils', () => {
  it('parses single-line and two-part tooltip content', () => {
    assert.deepEqual(parseTooltipContent('  Next question  '), {
      title: 'Next question',
      description: null,
    });

    assert.deepEqual(
      parseTooltipContent('Adaptive revision\nPrioritizes weak questions.\nRepeats missed ones.'),
      {
        title: 'Adaptive revision',
        description: 'Prioritizes weak questions.\nRepeats missed ones.',
      },
    );
  });

  it('centers tooltip above anchor when space permits', () => {
    const pos = computeTooltipPosition(
      { left: 400, top: 200, width: 40, height: 32 },
      { width: 160, height: 48 },
      { width: 1000, height: 800 },
    );

    assert.equal(pos.placement, 'top');
    assert.equal(pos.left, 340);
    assert.equal(pos.top, 200 - TOOLTIP_GAP - 48);
    assert.equal(pos.arrowX, 80);
  });

  it('flips to bottom when anchor is too close to the top edge', () => {
    const pos = computeTooltipPosition(
      { left: 300, top: 20, width: 40, height: 30 },
      { width: 160, height: 48 },
      { width: 1000, height: 800 },
    );

    assert.equal(pos.placement, 'bottom');
    assert.equal(pos.top, 20 + 30 + TOOLTIP_GAP);
  });

  it('clamps horizontally near viewport edges and tracks arrow offset', () => {
    const nearLeft = computeTooltipPosition(
      { left: 6, top: 200, width: 20, height: 24 },
      { width: 200, height: 44 },
      { width: 1000, height: 800 },
    );
    assert.equal(nearLeft.left, TOOLTIP_VIEWPORT_PADDING);
    assert.equal(nearLeft.arrowX, Math.max(16 - TOOLTIP_VIEWPORT_PADDING, TOOLTIP_ARROW_EDGE_PADDING));

    const nearRight = computeTooltipPosition(
      { left: 970, top: 200, width: 24, height: 24 },
      { width: 200, height: 44 },
      { width: 1000, height: 800 },
    );
    assert.equal(nearRight.left, 1000 - 200 - TOOLTIP_VIEWPORT_PADDING);
    assert.equal(nearRight.arrowX, 200 - TOOLTIP_ARROW_EDGE_PADDING);
  });

  it('avoids interactive obstacles by flipping or shifting while keeping arrow on anchor', () => {
    // Anchor at center (400, 200), size 40x32. Default top tooltip sits around top=145, left=340..500.
    // Place an interactive obstacle directly above the anchor covering top=130..190, left=320..520.
    const flipped = computeTooltipPosition(
      { left: 400, top: 200, width: 40, height: 32 },
      { width: 160, height: 48 },
      { width: 1000, height: 800 },
      'top',
      [{ rect: { left: 320, top: 130, width: 200, height: 60 }, weight: 4 }],
    );

    assert.equal(flipped.placement, 'bottom');
    assert.equal(flipped.top, 200 + 32 + TOOLTIP_GAP);
    assert.ok(flipped.arrowX >= TOOLTIP_ARROW_EDGE_PADDING);
    assert.ok(flipped.arrowX <= 160 - TOOLTIP_ARROW_EDGE_PADDING);

    // Place obstacles both above AND below the anchor; should move to left or right.
    const sidePlaced = computeTooltipPosition(
      { left: 400, top: 200, width: 40, height: 32 },
      { width: 140, height: 32 },
      { width: 1000, height: 800 },
      'top',
      [
        { rect: { left: 320, top: 130, width: 200, height: 60 }, weight: 4 },
        { rect: { left: 320, top: 235, width: 200, height: 60 }, weight: 4 },
      ],
    );

    assert.ok(sidePlaced.placement === 'left' || sidePlaced.placement === 'right');
    assert.ok(sidePlaced.arrowY >= TOOLTIP_ARROW_EDGE_PADDING);
    assert.ok(sidePlaced.arrowY <= 32 - TOOLTIP_ARROW_EDGE_PADDING);
  });

  it('shifts horizontally within arrow reach when only half of top slot is blocked', () => {
    // Anchor at left=400, top=200, width=40, height=32 (centerX = 420).
    // Obstacle sits to the right above anchor (left=430..560, top=140..190), while left side is clear.
    // Top shifted left can end at 430 - 7 = 423, so left = 423 - 140 = 283 (with arrowX inside anchor range).
    const shifted = computeTooltipPosition(
      { left: 400, top: 200, width: 40, height: 32 },
      { width: 140, height: 32 },
      { width: 1000, height: 800 },
      'top',
      [{ rect: { left: 430, top: 140, width: 130, height: 50 }, weight: 4 }],
    );

    assert.equal(shifted.placement, 'top');
    assert.ok(shifted.left + 140 <= 430);
    const arrowViewportX = shifted.left + shifted.arrowX;
    assert.ok(arrowViewportX >= 400 && arrowViewportX <= 440);
  });
});
