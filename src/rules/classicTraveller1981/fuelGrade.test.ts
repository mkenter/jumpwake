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

import { createRouter } from '../../engine';
import { createClassicTraveller1981Rules, type StarSystem } from './index';

const ship = {
  displacementTons: 100,
  jumpRating: 1,
  jumpFuelCapacityTons: 20,
  hasFuelScoops: false,
  streamlined: false,
};
const world = (
  id: string,
  row: number,
  starport: StarSystem['starport'],
): StarSystem => ({
  id,
  name: id,
  hex: { column: 1, row },
  starport,
  gasGiant: false,
});

describe('fuel grades in routing', () => {
  it('keeps unknown starting fuel while buying refined fuel for a refined-only jump', () => {
    const rules = createClassicTraveller1981Rules(ship, {
      initialFuelTons: 5,
      initialFuelGrade: 'unknown',
      fuelGradeConstraint: 'refined-only',
    });
    const result = createRouter(
      [world('a', 1, 'A'), world('b', 2, 'X')],
      rules,
    ).findRoute('a', 'b');
    expect(result.status).toBe('reachable');
    if (result.status !== 'reachable') return;
    expect(result.totalCostCredits).toBe(5000);
    expect(result.events).toMatchObject([
      {
        kind: 'refuel',
        grade: 'refined',
        tons: 10,
        fuelStateAfter: { refined: 10, unknown: 5 },
      },
      { kind: 'jump', fuelStateAfter: { refined: 0, unknown: 5 } },
    ]);
  });
  it('uses the same itinerary tie-break with and without a no-mixing policy', () => {
    const systems = [
      world('s', 1, 'X'),
      { ...world('b', 2, 'A'), unrefinedFuelAvailable: false },
      { ...world('a', 4, 'A'), unrefinedFuelAvailable: false },
      world('t', 5, 'X'),
    ];
    const vessel = {
      ...ship,
      displacementTons: 200,
      jumpRating: 3,
      jumpFuelCapacityTons: 60,
    };
    for (const preference of ['lowest-fuel-cost', 'fewest-jumps'] as const) {
      for (const mixingPolicy of ['allow', 'forbid'] as const) {
        const result = createRouter(
          systems,
          createClassicTraveller1981Rules(vessel, {
            initialFuelTons: 60,
            initialFuelGrade: 'refined',
            mixingPolicy,
          }),
        ).findRoute('s', 't', preference);
        expect(result.status).toBe('reachable');
        if (result.status !== 'reachable') throw new Error('Expected a route');
        expect(result.totalCostCredits).toBe(10000);
        expect(
          result.events
            .filter((event) => event.kind === 'jump')
            .map((event) => event.toId),
        ).toEqual(['a', 't']);
      }
    }
  });
  it('respects no-mixing and no-refined-fuel ports', () => {
    const mixed = {
      initialFuelTons: 5,
      initialFuelGrade: 'unrefined',
      fuelGradeConstraint: 'refined-only',
    } as const;
    expect(
      createRouter(
        [world('a', 1, 'A'), world('b', 2, 'X')],
        createClassicTraveller1981Rules(ship, {
          ...mixed,
          mixingPolicy: 'forbid',
        }),
      ).findRoute('a', 'b').status,
    ).toBe('unreachable');
    expect(
      createRouter(
        [world('a', 1, 'C'), world('b', 2, 'X')],
        createClassicTraveller1981Rules(ship, mixed),
      ).findRoute('a', 'b').status,
    ).toBe('unreachable');
  });
  it('carries mixed fuel and repeated refuelling across jumps under the referee order', () => {
    const rules = createClassicTraveller1981Rules(ship, {
      initialFuelTons: 5,
      initialFuelGrade: 'refined',
      consumptionPolicy: 'refined-first',
    });
    const result = createRouter(
      [world('a', 1, 'C'), world('b', 2, 'C'), world('c', 3, 'X')],
      rules,
    ).findRoute('a', 'c');
    expect(result.status).toBe('reachable');
    if (result.status !== 'reachable') return;
    const refuels = result.events.filter((event) => event.kind === 'refuel');
    expect(refuels).toHaveLength(2);
    expect(result.events[0]).toMatchObject({
      kind: 'refuel',
      fuelStateAfter: { refined: 5, unrefined: 5 },
    });
    expect(result.events[1]).toMatchObject({
      kind: 'jump',
      fuelStateAfter: { refined: 0, unrefined: 0 },
    });
    expect(result.fuelRemainingTons).toBe(0);
  });
  it('does not infer tolerance from streamlining, and accepts a referee assertion', () => {
    const state = {
      initialFuelTons: 10,
      initialFuelGrade: 'unrefined',
    } as const;
    const route = (tolerant: boolean) =>
      createRouter(
        [world('a', 1, 'X'), world('b', 2, 'X')],
        createClassicTraveller1981Rules(
          { ...ship, streamlined: true, unrefinedFuelTolerant: tolerant },
          state,
        ),
      ).findRoute('a', 'b');
    expect(route(false)).toEqual(route(true));
    const result = route(true);
    if (result.status !== 'reachable') throw new Error('expected route');
    expect(result.events[0]).toMatchObject({
      fuelStateBefore: { unrefined: 10 },
      fuelStateAfter: { unrefined: 0 },
    });
  });
});

it('tracks mixed purchases and separates jump from plant consumption in a shared tank', () => {
  const rules = createClassicTraveller1981Rules(
    {
      ...ship,
      powerPlan: { plantRating: 1, tankageTons: 30, weeksPerJump: 1 },
    },
    {
      initialFuelTons: 5,
      initialFuelGrade: 'refined',
      consumptionPolicy: 'refined-first',
    },
  );
  const model = rules.fuelState!;
  const unrefined = model.add(
    model.initial,
    { source: 'starport', grade: 'unrefined', creditsPerTon: 100 },
    10,
  )!;
  const mixed = model.add(
    unrefined,
    { source: 'starport', grade: 'refined', creditsPerTon: 500 },
    10,
  )!;
  expect(model.describe(mixed, 2)).toEqual({
    refined: 10,
    unrefined: 5,
    unknown: 0,
  });
  expect(model.describe(model.consume(mixed, 25)!, 2)).toEqual({
    refined: 0,
    unrefined: 2.5,
    unknown: 0,
  });
  const result = createRouter(
    [world('a', 1, 'C'), world('b', 2, 'X')],
    rules,
  ).findRoute('a', 'b');
  if (result.status !== 'reachable') throw new Error('expected route');
  const jump = result.events.find((event) => event.kind === 'jump')!;
  expect(jump).toMatchObject({
    fuelBeforeTons: 12.5,
    fuelAfterTons: 0,
    fuelStateAfterJump: { refined: 0, unrefined: 2.5 },
    fuelStateAfter: { refined: 0, unrefined: 0 },
  });
});

it('routes through confirmed water and preserves unrefined grade across a mixed journey', () => {
  const systems = [
    world('a', 1, 'A'),
    { ...world('b', 2, 'X'), openWater: true },
    world('c', 3, 'X'),
    world('d', 4, 'X'),
  ];
  const rules = createClassicTraveller1981Rules(
    { ...ship, streamlined: true, hasFuelScoops: true },
    { initialFuelTons: 0, initialFuelGrade: 'refined' },
  );
  const result = createRouter(systems, rules).findRoute('a', 'd');
  expect(result.status).toBe('reachable');
  if (result.status !== 'reachable') throw new Error('Expected route');
  expect(result.events.filter((e) => e.kind === 'refuel')).toMatchObject([
    { source: 'starport', grade: 'unrefined', tons: 10 },
    { source: 'surface-water', grade: 'unrefined', tons: 20 },
  ]);
  expect(result.fuelRemainingTons).toBe(0);
  expect(
    createRouter(
      systems.map((s) => ({ ...s, openWater: false })),
      rules,
    ).findRoute('a', 'd').status,
  ).toBe('unreachable');
});

it('limits free scout base fuel to eligible loan ships and keeps its grade unknown', () => {
  const base = {
    ...world('base', 1, 'X'),
    facts: {
      size: null,
      atmosphere: null,
      hydrographics: null,
      population: null,
      populationMultiplier: null,
      government: null,
      law: null,
      techLevel: null,
      gasGiants: null,
      belts: null,
      bases: ['S'],
      travelZone: null,
    },
  } as const;
  const ordinary = createClassicTraveller1981Rules(ship, {
    initialFuelTons: 0,
  });
  const loan = createClassicTraveller1981Rules(ship, {
    initialFuelTons: 0,
    scoutServiceLoan: true,
  });
  expect(ordinary.fuelSources(base)).toEqual([]);
  expect(loan.fuelSources(base)).toEqual([
    { source: 'scout-base', grade: 'unknown', creditsPerTon: 0 },
  ]);
  expect(
    loan.fuelSources({ ...base, facts: { ...base.facts, bases: null } }),
  ).toEqual([]);
  const result = createRouter([base, world('end', 2, 'X')], loan).findRoute(
    'base',
    'end',
  );
  expect(result.status).toBe('reachable');
  if (result.status === 'reachable')
    expect(result.events[0]).toMatchObject({
      grade: 'unknown',
      fuelStateAfter: { unknown: 10 },
    });
});
