import { describe, expect, it, vi } from 'vitest';
import {
  applyLocalDisclosure,
  eligibleLocalSources,
  projectAtlas,
} from '../engine/atlas';
import { layoutAtlas } from '../components/AtlasScene/layout';
import { createGeneratedAtlas } from './generatedAtlas';
import * as systemGenerator from '../engine/system';

describe('generated opening', () => {
  it('materializes distinct deterministic names and discloses them only with their evidence', () => {
    const worldNames = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const opening = createGeneratedAtlas(String(i));
      expect(createGeneratedAtlas(String(i))).toEqual(opening);
      const { system, knowledge, context } = opening;
      expect(new Set(system.places.map((place) => place.name)).size).toBe(
        system.places.length,
      );
      worldNames.add(
        system.places.find((place) => place.id === system.mainWorld)!.name!,
      );
      for (const place of system.places) {
        const subject = [
          ...knowledge.subjects,
          ...(context.disclosures![0]!.change.subjects ?? []),
        ].find((item) => item.objective === place.id)!;
        const claims =
          place.kind === 'moon'
            ? context.disclosures![0]!.change.claims!
            : knowledge.claims;
        expect(
          claims.find(
            (claim) => claim.subject === subject.id && claim.field === 'name',
          ),
        ).toMatchObject({
          value: place.name,
          evidence: [
            place.id === system.mainWorld
              ? 'public-survey'
              : `survey-${subject.id}`,
          ],
        });
        if (place.kind === 'moon')
          expect(
            JSON.stringify(projectAtlas(knowledge, context)),
          ).not.toContain(place.name);
      }
    }
    expect(worldNames.size).toBeGreaterThan(150);
  });
  it('publishes every major body with its materialized position and parent, and consults actual satellites', () => {
    let sparse = false;
    let rich = false;
    let discovered = false;
    for (let i = 0; i < 200; i++) {
      const { system, knowledge, context } = createGeneratedAtlas(String(i));
      for (const [field, value] of Object.entries(
        system.profile.characteristics,
      )) {
        expect(
          knowledge.claims.find(
            (claim) =>
              claim.subject === context.initialLocation &&
              claim.field === field,
          ),
        ).toMatchObject({ value, evidence: ['public-survey'] });
      }
      const major = system.places.filter(({ kind }) => kind !== 'moon');
      const moons = system.places.filter(({ kind }) => kind === 'moon');
      sparse ||= system.places.length === 2;
      rich ||= major.length >= 5;
      const view = projectAtlas(knowledge, context);
      const layout = layoutAtlas(view);
      expect(knowledge.subjects).toHaveLength(major.length);
      expect(layout.bodies).toHaveLength(major.length);
      expect(layout.orbits).toHaveLength(major.length - 1);
      for (const place of major) {
        const subject = knowledge.subjects.find(
          ({ objective }) => objective === place.id,
        )!;
        expect(subject).toBeDefined();
        expect(
          knowledge.claims.find(
            (claim) =>
              claim.subject === subject.id && claim.field === 'position',
          )?.value,
        ).toEqual(place.position);
        const orbit = system.relationships.find(
          ({ from }) => from === place.id,
        );
        if (orbit)
          expect(
            knowledge.relationships.some(
              (relation) =>
                relation.from === subject.id &&
                relation.to ===
                  knowledge.subjects.find(
                    ({ objective }) => objective === orbit.to,
                  )?.id,
            ),
          ).toBe(true);
      }
      const state = {
        knowledge,
        location: context.initialLocation,
        acquired: [],
      };
      const offer = eligibleLocalSources(state, context.disclosures!)[0]!;
      const next = applyLocalDisclosure(state, context.disclosures!, {
        ...offer,
        location: state.location,
      });
      expect(next.knowledge.subjects).toHaveLength(system.places.length);
      for (const moon of moons) {
        const subject = next.knowledge.subjects.find(
          ({ objective }) => objective === moon.id,
        )!;
        expect(
          next.knowledge.claims.find(
            (claim) =>
              claim.subject === subject.id && claim.field === 'position',
          )?.value,
        ).toEqual(moon.position);
        discovered = true;
      }
      expect(
        applyLocalDisclosure(next, context.disclosures!, {
          ...offer,
          location: state.location,
        }),
      ).toBe(next);
    }
    expect(sparse && rich && discovered).toBe(true);
  });
  it('keeps undisclosed objective differences out of projection, geometry and offers', () => {
    const { knowledge, context } = createGeneratedAtlas('hidden');
    const alternate = structuredClone(context);
    for (const claim of alternate.disclosures![0]!.change.claims ?? [])
      if (claim.field === 'position') claim.value = [1e10, -1e10, 100];
      else if (claim.field === 'name') claim.value = 'Undisclosed secret';
    const view = projectAtlas(knowledge, context);
    expect(projectAtlas(knowledge, alternate)).toEqual(view);
    expect(layoutAtlas(projectAtlas(knowledge, alternate))).toEqual(
      layoutAtlas(view),
    );
    const state = {
      knowledge,
      location: context.initialLocation,
      acquired: [],
    };
    expect(eligibleLocalSources(state, alternate.disclosures!)).toEqual(
      eligibleLocalSources(state, context.disclosures!),
    );
  });
  it('does not regenerate when projecting or consulting', () => {
    const generate = vi.spyOn(systemGenerator, 'generateSystem');
    try {
      const { knowledge, context } = createGeneratedAtlas('stable');
      const state = {
        knowledge,
        location: context.initialLocation,
        acquired: [],
      };
      projectAtlas(knowledge, context);
      const offer = eligibleLocalSources(state, context.disclosures!)[0]!;
      applyLocalDisclosure(state, context.disclosures!, {
        ...offer,
        location: state.location,
      });
      expect(generate).toHaveBeenCalledTimes(1);
    } finally {
      generate.mockRestore();
    }
  });
});
