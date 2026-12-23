import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getLastClientPoint,
  resetPointerTrackerForTests,
  subscribePointerTracker,
} from '../src/utils/pointerTracker.ts';

describe('pointerTracker', () => {
  it('re-emits the latest cursor coordinates on wheel and capture scroll events', () => {
    const originalWindow = globalThis.window;
    const originalDocument = globalThis.document;
    const winHandlers = new Map<string, Set<(event: unknown) => void>>();
    const docHandlers = new Map<string, Set<(event: unknown) => void>>();

    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        addEventListener: (type: string, fn: (event: unknown) => void) => {
          if (!winHandlers.has(type)) winHandlers.set(type, new Set());
          winHandlers.get(type)!.add(fn);
        },
        removeEventListener: (type: string, fn: (event: unknown) => void) => {
          winHandlers.get(type)?.delete(fn);
        },
      },
    });
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        addEventListener: (type: string, fn: (event: unknown) => void) => {
          if (!docHandlers.has(type)) docHandlers.set(type, new Set());
          docHandlers.get(type)!.add(fn);
        },
        removeEventListener: (type: string, fn: (event: unknown) => void) => {
          docHandlers.get(type)?.delete(fn);
        },
      },
    });

    const dispatchWin = (type: string, event: unknown = {}) => {
      for (const fn of winHandlers.get(type) ?? []) {
        fn(event);
      }
    };
    const dispatchDoc = (type: string, event: unknown = {}) => {
      for (const fn of docHandlers.get(type) ?? []) {
        fn(event);
      }
    };

    try {
      const updates: Array<{ x: number; y: number }> = [];
      let leaves = 0;

      const unsubscribe = subscribePointerTracker({
        onUpdate: (point) => updates.push(point),
        onLeave: () => {
          leaves += 1;
        },
      });

      // Scrolling via wheel without prior pointermove still captures pointer coordinates
      dispatchWin('wheel', { clientX: 412, clientY: 280 });
      assert.deepEqual(getLastClientPoint(), { x: 412, y: 280 });
      assert.deepEqual(updates, [{ x: 412, y: 280 }]);

      // Scroll events from any scroll container re-emit last known cursor point
      dispatchWin('scroll', {});
      assert.deepEqual(updates, [
        { x: 412, y: 280 },
        { x: 412, y: 280 },
      ]);

      // Pointer moves update coordinates and deduplicate immediate fallback mousemove
      const countBeforeMove = updates.length;
      dispatchWin('pointermove', { pointerType: 'mouse', clientX: 520, clientY: 310 });
      dispatchWin('mousemove', { clientX: 520, clientY: 310 });
      assert.deepEqual(getLastClientPoint(), { x: 520, y: 310 });
      assert.equal(updates.length, countBeforeMove + 1);

      // Touch pointers clear stored cursor and trigger onLeave
      dispatchWin('pointerdown', { pointerType: 'touch', clientX: 100, clientY: 100 });
      assert.equal(getLastClientPoint(), null);
      assert.equal(leaves, 1);

      // Mouse move after window blur/mouseleave resets cleanly
      dispatchWin('mousemove', { clientX: 300, clientY: 200 });
      // Ignored immediately within 500ms touch guard, so test pointermove directly
      dispatchWin('pointermove', { pointerType: 'mouse', clientX: 300, clientY: 200 });
      assert.deepEqual(getLastClientPoint(), { x: 300, y: 200 });
      dispatchDoc('mouseleave', {});
      assert.equal(getLastClientPoint(), null);
      assert.equal(leaves, 2);

      unsubscribe();
      assert.equal(winHandlers.get('scroll')?.size ?? 0, 0);
    } finally {
      resetPointerTrackerForTests();
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originalWindow,
      });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: originalDocument,
      });
    }
  });
});
