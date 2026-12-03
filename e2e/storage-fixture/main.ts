import { createGeneratedAtlas } from '../../src/data/generatedAtlas';
import { IndexedDbAtlas } from '../../src/storage/indexedDbAtlas';
import type { AtlasSnapshot } from '../../src/engine/snapshot';

async function exercise() {
  const name = `test-${crypto.randomUUID()}`;
  const first = await IndexedDbAtlas.open(name);
  const second = await IndexedDbAtlas.open(name);
  const { system, knowledge, context } = createGeneratedAtlas('storage-test');
  const initial: AtlasSnapshot = {
    schemaVersion: 1,
    revision: 1,
    system: {
      ...system,
      profile: { ...system.profile, version: 'older-version' },
    },
    state: { knowledge, location: context.initialLocation, acquired: [] },
    context,
  };
  await first.save(initial, null);
  const restored = await second.load();
  const next = structuredClone(initial);
  next.revision = 2;
  next.state.knowledge.claims = [
    ...next.state.knowledge.claims,
    {
      id: 'new-claim',
      subject: next.state.location,
      field: 'name',
      value: 'New report',
      evidence: [],
    },
  ];
  const controller = new AbortController();
  // Abort after the put has been queued, before the transaction can commit.
  const originalPut = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (
    ...args: Parameters<IDBObjectStore['put']>
  ) {
    const request = originalPut.apply(this, args);
    controller.abort();
    return request;
  };
  const aborted = first.save(next, 1, controller.signal);
  const abortResult = await aborted.then(
    () => 'resolved',
    (error: Error) => error.name,
  );
  IDBObjectStore.prototype.put = originalPut;
  const afterAbort = await second.load();
  const competing = structuredClone(next);
  competing.state.knowledge.claims = [
    ...competing.state.knowledge.claims,
    {
      id: 'other-claim',
      subject: competing.state.location,
      field: 'kind',
      value: 'station',
      evidence: [],
    },
  ];
  const writes = await Promise.allSettled([
    first.save(next, 1),
    second.save(competing, 1),
  ]);
  const afterRace = await first.load();
  const invalid = structuredClone(afterRace!);
  invalid.revision = 3;
  invalid.state.location = 'missing' as never;
  const invalidResult = await first.save(invalid, 2).then(
    () => 'resolved',
    () => 'rejected',
  );
  const afterInvalid = await second.load();
  first.close();
  second.close();
  const raw = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  await new Promise<void>((resolve, reject) => {
    const tx = raw.transaction('atlas', 'readwrite');
    tx.objectStore('atlas').put(
      { schemaVersion: 999, sentinel: 'preserve' },
      'current',
    );
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
  raw.close();
  const incompatible = await IndexedDbAtlas.open(name);
  const invalidLoad = await incompatible.load().then(
    () => 'resolved',
    () => 'rejected',
  );
  const invalidOverwrite = await incompatible.save(next, 1).then(
    () => 'resolved',
    () => 'rejected',
  );
  incompatible.close();
  const inspect = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const preserved = await new Promise<unknown>((resolve, reject) => {
    const request = inspect
      .transaction('atlas')
      .objectStore('atlas')
      .get('current');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  inspect.close();
  return {
    initial,
    restored,
    abortResult,
    afterAbort,
    race: writes.map((item) =>
      item.status === 'fulfilled' ? 'fulfilled' : item.reason.name,
    ),
    afterRace,
    candidates: [next, competing],
    invalidResult,
    afterInvalid,
    invalidLoad,
    invalidOverwrite,
    preserved,
  };
}
Object.assign(window, { exercise });
