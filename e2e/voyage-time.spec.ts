import { expect, test } from '@playwright/test';

test('voyage time exposes unknown geometry and referee actual duration', async ({
  page,
}) => {
  await page.goto('/planner');
  await page
    .getByRole('combobox', { name: 'Origin', exact: true })
    .selectOption('aster');
  await page
    .getByRole('combobox', { name: 'Destination', exact: true })
    .selectOption('cinder');
  await page.getByText('Voyage time estimates').click();
  await expect(page.getByText(/unknown segments\. Complete/)).toBeVisible();
  const visit = page.getByRole('group', { name: 'Visit 1: Aster Quay' });
  await visit.getByLabel('World diameter (km)').fill('12800');
  await visit
    .getByLabel('Jump departure distance from world centre (km)')
    .fill('100');
  await expect(visit.getByText(/inside recommended limit/)).toBeVisible();
  await visit.getByLabel(/Actual jump 1 duration/).fill('170');
  await expect(visit.getByText('Jump 1: 170.00 h (actual)')).toBeVisible();
});
