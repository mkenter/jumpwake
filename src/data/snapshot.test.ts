import { describe, expect, it } from 'vitest';
import { createGeneratedAtlas } from './generatedAtlas';
import { validateSnapshot } from '../engine/snapshot';
import { applyLocalDisclosure } from '../engine/atlas';
import { parseBackup, serializeBackup } from '../engine/backup';

type Mutable<T> = T extends string | number | boolean
  ? T
  : T extends readonly (infer U)[]
    ? Mutable<U>[]
    : T extends object
      ? { -readonly [K in keyof T]: Mutable<T[K]> }
      : T;

function snapshot() {
  const { system, knowledge, context } = createGeneratedAtlas('snapshot-test');
  const result = structuredClone({
    schemaVersion: 1,
    revision: 1,
    system,
    state: { knowledge, location: context.initialLocation, acquired: [] },
    context,
  });
  return result as unknown as Mutable<typeof result>;
}

describe('snapshot validation', () => {
  it('preserves older version 2 materialized names and data through backup', () => {
    const value = snapshot();
    value.system.generatorVersion = '2' as never;
    for (const place of value.system.places) delete place.name;
    const name = value.state.knowledge.claims.find(
      (claim) => claim.field === 'name',
    )!;
    name.value = 'Old survey name';
    const original = structuredClone(value);
    validateSnapshot(value);
    expect(parseBackup(serializeBackup(value))).toEqual(original);
  });
  it('rejects missing or duplicate names in newly materialized systems', () => {
    const missing = snapshot();
    delete missing.system.places[0]!.name;
    expect(() => validateSnapshot(missing)).toThrow(/name/);
    const duplicate = snapshot();
    duplicate.system.places[1]!.name = duplicate.system.places[0]!.name!;
    expect(() => validateSnapshot(duplicate)).toThrow(/name/);
  });
  it('accepts materialized facts from a different generator version without regenerating', () => {
    const value = snapshot();
    value.system.profile.version = 'older' as never;
    value.system.profile.characteristics.size = 10;
    expect(() => validateSnapshot(value)).not.toThrow();
    expect(value.system.profile.characteristics.size).toBe(10);
    expect(value.system.profile.version).toBe('older');
  });
  it('validates generated snapshots across sparse and hierarchical systems', () => {
    for (let i = 0; i < 200; i++) {
      const { system, knowledge, context } = createGeneratedAtlas(String(i));
      const value = {
        schemaVersion: 1,
        revision: 1,
        system,
        state: { knowledge, location: context.initialLocation, acquired: [] },
        context,
      };
      expect(() => validateSnapshot(value)).not.toThrow();
    }
  });
  it('accepts a disclosure after its additions have been acquired', () => {
    const { system, knowledge, context } = createGeneratedAtlas('test');
    const offer = context.disclosures![0]!;
    const state = applyLocalDisclosure(
      { knowledge, location: context.initialLocation, acquired: [] },
      context.disclosures!,
      { id: offer.id, revision: offer.revision, location: offer.location },
    );
    expect(() =>
      validateSnapshot({
        schemaVersion: 1,
        revision: 1,
        system,
        state,
        context,
      }),
    ).not.toThrow();
  });
  it('validates offers whose records depend on an earlier offer', () => {
    const value = snapshot();
    const offer = value.context.disclosures![0]!;
    offer.change.sources = [
      { id: 'dependency', description: 'Terminal', kind: 'survey' },
    ];
    value.context.disclosures!.push({
      ...offer,
      id: 'dependent',
      change: {
        observations: [
          {
            id: 'dependent-observation',
            source: 'dependency',
            subject: value.state.location,
            description: 'A report',
          },
        ],
      },
    });
    expect(() => validateSnapshot(value)).not.toThrow();
  });
  it('rejects invalid schema, revision, objective facts, references and knowledge', () => {
    const cases: ((value: ReturnType<typeof snapshot>) => void)[] = [
      (v) => {
        v.schemaVersion = 2;
      },
      (v) => {
        v.revision = 0;
      },
      (v) => {
        v.system.places[1]!.id = v.system.places[0]!.id;
      },
      (v) => {
        v.system.relationships[0]!.to = 'missing' as never;
      },
      (v) => {
        v.system.places = [];
        v.system.relationships = [];
      },
      (v) => {
        const offer = v.context.disclosures![0]!;
        v.state.acquired = [
          { id: offer.id, revision: offer.revision },
        ] as never;
      },
      (v) => {
        v.system.profile.characteristics.size = 99 as never;
      },
      (v) => {
        v.state.location = 'missing' as never;
      },
      (v) => {
        v.state.knowledge.subjects[0]!.objective = 'missing' as never;
      },
      (v) => {
        v.state.knowledge.claims[0]!.evidence = ['missing'];
      },
      (v) => {
        v.state.knowledge.subjects.push(v.state.knowledge.subjects[0]!);
      },
      (v) => {
        v.context.disclosures![0]!.location = 'missing' as never;
      },
    ];
    for (const change of cases) {
      const value = snapshot();
      change(value);
      expect(() => validateSnapshot(value)).toThrow();
    }
  });
  it('rejects malformed untrusted structures', () => {
    for (const value of [
      null,
      {},
      { ...snapshot(), state: null },
      {
        ...snapshot(),
        state: { ...snapshot().state, knowledge: { subjects: [null] } },
      },
    ]) {
      expect(() => validateSnapshot(value)).toThrow();
    }
  });
  it('rejects invalid hierarchy, generator versions, counts and profile mismatch', () => {
    const mutations: ((value: ReturnType<typeof snapshot>) => void)[] = [
      (v) => {
        v.system.generatorVersion = 'future' as never;
      },
      (v) => {
        v.system.mainWorld = 'missing' as never;
      },
      (v) => {
        v.system.relationships.push(v.system.relationships[0]!);
      },
      (v) => {
        v.system.relationships.pop();
      },
      (v) => {
        v.system.profile.characteristics.gasGiant =
          !v.system.profile.characteristics.gasGiant;
      },
      (v) => {
        v.system.places[0]!.position = [Infinity, 0, 0];
      },
      (v) => {
        const star = v.system.places.find((p) => p.kind === 'star')!;
        for (let i = 0; i < 20; i++) {
          const id = `extra-${i}` as typeof star.id;
          v.system.places.push({ id, kind: 'secondary', position: [i, 0, 0] });
          v.system.relationships.push({
            from: id,
            to: star.id,
            kind: 'orbits',
          });
        }
      },
      (v) => {
        const nonStar = v.system.places.filter((p) => p.kind !== 'star');
        v.system.relationships[0]!.to = nonStar[1]!.id;
        v.system.relationships[1]!.to = nonStar[0]!.id;
      },
    ];
    for (const mutate of mutations) {
      const value = snapshot();
      mutate(value);
      expect(() => validateSnapshot(value)).toThrow();
    }
  });
  it('preserves legacy materialized systems without a topology generator version', () => {
    const value = snapshot();
    const star = value.system.places.find((p) => p.kind === 'star')!;
    const world = value.system.places.find(
      (p) => p.id === value.system.mainWorld,
    )!;
    // Model the original three-body format independently of current generation.
    const secondary = {
      id: 'old-secondary' as typeof star.id,
      kind: 'secondary' as const,
      position: [0, 0, -12] as [number, number, number],
    };
    value.system = {
      profile: value.system.profile,
      places: [star, world, secondary],
      relationships: [
        { from: world.id, to: star.id, kind: 'orbits' },
        { from: secondary.id, to: star.id, kind: 'orbits' },
      ],
    } as typeof value.system;
    value.state.knowledge = {
      subjects: [{ id: 'main-world' as never, objective: world.id }],
      sources: [],
      observations: [],
      claims: [],
      relationships: [],
    };
    value.context = {
      initialLocation: 'main-world' as never,
      allowedClaims: [],
      disclosures: [],
    };
    const before = JSON.stringify(value);
    expect(() => validateSnapshot(value)).not.toThrow();
    expect(JSON.stringify(value)).toBe(before);
    validateSnapshot(value);
    expect(parseBackup(serializeBackup(value))).toEqual(value);
  });
});
