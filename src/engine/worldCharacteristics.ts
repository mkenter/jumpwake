/** Version 1 fixes the seed hash, random stream, roll order and characteristic procedure. */
export const WORLD_CHARACTERISTICS_VERSION = '1' as const;
export type WorldCharacteristicsVersion = typeof WORLD_CHARACTERISTICS_VERSION;
export type StarportClass = 'A' | 'B' | 'C' | 'D' | 'E' | 'X';
type Digit10 = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
type Digit15 = Digit10 | 11 | 12 | 13 | 14 | 15;
type Digit20 = Digit15 | 16 | 17 | 18 | 19 | 20;

/** Complete objective values; disclosure and uncertainty belong to the knowledge model. */
export interface WorldCharacteristics {
  readonly starport: StarportClass;
  readonly size: Digit10;
  readonly atmosphere: Digit15;
  readonly hydrographics: Digit10;
  readonly population: Digit10;
  readonly government: Digit15;
  readonly lawLevel: Digit20;
  readonly techLevel: Digit20;
  readonly gasGiant: boolean;
}
export interface GeneratedWorldCharacteristics {
  readonly version: WorldCharacteristicsVersion;
  readonly seed: string;
  readonly characteristics: WorldCharacteristics;
}

/** Rolls are sums of two six-sided dice, except for the single tech die. */
export interface CharacteristicRolls {
  readonly starport: number;
  readonly gasGiant: number;
  readonly size: number;
  readonly atmosphere: number;
  readonly hydrographics: number;
  readonly population: number;
  readonly government: number;
  readonly lawLevel: number;
  readonly techLevel: number;
}

const bound = (value: number, maximum: number): number =>
  Math.max(0, Math.min(maximum, value));

/** Pure calculation from explicit rolls, also useful for testing boundary cases. */
export function characteristicsFromRolls(
  rolls: CharacteristicRolls,
): WorldCharacteristics {
  for (const field of [
    'starport',
    'gasGiant',
    'size',
    'atmosphere',
    'hydrographics',
    'population',
    'government',
    'lawLevel',
    'techLevel',
  ] as const) {
    const value = rolls[field];
    const minimum = field === 'techLevel' ? 1 : 2;
    const maximum = field === 'techLevel' ? 6 : 12;
    if (!Number.isInteger(value) || value < minimum || value > maximum) {
      throw new RangeError(`Invalid ${field} roll`);
    }
  }
  const starport: StarportClass =
    rolls.starport <= 4
      ? 'A'
      : rolls.starport <= 6
        ? 'B'
        : rolls.starport <= 8
          ? 'C'
          : rolls.starport === 9
            ? 'D'
            : rolls.starport <= 11
              ? 'E'
              : 'X';
  const size = (rolls.size - 2) as Digit10;
  const atmosphere = (
    size === 0 ? 0 : bound(rolls.atmosphere - 7 + size, 15)
  ) as Digit15;
  const hydrographics = (
    size === 0
      ? 0
      : bound(
          rolls.hydrographics -
            7 +
            atmosphere +
            (atmosphere <= 1 || atmosphere >= 10 ? -4 : 0),
          10,
        )
  ) as Digit10;
  const population = (rolls.population - 2) as Digit10;
  const government = bound(rolls.government - 7 + population, 15) as Digit15;
  const lawLevel = bound(rolls.lawLevel - 7 + government, 20) as Digit20;
  const portModifier: Record<StarportClass, number> = {
    A: 6,
    B: 4,
    C: 2,
    D: 0,
    E: 0,
    X: -4,
  };
  const sizeModifier = size <= 1 ? 2 : size <= 4 ? 1 : 0;
  const atmosphereModifier =
    atmosphere <= 3 || (atmosphere >= 10 && atmosphere <= 14) ? 1 : 0;
  const hydroModifier = hydrographics === 10 ? 2 : hydrographics === 9 ? 1 : 0;
  const populationModifier =
    population === 10
      ? 4
      : population === 9
        ? 2
        : population >= 1 && population <= 5
          ? 1
          : 0;
  const governmentModifier =
    government === 0 || government === 5 ? 1 : government === 13 ? -2 : 0;
  const techLevel = bound(
    rolls.techLevel +
      portModifier[starport] +
      sizeModifier +
      atmosphereModifier +
      hydroModifier +
      populationModifier +
      governmentModifier,
    20,
  ) as Digit20;
  return {
    starport,
    size,
    atmosphere,
    hydrographics,
    population,
    government,
    lawLevel,
    techLevel,
    gasGiant: rolls.gasGiant < 10,
  };
}

/** Encode a generated numeric characteristic as one compact, unambiguous digit. */
export function encodeCharacteristic(value: number): string {
  const digits = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  if (!Number.isInteger(value) || value < 0 || value >= digits.length) {
    throw new RangeError('Characteristic cannot be encoded');
  }
  return digits.charAt(value);
}

/** Seeded generation is independent of runtime randomness and browser state. */
export function generateWorldCharacteristics(
  seed: string,
  version: WorldCharacteristicsVersion = WORLD_CHARACTERISTICS_VERSION,
): GeneratedWorldCharacteristics {
  if (typeof seed !== 'string') throw new TypeError('Seed must be a string');
  if (version !== WORLD_CHARACTERISTICS_VERSION)
    throw new RangeError('Unsupported generator version');
  // FNV-1a over UTF-16 code units, followed by a fixed 32-bit stream.
  let state = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    state = Math.imul(state ^ seed.charCodeAt(i), 16777619) >>> 0;
  }
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return (value ^ (value >>> 14)) >>> 0;
  };
  const die = (): number => {
    let value: number;
    do {
      value = next();
    } while (value >= 4294967292);
    return (value % 6) + 1;
  };
  const pair = (): number => die() + die();
  const rolls: CharacteristicRolls = {
    starport: pair(),
    gasGiant: pair(),
    size: pair(),
    atmosphere: pair(),
    hydrographics: pair(),
    population: pair(),
    government: pair(),
    lawLevel: pair(),
    techLevel: die(),
  };
  return { version, seed, characteristics: characteristicsFromRolls(rolls) };
}
