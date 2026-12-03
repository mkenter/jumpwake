import { describe, expect, it } from 'vitest';
import {
  STARTER_ATLAS,
  STARTER_CONTEXT,
  STARTER_KNOWLEDGE,
} from '../data/starterAtlas';
import {
  acquireKnowledge,
  declareLocation,
  projectAtlas,
  type Claim,
  type KnowledgeId,
} from './atlas';

describe('atlas projection', () => {
  it('exposes only acquired claims and relationships with disclosed endpoints', () => {
    const hidden = 'hidden' as KnowledgeId;
    const knowledge = {
      ...STARTER_KNOWLEDGE,
      relationships: [
        ...STARTER_KNOWLEDGE.relationships,
        {
          from: hidden,
          to: STARTER_KNOWLEDGE.subjects[0]!.id,
          kind: 'orbits',
          evidence: [],
        },
      ],
    };
    const view = projectAtlas(knowledge, STARTER_CONTEXT);
    expect(view.subjects).toHaveLength(5);
    expect(
      view.subjects
        .find((subject) => subject.id === 'rumour')
        ?.claims.some((claim) => claim.field === 'position'),
    ).toBe(false);
    expect(view.relationships).toHaveLength(1);
    expect(JSON.stringify(view)).not.toContain('Veil');
    expect(projectAtlas(knowledge, STARTER_CONTEXT)).toEqual(view);
  });
  it('includes local claims only when allowed and preserves position precision and evidence', () => {
    const localClaim: Claim = {
      id: 'local-position',
      subject: 'rumour' as KnowledgeId,
      field: 'position',
      value: [42, 1, 0],
      precision: 'approximate',
      evidence: ['local-report'],
    };
    const without = projectAtlas(STARTER_KNOWLEDGE, STARTER_CONTEXT);
    const withLocal = projectAtlas(STARTER_KNOWLEDGE, {
      ...STARTER_CONTEXT,
      allowedClaims: [localClaim],
    });
    expect(
      without.subjects.find(({ id }) => id === 'rumour')?.claims,
    ).not.toContainEqual(localClaim);
    expect(
      withLocal.subjects.find(({ id }) => id === 'rumour')?.claims,
    ).toContainEqual(localClaim);
    expect(
      withLocal.subjects.find(({ id }) => id === 'world')?.claims,
    ).toContainEqual({
      id: 'position-world',
      subject: 'world',
      field: 'position',
      value: [10, 0, 0],
      precision: 'approximate',
      evidence: ['survey-record'],
    });
  });
  it('retains evidence and does not mutate objective facts when acquiring knowledge', () => {
    const before = structuredClone(STARTER_ATLAS);
    const updated = acquireKnowledge(STARTER_KNOWLEDGE, {
      observations: [
        { id: 'new', source: 'survey', description: 'New record' },
      ],
    });
    expect(updated.observations.map((item) => item.id)).toEqual([
      'survey-record',
      'new',
    ]);
    expect(STARTER_KNOWLEDGE.observations).toHaveLength(1);
    expect(STARTER_ATLAS).toEqual(before);
  });
});

describe('knowledge changes', () => {
  const subject = 'unverified' as KnowledgeId;
  it('accepts a subject without an objective counterpart and links evidence added in the same change', () => {
    const updated = acquireKnowledge(STARTER_KNOWLEDGE, {
      subjects: [{ id: subject }],
      sources: [{ id: 'witness', description: 'Witness' }],
      observations: [
        { id: 'report', source: 'witness', description: 'Report' },
      ],
      claims: [
        {
          id: 'rumour-name',
          subject,
          field: 'name',
          value: 'Unknown vessel',
          precision: 'approximate',
          evidence: ['report', 'survey-record'],
        },
      ],
    });
    expect(
      projectAtlas(updated, STARTER_CONTEXT).subjects.find(
        ({ id }) => id === subject,
      )?.claims[0]?.evidence,
    ).toEqual(['report', 'survey-record']);
    expect(updated.observations).toContainEqual(
      STARTER_KNOWLEDGE.observations[0],
    );
  });

  it('rejects duplicate identifiers and invalid references atomically', () => {
    const original = structuredClone(STARTER_KNOWLEDGE);
    const badChanges: Partial<typeof STARTER_KNOWLEDGE>[] = [
      { subjects: [{ id: STARTER_KNOWLEDGE.subjects[0]!.id }] },
      { sources: [{ id: 'survey', description: 'duplicate' }] },
      {
        observations: [
          { id: 'survey-record', source: 'survey', description: 'duplicate' },
        ],
      },
      { observations: [{ id: 'bad', source: 'missing', description: 'bad' }] },
      { claims: [STARTER_KNOWLEDGE.claims[0]!] },
      {
        claims: [
          {
            id: 'bad',
            subject,
            field: 'name',
            value: 'X',
            precision: 'exact',
            evidence: [],
          },
        ],
      },
      {
        relationships: [
          {
            from: subject,
            to: STARTER_KNOWLEDGE.subjects[0]!.id,
            kind: 'orbits',
            evidence: [],
          },
        ],
      },
      {
        relationships: [
          {
            from: STARTER_KNOWLEDGE.subjects[0]!.id,
            to: STARTER_KNOWLEDGE.subjects[1]!.id,
            kind: 'orbits',
            evidence: ['missing'],
          },
        ],
      },
      {
        claims: [
          {
            id: 'bad',
            subject: STARTER_KNOWLEDGE.subjects[0]!.id,
            field: 'name',
            value: 'X',
            precision: 'exact',
            evidence: ['missing'],
          },
        ],
      },
    ];
    for (const change of badChanges)
      expect(() => acquireKnowledge(STARTER_KNOWLEDGE, change)).toThrow();
    expect(STARTER_KNOWLEDGE).toEqual(original);
  });

  it('rejects malformed values and precision', () => {
    const base = {
      id: 'bad',
      subject: STARTER_KNOWLEDGE.subjects[0]!.id,
      field: 'position',
      precision: 'exact',
      evidence: [],
    };
    for (const claim of [
      { ...base, value: [1, 2] },
      { ...base, value: [1, 2, Infinity] },
      { ...base, field: 'name', value: [1, 2, 3] },
      { ...base, field: 'name', value: '  ' },
      { ...base, value: [1, 2, 3], precision: 'unknown' },
    ])
      expect(() =>
        acquireKnowledge(STARTER_KNOWLEDGE, { claims: [claim as Claim] }),
      ).toThrow();
  });
});

describe('starter context', () => {
  it('orients the initial location with disclosed spatial evidence', () => {
    const view = projectAtlas(STARTER_KNOWLEDGE, STARTER_CONTEXT);
    for (const id of [STARTER_CONTEXT.initialLocation, 'star', 'world']) {
      const position = view.subjects
        .find((subject) => subject.id === id)
        ?.claims.find((claim) => claim.field === 'position');
      expect(position?.evidence).toContain('survey-record');
    }
  });

  it('projects identical views when hidden objective facts differ', () => {
    const alternate = structuredClone(STARTER_ATLAS);
    const hidden = alternate.subjects.find(({ id }) => id === 'hidden')!;
    hidden.name = 'Different secret';
    hidden.position = [-999, 123, 0];
    expect(alternate).not.toEqual(STARTER_ATLAS);
    expect(projectAtlas(STARTER_KNOWLEDGE, STARTER_CONTEXT)).toEqual(
      projectAtlas(
        structuredClone(STARTER_KNOWLEDGE),
        structuredClone(STARTER_CONTEXT),
      ),
    );
    expect(
      JSON.stringify(projectAtlas(STARTER_KNOWLEDGE, STARTER_CONTEXT)),
    ).not.toContain(hidden.name);
  });
});

describe('location declarations', () => {
  it('accepts known and provisional subjects without changing knowledge', () => {
    const provisional = 'provisional' as KnowledgeId;
    const knowledge = acquireKnowledge(STARTER_KNOWLEDGE, {
      subjects: [{ id: provisional }],
    });
    for (const subject of [STARTER_CONTEXT.initialLocation, provisional]) {
      const result = declareLocation(knowledge, { subject });
      expect(result).toEqual({ knowledge, location: subject });
      expect(result.knowledge).toBe(knowledge);
    }
    expect(() =>
      declareLocation(knowledge, { subject: 'absent' as KnowledgeId }),
    ).toThrow('Unknown location subject');
  });

  it('creates separate player-known references without searching or changing objective facts', () => {
    const original = structuredClone(STARTER_KNOWLEDGE);
    const objective = structuredClone(STARTER_ATLAS);
    const first = declareLocation(STARTER_KNOWLEDGE, { label: ' Veil ' });
    const second = declareLocation(first.knowledge, { label: 'Veil' });
    expect(first.location).not.toBe(second.location);
    expect(first.knowledge.subjects.at(-1)).toEqual({
      id: first.location,
      declaredLabel: true,
    });
    expect(first.knowledge.claims.at(-1)).toMatchObject({
      subject: first.location,
      field: 'name',
      value: 'Veil',
      evidence: [],
    });
    expect(
      first.knowledge.claims.filter(
        (c) => c.subject === first.location && c.field === 'position',
      ),
    ).toHaveLength(0);
    expect(STARTER_KNOWLEDGE).toEqual(original);
    expect(STARTER_ATLAS).toEqual(objective);
    expect(() => declareLocation(STARTER_KNOWLEDGE, { label: '  ' })).toThrow();
  });

  it('avoids collisions with both existing subject and claim identifiers', () => {
    const knowledge = acquireKnowledge(STARTER_KNOWLEDGE, {
      subjects: [{ id: 'declared-1' as KnowledgeId }],
      claims: [
        {
          id: 'declared-name-2',
          subject: 'declared-1' as KnowledgeId,
          field: 'name',
          value: 'X',
          precision: 'exact',
          evidence: [],
        },
      ],
    });
    expect(declareLocation(knowledge, { label: 'New' }).location).toBe(
      'declared-3',
    );
  });
});

describe('local disclosure commands', () => {
  it('rejects a consultation whose explicitly referenced source is not yet known', async () => {
    const { applyLocalDisclosure, eligibleLocalSources } =
      await import('./atlas');
    const location = STARTER_CONTEXT.initialLocation;
    const state = { knowledge: STARTER_KNOWLEDGE, location, acquired: [] };
    const offer = {
      id: 'terminal',
      revision: '1',
      location,
      mode: 'consultation' as const,
      source: 'terminal-source',
      change: {
        observations: [
          {
            id: 'terminal-report',
            source: 'terminal-source',
            description: 'Report',
          },
        ],
      },
    };
    expect(eligibleLocalSources(state, [offer])).toEqual([]);
    expect(applyLocalDisclosure(state, [offer], offer)).toBe(state);
    const missingSource = {
      id: offer.id,
      revision: offer.revision,
      location,
      mode: offer.mode,
      change: offer.change,
    };
    expect(eligibleLocalSources(state, [missingSource])).toEqual([]);
    expect(applyLocalDisclosure(state, [missingSource], missingSource)).toBe(
      state,
    );
    const known = {
      ...state,
      knowledge: {
        ...state.knowledge,
        sources: [
          ...state.knowledge.sources,
          { id: 'terminal-source', description: 'Terminal' },
        ],
      },
    };
    expect(eligibleLocalSources(known, [offer])).toEqual([
      { id: 'terminal', revision: '1' },
    ]);
    expect(
      applyLocalDisclosure(known, [offer], offer).knowledge.observations.at(-1)
        ?.description,
    ).toBe('Report');
  });
  it('acquires direct observations once and rejects stale consultations', async () => {
    const { applyLocalDisclosure, declareLocationWithObservations } =
      await import('./atlas');
    const location = STARTER_CONTEXT.initialLocation;
    const initial = { knowledge: STARTER_KNOWLEDGE, location, acquired: [] };
    const direct = {
      id: 'local',
      revision: '1',
      location,
      mode: 'observation' as const,
      change: {
        sources: [{ id: 'local-source', description: 'Local' }],
        observations: [
          {
            id: 'local-observation',
            source: 'local-source',
            description: 'Seen',
          },
        ],
      },
    };
    const first = declareLocationWithObservations(
      initial,
      { subject: location },
      [direct],
    );
    expect(first.knowledge.sources).toHaveLength(
      initial.knowledge.sources.length + 1,
    );
    expect(first.knowledge.observations).toContainEqual(
      direct.change.observations[0],
    );
    expect(
      declareLocationWithObservations(first, { subject: location }, [direct]),
    ).toEqual(first);
    const consult = {
      id: 'guide',
      revision: '2',
      location,
      mode: 'consultation' as const,
      source: 'survey',
      change: { sources: [{ id: 'guide-source', description: 'Guide' }] },
    };
    expect(
      applyLocalDisclosure(first, [consult], {
        id: 'guide',
        revision: '1',
        location,
      }),
    ).toBe(first);
    expect(
      applyLocalDisclosure(
        { ...first, location: 'elsewhere' as KnowledgeId },
        [consult],
        { id: 'guide', revision: '2', location },
      ).knowledge,
    ).toBe(first.knowledge);
    const acquired = applyLocalDisclosure(first, [consult], consult);
    expect(acquired.knowledge.sources.at(-1)?.id).toBe('guide-source');
    expect(applyLocalDisclosure(acquired, [consult], consult)).toBe(acquired);
  });
  it('preserves previous evidence across revisions and reveals relationships only when consulted', async () => {
    const { applyLocalDisclosure, eligibleLocalSources } =
      await import('./atlas');
    const location = STARTER_CONTEXT.initialLocation;
    const state = { knowledge: STARTER_KNOWLEDGE, location, acquired: [] };
    const hidden = 'new-place' as KnowledgeId;
    const first = {
      id: 'guide',
      revision: '1',
      location,
      mode: 'consultation' as const,
      source: 'survey',
      change: {
        subjects: [{ id: hidden }],
        relationships: [
          {
            from: location,
            to: hidden,
            kind: 'visits',
            evidence: ['survey-record'],
          },
        ],
      },
    };
    expect(eligibleLocalSources(state, [first])).toEqual([
      { id: 'guide', revision: '1' },
    ]);
    expect(
      projectAtlas(state.knowledge, STARTER_CONTEXT).subjects.some(
        (item) => item.id === hidden,
      ),
    ).toBe(false);
    const acquired = applyLocalDisclosure(state, [first], first);
    expect(
      projectAtlas(acquired.knowledge, STARTER_CONTEXT).relationships.some(
        (item) => item.to === hidden,
      ),
    ).toBe(true);
    const second = {
      ...first,
      revision: '2',
      change: {
        claims: [
          {
            id: 'revised-name',
            subject: hidden,
            field: 'name' as const,
            value: 'Updated',
            precision: 'exact' as const,
            evidence: ['survey-record'],
          },
        ],
      },
    };
    expect(applyLocalDisclosure(acquired, [second], first)).toBe(acquired);
    const updated = applyLocalDisclosure(acquired, [second], second);
    expect(updated.knowledge.relationships).toEqual(
      acquired.knowledge.relationships,
    );
    expect(updated.knowledge.claims.at(-1)?.value).toBe('Updated');
    expect(updated.acquired).toHaveLength(2);
  });
  it('rechecks availability and excludes ambiguous offers', async () => {
    const { applyLocalDisclosure, eligibleLocalSources } =
      await import('./atlas');
    const location = STARTER_CONTEXT.initialLocation;
    const state = { knowledge: STARTER_KNOWLEDGE, location, acquired: [] };
    const offer = {
      id: 'guide',
      revision: '1',
      location,
      mode: 'consultation' as const,
      source: 'survey',
      change: { sources: [{ id: 'guide-source', description: 'Guide' }] },
    };
    expect(eligibleLocalSources(state, [offer])).toHaveLength(1);
    expect(applyLocalDisclosure(state, [], offer)).toBe(state);
    expect(eligibleLocalSources(state, [offer, offer])).toEqual([]);
    expect(applyLocalDisclosure(state, [offer, offer], offer)).toBe(state);
    const newer = { ...offer, revision: '2' };
    expect(eligibleLocalSources(state, [offer, newer])).toEqual([]);
    expect(applyLocalDisclosure(state, [offer, newer], offer)).toBe(state);
    expect(applyLocalDisclosure(state, [offer, newer], newer)).toBe(state);
    const observation = { ...offer, mode: 'observation' as const };
    expect(eligibleLocalSources(state, [offer, observation])).toEqual([]);
    expect(applyLocalDisclosure(state, [offer, observation], offer)).toBe(
      state,
    );
    const { declareLocationWithObservations } = await import('./atlas');
    const result = declareLocationWithObservations(
      state,
      { subject: location },
      [observation, { ...observation, revision: '2' }],
    );
    expect(result.knowledge).toBe(state.knowledge);
    expect(result.acquired).toEqual([]);
  });
  it('never matches generated label identities to authored disclosures, including on later visits', async () => {
    const {
      applyLocalDisclosure,
      declareLocationWithObservations,
      eligibleLocalSources,
    } = await import('./atlas');
    const location = 'declared-1' as KnowledgeId;
    const initial = {
      knowledge: STARTER_KNOWLEDGE,
      location: STARTER_CONTEXT.initialLocation,
      acquired: [],
    };
    const observation = {
      id: 'o',
      revision: '1',
      location,
      mode: 'observation' as const,
      change: { sources: [{ id: 'secret', description: 'Secret' }] },
    };
    const consultation = { ...observation, mode: 'consultation' as const };
    const declared = declareLocationWithObservations(
      initial,
      { label: 'New' },
      [observation],
    );
    expect(declared.location).toBe(location);
    expect(declared.knowledge.sources).toEqual(initial.knowledge.sources);
    const revisited = declareLocationWithObservations(
      declared,
      { subject: location },
      [observation],
    );
    expect(revisited.knowledge.sources).toEqual(initial.knowledge.sources);
    expect(eligibleLocalSources(revisited, [consultation])).toEqual([]);
    expect(applyLocalDisclosure(revisited, [consultation], consultation)).toBe(
      revisited,
    );
  });
});
