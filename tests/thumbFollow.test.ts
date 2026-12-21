import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_THUMB_MAX_ANGLE_DEG,
  clampThumbAngleToLimits,
  computeThumbTargetAngle,
  createThumbFollowState,
  stepThumbFollowState,
} from '../src/utils/thumbFollow.ts';

describe('thumbFollow', () => {
  it('returns null inside the anchor deadzone and near zero along resting axis', () => {
    assert.equal(computeThumbTargetAngle(0, 0), null);
    assert.equal(computeThumbTargetAngle(5, -7), null);
    assert.equal(computeThumbTargetAngle(Number.NaN, 20), null);

    // Along resting thumb axis (100, -207)
    const restingAngle = computeThumbTargetAngle(100, -207);
    assert.ok(restingAngle !== null);
    assert.ok(Math.abs(restingAngle) < 0.001);
  });

  it('bounds upward (top) and downward (bottom) tilts independently', () => {
    // Cursor clearly to the left/up of resting axis -> negative (counter-clockwise / upward tilt)
    const upDefault = computeThumbTargetAngle(-220, -140);
    assert.ok(upDefault !== null && upDefault < 0);
    assert.ok(Math.abs(upDefault) <= DEFAULT_THUMB_MAX_ANGLE_DEG);

    // Cursor clearly to the right/down toward the iPad -> positive (clockwise / downward tilt)
    const downDefault = computeThumbTargetAngle(260, 80);
    assert.ok(downDefault !== null && downDefault > 0);
    assert.ok(downDefault <= DEFAULT_THUMB_MAX_ANGLE_DEG);

    // Asymmetric limits: large top max, small bottom max
    const asymmetricLimits = { topMaxAngle: 24, bottomMaxAngle: 5 };
    const upAsym = computeThumbTargetAngle(-220, -140, asymmetricLimits);
    const downAsym = computeThumbTargetAngle(260, 80, asymmetricLimits);
    assert.ok(upAsym !== null && upAsym < -12 && upAsym >= -24);
    assert.ok(downAsym !== null && downAsym > 0 && downAsym <= 5);
  });

  it('tracks 1:1 and supports full 360-degree continuous rotation when configured', () => {
    const fullLimits = { topMaxAngle: 360, bottomMaxAngle: 360 };
    const state = createThumbFollowState();

    // Rotate resting axis (100, -207) clockwise in 90-degree increments through a full 360° circle
    const rotate = (deg: number): [number, number] => {
      const rad = (deg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      return [100 * cos - -207 * sin, 100 * sin + -207 * cos];
    };

    const a0 = stepThumbFollowState(state, ...rotate(0), fullLimits);
    const a90 = stepThumbFollowState(state, ...rotate(90), fullLimits);
    const a180 = stepThumbFollowState(state, ...rotate(180), fullLimits);
    const a270 = stepThumbFollowState(state, ...rotate(270), fullLimits);
    const a355 = stepThumbFollowState(state, ...rotate(355), fullLimits);
    const a360 = stepThumbFollowState(state, ...rotate(360), fullLimits);

    assert.ok(a0 !== null && Math.abs(a0) < 0.01);
    assert.ok(a90 !== null && Math.abs(a90 - 90) < 0.01);
    assert.ok(a180 !== null && Math.abs(a180 - 180) < 0.01);
    assert.ok(a270 !== null && Math.abs(a270 - 270) < 0.01);
    assert.ok(a355 !== null && Math.abs(a355 - 355) < 0.01);
    assert.ok(a360 !== null && Math.abs(a360 - 360) < 0.01);

    // Extra rotation beyond 360° stays clamped at +360°
    const a400 = stepThumbFollowState(state, ...rotate(400), fullLimits);
    assert.ok(a400 !== null && Math.abs(a400 - 360) < 0.01);

    // Counter-clockwise up to -360°
    const ccwState = createThumbFollowState();
    stepThumbFollowState(ccwState, ...rotate(0), fullLimits);
    stepThumbFollowState(ccwState, ...rotate(-90), fullLimits);
    stepThumbFollowState(ccwState, ...rotate(-180), fullLimits);
    stepThumbFollowState(ccwState, ...rotate(-270), fullLimits);
    const ccw360 = stepThumbFollowState(ccwState, ...rotate(-360), fullLimits);
    assert.ok(ccw360 !== null && Math.abs(ccw360 - -360) < 0.01);
  });

  it('returns 0 in directions whose max angle is 0 and avoids -0', () => {
    const upBlocked = computeThumbTargetAngle(-200, -100, {
      topMaxAngle: 0,
      bottomMaxAngle: 18,
    });
    assert.equal(upBlocked, 0);
    assert.ok(!Object.is(upBlocked, -0));

    const downBlocked = computeThumbTargetAngle(240, 80, {
      topMaxAngle: 18,
      bottomMaxAngle: 0,
    });
    assert.equal(downBlocked, 0);
  });

  it('smoothly fades to zero behind the wrist for small limits without snapping', () => {
    // Directly opposite resting axis (100, -207) -> (-100, 207) has cosAngle = -1 -> backFade = 0
    const oppositeExact = computeThumbTargetAngle(-100, 207);
    assert.equal(oppositeExact, 0);

    // Just slightly off opposite ray on either side should stay tiny, not snap to +/- max
    const leftOpposite = computeThumbTargetAngle(-110, 207);
    const rightOpposite = computeThumbTargetAngle(-90, 207);
    assert.ok(leftOpposite !== null && Math.abs(leftOpposite) < 0.25);
    assert.ok(rightOpposite !== null && Math.abs(rightOpposite) < 0.25);
  });

  it('clamps existing target angles to updated limits cleanly', () => {
    assert.equal(
      clampThumbAngleToLimits(-18, { topMaxAngle: 10, bottomMaxAngle: 20 }),
      -10,
    );
    assert.equal(
      clampThumbAngleToLimits(16, { topMaxAngle: 20, bottomMaxAngle: 7.5 }),
      7.5,
    );
    const zeroed = clampThumbAngleToLimits(-5, { topMaxAngle: 0, bottomMaxAngle: 12 });
    assert.equal(zeroed, 0);
    assert.ok(!Object.is(zeroed, -0));
  });
});
