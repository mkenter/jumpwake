import type { AtlasView, KnowledgeId } from '../../../engine/atlas';
import styles from './EvidenceDetails.module.css';
import { subjectLabel } from '../subjectLabel';

export function EvidenceDetails({
  view,
  subject,
}: {
  view: AtlasView;
  subject: KnowledgeId;
}) {
  const current = view.subjects.find((item) => item.id === subject);
  const relationships = view.relationships.filter(
    (item) => item.from === subject || item.to === subject,
  );
  const observations = view.observations.filter(
    (observation) =>
      observation.subject === subject ||
      current?.claims.some((claim) =>
        claim.evidence.includes(observation.id),
      ) ||
      relationships.some((item) => item.evidence.includes(observation.id)),
  );
  const subjectName = (id: KnowledgeId) => {
    const item = view.subjects.find((subject) => subject.id === id);
    return item ? subjectLabel(item, view.subjects) : 'Unknown subject';
  };
  const provenance = (ids: readonly string[]) =>
    ids
      .map((id) => {
        const observation = view.observations.find((item) => item.id === id);
        const source = view.sources.find(
          (item) => item.id === observation?.source,
        );
        return observation
          ? `${source?.description ?? 'Unknown source'}: ${observation.description}`
          : 'Unknown evidence';
      })
      .join('; ') || 'No evidence';
  const targetProvenance = (type: 'claim' | 'relationship', id: string) => {
    const item =
      type === 'claim'
        ? view.subjects
            .flatMap((subject) => subject.claims)
            .find((claim) => claim.id === id)
        : view.relationships.find((relation) => relation.id === id);
    return item ? provenance(item.evidence) : 'Unavailable evidence';
  };
  const claimLabel = (id: string) => {
    const claim = view.subjects
      .flatMap((item) => item.claims)
      .find((item) => item.id === id);
    return claim
      ? `${claim.field}: ${Array.isArray(claim.value) ? claim.value.join(', ') : claim.value === null ? 'Unknown' : String(claim.value)}${claim.precision === 'approximate' ? ' (approximate)' : ''}`
      : 'Unavailable claim';
  };
  const relationLabel = (id: string) => {
    const relation = view.relationships.find((item) => item.id === id);
    return relation
      ? `${subjectName(relation.from)} ${relation.kind} ${subjectName(relation.to)}`
      : 'Unavailable relationship';
  };
  return (
    <section className={styles.evidence} aria-label="Reports and evidence">
      <h3>Reports and evidence</h3>
      {observations.length === 0 ? (
        <p>No reports recorded.</p>
      ) : (
        <ul>
          {observations.map((observation) => {
            const source = view.sources.find(
              (item) => item.id === observation.source,
            );
            const claims =
              current?.claims.filter((claim) =>
                claim.evidence.includes(observation.id),
              ) ?? [];
            const relations = relationships.filter((item) =>
              item.evidence.includes(observation.id),
            );
            const links = view.evidenceLinks.filter(
              (item) => item.observation === observation.id,
            );
            return (
              <li key={observation.id}>
                <p className={styles.reportText}>{observation.description}</p>
                <p className={styles.provenance}>
                  Source: {source?.description ?? 'Unknown source'} (
                  {source?.kind ?? 'type unspecified'})
                  {observation.date && <> · Date: {observation.date}</>}
                </p>
                {(claims.length > 0 || relations.length > 0) && (
                  <ul>
                    {claims.map((claim) => (
                      <li key={claim.id}>{claimLabel(claim.id)}</li>
                    ))}
                    {relations.map((relation, index) => (
                      <li key={relation.id ?? index}>
                        {relation.id
                          ? relationLabel(relation.id)
                          : `${subjectName(relation.from)} ${relation.kind} ${subjectName(relation.to)}`}
                      </li>
                    ))}
                  </ul>
                )}
                {links.length > 0 && (
                  <ul>
                    {links.map((link) => (
                      <li key={link.id}>
                        {link.kind === 'identity'
                          ? `Possible identity: ${subjectName(link.to)}`
                          : `${link.kind === 'reference' ? 'References' : link.kind === 'correction' ? 'Corrects' : 'Corroborates'} ${link.targetType === 'claim' ? claimLabel(link.to) : relationLabel(link.to)} — ${targetProvenance(link.targetType, link.to)}`}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
