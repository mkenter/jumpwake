import type { SubsectorHex } from '../../engine/subsector';
import type { FuelSource, TravelRules } from '../types';
import {
  consumeFuel,
  type FuelGrade,
  type ConsumptionPolicy,
} from './fuelGrade';
import { withRefereeOverrides, type WorldFacts } from '../worldFacts';

/** Routing particulars only; this does not validate a complete CT ship design. */
export interface ShipSpecifications {
  readonly displacementTons: number;
  readonly jumpRating: number;
  readonly jumpFuelCapacityTons: number;
  readonly hasFuelScoops: boolean;
  readonly streamlined: boolean;
  /** Referee assertion; streamlining does not imply tolerance. */
  readonly unrefinedFuelTolerant?: boolean;
  /** Optional operational planning; tankage is the shared physical capacity. */
  readonly powerPlan?: {
    readonly plantRating: number;
    readonly tankageTons: number;
    readonly weeksPerJump: number;
  };
}
export interface ShipOperatingState {
  readonly initialFuelTons: number;
  readonly initialFuelGrade?: FuelGrade;
  readonly consumptionPolicy?: ConsumptionPolicy;
  readonly fuelGradeConstraint?: 'any' | 'refined-only';
  readonly mixingPolicy?: 'allow' | 'forbid';
  /** Referee timing choice; informational until elapsed-time routing is implemented. */
  readonly wildernessTiming?: 'typical-week' | 'expedited';
  /** Referee confirms the ship qualifies for the scout-service loan benefit. */
  readonly scoutServiceLoan?: boolean;
}
export const SHIP: ShipSpecifications = Object.freeze({
  displacementTons: 200,
  jumpRating: 3,
  jumpFuelCapacityTons: 60,
  hasFuelScoops: true,
  streamlined: true,
});
export const INITIAL_STATE: ShipOperatingState = Object.freeze({
  initialFuelTons: 60,
});
export type Starport = 'A' | 'B' | 'C' | 'D' | 'E' | 'X';
export interface StarSystem {
  readonly id: string;
  readonly name: string;
  readonly hex: SubsectorHex;
  readonly starport: Starport | '?';
  readonly gasGiant: boolean | null;
  readonly facts?: WorldFacts;
  /** Confirmed accessible open water, or an explicit referee assertion. Unknown when omitted. */
  readonly openWater?: boolean;
  /** Referee override for the assumed availability of unrefined fuel at A/B ports. */
  readonly unrefinedFuelAvailable?: boolean;
}

/** Supported input domain, not CT construction legality or minimum tankage. */
export function validateShip(
  ship: ShipSpecifications,
  state: ShipOperatingState,
): void {
  if (
    !Number.isInteger(ship.displacementTons) ||
    ship.displacementTons < 100 ||
    ship.displacementTons > 5000 ||
    ship.displacementTons % 10 !== 0
  )
    throw new RangeError(
      'Displacement must be 100–5000 tons in 10-ton increments',
    );
  if (
    !Number.isInteger(ship.jumpRating) ||
    ship.jumpRating < 1 ||
    ship.jumpRating > 6
  )
    throw new RangeError('Jump rating must be an integer from 1 to 6');
  if (
    !Number.isInteger(ship.jumpFuelCapacityTons) ||
    ship.jumpFuelCapacityTons < 1 ||
    ship.jumpFuelCapacityTons > ship.displacementTons
  )
    throw new RangeError(
      'Jump-fuel capacity must be whole tons from 1 to displacement',
    );
  if (
    (ship.unrefinedFuelTolerant !== undefined &&
      typeof ship.unrefinedFuelTolerant !== 'boolean') ||
    (state.initialFuelGrade !== undefined &&
      !['refined', 'unrefined', 'unknown'].includes(state.initialFuelGrade)) ||
    (state.consumptionPolicy !== undefined &&
      !['refined-first', 'unrefined-first', 'unknown-first'].includes(
        state.consumptionPolicy,
      )) ||
    (state.fuelGradeConstraint !== undefined &&
      !['any', 'refined-only'].includes(state.fuelGradeConstraint)) ||
    (state.scoutServiceLoan !== undefined &&
      typeof state.scoutServiceLoan !== 'boolean') ||
    (state.wildernessTiming !== undefined &&
      !['typical-week', 'expedited'].includes(state.wildernessTiming)) ||
    (state.mixingPolicy !== undefined &&
      !['allow', 'forbid'].includes(state.mixingPolicy))
  )
    throw new TypeError('Invalid fuel grade policy');
  const plan = ship.powerPlan;
  if (
    plan &&
    (!Number.isInteger(plan.plantRating) ||
      plan.plantRating < 1 ||
      plan.plantRating > 6 ||
      !Number.isInteger(plan.tankageTons) ||
      plan.tankageTons < ship.jumpFuelCapacityTons + 10 * plan.plantRating ||
      plan.tankageTons > ship.displacementTons ||
      !Number.isInteger(plan.weeksPerJump) ||
      plan.weeksPerJump < 0 ||
      plan.weeksPerJump > 4)
  )
    throw new RangeError('Invalid power planning particulars');
  if (
    !Number.isInteger(state.initialFuelTons) ||
    state.initialFuelTons < 0 ||
    state.initialFuelTons > (plan?.tankageTons ?? ship.jumpFuelCapacityTons)
  )
    throw new RangeError(
      'Initial jump fuel must be whole tons from 0 to capacity',
    );
  if (
    typeof ship.hasFuelScoops !== 'boolean' ||
    typeof ship.streamlined !== 'boolean'
  )
    throw new TypeError('Scoops and streamlining must be booleans');
}

/** CT81 Book 2 pp. 6–7, 14–15; Book 3 p. 10. A/B unrefined sales are a referee assumption. */
export function createClassicTraveller1981Rules(
  ship: ShipSpecifications,
  state: ShipOperatingState,
): TravelRules<StarSystem> {
  validateShip(ship, state);
  const {
    displacementTons,
    jumpRating,
    jumpFuelCapacityTons,
    hasFuelScoops,
    streamlined,
  } = ship;
  const { initialFuelTons } = state;
  const {
    initialFuelGrade = 'unknown',
    consumptionPolicy = 'unrefined-first',
    fuelGradeConstraint = 'any',
    mixingPolicy = 'allow',
    wildernessTiming = 'typical-week',
    scoutServiceLoan = false,
  } = state;
  const scale = ship.powerPlan ? 2 : 1;
  const grades: FuelGrade[] = ['refined', 'unrefined', 'unknown'];
  const initial = grades.map((grade) =>
    grade === initialFuelGrade ? initialFuelTons * scale : 0,
  );
  return Object.freeze({
    fuelState: {
      affectsRouting:
        fuelGradeConstraint === 'refined-only' || mixingPolicy === 'forbid',
      initial,
      add(fuel: readonly number[], source: FuelSource, amount: number) {
        const index = grades.indexOf(source.grade as FuelGrade);
        if (
          index < 0 ||
          (fuelGradeConstraint === 'refined-only' &&
            source.grade !== 'refined') ||
          (mixingPolicy === 'forbid' &&
            fuel.some((value, i) => i !== index && value > 0))
        )
          return null;
        const next = [...fuel];
        next[index] = next[index]! + amount;
        return next;
      },
      consume(fuel: readonly number[], amount: number) {
        if (fuelGradeConstraint === 'refined-only' && fuel[0]! < amount)
          return null;
        const inventory = {
          refined: fuel[0]!,
          unrefined: fuel[1]!,
          unknown: fuel[2]!,
        };
        const result = consumeFuel(
          inventory,
          amount,
          fuelGradeConstraint === 'refined-only'
            ? 'refined-first'
            : consumptionPolicy,
        );
        return grades.map((grade) => result[grade]);
      },
      describe(fuel: readonly number[], units: number) {
        return Object.fromEntries(
          grades.map((grade, i) => [grade, fuel[i]! / units]),
        );
      },
    },
    maxJumpDistance: jumpRating,
    jumpFuelCapacityTons: ship.powerPlan?.tankageTons ?? jumpFuelCapacityTons,
    initialFuelTons,
    ...(ship.powerPlan
      ? {
          fuelUnitsPerTon: 2,
          jumpFuelLimitTons: jumpFuelCapacityTons,
          operatingFuelTonsPerJump:
            2.5 * ship.powerPlan.plantRating * ship.powerPlan.weeksPerJump,
        }
      : {}),
    jumpFuelTons(distance: number): number {
      if (!Number.isInteger(distance) || distance < 1 || distance > jumpRating)
        throw new RangeError(`Jump distance must be 1–${jumpRating} parsecs`);
      return (displacementTons / 10) * distance;
    },
    fuelSources(system: StarSystem): FuelSource[] {
      const sources: FuelSource[] = [];
      if (system.gasGiant && hasFuelScoops && streamlined)
        sources.push({
          source: 'gas-giant',
          grade: 'unrefined',
          creditsPerTon: 0,
          timing: wildernessTiming,
        });
      if (system.openWater === true && hasFuelScoops && streamlined)
        sources.push({
          source: 'surface-water',
          grade: 'unrefined',
          creditsPerTon: 0,
          timing: wildernessTiming,
        });
      if (scoutServiceLoan && system.facts?.bases?.includes('S'))
        sources.push({
          source: 'scout-base',
          grade: 'unknown',
          creditsPerTon: 0,
        });
      if (
        'CD'.includes(system.starport) ||
        ('AB'.includes(system.starport) &&
          (system.unrefinedFuelAvailable ?? true))
      )
        sources.push({
          source: 'starport',
          grade: 'unrefined',
          creditsPerTon: 100,
        });
      if ('AB'.includes(system.starport))
        sources.push({
          source: 'starport',
          grade: 'refined',
          creditsPerTon: 500,
        });
      return sources;
    },
    fuelAvailability(system: StarSystem) {
      const status = wildernessAvailability(system, {
        ...ship,
        hasFuelScoops,
        streamlined,
      });
      return [
        `Gas giant: ${status.gasGiant}`,
        `Surface water: ${status.surfaceWater}`,
      ];
    },
    canVisit(system: StarSystem) {
      return system.facts?.travelProhibited !== true;
    },
    validateSystem(system: StarSystem) {
      if (
        !['A', 'B', 'C', 'D', 'E', 'X', '?'].includes(system.starport) ||
        (system.gasGiant !== null && typeof system.gasGiant !== 'boolean') ||
        (system.openWater !== undefined &&
          typeof system.openWater !== 'boolean') ||
        (system.unrefinedFuelAvailable !== undefined &&
          (typeof system.unrefinedFuelAvailable !== 'boolean' ||
            !'AB'.includes(system.starport)))
      )
        throw new Error('Invalid fuel facilities');
    },
  });
}

/** CT81 Book 2 pp. 4, 6, 15; Book 3 pp. 5, 7, 16. */
export function wildernessAvailability(
  system: StarSystem,
  ship: ShipSpecifications,
) {
  const access = !ship.streamlined
    ? 'Vessel is not streamlined'
    : !ship.hasFuelScoops
      ? 'Vessel lacks fuel scoops'
      : null;
  return {
    gasGiant:
      access ??
      (system.gasGiant === null
        ? 'Gas giant presence unknown'
        : system.gasGiant
          ? 'Available'
          : 'No gas giant'),
    surfaceWater:
      access ??
      (system.openWater === true
        ? 'Available'
        : system.openWater === false
          ? 'No accessible open water'
          : system.facts?.hydrographics === 0
            ? 'No surface water indicated'
            : 'Accessible open water unknown; referee confirmation required'),
  };
}

export const classicTraveller1981 = createClassicTraveller1981Rules(
  SHIP,
  INITIAL_STATE,
);
// Default-vessel conveniences for the existing presentation layer.
export const { jumpFuelTons, fuelSources } = classicTraveller1981;

export {
  assessVesselDesign,
  createHullRowResolver,
  exampleDriveCatalog,
} from './vesselDesign';
export type {
  Computer,
  DesignAssessment,
  DriveCatalog,
  DriveKind,
  DriveLetter,
  DriveLookup,
  VesselDesign,
} from './vesselDesign';

/** Book 3 pp. 7, 10, 16. UWP describes the main world only. */
export function describeWorldFacts(facts: WorldFacts) {
  const surface =
    facts.hydrographics === null
      ? 'Unknown'
      : facts.hydrographics === 0
        ? 'No surface coverage'
        : facts.atmosphere === 0 || facts.atmosphere === 1
          ? 'Ice caps'
          : facts.atmosphere === null
            ? 'Surface state unknown'
            : 'Surface liquid; composition and open water unknown';
  return {
    size:
      facts.size === null
        ? 'Unknown'
        : facts.size === 0
          ? 'Belt'
          : `${facts.size * 1600} km diameter`,
    hydrographics:
      facts.hydrographics === null
        ? 'Unknown'
        : `${facts.hydrographics * 10}% — ${surface}`,
  };
}

/** Book 3 p. 10. */
export function portFacilities(port: Starport | '?'): string {
  switch (port) {
    case 'A':
    case 'B':
      return 'Refined fuel and annual overhaul';
    case 'C':
      return 'Unrefined fuel and repairs';
    case 'D':
      return 'Unrefined fuel; no repairs';
    case 'E':
      return 'No facilities or fuel';
    case 'X':
      return 'No starport';
    case '?':
      return 'Unknown';
  }
}

/** Apply a referee's missing fuel observations, recording their provenance. */
export function withFuelOverrides(
  system: StarSystem,
  overrides: { starport?: Starport; gasGiants?: number },
): StarSystem {
  if (
    overrides.starport !== undefined &&
    (system.starport !== '?' ||
      !['A', 'B', 'C', 'D', 'E', 'X'].includes(overrides.starport))
  )
    throw new Error('Invalid or already known starport');
  if (
    overrides.gasGiants !== undefined &&
    (system.gasGiant !== null ||
      !Number.isInteger(overrides.gasGiants) ||
      overrides.gasGiants < 0 ||
      overrides.gasGiants > 33)
  )
    throw new Error('Invalid or already known gas giant count');
  if (!system.facts) throw new Error('World observations required');
  const facts = withRefereeOverrides(system.facts, {
    ...(overrides.gasGiants === undefined
      ? {}
      : { gasGiants: overrides.gasGiants }),
  });
  return {
    ...system,
    starport: overrides.starport ?? system.starport,
    gasGiant:
      overrides.gasGiants === undefined
        ? system.gasGiant
        : overrides.gasGiants > 0,
    facts: {
      ...facts,
      refereeOverrides: [
        ...(facts.refereeOverrides ?? []),
        ...(overrides.starport === undefined ? [] : ['starport']),
      ],
    },
  };
}
