/** Fuel quantities share one physical tank; unknown is not assumed refined. */
export interface FuelInventory {
  readonly refined: number;
  readonly unrefined: number;
  readonly unknown: number;
}

export type FuelGrade = keyof FuelInventory;
export type ConsumptionPolicy =
  'refined-first' | 'unrefined-first' | 'unknown-first';

/** Referee-selected ordering; CT81 Book 2 p. 6 does not specify mixed-tank consumption. */
export function consumeFuel(
  inventory: FuelInventory,
  tons: number,
  policy: ConsumptionPolicy,
): FuelInventory {
  const values = Object.values(inventory);
  if (
    values.some((value) => !Number.isFinite(value) || value < 0) ||
    !Number.isFinite(tons) ||
    tons < 0 ||
    tons > values.reduce((a, b) => a + b, 0)
  )
    throw new RangeError('Invalid fuel inventory or consumption');
  const order: Record<ConsumptionPolicy, FuelGrade[]> = {
    'refined-first': ['refined', 'unrefined', 'unknown'],
    'unrefined-first': ['unrefined', 'refined', 'unknown'],
    'unknown-first': ['unknown', 'unrefined', 'refined'],
  };
  const result = { ...inventory };
  let remaining = tons;
  for (const grade of order[policy]) {
    const used = Math.min(result[grade], remaining);
    result[grade] -= used;
    remaining -= used;
  }
  return result;
}
