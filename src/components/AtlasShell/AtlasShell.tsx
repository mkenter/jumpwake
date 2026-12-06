import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  applyLocalDisclosure,
  declareLocationWithObservations,
  eligibleLocalSources,
  projectAtlas,
  type AtlasView,
  type Claim,
  type DisclosureState,
  type Knowledge,
  type KnowledgeId,
  type LocalContext,
} from '../../engine/atlas';
import { applyReport, type ReportInput } from '../../engine/reports';
import { AtlasNavigator } from '../AtlasNavigator';
import { EvidenceDetails } from './EvidenceDetails';
import { ReportForm } from './ReportForm';
import { WorldProfile } from './WorldProfile';
import { isProfileField } from '../../engine/worldProfile';
import { JumpwakeLogo, jumpwakeTagline } from '../JumpwakeLogo';
import type { AtlasNavigation } from '../AtlasScene';
import { layoutAtlas } from '../AtlasScene/layout';
import styles from './AtlasShell.module.css';
import { subjectLabel } from './subjectLabel';

function value(claim: Claim): string {
  return claim.value === null
    ? 'Unknown'
    : Array.isArray(claim.value)
      ? claim.value.join(', ')
      : String(claim.value);
}

export function AtlasShell({
  knowledge: initialKnowledge,
  context,
  initialState,
  onCommit,
  locked = false,
  backup,
  notice,
  onDismissNotice,
}: {
  knowledge: Knowledge;
  context: LocalContext;
  initialState?: DisclosureState;
  onCommit?: (state: DisclosureState) => Promise<void>;
  locked?: boolean;
  backup?: ReactNode;
  notice?: string;
  onDismissNotice?: () => void;
}) {
  const [disclosureState, setDisclosureState] = useState(
    () =>
      initialState ??
      declareLocationWithObservations(
        {
          knowledge: initialKnowledge,
          location: context.initialLocation,
          acquired: [],
        },
        { subject: context.initialLocation },
        context.disclosures ?? [],
      ),
  );
  const { knowledge, location: declared } = disclosureState;
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const commit = (
    next: DisclosureState,
    after?: () => void,
  ): void | Promise<void> => {
    if (busy.current || locked)
      throw new Error('Wait for the atlas to be reloaded or saved.');
    const publish = () => {
      setDisclosureState(next);
      after?.();
    };
    if (!onCommit) {
      publish();
      return;
    }
    busy.current = true;
    setSaving(true);
    return onCommit(next)
      .then(publish)
      .finally(() => {
        busy.current = false;
        setSaving(false);
      });
  };
  const [selected, setSelected] = useState<KnowledgeId | null>(
    initialState?.location ?? context.initialLocation,
  );
  const [newLabel, setNewLabel] = useState('');
  const view = useMemo(
    () => projectAtlas(knowledge, context),
    [knowledge, context],
  );
  const [query, setQuery] = useState('');
  const [indexOpen, setIndexOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  useEffect(() => {
    const resolveOverlap = () => {
      if (window.innerWidth <= 700 && indexOpen) setInspectorOpen(false);
    };
    resolveOverlap();
    window.addEventListener('resize', resolveOverlap);
    return () => window.removeEventListener('resize', resolveOverlap);
  }, [indexOpen]);
  const indexButton = useRef<HTMLButtonElement>(null);
  const inspectorButton = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const focusInspector = useRef(false);
  useEffect(() => {
    if (indexOpen) searchInput.current?.focus();
  }, [indexOpen]);
  useEffect(() => {
    if (inspectorOpen && focusInspector.current) {
      focusInspector.current = false;
      heading.current?.focus();
    }
  }, [inspectorOpen, selected]);
  const [failed, setFailed] = useState(false);
  const navigation = useRef<AtlasNavigation | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const pendingLocation = useRef<KnowledgeId | null>(null);
  const placed = new Set(layoutAtlas(view).bodies.map((body) => body.id));
  const current = view.subjects.find((subject) => subject.id === selected);
  const currentKinds = new Set(
    current?.claims
      .filter((claim) => claim.field === 'kind')
      .map((claim) => claim.value),
  );
  const kindDescriptions: Record<string, string> = {
    star: 'The records identify this place as a star.',
    secondary: 'The records identify this place as a planet.',
    gasGiant: 'The records identify this place as a gas giant.',
    moon: 'The records identify this place as a satellite.',
  };
  const kindContext =
    currentKinds.size === 1
      ? kindDescriptions[String([...currentKinds][0])]
      : undefined;
  const location = view.subjects.find((subject) => subject.id === declared);
  const disclosures = context.disclosures ?? [];
  const localSources = eligibleLocalSources(disclosureState, disclosures)
    .map((offer) => {
      const disclosure = disclosures.find(
        (item) =>
          item.id === offer.id &&
          item.revision === offer.revision &&
          item.location === declared,
      );
      const source = view.sources.find(
        (item) => item.id === disclosure?.source,
      );
      return source ? { ...offer, source } : null;
    })
    .filter((offer) => offer !== null);
  const localObservations = view.observations.filter(
    (observation) => observation.subject === declared,
  );
  useEffect(() => {
    const id = pendingLocation.current;
    if (!id) return;
    pendingLocation.current = null;
    if (layoutAtlas(view).bodies.some((body) => body.id === id))
      navigation.current?.focus(id);
    else navigation.current?.reset();
    heading.current?.focus();
  }, [view, disclosureState]);
  const relatedGroups = new Map<
    string,
    { heading: string; subjects: AtlasView['subjects'][number][] }
  >();
  if (current) {
    for (const relation of view.relationships) {
      if (relation.from !== current.id && relation.to !== current.id) continue;
      const outgoing = relation.from === current.id;
      const other = view.subjects.find(
        (subject) => subject.id === (outgoing ? relation.to : relation.from),
      );
      if (!other) continue;
      const group =
        relation.kind === 'orbits'
          ? outgoing
            ? 'Orbits'
            : 'Orbiting bodies'
          : outgoing
            ? relation.kind
            : `${relation.kind} (incoming)`;
      const key = JSON.stringify([relation.kind, outgoing]);
      const entry = relatedGroups.get(key) ?? { heading: group, subjects: [] };
      if (!entry.subjects.some((item) => item.id === other.id))
        entry.subjects.push(other);
      relatedGroups.set(key, entry);
    }
  }
  const label = (subject: AtlasView['subjects'][number]) =>
    subjectLabel(subject, view.subjects);
  const knownStars = view.subjects.filter((subject) => {
    const kinds = new Set(
      subject.claims
        .filter((claim) => claim.field === 'kind')
        .map((claim) => claim.value),
    );
    return kinds.size === 1 && kinds.has('star');
  });
  const star = knownStars.length === 1 ? knownStars[0] : undefined;
  const knownOrbiters = star
    ? view.subjects.filter((subject) =>
        view.relationships.some(
          (relation) =>
            relation.kind === 'orbits' &&
            relation.from === subject.id &&
            relation.to === star.id,
        ),
      )
    : [];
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
    setIndexOpen(false);
    setInspectorOpen(true);
    focusInspector.current = !inspectorOpen;
    if (inspectorOpen) heading.current?.focus();
  };
  const returnToLocation = (id: KnowledgeId) => {
    setSelected(id);
    if (placed.has(id)) navigation.current?.focus(id);
    else navigation.current?.reset();
    setIndexOpen(false);
    setInspectorOpen(true);
    focusInspector.current = !inspectorOpen;
    if (inspectorOpen) heading.current?.focus();
  };
  const record = (report: ReportInput) => {
    const nextKnowledge = applyReport(disclosureState.knowledge, report);
    return commit({ ...disclosureState, knowledge: nextKnowledge }, () => {
      setSelected(
        'new' in report.subject ? report.subject.new : report.subject.existing,
      );
    });
  };
  const declare = (target: { subject: KnowledgeId } | { label: string }) => {
    const result = declareLocationWithObservations(
      disclosureState,
      target,
      context.disclosures ?? [],
    );
    const pending = commit(result, () => {
      pendingLocation.current = result.location;
      setSelected(result.location);
      setNewLabel('');
      setIndexOpen(false);
      setInspectorOpen(true);
    });
    void pending?.catch(() => {});
  };
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <JumpwakeLogo decorative className={styles.logo} />
          <div>
            <h1>JUMPWAKE</h1>
            <p className={styles.subtitle}>{jumpwakeTagline}</p>
          </div>
        </div>
        <span className={styles.location}>
          Declared location:{' '}
          <strong>{location ? label(location) : 'Unknown'}</strong>
        </span>
        <a href="/legal.html">Legal &amp; attribution</a>
      </header>
      <main className={styles.layout}>
        <section className={styles.map} aria-labelledby="map-title">
          <h2 id="map-title" className={styles.visuallyHidden}>
            Atlas
          </h2>
          {failed ? (
            <div className={styles.fallback} role="status">
              <h3>Graphics unavailable</h3>
              <p>The index and inspector remain available.</p>
            </div>
          ) : (
            <AtlasNavigator
              view={view}
              selected={selected}
              declared={declared}
              indexOpen={indexOpen}
              inspectorOpen={inspectorOpen}
              onSelect={select}
              onFailure={() => setFailed(true)}
              onReady={(controller) => {
                navigation.current = controller;
              }}
            />
          )}
        </section>
        {notice && (
          <div className={styles.notice}>
            <span role="status">{notice}</span>{' '}
            <button
              type="button"
              onClick={onDismissNotice}
              aria-label="Dismiss notification"
            >
              ×
            </button>
          </div>
        )}
        <div className={styles.toolbar} aria-label="Atlas tools">
          <button
            ref={indexButton}
            type="button"
            aria-expanded={indexOpen}
            aria-controls="atlas-index"
            aria-label="Known places & search"
            title="Known places & search"
            onClick={() => {
              if (indexOpen) {
                setIndexOpen(false);
              } else {
                setIndexOpen(true);
                if (window.innerWidth <= 700) setInspectorOpen(false);
              }
            }}
          >
            <span aria-hidden="true">⌕</span> <span>Places</span>
          </button>
          <button
            ref={inspectorButton}
            type="button"
            aria-expanded={inspectorOpen}
            aria-controls="atlas-inspector"
            aria-label="Inspect selection"
            title="Inspect selection"
            onClick={() => {
              if (!inspectorOpen && window.innerWidth <= 700)
                setIndexOpen(false);
              setInspectorOpen(!inspectorOpen);
              if (!inspectorOpen) {
                focusInspector.current = true;
              }
            }}
          >
            <span aria-hidden="true">⌖</span>
          </button>
          <button
            type="button"
            aria-label="Return to declared location"
            title="Return to declared location"
            onClick={() => returnToLocation(declared)}
          >
            <span aria-hidden="true">◇</span>
          </button>
          <details>
            <summary title="Chart controls" aria-label="Chart controls">
              <span aria-hidden="true">⚙</span>
            </summary>
            <div className={styles.controlMenu}>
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
                View wider atlas
              </button>
            </div>
          </details>
        </div>
        <p className={styles.mapNote}>
          Local context: {location ? label(location) : 'Unknown'}
          {!placed.has(declared) ? ' — position unknown' : ''}{' '}
          <span>
            · Drag to rotate · scroll to zoom · select a marker to inspect ·
            Orbit guides are schematic, not measured paths
          </span>
        </p>
        <section
          id="atlas-index"
          className={styles.index}
          aria-labelledby="index-title"
          hidden={!indexOpen}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation();
              setIndexOpen(false);
              indexButton.current?.focus();
            }
          }}
        >
          <div className={styles.panelHeading}>
            <h2 id="index-title">Known places</h2>
            <button
              type="button"
              onClick={() => {
                setIndexOpen(false);
                indexButton.current?.focus();
              }}
              aria-label="Close known places"
            >
              ×
            </button>
          </div>
          {star && (
            <p>
              Known system around {label(star)}.{' '}
              {knownOrbiters.length > 0
                ? `Recorded orbiting bodies: ${knownOrbiters.map(label).join(', ')}.`
                : 'No orbiting bodies recorded.'}
            </p>
          )}
          <label htmlFor="atlas-search">Search the index</label>
          <input
            ref={searchInput}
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
          <form
            className={styles.declaration}
            onSubmit={(event) => {
              event.preventDefault();
              if (newLabel.trim()) declare({ label: newLabel });
            }}
          >
            <label htmlFor="new-location">Declare an unlisted place</label>
            <input
              id="new-location"
              value={newLabel}
              onChange={(event) => setNewLabel(event.target.value)}
            />
            <button
              type="submit"
              disabled={!newLabel.trim() || saving || locked}
            >
              Declare new place
            </button>
          </form>
          <ReportForm
            view={view}
            recordableClaims={knowledge.claims.map((claim) => claim.id)}
            recordableRelationships={knowledge.relationships.flatMap((item) =>
              item.id ? [item.id] : [],
            )}
            onRecord={record}
            disabled={saving || locked}
          />
          <section aria-labelledby="local-information-title">
            <h3 id="local-information-title">Local information</h3>
            {localObservations.length ? (
              <ul>
                {localObservations.map((observation) => (
                  <li key={observation.id}>
                    {observation.presentation === 'mechanical-summary'
                      ? 'A world survey is available in Reports & sources.'
                      : observation.description}
                    <small className={styles.evidence}>
                      {
                        view.sources.find(
                          (source) => source.id === observation.source,
                        )?.description
                      }
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No local observations recorded.</p>
            )}
            {localSources.map(({ id, revision, source }) => {
              const acquired = disclosureState.acquired.some(
                (item) => item.id === id && item.revision === revision,
              );
              return (
                <button
                  key={`${id}-${revision}`}
                  type="button"
                  disabled={acquired || saving || locked}
                  onClick={() => {
                    const next = applyLocalDisclosure(
                      disclosureState,
                      disclosures,
                      { id, revision, location: declared },
                    );
                    void commit(next)?.catch(() => {});
                  }}
                >
                  {acquired ? 'Consulted' : 'Consult'} {source.description}
                </button>
              );
            })}
          </section>
          {backup && (
            <details className={styles.backup}>
              <summary>Atlas backup</summary>
              {backup}
            </details>
          )}
        </section>
        <section
          id="atlas-inspector"
          className={styles.inspector}
          aria-labelledby="inspector-title"
          hidden={!inspectorOpen}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation();
              setInspectorOpen(false);
              inspectorButton.current?.focus();
            }
          }}
        >
          <div className={styles.panelHeading}>
            <span className={styles.visuallyHidden}>Inspected target</span>
            <button
              type="button"
              onClick={() => {
                setInspectorOpen(false);
                inspectorButton.current?.focus();
              }}
              aria-label="Close inspector"
            >
              ×
            </button>
          </div>
          <h2 id="inspector-title" ref={heading} tabIndex={-1}>
            {current ? label(current) : 'Select a place'}
          </h2>
          {current && (
            <>
              {current.id === declared ? (
                <p className={styles.locationStatus}>◇ Current location</p>
              ) : (
                <button
                  type="button"
                  className={styles.declareButton}
                  onClick={() => declare({ subject: current.id })}
                  disabled={saving || locked}
                >
                  Set as declared location
                </button>
              )}
              {current.id === declared && !placed.has(current.id) && (
                <p>
                  Declared location has no known position to focus the camera
                  on.
                </p>
              )}
              {kindContext && <p>{kindContext}</p>}
              {(current.claims.some(
                (claim) => claim.field === 'kind' && claim.value === 'world',
              ) ||
                current.claims.some((claim) =>
                  isProfileField(claim.field),
                )) && (
                <WorldProfile
                  key={current.id}
                  claims={current.claims}
                  view={view}
                />
              )}
              {!current.claims.some((claim) => claim.field === 'position') && (
                <p>Position unknown</p>
              )}
              <details key={`reports-${current.id}`}>
                <summary>Reports &amp; sources</summary>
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
                <EvidenceDetails view={view} subject={current.id} />
              </details>
              {relatedGroups.size > 0 && (
                <div className={styles.related}>
                  {[...relatedGroups].map(([key, { heading, subjects }]) => (
                    <section key={key} aria-label={heading}>
                      <h3>{heading}</h3>
                      <ul>
                        {subjects.map((subject) => (
                          <li key={subject.id}>
                            <button
                              type="button"
                              onClick={() => select(subject.id)}
                            >
                              {label(subject)} <span aria-hidden="true">↗</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      </main>
    </div>
  );
}
