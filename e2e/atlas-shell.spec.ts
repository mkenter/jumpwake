import { expect, test } from '@playwright/test';
import { openIndex, openInspector, openChartControls } from './atlas-controls';

test('station observations and survey remain available after leaving', async ({
  page,
}) => {
  await page.goto('/e2e/atlas-shell-fixture/');
  await openIndex(page);
  const index = page.getByRole('region', { name: 'Known places' });
  const local = page.getByRole('region', { name: 'Local information' });
  await expect(local.getByText(/station sign points/)).toBeVisible();
  await expect(local.getByText('Quay station sign')).toBeVisible();
  await expect(page.getByText(/temperate world/i)).toHaveCount(0);
  await expect(page.getByText('Veil', { exact: true })).toHaveCount(0);
  await openIndex(page);
  await index.getByRole('button', { name: 'Haven' }).click();
  await page.getByRole('button', { name: 'Set as declared location' }).click();
  await openIndex(page);
  await expect(
    local.getByRole('button', { name: /survey terminal/i }),
  ).toHaveCount(0);
  await openIndex(page);
  await index.getByRole('button', { name: 'Quay' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Set as declared location' }).focus();
  await page.keyboard.press('Enter');
  await openIndex(page);
  const consult = local.getByRole('button', {
    name: 'Consult Quay survey terminal',
  });
  await consult.focus();
  await page.keyboard.press('Enter');
  await expect(
    local.getByRole('button', { name: 'Consulted Quay survey terminal' }),
  ).toBeDisabled();
  await openIndex(page);
  await index.getByRole('button', { name: 'Haven' }).click();
  const inspector = page.getByRole('region', { name: 'Haven' });
  await inspector.getByText('Reports & sources').click();
  await expect(
    inspector.locator('dd').filter({ hasText: 'Temperate' }),
  ).toBeVisible();
  await expect(
    inspector.getByText(/terminal survey describes Haven/).first(),
  ).toBeVisible();
  await expect(
    inspector.getByText(/Quay survey terminal/).first(),
  ).toBeVisible();
  await inspector
    .getByRole('button', { name: 'Set as declared location' })
    .click();
  await openIndex(page);
  await expect(
    local.getByRole('button', { name: /survey terminal/i }),
  ).toHaveCount(0);
  await openInspector(page);
  await expect(
    inspector.locator('dd').filter({ hasText: 'Temperate' }),
  ).toBeVisible();
  await expect(page.getByText('Veil', { exact: true })).toHaveCount(0);
});

test('canvas selection, index and related links share an inspector and survive context loss', async ({
  page,
}) => {
  await page.goto('/e2e/atlas-shell-fixture/');
  const canvas = page.getByLabel('Atlas camera', { exact: false });
  await expect(canvas).toBeVisible();
  const label = page.getByText('Haven (approx.)', { exact: true });
  await expect(label).toBeVisible();
  const box = await label.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x - 8, box!.y + 9);
  await expect(page.getByRole('heading', { name: 'Haven' })).toBeFocused();
  await page
    .getByRole('region', { name: 'Haven' })
    .getByText('Reports & sources')
    .click();
  await expect(
    page.getByText('10, 0, 0', { exact: false }).first(),
  ).toContainText('approximate');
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
  await openIndex(page);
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
  await page.goto('/e2e/atlas-shell-fixture/');
  await openIndex(page);
  await page.getByRole('button', { name: 'Drift' }).tap();
  await expect(page.getByRole('heading', { name: 'Drift' })).toBeFocused();
  await expect(page.getByText('Position unknown')).toBeVisible();
  await openIndex(page);
  await page.getByLabel('Search the index').fill('Haven');
  await page.getByRole('button', { name: 'Haven' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Haven' })).toBeFocused();
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Quay');
  await context.close();
});

test('the chart remains usable around dismissible overlays at desktop and mobile widths', async ({
  page,
}) => {
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/e2e/atlas-shell-fixture/');
    const canvas = page.getByLabel('Atlas camera', { exact: false });
    const box = (await canvas.boundingBox())!;
    expect(box.width).toBeGreaterThan(width * 0.95);
    expect(box.height).toBeGreaterThan(650);
    await page.getByRole('button', { name: 'Close inspector' }).click();
    await expect(canvas).toBeVisible();
    await openIndex(page);
    await expect(page.getByLabel('Search the index')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(
      page.getByRole('button', { name: 'Known places & search' }),
    ).toBeFocused();
    await expect(
      page.getByRole('region', { name: 'Known places' }),
    ).toHaveCount(0);
  }
});

test('atlas fits around the three-column breakpoint', async ({ page }) => {
  for (const width of [851, 879, 880, 881]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/e2e/atlas-shell-fixture/');
    await openIndex(page);
    await expect(page.getByLabel('Search the index')).toBeVisible();
    expect(
      await page.locator('html').evaluate((element) => element.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
});

test('legacy URLs and stored planner data leave the atlas unchanged', async ({
  page,
}) => {
  await page.goto('/e2e/atlas-shell-fixture/');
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
  await page.addInitScript(() => {
    Object.defineProperty(crypto, 'randomUUID', {
      value: () => 'legacy-test-seed',
    });
  });
  await page.goto('/');
  await expect(
    page.getByTestId('atlas-scene').getByText('Main world (approx.)'),
  ).toBeVisible();
  const baseline = await page.locator('main').innerText();
  for (const url of [
    '/planner',
    '/?passage=invalid',
    '/planner?passage=invalid',
  ]) {
    await page.goto(url);
    await expect(
      page.getByTestId('atlas-scene').getByText('Main world (approx.)'),
    ).toBeVisible();
    expect(await page.locator('main').innerText()).toBe(baseline);
  }
});

test('declarations, inspection and camera browsing keep local context independent', async ({
  page,
}) => {
  await page.goto('/e2e/atlas-shell-fixture/');
  const declared = page.getByText('Declared location:', { exact: false });
  await openIndex(page);
  const index = page.getByRole('region', { name: 'Known places' });
  const canvas = page.getByLabel('Atlas camera', { exact: false });
  const centerOffset = async () => {
    const label = page.getByText('Haven (approx.)', { exact: true });
    return label.evaluate((element) => ({
      x: parseFloat(element.style.left),
      y: parseFloat(element.style.top),
    }));
  };
  await openIndex(page);
  await index.getByRole('button', { name: 'Haven' }).click();
  await expect(declared).toContainText('Quay');
  await page.getByRole('button', { name: 'Set as declared location' }).click();
  await expect(declared).toContainText('Haven');
  await expect(
    page.getByText('Local context:', { exact: false }),
  ).toContainText('Haven');

  await openChartControls(page);
  await page.getByRole('button', { name: 'View wider atlas' }).click();
  const overview = await centerOffset();
  await page
    .getByRole('button', { name: 'Return to declared location' })
    .click();
  const focused = await centerOffset();
  await canvas.focus();
  await page.keyboard.press('Shift+ArrowRight');
  expect(await centerOffset()).not.toEqual(focused);
  await openIndex(page);
  await index.getByRole('button', { name: 'Lantern' }).click();
  await expect(
    page.getByText('Position unknown', { exact: true }),
  ).toBeVisible();
  await expect(declared).toContainText('Haven');
  await page
    .getByRole('button', { name: 'Return to declared location' })
    .click();
  await expect(page.getByRole('heading', { name: 'Haven' })).toBeFocused();
  const returned = await centerOffset();
  expect(returned.x).toBeCloseTo(focused.x, 2);
  expect(returned.y).toBeCloseTo(focused.y, 2);
  await openChartControls(page);
  await page.getByRole('button', { name: 'View wider atlas' }).click();
  const wider = await centerOffset();
  expect(wider.x).toBeCloseTo(overview.x, 2);
  expect(wider.y).toBeCloseTo(overview.y, 2);
  expect(wider).not.toEqual(returned);
  await expect(declared).toContainText('Haven');

  await openIndex(page);
  await index.getByRole('button', { name: 'Lantern' }).click();
  await page.getByRole('button', { name: 'Set as declared location' }).click();
  await expect(declared).toContainText('Lantern');
  await expect(
    page.getByText('Local context:', { exact: false }),
  ).toContainText('position unknown');
  await openIndex(page);
  await index.getByRole('button', { name: 'Haven' }).click();
  await page
    .getByRole('button', { name: 'Return to declared location' })
    .click();
  await expect(page.getByRole('heading', { name: 'Lantern' })).toBeFocused();

  await openIndex(page);
  await page.getByLabel('Declare an unlisted place').fill('Veil');
  await page.getByRole('button', { name: 'Declare new place' }).click();
  await expect(declared).toContainText('Veil');
  await expect(page.getByRole('heading', { name: 'Veil' })).toBeFocused();
  await expect(
    page.getByText('Position unknown', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Local context:', { exact: false }),
  ).toContainText('position unknown');
  await openIndex(page);
  await index.getByRole('button', { name: 'Haven' }).click();
  await page
    .getByRole('button', { name: 'Return to declared location' })
    .click();
  await expect(page.getByRole('heading', { name: 'Veil' })).toBeFocused();
});

test('reports and conflicting evidence can be recorded and inspected without the map', async ({
  page,
}) => {
  await page.goto('/e2e/atlas-shell-fixture/');
  await openIndex(page);
  await page.getByText('Record a report', { exact: true }).click();
  await page.getByRole('button', { name: 'Record report' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Enter the original report.',
  );
  await openIndex(page);
  await page
    .getByRole('combobox', { name: 'Subject', exact: true })
    .selectOption({ label: 'Haven' });
  await page.getByLabel('Source description').fill('Broker');
  await page
    .getByLabel('Original report')
    .fill('The broker asks 1200 credits.');
  await page.getByLabel('Date (optional)').fill('1105-032');
  await page.getByLabel('Structured assertion').selectOption('property');
  await page.getByLabel('Property', { exact: true }).fill('settlement price');
  await page.getByLabel('Value type').selectOption('number');
  await page.getByLabel('Value', { exact: true }).fill('1200');
  await page.getByRole('button', { name: 'Record report' }).click();
  await openInspector(page);
  await page.getByText('Reports & sources').click();
  let evidence = page.getByRole('region', { name: 'Reports and evidence' });
  await expect(
    evidence.getByText('The broker asks 1200 credits.'),
  ).toBeVisible();
  await expect(
    evidence.getByText('Source: Broker (secondhand) · Date: 1105-032'),
  ).toBeVisible();

  await openIndex(page);
  await page
    .getByRole('combobox', { name: 'Subject', exact: true })
    .selectOption({ label: 'Haven' });
  await page.getByLabel('Source description').fill('Pilot');
  await page.getByLabel('Source type').selectOption('firsthand');
  await page.getByLabel('Original report').fill('I saw Haven at 12, 2, 0.');
  await page.getByLabel('Structured assertion').selectOption('position');
  await page.getByLabel('Precision').selectOption('approximate');
  for (const [axis, value] of [
    ['X', '12'],
    ['Y', '2'],
    ['Z', '0'],
  ] as const)
    await page.getByLabel(axis, { exact: true }).fill(value);
  await page.getByLabel('Evidence link').selectOption('correction');
  await page.getByLabel('Link to').selectOption('position-world');
  await page.getByRole('button', { name: 'Record report' }).click();
  await openInspector(page);
  evidence = page.getByRole('region', { name: 'Reports and evidence' });
  await expect(evidence.getByText('I saw Haven at 12, 2, 0.')).toBeVisible();
  await expect(evidence.getByText('Source: Pilot (firsthand)')).toBeVisible();
  await expect(
    evidence.getByText('Corrects position: 10, 0, 0 (approximate)'),
  ).toBeVisible();
  await expect(
    evidence.getByText('Published survey', { exact: true }),
  ).toBeVisible();
  await expect(
    evidence.getByText('The broker asks 1200 credits.'),
  ).toBeVisible();

  await openIndex(page);
  await page.getByLabel('New subject name').fill('Haven');
  await page.getByLabel('Source description').fill('Survey crew');
  await page.getByLabel('Source type').selectOption('survey');
  await page
    .getByLabel('Original report')
    .fill('A different Haven is at 20, 1, 0.');
  await page.getByLabel('Structured assertion').selectOption('position');
  for (const [axis, value] of [
    ['X', '20'],
    ['Y', '1'],
    ['Z', '0'],
  ] as const)
    await page.getByLabel(axis, { exact: true }).fill(value);
  await page.getByRole('button', { name: 'Record report' }).click();
  await openInspector(page);
  await expect(page.getByRole('heading', { name: 'Haven (2)' })).toBeVisible();
  await openInspector(page);
  await page.getByText('Reports & sources').click();
  await expect(
    page
      .getByRole('region', { name: 'Reports and evidence' })
      .getByText('Source: Survey crew (survey)'),
  ).toBeVisible();
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Quay');
  await openIndex(page);
  await page
    .getByRole('region', { name: 'Known places' })
    .getByRole('button', { name: 'Haven (1)' })
    .click();
  await openInspector(page);
  await page.getByText('Reports & sources').click();
  evidence = page.getByRole('region', { name: 'Reports and evidence' });
  await expect(
    evidence.getByText('The broker asks 1200 credits.'),
  ).toBeVisible();
  await expect(evidence.getByText('I saw Haven at 12, 2, 0.')).toBeVisible();
  await expect(
    evidence.getByText('A different Haven is at 20, 1, 0.'),
  ).toHaveCount(0);
});
