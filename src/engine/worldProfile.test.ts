import { describe, expect, it } from 'vitest';
import {
  acquireKnowledge,
  projectAtlas,
  type Claim,
  type KnowledgeId,
} from './atlas';
import { createGeneratedAtlas } from '../data/generatedAtlas';
import { profileSlots, validateProfileValue } from './worldProfile';

const subject = 'subject' as KnowledgeId;
const sources = [
  { id: 'rumour', description: 'Rumour', kind: 'secondhand' as const },
  { id: 'other', description: 'Other report', kind: 'secondhand' as const },
];
const observations = sources.map((source) => ({
  id: source.id,
  source: source.id,
  description: source.description,
  subject,
}));
const claim = (id: string, value: number, evidence: string): Claim => ({
  id,
  field: 'size',
  value,
  subject,
  evidence: [evidence],
});
const view = {
  subjects: [],
  relationships: [],
  sources,
  observations,
  evidenceLinks: [],
};

describe('world profile from acquired claims', () => {
  it('distinguishes unknown, zero, uncorroborated, corroborated and disputed values', () => {
    expect(profileSlots([], view)[1]).toMatchObject({
      symbol: '?',
      status: 'unknown',
    });
    expect(profileSlots([claim('a', 0, 'rumour')], view)[1]).toMatchObject({
      symbol: '0',
      status: 'uncertain',
    });
    expect(
      profileSlots([claim('a', 0, 'rumour'), claim('b', 0, 'other')], view)[1],
    ).toMatchObject({ symbol: '0', status: 'established' });
    expect(
      profileSlots([claim('a', 0, 'rumour'), claim('b', 10, 'other')], view)[1],
    ).toMatchObject({ symbol: '?', status: 'disputed' });
    expect(profileSlots([claim('a', 10, 'rumour')], view)[1]?.symbol).toBe('A');
  });
  it('validates every canonical field without rejecting descriptive claims', () => {
    for (const [field, value] of [
      ['starport', 'F'],
      ['size', -1],
      ['atmosphere', 16],
      ['hydrographics', 11],
      ['population', 1.5],
      ['government', '2'],
      ['lawLevel', 21],
      ['techLevel', NaN],
      ['gasGiant', 'false'],
    ] as const) {
      expect(() => validateProfileValue(field, value)).toThrow();
    }
    const initial = {
      subjects: [{ id: subject }],
      sources: [],
      observations: [],
      claims: [],
      relationships: [],
    };
    expect(() =>
      acquireKnowledge(initial, {
        claims: [{ ...claim('bad', 11, 'rumour'), evidence: [] }],
      }),
    ).toThrow(/Size must/);
    expect(
      acquireKnowledge(initial, {
        claims: [
          {
            id: 'narrative',
            subject,
            field: 'description',
            value: 'A rumour',
            evidence: [],
          },
        ],
      }).claims,
    ).toHaveLength(1);
  });
  it('shows the generated opening as a complete established survey', () => {
    const { knowledge, context } = createGeneratedAtlas('13');
    const view = projectAtlas(knowledge, context);
    const slots = profileSlots(
      view.subjects.find((s) => s.id === context.initialLocation)!.claims,
      view,
    );
    expect(slots).toHaveLength(9);
    expect(
      slots.every(
        (slot) =>
          slot.status === 'established' &&
          slot.claims[0]?.evidence.includes('public-survey'),
      ),
    ).toBe(true);
    expect(slots[0]?.symbol).toBe('X');
  });
});
