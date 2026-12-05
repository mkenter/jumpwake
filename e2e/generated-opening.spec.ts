import { expect, test } from '@playwright/test';
import { openIndex, openChartControls } from './atlas-controls';

test('generated scene and survey use the same known system', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Main world');
  const scene = page.getByTestId('atlas-scene');
  const star = scene.getByText('Primary star', { exact: true });
  const world = scene.getByText('Main world', { exact: true });
  await expect(star).toBeVisible();
  await expect(world).toBeVisible();
  await expect(scene.getByText('Main world orbits Primary star')).toHaveCount(
    0,
  );
  await expect(scene.getByText('Major secondary body (approx.)')).toHaveCount(
    0,
  );
  await expect(scene.getByText('Major secondary body')).toHaveCount(0);
  const initial = await Promise.all(
    [star, world].map(async (label) => label.getAttribute('style')),
  );
  for (const [label, name] of [
    [star, 'Primary star'],
    [world, 'Main world'],
  ] as const) {
    await openIndex(page);
    await page
      .getByRole('region', { name: 'Known places' })
      .getByRole('button', { name, exact: true })
      .click();
    await expect(label).toBeVisible();
    const box = await scene.getByTestId('selected-marker').boundingBox();
    expect(box).not.toBeNull();
    await scene.getByLabel('Atlas camera', { exact: false }).focus();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(
      page.getByRole('heading', { name, exact: true }),
    ).toBeFocused();
  }
  expect(
    await Promise.all(
      [star, world].map(async (label) => label.getAttribute('style')),
    ),
  ).toEqual(initial);
  await openChartControls(page);
  await page.getByRole('button', { name: 'View wider atlas' }).click();
  await page
    .getByRole('button', { name: 'Return to declared location' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Main world', exact: true }),
  ).toBeFocused();
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Main world');
  await openIndex(page);
  const local = page.getByRole('region', { name: 'Local information' });
  await local
    .getByRole('button', { name: 'Consult Local survey record' })
    .click();
  await expect(
    local.getByRole('button', { name: 'Consulted Local survey record' }),
  ).toBeDisabled();
  await openChartControls(page);
  await page.getByRole('button', { name: 'View wider atlas' }).click();
  await expect(scene.getByText('Major secondary body')).toBeVisible();
  await openIndex(page);
  await page
    .getByRole('region', { name: 'Known places' })
    .getByRole('button', { name: 'Major secondary body' })
    .click();
  const inspector = page.getByRole('region', { name: 'Major secondary body' });
  await inspector.getByText('Reports & sources').click();
  const report = inspector
    .getByRole('region', { name: 'Reports and evidence' })
    .locator('li')
    .filter({ hasText: 'Schematic position of the major secondary body.' })
    .first();
  await expect(report).toContainText('Local survey record');
  await expect(report).toContainText('position:');
  await openIndex(page);
  await page
    .getByRole('region', { name: 'Known places' })
    .getByRole('button', { name: 'Primary star' })
    .click();
  await page.getByRole('button', { name: 'Set as declared location' }).click();
  await openIndex(page);
  await page
    .getByRole('region', { name: 'Known places' })
    .getByRole('button', { name: 'Major secondary body' })
    .click();
  await inspector.getByText('Reports & sources').click();
  await expect(report).toContainText('Local survey record');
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

test('a no-starport opening retains a usable map and survey', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(crypto, 'randomUUID', { value: () => '13' });
  });
  await page.goto('/');
  const scene = page.getByTestId('atlas-scene');
  await expect(scene.getByText('Primary star')).toBeVisible();
  await expect(scene.getByText('Main world')).toBeVisible();
  await expect(
    page.getByLabel('Starport: established, Class X — no starport'),
  ).toBeVisible();
  await openIndex(page);
  const local = page.getByRole('region', { name: 'Local information' });
  await expect(
    local.getByRole('button', { name: 'Consult Local survey record' }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Known places' })
      .getByRole('button', { name: /station|port/i }),
  ).toHaveCount(0);
});
