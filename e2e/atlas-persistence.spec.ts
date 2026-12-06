import { expect, test } from '@playwright/test';
import { openIndex, openInspector } from './atlas-controls';
import { createGeneratedAtlas } from '../src/data/generatedAtlas';

const seed = Array.from({ length: 100 }, (_, i) => String(i)).find((value) =>
  createGeneratedAtlas(value).system.places.some(
    (place) => place.kind === 'moon',
  ),
)!;
const opening = createGeneratedAtlas(seed);
const worldName = opening.system.places.find(
  (place) => place.id === opening.system.mainWorld,
)!.name!;
const moonName = opening.system.places.find(
  (place) => place.kind === 'moon',
)!.name!;
test.beforeEach(async ({ page }) => {
  await page.addInitScript((value) => {
    Object.defineProperty(crypto, 'randomUUID', { value: () => value });
  }, seed);
});

test('restores reports, consultation, declaration and a disputed partial profile together', async ({
  page,
}) => {
  await page.goto('/');
  await openIndex(page);
  await page
    .getByRole('button', { name: 'Consult Local survey record' })
    .click();
  await openIndex(page);
  await expect(
    page.getByRole('button', { name: 'Consulted Local survey record' }),
  ).toBeDisabled();
  await openIndex(page);
  await page.getByText('Record a report', { exact: true }).click();
  await page.getByLabel('New subject name').fill('Uncharted');
  await page.getByLabel('Source description').fill('Traveller');
  await page.getByLabel('Original report').fill('A small body.');
  await page.getByLabel('Structured assertion').selectOption('profile');
  await page
    .getByRole('combobox', { name: /^Characteristic/ })
    .selectOption('size');
  await page.getByLabel('Value', { exact: true }).fill('0');
  await page.getByRole('button', { name: 'Record report' }).click();
  await openInspector(page);
  await expect(
    page.getByLabel('Size: uncertain, Rating 0 — small body or belt'),
  ).toBeVisible();
  await openIndex(page);
  await page
    .getByRole('combobox', { name: 'Subject', exact: true })
    .selectOption({ label: 'Uncharted' });
  await page.getByLabel('Source description').fill('Surveyor');
  await page.getByLabel('Original report').fill('A larger body.');
  await page.getByLabel('Structured assertion').selectOption('profile');
  await page
    .getByRole('combobox', { name: /^Characteristic/ })
    .selectOption('size');
  await page.getByLabel('Value', { exact: true }).fill('10');
  await page.getByRole('button', { name: 'Record report' }).click();
  await openInspector(page);
  await expect(page.getByLabel('Size: disputed')).toBeVisible();
  await expect(page.getByLabel('Atmosphere: unknown')).toBeVisible();
  await page.getByRole('button', { name: 'Set as declared location' }).click();
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Uncharted');
  await page.reload();
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Uncharted');
  await openInspector(page);
  await expect(page.getByLabel('Size: disputed')).toBeVisible();
  await expect(page.getByLabel('Atmosphere: unknown')).toBeVisible();
  await page.getByText('World details', { exact: true }).click();
  await expect(
    page.getByText('Traveller: A small body.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Surveyor: A larger body.', { exact: true }),
  ).toBeVisible();
  await openIndex(page);
  await page
    .getByRole('region', { name: 'Known places' })
    .getByRole('button', { name: worldName })
    .click();
  await page.getByRole('button', { name: 'Set as declared location' }).click();
  await openIndex(page);
  await expect(
    page.getByRole('button', { name: 'Consulted Local survey record' }),
  ).toBeDisabled();
  await openIndex(page);
  await page
    .getByRole('region', { name: 'Known places' })
    .getByRole('button', { name: moonName, exact: true })
    .click();
  await page.getByText('Reports & sources', { exact: true }).click();
  await expect(
    page.getByText(`Local record of ${moonName}.`).first(),
  ).toBeVisible();
});

test('aborted writes never publish the change and retain the report for retry', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText(worldName);
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      IDBObjectStore.prototype.put = original;
      const request = original.apply(this, args);
      this.transaction.abort();
      return request;
    };
  });
  await openIndex(page);
  await page.getByText('Record a report', { exact: true }).click();
  await page.getByLabel('New subject name').fill('Unsaved');
  await page.getByLabel('Source description').fill('Witness');
  await page.getByLabel('Original report').fill('A report to retain.');
  await page.getByRole('button', { name: 'Record report' }).click();
  await expect(page.getByText(/The change was not saved/)).toBeVisible();
  await expect(page.getByLabel('Original report')).toHaveValue(
    'A report to retain.',
  );
  await expect(
    page
      .getByRole('region', { name: 'Known places' })
      .getByRole('button', { name: 'Unsaved' }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Record report' }).click();
  await openInspector(page);
  await expect(page.getByRole('heading', { name: 'Unsaved' })).toBeVisible();
  await page.reload();
  await openIndex(page);
  await expect(
    page
      .getByRole('region', { name: 'Known places' })
      .getByRole('button', { name: 'Unsaved' }),
  ).toBeVisible();
});

test('stale tabs must reload before retrying and preserve the winning revision', async ({
  context,
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText(worldName);
  const other = await context.newPage();
  await other.goto('/');
  await expect(
    other.getByText('Declared location:', { exact: false }),
  ).toContainText(worldName);
  await openIndex(page);
  await page.getByLabel('Declare an unlisted place').fill('First');
  await page.getByRole('button', { name: 'Declare new place' }).click();
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('First');
  await openIndex(other);
  await other.getByLabel('Declare an unlisted place').fill('Stale');
  await other.getByRole('button', { name: 'Declare new place' }).click();
  await expect(other.getByText(/changed in another tab/)).toBeVisible();
  await expect(
    other.getByText('Declared location:', { exact: false }),
  ).toContainText(worldName);
  await expect(
    other.getByRole('button', { name: 'Declare new place' }),
  ).toBeDisabled();
  await other.getByRole('button', { name: 'Reload saved atlas' }).click();
  await expect(
    other.getByText('Declared location:', { exact: false }),
  ).toContainText('First');
  await openIndex(other);
  await expect(
    other
      .getByRole('region', { name: 'Known places' })
      .getByRole('button', { name: 'Stale' }),
  ).toHaveCount(0);
  await openIndex(other);
  await other.getByLabel('Declare an unlisted place').fill('Second');
  await other.getByRole('button', { name: 'Declare new place' }).click();
  await expect(
    other.getByText('Declared location:', { exact: false }),
  ).toContainText('Second');
});

test('incompatible stored data is preserved and startup offers a retry', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText(worldName);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('jumpwake-atlas');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('atlas', 'readwrite');
      tx.objectStore('atlas').put(
        { schemaVersion: 999, sentinel: 'preserve' },
        'current',
      );
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await expect(page.getByText(/data has been left untouched/)).toBeVisible();
  await page.getByRole('button', { name: 'Reload saved atlas' }).click();
  await expect(page.getByText(/data has been left untouched/)).toBeVisible();
  const stored = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const req = indexedDB.open('jumpwake-atlas');
      req.onsuccess = () => resolve(req.result);
    });
    return await new Promise<unknown>((resolve) => {
      const req = db.transaction('atlas').objectStore('atlas').get('current');
      req.onsuccess = () => {
        db.close();
        resolve(req.result);
      };
    });
  });
  expect(stored).toEqual({ schemaVersion: 999, sentinel: 'preserve' });
});
