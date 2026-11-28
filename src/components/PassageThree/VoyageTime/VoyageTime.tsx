import { useState } from 'react';
import {
  calculateVoyageTime,
  type VisitTimeInput,
} from '../../../rules/classicTraveller1981/travelTime';
import type { VoyageVisit } from '../presentation';
import styles from './VoyageTime.module.css';

type Fields =
  | 'arrivalDistanceKm'
  | 'departureDistanceKm'
  | 'worldDiameterKm'
  | 'departureRadiusKm'
  | 'portHours'
  | 'refuelHours';
const fields: { key: Fields; label: string }[] = [
  { key: 'arrivalDistanceKm', label: 'Arrival transit distance (km)' },
  { key: 'departureDistanceKm', label: 'Departure transit distance (km)' },
  { key: 'worldDiameterKm', label: 'World diameter (km)' },
  {
    key: 'departureRadiusKm',
    label: 'Jump departure distance from world centre (km)',
  },
  { key: 'portHours', label: 'Port and business time (hours)' },
  { key: 'refuelHours', label: 'Refueling time (hours)' },
];
const hours = (seconds: number) => `${(seconds / 3600).toFixed(2)} h`;

export function VoyageTime({
  visits,
  worldName,
}: {
  visits: VoyageVisit[];
  worldName: (id: string) => string;
}) {
  const [rating, setRating] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const value = (key: string) => values[key] ?? '';
  const set = (key: string, text: string) =>
    setValues((old) => ({ ...old, [key]: text }));
  const parse = (text: string) => (text === '' ? undefined : Number(text));
  const inputVisits: VisitTimeInput[] = visits.map((_, index) =>
    Object.fromEntries(
      fields.map(({ key }) => [key, parse(value(`${index}-${key}`))]),
    ),
  );
  const actualJumpHours = visits
    .slice(1)
    .map((_, index) => parse(value(`jump-${index}`)));
  const invalid =
    [
      parse(rating),
      ...actualJumpHours,
      ...inputVisits.flatMap((v) => Object.values(v)),
    ].some((n) => n !== undefined && (!Number.isFinite(n) || n < 0)) ||
    parse(rating) === 0;
  const result = invalid
    ? null
    : calculateVoyageTime({
        ...(parse(rating) === undefined
          ? {}
          : { maneuverRating: parse(rating)! }),
        visits: inputVisits,
        actualJumpHours,
      });
  return (
    <details>
      <summary>Voyage time estimates</summary>
      <p>
        Nominal jumps are seven days; enter referee actual durations when known.
        Transit uses rest-to-rest acceleration at 1G = 10 m/s². Distances and
        service times are referee inputs; blank means unknown. The known total
        is a lower bound on the estimate, not a prediction of actual arrival.
      </p>
      <p>
        The commercial week in system includes transit, business and fuel; do
        not add a full commercial week to its individual parts. Typical-week
        wilderness refueling is a referee policy; expedited duration is
        unspecified. Enter the non-overlapping time for each visit.
      </p>
      <label>
        Maneuver acceleration (G){' '}
        <input
          type="number"
          min="0.01"
          step="any"
          value={rating}
          onChange={(e) => setRating(e.target.value)}
        />
      </label>
      {visits.map((visit, i) => (
        <fieldset key={i}>
          <legend>
            Visit {i + 1}: {worldName(visit.world)}
          </legend>
          {fields
            .filter(
              ({ key }) =>
                !(i === 0 && key === 'arrivalDistanceKm') &&
                !(
                  i === visits.length - 1 &&
                  (key === 'departureDistanceKm' || key === 'departureRadiusKm')
                ),
            )
            .map(({ key, label }) => (
              <label key={key} className={styles.field}>
                {label}{' '}
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={value(`${i}-${key}`)}
                  onChange={(e) => set(`${i}-${key}`, e.target.value)}
                />
              </label>
            ))}
          {visit.transactions.some((event) => event.timing) && (
            <p>
              Refueling policy:{' '}
              {visit.transactions
                .filter((event) => event.timing)
                .map((event) =>
                  event.timing === 'typical-week'
                    ? 'typical week'
                    : 'expedited',
                )
                .join(', ')}
              . Enter the applicable duration above.
            </p>
          )}
          {result && (
            <p>
              Arrival event: {hours(result.visits[i]!.arrival.knownSeconds)}{' '}
              elapsed ({result.visits[i]!.arrival.unknownSegments} unknown
              segments) · Departure event:{' '}
              {hours(result.visits[i]!.departure.knownSeconds)} elapsed (
              {result.visits[i]!.departure.unknownSegments} unknown segments) ·
              Arrival transit:{' '}
              {i === 0
                ? 'not applicable'
                : result.visits[i]!.arrivalSeconds === undefined
                  ? 'unknown'
                  : hours(result.visits[i]!.arrivalSeconds!)}{' '}
              · Departure transit:{' '}
              {i === visits.length - 1
                ? 'not applicable'
                : result.visits[i]!.departureSeconds === undefined
                  ? 'unknown'
                  : hours(result.visits[i]!.departureSeconds!)}
              {i < visits.length - 1 && (
                <>
                  {' '}
                  · Recommended jump distance from world centre:{' '}
                  {result.visits[i]!.recommendedRadiusKm === undefined
                    ? 'unknown'
                    : `${result.visits[i]!.recommendedRadiusKm} km`}{' '}
                  · Departure:{' '}
                  {result.visits[i]!.departureSafety === 'inside'
                    ? 'inside recommended limit (referee risk)'
                    : result.visits[i]!.departureSafety === 'at-or-beyond'
                      ? 'at or beyond world limit; other bodies not assessed'
                      : 'safety unknown'}
                </>
              )}
            </p>
          )}
          {i < visits.length - 1 && (
            <>
              <label>
                Actual jump {i + 1} duration (hours; blank for nominal){' '}
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={value(`jump-${i}`)}
                  onChange={(e) => set(`jump-${i}`, e.target.value)}
                />
              </label>
              {result && (
                <p>
                  Jump {i + 1}: {hours(result.jumps[i]!.seconds)} (
                  {result.jumps[i]!.kind})
                </p>
              )}
            </>
          )}
        </fieldset>
      ))}
      {invalid ? (
        <p role="alert">
          Enter nonnegative finite values and a positive maneuver acceleration.
        </p>
      ) : (
        result && (
          <p>
            Known total: {hours(result.knownSeconds)} · {result.unknownSegments}{' '}
            unknown segments.{' '}
            {result.unknownSegments
              ? 'Complete unknown segments to estimate arrival.'
              : 'All entered segments included.'}
          </p>
        )
      )}
      <p>
        CT81 Book 2 pp. 4, 10–11; Book 3 p. 10. The published approximately
        five-hour size-8 example is a separate nominal estimate; the
        100-diameter rest-to-rest calculation at 1G is about 6.29 hours.
      </p>
    </details>
  );
}
