import { validateSnapshot, type AtlasSnapshot } from '../engine/snapshot';

const STORE = 'atlas';
const KEY = 'current';
const DATABASE_VERSION = 1;

export class RevisionConflictError extends Error {
  constructor() {
    super('Atlas revision changed; reload before saving.');
    this.name = 'RevisionConflictError';
  }
}

/** A single record and read/write transaction make the whole atlas atomic. */
export class IndexedDbAtlas {
  private constructor(private readonly db: IDBDatabase) {}

  static open(
    name = 'jumpwake-atlas',
    factory: IDBFactory = indexedDB,
  ): Promise<IndexedDbAtlas> {
    return new Promise((resolve, reject) => {
      const request = factory.open(name, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE))
          request.result.createObjectStore(STORE);
      };
      request.onerror = () =>
        reject(request.error ?? new Error('Unable to open atlas database'));
      let blocked = false;
      request.onblocked = () => {
        blocked = true;
        reject(
          new Error('Atlas database upgrade blocked by another connection'),
        );
      };
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) {
          db.close();
          return;
        }
        db.onversionchange = () => db.close();
        resolve(new IndexedDbAtlas(db));
      };
    });
  }

  close(): void {
    this.db.close();
  }

  load(): Promise<AtlasSnapshot | null> {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(STORE, 'readonly');
      const store = transaction.objectStore(STORE);
      const key = store.getKey(KEY);
      const request = store.get(KEY);
      let result: AtlasSnapshot | null = null;
      let failure: unknown;
      request.onsuccess = () => {
        try {
          if (key.result !== undefined) {
            validateSnapshot(request.result);
            result = request.result;
          }
        } catch (error) {
          failure = error;
        }
      };
      transaction.oncomplete = () =>
        failure ? reject(failure) : resolve(result);
      transaction.onabort = () =>
        reject(transaction.error ?? new Error('Atlas read aborted'));
      transaction.onerror = () => {
        /* onabort reports the failure */
      };
    });
  }

  /** expectedRevision is null for creation; the proposed revision must advance once. */
  save(
    snapshot: AtlasSnapshot,
    expectedRevision: number | null,
    signal?: AbortSignal,
  ): Promise<void> {
    let copy: AtlasSnapshot;
    try {
      copy = structuredClone(snapshot);
      validateSnapshot(copy);
      if (
        (expectedRevision !== null &&
          (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1)) ||
        copy.revision !== (expectedRevision ?? 0) + 1
      )
        throw new Error('Invalid expected or next revision');
      if (signal?.aborted)
        throw new DOMException('Atlas save aborted', 'AbortError');
    } catch (error) {
      return Promise.reject(error);
    }
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(STORE, 'readwrite');
      const store = transaction.objectStore(STORE);
      let failure: unknown;
      const abort = () => {
        failure = new DOMException('Atlas save aborted', 'AbortError');
        transaction.abort();
      };
      signal?.addEventListener('abort', abort, { once: true });
      const key = store.getKey(KEY);
      const read = store.get(KEY);
      read.onsuccess = () => {
        try {
          const current: unknown = read.result;
          if (key.result !== undefined) validateSnapshot(current);
          if (
            (key.result === undefined
              ? null
              : (current as AtlasSnapshot).revision) !== expectedRevision
          )
            throw new RevisionConflictError();
          store.put(copy, KEY);
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
      transaction.oncomplete = () => {
        signal?.removeEventListener('abort', abort);
        resolve();
      };
      transaction.onabort = () => {
        signal?.removeEventListener('abort', abort);
        reject(failure ?? transaction.error ?? new Error('Atlas save aborted'));
      };
      transaction.onerror = () => {
        /* onabort reports the failure */
      };
    });
  }
}
