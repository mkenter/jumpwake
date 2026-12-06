import { expect, test } from '@playwright/test';
import { createGeneratedAtlas } from '../src/data/generatedAtlas';
import { openIndex, openChartControls } from './atlas-controls';

const seeds = Array.from({ length: 500 }, (_, i) => String(i));
const sparse = seeds.find(
  (seed) => createGeneratedAtlas(seed).system.places.length === 2,
)!;
const rich = seeds.find((seed) => {
  const places = createGeneratedAtlas(seed).system.places;
  return (
    places.filter((place) => place.kind !== 'moon').length >= 5 &&
    places.some((place) => place.kind === 'moon')
  );
})!;

for (const [name, seed] of [
  ['sparse', sparse],
  ['rich', rich],
] as const) {
  test(`${name} generated opening displays major geography and consults its record`, async ({
    page,
  }) => {
    const opening = createGeneratedAtlas(seed);
    await page.addInitScript((value) => {
      Object.defineProperty(crypto, 'randomUUID', { value: () => value });
    }, seed);
    await page.goto('/');

    await expect(
      page.getByText('Declared location:', { exact: false }),
    ).toContainText('Main world');
    const scene = page.getByTestId('atlas-scene');
    await expect(
      scene.getByText('Primary star', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Main world', exact: true }),
    ).toBeVisible();
    const star = scene.getByText('Primary star', { exact: true });
    await openIndex(page);
    await page
      .getByRole('region', { name: 'Known places' })
      .getByRole('button', { name: 'Primary star', exact: true })
      .click();
    await expect(star).toBeVisible();
    const box = await scene.getByTestId('selected-marker').boundingBox();
    expect(box).not.toBeNull();
    await scene.getByLabel('Atlas camera', { exact: false }).focus();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(
      page.getByRole('heading', { name: 'Primary star', exact: true }),
    ).toBeFocused();
    await openIndex(page);
    const known = page.getByRole('region', { name: 'Known places' });
    for (const claim of opening.knowledge.claims.filter(
      (claim) => claim.field === 'name',
    ))
      await expect(
        known.getByRole('button', { name: String(claim.value), exact: true }),
      ).toBeVisible();
    await expect(
      known.getByRole('button', { name: 'Satellite 1', exact: true }),
    ).toHaveCount(0);
    await page
      .getByRole('button', { name: 'Consult Local survey record' })
      .click();
    await expect(
      page.getByRole('button', { name: 'Consulted Local survey record' }),
    ).toBeDisabled();
    if (name === 'rich') {
      await expect(
        known.getByRole('button', { name: 'Satellite 1', exact: true }),
      ).toBeVisible();
      await known
        .getByRole('button', { name: 'Satellite 1', exact: true })
        .click();
      const inspector = page.getByRole('region', { name: 'Satellite 1' });
      await inspector.getByText('Reports & sources').click();
      await expect(
        inspector
          .getByText('Local record of satellite 1.', { exact: false })
          .first(),
      ).toBeVisible();
      await inspector
        .getByRole('button', { name: 'Set as declared location' })
        .click();
      await expect(
        page.getByText('Declared location:', { exact: false }),
      ).toContainText('Satellite 1');
    }
    await openChartControls(page);
    await page.getByRole('button', { name: 'View wider atlas' }).click();
    await page
      .getByRole('button', { name: 'Return to declared location' })
      .click();
  });
}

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
  await expect(
    page.getByLabel('Starport: established, Class X — no starport'),
  ).toBeVisible();
  await openIndex(page);
  await expect(
    page.getByRole('button', { name: 'Consult Local survey record' }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Known places' })
      .getByRole('button', { name: /station|port/i }),
  ).toHaveCount(0);
});
