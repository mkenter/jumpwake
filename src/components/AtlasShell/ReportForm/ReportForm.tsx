import { useState, type FormEvent } from 'react';
import type { AtlasView, KnowledgeId, Source } from '../../../engine/atlas';
import type { ReportInput } from '../../../engine/reports';
import {
  PROFILE_FIELDS,
  isProfileField,
  validateProfileValue,
} from '../../../engine/worldProfile';
import styles from './ReportForm.module.css';
import { subjectLabel } from '../subjectLabel';

type Assertion = 'none' | 'property' | 'profile' | 'position' | 'relationship';
type Link = 'none' | 'reference' | 'correction' | 'corroboration' | 'identity';

export function ReportForm({
  view,
  recordableClaims,
  recordableRelationships,
  onRecord,
  disabled = false,
}: {
  view: AtlasView;
  recordableClaims: readonly string[];
  recordableRelationships: readonly string[];
  onRecord: (report: ReportInput) => void | Promise<void>;
  disabled?: boolean;
}) {
  const nameOf = (item: AtlasView['subjects'][number]) =>
    subjectLabel(item, view.subjects);
  const [subject, setSubject] = useState<string>('');
  const [source, setSource] = useState('');
  const [assertion, setAssertion] = useState<Assertion>('none');
  const [link, setLink] = useState<Link>('none');
  const [field, setField] = useState('');
  const [valueType, setValueType] = useState('text');
  const [relationKind, setRelationKind] = useState('');
  const [precision, setPrecision] = useState('exact');
  const [targetType, setTargetType] = useState<'claim' | 'relationship'>(
    'claim',
  );
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const evidenceLabel = (ids: readonly string[]) =>
    ids
      .map((id) => {
        const observation = view.observations.find((item) => item.id === id);
        const source = view.sources.find(
          (item) => item.id === observation?.source,
        );
        return observation
          ? `${source?.description ?? 'Unknown source'}: ${observation.description}`
          : 'Unknown evidence';
      })
      .join('; ') || 'No evidence';
  const subjectClaims =
    view.subjects
      .find((item) => item.id === subject)
      ?.claims.filter((claim) => recordableClaims.includes(claim.id)) ?? [];
  const subjectRelations = view.relationships.filter(
    (item) =>
      item.id &&
      recordableRelationships.includes(item.id) &&
      (item.from === subject || item.to === subject),
  );
  const matchingClaims = subjectClaims.filter(
    (claim) =>
      link === 'reference' ||
      claim.field === (assertion === 'position' ? 'position' : field.trim()),
  );
  const matchingRelations = subjectRelations.filter(
    (item) =>
      link === 'reference' ||
      (item.from === subject && item.kind === relationKind.trim()),
  );
  const effectiveTargetType =
    link === 'reference'
      ? targetType
      : assertion === 'relationship'
        ? 'relationship'
        : 'claim';

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (key: string) => String(data.get(key) ?? '').trim();
    try {
      // Allocate from player-visible identifiers, including identifiers allocated in this report.
      const used = new Set([
        ...view.subjects.map((item) => item.id as string),
        ...view.subjects.flatMap((item) =>
          item.claims.map((claim) => claim.id),
        ),
        ...view.sources.map((item) => item.id),
        ...view.observations.map((item) => item.id),
        ...view.relationships.flatMap((item) => (item.id ? [item.id] : [])),
        ...view.evidenceLinks.map((item) => item.id),
      ]);
      const id = (prefix: string) => {
        let result: string;
        do {
          const bytes = crypto.getRandomValues(new Uint8Array(16));
          result = `${prefix}-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
        } while (used.has(result));
        used.add(result);
        return result;
      };
      const description = String(data.get('report') ?? '');
      if (!description.trim()) throw new Error('Enter the original report.');
      if (subject === '' && !text('name'))
        throw new Error('Enter a name for the new subject.');
      if (source === '' && !text('sourceDescription'))
        throw new Error('Enter a source description.');
      const subjectId = (
        subject === '' ? id('subject') : subject
      ) as KnowledgeId;
      const report: ReportInput = {
        subject: subject === '' ? { new: subjectId } : { existing: subjectId },
        source:
          source === ''
            ? {
                new: {
                  id: id('source'),
                  description: text('sourceDescription'),
                  kind: text('sourceKind') as NonNullable<Source['kind']>,
                },
              }
            : { existing: source },
        observation: {
          id: id('observation'),
          description,
          ...(text('date') ? { date: text('date') } : {}),
        },
      };
      const claims: NonNullable<ReportInput['claims']>[number][] = [];
      if (subject === '')
        claims.push({
          id: id('claim'),
          field: 'name',
          value: text('name'),
        });
      let assertionId = '';
      if (assertion === 'property' || assertion === 'profile') {
        if (field.trim() && valueType === 'boolean' && !text('value'))
          throw new Error('Choose yes or no.');
        if (!field.trim() || !text('value'))
          throw new Error('Enter a property and value.');
        if (field.trim().toLowerCase() === 'position')
          throw new Error('Use the position option for coordinates.');
        const rawValue = text('value');
        if (['name', 'kind'].includes(field.trim()) && valueType !== 'text')
          throw new Error('Name and kind properties require text values.');
        if (valueType === 'number' && !Number.isFinite(Number(rawValue)))
          throw new Error('Enter a finite number.');
        const propertyValue =
          valueType === 'number'
            ? Number(rawValue)
            : valueType === 'boolean'
              ? rawValue === 'true'
              : rawValue;
        if (isProfileField(field.trim()))
          validateProfileValue(
            field.trim() as import('../../../engine/worldProfile').ProfileField,
            propertyValue,
          );
        assertionId = id('claim');
        claims.push({
          id: assertionId,
          field: field.trim(),
          value: propertyValue,
          precision: precision === 'approximate' ? 'approximate' : 'exact',
        });
      } else if (assertion === 'position') {
        assertionId = id('claim');
        const coordinates = ['x', 'y', 'z'].map((key) => text(key));
        if (
          precision !== 'unknown' &&
          coordinates.some(
            (coordinate) => !coordinate || !Number.isFinite(Number(coordinate)),
          )
        )
          throw new Error('Enter three finite coordinates.');
        claims.push({
          id: assertionId,
          field: 'position',
          value:
            precision === 'unknown'
              ? null
              : (coordinates.map(Number) as [number, number, number]),
          precision: precision as 'exact' | 'approximate' | 'unknown',
        });
      } else if (assertion === 'relationship') {
        if (!relationKind.trim() || !text('relatedSubject'))
          throw new Error('Choose a related subject and enter a relationship.');
        assertionId = id('relationship');
        report.relationships = [
          {
            id: assertionId,
            kind: relationKind.trim(),
            to: text('relatedSubject') as KnowledgeId,
          },
        ];
      }
      report.claims = claims;
      if (link !== 'none') {
        const target = text('linkTarget');
        if (!target) throw new Error('Choose an existing record to link.');
        if (link === 'identity')
          report.links = [
            { id: id('link'), kind: 'identity', to: target as KnowledgeId },
          ];
        else if (link === 'reference')
          report.links = [
            {
              id: id('link'),
              kind: 'reference',
              targetType: effectiveTargetType,
              to: target,
            },
          ];
        else {
          if (!assertionId)
            throw new Error('Add an assertion to correct or corroborate.');
          report.links = [
            {
              id: id('link'),
              kind: link,
              targetType: effectiveTargetType,
              from: assertionId,
              to: target,
            },
          ];
        }
      }
      const success = () => {
        form.reset();
        setSubject('');
        setSource('');
        setAssertion('none');
        setLink('none');
        setField('');
        setValueType('text');
        setRelationKind('');
        setPrecision('exact');
        setTargetType('claim');
        setError('');
        setSaved(true);
      };
      const failure = (cause: unknown) => {
        setSaved(false);
        setError(
          cause instanceof Error
            ? cause.message
            : 'Could not record this report.',
        );
      };
      const pending = onRecord(report);
      if (pending) void pending.then(success, failure);
      else success();
    } catch (cause) {
      setSaved(false);
      setError(
        cause instanceof Error
          ? cause.message
          : 'Could not record this report.',
      );
    }
  }
  return (
    <details className={styles.report}>
      <summary>Record a report</summary>
      <form onSubmit={submit} noValidate>
        <fieldset disabled={disabled}>
          <label>
            Subject
            <select
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                setLink('none');
              }}
            >
              <option value="">New subject</option>
              {view.subjects.map((item) => (
                <option key={item.id} value={item.id}>
                  {nameOf(item)}
                </option>
              ))}
            </select>
          </label>
          {subject === '' && (
            <label>
              New subject name
              <input name="name" />
            </label>
          )}
          <label>
            Source
            <select value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="">New source</option>
              {view.sources.map((item, index) => (
                <option key={item.id} value={item.id}>
                  {item.description} ({item.kind ?? 'type unspecified'}, source{' '}
                  {index + 1})
                </option>
              ))}
            </select>
          </label>
          {source === '' && (
            <>
              <label>
                Source description
                <input name="sourceDescription" />
              </label>
              <label>
                Source type
                <select name="sourceKind" defaultValue="secondhand">
                  <option value="firsthand">Firsthand</option>
                  <option value="survey">Survey</option>
                  <option value="secondhand">Secondhand</option>
                </select>
              </label>
            </>
          )}
          <label>
            Original report
            <textarea name="report" rows={3} />
          </label>
          <label>
            Date (optional)
            <input name="date" />
          </label>
          <label>
            Structured assertion
            <select
              value={assertion}
              onChange={(e) => {
                setAssertion(e.target.value as Assertion);
                setLink('none');
                setPrecision('exact');
                setField('');
                setValueType('text');
              }}
            >
              <option value="none">None</option>
              <option value="property">Property</option>
              <option value="profile">World profile characteristic</option>
              <option value="position">Position</option>
              <option value="relationship">Relationship</option>
            </select>
          </label>
          {(assertion === 'property' || assertion === 'profile') && (
            <>
              {assertion === 'profile' ? (
                <label>
                  Characteristic
                  <select
                    value={field}
                    onChange={(e) => {
                      const next = e.target.value;
                      setField(next);
                      setValueType(
                        next === 'gasGiant'
                          ? 'boolean'
                          : next === 'starport'
                            ? 'text'
                            : 'number',
                      );
                    }}
                  >
                    <option value="">Choose a characteristic</option>
                    {PROFILE_FIELDS.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label>
                  Property
                  <input
                    value={field}
                    onChange={(e) => setField(e.target.value)}
                  />
                </label>
              )}
              {assertion === 'property' && (
                <label>
                  Value type
                  <select
                    value={valueType}
                    onChange={(e) => setValueType(e.target.value)}
                  >
                    <option value="text">Text</option>
                    <option value="number">Number</option>
                    <option value="boolean">Yes or no</option>
                  </select>
                </label>
              )}
              <label>
                Value
                {valueType === 'boolean' ? (
                  <select name="value" defaultValue="">
                    <option value="">Choose yes or no</option>
                    <option value="true">Yes</option>
                    <option value="false">No</option>
                  </select>
                ) : (
                  <input
                    name="value"
                    type={valueType === 'number' ? 'number' : 'text'}
                    step={valueType === 'number' ? 'any' : undefined}
                  />
                )}
              </label>
            </>
          )}
          {(assertion === 'property' ||
            assertion === 'profile' ||
            assertion === 'position') && (
            <label>
              Precision
              <select
                value={precision}
                onChange={(e) => setPrecision(e.target.value)}
              >
                <option value="exact">Exact</option>
                <option value="approximate">Approximate</option>
                {assertion === 'position' && (
                  <option value="unknown">Unknown</option>
                )}
              </select>
            </label>
          )}
          {assertion === 'position' && precision !== 'unknown' && (
            <div className={styles.coordinates}>
              {['x', 'y', 'z'].map((axis) => (
                <label key={axis}>
                  {axis.toUpperCase()}
                  <input name={axis} type="number" step="any" />
                </label>
              ))}
            </div>
          )}
          {assertion === 'relationship' && (
            <>
              <label>
                Relationship
                <input
                  value={relationKind}
                  onChange={(e) => setRelationKind(e.target.value)}
                />
              </label>
              <label>
                Related subject
                <select name="relatedSubject" defaultValue="">
                  <option value="">Choose a subject</option>
                  {view.subjects.map((item) => (
                    <option key={item.id} value={item.id}>
                      {nameOf(item)}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <label>
            Evidence link
            <select
              value={link}
              onChange={(e) => setLink(e.target.value as Link)}
            >
              <option value="none">None</option>
              <option value="reference" disabled={subject === ''}>
                Reference an earlier assertion
              </option>
              <option
                value="correction"
                disabled={subject === '' || assertion === 'none'}
              >
                Correct an earlier assertion
              </option>
              <option
                value="corroboration"
                disabled={subject === '' || assertion === 'none'}
              >
                Corroborate an earlier assertion
              </option>
              <option value="identity">
                Possible identity with a known subject
              </option>
            </select>
          </label>
          {link === 'reference' && (
            <label>
              Record type
              <select
                value={targetType}
                onChange={(e) =>
                  setTargetType(e.target.value as 'claim' | 'relationship')
                }
              >
                <option value="claim">Claim</option>
                <option value="relationship">Relationship</option>
              </select>
            </label>
          )}
          {link !== 'none' && (
            <label>
              Link to
              <select
                name="linkTarget"
                key={`${link}-${effectiveTargetType}-${subject}-${field}-${relationKind}`}
                defaultValue=""
              >
                <option value="">Choose a record</option>
                {link === 'identity'
                  ? view.subjects
                      .filter((item) => item.id !== subject)
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {nameOf(item)}
                        </option>
                      ))
                  : effectiveTargetType === 'claim'
                    ? matchingClaims.map((claim, index) => (
                        <option key={claim.id} value={claim.id}>
                          {claim.field}:{' '}
                          {Array.isArray(claim.value)
                            ? claim.value.join(', ')
                            : String(claim.value)}{' '}
                          — {evidenceLabel(claim.evidence)} (record {index + 1})
                        </option>
                      ))
                    : matchingRelations.map((item, index) => (
                        <option key={item.id} value={item.id}>
                          {item.kind}:{' '}
                          {nameOf(
                            view.subjects.find((s) => s.id === item.from)!,
                          )}{' '}
                          →{' '}
                          {nameOf(view.subjects.find((s) => s.id === item.to)!)}{' '}
                          — {evidenceLabel(item.evidence)} (record {index + 1})
                        </option>
                      ))}
              </select>
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          {saved && <p role="status">Report recorded.</p>}
          <button type="submit">Record report</button>
        </fieldset>
      </form>
    </details>
  );
}
