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
  const names = subjects.map(subjectName);
  const counts = new Map<string, number>();
  for (const itemName of names)
    counts.set(itemName, (counts.get(itemName) ?? 0) + 1);
  if ((counts.get(name) ?? 0) <= 1) return name;

  // Reserve literal names as well as generated labels, so a name such as
  // "Orion (1)" cannot be mistaken for a numbered namesake of "Orion".
  const used = new Set(names);
  const nextSuffix = new Map<string, number>();
  for (const [index, item] of subjects.entries()) {
    const itemName = names[index]!;
    if (counts.get(itemName) === 1) continue;
    let suffix = nextSuffix.get(itemName) ?? 1;
    while (used.has(`${itemName} (${suffix})`)) suffix++;
    nextSuffix.set(itemName, suffix + 1);
    const label = `${itemName} (${suffix})`;
    used.add(label);
    if (item.id === subject.id) return label;
  }
  return name;
}
