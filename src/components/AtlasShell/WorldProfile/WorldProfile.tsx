import clsx from 'clsx';
import type { AtlasView, Claim } from '../../../engine/atlas';
import {
  profileContext,
  profileSlots,
  type ProfileSlot,
} from '../../../engine/worldProfile';
import styles from './WorldProfile.module.css';

function readable(slot: ProfileSlot, value: Claim['value']): string {
  if (slot.field === 'gasGiant') return value ? 'Present' : 'Absent';
  if (slot.field === 'starport') {
    const descriptions: Record<string, string> = {
      A: 'excellent installation',
      B: 'good installation',
      C: 'routine installation',
      D: 'limited installation',
      E: 'frontier landing site',
      X: 'no starport',
    };
    return `Class ${String(value)} — ${descriptions[String(value)]}`;
  }
  const rating = value as number;
  const atmospheres = [
    'no atmosphere',
    'trace atmosphere',
    'very thin, tainted',
    'very thin',
    'thin, tainted',
    'thin',
    'standard',
    'standard, tainted',
    'dense',
    'dense, tainted',
    'exotic',
    'corrosive',
    'insidious',
    'dense atmosphere, breathable at high elevations',
    'ellipsoid-world atmosphere',
    'thin atmosphere, breathable at low elevations',
  ];
  const governments = [
    'no government structure',
    'corporate administration',
    'participatory democracy',
    'self-perpetuating oligarchy',
    'representative democracy',
    'feudal technocracy',
    'externally imposed government',
    'competing regional governments',
    'civil-service bureaucracy',
    'insulated bureaucracy',
    'charismatic leader',
    'non-charismatic leader',
    'charismatic oligarchy',
    'religious dictatorship',
    'religious autocracy',
    'totalitarian oligarchy',
  ];
  let meaning = '';
  if (slot.field === 'size')
    meaning =
      rating === 0
        ? 'small body or belt'
        : `approximately ${(rating * 1000).toLocaleString('en-US')} miles in diameter`;
  else if (slot.field === 'atmosphere')
    meaning = atmospheres[rating] ?? 'unclassified atmosphere';
  else if (slot.field === 'hydrographics')
    meaning = `approximately ${rating * 10}% surface coverage`;
  else if (slot.field === 'population')
    meaning =
      rating === 0
        ? 'no inhabitants'
        : `approximately ${(10 ** rating).toLocaleString('en-US')} inhabitants`;
  else if (slot.field === 'government')
    meaning = governments[rating] ?? 'government type unclassified';
  else if (slot.field === 'lawLevel')
    meaning =
      rating === 0
        ? 'no weapon prohibitions'
        : 'index of restrictions on weapons';
  else if (slot.field === 'techLevel')
    meaning = 'index of local technological capability';
  return `Rating ${rating} — ${meaning}`;
}

export function WorldProfile({
  claims,
  view,
}: {
  claims: readonly Claim[];
  view: AtlasView;
}) {
  const slots = profileSlots(claims, view);
  const provenance = (claim: Claim) =>
    claim.evidence
      .map((id) => {
        const observation = view.observations.find((item) => item.id === id);
        const source = view.sources.find(
          (item) => item.id === observation?.source,
        );
        return observation
          ? `${source?.description ?? 'Unknown source'}: ${observation.description}`
          : 'Unknown evidence';
      })
      .join('; ') || 'No evidence recorded';
  return (
    <>
      <section className={styles.profile} aria-label="World profile">
        <h3>World profile</h3>
        <div className={styles.code} aria-label="Compact world profile">
          {slots.slice(0, 8).map((slot, index) => (
            <span className={styles.codeCell} key={slot.field}>
              {index === 7 && <span aria-hidden="true">-</span>}
              <span
                role="img"
                className={clsx(styles.slot, styles[slot.status])}
                aria-label={`${slot.label}: ${slot.status}${slot.status === 'unknown' || slot.status === 'disputed' ? '' : `, ${readable(slot, slot.claims[0]!.value)}`}`}
              >
                {slot.symbol}
              </span>
            </span>
          ))}
        </div>
        <p className={styles.legend}>
          <span>● Established</span>
          <span>◇ Uncertain</span>
          <span>! Disputed</span>
          <span>? Unknown</span>
        </p>
        <p>
          Gas giant:{' '}
          {slots[8]!.status === 'unknown'
            ? 'Unknown'
            : slots[8]!.status === 'disputed'
              ? 'Disputed'
              : `${slots[8]!.symbol} (${slots[8]!.status})`}
        </p>
      </section>
      <p className={styles.description}>{profileContext(slots)}</p>
      <details className={styles.details}>
        <summary>World details</summary>
        <dl>
          {slots.map((slot) => (
            <div key={slot.field}>
              <dt>{slot.label}</dt>
              <dd>
                <strong>{slot.status}</strong>
                {slot.claims.length === 0 ? (
                  ' — unknown'
                ) : (
                  <ul>
                    {slot.claims.map((claim) => (
                      <li key={claim.id}>
                        {readable(slot, claim.value)}
                        {claim.precision === 'approximate'
                          ? ' (approximate)'
                          : ''}
                        <small>{provenance(claim)}</small>
                      </li>
                    ))}
                  </ul>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </>
  );
}
