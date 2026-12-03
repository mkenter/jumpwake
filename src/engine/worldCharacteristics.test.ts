import { describe, expect, it } from 'vitest';
import {
  characteristicsFromRolls,
  encodeCharacteristic,
  generateWorldCharacteristics,
  WORLD_CHARACTERISTICS_VERSION,
  type CharacteristicRolls,
} from './worldCharacteristics';

const baseline: CharacteristicRolls = {
  starport: 7,
  gasGiant: 7,
  size: 8,
  atmosphere: 7,
  hydrographics: 7,
  population: 8,
  government: 7,
  lawLevel: 7,
  techLevel: 4,
};
const profile = (changes: Partial<CharacteristicRolls> = {}) =>
  characteristicsFromRolls({ ...baseline, ...changes });

describe('world characteristics', () => {
  it('maps every port and gas-giant threshold', () => {
    expect(
      Array.from(
        { length: 11 },
        (_, i) => profile({ starport: i + 2 }).starport,
      ),
    ).toEqual(['A', 'A', 'A', 'B', 'B', 'C', 'C', 'D', 'E', 'E', 'X']);
    expect(profile({ gasGiant: 9 }).gasGiant).toBe(true);
    expect(profile({ gasGiant: 10 }).gasGiant).toBe(false);
  });

  it('uses preceding characteristics, including zero size and hydrographic modifiers', () => {
    expect(profile()).toEqual({
      starport: 'C',
      size: 6,
      atmosphere: 6,
      hydrographics: 6,
      population: 6,
      government: 6,
      lawLevel: 6,
      techLevel: 6,
      gasGiant: true,
    });
    expect(
      profile({ size: 2, atmosphere: 12, hydrographics: 12 }),
    ).toMatchObject({ size: 0, atmosphere: 0, hydrographics: 0 });
    // Distinguish the atmosphere dependency from the size dependency.
    expect(
      profile({ size: 10, atmosphere: 3, hydrographics: 7 }),
    ).toMatchObject({ size: 8, atmosphere: 4, hydrographics: 4 });
    expect(
      profile({ size: 8, atmosphere: 2, hydrographics: 12 }).hydrographics,
    ).toBe(2);
    expect(
      profile({ size: 12, atmosphere: 7, hydrographics: 7 }).hydrographics,
    ).toBe(6);
    expect(
      profile({ size: 12, atmosphere: 6, hydrographics: 12 }).hydrographics,
    ).toBe(10);
    expect(
      profile({ population: 2, government: 2, lawLevel: 2 }),
    ).toMatchObject({ population: 0, government: 0, lawLevel: 0 });
    expect(
      profile({ population: 12, government: 12, lawLevel: 12 }),
    ).toMatchObject({ population: 10, government: 15, lawLevel: 20 });
  });

  it('applies all technology modifier categories and clamps the lower bound', () => {
    expect(
      profile({
        starport: 12,
        size: 2,
        population: 2,
        government: 2,
        techLevel: 1,
      }).techLevel,
    ).toBe(1);
    expect(
      profile({
        starport: 12,
        size: 8,
        atmosphere: 7,
        population: 8,
        government: 7,
        techLevel: 1,
      }).techLevel,
    ).toBe(0);
    expect(
      profile({
        starport: 2,
        size: 2,
        population: 12,
        government: 2,
        techLevel: 6,
      }).techLevel,
    ).toBe(20);
    expect(profile({ population: 12, government: 10 }).government).toBe(13);
    expect(profile({ population: 12, government: 10 }).techLevel).toBe(8);
    expect(profile({ size: 12, atmosphere: 12 }).atmosphere).toBe(15);
    expect(profile({ size: 12, atmosphere: 12 }).techLevel).toBe(8);
  });

  it('rejects impossible rolls and encodes numeric values without ambiguous letters', () => {
    for (const [key, value] of [
      ['size', 1],
      ['lawLevel', 13],
      ['techLevel', 0],
      ['techLevel', 1.5],
    ] as const) {
      expect(() => profile({ [key]: value })).toThrow(RangeError);
    }
    expect([0, 9, 10, 15, 18, 20].map(encodeCharacteristic)).toEqual([
      '0',
      '9',
      'A',
      'F',
      'J',
      'L',
    ]);
    expect(() => encodeCharacteristic(-1)).toThrow(RangeError);
    expect(() => encodeCharacteristic(34)).toThrow(RangeError);
  });

  it('is repeatable and varies across seeds while keeping generated values bounded', () => {
    const first = generateWorldCharacteristics('synthetic seed');
    expect(first).toEqual(
      generateWorldCharacteristics(
        'synthetic seed',
        WORLD_CHARACTERISTICS_VERSION,
      ),
    );
    expect(first).toEqual({
      version: '1',
      seed: 'synthetic seed',
      characteristics: {
        starport: 'C',
        size: 6,
        atmosphere: 6,
        hydrographics: 6,
        population: 6,
        government: 9,
        lawLevel: 9,
        techLevel: 7,
        gasGiant: true,
      },
    });
    const worlds = Array.from(
      { length: 1000 },
      (_, i) => generateWorldCharacteristics(String(i)).characteristics,
    );
    expect(
      new Set(worlds.map((world) => JSON.stringify(world))).size,
    ).toBeGreaterThan(900);
    for (const w of worlds) {
      expect(w.size).toBeGreaterThanOrEqual(0);
      expect(w.size).toBeLessThanOrEqual(10);
      expect(w.atmosphere).toBeGreaterThanOrEqual(0);
      expect(w.atmosphere).toBeLessThanOrEqual(15);
      expect(w.hydrographics).toBeGreaterThanOrEqual(0);
      expect(w.hydrographics).toBeLessThanOrEqual(10);
      expect(w.population).toBeGreaterThanOrEqual(0);
      expect(w.population).toBeLessThanOrEqual(10);
      expect(w.government).toBeGreaterThanOrEqual(0);
      expect(w.government).toBeLessThanOrEqual(15);
      expect(w.lawLevel).toBeGreaterThanOrEqual(0);
      expect(w.lawLevel).toBeLessThanOrEqual(20);
      expect(w.techLevel).toBeGreaterThanOrEqual(0);
      expect(w.techLevel).toBeLessThanOrEqual(20);
      if (w.size === 0) expect([w.atmosphere, w.hydrographics]).toEqual([0, 0]);
    }
    expect(() => generateWorldCharacteristics('seed', '2' as '1')).toThrow(
      RangeError,
    );
  });
});
