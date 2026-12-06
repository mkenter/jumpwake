import type {
  Claim,
  Knowledge,
  KnowledgeId,
  LocalContext,
  ObjectiveId,
} from '../engine/atlas';
import { generateSystem, type SystemPlace } from '../engine/system';

/** Materialize once at atlas creation; later disclosures use these same facts. */
export function createGeneratedAtlas(seed: string) {
  const system = generateSystem(seed);
  const world = 'main-world' as KnowledgeId;
  const star = system.places.find((place) => place.kind === 'star')!;
  const major = system.places.filter((place) => place.kind !== 'moon');
  const moons = system.places.filter((place) => place.kind === 'moon');
  const ids = new Map<ObjectiveId, KnowledgeId>();
  let planet = 0;
  let giant = 0;
  let moon = 0;
  for (const place of system.places) {
    const key =
      place.id === star.id
        ? 'star'
        : place.id === system.mainWorld
          ? 'main-world'
          : place.kind === 'gasGiant'
            ? `giant-${++giant}`
            : place.kind === 'moon'
              ? `moon-${++moon}`
              : `planet-${++planet}`;
    ids.set(place.id, key as KnowledgeId);
  }
  const label = (place: SystemPlace) => place.name!;
  const subjectRecords = (places: readonly SystemPlace[]) =>
    places.map((place) => ({ id: ids.get(place.id)!, objective: place.id }));
  const observationId = (place: SystemPlace) => `survey-${ids.get(place.id)!}`;
  const observations = (places: readonly SystemPlace[], source: string) =>
    places.map((place) => ({
      id: observationId(place),
      source,
      subject: ids.get(place.id)!,
      description: `${source === 'record' ? 'Local record' : 'Public survey'} of ${label(place)}.`,
    }));
  const claims = (places: readonly SystemPlace[]): Claim[] =>
    places.flatMap((place) => {
      const subject = ids.get(place.id)!;
      const evidence = [observationId(place)];
      return [
        {
          id: `${subject}-name`,
          subject,
          field: 'name',
          value: label(place),
          evidence,
        },
        {
          id: `${subject}-kind`,
          subject,
          field: 'kind',
          value: place.kind,
          evidence,
        },
        {
          id: `${subject}-position`,
          subject,
          field: 'position',
          value: place.position,
          precision: 'approximate' as const,
          evidence,
        },
      ];
    });
  const relations = (places: readonly SystemPlace[]) => {
    const included = new Set(places.map((place) => place.id));
    return system.relationships
      .filter(({ from }) => included.has(from))
      .map(({ from, to, kind }) => ({
        id: `${ids.get(from)!}-orbit`,
        from: ids.get(from)!,
        to: ids.get(to)!,
        kind,
        evidence: [`survey-${ids.get(from)!}`],
      }));
  };
  const profile = system.profile.characteristics;
  const publicObservations = observations(major, 'survey').map((observation) =>
    observation.subject === world
      ? {
          ...observation,
          id: 'public-survey',
          presentation: 'mechanical-summary' as const,
          description: `Public survey of ${label(system.places.find((place) => place.id === system.mainWorld)!)}.`,
        }
      : observation,
  );
  // The main-world claims and orbit share the profile observation.
  const publicClaims = claims(major).map((claim) =>
    claim.subject === world ? { ...claim, evidence: ['public-survey'] } : claim,
  );
  const publicRelations = relations(major).map((relation) =>
    relation.from === world
      ? { ...relation, evidence: ['public-survey'] }
      : relation,
  );
  const knowledge: Knowledge = {
    subjects: subjectRecords(major),
    sources: [
      { id: 'survey', description: 'Public survey', kind: 'survey' },
      { id: 'record', description: 'Local survey record', kind: 'survey' },
    ],
    observations: publicObservations,
    claims: [
      ...publicClaims,
      ...(
        [
          'starport',
          'size',
          'atmosphere',
          'hydrographics',
          'population',
          'government',
          'lawLevel',
          'techLevel',
          'gasGiant',
        ] as const
      ).map((field) => ({
        id: field,
        subject: world,
        field,
        value: profile[field],
        evidence: ['public-survey'],
      })),
    ],
    relationships: publicRelations,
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
          subjects: subjectRecords(moons),
          observations: [
            {
              id: 'local-record',
              source: 'record',
              subject: world,
              description: 'Local survey record consulted.',
            },
            ...observations(moons, 'record'),
          ],
          claims: claims(moons),
          relationships: relations(moons),
        },
      },
    ],
  };
  return { system, knowledge, context };
}
