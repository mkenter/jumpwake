import { describe, expect, it } from 'vitest';
import type { AtlasView, KnowledgeId } from '../../engine/atlas';
import { subjectLabel } from './subjectLabel';

describe('subjectLabel', () => {
  it('avoids collisions with literal names and other generated labels', () => {
    const names = ['Orion', 'Orion', 'Orion (1)', 'Orion (1)', 'Orion (2)'];
    const subjects: AtlasView['subjects'] = names.map((name, index) => ({
      id: `subject-${index}` as KnowledgeId,
      claims: [
        {
          id: `claim-${index}`,
          subject: `subject-${index}` as KnowledgeId,
          field: 'name',
          value: name,
          precision: 'exact',
          evidence: [],
        },
      ],
    }));
    const labels = subjects.map((subject) => subjectLabel(subject, subjects));
    expect(new Set(labels).size).toBe(subjects.length);
    expect(labels[4]).toBe('Orion (2)');
  });
});
