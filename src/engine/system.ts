import type { ObjectiveId, Position } from './atlas';
import {
  generateWorldCharacteristics,
  type GeneratedWorldCharacteristics,
} from './worldCharacteristics';

export interface SystemPlace {
  readonly id: ObjectiveId;
  readonly kind: 'star' | 'world' | 'gasGiant' | 'secondary';
  readonly position: Position;
}
export interface SystemRelationship {
  readonly from: ObjectiveId;
  readonly to: ObjectiveId;
  readonly kind: 'orbits';
}
export interface MaterializedSystem {
  readonly profile: GeneratedWorldCharacteristics;
  readonly places: readonly SystemPlace[];
  readonly relationships: readonly SystemRelationship[];
}

/** Create a schematic system without acquiring player knowledge. */
export function generateSystem(seed: string): MaterializedSystem {
  const generated = generateWorldCharacteristics(seed);
  const profile = Object.freeze({
    ...generated,
    characteristics: Object.freeze({ ...generated.characteristics }),
  });
  // Encode UTF-16 code units without hashing so distinct seeds cannot collide.
  const namespace = `generated-system:${Array.from(
    { length: seed.length },
    (_, i) => seed.charCodeAt(i).toString(16).padStart(4, '0'),
  ).join('')}`;
  const star = `${namespace}:star` as ObjectiveId;
  const world = `${namespace}:main-world` as ObjectiveId;
  const secondary = `${namespace}:secondary` as ObjectiveId;
  const places: SystemPlace[] = [
    { id: star, kind: 'star', position: Object.freeze([0, 0, 0]) },
    { id: world, kind: 'world', position: Object.freeze([10, 0, 0]) },
    {
      id: secondary,
      kind: profile.characteristics.gasGiant ? 'gasGiant' : 'secondary',
      position: Object.freeze([0, 0, -12]),
    },
  ];
  const relationships: SystemRelationship[] = [
    { from: world, to: star, kind: 'orbits' },
    { from: secondary, to: star, kind: 'orbits' },
  ];
  const ids = new Set(places.map(({ id }) => id));
  if (
    ids.size !== places.length ||
    places.some(({ id }) => !id.trim()) ||
    relationships.some(
      ({ from, to }) => !ids.has(from) || !ids.has(to) || from === to,
    )
  ) {
    throw new Error('Invalid system topology');
  }
  return Object.freeze({
    profile,
    places: Object.freeze(places.map((place) => Object.freeze(place))),
    relationships: Object.freeze(
      relationships.map((relationship) => Object.freeze(relationship)),
    ),
  });
}
