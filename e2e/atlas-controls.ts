import { expect, type Page } from '@playwright/test';

export async function openIndex(page: Page) {
  const button = page.getByRole('button', { name: 'Known places & search' });
  if ((await button.getAttribute('aria-expanded')) !== 'true')
    await button.click();
}

export async function openInspector(page: Page) {
  const button = page.getByRole('button', { name: 'Inspect selection' });
  if ((await button.getAttribute('aria-expanded')) !== 'true')
    await button.click();
}

export async function openBackup(page: Page) {
  await openIndex(page);
  const details = page
    .locator('details')
    .filter({ has: page.getByText('Atlas backup', { exact: true }).first() })
    .first();
  if ((await details.getAttribute('open')) === null)
    await details.locator('summary').click();
  await expect(
    page.getByRole('button', { name: 'Download backup' }),
  ).toBeVisible();
}

export async function openChartControls(page: Page) {
  const summary = page.locator('summary[aria-label="Chart controls"]');
  if ((await summary.locator('..').getAttribute('open')) === null)
    await summary.click();
}
