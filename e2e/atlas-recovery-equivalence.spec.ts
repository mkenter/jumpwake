import { expect, test, type Page } from '@playwright/test';
import { openIndex, openInspector, openBackup } from './atlas-controls';
import { createGeneratedAtlas } from '../src/data/generatedAtlas';
import type { AtlasSnapshot } from '../src/engine/snapshot';

// Both snapshots contain exactly the same player knowledge and eligible offer.
// The second has different materialized facts, including a distant hidden body.
function snapshots(): [AtlasSnapshot, AtlasSnapshot] {
  const seed = Array.from({ length: 100 }, (_, i) => String(i)).find(
    (value) => {
      const system = createGeneratedAtlas(value).system;
      return (
        system.places.some((place) => place.kind === 'moon') &&
        system.relationships.some(
          (relation) =>
            relation.from === system.mainWorld &&
            system.places.find((place) => place.id === relation.to)?.kind ===
              'star',
        ) &&
        system.places.length < 19 &&
        system.relationships.filter(
          (relation) =>
            relation.to === system.mainWorld &&
            system.places.find((place) => place.id === relation.from)?.kind ===
              'moon',
        ).length < 2
      );
    },
  )!;
  const { system, knowledge, context } = createGeneratedAtlas(seed);
  const profileFields = new Set([
    'starport',
    'size',
    'atmosphere',
    'hydrographics',
    'population',
    'government',
    'lawLevel',
    'techLevel',
    'gasGiant',
  ]);
  const first: AtlasSnapshot = {
    schemaVersion: 1,
    revision: 1,
    system,
    context,
    state: {
      location: context.initialLocation,
      acquired: [],
      knowledge: {
        ...knowledge,
        claims: knowledge.claims.filter(
          (claim) => !profileFields.has(claim.field),
        ),
        observations: knowledge.observations.map((observation) =>
          observation.id === 'public-survey'
            ? {
                ...observation,
                description: 'Public survey of the main world.',
              }
            : observation,
        ),
      },
    },
  };
  const second = structuredClone(first);
  const secret = 'secret-body' as typeof system.mainWorld;
  second.system = {
    ...second.system,
    profile: {
      ...second.system.profile,
      characteristics: {
        starport: 'X',
        size: 0,
        atmosphere: 0,
        hydrographics: 0,
        population: 0,
        government: 0,
        lawLevel: 0,
        techLevel: 0,
        gasGiant: second.system.profile.characteristics.gasGiant,
      },
    },
    places: [
      ...second.system.places.map((place) => ({
        ...place,
        position: [999, -500, 250] as const,
      })),
      {
        id: secret,
        kind: 'moon',
        name: 'Secret designation',
        position: [999, -500, 250],
      },
    ],
    relationships: [
      ...second.system.relationships,
      { from: secret, to: system.mainWorld, kind: 'orbits' },
    ],
  };
  return [first, second];
}

const reference = snapshots()[0];
const worldName = reference.system.places.find(
  (place) => place.id === reference.system.mainWorld,
)!.name!;
const starName = reference.system.places.find(
  (place) => place.kind === 'star',
)!.name!;
const moonName = reference.system.places.find(
  (place) => place.kind === 'moon',
)!.name!;

async function install(page: Page, snapshot: AtlasSnapshot) {
  await page.goto('/');
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toBeVisible();
  await page.evaluate(async (value) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('jumpwake-atlas');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('atlas', 'readwrite');
      tx.objectStore('atlas').put(value, 'current');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  }, snapshot);
  await page.reload();
  await expect(page.getByLabel('Size: unknown')).toBeVisible();
}

async function recordSize(page: Page, source: string, value: string) {
  await page
    .getByRole('combobox', { name: 'Subject', exact: true })
    .selectOption({ label: worldName });
  await page.getByLabel('Source description').fill(source);
  await page
    .getByLabel('Original report')
    .fill(`${source} measured size ${value}.`);
  await page.getByLabel('Structured assertion').selectOption('profile');
  await page
    .getByRole('combobox', { name: /^Characteristic/ })
    .selectOption('size');
  await page.getByLabel('Value', { exact: true }).fill(value);
  await page.getByRole('button', { name: 'Record report' }).click();
}

async function visibleState(page: Page) {
  const atlas = page.getByRole('region', { name: 'Atlas', exact: true });
  const canvas = atlas.locator('canvas');
  await expect(canvas).toBeVisible();
  const image = await canvas.screenshot({ animations: 'disabled' });
  const accessibility = await page.locator('body').ariaSnapshot();
  const geometry = await page
    .locator('main button, main canvas')
    .evaluateAll((elements) =>
      elements.map((element) => {
        const rect = element.getBoundingClientRect();
        return [
          element.getAttribute('aria-label'),
          rect.x,
          rect.y,
          rect.width,
          rect.height,
        ];
      }),
    );
  const labels = await atlas
    .locator('[aria-hidden="true"] span')
    .evaluateAll((elements) =>
      elements.map((element) => ({
        text: element.textContent,
        style: element.getAttribute('style'),
      })),
    );
  return { image, accessibility, geometry, labels };
}

test('hidden objective differences do not change the production atlas before or after discovery and restore', async ({
  browser,
}) => {
  const states: Awaited<ReturnType<typeof visibleState>>[][] = [];
  for (const snapshot of snapshots()) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await install(page, snapshot);
    const observations = [await visibleState(page)];
    const starLabel = page
      .getByTestId('atlas-scene')
      .getByText(starName, { exact: true });
    await expect(starLabel).toBeVisible();
    const starBox = (await starLabel.boundingBox())!;
    await page.mouse.click(starBox.x - 22, starBox.y + 9);
    await expect(page.getByRole('heading', { name: starName })).toBeFocused();
    await page
      .getByRole('region', { name: starName })
      .getByRole('button', { name: worldName })
      .click();
    await expect(page.getByRole('heading', { name: worldName })).toBeFocused();
    await openIndex(page);
    await page
      .getByRole('button', { name: 'Consult Local survey record' })
      .click();
    await expect(
      page.getByRole('button', { name: 'Consulted Local survey record' }),
    ).toBeDisabled();
    await page.getByText('Record a report', { exact: true }).click();
    await page
      .getByRole('combobox', { name: 'Subject', exact: true })
      .selectOption({ label: worldName });
    await recordSize(page, 'Traveller', '0');
    await openInspector(page);
    await expect(
      page.getByLabel('Size: uncertain, Rating 0 — small body or belt'),
    ).toBeVisible();
    await openIndex(page);
    await recordSize(page, 'Surveyor', '10');
    await openInspector(page);
    await expect(page.getByLabel('Size: disputed')).toBeVisible();
    await expect(page.getByLabel('Atmosphere: unknown')).toBeVisible();
    await openIndex(page);
    await page
      .getByRole('combobox', { name: 'Subject', exact: true })
      .selectOption({ label: worldName });
    await page.getByLabel('Source description').fill('Census');
    await page.getByLabel('Source type').selectOption('survey');
    await page.getByLabel('Original report').fill('No inhabitants.');
    await page.getByLabel('Structured assertion').selectOption('profile');
    await page
      .getByRole('combobox', { name: /^Characteristic/ })
      .selectOption('population');
    await page.getByLabel('Value', { exact: true }).fill('0');
    await page.getByRole('button', { name: 'Record report' }).click();
    await openInspector(page);
    await expect(
      page.getByText('The acquired records describe an uninhabited world.'),
    ).toBeVisible();
    await page.getByText('World details', { exact: true }).click();
    await page.getByText('Reports & sources', { exact: true }).click();
    await expect(
      page.getByText('Traveller: Traveller measured size 0.', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('Surveyor: Surveyor measured size 10.', { exact: true }),
    ).toBeVisible();
    observations.push(await visibleState(page));
    await openBackup(page);
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download backup' }).click();
    const download = await downloadPromise;
    await openIndex(page);
    await page.getByLabel('Declare an unlisted place').fill('Temporary');
    await page.getByRole('button', { name: 'Declare new place' }).click();
    await expect(
      page.getByText('Declared location:', { exact: false }),
    ).toContainText('Temporary');
    await openBackup(page);
    await page
      .getByLabel(/Choose a backup to restore/)
      .setInputFiles((await download.path())!);
    await page.getByRole('button', { name: 'Confirm restore' }).click();
    await expect(page.getByText('Backup restored.')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Size: disputed')).toBeVisible();
    await expect(page.getByLabel('Atmosphere: unknown')).toBeVisible();
    await openInspector(page);
    await expect(
      page.getByText('The acquired records describe an uninhabited world.'),
    ).toBeVisible();
    await page.getByText('World details', { exact: true }).click();
    await page.getByText('Reports & sources', { exact: true }).click();
    await expect(
      page.getByText('Traveller: Traveller measured size 0.', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('Surveyor: Surveyor measured size 10.', { exact: true }),
    ).toBeVisible();
    const restoredView = await visibleState(page);
    expect(restoredView.accessibility).toContain('img "Size: disputed"');
    expect(restoredView.accessibility).toContain('img "Atmosphere: unknown"');
    expect(restoredView.accessibility).toContain('No inhabitants.');
    expect(restoredView.accessibility).not.toContain('secret-body');
    expect(restoredView.accessibility).not.toContain('Secret designation');
    observations.push(restoredView);
    await openIndex(page);
    await page.getByRole('searchbox').fill(moonName);
    await expect(
      page
        .getByRole('region', { name: 'Known places' })
        .getByRole('button', { name: moonName, exact: true }),
    ).toBeVisible();
    await page.getByRole('searchbox').fill('secret-body');
    await expect(page.getByText('No known places match.')).toBeVisible();
    await page.getByRole('searchbox').fill('Secret designation');
    await expect(page.getByText('No known places match.')).toBeVisible();
    states.push(observations);
    await context.close();
  }
  expect(states[1]).toEqual(states[0]);
});

test('keyboard inspection and discovery survive graphics loss and backup restore', async ({
  page,
}) => {
  await install(page, snapshots()[0]);
  await page.evaluate(() => {
    document
      .querySelector('canvas')!
      .dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  });
  await expect(
    page.getByRole('status').filter({ hasText: 'Graphics unavailable' }),
  ).toBeVisible();
  await openIndex(page);
  const consult = page.getByRole('button', {
    name: 'Consult Local survey record',
  });
  await consult.focus();
  await page.keyboard.press('Enter');
  await openIndex(page);
  await expect(
    page.getByRole('button', { name: 'Consulted Local survey record' }),
  ).toBeDisabled();
  const secondary = page
    .getByRole('region', { name: 'Known places' })
    .getByRole('button', { name: moonName, exact: true });
  await openIndex(page);
  await secondary.focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('heading', { name: moonName, exact: true }),
  ).toBeFocused();
  await page.getByText('Reports & sources', { exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByText(`Local record of ${moonName}.`).first(),
  ).toBeVisible();
  await openBackup(page);
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download backup' }).click();
  const download = await downloadPromise;
  await openIndex(page);
  await page.getByLabel('Declare an unlisted place').fill('Temporary');
  await page.getByRole('button', { name: 'Declare new place' }).click();
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Temporary');
  await openBackup(page);
  await page
    .getByLabel(/Choose a backup to restore/)
    .setInputFiles((await download.path())!);
  await page.getByRole('button', { name: 'Confirm restore' }).click();
  await expect(page.getByText('Backup restored.')).toBeVisible();
  // A fresh context loss after restore exercises the restored production scene.
  await page.evaluate(() => {
    document
      .querySelector('canvas')!
      .dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  });
  await expect(
    page.getByRole('status').filter({ hasText: 'Graphics unavailable' }),
  ).toBeVisible();
  await openIndex(page);
  await expect(
    page.getByRole('button', { name: 'Consulted Local survey record' }),
  ).toBeDisabled();
  await openIndex(page);
  await secondary.focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('heading', { name: moonName, exact: true }),
  ).toBeFocused();
  await page.getByText('Reports & sources', { exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByText(`Local record of ${moonName}.`).first(),
  ).toBeVisible();
  await openIndex(page);
  await page.getByText('Record a report', { exact: true }).focus();
  await page.keyboard.press('Enter');
  await page.getByLabel('New subject name').fill('After recovery');
  await page.getByLabel('Source description').fill('Observer');
  await page.getByLabel('Original report').fill('Still available.');
  await page.getByRole('button', { name: 'Record report' }).focus();
  await page.keyboard.press('Enter');
  await openInspector(page);
  await expect(
    page.getByRole('heading', { name: 'After recovery' }),
  ).toBeVisible();
  await page.reload();
  await openIndex(page);
  await expect(
    page.getByRole('button', { name: 'After recovery' }),
  ).toBeVisible();
});
