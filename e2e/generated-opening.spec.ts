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
const uninhabited = seeds.find(
  (seed) =>
    createGeneratedAtlas(seed).system.profile.characteristics.population === 0,
)!;

for (const [name, seed] of [
  ['sparse', sparse],
  ['rich', rich],
  ['uninhabited', uninhabited],
] as const) {
  test(`${name} generated opening displays major geography and consults its record`, async ({
    page,
  }) => {
    const opening = createGeneratedAtlas(seed);
    const worldName = opening.system.places.find(
      (place) => place.id === opening.system.mainWorld,
    )!.name!;
    const starName = opening.system.places.find(
      (place) => place.kind === 'star',
    )!.name!;
    const moonName = opening.system.places.find(
      (place) => place.kind === 'moon',
    )?.name;
    await page.addInitScript((value) => {
      Object.defineProperty(crypto, 'randomUUID', { value: () => value });
    }, seed);
    await page.goto('/');

    await expect(
      page.getByText('Declared location:', { exact: false }),
    ).toContainText(worldName);
    const scene = page.getByTestId('atlas-scene');
    await expect(scene.getByText(starName, { exact: true })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: worldName, exact: true }),
    ).toBeVisible();
    if (name === 'uninhabited')
      await expect(
        page.getByText(/records describe an uninhabited world/),
      ).toBeVisible();
    const star = scene.getByText(starName, { exact: true });
    await openIndex(page);
    await page
      .getByRole('region', { name: 'Known places' })
      .getByRole('button', { name: starName, exact: true })
      .click();
    await expect(star).toBeVisible();
    const box = await scene.getByTestId('selected-marker').boundingBox();
    expect(box).not.toBeNull();
    await scene.getByLabel('Atlas camera', { exact: false }).focus();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(
      page.getByRole('heading', { name: starName, exact: true }),
    ).toBeFocused();
    await openIndex(page);
    const known = page.getByRole('region', { name: 'Known places' });
    await expect(
      known.getByText(`Known system around ${starName}.`, { exact: false }),
    ).toBeVisible();
    for (const claim of opening.knowledge.claims.filter(
      (claim) => claim.field === 'name',
    ))
      await expect(
        known.getByRole('button', { name: String(claim.value), exact: true }),
      ).toBeVisible();
    if (moonName)
      await expect(
        known.getByRole('button', { name: moonName, exact: true }),
      ).toHaveCount(0);
    await page
      .getByRole('button', { name: 'Consult Local survey record' })
      .click();
    await expect(
      page.getByRole('button', { name: 'Consulted Local survey record' }),
    ).toBeDisabled();
    if (name === 'rich') {
      await expect(
        known.getByRole('button', { name: moonName!, exact: true }),
      ).toBeVisible();
      await known.getByRole('button', { name: moonName!, exact: true }).click();
      const inspector = page.getByRole('region', { name: moonName! });
      await inspector.getByText('Reports & sources').click();
      await expect(
        inspector
          .getByText(`Local record of ${moonName}.`, { exact: false })
          .first(),
      ).toBeVisible();
      await inspector
        .getByRole('button', { name: 'Set as declared location' })
        .click();
      await expect(
        page.getByText('Declared location:', { exact: false }),
      ).toContainText(moonName!);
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
  ).toBeVisible();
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
