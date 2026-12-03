/** Objective IDs never need to be exposed in a player view. */
export type ObjectiveId = string & { readonly __objective: unique symbol };
export type KnowledgeId = string & { readonly __knowledge: unique symbol };
export type Position = readonly [number, number, number];
export type Precision = 'exact' | 'approximate';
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
}
export interface Claim {
  id: string;
  subject: KnowledgeId;
  field: 'name' | 'kind' | 'position';
  value: string | Position;
  precision: Precision;
  evidence: readonly string[];
}
export interface Observation {
  id: string;
  source: string;
  description: string;
}
export interface Disclosure {
  id: KnowledgeId;
  objective?: ObjectiveId;
  /** A user-created label has no authored location identity. */
  declaredLabel?: true;
}
export interface Relationship {
  from: KnowledgeId;
  to: KnowledgeId;
  kind: string;
  evidence: readonly string[];
}
export interface Knowledge {
  subjects: readonly Disclosure[];
  sources: readonly Source[];
  observations: readonly Observation[];
  claims: readonly Claim[];
  relationships: readonly Relationship[];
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
  };
  validateKnowledge(combined);
  return combined;
}

/** Validate the complete result before returning it; failed changes leave the input intact. */
function validateKnowledge(knowledge: Knowledge): void {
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
  const sources = ids(knowledge.sources, 'source');
  const observations = ids(knowledge.observations, 'observation');
  ids(knowledge.claims, 'claim');
  for (const observation of knowledge.observations) {
    if (!sources.has(observation.source))
      throw new Error('Unknown observation source');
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
    if (claim.precision !== 'exact' && claim.precision !== 'approximate')
      throw new Error('Invalid claim precision');
    const value = claim.value;
    if (claim.field === 'position') {
      if (
        !Array.isArray(value) ||
        value.length !== 3 ||
        !value.every((n) => typeof n === 'number' && Number.isFinite(n))
      )
        throw new Error('Invalid position claim');
    } else if (
      (claim.field !== 'name' && claim.field !== 'kind') ||
      typeof value !== 'string' ||
      !value.trim()
    ) {
      throw new Error('Invalid claim value');
    }
    validateEvidence(claim.evidence);
  }
  for (const relationship of knowledge.relationships) {
    if (!subjects.has(relationship.from) || !subjects.has(relationship.to))
      throw new Error('Unknown relationship subject');
    validateEvidence(relationship.evidence);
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
  };
}

/** A locally available, explicitly authored disclosure, independent of objective facts. */
export interface LocalDisclosure {
  id: string;
  revision: string;
  location: KnowledgeId;
  mode: 'observation' | 'consultation';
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
