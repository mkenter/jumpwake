/** CT81 Book 2 pp. 4, 10–11 and Book 3 p. 10. Values are seconds. */
export const NOMINAL_JUMP_SECONDS = 7 * 24 * 3600;
export const PUBLISHED_SIZE_8_TRANSIT_SECONDS = 5 * 3600;

export function maneuverSeconds(distanceKm: number, rating: number): number {
  if (
    !Number.isFinite(distanceKm) ||
    distanceKm < 0 ||
    !Number.isFinite(rating) ||
    rating <= 0
  )
    throw new RangeError(
      'Distance must be nonnegative and maneuver rating positive.',
    );
  return 2 * Math.sqrt((distanceKm * 1000) / (rating * 10));
}

export interface VisitTimeInput {
  /** Explicit rest-to-rest distances, not inferred from world size. */
  arrivalDistanceKm?: number;
  departureDistanceKm?: number;
  worldDiameterKm?: number;
  /** Distance from the world centre at departure; independent of transit distance. */
  departureRadiusKm?: number;
  portHours?: number;
  refuelHours?: number;
}
export interface TimeInput {
  maneuverRating?: number;
  visits: readonly VisitTimeInput[];
  /** Undefined means nominal; nonnegative actual hours are referee supplied. */
  actualJumpHours: readonly (number | undefined)[];
}
export function calculateVoyageTime(input: TimeInput) {
  if (input.visits.length !== input.actualJumpHours.length + 1)
    throw new RangeError('A voyage needs one more visit than jumps.');
  const valid = (n: number | undefined) =>
    n === undefined || (Number.isFinite(n) && n >= 0);
  if (
    !valid(input.maneuverRating) ||
    input.maneuverRating === 0 ||
    input.actualJumpHours.some((n) => !valid(n)) ||
    input.visits.some((v) => Object.values(v).some((n) => !valid(n)))
  )
    throw new RangeError(
      'Time inputs must be finite and nonnegative; maneuver rating must be positive.',
    );
  let knownSeconds = 0;
  let unknownSegments = 0;
  const jumps = input.actualJumpHours.map((hours) => ({
    seconds: hours === undefined ? NOMINAL_JUMP_SECONDS : hours * 3600,
    kind: hours === undefined ? ('nominal' as const) : ('actual' as const),
  }));
  const visits = input.visits.map((v, index) => {
    if (index > 0) knownSeconds += jumps[index - 1]!.seconds;
    const transit = (distance: number | undefined, needed: boolean) => {
      if (!needed) return 0;
      if (distance === undefined || input.maneuverRating === undefined) {
        unknownSegments++;
        return undefined;
      }
      const seconds = maneuverSeconds(distance, input.maneuverRating);
      knownSeconds += seconds;
      return seconds;
    };
    const arrivalSeconds = transit(v.arrivalDistanceKm, index > 0);
    const arrival = { knownSeconds, unknownSegments };
    for (const hours of [v.portHours, v.refuelHours]) {
      if (hours === undefined) unknownSegments++;
      else knownSeconds += hours * 3600;
    }
    const departureSeconds = transit(
      v.departureDistanceKm,
      index < input.visits.length - 1,
    );
    const departure = { knownSeconds, unknownSegments };
    const recommendedRadiusKm =
      v.worldDiameterKm === undefined ? undefined : v.worldDiameterKm * 100;
    const departureSafety =
      recommendedRadiusKm === undefined || v.departureRadiusKm === undefined
        ? 'unknown'
        : v.departureRadiusKm >= recommendedRadiusKm
          ? 'at-or-beyond'
          : 'inside';
    return {
      arrivalSeconds,
      departureSeconds,
      arrival,
      departure,
      recommendedRadiusKm,
      departureSafety,
    } as const;
  });
  return { visits, jumps, knownSeconds, unknownSegments };
}
