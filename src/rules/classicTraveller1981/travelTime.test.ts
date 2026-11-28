import { describe, expect, it } from 'vitest';
import {
  calculateVoyageTime,
  maneuverSeconds,
  NOMINAL_JUMP_SECONDS,
} from './travelTime';

describe('CT81 travel time', () => {
  it('uses rest-to-rest travel with the specified G conversion', () => {
    expect(maneuverSeconds(300_000, 1)).toBeCloseTo(10954.45, 1);
    expect(maneuverSeconds(1_280_000, 1)).toBeCloseTo(22627.42, 1);
    expect(maneuverSeconds(300_000, 4)).toBeCloseTo(5477.23, 1);
    expect(() => maneuverSeconds(-1, 1)).toThrow();
    expect(() => maneuverSeconds(1, 0)).toThrow();
  });
  it('keeps unknown segments separate and checks departure against world diameter', () => {
    const result = calculateVoyageTime({
      visits: [{ worldDiameterKm: 12800, departureRadiusKm: 1279999 }, {}],
      actualJumpHours: [undefined],
    });
    expect(result.knownSeconds).toBe(NOMINAL_JUMP_SECONDS);
    expect(result.unknownSegments).toBe(6);
    expect(result.visits[0]).toMatchObject({
      recommendedRadiusKm: 1280000,
      departureSafety: 'inside',
    });
    expect(result.visits[1]!.departureSafety).toBe('unknown');
  });
  it('adds multi-leg transit, service and actual or nominal jumps without doubling time', () => {
    const result = calculateVoyageTime({
      maneuverRating: 1,
      visits: [
        {
          departureDistanceKm: 0,
          worldDiameterKm: 10,
          departureRadiusKm: 1000,
          portHours: 1,
          refuelHours: 2,
        },
        {
          arrivalDistanceKm: 0,
          departureDistanceKm: 0,
          portHours: 3,
          refuelHours: 4,
        },
        { arrivalDistanceKm: 0, portHours: 5, refuelHours: 6 },
      ],
      actualJumpHours: [0, undefined],
    });
    expect(result.knownSeconds).toBe(NOMINAL_JUMP_SECONDS + 21 * 3600);
    expect(result.unknownSegments).toBe(0);
    expect(result.jumps.map((j) => j.kind)).toEqual(['actual', 'nominal']);
    expect(result.visits[0]!.departureSafety).toBe('at-or-beyond');
    expect(() =>
      calculateVoyageTime({ visits: [{}], actualJumpHours: [-1] }),
    ).toThrow();
    expect(() =>
      calculateVoyageTime({
        visits: [{}],
        actualJumpHours: [],
        maneuverRating: 0,
      }),
    ).toThrow();
  });
});
