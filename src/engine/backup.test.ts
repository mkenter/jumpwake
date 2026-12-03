import { describe, expect, it } from 'vitest';
import { createGeneratedAtlas } from '../data/generatedAtlas';
import { declareLocationWithObservations } from './atlas';
import { MAX_BACKUP_BYTES, parseBackup, serializeBackup } from './backup';
import type { AtlasSnapshot } from './snapshot';

function snapshot(): AtlasSnapshot {
  const { system, knowledge, context } = createGeneratedAtlas('backup-test');
  return {
    schemaVersion: 1,
    revision: 7,
    system,
    context,
    state: declareLocationWithObservations(
      { knowledge, location: context.initialLocation, acquired: [] },
      { label: 'A distant place' },
      context.disclosures ?? [],
    ),
  };
}

describe('backup serialization', () => {
  it('round trips materialized facts, knowledge, disclosure context and location', () => {
    const original = snapshot();
    expect(parseBackup(serializeBackup(original))).toEqual(original);
  });

  it('rejects malformed, incompatible, invalid and oversized inputs', () => {
    const original = snapshot();
    for (const value of [
      '{',
      JSON.stringify({ ...original, schemaVersion: 999 }),
      JSON.stringify({
        ...original,
        state: { ...original.state, location: 'missing' },
      }),
      ' '.repeat(MAX_BACKUP_BYTES + 1),
    ])
      expect(() => parseBackup(value)).toThrow();
    expect(() => serializeBackup({ ...original, revision: 0 })).toThrow();
  });
});
