import { useCallback, useEffect, useRef, useState } from 'react';
import { createGeneratedAtlas } from '../../data/generatedAtlas';
import { serializeBackup } from '../../engine/backup';
import {
  declareLocationWithObservations,
  type DisclosureState,
} from '../../engine/atlas';
import {
  SNAPSHOT_SCHEMA_VERSION,
  type AtlasSnapshot,
} from '../../engine/snapshot';
import {
  IndexedDbAtlas,
  RevisionConflictError,
} from '../../storage/indexedDbAtlas';
import { AtlasShell } from '../AtlasShell';
import { BackupControls } from './BackupControls';

/** Owns the durable snapshot; the shell only publishes a command after save. */
export function AtlasApp() {
  const [snapshot, setSnapshot] = useState<AtlasSnapshot | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [conflict, setConflict] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [shellKey, setShellKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [backupPending, setBackupPending] = useState(false);
  const store = useRef<IndexedDbAtlas | null>(null);
  const current = useRef<AtlasSnapshot | null>(null);
  const busy = useRef(false);
  const pending = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let opened: IndexedDbAtlas | null = null;
    async function start() {
      try {
        opened = await IndexedDbAtlas.open();
        if (cancelled) {
          opened.close();
          return;
        }
        let loaded = await opened.load();
        if (!loaded) {
          const opening = createGeneratedAtlas(
            globalThis.crypto?.randomUUID?.() ??
              `${Date.now()}-${Math.random()}`,
          );
          const state = declareLocationWithObservations(
            {
              knowledge: opening.knowledge,
              location: opening.context.initialLocation,
              acquired: [],
            },
            { subject: opening.context.initialLocation },
            opening.context.disclosures ?? [],
          );
          const created: AtlasSnapshot = {
            schemaVersion: SNAPSHOT_SCHEMA_VERSION,
            revision: 1,
            system: opening.system,
            context: opening.context,
            state,
          };
          try {
            await opened.save(created, null);
            loaded = created;
          } catch (cause) {
            // Another tab may have created the atlas since our read.
            if (!(cause instanceof RevisionConflictError)) throw cause;
            loaded = await opened.load();
            if (!loaded) throw cause;
          }
        }
        if (cancelled) {
          opened.close();
          return;
        }
        store.current = opened;
        current.current = loaded;
        setSnapshot(loaded);
        setError('');
        setConflict(false);
      } catch (cause) {
        opened?.close();
        if (!cancelled)
          setError(
            `Could not open the saved atlas. Its data has been left untouched. ${cause instanceof Error ? cause.message : ''}`,
          );
      }
    }
    void start();
    return () => {
      cancelled = true;
      if (store.current === opened) store.current = null;
      opened?.close();
    };
  }, [attempt]);

  const commit = useCallback(async (state: DisclosureState) => {
    const previous = current.current;
    const database = store.current;
    if (!previous || !database)
      throw new Error('Atlas storage is unavailable. Reload and try again.');
    if (busy.current || pending.current)
      throw new Error('Wait for the current operation to finish.');
    busy.current = true;
    setSaving(true);
    const next = { ...previous, revision: previous.revision + 1, state };
    try {
      await database.save(next, previous.revision);
      current.current = next;
      setError('');
    } catch (cause) {
      const stale = cause instanceof RevisionConflictError;
      setConflict(stale);
      setError(
        stale
          ? 'This atlas changed in another tab. Reload the saved atlas before trying again; this change was not saved.'
          : `The change was not saved. Check storage availability and try again. ${cause instanceof Error ? cause.message : ''}`,
      );
      throw cause;
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }, []);

  const exportBackup = async () => {
    if (busy.current || !store.current) throw new Error('Storage unavailable');
    busy.current = true;
    setSaving(true);
    try {
      const saved = await store.current.load();
      if (!saved) throw new Error('Atlas unavailable');
      const blob = new Blob([serializeBackup(saved)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement('a');
        link.href = url;
        link.download = 'jumpwake-backup.json';
        link.click();
      } finally {
        URL.revokeObjectURL(url);
      }
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const restoreBackup = async (backup: AtlasSnapshot) => {
    const previous = current.current;
    const database = store.current;
    if (busy.current || !previous || !database || conflict)
      throw new Error('Storage unavailable');
    busy.current = true;
    setSaving(true);
    const next = { ...backup, revision: previous.revision + 1 };
    try {
      await database.save(next, previous.revision);
      current.current = next;
      setSnapshot(next);
      setNotice('Backup restored.');
      setShellKey((n) => n + 1);
      setError('');
    } catch (cause) {
      if (cause instanceof RevisionConflictError) {
        setConflict(true);
        setError(
          'This atlas changed in another tab. Reload the saved atlas before trying again; the backup was not restored.',
        );
      }
      throw cause;
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const reload = () => {
    pending.current = false;
    setBackupPending(false);
    current.current = null;
    setSnapshot(null);
    setError('');
    setNotice('');
    setConflict(false);
    setAttempt((n) => n + 1);
  };
  return (
    <>
      {error && (
        <div role="alert">
          <p>{error}</p>
          <button type="button" onClick={reload}>
            Reload saved atlas
          </button>
        </div>
      )}
      {snapshot ? (
        <>
          <AtlasShell
            key={`${attempt}-${shellKey}`}
            knowledge={snapshot.state.knowledge}
            context={snapshot.context}
            initialState={snapshot.state}
            onCommit={commit}
            locked={conflict || saving || backupPending}
            notice={notice}
            onDismissNotice={() => setNotice('')}
            backup={
              <BackupControls
                disabled={saving || conflict}
                onExport={exportBackup}
                onRestore={restoreBackup}
                onPendingChange={(value) => {
                  pending.current = value;
                  setBackupPending(value);
                }}
              />
            }
          />
        </>
      ) : (
        !error && <p role="status">Opening saved atlas…</p>
      )}
    </>
  );
}
