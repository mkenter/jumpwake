import { describe, expect, it } from 'vitest';
import {
  acquireKnowledge,
  projectAtlas,
  type Claim,
  type KnowledgeId,
} from './atlas';
import { createGeneratedAtlas } from '../data/generatedAtlas';
import {
  profileContext,
  profileSlots,
  validateProfileValue,
} from './worldProfile';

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
  it('uses only evidence for the claim subject or shared evidence for either classification path', () => {
    const otherSubject = 'other-subject' as KnowledgeId;
    const evidenceView = {
      ...view,
      sources: [
        ...sources,
        { id: 'survey', description: 'Survey', kind: 'survey' as const },
      ],
      observations: [
        ...observations,
        {
          id: 'foreign-survey',
          source: 'survey',
          description: 'Other world',
          subject: otherSubject,
        },
        {
          id: 'foreign-rumour',
          source: 'other',
          description: 'Other world',
          subject: otherSubject,
        },
        { id: 'shared-survey', source: 'survey', description: 'Shared survey' },
        { id: 'shared-rumour', source: 'other', description: 'Shared rumour' },
      ],
    };
    expect(
      profileSlots([claim('a', 2, 'foreign-survey')], evidenceView)[1]?.status,
    ).toBe('uncertain');
    expect(
      profileSlots(
        [claim('a', 2, 'rumour'), claim('b', 2, 'foreign-rumour')],
        evidenceView,
      )[1]?.status,
    ).toBe('uncertain');
    expect(
      profileSlots([claim('a', 2, 'shared-survey')], evidenceView)[1]?.status,
    ).toBe('established');
    expect(
      profileSlots(
        [claim('a', 2, 'rumour'), claim('b', 2, 'shared-rumour')],
        evidenceView,
      )[1]?.status,
    ).toBe('established');
  });

  it.each([
    [0, 'no atmosphere'],
    [1, 'a trace atmosphere'],
  ] as const)(
    'attributes atmosphere rating %i to reports',
    (rating, meaning) => {
      const atmosphere = {
        ...claim('a', rating, 'shared'),
        field: 'atmosphere',
      };
      const surveyView = {
        ...view,
        sources: [
          { id: 'survey', description: 'Survey', kind: 'survey' as const },
        ],
        observations: [
          { id: 'shared', source: 'survey', description: 'Survey' },
        ],
      };
      expect(profileContext(profileSlots([atmosphere], surveyView))).toContain(
        `The acquired reports describe ${meaning}.`,
      );
    },
  );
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
  it('derives context only from established, unambiguous characteristics', () => {
    const surveyView = {
      ...view,
      sources: [
        { id: 'survey', description: 'Survey', kind: 'survey' as const },
      ],
      observations: [
        { id: 'survey', source: 'survey', description: 'Survey', subject },
      ],
    };
    const characteristic = (
      id: string,
      field: string,
      value: number,
    ): Claim => ({ id, subject, field, value, evidence: ['survey'] });
    const claims = [
      characteristic('size', 'size', 5),
      characteristic('air', 'atmosphere', 6),
      characteristic('water', 'hydrographics', 7),
      characteristic('population', 'population', 0),
    ];
    const context = profileContext(profileSlots(claims, surveyView));
    expect(context).toContain('standard atmosphere');
    expect(context).toContain('approximately 70%');
    expect(context).toContain('uninhabited');
    const disputed = profileContext(
      profileSlots(
        [...claims, characteristic('contradiction', 'atmosphere', 0)],
        surveyView,
      ),
    );
    expect(disputed).not.toContain('atmosphere');
    expect(
      profileContext(profileSlots([claim('rumour', 0, 'rumour')], view)),
    ).not.toContain('small body');
  });
});
