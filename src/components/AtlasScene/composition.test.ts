import { describe, expect, it } from 'vitest';
import { composition } from './composition';

const chart = { left: 0, top: 0, right: 1200, bottom: 800 };
const left = { left: 20, right: 350, top: 20, bottom: 600 };
const right = { left: 850, right: 1180, top: 20, bottom: 600 };

describe('chart composition', () => {
  it('uses the occupied edges for left, right, both and neither panel', () => {
    expect(composition(chart, [left])).toEqual({
      x: 175,
      y: 0,
      fit: 1,
    });
    expect(composition(chart, [right])).toEqual({
      x: -175,
      y: 0,
      fit: 1,
    });
    expect(composition(chart, [left, right])).toEqual({
      x: 0,
      y: 0,
      fit: 500 / 800,
    });
    expect(composition(chart, [])).toEqual({ x: 0, y: 0, fit: 1 });
    expect(composition(chart, [left, { ...right, left: 900 }]).x).toBe(25);
  });
  it('handles a bottom drawer and an unusably large overlay', () => {
    const mobile = { left: 0, top: 0, right: 400, bottom: 800 };
    expect(
      composition(mobile, [{ left: 10, right: 390, top: 500, bottom: 750 }]),
    ).toEqual({ x: 0, y: -150, fit: 1 });
    expect(
      composition(mobile, [{ left: 10, right: 390, top: 360, bottom: 750 }]),
    ).toEqual({ x: 0, y: -220, fit: 0.9 });
    expect(
      composition(mobile, [{ left: 0, right: 400, top: 100, bottom: 800 }]),
    ).toEqual({ x: 0, y: 0, fit: 1 });
    expect(
      composition(chart, [{ left: 1300, right: 1400, top: 0, bottom: 800 }]),
    ).toEqual({ x: 0, y: 0, fit: 1 });
  });
});
