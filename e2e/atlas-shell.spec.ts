import { expect, test } from '@playwright/test';

test('canvas selection, index and related links share an inspector and survive context loss', async ({
  page,
}) => {
  await page.goto('/');
  const canvas = page.getByLabel('Atlas camera', { exact: false });
  await expect(canvas).toBeVisible();
  const label = page.getByText('Haven (approx.)', { exact: true });
  await expect(label).toBeVisible();
  const box = await label.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x - 8, box!.y + 9);
  await expect(page.getByRole('heading', { name: 'Haven' })).toBeFocused();
  await expect(page.getByText('10, 0, 0', { exact: false })).toContainText(
    'approximate',
  );
  await page
    .getByRole('region', { name: 'Haven' })
    .getByRole('button', { name: 'Lantern' })
    .click();
  await expect(page.getByRole('heading', { name: 'Lantern' })).toBeFocused();
  await expect(page.getByText('Position unknown')).toBeVisible();
  await page.evaluate(
    "document.querySelector('canvas').dispatchEvent(new Event('webglcontextlost', { cancelable: true }))",
  );
  await expect(page.getByRole('status')).toContainText('Graphics unavailable');
  await expect(page.getByRole('heading', { name: 'Lantern' })).toBeVisible();
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Quay');
  await page.getByLabel('Search the index').fill('Drift');
  await page.getByRole('button', { name: 'Drift' }).click();
  await expect(page.getByRole('heading', { name: 'Drift' })).toBeFocused();
});

test('narrow touch and keyboard index work with reduced motion', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  await page.goto('/');
  await page.getByRole('button', { name: 'Drift' }).tap();
  await expect(page.getByRole('heading', { name: 'Drift' })).toBeFocused();
  await expect(page.getByText('Position unknown')).toBeVisible();
  await page.getByLabel('Search the index').fill('Haven');
  await page.getByRole('button', { name: 'Haven' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Haven' })).toBeFocused();
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Quay');
  await context.close();
});

test('atlas fits around the three-column breakpoint', async ({ page }) => {
  for (const width of [851, 879, 880, 881]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.getByLabel('Search the index')).toBeVisible();
    expect(
      await page.locator('html').evaluate((element) => element.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
});

test('legacy URLs and stored planner data leave the atlas unchanged', async ({
  page,
}) => {
  await page.goto('/');
  const baseline = await page.getByRole('main').innerText();
  await page.evaluate(() => {
    localStorage.setItem(
      'jumpwake.vessel',
      JSON.stringify({
        version: 2,
        ship: {
          displacementTons: 100,
          jumpRating: 2,
          jumpFuelCapacityTons: 27,
          hasFuelScoops: true,
          streamlined: true,
        },
        state: { initialFuelTons: 13 },
      }),
    );
    localStorage.setItem(
      'jumpwake.private-drive-catalog.v1',
      JSON.stringify({
        version: 1,
        edition: 'CT81',
        provenance: 'Legacy',
        rows: {},
      }),
    );
  });
  for (const url of [
    '/planner',
    '/?passage=invalid',
    '/planner?passage=invalid',
  ]) {
    await page.goto(url);
    await expect(page.getByLabel('Search the index')).toBeVisible();
    expect(await page.getByRole('main').innerText()).toBe(baseline);
  }
});
