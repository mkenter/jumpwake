import { describe, expect, it } from 'vitest';
import { createGeneratedAtlas } from './generatedAtlas';
import { validateSnapshot } from '../engine/snapshot';
import { applyLocalDisclosure } from '../engine/atlas';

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
  it('accepts materialized facts from a different generator version without regenerating', () => {
    const value = snapshot();
    value.system.profile.version = 'older' as never;
    value.system.profile.characteristics.size = 10;
    expect(() => validateSnapshot(value)).not.toThrow();
    expect(value.system.profile.characteristics.size).toBe(10);
    expect(value.system.profile.version).toBe('older');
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
  it('rejects non-star bodies orbiting each other instead of the star', () => {
    const value = snapshot();
    const bodies = value.system.places.filter((place) => place.kind !== 'star');
    value.system.relationships[0]!.to = bodies[1]!.id;
    value.system.relationships[1]!.to = bodies[0]!.id;
    expect(() => validateSnapshot(value)).toThrow('Incomplete system topology');
  });
  it('validates large topologies and still rejects an unconnected body', () => {
    const value = snapshot();
    const star = value.system.places.find((place) => place.kind === 'star')!;
    for (let i = 0; i < 4000; i++) {
      const id = `extra-${i}` as typeof star.id;
      value.system.places.push({ id, kind: 'secondary', position: [0, 0, 0] });
      value.system.relationships.push({
        from: id,
        to: star.id,
        kind: 'orbits',
      });
    }
    expect(() => validateSnapshot(value)).not.toThrow();
    value.system.relationships.pop();
    expect(() => validateSnapshot(value)).toThrow('Incomplete system topology');
  });
});
