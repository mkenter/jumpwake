import { expect, test } from '@playwright/test';

test('opens a generated world and offers its local survey record', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Main world');
  const local = page.getByRole('region', { name: 'Local information' });
  await expect(
    local.getByRole('button', { name: 'Consult Local survey record' }),
  ).toBeVisible();
  await local
    .getByRole('button', { name: 'Consult Local survey record' })
    .click();
  await expect(
    local.getByRole('button', { name: 'Consulted Local survey record' }),
  ).toBeDisabled();
  await page
    .getByRole('region', { name: 'Known places' })
    .getByRole('button', { name: 'Main world' })
    .click();
  const inspector = page.getByRole('region', { name: 'Main world' });
  const report = inspector
    .getByRole('region', { name: 'Reports and evidence' })
    .locator('li')
    .filter({ hasText: 'Additional main world survey characteristics.' })
    .first();
  await expect(report).toContainText('Local survey record');
  await expect(report).toContainText('population:');
});

test('opens when randomUUID is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(crypto, 'randomUUID', { value: undefined });
  });
  await page.goto('/');
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Main world');
});
