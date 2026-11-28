import {
  INITIAL_STATE,
  SHIP,
  classicTraveller1981,
  createClassicTraveller1981Rules,
} from '../../rules/classicTraveller1981';
import { describe, expect, it } from 'vitest';
import { createRouter } from '../../engine';
import { EMBER_REACH } from '../../data/emberReach';
import {
  passageMarkdown,
  hexes,
  point,
  routeStops as formatStops,
  presentWorlds,
  presentVoyage,
} from './presentation';
const router = createRouter(EMBER_REACH, classicTraveller1981);
describe('calculated passage presentation', () => {
  it('keeps purchase, scoop and return visits in chronological order', () => {
    const result = router.findRoute('aster', 'orison');
    expect(result).toMatchObject({
      status: 'reachable',
      totalCostCredits: 4000,
      jumpCount: 7,
      totalDistance: 15,
    });
    const rows = routeStops(result);
    expect(rows.map((row) => [row.world, row.kind])).toEqual([
      ['aster', 'departure'],
      ['drift', 'jump'],
      ['drift', 'refuel'],
      ['echo', 'jump'],
      ['echo', 'refuel'],
      ['kestrel', 'jump'],
      ['kestrel', 'refuel'],
      ['serein', 'jump'],
      ['serein', 'refuel'],
      ['ilex', 'jump'],
      ['ilex', 'refuel'],
      ['serein', 'jump'],
      ['serein', 'refuel'],
      ['orison', 'jump'],
    ]);
    expect(new Set(rows.map((row) => row.id)).size).toBe(14);
    expect(rows[8]).toMatchObject({ cost: 2000, fuel: '0 → 20 t' });
    expect(rows[12]).toMatchObject({ cost: 2000, fuel: '40 → 60 t' });
    expect(rows[10]).toMatchObject({ cost: 0, fuel: '0 → 60 t' });
  });
  it('shows free scooping, unreachable and same-world results', () => {
    expect(router.findRoute('aster', 'cinder')).toMatchObject({
      totalCostCredits: 0,
      jumpCount: 3,
      totalDistance: 7,
    });
    const unreachable = router.findRoute('aster', 'last');
    expect(unreachable.status).toBe('unreachable');
    expect(routeStops(unreachable)).toEqual([]);
    const same = router.findRoute('aster', 'aster');
    expect(same).toMatchObject({
      jumpCount: 0,
      totalCostCredits: 0,
      fuelRemainingTons: 60,
    });
    expect(routeStops(same)).toHaveLength(1);
    expect(routeStops(same)[0]?.action).toContain(
      'Already at your destination',
    );
  });
  it('groups consecutive transactions and reconciles fuel across revisits', () => {
    const result = router.findRoute('aster', 'orison');
    if (result.status !== 'reachable') throw new Error('Expected route');
    const voyage = presentVoyage(result, 60);
    expect(
      voyage.visits.filter((visit) => visit.world === 'serein'),
    ).toHaveLength(2);
    expect(voyage.legs).toHaveLength(result.jumpCount);
    expect(60 - voyage.consumed + voyage.purchased + voyage.scooped).toBe(
      voyage.remaining,
    );
    const transaction = result.events.find((event) => event.kind === 'refuel')!;
    if (transaction.kind !== 'refuel') throw new Error('Expected refuel');
    const synthetic = { ...result, events: [transaction, transaction] };
    expect(presentVoyage(synthetic, 60).visits[0]!.transactions).toHaveLength(
      2,
    );
  });
  it('aggregates expanded fuel events and preserves conservation', () => {
    const result = router.findRoute('aster', 'orison');
    if (result.status !== 'reachable') throw new Error('Expected route');
    const refuel = result.events.find((event) => event.kind === 'refuel')!;
    const jump = result.events.find((event) => event.kind === 'jump')!;
    if (refuel.kind !== 'refuel' || jump.kind !== 'jump')
      throw new Error('Expected events');
    const events = [
      { ...refuel, source: 'starport' as const, tons: 5, costCredits: 500 },
      { ...refuel, source: 'surface-water' as const, tons: 3, costCredits: 0 },
      { ...refuel, source: 'scout-base' as const, tons: 2, costCredits: 0 },
      {
        ...jump,
        fuelConsumedTons: 8,
        operatingFuelConsumedTons: 2,
        fuelAfterTons: 10,
        fuelStateAfter: { refined: 4, unknown: 6 },
      },
    ];
    const voyage = presentVoyage(
      { ...result, events, fuelRemainingTons: 10 },
      10,
    );
    expect(voyage).toMatchObject({
      consumed: 8,
      operatingConsumed: 2,
      purchased: 5,
      purchasedCost: 500,
      scooped: 3,
      scoutFuel: 2,
      remaining: 10,
      remainingGrade: { refined: 4, unknown: 6 },
    });
    expect(
      10 +
        voyage.purchased +
        voyage.scooped +
        voyage.scoutFuel -
        voyage.consumed -
        voyage.operatingConsumed!,
    ).toBe(voyage.remaining);
    const stationary = router.findRoute('aster', 'aster');
    if (stationary.status !== 'reachable') throw new Error('Expected route');
    expect(presentVoyage(stationary, 60)).toMatchObject({
      consumed: 0,
      operatingConsumed: 0,
      purchasedCost: 0,
      remaining: 60,
    });
    expect(presentVoyage(result, 60).operatingConsumed).toBeUndefined();
  });
  it('derives facilities from the authoritative data', () => {
    expect(worlds.find((w) => w.id === 'serein')?.fuel).toBe(
      'Unrefined · Cr100/t',
    );
    expect(worlds.find((w) => w.id === 'last')?.fuel).toBe('No local fuel');
    expect(worlds.find((w) => w.id === 'aster')?.fuel).toContain(
      'Refined · Cr500/t',
    );
    expect(worlds.every((w) => w.note)).toBe(true);
  });

  it('keeps the vertical chart projection aligned across worlds and hexes', () => {
    const first = point({ col: 3, row: 2 });
    const nextRow = point({ col: 3, row: 3 });
    expect(nextRow.y - first.y).toBeCloseTo(66 * 1.1);

    for (const hex of hexes) {
      const center = point({ col: hex.col, row: hex.row });
      const vertices = hex.points
        .split(' ')
        .map((pair) => pair.split(',').map(Number));
      expect(
        vertices.reduce((sum, vertex) => sum + vertex[0]!, 0) / 6,
      ).toBeCloseTo(center.x, 8);
      expect(
        vertices.reduce((sum, vertex) => sum + vertex[1]!, 0) / 6,
      ).toBeCloseTo(center.y, 8);
    }

    for (const world of worlds) {
      const center = point(world);
      const hex = hexes.find(
        (candidate) =>
          candidate.col === world.col && candidate.row === world.row,
      );
      expect(hex).toBeDefined();
      const vertices = hex!.points
        .split(' ')
        .map((pair) => pair.split(',').map(Number));
      expect(
        vertices.reduce((sum, vertex) => sum + vertex[0]!, 0) / 6,
      ).toBeCloseTo(center.x, 8);
      expect(
        vertices.reduce((sum, vertex) => sum + vertex[1]!, 0) / 6,
      ).toBeCloseTo(center.y, 8);
    }
  });
});

const worlds = presentWorlds(EMBER_REACH);
const worldById = (id: string) => worlds.find((w) => w.id === id)!;
const routeStops = (result: Parameters<typeof formatStops>[0]) =>
  formatStops(result, worldById);

describe('passage Markdown', () => {
  it('reports shared capacity and zero modeled plant use in the totals and legs', () => {
    const ship = {
      ...SHIP,
      powerPlan: { plantRating: 1, tankageTons: 80, weeksPerJump: 0 },
    };
    const state = { ...INITIAL_STATE, initialFuelTons: 60 };
    const result = createRouter(
      EMBER_REACH,
      createClassicTraveller1981Rules(ship, state),
    ).findRoute('aster', 'drift');
    if (result.status !== 'reachable') throw new Error('Expected route');
    const voyage = presentVoyage(result, 60, 'unknown', true);
    expect(voyage.operatingConsumed).toBe(0);
    expect(voyage.legs[0]?.operatingFuelConsumedTons).toBe(0);
    const text = passageMarkdown({
      chart: { title: 'Chart', source: 'Source', worlds: EMBER_REACH },
      passage: result,
      preference: 'lowest-fuel-cost',
      ship,
      state,
      worldById,
    });
    expect(text).toContain('of 80 t capacity');
    expect(text).toContain('power plant consumed 0 t');
    expect(text).toContain('0 t plant fuel');
    const stationary = createRouter(
      EMBER_REACH,
      createClassicTraveller1981Rules(ship, state),
    ).findRoute('aster', 'aster');
    if (stationary.status !== 'reachable') throw new Error('Expected route');
    expect(
      passageMarkdown({
        chart: { title: 'Chart', source: 'Source', worlds: EMBER_REACH },
        passage: stationary,
        preference: 'lowest-fuel-cost',
        ship,
        state,
        worldById,
      }),
    ).toContain('60 t of 80 t capacity');
  });
  it('escapes chart and world names and preserves repeated visits and jump distances', () => {
    const result = router.findRoute('aster', 'orison');
    if (result.status !== 'reachable') throw new Error('Expected route');
    const renamed = worlds.map((world) =>
      world.id === 'serein' ? { ...world, name: 'Serein *[port]*' } : world,
    );
    const lookup = (id: string) => renamed.find((world) => world.id === id)!;
    const text = passageMarkdown({
      chart: { title: 'Chart #1', source: 'Source [A]', worlds: EMBER_REACH },
      passage: result,
      preference: 'lowest-fuel-cost',
      ship: SHIP,
      state: INITIAL_STATE,
      worldById: lookup,
    });
    expect(text).toContain('Chart \\#1');
    expect(text).toContain('Source \\[A\\]');
    const eventLines = text.split('\n').filter((line) => /^\d+\. /.test(line));
    expect(eventLines).toHaveLength(8);
    expect(
      eventLines.filter((line) => line.includes('**Serein \\*\\[port\\]\\***')),
    ).toHaveLength(2);
    expect(text.match(/ {3}- Jump /g)).toHaveLength(result.jumpCount);
    expect(eventLines[5]).toContain('Ilex');
    expect(eventLines[6]).toContain('Serein');
  });
});
