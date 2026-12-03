import {
  acquireKnowledge,
  type Claim,
  type EvidenceLink,
  type Knowledge,
  type KnowledgeId,
  type Observation,
  type Relationship,
  type Source,
} from './atlas';

/** IDs are supplied by the caller and remain stable across subsequent reports. */
export interface ReportInput {
  subject: { existing: KnowledgeId } | { new: KnowledgeId };
  source: { existing: string } | { new: Source };
  observation: Pick<Observation, 'id' | 'description' | 'date'>;
  claims?: readonly Omit<Claim, 'subject' | 'evidence'>[];
  relationships?: readonly (Omit<Relationship, 'id' | 'from' | 'evidence'> & {
    id: string;
  })[];
  links?: readonly (
    | Omit<Extract<EvidenceLink, { kind: 'identity' }>, 'observation' | 'from'>
    | Omit<Extract<EvidenceLink, { kind: 'reference' }>, 'observation'>
    | Omit<
        Extract<EvidenceLink, { kind: 'correction' | 'corroboration' }>,
        'observation'
      >
  )[];
}

/**
 * Record the wording and optional structured assertions atomically. New subjects
 * are provisional; names are never matched against knowledge or objective facts.
 */
export function applyReport(
  knowledge: Knowledge,
  report: ReportInput,
): Knowledge {
  const subject =
    'existing' in report.subject ? report.subject.existing : report.subject.new;
  const observation = {
    ...report.observation,
    subject,
    source:
      'existing' in report.source
        ? report.source.existing
        : report.source.new.id,
  };
  const claims: Claim[] = (report.claims ?? []).map((claim) => ({
    ...claim,
    subject,
    evidence: [observation.id],
  }));
  const relationships: Relationship[] = (report.relationships ?? []).map(
    (relationship) => ({
      ...relationship,
      from: subject,
      evidence: [observation.id],
    }),
  );
  const links: EvidenceLink[] = (report.links ?? []).map((link) =>
    link.kind === 'identity'
      ? { ...link, from: subject, observation: observation.id }
      : { ...link, observation: observation.id },
  );

  // Corrections and corroborations connect an assertion in this report to an
  // earlier assertion. This also prevents cycles and accidental implicit merges.
  for (const link of links) {
    if (link.kind === 'identity') {
      if (!knowledge.subjects.some(({ id }) => id === link.to))
        throw new Error('Identity target must be an existing subject');
    } else if (link.kind === 'reference') {
      const previous =
        link.targetType === 'claim'
          ? knowledge.claims
          : knowledge.relationships;
      if (!previous.some(({ id }) => id === link.to))
        throw new Error('Reference target must be an earlier assertion');
    } else {
      const current = link.targetType === 'claim' ? claims : relationships;
      const previous =
        link.targetType === 'claim'
          ? knowledge.claims
          : knowledge.relationships;
      if (
        !current.some(({ id }) => id === link.from) ||
        !previous.some(({ id }) => id === link.to)
      )
        throw new Error(
          'Evidence link must connect this report to an earlier assertion',
        );
    }
  }
  return acquireKnowledge(knowledge, {
    subjects: 'new' in report.subject ? [{ id: subject }] : [],
    sources: 'new' in report.source ? [{ ...report.source.new }] : [],
    observations: [observation],
    claims,
    relationships,
    evidenceLinks: links,
  });
}

/** Read reports for a subject without choosing a winner among competing claims. */
export function summarizeReports(knowledge: Knowledge, subject: KnowledgeId) {
  if (!knowledge.subjects.some(({ id }) => id === subject))
    throw new Error('Unknown report subject');
  return knowledge.observations
    .filter((observation) => observation.subject === subject)
    .map((observation) => ({
      observation,
      source: knowledge.sources.find(({ id }) => id === observation.source)!,
      claims: knowledge.claims.filter((claim) =>
        claim.evidence.includes(observation.id),
      ),
      relationships: knowledge.relationships.filter((relationship) =>
        relationship.evidence.includes(observation.id),
      ),
      links: (knowledge.evidenceLinks ?? []).filter(
        (link) => link.observation === observation.id,
      ),
    }));
}
