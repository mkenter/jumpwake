import {
  acquireKnowledge,
  validateKnowledge,
  type DisclosureState,
  type Knowledge,
  type LocalContext,
} from './atlas';
import type { MaterializedSystem } from './system';
import { PROFILE_FIELDS, validateProfileValue } from './worldProfile';

export const SNAPSHOT_SCHEMA_VERSION = 1 as const;

/** Materialized facts and disclosure offers are stored, never regenerated on load. */
export interface AtlasSnapshot {
  schemaVersion: typeof SNAPSHOT_SCHEMA_VERSION;
  revision: number;
  system: Omit<MaterializedSystem, 'profile'> & {
    profile: Omit<MaterializedSystem['profile'], 'version'> & {
      version: string;
    };
  };
  state: DisclosureState;
  context: LocalContext;
}

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;
const position = (value: unknown): boolean =>
  Array.isArray(value) &&
  value.length === 3 &&
  value.every((n: unknown) => typeof n === 'number' && Number.isFinite(n));

// Record equality must not depend on object property order after an import.
const equalRecord = (left: unknown, right: unknown): boolean => {
  if (left === right) return true;
  if (Array.isArray(left) && Array.isArray(right))
    return (
      left.length === right.length &&
      left.every((item, i) => equalRecord(item, right[i]))
    );
  if (!object(left) || !object(right)) return false;
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every(
      (key) => Object.hasOwn(right, key) && equalRecord(left[key], right[key]),
    )
  );
};

/** Reject incompatible or corrupt data without modifying or regenerating it. */
export function validateSnapshot(
  value: unknown,
): asserts value is AtlasSnapshot {
  if (
    !object(value) ||
    value.schemaVersion !== SNAPSHOT_SCHEMA_VERSION ||
    !Number.isSafeInteger(value.revision) ||
    (value.revision as number) < 1
  )
    throw new Error('Invalid snapshot schema or revision');
  const system = value.system;
  if (
    !object(system) ||
    !object(system.profile) ||
    !text(system.profile.version) ||
    typeof system.profile.seed !== 'string' ||
    !object(system.profile.characteristics)
  )
    throw new Error('Invalid materialized profile');
  for (const { id } of PROFILE_FIELDS)
    validateProfileValue(id, system.profile.characteristics[id] as never);
  if (!Array.isArray(system.places) || !Array.isArray(system.relationships))
    throw new Error('Invalid system topology');
  const relationships = system.relationships;
  const places = system.places;
  const ids = new Set<string>();
  for (const place of system.places) {
    if (
      !object(place) ||
      !text(place.id) ||
      ids.has(place.id) ||
      !['star', 'world', 'gasGiant', 'secondary'].includes(
        place.kind as string,
      ) ||
      !position(place.position)
    )
      throw new Error('Invalid system place');
    ids.add(place.id);
  }
  for (const relationship of system.relationships) {
    if (
      !object(relationship) ||
      !text(relationship.from) ||
      !text(relationship.to) ||
      !ids.has(relationship.from) ||
      !ids.has(relationship.to) ||
      relationship.from === relationship.to ||
      relationship.kind !== 'orbits'
    )
      throw new Error('Invalid system relationship');
  }
  if (
    !system.places.some((place) => place.kind === 'star') ||
    !system.places.some((place) => place.kind === 'world') ||
    !system.places.some(
      (place) => place.kind === 'secondary' || place.kind === 'gasGiant',
    ) ||
    system.places.length < 3 ||
    system.relationships.length < 2 ||
    !system.places
      .filter((place) => place.kind !== 'star')
      .every((place) =>
        relationships.some(
          (relationship) =>
            relationship.from === place.id &&
            places.some(
              (target) =>
                target.id === relationship.to && target.kind === 'star',
            ),
        ),
      )
  )
    throw new Error('Incomplete system topology');
  if (
    !object(value.state) ||
    !object(value.state.knowledge) ||
    !text(value.state.location) ||
    !Array.isArray(value.state.acquired)
  )
    throw new Error('Invalid disclosure state');
  const knowledge = value.state.knowledge as unknown as Knowledge;
  validateKnowledge(knowledge);
  const location = value.state.location;
  if (!knowledge.subjects.some((subject) => subject.id === location))
    throw new Error('Unknown declared location');
  for (const subject of knowledge.subjects)
    if (subject.objective !== undefined && !ids.has(subject.objective))
      throw new Error('Unknown objective identity');
  const acquired = new Set<string>();
  for (const item of value.state.acquired) {
    if (!object(item) || !text(item.id) || !text(item.revision))
      throw new Error('Invalid acquired disclosure');
    const key = JSON.stringify([item.id, item.revision]);
    if (acquired.has(key)) throw new Error('Duplicate acquired disclosure');
    acquired.add(key);
  }
  const context = value.context;
  if (
    !object(context) ||
    !text(context.initialLocation) ||
    !knowledge.subjects.some(
      (subject) => subject.id === context.initialLocation,
    ) ||
    !Array.isArray(context.allowedClaims) ||
    (context.disclosures !== undefined && !Array.isArray(context.disclosures))
  )
    throw new Error('Invalid local context');
  // Validate local additions using the same complete-knowledge rules. Acquired
  // additions may already be present, so identical records are included once.
  const merge = (base: Knowledge, change: Partial<Knowledge>): Knowledge => {
    const additions: Partial<Record<keyof Knowledge, unknown[]>> = {};
    for (const field of [
      'subjects',
      'sources',
      'observations',
      'claims',
      'relationships',
      'evidenceLinks',
    ] as const) {
      const records = change[field];
      if (records === undefined) continue;
      if (!Array.isArray(records)) throw new Error('Invalid local additions');
      const existing = base[field] ?? [];
      additions[field] = records.filter((record: unknown) => {
        if (!object(record)) throw new Error('Invalid local record');
        const match = existing.find(
          (item) =>
            ('id' in item && item.id !== undefined && item.id === record.id) ||
            equalRecord(item, record),
        );
        if (match && !equalRecord(match, record))
          throw new Error('Conflicting local record identifier');
        return !match;
      });
    }
    return acquireKnowledge(base, additions as Partial<Knowledge>);
  };
  merge(knowledge, { claims: context.allowedClaims as Knowledge['claims'] });
  const offers = new Set<string>();
  const pending: Partial<Knowledge>[] = [];
  for (const disclosure of context.disclosures ?? []) {
    if (
      !object(disclosure) ||
      !text(disclosure.id) ||
      !text(disclosure.revision) ||
      !text(disclosure.location) ||
      !knowledge.subjects.some(
        (subject) => subject.id === disclosure.location,
      ) ||
      !['observation', 'consultation'].includes(disclosure.mode as string) ||
      (disclosure.source !== undefined && !text(disclosure.source)) ||
      (disclosure.mode === 'consultation' && !text(disclosure.source)) ||
      !object(disclosure.change)
    )
      throw new Error('Invalid local disclosure');
    const key = JSON.stringify([disclosure.location, disclosure.id]);
    if (offers.has(key)) throw new Error('Duplicate local disclosure');
    offers.add(key);
    const change = disclosure.change as Partial<Knowledge>;
    if (acquired.has(JSON.stringify([disclosure.id, disclosure.revision]))) {
      const expanded = merge(knowledge, change);
      if (
        !equalRecord(expanded, {
          ...knowledge,
          evidenceLinks: knowledge.evidenceLinks ?? [],
        })
      )
        throw new Error('Acquired disclosure additions missing');
    }
    pending.push(change);
  }
  let expanded = knowledge;
  while (pending.length) {
    let progressed = false;
    for (let i = pending.length - 1; i >= 0; i--) {
      try {
        expanded = merge(expanded, pending[i]!);
        pending.splice(i, 1);
        progressed = true;
      } catch {
        // Another offer may supply the missing references.
      }
    }
    if (!progressed) throw new Error('Invalid local additions');
  }
  for (const subject of expanded.subjects)
    if (subject.objective !== undefined && !ids.has(subject.objective))
      throw new Error('Unknown local objective identity');
}
