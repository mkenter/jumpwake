import type {
  Claim,
  Knowledge,
  KnowledgeId,
  LocalContext,
} from '../engine/atlas';
import { generateSystem } from '../engine/system';

/** Materialize once at atlas creation; later disclosures use these same facts. */
export function createGeneratedAtlas(seed: string) {
  const system = generateSystem(seed);
  const world = 'main-world' as KnowledgeId;
  const star = 'star' as KnowledgeId;
  const claim = (
    id: string,
    subject: KnowledgeId,
    field: string,
    value: Claim['value'],
  ): Claim => ({
    id,
    subject,
    field,
    value,
    evidence: [subject === star ? 'star-survey' : 'public-survey'],
  });
  const profile = system.profile.characteristics;
  const knowledge: Knowledge = {
    subjects: [
      { id: star, objective: system.places[0]!.id },
      { id: world, objective: system.places[1]!.id },
    ],
    sources: [
      { id: 'survey', description: 'Public survey', kind: 'survey' },
      { id: 'record', description: 'Local survey record', kind: 'survey' },
    ],
    observations: [
      {
        id: 'star-survey',
        source: 'survey',
        subject: star,
        description: 'Public survey of the primary star.',
      },
      {
        id: 'public-survey',
        source: 'survey',
        subject: world,
        description: 'Public survey of the main world.',
      },
    ],
    claims: [
      claim('star-name', star, 'name', 'Primary star'),
      claim('star-kind', star, 'kind', 'star'),
      claim('world-name', world, 'name', 'Main world'),
      claim('world-kind', world, 'kind', 'world'),
      claim('starport', world, 'starport', profile.starport),
      claim('size', world, 'size', profile.size),
      claim('atmosphere', world, 'atmosphere', profile.atmosphere),
    ],
    relationships: [],
  };
  const context: LocalContext = {
    initialLocation: world,
    allowedClaims: [],
    disclosures: [
      {
        id: 'survey-record',
        revision: '1',
        location: world,
        mode: 'consultation',
        source: 'record',
        change: {
          observations: [
            {
              id: 'local-record',
              source: 'record',
              subject: world,
              description: 'Additional main world survey characteristics.',
            },
          ],
          claims: (
            [
              'hydrographics',
              'population',
              'government',
              'lawLevel',
              'techLevel',
            ] as const
          ).map((field) => ({
            id: `record-${field}`,
            subject: world,
            field,
            value: profile[field],
            evidence: ['local-record'],
          })),
        },
      },
    ],
  };
  return { system, knowledge, context };
}
