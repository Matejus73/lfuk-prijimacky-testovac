import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeSwooshPlan, easeInCubic, easeOutQuint } from '../src/utils/scrollSwoosh.ts';

describe('scrollSwoosh', () => {
  it('returns none when already at target within 1px', () => {
    const plan = computeSwooshPlan(120, 120.5, 640);
    assert.equal(plan.mode, 'none');
    assert.equal(plan.direction, 0);
    assert.equal(plan.glideDurationMs, 0);
  });

  it('uses a quick direct glide for short jumps', () => {
    const plan = computeSwooshPlan(200, 620, 640);
    assert.equal(plan.mode, 'glide');
    assert.equal(plan.direction, 1);
    assert.equal(plan.exitDurationMs, 0);
    assert.equal(plan.approachStartTop, 200);
    assert.ok(plan.glideDurationMs >= 150 && plan.glideDurationMs <= 230);
  });

  it('uses a bounded quick swoosh teleport for long jumps in either direction', () => {
    const down = computeSwooshPlan(0, 48000, 640);
    assert.equal(down.mode, 'swoosh');
    assert.equal(down.direction, 1);
    assert.ok(down.exitDurationMs + down.glideDurationMs <= 320);
    assert.ok(down.approachStartTop < 48000);
    assert.ok(down.approachStartTop > 47000);

    const up = computeSwooshPlan(48000, 0, 640);
    assert.equal(up.mode, 'swoosh');
    assert.equal(up.direction, -1);
    assert.ok(up.approachStartTop > 0);
    assert.ok(up.approachStartTop < 1000);
    assert.ok(up.exitDurationMs + up.glideDurationMs <= 320);
  });

  it('provides monotonic easing endpoints', () => {
    assert.equal(easeInCubic(0), 0);
    assert.equal(easeInCubic(1), 1);
    assert.ok(easeInCubic(0.5) < 0.25);

    assert.equal(easeOutQuint(0), 0);
    assert.equal(easeOutQuint(1), 1);
    assert.ok(easeOutQuint(0.5) > 0.9);
  });
});
