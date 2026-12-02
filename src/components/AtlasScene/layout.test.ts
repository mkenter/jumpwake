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
import { frameAtlas, layoutAtlas } from './layout';

const known = (id: string) => id as KnowledgeId;
describe('atlas scene layout', () => {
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
    expect(layout.links).toEqual([]);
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
    expect(layoutAtlas(withMoon).links).toEqual([
      { from: 'moon', to: 'world', kind: 'orbits' },
    ]);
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
      }).radius,
    ).toBe(1);
    const single = layoutAtlas({
      subjects: [projectAtlas(STARTER_KNOWLEDGE, STARTER_CONTEXT).subjects[0]!],
      relationships: [],
      sources: [],
      observations: [],
    });
    expect(single.bodies[0]?.position).toEqual([0, 0, 0]);
  });
});
