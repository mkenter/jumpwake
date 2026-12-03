import { expect, test } from '@playwright/test';

test('atomically stores complete snapshots and rejects aborted, stale and invalid writes in IndexedDB', async ({
  page,
}) => {
  await page.goto('/e2e/storage-fixture/');
  const result = await page.evaluate(async () => {
    const api = window as unknown as {
      exercise: () => Promise<Record<string, unknown>>;
    };
    return api.exercise();
  });
  expect(result.restored).toEqual(result.initial);
  expect(result.abortResult).toBe('AbortError');
  expect(result.afterAbort).toEqual(result.initial);
  expect((result.race as string[]).sort()).toEqual(
    ['RevisionConflictError', 'fulfilled'].sort(),
  );
  expect(result.candidates).toContainEqual(result.afterRace);
  expect(result.invalidResult).toBe('rejected');
  expect(result.afterInvalid).toEqual(result.afterRace);
  expect(result.invalidLoad).toBe('rejected');
  expect(result.invalidOverwrite).toBe('rejected');
  expect(result.preserved).toEqual({
    schemaVersion: 999,
    sentinel: 'preserve',
  });
});
