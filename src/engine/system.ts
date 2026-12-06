import type { ObjectiveId, Position } from './atlas';
import {
  generateWorldCharacteristics,
  type GeneratedWorldCharacteristics,
} from './worldCharacteristics';

export const SYSTEM_GENERATOR_VERSION = '3' as const;
export interface SystemPlace {
  readonly id: ObjectiveId;
  readonly kind: 'star' | 'world' | 'gasGiant' | 'secondary' | 'moon';
  readonly position: Position;
  /** Absent on systems materialized by older generators. */
  readonly name?: string;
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
  for (const char of `topology:2:${seed}`.split(''))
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
  // Name the primary and major bodies independently of undisclosed satellites.
  // Satellites use their parent's name and an ordinal designation.
  const starts = [
    'A',
    'Bel',
    'Cor',
    'Dra',
    'El',
    'Fen',
    'Gal',
    'Hel',
    'I',
    'Kes',
    'Lor',
    'Mor',
    'Nor',
    'Or',
    'Pra',
    'Ren',
    'Sol',
    'Tal',
    'Ur',
    'Val',
    'Wen',
    'Yar',
    'Zen',
  ];
  const middles = ['a', 'e', 'i', 'o', 'u', 'ae', 'en', 'ar', 'is', 'or'];
  const ends = [
    'dor',
    'lis',
    'mar',
    'na',
    'ris',
    'tan',
    'va',
    'th',
    'ra',
    'nus',
    'ven',
    'sia',
    'kel',
    'den',
  ];
  const hash = (input: string) => {
    let value = 2166136261;
    for (const char of input.split(''))
      value = Math.imul(value ^ char.charCodeAt(0), 16777619) >>> 0;
    return value;
  };
  const names = new Map<ObjectiveId, string>();
  const used = new Set<string>();
  const major = places
    .filter((place) => place.kind !== 'moon')
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const place of major) {
    let attempt = 0;
    let name: string;
    do {
      const value = hash(
        `names:${SYSTEM_GENERATOR_VERSION}:${seed}:${place.id}:${attempt++}`,
      );
      name = `${starts[value % starts.length]}${middles[Math.floor(value / starts.length) % middles.length]}${ends[Math.floor(value / (starts.length * middles.length)) % ends.length]}`;
    } while (used.has(name));
    used.add(name);
    names.set(place.id, name);
  }
  for (const place of places.filter((item) => item.kind === 'moon')) {
    const parent = relationships.find((item) => item.from === place.id)!.to;
    const siblings = places.filter(
      (item) =>
        item.kind === 'moon' &&
        relationships.some(
          (relation) => relation.from === item.id && relation.to === parent,
        ),
    );
    names.set(
      place.id,
      `${names.get(parent)!} ${['I', 'II'][siblings.indexOf(place)]}`,
    );
  }
  const namedPlaces = places.map((place) =>
    Object.freeze({ ...place, name: names.get(place.id)! }),
  );
  return Object.freeze({
    generatorVersion: SYSTEM_GENERATOR_VERSION,
    mainWorld,
    profile,
    places: Object.freeze(namedPlaces),
    relationships: Object.freeze(relationships),
  });
}
