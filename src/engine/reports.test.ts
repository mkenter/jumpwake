import { describe, expect, it } from 'vitest';
import {
  STARTER_ATLAS,
  STARTER_CONTEXT,
  STARTER_KNOWLEDGE,
} from '../data/starterAtlas';
import { acquireKnowledge, projectAtlas, type KnowledgeId } from './atlas';
import { applyReport, summarizeReports, type ReportInput } from './reports';

const known = (id: string) => id as KnowledgeId;
const report = (id: string, subject = known('world')): ReportInput => ({
  subject: { existing: subject },
  source: {
    new: { id: `source-${id}`, description: 'A contact', kind: 'secondhand' },
  },
  observation: {
    id,
    description: `Original wording for ${id}`,
    date: '1105-032',
  },
});

describe('attributed reports', () => {
  it('copies a new source so later caller mutations cannot change recorded evidence', () => {
    const source = {
      id: 'mutable',
      description: 'Original',
      kind: 'survey' as const,
    };
    const result = applyReport(STARTER_KNOWLEDGE, {
      ...report('source-copy'),
      source: { new: source },
    });
    source.description = 'Changed';
    expect(
      summarizeReports(result, known('world'))[0]?.source.description,
    ).toBe('Original');
  });
  it('preserves conflicting claims, corrections, corroboration, and their original evidence', () => {
    const objective = structuredClone(STARTER_ATLAS);
    const initial = structuredClone(STARTER_KNOWLEDGE);
    const first = applyReport(STARTER_KNOWLEDGE, {
      ...report('first'),
      claims: [
        { id: 'price-1', field: 'settlement price', value: 1200 },
        {
          id: 'position-1',
          field: 'position',
          value: [12, 2, 0],
          precision: 'approximate',
        },
      ],
      relationships: [{ id: 'orbit-1', to: known('star'), kind: 'orbits' }],
    });
    const corrected = applyReport(first, {
      ...report('correction'),
      source: {
        new: { id: 'survey-2', description: 'Survey crew', kind: 'survey' },
      },
      claims: [
        { id: 'price-2', field: 'settlement price', value: 900 },
        {
          id: 'position-2',
          field: 'position',
          value: [13, 2, 0],
          precision: 'approximate',
        },
      ],
      relationships: [{ id: 'orbit-2', to: known('moon'), kind: 'orbits' }],
      links: [
        {
          id: 'fix-price',
          kind: 'correction',
          targetType: 'claim',
          from: 'price-2',
          to: 'price-1',
        },
        {
          id: 'fix-orbit',
          kind: 'correction',
          targetType: 'relationship',
          from: 'orbit-2',
          to: 'orbit-1',
        },
      ],
    });
    const supported = applyReport(corrected, {
      ...report('support'),
      claims: [{ id: 'price-3', field: 'settlement price', value: 900 }],
      links: [
        {
          id: 'support-price',
          kind: 'corroboration',
          targetType: 'claim',
          from: 'price-3',
          to: 'price-2',
        },
      ],
    });
    expect(summarizeReports(supported, known('world'))).toMatchObject([
      {
        observation: {
          description: 'Original wording for first',
          date: '1105-032',
        },
        source: { kind: 'secondhand' },
        claims: [
          { id: 'price-1', value: 1200, evidence: ['first'] },
          { id: 'position-1', precision: 'approximate' },
        ],
        relationships: [{ id: 'orbit-1', evidence: ['first'] }],
      },
      {
        observation: { id: 'correction' },
        source: { kind: 'survey' },
        claims: [
          { id: 'price-2', evidence: ['correction'] },
          { id: 'position-2', evidence: ['correction'] },
        ],
        relationships: [{ id: 'orbit-2', evidence: ['correction'] }],
        links: [
          { id: 'fix-price', to: 'price-1' },
          { id: 'fix-orbit', to: 'orbit-1' },
        ],
      },
      {
        observation: { id: 'support' },
        claims: [{ id: 'price-3', evidence: ['support'] }],
        links: [{ id: 'support-price', to: 'price-2' }],
      },
    ]);
    const view = projectAtlas(supported, STARTER_CONTEXT);
    expect(
      view.subjects
        .find(({ id }) => id === 'world')
        ?.claims.filter(({ field }) => field === 'settlement price')
        .map(({ value }) => value),
    ).toEqual([1200, 900, 900]);
    expect(STARTER_KNOWLEDGE).toEqual(initial);
    expect(STARTER_ATLAS).toEqual(objective);
  });

  it('keeps new and similarly named subjects provisional and records explicit identity without merging', () => {
    const original = structuredClone(STARTER_ATLAS);
    const veil = known('reported-veil');
    const first = applyReport(STARTER_KNOWLEDGE, {
      ...report('veil'),
      subject: { new: veil },
      claims: [
        { id: 'veil-name', field: 'name', value: 'Veil' },
        {
          id: 'veil-position',
          field: 'position',
          value: null,
          precision: 'unknown',
        },
      ],
    });
    expect(first.subjects.at(-1)).toEqual({ id: veil });
    const namesake = applyReport(first, {
      ...report('namesake'),
      subject: { new: known('reported-haven') },
      claims: [{ id: 'namesake-name', field: 'name', value: 'Haven' }],
    });
    expect(namesake.subjects.at(-1)).toEqual({ id: known('reported-haven') });
    expect(first.claims.at(-1)).toMatchObject({
      value: null,
      precision: 'unknown',
    });
    const second = applyReport(first, {
      ...report('identify', veil),
      links: [{ id: 'identity', kind: 'identity', to: known('world') }],
    });
    expect(second.subjects.find(({ id }) => id === veil)).toEqual({ id: veil });
    expect(second.subjects.find(({ id }) => id === 'world')).toEqual(
      STARTER_KNOWLEDGE.subjects.find(({ id }) => id === 'world'),
    );
    expect(projectAtlas(second, STARTER_CONTEXT).evidenceLinks).toContainEqual({
      id: 'identity',
      kind: 'identity',
      from: veil,
      to: known('world'),
      observation: 'identify',
    });
    expect(STARTER_ATLAS).toEqual(original);
  });

  it('accepts text-only reports and retains approximate and unknown position precision', () => {
    const subject = known('new-place');
    const text = applyReport(STARTER_KNOWLEDGE, {
      ...report('text'),
      subject: { new: subject },
    });
    const positioned = applyReport(text, {
      ...report('coordinates', subject),
      claims: [
        {
          id: 'coordinates',
          field: 'position',
          value: [3, 4, 5],
          precision: 'approximate',
        },
      ],
    });
    const unknown = applyReport(positioned, {
      ...report('unknown', subject),
      claims: [
        {
          id: 'unknown-position',
          field: 'position',
          value: null,
          precision: 'unknown',
        },
      ],
    });
    const claims = projectAtlas(unknown, STARTER_CONTEXT).subjects.find(
      ({ id }) => id === subject,
    )!.claims;
    expect(claims).toMatchObject([
      { value: [3, 4, 5], precision: 'approximate' },
      { value: null, precision: 'unknown' },
    ]);
    expect(summarizeReports(unknown, subject)[0]).toMatchObject({
      observation: { description: 'Original wording for text' },
      claims: [],
    });
  });

  it('links a text-only report to earlier claims and relationships without changing them', () => {
    const before = structuredClone(STARTER_KNOWLEDGE);
    const updated = applyReport(STARTER_KNOWLEDGE, {
      ...report('note', known('moon')),
      links: [
        {
          id: 'name-ref',
          kind: 'reference',
          targetType: 'claim',
          to: 'name-moon',
        },
        {
          id: 'orbit-ref',
          kind: 'reference',
          targetType: 'relationship',
          to: 'moon-orbits-world',
        },
      ],
    });
    expect(summarizeReports(updated, known('moon'))[0]).toMatchObject({
      observation: { description: 'Original wording for note' },
      claims: [],
      links: [
        { id: 'name-ref', to: 'name-moon' },
        { id: 'orbit-ref', to: 'moon-orbits-world' },
      ],
    });
    expect(updated.claims).toEqual(before.claims);
    expect(updated.relationships).toEqual(before.relationships);
    expect(() =>
      applyReport(STARTER_KNOWLEDGE, {
        ...report('bad-reference', known('world')),
        links: [
          {
            id: 'bad-ref',
            kind: 'reference',
            targetType: 'claim',
            to: 'name-moon',
          },
        ],
      }),
    ).toThrow();
  });

  it('rejects invalid identifiers, references, evidence links and position values atomically', () => {
    const before = structuredClone(STARTER_KNOWLEDGE);
    const bad: ReportInput[] = [
      { ...report('bad'), subject: { existing: known('missing') } },
      { ...report('bad'), subject: { new: known('world') } },
      { ...report('bad'), source: { existing: 'missing' } },
      {
        ...report('bad'),
        claims: [{ id: 'name-world', field: 'name', value: 'duplicate' }],
      },
      { ...report('bad'), observation: { id: 'bad', description: ' ' } },
      {
        ...report('bad'),
        claims: [
          {
            id: 'x',
            field: 'position',
            value: [1, 2, 3],
            precision: 'unknown',
          },
        ],
      },
      {
        ...report('bad'),
        claims: [
          { id: 'x', field: 'position', value: null, precision: 'approximate' },
        ],
      },
      {
        ...report('bad'),
        relationships: [{ id: 'r', kind: 'orbits', to: known('missing') }],
      },
      {
        ...report('bad'),
        links: [{ id: 'i', kind: 'identity', to: known('missing') }],
      },
      {
        ...report('bad'),
        claims: [{ id: 'x', field: 'name', value: 'X' }],
        links: [
          {
            id: 'l',
            kind: 'correction',
            targetType: 'claim',
            from: 'x',
            to: 'missing',
          },
        ],
      },
      {
        ...report('bad'),
        claims: [{ id: 'x', field: 'name', value: 'X' }],
        links: [
          {
            id: 'l',
            kind: 'corroboration',
            targetType: 'claim',
            from: 'x',
            to: 'name-world',
          },
        ],
      },
      {
        ...report('bad'),
        claims: [{ id: 'x', field: 'kind', value: 'world' }],
        links: [
          {
            id: 'l',
            kind: 'correction',
            targetType: 'claim',
            from: 'x',
            to: 'name-world',
          },
        ],
      },
    ];
    for (const input of bad)
      expect(() => applyReport(STARTER_KNOWLEDGE, input)).toThrow();
    expect(() =>
      acquireKnowledge(STARTER_KNOWLEDGE, {
        evidenceLinks: [
          {
            id: 'invalid',
            kind: 'identity',
            observation: 'survey-record',
            from: known('world'),
            to: known('star'),
          },
        ],
      }),
    ).toThrow();
    expect(STARTER_KNOWLEDGE).toEqual(before);
  });
});
