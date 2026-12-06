import { createGeneratedAtlas } from '../src/data/generatedAtlas';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { openIndex, openInspector, openBackup } from './atlas-controls';

const opening = createGeneratedAtlas('13');
const worldName = opening.system.places.find(
  (place) => place.id === opening.system.mainWorld,
)!.name!;
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(crypto, 'randomUUID', { value: () => '13' });
  });
});

async function saved(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('jumpwake-atlas');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return await new Promise<Record<string, unknown>>((resolve, reject) => {
      const tx = db.transaction('atlas');
      const request = tx.objectStore('atlas').get('current');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      tx.oncomplete = () => db.close();
    });
  });
}

async function selectBackup(page: Page, buffer: Buffer) {
  await openBackup(page);
  await page.getByLabel(/Choose a backup to restore/).setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer,
  });
}

test('downloads and restores a complete atlas after confirmation', async ({
  page,
}) => {
  await page.goto('/');
  await openIndex(page);
  await page.getByText('Record a report', { exact: true }).click();
  await page.getByLabel('New subject name').fill('Backup report');
  await page.getByLabel('Source description').fill('Witness');
  await page.getByLabel('Original report').fill('A preserved report.');
  await page.getByRole('button', { name: 'Record report' }).click();
  await openInspector(page);
  await expect(
    page.getByRole('heading', { name: 'Backup report' }),
  ).toBeVisible();
  await openIndex(page);
  await page.getByLabel('Declare an unlisted place').fill('Backup location');
  await page.getByRole('button', { name: 'Declare new place' }).click();
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Backup location');
  const original = await saved(page);
  await openBackup(page);
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download backup' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('jumpwake-backup.json');
  const contents = await readFile((await download.path())!);
  expect(JSON.parse(contents.toString())).toEqual(original);
  await openIndex(page);
  await page.getByLabel('Declare an unlisted place').fill('Later location');
  await page.getByRole('button', { name: 'Declare new place' }).click();
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Later location');
  await selectBackup(page, contents);
  await expect(page.getByText(/Replace the current atlas/)).toBeVisible();
  await page.getByRole('button', { name: 'Cancel restore' }).click();
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Later location');
  await selectBackup(page, contents);
  await page.getByRole('button', { name: 'Confirm restore' }).click();
  await expect(page.getByText('Backup restored.')).toBeVisible();
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Backup location');
  const restored = await saved(page);
  expect({ ...restored, revision: original.revision }).toEqual(original);
  expect(restored.revision).toBe((original.revision as number) + 2);
  await page.reload();
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Backup location');
  await openIndex(page);
  await expect(
    page.getByRole('button', { name: 'Backup report' }),
  ).toBeVisible();
});

test('a stale restore cannot overwrite another tab’s changes', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText(worldName);
  const backup = Buffer.from(JSON.stringify(await saved(page)));
  const other = await context.newPage();
  await other.goto('/');
  await expect(
    other.getByText('Declared location:', { exact: false }),
  ).toContainText(worldName);
  await selectBackup(other, backup);
  await openIndex(page);
  await page.getByLabel('Declare an unlisted place').fill('Winning change');
  await page.getByRole('button', { name: 'Declare new place' }).click();
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Winning change');
  const winning = await saved(page);
  await other.getByRole('button', { name: 'Confirm restore' }).click();
  await expect(other.getByText(/changed in another tab/)).toBeVisible();
  expect(await saved(page)).toEqual(winning);
  await other.getByRole('button', { name: 'Reload saved atlas' }).click();
  await expect(
    other.getByText('Declared location:', { exact: false }),
  ).toContainText('Winning change');
});

test('invalid, oversized, incompatible and aborted restores preserve the saved atlas', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText(worldName);
  const original = await saved(page);
  for (const buffer of [
    Buffer.from('{'),
    Buffer.from(JSON.stringify({ ...original, schemaVersion: 999 })),
  ]) {
    await selectBackup(page, buffer);
    await page.getByRole('button', { name: 'Confirm restore' }).click();
    await expect(page.getByText(/Backup could not be restored/)).toBeVisible();
    expect(await saved(page)).toEqual(original);
    await page.getByRole('button', { name: 'Cancel restore' }).click();
  }
  await selectBackup(page, Buffer.alloc(10 * 1024 * 1024 + 1));
  await expect(page.getByText(/exceeds the 10 MiB/)).toBeVisible();
  expect(await saved(page)).toEqual(original);
  await page.evaluate(() => {
    const originalPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      IDBObjectStore.prototype.put = originalPut;
      const request = originalPut.apply(this, args);
      this.transaction.abort();
      return request;
    };
  });
  await selectBackup(page, Buffer.from(JSON.stringify(original)));
  await page.getByRole('button', { name: 'Confirm restore' }).click();
  await expect(page.getByText(/Backup could not be restored/)).toBeVisible();
  expect(await saved(page)).toEqual(original);
  await page.reload();
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText(worldName);
});
