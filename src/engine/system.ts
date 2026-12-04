import type { ObjectiveId, Position } from './atlas';
import {
  generateWorldCharacteristics,
  type GeneratedWorldCharacteristics,
} from './worldCharacteristics';

export const SYSTEM_GENERATOR_VERSION = '2' as const;
export interface SystemPlace {
  readonly id: ObjectiveId;
  readonly kind: 'star' | 'world' | 'gasGiant' | 'secondary' | 'moon';
  readonly position: Position;
}
export interface SystemRelationship {
  readonly from: ObjectiveId;
  readonly to: ObjectiveId;
  readonly kind: 'orbits';
}
export interface MaterializedSystem {
  readonly generatorVersion: typeof SYSTEM_GENERATOR_VERSION;
  readonly mainWorld: ObjectiveId;
  readonly profile: GeneratedWorldCharacteristics;
  readonly places: readonly SystemPlace[];
  readonly relationships: readonly SystemRelationship[];
}

/** Materialize a bounded schematic system without acquiring player knowledge. */
export function generateSystem(seed: string): MaterializedSystem {
  const generated = generateWorldCharacteristics(seed);
  const profile = Object.freeze({
    ...generated,
    characteristics: Object.freeze({ ...generated.characteristics }),
  });
  // A separate versioned stream keeps topology choices independent of the profile.
  let state = 2166136261;
  for (const char of `topology:${SYSTEM_GENERATOR_VERSION}:${seed}`.split(''))
    state = Math.imul(state ^ char.charCodeAt(0), 16777619) >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return (value ^ (value >>> 14)) >>> 0;
  };
  const pick = (count: number) => next() % count;
  const namespace = `generated-system:${Array.from(
    { length: seed.length },
    (_, i) => seed.charCodeAt(i).toString(16).padStart(4, '0'),
  ).join('')}`;
  const id = (suffix: string) => `${namespace}:${suffix}` as ObjectiveId;
  const star = id('star');
  const mainWorld = id('main-world');
  const places: SystemPlace[] = [];
  const relationships: SystemRelationship[] = [];
  const add = (
    placeId: ObjectiveId,
    kind: SystemPlace['kind'],
    position: Position,
    parent?: ObjectiveId,
  ) => {
    places.push(
      Object.freeze({ id: placeId, kind, position: Object.freeze(position) }),
    );
    if (parent)
      relationships.push(
        Object.freeze({ from: placeId, to: parent, kind: 'orbits' }),
      );
  };
  add(star, 'star', [0, 0, 0]);
  // Orbit radii and angles are visual conventions, not physical distances.
  const mainIsSatellite = profile.characteristics.gasGiant && pick(4) === 0;
  const majorKinds: SystemPlace['kind'][] = mainIsSatellite ? [] : ['world'];
  const rockyCount = pick(4);
  for (let i = 0; i < rockyCount; i++) majorKinds.push('secondary');
  if (profile.characteristics.gasGiant) {
    const count = 1 + pick(2);
    for (let i = 0; i < count; i++) majorKinds.push('gasGiant');
  }
  // Shuffle orbit order without changing the role-based IDs.
  for (let i = majorKinds.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [majorKinds[i], majorKinds[j]] = [majorKinds[j]!, majorKinds[i]!];
  }
  let rocky = 0;
  let giant = 0;
  majorKinds.forEach((kind, orbit) => {
    const body =
      kind === 'world'
        ? mainWorld
        : kind === 'gasGiant'
          ? id(`giant-${++giant}`)
          : id(`planet-${++rocky}`);
    const angle = (pick(360) * Math.PI) / 180;
    const radius = 9 + orbit * 7;
    const x = radius * Math.cos(angle);
    const z = radius * Math.sin(angle);
    add(body, kind, [x, 0, z], star);
    if (mainIsSatellite && kind === 'gasGiant' && giant === 1) {
      const mainAngle = (pick(360) * Math.PI) / 180;
      add(
        mainWorld,
        'world',
        [x + 3 * Math.cos(mainAngle), 0, z + 3 * Math.sin(mainAngle)],
        body,
      );
    }
    const moons = pick(3);
    for (let i = 0; i < moons; i++) {
      const moonAngle = (pick(360) * Math.PI) / 180;
      const moonRadius = 1.2 + i * 0.8;
      add(
        id(`${body.slice(namespace.length + 1)}-moon-${i + 1}`),
        'moon',
        [
          x + moonRadius * Math.cos(moonAngle),
          0,
          z + moonRadius * Math.sin(moonAngle),
        ],
        body,
      );
    }
  });
  return Object.freeze({
    generatorVersion: SYSTEM_GENERATOR_VERSION,
    mainWorld,
    profile,
    places: Object.freeze(places),
    relationships: Object.freeze(relationships),
  });
}
