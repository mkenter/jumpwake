import type {
  Knowledge,
  KnowledgeId,
  LocalContext,
  ObjectiveAtlas,
  ObjectiveId,
} from '../engine/atlas';

const objective = (id: string) => id as ObjectiveId;
const known = (id: string) => id as KnowledgeId;
export const STARTER_ATLAS: ObjectiveAtlas = {
  subjects: [
    { id: objective('star'), name: 'Ember', kind: 'star', position: [0, 0, 0] },
    {
      id: objective('world'),
      name: 'Haven',
      kind: 'world',
      position: [10, 0, 0],
    },
    {
      id: objective('moon'),
      name: 'Lantern',
      kind: 'moon',
      position: [11, 0, 0],
    },
    {
      id: objective('station'),
      name: 'Quay',
      kind: 'station',
      position: [10, 1, 0],
    },
    {
      id: objective('hidden'),
      name: 'Veil',
      kind: 'world',
      position: [100, 0, 0],
    },
    {
      id: objective('rumour'),
      name: 'Drift',
      kind: 'station',
      position: [40, 0, 0],
    },
  ],
};
export const STARTER_KNOWLEDGE: Knowledge = {
  subjects: ['star', 'world', 'moon', 'station', 'rumour'].map((id) => ({
    id: known(id),
    objective: objective(id),
  })),
  sources: [{ id: 'survey', description: 'Starter survey' }],
  observations: [
    { id: 'survey-record', source: 'survey', description: 'Published survey' },
  ],
  claims: [
    ...STARTER_ATLAS.subjects
      .filter((subject) => subject.id !== objective('hidden'))
      .flatMap((subject) => [
        {
          id: `name-${subject.id}`,
          subject: known(subject.id),
          field: 'name' as const,
          value: subject.name,
          precision: 'exact' as const,
          evidence: ['survey-record'],
        },
        {
          id: `kind-${subject.id}`,
          subject: known(subject.id),
          field: 'kind' as const,
          value: subject.kind,
          precision: 'exact' as const,
          evidence: ['survey-record'],
        },
      ]),
    {
      id: 'position-star',
      subject: known('star'),
      field: 'position',
      value: [0, 0, 0],
      precision: 'exact',
      evidence: ['survey-record'],
    },
    {
      id: 'position-station',
      subject: known('station'),
      field: 'position',
      value: [10, 1, 0],
      precision: 'exact',
      evidence: ['survey-record'],
    },
    {
      id: 'position-world',
      subject: known('world'),
      field: 'position',
      value: [10, 0, 0],
      precision: 'approximate',
      evidence: ['survey-record'],
    },
  ],
  relationships: [
    {
      id: 'moon-orbits-world',
      from: known('moon'),
      to: known('world'),
      kind: 'orbits',
      evidence: ['survey-record'],
    },
  ],
};
export const STARTER_CONTEXT: LocalContext = {
  initialLocation: known('station'),
  allowedClaims: [],
  disclosures: [
    {
      id: 'quay-arrival',
      revision: '1',
      location: known('station'),
      mode: 'observation',
      change: {
        sources: [
          {
            id: 'quay-sign',
            description: 'Quay station sign',
            kind: 'firsthand',
          },
          {
            id: 'quay-terminal',
            description: 'Quay survey terminal',
            kind: 'survey',
          },
        ],
        observations: [
          {
            id: 'quay-sign-observation',
            source: 'quay-sign',
            subject: known('station'),
            description: 'The station sign points to a public survey terminal.',
          },
        ],
      },
    },
    {
      id: 'quay-survey',
      revision: '1',
      location: known('station'),
      mode: 'consultation',
      source: 'quay-terminal',
      change: {
        observations: [
          {
            id: 'quay-survey-record',
            source: 'quay-terminal',
            subject: known('world'),
            description:
              'The terminal survey describes Haven as a temperate world.',
          },
        ],
        claims: [
          {
            id: 'haven-climate',
            subject: known('world'),
            field: 'climate',
            value: 'Temperate',
            evidence: ['quay-survey-record'],
          },
        ],
      },
    },
  ],
};
