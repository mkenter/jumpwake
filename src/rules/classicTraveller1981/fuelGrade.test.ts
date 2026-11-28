import { describe, expect, it } from 'vitest';
import { consumeFuel } from './fuelGrade';

describe('referee fuel consumption policy', () => {
  it('preserves the selected grades and conserves fuel', () => {
    const inventory = { refined: 10, unrefined: 4, unknown: 3 };
    expect(consumeFuel(inventory, 6, 'unrefined-first')).toEqual({
      refined: 8,
      unrefined: 0,
      unknown: 3,
    });
    expect(consumeFuel(inventory, 6, 'unknown-first')).toEqual({
      refined: 10,
      unrefined: 1,
      unknown: 0,
    });
    expect(inventory).toEqual({ refined: 10, unrefined: 4, unknown: 3 });
  });
  it('rejects consuming more fuel than is aboard', () => {
    expect(() =>
      consumeFuel({ refined: 1, unrefined: 0, unknown: 0 }, 2, 'refined-first'),
    ).toThrow();
  });
});
