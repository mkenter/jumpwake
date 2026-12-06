import { describe, expect, it } from 'vitest';
import { generateSystem, SYSTEM_GENERATOR_VERSION } from './system';
import { generateWorldCharacteristics } from './worldCharacteristics';

describe('generated systems', () => {
  it('materializes deterministic, bounded, connected systems with consistent profiles', () => {
    const shapes = new Set<string>();
    let sparse = false;
    let rich = false;
    let moons = false;
    let satelliteWorld = false;
    for (let i = 0; i < 500; i++) {
      const seed = String(i);
      const system = generateSystem(seed);
      expect(system).toEqual(generateSystem(seed));
      expect(system.generatorVersion).toBe(SYSTEM_GENERATOR_VERSION);
      expect(system.profile).toEqual(generateWorldCharacteristics(seed));
      const ids = new Set(system.places.map(({ id }) => id));
      expect(ids.size).toBe(system.places.length);
      expect(system.places.length).toBeLessThanOrEqual(19);
      expect(system.relationships).toHaveLength(system.places.length - 1);
      expect(
        system.places.every(
          ({ position }) =>
            position.every(Number.isFinite) && Object.isFrozen(position),
        ),
      ).toBe(true);
      const star = system.places.find(({ kind }) => kind === 'star')!;
      const world = system.places.find(({ id }) => id === system.mainWorld)!;
      expect(world.kind).toBe('world');
      expect(system.places.some(({ kind }) => kind === 'gasGiant')).toBe(
        system.profile.characteristics.gasGiant,
      );
      for (const place of system.places.filter(({ id }) => id !== star.id)) {
        const parents = system.relationships.filter(
          ({ from }) => from === place.id,
        );
        expect(parents).toHaveLength(1);
        const parent = system.places.find(({ id }) => id === parents[0]!.to)!;
        expect(parent).toBeDefined();
        expect(
          place.kind === 'moon'
            ? parent.kind !== 'moon' && parent.kind !== 'star'
            : place.kind === 'world'
              ? parent.id === star.id || parent.kind === 'gasGiant'
              : parent.id === star.id,
        ).toBe(true);
      }
      satelliteWorld ||= system.relationships.some(
        ({ from, to }) => from === system.mainWorld && to !== star.id,
      );
      const major = system.places.filter(
        ({ kind }) => kind !== 'star' && kind !== 'moon',
      );
      sparse ||= system.places.length === 2;
      rich ||= major.length >= 4;
      moons ||= system.places.some(({ kind }) => kind === 'moon');
      shapes.add(
        system.places
          .map(({ kind, position }) => `${kind}:${position.join(',')}`)
          .join('|'),
      );
    }
    expect(sparse && rich && moons && satelliteWorld).toBe(true);
    expect(shapes.size).toBeGreaterThan(400);
  });
  it('gives different seeds disjoint objective IDs', () => {
    const first = generateSystem('0');
    const ids = new Set(first.places.map(({ id }) => id));
    expect(generateSystem('1').places.every(({ id }) => !ids.has(id))).toBe(
      true,
    );
  });
});
