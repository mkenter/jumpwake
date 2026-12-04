import { describe, expect, it, vi } from 'vitest';
import {
  applyLocalDisclosure,
  declareLocationWithObservations,
  eligibleLocalSources,
  projectAtlas,
} from '../engine/atlas';
import { layoutAtlas } from '../components/AtlasScene/layout';
import { createGeneratedAtlas } from './generatedAtlas';
import * as systemGenerator from '../engine/system';

describe('generated opening', () => {
  it('does not generate again during projection, browsing or consultation', () => {
    const generate = vi.spyOn(systemGenerator, 'generateSystem');
    try {
      const { knowledge, context } = createGeneratedAtlas('stable');
      expect(generate).toHaveBeenCalledTimes(1);
      const state = {
        knowledge,
        location: context.initialLocation,
        acquired: [],
      };
      projectAtlas(knowledge, context);
      const request = {
        ...eligibleLocalSources(state, context.disclosures!)[0]!,
        location: state.location,
      };
      const consulted = applyLocalDisclosure(
        state,
        context.disclosures!,
        request,
      );
      declareLocationWithObservations(
        consulted,
        { subject: knowledge.subjects[0]!.id },
        context.disclosures!,
      );
      projectAtlas(consulted.knowledge, context);
      expect(generate).toHaveBeenCalledTimes(1);
    } finally {
      generate.mockRestore();
    }
  });
  it('keeps undisclosed positions out of the projection, geometry and offers', () => {
    const { knowledge, context } = createGeneratedAtlas('hidden');
    const alternate = structuredClone(context);
    alternate.disclosures![0]!.change.claims![0]!.value = [1e10, -1e10, 100];
    const otherKnowledge = structuredClone(knowledge);
    otherKnowledge.subjects[2]!.objective =
      'another-hidden-objective' as NonNullable<
        (typeof otherKnowledge.subjects)[2]['objective']
      >;
    const view = projectAtlas(knowledge, context);
    const otherView = projectAtlas(otherKnowledge, alternate);
    expect(otherView).toEqual(view);
    expect(layoutAtlas(otherView)).toEqual(layoutAtlas(view));
    expect(
      eligibleLocalSources(
        { knowledge, location: context.initialLocation, acquired: [] },
        context.disclosures!,
      ),
    ).toEqual(
      eligibleLocalSources(
        {
          knowledge: otherKnowledge,
          location: alternate.initialLocation,
          acquired: [],
        },
        alternate.disclosures!,
      ),
    );
    expect(JSON.stringify(view)).not.toContain('record-secondary-position');
  });
  it('discloses the public survey and consults the same materialized system', () => {
    const openings = Array.from({ length: 100 }, (_, i) =>
      createGeneratedAtlas(String(i)),
    );
    expect(
      openings.some(
        ({ system }) => system.profile.characteristics.starport === 'X',
      ),
    ).toBe(true);
    const uninhabited = openings.find(
      ({ system }) => system.profile.characteristics.population === 0,
    )!;
    expect(
      uninhabited.knowledge.observations.find((o) => o.id === 'public-survey')
        ?.description,
    ).toContain('Uninhabited');
    expect(
      eligibleLocalSources(
        {
          knowledge: uninhabited.knowledge,
          location: uninhabited.context.initialLocation,
          acquired: [],
        },
        uninhabited.context.disclosures!,
      ),
    ).toHaveLength(1);
    expect(openings[0]!.system.places[0]!.id).not.toBe(
      openings[1]!.system.places[0]!.id,
    );
    for (const { system, knowledge, context } of openings) {
      const [star, world, secondary] = knowledge.subjects;
      const profile = system.profile.characteristics;
      for (const claim of knowledge.claims.filter(
        (c) => c.subject === star!.id,
      )) {
        expect(claim.evidence).toEqual(['star-survey']);
        expect(
          knowledge.observations.find((o) => o.id === claim.evidence[0])
            ?.subject,
        ).toBe(star!.id);
      }
      for (const field of [
        'starport',
        'size',
        'atmosphere',
        'hydrographics',
        'population',
        'government',
        'lawLevel',
        'techLevel',
        'gasGiant',
      ] as const) {
        const claim = knowledge.claims.find(
          (c) => c.subject === world!.id && c.field === field,
        )!;
        expect(claim.value).toBe(profile[field]);
        expect(claim.evidence).toEqual(['public-survey']);
      }
      for (const [index, subject] of [star!, world!].entries()) {
        const position = knowledge.claims.find(
          (c) => c.subject === subject.id && c.field === 'position',
        )!;
        expect(position.value).toEqual(system.places[index]!.position);
        expect(position.precision).toBe('approximate');
        expect(
          knowledge.observations.find((o) => o.id === position.evidence[0])
            ?.subject,
        ).toBe(subject.id);
      }
      expect(
        knowledge.claims.some(
          (c) => c.subject === secondary!.id && c.field === 'position',
        ),
      ).toBe(false);
      expect(
        knowledge.relationships.map(({ from, to, kind }) => [from, to, kind]),
      ).toEqual([
        [world!.id, star!.id, 'orbits'],
        [secondary!.id, star!.id, 'orbits'],
      ]);
      const state = {
        knowledge,
        location: context.initialLocation,
        acquired: [],
      };
      const initialLayout = layoutAtlas(projectAtlas(knowledge, context));
      expect(initialLayout.bodies.map((b) => b.id)).toEqual([
        star!.id,
        world!.id,
      ]);
      expect(initialLayout.orbits).toHaveLength(1);
      const offer = eligibleLocalSources(state, context.disclosures!)[0]!;
      const request = { ...offer, location: state.location };
      const next = applyLocalDisclosure(state, context.disclosures!, request);
      expect(
        next.knowledge.observations.find((o) => o.id === 'local-record')
          ?.subject,
      ).toBe(secondary!.id);
      const acquired = next.knowledge.claims.find(
        (c) => c.id === 'record-secondary-position',
      )!;
      expect(acquired.value).toEqual(system.places[2]!.position);
      expect(acquired.evidence).toEqual(['local-record']);
      expect(
        layoutAtlas(projectAtlas(next.knowledge, context)).bodies,
      ).toHaveLength(3);
      expect(applyLocalDisclosure(next, context.disclosures!, request)).toBe(
        next,
      );
      const away = declareLocationWithObservations(
        next,
        { subject: star!.id },
        context.disclosures!,
      );
      expect(away.knowledge).toBe(next.knowledge);
      expect(away.knowledge.claims).toContainEqual(acquired);
      expect(eligibleLocalSources(away, context.disclosures!)).toEqual([]);
      expect(
        applyLocalDisclosure(
          { ...state, location: star!.id },
          context.disclosures!,
          { ...request, location: star!.id },
        ).knowledge,
      ).toBe(knowledge);
    }
  });
});
