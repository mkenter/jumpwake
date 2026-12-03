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
  const secondary = 'secondary' as KnowledgeId;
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
    evidence: [
      subject === star
        ? 'star-survey'
        : subject === secondary
          ? 'system-survey'
          : 'public-survey',
    ],
  });
  const profile = system.profile.characteristics;
  const environment = `${profile.size === 0 ? 'A small body' : 'A world'}, ${profile.atmosphere === 0 ? 'without an atmosphere' : profile.atmosphere === 1 ? 'with a trace atmosphere' : `with atmosphere rating ${profile.atmosphere}`}; hydrographics rating ${profile.hydrographics}. ${profile.population === 0 ? 'Uninhabited' : `Population rating ${profile.population}`}; government ${profile.government}, law ${profile.lawLevel}, technology ${profile.techLevel}, starport ${profile.starport}.`;
  const knowledge: Knowledge = {
    subjects: [
      { id: star, objective: system.places[0]!.id },
      { id: world, objective: system.places[1]!.id },
      { id: secondary, objective: system.places[2]!.id },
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
        presentation: 'mechanical-summary',
        source: 'survey',
        subject: world,
        description: `Public survey of the main world. ${environment}`,
      },
      {
        id: 'system-survey',
        source: 'survey',
        subject: secondary,
        description: 'Public survey of the major secondary body.',
      },
    ],
    claims: [
      claim('star-name', star, 'name', 'Primary star'),
      claim('star-kind', star, 'kind', 'star'),
      {
        ...claim('star-position', star, 'position', system.places[0]!.position),
        precision: 'approximate',
      },
      claim('world-name', world, 'name', 'Main world'),
      claim('world-kind', world, 'kind', 'world'),
      {
        ...claim(
          'world-position',
          world,
          'position',
          system.places[1]!.position,
        ),
        precision: 'approximate',
      },
      claim('secondary-name', secondary, 'name', 'Major secondary body'),
      claim('secondary-kind', secondary, 'kind', system.places[2]!.kind),
      claim('starport', world, 'starport', profile.starport),
      claim('size', world, 'size', profile.size),
      claim('atmosphere', world, 'atmosphere', profile.atmosphere),
      ...(
        [
          'hydrographics',
          'population',
          'government',
          'lawLevel',
          'techLevel',
          'gasGiant',
        ] as const
      ).map((field) => claim(field, world, field, profile[field])),
    ],
    relationships: [
      {
        id: 'world-orbits-star',
        from: world,
        to: star,
        kind: system.relationships[0]!.kind,
        evidence: ['public-survey'],
      },
      {
        id: 'secondary-orbits-star',
        from: secondary,
        to: star,
        kind: system.relationships[1]!.kind,
        evidence: ['system-survey'],
      },
    ],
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
              subject: secondary,
              description: 'Schematic position of the major secondary body.',
            },
          ],
          claims: [
            {
              id: 'record-secondary-position',
              subject: secondary,
              field: 'position',
              value: system.places[2]!.position,
              precision: 'approximate',
              evidence: ['local-record'],
            },
          ],
        },
      },
    ],
  };
  return { system, knowledge, context };
}
