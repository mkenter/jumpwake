import { createGeneratedAtlas } from '../src/data/generatedAtlas';
import { expect, test } from '@playwright/test';
import { openIndex, openInspector } from './atlas-controls';

const opening = createGeneratedAtlas('13');
const worldName = opening.system.places.find(
  (place) => place.id === opening.system.mainWorld,
)!.name!;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(crypto, 'randomUUID', { value: () => '13' });
  });
});

test('keyboard users can inspect a complete survey and record a partial, disputed profile without graphics', async ({
  page,
}) => {
  await page.addInitScript({
    content: `
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      if (type.startsWith('webgl')) return null;
      return original.call(this, type, ...args);
    };
  `,
  });
  await page.goto('/');
  const inspector = page.getByRole('region', { name: worldName });
  const profile = inspector.getByRole('region', { name: 'World profile' });
  await expect(
    profile.getByLabel('Starport: established, Class X — no starport'),
  ).toBeVisible();
  await expect(profile.getByText(/Gas giant:.*established/)).toBeVisible();
  const details = inspector
    .locator('details')
    .filter({ has: page.getByText('World details', { exact: true }) });
  const reports = inspector
    .locator('details')
    .filter({ has: page.getByText('Reports & sources', { exact: true }) });
  await expect(details).not.toHaveAttribute('open');
  await expect(reports).not.toHaveAttribute('open');
  await inspector.getByText('World details').focus();
  await page.keyboard.press('Enter');
  await expect(details).toHaveAttribute('open');
  await expect(details.getByText(/Public survey:/).first()).toBeVisible();
  await expect(reports).not.toHaveAttribute('open');
  await inspector.getByText('Reports & sources').focus();
  await page.keyboard.press('Enter');
  await expect(
    reports.getByText(`Public survey of ${worldName}.`).first(),
  ).toBeVisible();
  await openIndex(page);
  await expect(
    page.getByRole('button', { name: 'Consult Local survey record' }),
  ).toBeVisible();

  await openIndex(page);
  await page.getByText('Record a report', { exact: true }).click();
  await page.getByLabel('New subject name').fill('Uncharted');
  await page.getByLabel('Source description').fill('Traveller');
  await page.getByLabel('Original report').fill('A small body.');
  await page.getByLabel('Structured assertion').selectOption('profile');
  await page
    .getByRole('combobox', { name: /^Characteristic/ })
    .selectOption('size');
  await page.getByLabel('Value', { exact: true }).fill('11');
  await page.getByRole('button', { name: 'Record report' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'whole number from 0 to 10',
  );
  await page.getByLabel('Value', { exact: true }).fill('0');
  await page.getByRole('button', { name: 'Record report' }).click();
  await openInspector(page);
  await expect(
    page.getByLabel('Size: uncertain, Rating 0 — small body or belt'),
  ).toBeVisible();
  await expect(page.getByLabel('Atmosphere: unknown')).toBeVisible();
  await openIndex(page);
  await page
    .getByRole('combobox', { name: 'Subject', exact: true })
    .selectOption({ label: 'Uncharted' });
  await page.getByLabel('Source description').fill('Surveyor');
  await page.getByLabel('Source type').selectOption('survey');
  await page.getByLabel('Original report').fill('A larger body.');
  await page.getByLabel('Structured assertion').selectOption('profile');
  await page
    .getByRole('combobox', { name: /^Characteristic/ })
    .selectOption('size');
  await page.getByLabel('Value', { exact: true }).fill('10');
  await page.getByLabel('Evidence link').selectOption('correction');
  await page.getByLabel('Link to').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Record report' }).click();
  await openInspector(page);
  await expect(page.getByLabel('Size: disputed')).toBeVisible();
  await page.getByText('World details').click();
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
  await openIndex(page);
  await page
    .getByRole('region', { name: 'Known places' })
    .getByRole('button', { name: 'Uncharted' })
    .click();
  await openInspector(page);
  await expect(page.getByLabel('Size: disputed')).toBeVisible();
  await page.getByText('Reports & sources', { exact: true }).click();
  await expect(page.getByText(/Corrects size: 0/)).toBeVisible();
});

test('profile stays compact on desktop and mobile', async ({ page }) => {
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const inspector = page.getByRole('region', { name: worldName });
    await expect(
      inspector.getByRole('region', { name: 'World profile' }),
    ).toBeVisible();
    await expect(inspector.locator('details[open]')).toHaveCount(0);
    expect(
      await page.locator('html').evaluate((el) => el.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
});

test('untyped places stay unclassified and gas giant reports require an explicit value', async ({
  page,
}) => {
  await page.goto('/');
  await openIndex(page);
  await page.getByLabel('Declare an unlisted place').fill('Uncharted');
  await page.getByRole('button', { name: 'Declare new place' }).click();
  await expect(page.getByRole('heading', { name: 'Uncharted' })).toBeVisible();
  const inspector = page.getByRole('region', { name: 'Uncharted' });
  await expect(
    inspector.getByRole('region', { name: 'World profile' }),
  ).toHaveCount(0);
  await openIndex(page);
  await page.getByText('Record a report', { exact: true }).click();
  await openIndex(page);
  await page
    .getByRole('combobox', { name: 'Subject', exact: true })
    .selectOption({ label: 'Uncharted' });
  await page.getByLabel('Source description').fill('Observer');
  await page.getByLabel('Original report').fill('No giant seen.');
  await page.getByLabel('Structured assertion').selectOption('profile');
  await page
    .getByRole('combobox', { name: /^Characteristic/ })
    .selectOption('gasGiant');
  await expect(
    page.getByRole('combobox', { name: 'Value', exact: true }),
  ).toHaveValue('');
  await page.getByRole('button', { name: 'Record report' }).click();
  await expect(page.getByRole('alert')).toContainText('Choose yes or no.');
  await expect(
    inspector.getByRole('region', { name: 'World profile' }),
  ).toHaveCount(0);
  await page
    .getByRole('combobox', { name: 'Value', exact: true })
    .selectOption('false');
  await page.getByRole('button', { name: 'Record report' }).click();
  await openInspector(page);
  await expect(inspector.getByText(/Gas giant:/)).toContainText(
    'No (uncertain)',
  );
  await expect(
    inspector.getByRole('img', { name: 'Size: unknown' }),
  ).toBeVisible();
  await inspector.getByText('World details').click();
  await expect(
    inspector.locator('li').filter({ hasText: 'Absent' }),
  ).toBeVisible();
});
