import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyEdgeLightVariables,
  computeEdgeLightGeometry,
  getDirectionalEdgeLightGeometry,
  type EdgeLightRectLike,
} from '../src/utils/edgeLight.ts';

function rect(left: number, top: number, width: number, height: number): EdgeLightRectLike {
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
  };
}

describe('edgeLight', () => {
  it('computes left-edge anchor and non-zero falloff when source is to the left of target', () => {
    const card = rect(40, 120, 600, 500);
    const historyItem = rect(680, 260, 320, 60);

    const geometry = computeEdgeLightGeometry([card], historyItem, 320);

    assert.equal(geometry.distance, 40);
    assert.ok(geometry.falloff > 0.8 && geometry.falloff < 0.86);
    assert.equal(geometry.originX, '0px');
    assert.equal(geometry.originY, '30px');

    const spreadX = Number.parseFloat(geometry.spreadX);
    const spreadY = Number.parseFloat(geometry.spreadY);
    assert.ok(spreadX < 100, `Expected shallow horizontal spread (<100px), got ${spreadX}`);
    assert.ok(spreadY >= 120, `Expected wide vertical wrap (>=120px), got ${spreadY}`);
  });

  it('computes bottom-edge anchor when source is directly below target', () => {
    const card = rect(40, 120, 600, 500);
    const modeToggle = rect(220, 74, 240, 30);

    const geometry = computeEdgeLightGeometry([card], modeToggle, 320);

    assert.equal(geometry.distance, 16);
    assert.ok(geometry.falloff > 0.9);
    assert.equal(geometry.originX, '120px');
    assert.equal(geometry.originY, '30px');

    const spreadX = Number.parseFloat(geometry.spreadX);
    const spreadY = Number.parseFloat(geometry.spreadY);
    assert.ok(spreadX >= 140);
    assert.ok(spreadY < 24, `Expected shallow vertical spread (<24px) on 30px toggle, got ${spreadY}`);
  });

  it('computes diagonal corner anchor when source is offset in both axes', () => {
    const source = rect(0, 0, 100, 100);
    const target = rect(130, 140, 160, 80);

    const geometry = computeEdgeLightGeometry([source], target, 200);

    assert.equal(geometry.distance, 50);
    assert.equal(geometry.originX, '0px');
    assert.equal(geometry.originY, '0px');
    assert.ok(geometry.falloff > 0.65 && geometry.falloff < 0.72);
  });

  it('clamps falloff to 0 when target is outside range or range is 0', () => {
    const source = rect(0, 0, 200, 200);
    const farTarget = rect(550, 50, 200, 60);

    const outOfRange = computeEdgeLightGeometry([source], farTarget, 300);
    assert.equal(outOfRange.falloff, 0);

    const zeroRange = computeEdgeLightGeometry([source], rect(210, 50, 100, 60), 0);
    assert.equal(zeroRange.falloff, 0);
  });

  it('picks the closest rectangle when multiple sources are provided', () => {
    const farSource = rect(0, 0, 100, 100);
    const nearSource = rect(300, 100, 120, 80);
    const target = rect(440, 110, 160, 60);

    const geometry = computeEdgeLightGeometry([farSource, nearSource], target, 300);
    assert.equal(geometry.distance, 20);
    assert.equal(geometry.originX, '0px');
  });

  it('handles overlapping rectangles without NaN and projects anchor toward source center', () => {
    const card = rect(40, 100, 600, 500);
    const cutoutPill = rect(300, 96, 40, 22);

    const geometry = computeEdgeLightGeometry([card], cutoutPill, 320);

    assert.equal(geometry.distance, 0);
    assert.equal(geometry.falloff, 1);
    assert.equal(geometry.originY, '22px');
  });

  it('computes standalone directional geometry in pixels and percentages', () => {
    const topPx = getDirectionalEdgeLightGeometry('top', 200, 40, 240);
    assert.equal(topPx.falloff, 1);
    assert.equal(topPx.originX, '100px');
    assert.equal(topPx.originY, '0px');

    const rightAnglePx = getDirectionalEdgeLightGeometry(90, 200, 40, 240);
    assert.equal(rightAnglePx.originX, '200px');
    assert.equal(rightAnglePx.originY, '20px');

    const allPct = getDirectionalEdgeLightGeometry('all', 0, 0, 240);
    assert.equal(allPct.falloff, 1);
    assert.equal(allPct.originX, '50%');
    assert.equal(allPct.originY, '50%');

    const zeroPct = getDirectionalEdgeLightGeometry('bottom', 0, 0, 0);
    assert.equal(zeroPct.falloff, 0);
  });

  it('writes normalized --el-* CSS custom properties on target elements', () => {
    const props = new Map<string, string>();
    const fakeEl = {
      style: {
        setProperty(name: string, value: string) {
          props.set(name, value);
        },
      },
    } as unknown as HTMLElement;

    applyEdgeLightVariables(fakeEl, {
      color: '#23bfca',
      intensity: 150,
      falloff: 0.75,
      originX: '0px',
      originY: '20px',
      spreadX: '48px',
      spreadY: '120px',
      rimWidth: 1.5,
      rimAlpha: 52,
      spillAlpha: 9,
      burstDurationMs: 880,
    });

    assert.equal(props.get('--el-color'), '#23bfca');
    assert.equal(props.get('--el-intensity'), '1.5');
    assert.equal(props.get('--el-falloff'), '0.75');
    assert.equal(props.get('--el-origin-x'), '0px');
    assert.equal(props.get('--el-origin-y'), '20px');
    assert.equal(props.get('--el-spread-x'), '48px');
    assert.equal(props.get('--el-spread-y'), '120px');
    assert.equal(props.get('--el-rim-width'), '1.5px');
    assert.equal(props.get('--el-rim-alpha'), '52');
    assert.equal(props.get('--el-spill-alpha'), '9');
    assert.equal(props.get('--el-burst-duration'), '880ms');
  });
});
