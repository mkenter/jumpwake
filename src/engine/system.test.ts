import { describe, expect, it } from 'vitest';
import { STARTER_ATLAS } from '../data/starterAtlas';
import { generateSystem } from './system';
import { generateWorldCharacteristics } from './worldCharacteristics';

describe('generated systems', () => {
  it('preserves profiles and creates valid endpoints across seeds', () => {
    const presence = new Set<boolean>();
    let zeros = false;
    for (let i = 0; i < 200; i++) {
      const seed = String(i);
      const system = generateSystem(seed);
      expect(system).toEqual(generateSystem(seed));
      expect(system.profile).toEqual(generateWorldCharacteristics(seed));
      expect(Object.isFrozen(system.profile.characteristics)).toBe(true);
      presence.add(system.profile.characteristics.gasGiant);
      zeros ||= Object.values(system.profile.characteristics).includes(0);
      const ids = new Set(system.places.map(({ id }) => id));
      expect(ids.size).toBe(system.places.length);
      expect(
        new Set(system.places.map(({ position }) => JSON.stringify(position)))
          .size,
      ).toBe(system.places.length);
      expect(
        system.places.every(
          ({ position }) =>
            position.every(Number.isFinite) && Object.isFrozen(position),
        ),
      ).toBe(true);
      expect(
        system.places.filter(({ kind }) => kind === 'gasGiant'),
      ).toHaveLength(system.profile.characteristics.gasGiant ? 1 : 0);
      for (const relationship of system.relationships) {
        expect(ids.has(relationship.from)).toBe(true);
        expect(ids.has(relationship.to)).toBe(true);
      }
    }
    expect(presence.size).toBe(2);
    expect(zeros).toBe(true);
  });
  it('uses distinct stable IDs for different seeds', () => {
    const first = generateSystem('0');
    const second = generateSystem('1');
    const ids = first.places.map(({ id }) => id);
    expect(second.places.every(({ id }) => !ids.includes(id))).toBe(true);
    expect(generateSystem('0').places.map(({ id }) => id)).toEqual(ids);
    expect(JSON.stringify(STARTER_ATLAS)).not.toContain(ids[0]);
  });
});
