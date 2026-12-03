import { useCallback, useEffect, useRef, useState } from 'react';
import { createGeneratedAtlas } from '../../data/generatedAtlas';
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

/** Owns the durable snapshot; the shell only publishes a command after save. */
export function AtlasApp() {
  const [snapshot, setSnapshot] = useState<AtlasSnapshot | null>(null);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const store = useRef<IndexedDbAtlas | null>(null);
  const current = useRef<AtlasSnapshot | null>(null);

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
    }
  }, []);

  const reload = () => {
    current.current = null;
    setSnapshot(null);
    setError('');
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
        <AtlasShell
          key={attempt}
          knowledge={snapshot.state.knowledge}
          context={snapshot.context}
          initialState={snapshot.state}
          onCommit={commit}
          locked={conflict}
        />
      ) : (
        !error && <p role="status">Opening saved atlas…</p>
      )}
    </>
  );
}
