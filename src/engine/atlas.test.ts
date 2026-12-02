import { describe, expect, it } from 'vitest';
import {
  STARTER_ATLAS,
  STARTER_CONTEXT,
  STARTER_KNOWLEDGE,
} from '../data/starterAtlas';
import {
  acquireKnowledge,
  projectAtlas,
  type Claim,
  type KnowledgeId,
} from './atlas';

describe('atlas projection', () => {
  it('exposes only acquired claims and relationships with disclosed endpoints', () => {
    const hidden = 'hidden' as KnowledgeId;
    const knowledge = acquireKnowledge(STARTER_KNOWLEDGE, {
      relationships: [
        {
          from: hidden,
          to: STARTER_KNOWLEDGE.subjects[0]!.id,
          kind: 'orbits',
          evidence: [],
        },
      ],
    });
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
