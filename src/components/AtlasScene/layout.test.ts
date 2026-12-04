import { describe, expect, it } from 'vitest';
import {
  STARTER_ATLAS,
  STARTER_CONTEXT,
  STARTER_KNOWLEDGE,
} from '../../data/starterAtlas';
import {
  projectAtlas,
  type Claim,
  type KnowledgeId,
  type ObjectiveId,
} from '../../engine/atlas';
import { applyReport } from '../../engine/reports';
import { bodyRadius, frameAtlas, layoutAtlas } from './layout';

const known = (id: string) => id as KnowledgeId;
describe('atlas scene layout', () => {
  it('uses schematic sizes that distinguish known moons and gas giants', () => {
    expect(bodyRadius('moon')).toBeLessThan(bodyRadius('world'));
    expect(bodyRadius('gasGiant')).toBeGreaterThan(bodyRadius('world'));
    expect(bodyRadius('star')).toBeGreaterThan(bodyRadius('gasGiant'));
    expect(bodyRadius('unknown')).toBe(bodyRadius('world'));
    expect(bodyRadius('MOON')).toBe(bodyRadius('moon'));
  });
  it('keeps unknown reports unplaced and conflicting positions unplaced without losing approximate precision', () => {
    const input = {
      subject: { new: known('report-place') },
      source: { existing: 'survey' },
      observation: { id: 'report-unknown', description: 'Position unknown' },
      claims: [
        {
          id: 'unknown-position',
          field: 'position',
          value: null,
          precision: 'unknown' as const,
        },
      ],
    };
    const unknown = applyReport(STARTER_KNOWLEDGE, input);
    expect(
      layoutAtlas(projectAtlas(unknown, STARTER_CONTEXT)).bodies.some(
        ({ id }) => id === 'report-place',
      ),
    ).toBe(false);
    const approximate = applyReport(unknown, {
      subject: { existing: known('report-place') },
      source: { existing: 'survey' },
      observation: {
        id: 'report-position',
        description: 'Approximate position',
      },
      claims: [
        {
          id: 'approximate-position',
          field: 'position',
          value: [3, 4, 5],
          precision: 'approximate',
        },
      ],
    });
    expect(
      layoutAtlas(projectAtlas(approximate, STARTER_CONTEXT)).bodies.find(
        ({ id }) => id === 'report-place',
      )?.precision,
    ).toBe('approximate');
    const conflict = applyReport(approximate, {
      subject: { existing: known('report-place') },
      source: { existing: 'survey' },
      observation: { id: 'report-conflict', description: 'Different position' },
      claims: [
        {
          id: 'conflicting-position',
          field: 'position',
          value: [6, 4, 5],
          precision: 'exact',
        },
      ],
      links: [
        {
          id: 'correction',
          kind: 'correction',
          targetType: 'claim',
          from: 'conflicting-position',
          to: 'approximate-position',
        },
      ],
    });
    expect(
      layoutAtlas(projectAtlas(conflict, STARTER_CONTEXT)).bodies.some(
        ({ id }) => id === 'report-place',
      ),
    ).toBe(false);
  });
  it('places only known positions and links only placed endpoints', () => {
    const view = projectAtlas(STARTER_KNOWLEDGE, STARTER_CONTEXT);
    const layout = layoutAtlas(view);
    expect(layout.bodies.map((body) => body.id)).toEqual([
      'star',
      'world',
      'station',
    ]);
    expect(layout.bodies.find((body) => body.id === 'world')?.precision).toBe(
      'approximate',
    );
    expect(layout.orbits).toEqual([]);
    const position: Claim = {
      id: 'moon-position',
      subject: known('moon'),
      field: 'position',
      value: [11, 0, 0],
      precision: 'exact',
      evidence: [],
    };
    const withMoon = projectAtlas(
      { ...STARTER_KNOWLEDGE, claims: [...STARTER_KNOWLEDGE.claims, position] },
      STARTER_CONTEXT,
    );
    const orbit = layoutAtlas(withMoon).orbits[0]!;
    expect([orbit.from, orbit.to]).toEqual(['moon', 'world']);
    expect(orbit.points[0]).toEqual(
      layoutAtlas(withMoon).bodies.find((b) => b.id === 'moon')!.position,
    );
    const parent = layoutAtlas(withMoon).bodies.find(
      (b) => b.id === 'world',
    )!.position;
    const distance = (point: readonly number[]) =>
      Math.hypot(...point.map((n, i) => n - parent[i]!));
    for (const point of orbit.points)
      expect(distance(point)).toBeCloseTo(distance(orbit.points[0]!));
    orbit.points[0]!.forEach((n, i) =>
      expect(orbit.points[48]![i]).toBeCloseTo(n),
    );
  });
  it('omits ambiguous, corrected, cyclic, coincident and non-orbital relationships', () => {
    const view = projectAtlas(STARTER_KNOWLEDGE, STARTER_CONTEXT);
    const relation = {
      id: 'r1',
      from: known('world'),
      to: known('star'),
      kind: 'orbits',
      evidence: [],
    };
    const base = { ...view, relationships: [relation] };
    expect(layoutAtlas(base).orbits).toHaveLength(1);
    expect(
      layoutAtlas({
        ...base,
        relationships: [
          ...base.relationships,
          { ...relation, id: 'r2', to: known('moon') },
        ],
      }).orbits,
    ).toHaveLength(0);
    expect(
      layoutAtlas({
        ...base,
        evidenceLinks: [
          {
            id: 'correction',
            kind: 'correction',
            targetType: 'relationship',
            observation: 'report',
            from: 'r1',
            to: 'r2',
          },
        ],
      }).orbits,
    ).toHaveLength(0);
    expect(
      layoutAtlas({
        ...base,
        relationships: [
          ...base.relationships,
          { ...relation, id: 'r2', from: known('star'), to: known('world') },
        ],
      }).orbits,
    ).toHaveLength(0);
    expect(
      layoutAtlas({
        ...base,
        relationships: [
          relation,
          { ...relation, id: 'r2', from: known('star'), to: known('world') },
          { ...relation, id: 'r3', from: known('star'), to: known('moon') },
        ],
      }).orbits,
    ).toHaveLength(0);
    expect(
      layoutAtlas({
        ...base,
        relationships: [
          relation,
          { ...relation, id: 'r2', from: known('star'), to: known('moon') },
          { ...relation, id: 'r3', from: known('moon'), to: known('star') },
        ],
      }).orbits,
    ).toHaveLength(0);
    expect(
      layoutAtlas({ ...base, relationships: [{ ...relation, kind: 'visits' }] })
        .orbits,
    ).toHaveLength(0);
    expect(
      layoutAtlas({
        ...base,
        relationships: [{ ...relation, to: relation.from }],
      }).orbits,
    ).toHaveLength(0);
  });
  it('bounds each guide without including undisclosed positions', () => {
    const view = projectAtlas(STARTER_KNOWLEDGE, STARTER_CONTEXT);
    const layout = layoutAtlas({
      ...view,
      relationships: [
        {
          from: known('world'),
          to: known('star'),
          kind: 'orbits',
          evidence: [],
        },
      ],
    });
    expect(layout.orbits).toHaveLength(1);
    for (const point of layout.orbits[0]!.points)
      expect(Math.hypot(...point)).toBeLessThan(layout.radius);
  });
  it('does not choose between contradictory position claims', () => {
    const view = projectAtlas(STARTER_KNOWLEDGE, STARTER_CONTEXT);
    const world = view.subjects.find((s) => s.id === 'world')!;
    const conflict: Claim = {
      ...world.claims.find((c) => c.field === 'position')!,
      id: 'conflict',
      value: [999, 0, 0],
    };
    const altered = {
      ...view,
      subjects: view.subjects.map((s) =>
        s.id === world.id ? { ...s, claims: [...s.claims, conflict] } : s,
      ),
    };
    expect(layoutAtlas(altered).bodies.map((b) => b.id)).not.toContain('world');
  });
  it('keeps geometry, labels and bounds identical with different hidden objective facts', () => {
    const different = structuredClone(STARTER_ATLAS);
    different.subjects[4]!.position = [-1e100, 1e100, 3];
    different.subjects[5]!.name = 'Secret';
    expect(different).not.toEqual(STARTER_ATLAS);
    const viewA = projectAtlas(STARTER_KNOWLEDGE, STARTER_CONTEXT);
    const alternateKnowledge = structuredClone(STARTER_KNOWLEDGE);
    alternateKnowledge.subjects[0]!.objective =
      'different-objective' as ObjectiveId;
    expect(alternateKnowledge).not.toEqual(STARTER_KNOWLEDGE);
    const viewB = projectAtlas(
      alternateKnowledge,
      structuredClone(STARTER_CONTEXT),
    );
    expect(layoutAtlas(viewA)).toEqual(layoutAtlas(viewB));
    expect(frameAtlas(layoutAtlas(viewA).radius, 0.4)).toEqual(
      frameAtlas(layoutAtlas(viewB).radius, 0.4),
    );
  });
  it('frames every point for narrow and wide viewports and handles empty or coincident positions', () => {
    const layout = layoutAtlas(
      projectAtlas(STARTER_KNOWLEDGE, STARTER_CONTEXT),
    );
    for (const aspect of [0.2, 1, 4]) {
      const frame = frameAtlas(layout.radius, aspect);
      expect(frame.right).toBeGreaterThan(layout.radius);
      expect(frame.top).toBeGreaterThan(layout.radius);
      expect(frame.far).toBeGreaterThan(frame.distance + layout.radius);
    }
    expect(
      layoutAtlas({
        subjects: [],
        relationships: [],
        sources: [],
        observations: [],
        evidenceLinks: [],
      }).radius,
    ).toBe(1);
    const single = layoutAtlas({
      subjects: [projectAtlas(STARTER_KNOWLEDGE, STARTER_CONTEXT).subjects[0]!],
      relationships: [],
      sources: [],
      observations: [],
      evidenceLinks: [],
    });
    expect(single.bodies[0]?.position).toEqual([0, 0, 0]);
  });
});
