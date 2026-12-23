import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeSwooshPlan,
  easeInCubic,
  easeOutQuint,
  runSwooshScroll,
} from '../src/utils/scrollSwoosh.ts';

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

  it('invokes onSettled when plan mode is none', () => {
    let settledTop: number | null = null;
    const container = { scrollTop: 120 } as HTMLElement;
    const cancel = runSwooshScroll({
      container,
      viewHeight: 640,
      getTargetScrollTop: () => 120.4,
      onSettled: (top) => {
        settledTop = top;
      },
    });
    cancel();
    assert.equal(settledTop, 120);
  });

  it('handles clock skew on the first rAF frame safely', () => {
    const originalWindow = globalThis.window;
    const callbacks: Array<(now: number) => void> = [];
    let nextId = 1;
    let settledTop: number | null = null;
    const container = { scrollTop: 0 } as HTMLElement;

    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        requestAnimationFrame: (cb: (now: number) => void) => {
          callbacks.push(cb);
          return nextId++;
        },
        cancelAnimationFrame: () => {},
      },
    });

    try {
      runSwooshScroll({
        container,
        viewHeight: 640,
        getTargetScrollTop: () => 300,
        onSettled: (top) => {
          settledTop = top;
        },
      });
      assert.equal(callbacks.length, 1);

      // Even if the first rAF timestamp is far ahead of creation time, it starts at progress 0
      const firstFrame = callbacks.shift()!;
      firstFrame(100_000);
      assert.equal(settledTop, null);
      assert.equal(container.scrollTop, 0);

      // Advancing past glideDurationMs completes the glide cleanly
      const secondFrame = callbacks.shift()!;
      secondFrame(100_400);
      assert.equal(settledTop, 300);
      assert.equal(container.scrollTop, 300);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originalWindow,
      });
    }
  });
});
