import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  decodeVessel,
  DEFAULT_VESSEL,
  restoreVessel,
  saveVessel,
  VESSEL_STORAGE_KEY,
} from './vessel';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('vessel persistence', () => {
  const vessel = {
    ship: {
      ...DEFAULT_VESSEL.ship,
      displacementTons: 100,
      jumpRating: 2,
      jumpFuelCapacityTons: 27,
      hasFuelScoops: false,
    },
    state: { initialFuelTons: 13 },
  };
  it('round-trips a validated, versioned vessel', () => {
    expect(saveVessel(vessel)).toBe(true);
    expect(JSON.parse(localStorage.getItem(VESSEL_STORAGE_KEY)!)).toEqual({
      version: 2,
      ...vessel,
    });
    expect(restoreVessel()).toEqual(vessel);
  });
  it.each([
    null,
    '',
    '{oops',
    'null',
    '[]',
    '{}',
    JSON.stringify({ version: 3, ...vessel }),
    JSON.stringify({ version: 1, ship: null, state: vessel.state }),
    JSON.stringify({
      version: 1,
      ship: { ...vessel.ship, displacementTons: '100' },
      state: vessel.state,
    }),
    JSON.stringify({
      version: 1,
      ship: { ...vessel.ship, displacementTons: 105 },
      state: vessel.state,
    }),
    JSON.stringify({
      version: 1,
      ship: { ...vessel.ship, hasFuelScoops: 1 },
      state: vessel.state,
    }),
    JSON.stringify({ version: 1, ...vessel, state: { initialFuelTons: 28 } }),
    JSON.stringify({ version: 1, ...vessel, state: { initialFuelTons: 0.5 } }),
  ])('falls back for malformed, obsolete or invalid data: %s', (stored) => {
    expect(decodeVessel(stored)).toEqual(DEFAULT_VESSEL);
  });
  it('migrates legacy vessels and preserves operational particulars', () => {
    expect(decodeVessel(JSON.stringify({ version: 1, ...vessel }))).toEqual(
      vessel,
    );
    const operational = {
      ...vessel,
      design: {
        jumpDrive: 'A',
        custom: true,
        manualPerformance: { jump: { rating: 2, provenance: 'Referee' } },
      },
    };
    expect(saveVessel(operational)).toBe(true);
    expect(restoreVessel()).toEqual(operational);
    expect(
      decodeVessel(
        JSON.stringify({
          version: 2,
          ...vessel,
          design: { manualPerformance: { jump: null } },
        }),
      ),
    ).toEqual(DEFAULT_VESSEL);
  });
  it('preserves a shared tank and power planning while legacy vessels stay route-only', () => {
    const planned = {
      ...vessel,
      ship: {
        ...vessel.ship,
        powerPlan: { plantRating: 1, tankageTons: 40, weeksPerJump: 1 },
      },
      state: { initialFuelTons: 35 },
    };
    expect(saveVessel(planned)).toBe(true);
    expect(restoreVessel()).toEqual(planned);
    expect(decodeVessel(JSON.stringify({ version: 2, ...vessel }))).toEqual(
      vessel,
    );
  });
  it('round-trips grade policies and rejects invalid saved grades without assuming a legacy grade', () => {
    const graded = {
      ...vessel,
      ship: { ...vessel.ship, unrefinedFuelTolerant: true },
      state: {
        initialFuelTons: 13,
        initialFuelGrade: 'refined',
        fuelGradeConstraint: 'refined-only',
        consumptionPolicy: 'unknown-first',
        mixingPolicy: 'forbid',
      },
    } as const;
    expect(saveVessel(graded)).toBe(true);
    expect(restoreVessel()).toEqual(graded);
    expect(
      decodeVessel(
        JSON.stringify({
          version: 2,
          ...graded,
          state: { ...graded.state, initialFuelGrade: 'purified' },
        }),
      ),
    ).toEqual(DEFAULT_VESSEL);
    expect(
      decodeVessel(JSON.stringify({ version: 1, ...vessel })).state
        .initialFuelGrade,
    ).toBeUndefined();
  });
  it('works without browser storage access', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(restoreVessel()).toEqual(DEFAULT_VESSEL);
    expect(saveVessel(vessel)).toBe(false);
  });
});
