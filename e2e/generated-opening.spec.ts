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
});
