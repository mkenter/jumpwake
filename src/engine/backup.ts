import { validateSnapshot, type AtlasSnapshot } from './snapshot';

/** Limit both exported and imported files so every offered backup can be restored. */
export const MAX_BACKUP_BYTES = 10 * 1024 * 1024;

export function serializeBackup(snapshot: AtlasSnapshot): string {
  validateSnapshot(snapshot);
  const contents = JSON.stringify(snapshot);
  if (new TextEncoder().encode(contents).byteLength > MAX_BACKUP_BYTES)
    throw new Error('The atlas is too large to export as a backup.');
  return contents;
}

export function parseBackup(contents: string): AtlasSnapshot {
  if (new TextEncoder().encode(contents).byteLength > MAX_BACKUP_BYTES)
    throw new Error('Backup exceeds the size limit.');
  const value: unknown = JSON.parse(contents);
  validateSnapshot(value);
  return value;
}
