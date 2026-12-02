import { useRef, useState } from 'react';
import type { AtlasView, Claim, KnowledgeId } from '../../engine/atlas';
import { AtlasNavigator } from '../AtlasNavigator';
import { JumpwakeLogo } from '../JumpwakeLogo';
import type { AtlasNavigation } from '../AtlasScene';
import { layoutAtlas } from '../AtlasScene/layout';
import styles from './AtlasShell.module.css';

type Subject = AtlasView['subjects'][number];

function label(subject: Subject): string {
  const names = subject.claims.filter((claim) => claim.field === 'name');
  return names.length
    ? names.map((claim) => String(claim.value)).join(' / ')
    : 'Unknown subject';
}

function value(claim: Claim): string {
  return Array.isArray(claim.value)
    ? claim.value.join(', ')
    : String(claim.value);
}

export function AtlasShell({
  view,
  initialLocation,
}: {
  view: AtlasView;
  initialLocation: KnowledgeId;
}) {
  const [selected, setSelected] = useState<KnowledgeId | null>(initialLocation);
  const [query, setQuery] = useState('');
  const [failed, setFailed] = useState(false);
  const navigation = useRef<AtlasNavigation | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const placed = new Set(layoutAtlas(view).bodies.map((body) => body.id));
  const current = view.subjects.find((subject) => subject.id === selected);
  const location = view.subjects.find(
    (subject) => subject.id === initialLocation,
  );
  const search = query.trim().toLocaleLowerCase();
  const filtered = view.subjects.filter(
    (subject) =>
      !search ||
      label(subject).toLocaleLowerCase().includes(search) ||
      subject.claims.some(
        (claim) =>
          claim.field === 'kind' &&
          String(claim.value).toLocaleLowerCase().includes(search),
      ),
  );
  const evidence = (ids: readonly string[]) =>
    ids.length
      ? ids
          .map((id) => {
            const observation = view.observations.find(
              (item) => item.id === id,
            );
            const source = view.sources.find(
              (item) => item.id === observation?.source,
            );
            return observation
              ? `${observation.description}${source ? ` — ${source.description}` : ''}`
              : 'Unknown evidence';
          })
          .join('; ')
      : 'No evidence recorded';
  const select = (id: KnowledgeId) => {
    setSelected(id);
    heading.current?.focus();
  };
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <JumpwakeLogo decorative className={styles.logo} />
        <h1>JUMPWAKE</h1>
        <p className={styles.subtitle}>NAVIGATION SERVICE</p>
      </header>
      <nav className={styles.legacy}>
        <span>
          Atlas · Declared location:{' '}
          <strong>{location ? label(location) : 'Unknown'}</strong>
        </span>
        <a href="/planner">Open route planner</a>
        {' · '}
        <a href="/legal.html">Legal &amp; attribution</a>
      </nav>
      <main className={styles.layout}>
        <section className={styles.index} aria-labelledby="index-title">
          <h2 id="index-title">Known places</h2>
          <label htmlFor="atlas-search">Search the index</label>
          <input
            id="atlas-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <ul className={styles.list}>
            {filtered.map((subject) => (
              <li key={subject.id}>
                <button
                  type="button"
                  className={styles.subject}
                  aria-current={selected === subject.id ? 'true' : undefined}
                  onClick={() => select(subject.id)}
                >
                  {label(subject)}
                </button>
              </li>
            ))}
          </ul>
          {filtered.length === 0 && <p>No known places match.</p>}
        </section>
        <section className={styles.map} aria-labelledby="map-title">
          <div className={styles.mapHeader}>
            <div>
              <h2 id="map-title">Local space</h2>
              <p>Schematic positions based on known reports.</p>
            </div>
            <div className={styles.controls}>
              <button
                type="button"
                onClick={() => selected && navigation.current?.focus(selected)}
                disabled={failed || !selected || !placed.has(selected)}
              >
                Focus selection
              </button>
              <button
                type="button"
                onClick={() => navigation.current?.reset()}
                disabled={failed}
              >
                Reset camera
              </button>
            </div>
          </div>
          {failed ? (
            <div className={styles.fallback} role="status">
              <h3>Graphics unavailable</h3>
              <p>The index and inspector remain available.</p>
            </div>
          ) : (
            <AtlasNavigator
              view={view}
              onSelect={select}
              onFailure={() => setFailed(true)}
              onReady={(controller) => {
                navigation.current = controller;
              }}
            />
          )}
          <p className={styles.hint}>
            Drag to rotate · scroll to zoom · select a marker to inspect
          </p>
        </section>
        <section className={styles.inspector} aria-labelledby="inspector-title">
          <p className={styles.eyebrow}>Inspector</p>
          <h2 id="inspector-title" ref={heading} tabIndex={-1}>
            {current ? label(current) : 'Select a place'}
          </h2>
          {current && (
            <>
              {current.claims.length === 0 && <p>No details recorded.</p>}
              <dl className={styles.details}>
                {current.claims.map((claim) => (
                  <div key={claim.id}>
                    <dt>{claim.field}</dt>
                    <dd>
                      {value(claim)}{' '}
                      {claim.precision === 'approximate' && '(approximate)'}
                      <small>{evidence(claim.evidence)}</small>
                    </dd>
                  </div>
                ))}
              </dl>
              {!current.claims.some((claim) => claim.field === 'position') && (
                <p>Position unknown</p>
              )}
              <h3>Related places</h3>
              {view.relationships.filter(
                (relation) =>
                  relation.from === current.id || relation.to === current.id,
              ).length === 0 ? (
                <p>No relationships recorded.</p>
              ) : (
                <ul>
                  {view.relationships
                    .filter(
                      (relation) =>
                        relation.from === current.id ||
                        relation.to === current.id,
                    )
                    .map((relation, index) => {
                      const outgoing = relation.from === current.id;
                      const other = view.subjects.find(
                        (subject) =>
                          subject.id ===
                          (outgoing ? relation.to : relation.from),
                      );
                      return (
                        other && (
                          <li
                            key={`${relation.from}-${relation.to}-${relation.kind}-${index}`}
                          >
                            {outgoing ? relation.kind : `${relation.kind} ←`}{' '}
                            <button
                              type="button"
                              onClick={() => select(other.id)}
                            >
                              {label(other)}
                            </button>
                            <small className={styles.evidence}>
                              {evidence(relation.evidence)}
                            </small>
                          </li>
                        )
                      );
                    })}
                </ul>
              )}
            </>
          )}
        </section>
      </main>
    </div>
  );
}
