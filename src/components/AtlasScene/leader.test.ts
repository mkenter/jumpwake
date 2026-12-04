import { describe, expect, it } from 'vitest';
import { leaderPath } from './leader';

const chart = { left: 0, top: 0, right: 1200, bottom: 800 };
const panel = { left: 900, top: 100, right: 1200, bottom: 700 };

describe('inspector leader', () => {
  it('connects the selected reticle to the panel in screen coordinates', () => {
    expect(leaderPath(chart, panel, 400, 400, 20, [])).toBe(
      'M 420 380 L 444 360 L 900 360',
    );
  });
  it('only hides for obstacles intersecting a rendered segment', () => {
    expect(
      leaderPath(chart, panel, 400, 400, 20, [
        { left: 500, right: 600, top: 370, bottom: 390 },
      ]),
    ).not.toBeNull();
    expect(
      leaderPath(chart, panel, 400, 400, 20, [
        { left: 430, right: 435, top: 365, bottom: 375 },
      ]),
    ).toBeNull();
  });
  it('hides for narrow, offscreen, obscured, or insufficient space', () => {
    expect(
      leaderPath(
        { ...chart, right: 600 },
        { ...panel, left: 400, right: 600 },
        200,
        400,
        20,
        [],
      ),
    ).toBeNull();
    expect(leaderPath(chart, panel, -5, 400, 20, [])).toBeNull();
    expect(leaderPath(chart, panel, 890, 400, 20, [])).toBeNull();
    expect(
      leaderPath(chart, panel, 400, 400, 20, [
        { left: 500, right: 600, top: 350, bottom: 390 },
      ]),
    ).toBeNull();
  });
});
