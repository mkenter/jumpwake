import { isProfileField, validateProfileValue } from './worldProfile';

/** Objective IDs never need to be exposed in a player view. */
export type ObjectiveId = string & { readonly __objective: unique symbol };
export type KnowledgeId = string & { readonly __knowledge: unique symbol };
export type Position = readonly [number, number, number];
export type Precision = 'exact' | 'approximate';
export type ClaimPrecision = Precision | 'unknown';
export interface Subject {
  id: ObjectiveId;
  name: string;
  kind: string;
  position?: Position;
}
export interface ObjectiveAtlas {
  subjects: readonly Subject[];
}
export interface Source {
  id: string;
  description: string;
  kind?: 'firsthand' | 'survey' | 'secondhand';
}
export interface Claim {
  id: string;
  subject: KnowledgeId;
  field: string;
  value: string | number | boolean | Position | null;
  precision?: ClaimPrecision;
  evidence: readonly string[];
}
export interface Observation {
  id: string;
  source: string;
  description: string;
  subject?: KnowledgeId;
  date?: string;
  /** Generated mechanical wording may be condensed in the local preview. */
  presentation?: 'mechanical-summary';
}
export interface Disclosure {
  id: KnowledgeId;
  objective?: ObjectiveId;
  /** A user-created label has no authored location identity. */
  declaredLabel?: true;
}
export interface Relationship {
  id?: string;
  from: KnowledgeId;
  to: KnowledgeId;
  kind: string;
  evidence: readonly string[];
}
export type EvidenceLink =
  | {
      id: string;
      kind: 'reference';
      observation: string;
      targetType: 'claim' | 'relationship';
      to: string;
    }
  | {
      id: string;
      kind: 'correction' | 'corroboration';
      observation: string;
      targetType: 'claim' | 'relationship';
      from: string;
      to: string;
    }
  | {
      id: string;
      kind: 'identity';
      observation: string;
      from: KnowledgeId;
      to: KnowledgeId;
    };
export interface Knowledge {
  subjects: readonly Disclosure[];
  sources: readonly Source[];
  observations: readonly Observation[];
  claims: readonly Claim[];
  relationships: readonly Relationship[];
  evidenceLinks?: readonly EvidenceLink[];
}
export interface LocalContext {
  initialLocation: KnowledgeId;
  allowedClaims: readonly Claim[];
  disclosures?: readonly LocalDisclosure[];
}
export interface AtlasView {
  subjects: readonly { id: KnowledgeId; claims: readonly Claim[] }[];
  relationships: readonly Relationship[];
  sources: readonly Source[];
  observations: readonly Observation[];
  evidenceLinks: readonly EvidenceLink[];
}

/** Append knowledge without changing the objective atlas or discarding earlier evidence. */
export function acquireKnowledge(
  knowledge: Knowledge,
  change: Partial<Knowledge>,
): Knowledge {
  const combined: Knowledge = {
    subjects: [...knowledge.subjects, ...(change.subjects ?? [])],
    sources: [...knowledge.sources, ...(change.sources ?? [])],
    observations: [...knowledge.observations, ...(change.observations ?? [])],
    claims: [...knowledge.claims, ...(change.claims ?? [])],
    relationships: [
      ...knowledge.relationships,
      ...(change.relationships ?? []),
    ],
    evidenceLinks: [
      ...(knowledge.evidenceLinks ?? []),
      ...(change.evidenceLinks ?? []),
    ],
  };
  validateKnowledge(combined);
  return combined;
}

/** Validate the complete result before returning it; failed changes leave the input intact. */
export function validateKnowledge(knowledge: Knowledge): void {
  if (!knowledge || typeof knowledge !== 'object')
    throw new Error('Invalid knowledge');
  for (const field of [
    'subjects',
    'sources',
    'observations',
    'claims',
    'relationships',
  ] as const) {
    if (
      !Array.isArray(knowledge[field]) ||
      knowledge[field].some(
        (item: unknown) =>
          !item || typeof item !== 'object' || Array.isArray(item),
      )
    )
      throw new Error(`Invalid knowledge ${field}`);
  }
  if (
    knowledge.evidenceLinks !== undefined &&
    (!Array.isArray(knowledge.evidenceLinks) ||
      knowledge.evidenceLinks.some(
        (item: unknown) =>
          !item || typeof item !== 'object' || Array.isArray(item),
      ))
  )
    throw new Error('Invalid evidence links');
  const ids = (
    items: readonly { id: string }[],
    label: string,
  ): Set<string> => {
    const result = new Set<string>();
    for (const { id } of items) {
      if (typeof id !== 'string' || !id.trim() || result.has(id)) {
        throw new Error(`Invalid or duplicate ${label} identifier: ${id}`);
      }
      result.add(id);
    }
    return result;
  };
  const subjects = ids(knowledge.subjects, 'subject');
  for (const subject of knowledge.subjects) {
    if (subject.declaredLabel !== undefined && subject.declaredLabel !== true)
      throw new Error('Invalid declared label');
    if (subject.declaredLabel && subject.objective !== undefined)
      throw new Error('Declared labels cannot have an objective identity');
    if (
      subject.objective !== undefined &&
      (typeof subject.objective !== 'string' || !subject.objective.trim())
    )
      throw new Error('Invalid objective identifier');
  }
  const sources = ids(knowledge.sources, 'source');
  const observations = ids(knowledge.observations, 'observation');
  ids(knowledge.claims, 'claim');
  ids(
    knowledge.relationships.filter((r) => r.id !== undefined) as {
      id: string;
    }[],
    'relationship',
  );
  ids(knowledge.evidenceLinks ?? [], 'evidence link');
  const nonempty = (value: unknown): value is string =>
    typeof value === 'string' && value.trim().length > 0;
  for (const source of knowledge.sources) {
    if (!nonempty(source.description))
      throw new Error('Invalid source description');
    if (
      source.kind !== undefined &&
      !['firsthand', 'survey', 'secondhand'].includes(source.kind)
    )
      throw new Error('Invalid source kind');
  }
  for (const observation of knowledge.observations) {
    if (!sources.has(observation.source))
      throw new Error('Unknown observation source');
    if (!nonempty(observation.description))
      throw new Error('Invalid observation description');
    if (
      observation.presentation !== undefined &&
      observation.presentation !== 'mechanical-summary'
    )
      throw new Error('Invalid observation presentation');
    if (observation.subject !== undefined && !subjects.has(observation.subject))
      throw new Error('Unknown observation subject');
    if (observation.date !== undefined && !nonempty(observation.date))
      throw new Error('Invalid observation date');
  }
  const validateEvidence = (evidence: readonly string[]) => {
    if (
      !Array.isArray(evidence) ||
      evidence.some((id) => !observations.has(id))
    ) {
      throw new Error('Unknown evidence observation');
    }
  };
  for (const claim of knowledge.claims) {
    if (!subjects.has(claim.subject)) throw new Error('Unknown claim subject');
    if (
      claim.precision !== undefined &&
      claim.precision !== 'exact' &&
      claim.precision !== 'approximate' &&
      claim.precision !== 'unknown'
    )
      throw new Error('Invalid claim precision');
    const value = claim.value;
    if (claim.field === 'position') {
      if (
        !(claim.precision === 'unknown' && value === null) &&
        (claim.precision === 'unknown' ||
          !Array.isArray(value) ||
          value.length !== 3 ||
          !value.every((n) => typeof n === 'number' && Number.isFinite(n)))
      )
        throw new Error('Invalid position claim');
    } else if (
      !nonempty(claim.field) ||
      claim.precision === 'unknown' ||
      ((claim.field === 'name' || claim.field === 'kind') &&
        !nonempty(value)) ||
      !(
        nonempty(value) ||
        (typeof value === 'number' && Number.isFinite(value)) ||
        typeof value === 'boolean'
      )
    ) {
      throw new Error('Invalid claim value');
    }
    if (isProfileField(claim.field))
      validateProfileValue(claim.field, claim.value);
    validateEvidence(claim.evidence);
  }
  for (const relationship of knowledge.relationships) {
    if (!subjects.has(relationship.from) || !subjects.has(relationship.to))
      throw new Error('Unknown relationship subject');
    if (!nonempty(relationship.kind))
      throw new Error('Invalid relationship kind');
    validateEvidence(relationship.evidence);
  }
  for (const link of knowledge.evidenceLinks ?? []) {
    const observation = knowledge.observations.find(
      (item) => item.id === link.observation,
    );
    if (!observation) throw new Error('Unknown link observation');
    if (link.kind !== 'reference' && link.from === link.to)
      throw new Error('Evidence link endpoints must differ');
    if (link.kind === 'reference') {
      if (link.targetType === 'claim') {
        const target = knowledge.claims.find((item) => item.id === link.to);
        if (!target || target.subject !== observation.subject)
          throw new Error('Invalid claim reference');
      } else if (link.targetType === 'relationship') {
        const target = knowledge.relationships.find(
          (item) => item.id === link.to,
        );
        if (
          !target ||
          (target.from !== observation.subject &&
            target.to !== observation.subject)
        )
          throw new Error('Invalid relationship reference');
      } else throw new Error('Invalid evidence link target type');
    } else if (link.kind === 'identity') {
      if (
        !subjects.has(link.from) ||
        !subjects.has(link.to) ||
        observation.subject !== link.from
      )
        throw new Error('Invalid identity link');
    } else if (link.kind === 'correction' || link.kind === 'corroboration') {
      if (link.targetType === 'claim') {
        const from = knowledge.claims.find((item) => item.id === link.from);
        const to = knowledge.claims.find((item) => item.id === link.to);
        if (
          !from ||
          !to ||
          from.subject !== to.subject ||
          from.field !== to.field ||
          observation.subject !== from.subject ||
          knowledge.claims.indexOf(from) <= knowledge.claims.indexOf(to) ||
          !from.evidence.includes(link.observation)
        )
          throw new Error('Invalid claim evidence link');
        const fromValue = from.value;
        const toValue = to.value;
        if (
          link.kind === 'corroboration' &&
          (Array.isArray(fromValue) && Array.isArray(toValue)
            ? fromValue.length !== toValue.length ||
              fromValue.some((value, index) => value !== toValue[index])
            : fromValue !== toValue)
        )
          throw new Error('Corroboration must support the same value');
      } else if (link.targetType === 'relationship') {
        const from = knowledge.relationships.find(
          (item) => item.id === link.from,
        );
        const to = knowledge.relationships.find((item) => item.id === link.to);
        if (
          !from ||
          !to ||
          from.from !== to.from ||
          from.kind !== to.kind ||
          observation.subject !== from.from ||
          knowledge.relationships.indexOf(from) <=
            knowledge.relationships.indexOf(to) ||
          !from.evidence.includes(link.observation)
        )
          throw new Error('Invalid relationship evidence link');
        if (link.kind === 'corroboration' && from.to !== to.to)
          throw new Error('Corroboration must support the same relationship');
      } else throw new Error('Invalid evidence link target type');
    } else throw new Error('Invalid evidence link kind');
  }
}

/** Declare an existing known subject or create a provisional reference from a label. */
export function declareLocation(
  knowledge: Knowledge,
  target: { subject: KnowledgeId } | { label: string },
): { knowledge: Knowledge; location: KnowledgeId } {
  if ('subject' in target) {
    if (!knowledge.subjects.some(({ id }) => id === target.subject)) {
      throw new Error('Unknown location subject');
    }
    return { knowledge, location: target.subject };
  }
  const name = target.label.trim();
  if (!name) throw new Error('Location label is empty');
  // Generate identifiers from player knowledge alone. A matching label does not
  // establish identity with any existing subject, objective or otherwise.
  const subjectIds = new Set(knowledge.subjects.map(({ id }) => id));
  const claimIds = new Set(knowledge.claims.map(({ id }) => id));
  let suffix = 1;
  while (
    subjectIds.has(`declared-${suffix}` as KnowledgeId) ||
    claimIds.has(`declared-name-${suffix}`)
  )
    suffix++;
  const location = `declared-${suffix}` as KnowledgeId;
  return {
    location,
    knowledge: acquireKnowledge(knowledge, {
      subjects: [{ id: location, declaredLabel: true }],
      claims: [
        {
          id: `declared-name-${suffix}`,
          subject: location,
          field: 'name',
          value: name,
          precision: 'exact',
          evidence: [],
        },
      ],
    }),
  };
}

/** Projection deliberately never reads objective facts. Local claims must be explicitly allowed. */
export function projectAtlas(
  knowledge: Knowledge,
  context: LocalContext,
): AtlasView {
  const ids = new Set(knowledge.subjects.map((subject) => subject.id));
  const claims = [...knowledge.claims, ...context.allowedClaims];
  return {
    subjects: knowledge.subjects.map(({ id }) => ({
      id,
      claims: claims.filter((claim) => claim.subject === id),
    })),
    relationships: knowledge.relationships.filter(
      ({ from, to }) => ids.has(from) && ids.has(to),
    ),
    sources: knowledge.sources,
    observations: knowledge.observations,
    evidenceLinks: knowledge.evidenceLinks ?? [],
  };
}

/** A locally available, explicitly authored disclosure, independent of objective facts. */
export interface LocalDisclosure {
  id: string;
  revision: string;
  location: KnowledgeId;
  mode: 'observation' | 'consultation';
  /** A consultation is offered only when this source is already known. */
  source?: string;
  /** Append-only additions for this revision; existing evidence stays in knowledge. */
  change: Partial<Knowledge>;
}

export interface DisclosureState {
  knowledge: Knowledge;
  location: KnowledgeId;
  acquired: readonly { id: string; revision: string }[];
}

/** Apply only the exact current revision offered at the declared location. */
function applyDisclosure(
  state: DisclosureState,
  disclosures: readonly LocalDisclosure[],
  request: { id: string; revision: string; location: KnowledgeId },
  mode: LocalDisclosure['mode'],
): DisclosureState {
  if (request.location !== state.location) return state;
  if (
    state.knowledge.subjects.find(({ id }) => id === state.location)
      ?.declaredLabel
  )
    return state;
  const matches = disclosures.filter(
    (item) => item.id === request.id && item.location === state.location,
  );
  if (
    matches.length !== 1 ||
    matches[0]!.mode !== mode ||
    matches[0]!.revision !== request.revision ||
    (mode === 'consultation' &&
      (matches[0]!.source === undefined ||
        !state.knowledge.sources.some(
          (source) => source.id === matches[0]!.source,
        ))) ||
    state.acquired.some(
      (item) => item.id === request.id && item.revision === request.revision,
    )
  )
    return state;
  return {
    ...state,
    knowledge: acquireKnowledge(state.knowledge, matches[0]!.change),
    acquired: [
      ...state.acquired,
      { id: request.id, revision: request.revision },
    ],
  };
}

/** Consultable source identifiers contain no undisclosed content. */
export function eligibleLocalSources(
  state: DisclosureState,
  disclosures: readonly LocalDisclosure[],
): readonly { id: string; revision: string }[] {
  if (
    state.knowledge.subjects.find(({ id }) => id === state.location)
      ?.declaredLabel
  )
    return [];
  return disclosures
    .filter(
      (item) =>
        item.mode === 'consultation' &&
        item.location === state.location &&
        item.source !== undefined &&
        state.knowledge.sources.some((source) => source.id === item.source) &&
        disclosures.filter(
          (candidate) =>
            candidate.location === state.location && candidate.id === item.id,
        ).length === 1,
    )
    .map(({ id, revision }) => ({ id, revision }));
}

export function applyLocalDisclosure(
  state: DisclosureState,
  disclosures: readonly LocalDisclosure[],
  request: { id: string; revision: string; location: KnowledgeId },
): DisclosureState {
  return applyDisclosure(state, disclosures, request, 'consultation');
}

/** Acquire direct observations as part of a declaration. */
export function declareLocationWithObservations(
  state: DisclosureState,
  target: { subject: KnowledgeId } | { label: string },
  disclosures: readonly LocalDisclosure[],
): DisclosureState {
  const result = declareLocation(state.knowledge, target);
  let next: DisclosureState = { ...state, ...result };
  for (const disclosure of disclosures) {
    if (
      disclosure.mode === 'observation' &&
      disclosure.location === next.location
    ) {
      next = applyDisclosure(next, disclosures, disclosure, 'observation');
    }
  }
  return next;
}
