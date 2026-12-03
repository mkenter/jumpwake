import { describe, expect, it } from 'vitest';
import {
  applyLocalDisclosure,
  declareLocationWithObservations,
  eligibleLocalSources,
} from '../engine/atlas';
import { createGeneratedAtlas } from './generatedAtlas';

describe('generated opening', () => {
  it('discloses materialized facts only at the opening location and retains them', () => {
    const seeds = [
      'one',
      'two',
      ...Array.from({ length: 100 }, (_, i) => String(i)),
    ];
    const openings = seeds.map(createGeneratedAtlas);
    expect(
      openings.some(
        ({ system }) => system.profile.characteristics.starport === 'X',
      ),
    ).toBe(true);
    expect(openings[0]!.system.places[0]!.id).not.toBe(
      openings[1]!.system.places[0]!.id,
    );
    for (const { system, knowledge, context } of openings) {
      const profile = system.profile.characteristics;
      for (const claim of knowledge.claims.filter(
        (c) => c.subject === knowledge.subjects[0]!.id,
      )) {
        expect(claim.evidence).toEqual(['star-survey']);
        expect(
          knowledge.observations.find((o) => o.id === claim.evidence[0])
            ?.subject,
        ).toBe(claim.subject);
      }
      for (const field of ['starport', 'size', 'atmosphere'] as const)
        expect(knowledge.claims.find((c) => c.field === field)?.value).toBe(
          profile[field],
        );
      expect(knowledge.claims.some((c) => c.field === 'population')).toBe(
        false,
      );
      const state = {
        knowledge,
        location: context.initialLocation,
        acquired: [],
      };
      const offer = eligibleLocalSources(state, context.disclosures!)[0]!;
      const request = { ...offer, location: state.location };
      const next = applyLocalDisclosure(state, context.disclosures!, request);
      expect(
        next.knowledge.claims.find((c) => c.field === 'population')?.value,
      ).toBe(profile.population);
      expect(
        next.knowledge.observations.some((o) => o.id === 'local-record'),
      ).toBe(true);
      expect(applyLocalDisclosure(next, context.disclosures!, request)).toBe(
        next,
      );
      const away = declareLocationWithObservations(
        next,
        { subject: knowledge.subjects[0]!.id },
        context.disclosures!,
      );
      expect(away.knowledge).toBe(next.knowledge);
      expect(eligibleLocalSources(away, context.disclosures!)).toEqual([]);
      for (const field of [
        'hydrographics',
        'population',
        'government',
        'lawLevel',
        'techLevel',
      ] as const) {
        const acquired = away.knowledge.claims.find((c) => c.field === field)!;
        expect(acquired.value).toBe(profile[field]);
        expect(acquired.evidence).toEqual(['local-record']);
      }
      expect(JSON.stringify(knowledge.observations)).not.toContain(
        'population',
      );
      expect(
        applyLocalDisclosure(
          { ...state, location: knowledge.subjects[0]!.id },
          context.disclosures!,
          { ...request, location: knowledge.subjects[0]!.id },
        ).knowledge,
      ).toBe(knowledge);
    }
  });
});
