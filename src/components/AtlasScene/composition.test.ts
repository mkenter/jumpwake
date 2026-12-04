import { describe, expect, it } from 'vitest';
import { compositionOffset } from './composition';

const chart = { left: 0, top: 0, right: 1200, bottom: 800 };

describe('chart composition', () => {
  it('centers in the remaining area for either side panel', () => {
    expect(
      compositionOffset(chart, {
        left: 850,
        right: 1180,
        top: 20,
        bottom: 600,
      }),
    ).toEqual({ x: -175, y: 0 });
    expect(
      compositionOffset(chart, { left: 20, right: 350, top: 20, bottom: 600 }),
    ).toEqual({ x: 175, y: 0 });
    expect(compositionOffset(chart, null)).toEqual({ x: 0, y: 0 });
  });
  it('handles a bottom drawer, resize and an unusably large overlay', () => {
    const mobile = { left: 0, top: 0, right: 400, bottom: 800 };
    expect(
      compositionOffset(mobile, {
        left: 10,
        right: 390,
        top: 500,
        bottom: 750,
      }),
    ).toEqual({ x: 0, y: -150 });
    expect(
      compositionOffset(mobile, { left: 0, right: 400, top: 100, bottom: 800 }),
    ).toEqual({ x: 0, y: 0 });
    expect(
      compositionOffset(chart, {
        left: 1300,
        right: 1400,
        top: 0,
        bottom: 800,
      }),
    ).toEqual({ x: 0, y: 0 });
  });
});
