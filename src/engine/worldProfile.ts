import type { AtlasView, Claim } from './atlas';
import { encodeCharacteristic } from './worldCharacteristics';

export const PROFILE_FIELDS = [
  { id: 'starport', label: 'Starport', maximum: null },
  { id: 'size', label: 'Size', maximum: 10 },
  { id: 'atmosphere', label: 'Atmosphere', maximum: 15 },
  { id: 'hydrographics', label: 'Hydrographics', maximum: 10 },
  { id: 'population', label: 'Population', maximum: 10 },
  { id: 'government', label: 'Government', maximum: 15 },
  { id: 'lawLevel', label: 'Law level', maximum: 20 },
  { id: 'techLevel', label: 'Tech level', maximum: 20 },
  { id: 'gasGiant', label: 'Gas giant presence', maximum: null },
] as const;
export type ProfileField = (typeof PROFILE_FIELDS)[number]['id'];

export function isProfileField(field: string): field is ProfileField {
  return PROFILE_FIELDS.some((item) => item.id === field);
}

/** Validate canonical mechanical claims at the knowledge boundary. */
export function validateProfileValue(
  field: ProfileField,
  value: Claim['value'],
): void {
  const definition = PROFILE_FIELDS.find((item) => item.id === field)!;
  if (field === 'starport') {
    if (
      typeof value !== 'string' ||
      !['A', 'B', 'C', 'D', 'E', 'X'].includes(value)
    )
      throw new Error('Starport must be A, B, C, D, E, or X.');
  } else if (field === 'gasGiant') {
    if (typeof value !== 'boolean')
      throw new Error('Gas giant presence must be yes or no.');
  } else if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > definition.maximum!
  ) {
    throw new Error(
      `${definition.label} must be a whole number from 0 to ${definition.maximum}.`,
    );
  }
}

export type ProfileStatus =
  'unknown' | 'uncertain' | 'established' | 'disputed';
export interface ProfileSlot {
  field: ProfileField;
  label: string;
  status: ProfileStatus;
  symbol: string;
  claims: readonly Claim[];
}

/** Never select a winner among conflicting acquired values, including corrections. */
export function profileSlots(
  claims: readonly Claim[],
  view: AtlasView,
): ProfileSlot[] {
  return PROFILE_FIELDS.map(({ id, label }) => {
    const candidates = claims.filter((claim) => claim.field === id);
    const values = new Set(candidates.map((claim) => claim.value));
    let status: ProfileStatus = 'unknown';
    if (values.size > 1) status = 'disputed';
    else if (candidates.length) {
      const sourceIds = new Set(
        candidates.flatMap((claim) =>
          claim.evidence.flatMap((id) => {
            const observation = view.observations.find(
              (item) => item.id === id,
            );
            return observation &&
              (!observation.subject || observation.subject === claim.subject)
              ? [observation.source]
              : [];
          }),
        ),
      );
      const direct = candidates.some(
        (claim) =>
          claim.precision !== 'approximate' &&
          claim.evidence.some((id) => {
            const observation = view.observations.find(
              (item) => item.id === id,
            );
            const source = view.sources.find(
              (item) => item.id === observation?.source,
            );
            return (
              (!observation?.subject ||
                observation.subject === claim.subject) &&
              (source?.kind === 'survey' || source?.kind === 'firsthand')
            );
          }),
      );
      status =
        direct ||
        (sourceIds.size > 1 &&
          candidates.some((claim) => claim.precision !== 'approximate'))
          ? 'established'
          : 'uncertain';
    }
    const value = candidates[0]?.value;
    const symbol =
      status === 'unknown' || status === 'disputed'
        ? '?'
        : typeof value === 'number'
          ? encodeCharacteristic(value)
          : typeof value === 'boolean'
            ? value
              ? 'Yes'
              : 'No'
            : String(value);
    return { field: id, label, status, symbol, claims: candidates };
  });
}

/** Only unambiguous acquired values support a concise context. */
export function profileContext(slots: readonly ProfileSlot[]): string {
  const known = (field: ProfileField) => {
    const slot = slots.find((item) => item.field === field);
    return slot?.status === 'established' ? slot.claims[0]?.value : undefined;
  };
  const phrases: string[] = [];
  if (known('size') === 0)
    phrases.push('The records describe a small body or belt.');
  else if (typeof known('size') === 'number')
    phrases.push('The records describe a world.');
  if (known('atmosphere') === 0)
    phrases.push('The acquired reports describe no atmosphere.');
  else if (known('atmosphere') === 1)
    phrases.push('The acquired reports describe a trace atmosphere.');
  if (known('population') === 0)
    phrases.push('The acquired records describe an uninhabited world.');
  else if (typeof known('population') === 'number')
    phrases.push('The acquired records describe a populated world.');
  const atmosphere = known('atmosphere');
  if (typeof atmosphere === 'number' && atmosphere > 1) {
    const descriptions = [
      'very thin',
      'very thin',
      'thin',
      'thin',
      'standard',
      'standard',
      'dense',
      'dense',
      'exotic',
      'corrosive',
      'insidious',
      'dense',
      'unusual',
      'thin',
    ];
    phrases.push(
      `The acquired reports describe a ${descriptions[atmosphere - 2]} atmosphere.`,
    );
  }
  const hydrographics = known('hydrographics');
  if (
    typeof hydrographics === 'number' &&
    typeof known('size') === 'number' &&
    (known('size') as number) > 0
  )
    phrases.push(
      hydrographics === 0
        ? 'No surface water coverage is recorded.'
        : hydrographics === 10
          ? 'Surface water coverage is nearly complete.'
          : `Surface water coverage is approximately ${hydrographics * 10}%.`,
    );
  return (
    phrases.join(' ') ||
    'Consult the acquired reports for context about this place.'
  );
}
