import type { AtlasView } from '../../engine/atlas';

type Subject = AtlasView['subjects'][number];
export function subjectName(subject: Subject): string {
  const names = subject.claims.filter((claim) => claim.field === 'name');
  return names.length
    ? names.map((claim) => String(claim.value)).join(' / ')
    : 'Unknown subject';
}

/** Distinguish similarly named knowledge subjects without inferring identity. */
export function subjectLabel(
  subject: Subject,
  subjects: AtlasView['subjects'],
): string {
  const name = subjectName(subject);
  const matches = subjects.filter((item) => subjectName(item) === name);
  return matches.length > 1
    ? `${name} (${matches.findIndex((item) => item.id === subject.id) + 1})`
    : name;
}
